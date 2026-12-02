import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { PhysicsWorld } from '../src/physics_world.js';

const { Body, Bodies, World, Composite } = Matter;

function invertVehicle(w, supported = true) {
  w.depart();
  const center = w.vehicleCenter();
  const bodies = [...w.partBodies, ...w.wheelEntries.map(e => e.wheel)];
  for (const b of bodies) Body.rotate(b, Math.PI, center);
  const bottom = Math.max(...w.partBodies.map(b => b.bounds.max.y));
  const offset = supported ? 469 - bottom : 100 - center.y;
  for (const b of bodies) {
    Body.translate(b, { x: 0, y: offset });
    Body.setVelocity(b, { x: 0, y: 0 });
    Body.setAngularVelocity(b, 0);
  }
}

test('overlapping drops are rejected without spending the queue or adding bodies', () => {
  const w = new PhysicsWorld(0, 0);
  const frame = w.partBodies[0];
  const initialBodies = Composite.allBodies(w.world).length;
  w.drainEvents();
  assert.equal(w.dropCurrentBlock(frame.position.x, frame.position.y), null);
  assert.equal(w.queueIndex, 0);
  assert.equal(w.currentBlockId(), 'L');
  assert.equal(Composite.allBodies(w.world).length, initialBodies);
  assert.deepEqual(w.drainEvents(), []);
  assert.ok(w.dropCurrentBlock(1000, 100));
  assert.equal(w.dropCurrentBlock(1000, 100, Math.PI / 2), null);
  assert.equal(w.cargoBodies.length, 1);
  assert.equal(w.queueIndex, 1);
  assert.equal(w.currentBlockId(), 'T');
});

test('placement uses the rotated compound cells rather than filling a concave hull', () => {
  // L's missing upper-left cell relative to its actual mass center.
  for (const [angle, x, y] of [
    [0, 972.5, 83.5], [Math.PI / 2, 1016.5, 72.5],
    [0, 994.5, 83.5], [Math.PI / 2, 1016.5, 94.5],
  ]) {
    const w = new PhysicsWorld(0, 0);
    World.add(w.world, Bodies.rectangle(x, y, 3, 3, { isStatic: true }));
    assert.ok(w.dropCurrentBlock(1000, 100, angle), 'An obstacle in the empty cell must not block placement');
  }
});

test('placement preview matches the accepted body and never changes inventory or the world', () => {
  const w = new PhysicsWorld(0, 0);
  assert.equal(typeof w.currentBlockPlacement, 'function', 'World must expose the same placement decision used by the ghost');
  const before = Composite.allBodies(w.world).length;
  const frame = w.partBodies[0];
  assert.equal(w.currentBlockPlacement(frame.position.x, frame.position.y).valid, false);
  const preview = w.currentBlockPlacement(1000, 100, Math.PI / 2);
  assert.equal(preview.valid, true);
  const vertices = preview.body.parts.slice(1).map(p => p.vertices.map(v => [v.x, v.y]));
  assert.equal(Composite.allBodies(w.world).length, before);
  assert.equal(w.queueIndex, 0);
  const placed = w.dropCurrentBlock(1000, 100, Math.PI / 2);
  const actual = placed.parts.slice(1).map(p => p.vertices.map(v => [v.x, v.y]));
  for (let p = 0; p < vertices.length; p++) {
    for (let v = 0; v < vertices[p].length; v++) {
      for (let axis = 0; axis < 2; axis++) {
        assert.ok(Math.abs(actual[p][v][axis] - vertices[p][v][axis]) < 1e-9);
      }
    }
  }
});

test('a supported overturned vehicle waits two settled seconds before crashing', () => {
  const w = new PhysicsWorld(0, 0);
  invertVehicle(w);
  for (let i = 0; i < 90; i++) w.step(1 / 60);
  assert.equal(w.phase, 'running', 'It must leave a recovery window');
  for (let i = 0; i < 150; i++) w.step(1 / 60);
  assert.equal(w.phase, 'crashed', 'A stuck roof-down vehicle must eventually settle as a crash');
});

test('an inverted airborne vehicle does not fail merely because its velocity is low', () => {
  const w = new PhysicsWorld(0, 0);
  w.engine.gravity.y = 0;
  invertVehicle(w, false);
  for (let i = 0; i < 180; i++) w.step(1 / 60);
  assert.equal(w.phase, 'running', 'Free aerial rotation must remain possible');
});

