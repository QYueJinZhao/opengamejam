import test from 'node:test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { LEVELS, WORLDS, PASSENGER_META, SQUAD_CARDS, SQUAD_CARD_LIST, TRAIN_SKINS, RIDER_SKINS, stationReward, DECK_MAX, STATION_CARD_REWARDS, buildEndlessLevel, buildDailyLevel, pickRunTitle } from '../src/core/levels.js';
import { World, DT, TRAIN, TRAIN_ANCHORS, layerPoints } from '../src/core/physics.js';
import { RIDE_HEIGHT } from '../src/core/suspension.js';
import { stationVehicle } from '../src/core/vehicles.js';
import { stationMechanics, counterForRole } from '../src/core/formations.js';
import { FORMATION_GUIDES } from './station_formations.mjs';
import { COIN_TYPES, routeCoinBudget } from '../src/core/coins.js';
import { drawPortrait, StageRenderer, ORIGIN_X, GROUND_Y } from '../src/core/render.js';
import { ImpactDirector } from '../src/core/director.js';
import { RUN_MOMENTS, SceneCamera, runMomentsAtArrival } from '../src/core/highlights.js';
import { setLang } from '../src/core/i18n.js';
import { ProgressStore } from '../src/core/progress.js';
import { PokiBridge } from '../src/platform/poki_sdk.js';
import { PokiUI } from '../src/platform/ui_poki.js';
import { buildFormation, driveRoute } from './formation_balance.mjs';

setLang('en');

function mockCtx() {
  return {
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {},
    ellipse() {}, quadraticCurveTo() {}, bezierCurveTo() {}, rect() {}, fill() {}, stroke() {},
    clip() {}, fillRect() {}, strokeRect() {}, fillText() {}, strokeText() {},
    setLineDash() {}, measureText(s) { return { width: String(s || '').length * 9 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    setTransform() {},
  };
}

// These contact fixtures keep fixed dimensions so a surface assertion is independent of the selected road vehicle.
function referenceCourse(id) {
  const level = LEVELS.find(route => route.id === id);
  const lift = stationVehicle(level.index).roofY - TRAIN.roofY;
  return { ...level, vehicleId: null,
    tunnels: level.tunnels.map(gate => ({ ...gate, clearY: gate.clearY - lift })) };
}

function clearStation(store, id, rank = 'B') {
  const level = LEVELS.find(station => station.id === id);
  return store.recordRunResult(level, level.targets[['B', 'A', 'S', 'SS'].indexOf(rank)] || 0, rank, 5);
}

test('Roster unlocks and chapter gates use only campaign S rankings', () => {
  const store = new ProgressStore();
  assert.deepEqual(SQUAD_CARD_LIST.map(card => card.station), [1, 3, 6, 10]);
  const play = (n, rank) => {
    const level = LEVELS[n - 1];
    return store.recordRunResult(level, level.targets[rank === 'S' ? 2 : 0], rank, 5);
  };
  for (let n = 1; n <= 6; n++) {
    const receipt = play(n, n <= 2 ? 'S' : 'B');
    if (n === 5) assert.equal(receipt.unlockedCard, 'gecko_pair');
  }
  assert.ok(!store.isLevelUnlocked(6) && store.isEndlessUnlocked());
  assert.deepEqual(store.getActiveDeckForLevel(buildEndlessLevel(1)), SQUAD_CARD_LIST.slice(0, 3).map(card => card.id));
  assert.equal(store.chapterGate().missing, 1);
  assert.ok(play(3, 'S').unlockedNext);
  for (let n = 7; n <= 12; n++) play(n, n < 10 ? 'S' : 'B');
  assert.equal(store.chapterGate().required, 7);
  assert.ok(!store.isLevelUnlocked(12));
  assert.ok(play(10, 'S').unlockedNext);
  assert.deepEqual(store.getActiveDeckForLevel(LEVELS[12]), SQUAD_CARD_LIST.map(card => card.id));
  assert.deepEqual(store.getActiveDeckForLevel(buildEndlessLevel(1)), SQUAD_CARD_LIST.map(card => card.id));
  assert.ok(store.isLevelUnlocked(12));
});

test('Rewarded chapter access is available only at the next cleared gate', () => {
  const store = new ProgressStore();
  for (const level of LEVELS.slice(0, 5)) store.recordRunResult(level, level.targets[0], 'B', 4);
  assert.equal(store.openChapterWithAd(7), false);
  clearStation(store, 's6');
  assert.equal(store.openChapterWithAd(13), false);
  assert.equal(store.openChapterWithAd(7), true);
  assert.equal(store.openChapterWithAd(7), false);
  assert.equal(store.medalCount(), 0);
});

test('Legacy star costs are refunded once and an earned Endless paint moves with its mode', () => {
  let raw = { scoreVersion: 6, unlockedIdx: 12, tickets: 60, equippedSkin: 'cyber',
    ownedSkins: ['classic', 'mint', 'cyber'], bestEndlessWave: 13,
    ownedSquadCards: { sprinter_trio: { lv: 3 }, sumo_anchor: { lv: 2 } },
    bestByLevel: { s1: 155 }, rankByLevel: { s1: 'SS' }, bestRewardByLevel: { s1: 112 } };
  const store = new ProgressStore({ get: () => raw, set: (_, value) => { raw = structuredClone(value); } });
  const cash = 60 + 90 + 280 + 145;
  assert.equal(store.wallet(), cash);
  assert.equal(store.wallet(true), 0);
  assert.deepEqual(store.data.ownedSkins, ['classic', 'mint']);
  assert.deepEqual(store.data.ownedEndlessSkins, ['classic', 'cyber']);
  assert.equal(store.getActiveSkin(true).id, 'cyber');
  assert.equal(store.data.bestRewardByLevel.s1, 112);
  assert.ok(store.isLevelUnlocked(12));
  store.save();
  assert.equal(store.load().tickets, cash);
});

test('Record rewards and campaign replay gold stay in the correct wallet', async () => {
  const store = new ProgressStore();
  const level = LEVELS[0];
  const first = await store.settleArrival(level, level.targets[0], 'B', 4);
  assert.ok(first.earnedGold > 0);
  assert.equal((await store.settleArrival(level, level.targets[0], 'B', 4)).earnedGold, 1);
  const better = await store.settleArrival(level, level.targets[3], 'SS', 4);
  assert.equal(first.earnedGold + better.earnedGold, stationReward(level, level.targets[3]));
  assert.equal((await store.settleArrival(level, level.targets[0], 'B', 4)).earnedGold, 1);
  assert.equal(store.wallet(true), 0);
  const wave = buildEndlessLevel(1), before = store.wallet();
  const receipt = await store.settleArrival(wave, 50, 'A', 8);
  assert.equal(receipt.earnedGold, 75);
  assert.equal(store.wallet(true), 75);
  assert.equal(store.wallet(), before);
  assert.equal((await store.settleArrival(wave, 50, 'A', 8)).earnedGold, 0);
});

test('Each collection buys and equips only cosmetics from its own economy', () => {
  const store = new ProgressStore();
  assert.equal(TRAIN_SKINS.length, 7);
  assert.equal(RIDER_SKINS.length, 4);
  store.data.tickets = 2000;
  assert.equal(store.equipCosmetic('cherry'), false);
  for (const level of LEVELS.slice(0, 10)) store.recordRunResult(level, level.targets[3], 'SS', 10);
  const cash = store.wallet();
  assert.ok(store.equipCosmetic('cherry'));
  assert.ok(store.equipCosmetic('express_cap'));
  assert.equal(store.wallet(), cash - 720);
  assert.equal(store.equipCosmetic('aurora'), false);
  assert.equal(store.equipCosmetic('aurora', true), false);
  for (let wave = 1; wave <= 6; wave++) store.recordRunResult(buildEndlessLevel(wave), 120, 'SS', 12);
  assert.ok(store.equipCosmetic('aurora', true));
  assert.ok(store.isSkinUnlocked('cyber', true) && !store.isSkinUnlocked('cyber'));
  assert.equal(store.wallet(true), 6 * 145 - 510);
  assert.equal(store.wallet(), cash - 720);
  const before = store.wallet(true);
  assert.equal(store.equipCosmetic('cherry', true), false);
  assert.equal(store.equipCosmetic('express_cap', true), false);
  assert.ok(store.equipCosmetic('aurora', true));
  assert.equal(store.wallet(true), before);
});

test('Existing campaign clears keep their milestone paint and unlocked stations', () => {
  const store = new ProgressStore({ get: () => ({ scoreVersion: 5, unlockedIdx: 12,
    rankByLevel: { s6: 'B', s12: 'SS' }, purchasedSkins: ['sky'], equippedSkin: 'sky' }) });
  assert.deepEqual(store.data.ownedSkins, ['classic', 'mint', 'gold', 'sky']);
  assert.equal(store.getActiveSkin().id, 'sky');
  assert.ok(store.isLevelUnlocked(12));
});

test('Removed combo controls stay out of both modes, and the garage is reachable during boarding', () => {
  const progress = new ProgressStore({ get: () => null });
  const ui = new PokiUI();
  const buttons = (level, modal, touch) => {
    ui.draw(mockCtx(), { world: new World(level, 92), uiMode: 'play', modal, progress, isTouch: touch, viewScale: 0.5,
      perkChoices: [] });
    return ui.hitboxes.map(b => b.id);
  };
  for (const touch of [false, true]) {
    assert.ok(buttons(LEVELS[0], null, touch).includes('open_garage'));
    assert.ok(!buttons(LEVELS[0], null, touch).includes('open_synergies'));
    assert.ok(!buttons(LEVELS[0], 'pause', touch).includes('open_synergies'));
    assert.ok(!buttons(buildEndlessLevel(1), 'pause', touch).includes('open_synergies'));
    assert.ok(!buttons(buildEndlessLevel(1), null, touch).includes('open_synergies'));
    assert.ok(!buttons(buildEndlessLevel(1), 'perks', touch).includes('open_synergies'));
    assert.deepEqual(buttons(LEVELS[0], 'result', touch), ['retry']);
  }
});

test('Every rider on every tower earns their own layer points, and lost riders stop contributing', () => {
  const w = new World('s1', 1097);
  const board = (x, support) => {
    assert.ok(w.launchAt(support ? support.p1.x : x, support ? support.p1.y - 48 : w.vehicle.roofY - 10));
    stepSec(w, 0.4);
    return w.people.at(-1);
  };
  const a = board(-30), b = board(30);
  const midA = board(0, a), midB = board(0, b);
  assert.deepEqual(w.stationScore().layers, [2, 2, 0, 0, 0]);
  assert.equal(w.stationScore().crew, 14);
  const top = board(0, midA);
  assert.equal(w.stationScore().crew, 22);
  assert.ok(w.depart());
  assert.equal(top.boardingLayer, 3);
  midB.fallen = true;
  assert.equal(w.stationScore().crew, 17);
  const ring = w.skyRings.find(r => r.tier === 3);
  ring.coinType = 'star'; ring.collected = true;
  assert.equal(w.stationScore().gold, COIN_TYPES.star.points);
  assert.equal(w.stationScore().total, 17 + COIN_TYPES.star.points);
});

test('A Sumo can stack on another Sumo, and each rider from the fifth layer up earns exactly 16', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 8, 20].map(layerPoints), [2, 5, 8, 12, 16, 16, 16, 16]);
  const w = new World('s5', 1097, { deck: ['sprinter_trio', 'sumo_anchor'] });
  const board = (slot, support) => {
    w.selectLoadoutSlot(slot);
    assert.ok(w.launchAt(support ? support.p1.x : -40, support ? support.p1.y - 48 : TRAIN.roofY - 10));
    stepSec(w, 0.32);
    return w.people.at(-1);
  };
  let top = board(1);
  top = board(1, top);
  assert.equal(top.typeId, 'fat');
  assert.equal(w.passengerLayer(top), 2);
  assert.equal(w.stationScore().crew, 7);
  for (let i = 3; i <= 6; i++) top = board(0, top);
  assert.deepEqual(w.stationScore().layers, [1, 1, 1, 1, 1, 1]);
  assert.equal(w.stationScore().crew, 59);
  assert.ok(w.depart());
  w.people.forEach(rider => { rider.fallen = rider !== top; });
  top.boardingLayer = 8;
  assert.deepEqual(w.stationScore().layers, [0, 0, 0, 0, 0, 0, 0, 1]);
  assert.equal(w.stationScore().crew, 16);
});

test('Rare coins obey the route budget and every coin brought home scores at its full denomination', () => {
  let airGems = 0, totalStars = 0;
  for (const level of [...LEVELS, buildDailyLevel('20261129'), buildEndlessLevel(3)]) {
    const a = new World(level, 10), b = new World(level, 97);
    assert.deepEqual(a.skyRings.map(r => r.coinType), b.skyRings.map(r => r.coinType));
    const gems = a.skyRings.filter(r => r.coinType === 'gem').length;
    const stars = a.skyRings.filter(r => r.coinType === 'star').length;
    if (level.routeCoins) {
      assert.ok(a.skyRings.length <= level.routeCoins.count);
      assert.ok(gems <= level.routeCoins.gems && stars <= level.routeCoins.stars);
      const airGem = a.skyRings.find(r => r.toy === 'gem');
      if (gems && airGem) { assert.equal(airGem.coinType, 'gem'); airGems++; }
    } else assert.ok(gems <= 1 && stars <= 2);
    totalStars += stars;
    const totalScenePts = a.skyRings.reduce((sum, r) => sum + COIN_TYPES[r.coinType].points, 0);
    assert.ok(totalScenePts <= routeCoinBudget(level), level.id + ' exceeded the route coin budget');
    for (const r of a.skyRings) {
      assert.ok(COIN_TYPES[r.coinType]); assert.equal(r.value, 1);
    }
    const placedPoints = a.skyRings.reduce((sum, coin) => sum + COIN_TYPES[coin.coinType].points, 0);
    assert.ok(placedPoints <= routeCoinBudget(level), level.id + ' fixed route coin budget');
  }
  assert.ok(airGems > 0 && totalStars > 0, 'Routes award both rare denominations');
  const team = boardMailCrew('s1');
  for (const r of team.skyRings) r.collected = true;
  const bill = team.stationScore();
  const expected = team.skyRings.reduce((sum, ring) => sum + COIN_TYPES[ring.coinType].points, 0);
  assert.equal(bill.gold, expected);
  assert.ok(bill.gold * 5 > bill.total * 2);
  for (const max of [0, 2, 6]) {
    const tiny = new World({ ...LEVELS[0], coinPointBudget: max }, 4);
    assert.equal(tiny.skyRings.reduce((sum, ring) => sum + COIN_TYPES[ring.coinType].points, 0), max);
  }
  assert.equal(team.stationScore().routeCoins, team.skyRings.length);

});

function stepSec(w, sec) {
  const n = Math.round(sec / DT);
  for (let i = 0; i < n; i++) w.step(DT);
}

