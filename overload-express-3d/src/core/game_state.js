// 装车（自由摆位/姿态/朝向） → 狂飙（道具联动） → 冲线高光顿帧拍照 → 卸客 → 0.4s 弹射回程 → 结算
// 纯逻辑（无 Three.js / DOM 依赖），通过 listeners 向表现层广播事件。

import { PASSENGER_MASS, POSES } from './vehicles.js';
import { OverloadSim } from './overload_sim.js';
import { computeEnvelope, collideEntity, collectEntity, isHeightBarrier, nearMissCheck,
  ridersTouchingBar, ridersTouchingSide } from './collision.js';
import { generateTrack } from './track_gen.js';
import { gradeFor, tripSpeed } from './levels.js';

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
    this.steer = 0;
    this.grounded = true;
    this.jumpHeld = false;
    this.jumpBufferTimer = 0; // 140ms 跳跃输入缓冲，落地前提前按跳不吃键
    this.duckHeld = false;

    this.turboTimer = 0;
    this.nearMissTimer = 0;
    this.nearMissCombo = 0;
    this.nearMissComboTimer = 0;
    this.boostPadTimer = 0;
    this.bungeeTimer = 0;
    this.balloonTimer = 0;
    this.magnetTimer = 0;
    this.hornWaveTimer = 0;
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
    this.emit('onLoad', { count: 0, max: Math.min(this.capacity, this.passengersRemaining), passengersRemaining: this.passengersRemaining });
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

  _emitLoad() {
    const max = Math.min(this.capacity, this.passengersRemaining);
    this.envelope = computeEnvelope(this.vehicle, this.sim);
    this.emit('onLoad', {
      count: this.sim.count,
      max,
      passengersRemaining: this.passengersRemaining,
    });
  }

  /** 增减待发人数，保留已经编辑过的乘客。 */
  setLoadCount(n) {
    if (this.state !== STATE.STATION) return;
    const max = Math.min(this.capacity, this.passengersRemaining);
    const target = clamp(Math.round(n), 0, max);
    while (this.sim.count < target) {
      const slot = this.sim.loadNext({ align: this.sim.alignMode });
      if (!slot) break;
      this.riders.set(slot.id, this._makeIdentity());
    }
    if (this.sim.count > target) {
      const activeSlots = this.sim.occupiedSlots();
      for (const id of Array.from(this.riders.keys()).reverse()) {
        if (this.sim.count <= target) break;
        if (activeSlots.some((slot) => slot.parentSlotId === id && this.sim.isOccupied(slot.id))) continue;
        this.sim.unloadSlot(id);
        this.riders.delete(id);
      }
    }
    this._emitLoad();
  }

  /** 手动在指定挂点安置乘客（可选指定 pose / yaw / offset / align） */
  placeSlot(slotId, config = {}) {
    if (this.state !== STATE.STATION) return { ok: false, reason: 'not_station' };
    if (this.sim.count >= this.passengersRemaining) return { ok: false, reason: 'no_passengers' };
    const reason = this.sim.loadBlockReason(slotId);
    if (reason) return { ok: false, reason };
    const slot = this.sim.loadSlot(slotId, { align: this.sim.alignMode, ...config });
    if (!slot) return { ok: false, reason: 'blocked' };
    this.riders.set(slot.id, this._makeIdentity());
    this._emitLoad();
    return { ok: true, slot, placement: this.sim.getPlacement(slot.id) };
  }

  /** 直接点击车身任意 3D 局部坐标放置乘客（自动按对齐方式落点并严格防重叠） */
  placeAtLocalPos(localPos, config = {}) {
    if (this.state !== STATE.STATION) return { ok: false, reason: 'not_station' };
    if (this.sim.count >= this.passengersRemaining) return { ok: false, reason: 'no_passengers' };
    const slot = this.sim.loadAtLocalPos(localPos, { align: this.sim.alignMode, ...config });
    if (!slot) return { ok: false, reason: 'full' };
    this.riders.set(slot.id, this._makeIdentity());
    this._emitLoad();
    return { ok: true, slot, placement: this.sim.getPlacement(slot.id) };
  }

  /** 切换对齐模式并对现有乘客执行一键无重叠对齐 */
  setAlignMode(mode) {
    if (this.state !== STATE.STATION) return null;
    const res = this.sim.applyAlignment(mode);
    if (res && !res.blocked) this._emitLoad();
    return res;
  }

  /** 手动从指定挂点移下乘客（连带移下依赖它的子挂点） */
  removeSlot(slotId) {
    if (this.state !== STATE.STATION) return [];
    const removed = this.sim.unloadSlot(slotId);
    for (const id of removed) this.riders.delete(id);
    if (removed.length) this._emitLoad();
    return removed;
  }

  /** 调整已放置乘客的姿态与朝向 */
  setSlotConfig(slotId, config) {
    if (this.state !== STATE.STATION) return { ok: false, unloadedChildren: [] };
    const res = this.sim.setSlotConfig(slotId, config);
    if (res.ok) {
      for (const id of res.unloadedChildren) this.riders.delete(id);
      this._emitLoad();
    }
    return res;
  }

  cycleSlotPose(slotId) {
    if (this.state !== STATE.STATION) return { ok: false, unloadedChildren: [] };
    const res = this.sim.cycleSlotPose(slotId);
    if (res.ok) {
      for (const id of res.unloadedChildren) this.riders.delete(id);
      this._emitLoad();
    }
    return res;
  }

  rotateSlotYaw(slotId, step = 1) {
    if (this.state !== STATE.STATION) return { ok: false, unloadedChildren: [] };
    const res = this.sim.rotateSlotYaw(slotId, step);
    if (res.ok) {
      for (const id of res.unloadedChildren) this.riders.delete(id);
      this._emitLoad();
    }
    return res;
  }

  /** 精细微调已放置乘客的局部 3D 位置偏移 */
  nudgeSlotOffset(slotId, dx = 0, dy = 0, dz = 0) {
    if (this.state !== STATE.STATION) return { ok: false };
    const res = this.sim.nudgeSlotOffset(slotId, dx, dy, dz);
    if (res.ok) this._emitLoad();
    return res;
  }

  resetSlotOffset(slotId) {
    if (this.state !== STATE.STATION) return { ok: false };
    const res = this.sim.resetSlotOffset(slotId);
    if (res.ok) this._emitLoad();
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
    this._emitLoad();
    return res;
  }

  /** 切换物理模式：'physics'（物理模拟，发车时开启） | 'static'（非模拟，全程稳态） */
  setPhysicsMode(mode) {
    this.physicsMode = mode === 'static' ? 'static' : 'physics';
    const shouldRun = this.state === STATE.DRIVING && this.physicsMode === 'physics';
    this.sim.setPhysicsActive(shouldRun);
    if (!shouldRun && this.state === STATE.STATION) this.sim.resetDynamics();
    this._emitLoad();
    return this.physicsMode;
  }

  /** 快捷阵型：清空 */
  clearLoad() {
    if (this.state !== STATE.STATION) return;
    this.sim.unloadAll();
    this.riders.clear();
    this._emitLoad();
  }

  /** 快捷阵型：仅装绿色安全座 */
  loadSafePreset() {
    if (this.state !== STATE.STATION) return;
    this.sim.unloadAll();
    this.riders.clear();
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
    for (const item of this.lastLayout) {
      if (placed >= max) break;
      const slot = this.sim.loadSlot(item.slotId, {
        pose: item.pose,
        yaw: item.yaw,
        offset: item.offset,
      });
      if (slot) {
        this.riders.set(slot.id, this._makeIdentity());
        placed += 1;
      }
    }
    this._emitLoad();
    return placed;
  }

  _makeIdentity() {
    identityCounter += 1;
    const seed = typeof this.level.id === 'number' ? this.level.id : 77;
    const outfit = (seed * 3 + identityCounter) % 6;
    const r = (seed * 31 + identityCounter * 17) % 100;
    const accessories = ['helmet', 'strawhat', 'cap', 'backpack', 'briefcase', null];
    return {
      outfit,
      accessory: accessories[r % accessories.length],
      skin: (identityCounter + seed) % 4,
      id: identityCounter,
    };
  }

  depart() {
    if (this.state !== STATE.STATION || this.sim.count === 0) return false;
    this.lastLayout = this.sim.exportLayout();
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
    this.turboTimer = 0;
    this.nearMissTimer = 0;
    this.nearMissCombo = 0;
    this.nearMissComboTimer = 0;
    this.jumpBufferTimer = 0;
    this.boostPadTimer = 0;
    this.bungeeTimer = 0;
    this.balloonTimer = 0;
    this.magnetTimer = 0;
    this.hornWaveTimer = 0;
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
    let target = tripSpeed(this.vehicle, loadFactor);
    if (this.duckHeld && this.boostPadTimer <= 0) target *= 0.82;
    if (this.turboTimer > 0) target *= 1.45;
    if (this.boostPadTimer > 0) target *= 1.35;
    if (this.nearMissTimer > 0) target *= 1.18;
    return target;
  }

  update(dt, input = {}) {
    if (this.state === STATE.RESULTS) return;
    dt = clamp(dt, 0, 0.05);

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

  _updateDriving(dt, input) {
    this.duckHeld = !!input.duck;
    const xBeforeSteer = this.x;
    const previousZ = this.z;
    const effLoad = this.balloonTimer > 0 ? this.loadRatio * 0.45 : this.loadRatio;
    const steerInput = clamp(input.steer ?? 0, -1, 1);
    const maxLat = 7.2 * (1 - 0.22 * effLoad);
    const response = 10 - 5 * effLoad;
    const targetVx = steerInput * maxLat;
    this.vx += (targetVx - this.vx) * clamp(dt * response, 0, 1);

    // 严重左右偏心时的轻度跑偏感
    if (Math.abs(steerInput) < 0.05 && this.speed > 5 && this.sim.lateralDrift !== 0) {
      this.vx += this.sim.lateralDrift * 0.65 * dt;
    }
    // 香蕉皮打滑甩尾（按住 S 或绑绳可抵消）
    const slipping = this.slipTimer > 0 && !this.duckHeld && this.bungeeTimer <= 0;
    if (slipping) {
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
      this.vy = this.vehicle.jumpVelocity * massFactor * balloonBoost;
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
          const dropped = this.sim.applyVerticalImpact(landingSpeed, this.duckHeld);
          this.shake = Math.max(this.shake, clamp(landingSpeed / 12, 0.15, 0.8));
          this.emit('onLand', { speed: landingSpeed, dropped: dropped.length });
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

    const lateralSpeed = (this.x - xBeforeSteer) / Math.max(dt, 0.001);
    const speedScale = Math.pow(Math.max(0, this.speed) / 16, 1.4);
    const steerDirection = slipping ? this.slipDir : steerInput;
    const activeMove = clamp(lateralSpeed * Math.sign(steerDirection) / (maxLat * 0.7), 0, 1);
    const latAccel = steerDirection * (slipping ? 28 : 19 * speedScale) * activeMove;
    this.sim.update(dt, {
      accel: (this.speed - prevSpeed) / Math.max(dt, 0.001),
      latAccel,
      ducking: this.duckHeld,
      turbo: this.turboTimer > 0,
      bungee: this.bungeeTimer > 0,
      balloon: this.balloonTimer > 0,
      slipping,
    });
    // 按键同帧立即刷新碰撞包络，消除 S 压低缩身 1 帧输入延迟
    this.envelope = computeEnvelope(this.vehicle, this.sim);

    this._stepEntities(dt);
    this._processCollisions(previousZ);
    this._processPickups();
    this._processNearMisses();
    this._processSimEvents();
    this._updateWarning();

    if (this.z >= this.track.length) this._arrive();
  }

  _stepEntities(dt) {
    const triggerZ = this.z;
    const magnetRadius = this.magnetTimer > 0 ? 5.5 + this.sim.count * 0.2 : 0;
    for (const e of this.track.entities) {
      if (e.active === false) continue;
      if (e.type === 'car_slow' || e.type === 'bus') {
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
        const dir = e.x >= this.x ? 1 : -1;
        e.x = clamp(e.x + dir * 2.3, -edge, edge);
        e.state = 'startled';
        cleared += 1;
      } else if (e.type === 'fruit_stall' || e.type === 'cardboard') {
        e.active = false;
        this.coins += 15;
        cleared += 1;
      }
    }
    this.emit('onPickup', { type: 'super_horn', cleared, x: origin.x, z: origin.z });
  }

  _processHeightBarrier(e, pose, previousZ) {
    if (!this.sim.physicsActive || Math.abs(e.z - pose.z) > this.vehicle.length / 2 + 1.8) return;
    const contacts = ridersTouchingBar(pose, previousZ, this.sim, e);
    const dropped = this.sim.applyHeightSweep(e.clearance ?? 2.25, contacts);
    if (dropped.length) {
      this.speed *= 0.68;
      this.shake = Math.max(this.shake, 0.9);
      this.emit('onImpact', { kind: 'height', dropped: dropped.length, x: pose.x, z: e.z, barType: e.type });
      return;
    }
    if (this.sim.ducking && !e.duckBonusDone && ridersTouchingBar(pose, previousZ, this.sim, e, false).length) {
      e.duckBonusDone = true;
      this.coins += 25;
      this.nearMissTimer = Math.max(this.nearMissTimer, 0.55);
      this.emit('onCloseDuck', { bonus: 25, x: pose.x, z: e.z });
    }
  }

  _processCollisions(previousZ = this.z) {
    const pose = { x: this.x, z: this.z, speed: this.speed, length: this.vehicle.length, y: this.y, vy: this.vy };
    for (const e of this.track.entities) {
      if (e.active === false || e.hitOnce) continue;
      if (e.kind === 'pickup') continue;
      if (Math.abs(e.z - this.z) > 45) continue;
      if (isHeightBarrier(e)) {
        this._processHeightBarrier(e, pose, previousZ);
        continue;
      }
      const hit = collideEntity(pose, this.envelope, e);
      if (!hit) continue;
      switch (hit.kind) {
        case 'rear': {
          e.hitOnce = true;
          const rel = (hit.relative ?? 0) * (hit.severity >= 2 ? 1.2 : 1);
          const strength = clamp(rel / 16, 0, 1);
          this.speed *= lerp(0.88, hit.severity >= 2 ? 0.3 : 0.48, strength);
          const count = hit.severity >= 2 ? 2 : 1;
          const dropped = this.sim.applyRearImpact(rel, count);
          this.shake = Math.max(this.shake, 0.18 + strength * 0.67);
          this.emit('onImpact', { kind: 'rear', severity: hit.severity, strength, dropped: dropped.length, x: e.x, z: e.z });
          break;
        }
        case 'side': {
          e.hitOnce = true;
          const maxCount = hit.severity >= 2 ? Infinity : 2;
          const contacts = ridersTouchingSide(pose, this.sim, e, hit.side);
          const impact = (hit.relative * 0.85 + Math.abs(this.vx) * 1.25 + (hit.severity >= 2 ? 2 : 0))
            * clamp(hit.overlap / 0.32, 0.25, 1);
          const strength = clamp(impact / 18, 0, 1);
          this.speed *= lerp(0.96, 0.8, strength);
          const dropped = this.sim.applySideImpact(hit.side, maxCount, impact, contacts);
          this.shake = Math.max(this.shake, 0.16 + strength * 0.44);
          this.emit('onImpact', { kind: 'side', side: hit.side, dropped: dropped.length, x: e.x, z: e.z });
          break;
        }
        case 'smash': {
          e.active = false;
          const truck = this.vehicle.id === 'truck';
          this.speed *= truck ? 0.95 : 0.86;
          let dropped = [];
          if (!truck) {
            const side = e.x < pose.x ? 'left' : 'right';
            dropped = this.sim.applySideImpact(side, 1, 8, ridersTouchingSide(pose, this.sim, e, side));
          }
          this.shake = Math.max(this.shake, 0.4);
          this.emit('onImpact', { kind: 'smash', type: e.type, x: e.x, z: e.z, dropped: dropped.length });
          break;
        }
        case 'pedestrian': {
          e.hitOnce = true;
          e.state = 'flee';
          this.speed *= 0.82;
          const dropped = this.sim.applySideImpact(hit.side, 1, 8, ridersTouchingSide(pose, this.sim, e, hit.side));
          this.emit('onImpact', { kind: 'pedestrian', side: hit.side, dropped: dropped.length, x: e.x, z: e.z });
          break;
        }
        case 'cow': {
          e.hitOnce = true;
          const approach = this.speed;
          this.speed = Math.min(this.speed, 3.2);
          this.z = Math.max(0, this.z - 1.2);
          const dropped = this.sim.applyCowHit(approach);
          this.shake = Math.max(this.shake, 1);
          this.emit('onImpact', { kind: 'cow', dropped: dropped.length, x: e.x, z: e.z });
          break;
        }
        case 'bump': {
          e.hitOnce = true;
          this.vy = Math.max(this.vy, 2.2);
          this.grounded = false;
          const dropped = this.sim.applyVerticalImpact(3.2, this.duckHeld);
          this.shake = Math.max(this.shake, 0.35);
          this.emit('onImpact', { kind: 'bump', dropped: dropped.length, z: this.z });
          break;
        }
        case 'ramp': {
          e.hitOnce = true;
          const massFactor = Math.pow(this.vehicle.emptyMass / this.sim.totalMass, 0.35);
          const balloonBoost = this.balloonTimer > 0 ? 1.25 : 1;
          this.vy = 7.2 * massFactor * balloonBoost;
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
          this.slipTimer = 0.65;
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
    const magnetRadius = this.magnetTimer > 0 ? 5.5 + this.sim.count * 0.2 : 0;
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
        this.coins += e.value;
        this.emit('onPickup', { type: e.type, value: e.value, x: e.x, z: e.z });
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
    }
  }

  _processSimEvents() {
    const events = this.sim.drainEvents();
    const drops = new Map();
    for (const ev of events) {
      if (ev.type === 'bungee_save') {
        this.bungeeTimer = Math.min(this.bungeeTimer, 0.35);
        this.emit('onBungeeSave', { reason: ev.reason, x: this.x, z: this.z });
        continue;
      }
      const identity = this.riders.get(ev.slotId);
      this.riders.delete(ev.slotId);
      this.dropped += 1;
      this.droppedThisTrip += 1;
      const side = Math.sign(ev.impulse.x);
      const key = `${ev.cause}:${side}`;
      const group = drops.get(key) ?? { cause: ev.cause, side, count: 0, chained: 0 };
      group.count += 1;
      if (ev.chain) group.chained += 1;
      drops.set(key, group);
      this.emit('onDetach', {
        ...ev,
        identity,
        vehicle: { x: this.x, y: this.y, z: this.z },
        speed: this.speed,
      });
    }
    for (const group of drops.values()) this.emit('onDrop', group);
  }

  _updateWarning() {
    let best = null;
    let bestDist = 40;
    for (const e of this.track.entities) {
      if (e.active === false || e.hitOnce) continue;
      const d = e.z - this.z;
      if (d < 0 || d > bestDist) continue;
      let kind = null;
      if (isHeightBarrier(e) && this.sim.physicsActive && this.envelope.height + this.y - this.sim.suspension > (e.clearance ?? 2.25)) kind = 'LOW_BAR';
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
    const impactSpeed = this.vy < 0 ? Math.sqrt(this.vy * this.vy + 2 * GRAVITY * Math.max(0, this.y)) : 0;
    if (this.sim.physicsActive && this.sim.hasLandingRisk(impactSpeed)) best = { kind: 'HARD_LANDING' };
    this.warning = best;
  }

  _buildArrivalSummary() {
    const riders = this.getRiders();
    const survivors = riders.length;
    const vipCount = riders.filter((r) => r.identity?.vip).length;
    const deliveryCredit = survivors + vipCount;
    const diag = this.sim.getDiagnostics(this.level.features);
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
      survivors > 0 ? Math.round(survivors * 10 * Math.max(0, diag.styleMultiplier - 1) + (this.droppedThisTrip === 0 ? survivors * 5 : 0)) : 0;

    return {
      trip: this.trips,
      survivors,
      vipCount,
      deliveryCredit,
      departed: this.departedCount,
      droppedThisTrip: this.droppedThisTrip,
      styleMultiplier: diag.styleMultiplier,
      styleCoins,
      physicsMode: this.physicsMode,
      alignMode: this.sim.alignMode,
      stamp,
      subtitle,
      grayscale: survivors === 0,
      riders,
    };
  }

  _arrive() {
    const summary = this._buildArrivalSummary();
    this.lastArrival = summary;
    this.delivered += summary.deliveryCredit;
    this.passengersRemaining = Math.max(0, this.passengersRemaining - summary.deliveryCredit);
    this.coins += summary.survivors * 20 + summary.styleCoins;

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
    let gripWarning = null;
    for (const id of this.sim.occupied) {
      const risk = this.sim.gripWarning(id);
      if (risk && risk.amount > maxFlag) {
        maxFlag = risk.amount;
        gripWarning = risk;
      }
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
      maxFlag,
      gripWarning,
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
