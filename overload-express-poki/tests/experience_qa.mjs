import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { DT, TRAIN, World } from '../src/core/physics.js';
import { LEVELS } from '../src/core/levels.js';
import { StageRenderer, VW, VH } from '../src/core/render.js';
import { PokiUI } from '../src/platform/ui_poki.js';
import { buildFormation, landingPedal } from './formation_balance.mjs';
import { FORMATION_GUIDES } from './station_formations.mjs';

const started = performance.now();
const checks = [];
const quick = process.argv.includes('--quick');
const requestedStation = process.argv.find(arg => arg.startsWith('--station='))?.slice('--station='.length);
const campaignLevels = requestedStation ? LEVELS.filter(level => level.id === requestedStation) : LEVELS;
assert.ok(campaignLevels.length, 'Unknown campaign station: ' + requestedStation);
const degrees = radians => radians * 180 / Math.PI;
const interactionTypes = new Set(['rampLaunch', 'rampLand', 'closeCall', 'crateSmash', 'crateBump', 'rockBump', 'rockClear', 'gapDrop', 'skywalkClear']);
const limits = { throttleSeconds: .3, lift: 6, gain: 120, jumpMs: 16, gap: 3.8, actions: 6, pitchDifference: 5 };
const impactWindow = .35;

function check(id, pass, evidence) {
  checks.push({ id, pass: Boolean(pass), ...evidence });
}

function advance(world, ticks) {
  for (let i = 0; i < ticks; i++) world.step(DT);
}

function driveFixture({ speed = 180, role = 'thin', x = 0, ramps = [], vehicleId, startX = 0 } = {}) {
  const level = {
    ...LEVELS[0], newType: role, unlockedTypes: [role], maxSpeed: 400, distance: 5200,
    tunnels: [], slopes: [], terrain: [], ramps, mailStops: [],
  };
  const world = new World(level, 21, { vehicleId });
  const v = world.vehicle;
  const end = role === 'fat' && x;
  assert.equal(world.launchAt(end ? x < 0 ? -v.halfW - v.tailW / 2 : v.halfW + v.noseW / 2 : x,
    end ? x < 0 ? v.tailY : v.noseY : v.roofY - 12), 1);
  advance(world, 150);
  assert.ok(world.depart() && !world.suspension.airborne);
  if (startX) {
    world.trainX = startX;
    world.suspension.place(world.track, startX);
    world.suspension.sample(world.track, startX, world.tilt, 0, false, speed);
  }
  world.speed = speed;
  return world;
}

function checkInput() {
  const throttle = driveFixture();
  const initialTilt = throttle.tilt;
  const initialSpeed = throttle.speed;
  throttle.setDriveInput(1);
  let lift = 0;
  for (let i = 0; i < limits.throttleSeconds / DT; i++) {
    throttle.step(DT);
    lift = Math.max(lift, degrees(initialTilt - throttle.tilt));
  }
  const gain = throttle.speed - initialSpeed;
  check('throttle', lift >= limits.lift && gain >= limits.gain, { lift, gain });

  for (const entry of [0, 12, 20, 38, 72, 120, 200, 400, 570]) {
    const brake = driveFixture({ speed: entry });
    const coast = driveFixture({ speed: entry });
    brake.setDriveInput(-1);
    let peakAccel = -Infinity;
    let airborneTicks = 0;
    for (let i = 0; i < limits.throttleSeconds / DT; i++) {
      const grounded = !brake.suspension.airborne;
      brake.step(DT);
      coast.step(DT);
      if (grounded) peakAccel = Math.max(peakAccel, brake.accelX);
      else airborneTicks++;
    }
    const pass = (entry === 0 ? brake.speed === 0 : brake.speed < entry) &&
      peakAccel <= 1e-8 && brake.speed < coast.speed;
    check('brake', pass, { entry, peakAccel, brakingSpeed: brake.speed, coastSpeed: coast.speed, airborneTicks });
  }

  const fromThrottle = driveFixture({ speed: 180 });
  fromThrottle.setDriveInput(1);
  advance(fromThrottle, 15);
  const beforeBrake = fromThrottle.speed;
  fromThrottle.setDriveInput(-1);
  fromThrottle.step(DT);
  check('brake-after-throttle', fromThrottle.accelX < 0 && fromThrottle.speed < beforeBrake,
    { beforeBrake, speed: fromThrottle.speed, accel: fromThrottle.accelX });

  for (const hold of [false, true]) {
    const jump = driveFixture({ speed: 0 });
    jump.setJumpHeld(hold);
    assert.ok(jump.requestJump());
    let ticks = 0;
    while (!jump.suspension.airborne && ticks < 12) {
      jump.step(DT);
      ticks++;
    }
    const delayMs = jump.suspension.airborne ? ticks * DT * 1000 : null;
    let clearance = 0;
    let landed = false;
    for (let tick = 0; tick < 150; tick++) {
      const [rear, front] = jump.suspension.wheels;
      if (jump.suspension.airborne) {
        clearance = Math.max(clearance, Math.min(rear.clearance, front.clearance));
      }
      jump.step(DT);
      landed ||= jump.suspension.landed;
    }
    check(hold ? 'jump-held' : 'jump-tap', delayMs !== null && delayMs <= limits.jumpMs && clearance >= (hold ? 70 : 30) && landed,
      { delayMs, ticks, clearance, landed });
  }
}

