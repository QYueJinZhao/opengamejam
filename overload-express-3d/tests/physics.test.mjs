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

test('四车型驾驶座始终保留，摆阵可满载并避开司机', () => {
  for (const vehicle of Object.values(VEHICLES)) {
    const sim = new OverloadSim(vehicle);
    assert.equal(sim.count, 0);
    const seat = vehicle.driver.seat;
    assert.equal(sim._conflictsAt(seat), true);
    while (sim.loadNext());
    assert.equal(sim.count, vehicle.slots.length);
    const nearest = sim.occupiedSlots().reduce((best, slot) => {
      const dist = s => Math.hypot(...s.localPos.map((v, i) => v - seat[i]));
      return dist(slot) < dist(best) ? slot : best;
    });
    sim.setSlotConfig(nearest.id, { offset: seat.map((v, i) => v - nearest.localPos[i]) });
    assert.deepEqual(sim.findOverlaps(), []);
    for (const mode of ['grid', 'center', 'symmetry', 'compact', 'free']) {
      sim.applyAlignment(mode);
      assert.deepEqual(sim.findOverlaps(), [], vehicle.id + ' ' + mode);
    }
    sim.unloadAll();
    assert.equal(sim.count, 0);
    assert.equal(sim._conflictsAt(seat), true);
  }
});

test('增减人数保留已编辑乘客的身份和位置', () => {
  const session = new GameSession({ level: getLevel(7), vehicle: getVehicle('tuktuk') });
  const id = 'slot_t1_01';
  session.placeSlot(id, { pose: 'stand', yaw: Math.PI, offset: [-0.15, 0.13, 0] });
  const rider = structuredClone(session.getRiders()[0]);
  session.adjustLoadCount(4);
  session.adjustLoadCount(2);
  assert.equal(session.sim.count, 2);
  assert.deepEqual(session.getRiders().find(r => r.slot.id === id), rider);
});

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