test('Before departure a sliding passenger keeps one population slot and can be retrieved repeatedly', () => {
  const w = new World('s1', 1097);
  w.selectLoadoutSlot(0);
  assert.equal(w.launchAt(-210, -183), 1);
  const rider = w.people[0];
  stepSec(w, 12);
  assert.deepEqual(w.stationLine, [rider]);
  assert.equal(w.onBoardCount(), 0);
  assert.equal(w.fallenTotal, 0);
  assert.equal(w.drainEvents().some(e => e.type === 'fall'), false);
  assert.equal(w.depart(), false);
  const paid = () => [w.remainingPopulation(), w.spawnedTotal];
  assert.deepEqual(paid(), [w.maxPopulation() - 1, 1]);

  const floor = { ...rider.p0 };
  assert.equal(w.pickCrewAt(999, 999, floor.x, floor.y), rider);
  assert.ok(w.startGrabCrew(rider));
  w.moveGrabCrew(20, -176);
  stepSec(w, 0.5);
  assert.equal(rider.p1.x, 20);
  assert.equal(w.depart(), false);
  assert.equal(w.undoLastBatch(), 0);
  w.cancelGrabCrew();
  assert.deepEqual(rider.p0, floor);
  assert.ok(w.startGrabCrew(rider));
  assert.ok(w.releaseGrabCrew(33, 12).parked);
  assert.equal(rider.p0.x, 33);
  assert.equal(w.stationLine.length, 1);
  assert.ok(w.startGrabCrew(w.pickCrewAt(33, rider.p0.y)));
  w.moveGrabCrew(5, -175);
  assert.equal(w.releaseGrabCrew(5, -175).dismissed, false);
  stepSec(w, 2);
  assert.deepEqual(w.people, [rider]);
  assert.equal(w.stationLine.length, 0);
  assert.equal(w.onBoardScore(), 1);
  assert.deepEqual(paid(), [w.maxPopulation() - 1, 1]);
  const roofPosition = { ...rider.p0 }, roofGrips = rider.grips.slice();
  assert.ok(w.startGrabCrew(rider));
  w.moveGrabCrew(44, 15);
  w.cancelGrabCrew();
  assert.deepEqual(rider.p0, roofPosition);
  assert.deepEqual(rider.grips, roofGrips);
  assert.ok(w.depart());
  assert.equal(w.departCount, 1);
  assert.equal(w.pickCrewAt(rider.p0.x, rider.p0.y), null);
});

test('Departure releases each waiting population slot once', () => {
  const w = new World('s4', 1097, { deck: ['sprinter_trio', 'sumo_anchor'] });
  const population = w.remainingPopulation();
  w.selectLoadoutSlot(0);
  w.launchAt(-90, TRAIN.roofY - 15);
  w.selectLoadoutSlot(1);
  for (const x of [10, 75]) {
    w.launchAt(x, TRAIN.roofY - 15);
    stepSec(w, 0.2);
    assert.ok(w.startGrabCrew(w.people.at(-1)));
    assert.ok(w.releaseGrabCrew(x, 6).parked);
  }
  assert.deepEqual([w.onBoardCount(), w.stationLine.length, w.remainingPopulation()], [1, 2, population - 3]);
  assert.ok(w.depart());
  assert.equal(w.depart(), false);
  assert.deepEqual([w.stationLine.length, w.departCount, w.fallenTotal, w.remainingPopulation()], [0, 1, 0, population - 1]);


});

test('A recovered rider can attach to another rider’s shoulders and granted riders never return a population slot', () => {
  const w = new World('s1', 1097);
  w.selectLoadoutSlot(0);
  assert.ok(w.launchAt(-210, -183));
  stepSec(w, 3);
  const rider = w.stationLine[0];
  assert.ok(w.launchAt(10, -170));
  stepSec(w, 1);
  const base = w.people[0];
  assert.ok(w.startGrabCrew(rider));
  w.releaseGrabCrew(base.p1.x, base.p1.y - 40);
  stepSec(w, 1);
  assert.ok(rider.grips.some(g => g.kind === 'shoulder' && g.targetId === base.id));
  assert.deepEqual([w.onBoardCount(), w.remainingPopulation()], [2, w.maxPopulation() - 2]);

  assert.ok(w.launchAt(-90, -170, 0, { free: true }));
  stepSec(w, 0.3);
  const gift = w.people.at(-1);
  assert.ok(w.startGrabCrew(gift));
  assert.ok(w.releaseGrabCrew(-60, 12).parked);
  assert.ok(w.depart());
  assert.deepEqual([w.departCount, w.remainingPopulation()], [2, w.maxPopulation() - 2]);
});

test('Station floor placement, dismissal and undo preserve all population slots', () => {
  const w = new World('s4', 1097, { deck: ['sprinter_trio', 'sumo_anchor'] });
  const budget = w.remainingPopulation();
  w.selectLoadoutSlot(1);
  w.launchAt(75, TRAIN.roofY - 12);
  stepSec(w, 0.25);
  const first = w.people[0];
  w.startGrabCrew(first);
  assert.ok(w.releaseGrabCrew(72, 10).parked);
  w.selectLoadoutSlot(0);
  w.launchAt(-105, TRAIN.roofY - 12);
  stepSec(w, 0.3);
  assert.ok(w.startGrabCrew(w.people.at(-1)));
  assert.ok(w.releaseGrabCrew(-110, 10).parked);
  assert.equal(w.stationLine.length, 2);
  assert.ok(w.startGrabCrew(first));
  assert.equal(w.releaseGrabCrew(TRAIN.halfW + 70, -80).refund, 1);
  assert.equal(w.undoLastBatch(), 1);
  assert.equal(w.remainingPopulation(), budget);
  assert.deepEqual([w.stationLine.length, w.people.length, w.fallenTotal], [0, 0, 0]);
  assert.equal(w.undoLastBatch(), 0);
  assert.equal(w.depart(), false);
});


// Reproduce the same five paid Sprinters. Only the fifth placement and the timing of duck change.
function boardMailCrew(id, stack = true) {
  const world = new World(referenceCourse(id), 1097);
  world.selectLoadoutSlot(0);
  const places = [[-115, -9], [-57, -9], [57, -9], [115, -9], stack ? [-57, -75] : [0, -9]];
  for (const [x, y] of places) {
    assert.equal(world.launchAt(x, TRAIN.roofY + y), 1);
    stepSec(world, 0.21);
  }
  stepSec(world, 0.32);
  assert.equal(world.onBoardCount(), 5);
  return world;
}

function rideMail(world, mode, onTick) {
  assert.ok(world.depart());
  const events = [];
  const tickLimit = mode === 'early' ? Math.ceil((world.level.distance / 12 + 8) / DT) : 32000;
  for (let i = 0; world.phase === 'running' && i < tickLimit; i++) {
    const alert = world.tunnelAlert;
    const brake = mode === 'timed' && alert && !alert.walkableDeck && alert.dist <= 160;
    world.setDriveInput(brake ? -1 : 0);
    world.setCrouching(mode === 'early' || brake);
    onTick?.(world);
    world.step(DT);
    for (const event of world.drainEvents()) {
      if (event.type.startsWith('mail')) events.push(event.type);
    }
  }
  assert.equal(world.phase, 'arrived');
  return events;
}

test('Express mail rewards a high catch and a complete duck', () => {
  const flat = boardMailCrew('s1', false);
  assert.deepEqual(rideMail(flat, 'idle'), ['mailMiss']);
  assert.equal(flat.mail.state, 'missed');

  const idle = boardMailCrew('s1');
  assert.deepEqual(rideMail(idle, 'idle'), ['mailCatch', 'mailDrop']);
  assert.ok(['snagged', 'lost'].includes(idle.mail.state));
  const early = boardMailCrew('s1');
  assert.deepEqual(rideMail(early, 'early'), ['mailMiss']);
  assert.equal(early.mail.state, 'ducked');

  const timed = boardMailCrew('s1');
  assert.equal(timed.mail.state, 'waiting');
  assert.equal(timed.mail.carrier, null);
  assert.deepEqual(rideMail(timed, 'timed'), ['mailCatch', 'mailClear']);
  assert.equal(timed.mail.state, 'delivered');
  assert.ok(timed.people.some(p => !p.fallen && p.id === timed.mail.carrier));
  assert.equal(timed.scoreReceipt.mail, 10);
  assert.equal(timed.finalScore, timed.scoreReceipt.crew + timed.scoreReceipt.loot + timed.scoreReceipt.onTimeBonus);
  const banked = timed.finalScore;
  timed.computeArrivalBreakdown();
  assert.equal(timed.finalScore, banked);
});

test('Timed braking protects mail through both black bridges and throttle sends a rider onto the yellow skywalk', () => {
  const world = new World('s2', 1194);
  const ui = new PokiUI(), ctx = mockCtx();
  const progress = new ProgressStore({ get: () => null, set() {} });
  buildFormation(world, FORMATION_GUIDES.s2.recipe, true);
  let drewAfterLastBridge = false, sawSkywalkCue = false, runner = null, rejoined = false;
  const events = rideMail(world, 'idle', w => {
    driveRoute(w, -16);
    runner ??= w.people.find(rider => rider.bridgeRun && !rider.grips.length);
    rejoined ||= Boolean(runner && !runner.bridgeRun && !runner.returning && runner.grips.length);
    if (!sawSkywalkCue && w.drivingCue()?.kind === 'skywalk') {
      const words = [];
      ui.draw({ ...ctx, fillText: text => words.push(String(text)) }, { world: w, uiMode: 'play', modal: null, progress });
      assert.ok(!words.some(text => text.startsWith('YELLOW SKYWALK')), 'route warnings use edge icons');
      sawSkywalkCue = true;
    }
    if (!drewAfterLastBridge && w.mail.passed === w.mail.gates.length && !w.tunnelAlert &&
        w.trainX > w.level.tunnels.filter(tunnel => !tunnel.walkableDeck).at(-1).x) {
      ui.draw(ctx, { world: w, uiMode: 'play', modal: null, progress });
      drewAfterLastBridge = true;
    }
  });
  assert.ok(drewAfterLastBridge && sawSkywalkCue && rejoined);
  assert.equal(events.filter(e => e === 'mailCatch').length, 2);
  assert.equal(events.filter(e => e === 'mailClear').length, world.mailbags.reduce((sum, bag) => sum + bag.gates.length, 0));
  assert.equal(world.scoreReceipt.mail, 20);
  assert.equal(world.skywalkClears.size, 1);
  assert.equal(world.mail.passed, world.mail.gates.length);
  assert.equal(world.mail.state, 'delivered');
  assert.equal(new World('s3', 4).mailbags.length, 2);
  assert.equal(new World(buildEndlessLevel(1), 4).mail, null);
});

test('Standing up inside the girder or losing the designated rider forfeits the mail bonus', () => {
  const earlyRelease = boardMailCrew('s1');
  rideMail(earlyRelease, 'timed', w => {
    const carrier = w.people.find(p => p.id === w.mail.carrier);
    if (carrier && w.trainX + carrier.p1.x > w.mail.gates[0].x + 38) w.crouching = false;
  });
  assert.equal(earlyRelease.mail.state, 'snagged');
  const lost = boardMailCrew('s1');
  rideMail(lost, 'timed', w => {
    if (w.mail.state === 'aboard' && w.mail.passed === 1)
      w.people.find(p => p.id === w.mail.carrier).fallen = true;
  });
  assert.equal(lost.mail.state, 'lost');
  assert.equal(lost.scoreReceipt.mail, 0);
  assert.equal(lost.finalScore, lost.scoreReceipt.crew + lost.scoreReceipt.loot + lost.scoreReceipt.onTimeBonus);
});

test('Campaign coin staircases have rising heights and fit clear track within each route budget', () => {
  for (const route of LEVELS) {
    const world = new World(route, 21);
    const stairs = world.skyRings.filter(ring => ring.kind === 'stairs');
    const sets = stairs.filter(ring => ring.tier === 1).length;
    assert.equal(sets, 1, route.id);
    const highestTier = Math.max(...stairs.map(ring => ring.tier));
    assert.ok(highestTier >= 3 && highestTier <= 5, route.id);
    for (let tier = 1; tier <= highestTier; tier++) {
      const row = stairs.filter(ring => ring.tier === tier);
      assert.ok(row.length > 0 && row.length <= tier);
      if (tier < highestTier) assert.equal(row.length, tier);
      assert.ok(row.every(ring => ring.y === world.vehicle.roofY - RIDE_HEIGHT - 36 - (tier - 1) * 40));
    }
    assert.ok(stairs.every(ring => route.tunnels.every(gate =>
      ring.x < gate.x - 119 || ring.x > gate.x + gate.len + 119)), route.id);
  }
});

function boardTower(layers, level = 's1', seed = 1097) {
  const world = new World(typeof level === 'string' ? referenceCourse(level) : level, seed);
  world.selectLoadoutSlot(0);
  function board(x, y, seconds) {
    assert.equal(world.launchAt(x, y), 1);
    stepSec(world, seconds);
    return world.people.at(-1);
  }
  let top = board(0, TRAIN.roofY - 12, .3);
  for (const x of [-110, 110, -60, 60].slice(0, Math.max(0, 5 - layers))) board(x, TRAIN.roofY - 12, .3);
  for (let i = 1; i < layers; i++) top = board(top.p1.x, top.p1.y - 48, .3);
  return world;
}

const staircaseTrack = {
  ...LEVELS[0], vehicleId: null, id: 'stairs_fixture', distance: 4550, trackDecisions: undefined,
  slopes: [], ramps: [], terrain: [], tunnels: [{ x: 2300, len: 240, clearY: -265 }],
  routeCoins: { count: 15, gems: 0, stars: 0 }, targets: [4, 15, 30, 52],
  coinRuns: [], coinStairsX: 880, mailStops: [], mailX: 0,
};

function rideTower(layers, mode) {
  const world = boardTower(layers, staircaseTrack);
  rideMail(world, mode);
  return world;
}

test('A new station run starts with all seats empty', () => {
  const w = boardTower(3, 's4');
  assert.ok(w.depart());
  const fresh = new World(w.level, 1097);
  assert.equal(fresh.phase, 'loading');
  assert.equal(fresh.onBoardCount(), 0);
  assert.equal(fresh.populationLeft, w.maxPopulation());
  assert.equal(fresh.depart(), false);
});

test('Five equal crews collect staircase coins by height and keep their loot when ducking safely', () => {
  for (let layers = 1; layers <= 5; layers++) {
    const world = rideTower(layers, 'timed');
    assert.equal(world.stationScore().routeCoins, layers * (layers + 1) / 2);
    assert.equal(world.finalCount, 5);
    const score = world.stationScore().total;
    world.computeArrivalBreakdown();
    assert.equal(world.stationScore().total, score);
  }
});

test('Staircase pickups enter the score before a bridge and stay credited after a collision', () => {
  const world = boardTower(5, staircaseTrack);
  let beforeBridge;
  rideMail(world, 'idle', w => {
    if (beforeBridge === undefined && w.trainX > 1500) beforeBridge = w.stationScore().gold;
  });
  assert.equal(beforeBridge, 15);
  assert.ok(world.tunnelBonkTotal > 0);
  assert.equal(world.stationScore().gold, beforeBridge);
  const fresh = new World(staircaseTrack, 1097);
  assert.equal(fresh.stationScore().gold, 0);
  assert.ok(fresh.skyRings.every(ring => !ring.collected));
});

test('The perfect-duck cue waits for the rearmost rider to exit the girder', () => {
  const w = new World(referenceCourse('s1'), 41);
  for (const x of [-130, -72]) {
    w.launchAt(x, TRAIN.roofY - 9);
    stepSec(w, .25);
  }
  w.depart();
  let cleared = false;
  const gate = w.level.tunnels[0];
  while (w.phase === 'running' && w.runTime < 120) {
    w.crouching = Boolean(w.tunnelAlert && w.tunnelAlert.dist <= 185);
    w.step(DT);
    for (const ev of w.drainEvents()) {
      if (ev.type !== 'closeCall') continue;
      const tail = Math.min(...w.people.map(p => Math.min(p.p0.x - p.spec.r0, p.p1.x - p.spec.r1)));
      assert.ok(w.trainX + tail >= gate.x + gate.len);
      cleared = true;
    }
  }
  assert.ok(cleared);
});

