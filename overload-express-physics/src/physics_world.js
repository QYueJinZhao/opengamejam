import Matter from 'matter-js';
import { GRID, PARTS, PRESETS, BLOCKS, TRACKS } from './config.js';

const { Engine, World, Bodies, Body, Constraint, Events, Vector } = Matter;

export const GROUND_BASE_Y = 470;

export class PhysicsWorld {
  constructor(trackIndex = 0, presetIndex = 0) {
    this.trackIndex = trackIndex;
    this.presetIndex = presetIndex;
    this.blueprint = new Map();
    this.savedCargo = [];
    this.events = [];
    this.loadPreset(presetIndex, false);
    this.load(trackIndex, false);
  }

  loadPreset(presetIndex, rebuild = true) {
    this.presetIndex = ((presetIndex % PRESETS.length) + PRESETS.length) % PRESETS.length;
    this.blueprint.clear();
    for (const { c, r, partId } of PRESETS[this.presetIndex].cells) {
      this.blueprint.set(`${c},${r}`, partId);
    }
    if (rebuild) this.load(this.trackIndex, false);
  }

  cellWorldPos(c, r) {
    const startX = GRID.originX - ((GRID.cols - 1) * GRID.cell) * 0.5;
    const baseY = this.groundY(GRID.originX) - 62 - (GRID.rows - 1) * GRID.cell;
    return { x: startX + c * GRID.cell, y: baseY + r * GRID.cell };
  }

  worldToCell(wx, wy) {
    const startX = GRID.originX - ((GRID.cols - 1) * GRID.cell) * 0.5;
    const baseY = this.groundY(GRID.originX) - 62 - (GRID.rows - 1) * GRID.cell;
    const c = Math.round((wx - startX) / GRID.cell);
    const r = Math.round((wy - baseY) / GRID.cell);
    if (c < 0 || c >= GRID.cols || r < 0 || r >= GRID.rows) return null;
    return { c, r };
  }

  setGridPart(c, r, partId) {
    if (this.phase !== 'building') return false;
    if (c < 0 || c >= GRID.cols || r < 0 || r >= GRID.rows) return false;
    const key = `${c},${r}`;
    if (!partId) {
      if (!this.blueprint.has(key)) return false;
      this.blueprint.delete(key);
    } else {
      if (!PARTS[partId]) return false;
      this.blueprint.set(key, partId);
    }
    this._rebuildVehicleOnly();
    return true;
  }

  load(trackIndex = this.trackIndex, restoreCargo = false) {
    this.trackIndex = ((trackIndex % TRACKS.length) + TRACKS.length) % TRACKS.length;
    this.track = TRACKS[this.trackIndex];
    this.phase = 'building'; // 'building' | 'running' | 'arrived' | 'crashed'
    this.time = 0;
    this.runTime = 0;
    this.wreckTime = 0;
    this.flyingFinish = false;
    this.flips = 0;
    this.airRotation = 0;
    this.lastAirborne = false;
    this.coyoteTime = 0;
    this.jumpCooldown = 0;
    this.maxFlingMeters = 0;
    this.cratesSmashed = 0;
    this.weldsBroken = 0;
    this.rocketFiring = false;
    this.score = 0;
    this.events.length = 0;

    this.engine = Engine.create({
      gravity: { x: 0, y: 1.32, scale: 0.001 },
      positionIterations: 12,
      velocityIterations: 10,
      constraintIterations: 6,
    });
    this.world = this.engine.world;
    this.terrainBodies = [];
    this.bridgeBodies = [];
    this.crateBodies = [];
    this.cargoBodies = [];
    this.partBodies = [];      // rigid frame/engine/rocket bodies
    this.wheelEntries = [];    // { wheel, parent, constraints, part, c, r, detached }
    this.weldLinks = [];       // { a, b, constraints, strength, broken }
    this.buildAnchors = [];
    this.wheelGroundContacts = new Set();

    this._buildTerrain();
    this._buildVehicleFromBlueprint();
    this._bindCollisions();

    if (restoreCargo && this.savedCargo.length) {
      const center = this.vehicleCenter();
      for (const item of this.savedCargo) {
        this.spawnBlock(item.blockId, center.x + item.dx, center.y + item.dy, item.angle);
      }
    }
  }

