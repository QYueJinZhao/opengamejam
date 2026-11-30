import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DT, TRAIN, World } from '../src/core/physics.js';
import { LEVELS, SQUAD_CARD_LIST } from '../src/core/levels.js';
import { COIN_TYPES } from '../src/core/coins.js';
import { FORMATION_GUIDES, formationPoint } from './station_formations.mjs';

const cards = Object.fromEntries(SQUAD_CARD_LIST.map(card => [card.typeId, card.id]));
const fillPositions = [-110, 95, -55, 130, 54, 0, -138, 180, -194, 218, -222];
const timingCases = [[-16, 30], [0, 32], [18, 35]];

function holdHop(world, ready) {
  world.setJumpHeld(world.time - world.lastJumpAt < 0.16);
  if (ready && world.time - world.lastJumpAt >= 0.5) {
    world.setJumpHeld(true);
    world.requestJump();
  }
}

export function landingPedal(world) {
  const contactX = world.trainX + world.speed * 0.16;
  const pitch = world.tilt + Math.atan(world.track.gradeAt(contactX));
  const error = Math.atan2(Math.sin(pitch), Math.cos(pitch)) + world.tiltV * 0.13;
  return Math.abs(error) > 0.075 ? Math.sign(error) : 0;
}

export function driveRoute(world, timing = 0, rush = false, seekSkywalk = true) {
  const cue = world.drivingCue();
  const bridge = world.tunnelAlert;
  const blackDist = bridge && !bridge.walkableDeck ? bridge.dist : Infinity;
  const stationFinish = world.terminalBrakeActive && world.level.distance - world.trainX <= 145 + timing;
  const needsBrake = ['counter', 'tension', 'tilt'].includes(cue?.kind) ||
    (!rush && ['wash', 'seesaw'].includes(cue?.kind));
  const narrowClearance = blackDist < (rush ? 96 : 145) + timing;
  const steepAndSlow = world.speed < 105 && world.track.gradeAt(world.trainX + 26) > 0.08;
  const brake = !steepAndSlow && world.speed > 90 && (stationFinish || narrowClearance || needsBrake);
  world.setDriveInput(world.suspension.airborne ? landingPedal(world)
    : cue?.kind === 'rollover' ? (cue.pedal === 'brake' ? -1 : 1) : brake ? -1 : 1);
  world.setCrouching(brake || narrowClearance);
  const jump = seekSkywalk && bridge?.walkableDeck && bridge.dist >= -10 && bridge.dist < 180;
  holdHop(world, jump);
}

function expertDrive(world, profile, timing) {
  if (profile === 0) return driveRoute(world, timing, true);
  if (profile >= 4) {
    const bridge = world.tunnelAlert;
    const low = bridge && !bridge.walkableDeck ? bridge.dist : Infinity;
    const finish = world.terminalBrakeActive && world.level.distance - world.trainX < 110;
    const roughTrackBrake = profile === 5 && ['wash', 'seesaw', 'counter'].includes(world.drivingCue()?.kind) &&
      world.speed > world.level.maxSpeed * 0.85;
    world.setDriveInput(finish || roughTrackBrake ? -1 : 1);
    world.setCrouching(low < 250 + timing || finish || roughTrackBrake ||
      (profile === 5 && world.tipWarning?.progress > 0.5));
    holdHop(world, bridge?.walkableDeck && bridge.dist < 130);
    return;
  }
  const brakeLead = [0, 85, 122, 68][profile];
  const bridge = world.tunnelAlert;
  const low = bridge && !bridge.walkableDeck ? bridge.dist : Infinity;
  const slowForBridge = low < brakeLead + timing;
  const finish = world.terminalBrakeActive && world.level.distance - world.trainX < 110;
  const rescueTower = world.tipWarning?.progress > (profile === 3 ? 0.62 : 0.33);
  const cue = world.drivingCue();
  const technical = profile === 2 && cue?.kind === 'wash' && world.speed > world.level.maxSpeed * 0.58;
  const ease = (profile === 2 && cue?.kind === 'tension' && world.accelX > 175) ||
    (world.suspension.airborne && world.tilt < -0.14 && world.suspension.vy > 25);
  world.setDriveInput(finish || slowForBridge || technical || rescueTower ? -1 : ease ? 0 : 1);
  world.setCrouching(finish || slowForBridge || technical || rescueTower);
  holdHop(world, (cue?.kind === 'skywalk' && bridge.dist < 130) || world.level.ramps.some(ramp => Math.abs(ramp.x - world.trainX) < 85));
}

