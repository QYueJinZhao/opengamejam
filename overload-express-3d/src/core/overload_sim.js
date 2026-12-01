// 载重动力学（避震/重心/侧倾/翘轮）+ 抓握力 + 4 种脱手 + 链式掉落
// 纯逻辑，可独立在 Node 下单测。

import { PASSENGER_MASS } from './vehicles.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

export const DUCK_HEIGHT_REDUCTION = 0.65;
export const DUCK_WIDTH_FACTOR = 0.7;
const CENTRIFUGAL_THRESHOLD = 12; // m/s²，低于此值不消耗抓握
const FLAG_GRIP = 55; // 抓握低于此值进入“人肉旗帜”警告态
const REGEN = 4; // 正常恢复 /s
const DUCK_TURBO_REGEN = 25;

const ZONE_PRIORITY_FRONT = { front: 3, roof: 2.6, shoulder: 2.6, rear: 2.2, inside: 0.5 };
const ZONE_PRIORITY_VERTICAL = { shoulder: 3, roof: 2.8, rear: 2.4, front: 1.2, inside: 0.4 };
const ZONE_PRIORITY_CHAIN = { shoulder: 3, roof: 2, rear: 2, inside: 1, front: 1 };

export class OverloadSim {
  constructor(vehicle) {
    this.vehicle = vehicle;
    this.slotMap = new Map(vehicle.slots.map((s) => [s.id, s]));
    this.occupied = new Set();
    this.grip = new Map();
    this.gripState = new Map(); // 'normal' | 'flag'
    this.suspension = 0; // 避震压缩量（米）
    this.suspensionTarget = 0;
    this.roll = 0; // 弧度，绕 Z（正值车身顶部向左）
    this.wheelie = 0; // 0~1 翘头
    this.wheelieTarget = 0;
    this.latAccel = 0;
    this.accel = 0;
    this.ducking = false;
    this.turbo = false;
    this.events = [];
    this._updateDerived();
  }

  get count() {
    return this.occupied.size;
  }

  get capacity() {
    return this.vehicle.slots.length;
  }

  get totalMass() {
    return this.vehicle.emptyMass + this.count * PASSENGER_MASS;
  }

  get loadRatio() {
    return this.count / this.capacity;
  }

  _updateDerived() {
    const v = this.vehicle;
    this.suspensionTarget = clamp(this.totalMass / (v.emptyMass * 3.2), 0, 1) * v.maxCompress;
    let topHeight = v.baseHeight;
    let comSum = 0;
    for (const id of this.occupied) {
      const s = this.slotMap.get(id);
      topHeight = Math.max(topHeight, s.heightLevel);
      comSum += s.heightLevel;
    }
    this.topHeight = topHeight;
    this.comHeight = this.occupied.size ? comSum / this.occupied.size : v.baseHeight;
  }

  /** 从左/右有效半宽（未含 S 缩身，由 collision.computeEnvelope 应用缩身） */
  sideWidths() {
    const v = this.vehicle;
    let left = v.baseHalfWidth;
    let right = v.baseHalfWidth;
    for (const id of this.occupied) {
      const s = this.slotMap.get(id);
      if (s.zone === 'left') left += s.widthExpand;
      else if (s.zone === 'right') right += s.widthExpand;
      else if (s.zone === 'front' || s.zone === 'rear') {
        left += s.widthExpand * 0.5;
        right += s.widthExpand * 0.5;
      } else if (s.widthExpand) {
        left += s.widthExpand;
        right += s.widthExpand;
      }
    }
    return { left, right };
  }

  sideLoad() {
    let left = 0;
    let right = 0;
    for (const id of this.occupied) {
      const s = this.slotMap.get(id);
      if (s.zone === 'left') left += PASSENGER_MASS;
      else if (s.zone === 'right') right += PASSENGER_MASS;
    }
    return { left, right };
  }

  canLoad(slotId) {
    const s = this.slotMap.get(slotId);
    if (!s || this.occupied.has(slotId)) return false;
    if (s.parentSlotId && !this.occupied.has(s.parentSlotId)) return false;
    return true;
  }

  /** 按上客顺序载入下一位；返回 SlotDef 或 null */
  loadNext() {
    for (const s of this.vehicle.slots) {
      if (this.canLoad(s.id)) {
        this.occupied.add(s.id);
        this.grip.set(s.id, s.gripMax);
        this.gripState.set(s.id, 'normal');
        this._updateDerived();
        return s;
      }
    }
    return null;
  }

  /** 直接占驻指定挂点（测试/装车面板用） */
  loadSlot(slotId) {
    if (!this.canLoad(slotId)) return null;
    this.occupied.add(slotId);
    this.grip.set(slotId, this.slotMap.get(slotId).gripMax);
    this.gripState.set(slotId, 'normal');
    this._updateDerived();
    return this.slotMap.get(slotId);
  }

  unloadAll() {
    const out = this.vehicle.slots.filter((s) => this.occupied.has(s.id));
    this.occupied.clear();
    this.grip.clear();
    this.gripState.clear();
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
    if (s.zone !== 'left' && s.zone !== 'right' && s.layer < 2) return 0;
    return clamp(1 - this.gripOf(slotId) / FLAG_GRIP, 0, 1);
  }

