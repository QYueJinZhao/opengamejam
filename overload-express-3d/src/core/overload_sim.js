// 载重动力学（避震/3D重心/侧倾/翘轮/偏心跑偏）+ 姿态与朝向矢量抓握力 + 4 种脱手 + 链式掉落
// 纯逻辑，可独立在 Node 下单测。

import {
  PASSENGER_MASS,
  POSES,
  allowedPosesForSlot,
  defaultPoseForSlot,
  facingVector,
  normalizeYaw,
  slotInwardVector,
  FACINGS,
  ALIGN_MODE_IDS,
  vehicleSideName,
} from './vehicles.js';
import { riderHeadClearance, riderStance } from './rider_pose.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

export const DUCK_WIDTH_FACTOR = 0.7;
export const GRIP_WARNING_SECONDS = 0.38;
export const HEAVY_LANDING_SPEED = 6.8;
export const OFFSET_LIMITS = { x: 0.56, yMin: -0.18, yMax: 0.45, z: 0.56 };
export const BODY_SEP_XZ = 0.30; // 同层乘客最小水平中心间距（米），防止穿模重叠
export const BODY_SEP_Y = 0.42; // 叠层乘客最小垂直间距（米）
const CENTRIFUGAL_THRESHOLD = 12; // m/s²，低于此值不消耗抓握
const WARN_GRIP_RATIO = 0.7;

const ZONE_PRIORITY_FRONT = { front: 3, roof: 2.6, shoulder: 2.6, rear: 2.2, inside: 0.5 };
const ZONE_PRIORITY_VERTICAL = { shoulder: 3, roof: 2.8, rear: 2.4, front: 1.2, inside: 0.4 };
const isExposedOnLanding = (m) => (ZONE_PRIORITY_VERTICAL[m.slot.zone] ?? 0) >= 2 || m.pose === 'stand';

export class OverloadSim {
  constructor(vehicle) {
    this.vehicle = vehicle;
    this.slotMap = new Map(vehicle.slots.map((s) => [s.id, s]));
    this.occupied = new Set();
    this.placements = new Map(); // slotId -> { pose, yaw }
    this.grip = new Map();
    this.gripWarnings = new Map();
    this.restingHeight = vehicle.driver
      ? Math.max(vehicle.baseHeight, vehicle.driver.seat[1] + riderHeadClearance(riderStance('driver'), vehicle.driver.scale))
      : vehicle.baseHeight;
    this.suspension = 0; // 避震压缩量（米）
    this.suspensionTarget = 0;
    this.roll = 0; // 弧度，绕 Z（正值车身顶部向左）
    this.wheelie = 0; // 0~1 翘头
    this.wheelieTarget = 0;
    this.latAccel = 0;
    this.accel = 0;
    this.ducking = false;
    this.turbo = false;
    this.bungee = false;
    this.balloon = false;
    this.bungeeShield = 0;
    this.physicsActive = true; // 独立单测默认开启；GameSession 仅在开车且物理模式下开启
    this.alignMode = 'free'; // 'free' | 'grid' | 'center' | 'symmetry' | 'compact'
    this.com = { x: 0, y: vehicle.baseHeight * 0.5, z: 0 };
    this.lateralDrift = 0;
    this.events = [];
    this._updateDerived();
  }

  setPhysicsActive(active) {
    this.physicsActive = !!active;
    if (!this.physicsActive) {
      this.latAccel = 0;
      this.accel = 0;
      this.lateralDrift = 0;
      for (const id of this.occupied) {
        const m = this.slotMetrics(id);
        this.grip.set(id, m.gripMax);
      }
      this.gripWarnings.clear();
    }
    this._updateDerived();
  }

  resetDynamics() {
    this.suspension = 0;
    this.suspensionTarget = 0;
    this.roll = 0;
    this.wheelie = 0;
    this.wheelieTarget = 0;
    this.latAccel = 0;
    this.accel = 0;
    this.ducking = false;
    this.gripWarnings.clear();
  }

  get count() {
    return this.occupied.size;
  }

  get capacity() {
    return this.vehicle.slots.length;
  }

  get effectivePassengerMass() {
    return this.balloon ? PASSENGER_MASS * 0.45 : PASSENGER_MASS;
  }

  get totalMass() {
    return this.vehicle.emptyMass + this.count * this.effectivePassengerMass;
  }

  get loadRatio() {
    return this.count / this.capacity;
  }

  getPlacement(slotId) {
    const p = this.placements.get(slotId);
    if (p) return p;
    const s = this.slotMap.get(slotId);
    if (!s) return { pose: 'sit', yaw: 0, offset: [0, 0, 0] };
    return { pose: defaultPoseForSlot(s), yaw: normalizeYaw(s.faceYaw), offset: [0, 0, 0] };
  }

  _clampOffset(offset) {
    if (!Array.isArray(offset)) return [0, 0, 0];
    return [
      Math.round(clamp(Number(offset[0]) || 0, -OFFSET_LIMITS.x, OFFSET_LIMITS.x) * 100) / 100,
      Math.round(clamp(Number(offset[1]) || 0, OFFSET_LIMITS.yMin, OFFSET_LIMITS.yMax) * 100) / 100,
      Math.round(clamp(Number(offset[2]) || 0, -OFFSET_LIMITS.z, OFFSET_LIMITS.z) * 100) / 100,
    ];
  }

  /** 返回某挂点叠加当前偏移后的车体局部 3D 坐标 */
  slotLocalPos(slotId, offsetOverride = null) {
    const s = this.slotMap.get(slotId);
    if (!s) return [0, 0, 0];
    const [ox, oy, oz] = offsetOverride ?? this.getPlacement(slotId).offset ?? [0, 0, 0];
    return [s.localPos[0] + ox, s.localPos[1] + oy, s.localPos[2] + oz];
  }

  /** 判定两个局部 3D 坐标是否发生人体重叠 */
  _positionsOverlap(a, b) {
    if (Math.abs(a[1] - b[1]) >= BODY_SEP_Y) return false;
    return Math.hypot(a[0] - b[0], a[2] - b[2]) < BODY_SEP_XZ - 1e-4;
  }

  /** 审计当前车上所有乘客是否存在任意重叠对 */
  findOverlaps() {
    const ids = [...this.occupied];
    const pairs = [];
    for (let i = 0; i < ids.length; i += 1) {
      const pa = this.slotLocalPos(ids[i]);
      for (let j = i + 1; j < ids.length; j += 1) {
        const pb = this.slotLocalPos(ids[j]);
        if (this._positionsOverlap(pa, pb)) pairs.push([ids[i], ids[j]]);
      }
    }
    return pairs;
  }

