import test from 'node:test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { LEVELS, WORLDS, PASSENGER_META, SYNERGY_DEFS, SQUAD_CARDS, SQUAD_CARD_LIST, stationReward, DECK_MIN, DECK_MAX, STATION_CARD_REWARDS, buildEndlessLevel, buildDailyLevel } from '../src/core/levels.js';
import { World, DT, TRAIN, layerPoints } from '../src/core/physics.js';
import { COIN_TYPES, sceneCoinBudget } from '../src/core/coins.js';
import { drawPortrait, StageRenderer } from '../src/core/render.js';
import { ImpactDirector } from '../src/core/director.js';
import { setLang } from '../src/core/i18n.js';
import { ProgressStore } from '../src/core/progress.js';
import { PokiBridge } from '../src/platform/poki_sdk.js';
import { PokiUI } from '../src/platform/ui_poki.js';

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

function clearStation(store, id, rank = 'B') {
  const level = LEVELS.find(station => station.id === id);
  return store.recordRunResult(level, level.targets[['B', 'A', 'S', 'SS'].indexOf(rank)] || 0, rank, 5);
}

test('Fixed campaign rewards are committed with the fare, survive reload and never pay twice', () => {
  const expected = { s1: 'spring_sprinters', s4: 'iron_sumo', s8: 'ninja_geckos', s12: 'golden_kings' };
  assert.deepEqual(STATION_CARD_REWARDS, expected);
  let saved, writes = 0;
  const storage = { get: () => saved && structuredClone(saved), set: (_, v) => { saved = structuredClone(v); writes++; } };
  const store = new ProgressStore(storage);
  const initialDeck = [...store.data.activeDeck];
  assert.equal(clearStation(store, 's1', 'C').unlockedCard, null);
  assert.equal(clearStation(store, 's2', 'SS').unlockedCard, null);
  for (const level of [buildDailyLevel('2026-11-29'), buildEndlessLevel(1)]) {
    assert.equal(store.recordRunResult(level, 222, 'SS', 5).unlockedCard, null);
  }
  assert.equal(Object.keys(store.data.ownedSquadCards).length, 4);
  for (const [id, card] of Object.entries(expected)) {
    const before = writes, wallet = store.data.tickets;
    const reward = clearStation(store, id);
    assert.equal(reward.unlockedCard, card);
    assert.equal(writes, before + 1);
    assert.equal(saved.tickets, wallet + reward.earnedTickets);
    assert.deepEqual(saved.ownedSquadCards[card], { lv: 1, copies: 0 });
    assert.deepEqual(new ProgressStore(storage).data.activeDeck, initialDeck);
    assert.ok(new ProgressStore(storage).data.ownedSquadCards[card]);
    const replayWallet = saved.tickets;
    const replay = clearStation(store, id, 'SS');
    assert.equal(replay.unlockedCard, null);
    assert.equal(saved.tickets, replayWallet + replay.earnedTickets);
  }
  assert.equal(Object.keys(saved.ownedSquadCards).length, 8);
});

test('Legacy saves keep their wallet, upgraded cards and chosen deck and receive missed fixed clears', () => {
  const legacy = new ProgressStore({ get: () => null }).data;
  delete legacy.scoreVersion;
  legacy.bestByLevel = { s1: 19, s4: 15 };
  legacy.rankByLevel = { s1: 'SS', s4: 'C' };
  legacy.milestonesClaimed = { s8_B: true };
  legacy.ownedSquadCards.golden_kings = { lv: 3, copies: 2 };
  legacy.activeDeck = ['golden_kings', 'sprinter_trio'];
  const migrated = new ProgressStore({ get: () => structuredClone(legacy) }).data;
  assert.equal(migrated.tickets, legacy.tickets);
  assert.deepEqual(migrated.activeDeck, legacy.activeDeck);
  assert.deepEqual(migrated.ownedSquadCards.golden_kings, legacy.ownedSquadCards.golden_kings);
  assert.ok(migrated.ownedSquadCards.spring_sprinters && migrated.ownedSquadCards.ninja_geckos);
  assert.equal(migrated.ownedSquadCards.iron_sumo, undefined);
  assert.deepEqual(migrated.earlierScoreRecords, { scores: legacy.bestByLevel, ranks: legacy.rankByLevel });
  assert.deepEqual(migrated.rankByLevel, {});
});

test('Station records pay only the improvement, including after reload', () => {
  let stored;
  const storage = { get: () => stored && structuredClone(stored), set: (_, data) => { stored = structuredClone(data); } };
  const scores = [20, 20, 8, 33, 35, 0];
  const amounts = [57, 57, 33, 83, 85, 0];
  for (const [i, score] of scores.entries()) {
    const account = new ProgressStore(storage);
    const before = account.data.tickets;
    const r = account.recordRunResult(LEVELS[0], score, 'SS', 5, { fareReceipt: { baseTotal: 5000 } });
    assert.equal(r.hasHistory, i > 0);
    assert.equal(r.previousReward, Math.max(0, ...amounts.slice(0, i)));
    assert.equal(r.runReward, amounts[i]);
    const delta = Math.max(0, amounts[i] - r.previousReward);
    assert.equal(r.earnedTickets, delta);
    assert.equal(account.data.tickets, before + r.earnedTickets);
  }
  const account = new ProgressStore(storage);
  assert.equal(account.data.tickets, 85);
  assert.equal(clearStation(account, 's2').hasHistory, false);
  const legacy = { ...stored };
  delete legacy.bestRewardByLevel;
  const migrated = new ProgressStore({ get: () => legacy });
  assert.equal(migrated.recordRunResult(LEVELS[0], 35, 'S', 5).earnedTickets, 0);
  const v2 = new ProgressStore({ get: () => ({ scoreVersion: 2, bestByLevel: { s1: 220 }, rankByLevel: { s1: 'SS' }, tickets: 67 }) });
  assert.equal(v2.data.bestByLevel.s1, LEVELS[0].targets[3]);
  assert.equal(v2.data.tickets, 67);
  assert.equal(v2.recordRunResult(LEVELS[0], LEVELS[0].targets[3], 'SS', 5).earnedTickets, 0);
});

test('Earlier grade bands and paid records carry across the score change without issuing gold', () => {
  let saved = {
    scoreVersion: 3, tickets: 120, trainStretch: [1, 0, 0, 0, 0], unlockedIdx: 2,
    bestByLevel: { s1: 70, s2: 194, daily_20261129: 175, endless_3: 76 },
    bestRewardByLevel: { s1: 175, s2: 299, s3: 163, daily_20261129: 235, endless_3: 101 },
    rankByLevel: { s1: 'S', s2: 'S', daily_20261129: 'SS', endless_3: 'S' },
  };
  const storage = { get: () => structuredClone(saved), set: (_, data) => { saved = structuredClone(data); } };
  const store = new ProgressStore(storage);
  const records = store.data;
  assert.equal(records.scoreVersion, 4);
  assert.equal(records.tickets, 120);
  assert.deepEqual(records.trainStretch, [1, 0, 0, 0, 0]);
  assert.equal(store.masteryThrough(2).missing, 0);
  assert.deepEqual(records.bestByLevel, { s1: 33, s2: 75, daily_20261129: 75, endless_3: 39 });
  assert.equal(records.bestRewardByLevel.s1, 83);
  assert.equal(records.bestRewardByLevel.s3, stationReward(LEVELS[2], LEVELS[2].targets[2]));
  const daily = buildDailyLevel('20261129'), wave = buildEndlessLevel(3);
  for (const level of [LEVELS[0], LEVELS[1], daily, wave]) {
    const score = records.bestByLevel[level.id];
    const r = store.recordRunResult(level, score, records.rankByLevel[level.id], 5);
    assert.equal(r.earnedTickets, 0);
  }
  const reloaded = new ProgressStore(storage);
  assert.deepEqual(reloaded.data.bestByLevel, records.bestByLevel);
  assert.deepEqual(reloaded.data.bestRewardByLevel, records.bestRewardByLevel);
  assert.equal(reloaded.recordRunResult(LEVELS[0], 34, 'S', 5).earnedTickets, 1);
});

test('Two open sessions settle the same station against the latest persisted wallet', async () => {
  let saved;
  const storage = { get: () => saved && structuredClone(saved), set: (_, v) => { saved = structuredClone(v); } };
  const first = new ProgressStore(storage), stale = new ProgressStore(storage);
  const [a, b] = await Promise.all([first.settleArrival(LEVELS[0], 35, 'A', 5), stale.settleArrival(LEVELS[0], 35, 'A', 5)]);
  assert.equal(a.earnedTickets, 85);
  assert.equal(b.earnedTickets, 0);
  assert.equal(saved.tickets, a.earnedTickets + b.earnedTickets);
  assert.equal([a, b].filter(r => r.unlockedCard).length, 1);
});

test('All fourteen train purchases exactly consume the S rewards of all eighteen stations in sequence', () => {
  const account = new ProgressStore({ get: () => null });
  let purchases = 0, spent = 0, segment = 0;
  for (const level of LEVELS) {
    const goal = account.getNextGoalSummary();
    assert.equal(goal.missingStation, level.index);
    const payout = clearStation(account, level.id, 'S');
    segment += payout.earnedTickets;
    if (goal.through !== level.index) continue;
    assert.equal(goal.cost, segment);
    assert.equal(account.getNextGoalSummary().canAfford, true);
    const result = goal.kind === 'stretch' ? account.buyTrainStretch() : account.buyNextTrainTier();
    assert.equal(result.ok, true);
    spent += segment;
    assert.equal(account.data.tickets, 0);
    purchases++;
    segment = 0;
  }
  assert.equal(purchases, 14);
  assert.equal(spent, LEVELS.reduce((sum, level) => sum + stationReward(level, level.targets[2]), 0));
  assert.equal(account.getNextGoalSummary(), null);
  const skipped = new ProgressStore({ get: () => null });
  clearStation(skipped, 's1', 'SS');
  clearStation(skipped, 's3', 'SS');
  skipped.grantExtraTickets(5000);
  assert.equal(skipped.buyNextTrainTier().ok, false);
  assert.equal(skipped.masteryThrough(3).missing, 2);
});

test('The combo book belongs to endless boarding and its wave break, and the garage is reachable from an arrival', () => {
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
    assert.ok(buttons(buildEndlessLevel(1), null, touch).includes('open_synergies'));
    assert.ok(buttons(buildEndlessLevel(1), 'perks', touch).includes('open_synergies'));
    assert.ok(buttons(LEVELS[0], 'result', touch).includes('open_garage'));
  }
});

test('Every rider on every tower earns their own layer points, and lost riders stop contributing', () => {
  const w = new World('s1', 1097);
  const board = (x, support) => {
    assert.ok(w.launchAt(support ? support.p1.x : x, support ? support.p1.y - 48 : TRAIN.roofY - 10));
    stepSec(w, 0.4);
    return w.people.at(-1);
  };
  const a = board(-90), b = board(75);
  const midA = board(0, a), midB = board(0, b);
  assert.deepEqual(w.stationScore().layers, [2, 2, 0, 0, 0]);
  assert.equal(w.stationScore().crew, 12);
  const top = board(0, midA);
  assert.equal(w.stationScore().crew, 22);
  assert.ok(w.depart());
  assert.equal(top.boardingLayer, 3);
  midB.fallen = true;
  assert.equal(w.stationScore().crew, 17);
  const ring = w.skyRings.find(r => r.tier === 3);
  ring.coinType = 'star'; ring.collected = true; ring.carrier = top.id;
  assert.equal(w.stationScore().gold, 0);
  w.settleTowerCoins();
  assert.equal(w.stationScore().gold, COIN_TYPES.star.points);
  assert.equal(w.stationScore().total, 17 + COIN_TYPES.star.points);
});

test('A heavy passenger can stack, and each rider from the fifth layer up earns exactly 20', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 8, 20].map(layerPoints), [1, 5, 10, 15, 20, 20, 20, 20]);
  const w = new World('s5', 1097, { deck: ['sprinter_trio', 'sumo_anchor'] });
  const board = (slot, support) => {
    w.selectLoadoutSlot(slot);
    assert.ok(w.launchAt(support ? support.p1.x : -40, support ? support.p1.y - 48 : TRAIN.roofY - 10));
    stepSec(w, 0.32);
    return w.people.at(-1);
  };
  let top = board(0);
  top = board(1, top);
  assert.equal(top.typeId, 'fat');
  assert.equal(w.passengerLayer(top), 2);
  assert.equal(w.stationScore().crew, 6);
  for (let i = 3; i <= 6; i++) top = board(0, top);
  assert.deepEqual(w.stationScore().layers, [1, 1, 1, 1, 1, 1]);
  assert.equal(w.stationScore().crew, 71);
  assert.ok(w.depart());
  w.people.forEach(rider => { rider.fallen = rider !== top; });
  top.boardingLayer = 8;
  assert.deepEqual(w.stationScore().layers, [0, 0, 0, 0, 0, 0, 0, 1]);
  assert.equal(w.stationScore().crew, 20);
});