  /** 剩余可载客挂点（外挂优先） */
  freeOuterSlots() {
    return this.vehicle.slots.filter(
      (s) => s.tier === 3 && !this.occupied.has(s.id) && (!s.parentSlotId || this.occupied.has(s.parentSlotId)),
    );
  }

  attachHitchhiker() {
    const outer = this.freeOuterSlots();
    if (outer.length) return this.loadSlot(outer[0].id);
    return this.loadNext();
  }

  /** 每帧推进动力学。latAccel：横向加速度 m/s²；accel：纵向加速度 */
  update(dt, input = {}) {
    const { vehicle } = this;
    const ducking = !!input.ducking;
    const turbo = !!input.turbo;
    this.ducking = ducking;
    this.turbo = turbo;
    this.accel = input.accel ?? 0;
    this.latAccel = lerp(this.latAccel, input.latAccel ?? 0, clamp(dt * 9, 0, 1));

    // 避震弹簧（临界阻尼近似）
    this.suspension = lerp(this.suspension, this.suspensionTarget, clamp(dt * 7, 0, 1));

    // 侧倾：横向加速度 + 左右偏心
    const load = this.sideLoad();
    const imbalance = (load.right - load.left) / PASSENGER_MASS;
    const massRatio = this.totalMass / vehicle.emptyMass;
    const heightFactor = Math.pow(this.topHeight / 1.8, 1.2);
    const rollTarget = clamp(
      this.latAccel * 0.011 * heightFactor * Math.pow(massRatio, 0.6) + imbalance * 0.006,
      -0.38,
      0.38,
    );
    this.roll = lerp(this.roll, rollTarget, clamp(dt * 6, 0, 1));

    // 翘头：加速 + 后部载重
    const rearBias = this.occupied.size
      ? 1 + this.count * 0.05 + (this.vehicle.id === 'escooter' ? 0.15 : 0)
      : 0.6;
    this.wheelieTarget = clamp(
      ((input.accel ?? 0) / vehicle.accel) * this.loadRatio * vehicle.wheelieBias * rearBias + (turbo ? 0.18 : 0),
      0,
      1,
    );
    this.wheelie = lerp(this.wheelie, this.wheelieTarget, clamp(dt * 5, 0, 1));

    // 抓握
    const latAbs = Math.abs(this.latAccel);
    const stress = Math.max(0, latAbs - CENTRIFUGAL_THRESHOLD);
    const turnDir = Math.sign(this.latAccel); // +1 = 向右转
    for (const id of [...this.occupied]) {
      const s = this.slotMap.get(id);
      let grip = this.grip.get(id);
      if (ducking || turbo) {
        grip = Math.min(s.gripMax, grip + DUCK_TURBO_REGEN * dt);
        this.gripState.set(id, 'normal');
      } else if (stress > 0.01) {
        const outward =
          s.zone === 'left' ? turnDir > 0 : s.zone === 'right' ? turnDir < 0 : s.layer >= 2 || s.tier >= 3;
        if (outward) grip -= stress * s.centrifugalFactor * 9 * dt;
        else grip += REGEN * 0.5 * dt;
      } else if (grip < s.gripMax) {
        grip = Math.min(s.gripMax, grip + REGEN * dt);
        if (grip > FLAG_GRIP + 15) this.gripState.set(id, 'normal');
      }
      if ((s.tier === 3 || s.layer >= 2 || s.zone === 'roof' || s.zone === 'shoulder') && grip < FLAG_GRIP) {
        this.gripState.set(id, 'flag');
      }
      if (grip <= 0) {
        this.detach(id, 'centrifugal', { side: s.zone === 'left' ? -1 : s.zone === 'right' ? 1 : turnDir });
        continue;
      }
      this.grip.set(id, Math.min(s.gripMax, grip));
    }
    this._updateDerived();
  }

  /** 追尾/急刹：向前惯性优先甩车头趴卧与车顶未抓稳者 */
  applyRearImpact(severity, maxCount = 2) {
    const detachCount = severity >= 18 ? Math.min(3, maxCount + 1) : maxCount;
    for (const id of [...this.occupied]) {
      const s = this.slotMap.get(id);
      if (s.tier === 2 || s.tier === 3) {
        this.grip.set(id, Math.max(0.01, this.gripOf(id) - (severity - 6) * 0.6 * (0.5 + s.centrifugalFactor)));
      }
    }
    const candidates = [...this.occupied]
      .map((id) => this.slotMap.get(id))
      .filter((s) => s.tier >= 2 && (ZONE_PRIORITY_FRONT[s.zone] ?? 0) >= 1)
      .sort((a, b) => {
        const pa = (ZONE_PRIORITY_FRONT[a.zone] ?? 0) * 40 + (100 - this.gripOf(a.id));
        const pb = (ZONE_PRIORITY_FRONT[b.zone] ?? 0) * 40 + (100 - this.gripOf(b.id));
        return pb - pa;
      });
    const detached = [];
    for (let i = 0; i < Math.min(detachCount, candidates.length); i += 1) {
      detached.push(...this.detach(candidates[i].id, 'forward', { forward: true }));
    }
    return detached;
  }

