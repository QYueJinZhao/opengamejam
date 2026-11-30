import test from 'node:test';
import assert from 'node:assert/strict';
import { World, DT, TRAIN, TYPE_MAP, LEVELS, DRIVE_SPEED } from '../src/core/physics.js';
import { TRAIN_TILT_LIMIT } from '../src/core/suspension.js';
import { trackProfile } from '../src/core/terrain.js';
import * as webInput from '../src/platform/input_web.js';
import { ProgressStore } from '../src/core/progress.js';
import { TowerImpactClock } from '../src/core/director.js';

function track(overrides = {}) {
  return {
    ...LEVELS[0], id: 'driving_fixture', distance: 5200, maxSpeed: 400,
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

test('driving input uses either key pair or pointer halves and braking wins simultaneous input', () => {
  assert.equal(webInput.readDriveInput(new Set(['KeyD']), new Map()), 1);
  assert.equal(webInput.readDriveInput(new Set(['ArrowLeft']), new Map()), -1);
  assert.equal(webInput.readDriveInput(new Set(), new Map([['touch', 'boost']])), 1);
  assert.equal(webInput.readDriveInput(new Set(['ArrowRight']), new Map([['touch', 'brake']])), -1);
  assert.equal(webInput.readDriveInput(new Set(['KeyW', 'KeyS']), new Map()), 0);
});

test('holding either drive pedal establishes three distinct speeds and braking never exhausts the crew', () => {
  const cases = [[0, 120], [1, 580], [-1, 72]];
  for (const [drive, expectedSpeed] of cases) {
    const world = addRiders(track());
    world.setDriveInput(drive);
    for (let i = 0; i < 550; i++) world.step(DT);
    assert.ok(Math.abs(world.speed - expectedSpeed) < 4, [drive, world.speed]);
    assert.ok(world.trainX > 220);
    assert.equal(world.crouchBlend > 0.9, drive < 0);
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
    const world = new World('s3', 21);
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

test('a throttle pulse visibly lifts the nose within 300 ms and a brake pulse dips it', () => {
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
  const [lift] = tick(1, 36);
  assert.ok(world.speed - start >= 160 && lift <= -10, JSON.stringify({ gain: world.speed - start, lift }));
  const [heldLift] = tick(1, 90);
  assert.ok(heldLift >= -18, heldLift);
  const peak = world.speed;
  const [, dive] = tick(-1, 44);
  assert.ok(peak - world.speed >= 130 && dive >= 6 && world.crouchBlend > 0.9,
    JSON.stringify({ loss: peak - world.speed, dive, crouch: world.crouchBlend }));
});

test('a full row of Sumos accelerates and launches lower than a single Sprinter', () => {
  const fixture = track({ ...LEVELS[2], distance: 4800, slopes: [], tunnels: [], terrain: [],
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

test('a structural grip warns for a quarter second, can recover, and snaps with spin', () => {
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
  assert.ok(!apply(29, 3.6).some(event => event.type === 'towerBreak'));
  const before = (top.p1.x - top.p1.ox) - (top.p0.x - top.p0.ox);
  assert.equal(apply(1, 3.6).filter(event => event.type === 'towerBreak').length, 1);
  const after = (top.p1.x - top.p1.ox) - (top.p0.x - top.p0.ox);
  assert.ok(Math.abs(after - before) > 1);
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
    const world = addRiders('s1');
    world.setDriveInput(1);
    for (let i = 0; i < 600 && !(world.airLift > 18); i++) world.step(DT);
    assert.ok(world.suspension.wheels.every(wheel => !wheel.contact));
    const speed = world.speed;
    world.setDriveInput(input);
    for (let i = 0; i < 22; i++) world.step(DT);
    assert.ok(Math.abs(world.speed - speed) < 3);
    result.push(world.tilt);
  }
  assert.ok(result[1] - result[0] > 0.10, result);
});

test('matching entry speeds lose momentum uphill and gain momentum downhill in cruise and under braking', () => {
  for (const [input, ratio] of [[0, DRIVE_SPEED.cruise], [-1, DRIVE_SPEED.brake]]) {
    const speeds = [0.28, 0, -0.28].map(grade => {
      const world = addRiders(track({ slopes: [{ x: 900, len: 2200, grade }] }));
      world.trainX = 1600;
      world.speed = world.level.maxSpeed * ratio;
      world.accelX = 0;
      world.setDriveInput(input);
      for (let i = 0; i < 48; i++) world.step(DT);
      return world.speed;
    });
    const margin = input ? 16 : 20;
    assert.ok(speeds[0] < speeds[1] - margin && speeds[2] > speeds[1] + margin, [input, speeds]);
  }
});

test('releasing the brake on a steep slope keeps moving from a near stop even with a weak engine', () => {
  for (const grade of [0.28, -0.28]) {
    const world = addRiders(track({ accel: 70, slopes: [{ x: 800, len: 2500, grade }] }));
    world.trainX = 1600;
    world.speed = 0.5;
    world.accelX = -200;
    world.setDriveInput(-1);
    for (let i = 0; i < 100; i++) world.step(DT);
    world.setDriveInput(0);
    const position = world.trainX;
    for (let i = 0; i < 240; i++) {
      const previous = world.trainX;
      world.step(DT);
      assert.ok(world.trainX > previous && world.speed > 0, [grade, i]);
    }
    assert.ok(world.trainX > position + 20, [grade, world.trainX - position]);
    if (grade > 0) assert.ok(world.speed < 35, 'The weak engine crawls uphill without throttle');
    const crawlSpeed = world.speed;
    world.setDriveInput(1);
    for (let i = 0; i < 80; i++) world.step(DT);
    assert.ok(world.speed > crawlSpeed + 100, [grade, world.speed]);
  }
});

test('campaign slopes finish before the marked station braking zone', () => {
  for (const level of LEVELS) {
    const { track } = new World(level, 21);
    const brakeStart = level.distance - level.terminalBrake.dist;
    for (let x = brakeStart; x <= level.distance; x += 8) {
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
    world.setDriveInput(drive);
    let hits = 0;
    for (let tick = 0; tick < 2800 && world.trainX < gap.x + gap.len + 120; tick++) {
      world.step(DT);
      hits += world.drainEvents().filter(event => event.type === 'gapDrop').length;
    }
    assert.ok(world.trainX >= gap.x + gap.len, 'the train clears the gap or recovers after hitting the lip');
    assert.equal(hits, Number(drive === 0));
  }
});

test('a crate needs speed even with a front Sumo and resets with the train', () => {
  const level = track({ ...LEVELS[2], slopes: [], ramps: [], tunnels: [],
    terrain: [{ kind: 'crate', x: 850, len: 32, height: 46 }], distance: 4800 });
  const cases = [[-1, false, 'crateBump'], [1, false, 'crateSmash'], [-1, true, 'crateBump'],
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
    for (let i = 0; i < 2200 && world.trainX < 1080; i++) {
      world.step(DT);
      impacts.push(...world.drainEvents().filter(event => ['crateSmash', 'crateBump'].includes(event.type)));
    }
    assert.deepEqual(impacts.map(event => event.type), [expected], [pedal, frontSumo, entrySpeed]);
    assert.equal(impacts[0].anchor, frontSumo);
    assert.equal(world.stationScore().crates, expected === 'crateSmash' ? 8 : 0);
    assert.ok(world.restoreDepartSnapshotToLoading());
    assert.equal(world.stationScore().crates, 0);
    assert.ok(!world.track.features[0].cleared);
  }
});

test('the lift gate changes physical clearance on its cycle and resets on retry', () => {
  const world = addRiders('s2');
  const gate = world.level.tunnels.find(bridge => bridge.lift);
  const open = world.tunnelClearY(gate);
  world.runTime = gate.lift.period / 2;
  assert.equal(world.tunnelClearY(gate), gate.clearY);
  assert.equal(gate.clearY - open, gate.lift.travel);
  assert.ok(world.restoreDepartSnapshotToLoading());
  assert.equal(world.tunnelClearY(gate), open);
});

test('the schedule rewards a faster arrival and every pedal position can finish the track', () => {
  const rides = [-1, 0, 1].map(drive => {
    const world = addRiders(track(), [-80, 0, 80]);
    world.setDriveInput(drive);
    let minAdvance = Infinity;
    for (let i = 0; i < 12000 && world.phase === 'running'; i++) {
      const x = world.trainX;
      world.step(DT);
      if (world.phase === 'running' && world.trainX < world.level.distance - 20) {
        minAdvance = Math.min(minAdvance, world.trainX - x);
      }
      assert.ok(Math.abs(world.tilt) <= TRAIN_TILT_LIMIT + 1e-9);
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
    const world = addRiders('s1');
    world.setDriveInput(drive);
    let lift = 0, launches = 0, firstToy = Infinity, touches = 0;
    for (let i = 0; i < 1200 && world.trainX < world.level.ramps[0].x + 700; i++) {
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
    assert.ok(world.restoreDepartSnapshotToLoading());
    assert.equal(world.airLift, 0);
  }
});

test('campaign populations, first launch opportunities, and black-bridge variety follow the driving layout', () => {
  const limits = [[5, 7], [7, 9], [8, 10]];
  for (const level of LEVELS) {
    const [low, high] = limits[level.world - 1];
    assert.ok(level.maxPop >= low && level.maxPop <= high, level.id);
    assert.ok(level.ramps[0].x <= level.maxSpeed * 1.65, level.id);
    const gap = Math.max(...level.trackDecisions.slice(1).map((x, i) => x - level.trackDecisions[i]));
    assert.ok(gap / (level.maxSpeed * 0.75) <= 2.55, [level.id, gap]);
  }
  assert.equal(LEVELS.filter(level => !level.tunnels.some(t => !t.walkableDeck)).length, 10);
  assert.ok(Math.abs(TYPE_MAP.thin.r0 / 9.5 - 1.3) < 0.015);
  assert.ok(Math.abs(TYPE_MAP.fat.r0 / 21 - 1.3) < 0.015);
});

test('the formation hint unlocks on the second consecutive failed ride and resets on a pass', () => {
  let saved = null;
  const store = new ProgressStore({ get: () => saved, set: (_, value) => { saved = structuredClone(value); } });
  const level = LEVELS[0];
  assert.equal(store.shouldShowFormation(level.id), false);
  store.recordRunResult(level, 0, 'C', 0);
  assert.equal(store.shouldShowFormation(level.id), false);
  store.recordRunResult(level, 0, 'C', 0);
  const reload = new ProgressStore({ get: () => saved, set: (_, value) => { saved = structuredClone(value); } });
  assert.equal(reload.shouldShowFormation(level.id), true);
  reload.recordRunResult(level, level.targets[0], 'B', 2);
  assert.equal(reload.shouldShowFormation(level.id), false);
});

test('a prior campaign B and its paid gold survive the higher rating line', () => {
  const old = { scoreVersion: 13, bestByLevel: {s1:15}, bestRewardByLevel: {s1:25}, tickets:47 };
  const store = new ProgressStore({ get: () => old });
  assert.equal(store.data.bestByLevel.s1, LEVELS[0].targets[0]);
  assert.equal(store.data.bestRewardByLevel.s1, 25);
  assert.equal(store.wallet(false), 47);
});