  /** 检查给定局部坐标是否与车上其他乘客（除 ignoreIds）重叠 */
  _conflictsAt(pos, ignoreIds = new Set()) {
    if (this.vehicle.driver && this._positionsOverlap(pos, this.vehicle.driver.seat)) return true;
    for (const id of this.occupied) {
      if (ignoreIds.has(id)) continue;
      if (this._positionsOverlap(pos, this.slotLocalPos(id))) return true;
    }
    return false;
  }

  /**
   * 防重叠求解器：在挂点允许的偏移包络内，寻找离 desiredOffset 最近的无重叠偏移。
   * 返回 { ok, offset, shifted }。
   */
  resolveNonOverlappingOffset(slotId, desiredOffset, ignoreIds = null) {
    const s = this.slotMap.get(slotId);
    if (!s) return { ok: false, offset: [0, 0, 0], shifted: false };
    const ignore = ignoreIds ? new Set(ignoreIds) : new Set();
    ignore.add(slotId);
    const baseOff = this._clampOffset(desiredOffset);
    const desiredPos = [
      s.localPos[0] + baseOff[0],
      s.localPos[1] + baseOff[1],
      s.localPos[2] + baseOff[2],
    ];
    if (!this._conflictsAt(desiredPos, ignore)) {
      return { ok: true, offset: baseOff, shifted: false };
    }

    // 同层螺旋搜索最近安全点（先尝试原地与更贴近中轴/外扩方向，确保绝不穿模）
    let best = null;
    let bestDist = Infinity;
    const angles = 16;
    for (let r = 0.08; r <= 0.88; r += 0.08) {
      for (let k = 0; k < angles; k += 1) {
        const a = (k / angles) * Math.PI * 2;
        const candOff = this._clampOffset([
          baseOff[0] + Math.cos(a) * r,
          baseOff[1],
          baseOff[2] + Math.sin(a) * r,
        ]);
        const candPos = [
          s.localPos[0] + candOff[0],
          s.localPos[1] + candOff[1],
          s.localPos[2] + candOff[2],
        ];
        if (!this._conflictsAt(candPos, ignore)) {
          const d = Math.hypot(candPos[0] - desiredPos[0], candPos[2] - desiredPos[2]);
          if (d < bestDist) {
            bestDist = d;
            best = candOff;
          }
        }
      }
      if (best) return { ok: true, offset: best, shifted: true };
    }

    // 若同层被完全围死，回退挂点原始坐标 [0,0,0] 或轻微抬高避让
    for (const fallbackOff of [
      [0, 0, 0],
      this._clampOffset([baseOff[0], baseOff[1] + BODY_SEP_Y + 0.02, baseOff[2]]),
    ]) {
      const p = [s.localPos[0] + fallbackOff[0], s.localPos[1] + fallbackOff[1], s.localPos[2] + fallbackOff[2]];
      if (!this._conflictsAt(p, ignore)) {
        return { ok: true, offset: fallbackOff, shifted: true };
      }
    }
    return { ok: false, offset: baseOff, shifted: false };
  }

  /** 将目标局部坐标按当前对齐模式做规则对齐 */
  _alignLocalTarget(localPos, mode = this.alignMode, ignoreIds = new Set()) {
    const [x, y, z] = localPos;
    if (mode === 'grid') {
      const gx = Math.round(x / 0.32) * 0.32;
      const gy = Math.round(y / 0.16) * 0.16;
      const gz = Math.round(z / 0.34) * 0.34;
      return [gx, gy, gz];
    }
    if (mode === 'center') {
      return [0, y, Math.round(z / 0.34) * 0.34];
    }
    if (mode === 'symmetry') {
      // 查找尚未配对的同层单边乘客，优先在其镜像侧 (-x, y, z) 自动成对对齐
      const others = [...this.occupied].filter((id) => !ignoreIds.has(id)).map((id) => this.slotLocalPos(id));
      for (const p of others) {
        if (Math.abs(p[0]) < 0.16) continue;
        const mirror = [-p[0], p[1], p[2]];
        const hasPartner = others.some(
          (q) => Math.abs(q[0] - mirror[0]) < 0.18 && Math.abs(q[2] - mirror[2]) < 0.22 && Math.abs(q[1] - mirror[1]) < 0.25,
        );
        if (!hasPartner) return mirror;
      }
      const symX = Math.abs(x) < 0.14 ? 0 : Math.sign(x) * Math.max(0.32, Math.round(Math.abs(x) / 0.24) * 0.24);
      return [symX, y, Math.round(z / 0.34) * 0.34];
    }
    if (mode === 'compact') {
      return [x * 0.65, y, z * 0.72];
    }
    return [x, y, z];
  }

