const _C0='#FACC15',_C1='#38BDF8',_C2='#22C55E',_C3='#FEF08A',_C4='#F59E0B',_C5='#A855F7',_C6='#F97316';
const { max: _mx, min: _mn, abs: _ab, sin: _sn, cos: _cs, PI: _PI, round: _rd, floor: _fl, exp: _ex } = Math;
const _B0='viaduct',_B1='canyon',_B2='sunset',_B3='cyber',_B4='storm',_B5='snow',_B6='lava',_B7='thin',_B8='acrobat',_B9='auntie',_B10='tall',_B11='fat',_B12='vip';
const _H0='blackBridge',_H1='yellowBridge',_H2='brake',_H3='wind',_H4='ramp';
// Poki Edition — Language-Independent Core Config:
// Weight-Budget Card Costs, 6 Biomes with Role Interactions, Character Upgrades (Lv.0-3), Train Upgrades, 6 Synergies

export const RARITY_META = {
  common: {
    id: 'common', label: 'COMMON',
    color: _C1, bg: '#E0F2FE', bg2: '#BAE6FD', border: '#0284C7', glow: 'rgba(56, 189, 248, 0.35)', weight: 50,
  },
  rare: {
    id: 'rare', label: 'RARE',
    color: _C5, bg: '#F3E8FF', bg2: '#DDD6FE', border: '#7C3AED', glow: 'rgba(168, 85, 247, 0.40)', weight: 28,
  },
  epic: {
    id: 'epic', label: 'EPIC',
    color: '#F43F5E', bg: '#FFE4E6', bg2: '#FECDD3', border: '#E11D48', glow: 'rgba(244, 63, 94, 0.45)', weight: 15,
  },
  legendary: {
    id: 'legendary', label: 'LEGENDARY',
    color: _C4, bg: '#FEF9C3', bg2: '#FDE047', border: '#B45309', glow: 'rgba(250, 204, 21, 0.65)', weight: 7,
  },
};

export const PASSENGER_META = {
  thin: { id: 'thin', name: 'Sprinter', rarity: 'common', cost: 1, weight: 1, score: 1, fare: 2, icon: 'arrowUp', key: '1', swatch: _C1, accent: '#0284C7', scarce: false },
  fat: { id: 'fat', name: 'Sumo', rarity: 'epic', cost: 3, weight: 3, score: 1, fare: 4, icon: 'shield', key: '2', swatch: _C6, accent: '#C2410C', scarce: true },
  acrobat: { id: 'acrobat', name: 'Gecko', rarity: 'common', cost: 1, weight: 1, score: 1, fare: 2, icon: 'hook', key: '3', swatch: _C2, accent: '#15803D', scarce: false },
  tall: { id: 'tall', name: 'Stretchy', rarity: 'rare', cost: 2, weight: 2, score: 1, fare: 3, icon: 'bridge', key: '4', swatch: _C5, accent: '#7E22CE', scarce: false },
  auntie: { id: 'auntie', name: 'Chef', rarity: 'rare', cost: 2, weight: 2, score: 1, fare: 3, icon: 'basket', key: '5', swatch: _C0, accent: '#CA8A04', scarce: true },
  vip: { id: 'vip', name: 'King', rarity: 'legendary', cost: 3, weight: 3, score: 3, fare: 10, icon: 'crown', key: '6', swatch: _C4, accent: '#B45309', scarce: true },
};

export const DECK_MIN = 1;
export const DECK_MAX = 6;
export const SHOP_AD_BANK_COINS = 6;

const mkCard = (id, name, short, rarity, worldMin, buyPrice, fare, starter, typeId, cost, baseStock, mod, badge, desc) => ({
  id, name, short, rarity, worldMin, buyPrice, fare, starter, variant: !starter,
  typeId, cost, baseStock, count: 1, mod, weight: cost,
  units: [mod ? { typeId, mod } : { typeId }], badge, desc, reqTypes: [typeId],
});

export const SQUAD_CARDS = Object.fromEntries([
  mkCard('sprinter_trio', 'Sprinter', 'SPRINTER', 'common', 1, 0, 2, true, _B7, 1, 6, null, 'JUMP', 'Agile roof jumper for skywalks'),
  mkCard('sumo_anchor', 'Sumo', 'SUMO', 'rare', 1, 0, 4, true, _B11, 3, 3, null, 'ANCHOR', 'Heavy wind & brake blocker'),
  mkCard('gecko_pair', 'Gecko', 'GECKO', 'common', 1, 0, 2, true, _B8, 1, 4, null, 'DOOR', 'Clings doors & catches falls'),
  mkCard('stretchy_pair', 'Stretchy', 'STRETCHY', 'rare', 1, 0, 3, true, _B10, 2, 3, null, 'BRIDGE', 'Spans roof gaps & slingshots'),
  mkCard('chef_guard', 'Chef', 'CHEF', 'rare', 1, 0, 3, true, _B9, 2, 3, null, 'CATCH', 'Twin pans catch sliding crew'),
  mkCard('king_vip', 'King', 'KING', 'legendary', 1, 0, 10, true, _B12, 3, 2, null, '3× PTS', '3× score · Guard w/ Sumo'),
  mkCard('spring_sprinters', 'Spring Sprinter', 'SPRING', 'rare', 1, 90, 3, false, _B7, 1, 5, 'spring', '+25% JUMP', 'Turbo jump height for skywalks'),
  mkCard('iron_sumo', 'Iron Sumo', 'IRON SUMO', 'epic', 2, 240, 5, false, _B11, 3, 2, 'iron', 'ICE IMMUNE', 'Zero ice slip & +30% grip'),
  mkCard('ninja_geckos', 'Ninja Gecko', 'NINJA', 'epic', 2, 200, 3, false, _B8, 1, 4, 'wideDoor', '3-CATCH DOOR', 'Wide door net catches 3 crew'),
  mkCard('titan_stretchy', 'Titan Stretchy', 'TITAN', 'epic', 2, 220, 4, false, _B10, 2, 3, 'iron', '+30% GRIP', 'Reinforced anti-slip bridge'),
  mkCard('jumbo_chefs', 'Jumbo Chef', 'JUMBO', 'rare', 1, 130, 4, false, _B9, 2, 3, 'wideNet', '+30% PAN', 'Oversized 3-slot catch pans'),
  mkCard('golden_kings', 'Emperor King', 'EMPEROR', 'legendary', 3, 420, 14, false, _B12, 4, 2, 'gold', 'ANTI-SLIP 3×', 'Anti-slip 3× score monarch'),
].map((c) => [c.id, c]));

export const CARD_UNLOCK_SHARDS = { common: 2, rare: 3, epic: 4, legendary: 5 };

