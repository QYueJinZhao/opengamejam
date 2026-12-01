// Core 2D physics parts (including Hinge joint), 4 iconic blocks & 4 physics-media tracks.
export const GRID = {
  cols: 7,
  rows: 4,
  cell: 42,
  originX: 220,
};

export const PARTS = {
  frame: {
    id: 'frame', name: '车架', kind: 'frame',
    density: 0.0034, friction: 0.88, weldStrength: 13.5,
    color: '#D97706', trim: '#FEF3C7',
  },
  hinge: {
    id: 'hinge', name: '铰链', kind: 'hinge',
    density: 0.0030, friction: 0.85, weldStrength: 18.0,
    color: '#A855F7', trim: '#F3E8FF',
  },
  wheel: {
    id: 'wheel', name: '越野轮', kind: 'wheel',
    wheelR: 22, suspLen: 28, stiffness: 0.28, damping: 0.16,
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

export const PART_ORDER = ['frame', 'hinge', 'wheel', 'engine', 'rocket'];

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
    id: 'articulated',
    name: '双节拖挂',
    cells: [
      { c: 0, r: 2, partId: 'frame' },
      { c: 1, r: 2, partId: 'frame' },
      { c: 2, r: 2, partId: 'hinge' },
      { c: 3, r: 2, partId: 'frame' },
      { c: 4, r: 2, partId: 'engine' },
      { c: 5, r: 2, partId: 'frame' },
      { c: 0, r: 1, partId: 'frame' },
      { c: 5, r: 1, partId: 'frame' },
      { c: 0, r: 3, partId: 'wheel' },
      { c: 3, r: 3, partId: 'wheel' },
      { c: 5, r: 3, partId: 'wheel' },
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

export const TETRO_CELL = 22;

export const BLOCKS = {
  I: {
    id: 'I', name: 'I 条', color: '#06B6D4', light: '#67E8F9',
    cells: [[-1.5, 0], [-0.5, 0], [0.5, 0], [1.5, 0]],
    density: 0.0022, friction: 0.86, restitution: 0.04, score: 10,
  },
  O: {
    id: 'O', name: 'O 块', color: '#FACC15', light: '#FEF08A',
    cells: [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]],
    density: 0.0022, friction: 0.86, restitution: 0.04, score: 10,
  },
  T: {
    id: 'T', name: 'T 块', color: '#A855F7', light: '#D8B4FE',
    cells: [[-1, 0], [0, 0], [1, 0], [0, -1]],
    density: 0.0022, friction: 0.86, restitution: 0.04, score: 10,
  },
  L: {
    id: 'L', name: 'L 块', color: '#F97316', light: '#FDBA74',
    cells: [[-1, 0], [0, 0], [1, 0], [1, -1]],
    density: 0.0022, friction: 0.86, restitution: 0.04, score: 10,
  },
  J: {
    id: 'J', name: 'J 块', color: '#3B82F6', light: '#93C5FD',
    cells: [[-1, 0], [0, 0], [1, 0], [-1, -1]],
    density: 0.0022, friction: 0.86, restitution: 0.04, score: 10,
  },
  S: {
    id: 'S', name: 'S 块', color: '#22C55E', light: '#86EFAC',
    cells: [[0, 0], [1, 0], [-1, 1], [0, 1]],
    density: 0.0022, friction: 0.86, restitution: 0.04, score: 10,
  },
  Z: {
    id: 'Z', name: 'Z 块', color: '#EF4444', light: '#FCA5A5',
    cells: [[-1, 0], [0, 0], [0, 1], [1, 1]],
    density: 0.0022, friction: 0.86, restitution: 0.04, score: 10,
  },
};

export const BLOCK_ORDER = ['I', 'O', 'T', 'L', 'J', 'S', 'Z'];

export const TRACKS = [
  {
    id: 't1',
    name: '第 1 关 · 方块打包',
    sky: ['#BAE6FD', '#FEF3C7'],
    finishX: 3800,
    allowBuild: false,
    unlockedParts: ['frame', 'wheel', 'engine'],
    minQuota: 3,
    maxTethers: 2,
    queue: ['L', 'T', 'I', 'O', 'Z', 'J'],
    presetIndex: 0,
    profile: (x) => {
      if (x < 480 || x > 3400) return 0;
      return -Math.sin((x - 480) / 260) * 38;
    },
    gaps: [],
    iceZones: [],
    seesaws: [],
    ropeBridges: [],
    bridges: [{ x: 2050, w: 180, clearance: 178 }],
    crates: [1200, 2800],
  },
  {
    id: 't2',
    name: '第 2 关 · 跷跷板拖挂',
    sky: ['#FDE68A', '#FDBA74'],
    finishX: 4500,
    allowBuild: true,
    unlockedParts: ['frame', 'hinge', 'wheel', 'engine'],
    minQuota: 4,
    maxTethers: 2,
    queue: ['L', 'Z', 'O', 'I', 'T', 'S', 'J'],
    presetIndex: 1,
    profile: (x) => {
      if (x < 450 || x > 4100) return 0;
      if (x >= 1650 && x <= 2350) return 0;
      return -Math.sin((x - 450) / 220) * 52;
    },
    gaps: [{ from: 1780, to: 2220 }],
    iceZones: [],
    seesaws: [{ x: 2000, len: 420 }],
    ropeBridges: [],
    bridges: [{ x: 3250, w: 190, clearance: 158 }],
    crates: [1050, 2650],
  },
  {
    id: 't3',
    name: '第 3 关 · 悬索冰桥',
    sky: ['#E0F2FE', '#93C5FD'],
    finishX: 4800,
    allowBuild: true,
    unlockedParts: ['frame', 'hinge', 'wheel', 'engine', 'rocket'],
    minQuota: 4,
    maxTethers: 2,
    queue: ['T', 'J', 'S', 'I', 'L', 'Z', 'O'],
    presetIndex: 1,
    profile: (x) => {
      if (x < 450 || x > 4400) return 0;
      if (x >= 1550 && x <= 2350) return -20;
      return -20 - Math.sin((x - 450) / 240) * 48;
    },
    gaps: [{ from: 1680, to: 2220 }],
    iceZones: [{ from: 2600, to: 3500 }],
    seesaws: [],
    ropeBridges: [{ from: 1680, to: 2220, planks: 9 }],
    bridges: [{ x: 3850, w: 185, clearance: 166 }],
    crates: [1100],
  },
  {
    id: 't4',
    name: '第 4 关 · 火箭断桥',
    sky: ['#1E1B4B', '#312E81'],
    night: true,
    finishX: 5000,
    allowBuild: true,
    unlockedParts: ['frame', 'hinge', 'wheel', 'engine', 'rocket'],
    minQuota: 4,
    maxTethers: 2,
    queue: ['I', 'O', 'L', 'T', 'Z', 'S', 'J'],
    presetIndex: 2,
    profile: (x) => {
      if (x < 450 || x > 4600) return 0;
      if (x >= 2000 && x <= 2300) return -((x - 2000) / 300) * 95;
      if (x > 2480 && x < 2800) return -25;
      return -Math.sin((x - 450) / 230) * 52;
    },
    gaps: [{ from: 2300, to: 2480 }],
    iceZones: [{ from: 3000, to: 3650 }],
    seesaws: [],
    ropeBridges: [],
    bridges: [{ x: 3900, w: 190, clearance: 168 }],
    crates: [1150, 3150],
  },
];
