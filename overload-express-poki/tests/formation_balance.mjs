import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { DT, TRAIN, World } from '../src/core/physics.js';
import { LEVELS, SQUAD_CARD_LIST } from '../src/core/levels.js';
import { COIN_TYPES } from '../src/core/coins.js';
import { FORMATION_GUIDES } from '../src/core/formations.js';
import { STATION_TRIALS, FOCUS_STATIONS } from './station_formations.mjs';

const cards = Object.fromEntries(SQUAD_CARD_LIST.map(card => [card.typeId, card.id]));
const roof = TRAIN.roofY - 12;
const fillPositions = [-110, 95, -55, 130, 54, 0, -138, 180, -194, 218, -222];
const timingCases = [[-16, 30], [0, 32], [18, 35]];

function buildFormation(world, shape) {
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
  function tower(x, height, base, cap, floor, capLayer) {
    const explicitLevel = capLayer > 0 && capLayer <= height;
    const gap = world.level.roofGap;
    const cross = base === 'tall' && gap && x >= gap.minX && x <= gap.maxX;
    let top = place(base, x, cross ? TRAIN.roofY - 48 : floor);
    for (let layer = 2; top && layer <= height && world.remainingBudget(); layer++) {
      const role = cap && layer === (explicitLevel ? capLayer : height) && world.remainingBudget() >= world.unitCost(cap) ? cap : 'thin';
      const placed = place(role, top.p1.x, top.p1.y - 48);
      if (!placed || world.passengerLayer(placed) < 2) break;
      top = placed;
    }
  }

  const { extras = [], first = [], fillHeight = 4, fillCap, fillFrom = 0 } = shape;
  for (const [role, x, y] of extras) place(role, x, y);
  for (const [x, height, base = 'thin', cap, capLayer] of first) tower(x, height, base, cap, roof, capLayer);
  for (let i = 0; i < 5 * fillPositions.length && world.remainingBudget(); i++) {
    const x = (shape.flatX || fillPositions)[(i + fillFrom) % fillPositions.length];
    tower(x, fillHeight, 'thin', fillCap, roof);
  }
}