export const SQUAD_CARD_LIST = Object.values(SQUAD_CARDS);
export const STARTER_DECK_IDS = [
  'sprinter_trio',
  'sumo_anchor',
  'gecko_pair',
  'stretchy_pair',
  'chef_guard',
  'king_vip',
];

export function cardStarFareBonus(lv = 1) {
  return lv >= 5 ? 3 : (lv >= 4 ? 2 : (lv >= 2 ? 1 : 0));
}

export const CARD_STAR_COSTS = [
  null,
  { nextLv: 2, copies: 2, tickets: 25, directTickets: 45, perkEn: '+1 STK · +8% · +1T', perkZh: '库存+1·力+8%·票+1' },
  { nextLv: 3, copies: 4, tickets: 60, directTickets: 100, perkEn: '+18% PWR · CAPE', perkZh: '抓跳+18%·披风' },
  { nextLv: 4, copies: 7, tickets: 130, directTickets: 200, perkEn: '+1 STK · +1 SYN · +2T', perkZh: '库存+1·羁绊+1·票+2' },
  { nextLv: 5, copies: 12, tickets: 250, directTickets: 380, perkEn: '+30% · CROWN · +3T', perkZh: '抓跳+30%·皇冠·票+3' },
];

export function rollLootCards(rankIdx = 1, level = null, { unlockedTypes = null, maxWorld = null, rng = Math.random } = {}) {
  const safeRank = _mx(1, _mn(4, _fl(Number(rankIdx) || 1)));
  const picksAllowed = 1;
  const flipsAllowed = safeRank >= 4 ? 2 : 1;
  const types = unlockedTypes || (level && level.unlockedTypes) || [_B7, _B11, _B8, _B10, _B9, _B12];
  const typeSet = new Set(types);
  const allowedWorld = _mx(1, _mn(3, _fl(Number(maxWorld) || (level && level.world) || (level && level.index > 12 ? 3 : level && level.index > 6 ? 2 : 1))));
  const worldPool = SQUAD_CARD_LIST.filter((c) => (c.worldMin || 1) <= allowedWorld);

  let eligible = worldPool.filter((c) => c.reqTypes.every((t) => typeSet.has(t)));
  if (eligible.length < 3) {
    // Pad strictly within worldPool so World 1 NEVER leaks World 2/3 Epic or Legendary cards!
    const fallbackOrder = ['spring_sprinters', 'sprinter_trio', 'sumo_anchor', 'gecko_pair', 'jumbo_chefs', 'stretchy_pair', 'chef_guard', 'king_vip'];
    const ids = new Set(eligible.map((c) => c.id));
    for (const id of fallbackOrder) {
      const card = SQUAD_CARDS[id];
      if (!ids.has(id) && card && (card.worldMin || 1) <= allowedWorld) {
        eligible.push(card);
        ids.add(id);
      }
      if (eligible.length >= 4) break;
    }
    for (const card of worldPool) {
      if (eligible.length >= 4) break;
      if (!ids.has(card.id)) {
        eligible.push(card);
        ids.add(card.id);
      }
    }
  }

  const rarityTier = { common: 0, rare: 1, epic: 2, legendary: 3 };
  const pickOne = (excludeSet, minTier = 0, preferVariant = false) => {
    let cands = eligible.filter((c) => !excludeSet.has(c.id));
    if (!cands.length) cands = worldPool.filter((c) => !excludeSet.has(c.id));
    const tiered = cands.filter((c) => (rarityTier[c.rarity] || 0) >= minTier);
    if (tiered.length) cands = tiered;
    else {
      const globalTiered = worldPool.filter((c) => !excludeSet.has(c.id) && (rarityTier[c.rarity] || 0) >= minTier);
      if (globalTiered.length) cands = globalTiered;
    }
    if (preferVariant) {
      const vars = cands.filter((c) => c.variant);
      if (vars.length) cands = vars;
    }

    let totalW = 0;
    const ws = cands.map((c) => {
      const rm = RARITY_META[c.rarity] || RARITY_META.common;
      const w = (rm.weight || 15) + (c.variant ? 18 : 0) + (safeRank >= 3 && rm.id !== 'common' ? 16 : 0);
      totalW += w;
      return w;
    });
    let r = rng() * totalW;
    for (let i = 0; i < cands.length; i++) {
      r -= ws[i];
      if (r <= 0) return cands[i].id;
    }
    return cands[0] ? cands[0].id : 'sprinter_trio';
  };

  const chosen = new Set();
  const slots = [];
  if (safeRank >= 4) {
    slots.push(pickOne(chosen, 2, true));
    chosen.add(slots[0]);
    slots.push(pickOne(chosen, 1, true));
    chosen.add(slots[1]);
    slots.push(pickOne(chosen, 0, true));
  } else if (safeRank === 3) {
    slots.push(pickOne(chosen, 2, true));
    chosen.add(slots[0]);
    slots.push(pickOne(chosen, 1, false));
    chosen.add(slots[1]);
    slots.push(pickOne(chosen, 0, true));
  } else if (safeRank === 2) {
    slots.push(pickOne(chosen, 1, true));
    chosen.add(slots[0]);
    slots.push(pickOne(chosen, 0, true));
    chosen.add(slots[1]);
    slots.push(pickOne(chosen, 0, false));
  } else {
    for (let i = 0; i < 3; i++) {
      const id = pickOne(chosen, 0, i === 0);
      chosen.add(id);
      slots.push(id);
    }
  }
  return { rankIdx: safeRank, picksAllowed, flipsAllowed, cards: slots };
}

export const SYNERGY_DEFS = {
  human_wall: {
    id: 'human_wall',
    name: 'WIND WALL',
    short: 'WIND WALL',
    color: _C6,
    formula: [_B11, '+', _B7, _B7],
    rewardIcon: 'shield',
    desc: 'Sumo + 2 Sprinters · Blocks headwind & +2 PTS',
  },
  parkour_squad: {
    id: 'parkour_squad',
    name: 'SKY RUN',
    short: 'SKY RUN',
    color: _C1,
    formula: [_B7, '↑', _B7],
    rewardIcon: 'arrowUp',
    desc: 'Stack 2+ Sprinters · Higher jumps & +2 PTS',
  },
  gold_shield: {
    id: 'gold_shield',
    name: 'ROYAL GUARD',
    short: 'ROYAL GUARD',
    color: _C4,
    formula: [_B12, '+', _B11],
    rewardIcon: 'crown',
    desc: 'King + Sumo · Guards King on roof & +2 PTS',
  },
  sky_bridge: {
    id: 'sky_bridge',
    name: 'SLINGSHOT',
    short: 'SLINGSHOT',
    color: _C5,
    formula: [_B7, _B10, _B7],
    rewardIcon: 'star',
    desc: 'Stretchy + 2 Sprinters · Launches jumpers & +2 PTS',
  },
  iron_net: {
    id: 'iron_net',
    name: 'FORTRESS',
    short: 'FORTRESS',
    color: _C2,
    formula: [_B9, '↔', _B11],
    rewardIcon: 'check',
    desc: 'Chef + Sumo · Extra safety catch net & +2 PTS',
  },
  door_chain: {
    id: 'door_chain',
    name: 'DOOR RELAY',
    short: 'DOOR RELAY',
    color: '#14B8A6',
    formula: [_B8, '↔', _B8],
    rewardIcon: 'rocket',
    desc: '2+ Geckos on doors · Saves falling crew & +2 PTS',
  },
};