  _rebuildVehicleOnly() {
    // Keep existing cargo & terrain, rebuild modular vehicle bodies cleanly
    for (const b of this.partBodies) World.remove(this.world, b);
    for (const w of this.wheelEntries) {
      World.remove(this.world, w.wheel);
      for (const c of w.constraints) World.remove(this.world, c);
    }
    for (const wl of this.weldLinks) {
      for (const c of wl.constraints) World.remove(this.world, c);
    }
    for (const a of this.buildAnchors) World.remove(this.world, a);
    this.partBodies.length = 0;
    this.wheelEntries.length = 0;
    this.weldLinks.length = 0;
    this.buildAnchors.length = 0;
    this.wheelGroundContacts.clear();
    this._buildVehicleFromBlueprint();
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
      const dx = step, dy = y2 - y1;
      const len = Math.hypot(dx, dy) + 3;
      const angle = Math.atan2(dy, dx);
      const slabH = 60;
      const cx = (x + x + step) * 0.5 - Math.sin(angle) * (slabH * 0.5);
      const cy = (y1 + y2) * 0.5 + Math.cos(angle) * (slabH * 0.5);
      const slab = Bodies.rectangle(cx, cy, len, slabH, {
        isStatic: true, angle, friction: 0.96, frictionStatic: 1.3, restitution: 0.05, label: 'terrain',
      });
      this.terrainBodies.push(slab);
    }
    World.add(this.world, this.terrainBodies);

    for (const b of (this.track.bridges || [])) {
      const gy = this.groundY(b.x);
      const beamH = 30;
      const beam = Bodies.rectangle(b.x, gy - b.clearance - beamH * 0.5, b.w, beamH, {
        isStatic: true, friction: 0.4, restitution: 0.15, label: 'bridge',
      });
      beam.meta = { ...b, groundY: gy };
      this.bridgeBodies.push(beam);
    }
    if (this.bridgeBodies.length) World.add(this.world, this.bridgeBodies);

