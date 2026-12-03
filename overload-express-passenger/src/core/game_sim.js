// Headless pure-JS Game Simulation Engine for Overload Passenger 3D.
// Zero Three.js dependencies so unit tests run directly in Node.js with deterministic precision.

import {
  CORE_RADIUS,
  HERO_DEF,
  HUG_STYLES,
  PASSENGER_ARCHETYPES,
  PASSENGER_POSES,
} from './passengers.js';
import { getVehicleDef, VEHICLE_ORDER } from './vehicles.js';
import {
  computeSuspensionAndCoM,
  findNearestHugSpot,
  generateHugSpots,
  resolveCoreHullCollisions,
} from './hug_physics.js';
import {
  createSeededRng,
  generateTrackSegment,
  getStageDef,
  ROAD_HALF_WIDTH,
  STAGES,
} from './stages.js';

export const BOARDING_TIME_LIMIT = 12.0;
export const GRACE_WINDOW_SEC = 0.75;
export const COUNTER_LEAN_DRAIN_MULT = 0.45; // Cuts lateral grip drain by 55%!
export const SURF_SCORE_MULT = 2.5; // Stand / Indian-moto surf pose multiplier

const WIN_HEADLINES = [
  '惊！超载乘客单手抱腰狂飙百米，发型竟纹丝不动！',
  '早高峰奇迹：全程贴头躲限高杆，交警看完连夜点赞！',
  '人车合一！乘客凭借极限压弯帮老司机省下两滴油！',
  '今日热搜第一：这位乘客在突突车顶跳起宝莱坞！',
];

const WIPEOUT_HEADLINES = [
  '突发！乘客因过度自信站姿冲浪，喜提马路免费滑行！',
  '悲报：队友突然甩飞，热心乘客未能及时换抱新大腿！',
  '爆笑瞬间：限高杆精准拦截，乘客当场表演空中转体！',
  '早高峰快讯：老司机漂移太猛，后排乘客已提前下车！',
];

export class GameSim {
  constructor() {
    this.phase = 'title'; // 'title' | 'boarding' | 'riding' | 'results'
    this.stageId = 1;
    this.vehicleOverride = null; // Optional vehicle override (especially for Endless)
    this.maxUnlockedStage = 7; // All 6 stages + Endless playable right away; tracks cleared stages too
    this.clearedStages = new Set();
    this.cameraMode = 'tpv'; // 'tpv' (close over-the-shoulder) | 'fpv' (1st-person POV via V key)
    this.paused = false;

    this.events = []; // Transient gameplay event queue for SFX/VFX/UI popups
    this.loadStage(1, { stayOnTitle: true });
  }

  emit(type, payload = {}) {
    this.events.push({ type, time: this.elapsed, ...payload });
    if (this.events.length > 48) this.events.shift();
  }

  consumeEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  loadStage(stageId, { stayOnTitle = false, vehicleId = null } = {}) {
    this.stageDef = getStageDef(stageId);
    this.stageId = this.stageDef.id;
    this.vehicleOverride = vehicleId;
    const chosenVehicleId = vehicleId || this.stageDef.vehicleId;
    this.vehicleDef = getVehicleDef(chosenVehicleId);

    this.phase = stayOnTitle ? 'title' : 'boarding';
    this.paused = false;
    this.elapsed = 0;
    this.boardingTimer = BOARDING_TIME_LIMIT;
    this.autoBumperWarning = false;

    // Initialize NPCs with fresh runtime state
    this.npcs = this.vehicleDef.npcs.map((n) => {
      const arch = PASSENGER_ARCHETYPES[n.type] || PASSENGER_ARCHETYPES.normal;
      return {
        ...n,
        localPos: { ...n.localPos },
        basePos: { ...n.localPos },
        coreRadius: arch.coreRadius,
        mass: arch.mass,
        label: arch.label,
        trait: arch.trait,
        detached: false,
        flyVel: { x: 0, y: 0, z: 0 },
        flyPos: { x: 0, y: 0, z: 0 },
        flyRot: { x: 0, y: 0, z: 0 },
        dangerTimer: 0,
        dangerMax: 0,
      };
    });

    this.hugSpots = generateHugSpots(this.vehicleDef, this.npcs, CORE_RADIUS);

    // Hero Passenger state (starts standing on street near rear-left of idling bike)
    this.hero = {
      localPos: { x: -1.55, y: 0, z: -2.15 },
      vel: { x: 0, y: 0, z: 0 },
      facing: 0.45,
      coreRadius: CORE_RADIUS,
      grounded: true,
      onVehicleDeck: false,
      attachedSpotId: null,
      attachedSpot: null,
      poseId: 3, // Default to '抱' (Hug) once latched
      lean: 0, // [-1, 1]
      ducked: false,
      standing: false,
      grip: 100,
      graceTimer: 0,
      regrabAnim: 0,
      regrabFrom: null,
      regrabTo: null,
      stunTimer: 0,
      wipeoutVel: { x: 0, y: 0, z: 0 },
      wipeoutWorldPos: { x: 0, y: 0, z: 0 },
      wipeoutRot: { x: 0, y: 0, z: 0 },
    };

    // Vehicle dynamic transform & suspension
    this.vehicle = {
      x: 0,
      z: 0,
      speed: 0,
      targetX: 0,
      lateralVel: 0,
      lateralAccel: 0,
      steerAngle: 0,
      wheelSpin: 0,
      suspensionCompression: 0.04,
      suspensionVel: 0,
      chassisRoll: 0,
      chassisPitch: 0,
      bumpBounce: 0,
      com: { x: 0, y: 0.6, z: 0 },
    };

    // Driver AI & Riding telemetry
    this.driverAI = {
      roadX: 0,
      roadLatVel: 0,
      recommendedLean: 0, // -1 left, 0 straight, +1 right
      turnTelegraph: 0, // >0 warning countdown
      swerveIntensity: 0,
      weavePhase: 0,
      nextDangerCooldown: Math.max(4.5, 8.2 - (this.stageDef.chaosLevel || 1) * 0.5),
      dangerNpcId: null,
      forcedTurn: null, // Optional deterministic turn override { dir, intensity }
    };

    this.callout = {
      text: this.stageDef.calloutIntro,
      tone: 'info',
      timer: 4.5,
    };

    // Track & collectibles
    this.rng = createSeededRng((this.stageDef.seed || 101) + 999);
    const initialLen = this.stageDef.endless ? 700 : Math.max(420, this.stageDef.length + 60);
    const seg = generateTrackSegment(this.stageDef, 0, initialLen, 0);
    this.trackEvents = seg.events;
    this.coins = seg.coins;
    this.generatedUntilZ = initialLen;
    this.segmentIndex = 1;

    // Scoring & Run stats
    this.score = 0;
    this.coinCount = 0;
    this.heat = 1.0;
    this.maxHeat = 1.0;
    this.duckDodges = 0;
    this.regrabSaves = 0;
    this.counterLeanSeconds = 0;
    this.surfSeconds = 0;
    this.outcome = null; // 'win' | 'wipeout'
    this.failReason = '';
    this.tabloidHeadline = '';

    // Refresh initial CoM/suspension
    this._updateSuspension(0.016, true);
    this.emit('stage_loaded', { stageId: this.stageId, vehicleId: this.vehicleDef.id });
  }