test('S8 climbs a real hill between bridges without a supply offer', () => {
  const w = new World('s8');
  assert.ok(w.launchAt(111, TRAIN.roofY - 12));
  const left = w.remainingPopulation();
  assert.ok(w.depart());
  let climbed = false;
  for (let i = 0; i < 32000 && w.phase !== 'arrived'; i++) {
    assert.notEqual(w.drivingCue()?.kind, 'supply');
    if (w.activeSlope && w.track.gradeAt(w.trainX) > 0.2) climbed = true;
    w.crouching = Boolean(w.tunnelAlert && !w.tunnelAlert.walkableDeck && w.tunnelAlert.dist < 175);
    w.step(DT);
  }
  assert.equal(w.phase, 'arrived');
  assert.ok(climbed);
  assert.equal(w.remainingPopulation(), left);
});

test('Arrival tickets expose the correct actions for campaign, daily, endless and retry', () => {
  const store = new ProgressStore({ get: () => null, set: () => {} });
  const covers = [
    [LEVELS[0], true, 'next_level'], [LEVELS.at(-1), true, 'open_stations'],
    [buildDailyLevel(), true, 'open_stations'], [buildEndlessLevel(1), true, 'endless_next_wave'],
    [LEVELS[0], false, 'retry'], [buildEndlessLevel(1), false, 'retry'],
  ];
  for (const [level, passed, expected] of covers) {
    const w = new World(level, 81);
    w.finalScore = passed ? w.level.targets[0] : 0;
    w.finalCount = passed ? 2 : 0;
    const ui = new PokiUI();
    const state = { world: w, uiMode: 'play', modal: 'result', progress: store, viewScale: 0.5 };
    ui.beginResult();
    ui.draw(mockCtx(), state);
    assert.equal(ui.hitboxes.length, 0);
    ui.skipResult();
    ui.draw(mockCtx(), state);
    const secondary = passed ? [level.isEndless ? 'start_endless' : 'retry'] : [];
    assert.deepEqual(ui.hitboxes.map(b => b.id), [expected, ...secondary]);
    assert.equal(ui.hitboxes.filter(b => b.primary).length, 1);
    ui.moveMenuFocus(1, true);
    assert.equal(ui.focusedMenuBox().id,
      passed ? level.isEndless ? 'start_endless' : 'retry' : 'retry');
  }

  const world = new World(LEVELS[5], 81);
  world.finalScore = world.level.targets[0];
  const ui = new PokiUI();
  const resultMeta = { gate: { station: 7, medals: 2, required: 3 }, gateAdAvailable: true, endlessOpened: true };
  ui.beginResult(resultMeta);
  ui.skipResult();
  ui.draw(mockCtx(), { world, uiMode: 'play', modal: 'result', progress: store, resultMeta, viewScale: 0.5 });
  assert.deepEqual(ui.hitboxes.map(box => box.id),
    ['open_gate_map', 'ad_chapter_gate', 'retry']);
  assert.ok(ui.hitboxes.at(-1).y > ui.hitboxes[0].y);
});

test('Campaign population follows the authored curve and all four roles consume one place each', () => {
  assert.deepEqual(LEVELS.map(level => level.maxPop), [5, 6, 6, 7, 8, 8, 9, 9, 10, 10, 11, 11, 11, 12, 12, 13, 13, 14]);
  assert.equal(WORLDS.length, 3);
  assert.equal(DECK_MAX, 4);
  const world = new World('s10', 17);
  assert.deepEqual(world.runCards.map(slot => slot.typeId), ['thin', 'fat', 'acrobat', 'vip']);
  for (let index = 0; index < world.runCards.length; index++) {
    world.selectLoadoutSlot(index);
    const roof = world.people[0];
    const x = index === 3 ? roof.p1.x : [-53, 53, 0][index];
    const y = index === 3 ? roof.p1.y - 48 : world.vehicle.roofY - (index === 2 ? 42 : 12);
    assert.equal(world.launchAt(x, y), 1);
    assert.equal(world.remainingPopulation(), world.maxPopulation() - index - 1);
    stepSec(world, 0.3);
  }
  assert.equal(world.undoLastBatch(), 1);
  assert.equal(world.remainingPopulation(), world.maxPopulation() - 3);
});

test('Poki controls follow the painted screen, unlock progressively and fit the portrait dock', () => {
  const ui = new PokiUI();
  const progress = new ProgressStore({ get: () => null, set() {} });
  const world = new World('s1', 14);
  const state = { world, uiMode: 'play', progress, modal: null, muted: false };
  const paint = (overrides = {}) => ui.draw(mockCtx(), { ...state, ...overrides });
  const labels = [];
  ui.draw({ ...mockCtx(), fillText: text => labels.push(text) }, state);
  assert.deepEqual(labels.filter(text => /^(SPRINTER|SUMO|ACROBAT|KING)$/.test(text)), ['SPRINTER', 'SUMO', 'ACROBAT', 'KING']);
  const go = ui.hitboxes.find(b => b.id === 'depart');
  assert.equal(ui.hitTest(go.x + go.w / 2, go.y + go.h / 2), null);
  assert.equal(ui.hitboxes.filter(b => b.id === 'pick_loadout_slot').length, 1);
  assert.ok(ui.hitboxes.find(b => b.id === 'pick_loadout_slot').w <= 250);

  world.launchAt(0, TRAIN.roofY - 18);
  stepSec(world, 0.3);
  paint();
  assert.equal(ui.hitTest(go.x + go.w / 2, go.y + go.h / 2)?.id, 'depart');
  assert.equal(ui.acceptsInput(world, 'play', 'pause'), false);
  paint({ modal: 'pause', viewScale: 0.5 });
  assert.ok(!ui.hitboxes.some(b => ['depart', 'pick_loadout_slot', 'crouch'].includes(b.id)));
  const resume = ui.hitboxes.find(b => b.focusKey === 'resume');
  assert.equal(ui.hitTest(640 + (resume.x + resume.w / 2 - 640) * ui.panelScale,
    360 + (resume.y + resume.h / 2 - 360) * ui.panelScale)?.id, 'close_modal');
  assert.equal(ui.hitTest(go.x + go.w / 2, go.y + go.h / 2), null);
  paint();
  world.depart();
  assert.equal(ui.acceptsInput(world, 'play', null), false);
  paint();
  assert.ok(ui.hitboxes.some(b => b.id === 'pause'));

  const later = new World('s6', 18);
  paint({ world: later, leftV: 262, rightV: 1018, isTouch: true });
  const controls = ui.hitboxes.filter(b => ['depart', 'undo', 'pick_loadout_slot'].includes(b.id));
  for (const a of controls) {
    assert.ok(a.x >= 262 && a.x + a.w <= 1018 && a.y + a.h <= 926);
    for (const b of controls) {
      if (a === b) continue;
      assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
    }
  }
  paint({ world: new World('s10', 18), leftV: 320, rightV: 960, bottomV: 926, viewScale: 0.5, isTouch: true });
  const portraits = ui.hitboxes.filter(box => box.id === 'pick_loadout_slot');
  assert.equal(portraits.length, 4);
  assert.ok(portraits.every(box => box.w * 0.5 >= 44 && box.h * 0.5 >= 44));
});

test('the compact running HUD and four touch controls leave the roof and sky open', () => {
  const world = boardTower(3, staircaseTrack);
  world.depart();
  const progress = new ProgressStore({ get: () => null });
  for (const [leftV, rightV, viewScale] of [[0, 1280, 0.5], [262, 1018, 0.5], [0, 1280, 1], [0, 1280, 1.5]]) {
    const ui = new PokiUI();
    const words = [];
    ui.draw({ ...mockCtx(), fillText: text => words.push(String(text)) }, {
      world, progress, uiMode: 'play', modal: null, isTouch: true, leftV, rightV, viewScale,
    });
    const controls = ui.hitboxes.filter(box => ['brake', 'boost', 'jump', 'crouch'].includes(box.id));
    assert.equal(controls.length, 4);
    assert.ok(!words.some(text => /BANKED|HELD|CREW|ON TIME IN|BRAKE \+ DUCK/.test(text)));
    const pause = ui.hitboxes.find(box => box.id === 'pause');
    assert.ok((pause.y + pause.h) * viewScale <= 52);
    assert.ok(!ui.hitboxes.some(box => ['open_garage', 'open_stations', 'mute', 'toggle_lang'].includes(box.id)));
    for (const a of controls) {
      assert.ok(a.w * viewScale >= 44 && a.h * viewScale >= 44);
      assert.ok(a.x >= leftV && a.x + a.w <= rightV);
      for (const b of controls) if (a !== b) {
        assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
      }
    }
  }
});

test('a clean capture frame omits floating scores while the live frame retains feedback', () => {
  const world = boardTower(2, staircaseTrack);
  world.depart();
  const stage = new StageRenderer();
  stage.addPop(600, 300, 'QA FLOAT', '#FFB82E', 20);
  const words = [];
  const ctx = { ...mockCtx(), fillText: text => words.push(String(text)), strokeText: text => words.push(String(text)) };
  stage.draw(ctx, world, null, { showPlayHud: false });
  assert.ok(!words.includes('QA FLOAT'));
  stage.draw(ctx, world, null, { showPlayHud: true });
  assert.ok(words.includes('QA FLOAT'));
});

test('edge cues distinguish ramp throttle, bridge duck, skywalk jump and seesaw brake', () => {
  const world = new World('s1');
  const ui = new PokiUI();
  ui.visibleTop = 0; ui.visibleBottom = 720; ui.visibleRight = 1280;
  const labels = [];
  const ctx = { ...mockCtx(), fillText: text => labels.push(text) };
  for (const [kind, pedal] of [['ramp', 'boost'], ['bridge', 'brake'], ['skywalk', 'boost'], ['seesaw', 'brake']]) {
    ui.drawDrivingCue(ctx, world, { kind, pedal });
  }
  assert.deepEqual(labels, ['D', 'S', 'W', 'A']);
});

test('Clean ducking keeps its feedback and does not add a score row', () => {
  const w = new World(referenceCourse('s2'), 12);
  w.squadFilter = 'thin';
  w.launchAt(-30, TRAIN.roofY - 12);
  w.launchAt(30, TRAIN.roofY - 12);
  stepSec(w, 0.3);
  w.depart();
  let t = 0;
  while (w.phase === 'running' && t < 230) {
    w.crouching = Boolean(w.tunnelAlert && !w.tunnelAlert.walkableDeck && w.tunnelAlert.dist < 180);
    w.step(DT);
    t += DT;
  }
  assert.equal(w.phase, 'arrived');
  assert.ok(w.closeCallCount >= 1, 'Cleanly ducking under black bridge reports a close call');
  const skills = w.drainEvents().filter(event => ['closeCall', 'hairline', 'perfectStop'].includes(event.type));
  assert.ok(skills.length >= 1);
  assert.ok(skills.every(event => !event.bonus));
  assert.equal(w.scoreReceipt.total, w.scoreReceipt.crew + w.scoreReceipt.loot + w.scoreReceipt.onTimeBonus);
});

test('Language-Independent Poki UI renders all modals (Title, HUD, crew and train collection, Scores, Stations, Result)', () => {
  const ui = new PokiUI();
  const store = new ProgressStore({ get: () => null, set: () => {} });
  const w = new World('s10', 1);
  const c = mockCtx();

  ui.draw(c, { world: w, uiMode: 'title', modal: null, muted: false, progress: store });
  assert.ok(ui.hitboxes.some((b) => b.id === 'play_now'));
  assert.ok(!ui.hitboxes.some((b) => b.id === 'open_synergies'), 'Title screen hides removed Synergy pill');

  ui.draw(c, { world: w, uiMode: 'play', modal: null, muted: false, progress: store });
  const roleCards = ui.hitboxes.filter((b) => b.id === 'pick_loadout_slot');
  const controls = ui.hitboxes.filter((b) => ['undo', 'depart'].includes(b.id));
  assert.equal(roleCards.length, 4);
  assert.equal(controls.length, 2, `Expected 2 dock controls (undo + depart), got ${controls.length}`);
  assert.equal(ui.hitboxes.filter((b) => b.id === 'upgrade_shop' || b.id === 'reroll_hand').length, 0, 'No shop upgrade or reroll buttons');
  for (const a of roleCards) for (const b of controls) {
    const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    assert.equal(overlap, false, `${a.cardId} overlaps ${b.id}`);
  }

  const garage = { world: w, uiMode: 'play', modal: 'garage', muted: false, progress: store };
  const crewOptions = () => ui.hitboxes.filter(b => b.id === 'focus_crew').map(b => b.cardId);
  ui.garageTab = 'paint';
  ui.draw(c, garage);
  ui.garageTab = 'chars';
  ui.crewFocus = 'king_vip';
  const labels = [];
  ui.draw({ ...c, fillText: text => labels.push(text) }, garage);
  assert.deepEqual(crewOptions(), ['sprinter_trio']);
  assert.ok(labels.includes('Express Cap'));
  assert.ok(!labels.includes('KING'));

  clearStation(store, 's1');
  assert.equal(clearStation(store, 's2').unlockedCard, 'sumo_anchor');
  ui.draw(c, garage);
  assert.deepEqual(crewOptions(), ['sprinter_trio', 'sumo_anchor']);
  const experienced = new ProgressStore({ get: () => ({ unlockedIdx: 9 }), set() {} });
  ui.draw(c, { ...garage, world: new World('s1', 1), progress: experienced });
  assert.deepEqual(crewOptions(), SQUAD_CARD_LIST.map(card => card.id));
  assert.ok(!ui.hitboxes.some(b => ['offer_star_upgrade', 'buy_squad_card'].includes(b.id)));
  ui.draw(c, { world: w, uiMode: 'play', modal: 'stations', muted: false, progress: store });
  w.finalCount = 15; w.finalScore = w.level.targets[0];
  const result = { world: w, uiMode: 'play', modal: 'result', muted: false, progress: store, resultMeta: { earnedGold: 25, unlockedCard: 'king_vip' } };
  ui.beginResult(result.resultMeta);
  ui.draw(c, result);
  assert.equal(ui.hitboxes.length, 0);
  ui.skipResult();
  ui.draw(c, result);
  assert.deepEqual(ui.hitboxes.map(b => b.id), ['next_level', 'retry']);
  assert.ok(ui.hitboxes[0].primary);


});

test('PokiBridge offline fallback, 90s pacing & anti-back-to-back ad protection', async () => {
  const sdk = new PokiBridge();
  await sdk.init();
  assert.equal(sdk.ready, true);
  assert.equal(sdk.commercialCooldownMs, 90000);

  // Watching a voluntary Rewarded Ad resets commercial timer so player never gets back-to-back ads
  sdk.runsSinceBreak = 3;
  const ok = await sdk.rewardedBreak();
  assert.equal(ok, true);
  assert.equal(sdk.runsSinceBreak, 0);
  assert.equal(sdk.stats.rewardedGranted, 1);
  assert.equal(await sdk.maybeCommercialBreak(), false);
});

test('Daily streak earnings are limited to one claim per UTC day', () => {
  const store = new ProgressStore({ get: () => null, set: () => {} });
  // Daily Streak Day 1 -> Day 2 (tightened curve: 15 -> 25 -> 35 -> 50 -> 70)
  const d1 = store.claimDailyBonus('2026-11-26');
  assert.equal(d1.claimed, true);
  assert.equal(d1.streak, 1);
  assert.equal(d1.reward, 15);
  assert.equal(store.claimDailyBonus('2026-11-26').claimed, false);
  const d2 = store.claimDailyBonus('2026-11-27');
  assert.equal(d2.claimed, true);
  assert.equal(d2.streak, 2);
  assert.equal(d2.reward, 25);

});

