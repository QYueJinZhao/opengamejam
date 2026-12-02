// 3 大区 18 关待送人数、B/A/S/SS 计时线与无尽模式配置
// 计时线由统一的策略仿真公式标定，balance.test.mjs 会复核梯度与可达性。

import { getVehicle, tierCapacity, vehicleCapacity } from './vehicles.js';

export const ZONES = [
  {
    id: 1,
    name: '晨光集市街道',
    subtitle: 'S1–S6 · 电驴与摩托的早晨首班',
    sky: ['#4FA8E8', '#FFD39B'],
    accent: '#F4A261',
  },
  {
    id: 2,
    name: '繁忙跨城主干道',
    subtitle: 'S7–S12 · 突突车的人肉门帘',
    sky: ['#3E86C9', '#FFC98A'],
    accent: '#E07A5F',
  },
  {
    id: 3,
    name: '黄金高架与立交',
    subtitle: 'S13–S18 · 皮卡巨无霸的一趟全送',
    sky: ['#2E6FA8', '#FFB870'],
    accent: '#F1C40F',
  },
];

const LEVEL_NAMES = [
  '晨光首班车',
  '集市早高峰',
  '晾衣绳小巷',
  '斑马线广场',
  '变道风云',
  '晨光终班',
  '跨城大桥',
  '神牛大道',
  '顺风车站',
  '变道狂潮',
  '大巴窄缝',
  '主干道冲刺',
  '高架入口',
  '连环跳台',
  '逆向车流',
  '云端限高',
  '高架极速',
  '黄金终点',
];

const BASE_FEATURES = {
  traffic: true,
  height: false,
  bumps: true,
  stalls: false,
  pedestrians: false,
  ramps: false,
  changers: false,
  cows: false,
  crossers: false,
  hitchhikers: false,
  turbo: true,
  boostPads: true,
  powerups: true,
  vipHitchhikers: false,
  bananaSlicks: false,
};

function featuresFor(zone, id) {
  const f = { ...BASE_FEATURES };
  if (id >= 2) {
    f.height = true;
    f.vipHitchhikers = true;
    f.bananaSlicks = true;
  }
  if (id >= 3) f.stalls = true;
  if (id >= 4) f.pedestrians = true;
  if (id >= 5) {
    f.changers = true;
    f.ramps = true;
  }
  if (zone >= 2) {
    f.cows = true;
    f.hitchhikers = id >= 8;
    f.changers = true;
    f.ramps = true;
  }
  if (zone >= 3) {
    f.crossers = id >= 10;
  }
  return f;
}

/** 站台路况剧透标签：帮助玩家根据赛道特征决定人员摆位、姿态与朝向 */
export function levelRoadTags(level) {
  const f = level?.features ?? {};
  const tags = [];
  if (f.height) tags.push({ id: 'height', label: '限高/晾衣绳（车顶宜趴伏）', tone: 'danger' });
  if (f.cows) tags.push({ id: 'cows', label: '神牛挡道（气球/喇叭可破）', tone: 'danger' });
  if (f.stalls) tags.push({ id: 'stalls', label: '路边水果摊（外挂防侧刮）', tone: 'warn' });
  if (f.changers || f.crossers) tags.push({ id: 'traffic', label: '急变道车流（注意配平）', tone: 'warn' });
  if (f.bananaSlicks) tags.push({ id: 'slip', label: '香蕉皮打滑', tone: 'warn' });
  if (f.vipHitchhikers || f.hitchhikers) tags.push({ id: 'vip', label: '路边 VIP（留空位可捞）', tone: 'good' });
  if (f.boostPads || f.powerups) tags.push({ id: 'powerups', label: '加速带 & 街头道具', tone: 'good' });
  return tags.slice(0, 4);
}

const PASSENGERS = [5, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16, 18, 18, 19, 21, 22, 24, 26];

function recommendedVehicleId(id) {
  if (id >= 13) return 'truck';
  if (id >= 7) return 'tuktuk';
  if (id >= 4) return 'moto';
  return 'escooter';
}

function zoneOf(id) {
  return Math.min(3, Math.floor((id - 1) / 6) + 1);
}

function laneCountOf(zone) {
  return zone >= 3 ? 4 : 3;
}

function difficultyOf(id) {
  return 0.1 + (id - 1) * 0.045;
}

function trackLengthOf(zone, id) {
  return 320 + (zone - 1) * 40 + (id - 1) * 10;
}

/** 单趟行驶速度：载重越高越慢（与 core 内一致） */
export function tripSpeed(vehicle, loadRatio) {
  return vehicle.topSpeed * (1 - 0.12 * Math.min(1, loadRatio));
}