export const SYNERGY_DISCOVERY_REWARD = 25;
export const RANK_MILESTONE_REWARDS = { B: 10, A: 18, S: 28, SS: 45 };

// Squad Diversity Bonus: rewards mixing multiple unique crew roles instead of mono-spamming!
export const DIVERSITY_TIERS = [
  { minRoles: 5, bonus: 7, label: 'FULL SQUAD', color: _C4 },
  { minRoles: 4, bonus: 4, label: '4 ROLES', color: _C1 },
  { minRoles: 3, bonus: 2, label: '3 ROLES', color: _C2 },
];

// Pre-departure Run Contracts (unlocked from Station 2+; Physics Mutators unlock on Station 5+!)
export const RUN_CONTRACTS = [
  { id: 'standard', name: 'STANDARD', zh: '标准班次', desc: 'Balanced pace & normal fare', zhDesc: '常规车速 · 标准结算', speedMult: 1.0, fareMult: 1.0, noDropBonus: 0, noDropScore: 0, color: _C1, minStage: 2 },
  { id: 'rush', name: 'RUSH +35%T', zh: '极速 +35%票', desc: '+15% speed · +35% fare', zhDesc: '车速+15% · 车费+35%', speedMult: 1.15, fareMult: 1.35, noDropBonus: 0, noDropScore: 0, color: _C6, minStage: 2 },
  { id: 'nodrop', name: 'NO-DROP +15T', zh: '零损赌约 +15票', desc: '0 falls (4+ crew) → +15T & +3 PTS', zhDesc: '4人+零跌落 → +15票 +3分', speedMult: 1.0, fareMult: 1.0, noDropBonus: 15, noDropScore: 3, color: _C5, minStage: 2 },
  { id: 'tower', name: 'TOWER 2×', zh: '叠塔双倍', desc: 'L2/L3 stack fare ×2 · +12% bumps', zhDesc: '高层叠人车费×2 · 颠簸+12%', speedMult: 1.0, fareMult: 1.0, overloadMult: 2, bumpMult: 1.12, noDropBonus: 0, noDropScore: 0, color: _C0, minStage: 5, mutator: true },
  { id: 'spring', name: 'BOUNCE +30%', zh: '弹簧狂欢', desc: '+30% jump lift · +2 Sky Rings', zhDesc: '跳跃+30% · 额外+2空中金票', speedMult: 1.0, fareMult: 1.0, jumpMult: 1.30, extraRings: 2, noDropBonus: 0, noDropScore: 0, color: _C2, minStage: 5, mutator: true },
];

export function getAvailableContracts(level) {
  const base = RUN_CONTRACTS.slice(0, 3);
  if (!level) return base;
  const idx = level.index || 1;
  if (level.isDaily || level.isEndless || idx >= 5) {
    base.push(idx % 2 === 1 ? RUN_CONTRACTS[3] : RUN_CONTRACTS[4]);
  }
  return base;
}

export function pickRunTitle(world) {
  if (!world) return null;
  const passed = world.rankOf(world.finalScore).idx >= 1;
  const fallenKing = (world.people || []).some((p) => p.fallen && p.typeId === _B12);
  let l3Cnt = 0;
  for (const p of (world.people || [])) {
    if (!p.fallen && typeof world.getPassengerStackTier === 'function' && world.getPassengerStackTier(p) >= 3) l3Cnt++;
  }
  if (world.bountyCompleted && world.flawless) return { en: 'EXPRESS LEGEND', zh: '特快传奇车长', color: _C0 };
  if ((world.wokFlipCount || 0) >= 1) return { en: 'MASTER WOK CHEF', zh: '极限颠勺大师', color: _C6 };
  if ((world.bellyBounceCount || 0) >= 1) return { en: 'HUMAN CANNONBALL', zh: '人体弹射王', color: '#FB923C' };
  if ((world.hitchhikersPicked || 0) >= 1) return { en: 'ROADSIDE PICKUP', zh: '顺风顺手王', color: _C1 };
  if ((world.coilJumpCount || 0) >= 1) return { en: 'SPRING ACROBAT', zh: '蓄力飞人', color: '#22D3EE' };
  if ((world.skyRings?.length || 0) > 0 && (world.skyRingsCollected || 0) >= world.skyRings.length) return { en: 'SKY PIRATE', zh: '空中捞金王', color: _C0 };
  if (fallenKing && passed) return { en: 'SORRY, YOUR MAJESTY!', zh: '陛下走好!', color: _C4 };
  if (l3Cnt >= 2 && world.flawless) return { en: 'SKYLINE ARCHITECT', zh: '摩天楼总工', color: _C5 };
  if ((world.basketCatchCount || 0) + (world.doorRescueCount || 0) >= 2) return { en: 'MIRACLE RESCUE', zh: '极限救人王', color: _C2 };
  if (world.flawless) return { en: 'ZERO-DROP ACE', zh: '零损王牌', color: '#4ADE80' };
  return passed ? { en: 'OVERLOAD EXPRESS', zh: '超载达人', color: _C1 } : null;
}

export const SKILL_FAIL_LINES = {
  thin_wind: ['BLOWN OFF!', 'HOLD DUCK!'],
  thin_fall: ['FELL OFF!', 'WHOA!'],
  fat_fall: ['HEAVY FALL!', 'BONK!'],
  acrobat_door: ['DOOR FULL!', 'SLIPPED!'],
  acrobat_bonk: ['LOW BRIDGE!', 'BONK!'],
  tall_bonk: ['TOO TALL!', 'DUCK!'],
  tall_snap: ['LOST GRIP!', 'SNAP!'],
  auntie_full: ['PANS FULL!', 'OVERLOAD!'],
  auntie_fall: ['SPILLED!', 'WHOA!'],
  vip_fail: ['KING FELL!', 'GUARD KING!'],
  stamina_empty: ['NO STAMINA!', 'TIRED!'],
};

export const WORLDS = [
  { id: 1, name: 'W1: SUNNY', full: 'WORLD 1 · SUNNY MAINLINE', color: _C2, range: [0, 6] },
  { id: 2, name: 'W2: MOUNTAIN', full: 'WORLD 2 · IRON MOUNTAINS', color: _C6, range: [6, 12] },
  { id: 3, name: 'W3: CYBER', full: 'WORLD 3 · CYBER SKYLINE', color: _C5, range: [12, 18] },
];

