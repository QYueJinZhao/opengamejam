// 装车（自由摆位/姿态/朝向） → 狂飙（道具联动） → 冲线高光顿帧拍照 → 卸客 → 0.4s 弹射回程 → 结算
// 纯逻辑（无 Three.js / DOM 依赖），通过 listeners 向表现层广播事件。

import { PASSENGER_MASS, POSES } from './vehicles.js';
import { OverloadSim } from './overload_sim.js';
import { computeEnvelope, collideEntity, collectEntity, nearMissCheck } from './collision.js';
import { generateTrack } from './track_gen.js';
import { gradeFor, tripSpeed } from './levels.js';
import {
  getArchetype, assignQueueArchetype, evaluateFormation, evaluateSynergies,
  pickDareContract, stationQuip, composeTabloidReport,
} from './comedy_systems.js';

export const STATE = {
  STATION: 'station',
  DRIVING: 'driving',
  UNLOADING: 'unloading',
  RETURN: 'return',
  RESULTS: 'results',
};

const GRAVITY = 15;
const PHOTO_FREEZE_TIME = 0.24;
const CELEBRATE_TIME = 1.25;
const RETURN_TIME = 0.4;
const TIMER_EPSILON = 1e-9;
const DEFAULT_FORMATION_PERKS = {
  speedMult: 1,
  gripRegenMult: 1,
  coinMult: 1,
  jumpMult: 1,
  styleBonus: 0,
  stuntMult: 1,
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

let identityCounter = 0;

export class GameSession {
  constructor({ level, vehicle, listeners = {}, endless = false, physicsMode = 'physics' }) {
    this.level = level;
    this.vehicle = vehicle;
    this.listeners = listeners;
    this.endless = endless;
    this.physicsMode = physicsMode === 'static' ? 'static' : 'physics';
    this.sim = new OverloadSim(vehicle);
    // 站台阶段默认关闭物理模拟，确保摆位与调姿态/方向/位置时车体水平静止；仅开车时才开启物理模拟
    this.sim.setPhysicsActive(false);
    this.sim.resetDynamics();
    this.state = STATE.STATION;
    this.stateTimer = 0;
    this.unloadPhase = null; // 'photo' | 'celebrate' | null
    this.track = null;

    this.passengersRemaining = endless ? level.firstBatch ?? 6 : level.passengers;
    this.queueOffset = 0;
    this.dare = pickDareContract(level);
    this.dareCompleted = false;
    this.formation = null;
    this.synergies = [];
    this.lastQuip = '';
    this.tripLog = null;
    this.delivered = 0;
    this.dropped = 0;
    this.trips = 0;
    this.coins = 0;
    this.elapsed = 0;
    this.timeLeft = endless ? level.startTime ?? 60 : Infinity;
    this.wave = 0;

    this.departedCount = 0;
    this.droppedThisTrip = 0;
    this.lastLayout = [];
    this.lastArrival = null;

    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.prevSpeed = 0;
    this.lastHardSteer = 0;
    this.wasHardSteering = false;
    this.hardSteerAge = 0;
    this.hardTurnTime = 0;
    this.whipTime = 0;
    this.flightSource = 'flat';
    this.grounded = true;
    this.jumpHeld = false;
    this.jumpBufferTimer = 0; // 140ms 跳跃输入缓冲，落地前提前按跳不吃键
    this.duckHeld = false;

    this.turboTimer = 0;
    this.spicyTimer = 0;
    this.curryHeat = 0;
    this.richTipTimer = 0;
    this.tiltStuntTimer = 0;
    this.tiltStuntCd = 0;
    this.wheelieStuntTimer = 0;
    this.wheelieStuntCd = 0;
    this.nearMissTimer = 0;
    this.nearMissCombo = 0;
    this.nearMissComboTimer = 0;
    this.boostPadTimer = 0;
    this.bungeeTimer = 0;
    this.balloonTimer = 0;
    this.magnetTimer = 0;
    this.hornWaveTimer = 0;
    this.manualHornCd = 0;
    this.manualHornFlash = 0;
    this.slipTimer = 0;
    this.slipDir = 1;

    this.shake = 0;
    this.warning = null;

    this.riders = new Map(); // slotId -> identity
    this.results = null;
    this.resultPayload = null;
    this.transition = null;

    this.envelope = computeEnvelope(vehicle, this.sim);
    // 站台初始空车，由玩家自主决定放多少人、放哪儿、什么姿势和朝向
    this.emit('onLoad', {
      count: 0,
      max: Math.min(this.capacity, this.passengersRemaining),
      passengersRemaining: this.passengersRemaining,
      formation: this.formation,
      synergies: this.synergies,
      quip: this.lastQuip,
    });
  }

  emit(name, data) {
    const fn = this.listeners[name];
    if (fn) fn(data);
  }

  get loadCount() {
    return this.sim.count;
  }

  get capacity() {
    return this.vehicle.slots.length;
  }

  get loadRatio() {
    return this.sim.count / this.capacity;
  }

  get isEndless() {
    return this.endless;
  }

  timerValue() {
    return this.endless ? this.timeLeft : this.elapsed;
  }

  liveGrade() {
    if (this.endless) return null;
    return gradeFor(this.elapsed, this.level.targets);
  }

  _emitLoad(actionInfo) {
    const max = Math.min(this.capacity, this.passengersRemaining);
    this.envelope = computeEnvelope(this.vehicle, this.sim);
    if (this.state === STATE.STATION) {
      this.formation = evaluateFormation(this.sim, this.riders);
      const prevIds = new Set(this.synergies.map((s) => s.id));
      this.synergies = evaluateSynergies(this.sim, this.riders);
      const newSynergy = this.synergies.find((s) => !prevIds.has(s.id));
      this.lastQuip = stationQuip(this.sim, this.riders, this.level, {
        ...actionInfo,
        ...(newSynergy ? { synergy: newSynergy } : {}),
      });
    }
    this.emit('onLoad', {
      count: this.sim.count,
      max,
      passengersRemaining: this.passengersRemaining,
      formation: this.formation,
      synergies: this.synergies,
      quip: this.lastQuip,
    });
  }

  _boardRider(config, load) {
    const queueOffset = this.queueOffset;
    const identity = this._makeIdentity(config.archetype);
    const slot = load({ ...config, archetype: identity.archetype });
    if (slot) this.riders.set(slot.id, identity);
    else this.queueOffset = queueOffset;
    return slot;
  }

  /** 按默认顺序装载指定人数（用于快捷按钮与测试） */
  setLoadCount(n, config = {}) {
    if (this.state !== STATE.STATION) return;
    const max = Math.min(this.capacity, this.passengersRemaining);
    const target = clamp(Math.round(n), 0, max);
    this.sim.unloadAll();
    this.riders.clear();
    for (let i = 0; i < target; i += 1) {
      const slot = this._boardRider(config, (placement) => this.sim.loadNext(placement));
      if (!slot) break;
    }
    this._emitLoad({ type: 'preset', capacity: max });
  }

  /** 增减人数保留车上乘客身份、姿势与玩家刚调整好的挂点。 */
  adjustLoadCount(n) {
    if (this.state !== STATE.STATION) return;
    const target = clamp(n, 0, Math.min(this.capacity, this.passengersRemaining));
    while (this.sim.count < target) {
      if (!this._boardRider({}, p => this.sim.loadNext({ ...p, align: this.sim.alignMode }))) break;
    }
    while (this.sim.count > target) {
      const slots = this.sim.occupiedSlots();
      const supports = new Set(slots.map(slot => slot.parentSlotId));
      const last = [...this.sim.occupied].reverse().find(id => !supports.has(id));
      if (!last) break;
      this.sim.unloadSlot(last);
      this.riders.delete(last);
    }
    this._emitLoad({ type: 'load', count: this.sim.count });
  }

  /** 手动在指定挂点安置乘客（可指定姿态、朝向、偏移、对齐与词条） */
  placeSlot(slotId, config = {}) {
    if (this.state !== STATE.STATION) return { ok: false, reason: 'not_station' };
    if (this.sim.count >= this.passengersRemaining) return { ok: false, reason: 'no_passengers' };
    const reason = this.sim.loadBlockReason(slotId);
    if (reason) return { ok: false, reason };
    const slot = this._boardRider(
      { align: this.sim.alignMode, ...config },
      (placement) => this.sim.loadSlot(slotId, placement),
    );
    if (!slot) return { ok: false, reason: 'blocked' };
    const placement = this.sim.getPlacement(slot.id);
    this._emitLoad({ type: 'place', slotId: slot.id, archetypeId: placement.archetype });
    return { ok: true, slot, placement };
  }

  /** 直接点击车身任意 3D 局部坐标放置乘客（自动按对齐方式落点并严格防重叠） */
  placeAtLocalPos(localPos, config = {}) {
    if (this.state !== STATE.STATION) return { ok: false, reason: 'not_station' };
    if (this.sim.count >= this.passengersRemaining) return { ok: false, reason: 'no_passengers' };
    const slot = this._boardRider(
      { align: this.sim.alignMode, ...config },
      (placement) => this.sim.loadAtLocalPos(localPos, placement),
    );
    if (!slot) return { ok: false, reason: 'full' };
    const placement = this.sim.getPlacement(slot.id);
    this._emitLoad({ type: 'place', slotId: slot.id, archetypeId: placement.archetype });
    return { ok: true, slot, placement };
  }

  /** 切换对齐模式并对现有乘客执行一键无重叠对齐 */
  setAlignMode(mode) {
    const res = this.sim.applyAlignment(mode);
    this._emitLoad({ type: 'align', alignMode: res.mode });
    return res;
  }

  /** 手动从指定挂点移下乘客（连带移下依赖它的子挂点） */
  removeSlot(slotId) {
    if (this.state !== STATE.STATION) return [];
    const removed = this.sim.unloadSlot(slotId);
    for (const id of removed) this.riders.delete(id);
    if (removed.length) this._emitLoad({ type: 'remove', slotId });
    return removed;
  }

  /** 调整已放置乘客的姿态与朝向 */
  setSlotConfig(slotId, config) {
    if (this.state !== STATE.STATION) return { ok: false, unloadedChildren: [] };
    const res = this.sim.setSlotConfig(slotId, config);
    if (res.ok) {
      for (const id of res.unloadedChildren) this.riders.delete(id);
      const archetype = res.placement.archetype;
      const identity = this.riders.get(slotId);
      if (identity && identity.archetype !== archetype) {
        this.riders.set(slotId, { ...identity, archetype });
      }
      this._emitLoad({ type: 'config', slotId, archetypeId: archetype });
    }
    return res;
  }

  cycleSlotPose(slotId) {
    if (this.state !== STATE.STATION) return { ok: false, unloadedChildren: [] };
    const res = this.sim.cycleSlotPose(slotId);
    if (res.ok) {
      for (const id of res.unloadedChildren) this.riders.delete(id);
      this._emitLoad({ type: 'pose', slotId });
    }
    return res;
  }

  rotateSlotYaw(slotId, step = 1) {
    if (this.state !== STATE.STATION) return { ok: false, unloadedChildren: [] };
    const res = this.sim.rotateSlotYaw(slotId, step);
    if (res.ok) {
      for (const id of res.unloadedChildren) this.riders.delete(id);
      this._emitLoad({ type: 'yaw', slotId });
    }
    return res;
  }

  /** 精细微调已放置乘客的局部 3D 位置偏移 */
  nudgeSlotOffset(slotId, dx = 0, dy = 0, dz = 0) {
    if (this.state !== STATE.STATION) return { ok: false };
    const res = this.sim.nudgeSlotOffset(slotId, dx, dy, dz);
    if (res.ok) this._emitLoad({ type: 'offset', slotId });
    return res;
  }

  resetSlotOffset(slotId) {
    if (this.state !== STATE.STATION) return { ok: false };
    const res = this.sim.resetSlotOffset(slotId);
    if (res.ok) this._emitLoad({ type: 'offset', slotId });
    return res;
  }

  /** 一键将选中乘客贴紧最近对象形成零重叠环抱（前后抱腰 / 并排抱团） */
  snapSlotToHug(slotId, preferredTargetId = null) {
    if (this.state !== STATE.STATION) return { ok: false, reason: 'not_station' };
    const res = this.sim.snapToHugOffset(slotId, preferredTargetId);
    if (res.ok) this._emitLoad({ type: 'hug', slotId, targetId: res.targetId, hug: res.hug });
    return res;
  }

  /** 将乘客挪到新挂点，或与另一位已放置乘客互换挂点 */
  moveSlot(fromSlotId, toSlotId) {
    if (this.state !== STATE.STATION) return { ok: false, reason: 'not_station' };
    const srcIdentity = this.riders.get(fromSlotId);
    const dstIdentity = this.riders.get(toSlotId);
    const res = this.sim.moveSlot(fromSlotId, toSlotId);
    if (!res.ok) return res;
    if (res.swapped) {
      if (srcIdentity) this.riders.set(toSlotId, srcIdentity);
      if (dstIdentity) this.riders.set(fromSlotId, dstIdentity);
    } else {
      this.riders.delete(fromSlotId);
      if (srcIdentity) this.riders.set(toSlotId, srcIdentity);
    }
    for (const id of res.unloadedChildren ?? []) this.riders.delete(id);
    this._emitLoad({ type: 'move', slotId: toSlotId });
    return res;
  }

  /** 切换物理模式：'physics'（物理模拟，发车时开启） | 'static'（非模拟，全程稳态） */
  setPhysicsMode(mode) {
    this.physicsMode = mode === 'static' ? 'static' : 'physics';
    const shouldRun = this.state === STATE.DRIVING && this.physicsMode === 'physics';
    this.sim.setPhysicsActive(shouldRun);
    if (!shouldRun && this.state === STATE.STATION) this.sim.resetDynamics();
    this._emitLoad({ type: 'physics', physicsMode: this.physicsMode });
    return this.physicsMode;
  }

  /** 快捷阵型：清空 */
  clearLoad() {
    this.setLoadCount(0);
  }

  /** 快捷阵型：仅装绿色安全座 */
  loadSafePreset() {
    if (this.state !== STATE.STATION) return;
    const safeCount = this.vehicle.slots.filter((s) => s.tier === 1).length;
    this.setLoadCount(safeCount);
  }

  /** 快捷阵型：一键塞满（受限于待送人数） */
  loadMaxPreset() {
    this.setLoadCount(Math.min(this.capacity, this.passengersRemaining));
  }

  /** 快捷阵型：沿用上一趟的自定义摆位、姿态和朝向 */
  applyLastLayout() {
    if (this.state !== STATE.STATION || !this.lastLayout.length) return 0;
    this.sim.unloadAll();
    this.riders.clear();
    let placed = 0;
    const max = Math.min(this.capacity, this.passengersRemaining);
    for (const { slotId, ...config } of this.lastLayout) {
      if (placed >= max) break;
      const slot = this._boardRider(config, (placement) => this.sim.loadSlot(slotId, placement));
      if (slot) placed += 1;
    }
    this._emitLoad({ type: 'layout', capacity: max });
    return placed;
  }

  getWobblePreview() {
    const { count, com, totalMass, topHeight } = this.sim;
    let preview;
    if (count === 0) {
      preview = {
        targetRoll: 0,
        targetWheelie: 0,
        targetCompression: 0,
        riskLevel: 'safe',
        verdict: '空车试啥呀？先往车上塞几个人！',
      };
    } else {
      const emptyMass = this.vehicle.emptyMass ?? 120;
      const maxMass = this.vehicle.maxMass ?? (emptyMass + Math.max(1, this.capacity) * PASSENGER_MASS);
      const loadFactor = clamp((totalMass - emptyMass) / Math.max(1, maxMass - emptyMass), 0.1, 1.4);
      const targetRoll = clamp(com.x * 0.85 * (0.65 + 0.55 * loadFactor), -0.36, 0.36);
      const targetWheelie = com.z < -0.12
        ? clamp((-com.z - 0.12) * 1.15 * (0.6 + 0.6 * loadFactor), 0, 0.55)
        : 0;
      const targetCompression = clamp(0.06 + 0.20 * loadFactor, 0.04, 0.28);

      let riskLevel = 'safe';
      let verdict = '稳如老狗！这配重能端着咖喱跑全程！';
      if (Math.abs(targetRoll) >= 0.2) {
        riskLevel = 'wild';
        verdict = '侧倾快挨地了！上路必演单轮杂技！';
      } else if (targetWheelie >= 0.25) {
        riskLevel = 'wild';
        verdict = '车头蠢蠢欲动，一给油准翘头！';
      } else if (topHeight > 2.25 && this.level?.features?.height) {
        riskLevel = 'spicy';
        verdict = '头顶快擦限高杆了，发车记得按 S 缩头！';
      } else if (count >= this.capacity) {
        riskLevel = 'spicy';
        verdict = '减震吱呀惨叫，但咱印度神车扛得住！';
      }
      preview = { targetRoll, targetWheelie, targetCompression, riskLevel, verdict };
    }

    this.lastQuip = preview.verdict;
    this.emit('onWobbleTest', preview);
    return preview;
  }

  _makeIdentity(archetypeOverride) {
    identityCounter += 1;
    const seed = typeof this.level.id === 'number' ? this.level.id : 77;
    const outfit = (seed * 3 + identityCounter) % 6;
    const r = (seed * 31 + identityCounter * 17) % 100;
    const accessories = ['helmet', 'strawhat', 'cap', 'backpack', 'briefcase', null];
    const archetype = archetypeOverride === undefined
      ? assignQueueArchetype(this.level.id, this.queueOffset++)
      : getArchetype(archetypeOverride).id;
    return {
      outfit,
      accessory: accessories[r % accessories.length],
      skin: (identityCounter + seed) % 4,
      id: identityCounter,
      archetype,
    };
  }

  getNextQueuePreview(count = 4) {
    const length = Math.min(count, Math.max(0, this.passengersRemaining - this.sim.count));
    return Array.from({ length }, (_, i) => {
      const index = this.queueOffset + i;
      return { index, archetype: getArchetype(assignQueueArchetype(this.level.id, index)) };
    });
  }

  _hasArchetype(id) {
    for (const slotId of this.sim.occupied) {
      const archetype = this.riders.get(slotId)?.archetype ?? this.sim.getPlacement(slotId).archetype;
      if (archetype === id) return true;
    }
    return false;
  }

  hasSynergy(id) {
    return this.synergies.some((s) => s.id === id);
  }

  _formationPerks() {
    return this.formation?.perks ?? DEFAULT_FORMATION_PERKS;
  }

  depart() {
    if (this.state !== STATE.STATION || this.sim.count === 0) return false;
    this.lastLayout = this.sim.exportLayout();
    this.formation = evaluateFormation(this.sim, this.riders);
    this.synergies = evaluateSynergies(this.sim, this.riders);
    this.tripLog = {
      events: [],
      stuntCount: 0,
      spicyTurboCount: 0,
      currySpilled: 0,
      cowNearMisses: 0,
      closeDucks: 0,
      richCoins: 0,
      maxCombo: 0,
      hornEvents: 0,
      archetypeIds: [...new Set([...this.riders.values()].map((r) => r.archetype ?? 'normal'))],
      formationId: this.formation?.id ?? null,
      synergies: this.synergies.map((s) => ({ id: s.id, name: s.name, icon: s.icon })),
      dareCompleted: this.dareCompleted,
    };
    this.departedCount = this.sim.count;
    this.droppedThisTrip = 0;
    this.trips += 1;
    this.wave += 1;
    this.state = STATE.DRIVING;
    // 游戏开车瞬间才按模式开启物理模拟（非模拟模式则继续关闭）
    this.sim.setPhysicsActive(this.physicsMode === 'physics');
    this.stateTimer = 0;
    this.unloadPhase = null;
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.speed = 4;
    this.lastHardSteer = 0;
    this.wasHardSteering = false;
    this.hardSteerAge = 0;
    this.hardTurnTime = 0;
    this.whipTime = 0;
    this.flightSource = 'flat';
    this.duckHeld = false;
    this.jumpHeld = false;
    this.turboTimer = 0;
    this.spicyTimer = 0;
    this.curryHeat = 0;
    this.richTipTimer = 0;
    this.tiltStuntTimer = 0;
    this.tiltStuntCd = 0;
    this.wheelieStuntTimer = 0;
    this.wheelieStuntCd = 0;
    this.nearMissTimer = 0;
    this.nearMissCombo = 0;
    this.nearMissComboTimer = 0;
    this.jumpBufferTimer = 0;
    this.boostPadTimer = 0;
    this.bungeeTimer = 0;
    this.balloonTimer = 0;
    this.magnetTimer = 0;
    this.hornWaveTimer = 0;
    this.manualHornCd = 0;
    this.manualHornFlash = 0;
    this.slipTimer = 0;
    this.sim.bungeeShield = 0;
    this.track = generateTrack({
      seed: this.level.seed + (this.endless ? this.trips * 13 : 0),
      length: this.level.length,
      laneCount: this.level.laneCount,
      difficulty: this.level.difficulty,
      features: this.level.features,
    });
    this.emit('onDepart', {
      load: this.sim.count,
      trip: this.trips,
      levelId: this.level.id,
      endless: this.endless,
      track: this.track,
      riders: this.getRiders(),
    });
    return true;
  }

  getRiders() {
    return this.sim.occupiedSlots().map((slot) => ({
      slot,
      placement: this.sim.getPlacement(slot.id),
      identity: this.riders.get(slot.id),
    }));
  }

  getVehiclePose() {
    return {
      x: this.x,
      y: this.y,
      z: this.z,
      speed: this.speed,
      roll: this.sim.roll,
      wheelie: this.sim.wheelie,
      suspension: this.sim.suspension,
      ducking: this.sim.ducking,
      turbo: this.turboTimer > 0,
      spicy: this.spicyTimer > 0,
      disco: this._hasArchetype('disco'),
      bungee: this.bungeeTimer > 0 || this.sim.bungeeShield > 0,
      balloon: this.balloonTimer > 0,
      magnet: this.magnetTimer > 0,
      hornWave: this.hornWaveTimer > 0 ? 1 - this.hornWaveTimer / 0.75 : 0,
      boostPad: this.boostPadTimer > 0,
      slip: this.slipTimer > 0,
      returnProgress:
        this.state === STATE.RETURN ? clamp(1 - this.stateTimer / RETURN_TIME, 0, 1) : 0,
      timers: {
        turbo: this.turboTimer,
        nearMiss: this.nearMissTimer,
        boostPad: this.boostPadTimer,
        bungee: this.bungeeTimer,
        balloon: this.balloonTimer,
        magnet: this.magnetTimer,
      },
    };
  }

  _effectiveTargetSpeed() {
    const loadFactor = this.balloonTimer > 0 ? this.loadRatio * 0.45 : this.loadRatio;
    let target = tripSpeed(this.vehicle, loadFactor) * this._formationPerks().speedMult;
    if (this.duckHeld && this.boostPadTimer <= 0) target *= 0.82;
    if (this.turboTimer > 0) target *= 1.45;
    if (this.boostPadTimer > 0) target *= 1.35;
    if (this.nearMissTimer > 0) target *= 1.18;
    if (this.spicyTimer > 0) target *= 1.32;
    return target;
  }

  _awardStunt(kind, label, baseCoins) {
    const coins = Math.round(baseCoins * this._formationPerks().stuntMult);
    this.coins += coins;
    this.tripLog.stuntCount += 1;
    const type = kind === 'spicy_eruption' ? 'spicy_turbo' : 'stunt';
    this.tripLog.events.push({ type, kind });
    this.emit('onStunt', { kind, label, coins, x: this.x, z: this.z });
    if (kind === 'tilt_stunt' || kind === 'wheelie_stunt' || kind === 'spicy_eruption') {
      this._tryCompleteDare('stunt_show', { kind });
    }
  }

  _tryCompleteDare(trigger, ctx = {}) {
    if (this.dareCompleted || this.dare?.id !== trigger) return false;
    this.dareCompleted = true;
    this.coins += this.dare.reward;
    this.tripLog.dareCompleted = true;
    this.tripLog.events.push({ type: 'dare_complete', dareId: trigger });
    this.emit('onDareComplete', { ...this.dare, ...ctx, x: this.x, z: this.z });
    return true;
  }

  _addCurryHeat(amount) {
    if (this.spicyTimer > 0 || !this._hasArchetype('curry')) return;
    if (amount > 0 && this.hasSynergy('spice_party')) amount *= 1.5;
    this.curryHeat = Math.max(0, this.curryHeat + amount);
    if (this.curryHeat < 1) return;
    this.curryHeat = 0;
    this.spicyTimer = 1.6;
    this.tripLog.spicyTurboCount += 1;
    this.tripLog.currySpilled += 1;
    this._awardStunt('spicy_eruption', '🌶️ 香辣喷射！', 35);
  }

  update(dt, input = {}) {
    if (this.state === STATE.RESULTS) return;
    dt = clamp(dt, 0, 0.05);
    // 冲线即冻结计时，等已经失去支撑的乘客甩出，再按真实落座人数结算。
    if (this.state === STATE.DRIVING && this.z >= this.track.length && this.sim.pendingChain.size) {
      this.sim.advanceChains(dt);
      this._processSimEvents();
      if (!this.sim.pendingChain.size) this._arrive();
      return;
    }

    // 仅在实际驾驶中推进总计时器（站台摆位、冲线顿帧拍照、弹射回站均冻结计时，不惩罚欣赏高光）
    if (this.state === STATE.DRIVING) {
      if (this.endless) {
        this.timeLeft -= dt;
        if (this.timeLeft <= 0) {
          this.timeLeft = 0;
          this._finish();
          return;
        }
      } else {
        this.elapsed += dt;
      }
    }

    this.turboTimer = Math.max(0, this.turboTimer - dt);
    this.spicyTimer = Math.max(0, this.spicyTimer - dt);
    this.tiltStuntCd = Math.max(0, this.tiltStuntCd - dt);
    this.wheelieStuntCd = Math.max(0, this.wheelieStuntCd - dt);
    this.nearMissTimer = Math.max(0, this.nearMissTimer - dt);
    if (this.nearMissComboTimer > 0) {
      this.nearMissComboTimer = Math.max(0, this.nearMissComboTimer - dt);
      if (this.nearMissComboTimer === 0) this.nearMissCombo = 0;
    }
    this.boostPadTimer = Math.max(0, this.boostPadTimer - dt);
    const prevBungee = this.bungeeTimer;
    this.bungeeTimer = Math.max(0, this.bungeeTimer - dt);
    if (prevBungee > 0 && this.bungeeTimer === 0) this.sim.bungeeShield = 0;
    this.balloonTimer = Math.max(0, this.balloonTimer - dt);
    this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    this.hornWaveTimer = Math.max(0, this.hornWaveTimer - dt);
    this.manualHornCd = Math.max(0, this.manualHornCd - dt);
    this.manualHornFlash = Math.max(0, this.manualHornFlash - dt);
    if (this.manualHornCd <= TIMER_EPSILON) this.manualHornCd = 0;
    if (this.manualHornFlash <= TIMER_EPSILON) this.manualHornFlash = 0;
    this.slipTimer = Math.max(0, this.slipTimer - dt);
    this.shake = Math.max(0, this.shake - dt * 3.2);

    switch (this.state) {
      case STATE.STATION:
        this._updateStation(dt, input);
        break;
      case STATE.DRIVING:
        this._updateDriving(dt, input);
        break;
      case STATE.UNLOADING:
        this._updateUnloading(dt);
        break;
      case STATE.RETURN:
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) this._afterReturn();
        break;
      default:
        break;
    }
    this.envelope = computeEnvelope(this.vehicle, this.sim);
  }

  _updateStation(dt) {
    this.sim.update(dt, { accel: 0, latAccel: 0, ducking: false, turbo: false, bungee: false, balloon: false });
    this.sim.drainEvents();
  }

  _updateUnloading(dt) {
    this.stateTimer -= dt;
    if (this.unloadPhase === 'photo') {
      // 顿帧期间保持车上乘客欢呼姿态，车辆静止
      this.speed = Math.max(0, this.speed - 28 * dt);
      if (this.stateTimer <= 0) {
        this._beginCelebrate();
      }
      return;
    }
    this.speed = Math.max(0, this.speed - 14 * dt);
    this.sim.update(dt, { accel: 0, latAccel: 0, ducking: false, turbo: false, bungee: false, balloon: false });
    this.sim.drainEvents();
    if (this.stateTimer <= 0) this._afterUnload();
  }

  _beginCelebrate() {
    if (this.unloadPhase === 'celebrate') return;
    this.unloadPhase = 'celebrate';
    this.stateTimer = CELEBRATE_TIME;
    const riders = this.getRiders();
    const slots = this.sim.unloadAll();
    this.riders.clear();
    this.emit('onUnloadPop', {
      slots,
      riders,
      arrival: this.lastArrival,
    });
  }

  /** 玩家在拍立得停留期间可按空格/点击提前弹射回站 */
  skipUnload() {
    if (this.state !== STATE.UNLOADING) return false;
    if (this.unloadPhase === 'photo') return false;
    this._afterUnload();
    return true;
  }

  _steeringLoad(dt, steer, previousVx, slipCorrected) {
    const direction = Math.sign(steer);
    const hard = Math.abs(steer) >= 0.7;
    const moving = Math.abs(this.vx) > 0.4;
    const atWall = Math.abs(this.x) >= this.track.roadHalfWidth - 0.15 - 1e-6 && !moving;
    this.whipTime = Math.max(0, this.whipTime - dt);
    this.hardSteerAge += dt;
    const onset = hard && (!this.wasHardSteering || direction !== this.lastHardSteer);
    if (onset) {
      if (direction === -this.lastHardSteer && this.hardSteerAge <= 0.55 + TIMER_EPSILON
          && direction * previousVx < -0.4 && !atWall) this.whipTime = 0.55;
      this.lastHardSteer = direction;
      this.hardSteerAge = 0;
    }
    this.wasHardSteering = hard;
    if (!hard || atWall) this.whipTime = 0;
    this.hardTurnTime = hard && moving && !onset && this.vx * steer > 0 ? this.hardTurnTime + dt : 0;
    const power = clamp(this.speed / 16, 0, 1.6);
    const sustained = this.hardTurnTime > 1.2 && this.loadRatio >= 0.75 && this.speed >= 13;
    const slipping = this.slipTimer > 0 && !atWall;
    const hardLoad = this.whipTime > 0 || sustained;
    const hazard = slipping ? 'slip' : (hardLoad ? 'centrifugal' : '');
    const snap = (this.vx - previousVx) / Math.max(dt, 0.001);
    let lateral = 0;
    if (moving && !atWall) {
      lateral = clamp(snap * 0.65, -22, 22) + steer * power * 5;
      if (sustained) lateral += direction * 30 * power;
      if (this.whipTime > 0) lateral += direction * 52 * power * this.whipTime / 0.55;
      if (slipping) lateral += this.slipDir * 43;
    }
    const centered = Math.abs(steer) < 0.1;
    const correcting = !hard && steer * previousVx < -0.1;
    const rescueAction = slipCorrected || (!slipping && correcting) ? 'countersteer'
      : centered && !slipping ? 'center' : '';
    return {
      latAccel: lateral,
      gripLatAccel: centered && !slipping ? 0 : lateral,
      hazard,
      steady: !slipping && (centered || atWall),
      rescueAction,
    };
  }

  _updateDriving(dt, input) {
    const perks = this._formationPerks();
    const effLoad = this.balloonTimer > 0 ? this.loadRatio * 0.45 : this.loadRatio;
    const steerInput = clamp(input.steer ?? 0, -1, 1);
    const maxLat = 7.2 * (1 - 0.22 * effLoad);
    const response = 13 - 4 * effLoad;
    const targetVx = steerInput * maxLat;
    const previousVx = this.vx;
    this.vx += (targetVx - this.vx) * (1 - Math.exp(-dt * response));
    this.duckHeld = !!input.duck;
    const slipCorrected = this.slipTimer > 0 && steerInput * this.slipDir < -0.15;
    if (this.duckHeld || slipCorrected || this.bungeeTimer > 0) this.slipTimer = 0;

    // 严重左右偏心时的轻度跑偏感
    if (Math.abs(steerInput) < 0.05 && this.speed > 5 && this.sim.lateralDrift !== 0) {
      this.vx += this.sim.lateralDrift * 0.65 * dt;
    }
    // 香蕉皮打滑甩尾（按住 S 或绑绳可抵消）
    if (this.slipTimer > 0) {
      this.vx += this.slipDir * 10.5 * dt;
    }

    this.x += this.vx * dt;
    const bound = this.track.roadHalfWidth - 0.15;
    if (this.x < -bound) {
      this.x = -bound;
      this.vx = Math.max(0, this.vx);
    } else if (this.x > bound) {
      this.x = bound;
      this.vx = Math.min(0, this.vx);
    }

    // 跳跃（含 140ms 输入缓冲：空中落地前提前按跳，触地帧立刻起跳不吃键）
    const wantJump = !!input.jump;
    if (wantJump && !this.jumpHeld) this.jumpBufferTimer = 0.14;
    else this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    if (this.jumpBufferTimer > 0 && this.grounded) {
      const massFactor = Math.pow(this.vehicle.emptyMass / this.sim.totalMass, 0.35);
      const balloonBoost = this.balloonTimer > 0 ? 1.38 : 1;
      this.vy = this.vehicle.jumpVelocity * massFactor * balloonBoost * perks.jumpMult;
      this.flightSource = 'flat';
      this.grounded = false;
      this.jumpBufferTimer = 0;
      this.emit('onJump', { speed: this.vy, balloon: this.balloonTimer > 0 });
    }
    this.jumpHeld = wantJump;

    if (!this.grounded) {
      const grav = this.balloonTimer > 0 ? GRAVITY * 0.78 : GRAVITY;
      this.vy -= grav * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        const landingSpeed = -this.vy;
        this.y = 0;
        this.vy = 0;
        this.grounded = true;
        if (landingSpeed > 3) {
          const dropped = this.sim.applyVerticalImpact(landingSpeed, this.duckHeld, this.flightSource);
          if (this.sim.physicsActive) this.sim.suspension += Math.min(0.13, landingSpeed * 0.015);
          this.shake = Math.max(this.shake, clamp(landingSpeed / 12, 0.15, 0.8));
          this.emit('onLand', { speed: landingSpeed, dropped: dropped.length });
          this._addCurryHeat(0.38);
        }
      }
    }

    // 速度
    const prevSpeed = this.speed;
    const targetSpeed = this._effectiveTargetSpeed();
    const accelRate = this.vehicle.accel * (1 - 0.28 * effLoad);
    if (this.speed < targetSpeed) this.speed = Math.min(targetSpeed, this.speed + accelRate * dt);
    else this.speed = Math.max(targetSpeed, this.speed - 11 * dt);
    this.prevSpeed = prevSpeed;

    this.z += this.speed * dt;

    this.sim.update(dt, {
      accel: (this.speed - prevSpeed) / Math.max(dt, 0.001),
      ...this._steeringLoad(dt, steerInput, previousVx, slipCorrected),
      ducking: this.duckHeld,
      turbo: this.turboTimer > 0,
      bungee: this.bungeeTimer > 0,
      balloon: this.balloonTimer > 0,
      gripRegenMult: perks.gripRegenMult * (this._hasArchetype('disco') ? 1.3 : 1),
    });
    const humanTower = this.synergies.find((s) => s.id === 'human_tower');
    if (humanTower?.slots.every((id) => this.sim.occupied.has(id))) {
      this.sim.restoreGrip(humanTower.slots[1], 0.18 * dt);
    }

    const vipBodyguard = this.synergies.find((s) => s.id === 'vip_bodyguard');
    if (vipBodyguard?.slots.every((id) => this.sim.occupied.has(id))) {
      this.sim.restoreGrip(vipBodyguard.slots[1], 0.22 * dt);
    }

    // 按键同帧立即刷新碰撞包络，消除 S 压低缩身 1 帧输入延迟
    this.envelope = computeEnvelope(this.vehicle, this.sim);
    this._addCurryHeat(dt * (Math.abs(this.sim.roll) > 0.14 ? 0.85 : -0.15));

    this._stepEntities(dt);
    this._processCollisions();
    this._processPickups();
    this._processNearMisses();
    const droppedBefore = this.droppedThisTrip;
    this._processSimEvents();

    if (this._hasArchetype('rich')) {
      this.richTipTimer += dt;
      if (this.richTipTimer + TIMER_EPSILON >= 2.5) {
        this.richTipTimer = 0;
        const gain = Math.round((12 + (this.hasSynergy('curry_sponsor') ? 10 : 0)) * perks.coinMult);
        this.coins += gain;
        this.tripLog.richCoins += gain;
        this.emit('onRichTip', { coins: gain, x: this.x, z: this.z });
      }
    }

    const tilting = this.droppedThisTrip === droppedBefore &&
      Math.abs(this.sim.roll) >= 0.17 && this.speed > 7 && this.sim.count >= 2;
    this.tiltStuntTimer = tilting ? this.tiltStuntTimer + dt : 0;
    if (this.tiltStuntTimer + TIMER_EPSILON >= 1 && this.tiltStuntCd <= 0) {
      this.tiltStuntTimer = 0;
      this.tiltStuntCd = 3.5;
      this._awardStunt('tilt_stunt', '🛞 单轮杂技！', 45);
    }

    const wheelie = this.sim.wheelie >= 0.36 && this.speed > 6;
    this.wheelieStuntTimer = wheelie ? this.wheelieStuntTimer + dt : 0;
    if (this.wheelieStuntTimer + TIMER_EPSILON >= 0.85 && this.wheelieStuntCd <= 0) {
      this.wheelieStuntTimer = 0;
      this.wheelieStuntCd = 3.5;
      this._awardStunt('wheelie_stunt', '🚀 翘头起飞！', 40);
    }
    this._updateWarning();

    if (this.z >= this.track.length) {
      this.z = this.track.length;
      if (!this.sim.pendingChain.size) this._arrive();
    }
  }

  _magnetRadius() {
    const itemRadius = this.magnetTimer > 0 ? 5.5 + this.sim.count * 0.2 : 0;
    return itemRadius + (this._hasArchetype('disco') ? 1.8 : 0);
  }

  _stepEntities(dt) {
    const triggerZ = this.z;
    const magnetRadius = this._magnetRadius();
    for (const e of this.track.entities) {
      if (e.active === false) continue;
      if (e.type === 'cow' && e.hornMotion) {
        const hop = e.hornMotion;
        hop.elapsed = Math.min(0.42, hop.elapsed + dt);
        const t = hop.elapsed / 0.42;
        const easing = t * t * (3 - 2 * t);
        e.x = hop.from + (hop.to - hop.from) * easing;
        e.hornHop = Math.min(1, hop.height * (1 - t) + 4 * t * (1 - t));
        if (t === 1) delete e.hornMotion;
      } else if (e.type === 'car_slow' || e.type === 'bus') {
        e.z += e.speed * dt;
      } else if (e.type === 'car_lane_change') {
        e.z += e.speed * dt;
        const ahead = e.z - triggerZ;
        if (e.state === 'cruise' && ahead > 0 && ahead < 34) {
          e.state = 'warn';
          e.warnTimer = e.warnTime;
        } else if (e.state === 'warn') {
          e.warnTimer -= dt;
          if (e.warnTimer <= 0) e.state = 'changing';
        } else if (e.state === 'changing') {
          e.laneChangeProgress = Math.min(1, e.laneChangeProgress + dt / 0.7);
          if (e.laneChangeTo !== null && e.laneChangeTo !== undefined && e.laneChangeTo >= 0) {
            const from = e.lane;
            const to = e.laneChangeTo;
            const laneCount = this.track.laneCount;
            const center = (i) => (i - (laneCount - 1) / 2) * this.track.laneWidth;
            e.x = center(from) + (center(to) - center(from)) * e.laneChangeProgress;
          }
        }
      } else if (e.type === 'crosser' || e.type === 'pedestrian') {
        if (e.state === 'wait') {
          const dist = e.z - triggerZ;
          if (dist > 0 && dist < e.triggerRange) {
            e.state = 'warn';
            e.warnTimer = 1.15;
          }
        } else if (e.state === 'warn') {
          e.warnTimer -= dt;
          if (e.warnTimer <= 0) e.state = 'crossing';
        } else if (e.state === 'crossing') {
          e.x += e.crossDir * e.speed * dt;
          if (Math.abs(e.x) > this.track.roadHalfWidth + 3) {
            e.active = false;
          }
        } else if (e.state === 'flee') {
          e.x -= e.crossDir * 2.6 * dt;
          if (Math.abs(e.x) > this.track.roadHalfWidth + 4) e.active = false;
        }
      } else if (
        magnetRadius > 0 &&
        (e.type === 'coin' || e.type === 'bill' || e.type === 'time_bonus') &&
        Math.abs(e.z - triggerZ) < magnetRadius + 3
      ) {
        const dx = this.x - e.x;
        const dz = this.z - e.z;
        const dist = Math.hypot(dx, dz);
        if (dist < magnetRadius + 2 && dist > 0.05) {
          const pull = clamp(dt * 12, 0, 1);
          e.x += dx * pull;
          e.z += dz * pull * 0.6;
        }
      }
    }
  }

  _startCowHop(cow, distance) {
    const edge = this.track.roadHalfWidth - 0.9;
    const dir = cow.x >= this.x ? 1 : -1;
    cow.hornHopDir = dir;
    cow.hornHop ??= 0;
    cow.hornMotion = { from: cow.x, to: clamp(cow.x + dir * distance, -edge, edge), elapsed: 0, height: cow.hornHop };
    cow.state = 'startled';
  }

  triggerManualHorn() {
    if (this.state !== STATE.DRIVING || this.manualHornCd > 0) {
      return {
        ok: false,
        reason: this.state !== STATE.DRIVING ? 'not_driving' : 'cooldown',
        cooldown: this.manualHornCd,
      };
    }

    this.manualHornCd = 4.5;
    this.manualHornFlash = 0.65;
    this.hornWaveTimer = 0.75;
    this.shake = Math.max(this.shake, 0.2);
    let cowsNudged = 0;
    let pedsCleared = 0;
    let carsTaunted = 0;
    for (const e of this.track.entities) {
      if (e.active === false) continue;
      const dz = e.z - this.z;
      if (dz < -1 || dz > 26) continue;
      if (e.type === 'cow') {
        this._startCowHop(e, 1.35);
        cowsNudged += 1;
      } else if (
        (e.type === 'pedestrian' || e.type === 'crosser') &&
        (e.state === 'warn' || e.state === 'crossing')
      ) {
        e.state = 'flee';
        pedsCleared += 1;
      } else if (
        (e.type === 'car_slow' || e.type === 'car_lane_change') &&
        dz <= 16 && Math.abs(e.x - this.x) < 2.2
      ) {
        carsTaunted += 1;
      }
    }

    const discoPulse = this._hasArchetype('disco');
    if (discoPulse) {
      for (const id of this.sim.occupied) {
        if (this.sim.rescueGrip(id, 'disco')) this.slipTimer = 0;
        else this.sim.restoreGrip(id, 0.25);
      }
      this._processSimEvents();
      if (cowsNudged > 0 || carsTaunted > 0) this.coins += 15;
    }
    if (cowsNudged > 0 || carsTaunted > 0 || discoPulse) this.tripLog.hornEvents += 1;
    if (cowsNudged > 0) {
      this._awardStunt('horn_cow', '📣 按喇叭请神牛让道！', 30);
    } else if (carsTaunted > 0) {
      this._awardStunt('horn_taunt', '📣 贴脸鸣笛催路！', 25);
    }

    const result = { ok: true, cowsNudged, pedsCleared, carsTaunted, discoPulse, x: this.x, z: this.z };
    this.emit('onManualHorn', result);
    return result;
  }

  _triggerSuperHorn(origin) {
    this.hornWaveTimer = 0.75;
    this.shake = Math.max(this.shake, 0.35);
    const edge = this.track.roadHalfWidth - 0.9;
    let cleared = 0;
    for (const e of this.track.entities) {
      if (e.active === false) continue;
      const dz = e.z - this.z;
      if (dz < -2 || dz > 44) continue;
      if (e.type === 'car_slow' || e.type === 'car_lane_change') {
        const dir = e.x >= this.x ? 1 : -1;
        e.x = clamp(e.x + dir * 2.1, -edge, edge);
        cleared += 1;
      } else if (e.type === 'cow') {
        this._startCowHop(e, 2.3);
        cleared += 1;
      } else if (e.type === 'fruit_stall' || e.type === 'cardboard') {
        e.active = false;
        this.coins += 15;
        cleared += 1;
      }
    }
    this.emit('onPickup', { type: 'super_horn', cleared, x: origin.x, z: origin.z });
  }

  _processCollisions() {
    const pose = { x: this.x, z: this.z, speed: this.speed, length: this.vehicle.length, y: this.y, vy: this.vy };
    for (const e of this.track.entities) {
      if (e.active === false || e.hitOnce) continue;
      if (e.kind === 'pickup') continue;
      if (Math.abs(e.z - this.z) > 45) continue;
      const hit = collideEntity(pose, this.envelope, e);
      if (!hit) {
        // 惊险钻杆奖励：阵型原车高超过限高，但按住 S 贴头皮钻过晾衣绳/限高杆
        if (
          (e.type === 'height_bar' || e.type === 'clothesline') &&
          !e.duckBonusDone &&
          this.sim.ducking &&
          Math.abs(this.z - e.z) <= this.vehicle.length / 2 + 0.35
        ) {
          const clearance = e.clearance ?? 2.25;
          if (this.sim.topHeight > clearance + 0.01 && this.envelope.height <= clearance + 0.001) {
            e.duckBonusDone = true;
            this.coins += 25;
            this.nearMissTimer = Math.max(this.nearMissTimer, 0.55);
            this.tripLog.closeDucks += 1;
            this.emit('onCloseDuck', { bonus: 25, x: this.x, z: this.z });
            this._tryCompleteDare('close_duck_dare');
          }
        }
        continue;
      }
      switch (hit.kind) {
        case 'height': {
          e.hitOnce = true;
          const dropped = this.sim.applyHeightSweep(hit.barBottom);
          this.speed *= 0.68;
          this.shake = Math.max(this.shake, 0.9);
          this.emit('onImpact', {
            kind: 'height',
            dropped: dropped.length,
            z: this.z,
            barType: e.type,
            swept: dropped.length > 0,
          });
          break;
        }
        case 'rear': {
          e.active = false;
          const rel = 8 + (hit.relative ?? 0) * 0.8;
          this.speed *= hit.severity >= 2 ? 0.3 : 0.48;
          const count = hit.severity >= 2 ? 2 : 1;
          const dropped = this.sim.applyRearImpact(rel, count);
          this.shake = Math.max(this.shake, 0.85);
          this.emit('onImpact', { kind: 'rear', severity: hit.severity, dropped: dropped.length, x: e.x, z: e.z });
          break;
        }
        case 'side': {
          e.active = false;
          this.speed *= 0.8;
          const maxCount = hit.severity >= 2 ? Infinity : 2;
          const dropped = this.sim.applySideImpact(hit.side, maxCount, hit.severity >= 2 ? 18 : 10);
          this.shake = Math.max(this.shake, 0.6);
          this.emit('onImpact', { kind: 'side', side: hit.side, dropped: dropped.length, x: e.x, z: e.z });
          break;
        }
        case 'smash': {
          e.active = false;
          this.speed *= 0.86;
          const sideNum = e.side ?? (e.x < 0 ? -1 : 1);
          const dropped = this.sim.applySideImpact(sideNum < 0 ? 'left' : 'right', 1, 8);
          this.shake = Math.max(this.shake, 0.4);
          this.emit('onImpact', { kind: 'smash', type: e.type, x: e.x, z: e.z, dropped: dropped.length });
          break;
        }
        case 'pedestrian': {
          e.hitOnce = true;
          e.state = 'flee';
          this.speed *= 0.82;
          const dropped = this.sim.applySideImpact(hit.side, 1, 8);
          this.emit('onImpact', { kind: 'pedestrian', side: hit.side, dropped: dropped.length, x: e.x, z: e.z });
          break;
        }
        case 'cow': {
          e.hitOnce = true;
          const dropped = this.sim.applyCowHit(this.speed);
          this.speed = Math.min(this.speed, 3.2);
          this.z = Math.max(0, this.z - 1.2);
          this.shake = Math.max(this.shake, 1);
          this.emit('onImpact', { kind: 'cow', dropped: dropped.length, x: e.x, z: e.z });
          break;
        }
        case 'bump': {
          e.hitOnce = true;
          this.flightSource = 'flat';
          this.vy = Math.max(this.vy, 2.2);
          this.grounded = false;
          const dropped = this.sim.applyVerticalImpact(clamp(this.speed * 0.55, 4, 11), this.duckHeld, 'bump');
          this.shake = Math.max(this.shake, 0.35);
          this.emit('onImpact', { kind: 'bump', dropped: dropped.length, z: this.z });
          this._addCurryHeat(0.38);
          break;
        }
        case 'ramp': {
          e.hitOnce = true;
          this.flightSource = 'ramp';
          const massFactor = Math.pow(this.vehicle.emptyMass / this.sim.totalMass, 0.35);
          const balloonBoost = this.balloonTimer > 0 ? 1.25 : 1;
          this.vy = 7.2 * massFactor * balloonBoost * this._formationPerks().jumpMult;
          this.grounded = false;
          this.emit('onJump', { speed: this.vy, ramp: true });
          break;
        }
        case 'boost_pad': {
          e.hitOnce = true;
          this.boostPadTimer = Math.max(this.boostPadTimer, e.value ?? 1.8);
          this.emit('onPickup', { type: 'boost_pad', x: e.x, z: e.z });
          break;
        }
        case 'slip': {
          e.hitOnce = true;
          this.slipTimer = this.duckHeld || this.bungeeTimer > 0 ? 0 : 1.65;
          this.slipDir = hit.side ?? (e.id % 2 ? 1 : -1);
          this.shake = Math.max(this.shake, 0.32);
          this.emit('onImpact', { kind: 'slip', side: this.slipDir, dropped: 0, x: e.x, z: e.z });
          break;
        }
        default:
          break;
      }
    }
  }

  _processPickups() {
    const pose = { x: this.x, z: this.z, speed: this.speed, length: this.vehicle.length, y: this.y };
    const magnetRadius = this._magnetRadius();
    const { coinMult } = this._formationPerks();
    for (const e of this.track.entities) {
      if (e.kind !== 'pickup' || e.active === false) continue;
      if (Math.abs(e.z - this.z) > Math.max(8, magnetRadius + 2)) continue;
      if (!collectEntity(pose, this.envelope, e, magnetRadius)) continue;
      if (e.type === 'vip_hitchhiker') {
        e.active = false;
        const slot = this.sim.attachHitchhiker();
        if (slot) {
          this.riders.set(slot.id, { ...this._makeIdentity(), hitchhiker: true, vip: true });
          this.coins += 40;
          if (this.endless) this.timeLeft = Math.min(999, this.timeLeft + 3);
          else this.elapsed = Math.max(0, this.elapsed - 2);
          this.emit('onPickup', { type: 'vip_hitchhiker', slotId: slot.id, x: e.x, z: e.z });
        } else {
          this.emit('onPickup', { type: 'vip_full', x: e.x, z: e.z });
        }
        continue;
      }
      e.active = false;
      if (e.type === 'coin' || e.type === 'bill') {
        const value = Math.round(e.value * coinMult);
        this.coins += value;
        this.emit('onPickup', { type: e.type, value, x: e.x, z: e.z });
      } else if (e.type === 'turbo_can') {
        this.turboTimer = 3;
        this.emit('onPickup', { type: 'turbo', x: e.x, z: e.z });
      } else if (e.type === 'time_bonus') {
        if (this.endless) this.timeLeft = Math.min(999, this.timeLeft + e.value);
        else this.elapsed = Math.max(0, this.elapsed - e.value);
        this.emit('onPickup', { type: 'time', value: e.value, x: e.x, z: e.z });
      } else if (e.type === 'hitchhiker') {
        const slot = this.sim.attachHitchhiker();
        if (slot) {
          this.riders.set(slot.id, { ...this._makeIdentity(), hitchhiker: true });
          this.coins += 10;
          if (this.endless) this.timeLeft = Math.min(999, this.timeLeft + 1);
          else this.elapsed = Math.max(0, this.elapsed - 1);
          this.emit('onPickup', { type: 'hitchhiker', slotId: slot.id, x: e.x, z: e.z });
        }
      } else if (e.type === 'bungee_strap') {
        this.bungeeTimer = e.value ?? 5;
        this.sim.bungeeShield = 1;
        this.emit('onPickup', { type: 'bungee_strap', duration: this.bungeeTimer, x: e.x, z: e.z });
      } else if (e.type === 'balloon_pack') {
        this.balloonTimer = e.value ?? 5;
        this.emit('onPickup', { type: 'balloon_pack', duration: this.balloonTimer, x: e.x, z: e.z });
      } else if (e.type === 'super_horn') {
        this._triggerSuperHorn(e);
      } else if (e.type === 'fare_magnet') {
        this.magnetTimer = e.value ?? 6;
        this.emit('onPickup', { type: 'fare_magnet', duration: this.magnetTimer, x: e.x, z: e.z });
      }
    }
  }

  _processNearMisses() {
    const pose = { x: this.x, z: this.z, speed: this.speed, length: this.vehicle.length, y: this.y };
    for (const e of this.track.entities) {
      if (e.nearMissDone) continue;
      if (Math.abs(e.z - this.z) > 30) continue;
      if (!nearMissCheck(pose, this.envelope, e)) continue;
      e.nearMissDone = true;
      this.nearMissCombo = Math.min(5, this.nearMissCombo + 1);
      this.nearMissComboTimer = 3.5;
      this.tripLog.maxCombo = Math.max(this.tripLog.maxCombo, this.nearMissCombo);
      const multiplier = 1 + Math.floor(this.loadRatio * 3);
      const gain = 10 * multiplier + (this.nearMissCombo - 1) * 5;
      this.coins += gain;
      this.nearMissTimer = 0.8 + Math.min(0.4, (this.nearMissCombo - 1) * 0.1);
      this.emit('onNearMiss', {
        x: e.x,
        z: e.z,
        gain,
        multiplier,
        combo: this.nearMissCombo,
        type: e.type,
        count: this.sim.count,
      });
      if (e.type === 'cow') {
        this.tripLog.cowNearMisses += 1;
        this.tripLog.events.push({ type: 'cow_near_miss' });
        this._awardStunt('cow_bullfighter', '🐄 神牛贴脸杀！', 60);
        this._tryCompleteDare('cow_bullfighter');
      }
      this._addCurryHeat(0.38);
    }
  }

  _processSimEvents() {
    const events = this.sim.drainEvents();
    for (const ev of events) {
      if (ev.type === 'bungee_save') {
        this.bungeeTimer = Math.min(this.bungeeTimer, 0.35);
        this.emit('onBungeeSave', { reason: ev.reason, x: this.x, z: this.z });
        continue;
      }
      if (ev.type === 'grip_danger' || ev.type === 'chain_warning') {
        this.emit(ev.type === 'grip_danger' ? 'onGripDanger' : 'onChainWarning', { ...ev, x: this.x, z: this.z });
        continue;
      }
      if (ev.type === 'grip_rescue') {
        this.coins += 15;
        this.tripLog.events.push({ type: 'grip_rescue', slotId: ev.slotId, reason: ev.reason });
        this.emit('onGripRescue', { ...ev, coins: 15, x: this.x, z: this.z });
        continue;
      }
      if (ev.type !== 'detach') continue;
      const identity = this.riders.get(ev.slotId);
      const archetypeId = identity?.archetype ?? ev.placement?.archetype ?? 'normal';
      this.riders.delete(ev.slotId);
      this.dropped += 1;
      this.droppedThisTrip += 1;
      this.tripLog.events.push({ type: 'drop', archetypeId, slotId: ev.slotId, reason: ev.reason });
      this.tiltStuntTimer = 0;
      this.emit('onDetach', {
        ...ev,
        identity,
        vehicle: { x: this.x, y: this.y, z: this.z },
        speed: this.speed,
      });
      if (archetypeId === 'rich') this.emit('onRichDrop', { x: this.x, z: this.z, coins: 20 });
    }
  }

  _updateWarning() {
    let best = null;
    let bestDist = 40;
    for (const e of this.track.entities) {
      if (e.active === false) continue;
      const d = e.z - this.z;
      if (d < 0 || d > bestDist) continue;
      let kind = null;
      if (e.type === 'height_bar' || e.type === 'clothesline') kind = 'LOW_BAR';
      else if (e.type === 'cow') kind = 'COW';
      else if (e.type === 'car_lane_change' && e.state === 'warn') kind = 'LANE_CHANGE';
      else if (e.type === 'crosser' || e.type === 'pedestrian') kind = 'CROSSING';
      else if (e.type === 'ramp') kind = 'RAMP';
      else if (e.type === 'banana_slick') kind = 'SLIP';
      if (kind) {
        bestDist = d;
        best = { kind, z: e.z, type: e.type };
      }
    }
    this.warning = best;
  }

  _buildArrivalSummary(riders = this.getRiders()) {
    const survivors = riders.length;
    const vipCount = riders.filter((r) => r.identity?.vip).length;
    const deliveryCredit = survivors + vipCount;
    const diag = this.sim.getDiagnostics(this.level.features);
    const perks = this._formationPerks();
    const styleMultiplier = diag.styleMultiplier + perks.styleBonus;
    const hasLeft = riders.some((r) => r.slot.zone === 'left');
    const hasRight = riders.some((r) => r.slot.zone === 'right');
    const hasRoofProne = riders.some(
      (r) => (r.slot.zone === 'roof' || r.slot.zone === 'shoulder') && r.placement.pose === 'prone',
    );
    const hasShoulder = riders.some((r) => r.slot.layer >= 2);

    let stamp = '安全抵达';
    let subtitle = `成功送达 ${survivors}/${this.departedCount} 人`;
    if (survivors === 0) {
      stamp = '寂寞冲线';
      subtitle = `0/${this.departedCount} 全掉半路了…`;
    } else if (survivors === this.capacity && this.droppedThisTrip === 0) {
      stamp = '满挂神车！';
      subtitle = `${survivors}/${this.capacity} 无伤满载破风！`;
    } else if (diag.standingCount >= 2 && diag.standingCount === survivors) {
      stamp = '杂技团长';
      subtitle = `全员 ${survivors} 人站立冲浪冲线！`;
    } else if (diag.standingCount >= 1) {
      stamp = '街头冲浪手';
      subtitle = `${diag.standingCount} 人站立炫技送达！`;
    } else if (diag.backwardCount >= 2) {
      stamp = '倒行逆施';
      subtitle = `${diag.backwardCount} 人背身反坐冲过终点！`;
    } else if (hasRoofProne) {
      stamp = '贴地飞行';
      subtitle = '车顶趴伏完美钻过限高！';
    } else if (hasLeft && hasRight && this.droppedThisTrip === 0) {
      stamp = '人肉门帘';
      subtitle = '两侧外挂零刮蹭全员抵达！';
    } else if (Math.abs(diag.balanceVal) >= 0.48 && survivors >= 2) {
      stamp = '歪把子车神';
      subtitle = '偏心配重照样稳冲终点！';
    } else if (vipCount > 0) {
      stamp = '顺风赚翻';
      subtitle = `顺手捞到 VIP（1 人顶 2 人）！`;
    } else if (hasShoulder && this.droppedThisTrip === 0) {
      stamp = '叠罗汉大师';
      subtitle = '2 层骑肩稳稳冲线！';
    } else if (this.droppedThisTrip >= 2) {
      stamp = '惨胜送达';
      subtitle = `艰难护送 ${survivors}/${this.departedCount} 人到站`;
    } else if (this.droppedThisTrip === 0 && survivors >= 3) {
      stamp = '稳如老狗';
      subtitle = `${survivors}/${this.departedCount} 零掉落抵达！`;
    }

    const styleCoins =
      survivors > 0 ? Math.round(survivors * 10 * Math.max(0, styleMultiplier - 1) + (this.droppedThisTrip === 0 ? survivors * 5 : 0)) : 0;
    const curryBonus = this._hasArchetype('curry') && (this.tripLog?.currySpilled ?? 0) === 0 ? 60 : 0;
    const richBonus = 30 * riders.filter(
      ({ identity, placement }) => (identity?.archetype ?? placement.archetype) === 'rich',
    ).length;
    const tabloid = composeTabloidReport({
      delivered: survivors,
      lost: this.droppedThisTrip,
      boarded: this.departedCount,
      capacity: this.capacity,
      styleMult: styleMultiplier,
    }, this.tripLog);

    return {
      trip: this.trips,
      survivors,
      vipCount,
      deliveryCredit,
      departed: this.departedCount,
      droppedThisTrip: this.droppedThisTrip,
      styleMultiplier,
      styleCoins,
      formation: this.formation,
      synergies: this.synergies,
      tabloid,
      dare: this.dare,
      dareCompleted: this.dareCompleted,
      stuntCount: this.tripLog?.stuntCount ?? 0,
      curryBonus,
      richBonus,
      physicsMode: this.physicsMode,
      alignMode: this.sim.alignMode,
      stamp,
      subtitle,
      grayscale: survivors === 0,
      riders,
    };
  }

  _arrive() {
    const riders = this.getRiders();
    if (riders.some(({ placement }) => placement.pose === 'stand')) this._tryCompleteDare('stand_finish');
    if (this.droppedThisTrip === 0 && riders.length >= 3) this._tryCompleteDare('clean_full');
    const summary = this._buildArrivalSummary(riders);
    this.lastArrival = summary;
    this.delivered += summary.deliveryCredit;
    this.passengersRemaining = Math.max(0, this.passengersRemaining - summary.deliveryCredit);
    this.coins += summary.survivors * 20 + summary.styleCoins + summary.curryBonus + summary.richBonus;

    this.state = STATE.UNLOADING;
    this.unloadPhase = 'photo';
    this.stateTimer = PHOTO_FREEZE_TIME;
    this.z = this.track.length;
    this.vx = 0;
    this.y = 0;
    this.vy = 0;
    this.grounded = true;
    this.speed = Math.min(this.speed, 6);

    if (this.endless) {
      const bonus = 8 + summary.deliveryCredit * 2.5;
      this.timeLeft = Math.min(999, this.timeLeft + bonus);
      this.emit('onArrive', { ...summary, endless: true, timeBonus: bonus });
    } else {
      this.emit('onArrive', { ...summary, remaining: this.passengersRemaining });
    }
    this._next = null;
  }

  _afterUnload() {
    if (this.unloadPhase === 'photo') this._beginCelebrate();
    this.unloadPhase = null;
    if (this.endless) {
      this.state = STATE.RETURN;
      this.stateTimer = RETURN_TIME;
      this._next = 'endless';
      return;
    }
    if (this.passengersRemaining > 0) {
      this.state = STATE.RETURN;
      this.stateTimer = RETURN_TIME;
      this._next = 'station';
    } else {
      this._finish();
    }
  }

  _afterReturn() {
    if (this._next === 'endless') {
      this.wave = this.trips;
      this.passengersRemaining = Math.min(
        this.level.maxBatch ?? 24,
        (this.level.firstBatch ?? 6) + this.trips * (this.level.batchGrowth ?? 2),
      );
    }
    this.state = STATE.STATION;
    this.sim.setPhysicsActive(false);
    this.sim.resetDynamics();
    this.stateTimer = 0;
    this.unloadPhase = null;
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.grounded = true;
    this.warning = null;
    this.sim.unloadAll();
    this.riders.clear();
    this._emitLoad();
    this.emit('onReturn', { remaining: this.passengersRemaining, trip: this.trips + 1 });
  }

  _finish() {
    if (this.state === STATE.RESULTS) return;
    const grade = this.endless ? null : gradeFor(this.elapsed, this.level.targets);
    this.results = {
      mode: this.endless ? 'endless' : 'campaign',
      levelId: this.level.id,
      levelName: this.level.name,
      vehicleId: this.vehicle.id,
      grade,
      elapsed: Math.round(this.elapsed * 10) / 10,
      timeLeft: this.endless ? Math.round(this.timeLeft * 10) / 10 : null,
      delivered: this.delivered,
      dropped: this.dropped,
      trips: this.trips,
      coins: this.coins,
      survivors: this.sim.count,
      targets: this.level.targets ?? null,
    };
    this.state = STATE.RESULTS;
    this.emit('onResults', this.results);
  }

  /** 输出 HUD 所需快照 */
  getHud() {
    let maxFlag = 0;
    for (const id of this.sim.occupied) {
      const f = this.sim.flagAmount(id);
      if (f > maxFlag) maxFlag = f;
    }
    return {
      state: this.state,
      unloadPhase: this.unloadPhase,
      endless: this.endless,
      timer: this.timerValue(),
      elapsed: this.elapsed,
      targets: this.level.targets,
      grade: this.liveGrade(),
      passengersRemaining: this.passengersRemaining,
      load: this.sim.count,
      capacity: this.capacity,
      tierCounts: [1, 2, 3].map((t) => this.vehicle.slots.filter((s) => s.tier === t).length),
      speed: this.speed,
      trips: this.trips,
      coins: this.coins,
      dropped: this.dropped,
      delivered: this.delivered,
      turbo: this.turboTimer,
      bungee: this.bungeeTimer,
      bungeeShield: this.sim.bungeeShield,
      balloon: this.balloonTimer,
      magnet: this.magnetTimer,
      boostPad: this.boostPadTimer,
      hasLastLayout: this.lastLayout.length > 0,
      physicsMode: this.physicsMode,
      physicsActive: this.sim.physicsActive,
      alignMode: this.sim.alignMode,
      overlaps: this.sim.findOverlaps().length,
      diagnostics: this.sim.getDiagnostics(this.level.features),
      stabilityReport: this.sim.getStabilityReport(),
      formation: this.formation,
      synergies: this.synergies,
      dare: this.dare,
      dareCompleted: this.dareCompleted,
      nextQueue: this.getNextQueuePreview(4),
      quip: this.lastQuip,
      spicy: this.spicyTimer,
      curryHeat: this.curryHeat,
      discoActive: this._hasArchetype('disco'),
      manualHornCd: this.manualHornCd,
      manualHornFlash: this.manualHornFlash,
      maxFlag,
      gripGrace: this.sim.grace.size > 0,
      warning: this.warning,
      x: this.x,
      z: this.z,
      trackLength: this.track?.length ?? this.level.length,
      laneCount: this.track?.laneCount ?? this.level.laneCount,
      wave: this.wave,
      vehicleId: this.vehicle.id,
    };
  }
}

export { PASSENGER_MASS, POSES };