test('三档紧凑载具挂点容量与 GDD 表格一致（已移除四轮）', () => {
  const expected = {
    escooter: [1, 2, 2, 5],
    moto: [2, 3, 3, 8],
    tuktuk: [4, 4, 5, 13],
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
  const centrifugal = events.filter((e) => e.type === 'detach' && e.reason === 'centrifugal');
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
  assert.deepEqual(events.map(e => e.slotId), ['slot_t2_roof_01']);
  const warning = sim.drainEvents().find(e => e.type === 'chain_warning');
  assert.equal(warning.parentSlotId, 'slot_t2_roof_01');
  assert.equal(warning.slotId, 'slot_t2_shoulder_01');
  assert.equal(warning.delay, 0.12);
  sim.update(0.119);
  assert.ok(sim.isOccupied('slot_t2_shoulder_01'), '支撑脱落后仍保留 0.12s 惊呼时间');
  sim.update(0.001);
  assert.ok(!sim.isOccupied('slot_t2_shoulder_01'));
  const chained = sim.drainEvents().filter(e => e.type === 'detach' && e.slotId === warning.slotId);
  assert.equal(chained.length, 1);
  assert.equal(chained[0].chain, true);
  assert.equal(chained[0].reason, 'chain');
});

test('涡轮冲刺与 S 压低都锁定抓握、不掉人', () => {
  const v = getVehicle('tuktuk');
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
  const v = getVehicle('tuktuk');
  const sim = fullSim(v);
  const before = sim.count;
  const events = sim.applySideImpact('right');
  stepSim(sim, 0.16);
  const allEvents = [...events, ...sim.drainEvents().filter((e) => e.type === 'detach')];
  assert.ok(allEvents.length >= 2);
  assert.ok(allEvents.every((e) => e.slot.zone === 'right'));
  assert.ok(sim.isOccupied('slot_t3_left_01'));
  assert.equal(sim.count, before - 2);
});

test('追尾优先甩飞车头/车顶人员', () => {
  const v = getVehicle('tuktuk');
  const sim = fullSim(v);
  const events = sim.applyRearImpact(20, 1);
  assert.ok(events.length >= 1);
  for (const e of events) {
    if (e.chain) continue;
    assert.ok(['front', 'roof', 'shoulder', 'rear'].includes(e.slot.zone), e.slot.zone);
  }
});

test('同一次重砸只弹飞站立或原本残血的乘客，S 压低可稳住', () => {
  const v = getVehicle('tuktuk');
  const sim = fullSim(v);
  const id = 'slot_t3_rear_01';
  assert.equal(sim.applyVerticalImpact(8.5, false).length, 0, '原本抓牢且未站立者仅扣抓握');
  assert.ok(sim.gripOf(id) < sim.slotMetrics(id).gripMax - 10);
  const exposed = fullSim(v);
  exposed.setSlotConfig('slot_t2_shoulder_01', { pose: 'stand' });
  exposed.grip.set(id, 1);
  const events = exposed.applyVerticalImpact(8.5, false);
  assert.deepEqual(new Set(events.map(e => e.slotId)), new Set([id, 'slot_t2_shoulder_01']));
  assert.ok(events.every(e => e.reason === 'vertical'));

  const sim2 = fullSim(v);
  sim2.grip.set(id, 1);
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

test('多趟闭环：冲线顿帧拍照冻结计时 → 卸客停留 → 0.4s 弹射回站 → 空车待摆', () => {
  const level = getLevel(1);
  const session = new GameSession({ level, vehicle: getVehicle('escooter') });
  assert.equal(session.loadCount, 0, '站台初始空车，由玩家自主放置');
  session.placeSlot('slot_t1_01');
  session.depart();
  assert.equal(session.state, STATE.DRIVING);
  for (let i = 0; i < 30; i += 1) session.update(DT, { steer: 0, jump: false, duck: false });
  const elapsedBeforeArrive = session.elapsed;
  assert.ok(elapsedBeforeArrive > 0.4, '驾驶阶段推进计时');

  session.z = session.track.length - 0.01;
  session.update(DT, { steer: 0, jump: false, duck: false });
  assert.equal(session.state, STATE.UNLOADING);
  assert.equal(session.unloadPhase, 'photo', '冲线先进入顿帧拍照子阶段');
  assert.equal(session.loadCount, 1, '拍照瞬间幸存乘客仍留在车上供抓拍');
  assert.equal(session.delivered, 1);
  assert.equal(session.passengersRemaining, level.passengers - 1);

  const elapsedAtArrive = session.elapsed;
  for (let i = 0; i < 140; i += 1) session.update(DT, { steer: 0, jump: false, duck: false });
  assert.equal(session.state, STATE.STATION, '停留结束后应弹射回起点继续摆位');
  assert.equal(session.loadCount, 0, '回站后保持空车待玩家自由安置（可一键沿用上趟）');
  assert.ok(Math.abs(session.elapsed - elapsedAtArrive) < 1e-6, '顿帧拍照与弹射回站不扣除竞速时间');
  assert.equal(session.applyLastLayout(), 1, '支持一键沿用上一趟摆位');
});

test('全部送达后进入结算并按计时线评级', () => {
  const level = getLevel(1);
  const session = new GameSession({ level, vehicle: getVehicle('escooter') });
  session.loadMaxPreset();
  session.depart();
  session.z = session.track.length - 0.01;
  session.update(DT, { steer: 0, jump: false, duck: false });
  assert.equal(session.passengersRemaining, 0);
  for (let i = 0; i < 140; i += 1) session.update(DT, { steer: 0, jump: false, duck: false });
  assert.equal(session.state, STATE.RESULTS);
  assert.ok(session.results);
  assert.ok(['SS', 'S', 'A', 'B'].includes(session.results.grade));
  assert.equal(session.results.delivered, level.passengers);
});

test('半路掉人回站后剩余待送人数不变（不 Game Over）', () => {
  const level = getLevel(1);
  const session = new GameSession({ level, vehicle: getVehicle('escooter') });
  session.loadMaxPreset();
  session.depart();
  session.sim.detach('slot_t1_01', 'side', { side: 1 });
  session.update(DT, { steer: 0, jump: false, duck: false });
  session.z = session.track.length - 0.01;
  session.update(DT, { steer: 0, jump: false, duck: false });
  for (let i = 0; i < 140; i += 1) session.update(DT, { steer: 0, jump: false, duck: false });
  assert.equal(session.state, STATE.STATION);
  const survivors = level.passengers - session.dropped;
  assert.equal(session.passengersRemaining, level.passengers - survivors);
  assert.ok(session.dropped >= 1);
});

test('驾驶输入：满载高速连续急甩会甩飞，按 S 做同一组动作可保人', () => {
  const level = getLevel(18);
  const tuktuk = getVehicle('tuktuk');
  const reckless = new GameSession({ level, vehicle: tuktuk });
  reckless.loadMaxPreset();
  reckless.depart();
  reckless.track.entities = []; // 清空障碍，纯验离心甩飞
  for (let i = 0; i < 120; i += 1) reckless.update(DT, { steer: 0, jump: false, duck: false });
  for (let i = 0; i < 180; i += 1) reckless.update(DT, { steer: Math.floor(i / 18) % 2 ? -1 : 1 });
  assert.ok(reckless.dropped >= 1, `应甩飞外侧外挂，实际 dropped=${reckless.dropped}`);
  assert.ok(reckless.loadCount < 13);

  const safe = new GameSession({ level, vehicle: tuktuk });
  safe.loadMaxPreset();
  safe.depart();
  safe.track.entities = [];
  for (let i = 0; i < 120; i += 1) safe.update(DT, { steer: 0, jump: false, duck: false });
  for (let i = 0; i < 180; i += 1) safe.update(DT, { steer: Math.floor(i / 18) % 2 ? -1 : 1, duck: true });
  assert.equal(safe.dropped, 0, '按住 S 压低锁定抓握时不应掉人');
});

test('姿态物理：车顶/骑肩切趴伏免按 S 过限高；切站立增高且禁止背人', () => {
  const v = getVehicle('tuktuk');
  const sim = new OverloadSim(v);
  sim.loadSlot('slot_t2_roof_01', { pose: 'cling' });
  sim.loadSlot('slot_t2_shoulder_01', { pose: 'sit' });
  assert.ok(sim.topHeight > 2.25, '默认 2 层骑肩高于限高杆');

  // 骑肩切趴伏后可不按 S 直接穿过 2.25m 限高杆
  sim.setSlotConfig('slot_t2_shoulder_01', { pose: 'prone' });
  assert.ok(sim.topHeight < 2.25, `趴伏后车高应低于 2.25m，实际=${sim.topHeight}`);
  assert.equal(sim.applyHeightSweep(2.25).length, 0);

  // 底层车顶切趴伏后不能背人，自动卸下上方骑肩
  const res = sim.setSlotConfig('slot_t2_roof_01', { pose: 'prone' });
  assert.deepEqual(res.unloadedChildren, ['slot_t2_shoulder_01']);
  assert.equal(sim.canLoad('slot_t2_shoulder_01'), false);

  // 切站立后 1 层即超过 2.25m（可够高空时钟，也怕限高杆）
  sim.setSlotConfig('slot_t2_roof_01', { pose: 'stand' });
  assert.ok(sim.topHeight > 2.25, `车顶站立应高于 2.25m，实际=${sim.topHeight}`);
});

test('朝向矢量物理：外挂朝外变宽增捞钱但更怕离心，朝内更窄更稳', () => {
  const v = getVehicle('tuktuk');
  const inwardSim = new OverloadSim(v);
  inwardSim.loadSlot('slot_t3_left_01', { pose: 'cling', yaw: Math.PI / 2 }); // 朝右(+X)=面向车内
  const outwardSim = new OverloadSim(v);
  outwardSim.loadSlot('slot_t3_left_01', { pose: 'cling', yaw: -Math.PI / 2 }); // 朝左(-X)=面朝车外

  assert.ok(outwardSim.sideWidths().left > inwardSim.sideWidths().left + 0.12, '朝外应增宽');
  assert.ok(outwardSim.pickupReach() > inwardSim.pickupReach() + 0.2, '朝外捞钱臂展更大');

  stepSim(inwardSim, 0.25, { latAccel: 22 });
  stepSim(outwardSim, 0.25, { latAccel: 22 });
  assert.ok(inwardSim.gripOf('slot_t3_left_01') > 0, '朝内仍抓牢');
  assert.ok(
    outwardSim.gripOf('slot_t3_left_01') < inwardSim.gripOf('slot_t3_left_01'),
    '朝外反手抓车时离心抓握消耗更快',
  );
});

// 清空随机赛道，只通过 GameSession 的驾驶、鸣笛与碰撞入口施加受控输入。
function drivingRig({ full = false, disco = false, stand = false, listeners = {} } = {}) {
  const session = new GameSession({ level: getLevel(18), vehicle: getVehicle('tuktuk'), listeners });
  if (full) session.setLoadCount(session.capacity, { archetype: 'normal' });
  else {
    session.placeSlot('slot_t1_01', { archetype: disco ? 'disco' : 'normal' });
    session.placeSlot('slot_t3_left_01', { archetype: 'normal', pose: stand ? 'stand' : 'cling' });
  }
  assert.equal(session.depart(), true);
  session.track.entities = [];
  session.speed = 18;
  return session;
}

test('一条车道内的高速单次避障与持续顶墙均保人，墙边横向载荷归零', () => {
  const session = drivingRig({ full: true });
  const start = new Map(session.sim.grip);
  const minimum = new Map(start);
  for (let i = 0; i < 90 && session.x < session.track.laneWidth; i++) {
    session.update(DT, { steer: 1 });
    for (const [id, grip] of session.sim.grip) minimum.set(id, Math.min(grip, minimum.get(id)));
  }
  assert.ok(session.x >= session.track.laneWidth);
  assert.ok(minimum.get('slot_t3_left_01') < start.get('slot_t3_left_01'));
  for (const [id, grip] of start) assert.ok(minimum.get(id) >= grip * 0.75, id);
  stepSim(session, 1, { steer: 1 });
  assert.equal(session.vx, 0);
  assert.equal(session.sim.latAccel, 0);
  stepSim(session, 2, { steer: 1 });
  assert.equal(session.loadCount, start.size);
  for (const [id, grip] of start) assert.equal(session.sim.gripOf(id), grip);
});

test('0.55s 内对向快速切舵才有甩鞭，超过 1.2s 的高速满载硬压弯可致险', () => {
  const quick = drivingRig({ full: true });
  const slow = drivingRig({ full: true });
  stepSim(quick, 0.4, { steer: 1 });
  stepSim(slow, 0.65, { steer: 1 });
  quick.update(DT, { steer: -1 });
  slow.update(DT, { steer: -1 });
  assert.ok(quick.vx > 0 && slow.vx > 0, '反向按下时车辆仍向前一次转向的方向滑动');
  assert.ok(quick.whipTime > 0);
  assert.equal(slow.whipTime, 0);
  assert.ok(Math.abs(quick.sim.latAccel) > Math.abs(slow.sim.latAccel));
  const events = [];
  const turn = drivingRig({ full: true, listeners: { onGripDanger: e => events.push(e), onDetach: e => events.push(e) } });
  turn.x = -turn.track.roadHalfWidth + 0.16;
  stepSim(turn, 1.2, { steer: 1 });
  assert.equal(events.filter(e => e.state === 'grace').length, 0);
  stepSim(turn, 1.2, { steer: 1 });
  assert.ok(events.some(e => e.state === 'grace' && e.reason === 'centrifugal'));
  assert.ok(events.some(e => e.type === 'detach' && e.impulse.x < 0));
});

test('回正 0.35s 后每秒回 22 点，以各挂点自身上限的 50% 区分警告', () => {
  const sim = new OverloadSim(getVehicle('tuktuk'));
  const id = 'slot_t3_left_01';
  sim.loadSlot(id);
  const max = sim.gripOf(id);
  sim.grip.set(id, max * 0.49);
  stepSim(sim, 0.35);
  assert.equal(sim.gripOf(id), max * 0.49);
  assert.equal(sim.stateOf(id), 'flag');
  stepSim(sim, 1);
  assert.ok(Math.abs(sim.gripOf(id) - max * 0.49 - 22) < 1e-8);
  assert.equal(sim.stateOf(id), 'normal');
  stepSim(sim, 2);
  assert.equal(sim.gripOf(id), max);
});

function bananaDanger(options) {
  const events = [];
  const session = drivingRig({ ...options, listeners: {
    onGripDanger: e => events.push(e), onGripRescue: e => events.push(e), onDetach: e => events.push(e),
  } });
  session.track.entities = [{ id: 9, type: 'banana_slick', kind: 'obstacle', x: -0.05, z: 0.4, w: 2, l: 1 }];
  const id = 'slot_t3_left_01';
  for (let i = 0; i < 90 && session.sim.stateOf(id) !== 'grace'; i++) session.update(DT);
  assert.equal(session.sim.stateOf(id), 'grace');
  assert.equal(session.sim.gripOf(id), 0);
  assert.deepEqual(events.map(e => e.state), ['flag', 'grace']);
  assert.ok(events.every(e => e.slotId === id && e.reason === 'slip'));
  assert.equal(events[1].remaining, 0.75);
  return { session, events, id };
}

test('香蕉失控：外侧预警后留足 0.75s；不操作和普通喇叭均会甩飞', () => {
  const { session, events, id } = bananaDanger();
  assert.equal(session.triggerManualHorn().discoPulse, false);
  stepSim(session, 44 * DT);
  assert.ok(session.sim.isOccupied(id));
  assert.equal(session.sim.stateOf(id), 'grace');
  session.update(DT);
  assert.equal(session.sim.isOccupied(id), false);
  assert.ok(session.sim.isOccupied('slot_t1_01'));
  assert.equal(session.droppedThisTrip, 1);
  assert.equal(events.at(-1).type, 'detach');
  assert.equal(events.at(-1).reason, 'slip');
  assert.ok(events.at(-1).impulse.x < 0);
});

test('抢救期最后一帧按 S、反向修舵或迪斯科鸣笛，立即捞回 35% 并仅发一次 15 金币', () => {
  for (const action of ['duck', 'countersteer', 'disco']) {
    const { session, events, id } = bananaDanger({ disco: action === 'disco' });
    stepSim(session, 44 * DT);
    const before = session.coins;
    if (action === 'disco') session.triggerManualHorn();
    else session.update(DT, action === 'duck' ? { duck: true } : { steer: -0.3 });
    assert.equal(session.sim.stateOf(id), 'flag', action);
    assert.equal(session.sim.gripOf(id), session.sim.slotMetrics(id).gripMax * 0.35, action);
    assert.equal(session.coins - before, 15, action);
    assert.equal(events.at(-1).type, 'grip_rescue');
    assert.equal(events.at(-1).reason, action);
    assert.equal(events.at(-1).coins, 15);
    stepSim(session, 2);
    assert.equal(events.filter(e => e.type === 'grip_rescue').length, 1);
    assert.equal(session.dropped, 0, action);
  }
});

test('蛇形急甩进入濒危，松键回正或反向轻修舵都能立即救车', () => {
  for (const reason of ['center', 'countersteer']) {
    const rescues = [];
    const session = drivingRig({ listeners: { onGripRescue: e => rescues.push(e) } });
    const id = 'slot_t3_left_01';
    for (let i = 0; i < 180 && session.sim.stateOf(id) !== 'grace'; i++) {
      session.update(DT, { steer: Math.floor(i / 18) % 2 ? -1 : 1 });
    }
    assert.equal(session.sim.stateOf(id), 'grace');
    session.update(DT, { steer: reason === 'center' ? 0 : -Math.sign(session.vx) * 0.35 });
    assert.equal(rescues[0]?.reason, reason);
    assert.equal(rescues[0]?.slotId, id);
    assert.equal(session.sim.gripOf(id), session.sim.slotMetrics(id).gripMax * 0.35);
  }
});

test('冲线前失去底座：计时当帧冻结，延时掉落只记一次且不计送达', () => {
  const events = [];
  const session = drivingRig({ full: true, listeners: { onDetach: e => events.push(e) } });
  const initial = session.loadCount;
  session.sim.detach('slot_t2_roof_01', 'side', { side: -1 });
  session.z = session.track.length - 0.01;
  session.update(DT);
  const elapsedAtLine = session.elapsed;
  assert.ok(session.sim.isOccupied('slot_t2_shoulder_01'));
  stepSim(session, 0.15);
  assert.equal(session.elapsed, elapsedAtLine);
  assert.equal(session.lastArrival.survivors, initial - 2);
  assert.deepEqual(events.map(e => e.reason), ['side', 'chain']);
});

test('平地起跳、坡道重砸、落地帧按 S 和碾压减速带各自按来源判定', () => {
  const id = 'slot_t3_left_01';
  for (const scenario of ['flat', 'balloon', 'ramp', 'brace', 'bump', 'jumpBump']) {
    const lands = [];
    const impacts = [];
    const session = drivingRig({ stand: true, listeners: {
      onLand: e => lands.push(e), onImpact: e => impacts.push(e),
    } });
    if (scenario === 'balloon') {
      // 气球主动跳会获得比普通坡道更高的冲击速度，仍按平地跳规则处理。
      session.balloonTimer = 3;
    } else if (scenario !== 'flat') {
      const type = ['ramp', 'brace'].includes(scenario) ? 'ramp' : 'speed_bump';
      session.track.entities = [{ type, kind: 'obstacle', x: 0, z: scenario === 'jumpBump' ? 3.5 : 0.4, w: 4, l: 1 }];
    }
    session.update(DT, { jump: ['flat', 'balloon', 'jumpBump'].includes(scenario) });
    const max = session.sim.slotMetrics(id).gripMax;
    for (let i = 0; i < 120 && !lands.length; i++) {
      const landingFrame = session.vy < 0 && session.y + (session.vy - 15 * DT) * DT <= 0;
      session.update(DT, { duck: scenario === 'brace' && landingFrame });
    }
    assert.ok(session.sim.isOccupied('slot_t1_01'), scenario);
    if (scenario === 'ramp' || scenario === 'bump') {
      assert.equal(session.sim.isOccupied(id), false, scenario);
      assert.ok(session.tripLog.events.some(e => e.reason === 'vertical'), scenario);
    } else {
      assert.equal(lands.length, 1, scenario);
      assert.equal(lands[0].dropped, 0, scenario);
      assert.ok(session.sim.gripOf(id) >= max - 10, scenario);
      assert.equal(impacts.length, 0, scenario);
    }
  }
});

test('左右偏心摆位产生明显静态侧倾与跑偏', () => {
  const v = getVehicle('tuktuk');
  const leftHeavy = new OverloadSim(v);
  leftHeavy.loadSlot('slot_t3_left_01');
  leftHeavy.loadSlot('slot_t3_left_02');
  stepSim(leftHeavy, 1.2, { latAccel: 0 });
  assert.ok(leftHeavy.roll < -0.04, `左侧重应明显左倾，roll=${leftHeavy.roll}`);
  assert.ok(leftHeavy.lateralDrift < -0.1, `左侧重应有轻度向左跑偏，drift=${leftHeavy.lateralDrift}`);
});

test('新路上道具：绑绳护盾、气球减重高跳、神喇叭清道、加速带、VIP 顺风客', () => {
  const level = getLevel(7);
  const v = getVehicle('tuktuk');

  // 1. 绑绳护盾抵挡侧刮掉人
  const s1 = new GameSession({ level, vehicle: v });
  s1.loadMaxPreset();
  s1.depart();
  s1.track.entities = [
    { id: 1, type: 'bungee_strap', kind: 'pickup', lane: 1, x: 0, z: 2, y: 0.95, w: 1, h: 1, l: 1, value: 5, active: true },
  ];
  s1.z = 2;
  s1.update(DT, { steer: 0, jump: false, duck: false });
  assert.equal(s1.sim.bungeeShield, 1);
  const dropped = s1.sim.applySideImpact('right', 2, 18);
  assert.equal(dropped.length, 0, '绑绳护盾应完整挡住一次侧刮掉人');
  assert.equal(s1.sim.bungeeShield, 0);

  // 2. 节庆气球束减重 + 超级跳
  const normal = new GameSession({ level, vehicle: v });
  normal.loadMaxPreset();
  normal.depart();
  normal.track.entities = [];
  normal.update(DT, { steer: 0, jump: true, duck: false });
  const normalVy = normal.vy;

  const floated = new GameSession({ level, vehicle: v });
  floated.loadMaxPreset();
  floated.depart();
  floated.track.entities = [];
  floated.balloonTimer = 5;
  floated.update(DT, { steer: 0, jump: true, duck: false });
  assert.ok(floated.vy > normalVy * 1.35, `气球起跳应明显更高 ${floated.vy} vs ${normalVy}`);

  // 3. 神喇叭清道：推开神牛 + 震碎水果摊得金币
  const hornRun = new GameSession({ level, vehicle: v });
  hornRun.placeSlot('slot_t1_01');
  hornRun.depart();
  const cow = { id: 10, type: 'cow', kind: 'obstacle', lane: 1, x: 0.1, z: 20, w: 1.6, h: 1.5, l: 2.3, active: true };
  const stall = { id: 11, type: 'fruit_stall', kind: 'obstacle', lane: 0, x: -4, z: 18, w: 1.5, h: 1.3, l: 1.7, active: true };
  hornRun.track.entities = [
    { id: 9, type: 'super_horn', kind: 'pickup', lane: 1, x: 0, z: 2, y: 0.95, w: 1, h: 1, l: 1, value: 1, active: true },
    cow,
    stall,
  ];
  hornRun.z = 2;
  hornRun.update(DT, { steer: 0, jump: false, duck: false });
  assert.equal(cow.x, 0.1, '鸣笛同帧神牛碰撞中心仍在起点');
  stepSim(hornRun, 0.5);
  assert.ok(Math.abs(cow.x) > 1.5, `神喇叭应逼退神牛，cow.x=${cow.x}`);
  assert.equal(stall.active, false, '神喇叭应震碎附近水果摊');
  assert.ok(hornRun.coins >= 15);

  // 4. VIP 顺风客：有空位时捞上车，送达顶 2 人进度
  const vipRun = new GameSession({ level, vehicle: v });
  vipRun.placeSlot('slot_t1_01');
  vipRun.depart();
  vipRun.track.entities = [
    { id: 20, type: 'vip_hitchhiker', kind: 'pickup', lane: 1, x: 0, z: 2, y: 0, w: 1, h: 1.8, l: 1, value: 2, side: 1, active: true },
  ];
  vipRun.z = 2;
  vipRun.update(DT, { steer: 0, jump: false, duck: false });
  assert.equal(vipRun.loadCount, 2, 'VIP 应登上空闲挂点');
  vipRun.z = vipRun.track.length - 0.01;
  vipRun.update(DT, { steer: 0, jump: false, duck: false });
  assert.equal(vipRun.delivered, 3, '1 普通 + 1 VIP 送达应计 3 人进度');
});

test('位置微调与挂点换位/互换：3D 偏移联动重心与车高，换位保留姿势与朝向', () => {
  const level = getLevel(7);
  const v = getVehicle('tuktuk');
  const session = new GameSession({ level, vehicle: v });
  session.placeSlot('slot_t1_01', { pose: 'stand', yaw: Math.PI });
  const h0 = session.sim.topHeight;
  const comX0 = session.sim.com.x;

  // 精细微调位置：向右 +0.24m、抬高 +0.24m
  session.nudgeSlotOffset('slot_t1_01', 0.24, 0.24, 0.16);
  assert.ok(session.sim.topHeight > h0 + 0.2, '抬高位置偏移应增大有效车高');
  assert.ok(session.sim.com.x > comX0 + 0.2, '右移位置偏移应同步右移重心');

  // 归位后恢复原位
  session.resetSlotOffset('slot_t1_01');
  assert.ok(Math.abs(session.sim.topHeight - h0) < 1e-6);

  // 移位到空挂点保留姿态与朝向
  const mv = session.moveSlot('slot_t1_01', 'slot_t1_02');
  assert.equal(mv.ok, true);
  assert.equal(mv.swapped, false);
  assert.equal(session.sim.isOccupied('slot_t1_01'), false);
  assert.equal(session.sim.isOccupied('slot_t1_02'), true);
  assert.equal(session.sim.getPlacement('slot_t1_02').pose, 'stand');
  assert.equal(session.sim.getPlacement('slot_t1_02').yaw, Math.PI);

  // 与另一位已放置乘客互换位置
  session.placeSlot('slot_t1_01', { pose: 'prone', yaw: 0 });
  const sw = session.moveSlot('slot_t1_01', 'slot_t1_02');
  assert.equal(sw.ok, true);
  assert.equal(sw.swapped, true);
  assert.equal(session.sim.getPlacement('slot_t1_01').pose, 'stand');
  assert.equal(session.sim.getPlacement('slot_t1_02').pose, 'prone');
});

test('双模式与时机门禁：站台始终关闭物理模拟，发车开车后物理模式开启、非模拟模式稳态不甩人', () => {
  const level = getLevel(18);
  const tuktuk = getVehicle('tuktuk');

  // 1. 物理模拟模式：站台期间 physicsActive === false，车体完全水平静止
  const phys = new GameSession({ level, vehicle: tuktuk, physicsMode: 'physics' });
  phys.placeSlot('slot_t3_left_01');
  phys.placeSlot('slot_t3_left_02');
  for (let i = 0; i < 60; i += 1) phys.update(DT, { steer: 0, jump: false, duck: false });
  assert.equal(phys.sim.physicsActive, false, '站台期间不得开启物理模拟');
  assert.equal(phys.sim.suspension, 0, '站台摆位避震保持静止不乱沉');
  assert.equal(phys.sim.roll, 0, '站台摆位车体保持水平不偏倾');

  // 发车开车瞬间才激活物理模拟
  phys.depart();
  phys.track.entities = [];
  assert.equal(phys.sim.physicsActive, true, '发车开车瞬间开启物理模拟');
  for (let i = 0; i < 90; i += 1) phys.update(DT, { steer: 0, jump: false, duck: false });
  assert.ok(phys.sim.suspension > 0.02, '开车后避震真实下沉');
  assert.ok(phys.sim.roll < -0.02, '开车后左侧重真实产生左倾');

  // 2. 非模拟模式：开车全程保持 physicsActive === false，急弯也不甩飞
  const staticRun = new GameSession({ level, vehicle: tuktuk, physicsMode: 'static' });
  staticRun.loadMaxPreset();
  staticRun.depart();
  staticRun.track.entities = [];
  assert.equal(staticRun.sim.physicsActive, false, '非模拟模式开车仍关闭物理模拟');
  for (let i = 0; i < 120; i += 1) staticRun.update(DT, { steer: 0, jump: false, duck: false });
  for (let i = 0; i < 120; i += 1) staticRun.update(DT, { steer: 1, jump: false, duck: false });
  assert.equal(staticRun.dropped, 0, '非模拟模式急弯不甩飞外挂');
  assert.equal(staticRun.sim.roll, 0, '非模拟模式车身不侧倾');
  assert.equal(staticRun.sim.suspension, 0, '非模拟模式避震不下沉');
});

test('放置决定 3D 位置 + 5 种对齐方式严格 0 重叠（覆盖全 4 档载具满载）', () => {
  // 1. 同一 3D 点连续落位，防重叠求解器自动弹开避免穿模
  const s = new GameSession({ level: getLevel(7), vehicle: getVehicle('tuktuk') });
  const r1 = s.placeAtLocalPos([0.22, 0.65, 0.25], { pose: 'sit', yaw: 0 });
  const r2 = s.placeAtLocalPos([0.22, 0.65, 0.25], { pose: 'stand', yaw: Math.PI });
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, true);
  assert.equal(s.sim.findOverlaps().length, 0, '同一点连续放置绝不重叠');

  // 2. 企图用微调把乘客推到另一位身上时，防重叠守卫保持 0 重叠
  for (let i = 0; i < 6; i += 1) {
    s.nudgeSlotOffset(r2.slot.id, -0.08, 0, 0);
  }
  assert.equal(s.sim.findOverlaps().length, 0, '微调不得引发人体重叠');

  // 3. 四档载具满载下切换全部 5 种对齐方式，全部严格 0 重叠
  const modes = ['grid', 'center', 'symmetry', 'compact', 'free'];
  for (const vid of Object.keys(VEHICLES)) {
    const v = getVehicle(vid);
    const sim = fullSim(v);
    assert.equal(sim.findOverlaps().length, 0, `${vid} 默认满载 0 重叠`);
    for (const mode of modes) {
      const res = sim.applyAlignment(mode);
      assert.equal(res.overlaps, 0, `${vid} 在 ${mode} 对齐下应严格 0 重叠`);
      assert.equal(sim.findOverlaps().length, 0);
    }
  }
});

test('手感打磨：140ms 跳跃输入缓冲、惊险钻杆奖励、擦肩连击与拍立得元信息', () => {
  const level = getLevel(7);
  const v = getVehicle('tuktuk');

  // 1. 跳跃输入缓冲：空中落地前 ~0.08s 预按跳跃，落地瞬间立即自动起跳
  let jumpCount = 0;
  const jumpRun = new GameSession({
    level,
    vehicle: v,
    listeners: { onJump: () => { jumpCount += 1; } },
  });
  jumpRun.placeSlot('slot_t1_01');
  jumpRun.depart();
  jumpRun.track.entities = [];
  jumpRun.update(DT, { steer: 0, jump: true, duck: false });
  assert.equal(jumpCount, 1, '第一次应正常起跳');
  // 等到即将落地（y > 0 且 vy < 0 且 y < 0.25）时触发缓冲跳跃
  let buffered = false;
  let rejumped = false;
  for (let i = 0; i < 120; i += 1) {
    const wantPress = !buffered && jumpRun.vy < 0 && jumpRun.y > 0.02 && jumpRun.y < 0.25;
    if (wantPress) buffered = true;
    jumpRun.update(DT, { steer: 0, jump: wantPress, duck: false });
    if (buffered && jumpCount >= 2 && jumpRun.vy > 3.0) {
      rejumped = true;
      break;
    }
  }
  assert.equal(buffered, true, '应在空中落地前触发预按跳跃');
  assert.equal(rejumped, true, '140ms 跳跃缓冲应在落地瞬间触发无缝二连跳');

  // 2. 惊险钻杆奖励（Close Duck）：超 2.25m 阵型按住 S 过限高杆，0 掉人 + 触发 onCloseDuck + 奖 25 金币
  let closeDuckEvents = 0;
  const duckRun = new GameSession({
    level,
    vehicle: v,
    listeners: { onCloseDuck: () => { closeDuckEvents += 1; } },
  });
  duckRun.placeSlot('slot_t2_roof_01', { pose: 'stand' });
  assert.ok(duckRun.sim.topHeight > 2.25, '车顶站立高度超过 2.25m');
  duckRun.depart();
  duckRun.track.entities = [
    { id: 701, type: 'height_bar', kind: 'obstacle', lane: 1, x: 0, z: 2, y: 2.25, w: 9, h: 0.4, l: 0.6, active: true },
  ];
  duckRun.z = 2;
  duckRun.update(DT, { steer: 0, jump: false, duck: true });
  assert.equal(duckRun.dropped, 0, '按住 S 钻杆不应掉人');
  assert.equal(closeDuckEvents, 1, '应触发惊险钻杆事件');
  assert.ok(duckRun.coins >= 25, `惊险钻杆应至少奖励 25 金币，实际=${duckRun.coins}`);

  // 3. 擦肩连击（Near Miss Combo）：3.5s 窗口内连续擦肩，连击递增且单次奖励递增
  const combos = [];
  const nmRun = new GameSession({
    level,
    vehicle: v,
    listeners: { onNearMiss: (e) => combos.push(e) },
  });
  nmRun.placeSlot('slot_t1_01');
  nmRun.depart();
  nmRun.speed = 16;
  nmRun.track.entities = [
    { id: 801, type: 'cow', kind: 'obstacle', lane: 2, x: 2.0, z: 6, w: 1.6, h: 1.5, l: 2.3, active: true },
    { id: 802, type: 'cow', kind: 'obstacle', lane: 2, x: 2.0, z: 16, w: 1.6, h: 1.5, l: 2.3, active: true },
  ];
  for (let i = 0; i < 120; i += 1) {
    nmRun.update(DT, { steer: 0, jump: false, duck: false });
    if (combos.length >= 2) break;
  }
  assert.equal(combos.length, 2, '应记录两次连续擦肩');
  assert.equal(combos[0].combo, 1);
  assert.equal(combos[1].combo, 2);
  assert.ok(combos[1].gain > combos[0].gain, '连击擦肩金币应递增');

  // 4. 拍立得送达快照包含 physicsMode 与 alignMode 元信息
  nmRun.z = nmRun.track.length - 0.01;
  nmRun.update(DT, { steer: 0, jump: false, duck: false });
  assert.equal(nmRun.state, STATE.UNLOADING);
  assert.equal(nmRun.lastArrival.physicsMode, 'physics');
  assert.equal(nmRun.lastArrival.alignMode, 'free');
});


test('v4.0 3D 整车重心、对象相互连接图与搭肩互锁物理效果', () => {
  const moto = getVehicle('moto');
  const sim = new OverloadSim(moto);
  sim.loadSlot('slot_t1_01', { pose: 'sit', archetype: 'normal' });
  sim.loadSlot('slot_t1_02', { pose: 'sit', archetype: 'gymbro' });
  sim.loadSlot('slot_t2_shoulder_01', { pose: 'stand', archetype: 'acrobat' });
  sim.loadSlot('slot_t3_left_01', { pose: 'cling', archetype: 'normal' });

  const report = sim.getStabilityReport();
  assert.equal(report.wheelCount, 2);
  assert.ok(report.supportHalfWidth < 0.35, '两轮摩托支持底宽应显著窄于三轮');
  assert.ok(report.systemCom.y > 0.7, '叠罗汉站立应抬高整车系统重心高度');
  assert.ok(report.humanChainCount >= 1, '邻近乘客与司机之间应建立扶肩/搭肩互锁连接');
  assert.ok(report.shoulderMountCount >= 1, '2层骑肩应建立踩肩支撑连接');
  assert.ok(report.links.some((l) => l.type === 'support' && l.fromSlotId === 'slot_t2_shoulder_01'));
  assert.ok(sim.linkInfoOf('slot_t1_01')?.handhold?.kind === 'driver', '前排乘客应自动扶住司机双肩');

  // 偏心放置导致系统重心左偏，且两轮车倾覆余量比三轮更敏感
  assert.ok(report.systemCom.x < -0.02, '左侧挂人应让系统重心左移');

  // 搭肩互锁牵拉：若被扶伙伴掉落，扶着 TA 的邻近乘客会受到真实拉扯减抓握（不直接瞬飞）
  const sim2 = new OverloadSim(getVehicle('tuktuk'));
  sim2.loadSlot('slot_t2_roof_01', { pose: 'cling', archetype: 'normal' });
  sim2.loadSlot('slot_t2_roof_02', { pose: 'cling', archetype: 'normal' });
  const link2 = sim2.linkInfoOf('slot_t2_roof_02');
  assert.equal(link2?.handhold?.targetId, 'slot_t2_roof_01');
  const gripBefore = sim2.gripOf('slot_t2_roof_02');
  sim2.detach('slot_t2_roof_01', 'side');
  assert.ok(sim2.isOccupied('slot_t2_roof_02'), '邻近搭肩伙伴受拉扯但不应无故瞬飞');
  assert.ok(sim2.gripOf('slot_t2_roof_02') < gripBefore, '失去搭肩伙伴后抓握应真实受拉扯下降');
});

test('方案A：两乘客可零重叠紧密抱在一起（前后抱腰 / 并排抱团）且享抗甩增益', () => {
  const sim = new OverloadSim(getVehicle('moto'));
  sim.loadSlot('slot_t1_01', { pose: 'sit', archetype: 'gymbro' });
  sim.loadSlot('slot_t1_02', { pose: 'sit', archetype: 'normal' });
  const snapRes = sim.snapToHugOffset('slot_t1_02', 'slot_t1_01');
  assert.equal(snapRes.ok, true, '应能一键贴紧前座形成零重叠抱团');
  assert.equal(sim.findOverlaps().length, 0, '紧抱后绝不能发生躯干重叠');

  const p1 = sim.slotLocalPos('slot_t1_01');
  const p2 = sim.slotLocalPos('slot_t1_02');
  const dist = Math.hypot(p1[0] - p2[0], p1[2] - p2[2]);
  assert.ok(dist >= 0.299 && dist <= 0.65, `两人应紧密贴近且满足防重叠底线，实际=${dist}`);

  const link = sim.linkInfoOf('slot_t1_02');
  assert.ok(link?.hug?.type === 'waist_hug' || link?.hug?.type === 'shoulder_hug', '应生成真实环抱连接');
  assert.ok(link.handhold.cfMult <= 0.71, '紧密环抱应显著降低离心衰减系数');
  if (link.hug.type === 'waist_hug') {
    assert.ok(link.hug.leftTarget && link.hug.rightTarget, '前后抱腰应提供左右双臂绕腰外侧锚点');
    const span = Math.abs(link.hug.rightTarget[0] - link.hug.leftTarget[0]);
    assert.ok(span >= 0.42, '双臂目标点应位于前人躯干硬壳外侧，绝不穿胸');
  }
  assert.ok(sim.getStabilityReport().hugCount >= 1, '稳定报告应统计抱团对数');
});

test('零悬空实体支撑校验：全车型挂点与任意拖拽落点均紧贴实体支撑面或下层肩顶', () => {
  for (const id of ['escooter', 'moto', 'tuktuk']) {
    const v = getVehicle(id);
    const sim = new OverloadSim(v);
    assert.ok(Array.isArray(v.supportSurfaces) && v.supportSurfaces.length >= 4, `${id} 必须定义实体支撑面`);
    for (const s of v.slots) {
      if (s.layer === 1) {
        const g = sim.groundLocalPos(s.localPos[0], s.localPos[2], s.localPos[1]);
        assert.equal(g.clamped, false, `${id}.${s.id} 必须落在实体支撑面内`);
        assert.ok(Math.abs(g.pos[1] - s.localPos[1]) <= 0.02, `${id}.${s.id} 不可悬空（实测差值 ${Math.abs(g.pos[1] - s.localPos[1]).toFixed(3)}m）`);
      }
    }
    // 故意传入车外空中坐标，必须被重力回吸到最近实体支撑面，绝不悬空
    const airRes = sim.groundLocalPos(1.8, 0, 2.2);
    assert.equal(airRes.clamped, true, `${id} 车外空中落点必须回吸到实体边缘`);
    assert.ok(Math.abs(airRes.pos[0]) <= v.baseHalfWidth + 0.25, `${id} 回吸后 X 必须在实体脚踏范围内`);

    // 2 层骑肩实时锁在下方乘客真实肩顶，绝不悬空
    const placed = sim.loadNext({ pose: 'sit' });
    assert.ok(placed);
    const p1 = sim.slotLocalPos(placed.id);
    const shoulder = sim.groundLocalPos(p1[0], p1[2], p1[1] + 0.8);
    assert.equal(shoulder.surface, 'rider_shoulder');
    assert.ok(Math.abs(shoulder.pos[1] - (p1[1] + 0.56)) < 0.005, '骑肩高度应严丝合缝落在下层坐姿肩顶');
  }
});
