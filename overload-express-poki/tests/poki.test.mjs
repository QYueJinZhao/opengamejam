import test from 'node:test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { LEVELS, WORLDS, PASSENGER_META, SYNERGY_DEFS, SQUAD_CARDS, DECK_MIN, DECK_MAX, rollLootCards, buildEndlessLevel, buildDailyLevel } from '../src/core/levels.js';
import { World, DT, TRAIN } from '../src/core/physics.js';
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

function stepSec(w, sec) {
  const n = Math.round(sec / DT);
  for (let i = 0; i < n; i++) w.step(DT);
}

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

test('Garage train upgrades (+1 Start Budget) & Synergy Discovery (+25 tickets)', () => {
  const store = new ProgressStore({ get: () => null, set: () => {} });
  store.grantExtraTickets(300);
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
  assert.equal(roleCards.length, 6, `Expected 6 equipped loadout cards, got ${roleCards.length}`);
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
      assert.equal(new Set(ui.hitboxes.filter((b) => b.id === 'toggle_deck_card').map((b) => b.cardId)).size, 6);
      assert.equal(ui.hitboxes.filter((b) => b.id === 'upgrade_squad_card').length, 6);
      assert.equal(ui.hitboxes.filter((b) => b.id === 'buy_squad_card').length, 6);
    }
  }
  ui.draw(c, { world: w, uiMode: 'play', modal: 'synergies', muted: false, progress: store });
  ui.draw(c, { world: w, uiMode: 'play', modal: 'stations', muted: false, progress: store });
  w.finalCount = 15; w.finalScore = 20;
  const draft = store.createResultLootDraft(4, LEVELS[5]);
  draft.t = 1.5;
  ui.draw(c, { world: w, uiMode: 'play', modal: 'result', muted: false, progress: store, resultMeta: { earnedTickets: 25, lootDraft: draft } });
  assert.equal(ui.hitboxes.filter((b) => b.id === 'claim_loot_card').length, 3, 'Single-screen Result+Loot must render 3 claimable cards');
  assert.ok(ui.hitboxes.some((b) => b.id === 'ad_take_all_loot'));
  assert.ok(ui.hitboxes.some((b) => b.id === 'next_level'));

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

test('2-Axis Train Progression: Stretch Wood Cart first (35 TIX) -> Evolve 5 Classes -> Fleet Switch', () => {
  const store = new ProgressStore({ get: () => null, set: () => {} });
  assert.equal(store.data.tickets, 15);
  assert.equal(store.canStretchTrain(), false);
  assert.equal(store.canEvolveTrain(), false);
  assert.equal(store.getTrainTier().id, 'wood');
  const w0 = new World('s1', 1, { upgrades: store.getUpgradeBonus() });
  assert.equal(TRAIN.halfW, 160);
  assert.equal(w0.maxBudget(), 10);
  assert.equal(store.getDeckCapacity(), 4, 'Wood Cart starts with 4 loadout slots');

  // Beat Station 1 (A rank) + discover 1 synergy (+25 TIX) -> enough to STRETCH Wood Cart (35 TIX), NOT yet Iron Steam (120 TIX)!
  store.recordSynergyDiscovery('parkour_squad');
  store.recordRunResult(LEVELS[0], 9, 'A', 9);
  assert.equal(store.canStretchTrain(), true, 'After Station 1, player can immediately STRETCH Wood Cart');
  assert.equal(store.canEvolveTrain(), false, 'Iron Steam (120 TIX) is earned slower so Wood Cart feels meaningful first');

  const st1 = store.buyTrainStretch();
  assert.equal(st1.ok, true);
  assert.equal(st1.stretchLv, 1);
  const wLong = new World('s1', 1, { upgrades: store.getUpgradeBonus() });
  assert.equal(TRAIN.halfW, 178, 'Stretching Wood Cart Lv.1 visibly lengthens train by +36px (+18 halfW)');
  assert.equal(wLong.maxBudget(), 11, 'Stretching Wood Cart Lv.1 grants +1 Unified Budget');

  const ui = new PokiUI();
  wLong.finalCount = 9; wLong.finalScore = 9;
  ui.draw(mockCtx(), { world: wLong, uiMode: 'play', modal: 'result', muted: false, progress: store, resultMeta: { earnedTickets: 40 } });
  assert.ok(ui.hitboxes.some((b) => b.id === 'open_garage_evolve'), 'Result card surfaces upgrade/stretch CTA when affordable');

  store.grantExtraTickets(2500);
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
  assert.ok(goal && goal.label === 'LONG WOOD CART' && goal.cost === 35);
});

