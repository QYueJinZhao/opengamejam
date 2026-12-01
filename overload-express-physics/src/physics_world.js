import Matter from 'matter-js';
import { GRID, PARTS, PRESETS, TETRO_CELL, BLOCKS, TRACKS } from './config.js';

const { Engine, World, Bodies, Body, Constraint, Events, Vector } = Matter;

export const GROUND_BASE_Y = 470;

export class PhysicsWorld {
  constructor(trackIndex = 0, presetIndex = 0) {
    this.trackIndex = trackIndex;
    this.presetIndex = presetIndex;
    this.blueprint = new Map();
    this.savedCargo = [];
    this.savedQueueState = null;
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
    if (!restoreCargo) {
      this.savedCargo = [];
      this.savedQueueState = null;
    }
    this.trackIndex = ((trackIndex % TRACKS.length) + TRACKS.length) % TRACKS.length;
    this.track = TRACKS[this.trackIndex];
    this.phase = 'building';
    this.time = 0;
    this.runTime = 0;
    this.wreckTime = 0;
    this.flyingFinish = false;
    this.flips = 0;
    this.airRotation = 0;
    this.lastAirborne = false;
    this.springCharge = 0;      // 0..1 real spring compression charge
    this.springRebound = 0;     // rebound timer after release
    this.maxFlingMeters = 0;
    this.cratesSmashed = 0;
    this.weldsBroken = 0;
    this.rocketFiring = false;
    this.score = 0;
    this.queue = [...(this.track.queue || ['L', 'T', 'I', 'O', 'Z', 'J'])];
    this.queueIndex = 0;
    this.holdBlock = null;
    this.maxTethers = this.track.maxTethers ?? 2;
    this.tethersUsed = 0;
    this.loadedAtDepart = 0;
    this.deliveredCount = 0;
    this.stars = 0;
    this.events.length = 0;

    this.engine = Engine.create({
      gravity: { x: 0, y: 1.32, scale: 0.001 },
      positionIterations: 12,
      velocityIterations: 10,
      constraintIterations: 6,
    });
    this.world = this.engine.world;
    this.terrainBodies = [];
    this.seesawBodies = [];
    this.ropeBridgePlanks = [];
    this.bridgeBodies = [];
    this.crateBodies = [];
    this.cargoBodies = [];
    this.partBodies = [];
    this.wheelEntries = [];
    this.weldLinks = [];
    this.tethers = [];
    this.wheelGroundContacts = new Set();

    this._buildTerrain();
    this._buildVehicleFromBlueprint();
    this._bindCollisions();

    if (restoreCargo && this.savedCargo.length) {
      const center = this.vehicleCenter();
      for (const item of this.savedCargo) {
        this.spawnBlock(item.blockId, center.x + item.dx, center.y + item.dy, item.angle);
      }
      this.queueIndex = Math.min(this.queue.length, this.savedCargo.length);
    }
    if (restoreCargo && this.savedQueueState) {
      this.queue = [...this.savedQueueState.queue];
      this.queueIndex = this.savedQueueState.queueIndex;
      this.holdBlock = this.savedQueueState.holdBlock;
    }
  }

  _rebuildVehicleOnly() {
    for (const b of this.partBodies) World.remove(this.world, b);
    for (const w of this.wheelEntries) {
      World.remove(this.world, w.wheel);
      for (const c of w.constraints) World.remove(this.world, c);
    }
    for (const wl of this.weldLinks) {
      for (const c of wl.constraints) World.remove(this.world, c);
    }
    this.partBodies.length = 0;
    this.wheelEntries.length = 0;
    this.weldLinks.length = 0;
    this.tethers.length = 0;
    this.tethersUsed = 0;
    this.wheelGroundContacts.clear();
    this._buildVehicleFromBlueprint();
  }

  groundY(x) {
    return GROUND_BASE_Y + this.track.profile(x);
  }

  inGap(x) {
    return (this.track.gaps || []).some(g => x > g.from && x < g.to);
  }

