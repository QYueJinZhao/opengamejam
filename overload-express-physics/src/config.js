// 4 distinct rigid-body vehicles, 6 expressive geometric block/cargo types, and 3 physics tracks.
export const VEHICLES = {
  scooter: {
    id: 'scooter',
    name: '小踏板',
    en: 'Scooter',
    ratedSeats: 2,
    chassisW: 118,
    chassisH: 22,
    rearLipH: 26,
    frontCabH: 48,
    wheelX: 46,
    wheelR: 18,
    suspLen: 26,
    stiffness: 0.22,
    damping: 0.16,
    maxOmega: 0.44,
    motorGain: 0.16,
    ollieVy: 9.8,
    density: 0.0042,
    colors: { main: '#FACC15', dark: '#CA8A04', trim: '#FEF08A', accent: '#EF4444' },
  },
  moto: {
    id: 'moto',
    name: '跨骑摩托',
    en: 'Moto',
    ratedSeats: 2,
    chassisW: 146,
    chassisH: 22,
    rearLipH: 28,
    frontCabH: 42,
    wheelX: 58,
    wheelR: 20,
    suspLen: 29,
    stiffness: 0.26,
    damping: 0.18,
    maxOmega: 0.50,
    motorGain: 0.19,
    ollieVy: 9.4,
    density: 0.0048,
    colors: { main: '#F97316', dark: '#C2410C', trim: '#FDBA74', accent: '#38BDF8' },
  },
  trike: {
    id: 'trike',
    name: '印度三轮',
    en: 'Tuk-Tuk',
    ratedSeats: 3,
    chassisW: 182,
    chassisH: 24,
    rearLipH: 34,
    frontCabH: 52,
    wheelX: 72,
    wheelR: 20,
    suspLen: 30,
    stiffness: 0.30,
    damping: 0.20,
    maxOmega: 0.46,
    motorGain: 0.18,
    ollieVy: 8.8,
    density: 0.0056,
    colors: { main: '#22C55E', dark: '#15803D', trim: '#FACC15', accent: '#FACC15' },
  },
  truck: {
    id: 'truck',
    name: '敞篷货车',
    en: 'Cargo Truck',
    ratedSeats: 4,
    chassisW: 232,
    chassisH: 26,
    rearLipH: 38,
    frontCabH: 60,
    wheelX: 90,
    wheelR: 23,
    suspLen: 32,
    stiffness: 0.36,
    damping: 0.22,
    maxOmega: 0.44,
    motorGain: 0.20,
    ollieVy: 8.2,
    density: 0.0068,
    colors: { main: '#38BDF8', dark: '#0369A1', trim: '#E0F2FE', accent: '#F59E0B' },
  },
};

export const VEHICLE_ORDER = ['scooter', 'moto', 'trike', 'truck'];

export const BLOCKS = {
  cube: {
    id: 'cube', name: '方块仔', en: 'Cube', shape: 'rect', w: 38, h: 38,
    density: 0.0020, friction: 0.88, restitution: 0.06, score: 5,
    color: '#38BDF8', stroke: '#0284C7', face: true,
  },
  ball: {
    id: 'ball', name: '胖圆球', en: 'Sumo Ball', shape: 'circle', r: 23,
    density: 0.0040, friction: 0.72, restitution: 0.14, score: 8,
    color: '#FB923C', stroke: '#C2410C', face: true,
  },
  beam: {
    id: 'beam', name: '横梁条', en: 'Beam', shape: 'rect', w: 94, h: 20,
    density: 0.0017, friction: 0.92, restitution: 0.05, score: 8,
    color: '#4ADE80', stroke: '#15803D', face: true,
  },
  vip: {
    id: 'vip', name: '皇冠块', en: 'Crown VIP', shape: 'poly', w: 44, h: 40,
    density: 0.0016, friction: 0.74, restitution: 0.08, score: 18,
    color: '#FACC15', stroke: '#B45309', face: true, crown: true,
  },
  fridge: {
    id: 'fridge', name: '大冰箱', en: 'Fridge', shape: 'rect', w: 44, h: 72,
    density: 0.0046, friction: 0.88, restitution: 0.04, score: 15,
    color: '#E0F2FE', stroke: '#0369A1', face: false,
  },
  cake: {
    id: 'cake', name: '大蛋糕', en: 'Wedding Cake', shape: 'rect', w: 46, h: 62,
    density: 0.0015, friction: 0.80, restitution: 0.05, score: 20,
    color: '#FFFDF7', stroke: '#EC4899', face: false, fragile: true,
  },
};

export const BLOCK_ORDER = ['cube', 'ball', 'beam', 'vip', 'fridge', 'cake'];

export const TRACKS = [
  {
    id: 't1',
    name: '01 坡道试炼',
    sky: ['#BAE6FD', '#FEF3C7'],
    finishX: 4200,
    profile: (x) => {
      if (x < 480) return 0;
      if (x > 3800) return 0;
      return -Math.sin((x - 480) / 260) * 44 - Math.sin((x - 480) / 115) * 14;
    },
    gaps: [],
    bridges: [{ x: 2150, w: 180, clearance: 155 }],
    crates: [1250, 2950],
  },
  {
    id: 't2',
    name: '02 限高突围',
    sky: ['#FDE68A', '#FDBA74'],
    finishX: 4800,
    profile: (x) => {
      if (x < 450) return 0;
      if (x > 4350) return 0;
      // Flat under low bridges, steep hills between
      if ((x > 1350 && x < 1850) || (x > 3050 && x < 3550)) return -30;
      return -30 - Math.sin((x - 450) / 210) * 58;
    },
    gaps: [],
    bridges: [
      { x: 1600, w: 200, clearance: 140 },
      { x: 3300, w: 200, clearance: 132 },
    ],
    crates: [1050, 2450, 3950],
  },
  {
    id: 't3',
    name: '03 断桥飞车',
    sky: ['#1E1B4B', '#312E81'],
    night: true,
    finishX: 5200,
    profile: (x) => {
      if (x < 450) return 0;
      if (x > 4750) return 0;
      // Launch ramp right before gap at 2350..2530
      if (x >= 2050 && x <= 2350) return -((x - 2050) / 300) * 95;
      if (x > 2530 && x < 2850) return -25;
      return -Math.sin((x - 450) / 230) * 54;
    },
    gaps: [{ from: 2350, to: 2530 }],
    bridges: [{ x: 3750, w: 190, clearance: 148 }],
    crates: [1150, 3150, 4350],
  },
];
