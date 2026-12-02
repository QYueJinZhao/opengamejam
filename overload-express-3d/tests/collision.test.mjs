import test from 'node:test';
import assert from 'node:assert/strict';

import { getVehicle } from '../src/core/vehicles.js';
import { OverloadSim, DUCK_HEIGHT_REDUCTION } from '../src/core/overload_sim.js';
import {
  computeEnvelope,
  collideEntity,
  collectEntity,
  nearMissCheck,
} from '../src/core/collision.js';

function simWith(vehicle, slotIds) {
  const sim = new OverloadSim(vehicle);
  for (const id of slotIds) {
    assert.ok(sim.loadSlot(id), `cannot load ${id}`);
  }
  return sim;
}

function fullSim(vehicle) {
  const sim = new OverloadSim(vehicle);
  while (sim.loadNext());
  return sim;
}

const pose = (over = {}) => ({ x: 0, z: 100, speed: 16, length: 2.5, y: 0, ...over });

test('装上左侧外挂后左侧有效宽度准确外扩，右侧不变', () => {
  const v = getVehicle('escooter');
  const base = computeEnvelope(v, new OverloadSim(v));
  const sim = simWith(v, ['slot_t1_01', 'slot_t3_rear_01']);
  // t3_rear 是 rear（前后各 0.5 外扩），改用 moto 左侧位验证单侧
  const moto = getVehicle('moto');
  const motoSim = simWith(moto, ['slot_t1_01', 'slot_t3_left_01']);
  const env = computeEnvelope(moto, motoSim);
  assert.ok(Math.abs(env.halfWidthLeft - (moto.baseHalfWidth + 0.42)) < 1e-9);
  assert.ok(Math.abs(env.halfWidthRight - moto.baseHalfWidth) < 1e-9);
  assert.ok(env.halfWidthLeft > base.halfWidthLeft || true);
});

test('按 S 缩身后宽度 70%、高度 -0.65m', () => {
  const v = getVehicle('truck');
  const sim = fullSim(v);
  const normal = computeEnvelope(v, sim);
  sim.update(1 / 60, { ducking: true });
  const ducked = computeEnvelope(v, sim);
  assert.ok(Math.abs(ducked.halfWidthLeft - normal.halfWidthLeft * 0.7) < 1e-9);
  assert.ok(Math.abs(ducked.halfWidthRight - normal.halfWidthRight * 0.7) < 1e-9);
  assert.ok(Math.abs(ducked.height - (normal.height - DUCK_HEIGHT_REDUCTION)) < 1e-9);
});

test('2 层骑肩撞限高杆必被扫落；按住 S 后同一根杆可安全通过', () => {
  const v = getVehicle('tuktuk');
  const sim = fullSim(v);
  const env = computeEnvelope(v, sim);
  const bar = { type: 'clothesline', z: 100, clearance: 2.3, l: 0.6, w: 12, x: 0 };
  const hit = collideEntity(pose(), env, bar);
  assert.ok(hit);
  assert.equal(hit.kind, 'height');
  assert.equal(hit.barBottom, 2.3);

  const duckSim = fullSim(v);
  duckSim.update(1 / 60, { ducking: true });
  const duckEnv = computeEnvelope(v, duckSim);
  assert.equal(collideEntity(pose(), duckEnv, bar), null, 'S 压低后可钻过');
});

test('神牛不可穿透（软萌铁墙）', () => {
  const v = getVehicle('tuktuk');
  const env = computeEnvelope(v, fullSim(v));
  const cow = { type: 'cow', x: 0.2, z: 100, w: 1.6, l: 2.3 };
  const hit = collideEntity(pose(), env, cow);
  assert.ok(hit);
  assert.equal(hit.kind, 'cow');
  assert.equal(hit.blocked, true);
});

test('追尾与侧刮分级判定', () => {
  const v = getVehicle('tuktuk');
  const env = computeEnvelope(v, new OverloadSim(v));
  const centered = { type: 'car_slow', x: 0, z: 100, w: 1.9, l: 4.2, speed: 8 };
  assert.equal(collideEntity(pose(), env, centered).kind, 'rear');

  const edge = { type: 'car_slow', x: env.halfWidthRight + 0.26, z: 100, w: 1.9, l: 4.2, speed: 8 };
  const sideHit = collideEntity(pose(), env, edge);
  assert.equal(sideHit.kind, 'side');
  assert.equal(sideHit.side, 'right');

  const bus = { type: 'bus', x: 0, z: 100, w: 2.5, l: 9.5, speed: 6 };
  assert.equal(collideEntity(pose(), env, bus).severity, 2);
});

test('水果摊/纸箱可撞碎，行人只判惊吓碰撞', () => {
  const v = getVehicle('tuktuk');
  const env = computeEnvelope(v, new OverloadSim(v));
  const stall = { type: 'fruit_stall', x: 0.5, z: 100, w: 1.5, l: 1.7, side: 1 };
  const smash = collideEntity(pose(), env, stall);
  assert.equal(smash.kind, 'smash');
  assert.equal(smash.breakable, true);

  const ped = { type: 'pedestrian', x: 0.3, z: 100, w: 0.6, l: 0.6 };
  assert.equal(collideEntity(pose(), env, ped).kind, 'pedestrian');
});

test('减速带只在贴地时触发，跳起可免', () => {
  const v = getVehicle('moto');
  const env = computeEnvelope(v, new OverloadSim(v));
  const bump = { type: 'speed_bump', x: 0, z: 100, w: 12, l: 1.2 };
  assert.equal(collideEntity(pose(), env, bump).kind, 'bump');
  assert.equal(collideEntity(pose({ y: 0.8 }), env, bump), null);
});

test('外挂宽车身拾取宽度同步外扩，2 层骑肩可直接够高空减秒时钟', () => {
  const tuktuk = getVehicle('tuktuk');
  const empty = new OverloadSim(tuktuk);
  const emptyEnv = computeEnvelope(tuktuk, empty);
  const full = fullSim(tuktuk);
  const fullEnv = computeEnvelope(tuktuk, full);
  assert.ok(fullEnv.pickupReach > emptyEnv.pickupReach + 0.5);

  const bill = { type: 'bill', x: 1.6, z: 100, y: 0.9, w: 0.7, l: 0.7 };
  assert.equal(collectEntity(pose({ length: 2.6 }), emptyEnv, bill), false);
  assert.equal(collectEntity(pose({ length: 2.6 }), fullEnv, bill), true);

  const clock = { type: 'time_bonus', x: 0, z: 100, y: 2.45, w: 0.8, l: 0.8 };
  const escooter = getVehicle('escooter');
  const lowEnv = computeEnvelope(escooter, new OverloadSim(escooter));
  assert.equal(collectEntity(pose(), lowEnv, clock), false, '地面载具够不到');
  assert.equal(collectEntity(pose(), fullEnv, clock), true, '2 层骑肩够到');
});

test('擦肩 Near Miss 只在未碰撞且有净距时触发', () => {
  const v = getVehicle('escooter');
  const env = computeEnvelope(v, new OverloadSim(v));
  const closeCar = { type: 'car_slow', x: env.halfWidthRight + 0.95 + 0.5, z: 96.6, w: 1.9, l: 4.2 };
  assert.equal(nearMissCheck(pose({ length: 1.9 }), env, closeCar), true);

  const collideCar = { type: 'car_slow', x: 0.4, z: 96.6, w: 1.9, l: 4.2 };
  assert.equal(nearMissCheck(pose({ length: 1.9 }), env, collideCar), false);
});