function roadShape(world, shape) {
  const ratio = world.vehicle.halfW / TRAIN.halfW;
  const move = x => Math.round(x * ratio);
  const baseX = x => {
    const moved = move(x);
    const gap = world.roofGap;
    if (!gap || moved < gap.minX || moved > gap.maxX) return moved;
    return moved ? (moved < 0 ? gap.minX - 10 : gap.maxX + 10) : moved;
  };
  return {
    ...shape,
    first: (shape.first || []).map(([x, h, base, cap, pair]) =>
      [base === 'acrobat' && x === 0 ? 0 : baseX(x), h, base, cap, pair ? Math.min(pair, world.vehicle.halfW * 0.47) : undefined]),
    ties: (shape.ties || []).map(([x, layer, royal]) => [move(x), layer, royal]),
    flatX: (shape.flatX || fillPositions).map(baseX),
  };
}

export function buildFormation(world, shape, guided) {
  const roof = world.vehicle.roofY - 12;
  if (world.vehicle.id) shape = roadShape(world, shape);
  const placementTicks = shape.placementTicks ?? 32;
  function place(role, x, y = roof) {
    if (shape.maxCrew && world.onBoardCount() >= shape.maxCrew) return null;
    const slot = world.runCards.findIndex(card => card.typeId === role);
    if (!world.canDeploySlot(slot)) return null;
    world.selectLoadoutSlot(slot);
    if (!world.launchAt(x, y)) return null;
    const rider = world.people.at(-1);
    for (let tick = 0; tick < placementTicks; tick++) world.step(DT);
    return rider;
  }
  function tower(x, height, base, cap, floor, halfWidth) {
    const gap = world.roofGap;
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
    } else top = place(base, x, cross ? world.vehicle.roofY - 42 : floor);
    for (let layer = startLayer; top && layer <= height && world.remainingPopulation(); layer++) {
      const role = cap && layer === height ? cap : 'thin';
      const placed = place(role, top.p1.x, top.p1.y - 48);
      if (!placed || world.passengerLayer(placed) < 2) break;
      top = placed;
    }
  }

  const { first = [], fillHeight = 4, fillBase = 'thin', fillCap, fillFrom = 0 } = shape;
  if (guided) {
    for (let i = 0; i < world.maxPopulation() && world.remainingPopulation(); i++) {
      const point = formationPoint(world, shape, world.vehicle.roofY);
      if (!point || !place(point.role, point.x, point.y)) break;
    }
  } else {
    for (const [x, height, base = 'thin', cap, halfWidth] of first) tower(x, height, base, cap, roof, halfWidth);
  }
  if (world.vehicle.id && guided && world.remainingPopulation()) {
    const { halfW, noseY, noseW, tailY, tailW, roofY } = world.vehicle;
    for (const [x, y] of [[-halfW - tailW / 2, tailY], [halfW + noseW / 2, noseY]]) {
      if (world.remainingPopulation()) place('thin', x, y);
    }
    while (world.remainingPopulation() && world.onBoardCount() < (shape.maxCrew ?? Infinity)) {
      const active = world.people.filter(p => !p.fallen && !p.flying && !p.seatPose && p.typeId !== 'vip');
      const tops = active.filter(p => !active.some(r => r.grips.some(g => g.kind === 'shoulder' && g.targetId === p.id)))
        .sort((a, b) => world.passengerLayer(a) - world.passengerLayer(b));
      const top = tops.find(p => world.passengerLayer(p) < (shape.maxLayer ?? 5) &&
        world.previewFormation(p.p1.x, p.p1.y - 48, { typeId: 'thin' })[0]?.support === p.id);
      if (top && place('thin', top.p1.x, top.p1.y - 48)) continue;
      const sides = world.roofGap ? [world.roofGap.minX - 12, world.roofGap.maxX + 12] : [-halfW * 0.72, halfW * 0.72, 0];
      const free = sides.find(x => !active.some(p => Math.abs(x - p.p0.x) < 29 && p.p0.y > roofY - 40));
      if (free === undefined || !place('thin', free, roof)) break;
    }
    return;
  }
  const positions = shape.flatX || fillPositions;
  for (let i = 0; i < 5 * positions.length && world.remainingPopulation(); i++) {
    const x = positions[(i + fillFrom) % positions.length];
    tower(x, fillHeight, fillBase, fillCap, roof);
  }
}