test('Arrival reveals the points, stamps the grade, then counts up the actual gold before offering actions', () => {
  const store = new ProgressStore({ get: () => null });
  const w = boardMailCrew('s1', true);
  const ui = new PokiUI();
  w.depart();
  w.skyRings[0].collected = true;
  w.mail.state = 'delivered';
  w.computeArrivalBreakdown();
  assert.equal(w.finalScore, w.scoreReceipt.crew + w.scoreReceipt.gold + w.scoreReceipt.mail);
  const resultMeta = { earnedGold: 28, walletBefore: 70, walletAfter: 98 };
  ui.beginResult(resultMeta);
  const at = age => {
    ui.resultAge = age;
    const seen = [];
    ui.draw({ ...mockCtx(), fillText: t => seen.push(String(t)) }, { world: w, uiMode: 'play', modal: 'result', progress: store, resultMeta });
    return seen;
  };
  const early = at(0.20);
  assert.ok(early.includes('ARRIVED LAYERS') && !early.includes('ROUTE LOOT & STUNTS') && !early.includes('GRADE'));
  const total = at(0.53);
  assert.ok(total.includes('ROUTE LOOT & STUNTS') && total.includes('TOTAL SCORE') && !total.includes('GRADE'));
  assert.ok(total.includes('ON-TIME BONUS'));
  assert.ok(total.some(text => text.includes('Mail 10')));
  const refs = w.scoreReferences(w.scoreReceipt.crew);
  for (const key of ['crew', 'loot', 'onTimeBonus']) assert.ok(total.includes(w.scoreReceipt[key] + '/' + refs[key]));
  assert.ok(!total.includes('ROLE TRICKS') && !total.includes('DRIVING SKILL'));
  const stamped = at(0.72);
  assert.ok(stamped.includes('GRADE') && stamped.includes(w.rankOf(w.finalScore).name));
  assert.ok(!stamped.some(text => text.startsWith('GOLD +')));
  const payout = at(0.93);
  const paid = Number(payout.find(text => text.startsWith('GOLD +')).slice('GOLD +'.length));
  assert.ok(paid > 0 && paid < 28);
  assert.ok(payout.includes('Balance ' + (70 + paid)));
  assert.equal(ui.hitboxes.length, 0);
  const settled = at(ui.resultDoneAt + 0.01);
  assert.ok(settled.includes('GOLD +28') && settled.includes('Balance 98'));
  assert.ok(settled.includes('2 S LEFT · Mint Enamel'));
  assert.ok(ui.hitboxes.some(box => box.id === 'retry'));

  w.finalScore = 0;
  ui.beginResult();
  const failed = at(0.2);
  assert.ok(!failed.includes('RETRY') && !failed.includes('GRADE'));
  ui.skipResult();
  const skipped = at(ui.resultAge);
  assert.ok(skipped.includes('RETRY'));
  assert.ok(skipped.includes(w.level.targets[0] + ' PTS TO B'));
  assert.equal(ui.stampPending, false);
  assert.equal(ui.awardPending, false);
});

test('3-World 18-Station Campaign, Low-Gravity Cyber Physics & Deterministic Daily Express', () => {
  // World 2 & 3 biomes and Low-G flag
  assert.equal(LEVELS[6].biome, 'canyon');
  assert.equal(LEVELS[13].biome, 'cyber');
  assert.equal(LEVELS[13].lowGravity, true);
  assert.equal(LEVELS[17].index, 18);

  // Deterministic Daily Express produces identical biome & deck for same UTC date
  const dA = buildDailyLevel('20261127');
  const dB = buildDailyLevel('20261127');
  assert.deepEqual(dA.unlockedTypes, dB.unlockedTypes);
  assert.equal(dA.biome, dB.biome);
  assert.equal(dA.isDaily, true);

  // Daily Express pays the first completion bonus in garage gold.
  const store = new ProgressStore({ get: () => null, set: () => {} });
  const rec1 = store.recordRunResult(dA, 22, 'A', 18);
  assert.equal(rec1.dailyFirstClearBonus, 60);
  assert.equal(rec1.unlockedCard, null);
  assert.equal(store.isDailyCompleted('20261127'), true);
  // Replaying same day does not double-grant the +100 first-clear bonus
  const rec2 = store.recordRunResult(dA, 22, 'A', 18);
  assert.equal(rec2.dailyFirstClearBonus, 0);

  // World 3 Station Map renders all 3 World tabs + Daily Express CTA
  const ui = new PokiUI();
  const wCyber = new World(LEVELS[13], 5);
  ui.stationWorld = 2;
  ui.draw(mockCtx(), { world: wCyber, uiMode: 'play', modal: 'stations', muted: false, progress: store });
  assert.equal(ui.hitboxes.filter((b) => b.id === 'station_world_tab').length, 3);
  assert.ok(!ui.hitboxes.some((b) => b.id === 'start_daily'));
});

test('Population alone limits repeated riders and undo restores one place', () => {
  for (const stars of [1,3]) {
    const w = new World('s2',11,{squadCardLevels:{sprinter_trio:stars}});
    for (let i=0;i<w.maxPopulation();i++) assert.equal(w.launchAt(-120+i*19,TRAIN.roofY-9),1);
    assert.equal(w.launchAt(0,TRAIN.roofY-9),0);
    assert.equal(w.remainingPopulation(),0);
    assert.equal(w.undoLastBatch(),1);
    assert.equal(w.remainingPopulation(),1);
  }

});

test('QA Balance & Edge-Case Invariants: all 18 station thresholds ordered, snapshot restores population, Daily Result routes to Map', () => {
  for (const lv of LEVELS) {
    const [B,A,S,SS] = lv.targets;
    assert.equal(lv.pool,undefined);
    assert.ok(lv.referenceScore - SS >= 8 && lv.referenceScore - SS <= 14, `${lv.id}: the reference is a stretch goal above SS`);
    assert.ok(B < A && A < S && S < SS, `${lv.id}: targets must strictly increase`);
  }

  // Daily Express Result modal routes primary CTA to STATION MAP instead of locked Endless
  const ui = new PokiUI();
  const store = new ProgressStore({ get: () => null, set: () => {} });
  const wd = new World(buildDailyLevel('20261127'), 7);
  wd.finalScore = 24; wd.finalCount = 16;
  ui.draw(mockCtx(), { world: wd, uiMode: 'play', modal: 'result', muted: false, progress: store, resultMeta: { earnedGold: 120 } });
  assert.ok(ui.hitboxes.some((b) => b.id === 'open_stations'), 'Daily Express Result should route to Station Map');
});