  /** 侧面刮蹭：只刮掉擦碰那一侧的外挂（maxCount 限“最外侧 1 名”这类轻微刮蹭） */
  applySideImpact(side, maxCount = Infinity, severity = 12) {
    const sideSlots = [...this.occupied]
      .map((id) => this.slotMap.get(id))
      .filter((s) => s.zone === side)
      .sort((a, b) => b.tier - a.tier || Math.abs(b.localPos[2]) - Math.abs(a.localPos[2]));
    const detached = [];
    for (let i = 0; i < Math.min(maxCount, sideSlots.length); i += 1) {
      detached.push(...this.detach(sideSlots[i].id, 'side', { side: side === 'left' ? -1 : 1, severity }));
    }
    // 轻微刮蹭也会震松该侧抓握
    for (const id of this.occupied) {
      const s = this.slotMap.get(id);
      if (s.zone === side) this.grip.set(id, Math.max(0.01, this.gripOf(id) - severity));
    }
    return detached;
  }

  /** 颠簸/重落地：车尾悬空位与骑肩第 2 层优先弹飞（按住 S 可稳住） */
  applyVerticalImpact(speed, ducking = this.ducking) {
    if (ducking) return [];
    const severity = Math.max(0, speed);
    const detached = [];
    const candidates = [...this.occupied]
      .map((id) => this.slotMap.get(id))
      .filter((s) => (ZONE_PRIORITY_VERTICAL[s.zone] ?? 0) >= 2)
      .sort((a, b) => {
        const pa = (ZONE_PRIORITY_VERTICAL[a.zone] ?? 0) * 40 + (100 - this.gripOf(a.id));
        const pb = (ZONE_PRIORITY_VERTICAL[b.zone] ?? 0) * 40 + (100 - this.gripOf(b.id));
        return pb - pa;
      });
    const limit = severity >= 7 ? 2 : severity >= 4 ? 1 : 0;
    for (let i = 0; i < Math.min(limit, candidates.length); i += 1) {
      const s = candidates[i];
      if (severity >= 7 || this.gripOf(s.id) < 80) {
        detached.push(...this.detach(s.id, 'vertical', { up: true, severity }));
      }
    }
    for (const id of this.occupied) {
      const s = this.slotMap.get(id);
      if ((ZONE_PRIORITY_VERTICAL[s.zone] ?? 0) >= 2) {
        this.grip.set(id, Math.max(0.01, this.gripOf(id) - severity * 2.4));
      }
    }
    return detached;
  }

  /** 限高杆/晾衣绳横扫：所有有效头顶高于杆下沿的乘客被扫落 */
  applyHeightSweep(barBottom) {
    const detached = [];
    const reduce = this.ducking ? DUCK_HEIGHT_REDUCTION : 0;
    const hits = [...this.occupied]
      .map((id) => this.slotMap.get(id))
      .filter((s) => s.heightLevel - reduce > barBottom)
      .sort((a, b) => b.heightLevel - a.heightLevel);
    for (const s of hits) {
      detached.push(...this.detach(s.id, 'height', { up: true, sweep: true }));
    }
    return detached;
  }

  /** 神牛硬撞：甩飞前排与车顶 2~3 人 */
  applyCowHit() {
    const detached = [];
    const candidates = [...this.occupied]
      .map((id) => this.slotMap.get(id))
      .filter((s) => s.tier >= 2)
      .sort((a, b) => {
        const pa = (ZONE_PRIORITY_FRONT[a.zone] ?? 0) + a.layer;
        const pb = (ZONE_PRIORITY_FRONT[b.zone] ?? 0) + b.layer;
        return pb - pa;
      });
    for (let i = 0; i < Math.min(3, candidates.length); i += 1) {
      detached.push(...this.detach(candidates[i].id, 'cow', { forward: true, heavy: true }));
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
    this.occupied.delete(slotId);
    const gripAtFall = this.grip.get(slotId) ?? 0;
    this.grip.delete(slotId);
    this.gripState.delete(slotId);
    const event = {
      type: 'detach',
      slotId,
      slot: s,
      reason,
      gripAtFall,
      localPos: s.localPos,
      impulse: this._impulseFor(reason, s, opts),
      chain: false,
    };
    this.events.push(event);
    const out = [event];

    const children = this.vehicle.slots.filter(
      (c) => c.parentSlotId === slotId && this.occupied.has(c.id),
    );
    for (const c of children) {
      const chainEvents = this.detach(c.id, 'chain', { ...opts, parentOf: slotId });
      for (const e of chainEvents) e.chain = true;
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

  /** 拾取外扩：外挂乘客伸手捞车道边缘钞票 */
  pickupReach() {
    const w = this.sideWidths();
    const extra = Math.max(0, w.left - this.vehicle.baseHalfWidth, w.right - this.vehicle.baseHalfWidth);
    return 0.9 + extra * 0.7;
  }
}
