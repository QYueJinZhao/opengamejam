import Matter from 'matter-js';
const { Events, Vector, Pair } = Matter;
const isGround = label => label === 'terrain' || label === 'terrain_ice';

export class ContactTracker {
  constructor(engine, vehicle, events, config) {
    this.engine = engine; this.vehicle = vehicle; this.events = events;
    this.impactSpeed = config.physics.impactSpeed;
    this.wheelGroundContacts = new Set(); this.cratesSmashed = 0;
    this.supportPairs = new Map();
    this.onStart = event => this.handleStart(event);
    this.onEnd = event => this.handleEnd(event);
    Events.on(engine, 'collisionStart', this.onStart);
    Events.on(engine, 'collisionEnd', this.onEnd);
  }
  setVehicle(vehicle) { this.vehicle = vehicle; this.wheelGroundContacts.clear(); this.supportPairs.clear(); }
  get grounded() { return this.vehicle.wheelEntries.some(entry => !entry.detached && this.wheelGroundContacts.has(entry.wheel.label)); }
  updateSupport(pair, start) {
    const a = pair.bodyA.parent || pair.bodyA, b = pair.bodyB.parent || pair.bodyB;
    const key = pair.id ?? Pair.id(pair.bodyA, pair.bodyB);
    for (const entry of this.vehicle.wheelEntries) {
      if ((a !== entry.wheel && b !== entry.wheel) || (!isGround(a.label) && !isGround(b.label))) continue;
      let contacts = this.supportPairs.get(entry.wheel);
      if (start) { if (!contacts) { contacts = new Set(); this.supportPairs.set(entry.wheel, contacts); } contacts.add(key); }
      else contacts?.delete(key);
      if (contacts?.size) this.wheelGroundContacts.add(entry.wheel.label);
      else { this.wheelGroundContacts.delete(entry.wheel.label); this.supportPairs.delete(entry.wheel); }
    }
  }
  handleStart(event) {
    for (const pair of event.pairs) {
      const a = pair.bodyA.parent || pair.bodyA, b = pair.bodyB.parent || pair.bodyB;
      const speed = Vector.magnitude(Vector.sub(a.velocity, b.velocity));
      this.updateSupport(pair, true);
      let crate = null;
      if (a.label === 'crate') crate = a;
      else if (b.label === 'crate') crate = b;
      if (crate && !crate.smashed && (a.label.startsWith('part_') || b.label.startsWith('part_') || a.label.startsWith('wheel_') || b.label.startsWith('wheel_'))) {
        crate.smashed = true; this.cratesSmashed++;
        this.events.emit({ type: 'crateSmash', x: crate.position.x, y: crate.position.y });
      }
      let cargo = null;
      if (a.cargoMeta) cargo = a;
      else if (b.cargoMeta) cargo = b;
      if (cargo && (a.label === 'bridge' || b.label === 'bridge') && !cargo.bonked) {
        cargo.bonked = true;
        this.events.emit({ type: 'bridgeBonk', x: cargo.position.x, y: cargo.position.y, blockId: cargo.cargoMeta.id });
      }
      if (speed > this.impactSpeed && (cargo || a.label.startsWith('part_') || b.label.startsWith('part_'))) {
        this.events.emit({ type: 'impact', strength: speed, kind: cargo?.cargoMeta?.id || 'frame' });
      }
    }
  }
  handleEnd(event) {
    for (const pair of event.pairs) this.updateSupport(pair, false);
  }
  dispose() {
    Events.off(this.engine, 'collisionStart', this.onStart);
    Events.off(this.engine, 'collisionEnd', this.onEnd);
    this.wheelGroundContacts.clear();
    this.supportPairs.clear();
  }
}
