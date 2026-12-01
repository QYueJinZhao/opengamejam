import test from 'node:test';
import assert from 'node:assert/strict';
import { World, DT, TRAIN, TYPE_MAP, LEVELS, DRIVE_SPEED } from '../src/core/physics.js';
import { TrainSuspension } from '../src/core/suspension.js';
import { trackProfile } from '../src/core/terrain.js';
import * as webInput from '../src/platform/input_web.js';
import { ProgressStore } from '../src/core/progress.js';
import { TowerImpactClock } from '../src/core/director.js';
import { AudioEngine } from '../src/core/audio.js';
import { StageRenderer } from '../src/core/render.js';
import { driveRoute } from './formation_balance.mjs';

function track(overrides = {}) {
  return {
    ...LEVELS[0], id: 'driving_fixture', vehicleId: null, distance: 5200, maxSpeed: 400,
    slopes: [], ramps: [], tunnels: [], terrain: [], mailX: 0, mailStops: [], coinStairsX: 900,
    onTimeTarget: 16, ...overrides,
  };
}

function addRiders(level, xs = [0]) {
  const world = new World(level, 21);
  for (const x of xs) assert.equal(world.launchAt(x, TRAIN.roofY - 12), 1);
  for (let i = 0; i < 47; i++) world.step(DT);
  assert.ok(world.depart());
  return world;
}

function linkedWorld() {
  const world = new World(track(), 76);
  for (const x of [-95, 95]) {
    world.launchAt(x, TRAIN.roofY - 12);
    for (let i = 0; i < 40; i++) world.step(DT);
    const base = world.people.at(-1);
    world.launchAt(base.p1.x, base.p1.y - 48);
    for (let i = 0; i < 40; i++) world.step(DT);
  }
  world.depart(); world.step(DT); world.drainEvents();
  return world;
}

test('driving input uses either key pair or pointer pads and braking wins simultaneous input', () => {
  assert.equal(webInput.readDriveInput(new Set(['KeyD']), new Map()), 1);
  assert.equal(webInput.readDriveInput(new Set(['ArrowLeft']), new Map()), -1);
  assert.equal(webInput.readDriveInput(new Set(), new Map([['touch', 'boost']])), 1);
  assert.equal(webInput.readDriveInput(new Set(['ArrowRight']), new Map([['touch', 'brake']])), -1);
  assert.equal(webInput.readDriveInput(new Set(['KeyW', 'KeyS']), new Map()), 0);
});

test('driving and duck input combine independently on keyboard and multiple pointers', () => {
  for (const keys of [new Set(['KeyD', 'KeyS']), new Set(['ArrowRight', 'ArrowDown'])]) {
    assert.equal(webInput.readDriveInput(keys, new Map()), 1);
    assert.equal(webInput.readDuckInput(keys, new Map()), true);
  }
  const pointers = new Map([['left', 'crouch'], ['right', 'boost']]);
  assert.equal(webInput.readDriveInput(new Set(), pointers), 1);
  assert.equal(webInput.readDuckInput(new Set(), pointers), true);
  pointers.delete('left');
  assert.equal(webInput.readDriveInput(new Set(), pointers), 1);
  assert.equal(webInput.readDuckInput(new Set(), pointers), false);
  assert.equal(webInput.readDuckInput(new Set(['KeyA']), new Map()), false);
});

test('jump aliases are independent of both the pedal and the duck action', () => {
  for (const jump of ['KeyW', 'Space']) {
    const keys = new Set(['KeyD', 'KeyS', jump]);
    assert.equal(webInput.readDriveInput(keys, new Map()), 1);
    assert.equal(webInput.readDuckInput(keys, new Map()), true);
    assert.equal(webInput.readJumpInput(keys, new Map()), true);
    keys.delete(jump);
    assert.equal(webInput.readJumpInput(keys, new Map()), false);
  }
});

test('a manual brake never drives the train back up to its target speed', () => {
  for (const terminal of [false, true]) {
    const world = addRiders(track());
    if (terminal) {
      world.trainX = world.level.distance - 300;
      world.suspension.place(world.track, world.trainX);
    }
    world.speed = 38;
    world.accelX = 200;
    world.setDriveInput(-1);
    for (let i = 0; i < 48; i++) world.step(DT);
    assert.ok(world.speed <= 38, [terminal, world.speed]);
  }
});

test('a short brake tap is gentle and sustained braking reaches the manual limit smoothly', () => {
  const world = addRiders(track());
  world.speed = 470;
  world.setDriveInput(-1);
  world.step(DT);
  world.step(DT);
  assert.ok(world.accelX > -125, world.accelX);
  let peak = 0;
  for (let i = 0; i < 48; i++) {
    world.step(DT);
    peak = Math.max(peak, -world.accelX);
  }
  assert.ok(peak >= 540 && peak <= 600, peak);
});

test('both pedals preserve horizontal momentum in flight and hand over only past the finish', () => {
  const simulate = (pedal, crossed) => {
    const world = addRiders(track());
    world.trainX = world.level.distance + (crossed ? 2 : -200);
    world.suspension.place(world.track, world.trainX);
    world.suspension.y -= 360;
    world.suspension.sample(world.track, world.trainX, 0, 0, false);
    world.speed = 510;
    world.accelX = -350;
    if (crossed) world.beginStationStop();
    world.setDriveInput(pedal);
    const startX = world.trainX;
    for (let i = 0; i < 36; i++) {
      world.step(DT);
      assert.ok(world.suspension.airborne);
      assert.equal(world.speed, 510);
      assert.equal(world.accelX, 0);
    }
    assert.ok(Math.abs(world.trainX - startX - 36 * 510 * DT) < 1e-8);
    return world.tilt;
  };
  const outcomes = [-1, 0, 1].map(pedal => simulate(pedal, false));
  assert.ok(outcomes[0] > outcomes[1] + 0.1 && outcomes[2] < outcomes[1] - 0.1, outcomes);
  assert.equal(simulate(-1, true), simulate(1, true));
});

test('throttle stays live until the finish and the automatic stop does not spend race time', () => {
  const createApproach = (pedal, remaining) => {
    const world = addRiders(track({ vehicleId: 'scooter' }));
    world.trainX = world.level.distance - remaining;
    world.suspension.place(world.track, world.trainX);
    world.speed = 280;
    world.setDriveInput(pedal);
    world.drainEvents();
    return world;
  };
  for (const pedal of [-1, 1]) {
    const world = createApproach(pedal, 140);
    for (let tick = 0; tick < 15; tick++) world.step(DT);
    assert.equal(world.terminalBrakeActive, false);
    assert.equal(Math.sign(world.speed - 280), pedal);
    assert.ok(!world.drainEvents().some(event => event.type === 'braking'));
  }
  const world = createApproach(1, 1);
  world.runTime = world.arrivalDeadline - 0.005;
  world.step(DT);
  assert.ok(world.trainX > world.level.distance);
  assert.ok(world.terminalBrakeActive && world.speed > 280);
  const crossedAt = world.runTime;
  assert.ok(crossedAt < world.arrivalDeadline);
  assert.ok(world.drainEvents().some(event => event.type === 'braking'));
  world.setDriveInput(1);
  assert.equal(world.requestJump(), false);
  for (let tick = 0; tick < 200 && world.phase === 'running'; tick++) world.step(DT);
  assert.equal(world.phase, 'arrived');
  assert.equal(world.speed, 0);
  assert.equal(world.runTime, crossedAt);
  assert.equal(world.onTime, true);
  assert.equal(world.finalCount, 1);
});

test('the suspension publishes bounded whole-step acceleration to the riders', () => {
  const rail = trackProfile();
  const suspension = new TrainSuspension(rail, 0, TRAIN);
  suspension.y = 7;
  suspension.vy = 580;
  const beforeV = suspension.vy;
  const beforeTiltV = 0.8;
  const { tiltV } = suspension.advance(rail, DT, 0, 0.19, beforeTiltV, {
    gravity: 760, mass: { totalMass: 3, comX: 0, norm: 0 }, drive: 0, accelX: 0,
  });
  assert.ok((suspension.vy - beforeV) / DT < -1900);
  assert.ok(Math.abs((tiltV - beforeTiltV) / DT) > 12);
  assert.ok(suspension.accelY >= -1800 && suspension.accelY < 0, suspension.accelY);
  assert.ok(Math.abs(suspension.angularAccel) <= 12, suspension.angularAccel);
});

test('the whole train ollies in one tick with a King on top, all Sumos, all Acrobats, or no riders', () => {
  const fixture = track({ unlockedTypes: ['thin', 'fat', 'acrobat', 'vip'] });
  for (const formation of ['vip', 'fat', 'acrobat', 'empty']) {
    const world = new World(fixture, 21);
    const role = ['vip', 'empty'].includes(formation) ? 'thin' : formation;
    for (const x of [-96, 96]) {
      assert.ok(world.launchAt(x, TRAIN.roofY - 12, 0, { free: true, typeId: role }));
      for (let i = 0; i < 40; i++) world.step(DT);
    }
    if (formation === 'vip') {
      const base = world.people[0];
      assert.ok(world.launchAt(base.p1.x, base.p1.y - 48, 0, { free: true, typeId: 'vip' }));
      for (let i = 0; i < 40; i++) world.step(DT);
      assert.equal(world.passengerLayer(world.people[2]), 2);
    }
    assert.ok(world.depart());
    if (formation === 'empty') world.people.length = 0;
    const grips = world.people.map(rider => [...rider.grips]);
    assert.ok(grips.every(links => links.length > 0));
    world.drainEvents();
    world.setJumpHeld(true);
    assert.ok(world.requestJump());
    world.step(DT);
    assert.ok(world.suspension.airborne && world.tiltV < 0, formation);
    for (let i = 0; i < 90; i++) world.step(DT);
    assert.ok(world.people.every((rider, i) => grips[i].every(grip => rider.grips.includes(grip))), formation);
    assert.deepEqual(world.drainEvents().filter(e => e.type === 'jump' || e.type === 'bridgeRun'), [{ type: 'jump' }]);
  }
});