  startBoarding(stageId = this.stageId, vehicleId = this.vehicleOverride) {
    this.loadStage(stageId, { stayOnTitle: false, vehicleId });
    this.setCallout(`12秒内挤上${this.vehicleDef.name}并按 E 抱稳大腿！`, 'info', 4.0);
    this.emit('boarding_started');
  }

  toggleCameraMode() {
    this.cameraMode = this.cameraMode === 'tpv' ? 'fpv' : 'tpv';
    this.emit('camera_toggled', { cameraMode: this.cameraMode });
    return this.cameraMode;
  }

  setPose(poseId) {
    const id = Number(poseId);
    if (!PASSENGER_POSES[id]) return false;
    this.hero.poseId = id;
    const pose = PASSENGER_POSES[id];
    this.hero.ducked = pose.ducked;
    this.hero.standing = pose.standing;
    this.emit('pose_changed', { poseId: id, label: pose.label });
    return true;
  }

  setCallout(text, tone = 'info', duration = 2.8) {
    this.callout = { text, tone, timer: duration };
    this.emit('callout', { text, tone });
  }

  getNearestAvailableSpot(maxDist = 1.95) {
    return findNearestHugSpot(this.hero.localPos, this.hugSpots, {
      maxDist,
      excludeSpotId: this.hero.attachedSpotId,
      preferSafe: this.phase === 'riding',
      dangerNpcId: this.driverAI.dangerNpcId,
    });
  }

  /**
   * Boarding Hug (`E`) or Mid-Ride Re-Grab (`E` / `Space`).
   */
  triggerHugOrRegrab() {
    if (this.phase === 'boarding') {
      const spot = findNearestHugSpot(this.hero.localPos, this.hugSpots, {
        maxDist: this.hero.attachedSpotId ? 2.6 : 2.15,
        excludeSpotId: this.hero.attachedSpotId,
      });
      if (!spot) {
        this.setCallout('离车太远啦！再靠近一点按 E 抱住！', 'warn', 1.8);
        return false;
      }
      this._attachToSpot(spot, false);
      this.setCallout(
        `已${spot.styleLabel}【${spot.partnerLabel}】！${spot.trait.title}生效 · 按 Enter 立刻发车！`,
        'good',
        3.2,
      );
      return true;
    }

    if (this.phase === 'riding') {
      if (this.hero.regrabAnim > 0.05) return false;

      const currentPartnerId = this.hero.attachedSpot?.partnerId || null;
      const escapingDanger = Boolean(
        currentPartnerId && this.driverAI.dangerNpcId && currentPartnerId === this.driverAI.dangerNpcId
      );

      // Search neighboring safe spots (up to 3.4m across the compact vehicle)
      let spot = findNearestHugSpot(this.hero.localPos, this.hugSpots, {
        maxDist: 3.4,
        excludeSpotId: this.hero.attachedSpotId,
        excludePartnerId: escapingDanger ? currentPartnerId : null,
        preferSafe: true,
        dangerNpcId: this.driverAI.dangerNpcId,
      });

      if (!spot) {
        // Fallback: any spot other than current spot
        spot = findNearestHugSpot(this.hero.localPos, this.hugSpots, {
          maxDist: 5.0,
          excludeSpotId: this.hero.attachedSpotId,
          preferSafe: true,
          dangerNpcId: this.driverAI.dangerNpcId,
        });
      }

      if (!spot) return false;

      const fromPos = { ...this.hero.localPos };
      this._attachToSpot(spot, true, fromPos);

      if (escapingDanger) {
        // Big reward: Mid-ride swap off a flashing red NPC!
        this.regrabSaves += 1;
        this.score += 100;
        this.hero.grip = Math.min(100, this.hero.grip + 20);
        this.hero.graceTimer = 0;
        this.heat = Math.min(4.0, this.heat + 0.55);
        this.maxHeat = Math.max(this.maxHeat, this.heat);
        this.setCallout(`🫶 空中换大腿！+100（改抱${spot.partnerLabel}）`, 'bonus', 2.8);
        this.emit('regrab_save', { bonus: 100, partnerLabel: spot.partnerLabel, spotId: spot.id });
      } else {
        this.hero.grip = Math.min(100, this.hero.grip + 8);
        this.hero.graceTimer = Math.max(0, this.hero.graceTimer - 0.35);
        this.score += 20;
        this.setCallout(`🤸 空中换位：${spot.styleLabel}【${spot.partnerLabel}】+20`, 'good', 1.8);
        this.emit('regrab', { spotId: spot.id, partnerLabel: spot.partnerLabel });
      }
      return true;
    }

    return false;
  }

