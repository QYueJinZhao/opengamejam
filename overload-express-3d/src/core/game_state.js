// 装车 → 狂飙 → 卸客 → 0.4s 弹射回程 → 结算 主状态机
// 纯逻辑（无 Three.js / DOM 依赖），通过 listeners 向表现层广播事件。

import { PASSENGER_MASS } from './vehicles.js';
import { OverloadSim } from './overload_sim.js';
import { computeEnvelope, collideEntity, collectEntity, nearMissCheck } from './collision.js';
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
const RETURN_TIME = 0.4;
const UNLOAD_TIME = 1.5;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

let identityCounter = 0;

export class GameSession {
  constructor({ level, vehicle, listeners = {}, endless = false }) {
    this.level = level;
    this.vehicle = vehicle;
    this.listeners = listeners;
    this.endless = endless;
    this.sim = new OverloadSim(vehicle);
    this.state = STATE.STATION;
    this.stateTimer = 0;
    this.track = null;

    this.passengersRemaining = endless ? level.firstBatch ?? 6 : level.passengers;
    this.delivered = 0;
    this.dropped = 0;
    this.trips = 0;
    this.coins = 0;
    this.elapsed = 0;
    this.timeLeft = endless ? level.startTime ?? 60 : Infinity;
    this.wave = 0;

    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.prevSpeed = 0;
    this.prevVx = 0;
    this.steer = 0;
    this.grounded = true;
    this.jumpHeld = false;
    this.duckHeld = false;
    this.turboTimer = 0;
    this.nearMissTimer = 0;
    this.shake = 0;
    this.warning = null;

    this.riders = new Map(); // slotId -> identity
    this.results = null;
    this.resultPayload = null;
    this.transition = null;

    this.envelope = computeEnvelope(vehicle, this.sim);
    this.setLoadCount(Math.min(vehicle.slots.length, this.passengersRemaining));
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

  setLoadCount(n) {
    if (this.state !== STATE.STATION) return;
    const max = Math.min(this.capacity, this.passengersRemaining);
    const target = clamp(Math.round(n), 0, max);
    this.sim.unloadAll();
    this.riders.clear();
    for (let i = 0; i < target; i += 1) {
      const slot = this.sim.loadNext();
      if (!slot) break;
      this.riders.set(slot.id, this._makeIdentity());
    }
    this.envelope = computeEnvelope(this.vehicle, this.sim);
    this.emit('onLoad', { count: this.sim.count, max, passengersRemaining: this.passengersRemaining });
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
    this.trips += 1;
    this.wave += 1;
    this.state = STATE.DRIVING;
    this.stateTimer = 0;
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.speed = 4;
    this.turboTimer = 0;
    this.nearMissTimer = 0;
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
      returnProgress:
        this.state === STATE.RETURN ? clamp(1 - this.stateTimer / RETURN_TIME, 0, 1) : 0,
      timers: { turbo: this.turboTimer, nearMiss: this.nearMissTimer },
    };
  }

  _effectiveTargetSpeed() {
    let target = tripSpeed(this.vehicle, this.loadRatio);
    if (this.duckHeld) target *= 0.82;
    if (this.turboTimer > 0) target *= 1.45;
    if (this.nearMissTimer > 0) target *= 1.18;
    return target;
  }

