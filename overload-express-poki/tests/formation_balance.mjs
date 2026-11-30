import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { DT, TRAIN, World } from '../src/core/physics.js';
import { LEVELS, SQUAD_CARD_LIST } from '../src/core/levels.js';
import { COIN_TYPES } from '../src/core/coins.js';
import { FORMATION_GUIDES, formationPoint } from '../src/core/formations.js';
import { STATION_TRIALS } from './station_formations.mjs';

const cards = Object.fromEntries(SQUAD_CARD_LIST.map(card => [card.typeId, card.id]));
const roof = TRAIN.roofY - 12;
const fillPositions = [-110, 95, -55, 130, 54, 0, -138, 180, -194, 218, -222];
const timingCases = [[-16, 30], [0, 32], [18, 35]];

function buildFormation(world, shape, guided) {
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
  let lastRamp;
  for (let tick = 0; tick < 6500 && world.phase !== 'arrived'; tick++) {
    if (drive) {
      const bridge = world.tunnelAlert;
      const underBridge = bridge && !bridge.walkableDeck && bridge.dist <= 175 + timing;
      const duck = Boolean(underBridge || world.passingAlert || world.terminalBrakeActive || world.tipWarning);
      if (world.crouching && !duck) world.releaseBridgeBank();
      world.crouching = duck;
      const yellow = bridge?.walkableDeck && bridge.dist > 28 && bridge.dist < (bridge.jumpAt ?? 125) + timing;
      const ramp = level.ramps.find(r => r.x - world.trainX > -22 && r.x - world.trainX < 125 + timing);
      if (!duck && !world.jumpCooldown) {
        if (yellow || world.hasCliffhanger()) world.triggerJump();
        else if (ramp && ramp !== lastRamp) { world.triggerJump(); lastRamp = ramp; }
      }
    }
    world.step(DT);
    for (const e of world.drainEvents()) events[e.type] = (events[e.type] || 0) + 1;
  }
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
    royalSeats,
  };
}

export const flat = {
  fillHeight: 1, flatX: [-134, 134, -100, 100, -65, 65, -33, 33, 0, -160, 160],
};
export const twoLayer = { first: [[-113, 2], [108, 2]], fillHeight: 2 };
export const blindTower = { first: [[-96, 5], [104, 5]], fillHeight: 4 };

function shorterRun(level, shape, height, timing, placementTicks, guided) {
  const first = shape.first.map(([x, rows, ...roles]) => [x, Math.min(rows, height), ...roles]);
  const ties = shape.ties.map(([x, layer, royal]) => [x, Math.min(layer, Math.max(1, height - (royal ? 2 : 1))), royal]);
  const run = runFormation(level, { ...shape, first, ties, fillHeight: height === 5 ? 4 : 3, placementTicks }, timing, true, guided);
  return { height, score: run.score, grade: run.grade, spent: run.spent, rolePoints: run.rolePoints, arrived: run.arrived };
}

export function stationChecks(level, plans = STATION_TRIALS[level.index - 1]) {
  const guided = Boolean(FORMATION_GUIDES[level.id].recipe);
  return timingCases.map(([timing, placementTicks]) => {
    const run = (shape, drive = true, useGuide = false) =>
      runFormation(level, { ...shape, placementTicks }, timing, drive, useGuide);
    return {
      station: level.index, timing, placementTicks, population: level.maxPop,
      thresholds: level.targets, reference: level.referenceScore,
      casual: run(flat),
      twoLayer: run(twoLayer),
      middle: [3, 4, 5].map(height => shorterRun(level, plans.fit, height, timing, placementTicks, guided)),
      generic: run(blindTower),
      mismatch: run(plans.mismatch, true, guided),
      fit: run(plans.fit, true, guided),
      idleFit: run(plans.fit, false, guided),
    };
  });
}