export function runFormation(level, shape, timing = 0, drive = true, useGuide = false) {
  const extras = (shape.extras || []).map(placement => placement[0]);
  const towers = (shape.first || []).flatMap(tower => [tower[2], tower[3]]);
  const roles = [...new Set(['thin', ...extras, ...towers, shape.fillCap].filter(Boolean))];
  assert.ok(roles.every(role => level.unlockedTypes.includes(role)), level.id + ' roster');
  const world = new World(level, 2027 + level.index, { deck: level.unlockedTypes.map(role => cards[role]) });
  world.formationGuideOpen = useGuide;
  buildFormation(world, shape);
  const spent = level.maxWeight - world.remainingBudget();
  const booked = {};
  assert.ok(world.depart(), level.id + ' formation');
  for (const rider of world.people) {
    const key = rider.typeId;
    const support = world.people.find(parent => rider.grips.some(grip => grip.kind === 'shoulder' && grip.targetId === parent.id));
    (booked[key] ||= []).push({ x: Math.round(rider.p0.x), row: rider.boardingLayer, door: rider.onSideWall, supportedBy: support?.typeId });
  }
  world.drainEvents();
  const events = {};
  let lastRamp;
  for (let tick = 0; tick < 6500 && world.phase !== 'arrived'; tick++) {
    if (drive) {
      const bridge = world.tunnelAlert;
      const underBridge = bridge && !bridge.walkableDeck && bridge.dist <= 175 + timing;
      const duck = Boolean(underBridge || world.passingAlert || world.terminalBrakeActive);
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
    score: receipt.total, grade: world.rankOf(receipt.total).name, rolePoints: receipt.roleBonus, spent, departureSpend: level.maxWeight - world.remainingBudget(), timed: timing,
    sent: world.departCount, arrived: world.finalCount, layers: receipt.layers, deck: roles, booked, events,
    survivingRoles: Object.fromEntries(roles.map(role => [role, world.people.filter(p => p.typeId === role && !p.fallen).length])),
    coinPoints: receipt.gold, coins: [receipt.routeCoins, receipt.routeMax], mail: receipt.mail,
    skywalk: receipt.skywalkBonus, wind: receipt.sumoBonus, road: receipt.hitchhiker, span: receipt.gapBonus,
    king: receipt.kingBonus, crew: receipt.crew,
    roadside: world.hitchhikers.filter(p => p.picked && p.roadside).map(p => ({ x: p.x, })),
  };
}

export const flat = {
  fillHeight: 1, flatX: [-216, 195, -145, 98, -67, 130, 70, -112, 235, -241, 0],
};
export const twoLayer = { first: [[-113, 2], [108, 2]], fillHeight: 2 };
export const blindTower = { first: [[-96, 5], [104, 5]], fillHeight: 4 };

function positionChecks(level, shape) {
  return [-12, 12].map(offset => {
    const shifted = structuredClone(shape);
    shifted.first[0][0] += offset;
    const free = runFormation(level, shifted);
    const guided = runFormation(level, shifted, 0, true, true);
    return { offset, free: { score: free.score, grade: free.grade }, guided: { score: guided.score, grade: guided.grade } };
  });
}

function shorterRun(level, shape, height, timing, placementTicks, guided) {
  const first = shape.first.map(([x, rows, ...roles]) => [x, Math.min(rows, height), ...roles]);
  const run = runFormation(level, { ...shape, first, fillHeight: height === 5 ? 4 : 3, placementTicks }, timing, true, guided);
  return { height, score: run.score, grade: run.grade, spent: run.spent, rolePoints: run.rolePoints, arrived: run.arrived };
}

export function stationChecks(level, plans = STATION_TRIALS[level.index - 1]) {
  const guided = Boolean(FORMATION_GUIDES[level.id].recipe);
  return timingCases.map(([timing, placementTicks]) => ({
    station: level.index, timing, budget: level.maxWeight, thresholds: level.targets, reference: level.referenceScore,
    casual: runFormation(level, flat, timing),
    twoLayer: runFormation(level, twoLayer, timing),
    plainThree: shorterRun(level, { first: [[-113, 3], [108, 3]] }, 3, timing, placementTicks, false),
    middle: [3, 4, 5].map(height => shorterRun(level, plans.fit, height, timing, placementTicks, guided)),
    generic: runFormation(level, blindTower, timing),
    mismatch: runFormation(level, plans.mismatch, timing),
    fit: runFormation(level, plans.fit, timing, true, guided),
    idleFit: runFormation(level, plans.fit, timing, false, guided),
    ...(timing === 0 ? { position: positionChecks(level, plans.fit) } : {}),
    ...(FOCUS_STATIONS.includes(level.index) && timing === 0 ? {
      stress: [-36, 36].map(offset => runFormation(level, plans.fit, offset, true, true)),
      boardingPace: [[30, -20], [33, 24], [39, 30]].map(([placementTicks, offset]) =>
        runFormation(level, { ...plans.fit, placementTicks }, offset, true, true)),
    } : {}),
  }));
}

function verify(rows) {
  for (const row of rows) {
    const level = LEVELS[row.station - 1];
    const key = level.id + ' at ' + row.timing;
    assert.ok(FORMATION_GUIDES[level.id].marks.every(([role]) => row.fit.deck.includes(role)), key + ' guide and tested crew');
    for (const style of ['casual','twoLayer','generic','mismatch','fit']) {
      assert.equal(row[style].spent, row.budget, key + ' full available budget for ' + style);
    }
    assert.ok(['B', 'A'].includes(row.casual.grade), key + ' flat full-budget placement');
    assert.ok(['B', 'A'].includes(row.twoLayer.grade), key + ' two layers should not earn S');
    assert.equal(row.fit.grade, 'SS', key + ' viable advised formation');
    for (const trial of [row.plainThree, ...row.middle]) {
      assert.equal(trial.spent, row.budget, key + ' full budget for intermediate trials');
    }
    if (row.station === 6) {
      assert.equal(row.fit.road, 16, key + ' Gecko boards both roadside passengers');
      assert.equal(row.fit.wind, 8, key + ' Sumo anchors the front tower');
      assert.ok(row.fit.score - row.mismatch.score >= row.fit.road && row.mismatch.grade !== 'SS', key + ' Gecko fares make the difference at the mastery line');
    }
    assert.ok(row.fit.score - row.casual.score >= 50 && row.fit.score >= 1.4 * row.casual.score, key + ' separates from casual');
    assert.ok(row.fit.score > row.twoLayer.score, key + ' separates from two layers');
    if (row.station === 17) {
      assert.ok(row.fit.score - row.idleFit.score >= 40, key + ' full-speed driving still matters');
    }
    if (FOCUS_STATIONS.includes(level.index)) {
      assert.ok(row.fit.score - row.idleFit.score >= 30, key + ' correct driving matters');
      assert.ok(row.fit.score - Math.max(row.mismatch.score, row.generic.score) >= 20, key + ' route-fit advantage');
      assert.ok(row.generic.grade !== 'SS' && row.mismatch.grade !== 'SS', key + ' comparison runs below mastery');
      if (row.station === 13) assert.equal(row.fit.skywalk, 12, key + ' finishes both skywalks');
      else assert.ok(row.fit.king >= (row.station === 12 ? 16 : 32), key + ' keeps the high royal riders');
      if ([14, 18].includes(row.station)) assert.equal(row.fit.road, 16, key + ' boards both roadside passengers');
      assert.ok(!row.stress || row.stress.every(run => run.grade === 'SS'), key + ' wider input window');
      assert.ok(!row.boardingPace || row.boardingPace.every(run => run.grade === 'SS'), key + ' varying boarding pace');
    }
    if ([7,8,9,11,17].includes(row.station)) {
      assert.ok(row.fit.booked.thin.some(p => p.supportedBy === 'tall'), key + ' tower actually uses the cable');
    }
  }
  for (const level of LEVELS) {
    const trials = rows.filter(row => row.station === level.index);
    assert.ok([0, 1, 2].some(index => trials.filter(row => row.middle[index].grade === 'S').length >= 2),
      level.id + ' a specific shorter formation can reliably earn S without reaching SS');
  }
  assert.ok(rows.filter(row => row.casual.grade === 'B').length >= 51, 'Flat runs usually land in B');
  assert.ok(rows.filter(row => row.twoLayer.grade === 'A').length >= 51, 'Two-layer runs usually land in A');
  const fitTotal = rows.reduce((sum, row) => sum + row.fit.score, 0);
  const goldShare = rows.reduce((sum, row) => sum + row.fit.coinPoints, 0) / fitTotal;
  assert.ok(goldShare >= 0.20 && goldShare <= 0.36, 'Route gold share across the tested campaign');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = LEVELS.flatMap(level => stationChecks(level));
  console.log(JSON.stringify(rows));
  if (process.argv.includes('--verify')) verify(rows);
}