  onIce(x) {
    return (this.track.iceZones || []).some(z => x >= z.from && x <= z.to);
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
      const ice = this.onIce(midX);
      const slab = Bodies.rectangle(cx, cy, len, slabH, {
        isStatic: true, angle,
        restitution: 0.05,
        label: ice ? 'terrain_ice' : 'terrain',
      });
      // Matter.js Body.setStatic() resets friction to 1, so set surface friction after creation
      slab.friction = ice ? 0.05 : 0.96;
      slab.frictionStatic = ice ? 0.06 : 1.3;
      this.terrainBodies.push(slab);
    }
    World.add(this.world, this.terrainBodies);

    // Real hinged seesaw bridges!
    for (const s of (this.track.seesaws || [])) {
      const gy = this.groundY(s.x);
      const plank = Bodies.rectangle(s.x, gy + 4, s.len, 18, {
        density: 0.0038, friction: 0.92, frictionStatic: 1.3, frictionAir: 0.015,
        restitution: 0.05, label: 'terrain',
      });
      const pivot = Constraint.create({
        pointA: { x: s.x, y: gy + 4 }, bodyB: plank, stiffness: 1, length: 0,
      });
      plank.pivotPos = { x: s.x, y: gy + 4, len: s.len };
      this.seesawBodies.push(plank);
      World.add(this.world, [plank, pivot]);
    }

