// 四档载具参数与 T1/T2/T3 挂点拓扑（纯逻辑，零 Three.js 依赖）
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

export function normalizeYaw(yaw) {
  let a = ((yaw ?? 0) + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  a -= Math.PI;
  // 吸附到最近的 90 度方向
  const steps = Math.round(a / HALF_PI);
  const snapped = steps * HALF_PI;
  if (Math.abs(snapped + Math.PI) < 0.01) return Math.PI;
  return snapped;
}

export function facingInfo(yaw) {
  const n = normalizeYaw(yaw);
  for (const f of FACINGS) {
    if (Math.abs(f.yaw - n) < 0.05) return f;
  }
  return FACINGS[0];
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
  S('slot_t1_01', 1, 'inside', 1, 'anim_sit', [0, 0.86, -0.38], { height: 1.8, grip: 100, cf: 0.08 }),
  S('slot_t2_squeeze_01', 2, 'rear', 1, 'anim_sit', [0, 0.8, -0.62], {
    height: 1.85, grip: 78, cf: 0.35, parent: 'slot_t1_01',
  }),
  S('slot_t2_front_01', 2, 'front', 1, 'anim_sit', [0, 0.7, 0.52], { height: 1.72, grip: 70, cf: 0.45 }),
  S('slot_t3_front_01', 3, 'front', 1, 'anim_cling', [0, 0.58, 0.94], {
    height: 1.75, widthExpand: 0.15, grip: 55, cf: 1.0, faceYaw: Math.PI,
  }),
  S('slot_t3_rear_01', 3, 'rear', 1, 'anim_cling', [0, 0.5, -1.02], {
    height: 1.55, grip: 50, cf: 1.2, parent: 'slot_t1_01',
  }),
];

const MOTO_SLOTS = [
  S('slot_t1_01', 1, 'inside', 1, 'anim_sit', [0, 0.91, 0.015], { height: 1.85, grip: 100, cf: 0.08 }),
  S('slot_t1_02', 1, 'inside', 1, 'anim_sit', [0, 0.82, -0.35], { height: 1.85, grip: 100, cf: 0.1 }),
  S('slot_t2_squeeze_01', 2, 'rear', 1, 'anim_sit', [0, 0.84, -0.68], {
    height: 1.9, grip: 78, cf: 0.4, parent: 'slot_t1_02',
  }),
  S('slot_t2_front_01', 2, 'front', 1, 'anim_cling', [0, 0.86, 0.84], { height: 1.7, grip: 65, cf: 0.7 }),
  S('slot_t2_shoulder_01', 2, 'shoulder', 2, 'anim_sit', [0, 1.6, -0.35], {
    height: 2.55, grip: 75, cf: 0.9, parent: 'slot_t1_02',
  }),
  S('slot_t3_left_01', 3, 'left', 1, 'anim_cling', [-0.5, 0.52, 0], {
    height: 1.65, widthExpand: 0.42, grip: 50, cf: 1.3, faceYaw: HALF_PI, parent: 'slot_t1_01',
  }),
  S('slot_t3_right_01', 3, 'right', 1, 'anim_cling', [0.5, 0.52, 0], {
    height: 1.65, widthExpand: 0.42, grip: 50, cf: 1.3, faceYaw: -HALF_PI, parent: 'slot_t1_01',
  }),
  S('slot_t3_rear_01', 3, 'rear', 1, 'anim_cling', [0, 0.78, -1.02], {
    height: 1.62, grip: 45, cf: 1.25, parent: 'slot_t1_02',
  }),
];

const TUKTUK_SLOTS = [
  S('slot_t1_01', 1, 'inside', 1, 'anim_sit', [-0.32, 0.81, 0.12], { height: 1.75, grip: 100, cf: 0.08 }),
  S('slot_t1_02', 1, 'inside', 1, 'anim_sit', [0.32, 0.81, 0.12], { height: 1.75, grip: 100, cf: 0.08 }),
  S('slot_t1_03', 1, 'inside', 1, 'anim_sit', [-0.32, 0.81, -0.44], { height: 1.75, grip: 100, cf: 0.1 }),
  S('slot_t1_04', 1, 'inside', 1, 'anim_sit', [0.32, 0.81, -0.44], { height: 1.75, grip: 100, cf: 0.1 }),
  S('slot_t2_roof_01', 2, 'roof', 1, 'anim_cling', [-0.3, 1.66, 0.18], { height: 2.0, grip: 76, cf: 0.8 }),
  S('slot_t2_roof_02', 2, 'roof', 1, 'anim_cling', [0.3, 1.66, 0.18], { height: 2.0, grip: 76, cf: 0.8 }),
  S('slot_t2_shoulder_01', 2, 'shoulder', 2, 'anim_sit', [-0.3, 2.12, 0.18], {
    height: 2.55, grip: 70, cf: 1.0, parent: 'slot_t2_roof_01',
  }),
  S('slot_t2_shoulder_02', 2, 'shoulder', 2, 'anim_sit', [0.3, 2.12, 0.18], {
    height: 2.55, grip: 70, cf: 1.0, parent: 'slot_t2_roof_02',
  }),
  S('slot_t3_left_01', 3, 'left', 1, 'anim_cling', [-0.68, 0.55, 0.42], {
    height: 1.65, widthExpand: 0.44, grip: 50, cf: 1.3, faceYaw: HALF_PI,
  }),
  S('slot_t3_left_02', 3, 'left', 1, 'anim_cling', [-0.68, 0.55, -0.28], {
    height: 1.65, widthExpand: 0.44, grip: 46, cf: 1.3, faceYaw: HALF_PI, parent: 'slot_t3_left_01',
  }),
  S('slot_t3_right_01', 3, 'right', 1, 'anim_cling', [0.68, 0.55, 0.42], {
    height: 1.65, widthExpand: 0.44, grip: 50, cf: 1.3, faceYaw: -HALF_PI,
  }),
  S('slot_t3_right_02', 3, 'right', 1, 'anim_cling', [0.68, 0.55, -0.28], {
    height: 1.65, widthExpand: 0.44, grip: 46, cf: 1.3, faceYaw: -HALF_PI, parent: 'slot_t3_right_01',
  }),
  S('slot_t3_rear_01', 3, 'rear', 1, 'anim_cling', [0, 0.58, -1.28], {
    height: 1.6, grip: 44, cf: 1.25, faceYaw: Math.PI,
  }),
];

const TRUCK_SLOTS = [
  S('slot_t1_01', 1, 'inside', 1, 'anim_sit', [0.36, 1.02, 0.84], { height: 1.95, grip: 100, cf: 0.08 }),
  S('slot_t1_02', 1, 'inside', 1, 'anim_sit', [0, 1.06, -0.79], { height: 1.95, grip: 100, cf: 0.08 }),
  S('slot_t1_03', 1, 'inside', 1, 'anim_sit', [-0.66, 0.86, -0.42], { height: 1.9, grip: 100, cf: 0.1 }),
  S('slot_t1_04', 1, 'inside', 1, 'anim_sit', [-0.22, 0.86, -0.42], { height: 1.9, grip: 100, cf: 0.1 }),
  S('slot_t1_05', 1, 'inside', 1, 'anim_sit', [0.22, 0.86, -0.42], { height: 1.9, grip: 100, cf: 0.1 }),
  S('slot_t1_06', 1, 'inside', 1, 'anim_sit', [0.66, 0.86, -0.42], { height: 1.9, grip: 100, cf: 0.1 }),
  S('slot_t2_squeeze_01', 2, 'rear', 1, 'anim_cling', [-0.58, 0.86, -1.12], {
    height: 2.45, grip: 74, cf: 0.7, parent: 'slot_t1_03',
  }),
  S('slot_t2_squeeze_02', 2, 'rear', 1, 'anim_cling', [0, 0.86, -1.12], {
    height: 2.45, grip: 74, cf: 0.7, parent: 'slot_t1_04',
  }),
  S('slot_t2_squeeze_03', 2, 'rear', 1, 'anim_cling', [0.58, 0.86, -1.12], {
    height: 2.45, grip: 74, cf: 0.7, parent: 'slot_t1_05',
  }),
  S('slot_t2_roof_01', 2, 'roof', 1, 'anim_cling', [-0.35, 1.8, 0.30], { height: 2.05, grip: 72, cf: 0.85 }),
  S('slot_t2_roof_02', 2, 'roof', 1, 'anim_cling', [0.35, 1.8, 0.88], { height: 2.05, grip: 72, cf: 0.85 }),
  S('slot_t2_shoulder_01', 2, 'shoulder', 2, 'anim_sit', [0.35, 2.28, 0.88], {
    height: 2.72, grip: 68, cf: 1.05, parent: 'slot_t2_roof_02',
  }),
  S('slot_t3_left_01', 3, 'left', 1, 'anim_cling', [-1.0, 0.74, 0.2], {
    height: 1.7, widthExpand: 0.46, grip: 50, cf: 1.3, faceYaw: HALF_PI,
  }),
  S('slot_t3_left_02', 3, 'left', 1, 'anim_cling', [-1.0, 0.74, -0.8], {
    height: 1.7, widthExpand: 0.46, grip: 46, cf: 1.3, faceYaw: HALF_PI, parent: 'slot_t3_left_01',
  }),
  S('slot_t3_right_01', 3, 'right', 1, 'anim_cling', [1.0, 0.74, 0.2], {
    height: 1.7, widthExpand: 0.46, grip: 50, cf: 1.3, faceYaw: -HALF_PI,
  }),
  S('slot_t3_right_02', 3, 'right', 1, 'anim_cling', [1.0, 0.74, -0.8], {
    height: 1.7, widthExpand: 0.46, grip: 46, cf: 1.3, faceYaw: -HALF_PI, parent: 'slot_t3_right_01',
  }),
  S('slot_t3_rear_01', 3, 'rear', 1, 'anim_cling', [-0.35, 0.72, -1.88], {
    height: 1.65, grip: 44, cf: 1.25, faceYaw: Math.PI,
  }),
  S('slot_t3_rear_02', 3, 'rear', 1, 'anim_cling', [0.35, 0.72, -1.88], {
    height: 1.65, grip: 44, cf: 1.25, faceYaw: Math.PI,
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
    baseHeight: 1.15,
    length: 1.9,
    wheelCount: 2,
    driver: { seat: [0, 0.89, -0.02], scale: 0.89 },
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
    baseHeight: 1.2,
    length: 2.2,
    wheelCount: 2,
    driver: { seat: [0, 0.93, 0.35], scale: 0.89 },
    slots: MOTO_SLOTS,
  },
  tuktuk: {
    id: 'tuktuk',
    name: '突突三轮车',
    enName: 'Tuk-Tuk',
    unlockLevel: 7,
    color: '#f1c40f',
    emptyMass: 340,
    topSpeed: 19.5,
    accel: 7.6,
    jumpVelocity: 4.6,
    stability: 1.45,
    wheelieBias: 0.45,
    maxCompress: 0.2,
    baseHalfWidth: 0.74,
    baseHeight: 1.62,
    length: 2.6,
    wheelCount: 3,
    driver: { seat: [0, 0.85, 0.56], scale: 0.76 },
    slots: TUKTUK_SLOTS,
  },
  truck: {
    id: 'truck',
    name: '敞篷皮卡',
    enName: 'Pickup',
    unlockLevel: 13,
    color: '#f4a261',
    emptyMass: 780,
    topSpeed: 22,
    accel: 8.0,
    jumpVelocity: 4.4,
    stability: 1.7,
    wheelieBias: 0.2,
    maxCompress: 0.18,
    baseHalfWidth: 1.02,
    baseHeight: 1.72,
    length: 4.6,
    wheelCount: 4,
    driver: { seat: [-0.4, 1.03, 0.84], scale: 0.84 },
    slots: TRUCK_SLOTS,
  },
};

export const VEHICLE_IDS = Object.keys(VEHICLES);

export function getVehicle(id) {
  const v = VEHICLES[id];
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