test('recovering the chassis cancels the pending overturned crash', () => {
  const w = new PhysicsWorld(0, 0);
  invertVehicle(w);
  for (let i = 0; i < 90; i++) w.step(1 / 60);
  assert.ok(w.overturnTime > 0 && w.overturnTime < 2);
  const center = w.vehicleCenter();
  const bodies = [...w.partBodies, ...w.wheelEntries.map(e => e.wheel)];
  for (const b of bodies) Body.rotate(b, -Math.PI, center);
  const offset = 469 - Math.max(...bodies.map(b => b.bounds.max.y));
  for (const b of bodies) {
    Body.translate(b, { x: 0, y: offset });
    Body.setVelocity(b, { x: 0, y: 0 });
    Body.setAngularVelocity(b, 0);
  }
  for (let i = 0; i < 180; i++) w.step(1 / 60);
  assert.equal(w.phase, 'running');
  assert.equal(w.overturnTime, 0);
});

test('seesaw soft stops resist both directions without becoming a vertical wall', () => {
  for (const side of [-1, 1]) {
    const w = new PhysicsWorld(1, 1);
    const plank = w.seesawBodies[0];
    Body.setAngle(plank, side * 25 * Math.PI / 180);
    Body.setAngularVelocity(plank, side * 0.06);
    let peak = 0;
    for (let i = 0; i < 180; i++) {
      w.step(1 / 60);
      peak = Math.max(peak, Math.abs(plank.angle));
      if (i === 0) assert.ok(Math.abs(plank.angle) > 25 * Math.PI / 180, 'Stops must give elastically');
    }
    assert.ok(peak < 35 * Math.PI / 180, 'Angular impulse must not turn the platform into a wall');
    assert.ok(Math.abs(plank.angle) < 25 * Math.PI / 180, 'Unloaded platform should return into the working range');
    assert.ok(Math.hypot(plank.position.x - plank.pivotPos.x, plank.position.y - plank.pivotPos.y) < 1);
  }
});

test('retry restores departed cargo, remaining queue and Hold inventory', () => {
  for (const holds of [1, 2]) {
    const w = new PhysicsWorld(0, 0);
    const c = w.vehicleCenter();
    for (let i = 0; i < holds; i++) assert.ok(w.holdCurrentBlock());
    for (let i = 0; i < 3; i++) assert.ok(w.dropCurrentBlock(c.x + (i - 1) * 80, c.y - 120));
    assert.equal(w.cargoBodies.length, 3);
    const expected = { queue: [...w.queue], index: w.queueIndex, hold: w.holdBlock };
    const cargoIds = w.cargoBodies.map(b => b.cargoMeta.id);
    assert.ok(w.depart());
    w.load(w.trackIndex, true);
    assert.deepEqual({ queue: w.queue, index: w.queueIndex, hold: w.holdBlock }, expected);
    assert.deepEqual(w.cargoBodies.map(b => b.cargoMeta.id), cargoIds);
    w.clearCargo();
    w.load(w.trackIndex, true);
    assert.equal(w.queueIndex, 0);
    assert.equal(w.holdBlock, null);
    assert.equal(w.cargoBodies.length, 0);
  }
});

test('editing the vehicle refunds bindings removed with the old frame bodies', () => {
  const w = new PhysicsWorld(1, 1);
  const c = w.vehicleCenter();
  assert.ok(w.dropCurrentBlock(c.x - 40, c.y - 120));
  assert.ok(w.dropCurrentBlock(c.x + 40, c.y - 120));
  assert.ok(w.tieTopUntiedCargo());
  assert.ok(w.tieTopUntiedCargo());
  assert.equal(w.tethersLeft(), 0);
  assert.ok(w.setGridPart(2, 1, 'frame'));
  assert.equal(w.tethers.length, 0);
  assert.equal(w.tethersLeft(), w.maxTethers);
  assert.ok(w.tieTopUntiedCargo());
  assert.ok(w.tieTopUntiedCargo());
  assert.equal(w.tethersLeft(), 0);
});

