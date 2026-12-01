// 2D Snap-Grid Modular Vehicle Parts, Presets, Expressive Cargo Blocks & Tracks
export const GRID = {
  cols: 7,
  rows: 4,
  cell: 42,
  originX: 220, // world X of grid center
};

export const PARTS = {
  wood: {
    id: 'wood', name: '木质车框', en: 'Wood Frame', kind: 'frame',
    density: 0.0026, friction: 0.88, weldStrength: 10.5,
    color: '#D97706', trim: '#FEF3C7', desc: '轻便便宜，撞狠了会断',
  },
  iron: {
    id: 'iron', name: '重型铁架', en: 'Iron Frame', kind: 'frame',
    density: 0.0062, friction: 0.90, weldStrength: 24.0,
    color: '#64748B', trim: '#CBD5E1', desc: '超重耐撞，垫底压舱',
  },
  wheel_s: {
    id: 'wheel_s', name: '小滑板轮', en: 'Small Wheel', kind: 'wheel',
    wheelR: 17, suspLen: 22, stiffness: 0.24, damping: 0.16,
    maxOmega: 0.50, grip: 0.96, density: 0.0046, weldStrength: 16.0,
    color: '#FACC15', trim: '#FEF08A', desc: '低趴轻巧，适合钻限高',
  },
  wheel_l: {
    id: 'wheel_l', name: '大越野轮', en: 'Big Wheel', kind: 'wheel',
    wheelR: 25, suspLen: 30, stiffness: 0.30, damping: 0.20,
    maxOmega: 0.44, grip: 1.05, density: 0.0062, weldStrength: 22.0,
    color: '#22C55E', trim: '#BBF7D0', desc: '高底盘强抓地，爬坡利器',
  },
  engine_s: {
    id: 'engine_s', name: '小引擎', en: 'Mini Engine', kind: 'engine',
    power: 1.0, density: 0.0042, friction: 0.85, weldStrength: 14.0,
    color: '#38BDF8', trim: '#E0F2FE', pitch: 1.32, desc: '基础动力，驱动所有车轮',
  },
  engine_v8: {
    id: 'engine_v8', name: 'V8 引擎', en: 'V8 Engine', kind: 'engine',
    power: 2.2, density: 0.0072, friction: 0.85, weldStrength: 18.0,
    color: '#EF4444', trim: '#FECACA', pitch: 0.82, desc: '暴力马力！易抬头空翻',
  },
  rocket: {
    id: 'rocket', name: '煤气火箭', en: 'Gas Rocket', kind: 'rocket',
    thrust: 0.048, fuel: 4.5, density: 0.0032, friction: 0.82, weldStrength: 14.0,
    color: '#F97316', trim: '#FFEDD5', desc: '按 Shift 点火喷射推进!',
  },
};

export const PART_ORDER = ['wood', 'iron', 'wheel_s', 'wheel_l', 'engine_s', 'engine_v8', 'rocket'];

// Grid coordinates: c in [0..6] (left->right), r in [0..3] (top->bottom, r=3 is bottom row)
export const PRESETS = [
  {
    id: 'starter',
    name: '基础小车',
    cells: [
      { c: 1, r: 2, partId: 'wood' },
      { c: 2, r: 2, partId: 'wood' },
      { c: 3, r: 2, partId: 'wood' },
      { c: 4, r: 2, partId: 'engine_s' },
      { c: 1, r: 1, partId: 'wood' },
      { c: 4, r: 1, partId: 'wood' },
      { c: 1, r: 3, partId: 'wheel_s' },
      { c: 4, r: 3, partId: 'wheel_s' },
    ],
  },
  {
    id: 'v8_beast',
    name: '双V8越野',
    cells: [
      { c: 0, r: 2, partId: 'iron' },
      { c: 1, r: 2, partId: 'iron' },
      { c: 2, r: 2, partId: 'engine_v8' },
      { c: 3, r: 2, partId: 'iron' },
      { c: 4, r: 2, partId: 'engine_v8' },
      { c: 5, r: 2, partId: 'iron' },
      { c: 0, r: 1, partId: 'wood' },
      { c: 5, r: 1, partId: 'iron' },
      { c: 1, r: 3, partId: 'wheel_l' },
      { c: 3, r: 3, partId: 'wheel_l' },
      { c: 5, r: 3, partId: 'wheel_l' },
    ],
  },
  {
    id: 'rocket_rig',
    name: '火箭飞车',
    cells: [
      { c: 0, r: 2, partId: 'rocket' },
      { c: 0, r: 1, partId: 'rocket' },
      { c: 1, r: 2, partId: 'iron' },
      { c: 2, r: 2, partId: 'wood' },
      { c: 3, r: 2, partId: 'wood' },
      { c: 4, r: 2, partId: 'engine_v8' },
      { c: 4, r: 1, partId: 'iron' },
      { c: 1, r: 3, partId: 'wheel_l' },
      { c: 4, r: 3, partId: 'wheel_l' },
    ],
  },
];

