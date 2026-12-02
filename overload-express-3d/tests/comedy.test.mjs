import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildChallengeShareText,
  composeTabloidReport,
  encodeChallengeQuery,
  evaluateFormation,
  evaluateSynergies,
  parseChallengeQuery,
} from '../src/core/comedy_systems.js';
import { GameSession, STATE } from '../src/core/game_state.js';
import { getLevel } from '../src/core/levels.js';
import { OverloadSim } from '../src/core/overload_sim.js';
import { getVehicle } from '../src/core/vehicles.js';

const DT = 0.05;

function createSession(level, listeners = {}) {
  return new GameSession({ level, vehicle: getVehicle(level.recommendedVehicle), listeners });
}

function board(session, slotId, config = {}) {
  assert.equal(session.placeSlot(slotId, { archetype: 'normal', ...config }).ok, true, slotId);
}

function departOnClearTrack(session) {
  assert.equal(session.depart(), true);
  session.track.entities = [];
}

function advance(session, frames, input = {}) {
  for (let i = 0; i < frames; i += 1) session.update(DT, input);
}

function passBeside(session, obstacle) {
  const passOnLeft = obstacle.x >= 0;
  const halfWidth = passOnLeft ? session.envelope.halfWidthRight : session.envelope.halfWidthLeft;
  const clearance = obstacle.w / 2 + halfWidth + 0.4;
  session.x = obstacle.x + (passOnLeft ? -clearance : clearance);
  session.z = obstacle.z - (obstacle.l + session.vehicle.length) / 2 - 0.1;
  session.vx = 0;
  session.track.entities = [obstacle];

  for (let i = 0; i < 60 && !obstacle.nearMissDone; i += 1) session.update(DT);
  assert.equal(obstacle.nearMissDone, true, `应擦肩通过 ${obstacle.type}`);
  assert.ok(!obstacle.hitOnce, `擦肩时不应撞上 ${obstacle.type}`);
}

test('健身壮汉加深避震压缩与偏心侧倾，杂技乘客站立更抗甩', () => {
  const side = 'slot_t3_left_01';
  function loadSide(archetype, pose) {
    const sim = new OverloadSim(getVehicle('moto'));
    assert.ok(sim.loadSlot('slot_t1_01', { archetype: 'normal' }));
    assert.ok(sim.loadSlot(side, { archetype, pose }));
    return sim;
  }

  const normal = loadSide('normal', 'cling');
  const gymbro = loadSide('gymbro', 'cling');
  assert.equal(normal.slotMetrics(side).mass, 65);
  assert.equal(gymbro.slotMetrics(side).mass, 130);
  advance(normal, 20);
  advance(gymbro, 20);
  assert.ok(gymbro.suspension > normal.suspension * 1.2, '同一挂点的压缩量应增加至少 20%');
  assert.ok(Math.abs(gymbro.roll) > Math.abs(normal.roll) * 1.5, '无转向时的侧倾幅度应增加至少 50%');

  const normalStand = loadSide('normal', 'stand');
  const acrobatStand = loadSide('acrobat', 'stand');
  assert.equal(normalStand.getPlacement(side).pose, 'stand');
  assert.equal(acrobatStand.getPlacement(side).pose, 'stand');
  const normalGrip = normalStand.gripOf(side);
  const acrobatGrip = acrobatStand.gripOf(side);
  assert.ok(acrobatGrip > normalGrip * 1.5, '杂技乘客站立时应有更大的抓握余量');
  advance(normalStand, 5, { latAccel: 18 });
  advance(acrobatStand, 5, { latAccel: 18 });
  const normalLoss = normalGrip - normalStand.gripOf(side);
  const acrobatLoss = acrobatGrip - acrobatStand.gripOf(side);
  assert.ok(normalLoss > 0 && acrobatLoss < normalLoss * 0.7, '同样的转向压力下杂技乘客抓握消耗应更少');
});