  _attachToSpot(spot, animate = false, fromPos = null) {
    this.hero.attachedSpotId = spot.id;
    this.hero.attachedSpot = spot;
    this.hero.onVehicleDeck = true;
    this.hero.grounded = true;
    this.hero.vel.x = 0;
    this.hero.vel.y = 0;
    this.hero.vel.z = 0;
    this.hero.facing = spot.facing || 0;

    if (animate && fromPos) {
      this.hero.regrabAnim = 0.28;
      this.hero.regrabFrom = fromPos;
      this.hero.regrabTo = { ...spot.localPos };
    } else {
      this.hero.regrabAnim = 0;
      this.hero.localPos = { ...spot.localPos };
    }

    // Immediate suspension kick when latching on
    this.vehicle.suspensionVel += 0.45;
    this.emit('hug_latched', {
      spotId: spot.id,
      style: spot.style,
      partnerId: spot.partnerId,
      partnerType: spot.partnerType,
      trait: spot.trait.id,
    });
  }

  /**
   * Depart immediately during boarding (Enter / "立刻发车") or automatically on timer=0.
   */
  departNow({ forceAutoBumper = false } = {}) {
    if (this.phase !== 'boarding') return false;

    if (!this.hero.attachedSpotId) {
      if (!forceAutoBumper) {
        // If player is close enough, auto-latch nearest spot first; otherwise tell them to hug!
        const nearby = findNearestHugSpot(this.hero.localPos, this.hugSpots, { maxDist: 2.2 });
        if (nearby) {
          this._attachToSpot(nearby, false);
        } else {
          this.setCallout('先靠近车辆按 E 抱住，才能主动发车！', 'warn', 2.0);
          return false;
        }
      } else {
        // Timer hit 0 while unlatched -> auto-cling to rear bumper with funny warning!
        const bumper = this.hugSpots.find((s) => s.isBumper) || this.hugSpots[this.hugSpots.length - 1];
        this._attachToSpot(bumper, false);
        this.autoBumperWarning = true;
        this.setCallout('🚨 来不及了！极限挂在车尾保险杠发车！', 'danger', 3.4);
        this.emit('auto_bumper_cling');
      }
    }

    this.phase = 'riding';
    this.vehicle.speed = this.vehicleDef.baseSpeed * 0.62;
    this.hero.grip = 100;
    this.hero.graceTimer = 0;
    if (!this.autoBumperWarning) {
      this.setCallout(`发车啦！A/D 反向压弯 · S 低头躲杆 · W 站立冲浪 · E 换大腿！`, 'info', 3.4);
    }
    this.emit('departed', { spotId: this.hero.attachedSpotId, autoBumper: this.autoBumperWarning });
    return true;
  }

  getActiveTrait() {
    return this.hero.attachedSpot?.trait || PASSENGER_ARCHETYPES.chassis.trait;
  }

  getHeroHeadHeight() {
    const spotY = this.hero.localPos.y;
    const pose = PASSENGER_POSES[this.hero.poseId] || PASSENGER_POSES[3];
    let h = spotY + 0.92;
    if (this.hero.ducked) h -= 0.56;
    else if (this.hero.standing) h += 0.44;
    else h += pose.heightOffset * 0.4;
    return h;
  }

  /**
   * Advances simulation by `dt` seconds given normalized player input:
   * input = { moveX, moveZ, jumpPressed, hugPressed, departPressed, leanInput, duckHeld, surfHeld }
   */
  step(dt, input = {}) {
    if (this.paused) return;
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    this.elapsed += clampedDt;

    if (this.callout.timer > 0) {
      this.callout.timer = Math.max(0, this.callout.timer - clampedDt);
    }

    if (this.phase === 'title') {
      // Gentle idle engine vibration
      this.vehicle.wheelSpin += clampedDt * 0.5;
      this._updateSuspension(clampedDt, false);
      return;
    }

    if (this.phase === 'boarding') {
      this._stepBoarding(clampedDt, input);
      return;
    }

    if (this.phase === 'riding') {
      this._stepRiding(clampedDt, input);
      return;
    }

    if (this.phase === 'results') {
      this._stepResults(clampedDt);
    }
  }

