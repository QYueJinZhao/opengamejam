const _L0='#0284C7',_L1='#B45309',_L2='#D97706',_L3='#92400E',_L4='#1E293B',_L5='#334155',_L6='#64748B',_L7='#CBD5E1',_L8='#F8FAFC',_L9='#FEF3C7',_L10='#E0F2FE',_L11='#DCFCE7',_L12='#F1F5F9',_L13='#DC2626',_L14='#7C3AED';
const _C0='#FACC15',_C1='#38BDF8',_C2='#22C55E',_C3='#FEF08A',_C4='#F59E0B',_C5='#A855F7',_C6='#F97316';
const { max: _mx, min: _mn, abs: _ab, sin: _sn, cos: _cs, PI: _PI, round: _rd, floor: _fl, exp: _ex } = Math;
const _B0='viaduct',_B1='canyon',_B2='sunset',_B3='cyber',_B4='storm',_B5='snow',_B6='lava',_B7='thin',_B8='acrobat',_B10='tall',_B11='fat',_B12='vip';
// Poki Edition — Language-Independent Core Config:
// Five commuters, an open roster, layer scoring and chapter paint.

export const RARITY_META = {
  common: {
    id: 'common', label: 'COMMON',
    color: _C1, bg: _L10, bg2: '#BAE6FD', border: _L0, glow: 'rgba(56, 189, 248, 0.35)', weight: 50,
  },
  rare: {
    id: 'rare', label: 'RARE',
    color: _C5, bg: '#F3E8FF', bg2: '#DDD6FE', border: _L14, glow: 'rgba(168, 85, 247, 0.40)', weight: 28,
  },
  epic: {
    id: 'epic', label: 'EPIC',
    color: '#F43F5E', bg: '#FFE4E6', bg2: '#FECDD3', border: '#E11D48', glow: 'rgba(244, 63, 94, 0.45)', weight: 15,
  },
  legendary: {
    id: 'legendary', label: 'LEGENDARY',
    color: _C4, bg: '#FEF9C3', bg2: '#FDE047', border: _L1, glow: 'rgba(250, 204, 21, 0.65)', weight: 7,
  },
};

export const PASSENGER_META = {
  thin: { id: 'thin', name: 'Sprinter', rarity: 'common', cost: 1, weight: 1, score: 1, fare: 2, icon: 'arrowUp', key: '1', swatch: _C1, accent: _L0, scarce: false },
  fat: { id: 'fat', name: 'Sumo', rarity: 'epic', cost: 3, weight: 3, score: 1, fare: 4, icon: 'shield', key: '2', swatch: _C6, accent: '#C2410C', scarce: true },
  acrobat: { id: 'acrobat', name: 'Gecko', rarity: 'common', cost: 1, weight: 1, score: 1, fare: 2, icon: 'hook', key: '3', swatch: _C2, accent: '#15803D', scarce: false },
  tall: { id: 'tall', name: 'Stretchy', rarity: 'rare', cost: 2, weight: 2, score: 1, fare: 3, icon: 'bridge', key: '4', swatch: _C5, accent: '#7E22CE', scarce: false },
  vip: { id: 'vip', name: 'King', rarity: 'legendary', cost: 3, weight: 3, score: 3, fare: 10, icon: 'crown', key: '5', swatch: _C4, accent: _L1, scarce: true },
};

export const DECK_MAX = 5;
export const SHOP_AD_BANK_COINS = 6;
export const ENDLESS_UNLOCK_STATION = 6;