// 3 Worlds × 6 Handcrafted Stations = 18 Stations with Biome & Mechanical Escalation
const ALL_TYPES = [_B7, _B11, _B8, _B10, _B9, _B12];
const mkLv = (lv) => ({
  icyRoof: false, newType: null, showCrouch: true, showJump: true, showUndo: true, bursts: [1], showReinforce: true,
  unlockedTypes: ALL_TYPES, winds: [], slopes: [],
  name: String(lv.index).padStart(2, '0'),
  world: lv.world || (lv.index > 12 ? 3 : lv.index > 6 ? 2 : 1),
  ...lv,
  tunnels: (lv.tunnels || []).map((t) => ({ label: t.walkableDeck ? '▲ SKYWALK' : '▼ LOW BRIDGE', ...t })),
  ramps: (lv.ramps || []).map((r) => ({ label: '▲ BOOST RAMP', ...r })),
  midStops: (lv.midStops || []).map((m) => ({ label: 'WAYSTATION', ...m })),
  terminalBrake: lv.terminalBrake ? { label: '⚠ BRAKE', ...lv.terminalBrake } : lv.terminalBrake,
});

export const SKY_RING_REWARD = 3;
export const RUN_BOUNTY_REWARD = 25;

export function getStageBounty(level) {
  const idx = (level && level.index) || 1;
  const hasSkywalkOrRamp = Boolean((level?.tunnels || []).some((t) => t.walkableDeck) || (level?.ramps || []).length);
  if (level && level.isDaily) {
    return { id: 'sky_rings', target: 3, reward: RUN_BOUNTY_REWARD, en: 'Collect 3+ Sky Rings', zh: '收集 3+ 个空中金票环' };
  }
  if (idx === 1) return { id: 'stack_l2', target: 2, reward: RUN_BOUNTY_REWARD, en: 'Finish w/ 2+ L2/L3 Stack', zh: '携 2+ 名高层叠人过终点' };
  if (idx === 2) return { id: 'close_calls', target: 2, reward: RUN_BOUNTY_REWARD, en: '2+ Close-Call Ducks', zh: '完成 2 次低桥擦边缩头' };
  if (idx === 3 || (hasSkywalkOrRamp && idx % 3 === 0)) {
    const tgt = idx <= 4 ? 2 : 3;
    return { id: 'sky_rings', target: tgt, reward: RUN_BOUNTY_REWARD, en: `Collect ${tgt}+ Sky Rings`, zh: `收集 ${tgt}+ 个空中金票环` };
  }
  if (idx % 3 === 1) {
    return { id: 'vip_crew', target: 2, reward: RUN_BOUNTY_REWARD, en: 'Deliver 2+ VIP-Zone Crew', zh: '运送 2+ 名VIP热区乘客' };
  }
  return { id: 'combo_3', target: 3, reward: RUN_BOUNTY_REWARD, en: 'Reach 3× Action Combo', zh: '达成 3× 局内操作连击' };
}