test('Poki Submission Compliance & i18n: Chinese default, 0 CJK in EN mode, clean Pitch bundle & < 350KB', async () => {
  const { getLang: getDefaultLang } = await import('../src/core/i18n.js?default-language');
  assert.equal(getDefaultLang(), 'zh');
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (const args of [[], ['--pitch']]) {
    const r = spawnSync(process.execPath, ['build.mjs', ...args], { cwd: root, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr || r.stdout);
  }
  const read = (d, f) => fs.readFileSync(path.join(root, d, f), 'utf8');
  for (const d of ['dist', 'dist-pitch']) {
    const js = read(d, 'game.bundle.js');
    const html = read(d, 'index.html');
    assert.ok(Buffer.byteLength(js) + Buffer.byteLength(html) < 275000, d + ' must be < 275 KB');
    assert.ok(html.includes('<html lang="zh-CN">'));
  }
  const pitch = read('dist-pitch', 'index.html');
  assert.equal(pitch.includes('https://'), false);
  assert.equal(pitch.includes('poki-sdk.js'), false);
  assert.equal(/douyin|tiktok|crazygames/i.test(pitch), false);
  assert.ok(pitch.includes('window.__POKI_PITCH_MODE__=true'));
  assert.ok(read('dist', 'index.html').includes('game-cdn.poki.com/scripts/v2/poki-sdk.js'));

  setLang('en');
  const ui = new PokiUI();
  const store = new ProgressStore({ get: () => null, set: () => {} });
  const w = new World('s6', 108);
  const captureRender = () => {
    const texts = [];
    const base = mockCtx();
    const ctx = {
      ...base,
      fillText: (t) => { texts.push(String(t)); },
      strokeText: (t) => { texts.push(String(t)); },
    };
    ui.draw(ctx, { world: w, uiMode: 'title', modal: null, muted: false, progress: store });
    const titleToggle = ui.hitboxes.some((b) => b.id === 'toggle_lang');
    ui.draw(ctx, { world: w, uiMode: 'play', modal: null, muted: false, progress: store });
    const hudToggle = ui.hitboxes.some((b) => b.id === 'toggle_lang');
    ui.draw(ctx, { world: w, uiMode: 'play', modal: 'pause', muted: false, progress: store });
    const pauseToggle = ui.hitboxes.some((b) => b.id === 'toggle_lang');
    for (const tab of ['paint', 'chars']) {
      ui.garageTab = tab;
      ui.draw(ctx, { world: w, uiMode: 'play', modal: 'garage', muted: false, progress: store });
    }
    ui.draw(ctx, { world: w, uiMode: 'play', modal: 'stations', muted: false, progress: store });
    w.finalScore = 18; w.finalCount = 12;
    ui.draw(ctx, { world: w, uiMode: 'play', modal: 'result', muted: false, progress: store, resultMeta: { earnedGold: 60, unlockedCard: 'sumo_anchor' } });
    return { texts, titleToggle, hudToggle, pauseToggle };
  };

  const enOut = captureRender();
  assert.ok(!enOut.titleToggle && !enOut.hudToggle && enOut.pauseToggle, 'language controls live in the pause menu');
  const enCjk = enOut.texts.filter((s) => /[\u4e00-\u9fa5]/.test(s));
  assert.equal(enCjk.length, 0, 'EN render must produce 0 CJK text, found: ' + enCjk.join(' | '));

  setLang('zh');
  const zhOut = captureRender();
  const zhCjk = zhOut.texts.filter((s) => /[\u4e00-\u9fa5]/.test(s));
  assert.ok(zhCjk.length > 20, 'ZH mode must translate UI labels into Chinese');
  setLang('en');
});

test('The trike roof takes riders at its center and the Acrobat can still tie two towers', () => {
  const w = new World('s9', 109, { deck: ['gecko_pair', 'sprinter_trio'] });
  for (const x of [-50, 50]) {
    assert.ok(w.launchAt(x, w.vehicle.roofY - 12, 0, { typeId: 'thin' }));
    stepSec(w, 0.3);
  }
  const y = w.people[0].p1.y;
  assert.ok(w.launchAt(0, y, 0, { typeId: 'acrobat' }));
  stepSec(w, 0.3);
  const rider = w.people.at(-1);
  assert.ok(w.isRoofTie(rider));
  assert.equal(rider.grips.length, 2);
});

test('Live boarding score and fall-loss events use the deployed riders', () => {
  const w4 = new World('s4', 21, { deck: ['sprinter_trio', 'sumo_anchor'] });
  assert.equal(w4.stationScore().crew, 0);
  w4.selectLoadoutSlot(0);
  assert.equal(w4.launchAt(-60, TRAIN.roofY - 12), 1);
  assert.equal(w4.launchAt(60, TRAIN.roofY - 12), 1);
  stepSec(w4, 0.25);
  assert.equal(w4.stationScore().crew, 4);

  // A fallen passenger's layer points no longer count.
  assert.ok(w4.depart());
  const pTest = w4.people[1];
  pTest.grips.length = 0;
  pTest.p0.x = pTest.p1.x = TRAIN.halfW + 170;
  pTest.p0.y = pTest.p1.y = pTest.p0.oy = pTest.p1.oy = 10;
  w4.events.length = 0;
  w4.step(DT);
  const fallEv = w4.events.find((e) => e.type === 'fall');
  assert.ok(fallEv && fallEv.typeId === 'thin');
  assert.equal(w4.stationScore().crew, 2);
  assert.equal(w4.arrivalTip(), 'fall');

  assert.ok(!Object.hasOwn(w4, 'midStopStates'));
});

test('The first station exposes both pedals and the live crew count, and braking clears the twin low bridges', () => {
  const ui = new PokiUI();
  const store = new ProgressStore({ get: () => null, set: () => {} });

  const w1 = new World('s1', 31);
  w1.launchAt(-25, w1.vehicle.roofY - 12); w1.launchAt(25, w1.vehicle.roofY - 12);
  stepSec(w1, 0.25);
  w1.depart();
  stepSec(w1, 0.2);
  const texts1 = [];
  const ctx1 = { ...mockCtx(), fillText: (s) => texts1.push(String(s)), strokeText: (s) => texts1.push(String(s)) };
  ui.draw(ctx1, { world: w1, uiMode: 'play', modal: null, muted: false, progress: store });
  assert.ok(ui.hitboxes.some(box => box.id === 'brake') && ui.hitboxes.some(box => box.id === 'boost'));
  assert.ok(['brake', 'boost', 'jump', 'crouch'].every(id => ui.hitboxes.some(box => box.id === id)));
  assert.ok(!texts1.some(text => text.startsWith('ON TIME IN ')));
  assert.ok(!texts1.includes('2/2'), 'the score replaces the duplicate crew frame');
  assert.equal(texts1.filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0);

  const w2 = new World('s2', 1194);
  buildFormation(w2, FORMATION_GUIDES.s2.recipe, true);
  assert.ok(w2.depart());
  while (w2.phase === 'running' && w2.runTime < 80) {
    driveRoute(w2);
    w2.step(DT);
  }
  assert.equal(w2.phase, 'arrived');
  assert.ok(w2.closeCallCount >= 2, `Expected >=2 closeCalls across s2 twin bridges, got ${w2.closeCallCount}`);

  // The running display and the ticket stay legible in English.
  const arrivedTexts = [];
  const ctxArr = { ...mockCtx(), fillText: (s) => arrivedTexts.push(String(s)), strokeText: (s) => arrivedTexts.push(String(s)) };
  ui.drawPlayHUD(ctxArr, w1, store, false, false, 0, 1280, false, false);
  assert.ok(!arrivedTexts.includes('2/2'), 'the arrived HUD keeps the score without a duplicate crew frame');
  const invTexts = [];
  const ctxInv = { ...mockCtx(), fillText: (s) => invTexts.push(String(s)), strokeText: (s) => invTexts.push(String(s)) };
  ui.draw(ctxInv, { world: w2, uiMode: 'play', modal: 'result', progress: store });
  assert.ok(invTexts.some(text => text.startsWith('GOLD +')));
  assert.ok(invTexts.includes('TOTAL SCORE'));
  assert.equal([...arrivedTexts, ...invTexts].filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0);

  const mapTexts = [];
  const ctxMap = { ...mockCtx(), fillText: (s) => mapTexts.push(String(s)), strokeText: (s) => mapTexts.push(String(s)) };
  ui.drawStationsModal(ctxMap, w1, store);
  assert.ok(mapTexts.some(text => text.includes('ENDLESS MODE')));
  assert.equal(mapTexts.filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0);

  const pauseTexts = [];
  const ctxPause = { ...mockCtx(), fillText: (s) => pauseTexts.push(String(s)), strokeText: (s) => pauseTexts.push(String(s)) };
  ui.drawPauseModal(ctxPause, false, false);
  assert.equal(pauseTexts.some((s) => s.includes('🔊') || s.includes('🔇')), false, 'Pause modal must use vector sound icons instead of system emojis');
  assert.equal(pauseTexts.filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0);

  const stage = new StageRenderer();
  const dir = new ImpactDirector(stage);
  setLang('en');
  assert.equal(/[\u4e00-\u9fa5]/.test(dir.pickBonkText('fat')), false);
  setLang('zh');
  assert.equal(/[\u4e00-\u9fa5]/.test(dir.pickBonkText('fat')), true, 'Director bonk text should localize in ZH mode');
  setLang('en');

  const wLoad = new World('s4', 44);
  let ellipses = 0;
  const ctxPrev = { ...mockCtx(), ellipse() { ellipses++; } };
  stage.drawPlacementPreview(ctxPrev, wLoad, { x: 0, y: TRAIN.roofY - 12 });
  assert.ok(ellipses >= 1, 'Placement preview must draw foot-drop reticle ellipse');
});

test('Dragging over a crew member paints one held rider and uses a marker for the destination', () => {
  const world = boardTower(2, 's1');
  const stage = new StageRenderer();
  const target = world.people[0], held = world.people[1];
  assert.ok(world.startGrabCrew(held));
  world.moveGrabCrew(target.p1.x, target.p1.y - 55);
  const painted = [];
  const draw = stage.drawSinglePerson.bind(stage);
  stage.drawSinglePerson = (ctx, rider, ...args) => {
    painted.push(rider.id);
    draw(ctx, rider, ...args);
  };
  let markers = 0;
  stage.draw({ ...mockCtx(), ellipse() { markers++; } }, world,
    { x: held.p1.x, y: held.p1.y + held.spec.bone / 2 }, { showPlayHud: true });
  assert.equal(painted.filter(id => id === held.id).length, 1);
  assert.equal(painted.at(-1), held.id);
  assert.ok(!painted.includes(0));
  assert.ok(markers > 0);
});

test('placement previews draw an opaque rider beneath the layer label', () => {
  const world = new World('s1');
  const stage = new StageRenderer();
  const painted = [];
  stage.drawSinglePerson = (_, rider, alpha) => painted.push([rider.id, alpha]);
  const ctx = { ...mockCtx(), fillText: label => painted.push(label) };
  assert.ok(stage.drawPlacementPreview(ctx, world, { x: 0, y: world.vehicle.roofY - 12 }));
  assert.deepEqual(painted, [[0, 1], '1F (+2)']);
});

test('Both air toys and skywalk coins enter the live score immediately', () => {
  const w1 = new World('s1', 91);
  w1.launchAt(0, w1.vehicle.roofY - 12); stepSec(w1, 0.3);
  const base = w1.people[0];
  w1.launchAt(base.p1.x, base.p1.y - 48); stepSec(w1, .3); w1.depart();
  w1.setDriveInput(1);
  stepSec(w1, 2.8);
  assert.ok(w1.events.some(event => event.type === 'skyRing' && event.toy));
  assert.ok(w1.skyRingsCollected >= 1 && w1.stationScore().gold >= 1);
  const ordinary = new World('s2', 41);
  ordinary.launchAt(0, ordinary.vehicle.roofY - 10); stepSec(ordinary, .3);
  const lower = ordinary.people[0];
  ordinary.launchAt(lower.p1.x, lower.p1.y - 48); stepSec(ordinary, .3); ordinary.depart();
  const head = ordinary.people[1].p1;
  const ring = ordinary.skyRings.find(r => r.kind === 'skywalk');
  ordinary.trainX = ring.x - head.x;
  head.y = ring.y + ordinary.trackY(ring.x) - ordinary.trainBaseY();
  ordinary.stepSkyRings(DT);
  assert.ok(ring.collected);
  assert.equal(ordinary.stationScore().gold, COIN_TYPES[ring.coinType].points);
});

test('Ramp launches, balanced loading, physical role skills, run titles and retries share the current driving controls', () => {
  const w3 = new World('s3', 201);
  assert.ok(w3.skyRings.some(r => r.kind === 'ramp' && r.toy === 'gem' && r.value === 1));
  w3.squadFilter = 'thin';
  w3.launchAt(-40, TRAIN.roofY - 12);
  w3.launchAt(40, TRAIN.roofY - 12);
  stepSec(w3, 0.3);
  assert.equal(w3.getBalanceState().status, 'balanced');
  w3.depart();
  assert.equal(w3.stationScore().total, 4, 'Centered loading adds no points');
  w3.setDriveInput(-1);
  w3.setCrouching(true);
  stepSec(w3, 0.55);
  assert.ok(w3.crouchBlend >= 0.95);
  w3.events.length = 0;
  w3.setDriveInput(1);
  w3.setCrouching(false);
  let jumped = false;
  for (let tick = 0; tick < 360; tick++) {
    w3.setDriveInput(w3.suspension.airborne ? 0 : 1);
    if (!jumped && Math.abs(w3.trainX - w3.level.ramps[0].x) < 205 && !w3.suspension.airborne) {
      w3.requestJump();
      jumped = true;
    }
    w3.step(DT);
    if (jumped && w3.events.some(event => event.type === 'rampLaunch')) break;
  }
  const manualHops = w3.events.filter(event => event.type === 'jump');
  assert.deepEqual(manualHops, [{ type: 'jump' }]);
  assert.ok(w3.events.some(event => event.type === 'rampLaunch'));

  const stack = new World('s3', 202, { deck: ['sumo_anchor', 'sprinter_trio'] });
  stack.selectLoadoutSlot(0);
  stack.launchAt(0, TRAIN.roofY - 12);
  stepSec(stack, 0.25);
  const base = stack.people[0];
  stack.selectLoadoutSlot(1);
  stack.launchAt(base.p1.x, base.p1.y - 48);
  stepSec(stack, 0.25);
  assert.equal(stack.passengerLayer(stack.people[1]), 2);
  stack.depart();
  stack.requestJump();
  stepSec(stack, 0.2);
  assert.ok(stack.events.some(event => event.type === 'jump'));
  assert.ok(!stack.events.some(event => event.type === 'bellyBounce'));

  // 4) The Neon Express scenery and comedy title stamp in EN mode.
  assert.deepEqual(LEVELS.filter(level => level.backgroundExpress).map(level => level.id), ['s13', 's15', 's18']);
  w3.finalScore = w3.level.targets[0];
  w3.onTime = true;
  const title = pickRunTitle(w3);
  assert.equal(title?.en, 'RUSH HOUR EXPRESS');

  const ui = new PokiUI();
  const store = new ProgressStore({ get: () => null, set: () => {} });
  const stage = new StageRenderer();
  const texts = [];
  const ctx = { ...mockCtx(), fillText: (s) => texts.push(String(s)), strokeText: (s) => texts.push(String(s)) };
  stage.draw(ctx, w3, null, { showPlayHud: true });
  ui.draw(ctx, { world: w3, uiMode: 'play', modal: 'result', muted: false, progress: store, resultMeta: { earnedGold: 30 } });
  ui.garageTab = 'paint';
  ui.draw(ctx, { world: w3, uiMode: 'play', modal: 'garage', muted: false, progress: store });
  assert.ok(texts.some((s) => s.includes('RUSH HOUR EXPRESS')), 'The ticket retains the earned run title');
  assert.ok(texts.includes('GARAGE') && texts.includes('Paint'));
  assert.equal(texts.filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0, 'V4 EN render must emit 0 CJK');

  // 5) V5 Tactile Toy-Feel: Grab & Dangle Rearrange + Dismiss Refund + Cliffhanger 1.8s Pull-Up Save
  const wGrab = new World('s4', 301);
  wGrab.launchAt(-20, TRAIN.roofY - 12);
  stepSec(wGrab, 0.25);
  const bAfterPlace = wGrab.remainingPopulation();
  const pG = wGrab.pickCrewAt(wGrab.people[0].p0.x, wGrab.people[0].p0.y);
  assert.ok(pG, 'pickCrewAt finds placed passenger');
  assert.equal(wGrab.startGrabCrew(pG), true);
  wGrab.moveGrabCrew(TRAIN.halfW + 70, -80);
  const dis = wGrab.releaseGrabCrew(TRAIN.halfW + 70, -80);
  assert.equal(dis.dismissed, true, 'Dragging off-train dismisses passenger');
  assert.equal(wGrab.remainingPopulation(), bAfterPlace + dis.refund, 'Dismissing refunds budget');

  const slip = boardTower(2, 's2');
  slip.depart();
  const rider = slip.people.at(-1);
  rider.grips.length = 0;
  rider.p0.x = rider.p1.x = rider.p0.ox = rider.p1.ox = TRAIN.halfW + 48;
  rider.p0.y = rider.p1.y = rider.p0.oy = rider.p1.oy = -2;
  slip.step(DT);
  assert.ok(rider.fallen);
  assert.ok(slip.events.some(event => event.type === 'fall' && event.riderId === rider.id));

  // 7) V11 Endgame: Boss Endless Wave 3, Procedural Daily Track variation, Shard Persistence & Star Mastery Milestones
  const e3 = buildEndlessLevel(3);
  assert.equal(e3.isBossWave, true, 'Every 3rd endless wave is a Boss Wave');
  const dA = buildDailyLevel('20261128');
  const dB = buildDailyLevel('20261129');
  assert.ok(dA.tunnels[0].x !== dB.tunnels[0].x || dA.tunnels.length !== dB.tunnels.length, 'Daily Express track varies by date');
  const mem = {};
  const st1 = new ProgressStore({ get: (k) => mem[k] || null, set: (k, v) => { mem[k] = v; } });
  clearStation(st1, 's1');
  clearStation(st1, 's2');
  const st2 = new ProgressStore({ get: (k) => mem[k] || null, set: (k, v) => { mem[k] = v; } });
  assert.equal(st2.isRoleUnlocked('sumo_anchor'), true, 'V25: Whole-card unlock persists across reloads');
  const recEnd = st2.recordRunResult(e3, 25, 'A', 10);
  assert.equal(recEnd.endlessRecordBonus, 25, 'New Endless wave record grants +25 TIX');

  // 8) Bridge runners collect skywalk coins on top of the deck.
  const wBr = new World(buildEndlessLevel(3), 808);
  wBr.squadFilter = 'thin';
  wBr.launchAt(0, wBr.vehicle.roofY - 12);
  stepSec(wBr, 0.24);
  const support = wBr.people[0];
  assert.ok(wBr.launchAt(support.p1.x, support.p1.y - 48));
  stepSec(wBr, 0.25);
  wBr.depart();
  const skyRing = wBr.skyRings.find((r) => r.kind === 'skywalk');
  assert.ok(skyRing, 'Endless contains a skywalk coin');
  const pRun = wBr.people[1];
  assert.equal(pRun.boardingLayer, 2);
  wBr.trainX = skyRing.x - 10;
  pRun.bridgeRun = { phase: 'run', x: skyRing.x, y: skyRing.y + wBr.trackY(skyRing.x), startY: skyRing.y, top: skyRing.y, end: skyRing.x + 200, vx: 400, minVx: 300, t: 0.2, vy: 0, hopTime: 0.18 };
  wBr.stepSkyRings(DT);
  assert.equal(skyRing.collected, true, 'Bridge runner collects Skywalk Sky Ring!');

});

test('Identical trips earn identical scores and every rank depends only on its public threshold', () => {
  const runOnce = () => {
    const w = new World('s2', 1194);
    w.squadFilter = 'thin';
    for (let i = 0; i < 6; i++) w.launchAt(-90 + i * 36, TRAIN.roofY - 12);
    stepSec(w, 0.35);
    w.depart();
    let t = 0;
    while (w.phase === 'running' && t < 30) {
      w.crouching = Boolean(w.tunnelAlert && !w.tunnelAlert.walkableDeck && w.tunnelAlert.dist < 220);
      w.step(DT);
      t += DT;
    }
    return { score: w.finalScore, count: w.finalCount, rank: w.rankOf(w.finalScore).name };
  };
  const r1 = runOnce();
  const r2 = runOnce();
  assert.equal(r1.score, r2.score, 'Identical lineup + identical inputs must yield exact same score (0 variance)');
  assert.equal(r1.count, r2.count, 'Identical lineup + identical inputs must yield exact same survivor count');

  for (const level of LEVELS) {
    const w = new World(level, 1097);
    for (const phase of ['loading', 'running', 'arrived']) {
      w.phase = phase;
      level.targets.forEach((threshold, i) => {
        assert.equal(w.rankOf(threshold - 1).idx, i);
        assert.equal(w.rankOf(threshold).idx, i + 1);
      });
    }
  }
});

test('The camera fits a six-layer tower and keeps the roof and platform coordinates invertible', () => {
  const stage = new StageRenderer();
  const world = boardTower(6, 's3');
  const top = world.people.at(-1);
  assert.equal(world.passengerLayer(top), 6);
  stage.updateFx(DT, world);
  assert.ok(stage.camera.scale < 1 && stage.camera.scale > 0.96);
  for (let tick = 0; tick < 180; tick++) stage.updateFx(DT, world);
  const framedTop = stage.sceneToVirtual(ORIGIN_X, stage.trainBaseY(world) + top.p1.y - 2 * top.spec.r1).y;
  assert.ok(framedTop >= 110, framedTop);
  world.tilt = 0.04;
  const x = -95, y = TRAIN.roofY - 180;
  const roof = stage.sceneToVirtual(ORIGIN_X + x * Math.cos(world.tilt) - y * Math.sin(world.tilt),
    stage.trainBaseY(world) + x * Math.sin(world.tilt) + y * Math.cos(world.tilt));
  const local = stage.virtualToTrain(roof.x, roof.y, world);
  assert.ok(Math.abs(local.x - x) < 0.001 && Math.abs(local.y - y) < 0.001);
  const floor = stage.sceneToVirtual(ORIGIN_X - 60, GROUND_Y + 25);
  const scene = stage.virtualToScene(floor.x, floor.y);
  assert.ok(Math.abs(scene.x - ORIGIN_X + 60) < 0.001 && Math.abs(scene.y - GROUND_Y - 25) < 0.001);
  const wide = stage.camera.scale;
  for (const p of world.people) if (world.passengerLayer(p) >= 4) p.grips.length = 0;
  for (let tick = 0; tick < 32; tick++) stage.updateFx(DT, world);
  assert.ok(Math.abs(stage.camera.scale - wide) < 0.001);
  for (let tick = 0; tick < 240; tick++) stage.updateFx(DT, world);
  assert.ok(stage.camera.scale > 0.9999);
});

test('A tall tower keeps one camera through a grab, repeated braking and impact effects', () => {
  const stage = new StageRenderer();
  const world = boardTower(4, 's3');
  const top = world.people.at(-1);
  assert.equal(world.passengerLayer(top), 4);
  for (let tick = 0; tick < 180; tick++) stage.updateFx(DT, world);
  const framed = stage.camera;
  const staysWide = () => {
    assert.ok(Math.abs(stage.camera.scale - framed.scale) < 0.002, stage.camera.scale);
    assert.ok(Math.abs(stage.camera.x - framed.x) < 1.2);
    assert.ok(Math.abs(stage.camera.y - framed.y) < 1.2);
  };

  assert.ok(world.startGrabCrew(top));
  for (let tick = 0; tick < 90; tick++) {
    stage.updateFx(DT, world);
    staysWide();
  }
  world.cancelGrabCrew();
  assert.ok(world.depart());
  for (const pedal of [0, -1, 0, -1, 0]) {
    world.setDriveInput(pedal);
    for (let tick = 0; tick < 78; tick++) {
      if (tick === 15) {
        stage.triggerImpactZoom(92, -220);
        stage.addShake(10);
      }
      world.step(DT);
      stage.updateFx(DT, world);
      staysWide();
    }
  }
  assert.equal(world.onBoardCount(), world.departCount);

  const shortStage = new StageRenderer();
  shortStage.triggerImpactZoom(92, -220);
  shortStage.updateFx(0.15, boardTower(3, 's3'));
  assert.ok(shortStage.camera.scale > 1.1);
});

test('Boarding rejects targets inside and below the chassis without spending population', () => {
  assert.ok(TRAIN_ANCHORS.every(anchor => anchor.kind === 'roof'));
  const world = new World('s6', 62);
  world.selectSquad('acrobat');
  const left = world.remainingPopulation();
  for (const [x, y] of [[-20, -40], [20, -18]]) {
    assert.equal(world.previewFormation(x, y)[0].warning, 'ROOF ONLY!');
    assert.equal(world.launchAt(x, y), 0);
  }
  assert.equal(world.remainingPopulation(), left);
  assert.equal(world.people.length, 0);
  assert.ok(LEVELS.every(level => !level.roadsideStops));
  assert.equal(world.stationScore().hitchhiker, undefined);
});

test('All modes score the same roster, immediate loot and schedule', () => {
  const level = { ...LEVELS[13], royalBonus: true, mailStops: [] };
  const score = flags => {
    const w = new World({ ...level, ...flags }, 1582, { deck: ['sprinter_trio', 'sumo_anchor', 'king_vip'] });
    w.squadFilter = 'thin'; w.launchAt(-120, TRAIN.roofY - 12);
    stepSec(w, 0.35);
    w.squadFilter = 'vip'; w.launchAt(-120, w.people[0].p1.y - 48);
    stepSec(w, 0.35);
    w.squadFilter = 'fat'; w.launchAt(105, TRAIN.roofY - 12);
    stepSec(w, 0.35);
    w.depart();
    w.closeCallCount = 2;
    w.onTimeBonus = 11;
    w.skyRings[0].collected = true;
    return w.stationScore();
  };
  const first = score({});
  assert.ok(first.crew === 14 && first.kingBonus > 0 && first.gold > 0);
  assert.equal(first.onTimeBonus, 11);
  assert.equal(first.total, first.crew + first.loot + first.onTimeBonus);
  assert.deepEqual(score({ isEndless: true }), first);
  assert.deepEqual(score({ isDaily: true }), first);
});

test('live schedule and carried mail project gains without awarding them early', () => {
  const world = boardMailCrew('s1', true);
  assert.ok(world.depart());
  assert.equal(world.projectedOnTimeBonus, 20);
  const initialScore = world.stationScore().total;
  world.runTime = 5;
  assert.ok(world.projectedOnTimeBonus < 20 && world.projectedOnTimeBonus > 0);
  world.trainX = world.level.distance;
  world.runTime = world.arrivalDeadline - 3;
  assert.equal(world.projectedOnTimeBonus, 10);
  world.runTime = world.arrivalDeadline + 1;
  assert.equal(world.projectedOnTimeBonus, 0);
  world.mail.state = 'aboard';
  assert.equal(world.pendingMailPoints, 10);
  assert.equal(world.stationScore().total, initialScore);
  world.mail.state = 'lost';
  assert.equal(world.pendingMailPoints, 0);
  assert.equal(world.stationScore().total, initialScore);
});

test('Endless clears trip-specific scoring and tips when advancing a wave', () => {
  const w = new World(buildEndlessLevel(1), 51);
  w.launchAt(0, TRAIN.roofY - 12);
  assert.ok(w.depart());
  w.closeCallCount = 2;
  w.hairlineCount = 1;
  w.perfectStop = true;
  w.fallenTotal = 2;
  w.onTimeBonus = 14;
  w.cratesBroken = 2;
  w.arrivalLoss = { reason: 'accelerate', points: 5 };
  assert.equal(w.stationScore().onTimeBonus, 14);
  assert.equal(w.stationScore().crates, 16);
  assert.equal(w.arrivalTip(), 'accelerate');
  w.phase = 'arrived';
  w.computeArrivalBreakdown();
  assert.ok(w.continueEndlessWave(buildEndlessLevel(2)));
  assert.equal(w.scoreReceipt, null);
  assert.equal(w.stationScore().onTimeBonus, 0);
  assert.equal(w.stationScore().crates, 0);
  assert.equal(w.arrivalTip(), 'board');
  assert.equal(w.fallenTotal, 0);
});

test('Only the King adds a role multiplier and the dock explains the crew strengths', () => {
  const w5 = new World('s4', 77);
  const w6 = new World('s14', 88, { deck: ['sumo_anchor', 'sprinter_trio', 'king_vip'] });
  w6.selectLoadoutSlot(0);
  w6.launchAt(0, TRAIN.roofY - 12);
  stepSec(w6, 0.3);
  const sumo = w6.people[0];
  w6.selectLoadoutSlot(2);
  const drop = { x: sumo.p1.x, y: sumo.p1.y - 48 };
  assert.equal(w6.previewFormation(drop.x, drop.y)[0].support, sumo.id);
  const preview = [];
  const previewCtx = { ...mockCtx(), fillText: text => preview.push(text) };
  new StageRenderer().drawPlacementPreview(previewCtx, w6, drop);
  assert.ok(preview.some(text => text.includes('WOBBLY SEAT · L2')), 'The preview identifies the support layer for the King');
  w6.launchAt(drop.x, drop.y);
  stepSec(w6, 0.35);
  const sc6 = w6.stationScore();
  assert.equal(sc6.crew, 12);
  assert.equal(sc6.kingBonus, 5, 'A royal King doubles their own layer points');

  assert.deepEqual(LEVELS.map(level => new World(level).mailbags.length), [1, ...Array(17).fill(2)]);

  // 4) Boarding dock renders scene-fit recommendation badges cleanly with 0 CJK in EN mode
  const ui = new PokiUI();
  const store = new ProgressStore({ get: () => null });
  const texts = [];
  ui.draw({ ...mockCtx(), fillText: t => texts.push(String(t)) }, { world: w5, uiMode: 'play', modal: null, progress: store });
  assert.ok(texts.includes('Stack high, jump'));
  assert.equal(w5.runCards.some(card => card.typeId === 'acrobat'), false);
  assert.ok(!texts.some(t => /[\u4e00-\u9fff]/.test(t)), 'Zero CJK leaked in EN boarding dock');
});

test('Placing and undoing a rider leaves both cosmetic wallets intact', () => {
  const store = new ProgressStore();
  store.data.tickets = 145; store.data.endlessGold = 57;
  const w = new World('s4');
  w.squadFilter = 'fat';
  const before = w.remainingPopulation();
  assert.ok(w.launchAt(50, TRAIN.roofY - 12));
  assert.equal(w.remainingPopulation(), before - 1);
  assert.equal(w.undoLastBatch(), 1);
  assert.equal(w.remainingPopulation(), before);
  assert.equal(store.wallet(), 145);
  assert.equal(store.wallet(true), 57);
});

test('Route counters match the actual obstacles as soon as each role appears', () => {
  assert.equal(counterForRole(stationMechanics(LEVELS[3]), 'fat').icon, 'ice');
  assert.equal(counterForRole(stationMechanics(LEVELS[5]), 'acrobat').icon, 'hook');
  assert.equal(counterForRole(stationMechanics(LEVELS[6]), 'acrobat').icon, 'hook');
  assert.equal(counterForRole(stationMechanics(LEVELS[12]), 'fat').icon, 'arrowUp');
  assert.equal(counterForRole(stationMechanics(LEVELS[13]), 'vip').icon, 'crown');
  assert.equal(counterForRole(stationMechanics(LEVELS[0]), 'acrobat'), undefined);
});

test('King has one multiplier and the same skywalk yields one clear event', async () => {
  const { advanceBridgeRun } = await import('../src/core/bridge_run.js');
  const { kingLayerBonus } = await import('../src/core/physics.js');
  assert.deepEqual([kingLayerBonus(10, false), kingLayerBonus(20, true)], [5, 20]);
  const world = new World('s13', 4);
  world.launchAt(-90, TRAIN.roofY - 9); stepSec(world, 0.30); world.depart();
  const rider = world.people[0];
  for (let i = 0; i < 2; i++) {
    rider.bridgeRun = { phase: 'exit', bridgeX: 100, x: 250, y: -260, top: -280, end: 200, vx: 300, vy: 0, t: .4 };
    advanceBridgeRun(world, rider, DT, 1, 0, TRAIN);
  }
  assert.equal(world.skywalkClears.size, 1);
  assert.equal(world.drainEvents().filter(e => e.type === 'skywalkClear').length, 1);
  assert.equal(world.stationScore().loot, 0);
});

test('the background express draws once with identical rider motion, cues and scoring', () => {
  const run = backgroundExpress => {
    const world = boardTower(4, { ...staircaseTrack, backgroundExpress });
    const stage = new StageRenderer(), paints = [];
    const ctx = { ...mockCtx(), fillRect: x => paints.push(x) };
    const drawTrain = () => stage.drawBackgroundExpress(ctx, world, 0, 1280);
    const trace = [];
    assert.ok(world.depart());
    world.speed = 220;
    drawTrain();
    assert.equal(paints.length, 0);
    for (let tick = 0; tick < 190; tick++) {
      world.step(DT);
      stage.updateFx(DT, world);
      drawTrain();
      trace.push({ x: world.trainX, speed: world.speed, tilt: world.tilt,
        cue: world.drivingCue(), impact: world.gripImpact, events: world.drainEvents(),
        crew: world.people.map(p => [p.p0.x, p.p0.y, p.p1.x, p.p1.y, p.grips.length]) });
    }
    const paintedFrames = paints.length;
    drawTrain();
    assert.equal(paints.length, paintedFrames);
    return { trace, score: world.stationScore(), paints };
  };
  const plain = run(null), decorated = run({ x: 85, duration: 0.48 });
  assert.deepEqual(decorated.trace, plain.trace);
  assert.deepEqual(decorated.score, plain.score);
  assert.equal(plain.paints.length, 0);
  assert.ok(decorated.paints.length > 20 && decorated.paints[0] > decorated.paints.at(-1));
});

test('Retry restores the original boarded formation and clear refunds its seats', () => {
  const original = boardTower(3, 's6');
  assert.ok(original.depart());
  const layers = original.departureSetup.people.map(p => p.boardingLayer);
  original.crash(DT);
  const fresh = new World(original.level, 17, { vehicleId: original.vehicle.id });
  assert.ok(fresh.restoreBoarding(original.departureSetup));
  assert.deepEqual(fresh.people.map(p => fresh.passengerLayer(p)), layers);
  assert.equal(fresh.remainingPopulation(), fresh.maxPopulation() - layers.length);
  assert.ok(fresh.clearBoarding());
  assert.equal(fresh.remainingPopulation(), fresh.maxPopulation());
  assert.equal(fresh.people.length, 0);
});

test('A version-five record carries collected roadside fares into the single station reward exactly once', () => {
  let raw={scoreVersion:5,tickets:155,unlockedIdx:6,bestByLevel:{s6:119},bestRewardByLevel:{s6:130},
    rankByLevel:{s6:'SS'},roadsidePaid:{s6_850:25},ownedSquadCards:{gecko_pair:{lv:3}}};
  const store=new ProgressStore({get:()=>raw,set:(_,v)=>{raw=structuredClone(v);}});
  assert.equal(store.data.tickets,155);
  assert.equal(store.data.bestRewardByLevel.s6,155); assert.equal(store.data.bestByLevel.s6,LEVELS[5].targets[3]);
  const fare=[{x:850,pocket:25}];
  assert.equal(store.recordRunResult(LEVELS[5],LEVELS[5].targets[3],'SS',5,{roadside:fare}).earnedGold,4);
  assert.equal(store.load().tickets,159);
  assert.equal(store.load().bestRewardByLevel.s6,155);
});

test('The previous save keeps its record and refunds the retired cosmetic once', () => {
  const level = LEVELS[2];
  let raw = { scoreVersion: 7, tickets: 65, endlessGold: 17, unlockedIdx: 3, bestByLevel: { s3: 119 },
    bestRewardByLevel: { s3: 65 }, rankByLevel: { s3: 'S' },
    ownedRiderSkins: ['express_cap', 'conductor_gloves'], equippedRiderSkins: { thin: 'express_cap' } };
  const store = new ProgressStore({ get: () => raw, set: (_, value) => { raw = structuredClone(value); } });
  const settle = score => store.recordRunResult(level, score, '', 5);
  const saved = store.data.bestByLevel.s3;
  assert.ok(saved >= level.targets[2] && saved < level.targets[3]);
  assert.equal(store.wallet(), 315);
  assert.deepEqual(store.data.ownedRiderSkins, ['express_cap']);
  assert.equal(store.data.equippedRiderSkins.thin, 'express_cap');

  assert.equal(settle(saved).replayGold, 3);
  assert.equal(store.load().tickets, 318);
  assert.equal(store.data.bestRewardByLevel.s3, 65);
  assert.equal(store.data.bestByLevel.s3, saved);
  const fresh = settle(level.targets[3]);
  const top = stationReward(level, level.targets[3]);
  assert.equal(fresh.recordGold, top - 65);
  assert.equal(fresh.replayGold, 0);
  assert.equal(settle(level.targets[3]).earnedGold, 4);
  assert.equal(store.load().bestRewardByLevel.s3, top);
  assert.equal(store.wallet(true), 17);
});

test('Roof-only rank thresholds preserve the v6 record and award only the next reward difference', () => {
  const level = LEVELS[12];
  const paid = level.sGold;
  let raw = { scoreVersion: 9, tickets: paid, endlessGold: 27, unlockedIdx: 12,
    bestByLevel: { s13: 145 }, rankByLevel: { s13: 'S' }, bestRewardByLevel: { s13: paid } };
  const store = new ProgressStore({ get: () => raw, set: (_, value) => { raw = structuredClone(value); } });
  assert.equal(store.data.bestByLevel.s13, level.targets[2]);
  assert.equal(store.data.rankByLevel.s13, 'S');
  const next = store.recordRunResult(level, level.targets[3], '', 6);
  assert.equal(next.earnedGold, level.masteryGold);
  assert.equal(next.replayGold, 0);
  assert.equal(store.load().bestByLevel.s13, level.targets[3]);
  assert.equal(store.wallet(true), 27);
});

test('The low-bridge rebalance keeps an older station record in its earned grade', () => {
  const level = LEVELS[2];
  let raw = { scoreVersion: 10, tickets: 75, unlockedIdx: 3,
    bestByLevel: { s3: 128 }, rankByLevel: { s3: 'S' }, bestRewardByLevel: { s3: 75 } };
  const store = new ProgressStore({ get: () => raw, set: (_, value) => { raw = value; } });
  assert.equal(store.wallet(), 75);
  assert.equal(store.data.rankByLevel.s3, 'S');
  assert.ok(store.data.bestByLevel.s3 < level.targets[3]);
  assert.ok(level.targets[3] < 128, 'The new SS line fits the route with fewer skill points');
  const result = store.recordRunResult(level, level.targets[3], 'SS', 12);
  assert.equal(result.recordGold, stationReward(level, level.targets[3]) - 75);
  assert.equal(store.load().rankByLevel.s3, 'SS');
});

test('Campaign grade thresholds preserve award totals and the shop lists four paints', () => {
  const goldByGrade = [0, 1, 2, 3].map(i => LEVELS.reduce((sum, level) => sum + stationReward(level, level.targets[i]), 0));
  assert.deepEqual(goldByGrade, [252, 790, 1450, 2500]);
  const campaignLooks = [...RIDER_SKINS, ...TRAIN_SKINS.filter(skin => skin.price && !skin.mode)];
  assert.equal(TRAIN_SKINS.filter(skin => skin.price > 0).length, 4);
  assert.equal(campaignLooks.reduce((sum, skin) => sum + skin.price, 0), 1965);
});

test('Campaign repeat faucets award one through four coins without increasing the record reward', () => {
  const level = LEVELS[0];
  const store = new ProgressStore();
  const pay = score => store.recordRunResult(level, score, '', 6);
  const best = pay(level.targets[3]).recordGold;
  assert.equal(pay(level.targets[0] - 1).earnedGold, 0);
  level.targets.forEach((score, i) => {
    const result = pay(score);
    assert.equal(result.earnedGold, i + 1);
    assert.equal(result.replayGold, i + 1);
    assert.equal(result.recordGold, 0);
    assert.equal(store.data.bestRewardByLevel.s1, best);
  });
  assert.equal(store.wallet(), best + 10);
  assert.equal(store.wallet(true), 0);
});

test('Sumo rejects every lighter shoulder and restores a rejected drag', () => {
  for (const role of ['thin', 'acrobat', 'vip']) {
    const world = new World('s10', 44);
    const stand = world.vehicle.roofY - 12;
    let x = -54, y = stand;
    if (role === 'vip') {
      world.selectSquad('thin');
      world.launchAt(x, y); stepSec(world, 0.28);
      x = world.people[0].p1.x;
      y = world.people[0].p1.y - 48;
    }
    world.selectSquad(role);
    assert.equal(world.launchAt(x, y), 1);
    stepSec(world, 0.28);
    const base = world.people.at(-1);
    world.selectSquad('fat');
    const drop = { x: base.p1.x, y: base.p1.y - 48 };
    const left = world.remainingPopulation();
    assert.equal(world.previewFormation(drop.x, drop.y)[0].warning, 'TOO HEAVY!');
    assert.equal(world.launchAt(drop.x, drop.y), 0);
    assert.equal(world.remainingPopulation(), left);

    assert.equal(world.launchAt(55, stand), 1);
    stepSec(world, 0.28);
    const sumo = world.people.at(-1);
    const from = { ...sumo.p0 };
    assert.ok(world.startGrabCrew(sumo));
    assert.deepEqual(world.releaseGrabCrew(base.p1.x, base.p1.y - 58), { blocked: true });
    assert.deepEqual(sumo.p0, from);
    assert.equal(world.remainingPopulation(), left - 1);
  }
});

test('Sumo pyramid keeps both shoulder anchors when departing', () => {
  const world = new World('s4', 72);
  world.selectSquad('fat');
  for (const x of [-30, 30]) {
    assert.equal(world.launchAt(x, world.vehicle.roofY - 12), 1);
    stepSec(world, 0.3);
  }
  const [left, right] = world.people;
  const x = (left.p1.x + right.p1.x) / 2;
  const y = (left.p1.y + right.p1.y) / 2 - 48;
  assert.equal(world.previewFormation(x, y)[0].shoulderPair.length, 2);
  assert.equal(world.launchAt(x, y), 1);
  stepSec(world, 0.35);
  const peak = world.people.at(-1);
  assert.equal(world.passengerLayer(peak), 2);
  assert.equal(peak.sumoSupportCount, 2);
  assert.equal(world.stationScore().crew, 9);
  assert.equal(world.remainingPopulation(), world.maxPopulation() - 3);
  assert.ok(world.depart());
  assert.equal(world.people.at(-1).grips.filter(g => g.triangle).length, 2);
  assert.equal(world.stationScore().crew, 9);

  const single = new World('s4', 72);
  single.selectSquad('fat');
  single.launchAt(20, single.vehicle.roofY - 12);
  stepSec(single, 0.3);
  const base = single.people[0];
  single.launchAt(base.p1.x, base.p1.y - 48);
  stepSec(single, 0.3);
  assert.equal(single.people[1].sumoSupportCount, 1);
  assert.equal(single.people[1].legoTag, 'WOBBLY STACK');
});

test('Endless locks the arrival formation, allows new attachments and only refunds recruits', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 40].map(wave => buildEndlessLevel(wave).maxPop), [6, 9, 12, 15, 18, 18, 18]);
  const world = new World(buildEndlessLevel(1), 15, { vehicleId: 'moto' });
  for (const x of [-37, 0, 37]) {
    world.launchAt(x, world.vehicle.roofY - 12);
    stepSec(world, 0.35);
  }
  const [left, lost, right] = world.people;
  world.launchAt(left.p1.x, left.p1.y - 48);
  stepSec(world, 0.35);
  const top = world.people.at(-1);
  assert.ok(world.depart());
  lost.fallen = true;
  world.phase = 'arrived';
  world.onTimeBonus = 20;
  world.computeArrivalBreakdown();
  const pose = () => [left, right, top].map(({ p0, p1 }) => [p0.x, p0.y, p1.x, p1.y]);
  const arrived = pose();
  stepSec(world, 0.3);
  assert.ok(world.continueEndlessWave(buildEndlessLevel(2)));
  assert.equal(world.vehicle.id, 'moto');
  assert.deepEqual(world.suspension.wheels.map(wheel => wheel.offset), [-world.vehicle.wheelX, world.vehicle.wheelX]);
  assert.ok(!world.continueEndlessWave(buildEndlessLevel(3)));
  assert.deepEqual(world.people.map(p => p.id), [left.id, right.id, top.id]);
  assert.deepEqual([world.onBoardCount(), world.remainingPopulation()], [3, 3]);
  assert.ok(top.grips.some(grip => grip.targetId === left.id));
  assert.equal(world.pickCrewAt(left.p1.x, left.p1.y), left);
  assert.ok(!world.startGrabCrew(left));
  assert.equal(world.undoLastBatch(), 0);
  assert.equal(world.launchAt(top.p1.x, top.p1.y - 48), 1);
  stepSec(world, 0.45);
  const recruit = world.people.at(-1);
  assert.ok(recruit.grips.some(grip => grip.targetId === top.id));
  assert.ok(world.startGrabCrew(recruit));
  assert.ok(world.releaseGrabCrew(world.vehicle.halfW + 70, -80).dismissed);
  assert.equal(world.remainingPopulation(), 3);
  assert.equal(world.launchAt(right.p1.x, right.p1.y - 48), 1);
  assert.equal(world.undoLastBatch(), 1);
  assert.ok(world.selectSquad('acrobat'));
  const tieY = world.vehicle.roofY - 38;
  assert.equal(world.launchAt(0, tieY), 1);
  stepSec(world, 0.35);
  assert.deepEqual(world.people.at(-1).grips.filter(g => g.kind === 'tie').map(g => g.targetId).sort(), [left.id, right.id]);
  assert.equal(world.undoLastBatch(), 1);
  assert.ok(world.selectSquad('fat'));
  assert.equal(world.launchAt(-world.vehicle.halfW - world.vehicle.tailW / 2, world.vehicle.tailY), 1);
  stepSec(world, 0.35);
  assert.equal(world.people.at(-1).typeId, 'fat');
  assert.equal(world.undoLastBatch(), 1);
  assert.deepEqual(pose(), arrived);
  assert.ok(world.depart());
  assert.ok(world.people.every(p => !p.boardingLocked));
  stepSec(world, 0.15);
  assert.notDeepEqual(pose(), arrived);
});