// The station budget pays the printed cost each time a role boards.
function role(id, typeId, station, specialty) {
  const { name, cost, fare, rarity } = PASSENGER_META[typeId];
  return { id, typeId, station, name, short: name.toUpperCase(), cost, fare, rarity, specialty };
}
export const SQUAD_CARD_LIST = [
  role('sprinter_trio', 'thin', 1, ['Spring high · skywalk +6', '高弹起跳，天桥 +6 分']),
  role('sumo_anchor', 'fat', 3, ['Ice grip · anchors a tall crew +8', '免疫冰滑，压舱稳座 +8 分']),
  role('gecko_pair', 'acrobat', 5, ['Door hook · roadside pickup +8', '车门飞钩，捞路边客 +8 分']),
  role('stretchy_pair', 'tall', 7, ['Roof bridge +8 · springboard +40%', '跨断口 +8 分，人形蹦床 +40%']),
  role('king_vip', 'vip', 10, ['Own layer ×1.5 · royal route +6', '自身层数分 ×1.5，皇室关 +6 分']),
];
export const SQUAD_CARDS = Object.fromEntries(SQUAD_CARD_LIST.map(card => [card.id, card]));
export const CORE_ROLE_IDS = SQUAD_CARD_LIST.map(card => card.typeId);
export const STARTER_DECK_IDS = ['sprinter_trio'];
export const STATION_CARD_REWARDS = Object.fromEntries(SQUAD_CARD_LIST.slice(1).map(card => ['s' + (card.station - 1), card.id]));

export function pickRunTitle(world) {
  if (!world) return null;
  const passed = world.rankOf(world.finalScore).idx >= 1;
  const fallenKing = (world.people || []).some((p) => p.fallen && p.typeId === _B12);
  let l3Cnt = 0;
  for (const p of (world.people || [])) {
    if (!p.fallen && typeof world.getPassengerStackTier === 'function' && world.getPassengerStackTier(p) >= 3) l3Cnt++;
  }
  if ((world.bellyBounceCount || 0) >= 1) return { en: 'HUMAN CANNONBALL', zh: '人体弹射王', color: '#FB923C' };
  if ((world.hitchhikersPicked || 0) >= 1) return { en: 'ROADSIDE PICKUP', zh: '顺风顺手王', color: _C1 };
  if ((world.coilJumpCount || 0) >= 1) return { en: 'SPRING ACROBAT', zh: '蓄力飞人', color: '#22D3EE' };
  if ((world.skyRings?.length || 0) > 0 && (world.skyRingsCollected || 0) >= world.skyRings.length) return { en: 'SKY PIRATE', zh: '空中捞金王', color: _C0 };
  if (fallenKing && passed) return { en: 'SORRY, YOUR MAJESTY!', zh: '陛下走好!', color: _C4 };
  if (l3Cnt >= 2 && world.flawless) return { en: 'SKYLINE ARCHITECT', zh: '摩天楼总工', color: _C5 };
  if ((world.doorRescueCount || 0) >= 2) return { en: 'MIRACLE RESCUE', zh: '极限救人王', color: _C2 };
  if (world.flawless) return { en: 'ZERO-DROP ACE', zh: '零损王牌', color: '#4ADE80' };
  return passed ? { en: 'OVERLOAD EXPRESS', zh: '超载达人', color: _C1 } : null;
}

export const SKILL_FAIL_LINES = {
  thin_fall: ['FELL OFF!', 'WHOA!'],
  fat_fall: ['HEAVY FALL!', 'BONK!'],
  acrobat_door: ['DOOR FULL!', 'SLIPPED!'],
  acrobat_bonk: ['LOW BRIDGE!', 'BONK!'],
  tall_bonk: ['TOO TALL!', 'DUCK!'],
  tall_snap: ['LOST GRIP!', 'SNAP!'],
  vip_fail: ['KING FELL!', 'GUARD KING!'],
  stamina_empty: ['NO STAMINA!', 'TIRED!'],
};

export const WORLDS = [
  { id: 1, name: 'RUSH HOUR', full: 'CITY RUSH HOUR', color: _C2, range: [0, 6] },
  { id: 2, name: 'SHORTCUT', full: 'CROSS-COUNTRY SHORTCUT', color: _C6, range: [6, 12] },
  { id: 3, name: 'ORBITAL', full: 'ORBITAL COMMUTE', color: _C5, range: [12, 18] },
];

