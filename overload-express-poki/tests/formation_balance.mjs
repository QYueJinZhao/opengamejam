import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { DT, TRAIN, World } from '../src/core/physics.js';
import { LEVELS, SQUAD_CARD_LIST } from '../src/core/levels.js';
import { COIN_TYPES } from '../src/core/coins.js';
import { FORMATION_GUIDES, formationPoint } from '../src/core/formations.js';
import { TRAIN_TILT_LIMIT } from '../src/core/suspension.js';

const cards = Object.fromEntries(SQUAD_CARD_LIST.map(card => [card.typeId, card.id]));
const roof = TRAIN.roofY - 12;
const fillPositions = [-110, 95, -55, 130, 54, 0, -138, 180, -194, 218, -222];
const timingCases = [[-16, 30], [0, 32], [18, 35]];

export function driveRoute(world, timing = 0, rush = false) {
  const cue = world.drivingCue();
  const bridge = world.tunnelAlert;
  const blackDist = bridge && !bridge.walkableDeck ? bridge.dist : Infinity;
  const stationFinish = world.terminalBrakeActive && world.level.distance - world.trainX <= 145 + timing;
  const brake = stationFinish || blackDist < 130 + timing || (cue?.pedal === 'brake' && cue.kind !== 'station');
  const accelerate = rush && blackDist > 310 + timing && !world.passingAlert;
  const launch = world.trainX < (world.level.ramps[0]?.x ?? 0) - 280;
  const boost = !world.terminalBrakeActive && (cue?.pedal === 'boost' || launch || accelerate);
  world.setDriveInput(brake ? -1 : boost ? 1 : 0);
}

function expertDrive(world, profile, timing) {
  if (profile === 0) return driveRoute(world, timing, true);
  const [limit, brakeLead] = [[1.24, 125], [1.39, 210], [1.28, 161]][profile - 1];
  const bridge = world.tunnelAlert;
  const low = bridge && !bridge.walkableDeck ? bridge.dist : Infinity;
  const slowForBridge = low < brakeLead + timing;
  const passing = world.passingAlert?.dist ?? Infinity;
  const finish = world.terminalBrakeActive && world.level.distance - world.trainX < 110;
  const rescueTower = world.tipWarning?.progress > 0.24 && (!world.rampFlight || world.tilt > -0.29);
  const ratio = world.speed / world.level.maxSpeed;
  const cue = world.drivingCue();
  const frontAnchor = world.people.some(rider => rider.typeId === 'fat' && !rider.fallen && rider.p0.x >= 66);
  const crate = world.track.features.some(feature => feature.kind === 'crate' && !feature.cleared &&
    feature.x > world.trainX + 210 && feature.x < world.trainX + 540);
  const ease = profile === 3 && ((crate && frontAnchor && (world.accelX < -50 || world.airLift > 3)) ||
    (cue?.kind === 'wash' && ratio > 1.06));
  const throttle = world.suspension.airborne ? world.tilt > (world.suspension.vy > 30 ? -0.16 : -0.30) :
    !world.terminalBrakeActive && ((cue?.pedal === 'boost' && low > brakeLead + timing + 45) ||
      world.trainX < world.level.ramps[0].x || (ratio < limit && low > brakeLead + timing + 120));
  const brake = finish || slowForBridge || (passing < 215 && passing > -250) || rescueTower || ease;
  world.setDriveInput(brake ? -1 : throttle ? 1 : 0);
}