test('Endless reserves space at the 18-rider ceiling and empty arrivals fail even with loot', async () => {
  const world = new World(buildEndlessLevel(5), 19);
  for (let i = 0; i < 18; i++) assert.equal(world.launchAt(-115 + i % 6 * 46, TRAIN.roofY - 12), 1);
  assert.equal(world.launchAt(0, TRAIN.roofY - 12), 0);
  assert.ok(world.depart());
  world.people[0].fallen = true;
  world.phase = 'arrived';
  world.onTimeBonus = 20;
  world.computeArrivalBreakdown();
  assert.ok(world.continueEndlessWave(buildEndlessLevel(6)));
  assert.deepEqual([world.onBoardCount(), world.remainingPopulation()], [17, 1]);
  assert.equal(world.launchAt(0, TRAIN.roofY - 12), 1);
  assert.ok(world.depart());
  for (const rider of world.people) rider.fallen = true;
  world.phase = 'arrived';
  world.cratesBroken = 20;
  world.computeArrivalBreakdown();
  assert.ok(world.finalScore > world.level.targets[0]);
  assert.equal(world.rankOf(world.finalScore).name, 'C');
  assert.ok(!world.continueEndlessWave(buildEndlessLevel(7)));
  const store = new ProgressStore();
  const result = await store.settleArrival(world.level, world.rankScore(world.finalScore), 'C', world.finalCount);
  assert.equal(result.earnedGold, 0);
  const ui = new PokiUI();
  const texts = [];
  ui.beginResult();
  ui.skipResult();
  ui.draw({ ...mockCtx(), fillText: value => texts.push(value) },
    { world, modal: 'result', progress: store, viewScale: 0.5 });
  assert.ok(texts.includes('NO CREW ARRIVED'));
  assert.equal(ui.hitboxes.find(box => box.primary).id, 'retry');
});

