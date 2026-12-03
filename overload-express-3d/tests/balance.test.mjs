import test from 'node:test';
import assert from 'node:assert/strict';

import {
  LEVELS,
  ENDLESS,
  ZONES,
  getLevel,
  strategyTimes,
  strategyTime,
  computeTargets,
  gradeFor,
  GRADE_ORDER,
} from '../src/core/levels.js';
import { getVehicle, VEHICLES, vehicleCapacity, tierCapacity } from '../src/core/vehicles.js';

test('18 关 × 3 大区结构完整，人数曲线与 GDD 一致', () => {
  assert.equal(LEVELS.length, 18);
  assert.equal(ZONES.length, 3);
  const expectedPassengers = [5, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24];
  LEVELS.forEach((level, i) => {
    assert.equal(level.id, i + 1);
    assert.equal(level.passengers, expectedPassengers[i], `S${level.id} 人数`);
    assert.equal(level.zone, Math.floor(i / 6) + 1);
    assert.ok(level.targets.B > 0);
  });
  assert.equal(LEVELS.filter((l) => l.zone === 1).length, 6);
  assert.equal(LEVELS.filter((l) => l.zone === 2).length, 6);
  assert.equal(LEVELS.filter((l) => l.zone === 3).length, 6);
});

test('三档紧凑载具解锁节点与 GDD 一致（无四轮）', () => {
  assert.equal(Object.keys(VEHICLES).length, 3);
  assert.equal(VEHICLES.truck, undefined);
  assert.equal(VEHICLES.escooter.unlockLevel, 1);
  assert.equal(VEHICLES.moto.unlockLevel, 4);
  assert.equal(VEHICLES.tuktuk.unlockLevel, 7);
  assert.equal(LEVELS[0].recommendedVehicle, 'escooter');
  assert.equal(LEVELS[3].recommendedVehicle, 'moto');
  assert.equal(LEVELS[6].recommendedVehicle, 'tuktuk');
  assert.equal(LEVELS[12].recommendedVehicle, 'tuktuk');
});

test('每关 B/A/S/SS 计时线严格递减且由策略仿真标定', () => {
  for (const level of LEVELS) {
    const vehicle = getVehicle(level.recommendedVehicle);
    const { caps, times } = strategyTimes(level, vehicle);
    const t = level.targets;
    assert.ok(t.B > t.A, `S${level.id} B>A`);
    assert.ok(t.A > t.S, `S${level.id} A>S`);
    assert.ok(t.S > t.SS, `S${level.id} S>SS`);
    assert.ok(t.SS > 0);

    // 稳健（仅安全座）必达 B
    assert.ok(times.safe <= t.B + 1e-9, `S${level.id} 安全座策略应达 B`);
    // 半超载（不含红色外挂）达 A
    assert.ok(times.noRed <= t.A + 1e-9, `S${level.id} 半超载应达 A`);
    // 极限满挂本身达 S
    assert.ok(times.full <= t.S + 1e-9, `S${level.id} 满挂应达 S`);
    // 满挂 + 减秒时钟/涡轮红利冲 SS
    const relief = level.length * 0.0115; // 约每 130m 一个减秒时钟 + 涡轮
    assert.ok(times.full - relief <= t.SS + 1e-9, `S${level.id} 满挂+红利应达 SS`);

    assert.ok(caps.safe <= caps.noRed && caps.noRed <= caps.risky && caps.risky <= caps.full);
    assert.ok(caps.safe >= 1);
    assert.ok(caps.full === vehicleCapacity(vehicle));
  }
});

test('评级函数严格按计时线落档', () => {
  const targets = { B: 100, A: 90, S: 80, SS: 70 };
  assert.equal(gradeFor(69.9, targets), 'SS');
  assert.equal(gradeFor(70, targets), 'SS');
  assert.equal(gradeFor(75, targets), 'S');
  assert.equal(gradeFor(85, targets), 'A');
  assert.equal(gradeFor(95, targets), 'B');
  assert.equal(gradeFor(101, targets), 'C');
  assert.deepEqual(GRADE_ORDER, ['C', 'B', 'A', 'S', 'SS']);
});

test('载重越高、趟数越少：少一趟显著快于多一趟', () => {
  for (const level of LEVELS) {
    const vehicle = getVehicle(level.recommendedVehicle);
    const capacity = vehicleCapacity(vehicle);
    for (let c1 = 1; c1 <= capacity; c1 += 1) {
      const trips1 = Math.ceil(level.passengers / c1);
      const t1 = strategyTime(level, vehicle, c1);
      for (let c2 = c1 + 1; c2 <= capacity; c2 += 1) {
        const trips2 = Math.ceil(level.passengers / c2);
        const t2 = strategyTime(level, vehicle, c2);
        if (trips2 < trips1) {
          assert.ok(t2 < t1, `S${level.id} cap${c1}->${c2} 少一趟应更快`);
        } else {
          assert.ok(t2 >= t1 - 1e-9, `S${level.id} 同趟数载重越大越慢`);
        }
      }
    }
  }
});

test('无尽模式配置合理：S6 解锁、递增波次', () => {
  assert.equal(ENDLESS.mode, 'endless');
  assert.ok(ENDLESS.startTime > 30);
  assert.ok(ENDLESS.firstBatch >= 5);
  assert.ok(ENDLESS.maxBatch > ENDLESS.firstBatch);
  assert.ok(ENDLESS.batchGrowth > 0);
  assert.ok(ENDLESS.features.cows && ENDLESS.features.crossers);
});

test('每关推荐载具：满挂 2 趟内可送完全部乘客', () => {
  for (const level of LEVELS) {
    const vehicle = getVehicle(level.recommendedVehicle);
    assert.ok(
      vehicleCapacity(vehicle) * 2 >= level.passengers,
      `S${level.id} capacity ${vehicleCapacity(vehicle)} vs passengers ${level.passengers}`,
    );
  }
});

test('关卡计时线均为有限正数且难度递增', () => {
  let prev = 0;
  for (const level of LEVELS) {
    for (const key of ['B', 'A', 'S', 'SS']) {
      assert.ok(Number.isFinite(level.targets[key]) && level.targets[key] > 0);
    }
    assert.ok(level.length > prev);
    prev = level.length;
    assert.ok(level.difficulty > 0 && level.difficulty < 1);
  }
});