  _stepBoarding(dt, input) {
    if (input.hugPressed) {
      this.triggerHugOrRegrab();
    }
    if (input.departPressed) {
      if (this.departNow({ forceAutoBumper: false })) return;
    }

    const moveX = Number(input.moveX) || 0;
    const moveZ = Number(input.moveZ) || 0;

    // If latched and player presses jump, they can hop off to re-position freely
    if (this.hero.attachedSpotId && input.jumpPressed) {
      this.hero.attachedSpotId = null;
      this.hero.attachedSpot = null;
      this.hero.vel.y = 4.6;
      this.hero.grounded = false;
      this.emit('jump');
    }

    if (!this.hero.attachedSpotId) {
      const moveSpeed = 4.3;
      const len = Math.hypot(moveX, moveZ);
      const nx = len > 1 ? moveX / len : moveX;
      const nz = len > 1 ? moveZ / len : moveZ;

      this.hero.localPos.x += nx * moveSpeed * dt;
      this.hero.localPos.z += nz * moveSpeed * dt;

      if (len > 0.08) {
        this.hero.facing = Math.atan2(nx, nz);
      }

      // Clamp to boarding area
      const area = this.vehicleDef.boardingArea;
      this.hero.localPos.x = Math.max(area.minX, Math.min(area.maxX, this.hero.localPos.x));
      this.hero.localPos.z = Math.max(area.minZ, Math.min(area.maxZ, this.hero.localPos.z));

      // Jump & gravity
      if (input.jumpPressed && this.hero.grounded) {
        this.hero.vel.y = 5.6;
        this.hero.grounded = false;
        this.emit('jump');
      }

      this.hero.vel.y -= 15.2 * dt;
      this.hero.localPos.y += this.hero.vel.y * dt;

      // Support surface height (ground or vehicle deck/roof colliders)
      let floorY = 0;
      let onDeck = false;
      for (const box of this.vehicleDef.deckColliders) {
        if (
          this.hero.localPos.x >= box.minX &&
          this.hero.localPos.x <= box.maxX &&
          this.hero.localPos.z >= box.minZ &&
          this.hero.localPos.z <= box.maxZ
        ) {
          // Step up onto low deck or land onto roof from above
          if (this.hero.localPos.y + 0.35 >= box.topY && box.topY > floorY) {
            floorY = box.topY;
            onDeck = true;
          }
        }
      }

      if (this.hero.localPos.y <= floorY) {
        const wasAirborne = !this.hero.grounded;
        this.hero.localPos.y = floorY;
        this.hero.vel.y = 0;
        this.hero.grounded = true;
        this.hero.onVehicleDeck = onDeck;
        if (wasAirborne && onDeck) {
          this.vehicle.suspensionVel += 0.55; // Visible suspension thump when jumping onto bike!
          this.emit('deck_land');
        }
      } else {
        this.hero.grounded = false;
        this.hero.onVehicleDeck = onDeck;
      }

      // Enforce strict zero-overlap Core Hull clearance against all seated NPCs!
      const resolved = resolveCoreHullCollisions(this.hero.localPos, this.hero.coreRadius, this.npcs);
      this.hero.localPos.x = resolved.x;
      this.hero.localPos.z = resolved.z;
    } else if (this.hero.attachedSpot) {
      // Smoothly lock onto attached hug spot
      this.hero.localPos.x = this.hero.attachedSpot.localPos.x;
      this.hero.localPos.y = this.hero.attachedSpot.localPos.y;
      this.hero.localPos.z = this.hero.attachedSpot.localPos.z;
    }

    // Pose modifiers during boarding
    if (input.duckHeld) {
      this.hero.ducked = true;
      this.hero.standing = false;
    } else if (input.surfHeld) {
      this.hero.standing = true;
      this.hero.ducked = false;
    } else {
      const p = PASSENGER_POSES[this.hero.poseId] || PASSENGER_POSES[3];
      this.hero.ducked = p.ducked;
      this.hero.standing = p.standing;
    }

    this._updateSuspension(dt, false);

    // 12s Boarding Countdown
    this.boardingTimer = Math.max(0, this.boardingTimer - dt);
    if (this.boardingTimer <= 0) {
      this.departNow({ forceAutoBumper: true });
    }
  }

