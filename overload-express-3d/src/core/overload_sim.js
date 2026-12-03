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
} from './vehicles.js';
import { getArchetype } from './comedy_systems.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

export const DUCK_HEIGHT_REDUCTION = 0.65;
export const DUCK_WIDTH_FACTOR = 0.7;
export const OFFSET_LIMITS = { x: 0.56, yMin: -0.18, yMax: 0.45, z: 0.56 };
export const BODY_SEP_XZ = 0.30; // 同层乘客最小水平中心间距（米），防止穿模重叠
export const BODY_SEP_Y = 0.42; // 叠层乘客最小垂直间距（米）
const CENTRIFUGAL_THRESHOLD = 12; // m/s²，低于此值不消耗抓握
const GRACE_TIME = 0.75;
const CHAIN_DELAY = 0.12;
const REGEN = 22;
const DUCK_TURBO_REGEN = 25;

const ZONE_PRIORITY_FRONT = { front: 3, roof: 2.6, shoulder: 2.6, rear: 2.2, inside: 0.5 };
const ZONE_PRIORITY_VERTICAL = { shoulder: 3, roof: 2.8, rear: 2.4, front: 1.2, inside: 0.4 };

export function shoulderTopForPose(pose) {
  if (pose === 'stand') return 0.94;
  if (pose === 'cling') return 0.86;
  if (pose === 'prone') return 0.34;
  return 0.56; // sit
}

export class OverloadSim {
  constructor(vehicle) {
    this.vehicle = vehicle;
    this.slotMap = new Map(vehicle.slots.map((s) => [s.id, s]));
    this.occupied = new Set();
    this.placements = new Map(); // slotId -> { pose, yaw, offset, archetype }
    this.grip = new Map();
    this.gripState = new Map(); // normal | flag | grace
    this.grace = new Map();
    this.pendingChain = new Map();
    this.straightTime = 0;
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
    this.systemCom = { x: 0, y: vehicle.baseHeight * 0.38, z: 0 };
    this.links = [];
    this.riderLinkMap = new Map();
    this.lateralDrift = 0;
    this.events = [];
    this._updateDerived();
  }