/** 某装载策略（固定每次装载容量 cap）完成全关的期望耗时 */
export function strategyTime(level, vehicle, cap) {
  const trips = Math.ceil(level.passengers / cap);
  // 统一按满容量估算单趟车速（末趟实际更轻、更快，此处保守高估）
  const loadRatio = cap / vehicleCapacity(vehicle);
  const drive = trips * (level.length / tripSpeed(vehicle, loadRatio));
  const stops = 3.0 + (trips - 1) * 2.2; // 起点装车 + 后续每趟快速回站
  const unload = trips * 1.6;
  return drive + stops + unload;
}

export function strategyTimes(level, vehicle) {
  const t1 = tierCapacity(vehicle, 1);
  const t2 = tierCapacity(vehicle, 2);
  const capacity = vehicleCapacity(vehicle);
  const safeCap = Math.max(1, t1);
  const noRedCap = Math.max(safeCap + 1, t1 + t2);
  const riskyCap = Math.max(noRedCap + 1, capacity - 2);
  const caps = { safe: safeCap, noRed: noRedCap, risky: riskyCap, full: capacity };
  return {
    caps,
    times: {
      safe: strategyTime(level, vehicle, safeCap),
      noRed: strategyTime(level, vehicle, noRedCap),
      risky: strategyTime(level, vehicle, riskyCap),
      full: strategyTime(level, vehicle, capacity),
    },
  };
}

const round1 = (v) => Math.round(v * 10) / 10;

/**
 * 评级计时线：
 * - B：仅安全座（T1）稳健策略必达；
 * - A：半超载（不含红色外挂）策略必达；
 * - S：极限满挂一趟/两趟即可达标（full 策略 + 10% 余量）；
 * - SS：满挂冲刺 + 至少 2% 红利（减秒时钟/涡轮）才可压缩到。
 */
export function computeTargets(level, vehicle) {
  const { times } = strategyTimes(level, vehicle);
  const A = Math.max(times.noRed * 1.08, times.full * 1.16);
  const B = Math.max(times.safe * 1.1, A * 1.05);
  return {
    B: round1(B),
    A: round1(A),
    S: round1(times.full * 1.1),
    SS: round1(times.full * 0.98),
  };
}

function makeLevel(id) {
  const zone = zoneOf(id);
  const level = {
    id,
    zone,
    name: LEVEL_NAMES[id - 1],
    passengers: PASSENGERS[id - 1],
    recommendedVehicle: recommendedVehicleId(id),
    laneCount: laneCountOf(zone),
    length: trackLengthOf(zone, id),
    difficulty: difficultyOf(id),
    seed: id * 7919 + 17,
    features: featuresFor(zone, id),
    mode: 'campaign',
  };
  level.targets = computeTargets(level, getVehicle(level.recommendedVehicle));
  return level;
}

export const LEVELS = Array.from({ length: 18 }, (_, i) => makeLevel(i + 1));

export const LEVEL_COUNT = LEVELS.length;

export function getLevel(id) {
  const level = LEVELS.find((l) => l.id === Number(id));
  if (!level) throw new Error(`unknown level: ${id}`);
  return level;
}

export const ENDLESS = {
  id: 'endless',
  mode: 'endless',
  name: '无尽运送',
  zone: 2,
  laneCount: 3,
  length: 430,
  difficulty: 0.42,
  seed: 99091,
  features: {
    traffic: true,
    height: true,
    bumps: true,
    stalls: true,
    pedestrians: true,
    ramps: true,
    changers: true,
    cows: true,
    crossers: true,
    hitchhikers: true,
    turbo: true,
    boostPads: true,
    powerups: true,
    vipHitchhikers: true,
    bananaSlicks: true,
  },
  startTime: 60,
  firstBatch: 6,
  maxBatch: 24,
  batchGrowth: 2,
};

export function gradeFor(elapsed, targets) {
  if (elapsed <= targets.SS) return 'SS';
  if (elapsed <= targets.S) return 'S';
  if (elapsed <= targets.A) return 'A';
  if (elapsed <= targets.B) return 'B';
  return 'C';
}

export const GRADE_ORDER = ['C', 'B', 'A', 'S', 'SS'];

export function betterGrade(a, b) {
  if (!a) return b;
  if (!b) return a;
  return GRADE_ORDER.indexOf(a) >= GRADE_ORDER.indexOf(b) ? a : b;
}

/** 难度展示用：本关推荐载具与总载客 */
export function levelSummary(level) {
  const vehicle = getVehicle(level.recommendedVehicle);
  return {
    vehicle,
    capacity: vehicleCapacity(vehicle),
    tiers: [tierCapacity(vehicle, 1), tierCapacity(vehicle, 2), tierCapacity(vehicle, 3)],
  };
}