export const LEVELS = [
  {
    id: 's1', index: 1, title: 'SUNNY MEADOW', biome: 'sun', maxWeight: 10, hazards: [_H2],
    distance: 2650, maxSpeed: 355, accel: 185, brakeDist: 480, bumpAmp: 18,
    pool: { thin: 14 }, unlockedTypes: [_B7], showJump: false, showReinforce: false,
    slopes: [{ x: 700, len: 520, grade: -0.11, label: '↘ COASTER' }, { x: 1480, len: 480, grade: 0.10, label: '↗ HILL' }],
    terminalBrake: { dist: 440, decel: 300, noseDive: 0.11 }, targets: [5, 7, 10, 12],
  },
  {
    id: 's2', index: 2, title: 'STEEL VIADUCT', biome: _B0, maxWeight: 14, hazards: [_H0, _H2],
    distance: 4350, maxSpeed: 390, accel: 195, brakeDist: 520, bumpAmp: 28,
    pool: { thin: 6, fat: 3 }, unlockedTypes: [_B7, _B11], newType: _B11, showJump: false, showReinforce: false,
    tunnels: [{ x: 1180, len: 250, clearY: -244 }, { x: 2220, len: 250, clearY: -244 }, { x: 3260, len: 260, clearY: -244 }],
    terminalBrake: { dist: 450, decel: 345, noseDive: 0.14 }, targets: [7, 11, 14, 18],
  },
  {
    id: 's3', index: 3, title: 'SKYWALK CITY', biome: 'city', maxWeight: 15, hazards: [_H1, _H2],
    distance: 4450, maxSpeed: 410, accel: 215, brakeDist: 520, bumpAmp: 32,
    pool: { thin: 6, fat: 2, acrobat: 5 }, unlockedTypes: [_B7, _B11, _B8], newType: _B8, showReinforce: false,
    tunnels: [{ x: 2050, len: 310, clearY: -220, walkableDeck: true }, { x: 3420, len: 310, clearY: -220, walkableDeck: true }],
    slopes: [{ x: 850, len: 600, grade: -0.14, label: '↘ BOOST SLOPE' }],
    ramps: [{ x: 2820, amp: 20 }],
    terminalBrake: { dist: 460, decel: 365, noseDive: 0.15 }, targets: [9, 13, 17, 22],
  },
  {
    id: 's4', index: 4, title: 'RED CANYON', biome: _B1, canyonUpdraft: true, maxWeight: 17,
    hazards: ['gap', _H0, _H4, _H1], distance: 5600, maxSpeed: 420, accel: 215, brakeDist: 560, bumpAmp: 42,
    pool: { thin: 6, fat: 2, acrobat: 4, tall: 3 }, unlockedTypes: [_B7, _B11, _B8, _B10], newType: _B10,
    roofGap: { minX: -46, maxX: 46, label: 'ROOF GAP' },
    tunnels: [{ x: 1650, len: 280, clearY: -240 }, { x: 4450, len: 300, clearY: -220, walkableDeck: true }],
    midStops: [{ x: 2800, len: 360, boarding: true, resupplyBudget: 4 }],
    ramps: [{ x: 3650, amp: 24 }],
    terminalBrake: { dist: 480, decel: 385, noseDive: 0.16 }, targets: [10, 15, 20, 25],
  },
  {
    id: 's5', index: 5, title: 'SNOWY GALE', biome: _B5, icyRoof: true, maxWeight: 19, hazards: [_B5, _H0, _H3, _H2],
    distance: 5450, maxSpeed: 435, accel: 230, brakeDist: 550, bumpAmp: 44,
    pool: { thin: 6, fat: 2, acrobat: 4, tall: 3, auntie: 3 }, unlockedTypes: [_B7, _B11, _B8, _B10, _B9], newType: _B9,
    tunnels: [{ x: 1750, len: 290, clearY: -234 }, { x: 4280, len: 280, clearY: -234 }],
    winds: [{ x: 2650, len: 1200, force: 195, label: '💨 HEADWIND · DUCK!' }],
    slopes: [{ x: 820, len: 640, grade: 0.16, label: '↗ UPHILL' }],
    terminalBrake: { dist: 500, decel: 410, noseDive: 0.17 }, targets: [12, 17, 23, 28],
  },
  {
    id: 's6', index: 6, title: 'ROYAL SUNSET', biome: _B2, royalBonus: true, maxWeight: 20,
    hazards: [_H4, _H0, _H3, _H1, _H2], distance: 6400, maxSpeed: 450, accel: 240, brakeDist: 580, bumpAmp: 48,
    pool: { thin: 6, fat: 2, acrobat: 4, tall: 3, auntie: 2, vip: 3 }, newType: _B12,
    tunnels: [{ x: 1950, len: 300, clearY: -234 }, { x: 4750, len: 320, clearY: -218, walkableDeck: true }],
    winds: [{ x: 2850, len: 1100, force: 210, label: '💨 HEADWIND · DUCK!' }],
    midStops: [{ x: 3250, len: 360, boarding: true, resupplyBudget: 5 }],
    ramps: [{ x: 1180, amp: 24 }],
    terminalBrake: { dist: 540, decel: 455, noseDive: 0.19 }, targets: [14, 21, 28, 36],
  },
  {
    id: 's7', index: 7, title: 'MINE TUNNEL', hazardText: 'Double Low Bridges · Rhythm Duck!', biome: _B0, maxWeight: 21,
    hazards: [_H0, _H2], distance: 5400, maxSpeed: 455, accel: 245, brakeDist: 560, bumpAmp: 46,
    pool: { thin: 7, fat: 3, acrobat: 5, tall: 4, auntie: 3, vip: 3 },
    tunnels: [{ x: 1650, len: 290, clearY: -234 }, { x: 3350, len: 300, clearY: -226 }],
    slopes: [{ x: 850, len: 620, grade: 0.14, label: '↗ UPHILL' }],
    terminalBrake: { dist: 520, decel: 460, noseDive: 0.19 }, targets: [18, 24, 31, 38],
  },
  {
    id: 's8', index: 8, title: 'STORM VIADUCT', hazardText: 'Thunder Gale + Skywalk Jump!', biome: _B4, maxWeight: 22,
    hazards: [_H3, _H1, _H2], distance: 5800, maxSpeed: 462, accel: 248, brakeDist: 560, bumpAmp: 50,
    pool: { thin: 7, fat: 3, acrobat: 5, tall: 4, auntie: 3, vip: 3 },
    tunnels: [{ x: 4050, len: 330, clearY: -218, walkableDeck: true }],
    winds: [{ x: 1550, len: 1450, force: 225, label: '💨 STORM GALE · DUCK!' }],
    midStops: [{ x: 3150, len: 350, boarding: true, resupplyBudget: 5 }],
    ramps: [{ x: 3450, amp: 24 }],
    terminalBrake: { dist: 520, decel: 465, noseDive: 0.19 }, targets: [20, 26, 34, 42],
  },
  {
    id: 's9', index: 9, title: 'LAVA GORGE', hazardText: 'Volcanic Updraft +15% · Roof Gap!', biome: _B6, canyonUpdraft: true, maxWeight: 23,
    hazards: ['gap', _H4, _H1, _H0], distance: 6100, maxSpeed: 468, accel: 252, brakeDist: 580, bumpAmp: 52,
    pool: { thin: 8, fat: 3, acrobat: 5, tall: 4, auntie: 3, vip: 3 },
    roofGap: { minX: -48, maxX: 48, label: 'ROOF GAP' },
    tunnels: [{ x: 1900, len: 290, clearY: -230 }, { x: 4200, len: 330, clearY: -216, walkableDeck: true }],
    ramps: [{ x: 1180, amp: 26 }, { x: 3150, amp: 26 }],
    terminalBrake: { dist: 540, decel: 470, noseDive: 0.20 }, targets: [22, 29, 37, 45],
  },
  {
    id: 's10', index: 10, title: 'ALPINE PASS', hazardText: 'Icy Roof (-22%) · Red Light Stop!', biome: _B5, icyRoof: true, maxWeight: 24,
    hazards: [_B5, 'midStop', _H3, _H2], distance: 6300, maxSpeed: 472, accel: 255, brakeDist: 580, bumpAmp: 50,
    pool: { thin: 8, fat: 3, acrobat: 5, tall: 4, auntie: 3, vip: 3 },
    tunnels: [{ x: 1750, len: 290, clearY: -232 }],
    winds: [{ x: 4100, len: 1200, force: 220, label: '💨 BLIZZARD · DUCK!' }],
    midStops: [{ x: 3000, len: 350, boarding: true, resupplyBudget: 5 }],
    slopes: [{ x: 820, len: 700, grade: 0.17, label: '↗ STEEP CLIMB' }],
    terminalBrake: { dist: 540, decel: 475, noseDive: 0.20 }, targets: [23, 30, 38, 47],
  },
  {
    id: 's11', index: 11, title: 'SWITCHBACK RIDGE', hazardText: '3 Alternating Bridges · Updraft!', biome: _B1, canyonUpdraft: true, maxWeight: 25,
    hazards: [_H0, _H1, _H2], distance: 6600, maxSpeed: 480, accel: 260, brakeDist: 580, bumpAmp: 54,
    pool: { thin: 8, fat: 3, acrobat: 5, tall: 4, auntie: 3, vip: 4 },
    tunnels: [{ x: 1550, len: 280, clearY: -232 }, { x: 3250, len: 320, clearY: -216, walkableDeck: true }, { x: 4900, len: 280, clearY: -228 }],
    slopes: [{ x: 2200, len: 640, grade: -0.15, label: '↘ BOOST SLOPE' }],
    terminalBrake: { dist: 540, decel: 485, noseDive: 0.20 }, targets: [23, 30, 38, 46],
  },
  {
    id: 's12', index: 12, title: 'VOLCANO SUMMIT', hazardText: 'Lava Updraft + Gale + Twin Ramps!', biome: _B6, canyonUpdraft: true, maxWeight: 26,
    hazards: [_H4, _H0, _H3, _H1, _H2], distance: 6900, maxSpeed: 488, accel: 265, brakeDist: 600, bumpAmp: 58,
    pool: { thin: 8, fat: 4, acrobat: 6, tall: 4, auntie: 3, vip: 4 },
    tunnels: [{ x: 1750, len: 290, clearY: -228 }, { x: 4800, len: 340, clearY: -214, walkableDeck: true }],
    winds: [{ x: 2850, len: 1300, force: 240, label: '💨 ASH GALE · DUCK!' }],
    midStops: [{ x: 3550, len: 350, boarding: true, resupplyBudget: 6 }],
    ramps: [{ x: 1080, amp: 27 }, { x: 4300, amp: 26 }],
    terminalBrake: { dist: 560, decel: 495, noseDive: 0.21 }, targets: [25, 33, 41, 50],
  },
  {
    id: 's13', index: 13, title: 'NEON SKYWAY', hazardText: 'High-Speed Twin Skywalks!', biome: _B3, maxWeight: 26,
    hazards: [_H1, _H4, _H2], distance: 6600, maxSpeed: 495, accel: 270, brakeDist: 580, bumpAmp: 48,
    pool: { thin: 9, fat: 4, acrobat: 6, tall: 4, auntie: 3, vip: 4 },
    tunnels: [{ x: 2000, len: 330, clearY: -216, walkableDeck: true }, { x: 4400, len: 350, clearY: -214, walkableDeck: true }],
    slopes: [{ x: 920, len: 680, grade: -0.16, label: '↘ HYPER BOOST' }],
    ramps: [{ x: 3250, amp: 26 }],
    terminalBrake: { dist: 560, decel: 495, noseDive: 0.20 }, targets: [26, 34, 43, 52],
  },
  {
    id: 's14', index: 14, title: 'LOW-G DOME', hazardText: 'LOW GRAVITY · Giant Floaty Jumps!', biome: _B3, lowGravity: true, maxWeight: 27,
    hazards: ['lowG', _H0, _H1, _H2], distance: 6800, maxSpeed: 498, accel: 272, brakeDist: 580, bumpAmp: 46,
    pool: { thin: 9, fat: 4, acrobat: 6, tall: 5, auntie: 4, vip: 4 },
    tunnels: [{ x: 1850, len: 300, clearY: -230 }, { x: 4150, len: 350, clearY: -214, walkableDeck: true }],
    ramps: [{ x: 2950, amp: 25, label: '▲ LOW-G RAMP' }, { x: 5300, amp: 26, label: '▲ LOW-G RAMP' }],
    terminalBrake: { dist: 560, decel: 500, noseDive: 0.20 }, targets: [27, 36, 45, 54],
  },
  {
    id: 's15', index: 15, title: 'MAGNETIC STORM', hazardText: 'Icy Deck + Gale Wind + Red Stop!', biome: _B4, icyRoof: true, maxWeight: 28,
    hazards: [_B5, _H3, 'midStop', _H0], distance: 7000, maxSpeed: 504, accel: 276, brakeDist: 600, bumpAmp: 56,
    pool: { thin: 9, fat: 4, acrobat: 6, tall: 5, auntie: 4, vip: 4 },
    tunnels: [{ x: 2550, len: 290, clearY: -228 }, { x: 4950, len: 300, clearY: -226 }],
    slopes: [{ x: 850, len: 620, grade: -0.14, label: '↘ STORM BOOST' }],
    winds: [{ x: 1550, len: 1450, force: 250, label: '💨 MAG-GALE · DUCK!' }],
    midStops: [{ x: 3650, len: 360, boarding: true, resupplyBudget: 6 }],
    terminalBrake: { dist: 580, decel: 510, noseDive: 0.21 }, targets: [28, 37, 46, 55],
  },
  {
    id: 's16', index: 16, title: 'OVERPASS MAZE', hazardText: 'Low-G + Triple Overpass Gauntlet!', biome: _B3, lowGravity: true, maxWeight: 29,
    hazards: ['lowG', _H0, _H1, _H2], distance: 7200, maxSpeed: 510, accel: 280, brakeDist: 600, bumpAmp: 54,
    pool: { thin: 9, fat: 4, acrobat: 6, tall: 5, auntie: 4, vip: 5 },
    tunnels: [{ x: 1650, len: 290, clearY: -226 }, { x: 3450, len: 350, clearY: -214, walkableDeck: true }, { x: 5300, len: 290, clearY: -224 }],
    ramps: [{ x: 2550, amp: 24, label: '▲ LOW-G RAMP' }],
    terminalBrake: { dist: 580, decel: 515, noseDive: 0.21 }, targets: [30, 39, 49, 58],
  },
  {
    id: 's17', index: 17, title: 'HYPER LOOP', hazardText: 'Supersonic + Roof Gap + Low-G!', biome: _B3, lowGravity: true, maxWeight: 30,
    hazards: ['lowG', 'gap', _H4, _H3, _H1], distance: 7500, maxSpeed: 520, accel: 288, brakeDist: 620, bumpAmp: 58,
    pool: { thin: 10, fat: 4, acrobat: 6, tall: 5, auntie: 4, vip: 5 },
    roofGap: { minX: -52, maxX: 52, label: 'ROOF GAP' },
    tunnels: [{ x: 1950, len: 300, clearY: -224 }, { x: 5100, len: 360, clearY: -212, walkableDeck: true }],
    winds: [{ x: 3200, len: 1300, force: 255, label: '💨 JETSTREAM · DUCK!' }],
    ramps: [{ x: 1200, amp: 28, label: '▲ HYPER RAMP' }, { x: 4500, amp: 28, label: '▲ HYPER RAMP' }],
    terminalBrake: { dist: 600, decel: 525, noseDive: 0.22 }, targets: [31, 41, 51, 61],
  },
  {
    id: 's18', index: 18, title: 'STARLIGHT FINALE', hazardText: 'FINAL BOSS · Low-G + Royal King +1!', biome: _B2, lowGravity: true, royalBonus: true, maxWeight: 32,
    hazards: ['lowG', _H4, _H0, _H3, _H1, _H2], distance: 7800, maxSpeed: 528, accel: 292, brakeDist: 640, bumpAmp: 60,
    pool: { thin: 10, fat: 5, acrobat: 7, tall: 5, auntie: 4, vip: 6 },
    tunnels: [{ x: 2050, len: 310, clearY: -224 }, { x: 4850, len: 360, clearY: -212, walkableDeck: true }, { x: 7100, len: 310, clearY: -222 }],
    winds: [{ x: 3100, len: 1400, force: 260, label: '💨 SOLAR GALE · DUCK!' }],
    midStops: [{ x: 4500, len: 380, boarding: true, resupplyBudget: 6 }],
    slopes: [{ x: 1000, len: 700, grade: -0.15, label: '↘ BOOST SLOPE' }],
    ramps: [{ x: 6150, amp: 28, label: '▲ FINAL RAMP' }],
    terminalBrake: { dist: 640, decel: 540, noseDive: 0.22 }, targets: [34, 44, 55, 66],
  },
].map(mkLv);

