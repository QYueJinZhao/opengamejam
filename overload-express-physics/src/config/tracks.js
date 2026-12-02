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