    // Real multi-plank hinged rope suspension bridges!
    for (const rb of (this.track.ropeBridges || [])) {
      const n = rb.planks || 9;
      const span = rb.to - rb.from;
      const pw = span / n;
      const gyL = this.groundY(rb.from);
      const gyR = this.groundY(rb.to);
      const planks = [];
      const links = [];
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const px = rb.from + t * span;
        const py = gyL + (gyR - gyL) * t + 6;
        const plank = Bodies.rectangle(px, py, pw - 2, 14, {
          density: 0.0028, friction: 0.95, frictionStatic: 1.3, frictionAir: 0.015,
          restitution: 0.04, label: 'terrain',
        });
        plank.plankW = pw - 2;
        planks.push(plank);
        if (i === 0) {
          links.push(Constraint.create({
            pointA: { x: rb.from, y: gyL + 6 }, bodyB: plank, pointB: { x: -pw * 0.48, y: 0 },
            stiffness: 0.95, damping: 0.2, length: 0,
          }));
        } else {
          links.push(Constraint.create({
            bodyA: planks[i - 1], pointA: { x: pw * 0.48, y: 0 },
            bodyB: plank, pointB: { x: -pw * 0.48, y: 0 },
            stiffness: 0.92, damping: 0.22, length: 2,
          }));
        }
        if (i === n - 1) {
          links.push(Constraint.create({
            bodyA: plank, pointA: { x: pw * 0.48, y: 0 }, pointB: { x: rb.to, y: gyR + 6 },
            stiffness: 0.95, damping: 0.2, length: 0,
          }));
        }
      }
      this.ropeBridgePlanks.push(...planks);
      World.add(this.world, [...planks, ...links]);
    }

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

    const connectPair = (a, b, horizontal) => {
      const isHinge = a.partMeta.kind === 'hinge' || b.partMeta.kind === 'hinge';
      const strength = Math.min(a.partMeta.weldStrength, b.partMeta.weldStrength);
      if (isHinge) {
        // TRUE ARTICULATED HINGE: single center pin lets vehicle bend like a trailer!
        const pin = Constraint.create({
          bodyA: a, bodyB: b, stiffness: 0.96, damping: 0.14, length: GRID.cell,
        });
        this.weldLinks.push({ a, b, constraints: [pin], strength, isHinge: true, stress: 0, broken: false });
        return;
      }
      const off = GRID.cell * 0.36;
      const dx = horizontal ? GRID.cell : 0;
      const dy = horizontal ? 0 : GRID.cell;
      const p1A = horizontal ? { x: dx * 0.5, y: -off } : { x: -off, y: dy * 0.5 };
      const p1B = horizontal ? { x: -dx * 0.5, y: -off } : { x: -off, y: -dy * 0.5 };
      const p2A = horizontal ? { x: dx * 0.5, y: off } : { x: off, y: dy * 0.5 };
      const p2B = horizontal ? { x: -dx * 0.5, y: off } : { x: off, y: -dy * 0.5 };
      const c1 = Constraint.create({ bodyA: a, pointA: p1A, bodyB: b, pointB: p1B, stiffness: 0.92, damping: 0.25, length: 0 });
      const c2 = Constraint.create({ bodyA: a, pointA: p2A, bodyB: b, pointB: p2B, stiffness: 0.92, damping: 0.25, length: 0 });
      const c3 = Constraint.create({ bodyA: a, bodyB: b, stiffness: 0.85, damping: 0.22, length: GRID.cell });
      this.weldLinks.push({ a, b, constraints: [c1, c2, c3], strength, isHinge: false, stress: 0, broken: false });
    };

    for (const [key, body] of cellBodyMap.entries()) {
      const { c, r } = body.gridPos;
      const right = cellBodyMap.get(`${c + 1},${r}`);
      if (right) connectPair(body, right, true);
      const down = cellBodyMap.get(`${c},${r + 1}`);
      if (down) connectPair(body, down, false);
    }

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

      const parent = cellBodyMap.get(`${c},${r - 1}`)
        || cellBodyMap.get(`${c},${r + 1}`)
        || cellBodyMap.get(`${c - 1},${r}`)
        || cellBodyMap.get(`${c + 1},${r}`)
        || this.partBodies[0];

      const constraints = [];
      let restLen = 28;
      if (parent) {
        const dx = pos.x - parent.position.x;
        const dy = (pos.y + 4) - parent.position.y;
        restLen = Math.max(18, Math.hypot(dx, dy));
        const spring = Constraint.create({
          bodyA: parent, pointA: { x: 0, y: 0 }, bodyB: wheel,
          stiffness: part.stiffness, damping: part.damping, length: restLen,
        });
        const strutL = Constraint.create({
          bodyA: parent, pointA: { x: -18, y: 0 }, bodyB: wheel,
          stiffness: 0.22, damping: 0.25, length: Math.hypot(dx + 18, dy),
        });
        const strutR = Constraint.create({
          bodyA: parent, pointA: { x: 18, y: 0 }, bodyB: wheel,
          stiffness: 0.22, damping: 0.25, length: Math.hypot(dx - 18, dy),
        });
        constraints.push(spring, strutL, strutR);
      }
      this.wheelEntries.push({
        wheel, parent, constraints, part, c, r, restLen,
        stress: 0, driveShare: 0, detached: false,
      });
    }

    for (const b of this.partBodies) Body.setStatic(b, true);
    for (const w of this.wheelEntries) Body.setStatic(w.wheel, true);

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
        const a = pair.bodyA.parent || pair.bodyA;
        const b = pair.bodyB.parent || pair.bodyB;
        const relSpd = Vector.magnitude(Vector.sub(a.velocity, b.velocity));
        const isGround = (lbl) => lbl === 'terrain' || lbl === 'terrain_ice';
        for (const w of this.wheelEntries) {
          if ((a === w.wheel || b === w.wheel) && (isGround(a.label) || isGround(b.label))) {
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
        const a = pair.bodyA.parent || pair.bodyA;
        const b = pair.bodyB.parent || pair.bodyB;
        const isGround = (lbl) => lbl === 'terrain' || lbl === 'terrain_ice';
        for (const w of this.wheelEntries) {
          if ((a === w.wheel || b === w.wheel) && (isGround(a.label) || isGround(b.label))) {
            this.wheelGroundContacts.delete(w.wheel.label);
          }
        }
      }
    });
  }

  /** Real mass-weighted Center of Mass across vehicle + cargo blocks! */
  computeCoM() {
    let mx = 0, my = 0, total = 0;
    for (const b of this.partBodies) {
      const m = b.partMeta.density * GRID.cell * GRID.cell;
      mx += b.position.x * m; my += b.position.y * m; total += m;
    }
    for (const c of this.cargoBodies) {
      if (c.splatted) continue;
      mx += c.position.x * c.mass; my += c.position.y * c.mass; total += c.mass;
    }
    if (!total) return { x: GRID.originX, y: GROUND_BASE_Y - 120, totalMass: 0 };
    return { x: mx / total, y: my / total, totalMass: total };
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
    const activeEngines = [];
    for (const b of this.partBodies) {
      if (b.partMeta?.kind !== 'engine') continue;
      if (this.phase === 'running' && Vector.magnitude(Vector.sub(b.position, center)) > 280) continue;
      power += b.partMeta.power;
      pitchSum += b.partMeta.pitch;
      activeEngines.push(b);
      count++;
    }
    return { power, count, pitch: count ? pitchSum / count : 1.0, activeEngines };
  }

  rocketFuelRatio() {
    const rockets = this.partBodies.filter(b => b.partMeta?.kind === 'rocket');
    if (!rockets.length) return 0;
    const total = rockets.reduce((s, r) => s + r.fuel, 0);
    const max = rockets.reduce((s, r) => s + r.partMeta.fuel, 0);
    return max > 0 ? total / max : 0;
  }

  currentBlockId() {
    return this.queue[this.queueIndex] || null;
  }

  nextBlockIds(count = 2) {
    return this.queue.slice(this.queueIndex + 1, this.queueIndex + 1 + count);
  }

  tethersLeft() {
    return Math.max(0, this.maxTethers - this.tethersUsed);
  }

  clearCargo() {
    if (this.phase !== 'building') return;
    for (const b of this.cargoBodies) World.remove(this.world, b);
    this.cargoBodies.length = 0;
    this.tethers.length = 0;
    this.savedCargo = [];
    this.savedQueueState = null;
    this.queue = [...(this.track.queue || ['L', 'T', 'I', 'O', 'Z', 'J'])];
    this.queueIndex = 0;
    this.holdBlock = null;
    this.tethersUsed = 0;
  }

  /** Classic Tetris Hold: stash current piece or swap with held piece to reorder! */
  holdCurrentBlock() {
    if (this.phase !== 'building') return false;
    if (this.queueIndex < this.queue.length) {
      if (!this.holdBlock) {
        this.holdBlock = this.queue[this.queueIndex];
        this.queueIndex++;
      } else {
        const tmp = this.queue[this.queueIndex];
        this.queue[this.queueIndex] = this.holdBlock;
        this.holdBlock = tmp;
      }
      return true;
    }
    if (this.holdBlock) {
      this.queue.push(this.holdBlock);
      this.holdBlock = null;
      return true;
    }
    return false;
  }

  /** Tension-only elastic tether tying a cargo block to the nearest vehicle frame part (limited per track)! */
  tieCargoToNearestFrame(cargoBody) {
    if (!cargoBody || !this.partBodies.length || this.tethersUsed >= this.maxTethers) return null;
    if (this.tethers.some(t => !t.broken && t.a === cargoBody)) return null;
    let best = null, bestD = Infinity;
    for (const p of this.partBodies) {
      const d = Vector.magnitude(Vector.sub(cargoBody.position, p.position));
      if (d < bestD) { bestD = d; best = p; }
    }
    if (!best || bestD > 220) return null;
    const tether = { a: cargoBody, b: best, restLen: Math.max(24, bestD * 1.02), k: 0.00032, stress: 0, broken: false };
    this.tethers.push(tether);
    this.tethersUsed++;
    this.events.push({ type: 'tetherAdd', x: cargoBody.position.x, y: cargoBody.position.y });
    return tether;
  }

  tieTopUntiedCargo() {
    if (this.tethersUsed >= this.maxTethers) return null;
    const untied = this.cargoBodies.filter(b => !this.tethers.some(t => !t.broken && t.a === b));
    if (!untied.length) return null;
    untied.sort((a, b) => a.position.y - b.position.y); // highest (smallest y) first!
    return this.tieCargoToNearestFrame(untied[0]);
  }

  /** Build a real concave Matter.js Compound Body from 4 unit squares for a classic Tetromino! */
  spawnBlock(blockId, x, y, angle = 0) {
    const meta = BLOCKS[blockId];
    if (!meta) return null;
    const parts = meta.cells.map(([cx, cy]) =>
      Bodies.rectangle(x + cx * TETRO_CELL, y + cy * TETRO_CELL, TETRO_CELL - 0.6, TETRO_CELL - 0.6, {
        density: meta.density,
        friction: meta.friction,
        frictionStatic: meta.friction * 1.35,
        restitution: meta.restitution,
      })
    );
    const body = Body.create({
      parts,
      friction: meta.friction,
      frictionStatic: meta.friction * 1.35,
      restitution: meta.restitution,
      frictionAir: 0.005,
      label: 'cargo_' + blockId,
    });
    Body.setPosition(body, { x, y });
    Body.setAngle(body, angle);
    body.cargoMeta = meta;
    body.bonked = false;
    this.cargoBodies.push(body);
    World.add(this.world, body);
    this.events.push({ type: 'blockPlace', blockId, x, y });
    return body;
  }

  dropCurrentBlock(x, y, angle = 0) {
    if (this.phase !== 'building') return null;
    const id = this.currentBlockId();
    if (!id) return null;
    const body = this.spawnBlock(id, x, y, angle);
    if (body) this.queueIndex++;
    return body;
  }

  depart() {
    if (this.phase !== 'building' || !this.partBodies.length) return false;
    const center = this.vehicleCenter();
    this.loadedAtDepart = this.cargoBodies.length;
    this.savedQueueState = { queue: [...this.queue], queueIndex: this.queueIndex, holdBlock: this.holdBlock };
    this.savedCargo = this.cargoBodies.map(b => ({
      blockId: b.cargoMeta.id,
      dx: b.position.x - center.x,
      dy: b.position.y - center.y,
      angle: b.angle,
    }));
    for (const b of this.partBodies) Body.setStatic(b, false);
    for (const w of this.wheelEntries) Body.setStatic(w.wheel, false);
    this.phase = 'running';
    this.events.push({ type: 'depart', parts: this.partBodies.length, cargo: this.cargoBodies.length });
    return true;
  }

  computeStars(delivered) {
    const quota = this.track.minQuota || 3;
    if (delivered < quota) return 0;
    if (delivered > quota) return 3;
    if (this.loadedAtDepart > 0 && delivered >= this.loadedAtDepart) return 2;
    return 1;
  }

  get grounded() {
    return this.wheelGroundContacts.size > 0;
  }

  aboardBlocks() {
    const center = this.vehicleCenter();
    return this.cargoBodies.filter(b =>
      !b.splatted &&
      Math.abs(b.position.x - center.x) < 240 &&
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

    const drive = controls.drive || 0;
    const rocketOn = Boolean(controls.rocket);
    const chargeHeld = Boolean(controls.charge); // Space / S compresses real springs!
    this.rocketFiring = false;

    if (this.phase === 'running') {
      this.runTime += fixedDt;
      const onGround = this.grounded;
      const eng = this.engineStats();

      // 1) TRUE SPRING-COMPRESSION CHARGE & REBOUND JUMP (pure spring potential energy!)
      if (chargeHeld && onGround) {
        this.springCharge = Math.min(1, this.springCharge + fixedDt * 3.8);
        this.springRebound = 0;
      } else {
        if (this.springCharge > 0.18 && onGround) {
          this.springRebound = 0.14;
          this.events.push({ type: 'springPop', power: this.springCharge });
        }
        this.springCharge = Math.max(0, this.springCharge - fixedDt * 7);
        if (this.springRebound > 0) this.springRebound = Math.max(0, this.springRebound - fixedDt);
      }

      for (const w of this.wheelEntries) {
        if (w.detached || !w.constraints[0]) continue;
        const targetLen = this.springRebound > 0
          ? w.restLen * 1.32
          : w.restLen * (1 - this.springCharge * 0.48);
        w.constraints[0].length = targetLen;
        if (w.parent) {
          const curDist = Vector.magnitude(Vector.sub(w.wheel.position, w.parent.position));
          w.stress = Math.min(1, Math.abs(curDist - w.restLen) / (w.restLen * 0.55));
        }
      }

      // 2) FWD / RWD / AWD ENGINE-PROXIMITY TORQUE ALLOCATION!
      if (drive !== 0 && eng.power > 0) {
        for (const w of this.wheelEntries) {
          if (w.detached) continue;
          let share = 0;
          for (const e of eng.activeEngines) {
            const d = Vector.magnitude(Vector.sub(w.wheel.position, e.position));
            share += e.partMeta.power / (1 + (d / 115) ** 2);
          }
          w.driveShare = Math.min(1.6, 0.35 + share * 0.65);
          const targetOmega = drive * w.part.maxOmega * w.driveShare;
          const gain = Math.min(0.28, 0.10 + share * 0.08);
          Body.setAngularVelocity(w.wheel, w.wheel.angularVelocity + (targetOmega - w.wheel.angularVelocity) * gain);
        }
        if (!onGround) {
          for (const b of this.partBodies) {
            Body.setAngularVelocity(b, Math.max(-0.14, Math.min(0.14, b.angularVelocity - drive * 0.0075)));
          }
        }
      } else if (drive !== 0 && eng.power === 0 && Math.floor(this.runTime * 2) !== Math.floor((this.runTime - fixedDt) * 2)) {
        const center = this.vehicleCenter();
        this.events.push({ type: 'noEngine', x: center.x, y: center.y - 50 });
      }

      // 3) REAL GAS ROCKET THRUSTERS
      if (rocketOn) {
        for (const b of this.partBodies) {
          if (b.partMeta?.kind !== 'rocket' || b.fuel <= 0) continue;
          b.fuel = Math.max(0, b.fuel - fixedDt);
          this.rocketFiring = true;
          Body.applyForce(b, b.position, {
            x: Math.cos(b.angle) * b.partMeta.thrust,
            y: Math.sin(b.angle) * b.partMeta.thrust,
          });
        }
      }

      // 4) REAL STRESS COMPUTATION & BREAKABLE WELDS
      for (const wl of this.weldLinks) {
        if (wl.broken) continue;
        const dist = Vector.magnitude(Vector.sub(wl.a.position, wl.b.position));
        const stretch = Math.abs(dist - GRID.cell);
        const limit = wl.strength * 0.55;
        wl.stress = Math.min(1, stretch / limit);
        if (stretch > limit) {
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

      // 5) TRUE TENSION-ONLY ELASTIC TETHERS (Hooke's law: pulls when taut, zero force when slack!)
      for (const t of this.tethers) {
        if (t.broken) continue;
        const delta = Vector.sub(t.b.position, t.a.position);
        const dist = Vector.magnitude(delta);
        if (dist <= t.restLen) {
          t.stress = 0;
          continue;
        }
        const over = dist - t.restLen;
        const maxOver = t.restLen * 1.15;
        t.stress = Math.min(1, over / maxOver);
        if (over > maxOver) {
          t.broken = true;
          this.events.push({ type: 'tetherSnap', x: (t.a.position.x + t.b.position.x) * 0.5, y: (t.a.position.y + t.b.position.y) * 0.5 });
          continue;
        }
        const dir = Vector.mult(delta, 1 / (dist || 1));
        const force = Vector.mult(dir, over * t.k);
        Body.applyForce(t.a, t.a.position, force);
        Body.applyForce(t.b, t.b.position, Vector.neg(force));
      }

      // 6) 360° flip & fling tracking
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

      const leadPartX = Math.max(...this.partBodies.map(b => b.position.x), -Infinity);
      if (leadPartX >= this.track.finishX) {
        this.phase = 'arrived';
        this.deliveredCount = this.aboardBlocks().length;
        this.stars = this.computeStars(this.deliveredCount);
        this.score = this.computeScore();
        this.events.push({ type: 'arrived', score: this.score, aboard: this.deliveredCount, stars: this.stars });
      }

      if (this.partBodies.every(b => b.position.y > GROUND_BASE_Y + 260)) this.triggerCrash();
    } else if (this.phase === 'crashed') {
      this.wreckTime += fixedDt;
      if (this.wreckTime <= 2.8) {
        const crossed = this.cargoBodies.filter(b => b.position.x >= this.track.finishX && b.position.y < GROUND_BASE_Y + 120);
        if (crossed.length > 0) {
          this.phase = 'arrived';
          this.flyingFinish = true;
          this.deliveredCount = crossed.length;
          this.stars = this.computeStars(this.deliveredCount);
          this.score = crossed.reduce((s, b) => s + b.cargoMeta.score * 2, 25);
          this.events.push({ type: 'flyingFinish', count: crossed.length, score: this.score, stars: this.stars });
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
