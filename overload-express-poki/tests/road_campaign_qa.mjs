import assert from 'node:assert/strict';
import { DT, LEVELS, World } from '../src/core/physics.js';
import { COIN_TYPES } from '../src/core/coins.js';
import { buildFormation, driveRoute, landingPedal } from './formation_balance.mjs';
import { FORMATION_GUIDES } from './station_formations.mjs';

const wakeups = [-2, 0, 2];
const reducedBasicCrew = new Set([3, 5]);
const longerRoute = new Set([6, 8, 12, 18]);
const technicalRoute = new Set([3, 5, 9, 10, 15, 17, 18]);
const precisionHop = new Set([3, 5, 6, 8, 12, 13, 16]);
const simpleGapApproach = { 9: 800, 17: 1000, 18: 825 };
const basicCruise = { 1: 1, 2: 1, 3: 1.2, 6: 1.11, 7: 1.35, 12: 1.41, 13: 1.2, 17: 1.11 };
const basicRunout = { 2: 3980, 4: 4440 };
const advancedBrakeLead = { 1: -4, 18: -24 };
const advancedCruise = {
  2: 1.26, 3: 1.11, 7: 1.27, 8: 1.3, 9: 1.23, 11: 1.16,
  13: 1.31, 14: 1.19, 15: 1.27, 16: 1.04, 17: 1.07,
};
const advancedSkywalkLead = { 5: 205, 6: 140, 18: 165 };
const advancedRampBrake = { 15: 0, 17: 2 };
const advancedStackHeight = { 10: [0, 1, 0], 11: [0, 1, -1] };
const advancedGatePace = {
  2: [0, 0.78, 185], 5: [2300, 0.78, 260], 8: [0, 0.95, 185],
  12: [0, 0.95, 185], 18: [5500, 1.3, 450, 300],
};
const routeEvents = new Set(['rampLaunch', 'rampLand', 'bonk', 'towerBreak', 'gapDrop', 'rockClear', 'rockBump',
  'crateSmash', 'crateBump', 'skywalkClear', 'mailCatch', 'mailClear', 'mailDrop', 'closeCall', 'royalRivals']);

function flatCrew(world, type) {
  const { halfW, noseY, noseW, tailY, tailW, roofY } = world.vehicle;
  const seats = [[-halfW - tailW / 2, tailY], [halfW + noseW / 2, noseY]];
  for (let x = -halfW + 15; x <= halfW - 13; x += type === 'fat' ? 49 : 30) seats.push([x, roofY - 12]);
  for (const [x, y] of seats) {
    if (!world.remainingPopulation()) break;
    assert.equal(world.launchAt(x, y, 0, { typeId: type }), 1);
    for (let tick = 0; tick < 32; tick++) world.step(DT);
  }
}

function ride(world, driver, timing) {
  const { index, maxSpeed } = world.level;
  if (driver === 'A') {
    const deck = world.tunnelAlert;
    const climb = world.track.gradeAt(world.trainX + 30) > 0.08 && world.speed < 115;
    const approach = simpleGapApproach[index] ?? 730;
    const gap = world.track.features.some(feature => feature.kind === 'gap' &&
      world.trainX > feature.x - approach && world.trainX < feature.x + feature.len + 95);
    world.setCrouching(Boolean(deck && !deck.walkableDeck && deck.dist < 160 + timing * 4));
    world.setDriveInput(world.suspension.airborne ? landingPedal(world)
      : world.runTime < 1 || gap || climb ? 1 : 0);
  } else if (driver === 'S' || driver === 'SS') {
    const basic = driver === 'S';
    // Enter the optional upper route from the approach appropriate to the vehicle.
    driveRoute(world, timing * 4 + (basic ? 0 : advancedBrakeLead[index] ?? 0),
      basic ? index === 12 : !technicalRoute.has(index), !basic || index !== 5,
      basic ? 180 : advancedSkywalkLead[index] ?? 180);
    const grounded = !world.suspension.airborne;
    let cruise = advancedCruise[index] ?? Infinity;
    if (basic) {
      cruise = basicCruise[index] ?? (longerRoute.has(index) ? 1.38 : 1.15);
      if (world.trainX > (basicRunout[index] ?? Infinity)) cruise = 1.42;
    }
    if (grounded && world.driveInput > 0 && world.speed > cruise * maxSpeed &&
        (basic || !world.tunnelAlert?.walkableDeck)) world.setDriveInput(0);
    if (grounded && world.driveInput > 0) {
      // Ease the trike onto the first lip. Brake briefly before the steeper advanced approaches.
      const ramp = world.level.ramps[basic && index === 7 ? 0 : basic ? -1 : advancedRampBrake[index]];
      const lead = (ramp?.x ?? Infinity) - world.trainX;
      if (basic && index === 7 && lead > 25 && lead < 215) world.setDriveInput(0);
      if (!basic && lead > 50 && lead < 190) world.setDriveInput(-1);
    }
    const gatePace = !basic && advancedGatePace[index];
    if (gatePace && grounded && world.tunnelAlert?.walkableDeck === false) {
      const [start, speedRatio, approach, exit = 290] = gatePace;
      if (world.trainX > start && world.tunnelAlert.dist < approach && world.tunnelAlert.dist > -exit) {
        world.setCrouching(true);
        world.setDriveInput(world.speed < speedRatio * maxSpeed ? 1 : 0);
      }
    }
    if (driver === 'SS' && precisionHop.has(index) && grounded && world.tilt > -0.33 &&
        world.track.features.some(feature => ['rock', 'gap'].includes(feature.kind) &&
          feature.x - world.trainX > 135 && feature.x - world.trainX < 165)) {
      world.setJumpHeld(true);
      world.requestJump();
    }
  }
}

