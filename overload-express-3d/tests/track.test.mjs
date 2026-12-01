import test from 'node:test';
import assert from 'node:assert/strict';

import { generateTrack, auditTrack, mulberry32, laneCenterX } from '../src/core/track_gen.js';
import { LEVELS, getLevel } from '../src/core/levels.js';

function featuresFor(id) {
  return getLevel(id).features;
}

test('同一 seed 生成完全一致的赛道（确定性）', () => {
  const opts = { seed: 12345, length: 420, laneCount: 3, difficulty: 0.4, features: featuresFor(8) };
  const a = generateTrack(opts);
  const b = generateTrack(opts);
  assert.deepEqual(
    a.entities.map((e) => [e.type, e.lane, Math.round(e.z * 100), Math.round(e.x * 100)]),
    b.entities.map((e) => [e.type, e.lane, Math.round(e.z * 100), Math.round(e.x * 100)]),
  );
});

test('1000 次随机种子生成 0 死局（任意 4m 桶至少一条可通行车道）', () => {
  const rng = mulberry32(987654321);
  let totalEntities = 0;
  for (let i = 0; i < 1000; i += 1) {
    const laneCount = rng() < 0.55 ? 3 : 4;
    const length = 320 + Math.floor(rng() * 260);
    const features = {
      traffic: true,
      height: true,
      bumps: true,
      stalls: true,
      pedestrians: true,
      ramps: rng() < 0.5,
      changers: rng() < 0.6,
      cows: rng() < 0.5,
      crossers: rng() < 0.5,
      hitchhikers: rng() < 0.5,
      turbo: true,
    };
    const track = generateTrack({
      seed: 1 + i * 7919,
      length,
      laneCount,
      difficulty: rng(),
      features,
    });
    const audit = auditTrack(track);
    assert.equal(audit.deadBuckets.length, 0, `seed ${i} dead buckets: ${audit.deadBuckets.slice(0, 5)}`);
    totalEntities += track.entities.length;
    for (const e of track.entities) {
      assert.ok(e.z >= 0 && e.z <= length + 1, 'entity z in range');
      assert.ok(Number.isFinite(e.x) && Math.abs(e.x) < 30, 'entity x sane');
      if (e.lane >= 0) {
        assert.ok(e.lane < laneCount, 'lane in range');
      }
    }
    const ids = new Set(track.entities.map((e) => e.id));
    assert.equal(ids.size, track.entities.length, 'unique ids');
  }
  assert.ok(totalEntities > 1000, '赛道内容量非空');
});

test('18 关赛道均包含期望的玩法要素', () => {
  for (const level of LEVELS) {
    const track = generateTrack({
      seed: level.seed,
      length: level.length,
      laneCount: level.laneCount,
      difficulty: level.difficulty,
      features: level.features,
    });
    const types = new Set(track.entities.map((e) => e.type));
    assert.ok(types.has('coin'), `S${level.id} 应有金币`);
    assert.ok(types.has('car_slow'), `S${level.id} 应有车流`);
    assert.equal(auditTrack(track).deadBuckets.length, 0, `S${level.id} 无死局`);
    if (level.features.height) assert.ok(types.has('height_bar') || types.has('clothesline'));
    if (level.features.cows) assert.ok(types.has('cow'));
    if (level.features.crossers) assert.ok(types.has('crosser'));
    assert.equal(track.laneCount, level.laneCount);
    assert.equal(track.length, level.length);
  }
});

test('危险源具备 ≥1.0s 的提前预警窗口', () => {
  const track = generateTrack({
    seed: 2024,
    length: 900,
    laneCount: 3,
    difficulty: 0.8,
    features: featuresFor(18),
  });
  let changers = 0;
  let crossers = 0;
  let bars = 0;
  for (const e of track.entities) {
    if (e.type === 'car_lane_change') {
      changers += 1;
      assert.ok(e.warnTime >= 1.0, `变道车 warnTime=${e.warnTime}`);
      assert.equal(e.state, 'cruise');
    }
    if (e.type === 'pedestrian' || e.type === 'crosser') {
      crossers += 1;
      assert.ok(e.triggerRange >= 30, `${e.type} triggerRange=${e.triggerRange}`);
      // 按最高车速 25 m/s 估算，进入触发范围后仍有 ≥1s 预警
      assert.ok((e.triggerRange - 4) / 25 >= 1.0, `${e.type} 预警不足 1s`);
    }
    if (e.type === 'clothesline' || e.type === 'height_bar') {
      bars += 1;
      assert.ok(e.warnTime >= 1.0, `${e.type} warnTime=${e.warnTime}`);
    }
  }
  assert.ok(changers > 0 && crossers > 0 && bars > 0, '三类危险源均需覆盖');
});

test('金币/道具贴近所在车道中心或外道边缘', () => {
  const track = generateTrack({
    seed: 42,
    length: 400,
    laneCount: 3,
    difficulty: 0.5,
    features: featuresFor(12),
  });
  for (const e of track.entities) {
    if (e.kind !== 'pickup' || e.lane < 0 || e.type === 'hitchhiker') continue;
    const center = laneCenterX(e.lane, track.laneCount);
    const offset = Math.abs(e.x - center);
    assert.ok(offset < 1.4, `${e.type} offset ${offset}`);
  }
});
