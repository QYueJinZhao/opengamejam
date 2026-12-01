// Character catalog. Sizes are unscaled px, mass is relative rider weight.
export const RARITY_META = {
  common: {
    id: 'common', label: 'COMMON',
    color: '#38BDF8', bg: '#E0F2FE', bg2: '#BAE6FD', border: '#0284C7', glow: 'rgba(56, 189, 248, 0.35)', weight: 50,
  },
  rare: {
    id: 'rare', label: 'RARE',
    color: '#A855F7', bg: '#F3E8FF', bg2: '#DDD6FE', border: '#7C3AED', glow: 'rgba(168, 85, 247, 0.40)', weight: 28,
  },
  epic: {
    id: 'epic', label: 'EPIC',
    color: '#F43F5E', bg: '#FFE4E6', bg2: '#FECDD3', border: '#E11D48', glow: 'rgba(244, 63, 94, 0.45)', weight: 15,
  },
  legendary: {
    id: 'legendary', label: 'LEGENDARY',
    color: '#F59E0B', bg: '#FEF9C3', bg2: '#FDE047', border: '#B45309', glow: 'rgba(250, 204, 21, 0.65)', weight: 7,
  },
};

export const PASSENGER_META = {
  thin: { id: 'thin', name: 'Sprinter', rarity: 'common', score: 1, fare: 2, icon: 'arrowUp', key: '1', swatch: '#38BDF8', accent: '#0284C7', scarce: false },
  fat: { id: 'fat', name: 'Sumo', rarity: 'epic', score: 1, fare: 4, icon: 'shield', key: '2', swatch: '#F97316', accent: '#C2410C', scarce: true },
  acrobat: { id: 'acrobat', name: 'Acrobat', rarity: 'common', score: 1, fare: 2, icon: 'hook', key: '3', swatch: '#22C55E', accent: '#15803D', scarce: false },
  vip: { id: 'vip', name: 'King', rarity: 'legendary', score: 3, fare: 10, icon: 'crown', key: '4', swatch: '#F59E0B', accent: '#B45309', scarce: true },
};

export const DECK_MAX = 4;

export const ROLE_DEFINITIONS = [
  { id: 'sprinter_trio', typeId: 'thin', station: 1, specialty: ['Short hop from the top · run yellow skywalks', '顶层短跳，能跑黄桥'] },
  { id: 'sumo_anchor', typeId: 'fat', station: 3, specialty: ['Two-wide pyramid · sturdy base', '双胖金字塔 · 稳住高塔'] },
  { id: 'gecko_pair', typeId: 'acrobat', station: 6, specialty: ['Tie two towers · support the King', '双端拉索稳塔 · 托住国王'] },
  { id: 'king_vip', typeId: 'vip', station: 10, specialty: ['Ride on shoulders · ×1.5 layer · royal ×2', '抬轿封顶 · 自身层分 ×1.5 · 皇室 ×2'] },
];
export const STARTER_DECK_IDS = ['sprinter_trio'];

export const RIDER_SPECS = [
  {
    id: 'thin',
    r0: 9.5, r1: 10.5, bone: 18,
    mass: 0.62,
    roofFric: 0.40,
    gripStrength: 0.80,
    gripRange: 44,
    maxGrips: 2,
    crouchShrink: 0.50,
    anchorBothEnds: false,
    shoulderBoost: 1.0,
    scoreWeight: 1,
    shirt: '#38BDF8', pants: '#1E293B', skin: '#F9CFA8', hat: '#0284C7', accent: '#FACC15',
  },
  {
    id: 'fat',
    r0: 21, r1: 20, bone: 20,
    mass: 3.5,
    roofFric: 0.94,
    gripStrength: 2.65,
    gripRange: 52,
    maxGrips: 2,
    crouchShrink: 0.46,
    anchorBothEnds: false,
    shoulderBoost: 1.48,
    scoreWeight: 1,
    shirt: '#FFF7ED', vest: '#F97316', pants: '#1E293B', skin: '#F6C291', hat: '#EA580C', shoe: '#334155',
  },
  {
    id: 'acrobat',
    r0: 11, r1: 11, bone: 21,
    mass: 0.64,
    roofFric: 0.50,
    gripStrength: 1.45,
    gripRange: 58,
    maxGrips: 3,
    crouchShrink: 0.50,
    anchorBothEnds: true,
    shoulderBoost: 1.0,
    scoreWeight: 1,
    shirt: '#22C55E', pants: '#1E293B', skin: '#F9CFA8', hat: '#EF4444', accent: '#DCFCE7',
  },
  {
    id: 'vip',
    r0: 13.5, r1: 12.5, bone: 24,
    mass: 1.12,
    roofFric: 0.34,
    gripStrength: 0.72,
    gripRange: 44,
    maxGrips: 2,
    crouchShrink: 0.50,
    anchorBothEnds: false,
    shoulderBoost: 1.0,
    scoreWeight: 3, // Heavy loss feedback. Arrival points use the boarding layer.
    shirt: '#1E293B', pants: '#1F2533', skin: '#FCD9B6', hat: '#1E2433', accent: '#EAB308',
  },
];
