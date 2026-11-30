import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { DT, TRAIN, World } from '../src/core/physics.js';
import { LEVELS, SQUAD_CARD_LIST } from '../src/core/levels.js';
import { COIN_TYPES } from '../src/core/coins.js';
import { FORMATION_GUIDES, formationPoint } from '../src/core/formations.js';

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
  for (let tick = 0; tick < 6500 && world.phase !== 'arrived'; tick++) {
    if (drive) driveRoute(world, timing, drive === 'rush');
    world.step(DT);
    for (const e of world.drainEvents()) {
      events[e.type] = (events[e.type] || 0) + 1;
      if (e.type === 'skyRing' && e.toy) firstToy ??= world.runTime;
    }
  }
  assert.equal(world.phase, 'arrived', level.id + ' completed ride');
  assert.equal(world.phase, 'arrived', level.id);
  const receipt = world.scoreReceipt;
  const coinsHome = world.skyRings.filter(coin => coin.collected && !coin.carrier && !coin.lost);
  assert.equal(receipt.gold, coinsHome.reduce((sum, coin) => sum + COIN_TYPES[coin.coinType || 'regular'].points, 0), level.id + ' every coin brought home scores');
  return {
    score: receipt.total, grade: world.rankOf(receipt.total).name, rolePoints: receipt.roleBonus, spent, departureSpend: level.maxPop - world.remainingPopulation(), timed: timing,
    sent: world.departCount, arrived: world.finalCount, layers: receipt.layers, deck: roles, booked, events,
    survivingRoles: Object.fromEntries(roles.map(role => [role, world.people.filter(p => p.typeId === role && !p.fallen).length])),
    coinPoints: receipt.gold, coins: [receipt.routeCoins, receipt.routeMax], mail: receipt.mail,
    skywalk: receipt.skywalkBonus, wind: receipt.sumoBonus, span: receipt.gapBonus,
    king: receipt.kingBonus, crew: receipt.crew, skill: receipt.skill, tie: receipt.tieBonus,
    kingPositions: world.people.filter(p => p.typeId === 'vip' && !p.fallen).map(p => [Math.round(p.p0.x), Math.round(p.p0.y)]),
    royalSeats, seconds: world.runTime, onTime: world.onTime, firstToy,
  };
}

export const flat = {
  fillHeight: 1, flatX: [-134, 134, -100, 100, -65, 65, -33, 33, 0, -160, 160],
};
export const twoLayer = { first: [[-113, 2], [108, 2]], fillHeight: 2 };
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
    };
  });
}

function verify(rows) {
  for (const row of rows) {
    const level = LEVELS[row.station - 1];
    const key = level.id + ' at ' + row.timing;
    const [,, s, ss] = level.targets;
    assert.ok(row.fit.coinPoints <= Math.floor(ss * 0.4), key + ' route coin placement cap');
    assert.ok(row.casual.score < s, key + ' loose placement leaves a formation challenge');
    assert.ok(row.fit.score >= s && row.fit.score > row.casual.score, key + ' the recommended formation is useful');
    assert.equal(row.fit.spent, row.population, key + ' whole recommended lineup boards');
    assert.ok(row.fit.arrived >= Math.ceil(row.population * 0.65), key + ' control leaves most of the crew aboard');
    assert.ok(row.fit.firstToy < 2 && row.fit.events.rampLaunch >= 1, key + ' the opening crest pays off');
    assert.ok(row.fit.seconds >= 19 && row.fit.seconds <= 26, key + ' mixed driving fits a short ride');
    assert.ok(row.idleFit.seconds >= 20 && row.idleFit.seconds <= 25, key + ' auto-cruise always arrives');
    assert.ok(row.rush.onTime && row.rush.seconds < row.fit.seconds, key + ' alternating the pedals can make the schedule');
    if (level.tunnels.some(bridge => bridge.walkableDeck)) assert.ok(row.fit.skywalk >= 6, key + ' a Sprinter reaches a skywalk');
    if (level.roofGap) assert.equal(row.fit.span, 8, key + ' an Acrobat spans the roof gap');
    if ([10, 12, 14, 18].includes(row.station)) assert.equal(row.fit.kingPositions.length, 2, key + ' both Kings can arrive');
    const { crew, score, rolePoints, coinPoints, mail, skill } = row.fit;
    assert.equal(score, crew + rolePoints + coinPoints + mail + skill, key + ' score matches the receipt');
  }
  for (const station of new Set(rows.map(row => row.station))) {
    const level = LEVELS[station - 1];
    const trials = rows.filter(row => row.station === station);
    assert.ok(trials.every(row => row.fit.grade === 'SS' || row.rush.grade === 'SS'), level.id + ' SS survives input variation');
    assert.ok(trials.some(row => Math.max(row.fit.score, row.rush.score, row.twoLayer.score) >= level.referenceScore),
      level.id + ' the published high-score reference is attainable');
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