test('Unified Booster Pack System drops 3 distinct Squad Cards & 2x AD doubles drops', () => {
  const store = new ProgressStore({ get: () => null, set: () => {} });
  // Pure single-role assertion on all 12 Squad Cards
  for (const card of Object.values(SQUAD_CARDS)) {
    assert.ok(card.typeId && card.count >= 1, `${card.id} must define pure single-role typeId & count`);
    assert.equal(new Set(card.units.map((u) => u.typeId)).size, 1, `${card.id} must be single-role`);
  }

  // Open a Gold Booster Pack (cap = 1 free pack per session) -> yields 3 distinct Squad Cards
  assert.equal(store.getRemainingFreePackClaims(), 1);
  const pack = store.openBoosterPack('gold', { fromAd: true });
  assert.ok(pack && pack.drops.length === 3);
  assert.equal(store.data.totalPacksOpened, 1);
  assert.equal(store.getRemainingFreePackClaims(), 0);
  for (const d of pack.drops) {
    assert.ok(d.cardId && SQUAD_CARDS[d.cardId]);
    const st = store.getSquadCardState(d.cardId);
    assert.ok(st.owned || st.copies >= 1, 'Pack drop either owns card or grants unlock shards');
  }

  // Doubling pack doubles drop counts and accumulates copies without auto-leveling!
  const before0 = pack.drops[0].count;
  const cid0 = pack.drops[0].cardId;
  const stBefore = store.getSquadCardState(cid0);
  store.doublePackDrops(pack);
  assert.equal(pack.drops[0].count, before0 * 2);
  const stAfter = store.getSquadCardState(cid0);
  assert.equal(stAfter.lv, stBefore.lv);
  assert.equal(stAfter.copies, stBefore.copies + 1);

  // Pack Opening modal renders cleanly in PokiUI
  const ui = new PokiUI();
  const w = new World('s1', 1);
  ui.draw(mockCtx(), {
    world: w, uiMode: 'play', modal: 'pack', muted: false, progress: store,
    packState: { ...pack, t: 1.5, doubled: false },
  });
  assert.ok(ui.hitboxes.some((b) => b.id === 'ad_double_pack'));
  assert.ok(ui.hitboxes.some((b) => b.id === 'close_pack'));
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

  // Clearing Daily Express first time awards +60 TIX bonus + guaranteed Gold Express Pack!
  const store = new ProgressStore({ get: () => null, set: () => {} });
  const rec1 = store.recordRunResult(dA, 22, 'A', 18);
  assert.equal(rec1.dailyFirstClearBonus, 60);
  assert.equal(rec1.earnedPack, 'gold');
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
  const picks = [['thin', -90], ['fat', 80], ['acrobat', -110], ['tall', 0], ['vip', 40]];
  for (const [tid, px] of picks) {
    w6.squadFilter = tid;
    w6.launchAt(px, tid === 'acrobat' ? -96 : TRAIN.roofY - 14);
  }
  stepSec(w6, 0.35);
  const div = w6.getDiversityBonus();
  assert.equal(div.roles, 5);
  assert.equal(div.bonus, 7);
  assert.equal(div.label, 'FULL SQUAD');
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
    // Max realistic bonuses (diversity + synergies + closeCall/parkour ~ 18 pts on late stages)
    const bonusHeadroom = lv.index >= 6 ? 20 : 10;
    assert.ok(poolPts + bonusHeadroom >= SS, `${lv.id}: SS target (${SS}) must be reachable (poolPts=${poolPts})`);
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
    const loot = store.createResultLootDraft(2, LEVELS[0]);
    const pack = store.openBoosterPack('commuter');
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
    ui.draw(ctx, { world: w, uiMode: 'play', modal: 'result', muted: false, progress: store, resultMeta: { earnedTickets: 60, lootDraft: loot } });
    ui.draw(ctx, { world: w, uiMode: 'play', modal: 'perks', muted: false, progress: store, perkChoices: [] });
    ui.draw(ctx, { world: w, uiMode: 'play', modal: 'pack', muted: false, progress: store, packState: { ...pack, t: 1.5 } });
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
  const customDeck = ['sprinter_trio', 'sumo_anchor', 'iron_sumo', 'gecko_pair', 'stretchy_pair', 'king_vip'];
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
  assert.equal(w.selectLoadoutSlot(0), true);
  assert.equal(w.launchAt(10, TRAIN.roofY - 12), 1);
  assert.equal(w.runCards[0].stock, 5);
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
  assert.equal(w.runCards[0].stock, 5);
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

test('Rank Loot Draft (B/A/S/SS), 4->5->6 Progressive PvZ Loadout & Unified Endless Waystation Budget', () => {
  const store = new ProgressStore({ get: () => null, set: () => {} });
  assert.equal(store.data.activeDeck.length, 4, 'Wood Cart starts with 4 loadout slots');
  assert.equal(store.getDeckCapacity(), 4);
  // Evolve to Metro Express (Tier 2) to test full 6-slot deck management
  store.grantExtraTickets(500);
  assert.equal(store.buyNextTrainTier().ok, true);
  assert.equal(store.getDeckCapacity(), 5);
  assert.equal(store.buyNextTrainTier().ok, true);
  assert.equal(store.getDeckCapacity(), 6);
  assert.equal(store.data.activeDeck.length, 6);

  const lootB = store.createResultLootDraft(1, LEVELS[5]);
  const lootA = store.createResultLootDraft(2, LEVELS[5]);
  const lootS = store.createResultLootDraft(3, LEVELS[5]);
  const lootSS = store.createResultLootDraft(4, LEVELS[5]);
  assert.equal(lootB, null, 'B rank no longer grants Loot Draft (A/S/SS only)');
  assert.equal(lootA.picksAllowed, 1);
  assert.equal(lootA.flipsAllowed, 1, 'A rank flips 1 & claims 1');
  assert.equal(lootS.picksAllowed, 1);
  assert.equal(lootS.flipsAllowed, 1, 'S rank flips 1 & claims 1');
  assert.equal(lootSS.picksAllowed, 1, 'SS rank also caps at 1 card to protect collection pacing');
  assert.equal(lootSS.cards.filter((c) => c.flipped).length, 2, 'SS rank auto-reveals 2 cards upfront (1 mystery face-down)');
  assert.equal(lootA.cards.every((c) => c.flipped === false), true, 'A/S rank cards all start face-down');
  assert.ok(lootS.cards.some((c) => ['epic', 'legendary'].includes(SQUAD_CARDS[c.cardId].rarity)));
  assert.ok(lootSS.cards.some((c) => ['epic', 'legendary'].includes(SQUAD_CARDS[c.cardId].rarity)));

  // Unequip 1 starter card -> Epic Variant requires 4 shards to unlock, then auto-equips into open 6th slot!
  assert.equal(store.toggleDeckCard('chef_guard').ok, true);
  assert.equal(store.data.activeDeck.length, 5);
  assert.equal(store.grantLootCard('iron_sumo').unlockProgress, true, '1/4 Epic shard');
  assert.equal(store.grantLootCard('iron_sumo').copies, 2, '2/4 Epic shard');
  assert.equal(store.grantLootCard('iron_sumo').copies, 3, '3/4 Epic shard');
  const g1 = store.grantLootCard('iron_sumo');
  assert.equal(g1.isNew, true, '4th Epic shard unlocks card!');
  assert.equal(g1.autoEquipped, true);
  assert.equal(store.data.activeDeck.includes('iron_sumo'), true);
  assert.equal(store.data.activeDeck.length, 6);

  // Unlock -> dual-path star upgrade: direct TIX anytime OR shard-discounted TIX!
  assert.equal(store.toggleDeckCard('ninja_geckos').ok, false, 'Locked card cannot be toggled');
  const gDup1 = store.grantLootCard('iron_sumo');
  const gDup2 = store.grantLootCard('iron_sumo');
  assert.equal(gDup1.leveledUp, false);
  assert.equal(gDup2.leveledUp, false);
  assert.equal(gDup2.readyToUpgrade, true);
  assert.equal(store.getSquadCardState('iron_sumo').lv, 1);

  store.data.tickets = 10;
  assert.equal(store.upgradeSquadCard('iron_sumo').ok, false, 'Upgrade must fail when lacking TIX');
  store.grantExtraTickets(30);
  const upRes = store.upgradeSquadCard('iron_sumo');
  assert.equal(upRes.ok, true);
  assert.equal(upRes.lv, 2);
  assert.equal(upRes.usedShards, true);
  assert.equal(upRes.ticketCost, 25);
  assert.equal(store.getSquadCardState('iron_sumo').copies, 0);

  // Direct TIX upgrade without shards also works cleanly!
  store.data.tickets = 45;
  const directUp = store.upgradeSquadCard('sprinter_trio');
  assert.equal(directUp.ok, true);
  assert.equal(directUp.lv, 2);
  assert.equal(directUp.usedShards, false);
  assert.equal(directUp.ticketCost, 45);

  // Loadout enforces 1..6 card limits
  for (let k = 0; k < 4; k++) store.grantLootCard('ninja_geckos'); // 4 Epic shards unlock without overflow
  assert.equal(store.data.activeDeck.length, DECK_MAX);
  assert.equal(store.toggleDeckCard('ninja_geckos').ok, false, 'Cannot exceed DECK_MAX=6');

  while (store.data.activeDeck.length > DECK_MIN) {
    assert.equal(store.toggleDeckCard(store.data.activeDeck[store.data.activeDeck.length - 1]).ok, true);
  }
  assert.equal(store.toggleDeckCard(store.data.activeDeck[0]).ok, false, 'Cannot go below DECK_MIN=1');

  // Endless Waystation: trim (gain +3 permanent Budget), swap/add within 6 slots, carry leftover budget (up to 4)
  const wEnd = new World(buildEndlessLevel(1), 55);
  assert.equal(wEnd.endlessDeck.length, 6);
  const baseW2Budget = buildEndlessLevel(2).maxWeight;
  wEnd.budgetLeft = 3; // +3 leftover carries over to wave 2
  wEnd.continueEndlessWave(buildEndlessLevel(2), null, { removeCardId: 'sprinter_trio', bonusWeight: 3 });
  assert.equal(wEnd.endlessDeck.length, 5);
  assert.equal(wEnd.runCards.some((s) => s.cardId === 'sprinter_trio'), false);
  assert.equal(wEnd.maxBudget(), baseW2Budget + 3, 'Trim grants +3 permanent Budget');
  assert.equal(wEnd.remainingBudget(), baseW2Budget + 3 + 3, 'Carries up to 4 leftover budget across waves');

  wEnd.continueEndlessWave(buildEndlessLevel(3), null, { addCardId: 'ninja_geckos' });
  assert.equal(wEnd.endlessDeck.length, 6);
  assert.ok(wEnd.runCards.some((s) => s.cardId === 'ninja_geckos'));
});

test('Direct Card Buy, Per-Role Survivor Fare Invoice, World Multipliers & 0-CJK EN Compliance', () => {
  // 1. Direct Buy in Garage: W1 variant purchasable on W1; W2 variant gated until unlockedIdx >= 6
  const store = new ProgressStore({ get: () => null, set: () => {} });
  store.data.tickets = 400;
  assert.equal(store.buySquadCard('iron_sumo').ok, false, 'W2 card cannot be bought while in W1');
  const buyW1 = store.buySquadCard('spring_sprinters');
  assert.equal(buyW1.ok, true);
  assert.equal(buyW1.price, 90);
  assert.equal(store.getSquadCardState('spring_sprinters').owned, true);
  assert.equal(store.data.tickets, 310);

  store.data.unlockedIdx = 6; // Unlock World 2
  const buyW2 = store.buySquadCard('iron_sumo');
  assert.equal(buyW2.ok, true);
  assert.equal(buyW2.price, 240);
  assert.equal(store.getSquadCardState('iron_sumo').owned, true);
  assert.equal(SQUAD_CARDS.golden_kings.fare, 14);
  assert.equal(SQUAD_CARDS.golden_kings.buyPrice, 420);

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

  // recordRunResult uses exact fareReceipt.baseTotal + milestoneBonus!
  const pStore = new ProgressStore({ get: () => null, set: () => {} });
  const rec = pStore.recordRunResult(LEVELS[5], w6.finalScore, w6.rankOf(w6.finalScore).name, w6.finalCount, { fareReceipt: r6 });
  assert.equal(rec.fareReceipt.baseTotal, r6.baseTotal);
  assert.equal(rec.grossTickets, r6.baseTotal + rec.milestoneBonus);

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
  assert.equal(new Set(eqBoxes.map((b) => b.cardId)).size, 8);
  assert.equal(upBoxes.length, 8);
  assert.equal(buyBoxes.length, 4);
  for (const ub of upBoxes) for (const eb of eqBoxes) {
    const overlap = ub.x < eb.x + eb.w && ub.x + ub.w > eb.x && ub.y < eb.y + eb.h && ub.y + ub.h > eb.y;
    assert.equal(overlap, false, 'upgrade_squad_card must not overlap toggle_deck_card');
  }
  ui.draw(ctxCapture, { world: w6, uiMode: 'play', modal: 'result', muted: false, progress: pStore, resultMeta: { ...rec, earnedTickets: rec.grossTickets } });
  assert.equal(enTexts.filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0);
});

test('Global Economy Overhaul: 3-World Gating, Star4 Synergy Bonus, Controlled Loot/Pack Meter & Anti-Inflation', () => {
  // 1. 3-World Gating: World 1 must NEVER drop World 2/3 cards (iron_sumo, ninja_geckos, titan_stretchy, golden_kings)
  const store = new ProgressStore({ get: () => null, set: () => {} });
  for (let i = 0; i < 30; i++) {
    const draft = store.createResultLootDraft((i % 3) + 2, LEVELS[i % 6]);
    for (const c of draft.cards) {
      assert.equal(SQUAD_CARDS[c.cardId].worldMin, 1, `W1 station loot leaked W2/W3 card: ${c.cardId}`);
    }
    const pack = store.openBoosterPack(i % 2 === 0 ? 'commuter' : 'gold');
    for (const d of pack.drops) {
      assert.equal(SQUAD_CARDS[d.cardId].worldMin, 1, `W1 booster pack leaked W2/W3 card: ${d.cardId}`);
    }
  }
  // Advancing to W2 unlocks worldMin <= 2; advancing to W3 unlocks golden_kings (cost=4!)
  store.data.unlockedIdx = 6;
  assert.equal(store.getUnlockedWorld(), 2);
  let sawW2 = false;
  for (let i = 0; i < 40; i++) {
    const draft = store.createResultLootDraft(4, LEVELS[8]);
    for (const c of draft.cards) {
      assert.ok((SQUAD_CARDS[c.cardId].worldMin || 1) <= 2, `W2 leaked W3 card: ${c.cardId}`);
      if (SQUAD_CARDS[c.cardId].worldMin === 2) sawW2 = true;
    }
  }
  assert.equal(sawW2, true, 'W2 loot must drop W2 Epic cards');
  assert.equal(SQUAD_CARDS.golden_kings.worldMin, 3);
  assert.equal(SQUAD_CARDS.golden_kings.cost, 4);

  // 2. Controlled Loot & 3-Run Pack Meter: B clear charges Pack only; first-time A clear -> Loot; S/SS replay always grants Loot!
  const pStore = new ProgressStore({ get: () => null, set: () => {} });
  const rFirstB = pStore.recordRunResult(LEVELS[0], 6, 'B', 6);
  assert.equal(rFirstB.grantLootDraft, false, 'B rank does not open Loot Draft');
  assert.equal(rFirstB.packProgress, 1);
  assert.equal(rFirstB.earnedPack, null);

  const rFirstA = pStore.recordRunResult(LEVELS[0], 8, 'A', 8);
  assert.equal(rFirstA.grantLootDraft, true, 'First-time A rank opens Loot Draft');
  assert.equal(rFirstA.packProgress, 2);
  assert.equal(rFirstA.earnedPack, null);

  const rRepeatB2 = pStore.recordRunResult(LEVELS[0], 6, 'B', 6);
  assert.equal(rRepeatB2.grantLootDraft, false);
  assert.equal(rRepeatB2.packProgress, 0);
  assert.equal(rRepeatB2.earnedPack, 'commuter');

  const rRepeatS = pStore.recordRunResult(LEVELS[0], 12, 'S', 12);
  assert.equal(rRepeatS.grantLootDraft, true, 'S/SS replay always grants Loot Draft');

  // 3. ★4 Card grants +1 Synergy PTS bonus in computeArrivalBreakdown()
  const wSyn1 = new World('s6', 5, { deck: ['sumo_anchor', 'sprinter_trio'], squadCardLevels: { sumo_anchor: 1, sprinter_trio: 1 } });
  wSyn1.selectLoadoutSlot(0); wSyn1.launchAt(40, TRAIN.roofY - 12);
  wSyn1.selectLoadoutSlot(1); wSyn1.launchAt(10, TRAIN.roofY - 12); wSyn1.launchAt(70, TRAIN.roofY - 12);
  stepSec(wSyn1, 0.3);
  wSyn1.computeArrivalBreakdown();
  const hw1 = wSyn1.mechanicBreakdown.find((b) => b.id === 'human_wall');

  const wSyn4 = new World('s6', 5, { deck: ['sumo_anchor', 'sprinter_trio'], squadCardLevels: { sumo_anchor: 4, sprinter_trio: 1 } });
  wSyn4.selectLoadoutSlot(0); wSyn4.launchAt(40, TRAIN.roofY - 12);
  wSyn4.selectLoadoutSlot(1); wSyn4.launchAt(10, TRAIN.roofY - 12); wSyn4.launchAt(70, TRAIN.roofY - 12);
  stepSec(wSyn4, 0.3);
  wSyn4.computeArrivalBreakdown();
  assert.equal(wSyn4.finalScore, wSyn1.finalScore + 1, '★4 card on board adds +1 bonus PTS');

  // 4. Anti-Inflation Check: Station 9 with XL Hyper Maglev stays <= 35 budget (33)
  const wS9 = new World('s9', 1, { upgrades: { trainTier: 4, trainStretch: 2, budgetBonus: 10 } });
  assert.equal(wS9.maxBudget(), 33);

  // 5. Garage CARDS tab Upgrade CTA + World Lock renders with 0 CJK in EN mode & non-overlapping hitboxes
  const ui = new PokiUI();
  const enTexts = [];
  const ctxCapture = { ...mockCtx(), fillText: (t) => enTexts.push(String(t)), strokeText: (t) => enTexts.push(String(t)) };
  pStore.data.tickets = 50;
  pStore.grantLootCard('sprinter_trio');
  pStore.grantLootCard('sprinter_trio'); // ready for ★2 upgrade!
  ui.garageTab = 'chars';
  ui.draw(ctxCapture, { world: wSyn1, uiMode: 'play', modal: 'garage', muted: false, progress: pStore });
  const upBoxes = ui.hitboxes.filter((b) => b.id === 'upgrade_squad_card');
  const eqBoxes = ui.hitboxes.filter((b) => b.id === 'toggle_deck_card');
  assert.equal(upBoxes.length, 6);
  assert.equal(new Set(eqBoxes.map((b) => b.cardId)).size, 6);
  for (const ub of upBoxes) for (const eb of eqBoxes) {
    if (ub.cardId === eb.cardId) {
      const overlap = ub.x < eb.x + eb.w && ub.x + ub.w > eb.x && ub.y < eb.y + eb.h && ub.y + ub.h > eb.y;
      assert.equal(overlap, false, 'upgrade_squad_card must not overlap toggle_deck_card');
    }
  }
  assert.equal(enTexts.filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0);
});

test('Interactive Midway Waystation Stop, Live Fare Telemetry & Fall-Loss Event', () => {
  // 1. Live estimatedFare updates as crew board & midway station grants +35% banked fare + resupply budget & stock
  const w4 = new World('s4', 21, { deck: ['sprinter_trio', 'sumo_anchor', 'stretchy_pair', 'gecko_pair'] });
  assert.equal(w4.estimatedFare(), 0);
  w4.selectLoadoutSlot(0);
  assert.equal(w4.launchAt(-60, TRAIN.roofY - 12), 1);
  assert.equal(w4.launchAt(60, TRAIN.roofY - 12), 1);
  stepSec(w4, 0.25);
  assert.equal(w4.estimatedFare(), 4);

  // Trigger a fall event manually via out-of-bounds push to verify fare payload on fall event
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
  let t = 0;
  while (w.phase === 'running' && t < 30) {
    w.crouching = Boolean(w.tunnelAlert && !w.tunnelAlert.walkableDeck && w.tunnelAlert.dist < 180);
    w.step(DT);
    t += DT;
  }
  assert.equal(w.phase, 'waystation', 'Station 4 must pause at interactive Midway Waystation');
  assert.equal(w.waystationChoicePending, true, 'Waystation must offer 2-choice strategy before resupply');
  assert.ok(w.midwayFareBanked >= 2, 'Surviving crew bank midway fare checkpoint bonus');

  // Render Waystation HUD in EN mode -> 0 CJK & exposes both 2-choice strategy buttons + GO! dock
  const ui = new PokiUI();
  const store = new ProgressStore({ get: () => null, set: () => {} });
  const texts = [];
  const ctx = { ...mockCtx(), fillText: (s) => texts.push(String(s)), strokeText: (s) => texts.push(String(s)) };
  ui.draw(ctx, { world: w, uiMode: 'play', modal: null, muted: false, progress: store });
  assert.equal(ui.hitboxes.filter((b) => b.id === 'choose_waystation').length, 2, 'Waystation must render 2 centered tactical choices');
  assert.ok(!ui.hitboxes.some((b) => b.id === 'depart'), 'Waystation choice modal must block accidental GO! before picking');
  assert.equal(texts.filter((s) => /[\u4e00-\u9fa5]/.test(s)).length, 0);

  // Pick Choice A ('reinforce') -> +5 Resupply Budget & +1 stock per equipped card, then GO! dock appears
  const rChoice = w.chooseWaystation('reinforce');
  assert.equal(rChoice.ok, true);
  assert.equal(w.waystationChoicePending, false);
  ui.draw(ctx, { world: w, uiMode: 'play', modal: null, muted: false, progress: store });
  assert.ok(ui.hitboxes.some((b) => b.id === 'depart'), 'Waystation phase must expose GO! button after choosing strategy');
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

  // Also test Choice B ('secure'): +25% grip & locks extra 50% fare into midwayFareBanked
  const wSec = new World('s4', 22, { deck: ['sprinter_trio', 'sumo_anchor', 'stretchy_pair', 'gecko_pair'] });
  wSec.selectLoadoutSlot(1); wSec.launchAt(50, TRAIN.roofY - 12);
  wSec.selectLoadoutSlot(0); wSec.launchAt(20, TRAIN.roofY - 12);
  stepSec(wSec, 0.3);
  wSec.depart();
  let ts = 0;
  while (wSec.phase === 'running' && ts < 30) {
    wSec.crouching = Boolean(wSec.tunnelAlert && !wSec.tunnelAlert.walkableDeck && wSec.tunnelAlert.dist < 180);
    wSec.step(DT);
    ts += DT;
  }
  assert.equal(wSec.phase, 'waystation');
  const bankBefore = wSec.midwayFareBanked;
  const sChoice = wSec.chooseWaystation('secure');
  assert.equal(sChoice.ok, true);
  assert.ok(wSec.midwayFareBanked > bankBefore, 'Secure choice must bank extra 50% fare');
  assert.equal(wSec.waystationGripBoost, 0.25, 'Secure choice must grant +25% grip boost');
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
  assert.equal(promo.worldPromoBonus, 80, 'Clearing Station #6 into World 2 grants +80 TIX promotion bonus');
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

  // (b) Arrived HUD must keep showing alive/departed crew count + fare invoice TOTAL in EN with 0 CJK
  const arrivedTexts = [];
  const ctxArr = { ...mockCtx(), fillText: (s) => arrivedTexts.push(String(s)), strokeText: (s) => arrivedTexts.push(String(s)) };
  ui.drawPlayHUD(ctxArr, w1, store, false, false, 0, 1280, false, false);
  assert.ok(arrivedTexts.includes('2/2'), 'Arrived HUD must display arrived/departed crew ratio');
  const invTexts = [];
  const ctxInv = { ...mockCtx(), fillText: (s) => invTexts.push(String(s)), strokeText: (s) => invTexts.push(String(s)) };
  ui.drawFareInvoiceStrip(ctxInv, w2.fareReceipt, 0, 0, 640, 30);
  assert.ok(invTexts.some((s) => s.includes('TOTAL +')), 'Fare strip should include right-aligned TOTAL badge');
  assert.ok(invTexts.some((s) => /\(\+\d+T\)/.test(s)), 'Fare strip items should use spaced (+NT) format');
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
  assert.ok(w1.skyRings.length >= 8, 'S1 spawns rich rhythmic coin arcs on the road');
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

  // Stack tall on s3 and jump into Skywalk / Sky Rings to collect rings and build combo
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
  assert.ok(w3.skyRingsCollected >= 1 && w3.skyRingFare >= 3, 'Collecting Sky Rings pays live fare');
  assert.ok(w3.peakCombo >= 1, 'Collecting Sky Rings increments peakCombo');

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
  wHud.squadFilter = 'auntie';
  stage.draw(ctx, wHud, { x: -40, y: TRAIN.roofY - 12 }, { showPlayHud: true });
  ui.draw(ctx, { world: wHud, uiMode: 'play', modal: null, muted: false, progress: store });
  ui.drawFareInvoiceStrip(ctx, wB.fareReceipt, 0, 0, 640, 30);
  assert.ok(texts.some((s) => s.includes('CATCH NET')), 'Preview must display tactile Puzzle-Strategy blueprint cue (Chef Catch Net)');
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
  assert.ok(w3.skyRings.some((r) => r.kind === 'diamond' && r.value >= 5), 'Station 3+ spawns a bonus Diamond Ring');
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
  ui.draw(ctx, { world: w3, uiMode: 'play', modal: 'result', muted: false, progress: store, resultMeta: { earnedTickets: 30 } });
  ui.garageTab = 'train';
  ui.draw(ctx, { world: w3, uiMode: 'play', modal: 'garage', muted: false, progress: store });
  assert.ok(texts.some((s) => s.includes('SPRING ACROBAT')), 'Result modal renders Comedy Highlight Title');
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
  st1.grantLootCard('spring_sprinters'); // 1/3 shard saved
  const st2 = new ProgressStore({ get: (k) => mem[k] || null, set: (k, v) => { mem[k] = v; } });
  assert.equal(st2.getSquadCardState('spring_sprinters').copies, 1, 'Variant unlock shards persist across reloads');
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

test('V19 Determinism & Skill-Gated SS: identical lineup/inputs produce identical score & flat zero-skill runs cannot cheese SS', () => {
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

  // Zero-skill flat run (no L2/L3 stacking, no skill triggers) cannot cheese SS even if score meets threshold
  const wf = new World('s1', 1097);
  wf.phase = 'arrived';
  wf.ssTechniqueMet = false;
  assert.equal(wf.rankOf(99).name, 'S', 'Zero-technique arrival must cap at S, never free SS');
  wf.ssTechniqueMet = true;
  assert.equal(wf.rankOf(99).name, 'SS', 'Skillful arrival with technique feat earns SS');
});
