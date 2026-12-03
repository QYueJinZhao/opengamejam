// 三档紧凑载具参数与 T1/T2/T3 挂点拓扑（纯逻辑，零 Three.js 依赖；聚焦 2 轮/3 轮，去除大空间 4 轮）
// 坐标系：X 右、Y 上、Z 前（车头朝向 +Z），单位：米。

export const PASSENGER_MASS = 65; // kg，全场统一标准乘客

/**
 * 乘客可选姿态定义（与挂点组合后共同决定宽高包络、重心、抓握抗性与红利）
 */
export const POSES = {
  sit: {
    id: 'sit',
    label: '坐姿',
    short: '坐',
    heightDelta: 0,
    widthDelta: 0,
    comYDelta: 0,
    gripMult: 1.0,
    cfMult: 1.0,
    rearResist: 1.0,
    verticalResist: 1.0,
    reachBonus: 0,
    canSupportChild: true,
    styleBonus: 1.0,
  },
  prone: {
    id: 'prone',
    label: '趴伏',
    short: '趴',
    heightDelta: -0.52,
    widthDelta: -0.12,
    comYDelta: -0.35,
    gripMult: 1.08,
    cfMult: 0.62,
    rearResist: 0.8,
    verticalResist: 1.18,
    reachBonus: -0.1,
    canSupportChild: false,
    styleBonus: 1.15,
  },
  cling: {
    id: 'cling',
    label: '抱挂',
    short: '抱',
    heightDelta: -0.12,
    widthDelta: 0.06,
    comYDelta: -0.08,
    gripMult: 1.2,
    cfMult: 0.86,
    rearResist: 1.18,
    verticalResist: 1.22,
    reachBonus: 0.3,
    canSupportChild: true,
    styleBonus: 1.1,
  },
  stand: {
    id: 'stand',
    label: '站立',
    short: '站',
    heightDelta: 0.48,
    widthDelta: 0,
    comYDelta: 0.42,
    gripMult: 0.72,
    cfMult: 1.45,
    rearResist: 0.65,
    verticalResist: 0.58,
    reachBonus: 0.18,
    canSupportChild: false,
    styleBonus: 1.6,
  },
};

export const POSE_IDS = Object.keys(POSES);

const HALF_PI = Math.PI / 2;

export const FACINGS = [
  { id: 'front', label: '朝前', short: '前', yaw: 0 },
  { id: 'right', label: '朝右', short: '右', yaw: HALF_PI },
  { id: 'back', label: '朝后', short: '后', yaw: Math.PI },
  { id: 'left', label: '朝左', short: '左', yaw: -HALF_PI },
];

export const ALIGN_MODES = [
  { id: 'free', label: '自由', desc: '按点击精确位置落位并自动防重叠' },
  { id: 'grid', label: '网格', desc: '吸附整齐 3D 网格，自动避开占用格' },
  { id: 'center', label: '中轴', desc: '贴合车体中轴前后排布，最窄最平衡' },
  { id: 'symmetry', label: '对称', desc: '左右镜像配平，兼顾捞钱与过弯稳态' },
  { id: 'compact', label: '紧凑', desc: '向重心紧贴收缩排列，最小安全间距不重叠' },
];

export const ALIGN_MODE_IDS = ALIGN_MODES.map((a) => a.id);

export function normalizeYaw(yaw, step = Math.PI / 12) {
  let a = ((yaw ?? 0) + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  a -= Math.PI;
  // 支持 UE 编辑器 15° 精细旋转吸附（step = 0 时保留任意连续角）
  if (step > 0) {
    a = Math.round(a / step) * step;
  }
  if (Math.abs(a + Math.PI) < 0.01) return Math.PI;
  if (Math.abs(a) < 0.001) return 0;
  return a;
}

const COMPASS_8 = [
  { id: 'front', label: '朝前', short: '前', yaw: 0 },
  { id: 'front_right', label: '右前', short: '右前', yaw: Math.PI / 4 },
  { id: 'right', label: '朝右', short: '右', yaw: HALF_PI },
  { id: 'back_right', label: '右后', short: '右后', yaw: (3 * Math.PI) / 4 },
  { id: 'back', label: '朝后', short: '后', yaw: Math.PI },
  { id: 'back_left', label: '左后', short: '左后', yaw: (-3 * Math.PI) / 4 },
  { id: 'left', label: '朝左', short: '左', yaw: -HALF_PI },
  { id: 'front_left', label: '左前', short: '左前', yaw: -Math.PI / 4 },
];

export function facingInfo(yaw) {
  const n = normalizeYaw(yaw, 0);
  let best = COMPASS_8[0];
  let bestDiff = Infinity;
  for (const f of COMPASS_8) {
    let diff = Math.abs(f.yaw - n);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < bestDiff) {
      bestDiff = diff;
      best = f;
    }
  }
  return best;
}