function recordRide(world) {
  const unsupported = [];
  const acceptedImpacts = [];
  let airFrames = 0;
  let maxAirAccel = 0;
  let maxAirSpeedChange = 0;
  const { stepTrainMotion, registerGripImpact, releaseTower } = world;
  world.stepTrainMotion = function (dt) {
    const inAir = this.suspension.airborne;
    const speed = this.speed;
    stepTrainMotion.call(this, dt);
    if (!inAir || !this.suspension.airborne || this.suspension.landed || this.suspension.crashed) return;
    airFrames++;
    maxAirAccel = Math.max(maxAirAccel, Math.abs(this.accelX));
    maxAirSpeedChange = Math.max(maxAirSpeedChange, Math.abs(this.speed - speed));
  };
  world.registerGripImpact = function (reason, strength, rider) {
    const accepted = registerGripImpact.call(this, reason, strength, rider);
    if (accepted) acceptedImpacts.push({ reason, at: this.time });
    return accepted;
  };
  world.releaseTower = function (rider, grip) {
    const isRecent = impact => impact && impact.at <= this.time && this.time - impact.at <= impactWindow + 1e-9;
    const inherited = rider.routeImpact;
    const inheritedImpact = isRecent(inherited) &&
      acceptedImpacts.some(impact => impact.reason === inherited.reason && impact.at === inherited.at);
    const released = releaseTower.call(this, rider, grip);
    if (released && !isRecent(rider.gripImpact) && !isRecent(this.gripImpact) && !inheritedImpact) {
      const support = this.syncPeopleIndex().get(grip.targetId);
      unsupported.push({ rider: rider.id, support: grip.targetId, time: this.runTime, x: this.trainX,
        supportFell: support?.fallen, supportReturning: support?.returning, supportRunningBridge: Boolean(support?.bridgeRun), inherited });
    }
    return released;
  };
  return () => ({ unsupported, airFrames, maxAirAccel, maxAirSpeedChange });
}

