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
