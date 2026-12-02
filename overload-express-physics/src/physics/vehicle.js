import Matter from 'matter-js';
const { Body, Constraint, World, Vector } = Matter;
export class VehicleAssembly {
  constructor(world, blueprint, terrain, factory, config, events, adjustments, orientations) {
    this.world = world; this.blueprint = blueprint; this.terrain = terrain; this.factory = factory;
    this.grid = config.grid; this.parts = config.parts; this.tuning = config.vehicle; this.physics = config.physics; this.events = events;
    this.partBodies = []; this.wheelEntries = []; this.weldLinks = [];
    this.springCharge = 0; this.springRebound = 0; this.rocketFiring = false; this.weldsBroken = 0;
    this.adjustments = adjustments; this.orientations = orientations;
    this._build();
    this.applyTuning();
  }
  cellWorldPos(c, r) {
    const startX = this.grid.originX - ((this.grid.cols - 1) * this.grid.cell) * 0.5;
    const baseY = this.terrain.groundY(this.grid.originX) - this.tuning.gridClearance - (this.grid.rows - 1) * this.grid.cell;
    return { x: startX + c * this.grid.cell, y: baseY + r * this.grid.cell };
  }
  worldToCell(wx, wy) {
    const startX = this.grid.originX - ((this.grid.cols - 1) * this.grid.cell) * 0.5;
    const baseY = this.terrain.groundY(this.grid.originX) - this.tuning.gridClearance - (this.grid.rows - 1) * this.grid.cell;
    const c = Math.round((wx - startX) / this.grid.cell);
    const r = Math.round((wy - baseY) / this.grid.cell);
    if (c < 0 || c >= this.grid.cols || r < 0 || r >= this.grid.rows) return null;
    return { c, r };
  }
  _build() {
    const group = Body.nextGroup(true);
    const cellBodyMap = new Map();
    const wheelCells = [];

    for (const [key, partId] of this.blueprint.entries()) {
      const [c, r] = key.split(',').map(Number);
      const part = this.factory.resolvePart(partId);
      if (!part) continue;
      if (part.kind === 'wheel') {
        wheelCells.push({ c, r, part });
        continue;
      }
      const pos = this.cellWorldPos(c, r);
      const body = this.factory.createPart(partId, c, r, pos, group);
      body.mountAngle = this.orientations.get(key) || 0;
      cellBodyMap.set(key, body);
      this.partBodies.push(body);
    }

    const connectPair = (a, b, horizontal) => {
      this.weldLinks.push(this.factory.createJoint(a, b, horizontal));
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
      const wheel = this.factory.createWheel(part, pos, group, c, r);

      const parent = cellBodyMap.get(`${c},${r - 1}`)
        || cellBodyMap.get(`${c},${r + 1}`)
        || cellBodyMap.get(`${c - 1},${r}`)
        || cellBodyMap.get(`${c + 1},${r}`)
        || this.partBodies[0];

      const constraints = [];
      let restLen = this.tuning.wheel.freeRestLength;
      if (parent) {
        const dx = pos.x - parent.position.x;
        const dy = (pos.y + this.tuning.wheel.yOffset) - parent.position.y;
        restLen = Math.max(this.tuning.wheel.minRestLength, Math.hypot(dx, dy));
        const spring = Constraint.create({
          bodyA: parent, pointA: { x: 0, y: 0 }, bodyB: wheel,
          stiffness: part.stiffness, damping: part.damping, length: restLen,
        });
        const strutL = Constraint.create({
          bodyA: parent, pointA: { x: -this.tuning.wheel.strutOffset, y: 0 }, bodyB: wheel,
          stiffness: this.tuning.wheel.strutStiffness, damping: this.tuning.wheel.strutDamping, length: Math.hypot(dx + this.tuning.wheel.strutOffset, dy),
        });
        const strutR = Constraint.create({
          bodyA: parent, pointA: { x: this.tuning.wheel.strutOffset, y: 0 }, bodyB: wheel,
          stiffness: this.tuning.wheel.strutStiffness, damping: this.tuning.wheel.strutDamping, length: Math.hypot(dx - this.tuning.wheel.strutOffset, dy),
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
  center() {
    const list = this.partBodies.length ? this.partBodies : this.wheelEntries.map(w => w.wheel);
    if (!list.length) return { x: this.grid.originX, y: this.physics.groundBaseY - this.tuning.fallbackCenterOffsetY, vx: 0, vy: 0, angle: 0 };
    let x = 0, y = 0, vx = 0, vy = 0, s = 0, c = 0;
    for (const b of list) {
      x += b.position.x; y += b.position.y;
      vx += b.velocity.x; vy += b.velocity.y;
      s += Math.sin(b.angle); c += Math.cos(b.angle);
    }
    const n = list.length;
    return { x: x / n, y: y / n, vx: vx / n, vy: vy / n, angle: Math.atan2(s / n, c / n) };
  }
  applyTuning() {
    const materialField = (body, key, value) => {
      body[key] = value;
      if (body.isStatic && body._original && key in body._original) body._original[key] = value;
    };
    for (const body of this.partBodies) materialField(body, 'restitution', this.adjustments.effective('restitution', body.partMeta.restitution ?? this.tuning.body.restitution));
    for (const entry of this.wheelEntries) {
      materialField(entry.wheel, 'friction', entry.part.grip * this.adjustments.value('gripScale'));
      entry.wheel.frictionStatic = this.tuning.wheel.frictionStatic * this.adjustments.value('gripScale');
      materialField(entry.wheel, 'restitution', this.adjustments.effective('restitution', entry.part.restitution ?? this.tuning.wheel.restitution));
      if (entry.constraints[0]) {
        entry.constraints[0].stiffness = this.adjustments.effective('stiffness', entry.part.stiffness);
        entry.constraints[0].damping = this.adjustments.effective('damping', entry.part.damping);
      }
    }
  }
  tuningValues(key) {
    if (key === 'stiffness' || key === 'damping') return this.wheelEntries.filter(entry => entry.constraints[0]).map(entry => entry.constraints[0][key]);
    if (key === 'restitution') return [...this.partBodies, ...this.wheelEntries.map(entry => entry.wheel)].map(body => body.restitution);
    return [];
  }
  driveParameters(entry, engines) {
    let share = 0;
    for (const engine of engines) {
      const distance = Vector.magnitude(Vector.sub(entry.wheel.position, engine.position));
      share += engine.partMeta.power * this.adjustments.value('enginePower') / (1 + (distance / this.tuning.drive.distanceFalloff) ** 2);
    }
    return {
      share: Math.min(this.tuning.drive.maxShare, this.tuning.drive.idleShare + share * this.tuning.drive.powerShare),
      gain: Math.min(this.tuning.drive.maxGain, this.tuning.drive.baseGain + share * this.tuning.drive.powerGain),
    };
  }
  metrics(cargo = []) {
    const bodies = [...this.partBodies, ...this.wheelEntries.map(entry => entry.wheel), ...cargo];
    let mass = 0, x = 0, y = 0;
    for (const body of bodies) {
      const value = body.isStatic ? body._original?.mass : body.mass;
      if (!Number.isFinite(value) || value <= 0) continue;
      mass += value; x += body.position.x * value; y += body.position.y * value;
    }
    const engines = this.engineStats().activeEngines;
    let thrustX = 0, thrustY = 0;
    const baseMs = this.physics.millisecondsPerSecond / this.physics.baseFps;
    if (engines.length && this.engineStats().power > 0) for (const entry of this.wheelEntries) {
      if (entry.detached || !entry.parent) continue;
      const motor = this.driveParameters(entry, engines);
      const inertia = entry.wheel.isStatic ? entry.wheel._original?.inertia : entry.wheel.inertia;
      thrustX += inertia * entry.part.maxOmega * motor.share * motor.gain / (baseMs ** 2 * entry.part.wheelR);
    }
    for (const body of this.partBodies) if (body.partMeta.kind === 'rocket' && body.fuel > 0) {
      const force = body.partMeta.thrust * this.adjustments.value('rocketThrust');
      thrustX += Math.cos(body.angle + body.mountAngle) * force;
      thrustY += Math.sin(body.angle + body.mountAngle) * force;
    }
    const weight = mass * Math.hypot(this.physics.engine.gravity.x, this.physics.engine.gravity.y) * this.physics.engine.gravity.scale;
    const fallback = this.center();
    return { mass, x: mass ? x / mass : fallback.x, y: mass ? y / mass : fallback.y,
      thrustWeightRatio: weight > 0 ? Math.hypot(thrustX, thrustY) / weight : 0 };
  }
  applyPassiveForces() {
    for (const body of this.partBodies) if (!body.isStatic && body.partMeta.kind === 'balloon') {
      Body.applyForce(body, body.position, { x: 0, y: -body.partMeta.lift });
    }
  }
  engineStats(phase = 'building') {
    let power = 0, count = 0, pitchSum = 0;
    const center = this.center();
    const activeEngines = [];
    for (const b of this.partBodies) {
      if (b.partMeta?.kind !== 'engine') continue;
      if (phase === 'running' && Vector.magnitude(Vector.sub(b.position, center)) > this.tuning.drive.engineRange) continue;
      power += b.partMeta.power * this.adjustments.value('enginePower');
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
  depart() {
    for (const body of this.partBodies) Body.setStatic(body, false);
    for (const entry of this.wheelEntries) Body.setStatic(entry.wheel, false);
  }
  update(fixedDt, controls, onGround, runTime) {
    const drive = controls.drive || 0, rocketOn = Boolean(controls.rocket), chargeHeld = Boolean(controls.charge);
    const eng = this.engineStats('running');
    // 1) TRUE SPRING-COMPRESSION CHARGE & REBOUND JUMP (pure spring potential energy!)
    if (chargeHeld && onGround) {
      this.springCharge = Math.min(1, this.springCharge + fixedDt * this.tuning.suspension.chargeRate);
      this.springRebound = 0;
    } else {
      if (this.springCharge > this.tuning.suspension.minRelease && onGround) {
        this.springRebound = this.tuning.suspension.reboundSeconds;
        this.events.emit({ type: 'springPop', power: this.springCharge });
      }
      this.springCharge = Math.max(0, this.springCharge - fixedDt * this.tuning.suspension.decayRate);
      if (this.springRebound > 0) this.springRebound = Math.max(0, this.springRebound - fixedDt);
    }

    for (const w of this.wheelEntries) {
      if (w.detached || !w.constraints[0]) continue;
      const targetLen = this.springRebound > 0
        ? w.restLen * this.tuning.suspension.reboundScale
        : w.restLen * (1 - this.springCharge * this.tuning.suspension.compression);
      w.constraints[0].length = targetLen;
      if (w.parent) {
        const curDist = Vector.magnitude(Vector.sub(w.wheel.position, w.parent.position));
        w.stress = Math.min(1, Math.abs(curDist - w.restLen) / (w.restLen * this.tuning.suspension.stressRatio));
      }
    }

    // 2) FWD / RWD / AWD ENGINE-PROXIMITY TORQUE ALLOCATION!
    if (drive !== 0 && eng.power > 0) {
      for (const w of this.wheelEntries) {
        if (w.detached) continue;
        const motor = this.driveParameters(w, eng.activeEngines);
        w.driveShare = motor.share;
        const targetOmega = drive * w.part.maxOmega * w.driveShare;
        const gain = motor.gain;
        Body.setAngularVelocity(w.wheel, w.wheel.angularVelocity + (targetOmega - w.wheel.angularVelocity) * gain);
      }
      if (!onGround) {
        for (const b of this.partBodies) {
          Body.setAngularVelocity(b, Math.max(-this.tuning.drive.maxAirSpeed, Math.min(this.tuning.drive.maxAirSpeed, b.angularVelocity - drive * this.tuning.drive.airStep)));
        }
      }
    } else if (drive !== 0 && eng.power === 0 && Math.floor(runTime * this.tuning.drive.noEngineHz) !== Math.floor((runTime - fixedDt) * this.tuning.drive.noEngineHz)) {
      const center = this.center();
      this.events.emit({ type: 'noEngine', x: center.x, y: center.y - this.tuning.drive.warningOffsetY });
    }

    // 3) REAL GAS ROCKET THRUSTERS
    if (rocketOn) {
      for (const b of this.partBodies) {
        if (b.partMeta?.kind !== 'rocket' || b.fuel <= 0) continue;
        const fraction = Math.min(1, b.fuel / fixedDt);
        b.fuel = Math.max(0, b.fuel - fixedDt);
        this.rocketFiring = true;
        Body.applyForce(b, b.position, {
          x: Math.cos(b.angle + b.mountAngle) * b.partMeta.thrust * this.adjustments.value('rocketThrust') * fraction,
          y: Math.sin(b.angle + b.mountAngle) * b.partMeta.thrust * this.adjustments.value('rocketThrust') * fraction,
        });
      }
    }

    // 4) REAL STRESS COMPUTATION & BREAKABLE WELDS
    for (const wl of this.weldLinks) {
      if (wl.broken) continue;
      const dist = Vector.magnitude(Vector.sub(wl.a.position, wl.b.position));
      const stretch = Math.abs(dist - this.grid.cell);
      const limit = wl.strength * this.tuning.joints.breakRatio;
      wl.stress = Math.min(1, stretch / limit);
      if (stretch > limit) {
        wl.broken = true;
        this.weldsBroken++;
        for (const c of wl.constraints) World.remove(this.world, c);
        wl.constraints.length = 0;
        this.events.emit({
          type: 'weldSnap',
          x: (wl.a.position.x + wl.b.position.x) * 0.5,
          y: (wl.a.position.y + wl.b.position.y) * 0.5,
        });
      }
    }
  }
  brakeAtArrival() {
    for (const entry of this.wheelEntries) Body.setAngularVelocity(entry.wheel, entry.wheel.angularVelocity * this.tuning.arrivalDamping);
  }
  detachWheels() {
    const tuning = this.tuning.crashWheel;
    for (const entry of this.wheelEntries) {
      if (entry.detached) continue;
      entry.detached = true;
      for (const constraint of entry.constraints) World.remove(this.world, constraint);
      entry.constraints.length = 0;
      Body.setVelocity(entry.wheel, { x: Math.max(tuning.minSpeedX, entry.wheel.velocity.x * tuning.speedScale), y: tuning.speedY });
    }
  }
  dispose() {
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
  }
}