function referenceDrive(world) {
  const cue = world.drivingCue();
  const bridge = world.tunnelAlert;
  const low = bridge && !bridge.walkableDeck && bridge.dist < 145;
  const caution = ['wash', 'seesaw', 'counter'].includes(cue?.kind);
  const downhill = world.track.gradeAt(world.trainX) < -0.14;
  const approachingStop = world.terminalBrakeActive;
  const stoppingDistance = world.level.distance - world.trainX;
  const manualStop = approachingStop && stoppingDistance > 130 && stoppingDistance < 390 && world.speed > 92;
  const braking = manualStop || (caution && world.speed > world.level.maxSpeed * 0.85) ||
    (downhill && world.speed > world.level.maxSpeed * 1.18);
  const steepAndSlow = world.speed < 95 && world.track.gradeAt(world.trainX + 20) > 0.08;
  world.setDriveInput(world.suspension.airborne ? landingPedal(world) : cue?.kind === 'rollover' ? (cue.pedal === 'brake' ? -1 : 1)
    : steepAndSlow ? 1 : braking ? -1 : approachingStop || caution || downhill ? 0 : 1);
  world.setCrouching(Boolean(low || caution || approachingStop));
  if (world.level.index === 5 && !world.suspension.airborne && !approachingStop) {
    const pitch = degrees(-(world.tilt + world.slopePitch + world.tiltV * 0.12));
    if (pitch > 31 && world.speed > 95) world.setDriveInput(-1);
    else if (world.driveInput > 0 && ((pitch > 24 && world.speed > 75) ||
        world.speed > world.level.maxSpeed * 1.18)) world.setDriveInput(0);
  }
  const jump = bridge?.walkableDeck && bridge.dist >= -10 && bridge.dist < 182;
  world.setJumpHeld(world.time - world.lastJumpAt < 0.16);
  if (jump && world.time - world.lastJumpAt >= 0.5) {
    world.setJumpHeld(true);
    world.requestJump();
  }
}

function terrainInteraction(world, seen) {
  const { wheels } = world.suspension;
  const grounded = wheels.some(wheel => wheel.contact);
  if (!grounded) return null;
  if (world.terminalBrakeActive && world.crouchBlend >= 0.55 && world.accelX < -100 && !seen.has('station')) {
    seen.add('station');
    return 'terminalBrace';
  }
  const slope = world.level.slopes.find(slope => !seen.has(slope) &&
    wheels.some(wheel => wheel.contact && wheel.x >= slope.x + slope.len * .27 && wheel.x <= slope.x + slope.len * .73) &&
    Math.abs(world.suspension.groundAccelX) >= 65);
  if (slope) {
    seen.add(slope);
    return slope.grade > 0 ? 'climb' : 'descent';
  }
  const feature = world.track.features.find(feature => !seen.has(feature) && ['seesaw', 'wash', 'counter'].includes(feature.kind) &&
    wheels.some(wheel => {
      if (!wheel.contact || wheel.x < feature.x) return false;
      const offset = wheel.x - feature.x;
      if (feature.kind === 'seesaw') return offset <= feature.len && Math.abs(feature.angle) >= .035;
      if (Math.abs(wheel.grade) < .15) return false;
      return feature.kind === 'counter' ? offset <= feature.len
        : offset < feature.spacing * feature.count && offset % feature.spacing < feature.width;
    }));
  if (!feature) return null;
  seen.add(feature);
  return feature.kind;
}

function checkCampaign() {
  for (const level of campaignLevels) {
    const world = new World(level, 1000 + 97 * level.index);
    buildFormation(world, FORMATION_GUIDES[level.id].recipe, true);
    assert.ok(world.depart(), level.id);
    assert.equal(world.departCount, level.maxPop, level.id + ' full campaign crew');
    const samplePhysics = recordRide(world);
    const interactions = [{ time: 0, type: 'depart' }];
    const crossed = new Set();
    let actions = 0;
    let previous = [0, false];
    const ages = [0, 0];
    const minimumHold = Math.ceil(.08 / DT);
    for (let tick = 0; tick < 120 / DT && world.phase === 'running'; tick++) {
      referenceDrive(world);
      const current = [world.driveInput, world.crouching];
      current.forEach((action, index) => {
        if (action !== previous[index]) ages[index] = 0;
        if (action && ++ages[index] === minimumHold) actions++;
      });
      previous = current;
      world.step(DT);
      const terrain = terrainInteraction(world, crossed);
      if (terrain) interactions.push({ time: world.runTime, type: terrain, x: Math.round(world.trainX) });
      for (const event of world.drainEvents()) {
        if (event.type === 'jump') actions++;
        if (interactionTypes.has(event.type) || (event.type === 'skyRing' && event.toy)) {
          interactions.push({ time: world.runTime, type: event.type, x: Math.round(world.trainX) });
        }
      }
    }
    interactions.push({ time: world.runTime, type: 'arrive' });
    let longest = { seconds: 0 };
    for (let index = 1; index < interactions.length; index++) {
      const from = interactions[index - 1], to = interactions[index];
      const seconds = to.time - from.time;
      if (seconds > longest.seconds) longest = { seconds, from, to };
    }
    const arrived = world.phase === 'arrived';
    const physics = samplePhysics();
    check('interaction-density', arrived && longest.seconds <= limits.gap + 1e-9 && actions >= limits.actions,
      { station: level.id, arrived, actions, interactions: interactions.length - 2, runTime: world.runTime, longest });
    check('physical-consistency', arrived && !physics.unsupported.length && physics.maxAirAccel === 0 &&
      physics.maxAirSpeedChange === 0, { station: level.id, ...physics });
  }
  const airFrames = checks.filter(row => row.id === 'physical-consistency').reduce((sum, row) => sum + row.airFrames, 0);
  check('airtime-coverage', airFrames > 0, { airFrames });
}

