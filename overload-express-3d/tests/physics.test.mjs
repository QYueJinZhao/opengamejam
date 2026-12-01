import test from 'node:test';
import assert from 'node:assert/strict';

import {
  VEHICLES,
  getVehicle,
  vehicleCapacity,
  tierCapacity,
} from '../src/core/vehicles.js';
import { OverloadSim, DUCK_HEIGHT_REDUCTION } from '../src/core/overload_sim.js';
import { computeEnvelope } from '../src/core/collision.js';
import { getLevel } from '../src/core/levels.js';
import { GameSession, STATE } from '../src/core/game_state.js';

const DT = 1 / 60;

function fullSim(vehicle) {
  const sim = new OverloadSim(vehicle);
  while (sim.loadNext());
  return sim;
}

function stepSim(sim, seconds, input = {}) {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i += 1) sim.update(DT, input);
}

function makeSession(levelId, vehicleId, load) {
  const level = getLevel(levelId);
  const vehicle = getVehicle(vehicleId);
  const session = new GameSession({ level, vehicle });
  session.setLoadCount(load);
  session.depart();
  return session;
}

test('四档载具挂点容量与 GDD 表格一致', () => {
  const expected = {
    escooter: [1, 2, 2, 5],
    moto: [2, 3, 3, 8],
    tuktuk: [4, 4, 5, 13],
    truck: [6, 6, 6, 18],
  };
  for (const [id, [t1, t2, t3, total]] of Object.entries(expected)) {
    const v = VEHICLES[id];
    assert.equal(vehicleCapacity(v), total, `${id} total`);
    assert.equal(tierCapacity(v, 1), t1, `${id} T1`);
    assert.equal(tierCapacity(v, 2), t2, `${id} T2`);
    assert.equal(tierCapacity(v, 3), t3, `${id} T3`);
    assert.equal(t1 + t2 + t3, total);
  }
});

test('链式依赖的 parentSlotId 必须真实存在', () => {
  for (const v of Object.values(VEHICLES)) {
    const ids = new Set(v.slots.map((s) => s.id));
    for (const s of v.slots) {
      if (s.parentSlotId) assert.ok(ids.has(s.parentSlotId), `${v.id}/${s.id} parent missing`);
      assert.ok(s.layer <= 2, '2 层硬上限');
    }
  }
});

test('每多装 1 人避震肉眼可见下沉；载重越高压缩越大', () => {
  const v = getVehicle('tuktuk');
  const empty = new OverloadSim(v);
  stepSim(empty, 2, {});
  const one = new OverloadSim(v);
  one.loadNext();
  stepSim(one, 2, {});
  const full = fullSim(v);
  stepSim(full, 2, {});
  assert.ok(one.suspension > empty.suspension + 0.008, '1 人应明显下沉');
  assert.ok(full.suspension > one.suspension + 0.02, '满载更深');
});

test('载重增加必降低加速度与跳跃高度', () => {
  const light = makeSession(4, 'moto', 1);
  const heavy = makeSession(4, 'moto', 8);
  for (let i = 0; i < 90; i += 1) {
    light.update(DT, { steer: 0, jump: false, duck: false });
    heavy.update(DT, { steer: 0, jump: false, duck: false });
  }
  assert.ok(light.speed > heavy.speed + 0.3, `轻载更快 ${light.speed} vs ${heavy.speed}`);

  const jumpLight = makeSession(4, 'moto', 1);
  const jumpHeavy = makeSession(4, 'moto', 8);
  let apexLight = 0;
  let apexHeavy = 0;
  for (let i = 0; i < 120; i += 1) {
    jumpLight.update(DT, { steer: 0, jump: i === 0, duck: false });
    jumpHeavy.update(DT, { steer: 0, jump: i === 0, duck: false });
    apexLight = Math.max(apexLight, jumpLight.y);
    apexHeavy = Math.max(apexHeavy, jumpHeavy.y);
  }
  assert.ok(apexLight > apexHeavy + 0.05, `轻载跳更高 ${apexLight} vs ${apexHeavy}`);
});