test('a Sprinter who cannot reach the yellow deck keeps their grip through the ollie', () => {
  const deck = { x: 350, len: 260, clearY: -260, depth: 22, walkableDeck: true, sideDeck: true };
  const world = addRiders(track({ tunnels: [deck] }));
  world.trainX = 230;
  world.suspension.place(world.track, world.trainX);
  world.speed = 340;
  world.setJumpHeld(true);
  world.requestJump();
  world.step(DT);
  assert.ok(world.suspension.airborne && world.tunnelAlert?.walkableDeck);
  const grip = world.people[0].grips[0];
  for (let tick = 0; tick < 90; tick++) world.step(DT);
  assert.ok(world.trainX > deck.x);
  assert.ok(world.people[0].grips.includes(grip));
  assert.equal(world.bridgeRunCount, 0);
});
test('throttle approaches top speed and a sustained brake slows a moving train to its target', () => {
  const cases = [[1, 580], [-1, 72]];
  for (const [drive, expectedSpeed] of cases) {
    const world = addRiders(track());
    if (drive < 0) world.speed = world.level.maxSpeed * DRIVE_SPEED.coast;
    world.setDriveInput(drive);
    for (let i = 0; i < 550; i++) world.step(DT);
    assert.ok(Math.abs(world.speed - expectedSpeed) < 4, [drive, world.speed]);
    assert.ok(world.trainX > 220);
    assert.equal(world.crouchBlend, 0, 'a drive pedal never changes the crew stance');
    assert.ok(!('stamina' in world));
    if (drive < 0) {
      world.setDriveInput(0);
      for (let i = 0; i < 90; i++) world.step(DT);
      assert.equal(world.crouchBlend, 0);
      assert.ok(world.speed > expectedSpeed);
    }
  }
});

test('loading a Sumo visibly shifts compression to the wheel under their seat', () => {
  const compression = x => {
    const world = new World(track({ unlockedTypes: ['fat'], newType: 'fat' }), 21);
    world.selectSquad('fat');
    assert.equal(world.launchAt(x, TRAIN.roofY - 12), 1);
    for (let i = 0; i < 140; i++) world.step(DT);
    const [rear, front] = world.suspension.wheels;
    assert.ok(rear.contact && front.contact);
    return { difference: front.compression - rear.compression, tilt: world.tilt };
  };
  const rear = compression(-119), front = compression(119);
  assert.ok(rear.difference < -3 && front.difference > 3, [rear, front]);
  assert.ok(rear.tilt < 0 && front.tilt > 0);
});

test('a throttle pulse lifts the nose within 300 ms and a brake pulse dips it', () => {
  const world = addRiders(track());
  const tick = (input, frames) => {
    world.setDriveInput(input);
    let low = Infinity, high = -Infinity;
    for (let i = 0; i < frames; i++) {
      world.step(DT);
      low = Math.min(low, world.tilt);
      high = Math.max(high, world.tilt);
    }
    return [low * 180 / Math.PI, high * 180 / Math.PI];
  };
  tick(0, 200);
  const start = world.speed;
  tick(1, 18);
  assert.ok(world.speed - start >= 60 && world.speed - start < 85, world.speed - start);
  const [lift] = tick(1, 18);
  assert.ok(world.speed - start >= 140 && lift <= -5, JSON.stringify({ gain: world.speed - start, lift }));
  const [heldLift] = tick(1, 90);
  assert.ok(heldLift >= -22, heldLift);
  assert.ok(Math.abs(world.accelX) < 65, world.accelX);
  const peak = world.speed;
  const [, dive] = tick(-1, 44);
  assert.ok(peak - world.speed >= 75 && dive >= 2 && world.crouchBlend === 0,
    JSON.stringify({ loss: peak - world.speed, dive, crouch: world.crouchBlend }));
});

test('a full row of Sumos accelerates and launches lower than a single Sprinter', () => {
  const fixture = track({ ...LEVELS[2], vehicleId: null, distance: 4800, slopes: [], tunnels: [], terrain: [],
    ramps: [{ x: 1300, amp: 21 }], mailStops: [] });
  const results = [];
  for (const role of ['thin', 'fat']) {
    const world = new World(fixture, 24);
    world.selectSquad(role);
    for (const x of role === 'fat' ? [-124, -62, 0, 62, 124] : [0]) {
      assert.equal(world.launchAt(x, TRAIN.roofY - 10), 1);
      for (let i = 0; i < 37; i++) world.step(DT);
    }
    assert.ok(world.depart());
    world.setDriveInput(1);
    for (let i = 0; i < 36; i++) world.step(DT);
    const initial = world.speed;
    let lift = 0, launched = false;
    for (let i = 0; i < 1000 && world.trainX < 1870; i++) {
      world.step(DT);
      if (world.rampFlight) lift = Math.max(lift, world.trackY(world.trainX) - world.trainBaseY());
      if (world.drainEvents().some(event => event.type === 'rampLaunch')) launched = true;
    }
    assert.ok(launched);
    results.push({ initial, lift });
  }
  assert.ok(results[0].initial >= results[1].initial * 1.55, JSON.stringify(results));
  assert.ok(results[0].lift >= results[1].lift * 1.28 && results[1].lift > 8, JSON.stringify(results));
});

test('a structural grip warns, can recover, and releases while retaining its momentum', () => {
  const world = new World(track(), 27);
  assert.ok(world.launchAt(0, TRAIN.roofY - 12));
  for (let i = 0; i < 40; i++) world.step(DT);
  const base = world.people[0];
  assert.ok(world.launchAt(base.p1.x, base.p1.y - 48));
  for (let i = 0; i < 40; i++) world.step(DT);
  assert.ok(world.depart());
  world.step(DT);
  world.drainEvents();
  const top = world.people[1];
  const joint = top.grips.find(grip => grip.kind === 'shoulder');
  assert.equal(top.boardingLayer, 2);
  const apply = (steps, strain, crouch = false) => {
    for (let i = 0; i < steps; i++) {
      joint.strain = strain;
      world.finishPhysics(DT, crouch);
    }
    return world.drainEvents();
  };
  const warn = apply(29, 3.6);
  assert.equal(warn.filter(event => event.type === 'towerTension').length, 1);
  assert.ok(!warn.some(event => event.type === 'towerBreak') && top.grips.includes(joint));
  world.setDriveInput(-1);
  assert.ok(!apply(14, 0.6, true).some(event => event.type === 'towerBreak'));
  assert.equal(joint.tensionTime, 0);
  world.setDriveInput(1);
  assert.equal(typeof world.registerGripImpact, 'function');
  world.registerGripImpact('landing', 400);
  assert.ok(!apply(29, 3.6).some(event => event.type === 'towerBreak'));
  const before = (top.p1.x - top.p1.ox) - (top.p0.x - top.p0.ox);
  assert.equal(apply(1, 3.6).filter(event => event.type === 'towerBreak').length, 1);
  const after = (top.p1.x - top.p1.ox) - (top.p0.x - top.p0.ox);
  assert.equal(after, before, 'disconnecting a joint does not invent a throw velocity');
});

test('normal driving tension can bend and warn without silently snapping a grip', () => {
  const world = new World(track(), 75);
  world.launchAt(0, TRAIN.roofY - 12);
  for (let i = 0; i < 40; i++) world.step(DT);
  const base = world.people[0];
  world.launchAt(base.p1.x, base.p1.y - 48);
  for (let i = 0; i < 40; i++) world.step(DT);
  world.depart(); world.step(DT); world.drainEvents();
  const top = world.people[1], grip = top.grips.find(g => g.kind === 'shoulder');
  world.setDriveInput(1);
  world.accelX = 700;
  for (let i = 0; i < 200; i++) {
    world.time += DT;
    grip.strain = 3.6;
    world.finishPhysics(DT, false);
  }
  assert.ok(top.grips.includes(grip), 'ordinary acceleration never grants permission to sever a grip');
  assert.equal(grip.breakT, 0);
  assert.ok(!world.drainEvents().some(e => e.type === 'towerBreak' || e.type === 'snap'));
});

test('the launch buffer and coyote window accept one ollie just after losing rail contact', () => {
  const world = addRiders(track());
  world.step(DT);
  world.suspension.y = -180;
  world.suspension.vy = -200;
  world.suspension.sample(world.track, world.trainX, world.tilt, world.tiltV, false, world.speed);
  for (let i = 0; i < 10; i++) world.step(DT);
  world.requestJump();
  world.step(DT);
  assert.equal(world.lastJumpAt, world.time);
  assert.ok(world.suspension.vy < -190 && world.tiltV < 0);
  world.requestJump();
  for (let i = 0; i < 31; i++) world.step(DT);
  assert.equal(world.drainEvents().filter(event => event.type === 'jump').length, 1);

  const late = addRiders(track());
  late.suspension.y = -240;
  late.suspension.sample(late.track, late.trainX, late.tilt, late.tiltV, false, late.speed);
  late.requestJump();
  for (let i = 0; i < 20; i++) late.step(DT);
  assert.ok(!late.drainEvents().some(event => event.type === 'jump'));
});