  setPhysicsActive(active) {
    this.physicsActive = !!active;
    if (!this.physicsActive) {
      this.grace.clear();
      this.pendingChain.clear();
      this.straightTime = 0;
      this.latAccel = 0;
      this.accel = 0;
      this.lateralDrift = 0;
      for (const id of this.occupied) {
        const m = this.slotMetrics(id);
        this.grip.set(id, m.gripMax);
        this.gripState.set(id, 'normal');
      }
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
    return this.vehicle.emptyMass + this.passengerMass * (this.balloon ? 0.45 : 1);
  }

  get loadRatio() {
    return this.count / this.capacity;
  }

  getPlacement(slotId) {
    const p = this.placements.get(slotId);
    if (p) return p;
    const s = this.slotMap.get(slotId);
    return {
      pose: s ? defaultPoseForSlot(s) : 'sit',
      yaw: s ? normalizeYaw(s.faceYaw) : 0,
      offset: [0, 0, 0],
      archetype: 'normal',
    };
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

  /**
   * 实体支撑面重力落地求解器：
   * 将任意局部坐标 (x, z, desiredY) 精确落到车体实体几何面（座椅/油箱/货架/脚踏板/顶棚）
   * 或下方乘客的真实肩顶上，杜绝拖出车外或在空中悬空。
   */
  groundLocalPos(x, z, desiredY = 0.85, ignoreSlotId = null) {
    // 1. 若位于某位下方可承重乘客正上方，精准落到其当前姿势的真实肩顶
    let bestShoulder = null;
    let bestHDist = Infinity;
    for (const id of this.occupied) {
      if (id === ignoreSlotId) continue;
      const pl = this.getPlacement(id);
      if (!(POSES[pl.pose]?.canSupportChild ?? true)) continue;
      const p = this.slotLocalPos(id);
      const hd = Math.hypot(x - p[0], z - p[2]);
      if (hd < 0.36 && desiredY >= p[1] + 0.34 && hd < bestHDist) {
        bestHDist = hd;
        bestShoulder = [x, Math.round((p[1] + shoulderTopForPose(pl.pose)) * 1000) / 1000, z];
      }
    }
    if (bestShoulder) return { pos: bestShoulder, surface: 'rider_shoulder', clamped: false };

    const surfaces = this.vehicle.supportSurfaces ?? [];
    if (!surfaces.length) return { pos: [x, desiredY, z], surface: 'none', clamped: false };

    // 2. 查找直接覆盖 (x, z) 的实体支撑面，优先匹配高度最接近 desiredY 的表面
    let covered = null;
    let coveredScore = Infinity;
    for (const sf of surfaces) {
      if (x >= sf.minX - 0.04 && x <= sf.maxX + 0.04 && z >= sf.minZ - 0.04 && z <= sf.maxZ + 0.04) {
        const dy = Math.abs(sf.topY - desiredY);
        const abovePenalty = sf.topY > desiredY + 0.32 ? 1.2 : 0;
        const score = dy + abovePenalty;
        if (score < coveredScore) {
          coveredScore = score;
          covered = sf;
        }
      }
    }
    if (covered) {
      return {
        pos: [
          clamp(x, covered.minX, covered.maxX),
          covered.topY,
          clamp(z, covered.minZ, covered.maxZ),
        ],
        surface: covered.name,
        clamped: false,
      };
    }

    // 3. 若超出所有车体实体支撑面，回吸到最近实体踏板/座椅边缘并落到其顶面，杜绝悬空
    let nearest = surfaces[0];
    let bestDist = Infinity;
    let bestPt = [x, surfaces[0].topY, z];
    for (const sf of surfaces) {
      const cx = clamp(x, sf.minX, sf.maxX);
      const cz = clamp(z, sf.minZ, sf.maxZ);
      const d = Math.hypot(cx - x, cz - z) + Math.abs(sf.topY - desiredY) * 0.35;
      if (d < bestDist) {
        bestDist = d;
        nearest = sf;
        bestPt = [cx, sf.topY, cz];
      }
    }
    return { pos: bestPt, surface: nearest.name, clamped: true };
  }

  /** 返回用于 3D 渲染的精确贴合坐标（2 层骑肩实时锁在下方乘客真实肩顶，绝不悬空） */
  getRenderLocalPos(slotId) {
    const pos = this.slotLocalPos(slotId);
    const link = this.riderLinkMap.get(slotId);
    if (link?.support?.kind === 'rider' && this.occupied.has(link.support.targetId)) {
      const baseId = link.support.targetId;
      const basePos = this.slotLocalPos(baseId);
      const basePose = this.getPlacement(baseId).pose;
      const shoulderY = basePos[1] + shoulderTopForPose(basePose);
      return [pos[0], shoulderY, pos[2]];
    }
    return pos;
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
      if (this.vehicle.driver && this._positionsOverlap(pa, this.vehicle.driver.seat)) pairs.push([ids[i], 'driver']);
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
    // 掠过驾驶座时贴着圆形边界滑动，保留拖动方向和高度。
    const seat = this.vehicle.driver?.seat;
    if (seat && this._positionsOverlap(desiredPos, seat)) {
      const dx = desiredPos[0] - seat[0], dz = desiredPos[2] - seat[2];
      const distance = Math.hypot(dx, dz);
      if (distance > 0.001) {
        const shift = (BODY_SEP_XZ + 0.008) / distance - 1;
        const tangent = this._clampOffset([baseOff[0] + dx * shift, baseOff[1], baseOff[2] + dz * shift]);
        if (!this._conflictsAt(this.slotLocalPos(slotId, tangent), ignore)) {
          return { ok: true, offset: tangent, shifted: true };
        }
      }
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
    const arch = getArchetype(pl.archetype);
    const standGripMult = (pl.pose === 'stand' ? arch.standGripMult : undefined) ?? 1;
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

    const height = Math.max(1.05, s.heightLevel + (poseDef.heightDelta - defPose.heightDelta) + dy);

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
      Math.round(s.gripMax * (poseDef.gripMult / defPose.gripMult) * (1 + inwardDelta * 0.08)
        * arch.gripMult * standGripMult),
      25,
      arch.id === 'normal' ? 135 : 160,
    );
    const centrifugalFactor = Math.max(
      0.05,
      s.centrifugalFactor * (poseDef.cfMult / defPose.cfMult) * (1 - inwardDelta * 0.18),
    ) * arch.cfMult / Math.max(1, standGripMult);
    const rearResist = clamp(poseDef.rearResist * (1 + (fv.z - defFv.z) * 0.2), 0.4, 1.6);
    const verticalResist = clamp(poseDef.verticalResist * (1 + Math.max(0, inwardDot) * 0.1), 0.4, 1.6)
      * (arch.verticalResist ?? 1);
    const reachBonus =
      poseDef.reachBonus + (inwardDot < -0.4 && (s.zone === 'left' || s.zone === 'right') ? 0.35 : 0);
    const styleBonus = (
      poseDef.styleBonus +
      (inwardDot < -0.4 && s.tier >= 2 ? 0.25 : 0) +
      (fv.z < -0.5 && s.zone !== 'front' ? 0.15 : 0)
    ) * arch.styleBonus;

    const comX = s.localPos[0] + dx + fv.x * 0.16;
    const comY = s.localPos[1] + dy + 0.5 + poseDef.comYDelta;
    const comZ = s.localPos[2] + dz + fv.z * 0.16;

    return {
      slot: s,
      pose: pl.pose,
      yaw: pl.yaw,
      offset: [dx, dy, dz],
      archetype: arch.id,
      mass: arch.mass,
      poseDef,
      fv,
      inwardDot,
      height,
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
    let topHeight = v.baseHeight;
    let comX = 0;
    let comY = 0;
    let comZ = 0;
    let heightSum = 0;
    let passengerMass = 0;
    for (const id of this.occupied) {
      const m = this.slotMetrics(id);
      passengerMass += m.mass;
      topHeight = Math.max(topHeight, m.height);
      heightSum += m.height;
      // 以标准乘客为单位加权，等重时沿用原重心计算。
      const weight = m.mass / PASSENGER_MASS;
      comX += m.comX * weight;
      comY += m.comY * weight;
      comZ += m.comZ * weight;
    }
    this.passengerMass = passengerMass;
    this.suspensionTarget = clamp(this.totalMass / (v.emptyMass * 3.2), 0, 1) * v.maxCompress;
    if (this.balloon) this.suspensionTarget *= 0.45;
    this.topHeight = topHeight;
    const n = this.occupied.size;
    this.comHeight = n ? heightSum / n : v.baseHeight;
    const massUnits = passengerMass / PASSENGER_MASS;
    this.com = massUnits
      ? { x: comX / massUnits, y: comY / massUnits, z: comZ / massUnits }
      : { x: 0, y: v.baseHeight * 0.5, z: 0 };

    // 真实整车+司机+乘客质量加权 3D 重心（用于两轮/三轮倾覆力矩与站台 3D 重心球投影）
    const driverMass = v.driver ? 70 : 0;
    const dSeat = v.driver?.seat ?? [0, v.baseHeight * 0.5, 0];
    const vehY = v.baseHeight * 0.34;
    const effScale = this.balloon ? 0.45 : 1;
    const totalW = v.emptyMass + driverMass + passengerMass * effScale;
    const sysX = (driverMass * dSeat[0] + comX * PASSENGER_MASS * effScale) / Math.max(1, totalW);
    const sysY = (v.emptyMass * vehY + driverMass * (dSeat[1] + 0.42) + comY * PASSENGER_MASS * effScale) / Math.max(1, totalW);
    const sysZ = (driverMass * dSeat[2] + comZ * PASSENGER_MASS * effScale) / Math.max(1, totalW);
    this.systemCom = { x: sysX, y: sysY, z: sysZ };

    // 动态计算角色与车架/司机/邻近乘客之间的 3D 支撑与抓握连接图（人链互锁/踩肩叠罗汉/独立杂技站立）
    this.computeLinks();

    // 左右严重偏心时产生轻度跑偏感（气球减重时大幅削弱）
    const effectiveMass = passengerMass * effScale;
    const massWeight = clamp(effectiveMass / (v.emptyMass + passengerMass), 0, 0.8);
    const rawDrift = Math.abs(this.com.x) > 0.16 ? this.com.x * 2.1 * massWeight : 0;
    this.lateralDrift = clamp(rawDrift, -1.65, 1.65);
  }

  /**
   * 动态求解所有在车乘客的 3D 物理连接与零重叠环抱关系：
   * - support：脚部支撑（车架 或 下方乘客双肩）
   * - handhold：手部抓握 / 抱团（前后抱腰 / 并排抱团 / 扶司机肩 / 搭乘客肩互锁 / 抓车架 / 独立杂技）
   * - hug：双臂绕壳环抱几何锚点（严格绕开对方躯干硬壳，绝不穿模）
   */
  computeLinks() {
    const v = this.vehicle;
    const links = [];
    const map = new Map();
    const riders = [];
    for (const id of this.occupied) {
      const m = this.slotMetrics(id);
      const pos = this.slotLocalPos(id);
      const chestY = pos[1] + (m.pose === 'stand' ? 0.92 : m.pose === 'prone' ? 0.28 : 0.48);
      const waistY = pos[1] + (m.pose === 'stand' ? 0.68 : m.pose === 'prone' ? 0.22 : 0.34);
      const shoulderY = pos[1] + (m.pose === 'stand' ? 1.12 : m.pose === 'prone' ? 0.34 : 0.62);
      const torsoR = m.archetype === 'gymbro' ? 0.22 : 0.175;
      riders.push({
        id,
        m,
        pos,
        torsoR,
        chest: [pos[0], chestY, pos[2]],
        waist: [pos[0], waistY, pos[2]],
        shoulder: [pos[0], shoulderY, pos[2]],
      });
    }
    const driverSeat = v.driver?.seat ?? null;
    const driverShoulder = driverSeat ? [driverSeat[0], driverSeat[1] + 0.54, driverSeat[2] - 0.06] : null;
    const driverWaist = driverSeat ? [driverSeat[0], driverSeat[1] + 0.32, driverSeat[2] + 0.02] : null;
    const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const hugPairs = [];
    const hugPairKeys = new Set();

    const tryBuildHug = (r, targetId, targetKind, targetPos, targetWaist, targetShoulder, targetR) => {
      if (r.m.pose === 'prone') return null;
      const dx = targetPos[0] - r.pos[0];
      const dy = targetPos[1] - r.pos[1];
      const dz = targetPos[2] - r.pos[2];
      const hDist = Math.hypot(dx, dz);
      // 严守核心硬壳不重叠，同时处于手臂环抱包络内
      if (hDist < BODY_SEP_XZ - 0.015 || hDist > 0.68 || Math.abs(dy) > 0.36) return null;

      // 1. 前后抱腰：后方乘客紧贴前人背部，双臂从两侧外缘环抱腰部（绝不穿胸）
      if (dz >= 0.12 && Math.abs(dx) <= 0.28 && hDist <= 0.64) {
        const wrapX = targetR + 0.05;
        const wy = targetWaist[1];
        const wz = targetWaist[2] + 0.03;
        return {
          type: 'waist_hug',
          targetId,
          targetKind,
          label: targetKind === 'driver' ? '🤝 抱紧司机腰' : '🤝 前后抱腰',
          leftTarget: [targetPos[0] - wrapX, wy, wz],
          rightTarget: [targetPos[0] + wrapX, wy, wz],
          toPos: [targetPos[0], wy, targetPos[2] - targetR],
          cfMult: 0.65,
          styleBonus: 0.14,
          score: hDist * 0.72,
        };
      }
      // 2. 并排勾肩抱团：两人同排贴肩不穿模，内侧手臂绕到对方后背/肩膀互锁
      if (Math.abs(dx) >= 0.28 && Math.abs(dx) <= 0.64 && Math.abs(dz) <= 0.34 && targetKind === 'rider') {
        const toward = Math.sign(dx); // +1 表示目标在右侧
        const sy = targetShoulder[1] - 0.04;
        const wrapPos = [targetPos[0] + toward * 0.06, sy, targetPos[2] - 0.13];
        return {
          type: 'shoulder_hug',
          targetId,
          targetKind,
          label: '🫶 并排抱团',
          side: toward,
          leftTarget: toward < 0 ? wrapPos : null,
          rightTarget: toward > 0 ? wrapPos : null,
          toPos: wrapPos,
          cfMult: 0.70,
          styleBonus: 0.15,
          score: hDist * 0.78,
        };
      }
      return null;
    };

    for (const r of riders) {
      // 1. 支撑连接（脚踩谁：仅 layer >= 2 骑肩/叠层才算踩在下方乘客肩顶，layer 1 坐姿/侧挂/尾架一律脚踩车体实体）
      let support = { kind: 'vehicle', targetId: 'chassis', label: '车体支撑', fromPos: r.pos, toPos: r.pos };
      let baseRider = null;
      if (r.m.slot.layer >= 2 && r.m.slot.parentSlotId && this.occupied.has(r.m.slot.parentSlotId)) {
        baseRider = riders.find((o) => o.id === r.m.slot.parentSlotId) ?? null;
      }
      if (!baseRider && r.m.slot.tier > 1 && r.m.slot.zone !== 'inside') {
        let bestDy = Infinity;
        for (const o of riders) {
          if (o.id === r.id) continue;
          const hDist = Math.hypot(r.pos[0] - o.pos[0], r.pos[2] - o.pos[2]);
          const dy = r.pos[1] - o.pos[1];
          if (hDist < 0.30 && dy >= 0.48 && dy < 1.05 && dy < bestDy) {
            bestDy = dy;
            baseRider = o;
          }
        }
      }
      if (baseRider) {
        support = {
          kind: 'rider',
          targetId: baseRider.id,
          label: '踩肩叠罗汉',
          fromPos: r.pos,
          toPos: baseRider.shoulder,
        };
        links.push({
          fromSlotId: r.id,
          toId: baseRider.id,
          toKind: 'rider',
          type: 'support',
          label: '踩肩叠罗汉',
          fromPos: r.pos,
          toPos: baseRider.shoulder,
        });
      }

      // 2. 优先检测「零重叠紧密环抱」与「搭肩互锁」
      let handhold = null;
      let hug = null;
      let bestScore = Infinity;

      if (driverSeat && driverWaist && driverShoulder) {
        const dHug = tryBuildHug(r, 'driver', 'driver', driverSeat, driverWaist, driverShoulder, 0.18);
        if (dHug && dHug.score < bestScore) {
          bestScore = dHug.score;
          hug = dHug;
          handhold = {
            kind: 'driver',
            targetId: 'driver',
            label: dHug.label,
            fromPos: r.chest,
            toPos: dHug.toPos,
            cfMult: dHug.cfMult,
            styleBonus: dHug.styleBonus,
            hugType: dHug.type,
          };
        } else {
          const d = dist3(r.chest, driverShoulder);
          const maxReach = r.m.pose === 'stand' ? 0.88 : 0.82;
          if (d <= maxReach && r.pos[1] <= driverSeat[1] + 0.85 && d * 0.92 < bestScore) {
            bestScore = d * 0.92;
            handhold = {
              kind: 'driver',
              targetId: 'driver',
              label: '扶司机肩',
              fromPos: r.chest,
              toPos: driverShoulder,
              cfMult: 0.80,
              styleBonus: 0.08,
            };
          }
        }
      }

      for (const o of riders) {
        if (o.id === r.id || o.id === support.targetId) continue;
        const rHug = tryBuildHug(r, o.id, 'rider', o.pos, o.waist, o.shoulder, o.torsoR);
        if (rHug && rHug.score < bestScore) {
          bestScore = rHug.score;
          hug = rHug;
          handhold = {
            kind: 'rider',
            targetId: o.id,
            label: rHug.label,
            fromPos: r.chest,
            toPos: rHug.toPos,
            cfMult: rHug.cfMult,
            styleBonus: rHug.styleBonus,
            hugType: rHug.type,
          };
          continue;
        }
        const d = dist3(r.chest, o.shoulder);
        const maxReach = r.m.pose === 'stand' ? 0.86 : 0.78;
        if (d <= maxReach) {
          const forwardBias = o.pos[2] >= r.pos[2] - 0.08 ? 0.92 : 1.04;
          const score = d * forwardBias;
          if (score < bestScore) {
            bestScore = score;
            hug = null;
            handhold = {
              kind: 'rider',
              targetId: o.id,
              label: '搭肩互锁',
              fromPos: r.chest,
              toPos: o.shoulder,
              cfMult: 0.82,
              styleBonus: 0.12,
            };
          }
        }
      }

      // 骑肩锁腿：上层双腿分跨下层脖颈外侧
      if (!hug && support.kind === 'rider') {
        hug = {
          type: 'piggyback_hug',
          targetId: support.targetId,
          targetKind: 'rider',
          label: '🪜 骑肩锁腿',
          leftTarget: null,
          rightTarget: null,
          toPos: support.toPos,
        };
      }

      // 没扶到人时：非高位独立站立则抓车架/行李架；高位无扶手站立则为真实印度阅兵独立杂技平衡
      if (!handhold) {
        if (r.m.pose === 'stand' && (r.m.slot.layer >= 2 || r.m.slot.zone === 'roof' || r.m.slot.zone === 'shoulder')) {
          handhold = {
            kind: 'none',
            targetId: null,
            label: '独立杂技平衡',
            fromPos: r.chest,
            toPos: null,
            cfMult: 1.15,
            styleBonus: 0.25,
          };
        } else {
          const chassisAnchor = [
            clamp(r.pos[0] * 0.55, -v.baseHalfWidth, v.baseHalfWidth),
            clamp(r.pos[1] + 0.26, 0.45, v.baseHeight + 0.18),
            clamp(r.pos[2] + 0.18, -v.length * 0.46, v.length * 0.46),
          ];
          handhold = {
            kind: 'chassis',
            targetId: 'chassis',
            label: r.m.pose === 'stand' ? '扎马步扶车架' : '紧抓车架',
            fromPos: r.chest,
            toPos: chassisAnchor,
            cfMult: 0.94,
            styleBonus: 0,
          };
        }
      }

      if (hug && (hug.type === 'waist_hug' || hug.type === 'shoulder_hug')) {
        const pairKey = [r.id, hug.targetId].sort().join('|');
        if (!hugPairKeys.has(pairKey)) {
          hugPairKeys.add(pairKey);
          hugPairs.push({ a: r.id, b: hug.targetId, type: hug.type, label: hug.label });
        }
        links.push({
          fromSlotId: r.id,
          toId: hug.targetId,
          toKind: hug.targetKind,
          type: 'hug',
          hugType: hug.type,
          label: hug.label,
          fromPos: r.chest,
          toPos: hug.toPos,
        });
      } else if (handhold.toPos) {
        links.push({
          fromSlotId: r.id,
          toId: handhold.targetId,
          toKind: handhold.kind,
          type: 'handhold',
          label: handhold.label,
          fromPos: handhold.fromPos,
          toPos: handhold.toPos,
        });
      }
      map.set(r.id, {
        support,
        handhold,
        hug,
        label: support.kind === 'rider'
          ? `${support.label} · ${handhold.label}`
          : handhold.label,
      });
    }

    this.links = links;
    this.hugPairs = hugPairs;
    this.riderLinkMap = map;
    return links;
  }

  /** 将已放置乘客一键磁吸贴近最近对象（司机或邻座）形成零重叠紧抱 */
  snapToHugOffset(slotId, preferredTargetId = null) {
    if (!this.occupied.has(slotId)) return { ok: false, reason: 'empty' };
    const s = this.slotMap.get(slotId);
    const curPos = this.slotLocalPos(slotId);
    const targets = [];
    if (this.vehicle.driver?.seat) {
      targets.push({ id: 'driver', pos: this.vehicle.driver.seat });
    }
    for (const id of this.occupied) {
      if (id !== slotId) targets.push({ id, pos: this.slotLocalPos(id) });
    }
    if (!targets.length) return { ok: false, reason: 'no_target' };
    targets.sort((a, b) => {
      if (preferredTargetId) {
        if (a.id === preferredTargetId) return -1;
        if (b.id === preferredTargetId) return 1;
      }
      const da = Math.hypot(a.pos[0] - curPos[0], (a.pos[1] - curPos[1]) * 1.4, a.pos[2] - curPos[2]);
      const db = Math.hypot(b.pos[0] - curPos[0], (b.pos[1] - curPos[1]) * 1.4, b.pos[2] - curPos[2]);
      return da - db;
    });
    const snug = BODY_SEP_XZ + 0.03; // 0.33m 严丝合缝且绝不穿模
    const ignore = new Set([slotId]);
    for (const t of targets) {
      const candidates = [
        // 优先紧贴对方正后方（前后抱腰）
        [t.pos[0], t.pos[1], t.pos[2] - snug],
        // 其次左右并排贴肩抱团
        [t.pos[0] - snug, t.pos[1], t.pos[2]],
        [t.pos[0] + snug, t.pos[1], t.pos[2]],
        // 若自己在前方则贴紧前侧
        [t.pos[0], t.pos[1], t.pos[2] + snug],
      ];
      for (const cand of candidates) {
        const grounded = this.groundLocalPos(cand[0], cand[2], cand[1], slotId).pos;
        const off = this._clampOffset([grounded[0] - s.localPos[0], grounded[1] - s.localPos[1], grounded[2] - s.localPos[2]]);
        const realPos = this.slotLocalPos(slotId, off);
        const hDist = Math.hypot(realPos[0] - t.pos[0], realPos[2] - t.pos[2]);
        if (hDist >= BODY_SEP_XZ - 1e-4 && hDist <= 0.62 && !this._conflictsAt(realPos, ignore)) {
          const faceYaw = Math.atan2(t.pos[0] - realPos[0], t.pos[2] - realPos[2]);
          const snappedYaw = normalizeYaw(Math.round(faceYaw / (Math.PI / 2)) * (Math.PI / 2));
          const res = this.setSlotConfig(slotId, { offset: off, yaw: snappedYaw });
          if (res.ok) {
            return { ok: true, targetId: t.id, hug: this.linkInfoOf(slotId)?.hug ?? null, placement: res.placement };
          }
        }
      }
    }
    return { ok: false, reason: 'no_space' };
  }

  linkInfoOf(slotId) {
    return this.riderLinkMap.get(slotId) ?? null;
  }

  /** 返回 3D 重心、稳定支撑区与全部对象连接，供物理力矩与 UE 视口实时可视化 */
  getStabilityReport() {
    const v = this.vehicle;
    const supportHalfWidth = v.supportHalfWidth ?? (v.wheelCount === 2 ? 0.25 : 0.56);
    const lateralMargin = Math.abs(this.systemCom.x) / Math.max(0.1, supportHalfWidth);
    const heightLever = this.systemCom.y / Math.max(0.6, v.baseHeight);
    let humanChainCount = 0;
    let freeStandCount = 0;
    let shoulderMountCount = 0;
    for (const info of this.riderLinkMap.values()) {
      if (info.handhold?.kind === 'driver' || info.handhold?.kind === 'rider') humanChainCount += 1;
      if (info.handhold?.kind === 'none') freeStandCount += 1;
      if (info.support?.kind === 'rider') shoulderMountCount += 1;
    }
    const risk = lateralMargin >= 0.95 ? 'danger' : lateralMargin >= 0.55 ? 'warn' : 'ok';
    return {
      systemCom: { ...this.systemCom },
      passengerCom: { ...this.com },
      supportHalfWidth,
      wheelCount: v.wheelCount,
      lateralMargin: Math.round(lateralMargin * 100) / 100,
      heightLever: Math.round(heightLever * 100) / 100,
      risk,
      humanChainCount,
      freeStandCount,
      shoulderMountCount,
      hugCount: this.hugPairs?.length ?? 0,
      hugPairs: this.hugPairs ?? [],
      links: this.links,
    };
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
      if (s.zone === 'left') maxLeftExtra += m.widthExpand;
      else if (s.zone === 'right') maxRightExtra += m.widthExpand;
      else if (s.zone === 'front' || s.zone === 'rear') {
        maxLeftExtra += m.widthExpand * 0.5;
        maxRightExtra += m.widthExpand * 0.5;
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
      const mass = m.mass * (this.balloon ? 0.45 : 1);
      if (m.comX < -0.15) left += mass * Math.min(1.3, Math.abs(m.comX) / 0.55);
      else if (m.comX > 0.15) right += mass * Math.min(1.3, Math.abs(m.comX) / 0.55);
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
      if (this.canLoad(s.id)) {
        const placed = this.loadSlot(s.id, config);
        if (placed) return placed;
      }
    }
    return null;
  }

  /** 直接占驻指定挂点（支持姿态、朝向、位置偏移及乘客词条，并自动防重叠） */
  loadSlot(slotId, config = {}) {
    if (!this.canLoad(slotId)) return null;
    const s = this.slotMap.get(slotId);
    const allowed = allowedPosesForSlot(s);
    const pose = config.pose && allowed.includes(config.pose) ? config.pose : defaultPoseForSlot(s);
    const yaw = config.yaw !== undefined && config.yaw !== null ? normalizeYaw(config.yaw) : normalizeYaw(s.faceYaw);
    const archetype = getArchetype(config.archetype).id;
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
    this.occupied.add(slotId);
    this.placements.set(slotId, { pose, yaw, offset, archetype });
    const m = this.slotMetrics(s);
    this.grip.set(slotId, m.gripMax);
    this.gripState.set(slotId, 'normal');
    this._updateDerived();
    return s;
  }

  /**
   * 在车身任意局部 3D 位置放置乘客：自动匹配距离最近的可用挂点、套用对齐模式与防重叠求解。
   */
  loadAtLocalPos(localPos, config = {}) {
    const mode = config.align ?? this.alignMode;
    const rawAligned = this._alignLocalTarget(localPos, mode);
    const aligned = this.groundLocalPos(rawAligned[0], rawAligned[2], rawAligned[1]).pos;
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
    for (const slot of candidates) {
      const offset = aligned.map((v, i) => v - slot.localPos[i]);
      const placed = this.loadSlot(slot.id, { ...config, offset, align: 'free' });
      if (placed) return placed;
    }
    return null;
  }

  /** 将当前所有已放置乘客按指定对齐方式重新整理，严格保证 0 重叠 */
  applyAlignment(mode) {
    this.alignMode = mode;
    const ordered = this.occupiedSlots().sort(
      (a, b) => a.tier - b.tier || a.layer - b.layer || a.localPos[1] - b.localPos[1],
    );
    if (!ordered.length) return { mode, adjusted: 0, overlaps: 0 };

    // 按序增量固定，确保先排好的乘客不会被后者撞重叠
    const original = new Map(this.placements);
    const placedIds = new Set();
    let adjusted = 0;

    if (mode === 'symmetry') {
      // 对称模式：按层分组，将同层乘客两两左右镜像配平，余下奇数位居中
      const allIds = new Set(ordered.map((s) => s.id));
      for (const s of ordered) {
        const cur = this.getPlacement(s.id);
        const curPos = this.slotLocalPos(s.id);
        let target;
        if (s.zone === 'left' || s.zone === 'right') {
          const sign = s.zone === 'left' ? -1 : 1;
          const mag = Math.max(0.36, Math.abs(s.localPos[0]));
          target = [sign * mag, s.localPos[1], Math.round(s.localPos[2] / 0.25) * 0.25];
        } else if (Math.abs(s.localPos[0]) < 0.12) {
          target = [0, s.localPos[1], s.localPos[2]];
        } else {
          const sign = Math.sign(s.localPos[0]);
          target = [sign * Math.max(0.3, Math.abs(s.localPos[0])), s.localPos[1], s.localPos[2]];
        }
        const ignore = new Set([...allIds].filter((id) => !placedIds.has(id)));
        const desiredOff = [target[0] - s.localPos[0], target[1] - s.localPos[1], target[2] - s.localPos[2]];
        const solved = this.resolveNonOverlappingOffset(s.id, desiredOff, ignore);
        const nextOff = solved.ok ? solved.offset : cur.offset;
        if (nextOff[0] !== cur.offset[0] || nextOff[1] !== cur.offset[1] || nextOff[2] !== cur.offset[2]) {
          adjusted += 1;
        }
        this.placements.set(s.id, { ...cur, offset: nextOff });
        placedIds.add(s.id);
      }
    } else {
      const allIds = new Set(ordered.map((s) => s.id));
      for (const s of ordered) {
        const cur = this.getPlacement(s.id);
        const curPos = mode === 'free' ? this.slotLocalPos(s.id) : [...s.localPos];
        const ignore = new Set([...allIds].filter((id) => !placedIds.has(id)));
        const target = this._alignLocalTarget(curPos, mode, ignore);
        const desiredOff = [target[0] - s.localPos[0], target[1] - s.localPos[1], target[2] - s.localPos[2]];
        const solved = this.resolveNonOverlappingOffset(s.id, desiredOff, ignore);
        const nextOff = solved.ok ? solved.offset : [0, 0, 0];
        if (nextOff[0] !== cur.offset[0] || nextOff[1] !== cur.offset[1] || nextOff[2] !== cur.offset[2]) {
          adjusted += 1;
        }
        this.placements.set(s.id, { ...cur, offset: nextOff });
        placedIds.add(s.id);
      }
    }

    if (this.findOverlaps().length) {
      this.placements = original;
      adjusted = 0;
    }
    this._updateDerived();
    return { mode, adjusted, overlaps: this.findOverlaps().length };
  }

  /** 站台安全下客（不触发甩飞事件，同时级联卸下依赖该支撑位的子乘客） */
  unloadSlot(slotId) {
    if (!this.occupied.has(slotId)) return [];
    this.grace.delete(slotId);
    this.pendingChain.delete(slotId);
    this.occupied.delete(slotId);
    this.placements.delete(slotId);
    this.grip.delete(slotId);
    this.gripState.delete(slotId);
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
  setSlotConfig(slotId, { pose, yaw, offset, archetype } = {}) {
    if (!this.occupied.has(slotId)) return { ok: false, unloadedChildren: [] };
    const s = this.slotMap.get(slotId);
    const cur = this.getPlacement(slotId);
    const allowed = allowedPosesForSlot(s);
    const nextPose = pose !== undefined && allowed.includes(pose) ? pose : cur.pose;
    const nextYaw = yaw !== undefined ? normalizeYaw(yaw) : cur.yaw;
    const solved = offset === undefined ? { ok: true, offset: cur.offset }
      : this.resolveNonOverlappingOffset(slotId, offset);
    if (!solved.ok) return { ok: false, reason: 'overlap', unloadedChildren: [] };
    const nextOffset = [...solved.offset];
    const placement = {
      pose: nextPose,
      yaw: nextYaw,
      offset: nextOffset,
      archetype: archetype === undefined ? cur.archetype : getArchetype(archetype).id,
    };
    this.placements.set(slotId, placement);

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
    this.gripState.set(slotId, 'normal');
    this._updateDerived();
    return { ok: true, placement: { ...placement }, unloadedChildren };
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
    return solved.ok ? this.setSlotConfig(slotId, { offset: solved.offset }) : { ok: false, reason: 'overlap' };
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
      this.placements.set(toSlotId, { ...srcPl, pose: newDstPose, offset: [...dstPl.offset] });
      this.placements.set(fromSlotId, { ...dstPl, pose: newSrcPose, offset: [...srcPl.offset] });
      const unloadedChildren = [];
      for (const id of [fromSlotId, toSlotId]) {
        const pl = this.getPlacement(id);
        if (!(POSES[pl.pose]?.canSupportChild ?? true)) {
          const kids = this.vehicle.slots.filter((c) => c.parentSlotId === id && this.occupied.has(c.id));
          for (const k of kids) unloadedChildren.push(...this.unloadSlot(k.id));
        }
        const m = this.slotMetrics(id);
        this.grip.set(id, m.gripMax);
        this.gripState.set(id, 'normal');
      }
      this._updateDerived();
      return { ok: true, swapped: true, unloadedChildren };
    }

    // 移往空挂点：不能移动到依赖自己的子节点
    if (dst.parentSlotId === fromSlotId) return { ok: false, reason: 'self_parent' };
    const reason = this.loadBlockReason(toSlotId);
    if (reason) return { ok: false, reason };

    const kids = this.vehicle.slots.filter((c) => c.parentSlotId === fromSlotId && this.occupied.has(c.id));
    const solution = this.resolveNonOverlappingOffset(toSlotId, [0, 0, 0], new Set([fromSlotId, ...kids.map(c => c.id)]));
    if (!solution.ok) return { ok: false, reason: 'overlap' };
    const unloadedChildren = [];
    for (const k of kids) unloadedChildren.push(...this.unloadSlot(k.id));
    this.occupied.delete(fromSlotId);
    this.placements.delete(fromSlotId);
    this.grip.delete(fromSlotId);
    this.gripState.delete(fromSlotId);

    const dstAllowed = allowedPosesForSlot(dst);
    const nextPose = dstAllowed.includes(srcPl.pose) ? srcPl.pose : defaultPoseForSlot(dst);
    this.loadSlot(toSlotId, { ...srcPl, pose: nextPose, offset: solution.offset });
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
        archetype: pl.archetype,
      };
    });
  }