  _stepRiding(dt, input) {
    if (input.hugPressed || input.jumpPressed) {
      this.triggerHugOrRegrab();
    }

    const trait = this.getActiveTrait();
    const hugStyle = HUG_STYLES[this.hero.attachedSpot?.style] || HUG_STYLES.chassis_cling;

    // 1. Duck / Surf pose resolution (S / W hold overrides base 1-4 pose cleanly)
    const basePose = PASSENGER_POSES[this.hero.poseId] || PASSENGER_POSES[3];
    if (input.duckHeld) {
      this.hero.ducked = true;
      this.hero.standing = false;
    } else if (input.surfHeld) {
      this.hero.standing = true;
      this.hero.ducked = false;
    } else {
      this.hero.ducked = basePose.ducked;
      this.hero.standing = basePose.standing;
    }

    // 2. Counter-lean smoothing (`A/D`)
    const targetLean = Math.max(-1, Math.min(1, Number(input.leanInput) || 0));
    this.hero.lean += (targetLean - this.hero.lean) * Math.min(1, dt * 11.5);

    // 3. Re-grab leap interpolation
    if (this.hero.regrabAnim > 0 && this.hero.regrabFrom && this.hero.regrabTo) {
      this.hero.regrabAnim = Math.max(0, this.hero.regrabAnim - dt);
      const t = 1 - this.hero.regrabAnim / 0.28;
      const ease = t * t * (3 - 2 * t);
      this.hero.localPos.x = this.hero.regrabFrom.x + (this.hero.regrabTo.x - this.hero.regrabFrom.x) * ease;
      this.hero.localPos.z = this.hero.regrabFrom.z + (this.hero.regrabTo.z - this.hero.regrabFrom.z) * ease;
      this.hero.localPos.y =
        this.hero.regrabFrom.y +
        (this.hero.regrabTo.y - this.hero.regrabFrom.y) * ease +
        Math.sin(t * Math.PI) * 0.48;
    } else if (this.hero.attachedSpot) {
      this.hero.localPos.x = this.hero.attachedSpot.localPos.x;
      this.hero.localPos.y = this.hero.attachedSpot.localPos.y;
      this.hero.localPos.z = this.hero.attachedSpot.localPos.z;
    }

    // 4. Vehicle speed & endless segment streaming
    const endlessSpeedRamp = this.stageDef.endless ? Math.min(10, this.vehicle.z / 260) : 0;
    const targetSpeed = Math.min(
      this.vehicleDef.maxSpeed + 4,
      (this.vehicleDef.baseSpeed * this.stageDef.speedMult) + (trait.speedBoost || 0) + endlessSpeedRamp,
    );
    this.vehicle.speed += (targetSpeed - this.vehicle.speed) * Math.min(1, dt * 2.2);
    this.vehicle.z += this.vehicle.speed * dt;
    this.vehicle.wheelSpin += (this.vehicle.speed / Math.max(0.22, this.vehicleDef.wheels[0].radius)) * dt;

    if (this.stageDef.endless && this.vehicle.z > this.generatedUntilZ - 240) {
      const nextEnd = this.generatedUntilZ + 420;
      const seg = generateTrackSegment(this.stageDef, this.generatedUntilZ, nextEnd, this.segmentIndex++);
      this.trackEvents.push(...seg.events);
      this.coins.push(...seg.coins);
      this.generatedUntilZ = nextEnd;
    }

    // 5. Chaotic NPC Driver AI: looks ahead for buses/cows/bananas + rhythmic rush-hour weaving
    this.driverAI.weavePhase += dt * (1.1 + (this.stageDef.chaosLevel || 1) * 0.14);
    let desiredRoadX = Math.sin(this.driverAI.weavePhase) * 1.45;
    let upcomingWarnEvent = null;

    for (const ev of this.trackEvents) {
      const dz = ev.z - this.vehicle.z;
      if (dz < -6 || dz > 58) continue;

      if (dz > 0 && dz < 46 && !upcomingWarnEvent) {
        upcomingWarnEvent = ev;
      }

      if ((ev.type === 'bus' || ev.type === 'cow' || ev.type === 'banana') && dz > -3 && dz < 36) {
        desiredRoadX = ev.safeX;
        if (!ev.warned && dz < 34) {
          ev.warned = true;
          this.setCallout(ev.callout, ev.type === 'cow' ? 'warn' : 'info', 2.2);
          this.emit('obstacle_warn', { type: ev.type });
        }
      } else if (ev.type === 'height_bar' && dz > 0 && dz < 38 && !ev.warned) {
        ev.warned = true;
        this.setCallout(ev.callout, 'danger', 2.4);
        this.emit('height_bar_warn');
      } else if (ev.type === 'speed_bump' && dz > 0 && dz < 28 && !ev.warned) {
        ev.warned = true;
        this.setCallout(ev.callout, 'warn', 1.8);
      }
    }

    // Driver autonomous steering along road centerline (completely independent of player nudge!)
    const prevDriverVel = this.driverAI.roadLatVel;
    const driverDx = desiredRoadX - this.driverAI.roadX;
    const desiredDriverVel = Math.max(-7.2, Math.min(7.2, driverDx * 3.4));
    this.driverAI.roadLatVel += (desiredDriverVel - this.driverAI.roadLatVel) * Math.min(1, dt * 6.5);
    this.driverAI.roadX += this.driverAI.roadLatVel * dt;
    const driverLatAccel = (this.driverAI.roadLatVel - prevDriverVel) / dt;

    // Player's counter-lean nudges bike lateral trajectory (grab coins or dodge scrapes!)
    const playerNudge = this.hero.lean * 0.98 * (trait.leanAuthority || 1.0);
    const prevVehicleX = this.vehicle.x;
    this.vehicle.x = Math.max(
      -ROAD_HALF_WIDTH + 0.85,
      Math.min(ROAD_HALF_WIDTH - 0.85, this.driverAI.roadX + playerNudge),
    );
    const prevLatVel = this.vehicle.lateralVel;
    this.vehicle.lateralVel = (this.vehicle.x - prevVehicleX) / dt;
    this.vehicle.lateralAccel = (this.vehicle.lateralVel - prevLatVel) / dt;
    this.vehicle.steerAngle = Math.max(-0.45, Math.min(0.45, this.driverAI.roadLatVel * 0.085));

    // Determine recommended counter-lean direction purely from driver's swerve force
    if (this.driverAI.forcedTurn) {
      this.driverAI.recommendedLean = Math.sign(this.driverAI.forcedTurn.dir);
      this.driverAI.swerveIntensity = this.driverAI.forcedTurn.intensity;
    } else {
      const turnForce = driverLatAccel * 0.28 + driverDx * 1.15;
      if (Math.abs(turnForce) > 0.42) {
        this.driverAI.recommendedLean = Math.sign(turnForce);
        this.driverAI.swerveIntensity = Math.min(1.6, Math.abs(turnForce) / 1.4);
      } else {
        this.driverAI.recommendedLean = 0;
        this.driverAI.swerveIntensity = 0.25;
      }
    }

    // 6. Track event interactions (Height Bars, Speed Bumps, Banana Peels, Scrapes)
    for (const ev of this.trackEvents) {
      if (ev.triggered) continue;
      if (this.vehicle.z >= ev.z - 0.6 && this.vehicle.z <= ev.z + 2.5) {
        ev.triggered = true;
        if (ev.type === 'height_bar') {
          const headH = this.getHeroHeadHeight();
          if (this.hero.ducked || headH <= ev.clearanceY) {
            // Cleared!
            ev.cleared = true;
            this.duckDodges += 1;
            const bonus = 50;
            this.score += bonus;
            this.heat = Math.min(4.0, this.heat + 0.35);
            this.maxHeat = Math.max(this.maxHeat, this.heat);
            this.hero.grip = Math.min(100, this.hero.grip + 6);
            this.setCallout('🔥 极限贴头躲过 +50！', 'bonus', 2.2);
            this.emit('height_bar_dodge', { bonus });
          } else {
            // Bonked by height bar!
            this.hero.grip = Math.max(0, this.hero.grip - 28);
            this.hero.stunTimer = 0.45;
            this.heat = Math.max(1.0, this.heat - 0.6);
            this.setCallout('💥 咣当！头撞限高杆！下次按 S 趴下！', 'danger', 2.4);
            this.emit('height_bar_hit');
          }
        } else if (ev.type === 'speed_bump') {
          this.vehicle.bumpBounce = 0.34;
          this.vehicle.suspensionVel += 0.95;
          const bumpDrain = this.hero.ducked ? 4 : this.hero.standing ? 14 : 8;
          this.hero.grip = Math.max(0, this.hero.grip - bumpDrain * trait.gripDrainMult);
          this.emit('speed_bump');
        } else if (ev.type === 'banana') {
          if (Math.abs(this.vehicle.x - ev.x) < 1.15) {
            this.vehicle.lateralVel += (ev.swerveDir || 1) * 4.2;
            this.hero.grip = Math.max(0, this.hero.grip - 11 * trait.gripDrainMult);
            this.setCallout('🍌 踩到香蕉皮！车尾甩起来啦！', 'warn', 2.0);
            this.emit('banana_slip');
          }
        } else if (ev.type === 'bus' || ev.type === 'cow') {
          if (Math.abs(this.vehicle.x - ev.x) < (ev.width * 0.5 + 0.35)) {
            this.hero.grip = Math.max(0, this.hero.grip - 18 * trait.gripDrainMult);
            this.vehicle.bumpBounce = 0.25;
            this.setCallout(ev.type === 'cow' ? '🐄 差点蹭到神牛！' : '🚌 极限贴大巴擦边过！', 'warn', 2.0);
            this.emit('near_scrape', { type: ev.type });
          } else {
            // Clean dramatic dodge!
            this.score += 15;
            this.emit('clean_dodge', { type: ev.type });
          }
        }
      }
    }

    // 7. Coin pickups (with Disco Bro magnet radius & Tycoon coin value!)
    const magnetR = trait.coinMagnetRadius || 1.6;
    const coinValMult = (trait.coinValueMult || 1.0) * (this.hero.standing ? SURF_SCORE_MULT : 1.0);
    const heroWorldX = this.vehicle.x + this.hero.localPos.x;
    const heroWorldZ = this.vehicle.z + this.hero.localPos.z;

    for (const c of this.coins) {
      if (c.collected) continue;
      if (Math.abs(c.z - heroWorldZ) > magnetR + 1.0) continue;
      const d = Math.hypot(c.x - heroWorldX, c.z - heroWorldZ);
      if (d <= magnetR) {
        c.collected = true;
        this.coinCount += 1;
        this.score += Math.round(c.value * coinValMult);
        this.emit('coin', { x: c.x, y: c.y, z: c.z });
      }
    }

    // 8. Periodic NPC Shakeoff Danger Events (teaches Mid-Ride Re-Grab!)
    this._stepNpcDanger(dt);

    // 9. Grip Drain & Recovery Calculation
    const isCounterLeaning =
      this.driverAI.recommendedLean !== 0 &&
      Math.sign(this.hero.lean) === this.driverAI.recommendedLean &&
      Math.abs(this.hero.lean) >= 0.35;

    if (isCounterLeaning) {
      this.counterLeanSeconds += dt;
    }

    // Base drain from chaos & lateral G-force
    const chaosFactor = 1 + (this.stageDef.chaosLevel || 1) * 0.08;
    let lateralDrain = (5.2 + this.driverAI.swerveIntensity * 8.6) * chaosFactor;

    // Counter-leaning cuts lateral grip drain by 55%!
    if (isCounterLeaning) {
      lateralDrain *= COUNTER_LEAN_DRAIN_MULT;
    } else if (
      this.driverAI.recommendedLean !== 0 &&
      Math.sign(this.hero.lean) === -this.driverAI.recommendedLean &&
      Math.abs(this.hero.lean) >= 0.35
    ) {
      // Leaning the WRONG way drains faster!
      lateralDrain *= 1.32;
    }

    // Apply pose, hug style, and partner trait multipliers
    const poseDrainMult = this.hero.ducked ? 0.72 : this.hero.standing ? 1.42 : basePose.gripMult;
    const wobbleMult = trait.wobbleMult || 1.0;
    const totalDrain = lateralDrain * poseDrainMult * hugStyle.gripBonus * trait.gripDrainMult * wobbleMult;

    // Steady passive grip recovery when straight or ducked/hugging safely
    let gripRegen = 3.2;
    if (this.hero.ducked) gripRegen += 3.8;
    if (isCounterLeaning) gripRegen += 2.6;
    if (this.hero.standing) gripRegen -= 1.5;

    this.hero.grip = Math.max(0, Math.min(100, this.hero.grip + (gripRegen - totalDrain) * dt));

    if (this.hero.stunTimer > 0) {
      this.hero.stunTimer = Math.max(0, this.hero.stunTimer - dt);
    }

    // 10. Viral Heat & Continuous Score
    const surfMult = this.hero.standing ? SURF_SCORE_MULT : 1.0;
    if (this.hero.standing) {
      this.surfSeconds += dt;
      this.heat = Math.min(4.0, this.heat + dt * 0.42);
    } else {
      this.heat = Math.max(1.0, this.heat - dt * 0.12);
    }
    this.maxHeat = Math.max(this.maxHeat, this.heat);

    const scoreRate =
      14 *
      (trait.scoreMult || 1.0) *
      (hugStyle.stuntBonus || 1.0) *
      surfMult *
      (0.85 + this.heat * 0.25);
    this.score += scoreRate * dt;

    // 11. Fair 0.75s Grace Window before Wipeout
    if (this.hero.grip <= 0.01) {
      this.hero.graceTimer += dt;
      if (this.hero.graceTimer >= GRACE_WINDOW_SEC) {
        this._triggerWipeout('抓力耗尽，被老司机一个漂移甩飞！');
        return;
      }
    } else {
      this.hero.graceTimer = Math.max(0, this.hero.graceTimer - dt * 2.5);
    }

    // 12. Update dynamic suspension, chassis roll/pitch, and flying NPC animations
    this._updateSuspension(dt, false);
    this._stepDetachedNpcs(dt);

    // 13. Check Stage Arrival Finish
    if (!this.stageDef.endless && this.vehicle.z >= this.stageDef.length) {
      this._triggerWin();
    }
  }