test('An unducked tall tower hits a low bridge at cruising speed', () => {
  const world = boardTower(5, 's1');
  assert.ok(world.depart());
  world.trainX = world.level.tunnels[0].x - 390;
  world.suspension.place(world.track, world.trainX);
  world.speed = world.level.maxSpeed * 0.62;
  let bonked = false;
  for (let i = 0; i < 1500 && !bonked; i++) {
    world.step(DT);
    bonked = world.drainEvents().some(event => event.type === 'bonk');
  }
  assert.ok(bonked);
  assert.ok(world.tunnelBonkTotal > 0);
});

test('Crown placement moves sideways and surviving rivals both score the royal multiplier', () => {
  const w = new World(referenceCourse('s10'), 17);
  w.squadFilter = 'vip';
  assert.equal(w.previewFormation(0, TRAIN.roofY - 10)[0].warning, 'MY SHOES!');
  assert.equal(w.launchAt(0, TRAIN.roofY - 10), 0);
  assert.equal(w.remainingPopulation(), w.maxPopulation());
  w.squadFilter = 'thin';
  for (const x of [-55, 55]) { assert.equal(w.launchAt(x, TRAIN.roofY - 10), 1); stepSec(w, 0.3); }
  w.squadFilter = 'vip';
  for (const base of w.people.slice()) {
    assert.equal(w.launchAt(base.p1.x, base.p1.y - 48), 1);
    stepSec(w, 0.3);
  }
  const [, , a, b] = w.people;
  assert.equal(w.kingRivals().length, 1);
  assert.equal(w.stationScore().kingBonus, 10);
  assert.notEqual(w.arrivalTip(), 'king_clash');
  w.squadFilter = 'thin';
  const head = { x: a.p1.x, y: a.p1.y - 48 };
  const [slot] = w.previewFormation(head.x, head.y);
  assert.equal(slot.warning, 'CROWN!');
  assert.equal(slot.support, undefined);
  assert.ok(Math.abs(slot.x - head.x) >= 30);
  assert.equal(w.launchAt(head.x, head.y), 1);
  stepSec(w, 0.3);
  assert.equal(w.passengerLayer(w.people.at(-1)), 1);
  assert.ok(w.events.some(event => event.text === 'CROWN!'));
  w.depart();
  const left = a.p0.ox, right = b.p0.ox;
  w.pushRivalKings(DT);
  assert.ok(a.p0.ox > left && b.p0.ox < right);
  for (const pt of [b.p0, b.p1]) pt.x += 160;
  assert.equal(w.kingRivals().length, 0);
  assert.equal(w.stationScore().kingBonus, 10);
  a.fallen = true;
  a.routeImpact = null;
  w.noteRouteLoss(a);
  assert.equal(w.arrivalTip(), 'king_fell');
});

test('Acrobat supports roof placement and braces two live riders after departure', () => {
  const w = new World('s6', 42);
  w.squadFilter = 'acrobat';
  assert.equal(w.previewFormation(0, w.vehicle.roofY - 10)[0].geckoMode, undefined);
  w.squadFilter = 'thin';
  for (const x of [-52, 52]) { assert.equal(w.launchAt(x, w.vehicle.roofY - 10), 1); stepSec(w, 0.3); }
  w.squadFilter = 'acrobat';
  const y = w.vehicle.roofY - 38;
  const [preview] = w.previewFormation(0, y);
  assert.equal(preview.geckoMode, 'tie');
  assert.equal(preview.links.length, 2);
  assert.equal(w.launchAt(0, y), 1);
  stepSec(w, 0.34);
  const tie = w.people.at(-1);
  assert.equal(tie.grips.filter(g => g.kind === 'tie').length, 2);
  assert.ok(w.isRoofTie(tie));
  assert.equal(w.stationScore().loot, 0);
  assert.ok(w.depart());
  assert.ok(w.isRoofTie(tie));
  w.people[0].fallen = true;
  assert.ok(!w.isRoofTie(tie));
});

test('Royal palanquins use two Sumo shoulders or the center of a live Acrobat cable', () => {
  const iron = new World(referenceCourse('s10'), 57);
  function board(w, role, x, y) {
    w.selectSquad(role);
    assert.equal(w.launchAt(x, y), 1, role);
    stepSec(w, .30);
    return w.people.at(-1);
  }
  const [a, b] = [-142, -82].map(x => board(iron, 'fat', x, TRAIN.roofY - 12));
  const king = board(iron, 'vip', (a.p1.x + b.p1.x) / 2, (a.p1.y + b.p1.y) / 2 - 48);
  assert.equal(iron.royalSeat(king), 'iron');
  assert.equal(iron.passengerLayer(king), 2);
  assert.equal(iron.stationScore().total, 14);
  assert.equal(iron.boardingSway(king, 0), 0);
  assert.ok(iron.depart());
  assert.equal(iron.royalSeat(iron.people.at(-1)), 'iron');

  const soft = new World(referenceCourse('s14'), 57);
  const tops = [-52, 52].map(x => {
    let top = board(soft, 'thin', x, TRAIN.roofY - 12);
    for (let i = 1; i < 3; i++) top = board(soft, 'thin', top.p1.x, top.p1.y - 48);
    return top;
  });
  const back = board(soft, 'acrobat', (tops[0].p1.x + tops[1].p1.x) / 2, (tops[0].p1.y + tops[1].p1.y) / 2);
  assert.ok(soft.isRoofTie(back));
  const crown = board(soft, 'vip', (back.p0.x + back.p1.x) / 2, (back.p0.y + back.p1.y) / 2 - 48);
  assert.equal(soft.royalSeat(crown), 'soft');
  assert.equal(soft.passengerLayer(crown), 5);
  assert.equal(soft.stationScore().total, 74);
  soft.selectSquad('acrobat');
  const taboo = soft.previewFormation(crown.p1.x + 38, crown.p1.y + 8)[0];
  assert.equal(taboo.warning, 'HANDS OFF!');
  assert.ok(taboo.blocked);
  assert.ok(soft.depart());
  const stable = soft.people.at(-1);
  assert.equal(soft.royalSeat(stable), 'soft');
  soft.people.find(p => p.id === tops[0].id).fallen = true;
  assert.equal(soft.royalSeat(stable), null);
});

test('Station six opens Endless and the receipt aggregates all layers above five on one ticket', () => {
  const store = new ProgressStore();
  for (const level of LEVELS.slice(0, 5)) clearStation(store, level.id);
  assert.equal(store.isEndlessUnlocked(), false);
  clearStation(store, 's6');
  assert.equal(store.isEndlessUnlocked(), true);
  const ui = new PokiUI();
  const w = new World({ ...LEVELS[5], targets: [6, 22, 68, 80] });
  w.scoreReceipt = { ...w.stationScore(), layers: [1, 1, 1, 1, 1, 2, 1, 1], crew: 61, total: 61 };
  w.finalScore = 61;
  ui.beginResult();
  const seen = [];
  ui.resultAge = 0.53;
  ui.draw({ ...mockCtx(), fillText: text => seen.push(String(text)) }, { world: w, modal: 'result', progress: store });
  assert.ok(seen.includes('6+×4') && seen.includes('+64') && seen.includes('TOTAL SCORE'));
  assert.ok(seen.includes((w.level.targets[2] - w.finalScore) + ' PTS TO S'));
  assert.ok(!seen.includes('GRADE'));
});

