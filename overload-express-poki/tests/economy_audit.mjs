import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEVELS, TRAIN_SKINS, RIDER_SKINS, stationReward, buildDailyLevel, buildEndlessLevel } from '../src/core/levels.js';
import { ProgressStore } from '../src/core/progress.js';

const scoreRuns = JSON.parse(readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''));
assert.equal(scoreRuns.length, 54, 'three input timings for every station');
const pay = (save, lv, score, riders = 8) => save.recordRunResult(lv, score, '', riders);
const paidCampaignLooks = [...RIDER_SKINS, ...TRAIN_SKINS.filter(paint => paint.price && !paint.mode)];
const requiredCampaignGold = paidCampaignLooks.reduce((sum, skin) => sum + skin.price, 0);

function replayChecks(store, level, score, receipt) {
  const wallet = store.wallet(level.isEndless);
  assert.equal(pay(store, level, score).earnedTickets, 0, level.id);
  assert.equal(pay(store, level, Math.max(0, score - 1)).earnedTickets, 0, level.id);
  assert.equal(store.wallet(level.isEndless), wallet);
  assert.equal(store.data.bestRewardByLevel[level.id], receipt.runReward);
}

function campaign(name, choose) {
  const store = new ProgressStore();
  let gross = 0, spent = 0;
  const ledger = [], purchases = [];
  for (const level of LEVELS) {
    const score = choose(level);
    const receipt = pay(store, level, score);
    replayChecks(store, level, score, receipt);
    assert.equal(store.wallet(true), 0, 'campaign never credits Endless');
    gross += receipt.earnedTickets;
    ledger.push({ station: level.index, score, earned: receipt.earnedTickets, gross,
      next: store.data.unlockedIdx + 1, gate: receipt.gate });
    for (const skin of paidCampaignLooks) {
      if (!store.cosmeticState(skin.id).canBuy) continue;
      const before = store.wallet();
      assert.ok(store.equipCosmetic(skin.id));
      assert.equal(before - store.wallet(), skin.price);
      assert.ok(store.equipCosmetic(skin.id));
      assert.equal(before - store.wallet(), skin.price, 'equipping a collected cosmetic is free');
      spent += skin.price;
      purchases.push({ station: level.index, id: skin.id, cost: skin.price });
    }
  }
  assert.equal(store.wallet(), gross - spent);
  assert.equal(store.wallet(true), 0);
  assert.equal(store.data.unlockedIdx, 17);
  assert.ok(store.isEndlessUnlocked());
  assert.ok(['mint', 'gold', 'sky'].every(id => store.isSkinUnlocked(id)));
  assert.ok(!store.equipCosmetic('aurora'));
  return { name, gross, spent, wallet: store.wallet(), medals: store.medalCount(), mastery: store.masteryCount(), purchases, ledger };
}

const report = {
  requiredCampaignGold,
  byGrade: ['B', 'A', 'S', 'SS'].map((grade, i) => ({ grade,
    gold: LEVELS.reduce((sum, level) => sum + stationReward(level, level.targets[i]), 0) })),
  campaign: [
    campaign('All S', level => level.targets[2]),
    campaign('All SS', level => level.targets[3]),
    campaign('Qualified formations', level => scoreRuns.find(row => row.station === level.index && row.timing === 0).fit.score),
  ],
};
assert.ok(report.campaign[0].spent < requiredCampaignGold);
assert.equal(report.campaign[1].spent, requiredCampaignGold);

const save = new ProgressStore();
const gateAttempts = [];
for (const level of LEVELS.slice(0, 12)) {
  pay(save, level, level.targets[0]);
  if (![6, 12].includes(level.index)) continue;
  const gate = save.chapterGate();
  assert.equal(gate?.station, level.index + 1);
  const medals = save.medalCount();
  const gold = save.wallet();
  pay(save, buildEndlessLevel(1), 101);
  assert.equal(save.medalCount(), medals);
  assert.equal(save.wallet(), gold);
  const eligible = LEVELS.slice(0, level.index).filter(lv => !save.data.milestonesClaimed[lv.id + '_S']);
  const retries = eligible.slice(0, gate.missing);
  for (const retry of retries) pay(save, retry, retry.targets[2]);
  assert.ok(save.isLevelUnlocked(level.index));
  gateAttempts.push({ station: gate.station, need: gate.required, missing: gate.missing, retries: retries.map(lv => lv.index) });
}
report.gates = gateAttempts;

const endless = new ProgressStore();
const endlessLedger = [];
for (let wave = 1; wave <= 12; wave++) {
  const level = buildEndlessLevel(wave);
  const result = pay(endless, level, level.targets[2]);
  replayChecks(endless, level, level.targets[2], result);
  assert.equal(endless.wallet(), 0);
  assert.equal(endless.medalCount(), 0);
  const eligible = endless.cosmeticState('aurora', true).canBuy;
  endlessLedger.push({ wave, score: level.targets[2], earned: result.earnedTickets,
    wallet: endless.wallet(true), auroraAvailable: eligible, paint: result.unlockedSkin?.id || null });
}
assert.equal(endlessLedger.find(row => row.paint)?.wave, 6);
assert.ok(endless.equipCosmetic('aurora', true));
assert.ok(endless.equipCosmetic('cyber', true));
assert.ok(!endless.equipCosmetic('cherry', true));
assert.ok(!endless.equipCosmetic('express_cap', true));
assert.equal(endless.wallet(), 0);
report.endless = { ledger: endlessLedger, spend: 510, wallet: endless.wallet(true),
  firstPurchasableWave: endlessLedger.find(row => row.auroraAvailable).wave };

const day = buildDailyLevel('20261129');
const daily = new ProgressStore();
const dailyClear = pay(daily, day, day.targets[0]);
replayChecks(daily, day, day.targets[0], dailyClear);
assert.equal(daily.wallet(true), 0);
assert.equal(daily.medalCount(), 0);
report.daily = { firstClear: dailyClear.earnedTickets, wallet: daily.wallet(), medals: 0, endlessWallet: 0 };

console.log(JSON.stringify(report, null, 2));