  _stepNpcDanger(dt) {
    if (this.driverAI.dangerNpcId) {
      const npc = this.npcs.find((n) => n.id === this.driverAI.dangerNpcId);
      if (!npc || npc.detached) {
        this.driverAI.dangerNpcId = null;
        return;
      }

      npc.dangerTimer -= dt;
      if (npc.dangerTimer <= 0) {
        // NPC flies off!
        npc.detached = true;
        npc.flyPos = {
          x: this.vehicle.x + npc.localPos.x,
          y: npc.localPos.y,
          z: this.vehicle.z + npc.localPos.z,
        };
        const sideDir = npc.localPos.x === 0 ? (this.rng() < 0.5 ? -1 : 1) : Math.sign(npc.localPos.x);
        npc.flyVel = { x: sideDir * 5.2, y: 5.8, z: this.vehicle.speed * 0.35 };
        this.driverAI.dangerNpcId = null;
        this.driverAI.nextDangerCooldown = Math.max(5.2, 8.8 - (this.stageDef.chaosLevel || 1) * 0.45);

        // Rebuild valid hug spots without the detached NPC
        this.hugSpots = generateHugSpots(this.vehicleDef, this.npcs, CORE_RADIUS);

        // If hero was STILL hugging this flying NPC -> emergency knock & auto-grab fallback!
        if (this.hero.attachedSpot?.partnerId === npc.id) {
          this.hero.grip = Math.max(0, this.hero.grip - 34);
          const fallback = findNearestHugSpot(this.hero.localPos, this.hugSpots, { maxDist: 6.0 });
          if (fallback) {
            this._attachToSpot(fallback, true, { ...this.hero.localPos });
          }
          this.setCallout(`😱 ${npc.label}飞出去了！抓力暴跌！下次变红快按 E 换大腿！`, 'danger', 2.8);
          this.emit('partner_lost', { npcId: npc.id });
        } else {
          this.emit('npc_flew_off', { npcId: npc.id });
        }
      }
      return;
    }

    // Trigger next danger event on currently hugged non-immune NPC (so player gets thrilling re-grab moments!)
    this.driverAI.nextDangerCooldown -= dt;
    if (this.driverAI.nextDangerCooldown <= 0 && this.vehicle.z > 55) {
      const currentPartnerId = this.hero.attachedSpot?.partnerId;
      let targetNpc = this.npcs.find((n) => n.id === currentPartnerId && !n.detached && !n.trait.immuneToShakeoff);

      if (!targetNpc) {
        // Otherwise pick another non-driver NPC
        const candidates = this.npcs.filter((n) => !n.detached && !n.trait.immuneToShakeoff);
        if (candidates.length > 1) {
          targetNpc = candidates[Math.floor(this.rng() * candidates.length)];
        }
      }

      if (targetNpc) {
        this.driverAI.dangerNpcId = targetNpc.id;
        targetNpc.dangerMax = 2.6;
        targetNpc.dangerTimer = 2.6;
        if (targetNpc.id === currentPartnerId) {
          this.setCallout(`🚨 ${targetNpc.label}快飞了！按 E / 空格 空中换大腿！`, 'danger', 2.6);
        }
        this.emit('npc_danger', { npcId: targetNpc.id, isCurrentPartner: targetNpc.id === currentPartnerId });
      } else {
        this.driverAI.nextDangerCooldown = 6.0;
      }
    }
  }

