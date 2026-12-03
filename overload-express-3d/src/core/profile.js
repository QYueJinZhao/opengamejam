// 进度、金币与纯外观商店的持久化（可注入 storage，便于单测）

export const PROFILE_KEY = 'oe3d.profile.v1';

export const COSMETICS = {
  paints: [
    { id: 'default', name: '原厂涂装', price: 0, color: null },
    { id: 'taxi', name: '突突黄', price: 150, color: '#F1C40F' },
    { id: 'rosa', name: '纱丽粉', price: 200, color: '#FF8FB1' },
    { id: 'jade', name: '翡翠绿', price: 260, color: '#2ECC71' },
  ],
  horns: [
    { id: 'classic', name: '经典嘟嘟', price: 0 },
    { id: 'indian', name: '印度多音喇叭', price: 120 },
    { id: 'party', name: '庆典喇叭', price: 220 },
  ],
  hats: [
    { id: 'random', name: '随机混搭', price: 0 },
    { id: 'helmets', name: '安全帽主题', price: 100 },
    { id: 'funny', name: '草帽 + 鸭舌帽', price: 180 },
  ],
};

export function defaultProfile() {
  return {
    version: 1,
    coins: 0,
    levels: {}, // id -> { grade, bestTime, completed }
    maxCompleted: 0,
    endlessBest: 0,
    cosmetics: {
      paints: ['default'],
      ownedHorns: ['classic'],
      ownedHats: ['random'],
      paint: 'default',
      horn: 'classic',
      hat: 'random',
    },
    lastLevel: 1,
    lastVehicle: null,
    physicsMode: 'physics', // 'physics' | 'static'
  };
}

function normalize(p) {
  const base = defaultProfile();
  const lastVehicle = p?.lastVehicle === 'truck' || p?.lastVehicle === 'pickup' ? 'tuktuk' : p?.lastVehicle;
  return {
    ...base,
    ...p,
    lastVehicle: lastVehicle ?? base.lastVehicle,
    cosmetics: { ...base.cosmetics, ...(p.cosmetics ?? {}) },
    levels: { ...(p.levels ?? {}) },
  };
}

export function loadProfile(storage) {
  try {
    const raw = storage?.getItem?.(PROFILE_KEY);
    if (!raw) return defaultProfile();
    return normalize(JSON.parse(raw));
  } catch {
    return defaultProfile();
  }
}

export function saveProfile(profile, storage) {
  try {
    storage?.setItem?.(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // 隐私模式等场景静默失败，不影响游戏
  }
  return profile;
}

const GRADE_RANK = { C: 0, B: 1, A: 2, S: 3, SS: 4 };

export function recordResult(profile, result) {
  const p = normalize(profile);
  p.coins += Math.max(0, Math.round(result.coins ?? 0));
  if (result.mode === 'campaign' && result.grade && result.grade !== 'C') {
    const prev = p.levels[result.levelId] ?? { grade: null, bestTime: Infinity };
    const bestGrade =
      !prev.grade || GRADE_RANK[result.grade] > GRADE_RANK[prev.grade] ? result.grade : prev.grade;
    p.levels[result.levelId] = {
      grade: bestGrade,
      completed: true,
      bestTime: Math.min(prev.bestTime ?? Infinity, result.elapsed),
    };
    p.maxCompleted = Math.max(p.maxCompleted, result.levelId);
  }
  if (result.mode === 'endless') {
    p.endlessBest = Math.max(p.endlessBest ?? 0, result.delivered ?? 0);
  }
  p.lastLevel = result.mode === 'campaign' ? result.levelId : p.lastLevel;
  p.lastVehicle = result.vehicleId ?? p.lastVehicle;
  return p;
}

/** 已抵达（可进入）的最高关卡 = 已通关最高 + 1 */
export function reachesLevel(profile) {
  return Math.min(18, (profile.maxCompleted ?? 0) + 1);
}

export function isLevelUnlocked(profile, levelId) {
  return levelId <= reachesLevel(profile);
}

export function isVehicleUnlocked(profile, vehicle) {
  if (!vehicle) return false;
  if (vehicle.unlockLevel <= 1) return true;
  return reachesLevel(profile) >= vehicle.unlockLevel;
}

export function isEndlessUnlocked(profile) {
  return (profile.maxCompleted ?? 0) >= 6;
}

export function resolvePaintColor(profile, vehicle) {
  const paint = COSMETICS.paints.find((p) => p.id === (profile.cosmetics?.paint ?? 'default'));
  return paint?.color ?? vehicle.color;
}

export function purchaseCosmetic(profile, category, itemId) {
  const list = COSMETICS[category];
  const item = list?.find((i) => i.id === itemId);
  if (!item) return { ok: false, reason: 'unknown' };
  const p = normalize(profile);
  const ownedKey = category === 'paints' ? 'paints' : category === 'horns' ? 'ownedHorns' : 'ownedHats';
  const owned = p.cosmetics[ownedKey] ?? [];
  p.cosmetics[ownedKey] = owned;
  if (owned.includes(itemId)) {
    p.cosmetics[category === 'paints' ? 'paint' : category === 'horns' ? 'horn' : 'hat'] = itemId;
    return { ok: true, profile: p, applied: true };
  }
  if (p.coins < item.price) return { ok: false, reason: 'coins', profile: p };
  p.coins -= item.price;
  owned.push(itemId);
  p.cosmetics[category === 'paints' ? 'paint' : category === 'horns' ? 'horn' : 'hat'] = itemId;
  return { ok: true, profile: p, applied: true };
}

export function equipCosmetic(profile, category, itemId) {
  const p = normalize(profile);
  if (category === 'paints') {
    if (!p.cosmetics.paints.includes(itemId)) return { ok: false, profile: p };
    p.cosmetics.paint = itemId;
  } else if (category === 'horns') {
    p.cosmetics.horn = itemId;
  } else if (category === 'hats') {
    p.cosmetics.hat = itemId;
  } else {
    return { ok: false, profile: p };
  }
  return { ok: true, profile: p };
}
