// 6 Rush-Hour Stages + Endless Mode & Deterministic Seeded Road Event Generator.

export const STAGES = [
  {
    id: 1,
    code: 'stage_1',
    name: '早高峰巷口',
    enName: 'Morning Alley Rush',
    vehicleId: 'escooter',
    length: 360,
    speedMult: 1.0,
    chaosLevel: 1,
    skyTop: 0x3b9eff,
    skyBottom: 0xffd59e,
    fogColor: 0xffe4be,
    sunColor: 0xfff3d4,
    calloutIntro: '早高峰电驴满员！赶紧跳上车抱稳大腿！',
    seed: 101,
  },
  {
    id: 2,
    code: 'stage_2',
    name: '咖喱集市拐弯',
    enName: 'Spice Market Swerve',
    vehicleId: 'escooter',
    length: 480,
    speedMult: 1.12,
    chaosLevel: 2,
    skyTop: 0x2e89ff,
    skyBottom: 0xffc078,
    fogColor: 0xffd7a8,
    sunColor: 0xffe8b8,
    calloutIntro: '集市神牛出没，晾衣绳低到擦头皮！',
    seed: 202,
  },
  {
    id: 3,
    code: 'stage_3',
    name: '德里立交桥',
    enName: 'Delhi Overpass',
    vehicleId: 'moto',
    length: 620,
    speedMult: 1.18,
    chaosLevel: 3,
    skyTop: 0x2878f0,
    skyBottom: 0xffb36b,
    fogColor: 0xffcaa0,
    sunColor: 0xffe2a8,
    calloutIntro: '6人超载摩托发车！迎面大巴+限高杆连击！',
    seed: 303,
  },
  {
    id: 4,
    code: 'stage_4',
    name: '恒河大桥狂飙',
    enName: 'Ganges Bridge Dash',
    vehicleId: 'moto',
    length: 760,
    speedMult: 1.26,
    chaosLevel: 4,
    skyTop: 0x1e60d4,
    skyBottom: 0xff9b6a,
    fogColor: 0xffbe98,
    sunColor: 0xffd89c,
    calloutIntro: '大桥侧风呼啸！队友变红闪光时快按 E 换大腿！',
    seed: 404,
  },
  {
    id: 5,
    code: 'stage_5',
    name: '宝莱坞夜高峰',
    enName: 'Bollywood Rush Hour',
    vehicleId: 'tuktuk',
    length: 900,
    speedMult: 1.28,
    chaosLevel: 5,
    skyTop: 0x2a2468,
    skyBottom: 0xff6e7f,
    fogColor: 0xd96b88,
    sunColor: 0xffba86,
    calloutIntro: '9人突突三轮车上线！车顶站姿热度 2.5 倍！',
    seed: 505,
  },
  {
    id: 6,
    code: 'stage_6',
    name: '终极春运大冲关',
    enName: 'Ultimate Overload Express',
    vehicleId: 'tuktuk',
    length: 1080,
    speedMult: 1.38,
    chaosLevel: 6,
    skyTop: 0x183c8c,
    skyBottom: 0xff8a4c,
    fogColor: 0xffaa7a,
    sunColor: 0xffe099,
    calloutIntro: '终极超载狂飙！全程高能急弯+双限高杆！',
    seed: 606,
  },
  {
    id: 7,
    code: 'endless',
    name: '无尽超载狂飙',
    enName: 'Endless Rush',
    vehicleId: 'tuktuk',
    length: Infinity,
    speedMult: 1.22,
    chaosLevel: 4,
    endless: true,
    skyTop: 0x2474e8,
    skyBottom: 0xffb86b,
    fogColor: 0xffcca0,
    sunColor: 0xffe6b0,
    calloutIntro: '无尽模式！看你能在超载车上挂多远！',
    seed: 707,
  },
];

export const ROAD_HALF_WIDTH = 4.6;
export const LANE_X = [-2.8, 0, 2.8];

export function getStageDef(stageId) {
  return STAGES.find((s) => s.id === Number(stageId) || s.code === stageId) || STAGES[0];
}