test('a tapped ollie clears small rocks and a held ollie reaches cruising jump height', () => {
  for (const hold of [false, true]) {
    const world = addRiders(track());
    world.speed = 300;
    const base = world.trainBaseY();
    world.setJumpHeld(hold);
    world.requestJump();
    world.step(DT);
    assert.ok(world.suspension.airborne);
    let rise = 0, clearance = 0, clean = 0;
    for (let tick = 0; tick < 150; tick++) {
      const before = world.speed;
      world.step(DT);
      rise = Math.max(rise, base - world.trainBaseY());
      if (world.suspension.airborne) {
        clearance = Math.max(clearance, Math.min(...world.suspension.wheels.map(wheel => wheel.clearance)));
      }
      if (world.suspension.landingKind === 'clean') {
        clean++;
        assert.ok(Math.abs(world.speed - before) < 3, 'touchdown starts the boost without a velocity step');
      }
    }
    assert.equal(clean, 1);
    if (hold) assert.ok(clearance >= 70 && rise <= 90, [clearance, rise]);
    else assert.ok(clearance >= 30 && clearance <= 42, clearance);
  }
});

test('a six-Sumo formation still clears both wheels by 30 px tapped and 70 px held', () => {
  for (const hold of [false, true]) {
    const world = new World(track({ maxPop: 6, unlockedTypes: ['fat'], newType: 'fat' }), 21);
    for (const x of [-152, -92, -34, 26, 86, 146]) {
      assert.equal(world.launchAt(x, TRAIN.roofY - 12, 0, { typeId: 'fat' }), 1);
      for (let tick = 0; tick < 150; tick++) world.step(DT);
    }
    assert.ok(world.depart());
    assert.equal(world.departCount, 6);
    world.speed = 300;
    world.setJumpHeld(hold);
    world.requestJump();
    world.step(DT);
    assert.ok(world.suspension.airborne);
    let clearance = 0;
    for (let tick = 0; tick < 120 && world.suspension.airborne; tick++) {
      const [rear, front] = world.suspension.wheels;
      clearance = Math.max(clearance, Math.min(rear.clearance, front.clearance));
      world.step(DT);
    }
    assert.ok(clearance >= (hold ? 70 : 30), [hold, clearance]);
    assert.equal(world.onBoardCount(), 6);
  }
});

test('a rear Sumo holds a 15 to 35 degree rear-wheel manual on the S3 route', () => {
  const world = new World('s3', 21);
  assert.equal(world.launchAt(-world.vehicle.halfW - world.vehicle.tailW / 2, world.vehicle.tailY, 0, { typeId: 'fat' }), 1);
  for (let tick = 0; tick < 35; tick++) world.step(DT);
  assert.ok(world.depart());
  let stretch = 0, longest = 0;
  for (let tick = 0; tick < 15 / DT && world.phase === 'running'; tick++) {
    const pitch = -world.tilt * 180 / Math.PI;
    world.setDriveInput(pitch > 32 ? -1 : pitch > 20 ? 0 : 1);
    world.step(DT);
    const [rear, front] = world.suspension.wheels;
    const noseUp = -world.tilt * 180 / Math.PI;
    stretch = rear.contact && !front.contact && !world.suspension.bottomedOut && noseUp >= 15 && noseUp <= 35 ? stretch + 1 : 0;
    longest = Math.max(longest, stretch);
  }
  assert.ok(longest * DT >= 0.20, longest * DT);
});

test('ground pitch pedals build pressure over 80 ms and reverse without a stale torque command', () => {
  const world = addRiders(track());
  world.setDriveInput(1);
  world.step(DT);
  assert.ok(world.suspension.groundDrive > 0 && world.suspension.groundDrive < 0.12);
  for (let i = 1; i < 9; i++) world.step(DT);
  assert.ok(world.suspension.groundDrive < 1);
  world.step(DT);
  assert.equal(world.suspension.groundDrive, 1);
  world.setDriveInput(-1);
  world.step(DT);
  assert.ok(world.suspension.groundDrive < 0 && world.suspension.groundDrive > -0.12);
});

test('raising the center of mass adds outward torque at the same rear-wheel contact', () => {
  const rail = trackProfile();
  const vehicle = new World('s1').vehicle;
  const tilt = -50 * Math.PI / 180;
  const angularSpeed = comY => {
    const x = 1000;
    const suspension = new TrainSuspension(rail, x, vehicle);
    suspension.y = -suspension.wheels[0].offset * Math.sin(tilt) - 26 * Math.cos(tilt) + 12;
    suspension.sample(rail, x, tilt, 0, false);
    assert.deepEqual(suspension.wheels.map(wheel => wheel.contact), [true, false]);
    const pose = suspension.advance(rail, DT, x, tilt, 0, {
      gravity: 760, mass: { totalMass: 4, comX: 0, comY, norm: 0 }, drive: 0, motor: 0,
    });
    return pose.tiltV;
  };
  assert.ok(angularSpeed(-225) < angularSpeed(-85) - 0.02);
});

test('a high rear tower tips faster after the pivot, but an early counter-pedal restores both wheels', () => {
  const level = {
    ...LEVELS[0], id: 'pivot_fixture', distance: 6000,
    slopes: [], ramps: [], tunnels: [], terrain: [], mailStops: [],
  };
  const trial = (count, switchAt, pedal) => {
    const world = new World(level, 1097);
    for (let i = 0; i < count; i++) {
      const support = world.people.at(-1);
      assert.ok(world.launchAt(support ? support.p1.x : -18, support ? support.p1.y - 48 : world.vehicle.roofY - 12));
      for (let tick = 0; tick < 42; tick++) world.step(DT);
    }
    assert.ok(world.depart());
    const centerY = world.massStats().comY;
    const spin = {};
    let switchedAt = -1, recovered = false, peak = 0;
    for (let i = 0; i < 430 && world.phase === 'running'; i++) {
      if (switchedAt < 0 && -world.tilt * 180 / Math.PI >= switchAt) switchedAt = i;
      world.setDriveInput(switchedAt < 0 ? 1 : !recovered ? pedal : 0);
      world.step(DT);
      const degrees = -world.tilt * 180 / Math.PI;
      peak = Math.max(peak, degrees);
      for (const angle of [70, 75, 80]) if (degrees >= angle) spin[angle] ??= -world.tiltV;
      recovered ||= switchedAt >= 0 && i > switchedAt + 30 && degrees < 30 &&
        world.suspension.wheels.every(wheel => wheel.contact);
    }
    return { centerY, phase: world.phase, peak, spin, recovered };
  };
  const low = trial(1, 8, 0);
  const high = trial(4, 48, 0);
  const rescued = trial(4, 36, -1);
  assert.ok(low.recovered && low.peak < 38, low);
  assert.ok(high.centerY < low.centerY - 30, [high.centerY, low.centerY]);
  assert.equal(high.phase, 'crashed');
  assert.ok(high.spin[80] > high.spin[75] && high.spin[80] > 0.30, high.spin);
  assert.ok(rescued.recovered && rescued.phase === 'running' && rescued.peak < 60, rescued);
});

test('a flat clean landing delivers its 12 percent boost over one quarter second', () => {
  const rail = trackProfile();
  const suspension = new TrainSuspension(rail, 1000, TRAIN);
  const from = 500;
  let x = 1000, tilt = 0, tiltV = 0, speed = from;
  const step = () => {
    const pose = suspension.advance(rail, DT, x, tilt, tiltV, {
      gravity: 760, mass: { totalMass: 0, comX: 0, norm: 0 }, drive: 0, speed, motor: 0,
    });
    ({ x, tilt, tiltV, speed } = pose);
    return pose;
  };
  suspension.y = -26.5;
  suspension.vy = 55;
  suspension.airTime = 0.25;
  suspension.airClearance = 22;
  suspension.sample(rail, x, tilt, tiltV, false, speed);
  for (let i = 0; i < 4 && !suspension.landingKind; i++) step();
  assert.equal(suspension.landingKind, 'clean');
  assert.ok(speed - from < 1);
  for (let i = 1; i <= 30; i++) {
    const pose = step();
    assert.ok(pose.accelX >= 0 && pose.accelX < 370, pose.accelX);
    if (i === 15) assert.ok(speed - from > 27 && speed - from < 33, speed);
  }
  assert.ok(Math.abs(speed - 1.12 * from) < 0.5, speed);
  assert.equal(suspension.landingResponse, null);
  step();
  assert.ok(Math.abs(speed - 1.12 * from) < 0.5, speed);
});

test('landing angle separates speed preservation, hard hits and wrecks', () => {
  const rail = trackProfile();
  for (const [degrees, kind, crash] of [[25, 'normal', false], [45, 'hard', false], [87, null, true]]) {
    const tilt = degrees * Math.PI / 180;
    const suspension = new TrainSuspension(rail, 1000, TRAIN);
    suspension.y = -Math.sin(tilt) * suspension.wheels[1].offset - Math.cos(tilt) * 26 - 1;
    suspension.vy = 220;
    suspension.airTime = 0.25;
    suspension.airClearance = 22;
    suspension.sample(rail, 1000, tilt, 0, false, 450);
    const { speed } = suspension.advance(rail, DT, 1000, tilt, 0, {
      gravity: 760, mass: { totalMass: 1, comX: 0, norm: 0 }, drive: 0, speed: 450, motor: 0,
    });
    assert.equal(suspension.landingKind, kind);
    assert.equal(suspension.crashed, crash);
    if (kind === 'normal') assert.equal(speed, 450);
    if (kind === 'hard') {
      assert.ok(speed > 447, speed);
      let loss = 0;
      for (let i = 0; i < 30; i++) {
        const delta = suspension.stepLandingResponse(DT, true, true);
        assert.ok(delta <= 0 && delta / DT > -900);
        loss -= delta;
      }
      assert.ok(loss > 80 && loss < 112, loss);
      assert.equal(suspension.landingResponse, null);
    }
  }
});

