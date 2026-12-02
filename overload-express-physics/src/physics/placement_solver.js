import Matter from 'matter-js';
const { Body, Composite, Query } = Matter;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const boundsDistance = (a, b) => Math.hypot(
  Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x),
  Math.max(0, a.min.y - b.max.y, b.min.y - a.max.y));

export class PlacementSolver {
  constructor(world, factory, config) {
    this.world = world; this.factory = factory; this.config = config.cargo.snap;
    this.cell = config.tetroCell; this.seam = config.cargo.seam; this.probe = null;
  }
  move(x, y, angle) { Body.setPosition(this.probe, { x, y }); Body.setAngle(this.probe, angle); }
  clearAt(candidate, solids) {
    this.move(candidate.x, candidate.y, candidate.angle);
    // Matter decomposes target compounds, but not the source query. Its real
    // four source cells must each be clear, including when a hull encloses a gap.
    return this.probe.parts.slice(1).every(part => Query.collides(part, solids).length === 0);
  }
  snapCandidates(raw, references) {
    this.move(raw.x, raw.y, raw.angle);
    const nearby = references.filter(body => boundsDistance(this.probe.bounds, body.bounds) < this.config.radius);
    const candidates = [];
    for (const reference of nearby) {
      const angle = reference.angle + Math.round((raw.angle - reference.angle) / (Math.PI / 2)) * Math.PI / 2;
      this.move(raw.x, raw.y, angle);
      const first = this.probe.parts[1].position;
      const cosine = Math.cos(reference.angle), sine = Math.sin(reference.angle);
      let anchors;
      if (reference.cargoMeta) anchors = [reference.parts[1].position];
      else {
        const local = reference.vertices.map(vertex => ({
          x: (vertex.x - reference.position.x) * cosine + (vertex.y - reference.position.y) * sine,
          y: -(vertex.x - reference.position.x) * sine + (vertex.y - reference.position.y) * cosine,
        }));
        const halfX = Math.max(...local.map(point => Math.abs(point.x)));
        const halfY = Math.max(...local.map(point => Math.abs(point.y)));
        const gap = this.cell / 2 + this.seam / 2;
        anchors = [[-halfX + this.cell / 2, -halfY - gap], [-halfX + this.cell / 2, halfY + gap],
          [-halfX - gap, -halfY + this.cell / 2], [halfX + gap, -halfY + this.cell / 2]]
          .map(([x, y]) => ({ x: reference.position.x + x * cosine - y * sine, y: reference.position.y + x * sine + y * cosine }));
      }
      for (const anchor of anchors) {
        const dx = first.x - anchor.x, dy = first.y - anchor.y;
        const localX = dx * cosine + dy * sine, localY = -dx * sine + dy * cosine;
        const shiftX = Math.round(localX / this.cell) * this.cell - localX;
        const shiftY = Math.round(localY / this.cell) * this.cell - localY;
        const candidate = { x: raw.x + shiftX * cosine - shiftY * sine,
          y: raw.y + shiftX * sine + shiftY * cosine, angle, referenceId: reference.id };
        candidate.offset = distance(candidate, raw);
        if (candidate.offset < this.config.radius) candidates.push(candidate);
      }
    }
    return candidates.sort((a, b) => a.offset - b.offset);
  }
  resolve(id, x, y, angle) {
    if (this.probe?.cargoMeta.id !== id) this.probe = this.factory.createCargo(id, x, y, angle);
    const raw = { x, y, angle };
    const solids = Composite.allBodies(this.world).filter(body => !body.isSensor);
    const references = solids.filter(body => body.cargoMeta || (body.partMeta && body.partMeta.kind !== 'balloon'));
    const result = (candidate, valid, assist) => {
      this.move(candidate.x, candidate.y, candidate.angle);
      return { ...candidate, offset: distance(candidate, raw), valid, assist, body: this.probe };
    };
    for (const candidate of this.snapCandidates(raw, references)) {
      if (this.clearAt(candidate, solids)) return result(candidate, true, 'snap');
    }
    if (this.clearAt(raw, solids)) return result(raw, true, 'free');
    for (const radius of this.config.nudgeRadii) for (let direction = 0; direction < this.config.directions; direction++) {
      const turn = direction * Math.PI * 2 / this.config.directions;
      const candidate = { x: x + Math.cos(turn) * radius, y: y + Math.sin(turn) * radius, angle };
      if (this.clearAt(candidate, solids)) return result(candidate, true, 'nudge');
    }
    return result(raw, false, 'blocked');
  }
}
