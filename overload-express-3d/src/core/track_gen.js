// 赛道分段生成：车流、行人、神牛、摊位、限高、道具、钞票
// 纯逻辑、确定性种子；保证任意 z 窗口至少保留一条可通行车道。

export const LANE_WIDTH = 3.2;
export const SHOULDER = 0.8;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const range = (rng, a, b) => a + rng() * (b - a);

export function laneCenterX(lane, laneCount) {
  return (lane - (laneCount - 1) / 2) * LANE_WIDTH;
}

/**
 * @param {Object} opts
 * @param {number} opts.seed
 * @param {number} opts.length 赛道长度（米）
 * @param {number} opts.laneCount 3 或 4
 * @param {number} opts.difficulty 0~1
 * @param {Object} opts.features {traffic,cows,pedestrians,stalls,height,bumps,ramps,changers,crossers,hitchhikers,turbo,timeBonus}
 */
export function generateTrack({ seed = 1, length = 420, laneCount = 3, difficulty = 0.3, features = {} }) {
  const f = {
    traffic: true,
    cows: false,
    pedestrians: true,
    stalls: true,
    height: true,
    bumps: true,
    ramps: false,
    changers: false,
    crossers: false,
    hitchhikers: false,
    boostPads: true,
    powerups: true,
    vipHitchhikers: false,
    bananaSlicks: false,
    ...features,
  };
  const rng = mulberry32(seed);
  const entities = [];
  const blocked = new Map(); // bucket idx -> Set(lane)
  let nextId = 1;
  const roadHalfWidth = (laneCount * LANE_WIDTH) / 2 + SHOULDER;

  const bucketOf = (z) => Math.floor(z / 4);
  const isLaneBlocked = (bucket, lane) => blocked.get(bucket)?.has(lane) ?? false;
  const markBlocked = (z, halfLen, lane) => {
    for (let b = bucketOf(z - halfLen); b <= bucketOf(z + halfLen); b += 1) {
      if (!blocked.has(b)) blocked.set(b, new Set());
      blocked.get(b).add(lane);
    }
  };
  const laneAvailable = (z, halfLen, lane) => {
    for (let b = bucketOf(z - halfLen); b <= bucketOf(z + halfLen); b += 1) {
      const set = blocked.get(b);
      if (set && set.has(lane)) return false;
      // 放置后该桶仍需至少一条空闲车道
      const count = set ? set.size : 0;
      if (count + 1 >= laneCount) return false;
    }
    return true;
  };
  const freeLanes = (z, halfLen) => {
    const out = [];
    for (let lane = 0; lane < laneCount; lane += 1) {
      if (laneAvailable(z, halfLen, lane)) out.push(lane);
    }
    return out;
  };

  const add = (entity) => {
    entities.push({ id: nextId++, active: true, hitOnce: false, nearMissDone: false, ...entity });
  };

  const carTypes = ['car_slow', 'car_slow', 'car_slow', 'car_lane_change'];
  const busChance = 0.12 + difficulty * 0.18;

  const addTraffic = (z, lane, type) => {
    const isBus = type === 'bus';
    const isChanger = type === 'car_lane_change';
    const w = isBus ? 2.5 : 1.9;
    const l = isBus ? 9.5 : 4.2;
    if (!laneAvailable(z, l / 2, lane)) return false;
    markBlocked(z, l / 2, lane);
    let laneChangeTo = null;
    if (isChanger) {
      const dir = rng() < 0.5 ? -1 : 1;
      const target = lane + dir;
      if (target >= 0 && target < laneCount && laneAvailable(z, l / 2, target)) {
        laneChangeTo = target;
      }
    }
    add({
      type,
      kind: 'traffic',
      lane,
      x: laneCenterX(lane, laneCount),
      z,
      w,
      h: isBus ? 3.2 : 1.5,
      l,
      speed: isBus ? range(rng, 5.5, 7.5) : range(rng, 7, 10.5),
      warnTime: isChanger ? 1.0 : 0,
      state: 'cruise',
      laneChangeTo,
      laneChangeProgress: 0,
    });
    return true;
  };

  // 起点站台与冲线缓冲区保持干净
  const startClear = 55;
  const endClear = 50;

  // 预排程障碍距离
  let nextHeight = 95 + rng() * 50;
  let nextBump = 75 + rng() * 45;
  let nextCrossing = 100 + rng() * 70;
  let nextCow = 120 + rng() * 80;
  let nextStall = 60 + rng() * 40;
  let nextTurbo = 110 + rng() * 70;
  let nextClock = 90 + rng() * 60;
  let nextHitch = 130 + rng() * 80;
  let nextRamp = 120 + rng() * 90;
  let nextBoostPad = 72 + rng() * 48;
  let nextPowerup = 84 + rng() * 46;
  let nextVip = 145 + rng() * 75;
  let nextSlip = 105 + rng() * 65;
  const powerupDeck = ['bungee_strap', 'balloon_pack', 'super_horn', 'fare_magnet'];
  let powerupCursor = Math.floor(rng() * powerupDeck.length);

  let z = startClear;
  while (z < length - endClear) {
    // 限高 / 晾衣绳（全宽，必须按 S 或绕不开；横杆本身不造成死局）
    if (f.height && z >= nextHeight) {
      const clothesline = rng() < 0.55;
      add({
        type: clothesline ? 'clothesline' : 'height_bar',
        kind: 'obstacle',
        lane: -1,
        x: 0,
        z,
        w: roadHalfWidth * 2,
        h: 3.2,
        l: 0.6,
        clearance: clothesline ? 2.3 : 2.25,
        warnTime: 1.2,
      });
      nextHeight += 85 + rng() * 70;
    }

    if (f.bumps && z >= nextBump) {
      add({
        type: 'speed_bump',
        kind: 'obstacle',
        lane: -1,
        x: 0,
        z,
        w: roadHalfWidth * 2,
        h: 0.16,
        l: 1.2,
      });
      nextBump += 70 + rng() * 55;
    }

    if (f.pedestrians && z >= nextCrossing) {
      const fromLeft = rng() < 0.5;
      add({
        type: 'pedestrian',
        kind: 'crossing',
        lane: -1,
        x: fromLeft ? -(roadHalfWidth + 2.2) : roadHalfWidth + 2.2,
        z,
        w: 0.6,
        h: 1.65,
        l: 0.6,
        speed: 1.4,
        crossDir: fromLeft ? 1 : -1,
        state: 'wait',
        warnTimer: 0,
        triggerRange: 38,
      });
      nextCrossing += 85 + rng() * 60;
    }

    if (f.cows && z >= nextCow) {
      const lane = Math.floor(rng() * laneCount);
      if (laneAvailable(z, 1.2, lane)) {
        markBlocked(z, 1.2, lane);
        add({
          type: 'cow',
          kind: 'obstacle',
          lane,
          x: laneCenterX(lane, laneCount) + range(rng, -0.4, 0.4),
          z,
          w: 1.6,
          h: 1.5,
          l: 2.3,
          warningTime: 1.0,
          state: 'idle',
          sway: rng() * Math.PI * 2,
        });
      }
      nextCow += 95 + rng() * 70;
    }

    if (f.stalls && z >= nextStall) {
      const side = rng() < 0.5 ? -1 : 1;
      add({
        type: rng() < 0.6 ? 'fruit_stall' : 'cardboard',
        kind: 'obstacle',
        lane: side < 0 ? 0 : laneCount - 1,
        x: side * (roadHalfWidth - 0.85),
        z,
        w: 1.5,
        h: 1.3,
        l: 1.7,
        side,
      });
      nextStall += 45 + rng() * 40;
    }

    if (f.ramps && z >= nextRamp) {
      const lane = Math.floor(rng() * laneCount);
      add({
        type: 'ramp',
        kind: 'obstacle',
        lane,
        x: laneCenterX(lane, laneCount),
        z,
        w: 2.8,
        h: 0.9,
        l: 4,
      });
      nextRamp += 130 + rng() * 80;
    }

    // 车流行（同向慢车 / 大巴 / 变道车）
    if (f.traffic && z > startClear + 10) {
      const rowSize = rng() < 0.25 + difficulty * 0.25 ? 2 : 1;
      const used = new Set();
      for (let i = 0; i < rowSize; i += 1) {
        const lanes = freeLanes(z, 5);
        if (!lanes.length) break;
        const lane = pick(rng, lanes);
        if (used.has(lane)) continue;
        used.add(lane);
        let type = pick(rng, carTypes);
        if (rng() < busChance) type = 'bus';
        if (type === 'car_lane_change' && !f.changers) type = 'car_slow';
        addTraffic(z + range(rng, -2, 2), lane, type);
      }
    }

    // 路口横穿车（制造高潮闪避节点）
    if (f.crossers && z > startClear + 30 && rng() < 0.12 + difficulty * 0.1) {
      const fromLeft = rng() < 0.5;
      add({
        type: 'crosser',
        kind: 'traffic',
        lane: -1,
        x: fromLeft ? -(roadHalfWidth + 6) : roadHalfWidth + 6,
        z,
        w: 1.9,
        h: 1.5,
        l: 4.2,
        speed: 5.5,
        crossDir: fromLeft ? 1 : -1,
        state: 'wait',
        warnTimer: 0,
        triggerRange: 50,
      });
    } else if (f.traffic && !f.changers && rng() < 0.08 + difficulty * 0.1) {
      // S5 之前用普通慢车补充车流密度
      const lanes = freeLanes(z, 4);
      if (lanes.length) addTraffic(z + range(rng, -2, 2), pick(rng, lanes), 'car_slow');
    }

    // 吃分：基础钞票 / 外道大钞
    if (rng() < 0.8) {
      const lane = Math.floor(rng() * laneCount);
      if (!isLaneBlocked(bucketOf(z), lane)) {
        const edge = lane === 0 || lane === laneCount - 1;
        const isBillLine = edge && rng() < 0.35;
        const count = 2 + Math.floor(rng() * 3);
        for (let i = 0; i < count; i += 1) {
          const x = isBillLine
            ? laneCenterX(lane, laneCount) + (lane === 0 ? -1.15 : 1.15)
            : laneCenterX(lane, laneCount);
          add({
            type: isBillLine ? 'bill' : 'coin',
            kind: 'pickup',
            lane,
            x,
            z: z + i * 2.2,
            y: 0.9,
            w: 0.7,
            h: 0.7,
            l: 0.7,
            value: isBillLine ? 25 : 10,
          });
        }
      }
    }

    if (f.turbo && z >= nextTurbo) {
      const lane = Math.floor(rng() * laneCount);
      add({
        type: 'turbo_can',
        kind: 'pickup',
        lane,
        x: laneCenterX(lane, laneCount),
        z,
        y: 0.95,
        w: 0.7,
        h: 0.9,
        l: 0.7,
        value: 3,
      });
      nextTurbo += 150 + rng() * 80;
    }

    if (z >= nextClock) {
      const lane = Math.floor(rng() * laneCount);
      add({
        type: 'time_bonus',
        kind: 'pickup',
        lane,
        x: laneCenterX(lane, laneCount),
        z,
        y: 2.45,
        w: 0.8,
        h: 0.8,
        l: 0.8,
        value: 1.5,
      });
      nextClock += 100 + rng() * 60;
    }

    if (f.hitchhikers && z >= nextHitch) {
      const side = rng() < 0.5 ? -1 : 1;
      add({
        type: 'hitchhiker',
        kind: 'pickup',
        lane: side < 0 ? 0 : laneCount - 1,
        x: side * (roadHalfWidth - 0.55),
        z,
        y: 0,
        w: 0.8,
        h: 1.7,
        l: 0.8,
        value: 1,
        side,
      });
      nextHitch += 140 + rng() * 80;
    }

    if (f.boostPads && z >= nextBoostPad) {
      const lanes = freeLanes(z, 2.6);
      const lane = lanes.length ? pick(rng, lanes) : Math.floor(rng() * laneCount);
      add({
        type: 'boost_pad',
        kind: 'obstacle',
        lane,
        x: laneCenterX(lane, laneCount),
        z,
        y: 0,
        w: 2.3,
        h: 0.08,
        l: 4.8,
        value: 1.8,
      });
      nextBoostPad += 85 + rng() * 55;
    }

    if (f.powerups && z >= nextPowerup) {
      const lanes = freeLanes(z, 1.5);
      const lane = lanes.length ? pick(rng, lanes) : Math.floor(rng() * laneCount);
      const pType = powerupDeck[powerupCursor % powerupDeck.length];
      powerupCursor += 1;
      add({
        type: pType,
        kind: 'pickup',
        lane,
        x: laneCenterX(lane, laneCount),
        z,
        y: pType === 'balloon_pack' ? 1.15 : 0.95,
        w: 0.85,
        h: 0.95,
        l: 0.85,
        value: pType === 'fare_magnet' ? 6 : 5,
      });
      nextPowerup += 78 + rng() * 48;
    }

    if (f.vipHitchhikers && z >= nextVip) {
      const side = rng() < 0.5 ? -1 : 1;
      const lane = side < 0 ? 0 : laneCount - 1;
      add({
        type: 'vip_hitchhiker',
        kind: 'pickup',
        lane,
        x: laneCenterX(lane, laneCount) + side * 1.22,
        z,
        y: 0,
        w: 0.9,
        h: 1.8,
        l: 0.9,
        value: 2,
        side,
      });
      nextVip += 155 + rng() * 85;
    }

    if (f.bananaSlicks && z >= nextSlip) {
      const lanes = freeLanes(z, 1.5);
      const lane = lanes.length ? pick(rng, lanes) : Math.floor(rng() * laneCount);
      add({
        type: 'banana_slick',
        kind: 'obstacle',
        lane,
        x: laneCenterX(lane, laneCount),
        z,
        y: 0,
        w: 1.8,
        h: 0.14,
        l: 2.0,
      });
      nextSlip += 95 + rng() * 65;
    }

    z += 12 + rng() * 9 + (1 - difficulty) * 6;
  }

  // 冲线前金币引导
  for (let cz = length - endClear + 8; cz < length - 12; cz += 3) {
    add({
      type: 'coin',
      kind: 'pickup',
      lane: 1 % laneCount,
      x: laneCenterX(1 % laneCount, laneCount),
      z: cz,
      y: 0.9,
      w: 0.7,
      h: 0.7,
      l: 0.7,
      value: 10,
    });
  }

  return {
    entities,
    laneCount,
    laneWidth: LANE_WIDTH,
    roadHalfWidth,
    length,
    seed,
    features: f,
  };
}

/** 供测试/QA：重新推导每个 4m 桶的占用与可通行性 */
export function auditTrack(track) {
  const blocked = new Map();
  const blockTypes = new Set(['car_slow', 'bus', 'car_lane_change', 'cow']);
  for (const e of track.entities) {
    if (!blockTypes.has(e.type)) continue;
    const lanes = e.type === 'crosser' || e.lane < 0 ? null : [e.lane];
    if (!lanes) continue;
    for (let b = Math.floor((e.z - e.l / 2) / 4); b <= Math.floor((e.z + e.l / 2) / 4); b += 1) {
      if (!blocked.has(b)) blocked.set(b, new Set());
      blocked.get(b).add(e.lane);
    }
  }
  const deadBuckets = [];
  for (const [b, set] of blocked) {
    if (b < 0) continue;
    if (set.size >= track.laneCount) deadBuckets.push(b);
  }
  return { deadBuckets, blockedBuckets: blocked.size };
}