  unloadAll() {
    const out = this.vehicle.slots.filter((s) => this.occupied.has(s.id));
    this.occupied.clear();
    this.placements.clear();
    this.grip.clear();
    this.gripState.clear();
    this.grace.clear();
    this.pendingChain.clear();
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
    return this.gripState.get(slotId) ?? 'normal';
  }

  /** 该挂点的“人肉旗帜”视觉强度 0~1 */
  flagAmount(slotId) {
    const s = this.slotMap.get(slotId);
    if (!s || !this.occupied.has(slotId)) return 0;
    const pl = this.getPlacement(slotId);
    if (s.zone !== 'left' && s.zone !== 'right' && s.layer < 2 && pl.pose !== 'stand') return 0;
    return clamp(1 - this.gripOf(slotId) / (this.slotMetrics(s).gripMax * 0.5), 0, 1);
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
    const balanceLabel = Math.abs(balanceVal) < 0.22 ? '平衡' : balanceVal < 0 ? '偏左' : '偏右';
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
      this.grace.clear();
      for (const id of this.occupied) {
        const m = this.slotMetrics(id);
        this.grip.set(id, m.gripMax);
        this.gripState.set(id, 'normal');
      }
      this.events.push({ type: 'bungee_save', reason });
      return true;
    }
    return false;
  }

  _setGrip(id, grip, max, reason) {
    this.grip.set(id, clamp(grip, 0, max));
    const state = grip < max * 0.5 ? 'flag' : 'normal';
    if (state === 'flag' && this.stateOf(id) === 'normal') {
      this.events.push({ type: 'grip_danger', slotId: id, reason, state });
    }
    this.gripState.set(id, state);
  }

  rescueGrip(id, reason) {
    if (!this.grace.delete(id) || this.pendingChain.has(id)) return false;
    const max = this.slotMetrics(id).gripMax;
    this._setGrip(id, max * 0.35, max, reason);
    this.events.push({ type: 'grip_rescue', slotId: id, reason });
    return true;
  }

  restoreGrip(id, fraction) {
    if (!this.occupied.has(id) || this.grace.has(id) || this.pendingChain.has(id)) return;
    const max = this.slotMetrics(id).gripMax;
    this._setGrip(id, this.gripOf(id) + max * fraction, max, 'steady');
  }

  advanceChains(dt) {
    for (const [id, chain] of [...this.pendingChain]) {
      chain.remaining -= dt;
      if (chain.remaining <= 1e-9) this.detach(id, 'chain', chain);
    }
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
    this.latAccel = input.latAccel ?? 0;
    this._updateDerived();

    // 避震弹簧（临界阻尼近似）
    this.suspension = lerp(this.suspension, this.suspensionTarget, clamp(dt * 7, 0, 1));

    // 侧倾：基于真实整车+乘客 3D 重心高度杠杆、两轮/三轮支撑宽度差与偏心力矩
    const load = this.sideLoad();
    const imbalance = (load.right - load.left) / PASSENGER_MASS;
    const massRatio = this.totalMass / vehicle.emptyMass;
    const twoWheelGain = vehicle.wheelCount === 2 ? 1.18 : 1.0;
    const supportHalf = vehicle.supportHalfWidth ?? (vehicle.wheelCount === 2 ? 0.25 : 0.56);
    const comTorque = (this.systemCom.x / Math.max(0.2, supportHalf)) * 0.095;
    const heightFactor = Math.pow(Math.max(1.2, Math.max(this.com.y * 1.45, this.systemCom.y * 1.55)) / 1.8, 1.15);
    const balloonFactor = balloon ? 0.55 : 1;
    const rollTarget = clamp(
      (this.latAccel * 0.011 * heightFactor * Math.pow(massRatio, 0.6) * twoWheelGain +
        imbalance * 0.032 * twoWheelGain +
        comTorque) *
        balloonFactor,
      -0.44,
      0.44,
    );
    this.roll = lerp(this.roll, rollTarget, clamp(dt * 6, 0, 1));

    // 翘头：加速 + 重心偏后
    const rearBias = this.occupied.size
      ? 1 + this.count * 0.05 + clamp(-this.com.z * 0.35, -0.25, 0.45) + (this.vehicle.id === 'escooter' ? 0.15 : 0)
      : 0.6;
    const wheelieLoad = this.passengerMass / PASSENGER_MASS / this.capacity;
    this.wheelieTarget = clamp(
      ((input.accel ?? 0) / vehicle.accel) * wheelieLoad * vehicle.wheelieBias * rearBias * balloonFactor +
        (turbo ? 0.18 : 0),
      0,
      1,
    );
    this.wheelie = lerp(this.wheelie, this.wheelieTarget, clamp(dt * 5, 0, 1));

    // 抓握
    this.advanceChains(dt);
    const gripLat = input.gripLatAccel ?? this.latAccel;
    const latAbs = Math.abs(gripLat);
    const stress = Math.max(0, latAbs - CENTRIFUGAL_THRESHOLD) * (balloon ? 0.45 : 1);
    const turnDir = Math.sign(gripLat); // +1 = 向右转
    const hazard = input.hazard ?? (stress > 0 ? 'centrifugal' : '');
    const steady = input.steady ?? (stress === 0);
    const previousSteady = this.straightTime;
    this.straightTime = steady ? this.straightTime + dt : 0;
    const healingTime = steady ? Math.max(0, this.straightTime - Math.max(0.35, previousSteady)) : 0;
    const regen = REGEN * (input.gripRegenMult ?? 1) * healingTime;
    const locked = ducking || turbo || bungee;
    for (const id of [...this.occupied]) {
      if (this.pendingChain.has(id)) continue;
      const m = this.slotMetrics(id);
      const s = m.slot;
      if (s.tier === 1) continue;
      let grip = this.grip.get(id) ?? m.gripMax;
      const grace = this.grace.get(id);
      if (grace) {
        const action = ducking ? 'duck' : input.rescueAction ?? (steady ? 'center' : '');
        if (action) {
          this.rescueGrip(id, action);
        } else if (turbo || bungee || !hazard) {
          // 外力消退或道具接住乘客，保留低抓握；只有主动救车才发奖金。
          this.grace.delete(id);
          this._setGrip(id, Math.max(1, grip), m.gripMax, 'steady');
        } else {
          grace.remaining -= dt;
          if (grace.remaining <= 1e-9) this.detach(id, grace.reason, { side: grace.side });
        }
        continue;
      }
      if (locked) {
        grip += DUCK_TURBO_REGEN * dt;
      } else if (stress > 0.01) {
        const outward =
          s.zone === 'left'
            ? turnDir > 0
            : s.zone === 'right'
              ? turnDir < 0
              : s.layer >= 2 || s.tier >= 3 || m.pose === 'stand';
        if (outward) {
          const linkCf = this.riderLinkMap.get(id)?.handhold?.cfMult ?? 1;
          const damage = stress * m.centrifugalFactor * linkCf * 6;
          grip = hazard ? grip - damage * dt : Math.max(1, grip - Math.min(damage, m.gripMax * 0.24) * dt);
        }
      } else {
        grip += regen;
      }
      this._setGrip(id, grip, m.gripMax, hazard || 'turn');
      if (grip <= 0 && hazard) {
        this.grace.set(id, { remaining: GRACE_TIME, side: -turnDir, reason: hazard });
        this.gripState.set(id, 'grace');
        this.events.push({ type: 'grip_danger', slotId: id, state: 'grace', reason: hazard, remaining: GRACE_TIME });
      }
    }
    this._updateDerived();
  }

  /** 追尾/急刹：向前惯性优先甩车头趴卧与站立/朝后未抓稳者 */
  applyRearImpact(severity, maxCount = 2) {
    if (!this.physicsActive) return [];
    if (this.tryConsumeBungeeShield('rear')) return [];
    const detachCount = severity >= 18 ? Math.min(3, maxCount + 1) : maxCount;
    for (const id of [...this.occupied]) {
      const m = this.slotMetrics(id);
      if (m.slot.tier > 1 && !this.grace.has(id)) {
        const loss = ((severity - 6) * 0.6 * (0.5 + m.centrifugalFactor)) / m.rearResist;
        this._setGrip(id, Math.max(1, this.gripOf(id) - Math.max(0, loss)), m.gripMax, 'forward');
      }
    }
    const candidates = [...this.occupied]
      .map((id) => this.slotMetrics(id))
      .filter((m) => (m.slot.tier > 1 || severity >= 18) && (ZONE_PRIORITY_FRONT[m.slot.zone] || m.pose === 'stand'))
      .sort((a, b) => {
        const priority = (m) => (ZONE_PRIORITY_FRONT[m.slot.zone] ?? 0) * 40 / m.rearResist
          + (m.pose === 'stand' ? 50 : 0) + (1 - this.gripOf(m.slot.id) / m.gripMax) * 30 + m.comZ * 8;
        return Number(a.slot.tier === 1) - Number(b.slot.tier === 1) || priority(b) - priority(a);
      });
    const detached = [];
    for (let i = 0; i < Math.min(detachCount, candidates.length); i += 1) {
      detached.push(...this.detach(candidates[i].slot.id, 'forward', { forward: true }));
    }
    return detached;
  }

  /** 侧面刮蹭：只刮掉擦碰那一侧的外挂（最宽/朝外伸腿的优先被刮飞） */
  applySideImpact(side, maxCount = Infinity, severity = 12) {
    if (!this.physicsActive) return [];
    if (this.tryConsumeBungeeShield('side')) return [];
    const sideSlots = [...this.occupied]
      .map((id) => this.slotMetrics(id))
      .filter((m) => m.slot.zone === side)
      .sort(
        (a, b) =>
          b.widthExpand - a.widthExpand ||
          b.slot.tier - a.slot.tier ||
          Math.abs(b.slot.localPos[2]) - Math.abs(a.slot.localPos[2]),
      );
    const detached = [];
    for (let i = 0; i < Math.min(maxCount, sideSlots.length); i += 1) {
      detached.push(...this.detach(sideSlots[i].slot.id, 'side', { side: side === 'left' ? -1 : 1, severity }));
    }
    for (const id of this.occupied) {
      const s = this.slotMap.get(id);
      if (s.zone === side && !this.grace.has(id)) {
        this._setGrip(id, Math.max(1, this.gripOf(id) - severity), this.slotMetrics(id).gripMax, 'side');
      }
    }
    return detached;
  }

  /** 颠簸/重落地：车尾悬空位、站立姿态与骑肩第 2 层优先弹飞（按住 S 或绑绳可稳住） */
  applyVerticalImpact(speed, ducking = this.ducking, source = 'ramp') {
    if (!this.physicsActive || ducking || this.bungee) return [];
    const severity = Math.max(0, speed) * (this.balloon ? 0.5 : 1);
    const heavy = source !== 'flat' && severity >= 4;
    const detached = [];
    const candidates = [...this.occupied]
      .map((id) => this.slotMetrics(id))
      .filter((m) => m.slot.tier > 1 && !this.pendingChain.has(m.slot.id))
      .sort((a, b) => {
        const pa =
          ((ZONE_PRIORITY_VERTICAL[a.slot.zone] ?? 1.6) * 40) / a.verticalResist + (100 - this.gripOf(a.slot.id));
        const pb =
          ((ZONE_PRIORITY_VERTICAL[b.slot.zone] ?? 1.6) * 40) / b.verticalResist + (100 - this.gripOf(b.slot.id));
        return pb - pa;
      });
    const limit = severity >= 7 ? 2 : 1;
    for (const m of candidates) {
      const id = m.slot.id;
      const grip = this.gripOf(id);
      if (heavy && detached.length < limit && (m.pose === 'stand' || grip <= m.gripMax * 0.35)) {
        detached.push(...this.detach(id, 'vertical', { up: true, severity }));
      } else if (!this.grace.has(id) && !this.pendingChain.has(id)) {
        const loss = heavy ? severity * 3.8 / m.verticalResist : Math.min(10, severity * 1.2 / m.verticalResist);
        this._setGrip(id, Math.max(1, grip - loss), m.gripMax, 'vertical');
      }
    }
    return detached;
  }

  /** 限高杆/晾衣绳横扫：按每个乘客当前姿态的有效头顶高度判定 */
  applyHeightSweep(barBottom) {
    if (!this.physicsActive) return [];
    const detached = [];
    const reduce = this.ducking ? DUCK_HEIGHT_REDUCTION : 0;
    const hits = [...this.occupied]
      .map((id) => this.slotMetrics(id))
      .filter((m) => m.slot.tier > 1 && m.height - reduce > barBottom)
      .sort((a, b) => b.height - a.height);
    for (const m of hits) {
      detached.push(...this.detach(m.slot.id, 'height', { up: true, sweep: true }));
    }
    return detached;
  }

  /** 神牛硬撞：甩飞前排与车顶 2~3 人 */
  applyCowHit(speed = 0) {
    if (!this.physicsActive) return [];
    if (this.tryConsumeBungeeShield('cow')) return [];
    const detached = [];
    const candidates = [...this.occupied]
      .map((id) => this.slotMetrics(id))
      .filter((m) => m.slot.tier > 1 || speed >= 14)
      .sort((a, b) => {
        const priority = (m) => (ZONE_PRIORITY_FRONT[m.slot.zone] ?? 0) / m.rearResist
          + (m.pose === 'stand' ? 1.5 : 0) + m.comZ * 0.4;
        return Number(a.slot.tier === 1) - Number(b.slot.tier === 1) || priority(b) - priority(a);
      });
    for (let i = 0; i < Math.min(3, candidates.length); i += 1) {
      detached.push(...this.detach(candidates[i].slot.id, 'cow', { forward: true, heavy: true }));
    }
    return detached;
  }

  /**
   * 移除直接受力的乘客，支撑位上的乘客先惊呼，再按延时脱落。
   * @returns 本帧已经脱落的事件
   */
  detach(slotId, reason = 'manual', opts = {}) {
    if (!this.occupied.has(slotId) || (this.pendingChain.has(slotId) && reason !== 'chain')) return [];
    const prevLinkMap = new Map(this.riderLinkMap);
    const s = this.slotMap.get(slotId);
    const placement = this.getPlacement(slotId);
    const localPos = this.slotLocalPos(slotId);
    this.grace.delete(slotId);
    this.pendingChain.delete(slotId);
    this.occupied.delete(slotId);
    this.placements.delete(slotId);
    const gripAtFall = this.grip.get(slotId) ?? 0;
    this.grip.delete(slotId);
    this.gripState.delete(slotId);
    const event = {
      type: 'detach',
      slotId,
      slot: s,
      placement,
      reason,
      gripAtFall,
      localPos,
      impulse: this._impulseFor(reason, s, opts),
      chain: reason === 'chain',
      parentSlotId: opts.parentSlotId,
    };
    this.events.push(event);
    const children = this.vehicle.slots.filter(
      (c) => (c.parentSlotId === slotId || prevLinkMap.get(c.id)?.support?.targetId === slotId) && this.occupied.has(c.id),
    );
    for (const c of children) {
      this.grace.delete(c.id);
      this.pendingChain.set(c.id, { remaining: CHAIN_DELAY, parentSlotId: slotId, side: opts.side });
      this.events.push({ type: 'chain_warning', slotId: c.id, parentSlotId: slotId, delay: CHAIN_DELAY });
    }
    // 搭肩互锁牵拉效应：若邻近乘客正扶着脱落者，会受到一次真实拉扯冲击（保留不低于 1 点，不凭空瞬飞）
    for (const [otherId, info] of prevLinkMap) {
      if (otherId === slotId || !this.occupied.has(otherId) || this.pendingChain.has(otherId)) continue;
      if (info?.handhold?.targetId !== slotId) continue;
      const om = this.slotMetrics(otherId);
      if (om.slot.tier > 1 && !this.grace.has(otherId)) {
        this._setGrip(otherId, Math.max(1, this.gripOf(otherId) - 16), om.gripMax, 'partner_tug');
        this.events.push({ type: 'partner_tug', slotId: otherId, lostPartnerId: slotId });
      }
    }
    this._updateDerived();
    return [event];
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
      case 'chain':
        base.x = (opts.side ?? 1) * 1.8;
        base.y = 2.6;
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
    const reduce = this.ducking ? DUCK_HEIGHT_REDUCTION : 0;
    return Math.max(this.vehicle.baseHeight, this.topHeight - reduce);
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