  _stepDetachedNpcs(dt) {
    for (const npc of this.npcs) {
      if (!npc.detached) continue;
      npc.flyVel.y -= 14.5 * dt;
      npc.flyPos.x += npc.flyVel.x * dt;
      npc.flyPos.y = Math.max(0.3, npc.flyPos.y + npc.flyVel.y * dt);
      npc.flyPos.z += npc.flyVel.z * dt;
      npc.flyRot.x += 5.5 * dt;
      npc.flyRot.z += 4.2 * dt;
    }
  }

  _updateSuspension(dt, snap = false) {
    const info = computeSuspensionAndCoM(this.vehicleDef, this.npcs, this.hero);
    this.vehicle.com = info.com;

    // Spring-damper suspension compression
    const springK = this.vehicleDef.suspensionStiffness;
    const damp = 7.5;
    const targetComp = info.suspensionCompression;

    if (snap) {
      this.vehicle.suspensionCompression = targetComp;
      this.vehicle.suspensionVel = 0;
      this.vehicle.chassisRoll = info.targetRoll;
      this.vehicle.chassisPitch = info.targetPitch;
      return;
    }

    const force = (targetComp - this.vehicle.suspensionCompression) * springK - this.vehicle.suspensionVel * damp;
    this.vehicle.suspensionVel += force * dt;
    this.vehicle.suspensionCompression = Math.max(
      0,
      Math.min(this.vehicleDef.suspensionMaxDrop + 0.05, this.vehicle.suspensionCompression + this.vehicle.suspensionVel * dt),
    );

    // Bump decay
    if (this.vehicle.bumpBounce > 0) {
      this.vehicle.bumpBounce = Math.max(0, this.vehicle.bumpBounce - dt * 1.4);
    }

    // Dynamic riding roll combines CoM tilt + vehicle turn centrifugal lean + hero counter-lean
    const ridingRoll = this.phase === 'riding'
      ? (-this.vehicle.lateralVel * 0.045 + this.hero.lean * 0.14)
      : 0;
    const targetRoll = Math.max(
      -this.vehicleDef.maxRollRad,
      Math.min(this.vehicleDef.maxRollRad, info.targetRoll + ridingRoll),
    );
    const targetPitch = info.targetPitch + this.vehicle.bumpBounce * 0.32;

    this.vehicle.chassisRoll += (targetRoll - this.vehicle.chassisRoll) * Math.min(1, dt * 10);
    this.vehicle.chassisPitch += (targetPitch - this.vehicle.chassisPitch) * Math.min(1, dt * 10);
  }