test('识别四种涌现阵型，贴地导弹流的实际目标速度提高约 6%', () => {
  const frontPair = ['slot_t1_01', 'slot_t1_02'];
  const speedSlots = [...frontPair, 'slot_t2_roof_01'];
  const cases = [
    { id: 'acrobat_parade', slots: frontPair, pose: 'stand' },
    { id: 'tilt_daredevil', slots: ['slot_t1_01', 'slot_t1_03'], pose: 'sit' },
    { id: 'mirror_squad', slots: [...speedSlots, 'slot_t2_roof_02'], pose: 'sit' },
    { id: 'street_express', slots: speedSlots, pose: 'sit' },
    { id: 'stealth_missile', slots: speedSlots, pose: 'prone' },
  ];
  const targetSpeeds = new Map();

  for (const { id, slots, pose } of cases) {
    const session = createSession(getLevel(7));
    for (const slotId of slots) board(session, slotId, { pose });
    assert.equal(evaluateFormation(session.sim, session.riders)?.id, id);
    assert.equal(session.depart(), true);
    assert.equal(session.formation?.id, id);
    targetSpeeds.set(id, session._effectiveTargetSpeed());
  }

  const speedRatio = targetSpeeds.get('stealth_missile') / targetSpeeds.get('street_express');
  assert.ok(Math.abs(speedRatio - 1.06) < 0.001, `贴地与普通阵型的目标速度比为 ${speedRatio}`);
});

test('咖喱热度由侧倾和擦肩累积后触发香辣冲刺，平稳送达奖励 60 金币', () => {
  const stunts = [];
  const spicy = createSession(getLevel(1), { onStunt: (event) => stunts.push(event.kind) });
  board(spicy, 'slot_t1_01', { archetype: 'curry' });
  departOnClearTrack(spicy);
  advance(spicy, 50);

  for (let i = 0; i < 20 && spicy.curryHeat === 0; i += 1) spicy.update(DT, { steer: 1 });
  assert.ok(spicy.curryHeat > 0, '剧烈侧倾应增加咖喱热度');
  assert.equal(spicy.spicyTimer, 0);

  for (let i = 0; i < 3 && spicy.spicyTimer === 0; i += 1) {
    passBeside(spicy, {
      type: 'car_slow', kind: 'obstacle', x: 0, z: spicy.z + 8, w: 1.6, l: 2.8, speed: 0,
    });
  }
  assert.ok(spicy.spicyTimer > 0, '擦肩累满热度后应进入冲刺');
  assert.equal(spicy.curryHeat, 0);
  assert.equal(spicy.tripLog.currySpilled, 1);
  assert.ok(stunts.includes('spicy_eruption'));
  spicy.z = spicy.track.length - 0.01;
  spicy.update(DT);
  assert.equal(spicy.lastArrival.survivors, 1);
  assert.equal(spicy.lastArrival.curryBonus, 0);

  const clean = createSession(getLevel(1));
  board(clean, 'slot_t1_01', { archetype: 'curry' });
  departOnClearTrack(clean);
  for (let i = 0; i < 2000 && clean.state === STATE.DRIVING; i += 1) clean.update(DT);
  assert.equal(clean.state, STATE.UNLOADING);
  assert.equal(clean.lastArrival.survivors, 1);
  assert.equal(clean.tripLog.currySpilled, 0);
  assert.equal(clean.lastArrival.curryBonus, 60);
});

