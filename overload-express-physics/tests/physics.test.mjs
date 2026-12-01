import test from 'node:test';
import assert from 'node:assert/strict';
import { PhysicsWorld } from '../src/physics_world.js';
import { VEHICLE_ORDER } from '../src/config.js';

test('true wheel-driven rigid body accelerates forward and suspends real block weight', () => {
  const w = new PhysicsWorld(0, 'scooter');
  for (let i = 0; i < 40; i++) w.step(1 / 60);
  const emptyY = w.chassis.position.y;
  // Drop a heavy fridge directly onto the chassis and verify real suspension sag
  w.spawnBlock('fridge', w.chassis.position.x, w.chassis.position.y - 65);
  for (let i = 0; i < 80; i++) w.step(1 / 60);
  assert.ok(w.chassis.position.y > emptyY + 1.5, `Fridge compresses suspension (${emptyY.toFixed(1)} -> ${w.chassis.position.y.toFixed(1)})`);

  assert.ok(w.depart());
  const startX = w.chassis.position.x;
  for (let i = 0; i < 120; i++) w.step(1 / 60, { drive: 1 });
  assert.ok(w.chassis.position.x > startX + 350, `Driven wheels propel vehicle forward (${w.chassis.position.x - startX})`);
});

test('all 4 vehicles have distinct physical chassis sizes and wheelbases', () => {
  const widths = VEHICLE_ORDER.map(id => new PhysicsWorld(0, id).vehicle.chassisW);
  for (let i = 1; i < widths.length; i++) {
    assert.ok(widths[i] > widths[i - 1], `Vehicle widths strictly ascend: ${widths}`);
  }
});

test('crash detaches real wheel suspension constraints for physical break-apart', () => {
  const w = new PhysicsWorld(0, 'moto');
  w.depart();
  assert.equal(w.suspConstraints.length, 6);
  w.triggerCrash();
  assert.equal(w.phase, 'crashed');
  assert.equal(w.wheelsDetached, true);
  assert.equal(w.suspConstraints.length, 0);
});