// 3 Worlds × 6 Handcrafted Stations = 18 Stations with Biome & Mechanical Escalation
const mkLv = (lv) => ({
  icyRoof: false, showCrouch: true, showJump: true, showUndo: true, bursts: [1], showReinforce: false, fixedBudget: true,
  slopes: [],
  name: String(lv.index).padStart(2, '0'),
  world: lv.world || (lv.index > 12 ? 3 : lv.index > 6 ? 2 : 1),
  ...lv,
  unlockedTypes: SQUAD_CARD_LIST.filter(card => card.station <= lv.index).map(card => card.typeId),
  newType: SQUAD_CARD_LIST.find(card => card.station === lv.index)?.typeId || null,
  tunnels: (lv.tunnels || []).map((t) => ({ label: t.walkableDeck ? '▲ SKYWALK' : '▼ LOW BRIDGE', ...t })),
  ramps: (lv.ramps || []).map((r) => ({ label: '▲ BOOST RAMP', ...r })),
  midStops: (lv.midStops || []).map((m) => ({ label: 'WAYSTATION', ...m })),
  terminalBrake: lv.terminalBrake ? { label: '⚠ BRAKE', ...lv.terminalBrake } : lv.terminalBrake,
});

export const CHAPTER_GATES = [{ station: 7, required: 3 }, { station: 13, required: 7 }];
export const SKY_RING_REWARD = 3;
// The four lines follow full-budget route trials: flat, two layers,
// a shorter route-specific formation, and the advised mastery formation.
export const LEVELS = [
  {
    id: 's1', index: 1, title: 'SUNNY MEADOW', biome: 'sun', maxWeight: 10,
    distance: 2650, maxSpeed: 355, accel: 185, brakeDist: 480, bumpAmp: 18, showJump: false,
    mailX: 660, coinStairsX: 790, tunnels: [{ x: 1550, len: 205, clearY: -228 }],
    slopes: [{ x: 1090, len: 400, grade: 0.10 }, { x: 1790, len: 420, grade: -0.10 }],
    terminalBrake: { dist: 440, decel: 300, noseDive: 0.11 }, targets: [5, 40, 75, 144], referenceScore: 155,
    coinPointBudget: 32, sGold: 68, masteryGold: 44,
  },
  {
    id: 's2', index: 2, title: 'SUNSHINE SKYWALK', biome: _B0, maxWeight: 12,
    mailX: 530, coinStairsX: 1550, distance: 4350, maxSpeed: 390, accel: 195, brakeDist: 520, bumpAmp: 26,
    tunnels: [{ x: 1090, len: 245, clearY: -245 }, { x: 2250, len: 230, clearY: -241 }, { x: 3280, len: 360, clearY: -238, walkableDeck: true, jumpAt: 145 }],
    terminalBrake: { dist: 450, decel: 345, noseDive: 0.14 }, targets: [6, 50, 108, 176], referenceScore: 195,
    coinPointBudget: 30, sGold: 72, masteryGold: 46,
  },
  {
    id: 's3', index: 3, title: 'COASTER VIADUCT', biome: 'city', maxWeight: 14,
    distance: 4450, maxSpeed: 410, accel: 215, brakeDist: 520, bumpAmp: 31,
    coinStairsX: 790, slopes: [{ x: 1310, len: 1050, grade: 0.23 }, { x: 2460, len: 1150, grade: -0.25 }],
    terminalBrake: { dist: 520, decel: 445, noseDive: 0.18 }, targets: [8, 42, 103, 188], referenceScore: 210,
    coinRuns: [1140, 3640], coinPointBudget: 61, sGold: 73, masteryGold: 48,
  },
  {
    id: 's4', index: 4, title: 'SNOWY CLIMB', biome: _B5, icyRoof: true, maxWeight: 15,
    distance: 5320, maxSpeed: 420, accel: 215, brakeDist: 560, bumpAmp: 36,
    mailX: 655, coinStairsX: 820, slopes: [{ x: 1500, len: 1140, grade: 0.23 }, { x: 3320, len: 1060, grade: -0.21 }],
    tunnels: [{ x: 2800, len: 290, clearY: -238 }],
    terminalBrake: { dist: 520, decel: 385, noseDive: 0.15 }, targets: [12, 50, 112, 216], referenceScore: 247,
    coinRuns: [1170, 4430], coinPointBudget: 67, sGold: 74, masteryGold: 50,
  },
  {
    id: 's5', index: 5, title: 'RAIL MARKET', biome: 'city', maxWeight: 17,
    distance: 5840, maxSpeed: 435, accel: 230, brakeDist: 550, bumpAmp: 33,
    roadsideStops: [910, 2600, 4890], coinStairsX: 2130,
    tunnels: [{ x: 1570, len: 295, clearY: -245 }, { x: 3380, len: 315, clearY: -223, walkableDeck: true, jumpAt: 170 }, { x: 4430, len: 272, clearY: -240 }],
    terminalBrake: { dist: 500, decel: 410, noseDive: 0.15 }, targets: [12, 35, 138, 240], referenceScore: 294,
    coinRuns: [1120, 2770, 3880], coinPointBudget: 72, sGold: 75, masteryGold: 52,
  },
  {
    id: 's6', index: 6, title: 'RUSH HOUR TERMINUS', biome: _B0, maxWeight: 18,
    distance: 6610, maxSpeed: 450, accel: 240, brakeDist: 580, bumpAmp: 43,
    roadsideStops: [890, 5320], coinStairsX: 1270,
    tunnels: [{ x: 1760, len: 280, clearY: -244 }, { x: 3500, len: 265, clearY: -240 }, { x: 5610, len: 270, clearY: -247 }],
    slopes: [{ x: 2190, len: 1040, grade: 0.21 }, { x: 3890, len: 1010, grade: -0.23 }],
    terminalBrake: { dist: 520, decel: 455, noseDive: 0.15 }, targets: [15, 51, 150, 250], referenceScore: 266,
    coinRuns: [885, 5020, 5270], coinPointBudget: 77, sGold: 76, masteryGold: 54,
  },
  {
    id: 's7', index: 7, title: 'LAVA ROOF GAP', biome: _B6, canyonUpdraft: true, maxWeight: 19,
    distance: 5620, maxSpeed: 455, accel: 245, brakeDist: 560, bumpAmp: 34,
    mailX: 720, coinStairsX: 2220, roofGap: { minX: -59, maxX: 63, label: 'ROOF GAP' },
    tunnels: [{ x: 1530, len: 280, clearY: -240 }],
    slopes: [{ x: 2800, len: 890, grade: -0.18 }], ramps: [{ x: 3860, amp: 20, highCoins: true }],
    terminalBrake: { dist: 520, decel: 400, noseDive: 0.14 }, targets: [14, 65, 163, 255], referenceScore: 277,
    coinRuns: [940, 4270, 4740], coinPointBudget: 79, sGold: 77, masteryGold: 56,
  },
  {
    id: 's8', index: 8, title: 'DEEP MINE', biome: _B1, maxWeight: 20,
    distance: 5800, maxSpeed: 462, accel: 248, brakeDist: 560, bumpAmp: 42,
    roadsideStops: [910, 4470], mailX: 706, coinStairsX: 1080,
    roofGap: { minX: -50, maxX: 54, label: 'ROOF GAP' },
    tunnels: [{ x: 1750, len: 300, clearY: -248 }, { x: 3790, len: 302, clearY: -243 }],
    slopes: [{ x: 2260, len: 1100, grade: 0.24 }],
    terminalBrake: { dist: 520, decel: 425, noseDive: 0.15 }, targets: [11, 69, 170, 253], referenceScore: 308,
    coinRuns: [760, 3400, 4630], coinPointBudget: 78, sGold: 78, masteryGold: 58,
  },
  {
    id: 's9', index: 9, title: 'GLACIER LEAP', biome: _B5, icyRoof: true, maxWeight: 21,
    distance: 6100, maxSpeed: 468, accel: 252, brakeDist: 580, bumpAmp: 43,
    mailX: 740, coinStairsX: 2150, roofGap: { minX: -108, maxX: 108, label: 'ROOF GAP' },
    slopes: [{ x: 1010, len: 1000, grade: 0.22 }, { x: 2900, len: 1000, grade: -0.21 }],
    ramps: [{ x: 4020, amp: 20, highCoins: true }], tunnels: [{ x: 4720, len: 280, clearY: -242 }],
    terminalBrake: { dist: 540, decel: 435, noseDive: 0.15 }, targets: [14, 48, 180, 250], referenceScore: 261,
    coinRuns: [800, 2570, 5160], coinPointBudget: 79, sGold: 79, masteryGold: 60,
  },
  {
    id: 's10', index: 10, title: 'ROYAL CANYON', biome: _B6, canyonUpdraft: true, royalBonus: true, maxWeight: 22,
    distance: 6300, maxSpeed: 472, accel: 255, brakeDist: 580, bumpAmp: 39,
    coinStairsX: 1470, slopes: [{ x: 2130, len: 1480, grade: -0.245 }],
    ramps: [{ x: 3810, amp: 20 }, { x: 4860, amp: 18, highCoins: true }],
    terminalBrake: { dist: 540, decel: 445, noseDive: 0.17 }, targets: [18, 72, 172, 280], referenceScore: 288,
    coinRuns: [1120, 4270, 5210], coinPointBudget: 86, sGold: 80, masteryGold: 60,
  },
  {
    id: 's11', index: 11, title: 'SWITCHBACK BRIDGES', biome: _B1, maxWeight: 23,
    distance: 6600, maxSpeed: 480, accel: 260, brakeDist: 580, bumpAmp: 38,
    roadsideStops: [1130, 5470], mailX: 740, coinStairsX: 2200,
    roofGap: { minX: -48, maxX: 64, label: 'ROOF GAP' },
    tunnels: [{ x: 1660, len: 320, clearY: -221, walkableDeck: true, jumpAt: 170 }, { x: 3200, len: 340, clearY: -243 }, { x: 4740, len: 310, clearY: -221, walkableDeck: true, jumpAt: 170 }],
    terminalBrake: { dist: 540, decel: 415, noseDive: 0.14 }, targets: [18, 94, 228, 350], referenceScore: 401,
    coinRuns: [1050, 2700, 4100, 5370], coinPointBudget: 100, sGold: 81, masteryGold: 62,
  },
  {
    id: 's12', index: 12, title: 'VOLCANO SUMMIT', biome: _B6, canyonUpdraft: true, royalBonus: true, maxWeight: 24,
    distance: 6900, maxSpeed: 488, accel: 265, brakeDist: 600, bumpAmp: 40, coinStairsX: 1080,
    tunnels: [{ x: 5270, len: 260, clearY: -266 }],
    slopes: [{ x: 1680, len: 1580, grade: -0.27 }],
    ramps: [{ x: 3440, amp: 18 }, { x: 4440, amp: 17, highCoins: true }],
    terminalBrake: { dist: 580, decel: 450, noseDive: 0.15 }, targets: [20, 78, 190, 315], referenceScore: 340,
    coinRuns: [740, 1460, 3930, 5790], coinPointBudget: 96, sGold: 82, masteryGold: 62,
  },
  {
    id: 's13', index: 13, title: 'NEON EXPRESS', biome: _B3, maxWeight: 25,
    distance: 6600, maxSpeed: 495, accel: 270, brakeDist: 580, bumpAmp: 27,
    passingExpress: { x: 3460, force: 320, pressure: 7, duration: 0.83 }, coinStairsX: 2600,
    tunnels: [
      { x: 2040, len: 290, depth: 22, clearY: -312, walkableDeck: true, sideDeck: true, jumpAt: 155 },
      { x: 4660, len: 290, depth: 22, clearY: -312, walkableDeck: true, sideDeck: true, jumpAt: 155 },
      { x: 5560, len: 250, clearY: -257 },
    ],
    slopes: [{ x: 940, len: 960, grade: -0.23 }],
    terminalBrake: { dist: 550, decel: 435, noseDive: 0.14 }, targets: [16, 67, 226, 344], referenceScore: 363,
    coinRuns: [670, 3070, 4000, 5130], coinPointBudget: 90, sGold: 83, masteryGold: 63,
  },
  {
    id: 's14', index: 14, title: 'ROYAL DOME', biome: _B3, royalBonus: true, lowGravity: true, maxWeight: 26,
    distance: 6800, maxSpeed: 498, accel: 272, brakeDist: 580, bumpAmp: 33,
    coinStairsX: 890, roadsideStops: [900, 5420],
    tunnels: [{ x: 1740, len: 285, clearY: -239 }, { x: 4790, len: 275, clearY: -239 }],
    ramps: [{ x: 3470, amp: 14, highCoins: true }],
    terminalBrake: { dist: 550, decel: 420, noseDive: 0.14 }, targets: [20, 82, 236, 388], referenceScore: 408,
    coinRuns: [1310, 2420, 2860, 4140, 5840], coinPointBudget: 106, sGold: 84, masteryGold: 64,
  },
  {
    id: 's15', index: 15, title: 'MAGNETIC ICE', biome: _B5, icyRoof: true, royalBonus: true, maxWeight: 27,
    distance: 7000, maxSpeed: 504, accel: 276, brakeDist: 600, bumpAmp: 39,
    passingExpress: { x: 4250, force: 305, duration: 0.80 }, coinStairsX: 2550,
    tunnels: [{ x: 5240, len: 297, clearY: -250 }],
    slopes: [{ x: 1070, len: 1250, grade: 0.25 }, { x: 2950, len: 1160, grade: -0.25 }],
    terminalBrake: { dist: 560, decel: 470, noseDive: 0.17 }, targets: [22, 77, 220, 318], referenceScore: 364,
    coinRuns: [820, 4650, 5790, 6110], coinPointBudget: 83, sGold: 85, masteryGold: 65,
  },
  {
    id: 's16', index: 16, title: 'ZERO-G MAZE', biome: _B3, lowGravity: true, maxWeight: 28,
    distance: 7350, maxSpeed: 512, accel: 282, brakeDist: 600, bumpAmp: 35,
    roadsideStops: [980, 5550], coinStairsX: 2580, mailX: 900,
    tunnels: [{ x: 1850, len: 300, depth: 33, clearY: -300, walkableDeck: true, jumpAt: 190 }, { x: 3600, len: 350, clearY: -265 }, { x: 5140, len: 300, depth: 33, clearY: -300, walkableDeck: true, jumpAt: 190 }],
    terminalBrake: { dist: 540, decel: 400, noseDive: 0.13 }, targets: [22, 94, 272, 388], referenceScore: 476,
    coinRuns: [1240, 3100, 4300, 4620, 5750], coinPointBudget: 116, sGold: 86, masteryGold: 66,
  },
  {
    id: 's17', index: 17, title: 'SUPERSONIC GAP', biome: _B3, maxWeight: 30,
    distance: 7500, maxSpeed: 520, accel: 288, brakeDist: 620, bumpAmp: 38,
    roofGap: { minX: -70, maxX: 66, label: 'ROOF GAP' }, coinStairsX: 2580,
    tunnels: [{ x: 1830, len: 310, clearY: -270 }, { x: 5360, len: 330, clearY: -222, walkableDeck: true, jumpAt: 171 }],
    slopes: [{ x: 930, len: 770, grade: 0.19 }, { x: 3080, len: 1190, grade: -0.255 }],
    ramps: [{ x: 4600, amp: 19 }, { x: 6230, amp: 21, highCoins: true }],
    terminalBrake: { dist: 570, decel: 470, noseDive: 0.16 }, targets: [22, 74, 253, 330], referenceScore: 400,
    coinRuns: [640, 2280, 4940, 6570], coinPointBudget: 98, sGold: 93, masteryGold: 68,
  },
  {
    id: 's18', index: 18, title: 'STARLIGHT FINALE', biome: _B2, lowGravity: true, royalBonus: true, maxWeight: 32,
    distance: 7800, maxSpeed: 528, accel: 292, brakeDist: 640, bumpAmp: 44,
    coinStairsX: 2500, roadsideStops: [1110, 5970],
    tunnels: [{ x: 1880, len: 300, clearY: -274 }, { x: 5000, len: 295, clearY: -274 }, { x: 6580, len: 285, clearY: -274 }],
    slopes: [{ x: 940, len: 820, grade: 0.19 }, { x: 3020, len: 940, grade: -0.24 }, { x: 4110, len: 770, grade: 0.21 }, { x: 5450, len: 950, grade: -0.22 }],
    terminalBrake: { dist: 600, decel: 500, noseDive: 0.16 }, targets: [24, 101, 276, 394], referenceScore: 420,
    coinRuns: [660, 2840, 3950, 7060], coinPointBudget: 125, sGold: 104, masteryGold: 72,
  },
].map(mkLv);