export function buildFormation(world, shape, guided) {
  const placementTicks = shape.placementTicks ?? 32;
  function place(role, x, y = roof) {
    const slot = world.runCards.findIndex(card => card.typeId === role);
    if (!world.canDeploySlot(slot)) return null;
    world.selectLoadoutSlot(slot);
    if (!world.launchAt(x, y)) return null;
    const rider = world.people.at(-1);
    for (let tick = 0; tick < placementTicks; tick++) world.step(DT);
    return rider;
  }
  function tower(x, height, base, cap, floor, halfWidth) {
    const gap = world.level.roofGap;
    const cross = base === 'acrobat' && gap && x >= gap.minX && x <= gap.maxX;
    let top;
    let startLayer = 2;
    if (halfWidth) {
      const left = place(base, x - halfWidth, floor);
      const right = place(base, x + halfWidth, floor);
      if (!left || !right) return;
      top = place(base, (left.p1.x + right.p1.x) / 2, (left.p1.y + right.p1.y) / 2 - 48);
      if (!top) return;
      startLayer = 3;
    } else top = place(base, x, cross ? TRAIN.roofY - 42 : floor);
    for (let layer = startLayer; top && layer <= height && world.remainingPopulation(); layer++) {
      const role = cap && layer === height ? cap : 'thin';
      const placed = place(role, top.p1.x, top.p1.y - 48);
      if (!placed || world.passengerLayer(placed) < 2) break;
      top = placed;
    }
  }

  const { first = [], fillHeight = 4, fillCap, fillFrom = 0 } = shape;
  if (guided) {
    for (let i = 0; i < world.maxPopulation() && world.remainingPopulation(); i++) {
      const point = formationPoint(world, shape, TRAIN.roofY);
      if (!point || !place(point.role, point.x, point.y)) break;
    }
  } else {
    for (const [x, height, base = 'thin', cap, halfWidth] of first) tower(x, height, base, cap, roof, halfWidth);
  }
  for (let i = 0; i < 5 * fillPositions.length && world.remainingPopulation(); i++) {
    const x = (shape.flatX || fillPositions)[(i + fillFrom) % fillPositions.length];
    tower(x, fillHeight, 'thin', fillCap, roof);
  }
}

export function runFormation(level, shape, timing = 0, drive = true, useGuide = false) {
  const towers = (shape.first || []).flatMap(tower => [tower[2], tower[3]]);
  const roles = [...new Set(['thin', ...towers, shape.fillCap, ...(shape.ties?.length ? ['acrobat'] : []), ...(shape.ties?.some(tie => tie[2]) ? ['vip'] : [])].filter(Boolean))];
  assert.ok(roles.every(role => level.unlockedTypes.includes(role)), level.id + ' roster');
  const world = new World(level, 1000 + level.index * 97, { deck: level.unlockedTypes.map(role => cards[role]) });
  world.formationGuideOpen = useGuide;
  buildFormation(world, shape, useGuide);
  const spent = level.maxPop - world.remainingPopulation();
  const booked = {};
  const royalSeats = world.people.filter(p => p.typeId === 'vip' && !p.fallen).map(p => ({ mode: world.royalSeat(p), layer: world.passengerLayer(p) }));
  assert.ok(world.depart(), level.id + ' formation');
  for (const rider of world.people) {
    const key = rider.typeId;
    const support = world.people.find(parent => rider.grips.some(grip => grip.kind === 'shoulder' && grip.targetId === parent.id));
    (booked[key] ||= []).push({ x: Math.round(rider.p0.x), row: rider.boardingLayer, supportedBy: support?.typeId, triangle: rider.grips.filter(grip => grip.triangle).length === 2 });
  }
  world.drainEvents();
  const events = {};
  let firstToy = null;
  let maxTilt = 0;
  for (let tick = 0; tick < 6500 && world.phase !== 'arrived'; tick++) {
    if (typeof drive === 'function') drive(world);
    else if (drive) driveRoute(world, timing, drive === 'rush');
    world.step(DT);
    maxTilt = Math.max(maxTilt, Math.abs(world.tilt));
    for (const e of world.drainEvents()) {
      events[e.type] = (events[e.type] || 0) + 1;
      if (e.type === 'skyRing' && e.toy) firstToy ??= world.runTime;
    }
  }
  assert.equal(world.phase, 'arrived', level.id + ' completed ride');
  const receipt = world.scoreReceipt;
  const coinsHome = world.skyRings.filter(coin => coin.collected && !coin.carrier && !coin.lost);
  assert.equal(receipt.gold, coinsHome.reduce((sum, coin) => sum + COIN_TYPES[coin.coinType || 'regular'].points, 0), level.id + ' every coin brought home scores');
  return {
    score: receipt.total, grade: world.rankOf(receipt.total).name, spent, departureSpend: level.maxPop - world.remainingPopulation(), timed: timing,
    sent: world.departCount, arrived: world.finalCount, layers: receipt.layers, deck: roles, booked, events,
    survivingRoles: Object.fromEntries(roles.map(role => [role, world.people.filter(p => p.typeId === role && !p.fallen).length])),
    coinPoints: receipt.gold, coins: [receipt.routeCoins, receipt.routeMax], mail: receipt.mail,
    skywalk: world.skywalkClears.size, span: world.people.filter(rider => world.isGapSpan(rider)).length,
    king: receipt.kingBonus, crew: receipt.crew, loot: receipt.loot, crates: receipt.crates,
    tie: world.people.filter(rider => world.isRoofTie(rider)).length, schedule: receipt.onTimeBonus,
    kingPositions: world.people.filter(p => p.typeId === 'vip' && !p.fallen).map(p => [Math.round(p.p0.x), Math.round(p.p0.y)]),
    royalSeats, seconds: world.runTime, onTime: world.onTime, firstToy, maxTilt,
  };
}