test('暴发户跑满 2.5 秒撒币，迪斯科光环无需磁铁即可吸取金币', () => {
  const tips = [];
  const party = createSession(getLevel(4), { onRichTip: (event) => tips.push(event) });
  const control = createSession(getLevel(4));
  board(party, 'slot_t1_01', { archetype: 'rich' });
  board(party, 'slot_t1_02', { archetype: 'disco' });
  board(control, 'slot_t1_01', { archetype: 'rich' });
  board(control, 'slot_t1_02');
  departOnClearTrack(party);
  departOnClearTrack(control);

  advance(party, 49);
  assert.equal(tips.length, 0);
  assert.equal(party.coins, 0);
  party.update(DT);
  assert.equal(tips.length, 1);
  assert.ok(tips[0].coins > 0);
  assert.equal(party.coins, tips[0].coins);
  advance(control, 50);

  const coin = { type: 'coin', kind: 'pickup', x: 1.6, z: party.z + 0.8, w: 0.2, l: 0.2, value: 5 };
  const controlCoin = { ...coin };
  party.track.entities = [coin];
  control.track.entities = [controlCoin];
  const partyBefore = party.coins;
  const controlBefore = control.coins;
  party.update(DT);
  control.update(DT);
  assert.equal(party.magnetTimer, 0);
  assert.ok(coin.x < controlCoin.x, '光环应把金币拉向车辆');
  assert.equal(coin.active, false);
  assert.equal(party.coins - partyBefore, coin.value);
  assert.equal(control.coins, controlBefore, '普通乘客无法拾取同位置的金币');
});

test('S7 擦肩神牛触发斗牛特技和 100 金币悬赏，站立送达触发冲线悬赏', () => {
  const nearMisses = [];
  const stunts = [];
  const cowRun = createSession(getLevel(7), {
    onNearMiss: (event) => nearMisses.push(event),
    onStunt: (event) => stunts.push(event),
  });
  board(cowRun, 'slot_t1_01');
  board(cowRun, 'slot_t1_02');
  assert.equal(cowRun.dare.id, 'cow_bullfighter');
  assert.equal(cowRun.depart(), true);
  const cow = cowRun.track.entities.find(({ type }) => type === 'cow');
  assert.ok(cow, 'S7 应生成神牛');
  const coinsBefore = cowRun.coins;
  passBeside(cowRun, cow);
  assert.equal(nearMisses[0]?.type, 'cow');
  assert.equal(stunts[0]?.kind, 'cow_bullfighter');
  assert.equal(cowRun.dareCompleted, true);
  assert.equal(cowRun.coins - coinsBefore - nearMisses[0].gain - stunts[0].coins, 100);

  const level = getLevel(3);
  // 关闭优先级更高的限高杆悬赏，让第三关轮换到站立冲线。
  const standing = createSession({ ...level, features: { ...level.features, height: false } });
  board(standing, 'slot_t1_01', { pose: 'stand' });
  assert.equal(standing.dare.id, 'stand_finish');
  departOnClearTrack(standing);
  assert.equal(standing.dareCompleted, false);
  standing.z = standing.track.length - 0.01;
  standing.update(DT);
  assert.equal(standing.lastArrival.survivors, 1);
  assert.equal(standing.lastArrival.dareCompleted, true);
  assert.ok(standing.tripLog.events.some(({ type, dareId }) => type === 'dare_complete' && dareId === 'stand_finish'));
});

test('热搜小报随四种行程生成不同笑点和徽章，热度逐级上升', () => {
  const fullLoad = { delivered: 4, lost: 0, boarded: 4, capacity: 4, styleMult: 1 };
  const cases = [
    {
      summary: { ...fullLoad, delivered: 3 },
      events: [{ type: 'drop' }], headline: /半路飞走/, badge: /半路掉人/,
    },
    { summary: fullLoad, events: [], headline: /沙丁鱼/, badge: /零伤满载/ },
    {
      summary: fullLoad,
      events: [
        { type: 'cow_near_miss' },
        { type: 'stunt', kind: 'cow_bullfighter' },
        { type: 'dare_complete', dareId: 'cow_bullfighter' },
      ],
      headline: /牛角/, badge: /神牛贴脸/,
    },
    {
      summary: fullLoad,
      events: [
        { type: 'spicy_turbo', kind: 'spicy_eruption' },
        { type: 'stunt', kind: 'tilt_stunt' },
        { type: 'dare_complete', dareId: 'stunt_show' },
      ],
      headline: /咖喱味/, badge: /香辣喷射/,
    },
  ];
  const headlines = new Set();
  let previousHeat = 0;
  for (const { summary, events, headline, badge } of cases) {
    const report = composeTabloidReport(summary, { events });
    assert.match(report.headline, headline);
    assert.match(report.badges[0] ?? '', badge);
    assert.ok(report.heatScore > previousHeat, `${report.badges[0]} 的热度应高于上一条`);
    previousHeat = report.heatScore;
    headlines.add(report.headline);
  }
  assert.equal(headlines.size, cases.length);
});