test('holding duck before a clean 15 degree landing pays and credits the clock once', () => {
  for (const duration of [0.10, 0.16]) {
    const world = addRiders(track());
    const suspension = world.suspension;
    world.setCrouching(true);
    world.time += duration;
    world.trainX = 1200;
    world.speed = 450;
    world.tilt = 15 * Math.PI / 180;
    suspension.place(world.track, world.trainX);
    suspension.y = -Math.sin(world.tilt) * suspension.wheels[1].offset -
      Math.cos(world.tilt) * suspension.wheelReach - 1;
    suspension.vy = 220;
    suspension.airTime = 0.25;
    suspension.airClearance = 22;
    suspension.airRotation = 2 * Math.PI + 0.04;
    suspension.sample(world.track, world.trainX, world.tilt, 0, false, world.speed);
    world.step(DT);
    const braced = duration >= 0.15;
    assert.equal(suspension.landingKind, braced ? 'clean' : 'normal');
    assert.equal(world.stationScore().stunts ?? 0, braced ? 13 : 0);
    assert.equal(world.stuntTime, braced ? 1.5 : 0);
    assert.deepEqual(world.drainEvents().filter(event => event.type === 'stunt').map(event => event.gain),
      braced ? [3, 10] : []);
    for (let i = 0; i < 12; i++) world.step(DT);
    assert.equal(world.stationScore().stunts ?? 0, braced ? 13 : 0);
  }
});

test('rigid rail impacts keep the raw speed change but cap longitudinal force in the rider solver', () => {
  const poses = acceleration => {
    const world = linkedWorld();
    world.accelX = acceleration;
    for (let i = 0; i < 12; i++) world.stepPhysics(DT, false);
    return world.people.map(({ p0, p1 }) => [p0, p1]);
  };
  assert.deepEqual(poses(15000), poses(900));
  assert.deepEqual(poses(-15000), poses(-900));
});

test('both air pedals stop rotating within 100 ms of release and retain the stopped angle', () => {
  for (const pedal of [-1, 1]) {
    const rail = trackProfile();
    const suspension = new TrainSuspension(rail, 1000, TRAIN);
    suspension.y = -5000;
    suspension.sample(rail, 1000, 0, 0, false);
    let x = 1000, tilt = 0, tiltV = 0, speed = 300;
    const step = drive => {
      ({ x, tilt, tiltV, speed } = suspension.advance(rail, DT, x, tilt, tiltV, {
        gravity: 760, mass: { totalMass: 0, comX: 0, norm: 0 }, drive, speed, motor: 0,
      }));
      assert.ok(suspension.airborne);
    };
    for (let i = 0; i < 230; i++) step(pedal);
    const before = -pedal * tiltV;
    assert.ok(before > 4.7 && before <= 5, before);
    for (let i = 0; i < 12; i++) {
      step(0);
      assert.ok(-pedal * tiltV >= 0, 'the brake must not reverse rotation');
    }
    assert.equal(tiltV, 0);
    const stoppedAngle = tilt;
    for (let i = 0; i < 8; i++) step(0);
    assert.equal(tilt, stoppedAngle);
    assert.equal(speed, 300);
  }
});

test('a detached rider sheds forward speed, lands upright and fades out on the track', () => {
  const world = addRiders(track());
  const rider = world.people[0];
  world.speed = 590;
  for (const part of [rider.p0, rider.p1]) {
    part.x += 340;
    part.ox = part.x - 24;
    part.oy = part.y + 8;
  }
  world.finishPhysics(DT, false);
  assert.ok(rider.fallen && rider.fallMotion);
  const fall = rider.fallMotion, startX = fall.x, startY = fall.y;
  let highest = startY;
  for (let i = 0; i < 180; i++) {
    world.step(DT);
    highest = Math.min(highest, fall.y);
  }
  assert.ok(fall.x - startX > 0 && fall.x - startX < 52);
  assert.ok(startY - highest < 5);
  assert.ok(fall.landed && Math.abs(fall.lean) < 0.35);
  assert.equal(fall.alpha, 0);
  assert.equal(world.fallenTotal, 1);
});

test('neutral air controls never level the coach or change horizontal momentum', () => {
  const rail = trackProfile();
  const suspension = new TrainSuspension(rail, 1000, TRAIN);
  suspension.y = -195;
  suspension.vy = 120;
  suspension.sample(rail, 1000, 0.46, 0, false, 360);
  const pose = suspension.advance(rail, DT, 1000, 0.46, 0, {
    gravity: 760, mass: { totalMass: 4, comX: -82, norm: -0.51 }, drive: 0, speed: 360, motor: 580,
  });
  assert.equal(pose.tilt, 0.46);
  assert.equal(pose.tiltV, 0);
  assert.equal(pose.speed, 360);
  assert.equal(pose.x, 1003);
  assert.ok(Math.abs(suspension.vy - (120 + 760 * 1.20 * DT)) < 1e-9);
});

test('the S14 train can drive from the station, rotate fully and land under player countersteer', () => {
  const world = new World('s14', 21);
  assert.ok(world.launchAt(0, world.vehicle.roofY - 12));
  for (let i = 0; i < 65; i++) world.step(DT);
  assert.ok(world.depart());
  const gap = world.track.features.find(feature => feature.kind === 'gap' && feature.drop);
  assert.ok(gap);
  let rotation = 0, peak = 0, accepted = false, released = false, landed = false, requested = false;
  for (let tick = 0; tick < 2100 && world.phase === 'running'; tick++) {
    if (!requested && world.trainX >= gap.x - 70) {
      requested = true;
      world.setJumpHeld(true);
      world.requestJump();
    }
    if (!requested) driveRoute(world);
    else {
      world.setJumpHeld(true);
      if (rotation >= 2 * Math.PI - 0.14) released = true;
      world.setDriveInput(released ? 0 : accepted ? -1 : 1);
    }
    const previous = world.tilt;
    world.step(DT);
    accepted ||= world.drainEvents().some(event => event.type === 'jump');
    if (!accepted) continue;
    const delta = world.tilt - previous;
    rotation += Math.atan2(Math.sin(delta), Math.cos(delta));
    peak = Math.max(peak, rotation);
    if (world.suspension.landed && world.trainX > gap.x + gap.len - 145) {
      landed = true;
      break;
    }
  }
  assert.ok(peak >= 2 * Math.PI && landed, [peak, rotation, world.phase]);
  assert.ok(world.phase === 'running' && Math.abs(world.tilt) < 0.35);
  world.setDriveInput(0);
  let bothWheels = false;
  for (let tick = 0; tick < 72 && world.phase === 'running'; tick++) {
    world.step(DT);
    bothWheels ||= world.suspension.wheels.every(wheel => wheel.contact);
  }
  assert.ok(bothWheels && world.phase === 'running');
});

test('a scooter can earn a full flip and clean landing on the first S1 ramp', () => {
  const world = new World('s1', 1097);
  assert.ok(world.launchAt(0, world.vehicle.roofY - 12));
  for (let i = 0; i < 70; i++) world.step(DT);
  assert.ok(world.depart());
  let requested = false, accepted = false, rotation = 0, landed = false;
  for (let i = 0; i < 480 && world.phase === 'running'; i++) {
    if (!requested && world.trainX >= world.level.ramps[0].x + 11) {
      requested = true;
      world.requestJump();
    }
    world.setJumpHeld(requested);
    world.setDriveInput(!accepted || Math.abs(rotation) < 6.08 ? 1 : 0);
    const previous = world.tilt;
    world.step(DT);
    for (const event of world.drainEvents()) {
      if (event.type === 'jump') accepted = true;
      if (accepted && event.type === 'rampLand') landed = event.kind === 'clean';
    }
    if (accepted) {
      const delta = world.tilt - previous;
      rotation += Math.atan2(Math.sin(delta), Math.cos(delta));
    }
    if (landed) break;
  }
  assert.ok(landed && Math.abs(rotation) >= 2 * Math.PI);
  assert.equal(world.stationScore().stunts, 13);
  assert.equal(world.stuntTime, 1.5);
  assert.equal(world.onBoardCount(), 1);
});

test('crate hitstop uses 25 ms and upgrades to a tower break without stacking clocks', () => {
  const clock = new TowerImpactClock();
  assert.equal(typeof clock.triggerCrate, 'function');
  assert.ok(clock.triggerCrate());
  assert.ok(!clock.triggerCrate());
  assert.equal(clock.advance(0.020), 0);
  assert.ok(Math.abs(clock.advance(0.010) - 0.005) < 1e-9);
  assert.ok(clock.trigger());
  assert.equal(clock.hold, 0.055);
  assert.equal(clock.slow, 0.12);
  assert.ok(!clock.triggerCrate());
});

test('a wreck replaces existing hitstop with a two-frame freeze and 250 ms of slow motion', () => {
  const clock = new TowerImpactClock();
  clock.trigger();
  clock.triggerWreck();
  assert.equal(clock.advance(0.033), 0);
  assert.ok(clock.active);
  assert.ok(Math.abs(clock.advance(0.25) - 0.25 * 0.35) < 1e-9);
  assert.ok(!clock.active);
  assert.equal(clock.advance(0.04), 0.04);
});