export function runFormation(level, shape, timing = 0, drive = true, useGuide = false) {
  const towers = (shape.first || []).flatMap(tower => [tower[2], tower[3]]);
  const roles = [...new Set(['thin', ...towers, shape.fillBase, shape.fillCap, ...(shape.ties?.length ? ['acrobat'] : []), ...(shape.ties?.some(tie => tie[2]) ? ['vip'] : [])].filter(Boolean))];
  assert.ok(roles.every(role => level.unlockedTypes.includes(role)), level.id + ' roster');
  const world = new World(level, 1000 + level.index * 97, { deck: level.unlockedTypes.map(role => cards[role]) });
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
  const maxTicks = Math.ceil((drive ? 150 : 420) / DT);
  for (let tick = 0; tick < maxTicks && world.phase === 'running'; tick++) {
    if (typeof drive === 'function') drive(world);
    else if (drive) driveRoute(world, timing, drive === 'rush');
    world.step(DT);
    maxTilt = Math.max(maxTilt, Math.abs(world.tilt));
    for (const e of world.drainEvents()) {
      events[e.type] = (events[e.type] || 0) + 1;
      if (e.type === 'skyRing' && e.toy) firstToy ??= world.runTime;
    }
  }
  const pickups = world.skyRings.filter(coin => coin.collected);
  const collected = pickups.reduce((sum, coin) => sum + COIN_TYPES[coin.coinType || 'regular'].points, 0);
  const receipt = world.phase === 'arrived' ? world.scoreReceipt : {
    total: 0, layers: [0, 0, 0, 0, 0], gold: 0, routeCoins: 0, routeMax: level.routeCoins?.count ?? 0,
    mail: 0, kingBonus: 0, crew: 0, loot: 0, crates: 0, onTimeBonus: 0,
  };
  if (world.phase === 'arrived') assert.equal(receipt.gold, collected, level.id + ' every pickup scores');
  return {
    phase: world.phase, score: receipt.total, grade: world.rankOf(receipt.total).name,
    spent, departureSpend: level.maxPop - world.remainingPopulation(), timed: timing,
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
const flatSumos = { fillHeight: 1, fillBase: 'fat', flatX: [-122, -61, 0, 61, 122] };
export const twoLayer = { first: [[-113, 2], [108, 2]], fillHeight: 2 };

// Repeatable examples using normal boarding and the independent driving/actions.
const tower = (x, height, base, cap) => ({
  first: [[x, height, base, cap], [x > 0 ? -124 : 120, 1, base === 'acrobat' ? 'fat' : base]], fillHeight: 2,
});
const expertLineups = [
  [tower(88, 5, 'thin'), 0], [tower(125, 5, 'thin'), 4], [tower(0, 6, 'fat'), 0],
  [tower(-120, 6, 'fat'), 2], [tower(88, 7, 'fat'), 4], [tower(88, 7, 'fat'), 2],
  [tower(88, 7, 'fat'), 0], [tower(88, 7, 'fat'), 1], [tower(0, 7, 'acrobat'), 0],
  [tower(0, 7, 'fat', 'vip'), 0], [tower(0, 7, 'acrobat', 'vip'), 2],
  [tower(0, 7, 'fat', 'vip'), 1], [tower(88, 7, 'fat', 'vip'), 2], [tower(-75, 7, 'fat', 'vip'), 1],
  [tower(-120, 7, 'fat', 'vip'), 3], [tower(-120, 7, 'fat', 'vip'), 1],
  [tower(0, 6, 'acrobat', 'vip'), 0], [tower(0, 7, 'fat', 'vip'), 5],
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
      twoLayer: run(twoLayer),
      fit: run(recipe, true, true),
      rush: run(recipe, 'rush', true),
      activeExpert: runExpert(level, timing, placementTicks),
      idleFlat: run(flat, false),
      idleSumos: level.unlockedTypes.includes('fat') ? run(flatSumos, false) : null,
      idleTall: run(tower(110, Math.min(8, level.maxPop),
        level.unlockedTypes.includes('fat') ? 'fat' : 'thin', level.unlockedTypes.includes('vip') ? 'vip' : undefined), false),
    };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const stationList = process.argv.find(arg => arg.startsWith('--stations='));
  if (process.argv.includes('--verify')) {
    // Keep the existing entry point on the same grading profiles as the campaign audit.
    const scanner = fileURLToPath(new URL('./road_campaign_qa.mjs', import.meta.url));
    const result = spawnSync(process.execPath, [scanner, ...(stationList ? [stationList] : [])], { stdio: 'inherit' });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  } else {
    const wanted = stationList?.slice('--stations='.length).split(',').map(Number);
    const stations = wanted ? LEVELS.filter(level => wanted.includes(level.index)) : LEVELS;
    console.log(JSON.stringify(stations.flatMap(stationChecks)));
  }
}