  /** 计算某个挂点在当前姿态 + 朝向 + 位置偏移下的综合矢量物理参数 */
  slotMetrics(slotOrId) {
    const s = typeof slotOrId === 'string' ? this.slotMap.get(slotOrId) : slotOrId;
    if (!s) return null;
    const pl = this.getPlacement(s.id);
    const [dx, dy, dz] = pl.offset ?? [0, 0, 0];
    const defPoseId = defaultPoseForSlot(s);
    const poseDef = POSES[pl.pose] ?? POSES.sit;
    const defPose = POSES[defPoseId] ?? POSES.sit;
    const fv = facingVector(pl.yaw);
    const defFv = facingVector(s.faceYaw);
    const inward = slotInwardVector(s);

    const inwardDot = fv.x * inward.x + fv.z * inward.z;
    const defInwardDot = defFv.x * inward.x + defFv.z * inward.z;
    const inwardDelta = inwardDot - defInwardDot;

    const rootHeight = s.localPos[1] + dy;
    const height = rootHeight + riderHeadClearance(riderStance(pl.pose, s.zone));
    const duckHeight = rootHeight + riderHeadClearance(riderStance(pl.pose, s.zone, true));

    const outwardShift = (dot, poseId) => {
      if (dot < -0.4) return 0.18;
      if (dot > 0.5 && (poseId === 'prone' || poseId === 'cling')) return -0.08;
      return 0;
    };
    let widthExpand = s.widthExpand;
    if (s.zone === 'left' || s.zone === 'right') {
      const outwardOffset = s.zone === 'left' ? Math.max(0, -dx) : Math.max(0, dx);
      const inwardOffset = s.zone === 'left' ? Math.max(0, dx) : Math.max(0, -dx);
      widthExpand = Math.max(
        0.1,
        s.widthExpand +
          (poseDef.widthDelta - defPose.widthDelta) +
          (outwardShift(inwardDot, pl.pose) - outwardShift(defInwardDot, defPoseId)) +
          outwardOffset -
          inwardOffset * 0.5,
      );
    } else if (s.widthExpand > 0 || Math.abs(fv.x) > 0.5 || Math.abs(dx) > 0.05) {
      const sideLeg = Math.abs(fv.x) > 0.5 && Math.abs(defFv.x) <= 0.5 ? 0.1 : 0;
      widthExpand = Math.max(0, s.widthExpand + (poseDef.widthDelta - defPose.widthDelta) + sideLeg + Math.abs(dx) * 0.8);
    }

    const gripMax = clamp(
      Math.round(s.gripMax * (poseDef.gripMult / defPose.gripMult) * (1 + inwardDelta * 0.08)),
      25,
      135,
    );
    const centrifugalFactor = Math.max(
      0.05,
      s.centrifugalFactor * (poseDef.cfMult / defPose.cfMult) * (1 - inwardDelta * 0.18),
    );
    const rearResist = clamp(poseDef.rearResist * (1 + (fv.z - defFv.z) * 0.2), 0.4, 1.6);
    const verticalResist = clamp(poseDef.verticalResist * (1 + Math.max(0, inwardDot) * 0.1), 0.4, 1.6);
    const reachBonus =
      poseDef.reachBonus + (inwardDot < -0.4 && (s.zone === 'left' || s.zone === 'right') ? 0.35 : 0);
    const styleBonus =
      poseDef.styleBonus +
      (inwardDot < -0.4 && s.tier >= 2 ? 0.25 : 0) +
      (fv.z < -0.5 && s.zone !== 'front' ? 0.15 : 0);

    const comX = s.localPos[0] + dx + fv.x * 0.16;
    const comY = s.localPos[1] + dy + 0.5 + poseDef.comYDelta;
    const comZ = s.localPos[2] + dz + fv.z * 0.16;

    return {
      slot: s,
      pose: pl.pose,
      yaw: pl.yaw,
      offset: [dx, dy, dz],
      poseDef,
      fv,
      inwardDot,
      height,
      duckHeight,
      widthExpand,
      gripMax,
      centrifugalFactor,
      rearResist,
      verticalResist,
      reachBonus,
      styleBonus,
      comX,
      comY,
      comZ,
    };
  }

  _updateDerived() {
    const v = this.vehicle;
    this.suspensionTarget = clamp(this.totalMass / (v.emptyMass * 3.2), 0, 1) * v.maxCompress;
    if (this.balloon) this.suspensionTarget *= 0.45;
    let topHeight = this.restingHeight;
    let duckTopHeight = this.restingHeight;
    let comX = 0;
    let comY = 0;
    let comZ = 0;
    let heightSum = 0;
    for (const id of this.occupied) {
      const m = this.slotMetrics(id);
      topHeight = Math.max(topHeight, m.height);
      duckTopHeight = Math.max(duckTopHeight, m.duckHeight);
      heightSum += m.height;
      comX += m.comX;
      comY += m.comY;
      comZ += m.comZ;
    }
    this.topHeight = topHeight;
    this.duckTopHeight = duckTopHeight;
    const n = this.occupied.size;
    this.comHeight = n ? heightSum / n : v.baseHeight;
    this.com = n
      ? { x: comX / n, y: comY / n, z: comZ / n }
      : { x: 0, y: v.baseHeight * 0.5, z: 0 };
    // 左右严重偏心时产生轻度跑偏感（气球减重时大幅削弱）
    const massWeight = n ? clamp((n * this.effectivePassengerMass) / (v.emptyMass + n * PASSENGER_MASS), 0, 0.8) : 0;
    const rawDrift = Math.abs(this.com.x) > 0.16 ? this.com.x * 2.1 * massWeight : 0;
    this.lateralDrift = clamp(rawDrift, -1.65, 1.65);
  }

  /** 从左/右有效半宽（未含 S 缩身，由 collision.computeEnvelope 应用缩身） */
  sideWidths() {
    const v = this.vehicle;
    let left = v.baseHalfWidth;
    let right = v.baseHalfWidth;
    let maxLeftExtra = 0;
    let maxRightExtra = 0;
    for (const id of this.occupied) {
      const m = this.slotMetrics(id);
      const s = m.slot;
      if (s.zone === 'left') maxLeftExtra = Math.max(maxLeftExtra, m.widthExpand);
      else if (s.zone === 'right') maxRightExtra = Math.max(maxRightExtra, m.widthExpand);
      else if (s.zone === 'front' || s.zone === 'rear') {
        maxLeftExtra = Math.max(maxLeftExtra, m.widthExpand * 0.5);
        maxRightExtra = Math.max(maxRightExtra, m.widthExpand * 0.5);
      } else if (m.widthExpand > 0) {
        maxLeftExtra = Math.max(maxLeftExtra, m.widthExpand);
        maxRightExtra = Math.max(maxRightExtra, m.widthExpand);
      }
    }
    left += maxLeftExtra;
    right += maxRightExtra;
    return { left, right };
  }

  sideLoad() {
    let left = 0;
    let right = 0;
    for (const id of this.occupied) {
      const m = this.slotMetrics(id);
      if (m.comX < -0.15) left += this.effectivePassengerMass * Math.min(1.3, Math.abs(m.comX) / 0.55);
      else if (m.comX > 0.15) right += this.effectivePassengerMass * Math.min(1.3, Math.abs(m.comX) / 0.55);
    }
    return { left, right };
  }

  canLoad(slotId) {
    const s = this.slotMap.get(slotId);
    if (!s || this.occupied.has(slotId)) return false;
    if (s.parentSlotId) {
      if (!this.occupied.has(s.parentSlotId)) return false;
      const parentPlacement = this.getPlacement(s.parentSlotId);
      const parentPose = POSES[parentPlacement.pose] ?? POSES.sit;
      if (!parentPose.canSupportChild) return false;
    }
    return true;
  }

  /** 返回无法上客的原因（供站台提示） */
  loadBlockReason(slotId) {
    const s = this.slotMap.get(slotId);
    if (!s) return 'unknown';
    if (this.occupied.has(slotId)) return 'occupied';
    if (s.parentSlotId) {
      if (!this.occupied.has(s.parentSlotId)) return 'need_parent';
      const parentPlacement = this.getPlacement(s.parentSlotId);
      if (!(POSES[parentPlacement.pose]?.canSupportChild ?? true)) return 'parent_pose_blocked';
    }
    return null;
  }

