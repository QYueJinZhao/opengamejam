import { CORE_ROLE_IDS } from './roster.js';
import { ENDLESS_START_POP, ENDLESS_WAVE_RECRUITS, ENDLESS_MAX_POP, GENERATION_CLEARANCE, ENDLESS_MODE, DAILY_MODE } from '../config/modes.js';
const { max: _mx, min: _mn, round: _rd, floor: _fl } = Math;

function openTrackSpan(distance, obstacles, preferred, length) {
  const clear = x => x >= GENERATION_CLEARANCE.start && x + length <= distance - GENERATION_CLEARANCE.end &&
    obstacles.every(event => x + length + GENERATION_CLEARANCE.obstacle <= event.x || x >= event.x + event.len + GENERATION_CLEARANCE.obstacle);
  if (clear(preferred)) return preferred;
  for (let x = GENERATION_CLEARANCE.searchStart; x + length < distance - GENERATION_CLEARANCE.end; x += GENERATION_CLEARANCE.searchStep) if (clear(x)) return x;
  return null;
}


export function buildEndlessLevel(wave = 1) {
  const w = _mx(1, wave);
  const biomes = ENDLESS_MODE.biomes;
  const biome = biomes[(w - 1) % biomes.length];
  const dist = _mn(ENDLESS_MODE.distance.max, ENDLESS_MODE.distance.start + (w - 1) * ENDLESS_MODE.distance.step);
  const tunnels = [];
  const isBoss = w % ENDLESS_MODE.bossInterval === 0;
  const tCount = isBoss ? 3 : (w === 1 ? 1 : w <= 3 ? 2 : 3);
  for (let i = 0; i < tCount; i++) {
    const frac = (i + 1) / (tCount + 1);
    const clearY = _mx(-212, -240 + _mn(24, (w - 1) * 4) + (i % 2) * 8);
    const isWalkable = (w >= 2 && (i === 1 || (isBoss && i === 2)));
    tunnels.push({
      x: _rd(dist * frac),
      len: 280 + _mn(60, w * 8),
      clearY,
      walkableDeck: isWalkable,
      label: isWalkable ? '▲ SKYWALK' : '▼ LOW BRIDGE',
    });
  }
  const slopeX = w >= 2 ? openTrackSpan(dist, tunnels, _rd(dist * 0.18), 620) : null;
  const slopes = slopeX == null ? [] : [{ x: slopeX, len: 620, grade: w % 2 === 0 ? 0.19 : -0.20 }];
  const rampStart = w >= 2 ? openTrackSpan(dist, [...tunnels, ...slopes], _rd(dist * 0.78) - 130, 260) : null;
  const ramps = rampStart == null ? [] : [{ x: rampStart + 130, amp: _mn(23, 18 + w) }];

  return {
    id: `endless_${w}`,
    index: w,
    isEndless: true,
    vehicleId: ENDLESS_MODE.vehicleId,
    isBossWave: isBoss,
    wave: w,
    name: isBoss ? `★ BOSS ∞${w}` : `∞${w}`,
    biome,
    icyRoof: biome === 'snow',
    lowGravity: biome === 'cyber' || (isBoss && w >= 6),
    royalBonus: biome === 'sunset' || isBoss,
    maxPop: _mn(ENDLESS_MAX_POP, ENDLESS_START_POP + (w - 1) * ENDLESS_WAVE_RECRUITS),
    distance: dist,
    maxSpeed: _mn(ENDLESS_MODE.speed.max, ENDLESS_MODE.speed.start + (w - 1) * ENDLESS_MODE.speed.step),
    accel: _mn(ENDLESS_MODE.acceleration.max, ENDLESS_MODE.acceleration.start + (w - 1) * ENDLESS_MODE.acceleration.step),
    brakeDist: ENDLESS_MODE.brakeDist,
    bumpAmp: _mn(ENDLESS_MODE.bumps.max, ENDLESS_MODE.bumps.start + (w - 1) * ENDLESS_MODE.bumps.step),

    unlockedTypes: CORE_ROLE_IDS,
    newType: null,
    showUndo: true,
    bursts: [1],
    showReinforce: true,
    tunnels,
    slopes,
    ramps,
    terminalBrake: { dist: ENDLESS_MODE.stopDistance, decel: _mn(ENDLESS_MODE.stopDecel.max, ENDLESS_MODE.stopDecel.start + w * ENDLESS_MODE.stopDecel.step), noseDive: _mn(0.22, 0.14 + w * 0.01), label: '!' },
    targets: [6 + Math.min(4, w), 18 + Math.min(5, w), 36 + Math.min(8, w), (isBoss ? 76 : 93) + Math.min(12, w)],
  };
}