test('jump aliases and multiple pointers expose the held state without adding auto-repeat', () => {
  assert.equal(typeof webInput.readJumpInput, 'function');
  for (const code of ['Space', 'KeyW', 'ArrowUp']) assert.ok(webInput.readJumpInput(new Set([code]), new Map()));
  const pointers = new Map([[1, 'boost'], [2, 'jump']]);
  assert.ok(webInput.readJumpInput(new Set(), pointers));
  pointers.delete(2);
  assert.ok(!webInput.readJumpInput(new Set(), pointers));
});

test('duck, release and wood impacts synthesize distinct, finite non-silent PCM and respect mute', () => {
  const played = [];
  const ctx = { sampleRate: 22050, destination: {},
    createBuffer: (_, length) => { const data = new Float32Array(length); return { data, getChannelData: () => data }; },
    createBufferSource: () => ({ connect() {}, start() { played.push(this.buffer.data); } }),
  };
  const audio = new AudioEngine({ createAudioContext: () => ctx, now: () => 1000, vibrate() {} });
  audio.init();
  assert.equal(typeof audio.duck, 'function');
  assert.equal(typeof audio.crateCrack, 'function');
  audio.duck(); audio.duckRelease(); audio.crateCrack();
  assert.equal(played.length, 3);
  for (const data of played) {
    assert.ok(data.every(Number.isFinite));
    assert.ok(Math.sqrt(data.reduce((s, v) => s + v * v, 0) / data.length) > 0.005);
    assert.ok(data.every(v => Math.abs(v) < 1));
  }
  assert.notDeepEqual(played[0], played[1]);
  assert.notDeepEqual(played[1], played[2]);
  audio.muted = true;
  audio.duck(); audio.duckRelease(); audio.crateCrack();
  assert.equal(played.length, 3);
});

test('coach ollie and landing deformation expire', () => {
  const stage = new StageRenderer();
  stage.hop();
  stage.fxTime += 0.033;
  assert.equal(stage.springShape(), -0.045);
  stage.fxTime += 0.075;
  assert.ok(stage.springShape() > 0.079 && stage.springShape() <= 0.08);
  stage.fxTime += 0.10;
  assert.equal(stage.springShape(), 0);
  stage.land(310);
  assert.equal(stage.springShape(), -0.06);
  stage.reduceMotion = true;
  assert.equal(stage.springShape(), 0);
});

test('wheel effects follow traction and emit landing dust once per touching wheel', () => {
  const world = addRiders(track());
  const stage = new StageRenderer();
  const [rear, front] = world.suspension.wheels;
  rear.contact = true;
  front.contact = false;
  stage.land(310, world);
  assert.equal(stage.sparks.filter(p => p.kind === 'mist' && p.vx < 0).length, 4);
  assert.equal(stage.sparks.filter(p => p.kind === 'mist' && p.vx > 0).length, 0);
  front.contact = true;
  stage.updateFx(DT, world);
  stage.updateFx(DT, world);
  assert.equal(stage.sparks.filter(p => p.kind === 'mist' && p.vx > 0).length, 4);
  assert.equal(stage.sparks.filter(p => p.kind === 'mist').length, 8);

  world.setDriveInput(1);
  stage.tractionBurst(world, false);
  assert.equal(stage.smoke.filter(p => p.white).length, 5);
  world.trainX += 12;
  stage.updateFx(DT, world);
  assert.ok(stage.wheelRoll[0] > stage.wheelRoll[1]);

  world.setDriveInput(-1);
  stage.tractionBurst(world, true);
  assert.equal(stage.sparks.filter(p => p.kind === 'dot').length, 8);
  const brakeAngles = [...stage.wheelRoll];
  world.trainX += 12;
  stage.updateFx(DT, world);
  assert.deepEqual(stage.wheelRoll, brakeAngles);
});

test('a rock impact gives only a short vertical camera kick and keeps reduced motion still', () => {
  const world = addRiders(track());
  const stage = new StageRenderer();
  assert.equal(typeof stage.railImpact, 'function');
  stage.railImpact(world, 90, -4);
  stage.updateCamera(0.03, world, 1);
  assert.equal(stage.camera.x, 0);
  assert.ok(stage.camera.y > 0 && stage.camera.y <= 3);
  stage.updateCamera(1, world, 1);
  assert.ok(Math.abs(stage.camera.y) < 0.01);
  stage.reduceMotion = true;
  stage.railImpact(world, 90, -4);
  stage.updateCamera(0.03, world, 1);
  assert.ok(Math.abs(stage.camera.y) < 0.01);
});

test('impact permission expires after 350 ms and never carries old strain into a future shock', () => {
  const world = linkedWorld(), top = world.people[1];
  const grip = top.grips.find(g => g.kind === 'shoulder');
  assert.ok(!world.registerGripImpact('accelerate', 900));
  assert.ok(!world.registerGripImpact('slope', 760));
  assert.ok(!world.registerGripImpact('landing', NaN));
  assert.ok(world.registerGripImpact('landing', 400));
  const began = world.time;
  for (let i = 0; i < 30; i++) {
    world.time += DT; grip.strain = 1.2; world.finishPhysics(DT, false);
  }
  assert.ok(grip.breakT > 0 && top.grips.includes(grip));
  world.time = began + 0.351;
  grip.strain = 6;
  world.finishPhysics(DT, false);
  assert.ok(top.grips.includes(grip));
  assert.equal(grip.breakT, 0);
  assert.equal(world.gripImpactFor(top), null);
});

test('a local impact can break its own overloaded tower without unlocking the other tower', () => {
  const world = linkedWorld(), hit = world.people[1], safe = world.people[3];
  const hitGrip = hit.grips.find(g => g.kind === 'shoulder');
  const safeGrip = safe.grips.find(g => g.kind === 'shoulder');
  world.registerGripImpact('bridge', 400, hit);
  for (let i = 0; i < 40; i++) {
    world.time += DT;
    hitGrip.strain = safeGrip.strain = 3.6;
    world.finishPhysics(DT, false);
  }
  assert.ok(!hit.grips.includes(hitGrip));
  assert.ok(safe.grips.includes(safeGrip));
  assert.deepEqual(world.drainEvents().filter(e => e.type === 'towerBreak').map(e => [e.riderId, e.reason]), [[hit.id, 'bridge']]);
});

test('ducking unloads a warned joint inside the impact window before it breaks', () => {
  const world = linkedWorld(), top = world.people[1], grip = top.grips.find(g => g.kind === 'shoulder');
  world.registerGripImpact('landing', 400);
  for (let i = 0; i < 18; i++) { world.time += DT; grip.strain = 2.1; world.finishPhysics(DT, false); }
  assert.ok(grip.breakT > 0 && top.grips.includes(grip));
  world.setCrouching(true);
  for (let i = 0; i < 30; i++) { world.time += DT; grip.strain = 0.6; world.finishPhysics(DT, true); }
  assert.ok(top.grips.includes(grip));
  assert.equal(grip.breakT, 0);
  assert.equal(grip.tensionTime, 0);
});

test('actual high-speed braking only arms a snap while unbraced', () => {
  for (const crouch of [false, true]) {
    const world = addRiders(track());
    world.speed = 520; world.setDriveInput(-1); world.setCrouching(crouch);
    for (let i = 0; i < 12; i++) world.step(DT);
    assert.ok(!world.gripImpact);
    for (let i = 0; i < 36; i++) world.step(DT);
    assert.equal(world.gripImpact?.reason ?? null, crouch ? null : 'brake');
  }
});

test('a real heavy touchdown arms the impact window but a low clean landing does not', () => {
  for (const [height, speed, heavy] of [[-100, 440, true], [-28, 100, false]]) {
    const world = addRiders(track());
    world.suspension.y = height; world.suspension.vy = speed;
    world.suspension.sample(world.track, world.trainX, world.tilt, world.tiltV, false, world.speed);
    let landed = false;
    for (let i = 0; i < 90 && !landed; i++) { world.step(DT); landed = world.suspension.landed; }
    assert.ok(landed);
    assert.equal(world.gripImpact?.reason ?? null, heavy ? 'landing' : null);
  }
});

test('a shoulder rider bends after a nudge and springs back toward an upright pose', () => {
  const world = new World(track({ unlockedTypes: ['thin', 'fat'] }), 77);
  world.squadFilter = 'fat'; world.launchAt(0, TRAIN.roofY - 12);
  for (let i = 0; i < 40; i++) world.step(DT);
  const base = world.people[0];
  world.squadFilter = 'thin'; world.launchAt(base.p1.x, base.p1.y - 48);
  for (let i = 0; i < 40; i++) world.step(DT);
  world.depart(); world.drainEvents();
  const top = world.people[1];
  top.p1.x += 16; top.p1.ox += 16;
  let initial = 0, late = 0;
  for (let i = 0; i < 360; i++) {
    world.step(DT);
    const angle = Math.abs(Math.atan2(top.p1.x - top.p0.x, top.p0.y - top.p1.y) + world.tilt);
    if (i < 40) initial = Math.max(initial, angle);
    if (i > 240) late = Math.max(late, angle);
  }
  assert.ok(initial > 0.3, initial);
  assert.ok(late < 0.25 && late < initial * 0.5, { initial, late });
  assert.ok(!world.drainEvents().some(event => event.type === 'towerBreak'));
});