test('a late campaign result keeps its three-part total and records an A at most', async () => {
  let saved;
  const storage = { get: () => saved, set: (_key, value) => { saved = structuredClone(value); } };
  const progress = new ProgressStore(storage);
  const world = new World('s1');
  const level = world.level;
  world.phase = 'arrived';
  world.runTime = world.arrivalDeadline + 1;
  world.finalScore = level.targets[3] + 5;
  assert.equal(world.rankOf(world.finalScore).name, 'A');
  const settled = await progress.settleArrival(level, world.rankScore(world.finalScore), 'A', 5);
  assert.equal(settled.recordGold, stationReward(level, level.targets[2] - 1));
  assert.equal(new ProgressStore(storage).data.bestByLevel.s1, level.targets[2] - 1);
  const ui = new PokiUI();
  const text = [];
  ui.draw({ ...mockCtx(), fillText: value => text.push(String(value)) }, { world, modal: 'result', progress });
  assert.ok(text.includes(String(world.finalScore)) && text.includes('ON TIME FOR S / SS'));
  world.runTime = world.arrivalDeadline;
  assert.equal(world.rankOf(world.finalScore).name, 'SS');
});

test('Authored black bridges and coin stairs stay on flat track and trains brake below 25', () => {
  for (const level of LEVELS) {
    const world = new World(level);
    for (const slope of level.slopes) assert.ok(Math.abs(slope.grade) <= 0.28, level.id);
    for (let x = 0; x <= level.distance; x += 12) {
      if (level.ramps.some(ramp => Math.abs(ramp.x - x) < 0.02)) continue;
      const tangent = -(world.track.yAt(x + 0.01) - world.track.yAt(x - 0.01)) / 0.02;
      assert.ok(Math.abs(world.track.gradeAt(x) - tangent) < 0.01, [level.id, x]);
    }
    for (const bridge of level.tunnels.filter(t => !t.walkableDeck)) {
      for (let x = bridge.x; x <= bridge.x + bridge.len; x += 12) assert.ok(Math.abs(world.track.gradeAt(x)) <= 0.04, level.id);
    }
    for (const coin of world.skyRings.filter(r => r.tier)) assert.ok(Math.abs(world.track.gradeAt(coin.x)) <= 0.04, level.id);
    for (const slope of level.slopes) for (const edge of [slope.x, slope.x + slope.len]) {
      assert.ok(Math.abs(world.track.gradeAt(edge - 0.01) - world.track.gradeAt(edge + 0.01)) < 0.001, [level.id, edge]);
    }
  }
  const w = new World('s3');
  w.launchAt(0, w.vehicle.roofY - 12); stepSec(w, 0.3); w.depart();
  const coastOnGrade = sign => {
    const sample = new World('s3');
    const slope = sample.level.slopes.find(section => Math.sign(section.grade) === sign && section.len > 350);
    sample.launchAt(0, sample.vehicle.roofY - 12);
    stepSec(sample, 0.3);
    assert.ok(sample.depart());
    sample.trainX = slope.x + 0.35 * slope.len;
    sample.speed = 200;
    sample.tilt = -Math.atan(sample.track.gradeAt(sample.trainX));
    sample.suspension.place(sample.track, sample.trainX);
    sample.suspension.sample(sample.track, sample.trainX, sample.tilt, 0, false, sample.speed);
    stepSec(sample, 0.3);
    return sample.speed;
  };
  const climb = coastOnGrade(1), descent = coastOnGrade(-1);
  for (let i = 0; i < 32000 && w.phase !== 'arrived'; i++) {
    const speed = w.speed;
    driveRoute(w);
    if (!w.suspension.airborne && w.driveInput > 0 && w.speed > w.level.maxSpeed * 1.18) w.setDriveInput(0);
    w.step(DT);
    if (w.phase === 'arrived') assert.ok(speed <= 25);
  }
  assert.equal(w.phase, 'arrived');
  assert.ok(climb > 0 && descent > climb * 1.08);
});

test('Campaign routes reserve low bridges for clearance challenges', () => {
  const open = LEVELS.filter(level => level.tunnels.every(bridge => bridge.walkableDeck));
  assert.deepEqual(open.map(level => level.index), [3, 4, 7, 9, 10, 11, 14, 15, 16, 17]);
  assert.equal(LEVELS[0].tunnels.filter(bridge => !bridge.walkableDeck).length, 1);
  assert.equal(LEVELS[16].tunnels.filter(bridge => bridge.walkableDeck).length, 1);
  assert.equal(LEVELS[17].tunnels.filter(bridge => !bridge.walkableDeck).length, 2);
});

test('passing vertical in free flight is recoverable until the roof actually hits', () => {
  const level = { ...LEVELS[0], ramps: [], slopes: [], terrain: [], tunnels: [] };
  const world = new World(level, 68);
  world.launchAt(0, TRAIN.roofY - 12);
  world.launchAt(85, TRAIN.roofY - 12);
  stepSec(world, 0.3);
  assert.ok(world.depart());
  world.trainX = 1000;
  world.speed = 420;
  world.suspension.place(world.track, world.trainX);
  world.suspension.y = -600;
  world.tilt = Math.PI / 2 - 0.01;
  world.tiltV = 5;
  world.suspension.sample(world.track, world.trainX, world.tilt, world.tiltV, false, world.speed);
  world.step(DT);
  assert.ok(world.rollWarning && world.tilt > Math.PI / 2 && world.phase === 'running');
  assert.ok(world.drainEvents().some(event => event.type === 'rollRisk'));
  world.suspension.y = -48;
  world.suspension.vy = 120;
  world.step(DT);
  assert.equal(world.phase, 'crashed');
  assert.equal(world.onBoardCount(), 0);
  assert.equal(world.finalScore, 0);
  assert.ok(world.people.every(rider => rider.fallen && !rider.grips.length && rider.fallMotion));
  assert.deepEqual(world.drainEvents().map(event => event.type), ['crash']);
  const crashedTilt = world.tilt;
  for (const rider of world.people) {
    const x = world.trainX + rider.p0.x * Math.cos(crashedTilt) - rider.p0.y * Math.sin(crashedTilt);
    assert.ok(Math.abs(rider.fallMotion.x - x) < 1e-9, 'riders start their fall at their actual position');
  }
  stepSec(world, 0.3);
  assert.ok(Math.abs(Math.sin(world.tilt - crashedTilt)) > 0.15, 'the coach keeps rotating after impact');
  assert.ok(!world.wreckSettled);
  stepSec(world, 2.2);
  assert.ok(world.wreckSettled && Math.abs(world.speed) < 18);
  assert.ok(world.people.every(rider => rider.fallMotion.landed && rider.fallMotion.alpha === 1));
  const events = world.drainEvents();
  assert.ok(events.some(event => event.type === 'wreckImpact' && event.onRail));
  assert.ok(!events.some(event => event.type === 'arrived' || event.type === 'crash'));
});

test('Tower warnings follow joint strain and high pitch alone never spends a release countdown', () => {
  const world = boardTower(4, staircaseTrack);
  assert.ok(world.depart());
  world.step(DT);
  const top = world.people.at(-1);
  const joint = top.grips.find(grip => grip.kind === 'shoulder');
  assert.ok(joint);
  world.tilt = 0;
  joint.strain = 1.2;
  assert.equal(world.tipWarning.riderId, top.id);
  assert.ok(world.tipWarning.progress > 0);
  for (const side of [-1, 1]) {
    world.tilt = side * 0.45;
    for (let tick = 0; tick < 180; tick++) {
      joint.strain = 0.4;
      world.finishPhysics(DT, false);
    }
    assert.ok(top.grips.includes(joint));
    assert.equal(world.tipWarning, null);
    assert.ok(!world.events.some(event => event.type === 'tipSpill'));
  }
});

test('Only the first runner from a shoulder stack can leave for that skywalk', () => {
  const world = new World('s13', 39);
  world.launchAt(-100, TRAIN.roofY - 12);
  stepSec(world, 0.3);
  const base = world.people[0];
  world.launchAt(base.p1.x, base.p1.y - 48);
  stepSec(world, 0.3);
  const tip = world.people[1];
  assert.equal(world.passengerLayer(tip), 2);
  const [first, second] = world.level.tunnels.filter(bridge => bridge.walkableDeck);
  assert.ok(world.depart());
  assert.ok(world.beginSkywalk(tip, first.x));
  assert.ok(!world.beginSkywalk(base, first.x));
  assert.ok(world.beginSkywalk(base, second.x));
});

test('Riders can skim a black bridge while ducked and land on top of a yellow deck', () => {
  const route = LEVELS[12];
  const world = new World({ ...route, tunnels: route.tunnels.map(bridge => ({ ...bridge, sideDeck: false })) }, 4);
  world.launchAt(0, world.vehicle.roofY - 12);
  stepSec(world, 0.3);
  assert.ok(world.depart());
  const rider = world.people[0];
  const setPose = (foot, head) => {
    Object.assign(rider.p0, { x: 0, ox: 0, y: foot, oy: foot });
    Object.assign(rider.p1, { x: 0, ox: 0, y: head, oy: head });
  };

  const skywalk = world.level.tunnels.find(bridge => bridge.walkableDeck);
  world.trainX = skywalk.x + skywalk.len / 2;
  const top = skywalk.clearY - skywalk.depth + world.trackY(skywalk.x) - world.trainBaseY();
  setPose(top - 13, top - 31);
  rider.p0.y += 6;
  world.solveSurfaces(1, 0);
  assert.equal(rider.p0.y, top - rider.spec.r0);
  assert.ok(rider.grips.length && !rider.screamed);

  skywalk.sideDeck = true;
  setPose(skywalk.clearY - 2, skywalk.clearY - 22);
  world.solveSurfaces(1, 0);
  assert.equal(rider.p0.y, skywalk.clearY - 2);
  assert.ok(rider.grips.length && !rider.screamed);

  const low = world.level.tunnels.find(bridge => !bridge.walkableDeck);
  world.trainX = low.x + low.len / 2;
  const beam = world.tunnelClearY(low) + world.trackY(low.x) - world.trainBaseY();
  setPose(beam + 19, beam - 3);
  rider.stanceBlend = 1;
  world.solveSurfaces(1, 0);
  assert.ok(rider.grips.length && !rider.screamed, 'Holding duck gives room for a shallow scrape');
  setPose(beam + 19, beam - 3);
  rider.stanceBlend = 0;
  world.solveSurfaces(1, 0);
  assert.equal(rider.grips.length, 0);
  assert.ok(rider.screamed);
});

test('Legacy highlight rewards stay in the wallet without paying again', async () => {
  let saved = { scoreVersion: 12, tickets: 175, endlessGold: 91, sceneStamps: ['cannonball'] };
  const storage = { get: () => saved, set: (_key, value) => { saved = structuredClone(value); } };
  const store = new ProgressStore(storage);
  const station = LEVELS[0];
  const result = await store.settleArrival(station, station.targets[3], 'SS', 5);
  assert.equal(result.earnedGold, result.recordGold);
  assert.equal(store.wallet(false), 175 + result.earnedGold);
  assert.equal(store.wallet(true), 91);
  const reloaded = new ProgressStore(storage);
  assert.equal(reloaded.wallet(false), 175 + result.earnedGold);
  assert.equal(reloaded.wallet(true), 91);
  assert.ok(!Object.hasOwn(reloaded.data, 'sceneStamps'));
});


test('Highlight titles use the actual survivors, moves and run outcome', () => {
  const world = new World('s14');
  const rider = (id, typeId, boardingLayer, more = {}) =>
    ({ id, typeId, boardingLayer, grips: [{ kind: 'anchor' }], ...more });
  const a = rider(1, 'vip', 6, { grips: [{ kind: 'shoulder', targetPart: 2, targetId: 3 }] });
  const b = rider(2, 'vip', 3);
  const acrobat = rider(3, 'acrobat', 5, { geckoMode: 'tie', grips: [{ kind: 'tie', targetId: 4 }, { kind: 'tie', targetId: 5 }] });
  const left = rider(4, 'thin', 4, { boardingColumn: -1, skywalks: new Set([10, 20]) });
  const right = rider(5, 'thin', 4, { boardingColumn: 1, savedWobble: true });
  const fatA = rider(6, 'fat', 1);
  const fatB = rider(7, 'fat', 1);
  const pyramid = rider(8, 'fat', 2, { grips: [{ triangle: true, targetId: 6 }, { triangle: true, targetId: 7 }] });
  world.people = [a, b, acrobat, left, right, fatA, fatB, pyramid, rider(9, 'fat', 1), rider(10, 'fat', 1)];
  world.departSumoCount = world.people.filter(p => p.typeId === 'fat').length;
  world.rivalSeconds.set('1:2', { a: 1, b: 2, seconds: .95 });
  world.hairlineCount = 3;
  world.finalCount = world.departCount = world.people.length;
  world.finalScore = world.level.targets[3];
  const before = world.finalScore;
  assert.deepEqual(runMomentsAtArrival(world), RUN_MOMENTS.map(stamp => stamp.id).filter(id => id !== 'fallen_king'));
  assert.equal(world.finalScore, before);
  a.fallen = fatA.fallen = true;
  world.kingLoss = true;
  world.fallenTotal = 2;
  assert.deepEqual(runMomentsAtArrival(world), ['steady_recovery', 'fallen_king', 'hairline_triple', 'double_skywalk']);
  world.finalScore = world.level.targets[1];
  assert.ok(!runMomentsAtArrival(world).includes('fallen_king'));
});

test('Shutter defers past a black bridge, freezes two frames and obeys cooldown and budget', () => {
  const cam = new SceneCamera();
  const step = (danger = false, reduceMotion = false) => cam.advance(1 / 60, danger, reduceMotion);
  const world = new World('s18');
  world.phase = 'running';
  const first = world.level.tunnels.find(bridge => !bridge.walkableDeck);
  world.trainX = first.x - world.vehicle.halfW - 196;
  assert.equal(world.blackBridgeDanger(), false);
  world.trainX += 2;
  assert.equal(world.blackBridgeDanger(), true);
  cam.request({ id: 'bridge', priority: 2 });
  assert.deepEqual(step(world.blackBridgeDanger()), { scale: 1 });
  assert.equal(cam.shots, 0);
  assert.equal(step().scale, 0);
  assert.equal(step().scale, 0);
  assert.equal(step().scale, .28);
  assert.equal(step(true).scale, 1);
  assert.equal(cam.active, null);
  cam.request({ id: 'nearby', priority: 2 });
  assert.equal(step().animated, undefined);
  assert.equal(cam.shots, 1);
  cam.advance(3.5, false);
  cam.request({ id: 'stamp', priority: 4, first: true });
  assert.deepEqual([step().scale, step().scale, step().scale, step().scale], [0, 0, .28, .28]);
  assert.equal(cam.shots, 2);
  cam.advance(4, false);
  cam.request({ id: 'third', priority: 4, arrival: true });
  const silent = step();
  assert.equal(silent.shot.id, 'third');
  assert.equal(silent.scale, 1);
  assert.equal(cam.shots, 2);
  cam.reset();
  cam.request({ id: 'reduced', priority: 4 });
  assert.equal(step(false, true).scale, 1);
  assert.equal(cam.shots, 0);
});

test('v6.3 loose crown and portrait paint render without altering physics', () => {
  const stage = new StageRenderer();
  const world = new World('s10');
  const king = { id: 42, typeId: 'vip', spec: { r1: 12.5 }, p1: { x: 35, y: -205 } };
  stage.releaseCrown(king, world);
  assert.equal(stage.crownDrops[0].x, world.trainX + 35);
  const ctx = mockCtx();
  for (const card of SQUAD_CARD_LIST) drawPortrait(ctx, card.typeId, 1, 1, 1, '#123456');
  stage.drawLooseCrowns(ctx, world);
  stage.updateFx(.86, world);
  assert.equal(stage.crownDrops.length, 0);
  assert.equal(king.p1.y, -205);
});
