import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEVELS, TRAIN_SKINS, RIDER_SKINS, stationReward, buildDailyLevel, buildEndlessLevel } from '../src/core/levels.js';
import { ProgressStore } from '../src/core/progress.js';

const rawEvidence = readFileSync(process.argv[2]);
const encoding = rawEvidence[0] === 0xff && rawEvidence[1] === 0xfe ? 'utf16le' : 'utf8';
const source = JSON.parse(rawEvidence.toString(encoding).replace(/^﻿/, ''));
const auditRun = trial => ({ score: trial.ratingScore, arrived: trial.arrived, grade: trial.rank });
const scoreRuns = Array.isArray(source) ? source : source.rows.flatMap(row => row.trials.S.map(simple => {
  const nearby = row.trials.A.find(run => run.timing === simple.timing);
  const basic = auditRun(nearby);
  const station = LEVELS.find(level => level.id === row.station).index;
  return { station, timing: simple.timing, fit: auditRun(simple), middle: [auditRun(simple)], casual: basic, twoLayer: basic };
}));
assert.equal(scoreRuns.length, 54, 'three input timings for every station');
const pay = (save, lv, score, riders = 8) => save.recordRunResult(lv, score, '', riders);
const paidCampaignLooks = [...RIDER_SKINS, ...TRAIN_SKINS.filter(paint => paint.price && !paint.mode)];
const requiredCampaignGold = paidCampaignLooks.reduce((sum, skin) => sum + skin.price, 0);

function replayChecks(store, level, score, receipt) {
  const replay = new ProgressStore();
  replay.data = structuredClone(store.data);
  const wallet = replay.wallet(level.isEndless);
  let replayedGold = 0;
  for (const points of [score, Math.max(0, score - 1)]) {
    const expected = level.isDaily || level.isEndless ? 0 : level.targets.filter(target => points >= target).length;
    const repeated = pay(replay, level, points);
    assert.equal(repeated.earnedGold, expected, level.id);
    assert.equal(repeated.replayGold, expected, level.id);
    assert.equal(repeated.recordGold, 0, level.id);
    replayedGold += expected;
  }
  assert.equal(replay.wallet(level.isEndless), wallet + replayedGold);
  assert.equal(replay.wallet(!level.isEndless), store.wallet(!level.isEndless));
  assert.equal(replay.data.bestRewardByLevel[level.id], receipt.runReward);
}