export function todayDateKey(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

/** Deterministic Daily Express Challenge (same seed and terrain each UTC day) */
export function buildDailyLevel(dateKey = todayDateKey()) {
  let seed = 2166136261 >>> 0;
  for (let i = 0; i < dateKey.length; i++) {
    seed ^= dateKey.charCodeAt(i);
    seed = Math.imul(seed, 16777619) >>> 0;
  }
  const rng = () => {
    seed = (seed + 0x6D2B79F5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const biomes = DAILY_MODE.biomes;
  const biome = biomes[_fl(rng() * biomes.length)];
  const lowGravity = biome === 'cyber' || rng() < 0.25;
  const icyRoof = biome === 'snow';
  const royalBonus = biome === 'sunset';

  const unlockedTypes = CORE_ROLE_IDS;
  const dist = DAILY_MODE.distance;
  const dailyTunnels = rng() < 0.5
    ? [
      { x: _rd(1450 + rng() * 350), len: 290, clearY: -232, label: '▼ LOW BRIDGE' },
      { x: _rd(3750 + rng() * 400), len: 330, clearY: -216, label: '▲ SKYWALK', walkableDeck: true },
    ]
    : [
      { x: _rd(1350 + rng() * 300), len: 310, clearY: -218, label: '▲ SKYWALK', walkableDeck: true },
      { x: _rd(2850 + rng() * 300), len: 280, clearY: -232, label: '▼ LOW BRIDGE' },
      { x: _rd(4150 + rng() * 250), len: 280, clearY: -230, label: '▼ LOW BRIDGE' },
    ];
  const slopeX = openTrackSpan(dist, dailyTunnels, _rd(700 + rng() * 300), 580);
  const slopes = slopeX == null ? [] : [{ x: slopeX, len: 580, grade: rng() < 0.5 ? -0.18 : 0.18 }];
  const rampStart = openTrackSpan(dist, [...dailyTunnels, ...slopes], _rd(1050 + rng() * 1400), 260);
  const ramps = rampStart == null ? [] : [{ x: rampStart + 130, amp: 20 }];
  return {
    id: `daily_${dateKey}`,
    index: 0,
    isDaily: true,
    vehicleId: DAILY_MODE.vehicleId,
    dailyKey: dateKey,
    name: `DAILY ${dateKey.slice(4, 6)}/${dateKey.slice(6, 8)}`,
    title: 'DAILY EXPRESS',
    biome,
    icyRoof,
    royalBonus,
    lowGravity,
    maxPop: DAILY_MODE.maxPop,
    distance: dist,
    maxSpeed: DAILY_MODE.maxSpeed,
    accel: DAILY_MODE.accel,
    brakeDist: DAILY_MODE.brakeDist,
    bumpAmp: DAILY_MODE.bumpAmp,

    unlockedTypes,
    newType: null,
    showUndo: true,
    bursts: [1],
    showReinforce: true,
    tunnels: dailyTunnels,
    slopes, ramps,
    terminalBrake: { ...DAILY_MODE.terminalBrake },
    targets: [...DAILY_MODE.targets],
  };
}