test('急变道离心力先耗外挂抓握并触发脱手，安全座不受影响', () => {
  const v = getVehicle('tuktuk');
  const sim = fullSim(v);
  const t1Ids = v.slots.filter((s) => s.tier === 1).map((s) => s.id);
  stepSim(sim, 1.5, { latAccel: 30, accel: 4 });
  assert.ok(sim.gripOf('slot_t3_left_01') < sim.gripOf('slot_t1_01'), '外挂抓握先下降');
  assert.equal(sim.gripOf('slot_t1_01'), 100);
  stepSim(sim, 3, { latAccel: 34, accel: 4 });
  const events = sim.drainEvents();
  const centrifugal = events.filter((e) => e.reason === 'centrifugal');
  assert.ok(centrifugal.length >= 1, '应出现离心脱手');
  assert.ok(
    centrifugal.every((e) => e.slot.tier === 3 || e.slot.layer >= 2 || e.slot.zone === 'roof'),
    '离心甩飞应优先红位/第 2 层',
  );
  for (const id of t1Ids) assert.ok(sim.isOccupied(id), 'T1 安全座不应被离心甩飞');
});

test('支撑位掉落必触发子挂点链式判定', () => {
  const v = getVehicle('tuktuk');
  const sim = fullSim(v);
  assert.ok(sim.isOccupied('slot_t2_shoulder_01'));
  const events = sim.detach('slot_t2_roof_01', 'side', { side: -1 });
  assert.ok(!sim.isOccupied('slot_t2_shoulder_01'), '骑肩子挂点应被连带拽飞');
  const chained = events.filter((e) => e.slotId === 'slot_t2_shoulder_01');
  assert.equal(chained.length, 1);
  assert.equal(chained[0].chain, true);
});

test('涡轮冲刺与 S 压低都锁定抓握、不掉人', () => {
  const v = getVehicle('truck');
  const turboSim = fullSim(v);
  stepSim(turboSim, 3, { latAccel: 45, accel: 8, turbo: true });
  assert.equal(turboSim.count, vehicleCapacity(v), '涡轮期间全员锁定');

  const duckSim = fullSim(v);
  stepSim(duckSim, 3, { latAccel: 45, accel: 8, ducking: true });
  assert.equal(duckSim.count, vehicleCapacity(v), '压低期间全员锁定');
});

test('按住 S：有效车高降低 0.65m、横向收窄 30%', () => {
  const v = getVehicle('tuktuk');
  const sim = fullSim(v);
  const normal = computeEnvelope(v, sim);
  stepSim(sim, 0.2, { latAccel: 0, ducking: true });
  const ducked = computeEnvelope(v, sim);
  assert.ok(Math.abs(ducked.height - (normal.height - DUCK_HEIGHT_REDUCTION)) < 0.02);
  assert.ok(Math.abs(ducked.halfWidthLeft - normal.halfWidthLeft * 0.7) < 1e-6);
  assert.ok(Math.abs(ducked.halfWidthRight - normal.halfWidthRight * 0.7) < 1e-6);
});

test('侧刮只掉擦碰侧外挂，另一侧保持', () => {
  const v = getVehicle('truck');
  const sim = fullSim(v);
  const before = sim.count;
  const events = sim.applySideImpact('right');
  assert.equal(events.length, 2);
  assert.ok(events.every((e) => e.slot.zone === 'right'));
  assert.ok(sim.isOccupied('slot_t3_left_01'));
  assert.equal(sim.count, before - 2);
});

test('追尾优先甩飞车头/车顶人员', () => {
  const v = getVehicle('truck');
  const sim = fullSim(v);
  const events = sim.applyRearImpact(20, 1);
  assert.ok(events.length >= 1);
  for (const e of events) {
    if (e.chain) continue;
    assert.ok(['front', 'roof', 'shoulder', 'rear'].includes(e.slot.zone), e.slot.zone);
  }
});

test('重落地弹飞车顶/车尾，S 压低可稳住', () => {
  const v = getVehicle('tuktuk');
  const sim = fullSim(v);
  const events = sim.applyVerticalImpact(8.5, false);
  assert.ok(events.length >= 1);
  assert.ok(events.every((e) => ['roof', 'shoulder', 'rear'].includes(e.slot.zone)));

  const sim2 = fullSim(v);
  const clamped = sim2.applyVerticalImpact(8.5, true);
  assert.equal(clamped.length, 0);
  assert.equal(sim2.count, vehicleCapacity(v));
});