export const BLOCKS = {
  cube: {
    id: 'cube', name: '方块仔', en: 'Cube', shape: 'rect', w: 36, h: 36,
    density: 0.0020, friction: 0.88, restitution: 0.06, score: 5,
    color: '#38BDF8', stroke: '#0284C7', face: true,
  },
  ball: {
    id: 'ball', name: '胖圆球', en: 'Sumo Ball', shape: 'circle', r: 22,
    density: 0.0038, friction: 0.72, restitution: 0.14, score: 8,
    color: '#FB923C', stroke: '#C2410C', face: true,
  },
  beam: {
    id: 'beam', name: '横梁条', en: 'Beam', shape: 'rect', w: 92, h: 20,
    density: 0.0017, friction: 0.92, restitution: 0.05, score: 8,
    color: '#4ADE80', stroke: '#15803D', face: true,
  },
  vip: {
    id: 'vip', name: '皇冠块', en: 'Crown VIP', shape: 'poly', w: 42, h: 38,
    density: 0.0016, friction: 0.74, restitution: 0.08, score: 18,
    color: '#FACC15', stroke: '#B45309', face: true, crown: true,
  },
  fridge: {
    id: 'fridge', name: '大冰箱', en: 'Fridge', shape: 'rect', w: 42, h: 68,
    density: 0.0044, friction: 0.88, restitution: 0.04, score: 15,
    color: '#E0F2FE', stroke: '#0369A1', face: false,
  },
  cake: {
    id: 'cake', name: '大蛋糕', en: 'Wedding Cake', shape: 'rect', w: 44, h: 58,
    density: 0.0015, friction: 0.80, restitution: 0.05, score: 20,
    color: '#FFFDF7', stroke: '#EC4899', face: false, fragile: true,
  },
};

export const BLOCK_ORDER = ['cube', 'ball', 'beam', 'vip', 'fridge', 'cake'];

export const TRACKS = [
  {
    id: 't1',
    name: '01 废品镇土路',
    sky: ['#BAE6FD', '#FEF3C7'],
    finishX: 4200,
    profile: (x) => {
      if (x < 480) return 0;
      if (x > 3800) return 0;
      return -Math.sin((x - 480) / 260) * 44 - Math.sin((x - 480) / 115) * 14;
    },
    gaps: [],
    bridges: [{ x: 2150, w: 180, clearance: 175 }],
    crates: [1250, 2950],
  },
  {
    id: 't2',
    name: '02 工地限高区',
    sky: ['#FDE68A', '#FDBA74'],
    finishX: 4800,
    profile: (x) => {
      if (x < 450) return 0;
      if (x > 4350) return 0;
      if ((x > 1350 && x < 1850) || (x > 3050 && x < 3550)) return -30;
      return -30 - Math.sin((x - 450) / 210) * 58;
    },
    gaps: [],
    bridges: [
      { x: 1600, w: 200, clearance: 155 },
      { x: 3300, w: 200, clearance: 148 },
    ],
    crates: [1050, 2450, 3950],
  },
  {
    id: 't3',
    name: '03 盘山大斜坡',
    sky: ['#FECDD3', '#FDE68A'],
    finishX: 5000,
    profile: (x) => {
      if (x < 450) return 0;
      if (x > 4550) return 0;
      return -Math.sin((x - 450) / 230) * 82 - Math.sin((x - 450) / 95) * 16;
    },
    gaps: [],
    bridges: [{ x: 2600, w: 190, clearance: 172 }],
    crates: [1300, 3600],
  },
  {
    id: 't4',
    name: '04 霓虹断桥',
    sky: ['#1E1B4B', '#312E81'],
    night: true,
    finishX: 5200,
    profile: (x) => {
      if (x < 450) return 0;
      if (x > 4750) return 0;
      if (x >= 2050 && x <= 2350) return -((x - 2050) / 300) * 100;
      if (x > 2550 && x < 2850) return -25;
      return -Math.sin((x - 450) / 230) * 54;
    },
    gaps: [{ from: 2350, to: 2550 }],
    bridges: [{ x: 3750, w: 190, clearance: 168 }],
    crates: [1150, 3150, 4350],
  },
];