  /** 按上客顺序载入下一位；返回 SlotDef 或 null */
  loadNext(config = {}) {
    for (const s of this.vehicle.slots) {
      const loaded = this.loadSlot(s.id, config);
      if (loaded) return loaded;
    }
    return null;
  }

  /** 计算落位供预览和上车共用。 */
  planSlot(slotId, config = {}) {
    if (!this.canLoad(slotId)) return null;
    const s = this.slotMap.get(slotId);
    const allowed = allowedPosesForSlot(s);
    const pose = config.pose && allowed.includes(config.pose) ? config.pose : defaultPoseForSlot(s);
    const yaw = config.yaw !== undefined && config.yaw !== null ? normalizeYaw(config.yaw) : normalizeYaw(s.faceYaw);
    let desiredOff = this._clampOffset(config.offset);
    if (config.align && config.align !== 'free') {
      const targetLocal = this._alignLocalTarget(
        [s.localPos[0] + desiredOff[0], s.localPos[1] + desiredOff[1], s.localPos[2] + desiredOff[2]],
        config.align,
      );
      desiredOff = this._clampOffset([
        targetLocal[0] - s.localPos[0],
        targetLocal[1] - s.localPos[1],
        targetLocal[2] - s.localPos[2],
      ]);
    }
    const solved = this.resolveNonOverlappingOffset(slotId, desiredOff);
    if (!solved.ok) return null;
    const offset = solved.offset;
    return { slot: s, pose, yaw, offset };
  }

  _loadPlanned(plan) {
    if (!plan) return null;
    const { slot, pose, yaw, offset } = plan;
    this.occupied.add(slot.id);
    this.placements.set(slot.id, { pose, yaw, offset });
    this.grip.set(slot.id, this.slotMetrics(slot).gripMax);
    this._updateDerived();
    return slot;
  }

  loadSlot(slotId, config = {}) {
    return this._loadPlanned(this.planSlot(slotId, config));
  }

  /**
   * 在车身任意局部 3D 位置放置乘客：自动匹配距离最近的可用挂点、套用对齐模式与防重叠求解。
   */
  planAtLocalPos(localPos, config = {}) {
    const mode = config.align ?? this.alignMode;
    const aligned = this._alignLocalTarget(localPos, mode);
    const candidates = this.vehicle.slots.filter((s) => this.canLoad(s.id));
    if (!candidates.length) return null;
    // 优先挑选距离目标落点最近的可用挂点（同时考虑 Y 高度匹配）
    candidates.sort((a, b) => {
      const da = Math.hypot(
        a.localPos[0] - aligned[0],
        (a.localPos[1] - aligned[1]) * 1.35,
        a.localPos[2] - aligned[2],
      );
      const db = Math.hypot(
        b.localPos[0] - aligned[0],
        (b.localPos[1] - aligned[1]) * 1.35,
        b.localPos[2] - aligned[2],
      );
      return da - db;
    });
    for (const chosen of candidates) {
      const offset = aligned.map((value, index) => value - chosen.localPos[index]);
      const plan = this.planSlot(chosen.id, { ...config, offset, align: 'free' });
      if (plan) return plan;
    }
    return null;
  }

  loadAtLocalPos(localPos, config = {}) {
    return this._loadPlanned(this.planAtLocalPos(localPos, config));
  }

  /** 将当前所有已放置乘客按指定对齐方式重新整理，严格保证 0 重叠 */
  applyAlignment(mode) {
    if (!ALIGN_MODE_IDS.includes(mode)) return null;
    const ordered = this.occupiedSlots().sort(
      (a, b) => a.tier - b.tier || a.layer - b.layer || a.localPos[1] - b.localPos[1],
    );
    if (mode === 'free' || !ordered.length) {
      this.alignMode = mode;
      return { mode, adjusted: 0, overlaps: this.findOverlaps().length };
    }

    const original = new Map(this.placements);
    const unplaced = new Set(ordered.map((slot) => slot.id));
    let adjusted = 0;

    for (const slot of ordered) {
      const current = this.getPlacement(slot.id);
      const [x, y, z] = slot.localPos;
      let target;
      if (mode === 'symmetry') {
        // 整理已占用的挂点时保留左右归属和原有排数。
        const side = slot.zone === 'left' || slot.zone === 'right';
        const mirroredX = Math.abs(x) < 0.12 ? 0 : Math.sign(x) * Math.max(side ? 0.36 : 0.3, Math.abs(x));
        target = [mirroredX, y, side ? Math.round(z / 0.25) * 0.25 : z];
      } else {
        target = this._alignLocalTarget(slot.localPos, mode, unplaced);
      }
      const desired = target.map((value, index) => value - slot.localPos[index]);
      const solved = this.resolveNonOverlappingOffset(slot.id, desired, unplaced);
      if (!solved.ok) {
        this.placements = original;
        return { mode: this.alignMode, adjusted: 0, overlaps: this.findOverlaps().length, blocked: true };
      }
      if (solved.offset.some((value, index) => value !== current.offset[index])) adjusted += 1;
      this.placements.set(slot.id, { ...current, offset: solved.offset });
      unplaced.delete(slot.id);
    }

    this.alignMode = mode;
    this._updateDerived();
    return { mode, adjusted, overlaps: this.findOverlaps().length };
  }

  /** 站台安全下客（不触发甩飞事件，同时级联卸下依赖该支撑位的子乘客） */
  unloadSlot(slotId) {
    if (!this.occupied.has(slotId)) return [];
    this.occupied.delete(slotId);
    this.placements.delete(slotId);
    this.grip.delete(slotId);
    this.gripWarnings.delete(slotId);
    const removed = [slotId];
    const children = this.vehicle.slots.filter(
      (c) => c.parentSlotId === slotId && this.occupied.has(c.id),
    );
    for (const c of children) {
      removed.push(...this.unloadSlot(c.id));
    }
    this._updateDerived();
    return removed;
  }