function leadingEdge(world) {
  const { halfW, noseW, noseY, roofY } = world.vehicle;
  const c = Math.cos(world.tilt), s = Math.sin(world.tilt);
  let lead = Math.max((halfW + noseW) * c - noseY * s, halfW * c - roofY * s);
  for (const rider of world.people) {
    if (rider.fallen || !rider.grips.length || rider.bridgeRun) continue;
    lead = Math.max(lead, rider.p0.x * c - rider.p0.y * s + rider.spec.r0,
      rider.p1.x * c - rider.p1.y * s + rider.spec.r1);
  }
  return world.trainX + lead;
}

function trial(level, driver, timing) {
  const fat = driver === 'fat';
  const flat = fat || driver === 'flat';
  const world = new World(fat ? { ...level, unlockedTypes: ['fat'], newType: 'fat' } : level, 1000 + level.index * 97 + timing);
  if (flat) flatCrew(world, fat ? 'fat' : 'thin');
  else {
    const index = level.index;
    const guide = FORMATION_GUIDES[level.id].recipe;
    const height = advancedStackHeight[index];
    const simpleSeats = level.maxPop - (index === 2 ? 4 : index === 1 || reducedBasicCrew.has(index) ? 3 : index === 18 ? 1 : 2);
    const setup = driver === 'A' ? {
      first: [[-115, 3], [110, 3], [0, 2]],
      ties: [], fillHeight: 1, maxLayer: 3, maxCrew: Math.min(index === 9 || index === 14 ? 8 : 7, level.maxPop),
    } : driver === 'S' ? {
      ...guide, first: guide.first.map(([x, h, ...rest]) => [x, Math.min(3, h), ...rest]),
      maxCrew: simpleSeats, maxLayer: 3,
    } : height ? { ...guide, first: guide.first.map(([x, layers, ...rest], i) => [x, layers + height[i], ...rest]) } : guide;
    buildFormation(world, { ...setup, placementTicks: 32 + timing }, true);
  }
  assert.ok(world.depart(), level.id + ' ' + driver);
  const maxLayer = Math.max(...world.people.map(rider => rider.boardingLayer ?? 0));
  if (flat) assert.equal(maxLayer, 1, level.id + ' ' + driver);
  if (driver === 'A') assert.ok(maxLayer >= 2 && maxLayer <= 3, level.id + ' A');
  const bridges = level.tunnels.filter(bridge => !bridge.walkableDeck);
  const recovery = [];
  let lastLaunch = null, lastLanding = null;
  let jumps = 0, clean = 0, skywalk = 0;
  const encounters = {};
  for (let tick = 0; tick < 95 / DT && world.phase === 'running'; tick++) {
    ride(world, driver, timing);
    world.step(DT);
    for (const event of world.drainEvents()) {
      if (routeEvents.has(event.type)) encounters[event.type] = (encounters[event.type] ?? 0) + 1;
      if (event.type === 'jump') jumps++;
      if (event.type === 'rampLaunch') lastLaunch = world.runTime;
      if (event.type === 'rampLand' && event.kind === 'clean') clean++;
      if (event.type === 'skywalkClear') skywalk++;
    }
    if (lastLaunch !== null && world.suspension.landed && !world.suspension.airborne) {
      lastLanding = world.runTime;
      lastLaunch = null;
    }
    const bridge = bridges[recovery.length];
    if (bridge && leadingEdge(world) >= bridge.x) {
      recovery.push({ x: bridge.x, seconds: lastLanding === null ? null : world.runTime - lastLanding, inFlight: lastLaunch !== null });
    }
  }
  const high = world.skyRings.filter(ring => ring.collected && (ring.toy || ring.coinType !== 'regular')).length;
  if (world.phase === 'arrived') {
    const receipt = world.scoreReceipt;
    const coins = world.skyRings.filter(ring => ring.collected);
    const coinPoints = coins.reduce((points, ring) => points + COIN_TYPES[ring.coinType || 'regular'].points, 0);
    assert.equal(receipt.gold, coinPoints, level.id + ' every pickup scores');
    assert.equal(receipt.loot, receipt.gold + receipt.mail + receipt.crates + (receipt.stunts ?? 0), level.id + ' loot receipt');
    assert.equal(receipt.total, receipt.crew + receipt.loot + receipt.onTimeBonus, level.id + ' score receipt');
  }
  if (flat) {
    assert.equal(high, 0, level.id + ' flat high-value pickups');
    assert.equal(world.scoreReceipt?.mail ?? 0, 0, level.id + ' flat mail');
  }
  const loot = world.scoreReceipt?.loot ?? 0;
  return { driver, timing, phase: world.phase, score: world.finalScore, ratingScore: world.rankScore(world.finalScore),
    rank: world.rankOf(world.finalScore).name, boarded: world.departCount, arrived: world.finalCount, maxLayer,
    seconds: world.runTime, endX: world.trainX, onTime: world.onTime, loot, high, jumps, clean, skywalk,
    mail: world.scoreReceipt?.mail ?? 0, encounters, recovery };
}