function verify(rows) {
  for (const row of rows) {
    const level = LEVELS[row.station - 1];
    const key = level.id + ' at ' + row.timing;
    const [,, s, ss] = level.targets;
    const margin = level.referenceScore - ss;
    const moreScore = row.fit.score - row.mismatch.score;
    assert.ok(margin >= 8 && margin <= 14, key + ' has 8–14 points of SS headroom');
    if (row.station === 1) assert.equal(margin, 8, key + ' tutorial headroom');
    if (row.station >= 13 && row.station <= 16) assert.ok(margin >= 10 && margin <= 12, key + ' late-game headroom');
    if (row.station === 18) assert.ok(margin >= 12, key + ' final-station headroom');
    assert.ok(row.fit.coinPoints <= Math.floor(ss * 0.4), key + ' route coin placement cap');
    if (level.tunnels.some(bridge => !bridge.walkableDeck)) {
      assert.ok(row.idleFit.score < s, key + ' idle driving misses the low-bridge mastery line');
    } else {
      assert.ok(row.fit.score >= row.idleFit.score && row.fit.skill > 0, key + ' timely input adds driving credit');
    }
    assert.equal(row.casual.grade, 'B', key + ' flat placement');
    assert.equal(row.twoLayer.grade, 'A', key + ' two-layer placement');
    assert.equal(row.fit.grade, 'SS', key + ' advised formation');
    assert.equal(row.fit.spent, row.population, key + ' all population used for the advised formation');
    if (row.station === 3) {
      assert.ok(!row.mismatch.deck.includes('fat'), key + ' matched crew uses only Sprinters');
      assert.ok(row.fit.arrived >= row.mismatch.arrived, key + ' Sumo bases protect the taller formation');
      assert.ok(moreScore >= 15, key + ' Sumo anchors keep the high stacks together');
    }
    if (row.station === 5) assert.ok(row.fit.skywalk === 6 && moreScore >= 8, key + ' Sumo and the yellow skywalk');
    if ([7, 9].includes(row.station)) assert.ok(row.fit.span === 8 && moreScore >= 20, key + ' Acrobat span advantage');
    if (row.station === 13) assert.ok(row.fit.skywalk === 12 && row.mismatch.score < ss,
      key + ' Sumo and both skywalks pay off');
    if ([10, 12, 14, 18].includes(row.station)) {
      assert.equal(row.fit.kingPositions.length, 2, key + ' both Kings arrived');
      assert.ok(!row.mismatch.deck.includes('vip') && moreScore >= 15, key + ' royal tower advantage');
    }
  }
  for (const level of LEVELS) {
    const trials = rows.filter(row => row.station === level.index);
    assert.ok([0, 1, 2].some(index => trials.filter(row => row.middle[index].grade === 'S').length >= 2),
      level.id + ' a shorter formation reliably earns S');
    const best = Math.max(...trials.map(row => row.fit.score));
    const reference = best >= level.referenceScore ? best
      : runFormation(level, { ...STATION_TRIALS[level.index - 1].fit, placementTicks: 34 }, 0, true, true).score;
    assert.ok(reference >= level.referenceScore, level.id + ' reference is attainable');
  }
  const getSum = (...fields) => rows.reduce((sum, row) =>
    sum + fields.reduce((total, field) => total + row.fit[field], 0), 0);
  const fitTotal = getSum('score');
  const pillars = [
    ['Layer', getSum('crew'), 0.40, 0.48],
    ['Route coins', getSum('coinPoints'), 0.25, 0.31],
    ['Roles', getSum('rolePoints'), 0.10, 0.16],
    ['Mail', getSum('mail'), 0.08, 0.12],
    ['Driving', getSum('skill'), 0.035, 0.10],
  ];
  assert.equal(pillars.reduce((sum, [, points]) => sum + points, 0), fitTotal, 'Five pillars sum to the recorded total');
  for (const [name, points, low, high] of pillars) {
    const share = points / fitTotal;
    assert.ok(share >= low && share <= high, name + ' share ' + share);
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
    console.error('18 stations passed the balance checks at three input timings');
  }
}