// 5-Tier Train Evolution Ladder + Per-Class Car Stretch (Lv.0 Standard -> Lv.1 Long +36px -> Lv.2 XL +72px)
export const TRAIN_TIERS = [
  {
    tier: 0,
    id: 'wood',
    name: 'WOOD CART',
    desc: 'Hand-carved oak timber cart',
    powerId: 'nimble', powerEn: 'NIMBLE +8% JUMP', powerZh: '轻盈起跳+8%',
    deckSlots: 4,
    halfW: 160,
    stretchCosts: [35, 70],
    noseW: 34,
    tailW: 26,
    weightBonus: 0,
    coinBonus: 0,
    seatBonus: 0,
    speedMult: 0.94,
    accelMult: 0.96,
    bumpMult: 1.0,
    windMult: 1.0,
    cost: 0,
    bodyTop: '#D97706', bodyBot: '#92400E',
    stripe: '#78350F', roof: '#B45309',
    door: '#78350F', nose: '#B45309', accent: '#FEF3C7',
  },
  {
    tier: 1,
    id: 'steam',
    name: 'IRON STEAM',
    desc: 'Riveted cast-iron boiler locomotive',
    powerId: 'steamBrace', powerEn: 'STEAM GRIP SURGE', powerZh: '稳姿鸣笛·抓力爆发',
    deckSlots: 5,
    halfW: 188,
    stretchCosts: [65, 120],
    noseW: 62,
    tailW: 36,
    weightBonus: 2,
    coinBonus: 2,
    seatBonus: 2,
    speedMult: 1.0,
    accelMult: 1.04,
    bumpMult: 0.92,
    windMult: 0.94,
    cost: 120,
    bodyTop: '#15803D', bodyBot: '#14532D',
    stripe: _C0, roof: '#334155',
    door: '#166534', nose: '#1E293B', accent: _C3,
  },
  {
    tier: 2,
    id: 'metro',
    name: 'METRO EXPRESS',
    desc: 'Twin-door urban commuter subway',
    powerId: 'autoDoor', powerEn: 'AUTO-CATCH 1 FALL', powerZh: '自动宽门·兜底1人',
    deckSlots: 6,
    halfW: 218,
    stretchCosts: [95, 165],
    noseW: 52,
    tailW: 38,
    weightBonus: 4,
    coinBonus: 4,
    seatBonus: 4,
    speedMult: 1.03,
    accelMult: 1.12,
    bumpMult: 0.87,
    windMult: 0.90,
    cost: 220,
    bodyTop: '#DC2626', bodyBot: '#991B1B',
    stripe: _C0, roof: '#64748B',
    door: '#CBD5E1', nose: '#B91C1C', accent: _C3,
  },
  {
    tier: 3,
    id: 'bullet',
    name: 'BULLET TITAN',
    desc: 'Aerospace titanium Shinkansen',
    powerId: 'aeroShield', powerEn: '-50% FRONT WIND', powerZh: '破风罩·前区减风50%',
    deckSlots: 6,
    halfW: 244,
    stretchCosts: [140, 230],
    noseW: 78,
    tailW: 44,
    weightBonus: 6,
    coinBonus: 6,
    seatBonus: 6,
    speedMult: 1.06,
    accelMult: 1.17,
    bumpMult: 0.80,
    windMult: 0.84,
    cost: 380,
    bodyTop: '#F8FAFC', bodyBot: '#CBD5E1',
    stripe: '#0284C7', roof: '#1E293B',
    door: '#0369A1', nose: _C1, accent: '#E0F2FE',
  },
  {
    tier: 4,
    id: 'maglev',
    name: 'HYPER MAGLEV',
    desc: 'Carbon-gold plasma hover cruiser',
    powerId: 'magField', powerEn: 'L2/L3 ANTI-GRAV', powerZh: '磁浮稳态·高层防晃',
    deckSlots: 6,
    halfW: 268,
    stretchCosts: [200, 320],
    noseW: 84,
    tailW: 48,
    weightBonus: 8,
    coinBonus: 8,
    seatBonus: 8,
    speedMult: 1.10,
    accelMult: 1.24,
    bumpMult: 0.72,
    windMult: 0.76,
    cost: 620,
    bodyTop: '#1E1B4B', bodyBot: '#0F172A',
    stripe: _C4, roof: '#312E81',
    door: '#4C1D95', nose: '#22D3EE', accent: _C0,
  },
].map((t) => ({ stretchHalfW: 18, stretchWeight: 1, stretchSeats: 1, ...t }));