// Settling a station pays on the saved high-water mark of this reward.
export function stationReward(level, score) {
  const points = Math.max(0, Math.floor(score));
  if (!Number.isFinite(points) || points < level.targets[0]) return 0;
  if (level.isDaily || level.isEndless) return points + (level.isDaily ? 60 : 25);
  const targets = level.targets;
  const sGold = level.sGold;
  const rewards = [Math.floor(sGold * 0.18), Math.floor(sGold * 0.55), sGold, sGold + level.masteryGold];
  const next = targets.findIndex(target => points < target);
  if (next === -1) return rewards.at(-1);
  const current = next - 1;
  const rewardDelta = rewards[next] - rewards[current];
  const scoreDelta = targets[next] - targets[current];
  return rewards[current] + Math.floor((points - targets[current]) * rewardDelta / scoreDelta);
}

// Paint is renderer data. Chapters and Endless each grant their own colors.
export const TRAIN_SKINS = [
  { id: 'classic', name: 'Original', bodyTop: '#dca36a', bodyBot: '#91522c', door: '#8f4d28', stripe: '#ffd496', roof: '#b76c37' },
  { id: 'mint', name: 'Steam Livery', station: 6, bodyTop: '#81cfaa', bodyBot: '#257660', door: '#216851', stripe: '#e0f6ac', roof: '#629f7e' },
  { id: 'gold', name: 'Metro Livery', station: 12, bodyTop: '#ffd173', bodyBot: '#ac6027', door: '#984a29', stripe: '#fff0bc', roof: '#d09048' },
  { id: 'sky', name: 'Maglev Livery', station: 18, bodyTop: '#8bcaef', bodyBot: '#336baf', door: '#245980', stripe: '#e7f4fa', roof: '#5d97c7' },
  { id: 'cyber', name: 'Neon Violet', wave: 6, bodyTop: '#a895e9', bodyBot: '#4c3f85', door: '#483768', stripe: '#83edf0', roof: '#745cb2' },
  { id: 'cherry', name: 'Cherry Express', price: 560, medals: 9, mastery: 4, bodyTop: '#fb9b8a', bodyBot: '#ae3949', door: '#9f3142', stripe: '#fff1ab', roof: '#db6b5a' },
  { id: 'aurora', name: 'Aurora Limited', mode: 'endless', price: 510, minWave: 3, bodyTop: '#7ce8db', bodyBot: '#27456e', door: '#315075', stripe: '#c9f77d', roof: '#468f9d' },
];