test('v7.4 grades, paid gold and unlocks survive the impact-physics score rebalance', () => {
  const old = { scoreVersion: 15, unlockedIdx: 16, tickets: 321,
    bestByLevel: { s8: 47, s9: 58, s16: 58, s17: 73 },
    rankByLevel: { s8: 'B', s9: 'A', s16: 'B', s17: 'A' },
    bestRewardByLevel: { s8: 45, s9: 90, s16: 45, s17: 90 }, ownedRiderSkins: ['express_cap'] };
  const store = new ProgressStore({ get: () => old, set() {} });
  assert.equal(store.data.scoreVersion, 19);
  for (const [id, grade] of Object.entries(old.rankByLevel)) {
    const level = LEVELS.find(item => item.id === id), rank = grade === 'B' ? 0 : 1;
    assert.equal(store.data.bestByLevel[id], level.targets[rank]);
    assert.equal(store.data.rankByLevel[id], grade);
    assert.equal(store.data.bestRewardByLevel[id], old.bestRewardByLevel[id]);
  }
  assert.equal(store.wallet(), 321);
  assert.equal(store.data.unlockedIdx, 16);
  assert.ok(store.data.ownedRiderSkins.includes('express_cap'));
});

test('legal high towers keep every connection through normal acceleration and ordinary hills', () => {
  for (const grade of [0, 0.20]) for (const foundation of ['thin', 'fat']) {
    const level = { ...LEVELS[2], id: 'quiet_tower', vehicleId: null, distance: 12000, maxPop: 6,
      terrain: [], ramps: [], tunnels: [], slopes: grade ? [{ x: 450, len: 1800, grade }] : [], mailStops: [], mailX: 0 };
    const world = new World(level, 79);
    let top;
    for (let layer = 0; layer < 5; layer++) {
      world.squadFilter = layer ? 'thin' : foundation;
      assert.ok(world.launchAt(top?.p1.x ?? 0, top ? top.p1.y - 48 : TRAIN.roofY - 12));
      top = world.people.at(-1);
      for (let i = 0; i < 35; i++) world.step(DT);
    }
    world.depart(); world.drainEvents();
    const joints = world.people.map(p => p.grips.length);
    for (let i = 0; i < 8 / DT; i++) {
      world.setDriveInput(i < 1.3 / DT ? 1 : 0);
      world.step(DT);
      assert.ok(!world.drainEvents().some(e => e.type === 'towerBreak' || e.type === 'snap'), [grade, foundation, i]);
    }
    assert.deepEqual(world.people.map(p => p.grips.length), joints);
    assert.equal(world.fallenTotal, 0);
  }
});

test('long towers remain laterally steady during a held duck and recover their height on release', () => {
  for (const [foundation, layers, x] of [['thin', 5, 0], ['fat', 5, 60], ['thin', 7, 0]]) {
    const level = track({ distance: 12000, maxPop: layers, unlockedTypes: ['thin', 'fat'] });
    const world = new World(level, 79);
    let top;
    for (let layer = 1; layer <= layers; layer++) {
      world.squadFilter = layer === 1 ? foundation : 'thin';
      assert.ok(world.launchAt(top?.p1.x ?? x, top ? top.p1.y - 48 : TRAIN.roofY - 12));
      top = world.people.at(-1);
      for (let i = 0; i < 35; i++) world.step(DT);
    }
    assert.ok(world.depart());
    world.speed = world.level.maxSpeed * DRIVE_SPEED.coast;
    for (let i = 0; i < 160; i++) world.step(DT);
    assert.equal(top.boardingLayer, layers);
    const standingY = top.p1.y;
    const base = world.people[0];
    let left = Infinity, right = -Infinity;
    world.setCrouching(true);
    for (let i = 0; i < 6 / DT; i++) {
      world.step(DT);
      if (i >= 24) {
        const lean = top.p1.x - base.p0.x;
        left = Math.min(left, lean);
        right = Math.max(right, lean);
      }
    }
    const sway = right - left;
    const duckedY = top.p1.y;
    assert.ok(sway < 8, JSON.stringify({ foundation, layers, sway }));
    assert.ok(duckedY - standingY > 50, { standingY, duckedY });
    world.setCrouching(false);
    for (let i = 0; i < 160; i++) world.step(DT);
    assert.ok(duckedY - top.p1.y > 45, top.p1.y);
    assert.equal(world.onBoardCount(), layers);
    assert.equal(world.people.filter(rider => rider.grips.some(grip => grip.kind === 'shoulder')).length, layers - 1);
    assert.ok(!world.drainEvents().some(event => ['towerBreak', 'snap'].includes(event.type)));
  }
});

test('duck travel propagates up the tower and releases with a small overshoot', () => {
  const world = linkedWorld();
  const [base, top] = world.people;
  world.setCrouching(true);
  const pressTick = { base: 0, top: 0 };
  for (let tick = 1; tick <= 48; tick++) {
    world.step(DT);
    if (!pressTick.base && base.stanceBlend >= 0.999) pressTick.base = tick;
    if (!pressTick.top && top.stanceBlend >= 0.999) pressTick.top = tick;
  }
  assert.ok(pressTick.base * DT >= 0.15 && pressTick.base * DT <= 0.18, pressTick);
  assert.ok((pressTick.top - pressTick.base) * DT >= 0.025 && (pressTick.top - pressTick.base) * DT <= 0.034, pressTick);
  world.setCrouching(false);
  let releaseTime, rebound = 0;
  for (let tick = 1; tick <= 132; tick++) {
    world.step(DT);
    if (!releaseTime && base.stanceBlend <= 0) releaseTime = tick * DT;
    rebound = Math.max(rebound, -base.stanceBlend);
  }
  assert.ok(releaseTime >= 0.25 && releaseTime <= 0.28, releaseTime);
  assert.ok(rebound > 0.075 && rebound < 0.085, rebound);
  assert.equal(base.stanceBlend, 0);
  assert.equal(top.stanceBlend, 0);
});

test('longer duck strokes take longer at the same compression and extension speeds', () => {
  const world = linkedWorld();
  const thin = TYPE_MAP.thin, king = TYPE_MAP.vip;
  const thinTravel = thin.bone * thin.crouchShrink, kingTravel = king.bone * king.crouchShrink;
  const near = (value, expected) => assert.ok(Math.abs(value - expected) < 1e-7, [value, expected]);
  const start = world.time;
  world.setCrouching(true);
  for (let i = 0; i < 6; i++) world.step(DT);
  const compressed = 0.05 * 68;
  near(world.crouchAt(world.time, thin) * thinTravel, compressed);
  near(world.crouchAt(world.time, king) * kingTravel, compressed);
  assert.equal(world.crouchAt(start + 0.18, thin), 1);
  assert.ok(world.crouchAt(start + 0.18, king) < 1);

  const shortRelease = world.time;
  world.setCrouching(false);
  world.step(DT);
  near(world.crouchAt(shortRelease + 0.025, thin) * thinTravel, compressed - 0.025 * 45);
  near(world.crouchAt(shortRelease + compressed / 45, thin), 0);
  assert.ok(world.crouchAt(shortRelease + 0.10, thin) < 0);

  world.setCrouching(true);
  for (let i = 0; i < 40; i++) world.step(DT);
  const fullRelease = world.time;
  world.setCrouching(false);
  world.step(DT);
  near((1 - world.crouchAt(fullRelease + 0.025, thin)) * thinTravel, 0.025 * 45);
  near((1 - world.crouchAt(fullRelease + 0.025, king)) * kingTravel, 0.025 * 45);
  assert.ok(world.crouchAt(fullRelease + 0.10, thin) > 0);
  near(world.crouchAt(fullRelease + thinTravel / 45, thin), 0);
  assert.ok(world.crouchAt(fullRelease + thinTravel / 45, king) > 0);
});

test('a wheel really striking a rock arms the gate while a gentle crossing does not', () => {
  for (const [speed, hard] of [[200, false], [500, true]]) {
    const world = addRiders(track({ distance: 12000, terrain: [{ kind: 'rock', x: 1000, len: 65, height: 16 }] }));
    world.trainX = 700; world.speed = speed;
    world.suspension.place(world.track, 700);
    world.suspension.sample(world.track, 700, 0, 0, false, speed);
    let hits = 0, gated = false;
    for (let i = 0; i < 900 && world.trainX < 1250; i++) {
      world.step(DT);
      hits += world.drainEvents().filter(e => e.type === 'rockBump').length;
      gated ||= world.gripImpact?.reason === 'rock';
    }
    assert.equal(gated, hard);
    assert.equal(hits, hard ? 1 : 0);
  }
});

test('a bridge collision arms only its struck rider and keeps the other column attached', () => {
  const world = linkedWorld(), left = world.people[1], right = world.people[3];
  world.level = { ...world.level, tunnels: [{ x: world.trainX + 70, len: 100, clearY: -230 }] };
  world.stepPhysics(DT, false);
  assert.equal(world.gripImpactFor(right)?.reason, 'bridge');
  assert.equal(world.gripImpactFor(left), null);
  assert.ok(left.grips.length > 0);
  assert.ok(world.drainEvents().some(e => e.type === 'bonk'));
});