export const flat = {
  fillHeight: 1, flatX: [-134, 134, -100, 100, -65, 65, -33, 33, 0, -160, 160],
};
export const twoLayer = { first: [[-113, 2], [108, 2]], fillHeight: 2 };

// Repeatable examples using normal boarding and the two pedals.
const tower = (x, height, base, cap) => ({ first: [[x, height, base, cap], [115, 1, base]], fillHeight: 2 });
const twin = (x, y, rear, front, base, cap) => ({ first: [[x, rear, base, cap], [y, front, base, cap]], fillHeight: 2 });
const expertLineups = [
  [twin(-87, 94, 3, 3, 'thin'), 1], [tower(108, 4, 'thin'), 2], [tower(-112, 5, 'fat'), 3],
  [tower(0, 5, 'fat'), 0], [tower(108, 5, 'fat'), 3], [twin(-142, 94, 4, 3, 'fat'), 0],
  [twin(-142, 94, 5, 2, 'fat'), 3], [tower(108, 5, 'fat'), 0], [twin(-142, 94, 4, 4, 'fat'), 3],
  [twin(-142, 94, 4, 4, 'fat', 'vip'), 3], [twin(-142, 94, 4, 4, 'fat', 'vip'), 1],
  [tower(108, 5, 'fat', 'vip'), 1], [tower(108, 5, 'fat', 'vip'), 3], [tower(104, 6, 'fat', 'vip'), 3],
  [twin(-142, 94, 4, 4, 'fat', 'vip'), 2], [tower(0, 5, 'fat', 'vip'), 1],
  [tower(108, 5, 'fat', 'vip'), 3], [tower(108, 5, 'fat', 'vip'), 3],
];

export function runExpert(level, timing = 0, placementTicks = 32, drive = true) {
  const [lineup, profile] = expertLineups[level.index - 1];
  return runFormation(level, { ...lineup, placementTicks }, timing,
    drive ? world => expertDrive(world, profile, timing) : false);
}