export function createSeededRng(seed) {
  let s = (seed >>> 0) || 123456789;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates deterministic road obstacles, overhead height bars/clotheslines,
 * coin arcs, and planned driver swerve maneuvers for a distance window [startZ, endZ].
 */
export function generateTrackSegment(stageDef, startZ, endZ, seedOffset = 0) {
  const rng = createSeededRng((stageDef.seed || 101) + seedOffset * 7919);
  const chaos = stageDef.chaosLevel || 1;
  const events = [];
  const coins = [];

  let z = Math.max(42, startZ);
  let idCounter = Math.floor(startZ * 10);

  // Guarantee a height bar early (~95m) so players always experience ducking mechanics cleanly
  let guaranteedBarPlaced = startZ > 60;
  let guaranteedCowPlaced = startZ > 60;

  while (z < endZ - 28) {
    const spacing = Math.max(26, 48 - chaos * 3.2) + rng() * 14;
    let type;

    if (!guaranteedCowPlaced && z >= 62) {
      type = 'cow';
      guaranteedCowPlaced = true;
    } else if (!guaranteedBarPlaced && z >= 102) {
      type = 'height_bar';
      guaranteedBarPlaced = true;
    } else {
      const r = rng();
      if (r < 0.22) type = 'bus';
      else if (r < 0.42) type = 'cow';
      else if (r < 0.62) type = 'height_bar';
      else if (r < 0.78) type = 'speed_bump';
      else type = 'banana';
    }

    const laneIdx = Math.floor(rng() * 3);
    const x = LANE_X[laneIdx];

    if (type === 'height_bar') {
      const isClothesline = rng() < 0.42;
      events.push({
        id: `ev_${idCounter++}`,
        type: 'height_bar',
        variant: isClothesline ? 'clothesline' : 'gantry',
        z,
        x: 0,
        width: ROAD_HALF_WIDTH * 2 + 0.6,
        clearanceY: 1.56, // Ducking clears easily; upright/standing gets bonked!
        triggered: false,
        cleared: false,
        callout: isClothesline ? '前面大妈晾衣绳！按 S 趴下！' : '前方限高杆！按 S 极限低头！',
      });
    } else if (type === 'bus') {
      // Pick a side lane or center so driver can swerve cleanly around it
      const busLane = rng() < 0.5 ? 0 : 2;
      const safeLane = busLane === 0 ? 2 : 0;
      events.push({
        id: `ev_${idCounter++}`,
        type: 'bus',
        z,
        x: LANE_X[busLane],
        safeX: LANE_X[safeLane] * 0.65,
        width: 2.35,
        length: 6.4,
        swerveDir: safeLane > busLane ? 1 : -1,
        triggered: false,
        callout: '迎面彩色大巴！老司机猛打方向！',
      });
    } else if (type === 'cow') {
      const cowLane = Math.floor(rng() * 3);
      const swerveDir = cowLane === 0 ? 1 : cowLane === 2 ? -1 : (rng() < 0.5 ? 1 : -1);
      const safeX = Math.max(-2.6, Math.min(2.6, LANE_X[cowLane] + swerveDir * 2.5));
      events.push({
        id: `ev_${idCounter++}`,
        type: 'cow',
        z,
        x: LANE_X[cowLane],
        safeX,
        width: 1.45,
        swerveDir,
        triggered: false,
        callout: '神牛横穿马路！抓紧别飞！',
      });
    } else if (type === 'speed_bump') {
      events.push({
        id: `ev_${idCounter++}`,
        type: 'speed_bump',
        z,
        x: 0,
        width: ROAD_HALF_WIDTH * 2,
        triggered: false,
        callout: '魔鬼减速带！颠飞警告！',
      });
    } else if (type === 'banana') {
      const bLane = Math.floor(rng() * 3);
      const swerveDir = bLane <= 1 ? 1 : -1;
      events.push({
        id: `ev_${idCounter++}`,
        type: 'banana',
        z,
        x: LANE_X[bLane] * 0.72,
        safeX: LANE_X[bLane] * 0.72 + swerveDir * 1.6,
        width: 1.1,
        swerveDir,
        triggered: false,
        callout: '巨型香蕉皮！侧滑漂移来了！',
      });
    }

    // Place a juicy coin arc slightly before or between obstacles (offset so counter-leaning grabs extra coins!)
    if (rng() < 0.85) {
      const arcZ = z - spacing * 0.42;
      if (arcZ > Math.max(24, startZ)) {
        const arcCenterX = (rng() < 0.5 ? -1 : 1) * (1.1 + rng() * 1.4);
        const count = 5;
        for (let i = 0; i < count; i++) {
          const t = (i / (count - 1)) - 0.5;
          coins.push({
            id: `coin_${idCounter++}`,
            x: arcCenterX + Math.sin(t * Math.PI) * 0.55,
            y: 1.25 + (1 - Math.abs(t) * 2) * 0.45,
            z: arcZ + i * 2.4,
            value: 10,
            collected: false,
          });
        }
      }
    }

    z += spacing;
  }

  return { events, coins };
}