test('限高横扫只扫掉超过杆下沿的第 2 层', () => {
  const v = getVehicle('tuktuk');
  const sim = fullSim(v);
  const swept = sim.applyHeightSweep(2.25);
  assert.equal(swept.length, 2);
  assert.ok(swept.every((e) => e.slot.layer === 2));

  const sim2 = fullSim(v);
  stepSim(sim2, 0.2, { ducking: true });
  const swept2 = sim2.applyHeightSweep(2.25);
  assert.equal(swept2.length, 0);
});

test('多趟闭环：卸客 → 0.4s 弹射回站 → 继续装下一批', () => {
  const level = getLevel(1);
  const session = new GameSession({ level, vehicle: getVehicle('escooter') });
  session.setLoadCount(1);
  session.depart();
  assert.equal(session.state, STATE.DRIVING);
  session.z = session.track.length - 0.01;
  session.update(DT, { steer: 0, jump: false, duck: false });
  assert.equal(session.state, STATE.UNLOADING);
  assert.equal(session.delivered, 1);
  assert.equal(session.passengersRemaining, level.passengers - 1);

  for (let i = 0; i < 120; i += 1) session.update(DT, { steer: 0, jump: false, duck: false });
  assert.equal(session.state, STATE.STATION, '应弹射回起点继续装车');
  assert.equal(session.loadCount, Math.min(session.capacity, session.passengersRemaining));
  assert.ok(session.elapsed > 1.5, '总计时器持续推进');
});

test('全部送达后进入结算并按计时线评级', () => {
  const level = getLevel(1);
  const session = new GameSession({ level, vehicle: getVehicle('escooter') });
  session.depart();
  session.z = session.track.length - 0.01;
  session.update(DT, { steer: 0, jump: false, duck: false });
  assert.equal(session.passengersRemaining, 0);
  for (let i = 0; i < 120; i += 1) session.update(DT, { steer: 0, jump: false, duck: false });
  assert.equal(session.state, STATE.RESULTS);
  assert.ok(session.results);
  assert.ok(['SS', 'S', 'A', 'B'].includes(session.results.grade));
  assert.equal(session.results.delivered, level.passengers);
});

test('半路掉人回站后剩余待送人数不变（不 Game Over）', () => {
  const level = getLevel(1);
  const session = new GameSession({ level, vehicle: getVehicle('escooter') });
  const sim = session.sim;
  while (sim.loadNext());
  session.depart();
  session.sim.detach('slot_t1_01', 'side', { side: 1 });
  session.update(DT, { steer: 0, jump: false, duck: false });
  session.z = session.track.length - 0.01;
  session.update(DT, { steer: 0, jump: false, duck: false });
  for (let i = 0; i < 120; i += 1) session.update(DT, { steer: 0, jump: false, duck: false });
  assert.equal(session.state, STATE.STATION);
  // 掉落的 1 人连带同支撑位的 2 人一起回起点队列：5 人只送达 2 人，剩 3 人
  const survivors = level.passengers - session.dropped;
  assert.equal(session.passengersRemaining, level.passengers - survivors);
  assert.ok(session.dropped >= 1);
});

test('实机驾驶：满挂皮卡高速猛打方向会甩飞外侧外挂，按住 S 可保人', () => {
  const level = getLevel(18);
  const truck = getVehicle('truck');
  const reckless = new GameSession({ level, vehicle: truck });
  reckless.depart();
  reckless.track.entities = []; // 清空障碍，纯验离心甩飞
  for (let i = 0; i < 120; i += 1) reckless.update(DT, { steer: 0, jump: false, duck: false });
  for (let i = 0; i < 120; i += 1) reckless.update(DT, { steer: 1, jump: false, duck: false });
  assert.ok(reckless.dropped >= 1, `应甩飞外侧外挂，实际 dropped=${reckless.dropped}`);
  assert.ok(reckless.loadCount < 18);

  const safe = new GameSession({ level, vehicle: truck });
  safe.depart();
  safe.track.entities = [];
  for (let i = 0; i < 120; i += 1) safe.update(DT, { steer: 0, jump: false, duck: false });
  for (let i = 0; i < 120; i += 1) safe.update(DT, { steer: 1, jump: false, duck: true });
  assert.equal(safe.dropped, 0, '按住 S 压低锁定抓握时不应掉人');
});