  update(dt, input) {
    if (this.state === STATE.RESULTS) return;
    dt = clamp(dt, 0, 0.05);

    if (this.state !== STATE.STATION) {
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
    this.shake = Math.max(0, this.shake - dt * 3.2);

    switch (this.state) {
      case STATE.STATION:
        this._updateStation(dt, input);
        break;
      case STATE.DRIVING:
        this._updateDriving(dt, input);
        break;
      case STATE.UNLOADING:
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) this._afterUnload();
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

  _updateStation(dt, input) {
    // 站台也实时驱动载重反馈（避震/侧倾）
    this.sim.update(dt, { accel: 0, latAccel: 0, ducking: false, turbo: false });
    this.sim.drainEvents();
  }

  _updateDriving(dt, input) {
    const loadRatio = this.loadRatio;
    const steerInput = clamp(input.steer ?? 0, -1, 1);
    const maxLat = 7.2 * (1 - 0.22 * loadRatio);
    const response = 10 - 5 * loadRatio;
    const targetVx = steerInput * maxLat;
    this.vx += (targetVx - this.vx) * clamp(dt * response, 0, 1);
    this.x += this.vx * dt;
    const bound = this.track.roadHalfWidth - 0.15;
    if (this.x < -bound) {
      this.x = -bound;
      this.vx = Math.max(0, this.vx);
    } else if (this.x > bound) {
      this.x = bound;
      this.vx = Math.min(0, this.vx);
    }

    // 跳跃
    const wantJump = !!input.jump;
    if (wantJump && !this.jumpHeld && this.grounded) {
      const massFactor = Math.pow(this.vehicle.emptyMass / this.sim.totalMass, 0.35);
      this.vy = this.vehicle.jumpVelocity * massFactor;
      this.grounded = false;
      this.emit('onJump', { speed: this.vy });
    }
    this.jumpHeld = wantJump;

    if (!this.grounded) {
      this.vy -= GRAVITY * dt;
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

    this.duckHeld = !!input.duck;

    // 速度
    const prevSpeed = this.speed;
    const targetSpeed = this._effectiveTargetSpeed();
    const accelRate = this.vehicle.accel * (1 - 0.28 * loadRatio);
    if (this.speed < targetSpeed) this.speed = Math.min(targetSpeed, this.speed + accelRate * dt);
    else this.speed = Math.max(targetSpeed, this.speed - 11 * dt);
    this.prevSpeed = prevSpeed;

    this.z += this.speed * dt;

    const snapLat = (this.vx - this.prevVx) / Math.max(dt, 0.001);
    const activeMove = Math.abs(this.vx) > 0.35 ? 1 : 0.78;
    const speedScale = Math.pow(Math.max(0, this.speed) / 16, 1.4);
    const carveLat = steerInput * 16.5 * speedScale * activeMove;
    const latAccel = snapLat * 0.55 + carveLat;
    this.prevVx = this.vx;
    this.sim.update(dt, {
      accel: (this.speed - prevSpeed) / Math.max(dt, 0.001),
      latAccel,
      ducking: this.duckHeld,
      turbo: this.turboTimer > 0,
    });

    this._stepEntities(dt);
    this._processCollisions();
    this._processPickups();
    this._processNearMisses();
    this._processSimEvents();
    this._updateWarning();

    if (this.z >= this.track.length) this._arrive();
  }

  _stepEntities(dt) {
    const triggerZ = this.z;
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
      }
    }
  }

  _processCollisions() {
    const pose = { x: this.x, z: this.z, speed: this.speed, length: this.vehicle.length, y: this.y, vy: this.vy };
    for (const e of this.track.entities) {
      if (e.active === false || e.hitOnce) continue;
      if (e.kind === 'pickup') continue;
      if (Math.abs(e.z - this.z) > 45) continue;
      const hit = collideEntity(pose, this.envelope, e);
      if (!hit) continue;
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
          const truck = this.vehicle.id === 'truck';
          this.speed *= truck ? 0.95 : 0.86;
          let dropped = [];
          if (!truck) {
            const sideNum = e.side ?? (e.x < 0 ? -1 : 1);
            dropped = this.sim.applySideImpact(sideNum < 0 ? 'left' : 'right', 1, 8);
          }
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
          this.speed = Math.min(this.speed, 3.2);
          this.z = Math.max(0, this.z - 1.2);
          const dropped = this.sim.applyCowHit();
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
          this.vy = 7.2 * massFactor;
          this.grounded = false;
          this.emit('onJump', { speed: this.vy, ramp: true });
          break;
        }
        default:
          break;
      }
    }
  }

  _processPickups() {
    const pose = { x: this.x, z: this.z, speed: this.speed, length: this.vehicle.length, y: this.y };
    for (const e of this.track.entities) {
      if (e.kind !== 'pickup' || e.active === false) continue;
      if (Math.abs(e.z - this.z) > 8) continue;
      if (!collectEntity(pose, this.envelope, e)) continue;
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
      const multiplier = 1 + Math.floor(this.loadRatio * 3);
      const gain = 10 * multiplier;
      this.coins += gain;
      this.nearMissTimer = 0.8;
      this.emit('onNearMiss', {
        x: e.x,
        z: e.z,
        gain,
        multiplier,
        type: e.type,
        count: this.sim.count,
      });
    }
  }

  _processSimEvents() {
    const events = this.sim.drainEvents();
    for (const ev of events) {
      const identity = this.riders.get(ev.slotId);
      this.riders.delete(ev.slotId);
      this.dropped += 1;
      this.emit('onDetach', {
        ...ev,
        identity,
        vehicle: { x: this.x, y: this.y, z: this.z },
        speed: this.speed,
      });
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
      if (kind) {
        bestDist = d;
        best = { kind, z: e.z, type: e.type };
      }
    }
    this.warning = best;
  }

  _arrive() {
    const survivors = this.sim.count;
    const slots = this.sim.unloadAll();
    this.riders.clear();
    this.delivered += survivors;
    this.passengersRemaining = Math.max(0, this.passengersRemaining - survivors);
    this.coins += survivors * 20;
    this.state = STATE.UNLOADING;
    this.stateTimer = UNLOAD_TIME;
    this.z = this.track.length;
    this.vx = 0;
    this.speed = Math.min(this.speed, 6);
    if (this.endless) {
      const bonus = 8 + survivors * 2.5;
      this.timeLeft = Math.min(999, this.timeLeft + bonus);
      this.emit('onArrive', { survivors, slots, trip: this.trips, endless: true, timeBonus: bonus });
    } else {
      this.emit('onArrive', { survivors, slots, trip: this.trips, remaining: this.passengersRemaining });
    }
    this._next = null;
  }

  _afterUnload() {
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
    this.stateTimer = 0;
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.grounded = true;
    this.warning = null;
    this.setLoadCount(Math.min(this.capacity, this.passengersRemaining));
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

  /** 暂停时输出 HUD 所需快照 */
  getHud() {
    let maxFlag = 0;
    for (const id of this.sim.occupied) {
      const f = this.sim.flagAmount(id);
      if (f > maxFlag) maxFlag = f;
    }
    return {
      state: this.state,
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
      maxFlag,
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

export { PASSENGER_MASS };
