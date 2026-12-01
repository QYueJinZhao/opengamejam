import test from 'node:test';
import assert from 'node:assert/strict';
import { PhysicsWorld } from '../src/physics_world.js';

test('retry restores departed cargo, remaining queue and Hold inventory', () => {
  for (const holds of [1, 2]) {
    const w = new PhysicsWorld(0, 0);
    const c = w.vehicleCenter();
    for (let i = 0; i < holds; i++) assert.ok(w.holdCurrentBlock());
    for (let i = 0; i < 3; i++) w.dropCurrentBlock(c.x + i * 20, c.y - 60 - i * 25);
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
  w.dropCurrentBlock(c.x - 25, c.y - 65);
  w.dropCurrentBlock(c.x + 25, c.y - 95);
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

  const b1 = w.dropCurrentBlock(c.x + 80, c.y - 60, Math.PI / 2);
  assert.equal(b1.cargoMeta.id, firstId);
  assert.equal(b1.parts.length, 5, 'Tetromino compound body has 1 parent + 4 unit square sub-parts');
  assert.equal(w.queueIndex, 2, 'Queue advances after hold + drop');

  const comAfter = w.computeCoM();
  assert.ok(comAfter.x > comBefore.x + 4, 'CoM shifts accurately toward placed Tetromino');

  w.dropCurrentBlock(c.x, c.y - 90, 0);
  w.dropCurrentBlock(c.x - 40, c.y - 120, 0);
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