export function facingVector(yaw) {
  return { x: Math.sin(yaw ?? 0), z: Math.cos(yaw ?? 0) };
}

/** 从挂点指向车体中心的内向单位向量（用于区分朝内抱车 vs 朝外晃脚） */
export function slotInwardVector(slot) {
  const [x, , z] = slot.localPos;
  if (slot.zone === 'left') return { x: 1, z: 0 };
  if (slot.zone === 'right') return { x: -1, z: 0 };
  if (slot.zone === 'front') return { x: 0, z: -1 };
  if (slot.zone === 'rear') return { x: 0, z: 1 };
  const len = Math.hypot(x, z);
  if (len < 0.05) return { x: 0, z: 1 };
  return { x: -x / len, z: -z / len };
}

export function defaultPoseForSlot(slot) {
  return slot.basePose === 'anim_sit' ? 'sit' : 'cling';
}

export function allowedPosesForSlot(slot) {
  if (slot.zone === 'inside') return ['sit', 'prone', 'stand'];
  if (slot.zone === 'shoulder') return ['sit', 'prone', 'stand'];
  if (slot.zone === 'roof' || slot.zone === 'front') return ['sit', 'prone', 'cling', 'stand'];
  return ['cling', 'sit', 'stand'];
}

export function zoneLabel(zone) {
  return (
    {
      inside: '车厢安全座',
      front: '车头位',
      roof: '车顶位',
      shoulder: '2层骑肩',
      left: '左侧外挂',
      right: '右侧外挂',
      rear: '车尾位',
    }[zone] ?? zone
  );
}

/**
 * @typedef {Object} SlotDef
 * @property {string} id            与 GLB Empty 节点名一致
 * @property {1|2|3} tier           1=绿安全座 2=黄超载 3=红印度外挂
 * @property {'inside'|'front'|'roof'|'shoulder'|'left'|'right'|'rear'} zone
 * @property {1|2} layer            垂直层数（硬上限 2）
 * @property {string} basePose      默认基础动画名
 * @property {string|null} parentSlotId 链式依赖的支撑挂点
 * @property {[number,number,number]} localPos 车身局部坐标（坐姿基准点/脚踩点）
 * @property {number} widthExpand   该位坐人后向对应侧外扩的碰撞半径
 * @property {number} heightLevel   该位坐人后的有效头顶高度
 * @property {number} gripMax       最大抓握耐久
 * @property {number} centrifugalFactor 离心力敏感系数
 * @property {number} faceYaw       乘客朝向（0=车头 +Z，±π/2=侧坐面向车内）
 */

const S = (id, tier, zone, layer, basePose, localPos, opts = {}) => ({
  id,
  tier,
  zone,
  layer,
  basePose,
  parentSlotId: opts.parent ?? null,
  localPos,
  widthExpand: opts.widthExpand ?? 0,
  heightLevel: opts.height ?? 1.8,
  gripMax: opts.grip ?? 100,
  centrifugalFactor: opts.cf ?? 0.3,
  faceYaw: opts.faceYaw ?? 0,
});

const ESCOOTER_SLOTS = [
  S('slot_t1_01', 1, 'inside', 1, 'anim_sit', [0, 0.89, -0.36], { height: 1.8, grip: 100, cf: 0.08 }),
  S('slot_t2_squeeze_01', 2, 'rear', 1, 'anim_sit', [0, 0.89, -0.66], {
    height: 1.85, grip: 78, cf: 0.35, parent: 'slot_t1_01',
  }),
  S('slot_t2_front_01', 2, 'front', 1, 'anim_sit', [0, 0.68, 0.46], { height: 1.72, grip: 70, cf: 0.45 }),
  S('slot_t3_front_01', 3, 'front', 1, 'anim_cling', [0, 0.56, 0.84], {
    height: 1.75, widthExpand: 0.15, grip: 55, cf: 1.0, faceYaw: Math.PI,
  }),
  S('slot_t3_rear_01', 3, 'rear', 1, 'anim_cling', [0, 0.48, -0.96], {
    height: 1.55, grip: 50, cf: 1.2, parent: 'slot_t1_01',
  }),
];

