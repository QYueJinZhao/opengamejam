import test from 'node:test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { LEVELS, WORLDS, PASSENGER_META, SQUAD_CARDS, SQUAD_CARD_LIST, TRAIN_SKINS, RIDER_SKINS, stationReward, DECK_MAX, STATION_CARD_REWARDS, buildEndlessLevel, buildDailyLevel, pickRunTitle } from '../src/core/levels.js';
import { World, DT, TRAIN, TRAIN_ANCHORS, layerPoints } from '../src/core/physics.js';
import { stationMechanics, counterForRole } from '../src/core/formations.js';
import { COIN_TYPES, routeCoinBudget } from '../src/core/coins.js';
import { drawPortrait, StageRenderer, ORIGIN_X, GROUND_Y } from '../src/core/render.js';
import { ImpactDirector } from '../src/core/director.js';
import { SCENE_STAMPS, SceneCamera, sceneStampsAtArrival } from '../src/core/highlights.js';
import { setLang } from '../src/core/i18n.js';
import { ProgressStore } from '../src/core/progress.js';
import { PokiBridge } from '../src/platform/poki_sdk.js';
import { PokiUI } from '../src/platform/ui_poki.js';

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
  assert.equal(store.chapterGate().missing, 1);
  assert.ok(play(3, 'S').unlockedNext);
  for (let n = 7; n <= 12; n++) play(n, n < 10 ? 'S' : 'B');
  assert.equal(store.chapterGate().required, 7);
  assert.ok(!store.isLevelUnlocked(12));
  assert.ok(play(10, 'S').unlockedNext);
  assert.deepEqual(store.getActiveDeckForLevel(LEVELS[12]), SQUAD_CARD_LIST.map(card => card.id));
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

test('Removed combo controls stay out of both modes, and the garage is reachable from an arrival', () => {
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
  assert.equal(w.stationScore().crew, 8);
  const top = board(0, midA);
  assert.equal(w.stationScore().crew, 13);
  assert.ok(w.depart());
  assert.equal(top.boardingLayer, 3);
  midB.fallen = true;
  assert.equal(w.stationScore().crew, 10);
  const ring = w.skyRings.find(r => r.tier === 3);
  ring.coinType = 'star'; ring.collected = true; ring.carrier = top.id;
  assert.equal(w.stationScore().gold, 0);
  w.settleTowerCoins();
  assert.equal(w.stationScore().gold, COIN_TYPES.star.points);
  assert.equal(w.stationScore().total, 10 + COIN_TYPES.star.points);
});

test('A Sumo can stack on another Sumo, and each rider from the fifth layer up earns exactly 9', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 8, 20].map(layerPoints), [1, 3, 5, 7, 9, 9, 9, 9]);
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
  assert.equal(w.stationScore().crew, 4);
  for (let i = 3; i <= 6; i++) top = board(0, top);
  assert.deepEqual(w.stationScore().layers, [1, 1, 1, 1, 1, 1]);
  assert.equal(w.stationScore().crew, 34);
  assert.ok(w.depart());
  w.people.forEach(rider => { rider.fallen = rider !== top; });
  top.boardingLayer = 8;
  assert.deepEqual(w.stationScore().layers, [0, 0, 0, 0, 0, 0, 0, 1]);
  assert.equal(w.stationScore().crew, 9);
});

test('Rare coins obey the route budget and every coin brought home scores at its full denomination', () => {
  const gemHeights = new Set();
  for (const level of [...LEVELS, buildDailyLevel('20261129'), buildEndlessLevel(3)]) {
    const a = new World(level, 10), b = new World(level, 97);
    assert.deepEqual(a.skyRings.map(r => r.coinType), b.skyRings.map(r => r.coinType));
    const gems = a.skyRings.filter(r => r.coinType === 'gem').length;
    const stars = a.skyRings.filter(r => r.coinType === 'star').length;
    if (level.routeCoins) assert.deepEqual([a.skyRings.length, gems, stars],
      [level.routeCoins.count, level.routeCoins.gems, level.routeCoins.stars], level.id + ' authored denominations');
    else assert.ok(gems <= 1 && stars <= 2);
    const totalScenePts = a.skyRings.reduce((sum, r) => sum + COIN_TYPES[r.coinType].points, 0);
    assert.ok(totalScenePts <= routeCoinBudget(level), level.id + ' exceeded the route coin budget');
    for (const r of a.skyRings) {
      assert.ok(COIN_TYPES[r.coinType]); assert.equal(r.value, 1);
      if (r.tier && r.coinType === 'gem') gemHeights.add(r.tier);
    }
    a.phase = 'running';
    for (let i = 0; i < 9; i++) {
      a.feverTimer = 0;
      a.bumpCombo(3);
    }
    const placedPoints = a.skyRings.reduce((sum, coin) => sum + COIN_TYPES[coin.coinType].points, 0);
    assert.ok(placedPoints <= routeCoinBudget(level), level.id + ' combo coins still fit the placement budget');
  }
  assert.ok(gemHeights.size >= 3, 'The rare coin appears on several different rows');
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
  assert.equal(team.bankedRouteCoins(), team.skyRings.length);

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
  assert.deepEqual(paid(), [9, 1]);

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
  assert.deepEqual(paid(), [9, 1]);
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


  assert.equal(w.departSnapshot.people.length, 1);
  assert.ok(w.restoreDepartSnapshotToLoading());
  assert.equal(w.remainingPopulation(), population - 1);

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
  assert.deepEqual([w.onBoardCount(), w.remainingPopulation()], [2, 8]);

  assert.ok(w.launchAt(-90, -170, 0, { free: true }));
  stepSec(w, 0.3);
  const gift = w.people.at(-1);
  assert.ok(w.startGrabCrew(gift));
  assert.ok(w.releaseGrabCrew(-60, 12).parked);
  assert.ok(w.depart());
  assert.deepEqual([w.departCount, w.remainingPopulation()], [2, 8]);
});