test('modular vehicle drives via real engine power and allocates FWD/RWD torque by engine proximity', () => {
  const w = new PhysicsWorld(0, 0);
  w.depart();
  const x0 = w.vehicleCenter().x;
  for (let i = 0; i < 120; i++) w.step(1 / 60, { drive: 1 });
  assert.ok(w.vehicleCenter().x > x0 + 180, `Vehicle should drive forward (moved ${w.vehicleCenter().x - x0}px)`);
  const frontW = w.wheelEntries.find(e => e.c === 4);
  const rearW = w.wheelEntries.find(e => e.c === 1);
  assert.ok(frontW.driveShare > rearW.driveShare, 'Front wheel closer to engine gets higher FWD torque share');
});

test('pure Tetris compound bodies have 4 concave sub-parts, support Hold swap, advance queue, shift CoM, and enforce tether cap', () => {
  const w = new PhysicsWorld(0, 0);
  const c = w.vehicleCenter();
  const comBefore = w.computeCoM();
  const firstId = w.currentBlockId();
  const secondId = w.nextBlockIds(1)[0];

  // Hold stashes firstId and brings secondId to current; second Hold swaps them back!
  assert.equal(w.holdCurrentBlock(), true);
  assert.equal(w.holdBlock, firstId);
  assert.equal(w.currentBlockId(), secondId);
  assert.equal(w.holdCurrentBlock(), true);
  assert.equal(w.holdBlock, secondId);
  assert.equal(w.currentBlockId(), firstId);

  const b1 = w.dropCurrentBlock(c.x + 80, c.y - 120, Math.PI / 2);
  assert.ok(b1);
  assert.equal(b1.cargoMeta.id, firstId);
  assert.equal(b1.parts.length, 5, 'Tetromino compound body has 1 parent + 4 unit square sub-parts');
  assert.equal(w.queueIndex, 2, 'Queue advances after hold + drop');

  const comAfter = w.computeCoM();
  assert.ok(comAfter.x > comBefore.x + 4, 'CoM shifts accurately toward placed Tetromino');

  assert.ok(w.dropCurrentBlock(c.x, c.y - 120, 0));
  assert.ok(w.dropCurrentBlock(c.x - 80, c.y - 120, 0));
  assert.ok(w.tieTopUntiedCargo(), 'First tether binds top untied Tetromino');
  assert.ok(w.tieTopUntiedCargo(), 'Second tether binds next untied Tetromino');
  assert.equal(w.tethersLeft(), 0, 'Tether cap (2) is enforced');
  assert.equal(w.tieTopUntiedCargo(), null, 'Cannot exceed per-track tether limit');
});

test('true spring-compression charge compresses springs and rebounds on release', () => {
  const w = new PhysicsWorld(0, 0);
  w.depart();
  for (let i = 0; i < 40; i++) w.step(1 / 60);
  const restLen = w.wheelEntries[0].restLen;
  for (let i = 0; i < 20; i++) w.step(1 / 60, { charge: true });
  assert.ok(w.wheelEntries[0].constraints[0].length < restLen * 0.65, 'Holding charge physically compresses springs');
  w.step(1 / 60, { charge: false });
  assert.ok(w.springRebound > 0 && w.wheelEntries[0].constraints[0].length > restLen * 1.15, 'Releasing charge rebounds springs');
});

test('articulated hinge joint creates single-pin pivot and dynamic rope bridge + ice slabs exist', () => {
  const w = new PhysicsWorld(2, 1);
  assert.ok(w.weldLinks.some(l => l.isHinge), 'Articulated preset contains a real hinge joint');
  assert.ok(w.ropeBridgePlanks.length >= 9, 'Track 3 builds multi-plank rope suspension bridge');
  assert.ok(w.terrainBodies.some(b => b.label === 'terrain_ice' && b.friction < 0.1), 'Track 3 contains low-friction ice slabs');
});

test('gas rocket thruster applies real forward propulsion and consumes fuel', () => {
  const w = new PhysicsWorld(3, 2);
  const fuelBefore = w.rocketFuelRatio();
  assert.equal(fuelBefore, 1);
  w.depart();
  const x0 = w.vehicleCenter().x;
  for (let i = 0; i < 90; i++) w.step(1 / 60, { drive: 0, rocket: true });
  assert.ok(w.vehicleCenter().x > x0 + 200, `Rocket propels vehicle forward (${w.vehicleCenter().x - x0})`);
  assert.ok(w.rocketFuelRatio() < fuelBefore, 'Rocket consumes fuel');
});