test('v3.3 四类 3D 空间组合技识别并产生真实物理/经济收益', () => {
  // 1) 铁塔底座 human_tower：健身壮汉在 1 层，上方 2 层骑肩乘客在剧烈转向中抓握更稳
  const tower = createSession(getLevel(4));
  const baseCtrl = createSession(getLevel(4));
  const shoulderSlot = tower.vehicle.slots.find((s) => s.parentSlotId);
  assert.ok(shoulderSlot, 'moto 应存在 2 层骑肩挂点');
  board(tower, shoulderSlot.parentSlotId, { archetype: 'gymbro', pose: 'sit' });
  board(tower, shoulderSlot.id, { archetype: 'normal', pose: 'cling' });
  board(baseCtrl, shoulderSlot.parentSlotId, { archetype: 'normal', pose: 'sit' });
  board(baseCtrl, shoulderSlot.id, { archetype: 'normal', pose: 'cling' });
  assert.ok(evaluateSynergies(tower.sim, tower.riders).some((s) => s.id === 'human_tower'));
  assert.ok(!evaluateSynergies(baseCtrl.sim, baseCtrl.riders).some((s) => s.id === 'human_tower'));
  departOnClearTrack(tower);
  departOnClearTrack(baseCtrl);
  tower.speed = 18;
  baseCtrl.speed = 18;
  tower.sim.grip.set(shoulderSlot.id, 55);
  baseCtrl.sim.grip.set(shoulderSlot.id, 55);
  advance(tower, 12, { steer: 1 });
  advance(baseCtrl, 12, { steer: 1 });
  const towerGrip = tower.sim.occupied.has(shoulderSlot.id) ? tower.sim.gripOf(shoulderSlot.id) : 0;
  const ctrlGrip = baseCtrl.sim.occupied.has(shoulderSlot.id) ? baseCtrl.sim.gripOf(shoulderSlot.id) : 0;
  assert.ok(towerGrip > ctrlGrip, `铁塔底座应让上方乘客抓握更稳 (${towerGrip} vs ${ctrlGrip})`);

  // 2) 咖喱迪斯科 spice_party：加热速度 ×1.5
  const spicyCombo = createSession(getLevel(4));
  const spicySolo = createSession(getLevel(4));
  board(spicyCombo, 'slot_t1_01', { archetype: 'curry' });
  board(spicyCombo, 'slot_t1_02', { archetype: 'disco' });
  board(spicySolo, 'slot_t1_01', { archetype: 'curry' });
  board(spicySolo, 'slot_t1_02', { archetype: 'normal' });
  assert.ok(spicyCombo.hasSynergy('spice_party'));
  departOnClearTrack(spicyCombo);
  departOnClearTrack(spicySolo);
  spicyCombo._addCurryHeat(0.2);
  spicySolo._addCurryHeat(0.2);
  assert.ok(Math.abs(spicyCombo.curryHeat - 0.3) < 0.001, `咖喱迪斯科应按 1.5x 加热，实际 ${spicyCombo.curryHeat}`);
  assert.ok(Math.abs(spicySolo.curryHeat - 0.2) < 0.001);

  // 3) 贴身保镖 vip_bodyguard：壮汉贴身护送暴发户，抗甩更稳
  const guarded = createSession(getLevel(4));
  const unguarded = createSession(getLevel(4));
  board(guarded, 'slot_t1_01', { archetype: 'gymbro' });
  board(guarded, 'slot_t3_left_01', { archetype: 'rich', pose: 'cling' });
  board(unguarded, 'slot_t1_01', { archetype: 'normal' });
  board(unguarded, 'slot_t3_left_01', { archetype: 'rich', pose: 'cling' });
  assert.ok(guarded.hasSynergy('vip_bodyguard'));
  departOnClearTrack(guarded);
  departOnClearTrack(unguarded);
  advance(guarded, 12, { steer: 1 });
  advance(unguarded, 12, { steer: 1 });
  const guardedGrip = guarded.sim.occupied.has('slot_t3_left_01') ? guarded.sim.gripOf('slot_t3_left_01') : 0;
  const unguardedGrip = unguarded.sim.occupied.has('slot_t3_left_01') ? unguarded.sim.gripOf('slot_t3_left_01') : 0;
  assert.ok(guardedGrip >= unguardedGrip, `贴身保镖应提高暴发户抓握余量 (${guardedGrip} vs ${unguardedGrip})`);

  // 4) 土豪买单 curry_sponsor：暴发户 2.5s 撒币额外 +10
  const sponsor = createSession(getLevel(4));
  const soloRich = createSession(getLevel(4));
  board(sponsor, 'slot_t1_01', { archetype: 'curry' });
  board(sponsor, 'slot_t1_02', { archetype: 'rich' });
  board(soloRich, 'slot_t1_01', { archetype: 'normal' });
  board(soloRich, 'slot_t1_02', { archetype: 'rich' });
  assert.ok(sponsor.hasSynergy('curry_sponsor'));
  departOnClearTrack(sponsor);
  departOnClearTrack(soloRich);
  advance(sponsor, 50);
  advance(soloRich, 50);
  assert.equal(sponsor.coins - soloRich.coins, 10, '土豪买单应使暴发户每次撒币 +10');
});

