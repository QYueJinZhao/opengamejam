import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, LEVELS, World } from '../src/core/physics.js';
import { ProgressStore } from '../src/core/progress.js';
import { VEHICLES } from '../src/core/vehicles.js';
import { TrainSuspension } from '../src/core/suspension.js';

function wait(world, ticks = 70) {
  for (let i = 0; i < ticks; i++) world.step(DT);
}

function board(world, x, y, typeId = 'thin') {
  assert.equal(world.launchAt(x, y, 0, { typeId }), 1);
  const rider = world.people.at(-1);
  wait(world);
  assert.ok(world.people.includes(rider) && !rider.fallen && rider.grips.length);
  return rider;
}

function onFlat(level) {
  return new World({ ...level, terrain: [], ramps: [], slopes: [], tunnels: [], distance: 7000 });
}

test('the four station vehicles share authored silhouettes, axle geometry and ollie clearance', () => {
  const heldClearances = [];
  for (const [i, vehicle] of VEHICLES.entries()) {
    const station = LEVELS[vehicle.station - 1];
    assert.equal(station.vehicleId, vehicle.id);
    assert.deepEqual([vehicle.halfW * 2 + vehicle.noseW + vehicle.tailW, -vehicle.roofY],
      [[105, 38], [135, 65], [190, 78], [245, 90]][i]);
    for (const hold of [false, true]) {
      const world = onFlat(station);
      for (const x of [-vehicle.halfW * 0.7, vehicle.halfW * 0.7]) board(world, x, vehicle.roofY - 12);
      assert.deepEqual(world.suspension.wheels.map(wheel => wheel.offset), [-vehicle.wheelX, vehicle.wheelX]);
      assert.ok(world.depart());
      world.step(DT);
      assert.ok(world.triggerJump());
      assert.equal(world.suspension.vy, vehicle.suspension.ollieVy);
      world.speed = 300;
      world.setJumpHeld(hold);
      world.step(DT);
      assert.ok(world.suspension.airborne, vehicle.id);
      let clearance = 0;
      while (world.suspension.airborne && world.runTime < 1.5) {
        const [rear, front] = world.suspension.wheels;
        clearance = Math.max(clearance, Math.min(rear.clearance, front.clearance));
        assert.equal(world.accelX, 0);
        world.step(DT);
      }
      assert.ok(clearance >= (hold ? 70 : 30), [vehicle.id, hold, clearance]);
      if (hold) heldClearances.push(clearance);
      assert.equal(world.onBoardCount(), 2);
    }
  }
  assert.ok(heldClearances.every((height, i) => !i || height < heldClearances[i - 1]), heldClearances);
});

test('the same drop and air input expose four distinct chassis responses', () => {
  const rail = onFlat(LEVELS[0]).track;
  const gravity = 760, mass = { totalMass: 6, comX: 0, comY: -70, norm: 0 };
  const results = VEHICLES.map(vehicle => {
    const suspension = new TrainSuspension(rail, 1000, vehicle);
    suspension.y = -500;
    const air = suspension.advance(rail, DT, 1000, 0, 0, { gravity, mass, drive: 1, motor: 0 });
    suspension.place(rail, 1000);
    suspension.y = -80;
    suspension.vy = 170;
    let pose = { x: 1000, tilt: 0, tiltV: 0 };
    let minY = Infinity, deepestCompression = 0, firstRebound = null;
    for (let i = 0; i < 240; i++) {
      const lastVy = suspension.vy;
      pose = suspension.advance(rail, DT, pose.x, pose.tilt, pose.tiltV, { gravity, mass, drive: 0, motor: 0 });
      deepestCompression = Math.max(deepestCompression, ...suspension.wheels.map(wheel => wheel.compression));
      if (lastVy < 0 && suspension.vy >= 0 && firstRebound === null) firstRebound = suspension.y;
      if (firstRebound !== null) minY = Math.min(minY, suspension.y);
    }
    return { turnRate: -air.tiltV, deepestCompression, rebound: firstRebound === null ? 0 : suspension.y - minY };
  });
  assert.ok(results.every((result, i) => !i || result.turnRate < results[i - 1].turnRate), results);
  assert.ok(results[1].rebound > results[0].rebound + 2, results);
  assert.ok(results[3].deepestCompression > results[0].deepestCompression + 5, results);
});

test('hood and bumper mounts are unique, keep both riders in layer one, and unlocked shoulders retain the drag offset', () => {
  const world = onFlat(LEVELS[0]);
  const v = world.vehicle;
  const front = board(world, v.halfW + v.noseW / 2, v.noseY);
  const tail = board(world, -v.halfW - v.tailW / 2, v.tailY);
  assert.deepEqual([front.seatPose, tail.seatPose], ['nose', 'tail']);
  const left = world.remainingPopulation();
  assert.equal(world.launchAt(v.halfW + 6, v.noseY), 0);
  assert.equal(world.remainingPopulation(), left);
  const center = board(world, 0, v.roofY - 12);
  const shoulder = world.previewFormation(center.p1.x + 20, center.p1.y - 48)[0];
  assert.equal(shoulder.support, center.id);
  assert.ok(shoulder.shoulderOffset >= 12 && shoulder.shoulderOffset <= 14);
  const upper = board(world, center.p1.x + 20, center.p1.y - 48);
  assert.ok(upper.grips.some(grip => grip.kind === 'shoulder' && grip.targetId === center.id));
  assert.ok(world.depart());
  assert.deepEqual([front.boardingLayer, tail.boardingLayer, upper.boardingLayer], [1, 1, 2]);
  assert.ok(front.p1.x > front.p0.x && tail.p1.y < tail.p0.y);
});

test('the trike takes a middle rider and its continuous roof collides when overturned', () => {
  const world = onFlat(LEVELS[6]);
  const rider = board(world, 0, world.vehicle.roofY - 12);
  assert.equal(world.passengerLayer(rider), 1);
  world.suspension.y = 0;
  const peak = { railAt: x => Math.abs(x) < 2 ? 60 : 200 };
  assert.ok(world.suspension.roofPenetration(peak, 0, Math.PI) > 0);
});

test('vehicle unlocks are free and selection persists separately for Endless', () => {
  let raw;
  const store = new ProgressStore({ get: () => raw, set: (_key, value) => { raw = structuredClone(value); } });
  assert.equal(store.getVehicleId(LEVELS[0]), 'scooter');
  assert.ok(!store.selectVehicle('car'));
  store.data.unlockedIdx = 12;
  assert.ok(store.selectVehicle('car'));
  assert.ok(store.selectVehicle('trike', true));
  const reload = new ProgressStore({ get: () => raw });
  assert.equal(reload.getVehicleId(LEVELS[0]), 'car');
  assert.equal(reload.getVehicleId({ isEndless: true }), 'trike');
  assert.equal(reload.wallet(), 0);
});