  /** 站台实时修改已放置乘客的姿态、朝向与局部位置偏移 */
  setSlotConfig(slotId, { pose, yaw, offset } = {}) {
    if (!this.occupied.has(slotId)) return { ok: false, unloadedChildren: [] };
    const s = this.slotMap.get(slotId);
    const cur = this.getPlacement(slotId);
    const allowed = allowedPosesForSlot(s);
    const nextPose = pose !== undefined && allowed.includes(pose) ? pose : cur.pose;
    const nextYaw = yaw !== undefined ? normalizeYaw(yaw) : cur.yaw;
    const nextOffset = offset !== undefined ? this._clampOffset(offset) : [...(cur.offset ?? [0, 0, 0])];
    if (offset !== undefined && this._conflictsAt(this.slotLocalPos(slotId, nextOffset), new Set([slotId]))) {
      return { ok: false, reason: 'overlap', unloadedChildren: [] };
    }
    this.placements.set(slotId, { pose: nextPose, yaw: nextYaw, offset: nextOffset });

    const unloadedChildren = [];
    if (!(POSES[nextPose]?.canSupportChild ?? true)) {
      const children = this.vehicle.slots.filter(
        (c) => c.parentSlotId === slotId && this.occupied.has(c.id),
      );
      for (const c of children) {
        unloadedChildren.push(...this.unloadSlot(c.id));
      }
    }
    const m = this.slotMetrics(s);
    this.grip.set(slotId, m.gripMax);
    this.gripWarnings.delete(slotId);
    this._updateDerived();
    return { ok: true, placement: { pose: nextPose, yaw: nextYaw, offset: nextOffset }, unloadedChildren };
  }

  /** 站台精细微调已放置乘客的 3D 局部位置（带严格防重叠校验，绝不穿模） */
  nudgeSlotOffset(slotId, dx = 0, dy = 0, dz = 0) {
    if (!this.occupied.has(slotId)) return { ok: false, reason: 'empty' };
    const cur = this.getPlacement(slotId);
    const base = cur.offset ?? [0, 0, 0];
    const desired = this._clampOffset([base[0] + dx, base[1] + dy, base[2] + dz]);
    const s = this.slotMap.get(slotId);
    const targetPos = [s.localPos[0] + desired[0], s.localPos[1] + desired[1], s.localPos[2] + desired[2]];
    const ignore = new Set([slotId]);
    if (this._conflictsAt(targetPos, ignore)) {
      const solved = this.resolveNonOverlappingOffset(slotId, desired, ignore);
      if (!solved.ok) return { ok: false, reason: 'overlap' };
      // 若解析后与原位几乎无差异则提示碰撞阻挡
      if (
        Math.abs(solved.offset[0] - base[0]) +
          Math.abs(solved.offset[1] - base[1]) +
          Math.abs(solved.offset[2] - base[2]) <
        0.01
      ) {
        return { ok: false, reason: 'overlap' };
      }
      const res = this.setSlotConfig(slotId, { offset: solved.offset });
      return { ...res, shifted: true };
    }
    return this.setSlotConfig(slotId, { offset: desired });
  }

  resetSlotOffset(slotId) {
    if (!this.occupied.has(slotId)) return { ok: false };
    const solved = this.resolveNonOverlappingOffset(slotId, [0, 0, 0]);
    if (!solved.ok) return { ok: false, reason: 'overlap' };
    return this.setSlotConfig(slotId, { offset: solved.offset });
  }

  /** 将已放置乘客挪到另一个挂点，或与目标挂点上的乘客互换位置 */
  moveSlot(fromSlotId, toSlotId) {
    if (fromSlotId === toSlotId) return { ok: false, reason: 'same' };
    if (!this.occupied.has(fromSlotId)) return { ok: false, reason: 'source_empty' };
    const dst = this.slotMap.get(toSlotId);
    if (!dst) return { ok: false, reason: 'unknown' };

    const srcPl = this.getPlacement(fromSlotId);
    if (this.occupied.has(toSlotId)) {
      const dstPl = this.getPlacement(toSlotId);
      const srcSlot = this.slotMap.get(fromSlotId);
      const dstAllowed = allowedPosesForSlot(dst);
      const srcAllowed = allowedPosesForSlot(srcSlot);
      const newDstPose = dstAllowed.includes(srcPl.pose) ? srcPl.pose : defaultPoseForSlot(dst);
      const newSrcPose = srcAllowed.includes(dstPl.pose) ? dstPl.pose : defaultPoseForSlot(srcSlot);
      if ((dst.parentSlotId === fromSlotId && !POSES[newSrcPose].canSupportChild)
        || (srcSlot.parentSlotId === toSlotId && !POSES[newDstPose].canSupportChild)) {
        return { ok: false, reason: 'parent_pose_blocked' };
      }
      this.placements.set(toSlotId, { ...dstPl, pose: newDstPose, yaw: srcPl.yaw });
      this.placements.set(fromSlotId, { ...srcPl, pose: newSrcPose, yaw: dstPl.yaw });
      const unloadedChildren = [];
      for (const id of [fromSlotId, toSlotId]) {
        const pl = this.getPlacement(id);
        if (!(POSES[pl.pose]?.canSupportChild ?? true)) {
          const kids = this.vehicle.slots.filter((c) => c.parentSlotId === id && this.occupied.has(c.id));
          for (const k of kids) unloadedChildren.push(...this.unloadSlot(k.id));
        }
        const m = this.slotMetrics(id);
        this.grip.set(id, m.gripMax);
        this.gripWarnings.delete(id);
      }
      this._updateDerived();
      return { ok: true, swapped: true, unloadedChildren };
    }

    // 移往空挂点：不能移动到依赖自己的子节点
    for (let parent = dst.parentSlotId; parent; parent = this.slotMap.get(parent)?.parentSlotId) {
      if (parent === fromSlotId) return { ok: false, reason: 'self_parent' };
    }
    const reason = this.loadBlockReason(toSlotId);
    if (reason) return { ok: false, reason };
    const solved = this.resolveNonOverlappingOffset(toSlotId, [0, 0, 0], [fromSlotId]);
    if (!solved.ok) return { ok: false, reason: 'overlap' };

    const unloadedChildren = this.unloadSlot(fromSlotId).filter((id) => id !== fromSlotId);
    const dstAllowed = allowedPosesForSlot(dst);
    const nextPose = dstAllowed.includes(srcPl.pose) ? srcPl.pose : defaultPoseForSlot(dst);
    this.loadSlot(toSlotId, { pose: nextPose, yaw: srcPl.yaw, offset: solved.offset });
    return { ok: true, swapped: false, unloadedChildren };
  }

  cycleSlotPose(slotId) {
    if (!this.occupied.has(slotId)) return { ok: false, unloadedChildren: [] };
    const s = this.slotMap.get(slotId);
    const allowed = allowedPosesForSlot(s);
    const cur = this.getPlacement(slotId).pose;
    const next = allowed[(allowed.indexOf(cur) + 1) % allowed.length];
    return this.setSlotConfig(slotId, { pose: next });
  }