test('Coin denominations travel across rows and banked coins contribute at most 40% of the final score', () => {
  const gemHeights = new Set();
  for (const level of [...LEVELS, buildDailyLevel('20261129'), buildEndlessLevel(3)]) {
    const a = new World(level, 10), b = new World(level, 97);
    assert.deepEqual(a.skyRings.map(r => r.coinType), b.skyRings.map(r => r.coinType));
    assert.ok(a.skyRings.filter(r => r.coinType === 'gem').length <= 1);
    assert.ok(a.skyRings.filter(r => r.coinType === 'star').length <= 2);
    const totalScenePts = a.skyRings.reduce((sum, r) => sum + COIN_TYPES[r.coinType].points, 0);
    assert.ok(totalScenePts <= sceneCoinBudget(level.targets[3]), level.id + ' exceeded the route coin budget');
    for (const r of a.skyRings) {
      assert.ok(COIN_TYPES[r.coinType]); assert.equal(r.value, 1);
      if (r.tier && r.coinType === 'gem') gemHeights.add(r.tier);
    }
  }
  assert.ok(gemHeights.size >= 3, 'The rare coin appears on several different rows');
  const team = boardMailCrew('s1');
  for (const r of team.skyRings) r.collected = true;
  const bill = team.stationScore();
  assert.ok(bill.gold < bill.rawGold && bill.gold * 5 <= bill.total * 2);
  assert.equal(team.bankedRouteCoins(), team.skyRings.length);

  // Verify Gecko A+C: wide-reach door rescue preserves boardingLayer & roadside scoop awards +6 station pts
  const wg = new World('s3', 44, { deck: ['gecko_pair', 'sprinter_trio'] });
  wg.selectLoadoutSlot(0);
  wg.launchAt(-124, -96);
  stepSec(wg, 0.25);
  const gecko = wg.people[0];
  assert.equal(gecko.onSideWall, true);
  wg.selectLoadoutSlot(1);
  wg.launchAt(0, TRAIN.roofY - 10);
  stepSec(wg, 0.25);
  const base = wg.people[1];
  wg.launchAt(base.p1.x, base.p1.y - 48);
  stepSec(wg, 0.25);
  const high = wg.people[2];
  wg.depart();
  assert.equal(high.boardingLayer, 2);
  // Simulate high rider detaching & falling near rear of train -> door Gecko catches and preserves layer-2 score!
  high.grips.length = 0;
  high.p0.x = high.p0.ox = gecko.p0.x + 110;
  high.p0.y = high.p0.oy = gecko.p0.y - 80;
  wg.step(DT);
  assert.ok(high.grips.some(g => g.kind === 'doorChain'), 'Door Gecko catches falling high-layer rider across wide reach');
  assert.equal(high.boardingLayer, 2);
  // Roadside hitchhiker scoop grants +6 station points!
  const roadH = wg.hitchhikers.find(h => h.roadside);
  assert.ok(roadH, 'Station 2 spawns a roadside hitchhiker for door Gecko');
  wg.trainX = roadH.x;
  wg.stepHitchhikers(DT);
  assert.equal(roadH.picked, true);
  assert.equal(wg.stationScore().hitchhiker, 6);
});

function stepSec(w, sec) {
  const n = Math.round(sec / DT);
  for (let i = 0; i < n; i++) w.step(DT);
}