function audit(level) {
  const world = new World(level);
  const coins = Object.fromEntries(Object.keys(COIN_TYPES).map(type =>
    [type, world.skyRings.filter(ring => ring.coinType === type).length]));
  const [low, high] = [[15, 26], [26, 35], [35, 42]][level.world - 1];
  const count = Object.values(coins).reduce((total, value) => total + value, 0);
  assert.ok(count >= low && count <= high, level.id + ' coin count');
  assert.equal(count, level.routeCoins.count);
  assert.equal(coins.star, level.routeCoins.stars);
  assert.equal(coins.gem, level.routeCoins.gems);
  assert.ok(world.skyRings.filter(ring => ring.coinType !== 'regular' || ring.toy).every(ring => ring.minLayer >= 2),
    level.id + ' high-value pickups require stacked riders');
  const trials = Object.fromEntries(['flat', 'fat', 'A', 'S', 'SS'].map(driver =>
    [driver, wakeups.map(timing => trial(level, driver, timing))]));
  const walkableDecks = level.tunnels.filter(bridge => bridge.walkableDeck).length;
  const roadGaps = world.track.features.filter(feature => feature.kind === 'gap').length;
  return { station: level.id, vehicle: level.vehicleId, population: level.maxPop, targets: level.targets, walkableDecks, roadGaps,
    reference: level.referenceScore, deadline: level.onTimeTarget, coins, trials };
}

function verify(row) {
  const issues = [];
  const { station, targets, reference, trials } = row;
  for (const [driver, runs] of Object.entries(trials)) {
    const expected = driver === 'flat' || driver === 'fat' ? 'C' : driver;
    for (const run of runs) {
      if (run.rank !== expected || (expected !== 'C' && run.phase !== 'arrived')) {
        issues.push({ station, driver, expected, ...run });
      }
      if (driver === 'S' || driver === 'SS') {
        const short = run.recovery.filter(gate => gate.inFlight || (gate.seconds !== null && gate.seconds < 1.2 - 1e-9));
        if (short.length) issues.push({ station, driver, timing: run.timing, short });
      }
      if (driver === 'SS' && (run.boarded !== row.population || run.skywalk < row.walkableDecks)) {
        issues.push({ station, driver, timing: run.timing, boarded: run.boarded, skywalk: run.skywalk });
      }
      if (driver === 'SS' && (run.seconds < 14 || run.seconds > 20)) {
        issues.push({ station, driver, timing: run.timing, seconds: run.seconds, reason: 'advanced finish outside 14–20 seconds' });
      }
    }
  }
  const slack = reference - targets[3];
  if (slack < 8 || slack > 14 || Math.max(...trials.SS.map(run => run.ratingScore)) < reference) {
    issues.push({ station, reference, slack });
  }
  if (row.coins.regular + row.coins.star * 4 + row.coins.gem * 8 > Math.floor(targets[3] * 0.4)) {
    issues.push({ station, coins: row.coins, reason: 'route coin budget exceeds 40% of SS' });
  }
  if (!trials.SS.some(run => run.clean > 0 && run.high > 0)) {
    issues.push({ station, reason: 'no SS replay landed cleanly and collected an elevated pickup' });
  }
  if (row.roadGaps && !trials.SS.some(run => run.phase === 'arrived' && !run.encounters.gapDrop)) {
    issues.push({ station, reason: 'no SS replay crossed all road gaps cleanly' });
  }
  return issues;
}

const rawStations = process.argv.find(arg => arg.startsWith('--stations='));
const stations = rawStations ? new Set(rawStations.slice(11).split(',').map(Number)) : null;
const selectedLevels = LEVELS.filter(level => !stations || stations.has(level.index));
assert.ok(!stations || selectedLevels.length === stations.size, 'Unknown station in ' + rawStations);
const rows = selectedLevels.map(audit);
const issues = rows.flatMap(verify);
console.log(JSON.stringify({ rows, issues }));
if (!process.argv.includes('--measure') && issues.length) process.exitCode = 1;
