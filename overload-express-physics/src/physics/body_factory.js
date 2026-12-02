import Matter from 'matter-js';
const { Bodies, Body, Constraint } = Matter;

export class BodyFactory {
  constructor(config) { this.config = config; }
  resolvePart(id) {
    const definition = this.config.parts[id];
    if (!definition) return null;
    const material = this.config.materials[definition.materialId] || {};
    const tire = this.config.tires[definition.tireId] || {};
    return { ...material, ...tire, ...definition, weldStrength: definition.weldStrength ?? material.strength };
  }
  createPart(partId, c, r, position, group) {
    const { grid, parts, vehicle } = this.config;
    const part = this.resolvePart(partId);
    const size = grid.cell - vehicle.bodyInset;
    const options = {
      collisionFilter: { group }, density: part.density, friction: part.friction,
      frictionStatic: part.friction * vehicle.frictionStaticScale,
      restitution: part.restitution ?? vehicle.body.restitution, frictionAir: vehicle.body.frictionAir,
      label: 'part_' + partId,
    };
    const body = part.kind === 'balloon' ? Bodies.circle(position.x, position.y, part.radius, options)
      : Bodies.rectangle(position.x, position.y, size, size, { ...options, chamfer: { radius: vehicle.body.chamferRadius } });
    body.partMeta = part; body.gridPos = { c, r }; body.fuel = part.fuel || 0;
    return body;
  }
  createWheel(part, position, group, c, r) {
    const tuning = this.config.vehicle.wheel;
    const body = Bodies.circle(position.x, position.y + tuning.yOffset, part.wheelR, {
      collisionFilter: { group }, density: part.density, friction: part.grip,
      frictionStatic: tuning.frictionStatic, restitution: part.restitution ?? tuning.restitution,
      frictionAir: tuning.frictionAir, label: 'wheel_' + c + '_' + r,
    });
    body.partMeta = part;
    return body;
  }
  createJoint(a, b, horizontal) {
    const cell = this.config.grid.cell, tuning = this.config.vehicle.joints;
    const stretchStrength = meta => meta.weldStrength * (meta.materialId ? tuning.materialStrengthScale : 1);
    const strength = Math.min(stretchStrength(a.partMeta), stretchStrength(b.partMeta));
    const isHinge = a.partMeta.kind === 'hinge' || b.partMeta.kind === 'hinge';
    if (isHinge) {
      const pin = Constraint.create({ bodyA: a, bodyB: b, stiffness: tuning.hingeStiffness, damping: tuning.hingeDamping, length: cell });
      return { a, b, constraints: [pin], strength, isHinge: true, stress: 0, broken: false };
    }
    const off = cell * tuning.anchorRatio;
    const dx = horizontal ? cell : 0, dy = horizontal ? 0 : cell;
    const p1A = horizontal ? { x: dx * 0.5, y: -off } : { x: -off, y: dy * 0.5 };
    const p1B = horizontal ? { x: -dx * 0.5, y: -off } : { x: -off, y: -dy * 0.5 };
    const p2A = horizontal ? { x: dx * 0.5, y: off } : { x: off, y: dy * 0.5 };
    const p2B = horizontal ? { x: -dx * 0.5, y: off } : { x: off, y: -dy * 0.5 };
    const c1 = Constraint.create({ bodyA: a, pointA: p1A, bodyB: b, pointB: p1B, stiffness: tuning.weldStiffness, damping: tuning.weldDamping, length: 0 });
    const c2 = Constraint.create({ bodyA: a, pointA: p2A, bodyB: b, pointB: p2B, stiffness: tuning.weldStiffness, damping: tuning.weldDamping, length: 0 });
    const c3 = Constraint.create({ bodyA: a, bodyB: b, stiffness: tuning.centerStiffness, damping: tuning.centerDamping, length: cell });
    return { a, b, constraints: [c1, c2, c3], strength, isHinge: false, stress: 0, broken: false };
  }
  createCargo(blockId, x, y, angle = 0) {
    const meta = this.config.blocks[blockId];
    if (!meta) return null;
    const tuning = this.config.cargo, cell = this.config.tetroCell, size = cell - tuning.seam;
    const parts = meta.cells.map(([cx, cy]) => Bodies.rectangle(x + cx * cell, y + cy * cell, size, size, {
      density: meta.density, friction: meta.friction,
      frictionStatic: meta.friction * tuning.frictionStaticScale, restitution: meta.restitution,
    }));
    const body = Body.create({ parts, friction: meta.friction,
      frictionStatic: meta.friction * tuning.frictionStaticScale,
      restitution: meta.restitution, frictionAir: tuning.frictionAir, label: 'cargo_' + blockId });
    Body.setPosition(body, { x, y }); Body.setAngle(body, angle);
    body.cargoMeta = meta; body.bonked = false;
    return body;
  }
}