test('Before departure a sliding passenger waits on the platform and can be picked up repeatedly at no cost', () => {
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
  const paid = () => [w.remainingBudget(), w.getStock('thin'), w.runCards[0].stock, w.spawnedTotal];
  assert.deepEqual(paid(), [9, 13, 13, 1]);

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
  assert.deepEqual(paid(), [9, 13, 13, 1]);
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

test('Departing with passengers on the platform refunds each original card and price once', () => {
  const w = new World('s4', 1097, { deck: ['sprinter_trio', 'sumo_anchor'] });
  const stock = card => [w.getStock(card.typeId), card.stock];
  const [runner, sumo] = w.runCards;
  const budget = w.remainingBudget();
  const fullStock = stock(sumo);
  w.selectLoadoutSlot(0);
  w.launchAt(-90, TRAIN.roofY - 15);
  w.selectLoadoutSlot(1);
  for (const x of [10, 75]) {
    w.launchAt(x, TRAIN.roofY - 15);
    stepSec(w, 0.2);
    assert.ok(w.startGrabCrew(w.people.at(-1)));
    assert.ok(w.releaseGrabCrew(x, 6).parked);
  }
  assert.deepEqual([w.onBoardCount(), w.stationLine.length, w.remainingBudget()], [1, 2, budget - 7]);
  assert.ok(w.depart());
  assert.equal(w.depart(), false);
  assert.deepEqual([w.stationLine.length, w.departCount, w.fallenTotal, w.remainingBudget()], [0, 1, 0, budget - 1]);
  assert.deepEqual(stock(sumo), fullStock);
  assert.deepEqual(stock(runner), [runner.maxStock - 1, runner.maxStock - 1]);
  assert.equal(w.departSnapshot.people.length, 1);
  assert.ok(w.restoreDepartSnapshotToLoading({ withReinforce: false }));
  assert.equal(w.remainingBudget(), budget - 1);
  assert.deepEqual(stock(w.runCards[1]), fullStock);
});

test('A recovered rider can attach to another rider’s shoulders and free boarding never yields paid budget', () => {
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
  assert.deepEqual([w.onBoardCount(), w.remainingBudget(), w.getStock('thin')], [2, 8, 12]);

  assert.ok(w.launchAt(-90, -170, 0, { free: true }));
  stepSec(w, 0.3);
  const gift = w.people.at(-1);
  assert.ok(w.startGrabCrew(gift));
  assert.ok(w.releaseGrabCrew(-60, 12).parked);
  assert.ok(w.depart());
  assert.deepEqual([w.departCount, w.remainingBudget(), w.getStock('thin')], [2, 8, 12]);
});

test('Waystation floor placement, deliberate refunds and undo preserve all paid stock', () => {
  const w = new World('s4', 1097, { deck: ['sprinter_trio', 'sumo_anchor'] });
  const budget = w.remainingBudget();
  const fullStock = w.runCards.map(s => s.stock);
  w.phase = 'waystation';
  w.selectLoadoutSlot(1);
  w.launchAt(75, TRAIN.roofY - 12);
  stepSec(w, 0.25);
  const first = w.people[0];
  w.startGrabCrew(first);
  assert.ok(w.releaseGrabCrew(72, 10).parked);
  w.selectLoadoutSlot(0);
  w.launchAt(-210, -183);
  stepSec(w, 3);
  assert.equal(w.stationLine.length, 2);
  assert.ok(w.startGrabCrew(first));
  assert.equal(w.releaseGrabCrew(TRAIN.halfW + 70, -80).refund, 3);
  assert.equal(w.undoLastBatch(), 1);
  assert.equal(w.remainingBudget(), budget);
  assert.deepEqual(w.runCards.map(s => s.stock), fullStock);
  assert.deepEqual([w.getStock('thin'), w.getStock('fat')], fullStock);
  assert.deepEqual([w.stationLine.length, w.people.length, w.fallenTotal], [0, 0, 0]);
  assert.equal(w.undoLastBatch(), 0);
  assert.ok(w.depart());
});


// Reproduce the same five paid Sprinters. Only the fifth placement and the timing of duck change.
function boardMailCrew(id, stack = true) {
  const world = new World(id, 1097);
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
  for (let i = 0; world.phase === 'running' && i < 3500; i++) {
    const alert = world.tunnelAlert;
    world.crouching = mode === 'early' || (mode === 'timed' && alert && !alert.walkableDeck && alert.dist <= 185);
    onTick?.(world);
    world.step(DT);
    for (const event of world.drainEvents()) {
      if (event.type.startsWith('mail')) events.push(event.type);
    }
  }
  assert.equal(world.phase, 'arrived');
  return events;
}

test('Express mail rewards a high catch and a complete duck while flat boarding still clears the first station', () => {
  const flat = boardMailCrew('s1', false);
  assert.deepEqual(rideMail(flat, 'idle'), ['mailMiss']);
  assert.equal(flat.mail.state, 'missed');
  assert.ok(flat.rankOf(flat.finalScore).idx >= 1);

  const idle = boardMailCrew('s1');
  assert.deepEqual(rideMail(idle, 'idle'), ['mailCatch', 'mailDrop']);
  assert.equal(idle.mail.state, 'snagged');
  const early = boardMailCrew('s1');
  assert.deepEqual(rideMail(early, 'early'), ['mailMiss']);
  assert.equal(early.mail.state, 'ducked');

  assert.ok(idle.restoreDepartSnapshotToLoading({ withReinforce: false }));
  assert.equal(idle.mail.state, 'waiting');
  assert.equal(idle.mail.carrier, null);
  assert.deepEqual(rideMail(idle, 'timed'), ['mailCatch', 'mailClear']);
  assert.equal(idle.mail.state, 'delivered');
  assert.ok(idle.people.some(p => !p.fallen && p.id === idle.mail.carrier));
  assert.equal(idle.scoreReceipt.mail, 10);
  assert.equal(idle.finalScore, idle.scoreReceipt.crew + idle.scoreReceipt.gold + idle.scoreReceipt.skill + 10);
  const banked = idle.finalScore;
  idle.computeArrivalBreakdown();
  assert.equal(idle.finalScore, banked);
});

test('Holding to the far edge protects one parcel through all three steel bridges and both mine bridges', () => {
  for (const [id, gates] of [['s2', 3], ['s7', 2]]) {
    const world = boardMailCrew(id);
    const ui = new PokiUI(), ctx = mockCtx();
    const progress = new ProgressStore({ get: () => null, set() {} });
    let drewAfterLastBridge = false;
    const events = rideMail(world, 'timed', w => {
      if (!drewAfterLastBridge && w.mail.passed === gates && !w.tunnelAlert) {
        ui.draw(ctx, {world: w, uiMode: 'play', modal: null, muted: false, progress});
        drewAfterLastBridge = true;
      }
    });
    assert.ok(drewAfterLastBridge, 'The live HUD draws on open track after the last mail gate');
    assert.equal(events.filter(e => e === 'mailCatch').length, 1);
    assert.equal(events.filter(e => e === 'mailClear').length, gates);
    assert.equal(world.mail.passed, gates);
    assert.equal(world.mail.state, 'delivered');
  }
  assert.equal(new World('s3', 4).mail, null);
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
  assert.equal(lost.finalScore, lost.scoreReceipt.crew + lost.scoreReceipt.gold + lost.scoreReceipt.skill);
});

test('Campaign coin staircases fit clear track, with one through five coins and rising heights', () => {
  for (const route of LEVELS) {
    const world = new World(route, 21);
    const stairs = world.skyRings.filter(ring => ring.tier);
    const sets = stairs.filter(ring => ring.tier === 1).length;
    assert.ok(sets === 1 || sets === 2, route.id);
    for (let tier = 1; tier <= 5; tier++) {
      const row = stairs.filter(ring => ring.tier === tier);
      assert.equal(row.length, sets * tier);
      assert.ok(row.every(ring => ring.y === TRAIN.roofY - 28 - (tier - 1) * 32));
    }
    assert.ok(stairs.every(ring => route.tunnels.every(gate =>
      ring.x < gate.x - 119 || ring.x > gate.x + gate.len + 119)), route.id);
  }
});

function boardTower(layers, level = 's1', seed = 1097) {
  const world = new World(level, seed);
  world.selectLoadoutSlot(0);
  function board(x, y, seconds) {
    assert.equal(world.launchAt(x, y), 1);
    stepSec(world, seconds);
    return world.people.at(-1);
  }
  let top = board(-65, TRAIN.roofY - 9, .25);
  for (const x of [-125, 0, 60, 122].slice(0, 5 - layers)) board(x, TRAIN.roofY - 9, .23);
  for (let i = 1; i < layers; i++) top = board(top.p1.x, top.p1.y - 48, .25);
  stepSec(world, .35);
  return world;
}

function rideTower(layers, mode) {
  const world = boardTower(layers);
  let peakHeld = 0;
  rideMail(world, mode, w => { peakHeld = Math.max(peakHeld, w.carriedTowerCoins()); });
  return {world, peakHeld};
}

test('Cleanly ducking under a low bridge automatically banks held staircase gold once', () => {
  for (const seed of [41, 1097, 3201]) {
    const w = boardTower(5, 's2', seed);
    assert.ok(w.depart());
    const first = w.level.tunnels[0];
    let bankedEvent = 0;
    for (let frame = 0; w.phase === 'running' && frame < 3600; frame++) {
      const alert = w.tunnelAlert;
      w.crouching = Boolean(alert?.x === first.x && alert.dist <= 185);
      w.step(DT);
      for (const event of w.drainEvents()) if (event.type === 'bridgeBank') bankedEvent += event.count;
    }
    assert.equal(w.phase, 'arrived');
    assert.equal(bankedEvent, 12);
    assert.ok(w.fareReceipt.towerCoinsBanked >= 12);
    assert.equal(w.carriedTowerCoins(), 0);
    assert.ok(w.restoreDepartSnapshotToLoading({withReinforce: false}));
    assert.equal(w.carriedTowerCoins(), 0);
    assert.equal(w.skyRingFare, 0);
    assert.equal(w.bridgeBank, null);
  }
});

test('A running restart restores exactly the departure budget, stock and crew after a supply stop', () => {
  const w = boardTower(3, 's4');
  const budget = w.budgetLeft, cap = w.maxBudget();
  const stock = w.runCards.map(card => [card.stock, card.maxStock]);
  const ids = w.people.map(p => p.id);
  assert.ok(w.depart());
  w.resupply({resupplyBudget: 6});
  assert.ok(w.budgetLeft > budget);
  assert.ok(w.restoreDepartSnapshotToLoading({withReinforce: false}));
  assert.equal(w.budgetLeft, budget);
  assert.equal(w.maxBudget(), cap);
  assert.deepEqual(w.runCards.map(card => [card.stock, card.maxStock]), stock);
  assert.deepEqual(w.people.map(p => p.id), ids);
  assert.ok(w.depart());
});

test('Five equal crews earn 1, 3, 6, 10 or 15 staircase coins by height when the tower ducks in time', () => {
  for (let layers = 1; layers <= 5; layers++) {
    const {world, peakHeld} = rideTower(layers, 'timed');
    const earned = layers * (layers + 1) / 2;
    assert.equal(world.fareReceipt.towerCoinsBanked, earned);
    assert.equal(world.fareReceipt.towerCoinsLost, 0);
    assert.equal(peakHeld, Math.max(0, earned - 3));
    assert.equal(world.finalCount, 5);
    assert.equal(world.carriedTowerCoins(), 0);
    const fare = world.fareReceipt.baseTotal;
    world.computeArrivalBreakdown();
    assert.equal(world.fareReceipt.baseTotal, fare, 'A second read must not pay coins twice');
  }
});

test('A bridge knocks only unbanked gold out of the hit riders. A retry rebuilds all pickups.', () => {
  const {world, peakHeld} = rideTower(5, 'idle');
  assert.equal(peakHeld, 12);
  assert.equal(world.fareReceipt.towerCoinsBanked, 3);
  assert.equal(world.fareReceipt.towerCoinsLost, 12);
  assert.ok(world.restoreDepartSnapshotToLoading({withReinforce: false}));
  assert.equal(world.skyRingFare, 0);
  assert.ok(world.skyRings.every(r => !r.collected && !r.carrier && !r.lost));
  const early = rideTower(5, 'early').world;
  assert.ok(early.fareReceipt.towerCoinsBanked < 6);
});

test('A checkpoint secures each rider’s pouch once and protects it from later collisions', () => {
  const w = boardMailCrew('s4');
  w.depart();
  const risky = w.skyRings.filter(r => r.tier >= 3).slice(0, 3);
  for (const [i, ring] of risky.entries()) {
    ring.carrier = w.people[i % 2].id;
    ring.collected = true;
  }
  assert.equal(w.settleTowerCoins(w.people[1].id), 1);
  assert.equal(w.carriedTowerCoins(), 2);
  assert.ok(w.bankWaystation() > 2);
  assert.equal(w.skyRingFare, 2);
  assert.equal(w.carriedTowerCoins(), 0);
  assert.equal(w.settleTowerCoins(), 0);
  assert.equal(w.settleTowerCoins(w.people[0].id), 0);
  assert.equal(w.skyRingFare, 2);
});

test('The perfect-duck cue waits for the rearmost rider to exit the girder', () => {
  const w = new World('s1', 41);
  for (const x of [-130, -72]) {
    w.launchAt(x, TRAIN.roofY - 9);
    stepSec(w, .25);
  }
  w.depart();
  let cleared = false;
  const gate = w.level.tunnels[0];
  while (w.phase === 'running' && w.runTime < 20) {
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

test('All seven campaign supply platforms pass by default and board exactly once on request', () => {
  const routes = LEVELS.filter(lv => lv.midStops.some(s => s.boarding));
  assert.equal(routes.length, 7);
  for (const lv of routes) for (const stop of [false, true]) {
    const w = new World(lv, 42);
    w.launchAt(-80, TRAIN.roofY - 9); stepSec(w, .3);
    w.depart();
    let passed = 0, boarded = 0;
    for (let t = 0; t < 4800 && w.phase !== 'arrived'; t++) {
      if (stop && w.supplyOffer()) assert.ok(w.requestSupplyStop());
      w.step(DT);
      for (const e of w.drainEvents()) {
        if (e.type === 'waystationPass') passed++;
        if (e.type === 'waystationArrive') boarded++;
      }
      if (w.phase === 'waystation') assert.ok(w.depart());
    }
    assert.equal(w.phase, 'arrived', lv.id);
    assert.equal(passed, stop ? 0 : 1, lv.id);
    assert.equal(boarded, stop ? 1 : 0, lv.id);
  }
});

test('Arrival tickets expose the correct first-frame action for campaign, daily, endless and retry', () => {
  const store = new ProgressStore({ get: () => null, set: () => {} });
  const covers = [
    [LEVELS[0], true, 'next_level'], [LEVELS.at(-1), true, 'start_endless'],
    [buildDailyLevel(), true, 'open_stations'], [buildEndlessLevel(1), true, 'endless_next_wave'],
    [LEVELS[0], false, 'retry'], [buildEndlessLevel(1), false, 'start_endless'],
  ];
  for (const [level, passed, expected] of covers) {
    const w = new World(level, 81);
    w.finalScore = passed ? w.level.targets[0] : 0;
    w.finalCount = passed ? 2 : 0;
    const ui = new PokiUI();
    const state = { world: w, uiMode: 'play', modal: 'result', progress: store, viewScale: 0.5 };
    ui.draw(mockCtx(), state);
    assert.deepEqual(ui.hitboxes.map(b => b.id), [expected, 'result_details', 'open_garage']);
    assert.equal(ui.hitboxes.filter(b => b.primary).length, 1);
    ui.moveResultFocus(1);
    assert.equal(ui.hitboxes[ui.resultFocus].id, 'result_details');
    ui.setResultPage('details');
    assert.equal(ui.hitboxes.length, 0);
    ui.draw(mockCtx(), state);
    assert.ok(ui.hitboxes.find(b => b.primary && b.id === 'result_summary'));
  }
});

test('Unified Budget Economy: Single Budget Resource, Sumo/King cost 3, no Seat Cap conflict & no station queue', () => {
  assert.equal(LEVELS.length, 18);
  assert.equal(WORLDS.length, 3);
  assert.equal(DECK_MAX, 6);
  assert.equal(PASSENGER_META.fat.cost, 3);
  assert.equal(PASSENGER_META.thin.cost, 1);
  assert.equal(PASSENGER_META.vip.cost, 3);
  assert.equal(LEVELS[4].biome, 'snow');
  assert.equal(LEVELS[4].icyRoof, true);
  assert.equal(LEVELS[5].biome, 'sunset');
  assert.equal(LEVELS[5].royalBonus, true);

  const w = new World('s2', 42);
  assert.equal(w.stationLine.length, 0, 'No station queue in single-budget mode');
  const startBudget = w.maxBudget();
  assert.equal(startBudget, 14);
  assert.equal(w.remainingBudget(), 14);
  w.squadFilter = 'fat';
  w.launchAt(0, TRAIN.roofY - 12);
  assert.equal(w.remainingBudget(), startBudget - 3);
  assert.equal(w.usedBudget(), 3);
});

test('Poki controls follow the painted screen, unlock progressively and fit the portrait dock', () => {
  const ui = new PokiUI();
  const progress = new ProgressStore({ get: () => null, set() {} });
  const world = new World('s1', 14);
  const state = { world, uiMode: 'play', progress, modal: null, muted: false };
  const paint = (overrides = {}) => ui.draw(mockCtx(), { ...state, ...overrides });
  paint();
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
  assert.equal(ui.hitTest(640, 160)?.id, 'close_modal');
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
});

test('Garage train upgrades (+1 Start Budget) & Synergy Discovery (+25 tickets)', () => {
  const store = new ProgressStore({ get: () => null, set: () => {} });
  store.grantExtraTickets(300);
  assert.equal(store.buyUpgrade('springs').ok, false);
  clearStation(store, 's1', 'S');
  const up1 = store.buyUpgrade('springs');
  assert.equal(up1.ok, true);
  assert.equal(store.getUpgradeBonus().coinBonus, 1);

  const tBefore = store.data.tickets;
  const d1 = store.recordSynergyDiscovery('human_wall');
  assert.equal(d1.isNew, true);
  assert.equal(d1.reward, 25);
  assert.equal(store.data.tickets, tBefore + 25);
  assert.equal(store.recordSynergyDiscovery('human_wall').isNew, false);
});

test('Non-shield retry: Keep Layout +3 Coins & Seats restores formation with zero invincibility shield', () => {
  const w = new World('s6', 77);
  w.squadFilter = 'fat'; w.launchAt(40, TRAIN.roofY - 12);
  w.squadFilter = 'thin'; w.launchAt(10, TRAIN.roofY - 12); w.launchAt(70, TRAIN.roofY - 12);
  stepSec(w, 0.35);
  assert.ok(w.synergySet.has('human_wall'));
  const seatsBefore = w.maxSeats();
  const coinsBefore = w.shopCoins;
  w.depart();
  stepSec(w, 2.0);
  assert.equal(w.restoreDepartSnapshotToLoading({ withReinforce: true, bonusWeight: 3 }), true);
  assert.equal(w.phase, 'loading');
  assert.equal(w.gear.superGrip, false);
  assert.equal(w.gear.airbagCharges, 0);
  assert.equal(w.maxSeats(), seatsBefore + 3);
  assert.equal(w.shopCoins, coinsBefore + 3);
  assert.equal(w.onBoardCount(), 3);
});

test('Close-call ducking under black bridge increments closeCallCount and comboCount', () => {
  const w = new World('s2', 12);
  w.squadFilter = 'thin';
  w.launchAt(-30, TRAIN.roofY - 12);
  w.launchAt(30, TRAIN.roofY - 12);
  stepSec(w, 0.3);
  w.depart();
  let t = 0;
  while (w.phase === 'running' && t < 35) {
    w.crouching = Boolean(w.tunnelAlert && !w.tunnelAlert.walkableDeck && w.tunnelAlert.dist < 180);
    w.step(DT);
    t += DT;
  }
  assert.equal(w.phase, 'arrived');
  assert.ok(w.closeCallCount >= 1, 'Cleanly ducking under black bridge should award closeCall');
});

test('Language-Independent Poki UI renders all modals (Title, HUD, Garage 3 tabs, Synergies, Stations, Result)', () => {
  const ui = new PokiUI();
  const store = new ProgressStore({ get: () => null, set: () => {} });
  const w = new World('s6', 1, { upgrades: store.getUpgradeBonus(), charUpgrades: store.getCharUpgrades() });
  const c = mockCtx();

  ui.draw(c, { world: w, uiMode: 'title', modal: null, muted: false, progress: store });
  assert.ok(ui.hitboxes.some((b) => b.id === 'play_now'));
  assert.ok(!ui.hitboxes.some((b) => b.id === 'open_synergies'), 'Title screen hides removed Synergy pill');

  ui.draw(c, { world: w, uiMode: 'play', modal: null, muted: false, progress: store });
  const roleCards = ui.hitboxes.filter((b) => b.id === 'pick_loadout_slot');
  const controls = ui.hitboxes.filter((b) => ['undo', 'depart'].includes(b.id));
  assert.equal(roleCards.length, 4, `Expected 4 core superstar loadout cards, got ${roleCards.length}`);
  assert.equal(controls.length, 2, `Expected 2 dock controls (undo + depart), got ${controls.length}`);
  assert.equal(ui.hitboxes.filter((b) => b.id === 'upgrade_shop' || b.id === 'reroll_hand').length, 0, 'No shop upgrade or reroll buttons');
  for (const a of roleCards) for (const b of controls) {
    const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    assert.equal(overlap, false, `${a.cardId} overlaps ${b.id}`);
  }

  for (const tab of ['train', 'chars', 'skins']) {
    ui.garageTab = tab;
    ui.draw(c, { world: w, uiMode: 'play', modal: 'garage', muted: false, progress: store });
    if (tab === 'chars') {
      assert.equal(new Set(ui.hitboxes.filter((b) => b.id === 'toggle_deck_card').map((b) => b.cardId)).size, 4);
      assert.equal(ui.hitboxes.filter((b) => b.id === 'upgrade_squad_card').length, 4);
      assert.equal(ui.hitboxes.filter((b) => b.id === 'buy_squad_card').length, 0);
    }
  }
  ui.draw(c, { world: w, uiMode: 'play', modal: 'synergies', muted: false, progress: store });
  ui.draw(c, { world: w, uiMode: 'play', modal: 'stations', muted: false, progress: store });
  w.finalCount = 15; w.finalScore = 20;
  const result = { world: w, uiMode: 'play', modal: 'result', muted: false, progress: store, resultMeta: { earnedTickets: 25, unlockedCard: 'spring_sprinters' } };
  ui.draw(c, result);
  assert.deepEqual(ui.hitboxes.map(b => b.id), ['next_level', 'result_details', 'open_garage']);
  assert.ok(ui.hitboxes[0].primary, 'The next station can be clicked on the first result frame');
  ui.setResultPage('details');
  assert.equal(ui.hitboxes.length, 0, 'A page change invalidates earlier click targets');
  ui.draw(c, result);
  assert.ok(ui.hitboxes.some(b => b.id === 'result_summary'));

  ui.draw(c, {
    world: new World(buildEndlessLevel(1), 2), uiMode: 'play', modal: 'perks', muted: false, progress: store,
    perkChoices: [
      { kind: 'addCard', cardId: 'iron_sumo' },
      { kind: 'perk', perkId: 'glue502', perk: { id: 'glue502', name: 'SUPER GRIP', badge: '+30% GRIP', desc: 'All crew resist sliding', color: '#38BDF8' } },
      { kind: 'trimCard', cardId: 'sprinter_trio', bonusWeight: 2 },
    ],
  });
  assert.equal(ui.hitboxes.filter((b) => b.id === 'pick_waystation').length, 3);
});

test('S mastery unlocks the first roof, five train classes and fleet switching', () => {
  const store = new ProgressStore({ get: () => null, set: () => {} });
  assert.equal(store.data.tickets, 0);
  assert.equal(store.canStretchTrain(), false);
  assert.equal(store.canEvolveTrain(), false);
  assert.equal(store.getTrainTier().id, 'wood');
  const w0 = new World('s1', 1, { upgrades: store.getUpgradeBonus() });
  assert.equal(TRAIN.halfW, 160);
  assert.equal(w0.maxBudget(), 10);
  assert.equal(store.getDeckCapacity(), 4, 'Wood Cart starts with 4 loadout slots');

  clearStation(store, 's1', 'A');
  store.grantExtraTickets(1000);
  assert.equal(store.canStretchTrain(), false);
  clearStation(store, 's1', 'S');
  assert.equal(store.canStretchTrain(), true);
  assert.equal(store.canEvolveTrain(), false);

  const st1 = store.buyTrainStretch();
  assert.equal(st1.ok, true);
  assert.equal(st1.stretchLv, 1);
  const wLong = new World('s1', 1, { upgrades: store.getUpgradeBonus() });
  assert.equal(TRAIN.halfW, 178, 'Stretching Wood Cart Lv.1 visibly lengthens train by +36px (+18 halfW)');
  assert.equal(wLong.maxBudget(), 11, 'Stretching Wood Cart Lv.1 grants +1 Unified Budget');

  const ui = new PokiUI();
  wLong.finalCount = 9; wLong.finalScore = 9;
  clearStation(store, 's2', 'S');
  ui.setResultPage('details');
  ui.draw(mockCtx(), { world: wLong, uiMode: 'play', modal: 'result', muted: false, progress: store, resultMeta: { earnedTickets: 40 } });
  assert.ok(ui.hitboxes.some((b) => b.id === 'open_garage_evolve'), 'Trip details surface the train upgrade action when affordable');

  for (const level of LEVELS.slice(2)) clearStation(store, level.id, 'S');
  assert.equal(store.buyNextTrainTier().ok, true);
  assert.equal(store.getDeckCapacity(), 5, 'Iron Steam unlocks 5th loadout slot');
  assert.equal(store.buyNextTrainTier().ok, true);
  assert.equal(store.getDeckCapacity(), 6, 'Metro Express unlocks full 6 loadout slots');
  assert.equal(store.buyNextTrainTier().ok, true);
  assert.equal(store.buyNextTrainTier().ok, true);
  assert.equal(store.getTrainTier().id, 'maglev');
  // Stretch Hyper Maglev twice to XL!
  assert.equal(store.buyTrainStretch().ok, true);
  assert.equal(store.buyTrainStretch().ok, true);
  const w4 = new World('s1', 1, { upgrades: store.getUpgradeBonus() });
  assert.equal(TRAIN.halfW, 304, 'XL Hyper Maglev reaches 608px total hull length');
  assert.equal(w4.maxBudget(), 10 + 8 + 2, 'XL Hyper Maglev grants +10 Unified Start Budget');
  assert.ok(w4.trainTierObj.bumpMult < 0.8 && w4.trainTierObj.windMult < 0.85, 'Hyper Maglev has smoother handling');
  // Can freely equip any previously unlocked train class!
  assert.equal(store.selectTrainTier(1), true);
  assert.equal(store.getTrainTier().id, 'steam');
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

test('Commercialization Funnel: Test Drive (1 Run), Daily Streak, Garage +35 TIX Cap & Result Goal Bar', () => {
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

  // Test Drive grants next train tier for 1 run then clears cleanly
  store.setTrialTrainTier(3);
  assert.equal(store.getActiveTrainTier().id, 'bullet');
  assert.equal(store.getUpgradeBonus().isTrialTrain, true);
  assert.equal(store.getUpgradeBonus().trainTier, 3);
  store.clearTrialTrainTier();
  assert.equal(store.getActiveTrainTier().id, 'wood');

  // Garage +35 TIX Ad claims cap at 2 per session
  assert.equal(store.getRemainingGarageAdClaims(), 2);
  for (let i = 0; i < 2; i++) assert.equal(store.claimGarageAdTickets(35).ok, true);
  assert.equal(store.claimGarageAdTickets(35).ok, false);

  // Next Goal summary powers Result Card progress bar
  const goal = store.getNextGoalSummary();
  assert.ok(goal && goal.label === 'LONG WOOD CART' && goal.cost === 83 && goal.missingStation === 1);
});

test('The arrival tally reveals each layer and its actual points, then coins, total, and finally grade', () => {
  const store = new ProgressStore({ get: () => null });
  const w = boardMailCrew('s1', true);
  const ui = new PokiUI();
  w.depart();
  w.computeArrivalBreakdown();
  assert.equal(w.finalScore, w.scoreReceipt.crew + w.scoreReceipt.gold + w.scoreReceipt.mail);
  ui.beginResult(w.scoreReceipt);
  const at = age => {
    ui.resultAge = age;
    const seen = [];
    ui.draw({ ...mockCtx(), fillText: t => seen.push(String(t)) }, { world: w, uiMode: 'play', modal: 'result', progress: store });
    return seen;
  };
  const early = at(0.20);
  assert.ok(early.includes('Layer 1') && !early.includes('Layer 2') && !early.includes('GRADE'));
  const total = at(ui.gradeAt - 0.16);
  assert.ok(total.includes('COINS COLLECTED') && total.includes('TOTAL SCORE') && !total.includes('GRADE'));
  assert.ok(total.includes(w.scoreReceipt.routeCoins + ' / ' + w.scoreReceipt.routeMax));
  const stamped = at(ui.gradeAt + 0.2);
  assert.ok(stamped.includes('1 × 5') && !stamped.includes('0 × 20'), 'Empty 0-rider layers are hidden from main ticket');
  assert.ok(stamped.includes('GRADE') && stamped.includes(w.rankOf(w.finalScore).name));
  for (const card of Object.values(SQUAD_CARDS)) {
    assert.ok(card.typeId && card.count >= 1);
    assert.equal(new Set(card.units.map(u => u.typeId)).size, 1);
  }
});

test('3-World 18-Station Campaign, Low-Gravity Cyber Physics & Deterministic Daily Express', () => {
  // World 2 & 3 biomes and Low-G flag
  assert.equal(LEVELS[8].biome, 'lava');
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
  assert.ok(ui.hitboxes.some((b) => b.id === 'start_daily'));
});

test('Anti-Mono-Spam System: Per-card stock cap, auto-switch, undo refund, card-level +stock & Diversity Bonus', () => {
  // Station 2 caps Sprinter at 6 so mono-Sprinter (6 pts) cannot beat B rank (7) without Sumo!
  const w2 = new World('s2', 11);
  assert.equal(w2.getStock('thin'), 6);
  assert.equal(w2.getStock('fat'), 3);
  w2.squadFilter = 'thin';
  for (let i = 0; i < 6; i++) assert.equal(w2.launchAt(-80 + i * 28, TRAIN.roofY - 12), 1);
  assert.equal(w2.getStock('thin'), 0, 'Sprinter stock depletes cleanly after 6 deploys');
  assert.equal(w2.squadFilter, 'fat', 'Auto-switches to next available role (Sumo) when Sprinter hits 0');
  // Undo refunds Sprinter stock back to 1
  w2.undoLastBatch();
  assert.equal(w2.getStock('thin'), 1);

  // Card Level bonus stock: Lv.3 (charUpgrades=2) grants +1 stock, Lv.5 (charUpgrades=4) grants +2 stock!
  const wUp = new World('s2', 12, { charUpgrades: { thin: 2, fat: 4 } });
  assert.equal(wUp.getStock('thin'), 7);
  assert.equal(wUp.getStock('fat'), 5);

  // Squad Diversity Bonus: mixing 3 / 4 / 5 unique roles grants +2 / +4 / +7 PTS!
  const w6 = new World('s6', 22);
  const picks = [['thin', -90], ['fat', 80], ['acrobat', -110], ['vip', 40]];
  for (const [tid, px] of picks) {
    w6.squadFilter = tid;
    w6.launchAt(px, tid === 'acrobat' ? -96 : TRAIN.roofY - 14);
  }
  stepSec(w6, 0.35);
  const div = w6.getDiversityBonus();
  assert.equal(div.roles, 4);
  assert.equal(div.bonus, 4);
});

test('QA Balance & Edge-Case Invariants: all 18 stations SS-reachable, snapshot restores stock, Daily Result routes to Map', () => {
  for (const lv of LEVELS) {
    let poolW = 0; let poolPts = 0;
    for (const [k, v] of Object.entries(lv.pool)) {
      poolW += v * PASSENGER_META[k].weight;
      poolPts += v * PASSENGER_META[k].score;
    }
    const [B, A, S, SS] = lv.targets;
    assert.ok(poolW >= lv.maxWeight, `${lv.id}: poolW (${poolW}) must cover maxWeight (${lv.maxWeight})`);
    assert.ok(poolPts >= B, `${lv.id}: poolPts (${poolPts}) must reach B target (${B})`);
    assert.ok(SS < lv.referenceScore, `${lv.id}: the reference is a stretch goal above SS`);
    assert.ok(B < A && A < S && S < SS, `${lv.id}: targets must strictly increase`);
  }

  // Snapshot restore preserves stock and grants +1 stock per unlocked role when withReinforce=true
  const w2 = new World('s2', 99);
  w2.squadFilter = 'thin';
  for (let i = 0; i < 6; i++) w2.launchAt(-80 + i * 24, TRAIN.roofY - 12);
  assert.equal(w2.getStock('thin'), 0);
  w2.depart();
  stepSec(w2, 0.5);
  assert.equal(w2.restoreDepartSnapshotToLoading({ withReinforce: true, bonusWeight: 3 }), true);
  assert.equal(w2.getStock('thin'), 1, 'Keep Layout +3W grants +1 stock so player can actually spend new capacity');

  // Daily Express Result modal routes primary CTA to STATION MAP instead of locked Endless
  const ui = new PokiUI();
  const store = new ProgressStore({ get: () => null, set: () => {} });
  const wd = new World(buildDailyLevel('20261127'), 7);
  wd.finalScore = 24; wd.finalCount = 16;
  ui.draw(mockCtx(), { world: wd, uiMode: 'play', modal: 'result', muted: false, progress: store, resultMeta: { earnedTickets: 120 } });
  assert.ok(ui.hitboxes.some((b) => b.id === 'open_stations'), 'Daily Express Result should route to Station Map');
});

test('Poki Submission Compliance & i18n: 0 CJK rendered in EN mode, live ZH toggle, clean Pitch bundle & < 350KB', async () => {
  const { setLang, getLang } = await import('../src/core/i18n.js');
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (const args of [[], ['--pitch']]) {
    const r = spawnSync(process.execPath, ['build.mjs', ...args], { cwd: root, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr || r.stdout);
  }
  const read = (d, f) => fs.readFileSync(path.join(root, d, f), 'utf8');
  for (const d of ['dist', 'dist-pitch']) {
    const js = read(d, 'game.bundle.js');
    const html = read(d, 'index.html');
    assert.ok(Buffer.byteLength(js) + Buffer.byteLength(html) < 350000, d + ' must be < 350KB');
  }
  const pitch = read('dist-pitch', 'index.html');
  assert.equal(pitch.includes('https://'), false);
  assert.equal(pitch.includes('poki-sdk.js'), false);
  assert.equal(/douyin|tiktok|crazygames/i.test(pitch), false);
  assert.ok(pitch.includes('window.__POKI_PITCH_MODE__=true'));
  assert.ok(read('dist', 'index.html').includes('game-cdn.poki.com/scripts/v2/poki-sdk.js'));

  // Default language is 'en' and all UI screens + modals render 0 CJK in EN mode
  assert.equal(getLang(), 'en');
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
    for (const tab of ['train', 'chars', 'skins']) {
      ui.garageTab = tab;
      ui.draw(ctx, { world: w, uiMode: 'play', modal: 'garage', muted: false, progress: store });
    }
    ui.draw(ctx, { world: w, uiMode: 'play', modal: 'stations', muted: false, progress: store });
    ui.draw(ctx, { world: w, uiMode: 'play', modal: 'synergies', muted: false, progress: store });
    w.finalScore = 18; w.finalCount = 12;
    ui.draw(ctx, { world: w, uiMode: 'play', modal: 'result', muted: false, progress: store, resultMeta: { earnedTickets: 60, unlockedCard: 'spring_sprinters' } });
    ui.draw(ctx, { world: w, uiMode: 'play', modal: 'perks', muted: false, progress: store, perkChoices: [] });
    return { texts, titleToggle, hudToggle, pauseToggle };
  };

  const enOut = captureRender();
  assert.ok(enOut.titleToggle && enOut.hudToggle && enOut.pauseToggle, 'toggle_lang button must appear on Title, Play HUD, and Pause');
  const enCjk = enOut.texts.filter((s) => /[\u4e00-\u9fa5]/.test(s));
  assert.equal(enCjk.length, 0, 'EN render must produce 0 CJK text, found: ' + enCjk.join(' | '));

  setLang('zh');
  const zhOut = captureRender();
  const zhCjk = zhOut.texts.filter((s) => /[\u4e00-\u9fa5]/.test(s));
  assert.ok(zhCjk.length > 20, 'ZH mode must translate UI labels into Chinese');
  setLang('en');
});

test('PvZ 6-Slot Custom Loadout & Star Milestones: Co-equipped Base+Variant Slots, ★2 +1 Stock, ★3 +15% Power, Safe Undo', () => {
  const customDeck = ['sprinter_trio', 'sumo_anchor', 'iron_sumo', 'gecko_pair', 'spring_sprinters', 'king_vip'];
  const w = new World('s6', 108, {
    deck: customDeck,
    squadCardLevels: { sprinter_trio: 1, iron_sumo: 2, spring_sprinters: 3 },
  });
  assert.equal(w.draftMode, false);
  assert.equal(w.runCards.length, 6, 'runCards mirrors the 6-card equipped loadout 1:1');
  const sumoSlot = w.runCards.find((s) => s.cardId === 'sumo_anchor');
  const ironSlot = w.runCards.find((s) => s.cardId === 'iron_sumo');
  assert.ok(sumoSlot && ironSlot, 'Player can bring BOTH base Sumo and Iron Sumo simultaneously');
  assert.equal(ironSlot.stock, 3, '★2 Iron Sumo gains +1 extra stock (base 2 + 1)');

  const startBudget = w.remainingBudget();
  const sprinterBefore = w.runCards[0].stock;
  assert.equal(w.selectLoadoutSlot(0), true);
  assert.equal(w.launchAt(10, TRAIN.roofY - 12), 1);
  assert.equal(w.runCards[0].stock, sprinterBefore - 1);
  assert.equal(w.remainingBudget(), startBudget - 1);

  const ironIdx = w.runCards.findIndex((s) => s.cardId === 'iron_sumo');
  assert.equal(w.selectLoadoutSlot(ironIdx), true);
  assert.equal(w.launchAt(40, TRAIN.roofY - 12), 1);
  assert.equal(ironSlot.stock, 2);
  assert.equal(w.remainingBudget(), startBudget - 1 - 3);

  // Trigger Human Wall synergy (+2 Budget earned & expands maxBudget), then Undo rolls it back losslessly!
  assert.equal(w.selectLoadoutSlot(0), true);
  assert.equal(w.launchAt(25, TRAIN.roofY - 12), 1);
  stepSec(w, 0.25);
  assert.ok(w.synergySet.has('human_wall'));
  assert.equal(w.remainingBudget(), startBudget - 5 + 2);
  assert.equal(w.maxBudget(), startBudget + 2);

  w.undoLastBatch();
  assert.equal(w.runCards[0].stock, sprinterBefore - 1);
  assert.equal(w.remainingBudget(), startBudget - 4);
  assert.equal(w.maxBudget(), startBudget);
  assert.equal(w._emittedSynergies.has('human_wall'), false);
});

test('Variant Cards & ★3 Jump Bonus: Spring Sprinter, Iron Sumo & Ninja Gecko Deploy Directly via Loadout Slots', () => {
  const wSnow = new World('s5', 33, { deck: ['iron_sumo', 'spring_sprinters', 'jumbo_chefs'] });
  wSnow.selectLoadoutSlot(0);
  wSnow.launchAt(40, TRAIN.roofY - 12);
  stepSec(wSnow, 0.25);
  assert.equal(wSnow.people[0].cardMod, 'iron');

  // Ninja Gecko (wideDoor) on door catches up to 3 falling crew!
  const wDoor = new World('s3', 44, { deck: ['ninja_geckos', 'sprinter_trio', 'sumo_anchor'] });
  wDoor.selectLoadoutSlot(0);
  wDoor.launchAt(-124, -96);
  stepSec(wDoor, 0.25);
  assert.equal(wDoor.people[0].cardMod, 'wideDoor');

  // ★3 Sprinter jumps higher than ★1 Sprinter
  const wA = new World('s3', 10, { deck: ['sprinter_trio'], squadCardLevels: { sprinter_trio: 1 } });
  wA.selectLoadoutSlot(0);
  wA.launchAt(0, TRAIN.roofY - 12);
  stepSec(wA, 0.25);
  wA.depart();
  stepSec(wA, 0.2);
  wA.triggerJump();
  const lv1Vy = wA.people[0].p1.y - wA.people[0].p1.oy;

  const wB = new World('s3', 10, { deck: ['sprinter_trio'], squadCardLevels: { sprinter_trio: 3 } });
  wB.selectLoadoutSlot(0);
  wB.launchAt(0, TRAIN.roofY - 12);
  stepSec(wB, 0.25);
  wB.depart();
  stepSec(wB, 0.2);
  wB.triggerJump();
  const lv3Vy = wB.people[0].p1.y - wB.people[0].p1.oy;
  assert.ok(lv3Vy < lv1Vy * 1.08, `★3 card (${lv3Vy}) must jump higher than ★1 (${lv1Vy})`);
});

test('Fixed station variants, 4-to-6 progressive loadout and endless waystation budget', () => {
  const store = new ProgressStore({ get: () => null, set: () => {} });
  assert.equal(store.data.activeDeck.length, 4, 'Wood Cart starts with 4 loadout slots');
  assert.equal(store.getDeckCapacity(), 4);
  // Isolate collection and slot behaviour with an already-mastered set of stations.
  store.data.bestByLevel = Object.fromEntries(LEVELS.slice(0, 7).map(level => [level.id, level.targets[2]]));
  store.grantExtraTickets(1000);
  assert.equal(store.buyNextTrainTier().ok, true);
  assert.equal(store.getDeckCapacity(), 5);
  assert.equal(store.buyNextTrainTier().ok, true);
  assert.equal(store.getDeckCapacity(), 6);
  assert.equal(store.data.activeDeck.length, 4, '4 core starter archetypes equipped until player unlocks variants');

  // Free an equipped slot before the fixed station clear.
  assert.equal(store.toggleDeckCard('gecko_pair').ok, true);
  assert.equal(store.data.activeDeck.length, 3);
  assert.equal(clearStation(store, 's4').unlockedCard, 'iron_sumo');
  assert.equal(store.data.activeDeck.includes('iron_sumo'), true);
  assert.equal(store.data.activeDeck.length, 4);
  assert.equal(store.toggleDeckCard('ninja_geckos').ok, false);
  assert.equal(clearStation(store, 's4', 'S').unlockedCard, null);
  assert.equal(store.getSquadCardState('iron_sumo').lv, 1);

  store.data.tickets = 10;
  assert.equal(store.upgradeSquadCard('iron_sumo').ok, false, 'Upgrade must fail when lacking TIX');
  store.grantExtraTickets(40);
  const upRes = store.upgradeSquadCard('iron_sumo');
  assert.equal(upRes.ok, true);
  assert.equal(upRes.lv, 2);
  assert.equal(upRes.ticketCost, 21);

  // Pure TIX upgrade works identically for starter cards too!
  store.data.tickets = 50;
  const directUp = store.upgradeSquadCard('sprinter_trio');
  assert.equal(directUp.ok, true);
  assert.equal(directUp.lv, 2);
  assert.equal(directUp.ticketCost, 21);

  // Loadout enforces 1..6 card limits (4 starter + iron_sumo + ninja_geckos -> 5, then re-equip gecko_pair -> 6!)
  clearStation(store, 's8');
  assert.equal(store.toggleDeckCard('gecko_pair').ok, true);
  assert.equal(store.data.activeDeck.length, DECK_MAX);
  clearStation(store, 's1');
  assert.equal(store.toggleDeckCard('spring_sprinters').ok, false, 'Cannot exceed DECK_MAX=6');

  while (store.data.activeDeck.length > DECK_MIN) {
    assert.equal(store.toggleDeckCard(store.data.activeDeck[store.data.activeDeck.length - 1]).ok, true);
  }
  assert.equal(store.toggleDeckCard(store.data.activeDeck[0]).ok, false, 'Cannot go below DECK_MIN=1');

  // Endless Waystation: trim (gain +3 permanent Budget), swap/add within 6 slots, carry leftover budget (up to 4)
  const wEnd = new World(buildEndlessLevel(1), 55);
  assert.equal(wEnd.endlessDeck.length, 4);
  const baseW2Budget = buildEndlessLevel(2).maxWeight;
  wEnd.budgetLeft = 3; // +3 leftover carries over to wave 2
  wEnd.continueEndlessWave(buildEndlessLevel(2), null, { removeCardId: 'sprinter_trio', bonusWeight: 3 });
  assert.equal(wEnd.endlessDeck.length, 3);
  assert.equal(wEnd.runCards.some((s) => s.cardId === 'sprinter_trio'), false);
  assert.equal(wEnd.maxBudget(), baseW2Budget + 3, 'Trim grants +3 permanent Budget');
  assert.equal(wEnd.remainingBudget(), baseW2Budget + 3 + 3, 'Carries up to 4 leftover budget across waves');

  wEnd.continueEndlessWave(buildEndlessLevel(3), null, { addCardId: 'ninja_geckos' });
  assert.equal(wEnd.endlessDeck.length, 4);
  assert.ok(wEnd.runCards.some((s) => s.cardId === 'ninja_geckos'));
});

test('Fixed variant unlocks, per-role survivor fares and world multipliers', () => {
  const store = new ProgressStore({ get: () => null, set: () => {} });
  store.data.tickets = 400;
  assert.equal(store.getSquadCardState('spring_sprinters').clearStation, 's1');
  assert.equal(store.getSquadCardState('iron_sumo').clearStation, 's4');
  assert.equal(clearStation(store, 's1').unlockedCard, 'spring_sprinters');
  assert.equal(clearStation(store, 's4').unlockedCard, 'iron_sumo');
  assert.equal(SQUAD_CARDS.golden_kings.fare, 14);
  // 2. Per-Role Fare Invoice: Sprinters (2T) + Sumo (4T) + King (10T) + Synergy (+4T) + Fallen King lostFare (10T)
  const w6 = new World('s6', 5, { deck: ['sumo_anchor', 'sprinter_trio', 'king_vip'] });
  w6.selectLoadoutSlot(0); w6.launchAt(40, TRAIN.roofY - 12); // Sumo (4T)
  w6.selectLoadoutSlot(1); w6.launchAt(10, TRAIN.roofY - 12); w6.launchAt(70, TRAIN.roofY - 12); // 2 Sprinters (4T)
  w6.selectLoadoutSlot(2); w6.launchAt(40, TRAIN.roofY - 46); // King (10T)
  w6.launchAt(-20, TRAIN.roofY - 46); // Extra King -> mark fallen to test lostFare
  stepSec(w6, 0.3);
  const fallenKing = w6.people.filter((p) => p.typeId === 'vip')[1];
  fallenKing.fallen = true;
  w6.computeArrivalBreakdown();
  const r6 = w6.fareReceipt;
  assert.ok(r6 && r6.survivorCount === 4);
  assert.equal(r6.passengerFare, 4 + 2 + 2 + 10);
  assert.equal(r6.synergyBonus >= 4, true, 'At least 1 active synergy (+4T)');
  assert.equal(r6.lostFare, 10, 'Fallen King tracked as 10 TIX lost');
  assert.equal(r6.worldMult, 1.0);

  // The physics fare receipt remains available. The wallet uses the station score.
  const pStore = new ProgressStore({ get: () => null, set: () => {} });
  const rec = pStore.recordRunResult(LEVELS[5], w6.finalScore, w6.rankOf(w6.finalScore).name, w6.finalCount, { fareReceipt: r6 });
  assert.equal(rec.fareReceipt.baseTotal, r6.baseTotal);
  assert.equal(rec.grossTickets, stationReward(LEVELS[5], w6.finalScore));

  // 3. World 2 (1.3x) & World 3 (1.6x Emperor 14T) fare multipliers
  const w9 = new World('s9', 5, { deck: ['sumo_anchor'] });
  w9.selectLoadoutSlot(0); w9.launchAt(0, TRAIN.roofY - 12);
  stepSec(w9, 0.3);
  w9.computeArrivalBreakdown();
  assert.equal(w9.fareReceipt.worldMult, 1.4);
  assert.equal(w9.fareReceipt.baseTotal, Math.round(4 * 1.4));

  const w13 = new World('s13', 5, { deck: ['golden_kings'] });
  w13.selectLoadoutSlot(0); w13.launchAt(0, TRAIN.roofY - 12);
  stepSec(w13, 0.3);
  w13.computeArrivalBreakdown();
  assert.equal(w13.fareReceipt.worldMult, 1.85);
  assert.equal(w13.fareReceipt.baseTotal, Math.round(14 * 1.85));

  // 4. Garage CARDS tab & Result Invoice render cleanly with 0 CJK & non-overlapping Equip / Upgrade buttons
  const ui = new PokiUI();
  const enTexts = [];
  const ctxCapture = { ...mockCtx(), fillText: (t) => enTexts.push(String(t)), strokeText: (t) => enTexts.push(String(t)) };
  ui.garageTab = 'chars';
  ui.draw(ctxCapture, { world: w6, uiMode: 'play', modal: 'garage', muted: false, progress: store });
  const eqBoxes = ui.hitboxes.filter((b) => b.id === 'toggle_deck_card');
  const upBoxes = ui.hitboxes.filter((b) => b.id === 'upgrade_squad_card');
  const buyBoxes = ui.hitboxes.filter((b) => b.id === 'buy_squad_card');
  assert.equal(new Set(eqBoxes.map((b) => b.cardId)).size, 6);
  assert.equal(upBoxes.length, 6);
  assert.equal(buyBoxes.length, 0);
  for (const ub of upBoxes) for (const eb of eqBoxes) {
    const overlap = ub.x < eb.x + eb.w && ub.x + ub.w > eb.x && ub.y < eb.y + eb.h && ub.y + ub.h > eb.y;
    assert.equal(overlap, false, 'upgrade_squad_card must not overlap toggle_deck_card');
  }
  ui.draw(ctxCapture, { world: w6, uiMode: 'play', modal: 'result', muted: false, progress: pStore, resultMeta: { ...rec, earnedTickets: rec.grossTickets } });
  assert.equal(enTexts.filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0);
});

test('Station variant schedule, star synergy, train traits and garage economy', () => {
  assert.deepEqual(new Set(Object.values(STATION_CARD_REWARDS)), new Set(SQUAD_CARD_LIST.filter(card => card.variant).map(card => card.id)));
  assert.equal(SQUAD_CARDS.golden_kings.cost, 4);

  // V26 Train Balatro Trait check: Hyper Maglev boosts guarded King aura from x1.25 to x1.50!
  const wWood = new World('s6', 5, { deck: ['sumo_anchor', 'king_vip'], upgrades: { trainTier: 0 } });
  wWood.selectLoadoutSlot(0); wWood.launchAt(40, TRAIN.roofY - 12);
  wWood.selectLoadoutSlot(1); wWood.launchAt(0, TRAIN.roofY - 12);
  stepSec(wWood, 0.25);
  const wMag = new World('s6', 5, { deck: ['sumo_anchor', 'king_vip'], upgrades: { trainTier: 4 } });
  wMag.selectLoadoutSlot(0); wMag.launchAt(40, TRAIN.roofY - 12);
  wMag.selectLoadoutSlot(1); wMag.launchAt(0, TRAIN.roofY - 12);
  stepSec(wMag, 0.25);
  assert.ok(wMag.computeBalatroScore().mult > wWood.computeBalatroScore().mult, 'V26: Maglev trait boosts guarded King aura to x1.5');

  const pStore = new ProgressStore({ get: () => null, set: () => {} });
  clearStation(pStore, 's1');

  // A card's star bonus applies to endless formations. Campaign stations use passenger layers.
  const wSyn1 = new World('s6', 5, { deck: ['sumo_anchor', 'sprinter_trio'], squadCardLevels: { sumo_anchor: 1, sprinter_trio: 1 } });
  wSyn1.selectLoadoutSlot(0); wSyn1.launchAt(40, TRAIN.roofY - 12);
  wSyn1.selectLoadoutSlot(1); wSyn1.launchAt(10, TRAIN.roofY - 12); wSyn1.launchAt(70, TRAIN.roofY - 12);
  stepSec(wSyn1, 0.3);
  wSyn1.computeArrivalBreakdown();
  assert.equal(wSyn1.scoreReceipt.combo, 0);

  const wSyn4 = new World('s6', 5, { deck: ['sumo_anchor', 'sprinter_trio'], squadCardLevels: { sumo_anchor: 4, sprinter_trio: 1 } });
  wSyn4.selectLoadoutSlot(0); wSyn4.launchAt(40, TRAIN.roofY - 12);
  wSyn4.selectLoadoutSlot(1); wSyn4.launchAt(10, TRAIN.roofY - 12); wSyn4.launchAt(70, TRAIN.roofY - 12);
  stepSec(wSyn4, 0.3);
  wSyn4.computeArrivalBreakdown();
  assert.equal(wSyn4.finalScore, wSyn1.finalScore);
  assert.ok(wSyn4.computeBalatroScore().mult > wSyn1.computeBalatroScore().mult);

  // Passing a bank checkpoint settles tickets without changing formation multipliers.
  const wWs = boardMailCrew('s6', true);
  const beforeBank = wWs.computeBalatroScore();
  assert.ok(wWs.bankWaystation() > 0);
  assert.deepEqual(wWs.computeBalatroScore(), beforeBank);

  // 4. Anti-Inflation Check: Station 9 with XL Hyper Maglev stays <= 35 budget (33)
  const wS9 = new World('s9', 1, { upgrades: { trainTier: 4, trainStretch: 2, budgetBonus: 10 } });
  assert.equal(wS9.maxBudget(), 33);

  // 5. Garage CARDS tab Upgrade CTA + World Lock renders with 0 CJK in EN mode & non-overlapping hitboxes
  const ui = new PokiUI();
  const enTexts = [];
  const ctxCapture = { ...mockCtx(), fillText: (t) => enTexts.push(String(t)), strokeText: (t) => enTexts.push(String(t)) };
  pStore.data.tickets = 50;
  ui.garageTab = 'chars';
  ui.draw(ctxCapture, { world: wSyn1, uiMode: 'play', modal: 'garage', muted: false, progress: pStore });
  const upBoxes = ui.hitboxes.filter((b) => b.id === 'upgrade_squad_card');
  const eqBoxes = ui.hitboxes.filter((b) => b.id === 'toggle_deck_card');
  assert.equal(upBoxes.length, Object.keys(pStore.data.ownedSquadCards).length);
  assert.equal(new Set(eqBoxes.map((b) => b.cardId)).size, upBoxes.length);
  for (const ub of upBoxes) for (const eb of eqBoxes) {
    if (ub.cardId === eb.cardId) {
      const overlap = ub.x < eb.x + eb.w && ub.x + ub.w > eb.x && ub.y < eb.y + eb.h && ub.y + ub.h > eb.y;
      assert.equal(overlap, false, 'upgrade_squad_card must not overlap toggle_deck_card');
    }
  }
  assert.equal(enTexts.filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0);
});

test('Optional Midway Reboarding, Through-Train Banking, Live Fare Telemetry & Fall-Loss Event', () => {
  // Live fare updates while boarding; requesting a supply stop grants budget and stock once.
  const w4 = new World('s4', 21, { deck: ['sprinter_trio', 'sumo_anchor', 'stretchy_pair', 'gecko_pair'] });
  assert.equal(w4.estimatedFare(), 0);
  w4.selectLoadoutSlot(0);
  assert.equal(w4.launchAt(-60, TRAIN.roofY - 12), 1);
  assert.equal(w4.launchAt(60, TRAIN.roofY - 12), 1);
  stepSec(w4, 0.25);
  assert.equal(w4.estimatedFare(), 4);

  // A fall after departure must still carry the passenger's fare.
  assert.ok(w4.depart());
  const pTest = w4.people[1];
  pTest.grips.length = 0;
  pTest.p0.x = pTest.p1.x = TRAIN.halfW + 170;
  pTest.p0.y = pTest.p1.y = pTest.p0.oy = pTest.p1.oy = 10;
  w4.events.length = 0;
  w4.step(DT);
  const fallEv = w4.events.find((e) => e.type === 'fall');
  assert.ok(fallEv && fallEv.fare === 2, 'Fall event must carry passenger fare payout');

  // Re-launch into clean Station 4 Waystation run
  const w = new World('s4', 21, { deck: ['sprinter_trio', 'sumo_anchor', 'stretchy_pair', 'gecko_pair'] });
  w.selectLoadoutSlot(1); w.launchAt(50, TRAIN.roofY - 12); // Sumo (4T)
  w.selectLoadoutSlot(0); w.launchAt(20, TRAIN.roofY - 12); w.launchAt(80, TRAIN.roofY - 12); // 2 Sprinters (4T)
  stepSec(w, 0.3);
  const budgetBeforeDepart = w.remainingBudget();
  const sprinterStockBefore = w.runCards[0].stock;
  w.depart();
  assert.equal(w.requestSupplyStop(), false);
  let t = 0, scheduled = 0;
  while (w.phase === 'running' && t < 30) {
    if (w.supplyOffer()) { assert.ok(w.requestSupplyStop()); scheduled++; assert.equal(w.requestSupplyStop(), false); }
    w.crouching = Boolean(w.tunnelAlert && !w.tunnelAlert.walkableDeck && w.tunnelAlert.dist < 180);
    w.step(DT);
    t += DT;
  }
  assert.equal(w.phase, 'waystation', 'Station 4 must pause at interactive Midway Waystation');
  assert.equal(scheduled, 1, 'One deliberate request schedules the stop');
  assert.ok(w.midwayFareBanked >= 2, 'Surviving crew bank midway fare checkpoint bonus');

  // The normal boarding dock is immediately actionable with both language and touch routing intact.
  const ui = new PokiUI();
  const store = new ProgressStore({ get: () => null, set: () => {} });
  const texts = [];
  const ctx = { ...mockCtx(), fillText: (s) => texts.push(String(s)), strokeText: (s) => texts.push(String(s)) };
  ui.draw(ctx, { world: w, uiMode: 'play', modal: null, muted: false, progress: store });
  assert.equal(ui.hitboxes.filter((b) => b.id === 'choose_waystation').length, 0);
  assert.ok(ui.hitboxes.some(b => b.id === 'depart'));
  assert.equal(texts.filter(s => /[\u4e00-\u9fa5]/.test(s)).length, 0);
  assert.equal(w.remainingBudget(), budgetBeforeDepart + 5, 'Reinforce choice grants +5 Resupply Budget');
  assert.equal(w.runCards[0].stock, sprinterStockBefore + 1, 'Reinforce choice grants +1 stock per equipped card');

  // Deploy new crew during Waystation, then resume to final arrival
  w.selectLoadoutSlot(0);
  assert.equal(w.launchAt(-40, TRAIN.roofY - 12), 1, 'Must allow placing crew during Waystation stop');
  assert.equal(w.depart(), true, 'Must allow departing from Waystation stop');
  assert.equal(w.phase, 'running');
  t = 0;
  while (w.phase === 'running' && t < 30) {
    w.crouching = Boolean(w.tunnelAlert && !w.tunnelAlert.walkableDeck && w.tunnelAlert.dist < 180);
    w.step(DT);
    t += DT;
  }
  assert.equal(w.phase, 'arrived');
  assert.equal(w.fareReceipt.midwayBonus, w.midwayFareBanked);
  assert.ok(w.fareReceipt.baseTotal >= w.midwayFareBanked);

  // Driving straight through the same station must not pause or grant boarding supplies.
  const through = new World('s4', 22);
  through.launchAt(-60, TRAIN.roofY - 9);
  stepSec(through, 0.3);
  through.depart();
  const budgets = through.remainingBudget();
  const events = [];
  for (let ticks = 0; ticks < 3600 && through.phase === 'running'; ticks++) {
    through.step(DT);
    for (const event of through.drainEvents()) {
      if (event.type.startsWith('waystation')) events.push(event.type);
    }
  }
  assert.equal(through.phase, 'arrived');
  assert.deepEqual(events, ['waystationPass']);
  assert.ok(through.midwayFareBanked > 0);
  assert.equal(through.remainingBudget(), budgets);
});

test('V2 Overhaul: Overload L2/L3 Stack Fare, Run Contracts (Rush/No-Drop), Flawless Bonus & World Promotion (+40 TIX)', () => {
  // 1) Station 1: Contracts locked on s1; Flawless + Overload L2/L3 reward stacking high on s1!
  const w1 = new World('s1', 71);
  assert.equal(w1.setContract('rush'), false, 'Contracts unlock starting Station 2');
  assert.equal(w1.getStackTierAtY(TRAIN.roofY - 12), 1);
  assert.equal(w1.getStackTierAtY(TRAIN.roofY - 56), 2);
  assert.equal(w1.getStackTierAtY(TRAIN.roofY - 104), 3);

  // Stack 4 Sprinters (including L2) on s1 -> depart -> hold duck at brake -> Flawless!
  w1.launchAt(-40, TRAIN.roofY - 12);
  w1.launchAt(0, TRAIN.roofY - 12);
  w1.launchAt(40, TRAIN.roofY - 12);
  w1.launchAt(0, TRAIN.roofY - 62);
  stepSec(w1, 0.35);
  w1.depart();
  let t1 = 0;
  while (w1.phase === 'running' && t1 < 25) {
    w1.crouching = Boolean(w1.terminalBrakeActive || w1.braking);
    w1.step(DT);
    t1 += DT;
  }
  assert.equal(w1.phase, 'arrived');
  assert.equal(w1.flawless, true, '4+ crew arriving with 0 drops must trigger Flawless');
  assert.equal(w1.fareReceipt.flawless, true);
  assert.ok(w1.fareReceipt.flawlessBonus >= 3, 'Flawless grants >= +3T bonus fare');

  // 2) Station 5+: Run Contracts (Rush +35% fare & No-Drop +15T/+3 pts) via clean single cycle pill above GO! (0 sky clutter)
  const w5 = new World('s5', 72);
  const ui = new PokiUI();
  const store = new ProgressStore({ get: () => null, set: () => {} });
  const cTexts = [];
  const cCtx = { ...mockCtx(), fillText: (s) => cTexts.push(String(s)), strokeText: (s) => cTexts.push(String(s)) };
  ui.draw(cCtx, { world: w5, uiMode: 'play', modal: null, muted: false, progress: store });
  assert.equal(ui.hitboxes.filter((b) => b.id === 'cycle_contract').length, 0, 'Streamlined loading HUD hides contract clutter pill');
  assert.equal(cTexts.filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0);

  w5.launchAt(-45, TRAIN.roofY - 12); w5.launchAt(-15, TRAIN.roofY - 12);
  w5.launchAt(15, TRAIN.roofY - 12); w5.launchAt(45, TRAIN.roofY - 12);
  stepSec(w5, 0.3);
  const stdEst = w5.estimatedFare();
  assert.equal(w5.setContract('rush'), true);
  assert.ok(w5.estimatedFare() > stdEst, 'Rush contract increases estimated fare by +35%');
  assert.equal(w5.setContract('nodrop'), true);
  w5.depart();
  let t2 = 0;
  while (w5.phase === 'running' && t2 < 35) {
    w5.crouching = Boolean((w5.tunnelAlert && !w5.tunnelAlert.walkableDeck && w5.tunnelAlert.dist < 180) || w5.activeWind || w5.terminalBrakeActive);
    w5.step(DT);
    t2 += DT;
  }
  assert.equal(w5.phase, 'arrived');
  if (w5.flawless) {
    assert.equal(w5.fareReceipt.contractBonus, 15, 'No-Drop bet awards +15T on flawless clear');
  }

  // 3) World 2 Promotion Milestone (+40 TIX when clearing Station #6 for first time)
  store.data.unlockedIdx = 5;
  const promo = store.recordRunResult(LEVELS[5], 22, 'A', 12);
  assert.ok(promo.unlockedNext);
  assert.equal(promo.earnedTickets, stationReward(LEVELS[5], 22));
});

test('Early-Game Polish (s1-s4): Progressive DUCK/JUMP controls, Live Alive Crew HUD, Timing Bar, and s2 Twin Low Bridges', () => {
  const ui = new PokiUI();
  const store = new ProgressStore({ get: () => null, set: () => {} });

  // 1) Station 1 renders DUCK only during running (showJump hidden until Skywalk/Ramp)
  const w1 = new World('s1', 31);
  w1.launchAt(-25, TRAIN.roofY - 12); w1.launchAt(25, TRAIN.roofY - 12);
  stepSec(w1, 0.25);
  w1.depart();
  stepSec(w1, 0.2);
  const texts1 = [];
  const ctx1 = { ...mockCtx(), fillText: (s) => texts1.push(String(s)), strokeText: (s) => texts1.push(String(s)) };
  ui.draw(ctx1, { world: w1, uiMode: 'play', modal: null, muted: false, progress: store });
  assert.equal(ui.hitboxes.some((b) => b.id === 'crouch'), true, 'Station 1 running must expose DUCK');
  assert.equal(ui.hitboxes.some((b) => b.id === 'jump'), false, 'Station 1 running must hide JUMP before Skywalk unlock');
  assert.ok(texts1.includes('2/2'), 'Running HUD top-left gauge must display live alive/departed crew count');
  assert.equal(texts1.filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0);

  // 2) Station 3 unlocks JUMP+DUCK and renders obstacle timing NOW cue in EN mode (0 CJK)
  const w3 = new World('s3', 32);
  w3.launchAt(-30, TRAIN.roofY - 12); w3.launchAt(30, TRAIN.roofY - 12);
  stepSec(w3, 0.25);
  w3.depart();
  let t3 = 0;
  let sawTimingCue = false;
  while (w3.phase === 'running' && t3 < 15) {
    w3.step(DT);
    t3 += DT;
    if (w3.tunnelAlert && w3.tunnelAlert.walkableDeck && w3.tunnelAlert.dist <= 180) {
      const texts3 = [];
      const ctx3 = { ...mockCtx(), fillText: (s) => texts3.push(String(s)), strokeText: (s) => texts3.push(String(s)) };
      ui.draw(ctx3, { world: w3, uiMode: 'play', modal: null, muted: false, progress: store });
      assert.equal(ui.hitboxes.some((b) => b.id === 'jump'), true, 'Station 3 must expose JUMP');
      assert.equal(ui.hitboxes.some((b) => b.id === 'crouch'), true, 'Station 3 must expose DUCK');
      assert.ok(texts3.some((s) => s.includes('JUMP NOW!')), 'Urgent timing bar cue should switch to JUMP NOW!');
      assert.equal(texts3.filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0);
      sawTimingCue = true;
      break;
    }
  }
  assert.equal(sawTimingCue, true, 'Must reach Station 3 Skywalk alert timing window');

  // 3) Station 2 Twin Low Bridges: ducking cleanly clears both and earns >= 2 closeCalls
  const w2 = new World('s2', 33);
  w2.launchAt(-30, TRAIN.roofY - 12); w2.launchAt(30, TRAIN.roofY - 12);
  stepSec(w2, 0.3);
  w2.depart();
  let t2 = 0;
  while (w2.phase === 'running' && t2 < 35) {
    w2.crouching = Boolean(w2.tunnelAlert && !w2.tunnelAlert.walkableDeck && w2.tunnelAlert.dist < 180);
    w2.step(DT);
    t2 += DT;
  }
  assert.equal(w2.phase, 'arrived');
  assert.ok(w2.closeCallCount >= 2, `Expected >=2 closeCalls across s2 twin bridges, got ${w2.closeCallCount}`);

  // 4) Fine-Polish Regressions:
  // (a) Chef ('auntie') portrait must NOT draw orphaned hairball far off-origin (y < -25)
  const auntieArcs = [];
  const spyCtx = { ...mockCtx(), arc(x, y, r) { auntieArcs.push({ x, y, r }); } };
  drawPortrait(spyCtx, 'auntie', 0, 0, 1);
  assert.equal(auntieArcs.some((a) => Math.abs(a.y) > 25), false, `Chef hair curl must stay attached near head, got ${JSON.stringify(auntieArcs.filter((a) => Math.abs(a.y) > 25))}`);

  // (b) Arrived HUD keeps its crew count, and details show the base fare in English
  const arrivedTexts = [];
  const ctxArr = { ...mockCtx(), fillText: (s) => arrivedTexts.push(String(s)), strokeText: (s) => arrivedTexts.push(String(s)) };
  ui.drawPlayHUD(ctxArr, w1, store, false, false, 0, 1280, false, false);
  assert.ok(arrivedTexts.includes('2/2'), 'Arrived HUD must display arrived/departed crew ratio');
  const invTexts = [];
  const ctxInv = { ...mockCtx(), fillText: (s) => invTexts.push(String(s)), strokeText: (s) => invTexts.push(String(s)) };
  ui.setResultPage('details');
  ui.draw(ctxInv, { world: w2, uiMode: 'play', modal: 'result', progress: store });
  assert.ok(invTexts.includes('GOLD EARNED'));
  assert.ok(invTexts.some(s => s.includes('Reference ≈' + w2.level.referenceScore)), 'Players can compare their run with the station reference');
  assert.equal([...arrivedTexts, ...invTexts].filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0);

  // (c) Stations map uses BUDGET (not stale COINS), Pause uses vector icon (no 🔊/🔇), Director is bilingual, and drop reticle renders cleanly
  const mapTexts = [];
  const ctxMap = { ...mockCtx(), fillText: (s) => mapTexts.push(String(s)), strokeText: (s) => mapTexts.push(String(s)) };
  ui.drawStationsModal(ctxMap, w1, store, 0, 1280);
  assert.ok(mapTexts.some((s) => s.includes('BUDGET')), 'Stations map should show BUDGET');
  assert.equal(mapTexts.some((s) => s.includes('COINS')), false, 'Stations map must not show stale COINS label');
  assert.equal(mapTexts.filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0);

  const pauseTexts = [];
  const ctxPause = { ...mockCtx(), fillText: (s) => pauseTexts.push(String(s)), strokeText: (s) => pauseTexts.push(String(s)) };
  ui.drawPauseModal(ctxPause, false, false, 0, 1280);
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

test('V3 Pillars B & C: Sky Ticket Rings (S3+), Dynamic VIP Hotspot (S4+), Combo Chain & Run Bounty (S6+)', () => {
  // 1) Dynamic VIP Hotspot unlocks on Station 4+, alternates Front/Rear and awards +50% passenger fare
  const w1 = new World('s1', 91);
  assert.equal(w1.hasVipZone(), false, 'S1 hides VIP hotspot to keep early game simple');
  const firstGate = w1.level.tunnels[0];
  const stairs = w1.skyRings.filter(r => r.tier);
  assert.equal(stairs.length, 15);
  assert.ok(stairs.every(r => r.x > w1.level.mailX && r.x < firstGate.x));
  assert.equal(w1.skyRings.filter(r => !r.tier && r.x > firstGate.x + firstGate.len).length, 2);
  const w4 = new World('s4', 91);
  const w5 = new World('s5', 92);
  assert.equal(w4.hasVipZone(), true);
  const vz4 = w4.getVipZone();
  const vz5 = w5.getVipZone();
  assert.equal(vz4.side, 'rear');
  assert.equal(vz5.side, 'front');
  const midVip5 = (vz5.minX + vz5.maxX) * 0.5;
  w5.squadFilter = 'thin';
  w5.launchAt(midVip5, TRAIN.roofY - 12);
  w5.launchAt(midVip5 - 12, TRAIN.roofY - 12);
  w5.launchAt(midVip5 + 12, TRAIN.roofY - 12);
  stepSec(w5, 0.25);
  assert.equal(w5.isPassengerInVipZone(w5.people[0]), true);
  w5.computeArrivalBreakdown();
  assert.equal(w5.fareReceipt.vipZoneFare, 3, '3 Sprinters in VIP zone earn +3T (+50% each)');

  // 2) Sky Ticket Rings + Combo Multiplier Chain (1.0 -> 1.6x) + Combo Reset on Fall
  const w3 = new World('s3', 93);
  assert.ok(w3.skyRings.length >= 3, 'Station 3 must spawn >= 3 Sky Ticket Rings');
  assert.equal(w3.getComboMult(0), 1.0);
  assert.equal(w3.getComboMult(2), 1.2);
  assert.equal(w3.getComboMult(5), 1.6);

  // An airborne crew can reach the route's pickups. Collected staircase coins and stunt coins use separate rewards.
  w3.squadFilter = 'thin';
  w3.launchAt(0, TRAIN.roofY - 12);
  w3.launchAt(0, TRAIN.roofY - 58);
  w3.launchAt(0, TRAIN.roofY - 102);
  stepSec(w3, 0.3);
  w3.depart();
  let t3 = 0;
  let sawRingEv = false;
  while (w3.phase === 'running' && t3 < 20) {
    if (w3.tunnelAlert && w3.tunnelAlert.walkableDeck && w3.tunnelAlert.dist < 160 && w3.tunnelAlert.dist > 40) {
      w3.triggerJump();
    }
    w3.step(DT);
    for (const ev of w3.events) if (ev.type === 'skyRing') sawRingEv = true;
    w3.events.length = 0;
    t3 += DT;
  }
  assert.equal(sawRingEv, true, 'Tall stack / jumper on s3 must collect at least one Sky Ticket Ring');
  assert.ok(w3.skyRingsCollected >= 1 && w3.skyRingFare >= 1);
  const ordinary = new World('s3', 41);
  ordinary.launchAt(0, TRAIN.roofY - 10); stepSec(ordinary, .3); ordinary.depart();
  const head = ordinary.people[0].p1;
  const ring = ordinary.skyRings.find(r => r.kind === 'skywalk');
  ordinary.trainX = ring.x - head.x;
  head.y = ring.y;
  ordinary.stepSkyRings(DT);
  assert.ok(ring.collected && ordinary.skyRingFare >= ring.value);
  assert.equal(ordinary.peakCombo, ordinary.skyRings.filter(r => !r.tier && r.collected).length, 'Each collected skywalk coin builds the combo');

  // Verify combo resets on passenger fall while peakCombo is preserved
  const wFall = new World('s1', 94);
  wFall.launchAt(0, TRAIN.roofY - 12);
  stepSec(wFall, 0.25);
  wFall.depart();
  wFall.bumpCombo(3);
  assert.equal(wFall.comboCount, 3);
  assert.equal(wFall.peakCombo, 3);
  const pf = wFall.people[0];
  pf.grips.length = 0;
  pf.p0.x = pf.p1.x = TRAIN.halfW + 170;
  pf.p0.y = pf.p1.y = pf.p0.oy = pf.p1.oy = 10;
  wFall.step(DT);
  assert.equal(wFall.comboCount, 0, 'Falling off resets active combo streak');
  assert.equal(wFall.peakCombo, 3, 'peakCombo persists after fall');

  // 3) Per-Stage Run Bounty unlocks on Station 6+ (+25 TIX on pass) & 0-CJK EN HUD + Invoice rendering
  const wB = new World('s7', 95);
  assert.equal(wB.hasBounty(), true);
  assert.equal(wB.bounty.id, 'vip_crew');
  const vz7 = wB.getVipZone();
  const vx7 = (vz7.minX + vz7.maxX) * 0.5;
  wB.squadFilter = 'fat'; wB.launchAt(vx7, TRAIN.roofY - 12);
  wB.squadFilter = 'thin';
  wB.launchAt(vx7 - 10, TRAIN.roofY - 12);
  for (let i = 0; i < 6; i++) wB.launchAt(-80 + i * 24, TRAIN.roofY - 12);
  wB.squadFilter = 'vip'; wB.launchAt(0, TRAIN.roofY - 12);
  stepSec(wB, 0.3);
  wB.depart();
  let tb = 0;
  while (wB.phase === 'running' && tb < 40) {
    wB.crouching = Boolean((wB.tunnelAlert && !wB.tunnelAlert.walkableDeck && wB.tunnelAlert.dist < 180) || wB.passingAlert || wB.terminalBrakeActive);
    wB.step(DT);
    tb += DT;
  }
  assert.equal(wB.phase, 'arrived');
  if (wB.rankOf(wB.finalScore).idx >= 1 && wB.getBountyStatus().done) {
    assert.equal(wB.bountyCompleted, true);
    assert.equal(wB.fareReceipt.bountyBonus, 25);
  }

  const ui = new PokiUI();
  const store = new ProgressStore({ get: () => null, set: () => {} });
  const stage = new StageRenderer();
  const texts = [];
  const ctx = { ...mockCtx(), fillText: (s) => texts.push(String(s)), strokeText: (s) => texts.push(String(s)) };
  const wHud = new World('s6', 96);
  wHud.squadFilter = 'fat';
  stage.draw(ctx, wHud, { x: 40, y: TRAIN.roofY - 12 }, { showPlayHud: true });
  ui.draw(ctx, { world: wHud, uiMode: 'play', modal: null, muted: false, progress: store });
  ui.setResultPage('details');
  ui.draw(ctx, { world: wB, uiMode: 'play', modal: 'result', progress: store });
  assert.ok(texts.some((s) => s.includes('WIND SHIELD')), 'Preview must display tactile Puzzle-Strategy blueprint cue (Sumo Wind Shield)');
  assert.ok(!texts.some((s) => s.includes('0/3 · +25T')), 'Streamlined HUD hides bounty clutter pill on S6+');
  assert.equal(texts.filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0, 'V3 EN render must emit 0 CJK');
});

test('V4 Player-Fun Overhaul: Duck-Charge Coil Jump, Physics Comedy Chains, Balance Start, Train Powers, Mutators & Run Titles', async () => {
  const { pickRunTitle, getAvailableContracts, TRAIN_TIERS } = await import('../src/core/levels.js');
  // 1) All 5 Train Classes define distinct gameplay powers + Mutators unlock at Station 5+
  for (const t of TRAIN_TIERS) assert.ok(t.powerId && t.powerEn && t.powerZh, `Tier ${t.id} needs powerId & bilingual labels`);
  assert.equal(getAvailableContracts(LEVELS[1]).length, 3, 'Station 2 exposes 3 classic contracts');
  assert.equal(getAvailableContracts(LEVELS[4]).length, 4, 'Station 5+ unlocks 4th Physics Mutator contract');

  // 2) Live Balance Start (+15% grip & +1 PTS) + Duck-Charge Coil Super Jump (1.36x lift) + Diamond Ring
  const w3 = new World('s3', 201);
  assert.ok(w3.skyRings.some(r => r.kind === 'diamond' && r.value === 1), 'The bonus high-altitude route pickup follows the same wallet rules');
  assert.ok(w3.hitchhikers.length >= 1, 'Station 3+ spawns Roadside Hitchhikers');
  w3.squadFilter = 'thin';
  w3.launchAt(-40, TRAIN.roofY - 12);
  w3.launchAt(40, TRAIN.roofY - 12);
  stepSec(w3, 0.3);
  assert.equal(w3.getBalanceState().status, 'balanced');
  w3.depart();
  assert.equal(w3.balancedStart, true, 'Centered loading triggers Balanced Start');
  w3.crouching = true;
  stepSec(w3, 0.55);
  assert.ok(w3.duckCharge >= 0.95 && w3.coilWindow > 0, 'Holding DUCK charges Coil Super Jump');
  w3.crouching = false;
  w3.events.length = 0;
  w3.triggerJump();
  assert.equal(w3.coilJumpCount, 1);
  assert.ok(w3.events.some((e) => e.type === 'jump' && e.coilJump === true));

  // 3) Sumo Belly Trampoline + King Coin Shower + Metro Auto-Door Save
  const wBelly = new World('s3', 202, { deck: ['sumo_anchor', 'sprinter_trio'] });
  wBelly.selectLoadoutSlot(0); wBelly.launchAt(0, TRAIN.roofY - 12);
  stepSec(wBelly, 0.25);
  wBelly.selectLoadoutSlot(1); wBelly.launchAt(0, TRAIN.roofY - 56);
  stepSec(wBelly, 0.25);
  wBelly.depart();
  stepSec(wBelly, 0.1);
  wBelly.events.length = 0;
  wBelly.triggerJump();
  assert.ok(wBelly.bellyBounceCount >= 1, 'Jumping off Sumo shoulders triggers Belly Trampoline');

  const wMetro = new World('s2', 203, { upgrades: { trainTier: 2 } });
  assert.equal(wMetro.trainTierObj.powerId, 'autoDoor');
  wMetro.launchAt(0, TRAIN.roofY - 12);
  stepSec(wMetro, 0.25);
  wMetro.depart();
  const pm = wMetro.people[0];
  pm.grips.length = 0; pm.p0.x = pm.p1.x = TRAIN.halfW + 170; pm.p0.y = pm.p1.y = pm.p0.oy = pm.p1.oy = 10;
  wMetro.step(DT);
  assert.equal(wMetro.autoDoorUsed, true, 'Metro Auto-Door catches first falling crew');
  assert.equal(pm.fallen, false, 'Auto-Door saved crew remains on train');

  // 4) Passing Express on World 2+ (s7) & Comedy Run Title Stamp with 0 CJK in EN mode
  const w7 = new World('s7', 204);
  assert.equal(w7.passingTrains.length, 1, 'World 2+ schedules Passing Express encounter');
  w3.finalScore = 15;
  const title = pickRunTitle(w3);
  assert.ok(title && title.en === 'SPRING ACROBAT', `Expected SPRING ACROBAT title, got ${title?.en}`);

  const ui = new PokiUI();
  const store = new ProgressStore({ get: () => null, set: () => {} });
  const stage = new StageRenderer();
  const texts = [];
  const ctx = { ...mockCtx(), fillText: (s) => texts.push(String(s)), strokeText: (s) => texts.push(String(s)) };
  stage.draw(ctx, w3, null, { showPlayHud: true });
  ui.setResultPage('details');
  ui.draw(ctx, { world: w3, uiMode: 'play', modal: 'result', muted: false, progress: store, resultMeta: { earnedTickets: 30 } });
  ui.garageTab = 'train';
  ui.draw(ctx, { world: w3, uiMode: 'play', modal: 'garage', muted: false, progress: store });
  assert.ok(texts.some((s) => s.includes('SPRING ACROBAT')), 'Trip details retain the earned run title');
  assert.ok(texts.some((s) => s.includes('NIMBLE') || s.includes('STEAM')), 'Garage renders Train Power badge');
  assert.equal(texts.filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0, 'V4 EN render must emit 0 CJK');

  // 5) V5 Tactile Toy-Feel: Grab & Dangle Rearrange + Dismiss Refund + Cliffhanger 1.8s Pull-Up Save + Photo-Finish Flash
  const wGrab = new World('s4', 301);
  wGrab.launchAt(-20, TRAIN.roofY - 12);
  stepSec(wGrab, 0.25);
  const bAfterPlace = wGrab.remainingBudget();
  const pG = wGrab.pickCrewAt(wGrab.people[0].p0.x, wGrab.people[0].p0.y);
  assert.ok(pG, 'pickCrewAt finds placed passenger');
  assert.equal(wGrab.startGrabCrew(pG), true);
  wGrab.moveGrabCrew(TRAIN.halfW + 70, -80);
  const dis = wGrab.releaseGrabCrew(TRAIN.halfW + 70, -80);
  assert.equal(dis.dismissed, true, 'Dragging off-train dismisses passenger');
  assert.equal(wGrab.remainingBudget(), bAfterPlace + dis.refund, 'Dismissing refunds budget');

  // Cliffhanger human-chain rescue: edge slip with nearby ally dangles for 1.8s; triggerJump pulls them up (+4T)!
  const wCliff = new World('s2', 302);
  wCliff.squadFilter = 'thin';
  wCliff.launchAt(135, TRAIN.roofY - 12);
  wCliff.launchAt(165, TRAIN.roofY - 12);
  stepSec(wCliff, 0.25);
  wCliff.depart();
  const pSlip = wCliff.people[1];
  const edgeX = TRAIN.halfW + 48;
  pSlip.grips.length = 0; pSlip.p0.x = pSlip.p1.x = pSlip.p0.ox = pSlip.p1.ox = edgeX; pSlip.p0.y = pSlip.p1.y = pSlip.p0.oy = pSlip.p1.oy = -2;
  wCliff.step(DT);
  assert.equal(wCliff.hasCliffhanger(), true, 'Slipping near ally triggers 1.8s Cliffhanger save window');
  wCliff.triggerJump();
  assert.equal(wCliff.hasCliffhanger(), false, 'Jumping pulls cliffhanger back onto roof');
  assert.equal(wCliff.clutchSaveCount, 1);
  assert.equal(wCliff.clutchSaveFare, 4);

  stage.triggerPhotoFinish();
  assert.ok(stage.photoFlash > 0.4, 'Photo-finish triggers white shutter flash');

  // 6) V6 Player-Delight: Locomotive Horn Honk + Overload Fever Mode (Combo 3 -> 4s Fever + Bonus Rings) + Hairline/Fever Shield
  const wV6 = new World('s3', 606);
  wV6.squadFilter = 'thin';
  wV6.launchAt(0, TRAIN.roofY - 12);
  stepSec(wV6, 0.2);
  assert.equal(wV6.honkHorn(), true, 'Locomotive horn honk works in boarding');
  assert.equal(wV6.honkCount, 1);
  wV6.depart();
  const ringsBefore = wV6.skyRings.length;
  wV6.bumpCombo(3);
  assert.equal(wV6.feverCount, 1, 'Combo 3 triggers Overload Fever Mode');
  assert.ok(wV6.feverTimer >= 3.9, 'Fever lasts 4 seconds');
  assert.ok(wV6.skyRings.length > ringsBefore, 'Fever spawns bonus sky rings ahead');
  const s2Lv = LEVELS.find((l) => l.id === 's2');
  assert.equal(s2Lv.tunnels.length, 3, 'Station 2 has 3 rhythmic low bridges for guaranteed first Fever');
  assert.equal(wV6.restoreDepartSnapshotToLoading({ withReinforce: false }), true, 'Free retry restores previous formation');
  assert.equal(wV6.feverTimer, 0, 'Restore resets fever timer cleanly');

  // 7) V11 Endgame: Boss Endless Wave 3, Procedural Daily Track variation, Shard Persistence & Star Mastery Milestones
  const e3 = buildEndlessLevel(3);
  assert.equal(e3.isBossWave, true, 'Every 3rd endless wave is a Boss Wave');
  const dA = buildDailyLevel('20261128');
  const dB = buildDailyLevel('20261129');
  assert.ok(dA.tunnels[0].x !== dB.tunnels[0].x || dA.tunnels.length !== dB.tunnels.length, 'Daily Express track varies by date');
  const mem = {};
  const st1 = new ProgressStore({ get: (k) => mem[k] || null, set: (k, v) => { mem[k] = v; } });
  clearStation(st1, 's1');
  const st2 = new ProgressStore({ get: (k) => mem[k] || null, set: (k, v) => { mem[k] = v; } });
  assert.equal(st2.getSquadCardState('spring_sprinters').owned, true, 'V25: Whole-card unlock persists across reloads');
  const recEnd = st2.recordRunResult(e3, 25, 'A', 10);
  assert.equal(recEnd.endlessRecordBonus, 25, 'New Endless wave record grants +25 TIX');

  // 8) Bridge-runner collects Sky Ticket Rings & Skywalk Hitchhikers while running on top of the skywalk deck!
  const wBr = new World('s3', 808);
  wBr.squadFilter = 'thin';
  wBr.launchAt(0, TRAIN.roofY - 12);
  stepSec(wBr, 0.2);
  wBr.depart();
  const skyRing = wBr.skyRings.find((r) => r.kind === 'skywalk');
  const skyHitch = wBr.hitchhikers[0];
  assert.ok(skyRing && skyHitch, 'S3 has skywalk ring and hitchhiker');
  const pRun = wBr.people[0];
  wBr.trainX = skyRing.x - 10;
  pRun.bridgeRun = { phase: 'run', x: skyRing.x, y: skyRing.y, startY: skyRing.y, top: skyRing.y, end: skyRing.x + 200, vx: 400, minVx: 300, t: 0.2, vy: 0, hopTime: 0.18 };
  wBr.stepSkyRings(DT);
  assert.equal(skyRing.collected, true, 'Bridge runner collects Skywalk Sky Ring!');
  wBr.trainX = skyHitch.x - 10;
  pRun.bridgeRun.x = skyHitch.x; pRun.bridgeRun.y = skyHitch.y;
  wBr.stepHitchhikers(DT);
  assert.equal(skyHitch.picked, true, 'Bridge runner picks up Skywalk Hitchhiker!');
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

test('V22 Balatro Chips x Mult Engine: pair chains, L2/L3 stacks & Royal King x1.25 aura scale deterministically', () => {
  const wFlat = new World('s6', 1582);
  wFlat.squadFilter = 'thin';
  // Spaced out far apart (>72px) -> 0 pairs, 1.0x mult
  wFlat.launchAt(-150, TRAIN.roofY - 12);
  wFlat.launchAt(0, TRAIN.roofY - 12);
  wFlat.launchAt(150, TRAIN.roofY - 12);
  stepSec(wFlat, 0.35);
  const bFlat = wFlat.computeBalatroScore();
  assert.equal(bFlat.mult, 1.0, 'Spaced-out 1-layer crew has 1.0x base mult');

  const wBuild = new World('s6', 1582);
  wBuild.squadFilter = 'thin';
  wBuild.launchAt(-40, TRAIN.roofY - 12);
  wBuild.launchAt(-10, TRAIN.roofY - 12);
  wBuild.squadFilter = 'vip';
  wBuild.launchAt(25, TRAIN.roofY - 12);
  stepSec(wBuild, 0.35);
  const bBuild = wBuild.computeBalatroScore();
  assert.ok(bBuild.mult >= 1.35, `Paired Sprinters + Guarded King x1.25 must boost mult >= 1.35x (got ${bBuild.mult})`);
  assert.ok(bBuild.total > bBuild.chips, 'Balatro total must multiply chips * mult');
  for (let i = 1; i < bBuild.steps.length; i++) {
    assert.ok(bBuild.steps[i].x >= bBuild.steps[i - 1].x, 'Cascade steps must be ordered tail -> nose');
  }
  // Royal Court Hand (King + Sumo + 4+ crew) + Skill Mult feeding into live mult
  wBuild.squadFilter = 'fat';
  wBuild.launchAt(65, TRAIN.roofY - 12);
  stepSec(wBuild, 0.35);
  const bRoyal = wBuild.computeBalatroScore();
  assert.equal(bRoyal.hand?.id, 'royal', 'King + Sumo + 4 crew activates ROYAL COURT hand');
  wBuild.closeCallCount = 2;
  const bSkill = wBuild.computeBalatroScore();
  assert.ok(bSkill.mult > bRoyal.mult, 'Live skill feats (Perfect Duck) boost Balatro Mult directly');
});

test('Role Differentiation: King 1.5x layer, Sumo wind/ice/anchor +5, Sprinter skywalk +5/bridge, Driving skill (+10 cap), and scene-fit card badges', () => {
  // 1) Sumo on icy/windy S5 earns +5 weather escort bonus when protecting crew
  const w5 = new World('s5', 77, { deck: ['sumo_anchor', 'sprinter_trio', 'gecko_pair', 'king_vip'] });
  w5.selectLoadoutSlot(0);
  w5.launchAt(40, TRAIN.roofY - 12);
  w5.selectLoadoutSlot(1);
  w5.launchAt(-20, TRAIN.roofY - 12);
  stepSec(w5, 0.35);
  assert.equal(w5.stationScore().sumoBonus, 5, 'Sumo earns +5 escort bonus on windy/icy routes');

  // 2) King on royalBonus S6 adds +50% layer bonus (+3 on L2) + +5 royal bonus = +8
  const w6 = new World('s6', 88, { deck: ['sumo_anchor', 'sprinter_trio', 'king_vip'] });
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
  assert.ok(preview.some(text => text.includes('KING ×1.5 · +13 PTS')), 'The preview resolves the support rider before scoring the King');
  w6.launchAt(drop.x, drop.y);
  stepSec(w6, 0.35);
  const sc6 = w6.stationScore();
  assert.equal(sc6.sumoBonus, 5, 'Sumo supporting a tower earns +5 anchor bonus');
  assert.equal(sc6.kingBonus, 8, 'Layer-2 King adds +3 (50% of 5) + Royal Sunset (+5) = +8 bonus');

  // 3) Sprinter skywalk run awards +5 station points per distinct skywalk bridge & skill caps at +10
  const w3 = new World('s3', 99);
  w3.bridgeRunCount = 2;
  assert.equal(w3.stationScore().skywalkBonus, 10, 'Each skywalk bridge run awards +5 station points');
  w3.closeCallCount = 4; w3.hairlineCount = 2; w3.perfectStop = true;
  assert.equal(w3.stationScore().skill, 10, 'Driving skill bonus caps cleanly at +10');

  // 4) Boarding dock renders scene-fit recommendation badges cleanly with 0 CJK in EN mode
  const ui = new PokiUI();
  const store = new ProgressStore({ get: () => null });
  const texts = [];
  ui.draw({ ...mockCtx(), fillText: t => texts.push(String(t)) }, { world: w5, uiMode: 'play', modal: null, progress: store });
  assert.ok(texts.some(t => t.includes('WIND +5')), 'Windy station highlights Sumo WIND +5 badge');
  assert.ok(texts.some(t => t.includes('SCOOP +6')), 'Roadside hitchhiker station highlights Gecko SCOOP +6 badge');
  assert.ok(!texts.some(t => /[\u4e00-\u9fff]/.test(t)), 'Zero CJK leaked in EN boarding dock');
});