test('v3.3 主动喜剧喇叭：站台拦截、行驶中震偏神牛/吓退行人/迪斯科回抓握 + 4.5s 冷却', () => {
  const stunts = [];
  const session = createSession(getLevel(7), { onStunt: (ev) => stunts.push(ev.kind) });
  board(session, 'slot_t1_01', { archetype: 'disco' });
  board(session, 'slot_t3_left_01', { archetype: 'normal', pose: 'cling' });
  assert.equal(session.triggerManualHorn().ok, false, '站台不可鸣笛');

  departOnClearTrack(session);
  const startGrip = 40;
  session.sim.grip.set('slot_t3_left_01', startGrip);
  const cow = { type: 'cow', kind: 'obstacle', x: 0.4, z: session.z + 10, w: 1.4, l: 2.0, state: 'idle' };
  const ped = { type: 'crosser', kind: 'obstacle', x: -0.5, z: session.z + 12, w: 0.6, l: 0.6, state: 'crossing', crossDir: 1, speed: 2 };
  const car = { type: 'car_slow', kind: 'obstacle', x: 0.2, z: session.z + 9, w: 1.6, l: 3.0, speed: 4 };
  session.track.entities = [cow, ped, car];

  const first = session.triggerManualHorn();
  assert.equal(first.ok, true);
  assert.equal(first.cowsNudged, 1);
  assert.equal(first.pedsCleared, 1);
  assert.equal(first.carsTaunted, 1);
  assert.equal(first.discoPulse, true);
  assert.equal(cow.x, 0.4, '神牛应从碰撞体当前位置启动侧跳');
  assert.equal(cow.state, 'startled');
  assert.equal(session.hornWaveTimer, 0.75);
  assert.equal(ped.state, 'flee', '横穿行人应被喇叭吓退');
  assert.ok(session.sim.gripOf('slot_t3_left_01') >= startGrip + 10, `迪斯科鸣笛应恢复抓握 +25% (实际 ${session.sim.gripOf('slot_t3_left_01')})`);
  assert.ok(stunts.includes('horn_cow'));
  assert.equal(session.tripLog.hornEvents, 1);

  const cdHit = session.triggerManualHorn();
  assert.equal(cdHit.ok, false);
  assert.equal(cdHit.reason, 'cooldown');

  advance(session, 3);
  assert.ok(cow.x > 0.4 && cow.x < 1.75 && cow.hornHop > 0);
  assert.equal(cow.hornHopDir, 1);
  advance(session, 6);
  assert.equal(cow.x, 1.75);
  assert.equal(cow.hornHop, 0);
  advance(session, 81); // 共 4.5s
  assert.equal(session.manualHornCd, 0);
  assert.equal(session.triggerManualHorn().ok, true, '冷却 4.5s 后可再次鸣笛');
});