// Train Upgrades: Visually upgrade the train + expand budget & handling!
export const UPGRADES = [
  {
    id: 'springs',
    name: 'BUDGET SPRINGS',
    icon: 'weight',
    maxLv: 5,
    costs: [35, 75, 130, 210, 320],
    perLvText: '+1 Start Budget & -5% Bumps',
  },
  {
    id: 'gripPaint',
    name: 'ROOF GRIP',
    icon: 'shield',
    maxLv: 5,
    costs: [35, 80, 140, 220, 340],
    perLvText: '+4% Anti-Slip Grip',
  },
  {
    id: 'staminaCup',
    name: 'DUCK STAMINA',
    icon: 'rocket',
    maxLv: 5,
    costs: [35, 80, 140, 220, 340],
    perLvText: '+8% Duck Duration',
  },
];

export const TRAIN_SKINS = [
  {
    id: 'classic',
    name: 'CLASSIC EXPRESS',
    desc: 'Signature red & gold commuter paint',
    unlockTotal: 0,
    ticketCost: 0,
    bodyTop: '#EF4444', bodyBot: '#B91C1C',
    stripe: _C0, roof: '#475569',
    door: '#991B1B', nose: '#DC2626', accent: _C3,
  },
  {
    id: 'mint',
    name: 'MINT METRO',
    desc: 'Fresh emerald commuter trim',
    unlockTotal: 50,
    ticketCost: 100,
    bodyTop: '#10B981', bodyBot: '#047857',
    stripe: _C3, roof: '#334155',
    door: '#065F46', nose: '#059669', accent: '#ECFDF5',
  },
  {
    id: 'sky',
    name: 'SKY BULLET',
    desc: 'Aero sky-blue high-speed livery',
    unlockTotal: 140,
    ticketCost: 180,
    bodyTop: _C1, bodyBot: '#0284C7',
    stripe: '#FFFFFF', roof: '#1E293B',
    door: '#0369A1', nose: '#0EA5E9', accent: '#E0F2FE',
  },
  {
    id: 'gold',
    name: 'ROYAL GOLD',
    desc: 'Imperial gilded executive express',
    unlockTotal: 280,
    ticketCost: 300,
    bodyTop: _C4, bodyBot: '#B45309',
    stripe: '#FEF9C3', roof: '#78350F',
    door: '#92400E', nose: '#D97706', accent: '#FFFFFF',
  },
  {
    id: 'cyber',
    name: 'NEON CYBER',
    desc: 'Electric indigo & cyan night runner',
    unlockTotal: 500,
    ticketCost: 420,
    bodyTop: '#6366F1', bodyBot: '#312E81',
    stripe: '#22D3EE', roof: '#0F172A',
    door: '#4C1D95', nose: '#4F46E5', accent: '#F472B6',
  },
];