function checkIdleSumos() {
  function flatSumoRide(level, drive = false) {
    // S1 and S2 do not unlock Sumo. The comparison enables only that role and
    // keeps the authored population, track and rating thresholds.
    const world = new World({ ...level, newType: 'fat', unlockedTypes: ['fat'] }, 21);
    const v = world.vehicle;
    const seats = [[-v.halfW - v.tailW / 2, v.tailY], [v.halfW + v.noseW / 2, v.noseY]];
    for (let x = -v.halfW + 14; x <= v.halfW - 14; x += 48) {
      seats.push([x, v.roofY - 12]);
    }
    for (const [x, y] of seats) {
      assert.equal(world.launchAt(x, y), 1, level.id);
      advance(world, 32);
    }
    advance(world, 80);
    assert.ok(world.depart(), level.id);
    assert.ok(world.people.every(rider => rider.boardingLayer === 1 && rider.typeId === 'fat'), level.id);
    for (let tick = 0; tick < 180 / DT && world.phase === 'running'; tick++) {
      if (drive) {
        referenceDrive(world);
        // A loaded short wheelbase needs the throttle eased before the roll warning.
        const pitch = degrees(-(world.tilt + world.tiltV * 0.13));
        if (!world.suspension.airborne && pitch > 40 && world.speed > 145) world.setDriveInput(-1);
        else if (!world.suspension.airborne && pitch > 22 && world.speed > 75) world.setDriveInput(0);
      }
      world.step(DT);
      world.drainEvents();
    }
    return world;
  }

  for (const level of campaignLevels) {
    const world = flatSumoRide(level);
    const rank = world.rankOf(world.finalScore);
    const ratingScore = world.rankScore(world.finalScore);
    const arrived = world.phase === 'arrived';
    check('idle-sumos', !arrived || (rank.name === 'C' && ratingScore < level.targets[0]),
      { station: level.id, arrived, outcome: world.phase, score: world.finalScore, ratingScore, rank: rank.name, cutoff: level.targets[0] });
  }

  const driven = flatSumoRide(LEVELS[0], true);
  const rank = driven.rankOf(driven.finalScore);
  check('driven-sumos-eligible', driven.phase === 'arrived' && driven.droveThisRun && !driven.idleFlatSumos &&
    driven.rankScore(driven.finalScore) === Math.min(driven.finalScore, driven.lateForMastery ? driven.level.targets[2] - 1 : Infinity),
  { station: driven.level.id, score: driven.finalScore, rank: rank.name });
}

function checkBallast() {
  const [tail, nose] = [-106, 106].map(x => {
    const world = driveFixture({ speed: 485, role: 'fat', x, vehicleId: 'car', startX: 460, ramps: [{ x: 800, amp: 22 }] });
    world.setDriveInput(1);
    for (let tick = 0; tick < 5 / DT && world.trainX < 1150; tick++) {
      world.step(DT);
      if (world.drainEvents().some(event => event.type === 'rampLaunch')) return degrees(-world.tilt);
    }
    return null;
  });
  check('ballast', tail !== null && nose !== null && tail - nose >= limits.pitchDifference,
    { tail, nose, difference: tail === null || nose === null ? null : tail - nose });
}