  _triggerWin() {
    this.phase = 'results';
    this.outcome = 'win';
    this.clearedStages.add(this.stageId);
    this.score = Math.round(this.score + this.hero.grip * 5);
    this.tabloidHeadline = WIN_HEADLINES[(this.stageId + Math.floor(this.score)) % WIN_HEADLINES.length];
    this.emit('win', this.getSummary());
  }

  _triggerWipeout(reason) {
    this.phase = 'results';
    this.outcome = 'wipeout';
    this.failReason = reason;
    this.score = Math.round(this.score);
    this.tabloidHeadline = WIPEOUT_HEADLINES[(this.stageId + Math.floor(this.score)) % WIPEOUT_HEADLINES.length];

    // Launch hero comically off vehicle
    this.hero.wipeoutWorldPos = {
      x: this.vehicle.x + this.hero.localPos.x,
      y: this.hero.localPos.y + 0.2,
      z: this.vehicle.z + this.hero.localPos.z,
    };
    const dir = this.driverAI.recommendedLean ? -this.driverAI.recommendedLean : 1;
    this.hero.wipeoutVel = { x: dir * 6.5, y: 6.8, z: this.vehicle.speed * 0.45 };
    this.emit('wipeout', this.getSummary());
  }

  _stepResults(dt) {
    this.vehicle.speed = Math.max(0, this.vehicle.speed - dt * 12);
    this.vehicle.z += this.vehicle.speed * dt;
    this.vehicle.wheelSpin += (this.vehicle.speed / Math.max(0.22, this.vehicleDef.wheels[0].radius)) * dt;

    if (this.outcome === 'wipeout') {
      this.hero.wipeoutVel.y -= 15.0 * dt;
      this.hero.wipeoutWorldPos.x += this.hero.wipeoutVel.x * dt;
      this.hero.wipeoutWorldPos.y = Math.max(0.35, this.hero.wipeoutWorldPos.y + this.hero.wipeoutVel.y * dt);
      this.hero.wipeoutWorldPos.z += this.hero.wipeoutVel.z * dt;
      this.hero.wipeoutRot.x += 5.2 * dt;
      this.hero.wipeoutRot.z += 4.6 * dt;
      if (this.hero.wipeoutWorldPos.y <= 0.36) {
        this.hero.wipeoutVel.x *= 0.85;
        this.hero.wipeoutVel.z *= 0.85;
      }
    }
    this._stepDetachedNpcs(dt);
  }

  hasNextStage() {
    return this.stageId < STAGES.length;
  }

  nextStage() {
    const nextId = Math.min(STAGES.length, this.stageId + 1);
    this.startBoarding(nextId, null);
  }

  getProgressRatio() {
    if (this.stageDef.endless) return 0;
    return Math.max(0, Math.min(1, this.vehicle.z / this.stageDef.length));
  }

  getSummary() {
    const spot = this.hero.attachedSpot;
    return {
      outcome: this.outcome,
      stageId: this.stageId,
      stageName: this.stageDef.name,
      vehicleId: this.vehicleDef.id,
      vehicleName: this.vehicleDef.name,
      score: Math.round(this.score),
      coins: this.coinCount,
      distance: Math.round(this.vehicle.z),
      targetDistance: this.stageDef.endless ? null : this.stageDef.length,
      maxHeat: Number(this.maxHeat.toFixed(1)),
      duckDodges: this.duckDodges,
      regrabSaves: this.regrabSaves,
      hugStyle: spot?.styleLabel || '车尾保险杠',
      partnerLabel: spot?.partnerLabel || '车身',
      headline: this.tabloidHeadline,
      failReason: this.failReason,
      hasNextStage: this.hasNextStage(),
    };
  }
}

export { STAGES, VEHICLE_ORDER, HERO_DEF, PASSENGER_POSES, HUG_STYLES };