export function stationChecks(level) {
  const recipe = FORMATION_GUIDES[level.id].recipe;
  return timingCases.map(([timing, placementTicks]) => {
    const run = (shape, drive = true, useGuide = false) =>
      runFormation(level, { ...shape, placementTicks }, timing, drive, useGuide);
    return {
      station: level.index, timing, placementTicks, population: level.maxPop,
      thresholds: level.targets, reference: level.referenceScore,
      casual: run(flat),
      twoLayer: run(twoLayer),
      fit: run(recipe, true, true),
      idleFit: run(recipe, false, true),
      rush: run(recipe, 'rush', true),
      activeExpert: runExpert(level, timing, placementTicks),
      idleExpert: runExpert(level, timing, placementTicks, false),
      idleTwoLayer: run(twoLayer, false),
      idleFlat: run(flat, false),
      idleTall: run(tower(110, Math.min(8, level.maxPop),
        level.unlockedTypes.includes('fat') ? 'fat' : 'thin', level.unlockedTypes.includes('vip') ? 'vip' : undefined), false),
    };
  });
}

function verify(rows) {
  for (const row of rows) {
    const level = LEVELS[row.station - 1];
    const key = level.id + ' at ' + row.timing;
    const ss = level.targets[3];
    assert.ok(level.referenceScore - ss >= 8 && level.referenceScore - ss <= 14, key + ' SS allowance');
    assert.equal(row.fit.spent, row.population, key + ' whole recommended lineup boards');
    assert.ok(row.fit.firstToy !== null && row.fit.firstToy < 2.5 && row.fit.events.rampLaunch >= 1,
      key + ' the opening crest pays off');
    assert.ok(row.idleFit.seconds >= 20 && row.idleFit.seconds <= 25, key + ' auto-cruise always arrives');
    for (const passive of [row.idleFit, row.idleExpert, row.idleTwoLayer, row.idleFlat, row.idleTall]) {
      assert.ok(!passive.onTime && passive.schedule === 0, key + ' cruising misses the express schedule');
      assert.ok(['C', 'B', 'A'].includes(passive.grade), key + ' cruising ranks below S, got ' + passive.grade);
    }
    for (const trip of [row.fit, row.rush, row.activeExpert]) {
      const { crew, score, loot, coinPoints, mail, crates, schedule, maxTilt } = trip;
      assert.ok(coinPoints <= Math.floor(ss * 0.4), key + ' route coin placement cap');
      assert.ok(maxTilt <= TRAIN_TILT_LIMIT, key + ' physical train tilt stop');
      assert.equal(loot, coinPoints + mail + crates, key + ' loot matches the pickups');
      assert.ok(schedule >= 0 && schedule <= 20, key + ' bounded schedule reward');
      assert.equal(score, crew + loot + schedule, key + ' score matches the ticket');
    }
  }
  for (const station of new Set(rows.map(row => row.station))) {
    const level = LEVELS[station - 1];
    const trials = rows.filter(row => row.station === station);
    const drives = trials.flatMap(row => [row.fit, row.rush, row.activeExpert]);
    const best = Math.max(...drives.filter(trip => trip.grade === 'SS').map(trip => trip.score));
    assert.ok(best >= level.referenceScore,
      level.id + ' the published high-score reference is attainable: ' + best + ' / ' + level.referenceScore);
    assert.ok(trials.some(row => row.rush.onTime || row.activeExpert.onTime), level.id + ' the pedals can make the schedule');
    if (level.tunnels.some(bridge => bridge.walkableDeck)) {
      assert.ok(trials.some(row => row.fit.skywalk || row.rush.skywalk || row.activeExpert.skywalk), level.id + ' a Sprinter reaches a skywalk');
    }
    if (level.roofGap) assert.ok(trials.some(row => row.fit.span === 1 || row.rush.span === 1), level.id + ' an Acrobat holds the gap');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const stationList = process.argv.find(arg => arg.startsWith('--stations='));
  const wanted = stationList?.slice('--stations='.length).split(',').map(Number);
  const stations = wanted ? LEVELS.filter(level => wanted.includes(level.index)) : LEVELS;
  const rows = stations.flatMap(level => stationChecks(level));
  console.log(JSON.stringify(rows));
  if (process.argv.includes('--verify')) {
    verify(rows);
    console.error(`${stations.length} stations passed the balance checks at three input timings`);
  }
}
