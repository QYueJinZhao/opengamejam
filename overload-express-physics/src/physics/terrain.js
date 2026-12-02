import Matter from 'matter-js';
const { Bodies, Constraint, World } = Matter;
export class Terrain {
  constructor(world, track, config) {
    this.world = world; this.track = track; this.tuning = config.terrain; this.physics = config.physics;
    this.terrainBodies = []; this.seesawBodies = []; this.ropeBridgePlanks = []; this.bridgeBodies = []; this.crateBodies = [];
    this._build();
  }
  groundY(x) {
    const height = this.track.profile(x);
    if (!Number.isFinite(height)) throw new RangeError('Track ' + this.track.id + ' profile must return finite heights at x=' + x);
    return this.physics.groundBaseY + height;
  }
  inGap(x) { return (this.track.gaps || []).some(g => x > g.from && x < g.to); }
  onIce(x) { return (this.track.iceZones || []).some(z => x >= z.from && x <= z.to); }
  _build() {
    const step = this.tuning.sampleStep;
    const minX = this.tuning.startX;
    const maxX = this.track.finishX + this.tuning.endPadding;
    for (let x = minX; x < maxX; x += step) {
      const midX = x + step * 0.5;
      if (this.inGap(midX)) continue;
      const y1 = this.groundY(x);
      const y2 = this.groundY(x + step);
      const dx = step, dy = y2 - y1;
      const len = Math.hypot(dx, dy) + this.tuning.slab.overlap;
      const angle = Math.atan2(dy, dx);
      const slabH = this.tuning.slab.height;
      const cx = (x + x + step) * 0.5 - Math.sin(angle) * (slabH * 0.5);
      const cy = (y1 + y2) * 0.5 + Math.cos(angle) * (slabH * 0.5);
      const ice = this.onIce(midX);
      const slab = Bodies.rectangle(cx, cy, len, slabH, {
        isStatic: true, angle,
        label: ice ? 'terrain_ice' : 'terrain',
      });
      // Matter resets static material properties during creation; preserve the old
      // effective restitution (0) and apply explicit surface tuning afterwards.
      slab.restitution = this.tuning.slab.restitution;
      slab.friction = ice ? this.tuning.ice.friction : this.tuning.slab.friction;
      slab.frictionStatic = ice ? this.tuning.ice.frictionStatic : this.tuning.slab.frictionStatic;
      this.terrainBodies.push(slab);
    }
    World.add(this.world, this.terrainBodies);

    // Real hinged seesaw bridges!
    for (const s of (this.track.seesaws || [])) {
      const gy = this.groundY(s.x);
      const plank = Bodies.rectangle(s.x, gy + this.tuning.seesaw.yOffset, s.len, this.tuning.seesaw.height, {
        density: this.tuning.seesaw.density, friction: this.tuning.seesaw.friction, frictionStatic: this.tuning.seesaw.frictionStatic, frictionAir: this.tuning.seesaw.frictionAir,
        restitution: this.tuning.seesaw.restitution, label: 'terrain',
      });
      const pivot = Constraint.create({
        pointA: { x: s.x, y: gy + this.tuning.seesaw.yOffset }, bodyB: plank, stiffness: this.tuning.seesaw.pivotStiffness, length: 0,
      });
      plank.pivotPos = { x: s.x, y: gy + this.tuning.seesaw.yOffset, len: s.len };
      this.seesawBodies.push(plank);
      World.add(this.world, [plank, pivot]);
    }

    // Real multi-plank hinged rope suspension bridges!
    for (const rb of (this.track.ropeBridges || [])) {
      const n = rb.planks || this.tuning.rope.defaultPlanks;
      const span = rb.to - rb.from;
      const pw = span / n;
      const gyL = this.groundY(rb.from);
      const gyR = this.groundY(rb.to);
      const planks = [];
      const links = [];
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const px = rb.from + t * span;
        const py = gyL + (gyR - gyL) * t + this.tuning.rope.yOffset;
        const plank = Bodies.rectangle(px, py, pw - this.tuning.rope.gap, this.tuning.rope.height, {
          density: this.tuning.rope.density, friction: this.tuning.rope.friction, frictionStatic: this.tuning.rope.frictionStatic, frictionAir: this.tuning.rope.frictionAir,
          restitution: this.tuning.rope.restitution, label: 'terrain',
        });
        plank.plankW = pw - this.tuning.rope.gap;
        planks.push(plank);
        if (i === 0) {
          links.push(Constraint.create({
            pointA: { x: rb.from, y: gyL + this.tuning.rope.yOffset }, bodyB: plank, pointB: { x: -pw * this.tuning.rope.anchorRatio, y: 0 },
            stiffness: this.tuning.rope.anchorStiffness, damping: this.tuning.rope.anchorDamping, length: 0,
          }));
        } else {
          links.push(Constraint.create({
            bodyA: planks[i - 1], pointA: { x: pw * this.tuning.rope.anchorRatio, y: 0 },
            bodyB: plank, pointB: { x: -pw * this.tuning.rope.anchorRatio, y: 0 },
            stiffness: this.tuning.rope.linkStiffness, damping: this.tuning.rope.linkDamping, length: this.tuning.rope.linkLength,
          }));
        }
        if (i === n - 1) {
          links.push(Constraint.create({
            bodyA: plank, pointA: { x: pw * this.tuning.rope.anchorRatio, y: 0 }, pointB: { x: rb.to, y: gyR + this.tuning.rope.yOffset },
            stiffness: this.tuning.rope.anchorStiffness, damping: this.tuning.rope.anchorDamping, length: 0,
          }));
        }
      }
      this.ropeBridgePlanks.push(...planks);
      World.add(this.world, [...planks, ...links]);
    }

    for (const b of (this.track.bridges || [])) {
      const gy = this.groundY(b.x);
      const beamH = this.tuning.bridge.height;
      const beam = Bodies.rectangle(b.x, gy - b.clearance - beamH * 0.5, b.w, beamH, {
        isStatic: true, friction: this.tuning.bridge.friction, restitution: this.tuning.bridge.restitution, label: 'bridge',
      });
      beam.meta = { ...b, groundY: gy };
      this.bridgeBodies.push(beam);
    }
    if (this.bridgeBodies.length) World.add(this.world, this.bridgeBodies);

    for (const cx of (this.track.crates || [])) {
      const gy = this.groundY(cx);
      const crate = Bodies.rectangle(cx, gy - this.tuning.crate.yOffset, this.tuning.crate.size, this.tuning.crate.size, {
        density: this.tuning.crate.density, friction: this.tuning.crate.friction, restitution: this.tuning.crate.restitution, label: 'crate',
      });
      crate.smashed = false;
      this.crateBodies.push(crate);
    }
    if (this.crateBodies.length) World.add(this.world, this.crateBodies);
  }
  update() {
    const tuning = this.tuning.seesaw.limits;
    for (const plank of this.seesawBodies) {
      const angle = plank.angle;
      const omega = plank.angularVelocity * this.physics.baseFps;
      const excess = Math.max(0, Math.abs(angle) - tuning.limitAngle);
      let accel = -angle * tuning.returnSpring - omega * tuning.damping;
      if (excess > 0) {
        accel -= Math.sign(angle) * excess * tuning.stopSpring;
        if (omega * angle > 0) accel -= omega * tuning.stopDamping;
      }
      // Matter integrates torque with deltaTime in milliseconds.
      // Apply a spring/damper torque, never teleport the plank or clip its angle.
      plank.torque += plank.inertia * accel / (this.physics.millisecondsPerSecond ** 2);
    }
  }
}