test('royal elbows arm their two riders without giving the Sumo bases a global snap window', () => {
  const world = new World({ ...LEVELS[9], vehicleId: null, terrain: [], ramps: [], slopes: [], tunnels: [] }, 80);
  for (const x of [-80, 80]) {
    world.squadFilter = 'fat'; world.launchAt(x, TRAIN.roofY - 12);
    for (let i = 0; i < 40; i++) world.step(DT);
    const base = world.people.at(-1);
    world.squadFilter = 'vip'; assert.ok(world.launchAt(base.p1.x, base.p1.y - 48));
    for (let i = 0; i < 40; i++) world.step(DT);
  }
  world.depart();
  const kings = world.people.filter(p => p.typeId === 'vip');
  kings.forEach((king, i) => { for (const node of [king.p0, king.p1]) node.x = node.ox = i ? 60 : -60; });
  world.pushRivalKings(DT);
  assert.ok(kings.every(king => world.gripImpactFor(king)?.reason === 'king_clash'));
  assert.ok(world.people.filter(p => p.typeId === 'fat').every(p => world.gripImpactFor(p) === null));
});

test('tower hitstop consumes 55 ms, slows 120 ms, and never stacks in the cooldown', () => {
  for (const fps of [30, 60, 144]) {
    const clock = new TowerImpactClock();
    assert.ok(clock.trigger() && clock.active);
    assert.equal(clock.advance(0.05), 0);
    assert.ok(!clock.trigger());
    let simulated = 0;
    const steps = Math.ceil(0.20 * fps);
    for (let i = 0; i < steps; i++) simulated += clock.advance(0.20 / steps);
    assert.ok(Math.abs(simulated - (0.25 - 0.055 - 0.12 * 0.65)) < 1e-9);
    assert.ok(!clock.active && !clock.trigger());
    clock.advance(0.951);
    assert.ok(clock.trigger());
  }
});

test('throttle and brake change pitch in opposite directions while the wheels are off the rail', () => {
  const result = [];
  for (const input of [1, -1]) {
    const world = addRiders(track());
    world.speed = 400;
    world.suspension.y -= 180;
    world.suspension.vy = -80;
    world.suspension.sample(world.track, world.trainX, world.tilt, world.tiltV, false, world.speed);
    assert.ok(world.suspension.wheels.every(wheel => !wheel.contact));
    const speed = world.speed;
    world.setDriveInput(input);
    for (let i = 0; i < 22; i++) world.step(DT);
    assert.ok(Math.abs(world.speed - speed) < 3);
    result.push(world.tilt);
  }
  assert.ok(result[1] - result[0] > 0.10, result);
});

test('a grade changes cruise speed and braking counters downhill acceleration', () => {
  for (const [input, ratio] of [[0, DRIVE_SPEED.coast], [-1, DRIVE_SPEED.brake]]) {
    const speeds = [0.28, 0, -0.28].map(grade => {
      const world = addRiders(track({ slopes: [{ x: 900, len: 2200, grade }] }));
      world.trainX = 1600;
      world.speed = world.level.maxSpeed * ratio;
      world.accelX = 0;
      world.setDriveInput(input);
      for (let i = 0; i < 48; i++) world.step(DT);
      return world.speed;
    });
    if (input) {
      const entry = 400 * DRIVE_SPEED.brake;
      assert.ok(speeds.every(speed => speed < entry) && speeds[0] < speeds[1] - 16, speeds);
    } else {
      assert.ok(speeds[0] < speeds[1] - 20 && speeds[2] > speeds[1] + 20, speeds);
    }
  }
});

test('a weak engine can roll backward on a steep climb and throttle recovers it', () => {
  const world = addRiders(track({ accel: 70, slopes: [{ x: 800, len: 2500, grade: 0.28 }] }));
  world.trainX = 1600;
  world.suspension.place(world.track, world.trainX);
  world.speed = 0.5;
  for (let i = 0; i < 90; i++) world.step(DT);
  assert.ok(world.speed < 0 && world.trainX < 1600, [world.speed, world.trainX]);
  const low = world.trainX;
  world.setDriveInput(1);
  for (let i = 0; i < 110; i++) world.step(DT);
  assert.ok(world.speed > 100 && world.trainX > low + 25, [world.speed, world.trainX]);
});

test('campaign finish lines lead onto flat braking lanes', () => {
  for (const level of LEVELS) {
    const { track } = new World(level, 21);
    for (let x = level.distance - 120; x <= level.distance + level.terminalBrake.dist; x += 8) {
      assert.ok(Math.abs(track.gradeAt(x)) < 0.005, [level.id, x, track.gradeAt(x)]);
    }
  }
});

test('broken rails have no wheel support and the seesaw responds to axle position', () => {
  const rail = trackProfile([], [], [
    { kind: 'gap', x: 650, len: 152 }, { kind: 'seesaw', x: 1200, len: 350 },
    { kind: 'wash', x: 1800, width: 58, spacing: 236, count: 3, height: 11 },
  ]);
  assert.equal(rail.railAt(675), null);
  assert.equal(rail.railAt(802), 0);
  assert.equal(rail.yAt(1829), -11);
  assert.equal(rail.yAt(2065), -11);
  const wheel = { x: 1250, contact: true, force: 2400 };
  for (let i = 0; i < 90; i++) rail.advance(DT, [wheel]);
  assert.ok(rail.railAt(1250) > rail.railAt(1500));
  assert.ok(rail.gradeAt(1440) > 0);
  wheel.x = 1500;
  for (let i = 0; i < 90; i++) rail.advance(DT, [wheel]);
  assert.ok(rail.railAt(1500) > rail.railAt(1250));
  assert.ok(rail.gradeAt(1440) < 0);
});

test('coasting drops a wheel at a gap and a boosted approach clears it', () => {
  const gap = { kind: 'gap', x: 1240, len: 160 };
  const fixture = track({ ramps: [{ x: 1138, amp: 21 }], terrain: [gap] });
  for (const drive of [0, 1]) {
    const world = addRiders(fixture);
    let hits = 0, droppedFrontWheel = false;
    for (let tick = 0; tick < 2800 && world.phase === 'running' && world.trainX < gap.x + gap.len + 120; tick++) {
      world.setDriveInput(world.suspension.airborne ? 0 : drive);
      world.step(DT);
      const front = world.suspension.wheels[1];
      droppedFrontWheel ||= front.x > gap.x && front.x < gap.x + gap.len && !front.contact;
      hits += world.drainEvents().filter(event => event.type === 'gapDrop').length;
    }
    if (drive) assert.ok(world.phase === 'running' && world.trainX >= gap.x + gap.len);
    else assert.ok(droppedFrontWheel && world.phase === 'crashed' && world.trainX < gap.x + gap.len);
    if (drive) assert.equal(hits, 0);
  }
});

test('a crate needs speed or a front Sumo and resets with the train', () => {
  const level = track({ ...LEVELS[2], vehicleId: null, slopes: [], ramps: [], tunnels: [],
    terrain: [{ kind: 'crate', x: 850, len: 32, height: 46 }], distance: 4800 });
  const cases = [[-1, false, 'crateBump', 0.45], [1, false, 'crateSmash'], [-1, true, 'crateSmash', 0.45],
    [0, false, 'crateBump', 0.92], [0, true, 'crateSmash', 0.92]];
  for (const [pedal, frontSumo, expected, entrySpeed] of cases) {
    const world = new World(level, 78);
    world.selectSquad(frontSumo ? 'fat' : 'thin');
    assert.equal(world.launchAt(103, TRAIN.roofY - 12), 1);
    for (let i = 0; i < 40; i++) world.step(DT);
    assert.ok(world.depart());
    if (entrySpeed) {
      world.trainX = 650;
      world.suspension.place(world.track, world.trainX);
      world.speed = world.level.maxSpeed * entrySpeed;
    }
    world.setDriveInput(pedal);
    const impacts = [];
    for (let i = 0; i < 12000 && world.trainX < 1080; i++) {
      world.step(DT);
      const contacts = world.drainEvents().filter(event => ['crateSmash', 'crateBump'].includes(event.type));
      if (contacts.some(event => event.type === 'crateBump')) assert.equal(world.gripImpact?.reason, 'crate');
      impacts.push(...contacts);
      if (pedal < 0 && contacts.length) world.setDriveInput(0);
    }
    assert.deepEqual(impacts.map(event => event.type), [expected], [pedal, frontSumo, entrySpeed]);
    assert.ok(world.trainX >= 1080, 'wheel contact provides a way over an intact crate');
    assert.equal(world.stationScore().crates, expected === 'crateSmash' ? 8 : 0);
    const fresh = new World(level, 78);
    assert.equal(fresh.stationScore().crates, 0);
    assert.ok(!fresh.track.features[0].cleared);
  }
});

test('the lift gate changes physical clearance on its cycle and resets on retry', () => {
  const world = addRiders('s2');
  const gate = world.level.tunnels.find(bridge => bridge.lift);
  const open = world.tunnelClearY(gate);
  world.runTime = gate.lift.period / 2;
  assert.equal(world.tunnelClearY(gate), gate.clearY);
  assert.equal(gate.clearY - open, gate.lift.travel);
  assert.equal(new World(world.level, 21).tunnelClearY(gate), open);
});

test('the schedule rewards a faster arrival and every pedal position can finish the track', () => {
  const rides = [-1, 0, 1].map(drive => {
    const world = addRiders(track(), [-80, 0, 80]);
    world.speed = world.level.maxSpeed * DRIVE_SPEED.coast;
    world.setDriveInput(drive);
    let minAdvance = Infinity;
    for (let i = 0; i < 12000 && world.phase === 'running'; i++) {
      const x = world.trainX;
      world.step(DT);
      if (world.phase === 'running' && world.trainX < world.level.distance - 20) {
        minAdvance = Math.min(minAdvance, world.trainX - x);
      }
      assert.ok(Number.isFinite(world.tilt));
    }
    assert.equal(world.phase, 'arrived');
    assert.equal(world.speed, 0);
    assert.ok(minAdvance > 0);
    return world;
  });
  assert.deepEqual(rides.map(world => world.onTime), [false, false, true]);
  assert.ok(rides[2].runTime < rides[1].runTime && rides[1].runTime < rides[0].runTime);
  assert.ok(rides[2].scoreReceipt.onTimeBonus > 0);
});

