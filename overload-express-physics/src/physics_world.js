import Matter from 'matter-js';
import { VEHICLES, BLOCKS, TRACKS } from './config.js';

const { Engine, World, Bodies, Body, Composite, Constraint, Events, Vector } = Matter;

export const GROUND_BASE_Y = 460;

export class PhysicsWorld {
  constructor(trackIndex = 0, vehicleId = 'scooter') {
    this.trackIndex = trackIndex;
    this.vehicleId = vehicleId;
    this.savedLayout = null;
    this.events = [];
    this.load(trackIndex, vehicleId, false);
  }

  load(trackIndex = this.trackIndex, vehicleId = this.vehicleId, restoreLayout = false) {
    this.trackIndex = ((trackIndex % TRACKS.length) + TRACKS.length) % TRACKS.length;
    this.vehicleId = VEHICLES[vehicleId] ? vehicleId : 'scooter';
    this.track = TRACKS[this.trackIndex];
    this.vehicle = VEHICLES[this.vehicleId];
    this.phase = 'building'; // 'building' | 'running' | 'arrived' | 'crashed'
    this.time = 0;
    this.runTime = 0;
    this.wreckTime = 0;
    this.flyingFinish = false;
    this.wheelsDetached = false;
    this.airRotation = 0;
    this.flips = 0;
    this.lastAirborne = false;
    this.coyoteTime = 0;
    this.jumpCooldown = 0;
    this.maxFlingMeters = 0;
    this.cratesSmashed = 0;
    this.score = 0;
    this.events.length = 0;

    this.engine = Engine.create({
      gravity: { x: 0, y: 1.35, scale: 0.001 },
      positionIterations: 10,
      velocityIterations: 8,
      constraintIterations: 4,
    });
    this.world = this.engine.world;
    this.terrainBodies = [];
    this.bridgeBodies = [];
    this.crateBodies = [];
    this.cargoBodies = [];
    this.suspConstraints = [];
    this.wheelGroundContacts = new Set();

    this._buildTerrain();
    this._buildVehicle(200, this.groundY(200) - this.vehicle.wheelR - this.vehicle.suspLen - 14);
    this._bindCollisions();

    if (restoreLayout && this.savedLayout?.length) {
      for (const item of this.savedLayout) {
        this.spawnBlock(item.blockId, this.chassis.position.x + item.dx, this.chassis.position.y + item.dy, item.angle);
      }
    }
  }

  groundY(x) {
    return GROUND_BASE_Y + this.track.profile(x);
  }

  inGap(x) {
    return (this.track.gaps || []).some(g => x > g.from && x < g.to);
  }

  _buildTerrain() {
    const step = 46;
    const minX = -320;
    const maxX = this.track.finishX + 900;
    for (let x = minX; x < maxX; x += step) {
      const midX = x + step * 0.5;
      if (this.inGap(midX)) continue;
      const y1 = this.groundY(x);
      const y2 = this.groundY(x + step);
      const dx = step;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy) + 3;
      const angle = Math.atan2(dy, dx);
      const slabH = 60;
      const cx = (x + x + step) * 0.5 - Math.sin(angle) * (slabH * 0.5);
      const cy = (y1 + y2) * 0.5 + Math.cos(angle) * (slabH * 0.5);
      const slab = Bodies.rectangle(cx, cy, len, slabH, {
        isStatic: true,
        angle,
        friction: 0.96,
        frictionStatic: 1.2,
        restitution: 0.05,
        label: 'terrain',
      });
      this.terrainBodies.push(slab);
    }
    World.add(this.world, this.terrainBodies);

    // Low bridges (real static overhead beams that physically scrape tall cargo!)
    for (const b of (this.track.bridges || [])) {
      const gy = this.groundY(b.x);
      const beamH = 30;
      const beam = Bodies.rectangle(b.x, gy - b.clearance - beamH * 0.5, b.w, beamH, {
        isStatic: true,
        friction: 0.4,
        restitution: 0.15,
        label: 'bridge',
      });
      beam.meta = { ...b, groundY: gy };
      this.bridgeBodies.push(beam);
    }
    if (this.bridgeBodies.length) World.add(this.world, this.bridgeBodies);