const MOTO_SLOTS = [
  S('slot_t1_01', 1, 'inside', 1, 'anim_sit', [0, 0.935, 0.01], { height: 1.85, grip: 100, cf: 0.08 }),
  S('slot_t1_02', 1, 'inside', 1, 'anim_sit', [0, 0.935, -0.35], { height: 1.85, grip: 100, cf: 0.1 }),
  S('slot_t2_squeeze_01', 2, 'rear', 1, 'anim_sit', [0, 0.935, -0.70], {
    height: 1.9, grip: 78, cf: 0.4, parent: 'slot_t1_02',
  }),
  S('slot_t2_front_01', 2, 'front', 1, 'anim_sit', [0, 1.0, 0.66], { height: 1.78, grip: 65, cf: 0.7 }),
  S('slot_t2_shoulder_01', 2, 'shoulder', 2, 'anim_sit', [0, 1.49, -0.35], {
    height: 2.5, grip: 75, cf: 0.9, parent: 'slot_t1_02',
  }),
  S('slot_t3_left_01', 3, 'left', 1, 'anim_cling', [-0.48, 0.49, -0.04], {
    height: 1.65, widthExpand: 0.42, grip: 50, cf: 1.3, faceYaw: HALF_PI, parent: 'slot_t1_01',
  }),
  S('slot_t3_right_01', 3, 'right', 1, 'anim_cling', [0.48, 0.49, -0.04], {
    height: 1.65, widthExpand: 0.42, grip: 50, cf: 1.3, faceYaw: -HALF_PI, parent: 'slot_t1_01',
  }),
  S('slot_t3_rear_01', 3, 'rear', 1, 'anim_cling', [0, 0.8, -0.96], {
    height: 1.62, grip: 45, cf: 1.25, parent: 'slot_t1_02',
  }),
];

const TUKTUK_SLOTS = [
  S('slot_t1_01', 1, 'inside', 1, 'anim_sit', [-0.32, 0.85, 0.12], { height: 1.75, grip: 100, cf: 0.08 }),
  S('slot_t1_02', 1, 'inside', 1, 'anim_sit', [0.32, 0.85, 0.12], { height: 1.75, grip: 100, cf: 0.08 }),
  S('slot_t1_03', 1, 'inside', 1, 'anim_sit', [-0.32, 0.85, -0.44], { height: 1.75, grip: 100, cf: 0.1 }),
  S('slot_t1_04', 1, 'inside', 1, 'anim_sit', [0.32, 0.85, -0.44], { height: 1.75, grip: 100, cf: 0.1 }),
  S('slot_t2_roof_01', 2, 'roof', 1, 'anim_cling', [-0.3, 1.78, 0.14], { height: 2.05, grip: 76, cf: 0.8 }),
  S('slot_t2_roof_02', 2, 'roof', 1, 'anim_cling', [0.3, 1.78, 0.14], { height: 2.05, grip: 76, cf: 0.8 }),
  S('slot_t2_shoulder_01', 2, 'shoulder', 2, 'anim_sit', [-0.3, 2.34, 0.14], {
    height: 2.6, grip: 70, cf: 1.0, parent: 'slot_t2_roof_01',
  }),
  S('slot_t2_shoulder_02', 2, 'shoulder', 2, 'anim_sit', [0.3, 2.34, 0.14], {
    height: 2.6, grip: 70, cf: 1.0, parent: 'slot_t2_roof_02',
  }),
  S('slot_t3_left_01', 3, 'left', 1, 'anim_cling', [-0.7, 0.45, 0.36], {
    height: 1.65, widthExpand: 0.44, grip: 50, cf: 1.3, faceYaw: HALF_PI,
  }),
  S('slot_t3_left_02', 3, 'left', 1, 'anim_cling', [-0.7, 0.45, -0.26], {
    height: 1.65, widthExpand: 0.44, grip: 46, cf: 1.3, faceYaw: HALF_PI, parent: 'slot_t3_left_01',
  }),
  S('slot_t3_right_01', 3, 'right', 1, 'anim_cling', [0.7, 0.45, 0.36], {
    height: 1.65, widthExpand: 0.44, grip: 50, cf: 1.3, faceYaw: -HALF_PI,
  }),
  S('slot_t3_right_02', 3, 'right', 1, 'anim_cling', [0.7, 0.45, -0.26], {
    height: 1.65, widthExpand: 0.44, grip: 46, cf: 1.3, faceYaw: -HALF_PI, parent: 'slot_t3_right_01',
  }),
  S('slot_t3_rear_01', 3, 'rear', 1, 'anim_cling', [0, 0.45, -1.2], {
    height: 1.6, grip: 44, cf: 1.25, faceYaw: Math.PI,
  }),
];