test('a boosted crest sends the train off the rails into the air and braking takes the ground path', () => {
  for (const drive of [1, -1]) {
    const world = new World('s1', 21);
    assert.ok(world.launchAt(0, world.vehicle.roofY - 12));
    for (let i = 0; i < 42; i++) world.step(DT);
    const base = world.people[0];
    assert.ok(world.launchAt(base.p1.x, base.p1.y - 48));
    for (let i = 0; i < 42; i++) world.step(DT);
    assert.ok(world.depart());
    world.setDriveInput(drive);
    let lift = 0, launches = 0, firstToy = Infinity, touches = 0;
    for (let i = 0; i < 1200 && world.trainX < world.level.ramps[0].x + 700; i++) {
      world.setDriveInput(world.suspension.airborne ? 0 : drive);
      world.step(DT);
      lift = Math.max(lift, world.airLift);
      for (const event of world.drainEvents()) {
        if (event.type === 'rampLaunch') launches++;
        if (event.type === 'skyRing' && event.toy) {
          touches++;
          firstToy = Math.min(firstToy, world.runTime);
        }
      }
    }
    assert.equal(launches, drive > 0 ? 1 : 0);
    if (drive > 0) {
      assert.ok(lift > 32, lift);
      assert.ok(touches >= 2 && firstToy < 3, [touches, firstToy]);
    } else {
      assert.equal(lift, 0);
      assert.equal(touches, 0);
    }
    assert.equal(new World(world.level, 21).airLift, 0);
  }
});

test('campaign populations, first launch opportunities, and black-bridge variety follow the driving layout', () => {
  const limits = [[5, 8], [9, 11], [11, 14]];
  for (const level of LEVELS) {
    const [low, high] = limits[level.world - 1];
    assert.ok(level.maxPop >= low && level.maxPop <= high, level.id);
    assert.ok(level.ramps[0].x <= level.maxSpeed * 1.65, level.id);
    assert.ok(level.trackDecisions.every((x, i, course) => x > (i ? course[i - 1] : 0) && x < level.distance), level.id);
    // The actual interaction times, including late bridge approaches, are checked by experience_qa.mjs.
  }
  assert.equal(LEVELS.filter(level => !level.tunnels.some(t => !t.walkableDeck)).length, 10);
  assert.ok(Math.abs(TYPE_MAP.thin.r0 / 9.5 - 1.3) < 0.015);
  assert.ok(Math.abs(TYPE_MAP.fat.r0 / 21 - 1.3) < 0.015);
});

test('a locked chapter recommends the closest unlocked station below S', () => {
  const store = new ProgressStore({ get: () => ({
    scoreVersion: 19, unlockedIdx: 5,
    rankByLevel: { s1: 'S', s2: 'A', s3: 'A' },
    bestByLevel: { s1: LEVELS[0].targets[2], s2: LEVELS[1].targets[2] - 5, s3: LEVELS[2].targets[2] - 2, s9: 100 },
  }), set() {} });
  assert.equal(store.easiestMissingS(7), 2);
  assert.equal(store.easiestMissingS(13), 2);
  assert.equal(store.easiestMissingS(18), null);
});

test('a prior campaign B and its paid gold survive the higher rating line', () => {
  const old = { scoreVersion: 13, bestByLevel: {s1:15}, bestRewardByLevel: {s1:25}, tickets:47 };
  const store = new ProgressStore({ get: () => old });
  assert.equal(store.data.bestByLevel.s1, LEVELS[0].targets[0]);
  assert.equal(store.data.bestRewardByLevel.s1, 25);
  assert.equal(store.wallet(false), 47);
});

test('a v8.0 S record migrates to the same grade with its wallet and payout intact', () => {
  const old = { scoreVersion: 18, unlockedIdx: 1, tickets: 52, bestByLevel: { s1: 83 },
    bestRewardByLevel: { s1: 152 }, rankByLevel: { s1: 'S' } };
  const store = new ProgressStore({ get: () => old });
  const world = new World('s1');
  assert.equal(world.rankOf(store.data.bestByLevel.s1).name, 'S');
  assert.equal(store.data.bestRewardByLevel.s1, 152);
  assert.equal(store.wallet(), 52);
});

test('v7.2 records keep their grade and paid reward after the contact-physics rebalance', () => {
  const raw = { scoreVersion: 14, unlockedIdx: 9, bestByLevel: { s3: 28 }, rankByLevel: { s3: 'B' },
    bestRewardByLevel: { s3: 45 }, tickets: 180, ownedRiderSkins: ['express_cap'] };
  const store = new ProgressStore({ get: () => raw, set() {} });
  assert.equal(store.data.bestByLevel.s3, LEVELS[2].targets[0]);
  assert.equal(store.data.rankByLevel.s3, 'B');
  assert.equal(store.data.bestRewardByLevel.s3, 45);
  assert.equal(store.wallet(false), 180);
  assert.ok(store.isRoleUnlocked('king_vip') && store.data.ownedRiderSkins.includes('express_cap'));
});

test('releasing throttle preserves momentum and drag slows the train progressively', () => {
  const world = addRiders(track());
  world.setDriveInput(1);
  for (let i = 0; i < 220; i++) world.step(DT);
  const entry = world.speed;
  world.setDriveInput(0);
  for (let i = 0; i < 18; i++) world.step(DT);
  assert.ok(world.speed > entry - 20 && world.speed < entry, [entry, world.speed]);
  const afterRelease = world.speed;
  for (let i = 0; i < 120; i++) world.step(DT);
  assert.ok(world.speed < afterRelease && world.speed > entry * 0.70);
});

test('ramp contact creates continuous takeoff across nearby speeds with no pedal input', () => {
  const flights = [];
  for (const speed of [250, 575, 580, 585, 610]) {
    const rail = trackProfile([], [{ x: 1300, amp: 22 }]);
    const suspension = new TrainSuspension(rail, 700, TRAIN);
    let tilt = 0, tiltV = 0, x = 700, lift = 0, airborneFrames = 0;
    for (let i = 0; i < 1000 && x < 1900; i++) {
      const beforeV = suspension.vy;
      const wasAirborne = suspension.airborne;
      x += speed * DT;
      ({ tilt, tiltV } = suspension.advance(rail, DT, x, tilt, tiltV, {
        gravity: 760, mass: { totalMass: 1, comX: 0, norm: 0 }, drive: 0, accelX: 0, speed,
      }));
      if (suspension.airborne) {
        lift = Math.max(lift, rail.yAt(x) - suspension.y);
        if (suspension.wheels.every(wheel => wheel.clearance >= 9)) airborneFrames++;
        if (wasAirborne && !suspension.landed) assert.ok(Math.abs(suspension.vy - beforeV - 760 * DT) < 1e-6);
      }
    }
    flights.push({ lift, airborneFrames });
  }
  assert.equal(flights[0].airborneFrames, 0);
  assert.ok(flights.slice(1).every(flight => flight.lift > 35 && flight.airborneFrames > 0));
  assert.ok(Math.abs(flights[2].lift - flights[1].lift) < 3);
  assert.ok(Math.abs(flights[3].lift - flights[2].lift) < 3);
  assert.ok(flights[4].airborneFrames > flights[1].airborneFrames);
});

test('rock and gap contact reports leave velocity and pitch to the suspension', () => {
  for (const feature of [{ kind: 'rock', x: 1000, len: 65, height: 16 }, { kind: 'gap', x: 1000, len: 160 }]) {
    const world = addRiders(track({ terrain: [feature] }));
    world.trainX = feature.kind === 'rock' ? 1128 : 960;
    world.speed = 250;
    world.tiltV = 0.3;
    world.suspension.sample(world.track, world.trainX, world.tilt, world.tiltV, false, world.speed);
    const vy = world.suspension.vy;
    world.stepTerrainFeatures();
    assert.equal(world.speed, 250);
    assert.equal(world.tiltV, 0.3);
    assert.equal(world.suspension.vy, vy);
  }
});

test('loaded suspension settles without contact chatter at several integration intervals', () => {
  const outcomes = [];
  for (const dt of [1 / 30, 1 / 60, DT]) {
    const rail = trackProfile();
    const suspension = new TrainSuspension(rail, 0, TRAIN);
    suspension.y -= 80;
    let tilt = 0, tiltV = 0;
    const settled = [];
    for (let i = 0; i < Math.round(8 / dt); i++) {
      ({ tilt, tiltV } = suspension.advance(rail, dt, 0, tilt, tiltV, {
        gravity: 760, mass: { totalMass: 20, comX: 12, norm: 0.075 }, drive: 0, accelX: 0,
      }));
      assert.ok(Number.isFinite(suspension.y) && Number.isFinite(tilt));
      if (i * dt > 7) settled.push(suspension.y);
    }
    assert.ok(Math.max(...settled) - Math.min(...settled) < 0.02);
    assert.ok(suspension.wheels.every(wheel => wheel.contact));
    outcomes.push(suspension.y);
  }
  assert.ok(Math.max(...outcomes) - Math.min(...outcomes) < 0.02);
});
