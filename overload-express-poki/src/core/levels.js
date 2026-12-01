// Public level entry point. Catalogs are configured separately from generated routes.
import { stationVehicle } from './vehicles.js';
import { campaignTrack } from './campaign.js';
import { SQUAD_CARD_LIST } from './roster.js';
import { CAMPAIGN_STATIONS, ROAD_BIOMES, CAMPAIGN_COIN_LIMITS, CAMPAIGN_COIN_PROFILES } from '../config/campaign.js';

export { RARITY_META, PASSENGER_META, DECK_MAX, SQUAD_CARD_LIST, SQUAD_CARDS, CORE_ROLE_IDS, STARTER_DECK_IDS, STATION_CARD_REWARDS } from './roster.js';
export { WORLDS, CHAPTER_GATES } from '../config/campaign.js';
export { SKY_RING_REWARD } from '../config/scoring.js';
export { ENDLESS_UNLOCK_STATION, ENDLESS_WAVE_RECRUITS } from '../config/modes.js';
export { TRAIN_SKINS, RIDER_SKINS } from '../config/cosmetics.js';
export { SKILL_FAIL_LINES } from '../config/feedback.js';
export { stationReward } from './scoring.js';
export { buildDailyLevel, buildEndlessLevel, todayDateKey } from './modes.js';

export function pickRunTitle(world) {
  if (!world) return null;
  const passed = world.rankOf(world.finalScore).idx >= 1;
  const fallenKing = (world.people || []).some((p) => p.fallen && p.typeId === 'vip');
  let l3Cnt = 0;
  for (const p of (world.people || [])) {
    if (!p.fallen && typeof world.getPassengerStackTier === 'function' && world.getPassengerStackTier(p) >= 3) l3Cnt++;
  }
  if (world.people?.filter(rider => world.isRoofTie(rider)).length >= 2) return { en: 'CABLE CREW', zh: '双索工程师', color: '#38BDF8' };
  if (world.onTime) return { en: 'RUSH HOUR EXPRESS', zh: '早高峰准点王', color: '#22D3EE' };
  if ((world.skyRings?.length || 0) > 0 && (world.skyRingsCollected || 0) >= world.skyRings.length) return { en: 'SKY PIRATE', zh: '空中捞金王', color: '#FACC15' };
  if (fallenKing && passed) return { en: 'SORRY, YOUR MAJESTY!', zh: '陛下走好!', color: '#F59E0B' };
  if (l3Cnt >= 2 && world.flawless) return { en: 'SKYLINE ARCHITECT', zh: '摩天楼总工', color: '#A855F7' };
  if (world.flawless) return { en: 'ZERO-DROP ACE', zh: '零损王牌', color: '#4ADE80' };
  return passed ? { en: 'OVERLOAD EXPRESS', zh: '超载达人', color: '#38BDF8' } : null;
}

const mkLv = (lv) => ({
  icyRoof: false, showUndo: true,
  slopes: [],
  name: String(lv.index).padStart(2, '0'),
  world: lv.world || (lv.index > 12 ? 3 : lv.index > 6 ? 2 : 1),
  ...lv,
  mailX: lv.mailStops?.[0] ?? lv.mailX,
  unlockedTypes: SQUAD_CARD_LIST.filter(card => card.station <= lv.index).map(card => card.typeId),
  newType: SQUAD_CARD_LIST.find(card => card.station === lv.index)?.typeId || null,
  tunnels: (lv.tunnels || []).map((t) => ({ label: t.walkableDeck ? '▲ SKYWALK' : '▼ LOW BRIDGE', ...t })),
  ramps: (lv.ramps || []).map((r) => ({ label: '▲ BOOST RAMP', ...r })),
  terminalBrake: lv.terminalBrake ? { label: '⚠ BRAKE', ...lv.terminalBrake } : lv.terminalBrake,
});


export const LEVELS = CAMPAIGN_STATIONS.map(level => mkLv({
  ...level,
  ...campaignTrack(level),
  vehicleId: stationVehicle(level.index).id,
  biome: ROAD_BIOMES[level.index - 1],
  coinPointBudget: CAMPAIGN_COIN_LIMITS[level.index - 1],
  routeCoins: CAMPAIGN_COIN_PROFILES[level.index - 1],
}));
