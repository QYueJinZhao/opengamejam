import Matter from 'matter-js';
const { Events, Vector } = Matter;
const isGround = label => label === 'terrain' || label === 'terrain_ice';

export class ContactTracker {
  constructor(engine, vehicle, events, config) {
    this.engine = engine; this.vehicle = vehicle; this.events = events;
    this.impactSpeed = config.physics.impactSpeed;
    this.wheelGroundContacts = new Set(); this.cratesSmashed = 0;
    this.onStart = event => this.handleStart(event);
    this.onEnd = event => this.handleEnd(event);
    Events.on(engine, 'collisionStart', this.onStart);
    Events.on(engine, 'collisionEnd', this.onEnd);
  }
  setVehicle(vehicle) { this.vehicle = vehicle; this.wheelGroundContacts.clear(); }
  get grounded() { return this.wheelGroundContacts.size > 0; }
  handleStart(event) {
    for (const pair of event.pairs) {
      const a = pair.bodyA.parent || pair.bodyA, b = pair.bodyB.parent || pair.bodyB;
      const speed = Vector.magnitude(Vector.sub(a.velocity, b.velocity));
      for (const entry of this.vehicle.wheelEntries) {
        if ((a === entry.wheel || b === entry.wheel) && (isGround(a.label) || isGround(b.label))) this.wheelGroundContacts.add(entry.wheel.label);
      }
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
    for (const pair of event.pairs) {
      const a = pair.bodyA.parent || pair.bodyA, b = pair.bodyB.parent || pair.bodyB;
      for (const entry of this.vehicle.wheelEntries) {
        if ((a === entry.wheel || b === entry.wheel) && (isGround(a.label) || isGround(b.label))) this.wheelGroundContacts.delete(entry.wheel.label);
      }
    }
  }
  dispose() {
    Events.off(this.engine, 'collisionStart', this.onStart);
    Events.off(this.engine, 'collisionEnd', this.onEnd);
    this.wheelGroundContacts.clear();
  }
}