  rotateSlotYaw(slotId, step = 1) {
    if (!this.occupied.has(slotId)) return { ok: false, unloadedChildren: [] };
    const cur = normalizeYaw(this.getPlacement(slotId).yaw);
    const idx = Math.max(0, FACINGS.findIndex((f) => Math.abs(f.yaw - cur) < 0.05));
    const nextIdx = (idx + step + FACINGS.length * 4) % FACINGS.length;
    return this.setSlotConfig(slotId, { yaw: FACINGS[nextIdx].yaw });
  }

  exportLayout() {
    return this.occupiedSlots().map((s) => {
      const pl = this.getPlacement(s.id);
      return {
        slotId: s.id,
        pose: pl.pose,
        yaw: pl.yaw,
        offset: [...(pl.offset ?? [0, 0, 0])],
      };
    });
  }

  unloadAll() {
    const out = this.vehicle.slots.filter((s) => this.occupied.has(s.id));
    this.occupied.clear();
    this.placements.clear();
    this.grip.clear();
    this.gripWarnings.clear();
    this._updateDerived();
    return out;
  }

  isOccupied(slotId) {
    return this.occupied.has(slotId);
  }

  occupiedSlots() {
    return this.vehicle.slots.filter((s) => this.occupied.has(s.id));
  }

  gripOf(slotId) {
    return this.grip.get(slotId) ?? 0;
  }

  stateOf(slotId) {
    return this.gripWarnings.has(slotId) ? 'flag' : 'normal';
  }

  /** 该挂点的“人肉旗帜”视觉强度 0~1 */
  flagAmount(slotId) {
    return this.gripWarnings.get(slotId)?.amount ?? 0;
  }

  gripWarning(slotId) {
    return this.gripWarnings.get(slotId) ?? null;
  }

  /** 剩余可载客挂点（外挂优先） */
  freeOuterSlots() {
    return this.vehicle.slots.filter((s) => s.tier === 3 && this.canLoad(s.id));
  }

  attachHitchhiker(config = {}) {
    const outer = this.freeOuterSlots();
    if (outer.length) return this.loadSlot(outer[0].id, config);
    return this.loadNext(config);
  }

  /** 站台实时物理体检指标（供 HUD 展示左右平衡/车高/车宽/稳固度/风格倍率） */
  getDiagnostics(features = {}) {
    const widths = this.sideWidths();
    const maxSide = Math.max(widths.left, widths.right);
    const totalWidth = widths.left + widths.right;
    const balanceVal = clamp(this.com.x / Math.max(0.45, this.vehicle.baseHalfWidth), -1, 1);
    const balanceLabel = Math.abs(balanceVal) < 0.22 ? '平衡' : `偏${vehicleSideName(balanceVal)}`;
    const balanceRisk = Math.abs(balanceVal) >= 0.55 ? 'danger' : Math.abs(balanceVal) >= 0.28 ? 'warn' : 'ok';

    const clearance = 2.25;
    const heightRisk = !this.count
      ? 'ok'
      : this.topHeight > clearance + 0.01
        ? features.height
          ? 'danger'
          : 'warn'
        : 'ok';

    const widthExtra = maxSide - this.vehicle.baseHalfWidth;
    const widthRisk = widthExtra >= 0.52 ? 'danger' : widthExtra >= 0.22 ? 'warn' : 'ok';

    let stabilitySum = 0;
    let styleSum = 0;
    let standingCount = 0;
    let proneCount = 0;
    let outwardCount = 0;
    let backwardCount = 0;
    for (const id of this.occupied) {
      const m = this.slotMetrics(id);
      const slotStab = clamp((m.gripMax / 100) * (1.25 - m.centrifugalFactor * 0.45), 0.15, 1);
      stabilitySum += slotStab;
      styleSum += m.styleBonus;
      if (m.pose === 'stand') standingCount += 1;
      if (m.pose === 'prone') proneCount += 1;
      if (m.inwardDot < -0.4 && (m.slot.zone === 'left' || m.slot.zone === 'right')) outwardCount += 1;
      if (m.fv.z < -0.5) backwardCount += 1;
    }
    const stability = this.count ? Math.round((stabilitySum / this.count) * 100) : 100;
    const styleMultiplier = this.count ? Math.round((styleSum / this.count) * 100) / 100 : 1;

    return {
      balanceVal,
      balanceLabel,
      balanceRisk,
      topHeight: Math.round(this.topHeight * 100) / 100,
      heightRisk,
      totalWidth: Math.round(totalWidth * 100) / 100,
      leftWidth: Math.round(widths.left * 100) / 100,
      rightWidth: Math.round(widths.right * 100) / 100,
      widthRisk,
      stability,
      styleMultiplier,
      standingCount,
      proneCount,
      outwardCount,
      backwardCount,
      com: { ...this.com },
    };
  }

  /** 消耗一次弹力绑货绳护盾，保住本应掉落的乘客 */
  tryConsumeBungeeShield(reason) {
    if (this.bungeeShield > 0) {
      this.bungeeShield -= 1;
      for (const id of this.occupied) {
        const m = this.slotMetrics(id);
        this.grip.set(id, m.gripMax);
      }
      this.gripWarnings.clear();
      this.events.push({ type: 'bungee_save', reason });
      return true;
    }
    return false;
  }