function campaign(name, choose) {
  const store = new ProgressStore();
  let gross = 0, spent = 0;
  const ledger = [], purchases = [];
  for (const level of LEVELS) {
    assert.ok(store.isLevelUnlocked(level.index - 1), level.id + ' available before first arrival');
    const score = choose(level);
    const receipt = pay(store, level, score);
    replayChecks(store, level, score, receipt);
    assert.equal(store.wallet(true), 0, 'campaign never credits Endless');
    gross += receipt.earnedGold;
    ledger.push({ station: level.index, score, earned: receipt.earnedGold, gross,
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

const rewardLadders = LEVELS.map(level => {
  const [b, a, s, ss] = level.targets;
  const rewards = level.targets.map(score => stationReward(level, score));
  assert.deepEqual(rewards, [Math.floor(level.sGold * 0.18), Math.floor(level.sGold * 0.55),
    level.sGold, level.sGold + level.masteryGold]);
  assert.ok(b < a && a < s && s < ss, level.id + ' grade lines are ordered');
  assert.equal(stationReward(level, b - 1), 0);
  assert.equal(stationReward(level, NaN), 0);
  assert.equal(stationReward(level, Infinity), 0);
  assert.equal(stationReward(level, ss + 1000), rewards[3]);
  for (let score = b; score <= ss; score++) {
    assert.ok(stationReward(level, score) >= stationReward(level, score - 1), level.id + ' monotonic rewards');
  }
  return { station: level.index, targets: level.targets, rewards };
});

const report = {
  requiredCampaignGold,
  rewardLadders,
  byGrade: ['B', 'A', 'S', 'SS'].map((grade, i) => ({ grade,
    gold: rewardLadders.reduce((sum, station) => sum + station.rewards[i], 0) })),
  campaign: [
    campaign('All S', level => level.targets[2]),
    campaign('All SS', level => level.targets[3]),
    campaign('Qualified formations', level => scoreRuns.find(row => row.station === level.index && row.timing === 0).fit.score),
  ],
};
assert.ok(report.campaign[0].spent < requiredCampaignGold);
assert.equal(report.campaign[1].spent, requiredCampaignGold);

const mixed = new ProgressStore();
const mixedAttempts = [], mixedGates = [];
let firstAffordable;
for (const level of LEVELS) {
  if (!mixed.isLevelUnlocked(level.index - 1)) {
    const gate = mixed.chapterGate();
    assert.equal(gate?.station, level.index);
    const earlier = LEVELS.slice(0, level.index - 1).filter(stage => !mixed.data.milestonesClaimed[stage.id + '_S']);
    const retries = earlier.slice(0, gate.missing);
    for (const retry of retries) {
      const trial = scoreRuns.find(row => row.station === retry.index && row.timing === 0).middle.find(run => run.grade === 'S');
      assert.ok(trial, retry.id + ' measured S must be available');
      const oldScore = mixed.data.bestByLevel[retry.id];
      const oldReward = mixed.data.bestRewardByLevel[retry.id];
      replayChecks(mixed, retry, oldScore, { runReward: oldReward });
      const receipt = pay(mixed, retry, trial.score, trial.arrived);
      assert.equal(receipt.earnedGold, stationReward(retry, trial.score) - oldReward);
      assert.ok(receipt.earnedGold > 0);
      mixedAttempts.push({ station: retry.index, kind: 'medal retry', score: trial.score, grade: trial.grade,
        previousReward: oldReward, earned: receipt.earnedGold, balance: mixed.wallet() });
      if (!firstAffordable && mixed.cosmeticState('express_cap').canBuy) {
        firstAffordable = { reached: level.index - 1, replayed: retry.index, balance: mixed.wallet() };
      }
    }
    assert.ok(mixed.isLevelUnlocked(level.index - 1));
    assert.equal(mixed.medalCount(level.index), gate.required);
    mixedGates.push({ station: level.index, earnedBefore: gate.medals, need: gate.required, retries: retries.map(stage => stage.index) });
  }
  const row = scoreRuns.find(run => run.station === level.index && run.timing === 0);
  const trial = [3, 8, 10].includes(level.index) ? row.middle.find(run => run.grade === 'S') : level.index % 2 ? row.casual : row.twoLayer;
  const receipt = pay(mixed, level, trial.score, trial.arrived);
  mixedAttempts.push({ station: level.index, kind: 'first clear', score: trial.score, grade: trial.grade,
    earned: receipt.earnedGold, balance: mixed.wallet() });
  if (!firstAffordable && mixed.cosmeticState('express_cap').canBuy) {
    firstAffordable = { reached: level.index, balance: mixed.wallet() };
  }
}
assert.deepEqual(mixedGates.map(gate => gate.station), [7, 13]);
assert.equal(mixed.data.unlockedIdx, 17);
assert.equal(mixed.wallet(), mixedAttempts.reduce((sum, row) => sum + row.earned, 0));
assert.equal(mixed.wallet(true), 0);
assert.ok(firstAffordable);
report.mixed = { wallet: mixed.wallet(), medals: mixed.medalCount(), firstAffordable, gates: mixedGates, attempts: mixedAttempts };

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
  endlessLedger.push({ wave, score: level.targets[2], earned: result.earnedGold,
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
report.daily = { firstClear: dailyClear.earnedGold, wallet: daily.wallet(), medals: 0, endlessWallet: 0 };

console.log(JSON.stringify(report, null, 2));