export const VEHICLES = {
  escooter: {
    id: 'escooter',
    name: '城市电驴',
    enName: 'E-Scooter',
    unlockLevel: 1,
    color: '#7fd8be',
    emptyMass: 95,
    topSpeed: 20.5,
    accel: 8.8,
    jumpVelocity: 5.4,
    stability: 1.25,
    wheelieBias: 1.0,
    maxCompress: 0.24,
    baseHalfWidth: 0.42,
    supportHalfWidth: 0.24,
    baseHeight: 1.15,
    length: 1.9,
    wheelCount: 2,
    driver: { seat: [0, 0.89, -0.02], scale: 0.89 },
    // 与 asset_loader 实体几何严丝合缝对应的 3D 支撑面（彻底消除悬空）
    supportSurfaces: [
      { name: 'seat', minX: -0.26, maxX: 0.26, minZ: -0.72, maxZ: 0.12, topY: 0.89 },
      { name: 'rear_rack', minX: -0.24, maxX: 0.24, minZ: -1.04, maxZ: -0.70, topY: 0.78 },
      { name: 'rear_step', minX: -0.26, maxX: 0.26, minZ: -1.14, maxZ: -0.84, topY: 0.48 },
      { name: 'front_basket', minX: -0.24, maxX: 0.24, minZ: 0.24, maxZ: 0.64, topY: 0.68 },
      { name: 'front_fender', minX: -0.20, maxX: 0.20, minZ: 0.64, maxZ: 1.02, topY: 0.56 },
      { name: 'floorboard', minX: -0.44, maxX: 0.44, minZ: -0.50, maxZ: 0.36, topY: 0.49 },
    ],
    slots: ESCOOTER_SLOTS,
  },
  moto: {
    id: 'moto',
    name: '印度超载摩托',
    enName: 'Moto',
    unlockLevel: 4,
    color: '#d64545',
    emptyMass: 150,
    topSpeed: 23,
    accel: 9.4,
    jumpVelocity: 5.2,
    stability: 1.3,
    wheelieBias: 0.85,
    maxCompress: 0.22,
    baseHalfWidth: 0.46,
    supportHalfWidth: 0.28,
    baseHeight: 1.2,
    length: 2.2,
    wheelCount: 2,
    driver: { seat: [0, 0.935, 0.35], scale: 0.89 },
    supportSurfaces: [
      { name: 'tank', minX: -0.24, maxX: 0.24, minZ: 0.44, maxZ: 0.90, topY: 1.0 },
      { name: 'saddle', minX: -0.24, maxX: 0.24, minZ: -0.86, maxZ: 0.46, topY: 0.935 },
      { name: 'rear_rack', minX: -0.28, maxX: 0.28, minZ: -1.18, maxZ: -0.76, topY: 0.8 },
      { name: 'side_pegs', minX: -0.60, maxX: 0.60, minZ: -0.52, maxZ: 0.28, topY: 0.49 },
    ],
    slots: MOTO_SLOTS,
  },
  tuktuk: {
    id: 'tuktuk',
    name: '突突三轮车',
    enName: 'Tuk-Tuk',
    unlockLevel: 7,
    color: '#f1c40f',
    emptyMass: 340,
    topSpeed: 21.0,
    accel: 8.0,
    jumpVelocity: 4.7,
    stability: 1.48,
    wheelieBias: 0.45,
    maxCompress: 0.2,
    baseHalfWidth: 0.74,
    supportHalfWidth: 0.56,
    baseHeight: 1.62,
    length: 2.6,
    wheelCount: 3,
    driver: { seat: [0, 0.86, 0.56], scale: 0.76 },
    supportSurfaces: [
      { name: 'roof', minX: -0.66, maxX: 0.66, minZ: -1.00, maxZ: 0.80, topY: 1.78 },
      { name: 'benches', minX: -0.54, maxX: 0.54, minZ: -0.78, maxZ: 0.40, topY: 0.85 },
      { name: 'side_boards', minX: -0.84, maxX: 0.84, minZ: -0.72, maxZ: 0.68, topY: 0.45 },
      { name: 'rear_bumper', minX: -0.66, maxX: 0.66, minZ: -1.36, maxZ: -0.96, topY: 0.45 },
    ],
    slots: TUKTUK_SLOTS,
  },
};

export const VEHICLE_IDS = Object.keys(VEHICLES);

export function getVehicle(id) {
  const key = id === 'truck' || id === 'pickup' ? 'tuktuk' : id;
  const v = VEHICLES[key];
  if (!v) throw new Error(`unknown vehicle: ${id}`);
  return v;
}

export function vehicleCapacity(vehicle) {
  return vehicle.slots.length;
}

export function tierCapacity(vehicle, tier) {
  return vehicle.slots.filter((s) => s.tier === tier).length;
}

export function slotById(vehicle, slotId) {
  return vehicle.slots.find((s) => s.id === slotId) ?? null;
}

/** 按 绿(T1) → 黄(T2) → 红(T3) 顺序返回可从空车依次上客的挂点序列 */
export function loadingOrder(vehicle) {
  return [1, 2, 3].flatMap((tier) => vehicle.slots.filter((s) => s.tier === tier));
}

/** 某载具在给定车型/关卡下可解锁的全部载具列表 */
export function vehiclesUnlockedAt(completedThroughLevel) {
  return VEHICLE_IDS.filter((id) => VEHICLES[id].unlockLevel <= completedThroughLevel);
}
