// Clean, progressive 2D modular vehicle parts (4 distinct parts), 4 iconic cargo blocks & 4 tracks.
export const GRID = {
  cols: 7,
  rows: 4,
  cell: 42,
  originX: 220,
};

// Every part has 1 unmistakable job (no redundant small/big duplicates!)
export const PARTS = {
  frame: {
    id: 'frame', name: '车架', kind: 'frame',
    density: 0.0034, friction: 0.88, weldStrength: 13.5,
    color: '#D97706', trim: '#FEF3C7',
  },
  wheel: {
    id: 'wheel', name: '越野轮', kind: 'wheel',
    wheelR: 22, suspLen: 28, stiffness: 0.28, damping: 0.18,
    maxOmega: 0.46, grip: 1.02, density: 0.0054, weldStrength: 20.0,
    color: '#22C55E', trim: '#BBF7D0',
  },
  engine: {
    id: 'engine', name: 'V8引擎', kind: 'engine',
    power: 1.8, density: 0.0058, friction: 0.85, weldStrength: 18.0,
    color: '#EF4444', trim: '#FECACA', pitch: 0.92,
  },
  rocket: {
    id: 'rocket', name: '火箭', kind: 'rocket',
    thrust: 0.050, fuel: 4.5, density: 0.0032, friction: 0.82, weldStrength: 14.0,
    color: '#F97316', trim: '#FFEDD5',
  },
};

export const PART_ORDER = ['frame', 'wheel', 'engine', 'rocket'];

export const PRESETS = [
  {
    id: 'starter',
    name: '基础小车',
    cells: [
      { c: 1, r: 2, partId: 'frame' },
      { c: 2, r: 2, partId: 'frame' },
      { c: 3, r: 2, partId: 'frame' },
      { c: 4, r: 2, partId: 'engine' },
      { c: 1, r: 1, partId: 'frame' },
      { c: 4, r: 1, partId: 'frame' },
      { c: 1, r: 3, partId: 'wheel' },
      { c: 4, r: 3, partId: 'wheel' },
    ],
  },
  {
    id: 'rocket_rig',
    name: '火箭越野',
    cells: [
      { c: 0, r: 2, partId: 'rocket' },
      { c: 1, r: 2, partId: 'frame' },
      { c: 2, r: 2, partId: 'frame' },
      { c: 3, r: 2, partId: 'engine' },
      { c: 4, r: 2, partId: 'frame' },
      { c: 1, r: 1, partId: 'frame' },
      { c: 4, r: 1, partId: 'frame' },
      { c: 1, r: 3, partId: 'wheel' },
      { c: 4, r: 3, partId: 'wheel' },
    ],
  },
];

// 4 iconic shapes with unmistakable physical contrast: Box / Rolling Ball / Heavy Fridge / Fragile Cake
export const BLOCKS = {
  cube: {
    id: 'cube', name: '方块', shape: 'rect', w: 38, h: 38,
    density: 0.0020, friction: 0.88, restitution: 0.06, score: 5,
    color: '#38BDF8', stroke: '#0284C7', face: true,
  },
  ball: {
    id: 'ball', name: '胖球', shape: 'circle', r: 22,
    density: 0.0038, friction: 0.72, restitution: 0.14, score: 8,
    color: '#FB923C', stroke: '#C2410C', face: true,
  },
  fridge: {
    id: 'fridge', name: '大冰箱', shape: 'rect', w: 42, h: 68,
    density: 0.0044, friction: 0.88, restitution: 0.04, score: 15,
    color: '#E0F2FE', stroke: '#0369A1', face: false,
  },
  cake: {
    id: 'cake', name: '大蛋糕', shape: 'rect', w: 44, h: 58,
    density: 0.0015, friction: 0.80, restitution: 0.05, score: 20,
    color: '#FFFDF7', stroke: '#EC4899', face: false, fragile: true,
  },
};

export const BLOCK_ORDER = ['cube', 'ball', 'fridge', 'cake'];

// Progressive unlocks: Level 1 teaches cargo + drive ONLY; Level 2 unlocks Car Builder; Level 3 unlocks Rockets!
export const TRACKS = [
  {
    id: 't1',
    name: '第 1 关 · 装货试驾',
    sky: ['#BAE6FD', '#FEF3C7'],
    finishX: 3800,
    allowBuild: false,
    unlockedParts: ['frame', 'wheel', 'engine'],
    unlockedBlocks: ['cube', 'ball', 'cake'],
    presetIndex: 0,
    profile: (x) => {
      if (x < 480 || x > 3400) return 0;
      return -Math.sin((x - 480) / 260) * 38;
    },
    gaps: [],
    bridges: [{ x: 2050, w: 180, clearance: 178 }],
    crates: [1200, 2800],
  },
  {
    id: 't2',
    name: '第 2 关 · 自由改车',
    sky: ['#FDE68A', '#FDBA74'],
    finishX: 4400,
    allowBuild: true,
    unlockedParts: ['frame', 'wheel', 'engine'],
    unlockedBlocks: ['cube', 'ball', 'fridge', 'cake'],
    presetIndex: 0,
    profile: (x) => {
      if (x < 450 || x > 4000) return 0;
      if ((x > 1350 && x < 1850) || (x > 2950 && x < 3450)) return -28;
      return -28 - Math.sin((x - 450) / 210) * 56;
    },
    gaps: [],
    bridges: [
      { x: 1600, w: 190, clearance: 158 },
      { x: 3200, w: 190, clearance: 150 },
    ],
    crates: [1050, 2350],
  },
  {
    id: 't3',
    name: '第 3 关 · 火箭飞桥',
    sky: ['#1E1B4B', '#312E81'],
    night: true,
    finishX: 4900,
    allowBuild: true,
    unlockedParts: ['frame', 'wheel', 'engine', 'rocket'],
    unlockedBlocks: ['cube', 'ball', 'fridge', 'cake'],
    presetIndex: 1,
    profile: (x) => {
      if (x < 450 || x > 4500) return 0;
      if (x >= 2000 && x <= 2300) return -((x - 2000) / 300) * 95;
      if (x > 2480 && x < 2800) return -25;
      return -Math.sin((x - 450) / 230) * 52;
    },
    gaps: [{ from: 2300, to: 2480 }],
    bridges: [{ x: 3600, w: 190, clearance: 168 }],
    crates: [1150, 3050],
  },
];