    for (const cx of (this.track.crates || [])) {
      const gy = this.groundY(cx);
      const crate = Bodies.rectangle(cx, gy - 24, 42, 42, {
        density: 0.0008, friction: 0.5, restitution: 0.25, label: 'crate',
      });
      crate.smashed = false;
      this.crateBodies.push(crate);
    }
    if (this.crateBodies.length) World.add(this.world, this.crateBodies);
  }

  _buildVehicleFromBlueprint() {
    const group = Body.nextGroup(true);
    const cellBodyMap = new Map();
    const wheelCells = [];

    // 1) Create all structural/engine/rocket grid cells
    for (const [key, partId] of this.blueprint.entries()) {
      const [c, r] = key.split(',').map(Number);
      const part = PARTS[partId];
      if (!part) continue;
      if (part.kind === 'wheel') {
        wheelCells.push({ c, r, part });
        continue;
      }
      const pos = this.cellWorldPos(c, r);
      const body = Bodies.rectangle(pos.x, pos.y, GRID.cell - 2, GRID.cell - 2, {
        collisionFilter: { group },
        density: part.density,
        friction: part.friction,
        frictionStatic: part.friction * 1.35,
        restitution: 0.04,
        frictionAir: 0.004,
        chamfer: { radius: 3 },
        label: 'part_' + partId,
      });
      body.partMeta = part;
      body.gridPos = { c, r };
      body.fuel = part.fuel || 0;
      cellBodyMap.set(key, body);
      this.partBodies.push(body);
    }

    // 2) Weld adjacent structural cells with dual-parallel rigid constraints (zero sag, real breakable joints!)
    const weldPair = (a, b, horizontal) => {
      const off = GRID.cell * 0.36;
      const dx = horizontal ? GRID.cell : 0;
      const dy = horizontal ? 0 : GRID.cell;
      const p1A = horizontal ? { x: dx * 0.5, y: -off } : { x: -off, y: dy * 0.5 };
      const p1B = horizontal ? { x: -dx * 0.5, y: -off } : { x: -off, y: -dy * 0.5 };
      const p2A = horizontal ? { x: dx * 0.5, y: off } : { x: off, y: dy * 0.5 };
      const p2B = horizontal ? { x: -dx * 0.5, y: off } : { x: off, y: -dy * 0.5 };
      const c1 = Constraint.create({ bodyA: a, pointA: p1A, bodyB: b, pointB: p1B, stiffness: 0.92, damping: 0.25, length: 0 });
      const c2 = Constraint.create({ bodyA: a, pointA: p2A, bodyB: b, pointB: p2B, stiffness: 0.92, damping: 0.25, length: 0 });
      // Diagonal cross-brace for rock-solid grid rigidity
      const c3 = Constraint.create({ bodyA: a, bodyB: b, stiffness: 0.85, damping: 0.22, length: GRID.cell });
      const strength = Math.min(a.partMeta.weldStrength, b.partMeta.weldStrength);
      this.weldLinks.push({ a, b, constraints: [c1, c2, c3], strength, broken: false });
    };

    for (const [key, body] of cellBodyMap.entries()) {
      const { c, r } = body.gridPos;
      const right = cellBodyMap.get(`${c + 1},${r}`);
      if (right) weldPair(body, right, true);
      const down = cellBodyMap.get(`${c},${r + 1}`);
      if (down) weldPair(body, down, false);
    }

    // 3) Attach wheels to their nearest adjacent structural part with real coil springs + guide struts!
    for (const { c, r, part } of wheelCells) {
      const pos = this.cellWorldPos(c, r);
      const wheel = Bodies.circle(pos.x, pos.y + 4, part.wheelR, {
        collisionFilter: { group },
        density: part.density,
        friction: part.grip,
        frictionStatic: 1.5,
        restitution: 0.08,
        frictionAir: 0.008,
        label: `wheel_${c}_${r}`,
      });
      wheel.partMeta = part;

      // Prefer structural neighbor directly above (r-1), below (r+1, roof anti-flip wheel!), left, or right
      const parent = cellBodyMap.get(`${c},${r - 1}`)
        || cellBodyMap.get(`${c},${r + 1}`)
        || cellBodyMap.get(`${c - 1},${r}`)
        || cellBodyMap.get(`${c + 1},${r}`)
        || this.partBodies[0];

      const constraints = [];
      if (parent) {
        const dx = pos.x - parent.position.x;
        const dy = (pos.y + 4) - parent.position.y;
        const dist = Math.hypot(dx, dy);
        // Primary coil spring
        constraints.push(Constraint.create({
          bodyA: parent, pointA: { x: 0, y: 0 }, bodyB: wheel,
          stiffness: part.stiffness, damping: part.damping, length: Math.max(16, dist),
        }));
        // Stabilizer struts
        constraints.push(Constraint.create({
          bodyA: parent, pointA: { x: -18, y: 0 }, bodyB: wheel,
          stiffness: 0.22, damping: 0.25, length: Math.hypot(dx + 18, dy),
        }));
        constraints.push(Constraint.create({
          bodyA: parent, pointA: { x: 18, y: 0 }, bodyB: wheel,
          stiffness: 0.22, damping: 0.25, length: Math.hypot(dx - 18, dy),
        }));
      }
      this.wheelEntries.push({ wheel, parent, constraints, part, c, r, detached: false });
    }

    // 4) Hold parts static/anchored while in building mode so blocks drop cleanly onto your creation
    for (const b of this.partBodies) {
      Body.setStatic(b, true);
    }
    for (const w of this.wheelEntries) {
      Body.setStatic(w.wheel, true);
    }

    World.add(this.world, [
      ...this.partBodies,
      ...this.wheelEntries.map(w => w.wheel),
      ...this.weldLinks.flatMap(wl => wl.constraints),
      ...this.wheelEntries.flatMap(w => w.constraints),
    ]);
  }

  _bindCollisions() {
    Events.on(this.engine, 'collisionStart', (ev) => {
      for (const pair of ev.pairs) {
        const a = pair.bodyA, b = pair.bodyB;
        const relSpd = Vector.magnitude(Vector.sub(a.velocity, b.velocity));
        for (const w of this.wheelEntries) {
          if ((a === w.wheel || b === w.wheel) && (a.label === 'terrain' || b.label === 'terrain')) {
            this.wheelGroundContacts.add(w.wheel.label);
          }
        }
        const crate = a.label === 'crate' ? a : b.label === 'crate' ? b : null;
        if (crate && !crate.smashed && (a.label.startsWith('part_') || b.label.startsWith('part_') || a.label.startsWith('wheel_') || b.label.startsWith('wheel_'))) {
          crate.smashed = true;
          this.cratesSmashed++;
          this.events.push({ type: 'crateSmash', x: crate.position.x, y: crate.position.y });
        }
        const cargo = a.cargoMeta ? a : b.cargoMeta ? b : null;
        if (cargo && cargo.cargoMeta.fragile && !cargo.splatted) {
          const other = cargo === a ? b : a;
          if ((other.label === 'bridge' || other.label === 'terrain') && relSpd > 4.2) {
            cargo.splatted = true;
            this.events.push({ type: 'cakeSplat', x: cargo.position.x, y: cargo.position.y });
          }
        }
        if (cargo && (a.label === 'bridge' || b.label === 'bridge') && !cargo.bonked) {
          cargo.bonked = true;
          this.events.push({ type: 'bridgeBonk', x: cargo.position.x, y: cargo.position.y, blockId: cargo.cargoMeta.id });
        }
        if (relSpd > 2.4 && (cargo || a.label.startsWith('part_') || b.label.startsWith('part_'))) {
          this.events.push({ type: 'impact', strength: relSpd, kind: cargo?.cargoMeta?.id || 'frame' });
        }
      }
    });
    Events.on(this.engine, 'collisionEnd', (ev) => {
      for (const pair of ev.pairs) {
        const a = pair.bodyA, b = pair.bodyB;
        for (const w of this.wheelEntries) {
          if ((a === w.wheel || b === w.wheel) && (a.label === 'terrain' || b.label === 'terrain')) {
            this.wheelGroundContacts.delete(w.wheel.label);
          }
        }
      }
    });
  }

  vehicleCenter() {
    const list = this.partBodies.length ? this.partBodies : this.wheelEntries.map(w => w.wheel);
    if (!list.length) return { x: GRID.originX, y: GROUND_BASE_Y - 120, vx: 0, vy: 0, angle: 0 };
    let x = 0, y = 0, vx = 0, vy = 0, s = 0, c = 0;
    for (const b of list) {
      x += b.position.x; y += b.position.y;
      vx += b.velocity.x; vy += b.velocity.y;
      s += Math.sin(b.angle); c += Math.cos(b.angle);
    }
    const n = list.length;
    return { x: x / n, y: y / n, vx: vx / n, vy: vy / n, angle: Math.atan2(s / n, c / n) };
  }

  engineStats() {
    let power = 0, count = 0, pitchSum = 0;
    const center = this.vehicleCenter();
    for (const b of this.partBodies) {
      if (b.partMeta?.kind !== 'engine') continue;
      // Only count engines still near the vehicle (not broken off far behind!)
      if (this.phase === 'running' && Vector.magnitude(Vector.sub(b.position, center)) > 260) continue;
      power += b.partMeta.power;
      pitchSum += b.partMeta.pitch;
      count++;
    }
    return { power, count, pitch: count ? pitchSum / count : 1.0 };
  }

  rocketFuelRatio() {
    const rockets = this.partBodies.filter(b => b.partMeta?.kind === 'rocket');
    if (!rockets.length) return 0;
    const total = rockets.reduce((s, r) => s + r.fuel, 0);
    const max = rockets.reduce((s, r) => s + r.partMeta.fuel, 0);
    return max > 0 ? total / max : 0;
  }

  spawnBlock(blockId, x, y, angle = 0) {
    const meta = BLOCKS[blockId];
    if (!meta) return null;
    const opts = {
      density: meta.density, friction: meta.friction, frictionStatic: meta.friction * 1.35,
      restitution: meta.restitution, frictionAir: 0.005, angle, label: 'cargo_' + blockId,
    };
    let body;
    if (meta.shape === 'circle') body = Bodies.circle(x, y, meta.r, opts);
    else if (meta.shape === 'poly') {
      body = Bodies.polygon(x, y, 3, meta.w * 0.56, opts);
      Body.setAngle(body, angle - Math.PI / 6);
    } else body = Bodies.rectangle(x, y, meta.w, meta.h, { ...opts, chamfer: { radius: 4 } });
    body.cargoMeta = meta;
    body.splatted = false;
    body.bonked = false;
    this.cargoBodies.push(body);
    World.add(this.world, body);
    this.events.push({ type: 'blockPlace', blockId, x, y });
    return body;
  }

  undoLastBlock() {
    if (this.phase !== 'building' || !this.cargoBodies.length) return false;
    World.remove(this.world, this.cargoBodies.pop());
    return true;
  }

  depart() {
    if (this.phase !== 'building' || !this.partBodies.length) return false;
    const center = this.vehicleCenter();
    this.savedCargo = this.cargoBodies.map(b => ({
      blockId: b.cargoMeta.id,
      dx: b.position.x - center.x,
      dy: b.position.y - center.y,
      angle: b.angle,
    }));
    // Release vehicle from build static lock into FULL live rigid-body simulation!
    for (const b of this.partBodies) Body.setStatic(b, false);
    for (const w of this.wheelEntries) Body.setStatic(w.wheel, false);
    this.phase = 'running';
    this.events.push({ type: 'depart', parts: this.partBodies.length, cargo: this.cargoBodies.length });
    return true;
  }

  get grounded() {
    return this.wheelGroundContacts.size > 0;
  }

  aboardBlocks() {
    const center = this.vehicleCenter();
    return this.cargoBodies.filter(b =>
      !b.splatted &&
      Math.abs(b.position.x - center.x) < 230 &&
      b.position.y < center.y + 95 &&
      b.position.y > center.y - 420
    );
  }

  computeScore() {
    const center = this.vehicleCenter();
    let pts = 0;
    for (const b of this.aboardBlocks()) {
      const hBonus = Math.max(1, Math.min(3, Math.floor((center.y - b.position.y) / 48) + 1));
      pts += b.cargoMeta.score * hBonus;
    }
    return pts + this.cratesSmashed * 8 + this.flips * 20;
  }

  triggerJump() {
    if (this.phase !== 'running' || this.jumpCooldown > 0 || this.coyoteTime > 0.14) return false;
    this.jumpCooldown = 0.48;
    this.coyoteTime = 1;
    const vy = -8.6;
    for (const b of this.partBodies) Body.setVelocity(b, { x: b.velocity.x, y: Math.min(b.velocity.y, vy) });
    for (const w of this.wheelEntries) if (!w.detached) Body.setVelocity(w.wheel, { x: w.wheel.velocity.x, y: Math.min(w.wheel.velocity.y, vy * 0.9) });
    for (const c of this.aboardBlocks()) Body.setVelocity(c, { x: c.velocity.x, y: Math.min(c.velocity.y, vy * 0.85) });
    this.events.push({ type: 'jump' });
    return true;
  }

  triggerCrash() {
    if (this.phase !== 'running') return;
    this.phase = 'crashed';
    this.wreckTime = 0;
    for (const w of this.wheelEntries) {
      if (w.detached) continue;
      w.detached = true;
      for (const c of w.constraints) World.remove(this.world, c);
      w.constraints.length = 0;
      Body.setVelocity(w.wheel, { x: Math.max(6, w.wheel.velocity.x * 1.35), y: -6.2 });
    }
    const center = this.vehicleCenter();
    this.events.push({ type: 'crash', x: center.x, y: center.y });
  }

  step(dt = 1 / 60, controls = {}) {
    const fixedDt = Math.min(dt, 1 / 30);
    this.time += fixedDt;
    if (this.jumpCooldown > 0) this.jumpCooldown = Math.max(0, this.jumpCooldown - fixedDt);

    const drive = controls.drive || 0;
    const rocketOn = Boolean(controls.rocket);
    if (controls.jump) this.triggerJump();
    this.rocketFiring = false;

    if (this.phase === 'running') {
      this.runTime += fixedDt;
      const onGround = this.grounded;
      this.coyoteTime = onGround ? 0 : this.coyoteTime + fixedDt;
      const eng = this.engineStats();

      // 1) REAL ENGINE-TO-WHEEL TORQUE!
      if (drive !== 0 && eng.power > 0) {
        const powerScale = Math.min(1.55, 0.65 + eng.power * 0.34);
        const gain = Math.min(0.28, 0.12 + eng.power * 0.05);
        for (const w of this.wheelEntries) {
          if (w.detached) continue;
          const targetOmega = drive * w.part.maxOmega * powerScale;
          const next = w.wheel.angularVelocity + (targetOmega - w.wheel.angularVelocity) * gain;
          Body.setAngularVelocity(w.wheel, next);
        }
        if (!onGround) {
          for (const b of this.partBodies) {
            const nextAv = Math.max(-0.14, Math.min(0.14, b.angularVelocity - drive * 0.0075));
            Body.setAngularVelocity(b, nextAv);
          }
        }
      } else if (drive !== 0 && eng.power === 0 && Math.floor(this.runTime * 2) !== Math.floor((this.runTime - fixedDt) * 2)) {
        const center = this.vehicleCenter();
        this.events.push({ type: 'noEngine', x: center.x, y: center.y - 50 });
      }

      // 2) REAL GAS ROCKET THRUSTERS (Shift key)!
      if (rocketOn) {
        for (const b of this.partBodies) {
          if (b.partMeta?.kind !== 'rocket' || b.fuel <= 0) continue;
          b.fuel = Math.max(0, b.fuel - fixedDt);
          this.rocketFiring = true;
          const fx = Math.cos(b.angle) * b.partMeta.thrust;
          const fy = Math.sin(b.angle) * b.partMeta.thrust;
          Body.applyForce(b, b.position, { x: fx, y: fy });
        }
      }

      // 3) BREAKABLE STRUCTURAL WELDS!
      for (const wl of this.weldLinks) {
        if (wl.broken) continue;
        const dist = Vector.magnitude(Vector.sub(wl.a.position, wl.b.position));
        const stretch = Math.abs(dist - GRID.cell);
        if (stretch > wl.strength * 0.55) {
          wl.broken = true;
          this.weldsBroken++;
          for (const c of wl.constraints) World.remove(this.world, c);
          wl.constraints.length = 0;
          this.events.push({
            type: 'weldSnap',
            x: (wl.a.position.x + wl.b.position.x) * 0.5,
            y: (wl.a.position.y + wl.b.position.y) * 0.5,
          });
        }
      }

      // 4) 360° flip & fling tracking
      const center = this.vehicleCenter();
      if (!onGround && this.partBodies.length) {
        this.airRotation += this.partBodies[0].angularVelocity;
      } else {
        if (this.lastAirborne && Math.abs(this.airRotation) >= 5.2) {
          const gained = Math.floor(Math.abs(this.airRotation) / 5.2);
          this.flips += gained;
          this.events.push({ type: 'flip360', count: gained, x: center.x, y: center.y - 60 });
        }
        this.airRotation = 0;
      }
      this.lastAirborne = !onGround;

      for (const b of this.cargoBodies) {
        const distM = Math.round(Math.abs(b.position.x - center.x) / 14);
        if (distM > this.maxFlingMeters && b.position.y > center.y - 40) this.maxFlingMeters = distM;
      }

      // 5) Finish check: any surviving vehicle part crosses finishX!
      const leadPartX = Math.max(...this.partBodies.map(b => b.position.x), -Infinity);
      if (leadPartX >= this.track.finishX) {
        this.phase = 'arrived';
        this.score = this.computeScore();
        this.events.push({ type: 'arrived', score: this.score, aboard: this.aboardBlocks().length });
      }

      // 6) Pit fall check (note: upside-down with roof wheels is ALLOWED so roof-wheel rigs work!)
      const allInPit = this.partBodies.every(b => b.position.y > GROUND_BASE_Y + 260);
      if (allInPit) this.triggerCrash();
    } else if (this.phase === 'crashed') {
      this.wreckTime += fixedDt;
      if (this.wreckTime <= 2.8) {
        const crossed = this.cargoBodies.filter(b => b.position.x >= this.track.finishX && b.position.y < GROUND_BASE_Y + 120);
        if (crossed.length > 0) {
          this.phase = 'arrived';
          this.flyingFinish = true;
          this.score = crossed.reduce((s, b) => s + b.cargoMeta.score * 2, 25);
          this.events.push({ type: 'flyingFinish', count: crossed.length, score: this.score });
        }
      }
    } else if (this.phase === 'arrived') {
      for (const w of this.wheelEntries) Body.setAngularVelocity(w.wheel, w.wheel.angularVelocity * 0.90);
    }

    Engine.update(this.engine, fixedDt * 1000);
  }

  drainEvents() {
    const out = this.events.slice();
    this.events.length = 0;
    return out;
  }
}