    // Smashable rigid-body wooden crates on the road
    for (const cx of (this.track.crates || [])) {
      const gy = this.groundY(cx);
      const crate = Bodies.rectangle(cx, gy - 24, 42, 42, {
        density: 0.0008,
        friction: 0.5,
        restitution: 0.25,
        label: 'crate',
      });
      crate.smashed = false;
      this.crateBodies.push(crate);
    }
    if (this.crateBodies.length) World.add(this.world, this.crateBodies);
  }

  _buildVehicle(x, y) {
    const v = this.vehicle;
    const group = Body.nextGroup(true);
    // Compound rigid chassis: flatbed base + rear tailgate lip + front cab/shield
    const base = Bodies.rectangle(x, y, v.chassisW, v.chassisH, {
      collisionFilter: { group },
      friction: 0.92,
      frictionStatic: 1.4,
      restitution: 0.04,
      density: v.density,
      label: 'chassis_base',
    });
    const rearLip = Bodies.rectangle(x - v.chassisW * 0.5 + 7, y - v.chassisH * 0.5 - v.rearLipH * 0.5 + 2, 14, v.rearLipH, {
      collisionFilter: { group },
      friction: 0.9,
      density: v.density * 0.6,
      label: 'chassis_rear',
    });
    const frontCab = Bodies.rectangle(x + v.chassisW * 0.5 - 12, y - v.chassisH * 0.5 - v.frontCabH * 0.5 + 2, 24, v.frontCabH, {
      collisionFilter: { group },
      friction: 0.85,
      density: v.density * 0.7,
      label: 'chassis_front',
    });
    this.chassis = Body.create({
      parts: [base, rearLip, frontCab],
      collisionFilter: { group },
      friction: 0.92,
      frictionStatic: 1.4,
      restitution: 0.04,
      frictionAir: 0.004,
      label: 'chassis',
    });
    // Keep center of mass low and centered so suspension feels planted!
    this.chassisBaseOffsetY = y - this.chassis.position.y;

    const wheelOpts = (label) => ({
      collisionFilter: { group },
      friction: 0.98,
      frictionStatic: 1.5,
      restitution: 0.08,
      density: 0.0055,
      frictionAir: 0.008,
      label,
    });
    this.rearWheel = Bodies.circle(x - v.wheelX, y + v.suspLen, v.wheelR, wheelOpts('wheel_rear'));
    this.frontWheel = Bodies.circle(x + v.wheelX, y + v.suspLen, v.wheelR, wheelOpts('wheel_front'));

    const attachWheel = (wheel, localX) => {
      const cy = this.chassisBaseOffsetY;
      // Primary vertical coil spring
      const spring = Constraint.create({
        bodyA: this.chassis,
        pointA: { x: localX, y: cy + 4 },
        bodyB: wheel,
        stiffness: v.stiffness,
        damping: v.damping,
        length: v.suspLen - 4,
      });
      // Dual angled stabilizer struts to keep wheel tracking vertically without folding
      const strutL = Constraint.create({
        bodyA: this.chassis,
        pointA: { x: localX - 28, y: cy - 6 },
        bodyB: wheel,
        stiffness: 0.16,
        damping: 0.24,
        length: Math.hypot(28, v.suspLen + 6),
      });
      const strutR = Constraint.create({
        bodyA: this.chassis,
        pointA: { x: localX + 28, y: cy - 6 },
        bodyB: wheel,
        stiffness: 0.16,
        damping: 0.24,
        length: Math.hypot(28, v.suspLen + 6),
      });
      return [spring, strutL, strutR];
    };

    this.suspConstraints = [
      ...attachWheel(this.rearWheel, -v.wheelX),
      ...attachWheel(this.frontWheel, v.wheelX),
    ];

    // Lock chassis horizontally while building so blocks drop cleanly onto the vehicle
    this.buildAnchor = Constraint.create({
      pointA: { x: this.chassis.position.x, y: this.chassis.position.y },
      bodyB: this.chassis,
      stiffness: 0.05,
      damping: 0.4,
      length: 0,
    });

    World.add(this.world, [this.chassis, this.rearWheel, this.frontWheel, ...this.suspConstraints, this.buildAnchor]);
  }

  _bindCollisions() {
    Events.on(this.engine, 'collisionStart', (ev) => {
      for (const pair of ev.pairs) {
        const a = pair.bodyA, b = pair.bodyB;
        const labels = [a.label, b.label];
        // Track wheel-ground contact
        for (const w of [this.rearWheel, this.frontWheel]) {
          if ((a === w || b === w) && (a.label === 'terrain' || b.label === 'terrain')) {
            this.wheelGroundContacts.add(w.label);
          }
        }
        // Crate smash!
        const crate = a.label === 'crate' ? a : b.label === 'crate' ? b : null;
        if (crate && !crate.smashed && (a.label.startsWith('chassis') || b.label.startsWith('chassis') || a.label.startsWith('wheel') || b.label.startsWith('wheel'))) {
          crate.smashed = true;
          this.cratesSmashed++;
          this.events.push({ type: 'crateSmash', x: crate.position.x, y: crate.position.y });
        }
        // Cake splatter on hard bridge/terrain hit!
        const cargo = a.cargoMeta ? a : b.cargoMeta ? b : null;
        if (cargo && cargo.cargoMeta.fragile && !cargo.splatted) {
          const other = cargo === a ? b : a;
          const relSpd = Vector.magnitude(Vector.sub(a.velocity, b.velocity));
          if ((other.label === 'bridge' || other.label === 'terrain') && relSpd > 4.2) {
            cargo.splatted = true;
            this.events.push({ type: 'cakeSplat', x: cargo.position.x, y: cargo.position.y });
          }
        }
        // Low bridge scrape!
        if (cargo && (labels.includes('bridge')) && !cargo.bonked) {
          cargo.bonked = true;
          this.events.push({ type: 'bridgeBonk', x: cargo.position.x, y: cargo.position.y, blockId: cargo.cargoMeta.id });
        }
      }
    });
    Events.on(this.engine, 'collisionEnd', (ev) => {
      for (const pair of ev.pairs) {
        const a = pair.bodyA, b = pair.bodyB;
        for (const w of [this.rearWheel, this.frontWheel]) {
          if ((a === w || b === w) && (a.label === 'terrain' || b.label === 'terrain')) {
            this.wheelGroundContacts.delete(w.label);
          }
        }
      }
    });
  }

  spawnBlock(blockId, x, y, angle = 0) {
    const meta = BLOCKS[blockId];
    if (!meta) return null;
    const opts = {
      density: meta.density,
      friction: meta.friction,
      frictionStatic: meta.friction * 1.35,
      restitution: meta.restitution,
      frictionAir: 0.005,
      angle,
      label: 'cargo_' + blockId,
    };
    let body;
    if (meta.shape === 'circle') {
      body = Bodies.circle(x, y, meta.r, opts);
    } else if (meta.shape === 'poly') {
      body = Bodies.polygon(x, y, 3, meta.w * 0.56, opts);
      Body.setAngle(body, angle - Math.PI / 6);
    } else {
      body = Bodies.rectangle(x, y, meta.w, meta.h, { ...opts, chamfer: { radius: 4 } });
    }
    body.cargoMeta = meta;
    body.spawnId = this.cargoBodies.length + 1;
    body.splatted = false;
    body.bonked = false;
    body.lost = false;
    this.cargoBodies.push(body);
    World.add(this.world, body);
    this.events.push({ type: 'blockPlace', blockId, x, y });
    return body;
  }

  undoLastBlock() {
    if (this.phase !== 'building' || !this.cargoBodies.length) return false;
    const last = this.cargoBodies.pop();
    World.remove(this.world, last);
    return true;
  }

  clearBlocks() {
    if (this.phase !== 'building') return;
    for (const b of this.cargoBodies) World.remove(this.world, b);
    this.cargoBodies.length = 0;
  }

  depart() {
    if (this.phase !== 'building') return false;
    // Save exact relative layout so instant retry restores your build!
    this.savedLayout = this.cargoBodies.map(b => ({
      blockId: b.cargoMeta.id,
      dx: b.position.x - this.chassis.position.x,
      dy: b.position.y - this.chassis.position.y,
      angle: b.angle,
    }));
    if (this.buildAnchor) {
      World.remove(this.world, this.buildAnchor);
      this.buildAnchor = null;
    }
    this.phase = 'running';
    this.events.push({ type: 'depart', count: this.cargoBodies.length });
    return true;
  }

  get grounded() {
    return this.wheelGroundContacts.size > 0;
  }

  get speed() {
    return this.chassis.velocity.x * 60;
  }

  aboardBlocks() {
    const cx = this.chassis.position.x;
    const cy = this.chassis.position.y;
    return this.cargoBodies.filter(b =>
      !b.splatted &&
      Math.abs(b.position.x - cx) < this.vehicle.chassisW * 0.95 &&
      b.position.y < cy + 45 &&
      b.position.y > cy - 380
    );
  }

  computeScore() {
    const aboard = this.aboardBlocks();
    let blockPts = 0;
    for (const b of aboard) {
      const heightBonus = Math.max(1, Math.min(3, Math.floor((this.chassis.position.y - b.position.y) / 44) + 1));
      blockPts += b.cargoMeta.score * heightBonus;
    }
    return blockPts + this.cratesSmashed * 8 + this.flips * 20;
  }

  triggerJump() {
    if (this.phase !== 'running' || this.jumpCooldown > 0 || this.coyoteTime > 0.14) return false;
    this.jumpCooldown = 0.45;
    this.coyoteTime = 1;
    const vy = -this.vehicle.ollieVy;
    Body.setVelocity(this.chassis, { x: this.chassis.velocity.x, y: Math.min(this.chassis.velocity.y, vy) });
    Body.setVelocity(this.rearWheel, { x: this.rearWheel.velocity.x, y: Math.min(this.rearWheel.velocity.y, vy * 0.9) });
    Body.setVelocity(this.frontWheel, { x: this.frontWheel.velocity.x, y: Math.min(this.frontWheel.velocity.y, vy * 0.9) });
    // Also give riding blocks a slight sympathetic pop so they stay seated on takeoff
    for (const b of this.aboardBlocks()) {
      Body.setVelocity(b, { x: b.velocity.x, y: Math.min(b.velocity.y, vy * 0.85) });
    }
    this.events.push({ type: 'jump' });
    return true;
  }

  triggerCrash() {
    if (this.phase !== 'running') return;
    this.phase = 'crashed';
    this.wreckTime = 0;
    // REAL PHYSICS BREAK-APART: literally detach the wheel suspension constraints!
    if (!this.wheelsDetached) {
      this.wheelsDetached = true;
      for (const c of this.suspConstraints) World.remove(this.world, c);
      this.suspConstraints.length = 0;
      Body.setVelocity(this.frontWheel, { x: Math.max(7, this.frontWheel.velocity.x * 1.45), y: -6.5 });
      Body.setVelocity(this.rearWheel, { x: this.rearWheel.velocity.x * 0.65 - 2, y: -7.5 });
    }
    this.events.push({ type: 'crash', x: this.chassis.position.x, y: this.chassis.position.y });
  }

  step(dt = 1 / 60, controls = {}) {
    const fixedDt = Math.min(dt, 1 / 30);
    this.time += fixedDt;
    if (this.jumpCooldown > 0) this.jumpCooldown = Math.max(0, this.jumpCooldown - fixedDt);

    const drive = controls.drive || 0; // -1, 0, +1
    if (controls.jump) this.triggerJump();

    if (this.phase === 'running') {
      this.runTime += fixedDt;
      const v = this.vehicle;
      const onGround = this.grounded;
      this.coyoteTime = onGround ? 0 : this.coyoteTime + fixedDt;

      // REAL WHEEL-DRIVEN MOTOR TORQUE!
      if (drive !== 0) {
        const targetOmega = drive * v.maxOmega;
        // Rear wheel primary drive + front wheel light assist (AWD feel on climbs)
        const rearNext = this.rearWheel.angularVelocity + (targetOmega - this.rearWheel.angularVelocity) * v.motorGain;
        const frontNext = this.frontWheel.angularVelocity + (targetOmega - this.frontWheel.angularVelocity) * (v.motorGain * 0.72);
        Body.setAngularVelocity(this.rearWheel, rearNext);
        Body.setAngularVelocity(this.frontWheel, frontNext);
        // Subtle pitch control in the air (physical & predictable)
        if (!onGround) {
          const nextAngV = Math.max(-0.15, Math.min(0.15, this.chassis.angularVelocity - drive * 0.0085));
          Body.setAngularVelocity(this.chassis, nextAngV);
        }
      } else if (!onGround) {
        // Gentle air angular damping on release
        Body.setAngularVelocity(this.chassis, this.chassis.angularVelocity * 0.94);
      }

      // 360° air flip tracking
      if (!onGround) {
        this.airRotation += this.chassis.angularVelocity;
      } else {
        if (this.lastAirborne && Math.abs(this.airRotation) >= 5.2) {
          const gained = Math.floor(Math.abs(this.airRotation) / 5.2);
          this.flips += gained;
          this.events.push({ type: 'flip360', count: gained, x: this.chassis.position.x, y: this.chassis.position.y - 60 });
        }
        this.airRotation = 0;
      }
      this.lastAirborne = !onGround;

      // Track furthest flung block distance
      for (const b of this.cargoBodies) {
        const distM = Math.round(Math.abs(b.position.x - this.chassis.position.x) / 14);
        if (distM > this.maxFlingMeters && b.position.y > this.chassis.position.y - 40) {
          this.maxFlingMeters = distM;
        }
      }

      // Check finish line
      if (this.chassis.position.x >= this.track.finishX) {
        this.phase = 'arrived';
        this.score = this.computeScore();
        this.events.push({ type: 'arrived', score: this.score, aboard: this.aboardBlocks().length });
      }

      // Check crash: flipped upside down on ground, or fell into gap
      const normAngle = Math.atan2(Math.sin(this.chassis.angle), Math.cos(this.chassis.angle));
      const gy = this.groundY(this.chassis.position.x);
      const upsideDown = Math.abs(normAngle) > 1.72 && this.chassis.position.y > gy - 58;
      const inPit = this.chassis.position.y > GROUND_BASE_Y + 280;
      if (upsideDown || inPit) {
        this.triggerCrash();
      }
    } else if (this.phase === 'crashed') {
      this.wreckTime += fixedDt;
      // VIRAL FLYING FINISH: if any flying cargo block crosses finishX after a crash!
      if (this.wreckTime <= 2.8 && this.chassis.position.x >= this.track.finishX - 640) {
        const crossed = this.cargoBodies.filter(b => b.position.x >= this.track.finishX && b.position.y < GROUND_BASE_Y + 120);
        if (crossed.length > 0) {
          this.phase = 'arrived';
          this.flyingFinish = true;
          this.score = crossed.reduce((s, b) => s + b.cargoMeta.score * 2, 25);
          this.events.push({ type: 'flyingFinish', count: crossed.length, score: this.score });
        }
      }
    } else if (this.phase === 'arrived') {
      // Gentle rollout braking after finish line
      Body.setAngularVelocity(this.rearWheel, this.rearWheel.angularVelocity * 0.90);
      Body.setAngularVelocity(this.frontWheel, this.frontWheel.angularVelocity * 0.90);
    }

    Engine.update(this.engine, fixedDt * 1000);
  }

  drainEvents() {
    const out = this.events.slice();
    this.events.length = 0;
    return out;
  }
}