  /** 每帧推进动力学。非模拟态（站台摆位 / 非模拟模式）下车体保持水平静止、不耗抓握不甩人 */
  update(dt, input = {}) {
    const { vehicle } = this;
    const ducking = !!input.ducking;
    const turbo = !!input.turbo;
    const bungee = !!input.bungee;
    const balloon = !!input.balloon;
    this.ducking = ducking;
    this.turbo = turbo;
    this.bungee = bungee;
    this.balloon = balloon;

    if (!this.physicsActive) {
      this.accel = 0;
      this.latAccel = 0;
      this.suspension = lerp(this.suspension, 0, clamp(dt * 12, 0, 1));
      this.roll = lerp(this.roll, 0, clamp(dt * 12, 0, 1));
      this.wheelie = lerp(this.wheelie, 0, clamp(dt * 12, 0, 1));
      this._updateDerived();
      this.lateralDrift = 0;
      return;
    }

    this.accel = input.accel ?? 0;
    const commandedLat = input.latAccel ?? 0;
    this.latAccel = lerp(this.latAccel, commandedLat, clamp(dt * 9, 0, 1));
    this._updateDerived();

    // 避震弹簧（临界阻尼近似）
    this.suspension = lerp(this.suspension, this.suspensionTarget, clamp(dt * 7, 0, 1));

    // 侧倾：横向加速度 + 3D 重心左右偏心（气球减重时侧倾大幅降低）
    const load = this.sideLoad();
    const imbalance = (load.right - load.left) / PASSENGER_MASS;
    const massRatio = this.totalMass / vehicle.emptyMass;
    const heightFactor = Math.pow(Math.max(1.2, this.com.y * 1.45) / 1.8, 1.15);
    const balloonFactor = balloon ? 0.55 : 1;
    const rollTarget = clamp(
      (this.latAccel * 0.011 * heightFactor * Math.pow(massRatio, 0.6) + imbalance * 0.036) * balloonFactor,
      -0.42,
      0.42,
    );
    this.roll = lerp(this.roll, rollTarget, clamp(dt * 6, 0, 1));

    // 翘头：加速 + 重心偏后
    const rearBias = this.occupied.size
      ? 1 + this.count * 0.05 + clamp(-this.com.z * 0.35, -0.25, 0.45) + (this.vehicle.id === 'escooter' ? 0.15 : 0)
      : 0.6;
    this.wheelieTarget = clamp(
      ((input.accel ?? 0) / vehicle.accel) * this.loadRatio * vehicle.wheelieBias * rearBias * balloonFactor +
        (turbo ? 0.18 : 0),
      0,
      1,
    );
    this.wheelie = lerp(this.wheelie, this.wheelieTarget, clamp(dt * 5, 0, 1));

    // 抓握
    const turnDir = Math.sign(commandedLat);
    const stress = Math.max(0, this.latAccel * turnDir - CENTRIFUGAL_THRESHOLD) * (balloon ? 0.45 : 1);
    const locked = ducking || turbo || bungee;
    const reason = input.slipping ? 'slip' : 'centrifugal';
    for (const id of [...this.occupied]) {
      if (!this.isOccupied(id)) continue;
      const m = this.slotMetrics(id);
      const s = m.slot;
      let grip = this.grip.get(id) ?? m.gripMax;
      const exposed = s.zone === 'left' ? turnDir > 0
        : s.zone === 'right' ? turnDir < 0
          : s.layer >= 2 || s.tier >= 3 || s.zone === 'roof' || m.pose === 'stand';
      if (locked || !exposed || stress < 0.01) {
        this.gripWarnings.delete(id);
        this.grip.set(id, Math.min(m.gripMax, grip + m.gripMax * (locked ? 0.85 : 0.55) * dt));
        continue;
      }

      grip = Math.max(0, grip - stress * m.centrifugalFactor * 8.5 * dt);
      this.grip.set(id, grip);
      const hold = grip / m.gripMax;
      if (hold <= WARN_GRIP_RATIO) {
        const side = -turnDir;
        const previous = this.gripWarnings.get(id);
        const seconds = (previous?.side === side && previous.reason === reason ? previous.seconds : 0) + dt;
        this.gripWarnings.set(id, { side, reason, seconds, amount: 0.28 + 0.72 * (1 - hold / WARN_GRIP_RATIO) });
        if (grip === 0 && seconds >= GRIP_WARNING_SECONDS) this.detach(id, reason, { side });
      } else {
        this.gripWarnings.delete(id);
      }
    }
    this._updateDerived();
  }

  /** 追尾/急刹：向前惯性优先甩车头趴卧与站立/朝后未抓稳者 */
  applyRearImpact(severity, maxCount = 2) {
    if (!this.physicsActive) return [];
    const detachCount = severity >= 18 ? Math.min(3, maxCount + 1) : maxCount;
    const candidates = [...this.occupied]
      .map((id) => this.slotMetrics(id))
      .filter((m) => (m.slot.tier >= 2 || m.pose === 'stand')
        && (ZONE_PRIORITY_FRONT[m.slot.zone] ?? 0) >= 0.5 && severity >= 9 + 4 * m.rearResist)
      .sort((a, b) => {
        const pa = ZONE_PRIORITY_FRONT[a.slot.zone] * 40 / a.rearResist + (100 - this.gripOf(a.slot.id));
        const pb = ZONE_PRIORITY_FRONT[b.slot.zone] * 40 / b.rearResist + (100 - this.gripOf(b.slot.id));
        return pb - pa;
      });
    if (detachCount > 0 && candidates.length && this.tryConsumeBungeeShield('rear')) return [];
    for (const id of [...this.occupied]) {
      const m = this.slotMetrics(id);
      if (m.slot.tier === 2 || m.slot.tier === 3 || m.pose === 'stand') {
        const loss = Math.max(0, severity - 3) * 0.6 * (0.5 + m.centrifugalFactor) / m.rearResist;
        this.grip.set(id, Math.max(m.gripMax * 0.15, this.gripOf(id) - loss));
      }
    }
    const detached = [];
    for (let i = 0; i < Math.min(detachCount, candidates.length); i += 1) {
      detached.push(...this.detach(candidates[i].slot.id, 'forward', { forward: true }));
    }
    return detached;
  }

  /** 侧面刮蹭：只刮掉擦碰那一侧的外挂（最宽/朝外伸腿的优先被刮飞） */
  applySideImpact(side, maxCount = Infinity, severity = 12, contactIds = null) {
    if (!this.physicsActive) return [];
    const contacted = contactIds && new Set(contactIds);
    const sideSlots = [...this.occupied]
      .map((id) => this.slotMetrics(id))
      .filter((m) => m.slot.zone === side && (!contacted || contacted.has(m.slot.id)))
      .sort(
        (a, b) =>
          b.widthExpand - a.widthExpand ||
          b.slot.tier - a.slot.tier ||
          Math.abs(b.slot.localPos[2]) - Math.abs(a.slot.localPos[2]),
      );
    const limit = severity >= 12 ? Math.min(maxCount, sideSlots.length) : 0;
    if (limit > 0 && this.tryConsumeBungeeShield('side')) return [];
    const detached = [];
    for (let i = 0; i < limit; i += 1) {
      detached.push(...this.detach(sideSlots[i].slot.id, 'side', { side: side === 'left' ? -1 : 1, severity }));
    }
    for (const m of sideSlots) {
      if (this.isOccupied(m.slot.id)) {
        this.grip.set(m.slot.id, Math.max(m.gripMax * 0.15, this.gripOf(m.slot.id) - severity));
      }
    }
    return detached;
  }

  /** 颠簸/重落地：车尾悬空位、站立姿态与骑肩第 2 层优先弹飞（按住 S 或绑绳可稳住） */
  hasLandingRisk(speed) {
    if (!this.physicsActive || this.ducking || this.bungee || speed * (this.balloon ? 0.5 : 1) < HEAVY_LANDING_SPEED) {
      return false;
    }
    return this.occupiedSlots().some((slot) => isExposedOnLanding(this.slotMetrics(slot)));
  }

