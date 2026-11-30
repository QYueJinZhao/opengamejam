export const COIN_TYPES = Object.freeze({
  regular: { points: 1, en: 'Gold', zh: '普通币' },
  star: { points: 4, en: 'Star', zh: '星币' },
  gem: { points: 8, en: 'Gem', zh: '宝石币' },
});

// Scene coin placement budget: placed coins on a route never exceed 40% of its SS target.
export function sceneCoinBudget(targetScore) {
  return Math.max(0, Math.floor((targetScore ?? 80) * 0.4));
}

export function routeCoinBudget(level) {
  const ceiling = Math.min(sceneCoinBudget(level.targets?.[3]), Math.max(0, Math.floor(level.coinPointBudget ?? Infinity)));
  const profile = level.routeCoins;
  if (profile) {
    const placed = profile.count + 7 * profile.gems + 3 * profile.stars;
    return Math.min(ceiling, placed + 4);
  }
  return ceiling;
}

// One fixed deal per route. Upgrades regular coins to rare star/gem within the scene coin budget.
export function assignRouteCoins(rings, routeId, maxPoints, profile) {
  for (const ring of rings) { ring.coinType = 'regular'; ring.value = 1; }
  if (rings.length < 8) return;
  let totalPoints = rings.length * COIN_TYPES.regular.points;
  let seed = 2166136261;
  for (const char of String(routeId)) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0;
  const picks = profile ? [...Array(profile.gems).fill('gem'), ...Array(profile.stars).fill('star')]
    : rings.length >= 20 ? ['gem', 'star', 'star'] : ['gem', 'star'];
  const offset = seed % picks.length;
  for (let i = 0; i < picks.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const type = picks[(offset + i) % picks.length];
    const delta = COIN_TYPES[type].points - COIN_TYPES.regular.points;
    if (totalPoints + delta > maxPoints) continue;
    const first = Math.floor(i * rings.length / picks.length);
    const end = Math.floor((i + 1) * rings.length / picks.length);
    const section = rings.slice(first, end);
    const elevated = section.filter(ring => ring.tier >= 3 || ring.kind === 'skywalk' || ring.kind === 'ramp');
    const candidates = elevated.length ? elevated : section;
    candidates[Math.floor(seed / 4294967296 * candidates.length)].coinType = type;
    totalPoints += delta;
  }
}