export const ENDLESS_PERKS = [
  { id: 'glue502', name: 'SUPER GRIP', badge: '+30% GRIP', desc: 'All crew resist sliding & brakes', color: _C1, stackable: true },
  { id: 'megaBasket', name: 'MEGA PANS', badge: '+40% CATCH', desc: 'Chef pans catch wider & hold more', color: _C0, stackable: true },
  { id: 'ironFat', name: 'IRON SUMO', badge: 'MAX ANCHOR', desc: 'Sumo becomes immovable in wind', color: _C6, stackable: true },
  { id: 'energyDrink', name: 'INFINITE DUCK', badge: '∞ STAMINA', desc: 'Hold DUCK forever with zero drain', color: _C2, stackable: false },
  { id: 'doorRush', name: 'DOOR RUSH', badge: '+5 GECKOS', desc: 'Adds 5 extra Geckos to your roster', color: '#4ADE80', stackable: false },
  { id: 'calmWind', name: 'CALM SKIES', badge: 'NO WIND', desc: 'Removes all headwind gusts this run', color: '#60A5FA', stackable: false },
  { id: 'steelTall', name: 'TITAN BRIDGE', badge: '2× SPAN', desc: 'Stretchy bridges twice as strong', color: _C5, stackable: true },
  { id: 'vipDrop', name: 'ROYAL DROP', badge: '+2 KINGS', desc: 'Adds 2 extra 3× Score Kings to roster', color: _C4, stackable: false },
];

export function buildEndlessLevel(wave = 1) {
  const w = _mx(1, wave);
  const biomes = ['sun', _B0, 'city', _B1, _B5, _B2];
  const biome = biomes[(w - 1) % biomes.length];
  const dist = _mn(8200, 4600 + (w - 1) * 480);
  const tunnels = [];
  const isBoss = w % 3 === 0;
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
  const winds = w >= 2
    ? [{ x: _rd(dist * (w % 2 === 0 ? 0.38 : 0.52)), len: 1050, force: _mn(250, 175 + w * 13), label: '💨 HEADWIND · DUCK!' }]
    : [];
  const slopes = w >= 2
    ? [{ x: _rd(dist * 0.18), len: 660, grade: w % 2 === 0 ? 0.15 : -0.15, label: w % 2 === 0 ? '↗ UPHILL' : '↘ BOOST SLOPE' }]
    : [];
  const ramps = w >= 2
    ? [{ x: _rd(dist * 0.78), amp: _mn(28, 22 + w), label: isBoss ? '▲ BOSS RAMP' : '▲ BOOST RAMP' }]
    : [];

  return {
    id: `endless_${w}`,
    index: w,
    isEndless: true,
    isBossWave: isBoss,
    wave: w,
    name: isBoss ? `★ BOSS ∞${w}` : `∞${w}`,
    biome,
    icyRoof: biome === _B5,
    lowGravity: biome === _B3 || (isBoss && w >= 6),
    royalBonus: biome === _B2 || isBoss,
    maxWeight: _mn(36, 16 + w * 2),
    hazards: [_H0, _H1, _H3, _H2],
    distance: dist,
    maxSpeed: _mn(505, 400 + (w - 1) * 14),
    accel: _mn(275, 210 + (w - 1) * 9),
    brakeDist: 560,
    bumpAmp: _mn(62, 34 + (w - 1) * 4),
    pool: { thin: 9, fat: 4, acrobat: 5, tall: 4, auntie: 3, vip: 4 },
    unlockedTypes: [_B7, _B11, _B8, _B10, _B9, _B12],
    newType: null,
    showCrouch: true,
    showJump: true,
    showUndo: true,
    bursts: [1],
    showReinforce: true,
    tunnels,
    winds,
    midStops: [],
    slopes,
    ramps,
    terminalBrake: { dist: 500, decel: _mn(500, 360 + w * 20), noseDive: _mn(0.22, 0.14 + w * 0.01), label: '!' },
    targets: [8 + w * 3, 13 + w * 4, 18 + w * 5, 24 + w * 6],
  };
}

export function todayDateKey(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

/** Deterministic Daily Express Challenge (same seed, biome & featured 4-crew deck globally each UTC day!) */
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
  const biomes = [_B1, _B5, _B2, _B6, _B4, _B3];
  const biome = biomes[_fl(rng() * biomes.length)];
  const lowGravity = biome === _B3 || rng() < 0.25;
  const icyRoof = biome === _B5;
  const canyonUpdraft = biome === _B1 || biome === _B6;
  const royalBonus = biome === _B2;

  // Pick 4 featured crew roles (always includes Sprinter + 3 shuffled specials!)
  const specials = [_B11, _B8, _B10, _B9, _B12];
  for (let i = specials.length - 1; i > 0; i--) {
    const j = _fl(rng() * (i + 1));
    [specials[i], specials[j]] = [specials[j], specials[i]];
  }
  const unlockedTypes = [_B7, ...specials.slice(0, 3)];
  const dist = 5600;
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
  return {
    id: `daily_${dateKey}`,
    index: 0,
    isDaily: true,
    dailyKey: dateKey,
    name: `DAILY ${dateKey.slice(4, 6)}/${dateKey.slice(6, 8)}`,
    title: 'DAILY EXPRESS',
    biome,
    icyRoof,
    canyonUpdraft,
    royalBonus,
    lowGravity,
    maxWeight: 22,
    hazards: [_H0, _H1, _H3, _H2],
    distance: dist,
    maxSpeed: 455,
    accel: 245,
    brakeDist: 560,
    bumpAmp: 46,
    pool: { thin: 7, fat: 3, acrobat: 4, tall: 4, auntie: 3, vip: 3 },
    unlockedTypes,
    newType: null,
    showCrouch: true,
    showJump: true,
    showUndo: true,
    bursts: [1],
    showReinforce: true,
    tunnels: dailyTunnels,
    winds: rng() < 0.7 ? [{ x: _rd(2200 + rng() * 700), len: 1100, force: 210, label: '💨 DAILY GALE · DUCK!' }] : [],
    midStops: [],
    slopes: [{ x: _rd(700 + rng() * 300), len: 580, grade: rng() < 0.5 ? -0.14 : 0.14, label: '↘ DAILY SLOPE' }],
    ramps: [{ x: _rd(1050 + rng() * 1400), amp: 24, label: '▲ BOOST RAMP' }],
    terminalBrake: { dist: 520, decel: 440, noseDive: 0.18, label: '⚠ BRAKE' },
    targets: [14, 20, 27, 34],
  };
}