export const RIDER_SKINS = [
  { id: 'express_cap', typeId: 'thin', name: ['Express Cap', '特快鸭舌帽'], price: 160, medals: 2, color: '#facc15' },
  { id: 'platform_apron', typeId: 'fat', name: ['Platform Apron', '站台围裙'], price: 195, medals: 3, color: '#fde68a' },
  { id: 'signal_scarf', typeId: 'acrobat', name: ['Signal Scarf', '信号围巾'], price: 210, medals: 4, color: '#ef4444' },
  { id: 'conductor_gloves', typeId: 'tall', name: ['Conductor Gloves', '检修手套'], price: 250, medals: 6, color: '#5eead4' },
  { id: 'night_cape', typeId: 'vip', name: ['Night Cape', '星夜披风'], price: 520, medals: 9, mastery: 3, color: '#c084fc' },
];

export const ENDLESS_PERKS = [
  { id: 'glue502', name: 'SUPER GRIP', badge: '+30% GRIP', desc: 'All crew resist sliding & brakes', color: _C1, stackable: true },
  { id: 'ironFat', name: 'IRON SUMO', badge: 'MAX ANCHOR', desc: 'Sumo holds through slopes and braking', color: _C6, stackable: true },
  { id: 'energyDrink', name: 'INFINITE DUCK', badge: '∞ STAMINA', desc: 'Hold DUCK forever with zero drain', color: _C2, stackable: false },
  { id: 'doorRush', name: 'DOOR RUSH', badge: '+5 GECKOS', desc: 'Adds 5 extra Geckos to your roster', color: '#4ADE80', stackable: false },

  { id: 'steelTall', name: 'TITAN BRIDGE', badge: '2× SPAN', desc: 'Stretchy bridges twice as strong', color: _C5, stackable: true },
  { id: 'vipDrop', name: 'ROYAL DROP', badge: '+2 KINGS', desc: 'Adds 2 Kings to your roster', color: _C4, stackable: false },
];