  applyVerticalImpact(speed, ducking = this.ducking) {
    if (!this.physicsActive || ducking || this.bungee) return [];
    const severity = Math.max(0, speed) * (this.balloon ? 0.5 : 1);
    const detached = [];
    const candidates = [...this.occupied]
      .map((id) => this.slotMetrics(id))
      .filter(isExposedOnLanding)
      .sort((a, b) => {
        const pa =
          ((ZONE_PRIORITY_VERTICAL[a.slot.zone] ?? 1.6) * 40) / a.verticalResist + (100 - this.gripOf(a.slot.id));
        const pb =
          ((ZONE_PRIORITY_VERTICAL[b.slot.zone] ?? 1.6) * 40) / b.verticalResist + (100 - this.gripOf(b.slot.id));
        return pb - pa;
      });
    const limit = severity >= 8.5 ? 2 : severity >= HEAVY_LANDING_SPEED ? 1 : 0;
    for (let i = 0; i < Math.min(limit, candidates.length); i += 1) {
      const m = candidates[i];
      detached.push(...this.detach(m.slot.id, 'vertical', { severity }));
    }
    for (const id of this.occupied) {
      const m = this.slotMetrics(id);
      if (isExposedOnLanding(m)) {
        this.grip.set(id, Math.max(m.gripMax * 0.15, this.gripOf(id) - (severity * 2.4) / m.verticalResist));
      }
    }
    return detached;
  }

  /** 限高杆/晾衣绳横扫：按每个乘客当前姿态的有效头顶高度判定 */
  applyHeightSweep(barBottom, contactIds = null) {
    if (!this.physicsActive) return [];
    const detached = [];
    const hits = contactIds ?? [...this.occupied].filter((id) => {
      const m = this.slotMetrics(id);
      return (this.ducking ? m.duckHeight : m.height) > barBottom;
    });
    for (const id of hits) {
      detached.push(...this.detach(id, 'height'));
    }
    return detached;
  }

  /** 神牛硬撞：甩飞前排与车顶 2~3 人 */
  applyCowHit(approachSpeed) {
    if (!this.physicsActive || approachSpeed < 12) return [];
    if (this.tryConsumeBungeeShield('cow')) return [];
    const detached = [];
    const candidates = [...this.occupied]
      .map((id) => this.slotMetrics(id))
      .filter((m) => m.slot.tier >= 2 || m.pose === 'stand')
      .sort((a, b) => {
        const pa = (ZONE_PRIORITY_FRONT[a.slot.zone] ?? 0) / a.rearResist + a.slot.layer;
        const pb = (ZONE_PRIORITY_FRONT[b.slot.zone] ?? 0) / b.rearResist + b.slot.layer;
        return pb - pa;
      });
    for (let i = 0; i < Math.min(3, candidates.length); i += 1) {
      detached.push(...this.detach(candidates[i].slot.id, 'cow', { forward: true, heavy: true }));
    }
    return detached;
  }

  /**
   * 脱手核心：移除挂点并递归判定链式连带（抱住/骑在支撑者身上的后续乘客被拔萝卜带走）
   * @returns 本次连带掉落的全部事件
   */
  detach(slotId, reason = 'manual', opts = {}) {
    if (!this.occupied.has(slotId)) return [];
    const s = this.slotMap.get(slotId);
    const placement = this.getPlacement(slotId);
    const localPos = this.slotLocalPos(slotId);
    const warning = this.gripWarnings.get(slotId);
    const impulse = opts.parentImpulse
      ? { x: opts.parentImpulse.x * 0.82, y: opts.parentImpulse.y + 0.55, z: opts.parentImpulse.z * 0.82 }
      : this._impulseFor(reason, s, opts);
    this.occupied.delete(slotId);
    this.placements.delete(slotId);
    const gripAtFall = this.grip.get(slotId) ?? 0;
    this.grip.delete(slotId);
    this.gripWarnings.delete(slotId);
    const event = {
      type: 'detach',
      slotId,
      slot: s,
      placement,
      reason,
      cause: opts.cause ?? reason,
      parentSlotId: opts.parentOf ?? null,
      gripAtFall,
      warningSeconds: warning?.seconds ?? 0,
      outwardLean: warning ? -warning.side * warning.amount * 0.76 : 0,
      localPos,
      impulse,
      chain: reason === 'chain',
    };
    this.events.push(event);
    const out = [event];

    const children = this.vehicle.slots.filter(
      (c) => c.parentSlotId === slotId && this.occupied.has(c.id),
    );
    for (const c of children) {
      const chainEvents = this.detach(c.id, 'chain', { parentOf: slotId, cause: event.cause, parentImpulse: impulse });
      out.push(...chainEvents);
    }
    this._updateDerived();
    return out;
  }

  _impulseFor(reason, s, opts) {
    const base = { x: 0, y: 1.6, z: 0 };
    switch (reason) {
      case 'forward':
        base.z = 3.2;
        base.y = 2.4;
        break;
      case 'side':
        base.x = (opts.side ?? 0) * 3.6;
        base.y = 2.0;
        break;
      case 'vertical':
        base.y = 3.6;
        base.x = (s.zone === 'left' ? -1 : s.zone === 'right' ? 1 : 0) * 1.5;
        break;
      case 'height':
        base.y = 1.2;
        base.z = -2.4;
        break;
      case 'cow':
        base.z = 4.2;
        base.y = 3.0;
        break;
      case 'centrifugal':
      case 'slip':
        base.x = (opts.side ?? 1) * 3.4;
        base.y = 2.2;
        break;
      default:
        base.y = 2.2;
    }
    return base;
  }

  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  /** 当前有效高度（含 S 趴平；不含车身） */
  effectiveHeight() {
    return this.ducking ? this.duckTopHeight : this.topHeight;
  }

  /** 拾取外扩：外挂与朝外抱挂乘客伸手捞车道边缘钞票 */
  pickupReach() {
    const w = this.sideWidths();
    const extra = Math.max(0, w.left - this.vehicle.baseHalfWidth, w.right - this.vehicle.baseHalfWidth);
    let poseBonus = 0;
    for (const id of this.occupied) {
      const m = this.slotMetrics(id);
      if (m.reachBonus > poseBonus) poseBonus = m.reachBonus;
    }
    return 0.9 + extra * 0.7 + poseBonus * 0.65;
  }
}