test('v3.3 站台试车抖一抖：基于真实重心生成预告且严守不开启物理、不掉人', () => {
  const events = [];
  const session = createSession(getLevel(4), { onWobbleTest: (ev) => events.push(ev) });
  const emptyPreview = session.getWobblePreview();
  assert.equal(emptyPreview.targetRoll, 0);
  assert.match(emptyPreview.verdict, /先往车上塞/);
  assert.equal(session.sim.physicsActive, false);

  board(session, 'slot_t1_01', { archetype: 'normal', pose: 'sit' });
  board(session, 'slot_t3_left_01', { archetype: 'gymbro', pose: 'cling' });
  const tilted = session.getWobblePreview();
  assert.ok(Math.abs(tilted.targetRoll) > 0.1, `单侧健身壮汉试车应预测明显侧倾: ${tilted.targetRoll}`);
  assert.equal(session.lastQuip, tilted.verdict);
  assert.equal(events.length, 2);
  assert.equal(session.sim.physicsActive, false, '试车抖一抖绝不能开启站台物理模拟');
  assert.equal(session.sim.count, 2, '试车抖一抖绝不能掉人');
});

test('v3.3 翻车喜剧热搜头条与好友战书链接编解码闭环', () => {
  const zeroDrop = composeTabloidReport({ delivered: 0, lost: 4, boarded: 4, capacity: 4, styleMult: 1 }, { events: [] });
  assert.match(zeroDrop.headline, /全员半路跳伞/);
  assert.equal(zeroDrop.badges[0], '🪂 全员跳伞');

  const dumpling = composeTabloidReport(
    { delivered: 2, lost: 3, boarded: 5, capacity: 6, styleMult: 1 },
    { events: [], hornEvents: 2, synergies: [{ id: 'spice_party', name: '咖喱迪斯科', icon: '🔥' }] },
  );
  assert.match(dumpling.headline, /下饺子/);
  assert.ok(dumpling.badges.includes('📣 喇叭整活'));
  assert.ok(dumpling.badges.includes('🔥 咖喱迪斯科'));

  const payload = {
    levelId: 7,
    vehicleId: 'tuktuk',
    grade: 'S',
    elapsed: 24.5,
    delivered: 6,
    dropped: 1,
    formationName: '印度阅兵杂技团',
    heatScore: 18.4,
  };
  const query = encodeChallengeQuery(payload);
  assert.ok(query.startsWith('?ch=1'));
  const parsed = parseChallengeQuery(query);
  assert.deepEqual(parsed, payload);
  assert.equal(parseChallengeQuery('?lv=7'), null);
  assert.equal(parseChallengeQuery('?ch=1&lv=99'), null);

  const shareText = buildChallengeShareText({ ...payload, headline: zeroDrop.headline }, `http://82.157.43.206/${query}`);
  assert.match(shareText, /满载狂飙3D 热搜战书/);
  assert.ok(shareText.includes(`http://82.157.43.206/${query}`));
});