// Observe the HUD draw commands themselves, so unclickable panels and shadows count.
function canvasProbe() {
  let bottom = 0, pathBottom = 0, transform = { y: 0, scale: 1 };
  const transforms = [];
  const noop = () => {};
  const point = y => transform.y + transform.scale * y;
  const path = (...ys) => { pathBottom = Math.max(pathBottom, ...ys.map(point)); };
  const paint = y => { bottom = Math.max(bottom, y); };
  const words = [];
  const outlinedWords = [];
  const methods = {
    lineWidth: 1,
    save() { transforms.push([transform, this.lineWidth]); transform = { ...transform }; },
    restore() { [transform, this.lineWidth] = transforms.pop(); },
    translate(_x, y) { transform.y = point(y); }, scale(_x, y) { transform.scale *= y; },
    beginPath() { pathBottom = -Infinity; }, moveTo(_x, y) { path(y); }, lineTo(_x, y) { path(y); },
    arc(_x, y, radius) { path(y + radius); }, arcTo(_x, y, _x2, y2) { path(y, y2); },
    rect(_x, y, _w, h) { path(y + h); }, ellipse(_x, y, rx, ry) { path(y + Math.max(rx, ry)); },
    quadraticCurveTo(_x, y, _x2, y2) { path(y, y2); },
    bezierCurveTo(_x, y, _x2, y2, _x3, y3) { path(y, y2, y3); },
    fill() { paint(pathBottom); }, stroke() { paint(pathBottom + (this.lineWidth ?? 1) * transform.scale / 2); },
    fillRect(_x, y, _w, h) { paint(point(y + h)); },
    fillText(text, _x, y) { words.push(String(text)); paint(point(y)); },
    strokeText(text, _x, y) { outlinedWords.push(String(text)); paint(point(y)); },
    measureText(text) { return { width: String(text).length * 9 }; },
    createLinearGradient() { return { addColorStop: noop }; },
  };
  const ctx = new Proxy(methods, { get(target, key) { return target[key] ?? noop; } });
  return { ctx, words, outlinedWords, bottom: () => bottom };
}

function checkPicture() {
  const world = driveFixture();
  for (const [height, scale, touch] of [[360, .5, false], [720, 1, false], [390, 390 / VH, true]]) {
    const ui = new PokiUI();
    ui.drawRunningControls = () => {};
    ui.drawDrivingCue = () => {};
    const probe = canvasProbe();
    ui.viewScale = scale;
    ui.visibleTop = 0;
    ui.visibleBottom = height / scale;
    ui.drawPlayHUD(probe.ctx, world, 0, VW, touch);
    const bottom = probe.bottom() * scale;
    check('top-hud', probe.words.length > 0 && bottom <= Math.min(52, .14 * height),
      { height, touch, bottom, proportion: bottom / height });
  }
  const stage = new StageRenderer();
  stage.addPop(600, 300, 'QA_FLOATING_TEXT', '#FFB82E', 20);
  const live = canvasProbe(), clean = canvasProbe();
  stage.draw(live.ctx, world, null, { showPlayHud: true });
  stage.draw(clean.ctx, world, null, { showPlayHud: false });
  check('clean-photo-frame', live.outlinedWords.includes('QA_FLOATING_TEXT') && clean.outlinedWords.length === 0,
    { live: live.outlinedWords.length, clean: clean.outlinedWords.length });
}

checkInput();
checkBallast();
checkPicture();
if (!quick) {
  checkCampaign();
  checkIdleSumos();
}

const failures = checks.filter(entry => !entry.pass);
const report = { scope: quick ? 'quick' : 'campaign', elapsedMs: Math.round(performance.now() - started),
  limits, checks, failures: failures.length };
if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report, null, 2));
} else {
  for (const { id, pass, ...evidence } of failures) console.error(`${id} ${JSON.stringify(evidence)}`);
  console.log(`${checks.length - failures.length}/${checks.length} passed in ${report.elapsedMs} ms`);
}
process.exitCode = failures.length ? 1 : 0;