test('Waystation floor placement, dismissal and undo preserve all population slots', () => {
  const w = new World('s4', 1097, { deck: ['sprinter_trio', 'sumo_anchor'] });
  const budget = w.remainingPopulation();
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
  assert.equal(w.releaseGrabCrew(TRAIN.halfW + 70, -80).refund, 1);
  assert.equal(w.undoLastBatch(), 1);
  assert.equal(w.remainingPopulation(), budget);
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

test('Express mail rewards a high catch and a complete duck', () => {
  const flat = boardMailCrew('s1', false);
  assert.deepEqual(rideMail(flat, 'idle'), ['mailMiss']);
  assert.equal(flat.mail.state, 'missed');

  const idle = boardMailCrew('s1');
  assert.deepEqual(rideMail(idle, 'idle'), ['mailCatch', 'mailDrop']);
  assert.equal(idle.mail.state, 'snagged');
  const early = boardMailCrew('s1');
  assert.deepEqual(rideMail(early, 'early'), ['mailMiss']);
  assert.equal(early.mail.state, 'ducked');

  assert.ok(idle.restoreDepartSnapshotToLoading());
  assert.equal(idle.mail.state, 'waiting');
  assert.equal(idle.mail.carrier, null);
  assert.deepEqual(rideMail(idle, 'timed'), ['mailCatch', 'mailClear']);
  assert.equal(idle.mail.state, 'delivered');
  assert.ok(idle.people.some(p => !p.fallen && p.id === idle.mail.carrier));
  assert.equal(idle.scoreReceipt.mail, 10);
  assert.equal(idle.finalScore, idle.scoreReceipt.crew + idle.scoreReceipt.gold + idle.scoreReceipt.skill + idle.scoreReceipt.mail);
  const banked = idle.finalScore;
  idle.computeArrivalBreakdown();
  assert.equal(idle.finalScore, banked);
});

test('A parcel survives timed ducks through both gates and a jump onto the long yellow skywalk', () => {
  for (const [id, gates] of [['s2', 2]]) {
    const world = boardMailCrew(id);
    const ui = new PokiUI(), ctx = mockCtx();
    const progress = new ProgressStore({ get: () => null, set() {} });
    let drewAfterLastBridge = false;
    const events = rideMail(world, 'timed', w => {
      const alert = w.tunnelAlert;
      if (id === 's2' && alert?.walkableDeck && alert.dist > 28 && alert.dist <= (alert.jumpAt ?? 125) && !w.jumpCooldown) w.triggerJump();
      if (!drewAfterLastBridge && w.mail.passed === gates && !w.tunnelAlert) {
        ui.draw(ctx, {world: w, uiMode: 'play', modal: null, muted: false, progress});
        drewAfterLastBridge = true;
      }
    });
    assert.ok(drewAfterLastBridge, 'The live HUD draws on open track after the last mail gate');
    assert.equal(events.filter(e => e === 'mailCatch').length, 2);
    assert.equal(events.filter(e => e === 'mailClear').length, gates + 1);
    assert.equal(world.scoreReceipt.mail, 20);
    assert.equal(world.mail.passed, gates);
    assert.equal(world.mail.state, 'delivered');
  }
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
  assert.equal(lost.finalScore, lost.scoreReceipt.crew + lost.scoreReceipt.gold + lost.scoreReceipt.skill);
});

test('Campaign coin staircases fit clear track, with one through five coins and rising heights', () => {
  for (const route of LEVELS) {
    const world = new World(route, 21);
    const stairs = world.skyRings.filter(ring => ring.kind === 'stairs');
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
    const afterCoins = w.level.tunnels.find(t => !t.walkableDeck && t.x > w.level.coinStairsX);
    assert.ok(afterCoins, 'Station 2 has a low bridge after the coin staircase');
    let bankedEvent = 0;
    for (let frame = 0; w.phase === 'running' && frame < 3600; frame++) {
      const alert = w.tunnelAlert;
      w.crouching = Boolean(alert && !alert.walkableDeck && alert.dist <= 175);
      w.step(DT);
      for (const event of w.drainEvents()) if (event.type === 'bridgeBank') bankedEvent += event.count;
    }
    assert.equal(w.phase, 'arrived');
    assert.equal(bankedEvent, 12);
    assert.ok(w.bankedTowerCoins() >= 12);
    assert.equal(w.carriedTowerCoins(), 0);
    assert.ok(w.restoreDepartSnapshotToLoading());
    assert.equal(w.carriedTowerCoins(), 0);
    assert.equal(w.skyRingFare, 0);
    assert.equal(w.bridgeBank, null);
  }
});

test('A running restart restores exactly the departure population and crew', () => {
  const w = boardTower(3, 's4');
  const budget = w.populationLeft, cap = w.maxPopulation();
  const ids = w.people.map(p => p.id);
  assert.ok(w.depart());
  assert.equal(w.populationLeft,budget);
  assert.ok(w.restoreDepartSnapshotToLoading());
  assert.equal(w.populationLeft, budget);
  assert.equal(w.maxPopulation(), cap);
  assert.deepEqual(w.people.map(p => p.id), ids);
  assert.ok(w.depart());
});

test('Five equal crews earn 1, 3, 6, 10 or 15 staircase coins by height when the tower ducks in time', () => {
  for (let layers = 1; layers <= 5; layers++) {
    const {world, peakHeld} = rideTower(layers, 'timed');
    const earned = layers * (layers + 1) / 2;
    assert.equal(world.bankedTowerCoins(), earned);
    assert.equal(world.skyRings.filter(r => r.tier && r.lost).length, 0);
    assert.equal(peakHeld, Math.max(0, earned - 3));
    assert.equal(world.finalCount, 5);
    assert.equal(world.carriedTowerCoins(), 0);
    const score = world.stationScore().total;
    world.computeArrivalBreakdown();
    assert.equal(world.stationScore().total, score, 'A second read must not award the same coins twice');
  }
});

test('A bridge knocks only unbanked gold out of the hit riders. A retry rebuilds all pickups.', () => {
  const {world, peakHeld} = rideTower(5, 'idle');
  assert.equal(peakHeld, 12);
  assert.equal(world.bankedTowerCoins(), 3);
  assert.equal(world.skyRings.filter(r => r.tier && r.lost).length, 12);
  assert.ok(world.restoreDepartSnapshotToLoading());
  assert.equal(world.skyRingFare, 0);
  assert.ok(world.skyRings.every(r => !r.collected && !r.carrier && !r.lost));
  const early = rideTower(5, 'early').world;
  assert.ok(early.bankedTowerCoins() < 6);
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
  assert.equal(w.bankWaystation(),2);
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

test('S8 climbs a real hill between bridges without a supply offer', () => {
  const w = new World('s8');
  assert.ok(w.launchAt(111, TRAIN.roofY - 12));
  const left = w.remainingPopulation();
  assert.ok(w.depart());
  let climbed = false;
  for (let i = 0; i < 6500 && w.phase !== 'arrived'; i++) {
    assert.equal(w.supplyOffer(), null);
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
    assert.deepEqual(ui.hitboxes.map(b => b.id).filter((_, i) => i !== 1), [expected, ...(expected === 'open_stations' ? [] : ['open_stations']), 'open_garage']);
    assert.equal(ui.hitboxes.filter(b => b.primary).length, 1);
    ui.moveResultFocus(1);
    assert.equal(ui.hitboxes[ui.resultFocus].id,
      passed ? level.isEndless ? 'start_endless' : 'retry' : 'adjust_formation');
  }
});

test('Campaign population follows the authored curve and all four roles consume one place each', () => {
  assert.deepEqual(LEVELS.map(level => level.maxPop), [10, 11, 12, 13, 14, 15, 15, 16, 16, 17, 18, 19, 19, 20, 20, 21, 22, 23]);
  assert.equal(WORLDS.length, 3);
  assert.equal(DECK_MAX, 4);
  const world = new World('s10', 17);
  assert.deepEqual(world.runCards.map(slot => slot.typeId), ['thin', 'fat', 'acrobat', 'vip']);
  for (let index = 0; index < world.runCards.length; index++) {
    world.selectLoadoutSlot(index);
    const roof = world.people[0];
    const x = index === 3 ? roof.p1.x : -110 + index * 72;
    const y = index === 3 ? roof.p1.y - 48 : TRAIN.roofY - 12;
    assert.equal(world.launchAt(x, y), 1);
    assert.equal(world.remainingPopulation(), 16 - index);
    stepSec(world, 0.3);
  }
  assert.equal(world.undoLastBatch(), 1);
  assert.equal(world.remainingPopulation(), 14);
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

test('Retry restores the reserved population and grants no invincibility shield', () => {
  const w = new World('s6', 77);
  w.squadFilter = 'fat'; w.launchAt(40, TRAIN.roofY - 12);
  w.squadFilter = 'thin'; w.launchAt(10, TRAIN.roofY - 12); w.launchAt(70, TRAIN.roofY - 12);
  stepSec(w, 0.35);
  const seatsBefore = w.maxPopulation();
  const leftBefore = w.remainingPopulation();
  w.depart();
  stepSec(w, 2.0);
  assert.equal(w.restoreDepartSnapshotToLoading(), true);
  assert.equal(w.phase, 'loading');
  assert.equal(w.gear.superGrip, false);
  assert.equal(w.gear.airbagCharges, 0);
  assert.equal(w.maxPopulation(), seatsBefore);
  assert.equal(w.remainingPopulation(), leftBefore);
  assert.equal(w.onBoardCount(), 3);
});

test('Clean ducking reports only the driving points actually credited', () => {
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
  const skills = w.drainEvents().filter(event => ['closeCall', 'hairline', 'perfectStop'].includes(event.type));
  assert.equal(skills.reduce((sum, event) => sum + event.bonus, 0), w.scoreReceipt.skill);
  assert.ok(skills.every(event => event.bonus <= (event.type === 'closeCall' ? 3 : 4)));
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

  for (const tab of ['paint', 'chars', 'stamps']) {
    ui.garageTab = tab;
    ui.draw(c, { world: w, uiMode: 'play', modal: 'garage', muted: false, progress: store });
    if (tab === 'chars') {
      assert.equal(new Set(ui.hitboxes.filter((b) => b.id === 'focus_crew').map((b) => b.cardId)).size, 4);
      assert.equal(ui.hitboxes.filter((b) => b.id === 'offer_star_upgrade').length, 0);
      assert.equal(ui.hitboxes.filter((b) => b.id === 'buy_squad_card').length, 0);
    } else if (tab === 'stamps') {
      assert.equal(ui.hitboxes.filter(b => b.id === 'focus_stamp').length, 10);
    }
  }
  ui.draw(c, { world: w, uiMode: 'play', modal: 'stations', muted: false, progress: store });
  w.finalCount = 15; w.finalScore = w.level.targets[0];
  const result = { world: w, uiMode: 'play', modal: 'result', muted: false, progress: store, resultMeta: { earnedGold: 25, unlockedCard: 'king_vip' } };
  ui.beginResult(result.resultMeta);
  ui.draw(c, result);
  assert.equal(ui.hitboxes.length, 0);
  ui.skipResult();
  ui.draw(c, result);
  assert.deepEqual(ui.hitboxes.map(b => b.id), ['next_level', 'retry', 'open_stations', 'open_garage']);
  assert.ok(ui.hitboxes[0].primary);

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
  assert.ok(early.includes('ARRIVED LAYERS') && !early.includes('COINS COLLECTED') && !early.includes('GRADE'));
  const total = at(0.53);
  assert.ok(total.includes('COINS COLLECTED') && total.includes('TOTAL SCORE') && !total.includes('GRADE'));
  assert.ok(total.includes('ROLE TRICKS') && total.includes('EXPRESS MAIL') && total.includes('DRIVING SKILL'));
  assert.ok(total.includes(w.scoreReceipt.routeCoins + ' / ' + w.scoreReceipt.routeMax));
  const stamped = at(0.72);
  assert.ok(stamped.includes('GRADE') && stamped.includes(w.rankOf(w.finalScore).name));
  assert.ok(!stamped.some(text => text.startsWith('LOOKS GOLD +')));
  const payout = at(0.93);
  const paid = Number(payout.find(text => text.startsWith('LOOKS GOLD +')).slice('LOOKS GOLD +'.length));
  assert.ok(paid > 0 && paid < 28);
  assert.ok(payout.includes('Balance ' + (70 + paid)));
  assert.equal(ui.hitboxes.length, 0);
  const settled = at(ui.resultDoneAt + 0.01);
  assert.ok(settled.includes('LOOKS GOLD +28') && settled.includes('Balance 98'));
  assert.ok(ui.hitboxes.some(box => box.id === 'open_garage'));

  w.finalScore = 0;
  ui.beginResult();
  const failed = at(0.2);
  assert.ok(!failed.includes('SAME CREW AGAIN') && !failed.includes('GRADE'));
  ui.skipResult();
  const skipped = at(ui.resultAge);
  assert.ok(skipped.includes('SAME CREW AGAIN') && skipped.includes('ADJUST CREW'));
  assert.ok(skipped.includes(w.level.targets[0] + ' PTS TO B'));
  assert.equal(ui.stampPending, false);
  assert.equal(ui.awardPending, false);
});

test('3-World 18-Station Campaign, Low-Gravity Cyber Physics & Deterministic Daily Express', () => {
  // World 2 & 3 biomes and Low-G flag
  assert.equal(LEVELS[6].biome, 'lava');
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
    assert.ok(SS < lv.referenceScore, `${lv.id}: the reference is a stretch goal above SS`);
    assert.ok(B < A && A < S && S < SS, `${lv.id}: targets must strictly increase`);
  }

  // Snapshot restore preserves the unused population.
  const w2 = new World('s2', 99);
  w2.squadFilter = 'thin';
  for (let i = 0; i < 6; i++) w2.launchAt(-80 + i * 24, TRAIN.roofY - 12);
  assert.equal(w2.remainingPopulation(), 5);
  w2.depart();
  stepSec(w2, 0.5);
  assert.equal(w2.restoreDepartSnapshotToLoading(), true);
  assert.equal(w2.remainingPopulation(), 5, 'Retry keeps precisely the unused population');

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

test('An active Acrobat opens the centre roof gap, scores once and preserves the slot across a retry', () => {
  const w=new World('s9',109,{deck:['gecko_pair','sprinter_trio']});
  w.selectLoadoutSlot(1);
  assert.equal(w.launchAt(0,TRAIN.roofY-10),0);
  w.selectLoadoutSlot(0); assert.equal(w.launchAt(0,TRAIN.roofY-48),1);
  stepSec(w,.28);
  assert.equal(w.stationScore().gapBonus,8);
  const t=w.people[0]; w.selectLoadoutSlot(1);
  assert.ok(w.launchAt(t.p1.x,t.p1.y-48)); stepSec(w,.28);
  assert.equal(w.passengerLayer(w.people[1]),2);
  w.depart(); assert.ok(w.restoreDepartSnapshotToLoading());
  assert.equal(w.stationScore().gapBonus,8);
});

test('A retry restores Sumo and the exact population', () => {
  const world = new World('s15', 17);
  world.squadFilter = 'fat';
  world.launchAt(110, TRAIN.roofY - 12);
  stepSec(world, 0.34);
  assert.ok(world.depart());
  assert.ok(world.restoreDepartSnapshotToLoading());
  assert.equal(world.remainingPopulation(), world.level.maxPop - 1);
  assert.equal(world.people[0].typeId, 'fat');
  assert.equal(world.runCards.length, 4);
});

test('Live boarding score and fall-loss events use the deployed riders', () => {
  const w4 = new World('s4', 21, { deck: ['sprinter_trio', 'sumo_anchor'] });
  assert.equal(w4.stationScore().crew, 0);
  w4.selectLoadoutSlot(0);
  assert.equal(w4.launchAt(-60, TRAIN.roofY - 12), 1);
  assert.equal(w4.launchAt(60, TRAIN.roofY - 12), 1);
  stepSec(w4, 0.25);
  assert.equal(w4.stationScore().crew, 2);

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
  assert.equal(w4.stationScore().crew, 1);
  assert.equal(w4.arrivalTip(), 'fall');

  assert.equal(w4.requestSupplyStop(),false);
  assert.equal(w4.resupply({resupplyBudget:4}),0);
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
  const w3 = new World('s2', 32);
  w3.launchAt(-30, TRAIN.roofY - 12); w3.launchAt(30, TRAIN.roofY - 12);
  stepSec(w3, 0.25);
  w3.depart();
  let t3 = 0;
  let sawTimingCue = false;
  while (w3.phase === 'running' && t3 < 15) {
    w3.step(DT);
    t3 += DT;
    if (w3.tunnelAlert && w3.tunnelAlert.walkableDeck && w3.tunnelAlert.dist <= 125) {
      const texts3 = [];
      const ctx3 = { ...mockCtx(), fillText: (s) => texts3.push(String(s)), strokeText: (s) => texts3.push(String(s)) };
      ui.draw(ctx3, { world: w3, uiMode: 'play', modal: null, muted: false, progress: store });
      assert.equal(ui.hitboxes.some((b) => b.id === 'jump'), true, 'Station 2 must expose JUMP');
      assert.equal(ui.hitboxes.some((b) => b.id === 'crouch'), true, 'Station 2 must expose DUCK');
      assert.ok(texts3.some((s) => s.includes('JUMP NOW!')), 'Urgent timing bar cue should switch to JUMP NOW!');
      assert.equal(texts3.filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0);
      sawTimingCue = true;
      break;
    }
  }
  assert.equal(sawTimingCue, true, 'Must reach Station 2 Skywalk alert timing window');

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
  // (b) Arrived HUD keeps its crew count, and details show the base fare in English
  const arrivedTexts = [];
  const ctxArr = { ...mockCtx(), fillText: (s) => arrivedTexts.push(String(s)), strokeText: (s) => arrivedTexts.push(String(s)) };
  ui.drawPlayHUD(ctxArr, w1, store, false, false, 0, 1280, false, false);
  assert.ok(arrivedTexts.includes('2/2'), 'Arrived HUD must display arrived/departed crew ratio');
  const invTexts = [];
  const ctxInv = { ...mockCtx(), fillText: (s) => invTexts.push(String(s)), strokeText: (s) => invTexts.push(String(s)) };
  ui.draw(ctxInv, { world: w2, uiMode: 'play', modal: 'result', progress: store });
  assert.ok(invTexts.some(text => text.startsWith('LOOKS GOLD +')));
  assert.ok(invTexts.includes('TOTAL SCORE'));
  assert.equal([...arrivedTexts, ...invTexts].filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0);

  // (c) Stations map shows the boarding tickets, Pause uses vector icon (no 🔊/🔇), Director is bilingual, and drop reticle renders cleanly
  const mapTexts = [];
  const ctxMap = { ...mockCtx(), fillText: (s) => mapTexts.push(String(s)), strokeText: (s) => mapTexts.push(String(s)) };
  ui.drawStationsModal(ctxMap, w1, store, 0, 1280);
  assert.ok(mapTexts.some((s) => s.includes('TICKETS')), 'Stations map should show TICKETS');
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

test('Sky coins score on pickup and a fall ends the action streak', () => {
  const w1 = new World('s1', 91);
  const firstGate = w1.level.tunnels[0];
  const stairs = w1.skyRings.filter(r => r.tier);
  assert.equal(stairs.length, 15);
  assert.ok(stairs.every(r => r.x > w1.level.mailX && r.x < firstGate.x));
  const fullRoute = new World({ ...w1.level, coinPointBudget: 32 }, 91);
  assert.equal(fullRoute.skyRings.filter(r => !r.tier && r.x > firstGate.x + firstGate.len).length, 2);
  // 2) Sky Ticket Rings + Action Streak Reset on Fall
  const w3 = new World('s3', 93);
  assert.ok(w3.skyRings.length >= 3, 'Station 3 must spawn >= 3 Sky Ticket Rings');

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
  const ordinary = new World('s2', 41);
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

});

test('V4 Player-Fun Overhaul: Duck-Charge Coil Jump, Physics Comedy Chains, Balance Start & Run Titles', async () => {
  const { pickRunTitle } = await import('../src/core/levels.js');

  // 2) Live Balance Start (+15% grip & +1 PTS) + Duck-Charge Coil Super Jump (1.36x lift) + Diamond Ring
  const w3 = new World('s3', 201);
  assert.ok(w3.skyRings.some(r => r.kind === 'diamond' && r.value === 1), 'The bonus high-altitude route pickup follows the same wallet rules');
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
  const base = wBelly.people[0];
  wBelly.selectLoadoutSlot(1); wBelly.launchAt(base.p1.x, base.p1.y - 48);
  stepSec(wBelly, 0.25);
  assert.equal(wBelly.passengerLayer(wBelly.people[1]), 2);
  wBelly.depart();
  stepSec(wBelly, 0.1);
  wBelly.events.length = 0;
  wBelly.triggerJump();
  assert.equal(wBelly.bellyBounceCount, 1);
  assert.equal(wBelly.events.find(e => e.type === 'bellyBounce').boost, 42);

  // 4) Passing Express on World 2+ (s7) & Comedy Run Title Stamp with 0 CJK in EN mode
  const w7 = new World('s13', 204);
  assert.equal(w7.passingTrains.length, 1, 'Neon Express schedules an oncoming train');
  w3.finalScore = w3.level.targets[0];
  const title = pickRunTitle(w3);
  assert.ok(title && title.en === 'SPRING ACROBAT', `Expected SPRING ACROBAT title, got ${title?.en}`);

  const ui = new PokiUI();
  const store = new ProgressStore({ get: () => null, set: () => {} });
  const stage = new StageRenderer();
  const texts = [];
  const ctx = { ...mockCtx(), fillText: (s) => texts.push(String(s)), strokeText: (s) => texts.push(String(s)) };
  stage.draw(ctx, w3, null, { showPlayHud: true });
  ui.draw(ctx, { world: w3, uiMode: 'play', modal: 'result', muted: false, progress: store, resultMeta: { earnedGold: 30 } });
  ui.garageTab = 'paint';
  ui.draw(ctx, { world: w3, uiMode: 'play', modal: 'garage', muted: false, progress: store });
  assert.ok(texts.some((s) => s.includes('SPRING ACROBAT')), 'The ticket retains the earned run title');
  assert.ok(texts.includes('CAMPAIGN COLLECTION') && texts.includes('Train paint'));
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
  const otherRider = wCliff.people[0];
  const beforeRescue = otherRider.p1.oy;
  wCliff.triggerJump();
  assert.equal(otherRider.p1.oy, beforeRescue, 'Saving a dangling rider leaves the rest of the tower planted');
  assert.equal(wCliff.hasCliffhanger(), false, 'Jumping pulls cliffhanger back onto roof');
  assert.equal(wCliff.clutchSaveCount, 1);
  assert.equal(wCliff.clutchSaveFare, 4);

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
  assert.equal(wV6.restoreDepartSnapshotToLoading(), true, 'Free retry restores previous formation');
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
  clearStation(st1, 's2');
  const st2 = new ProgressStore({ get: (k) => mem[k] || null, set: (k, v) => { mem[k] = v; } });
  assert.equal(st2.isRoleUnlocked('sumo_anchor'), true, 'V25: Whole-card unlock persists across reloads');
  const recEnd = st2.recordRunResult(e3, 25, 'A', 10);
  assert.equal(recEnd.endlessRecordBonus, 25, 'New Endless wave record grants +25 TIX');

  // 8) Bridge runners collect skywalk coins on top of the deck.
  const wBr = new World(buildEndlessLevel(3), 808);
  wBr.squadFilter = 'thin';
  wBr.launchAt(0, TRAIN.roofY - 12);
  stepSec(wBr, 0.2);
  wBr.depart();
  const skyRing = wBr.skyRings.find((r) => r.kind === 'skywalk');
  assert.ok(skyRing, 'Endless contains a skywalk coin');
  const pRun = wBr.people[0];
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

test('The high-tower camera settles at 90% and inverts tilted roof and platform coordinates', () => {
  const stage = new StageRenderer();
  const world = boardTower(5);
  assert.ok(world.people.some(p => world.passengerLayer(p) === 5));
  stage.updateFx(DT, world);
  assert.ok(stage.camera.scale < 1 && stage.camera.scale > 0.96);
  for (let tick = 0; tick < 180; tick++) stage.updateFx(DT, world);
  assert.ok(Math.abs(stage.camera.scale - 0.90) < 0.00001);
  world.tilt = 0.04;
  const x = -95, y = TRAIN.roofY - 180;
  const roof = stage.sceneToVirtual(ORIGIN_X + x * Math.cos(world.tilt) - y * Math.sin(world.tilt),
    stage.trainBaseY(world) + x * Math.sin(world.tilt) + y * Math.cos(world.tilt));
  const local = stage.virtualToTrain(roof.x, roof.y, world);
  assert.ok(Math.abs(local.x - x) < 0.001 && Math.abs(local.y - y) < 0.001);
  const floor = stage.sceneToVirtual(ORIGIN_X - 60, GROUND_Y + 25);
  const scene = stage.virtualToScene(floor.x, floor.y);
  assert.ok(Math.abs(scene.x - ORIGIN_X + 60) < 0.001 && Math.abs(scene.y - GROUND_Y - 25) < 0.001);
  for (const p of world.people) if (world.passengerLayer(p) >= 4) p.grips.length = 0;
  for (let tick = 0; tick < 180; tick++) stage.updateFx(DT, world);
  assert.ok(stage.camera.scale > 0.9999);
});

test('Roof-only placement rejects old side and undercarriage targets without spending population', () => {
  assert.ok(TRAIN_ANCHORS.every(anchor => anchor.kind === 'roof'));
  const world = new World('s6', 62);
  world.selectSquad('acrobat');
  const left = world.remainingPopulation();
  for (const [x, y] of [[-124, -96], [20, -41]]) {
    assert.equal(world.previewFormation(x, y)[0].warning, 'ROOF ONLY!');
    assert.equal(world.launchAt(x, y), 0);
  }
  assert.equal(world.remainingPopulation(), left);
  assert.equal(world.people.length, 0);
  assert.ok(LEVELS.every(level => !level.roadsideStops));
  assert.equal(world.stationScore().hitchhiker, undefined);
});

test('All modes score the same roster, banked coins and skill events', () => {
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
    w.skyRings[0].collected = true;
    w.bumpCombo(5);
    return w.stationScore();
  };
  const first = score({});
  assert.ok(first.crew === 5 && first.kingBonus > 0 && first.gold > 0);
  assert.equal(first.skill, 6);
  assert.equal(first.total, first.crew + first.roleBonus + first.gold + first.mail + first.skill);
  assert.deepEqual(score({ isEndless: true }), first);
  assert.deepEqual(score({ isDaily: true }), first);
});

test('Endless clears trip-specific scoring and tips when advancing a wave', () => {
  const w = new World(buildEndlessLevel(1), 51);
  w.closeCallCount = 2;
  w.hairlineCount = 1;
  w.perfectStop = true;
  w.fallenTotal = 2;
  w.lastExhaustedAt = 6;
  assert.equal(w.stationScore().skill, 14);
  assert.equal(w.arrivalTip(), 'stamina');
  w.continueEndlessWave(buildEndlessLevel(2), 'energyDrink');
  assert.equal(w.stationScore().skill, 0);
  assert.equal(w.arrivalTip(), 'board');
  assert.equal(w.fallenTotal, 0);
  assert.ok(w.hasPerk('energyDrink'));
});

test('King, Sumo and Sprinter score their route role, and driving caps by chapter', () => {
  // 1) Sumo on icy/windy S5 earns +5 weather escort bonus when protecting crew
  const w5 = new World('s4', 77, { deck: ['sumo_anchor', 'sprinter_trio', 'gecko_pair', 'king_vip'] });
  w5.selectLoadoutSlot(0);
  w5.launchAt(40, TRAIN.roofY - 12);
  w5.selectLoadoutSlot(1);
  w5.launchAt(-20, TRAIN.roofY - 12);
  stepSec(w5, 0.35);
  assert.equal(w5.stationScore().sumoBonus, 0, 'Sumo earns the points by actually supporting a tower');

  // A royal King on layer two adds the rounded half-layer bonus and six royal points.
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
  assert.equal(sc6.sumoBonus, 8, 'Sumo supporting a tower earns +5 anchor bonus');
  assert.equal(sc6.kingBonus, 3, 'A layer-2 King doubles the three layer points on this royal route');

  // 3) Sprinter skywalk run awards +5 station points per distinct skywalk bridge & skill caps at +10
  const w3 = new World('s3', 99);
  w3.skywalkAwards.set(2050,6); w3.skywalkAwards.set(3420,6);
  assert.equal(w3.stationScore().skywalkBonus, 12, 'Each skywalk bridge run awards +5 station points');
  w3.closeCallCount = 4; w3.hairlineCount = 2; w3.perfectStop = true;
  assert.equal(w3.stationScore().skill, 10);
  for (const [station, cap] of [['s8', 14], ['s18', 18]]) {
    const world = new World(station, 17);
    world.closeCallCount = 3;
    world.hairlineCount = 2;
    world.perfectStop = true;
    assert.equal(world.drivingScore(), cap);
  }
  assert.deepEqual(LEVELS.map(level => new World(level).mailbags.length), [1, ...Array(15).fill(2), 3, 2]);

  // 4) Boarding dock renders scene-fit recommendation badges cleanly with 0 CJK in EN mode
  const ui = new PokiUI();
  const store = new ProgressStore({ get: () => null });
  const texts = [];
  ui.draw({ ...mockCtx(), fillText: t => texts.push(String(t)) }, { world: w5, uiMode: 'play', modal: null, progress: store });
  assert.ok(texts.includes('ICE GRIP'));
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
  assert.equal(counterForRole(stationMechanics(LEVELS[6]), 'acrobat').icon, 'gap');
  assert.equal(counterForRole(stationMechanics(LEVELS[12]), 'fat').icon, 'arrowUp');
  assert.equal(counterForRole(stationMechanics(LEVELS[13]), 'vip').icon, 'crown');
  assert.equal(counterForRole(stationMechanics(LEVELS[0]), 'acrobat'), undefined);
});

test('King has one multiplier and the same skywalk scores only once', async () => {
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
  assert.equal(world.stationScore().skywalkBonus, 6);
});

test('The front Sumo counters the passing express for crew behind him', () => {
  const w = new World('s13', 17, { deck: ['sumo_anchor', 'sprinter_trio'] });
  w.selectLoadoutSlot(0); w.launchAt(95, TRAIN.roofY - 9); stepSec(w, .3);
  w.selectLoadoutSlot(1);
  for (const x of [-115, 145]) { w.launchAt(x, TRAIN.roofY - 9); stepSec(w, .3); }
  w.depart(); w.passingActive = { force: 235 };
  for (const rider of w.people.slice(1)) { rider.p0.y -= 75; rider.p1.y -= 75; }
  w.stepPhysics(DT, false);
  const [sumo, rear, front] = w.people;
  assert.ok(sumo.anchoring && sumo.escorted);
  assert.ok(front.routeLoad > rear.routeLoad * 2);
  assert.equal(w.stationScore().sumoBonus, 0, 'The anchor rescues the crew, the tower bonus requires a rider on top');
});

test('An Acrobat span holds under tension on the first ride', () => {
  const w = new World('s9', 17, { deck: ['gecko_pair', 'sprinter_trio'] });
  w.selectLoadoutSlot(0); w.launchAt(0, TRAIN.roofY - 40); stepSec(w, .3);
  const p = w.people[0]; assert.ok(w.isGapSpan(p));
  w.depart();
  for (const grip of p.grips) { grip.strain = 3; grip.breakT = 1; }
  w.finishPhysics(DT, false);
  assert.ok(w.isGapSpan(p));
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

test('Campaign grade thresholds preserve cosmetic gold totals and shop prices', () => {
  const goldByGrade = [0, 1, 2, 3].map(i => LEVELS.reduce((sum, level) => sum + stationReward(level, level.targets[i]), 0));
  assert.deepEqual(goldByGrade, [252, 790, 1450, 2500]);
  const campaignLooks = [...RIDER_SKINS, ...TRAIN_SKINS.filter(skin => skin.price && !skin.mode)];
  assert.equal(campaignLooks.reduce((sum, skin) => sum + skin.price, 0), 1645);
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
    let y = TRAIN.roofY - 12;
    if (role === 'vip') {
      world.selectSquad('thin');
      world.launchAt(0, y); stepSec(world, 0.28);
      y = world.people[0].p1.y - 48;
    }
    world.selectSquad(role);
    assert.equal(world.launchAt(0, y), 1);
    stepSec(world, 0.28);
    const base = world.people.at(-1);
    world.selectSquad('fat');
    const drop = { x: base.p1.x, y: base.p1.y - 48 };
    const left = world.remainingPopulation();
    assert.equal(world.previewFormation(drop.x, drop.y)[0].warning, 'TOO HEAVY!');
    assert.equal(world.launchAt(drop.x, drop.y), 0);
    assert.equal(world.remainingPopulation(), left);

    assert.equal(world.launchAt(112, TRAIN.roofY - 12), 1);
    stepSec(world, 0.28);
    const sumo = world.people.at(-1);
    const from = { ...sumo.p0 };
    assert.ok(world.startGrabCrew(sumo));
    assert.deepEqual(world.releaseGrabCrew(base.p1.x, base.p1.y - 58), { blocked: true });
    assert.deepEqual(sumo.p0, from);
    assert.equal(world.remainingPopulation(), left - 1);
  }
});

test('Sumo pyramid builds two shoulder anchors and the whole train can earn only eight base points', () => {
  const world = new World('s4', 72);
  world.selectSquad('fat');
  for (const x of [45, 112]) {
    assert.equal(world.launchAt(x, TRAIN.roofY - 12), 1);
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
  assert.equal(world.stationScore().sumoBonus, 8);
  assert.equal(world.remainingPopulation(), 10);
  assert.ok(world.depart());
  assert.ok(world.restoreDepartSnapshotToLoading());
  assert.equal(world.people.at(-1).grips.filter(g => g.triangle).length, 2);
  assert.equal(world.stationScore().sumoBonus, 8);

  const single = new World('s4', 72);
  single.selectSquad('fat');
  single.launchAt(20, TRAIN.roofY - 12);
  stepSec(single, 0.3);
  const base = single.people[0];
  single.launchAt(base.p1.x, base.p1.y - 48);
  stepSec(single, 0.3);
  assert.equal(single.people[1].sumoSupportCount, 1);
  assert.equal(single.people[1].legoTag, 'WOBBLY STACK');
});

test('Endless population follows its wave cap and gifted roles consume no population', () => {
  assert.equal(buildEndlessLevel(1).maxPop, 15);
  assert.equal(buildEndlessLevel(12).maxPop, 26);
  assert.equal(buildEndlessLevel(40).maxPop, 26);
  for (const [perk, role] of [['tieCrew', 'acrobat'], ['vipDrop', 'vip']]) {
    const world = new World(buildEndlessLevel(1), 15);
    for (const x of [-108, 108]) { world.launchAt(x, TRAIN.roofY - 12); stepSec(world, 0.35); }
    world.continueEndlessWave(buildEndlessLevel(2), perk);
    const gifts = world.people.filter(p => p.gifted);
    assert.equal(gifts.length, 2);
    assert.ok(gifts.every(p => p.typeId === role && !p.usesPopulation));
    assert.equal(world.remainingPopulation(), 16);
    assert.equal(world.undoLastBatch(), 1);
    assert.equal(world.undoLastBatch(), 1);
    assert.equal(world.giftCount(role), 2);
    assert.equal(world.remainingPopulation(), 16);
  }
  const empty = new World(buildEndlessLevel(1), 15);
  empty.continueEndlessWave(buildEndlessLevel(2), 'vipDrop');
  assert.equal(empty.people.length, 0);
  assert.equal(empty.giftCount('vip'), 2);
  empty.launchAt(-80, TRAIN.roofY - 12);
  stepSec(empty, 0.35);
  const support = empty.people[0];
  empty.selectSquad('vip');
  assert.equal(empty.launchAt(support.p1.x, support.p1.y - 48), 1);
  assert.equal(empty.giftCount('vip'), 1);
  assert.equal(empty.remainingPopulation(), 15);
});

test('Fever leaves the black bridge collision active', () => {
  const world = boardTower(5, 's1');
  assert.ok(world.depart());
  world.feverTimer = 20;
  let bonked = false;
  for (let i = 0; i < 1500 && !bonked; i++) {
    world.step(DT);
    bonked = world.drainEvents().some(event => event.type === 'bonk');
  }
  assert.ok(bonked, 'A tall unducked tower still hits the black bridge');
  assert.ok(world.feverTimer > 0, 'Fever is active at the time of impact');
  assert.ok(world.tunnelBonkTotal > 0);
});

test('Crown placement moves sideways and surviving rivals both score the royal multiplier', () => {
  const w = new World('s10', 17);
  w.squadFilter = 'vip';
  assert.equal(w.previewFormation(0, TRAIN.roofY - 10)[0].warning, 'MY SHOES!');
  assert.equal(w.launchAt(0, TRAIN.roofY - 10), 0);
  assert.equal(w.remainingPopulation(), 17);
  w.squadFilter = 'thin';
  for (const x of [-55, 55]) { assert.equal(w.launchAt(x, TRAIN.roofY - 10), 1); stepSec(w, 0.3); }
  w.squadFilter = 'vip';
  for (const base of w.people.slice()) {
    assert.equal(w.launchAt(base.p1.x, base.p1.y - 48), 1);
    stepSec(w, 0.3);
  }
  const [, , a, b] = w.people;
  assert.equal(w.kingRivals().length, 1);
  assert.equal(w.stationScore().kingBonus, 6);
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
  assert.equal(w.stationScore().kingBonus, 6);
  a.fallen = true;
  a.routeImpact = null;
  w.noteRouteLoss(a);
  assert.equal(w.arrivalTip(), 'king_fell');
});

test('Acrobat supports normal roof placement and braces two live riders for a capped bonus', () => {
  const w = new World('s6', 42);
  w.squadFilter = 'acrobat';
  assert.equal(w.previewFormation(0, TRAIN.roofY - 10)[0].geckoMode, undefined);
  w.squadFilter = 'thin';
  for (const x of [-52, 52]) { assert.equal(w.launchAt(x, TRAIN.roofY - 10), 1); stepSec(w, 0.3); }
  w.squadFilter = 'acrobat';
  const y = TRAIN.roofY - 38;
  const [preview] = w.previewFormation(0, y);
  assert.equal(preview.geckoMode, 'tie');
  assert.equal(preview.links.length, 2);
  assert.equal(w.launchAt(0, y), 1);
  stepSec(w, 0.34);
  const tie = w.people.at(-1);
  assert.equal(tie.grips.filter(g => g.kind === 'tie').length, 2);
  assert.equal(w.stationScore().tieBonus, 4);
  assert.ok(w.depart());
  assert.ok(w.restoreDepartSnapshotToLoading());
  assert.equal(w.stationScore().tieBonus, 4);
  const restored = w.people.find(p => p.geckoMode === 'tie');
  for (let i = 0; i < 3; i++) w.people.push({ ...restored, id: 90 + i });
  assert.equal(w.stationScore().tieBonus, 12);
  w.people[0].fallen = true;
  assert.equal(w.stationScore().tieBonus, 0);
});

test('Royal palanquins use two Sumo shoulders or the center of a live Acrobat cable', () => {
  const iron = new World('s10', 57);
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
  assert.equal(iron.stationScore().total, 16);
  assert.equal(iron.boardingSway(king, 0), 0);
  assert.ok(iron.depart());
  assert.ok(iron.restoreDepartSnapshotToLoading());
  assert.equal(iron.royalSeat(iron.people.at(-1)), 'iron');

  const soft = new World('s10', 57);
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
  assert.equal(soft.stationScore().total, 47);
  soft.selectSquad('acrobat');
  const taboo = soft.previewFormation(crown.p1.x + 38, crown.p1.y + 8)[0];
  assert.equal(taboo.warning, 'HANDS OFF!');
  assert.ok(taboo.blocked);
  assert.ok(soft.depart());
  assert.ok(soft.restoreDepartSnapshotToLoading());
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
  const w = new World('s6');
  w.scoreReceipt = { ...w.stationScore(), layers: [1, 1, 1, 1, 1, 2, 1, 1], crew: 61, total: 61 };
  w.finalScore = 61;
  ui.beginResult();
  const seen = [];
  ui.resultAge = 0.53;
  ui.draw({ ...mockCtx(), fillText: text => seen.push(String(text)) }, { world: w, modal: 'result', progress: store });
  assert.ok(seen.includes('6+×4') && seen.includes('+36') && seen.includes('TOTAL SCORE'));
  assert.ok(seen.includes((w.level.targets[2] - w.finalScore) + ' PTS TO S'));
  assert.ok(!seen.includes('GRADE'));
});

test('Authored black bridges and coin stairs stay on flat track and trains brake below 25', () => {
  for (const level of LEVELS) {
    const world = new World(level);
    for (const bridge of level.tunnels.filter(t => !t.walkableDeck)) {
      for (let x = bridge.x; x <= bridge.x + bridge.len; x += 12) assert.ok(Math.abs(world.track.gradeAt(x)) <= 0.04, level.id);
    }
    for (const coin of world.skyRings.filter(r => r.tier)) assert.ok(Math.abs(world.track.gradeAt(coin.x)) <= 0.04, level.id);
    for (const slope of level.slopes) {
      assert.ok(Math.abs(world.track.gradeAt(slope.x)) < 0.001, level.id);
      assert.ok(Math.abs(world.track.gradeAt(slope.x + slope.len)) < 0.001, level.id);
    }
  }
  const w = new World('s3');
  w.launchAt(0, TRAIN.roofY - 12); stepSec(w, 0.3); w.depart();
  let climb = 0, descent = 0;
  for (let i = 0; i < 6500 && w.phase !== 'arrived'; i++) {
    if (w.track.gradeAt(w.trainX) > 0.21) climb = w.speed;
    if (w.track.gradeAt(w.trainX) < -0.23) descent = w.speed;
    const speed = w.speed;
    w.step(DT);
    if (w.phase === 'arrived') assert.ok(speed <= 25);
  }
  assert.equal(w.phase, 'arrived');
  assert.ok(climb > 0 && descent / climb > 1.4);
});

test('Campaign routes reserve low bridges for clearance challenges', () => {
  const open = LEVELS.filter(level => level.tunnels.every(bridge => bridge.walkableDeck));
  assert.deepEqual(open.map(level => level.index), [3, 4, 7, 9, 10, 12, 14, 15, 17]);
  assert.equal(LEVELS[0].tunnels.filter(bridge => !bridge.walkableDeck).length, 1);
  assert.equal(LEVELS[16].tunnels.filter(bridge => bridge.walkableDeck).length, 1);
  assert.equal(LEVELS[17].tunnels.filter(bridge => !bridge.walkableDeck).length, 3);
});

test('Train pitch stops at 26 degrees even when the suspension overshoots', () => {
  const limit = 26 * Math.PI / 180;
  for (const side of [-1, 1]) {
    const world = new World('s3', 68);
    world.launchAt(0, TRAIN.roofY - 12);
    stepSec(world, 0.3);
    world.depart();
    world.trainX = 3000;
    world.speed = 400;
    world.tilt = side * (limit - 0.01);
    world.tiltV = side * 4;
    world.step(DT);
    assert.ok(Math.abs(world.tilt) <= limit);
    assert.ok(world.tiltV * side <= 0);
    const x = side > 0 ? TRAIN.halfW + TRAIN.noseW : -TRAIN.halfW - TRAIN.tailW;
    const c = Math.cos(world.tilt), s = Math.sin(world.tilt);
    const railX = world.trainX + x * c - TRAIN.floorY * s;
    assert.ok(world.trainBaseY() + x * s + TRAIN.floorY * c < world.trackY(railX));
  }
});

test('A biased tower warns before it tips, and a low stance or a Sumo base saves it', () => {
  function run({ duck = false, sumoBase = false, ballast = true, station = 's3' } = {}) {
    const world = new World(station, 76, { deck: ['sprinter_trio', 'sumo_anchor'] });
    function board(slot, x, y) {
      world.selectLoadoutSlot(slot);
      assert.equal(world.launchAt(x, y), 1);
      stepSec(world, 0.3);
      return world.people.at(-1);
    }
    if (ballast) {
      board(1, 45, TRAIN.roofY - 12);
      board(1, 82, TRAIN.roofY - 12);
    }
    let top = board(sumoBase ? 1 : 0, 132, TRAIN.roofY - 12);
    for (let layer = 1; layer < 4; layer++) top = board(0, top.p1.x, top.p1.y - 48);
    stepSec(world, 0.38);
    assert.ok(world.depart());
    assert.equal(top.boardingLayer, 4);
    let warnAt = null, warnAngle = null, spill = null, loss = 0;
    for (let i = 0; i < 4500 && world.phase === 'running'; i++) {
      world.crouching = duck && Boolean(world.tipWarning);
      world.step(DT);
      for (const event of world.drainEvents()) {
        if (event.type === 'tipWarning' && warnAt === null) {
          warnAt = world.runTime;
          warnAngle = Math.abs(world.tilt) * 180 / Math.PI;
        }
        if (event.type === 'tipSpill') {
          assert.equal(spill, null, 'one tower tip can only dislodge one rider');
          spill = { time: world.runTime, angle: world.tilt, id: event.riderId };
          assert.equal(top.grips.length, 0);
          assert.ok(world.onBoardCount() >= world.departCount - 1);
        }
        if (event.type === 'fall') loss++;
      }
    }
    assert.equal(world.phase, 'arrived');
    assert.ok(world.people.filter(p => p.typeId === 'fat').every(p => !p.fallen));
    assert.ok(world.restoreDepartSnapshotToLoading());
    assert.equal(world.tipWarning, null);
    return { warnAt, warnAngle, spill, loss, topId: top.id };
  }
  const exposed = run();
  assert.ok(exposed.warnAt !== null && exposed.spill);
  assert.equal(exposed.spill.id, exposed.topId);
  assert.ok(exposed.spill.time - exposed.warnAt >= 0.4);
  assert.ok(exposed.spill.angle >= 20 * Math.PI / 180);
  assert.equal(exposed.loss, 1);
  const ducked = run({ duck: true });
  assert.ok(ducked.warnAt !== null);
  assert.equal(ducked.spill, null);
  assert.equal(ducked.loss, 0);
  assert.equal(run({ sumoBase: true }).spill, null);
  assert.equal(run({ ballast: false }).spill, null);
  const ice = run({ station: 's4' });
  assert.ok(ice.warnAngle >= 13 && ice.warnAngle < 14 && ice.warnAngle < exposed.warnAngle);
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
  assert.ok(world.restoreDepartSnapshotToLoading());
  assert.ok(world.depart());
  assert.ok(world.beginSkywalk(world.people[1], first.x));
});

test('Riders can skim a black bridge while ducked and land on top of a yellow deck', () => {
  const route = LEVELS[12];
  const world = new World({ ...route, tunnels: route.tunnels.map(bridge => ({ ...bridge, sideDeck: false })) }, 4);
  world.launchAt(0, TRAIN.roofY - 12);
  stepSec(world, 0.3);
  assert.ok(world.depart());
  const rider = world.people[0];
  const setPose = (foot, head) => {
    Object.assign(rider.p0, { x: 0, ox: 0, y: foot, oy: foot });
    Object.assign(rider.p1, { x: 0, ox: 0, y: head, oy: head });
  };

  const skywalk = world.level.tunnels.find(bridge => bridge.walkableDeck);
  world.trainX = skywalk.x + skywalk.len / 2;
  const top = skywalk.clearY - skywalk.depth;
  setPose(top - 13, top - 31);
  rider.p0.y += 6;
  world.solveSurfaces(false, 1, 0);
  assert.equal(rider.p0.y, top - rider.spec.r0);
  assert.ok(rider.grips.length && !rider.screamed);

  skywalk.sideDeck = true;
  setPose(skywalk.clearY - 2, skywalk.clearY - 22);
  world.solveSurfaces(false, 1, 0);
  assert.equal(rider.p0.y, skywalk.clearY - 2);
  assert.ok(rider.grips.length && !rider.screamed);

  const low = world.level.tunnels.find(bridge => !bridge.walkableDeck);
  world.trainX = low.x + low.len / 2;
  setPose(low.clearY + 19, low.clearY - 3);
  world.crouchBlend = 1;
  world.solveSurfaces(false, 1, 0);
  assert.ok(rider.grips.length && !rider.screamed, 'Holding duck gives room for a shallow scrape');
  setPose(low.clearY + 19, low.clearY - 3);
  world.crouchBlend = 0;
  world.solveSurfaces(false, 1, 0);
  assert.equal(rider.grips.length, 0);
  assert.ok(rider.screamed);
});

test('v6.3 scene stamps are paid once to the wallet that earned them and survive save reload', async () => {
  let payload = null;
  const storage = { get: () => payload, set: (_key, value) => { payload = value; } };
  const store = new ProgressStore(storage);
  const all = SCENE_STAMPS.map(stamp => stamp.id);
  assert.equal(all.length, 10);
  const campaign = LEVELS[6], endless = buildEndlessLevel(1);
  const first = await store.settleArrival(campaign, campaign.targets[3], 'SS', 15,
    { sceneStamps: [all[0], all[0], 'unknown', ...all.slice(1, 5)] });
  assert.equal(first.stampGold, 100);
  assert.equal(first.earnedGold, first.recordGold + 100);
  assert.equal(store.wallet(false), first.walletAfter);
  assert.equal(store.wallet(true), 0);

  const second = await store.settleArrival(endless, endless.targets[3], 'SS', 15, { sceneStamps: all });
  assert.equal(second.stampGold, 100);
  assert.equal(store.wallet(true), second.recordGold + 100);
  assert.equal(store.wallet(false), first.walletAfter);
  const reloaded = new ProgressStore(storage);
  const replay = await reloaded.settleArrival(campaign, campaign.targets[3], 'SS', 15, { sceneStamps: all });
  assert.equal(replay.stampGold, 0);
  assert.equal(replay.earnedGold, 4);
  assert.deepEqual(reloaded.data.sceneStamps, all);
  assert.equal(reloaded.wallet(true), second.walletAfter);
});

test('v6.3 stamps require genuine arrivals, special moves and zero losses where specified', () => {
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
  world.departSnapshot = { people: world.people.map(p => ({ typeId: p.typeId })) };
  world.rivalSeconds.set('1:2', { a: 1, b: 2, seconds: .95 });
  world.hairlineCount = 3;
  world.cannonCoin = true;
  world.finalCount = world.departCount = world.people.length;
  world.finalScore = world.level.targets[3];
  const before = world.finalScore;
  assert.deepEqual(sceneStampsAtArrival(world), SCENE_STAMPS.map(stamp => stamp.id).filter(id => id !== 'fallen_king'));
  assert.equal(world.finalScore, before);
  a.fallen = fatA.fallen = true;
  world.kingLoss = true;
  world.fallenTotal = 2;
  assert.deepEqual(sceneStampsAtArrival(world), ['cannonball', 'steady_recovery', 'fallen_king', 'hairline_triple', 'double_skywalk']);
  world.finalScore = world.level.targets[1];
  assert.ok(!sceneStampsAtArrival(world).includes('fallen_king'));
});

test('v6.3 shutter defers past a black bridge, freezes two or three frames and obeys cooldown and budget', () => {
  const cam = new SceneCamera();
  const step = (danger = false, reduceMotion = false) => cam.advance(1 / 60, danger, reduceMotion);
  const world = new World('s18');
  world.phase = 'running';
  const first = world.level.tunnels.find(bridge => !bridge.walkableDeck);
  world.trainX = first.x - TRAIN.halfW - 196;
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
  assert.deepEqual([step().scale, step().scale, step().scale, step().scale], [0, 0, 0, .18]);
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