// Generated tracks also leave a flat approach and a flat deck under every bridge.
function openTrackSpan(distance, obstacles, preferred, length) {
  const clear = x => x >= 620 && x + length <= distance - 700 &&
    obstacles.every(event => x + length + 150 <= event.x || x >= event.x + event.len + 150);
  if (clear(preferred)) return preferred;
  for (let x = 680; x + length < distance - 700; x += 70) if (clear(x)) return x;
  return null;
}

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
  const slopeX = w >= 2 ? openTrackSpan(dist, tunnels, _rd(dist * 0.18), 620) : null;
  const slopes = slopeX == null ? [] : [{ x: slopeX, len: 620, grade: w % 2 === 0 ? 0.19 : -0.20 }];
  const rampStart = w >= 2 ? openTrackSpan(dist, [...tunnels, ...slopes], _rd(dist * 0.78) - 72, 260) : null;
  const ramps = rampStart == null ? [] : [{ x: rampStart + 72, amp: _mn(23, 18 + w) }];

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
    distance: dist,
    maxSpeed: _mn(505, 400 + (w - 1) * 14),
    accel: _mn(275, 210 + (w - 1) * 9),
    brakeDist: 560,
    bumpAmp: _mn(62, 34 + (w - 1) * 4),
    pool: { thin: 9, fat: 4, acrobat: 5, tall: 4, vip: 4 },
    unlockedTypes: CORE_ROLE_IDS,
    newType: null,
    showCrouch: true,
    showJump: true,
    showUndo: true,
    bursts: [1],
    showReinforce: true,
    tunnels,
    midStops: [],
    slopes,
    ramps,
    terminalBrake: { dist: 500, decel: _mn(500, 360 + w * 20), noseDive: _mn(0.22, 0.14 + w * 0.01), label: '!' },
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
  const biomes = [_B1, _B5, _B2, _B6, _B4, _B3];
  const biome = biomes[_fl(rng() * biomes.length)];
  const lowGravity = biome === _B3 || rng() < 0.25;
  const icyRoof = biome === _B5;
  const canyonUpdraft = biome === _B1 || biome === _B6;
  const royalBonus = biome === _B2;

  const unlockedTypes = CORE_ROLE_IDS;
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
  const slopeX = openTrackSpan(dist, dailyTunnels, _rd(700 + rng() * 300), 580);
  const slopes = slopeX == null ? [] : [{ x: slopeX, len: 580, grade: rng() < 0.5 ? -0.18 : 0.18 }];
  const rampStart = openTrackSpan(dist, [...dailyTunnels, ...slopes], _rd(1050 + rng() * 1400), 260);
  const ramps = rampStart == null ? [] : [{ x: rampStart + 72, amp: 20 }];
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
    distance: dist,
    maxSpeed: 455,
    accel: 245,
    brakeDist: 560,
    bumpAmp: 46,
    pool: { thin: 7, fat: 3, acrobat: 4, tall: 4, vip: 3 },
    unlockedTypes,
    newType: null,
    showCrouch: true,
    showJump: true,
    showUndo: true,
    bursts: [1],
    showReinforce: true,
    tunnels: dailyTunnels,
    midStops: [],
    slopes, ramps,
    terminalBrake: { dist: 520, decel: 440, noseDive: 0.18, label: '⚠ BRAKE' },
    targets: [9, 16, 31, 75],
  };
}
