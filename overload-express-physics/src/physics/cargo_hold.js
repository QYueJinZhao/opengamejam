import Matter from 'matter-js';
import { CargoInventory } from '../game/cargo_inventory.js';
import { ElasticTether } from './elastic_tether.js';
const { Body, World, Composite, Query, Vector } = Matter;

export class CargoHold {
  constructor(world, terrain, factory, config, events, track) {
    this.world = world; this.terrain = terrain; this.factory = factory;
    this.config = config.cargo; this.events = events;
    this.inventory = new CargoInventory(track.queue || this.config.defaultQueue);
    this.bodies = []; this.tethers = []; this.tethersUsed = 0; this.probe = null;
    this.maxTethers = track.maxTethers ?? this.config.defaultTethers;
  }
  tethersLeft() { return Math.max(0, this.maxTethers - this.tethersUsed); }
  resetTethers() { this.tethers.length = 0; this.tethersUsed = 0; }
  clear() {
    for (const body of this.bodies) World.remove(this.world, body);
    this.bodies.length = 0; this.resetTethers(); this.inventory.reset();
  }
  preview(x, y, angle = 0) {
    const id = this.inventory.current();
    if (!id || ![x, y, angle].every(Number.isFinite)) return null;
    y = Math.min(y, this.terrain.groundY(x) - this.config.groundClearance);
    if (this.probe?.cargoMeta.id !== id) this.probe = this.factory.createCargo(id, x, y, angle);
    const body = this.probe;
    if (!body) return null;
    Body.setPosition(body, { x, y }); Body.setAngle(body, angle);
    const solids = Composite.allBodies(this.world);
    // Query decomposes only its targets. Test the real source cells, never its hull.
    const valid = body.parts.slice(1).every(part => Query.collides(part, solids).length === 0);
    return { body, x, y, angle, valid };
  }
  spawn(id, x, y, angle = 0) {
    const body = this.factory.createCargo(id, x, y, angle);
    if (!body) return null;
    this.bodies.push(body); World.add(this.world, body);
    this.events.emit({ type: 'blockPlace', blockId: id, x, y });
    return body;
  }
  drop(x, y, angle = 0) {
    const placement = this.preview(x, y, angle);
    if (!placement?.valid) return null;
    const body = this.spawn(this.inventory.current(), placement.x, placement.y, placement.angle);
    if (body) this.inventory.consume();
    return body;
  }
  tie(body, parts) {
    if (!body || !parts.length || this.tethersUsed >= this.maxTethers) return null;
    if (this.tethers.some(t => !t.broken && t.a === body)) return null;
    let nearest = null, distance = Infinity;
    for (const part of parts) {
      const d = Vector.magnitude(Vector.sub(body.position, part.position));
      if (d < distance) { distance = d; nearest = part; }
    }
    if (!nearest || distance > this.config.tether.maxDistance) return null;
    const tether = new ElasticTether(body, nearest, distance, this.config.tether);
    this.tethers.push(tether); this.tethersUsed++;
    this.events.emit({ type: 'tetherAdd', x: body.position.x, y: body.position.y });
    return tether;
  }
  tieHighest(parts) {
    if (this.tethersUsed >= this.maxTethers) return null;
    const untied = this.bodies.filter(body => !this.tethers.some(t => !t.broken && t.a === body));
    untied.sort((a, b) => a.position.y - b.position.y);
    return untied.length ? this.tie(untied[0], parts) : null;
  }
  updateTethers() { for (const tether of this.tethers) tether.update(this.events); }
  snapshot(center) {
    return this.bodies.map(body => ({ blockId: body.cargoMeta.id,
      dx: body.position.x - center.x, dy: body.position.y - center.y, angle: body.angle }));
  }
  restore(bodies, inventory, center) {
    for (const item of bodies) this.spawn(item.blockId, center.x + item.dx, center.y + item.dy, item.angle);
    if (bodies.length) this.inventory.queueIndex = Math.min(this.inventory.queue.length, bodies.length);
    if (inventory) this.inventory.restore(inventory);
  }
}
