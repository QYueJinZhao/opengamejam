import test from 'node:test';
import assert from 'node:assert/strict';
import { PhysicsWorld } from '../src/physics_world.js';

test('modular vehicle drives via real engine power and fails to drive without an engine', () => {
  const w = new PhysicsWorld(0, 0);
  assert.ok(w.engineStats().power >= 1.5);
  assert.ok(w.depart());
  const startX = w.vehicleCenter().x;
  for (let i = 0; i < 120; i++) w.step(1 / 60, { drive: 1 });
  assert.ok(w.vehicleCenter().x > startX + 300, `Engine-powered wheels propel vehicle (${w.vehicleCenter().x - startX})`);

  const noEng = new PhysicsWorld(0, 0);
  noEng.setGridPart(4, 2, 'frame');
  assert.equal(noEng.engineStats().power, 0);
  noEng.depart();
  const nx0 = noEng.vehicleCenter().x;
  for (let i = 0; i < 60; i++) noEng.step(1 / 60, { drive: 1 });
  assert.ok(Math.abs(noEng.vehicleCenter().x - nx0) < 35, 'No engine means no wheel propulsion');
});

test('gas rocket thruster applies real forward propulsion and consumes fuel', () => {
  const w = new PhysicsWorld(2, 1); // rocket_rig preset
  const fuelBefore = w.rocketFuelRatio();
  assert.equal(fuelBefore, 1);
  w.depart();
  const x0 = w.vehicleCenter().x;
  for (let i = 0; i < 90; i++) w.step(1 / 60, { drive: 0, rocket: true });
  assert.ok(w.vehicleCenter().x > x0 + 200, `Rocket propels vehicle forward (${w.vehicleCenter().x - x0})`);
  assert.ok(w.rocketFuelRatio() < fuelBefore, 'Rocket consumes fuel');
});
