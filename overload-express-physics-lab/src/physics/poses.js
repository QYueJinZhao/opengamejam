// 真实 3D 刚体姿态（Pose）物理参数定义：
// 不使用假乘数查表，所有差异由真实质心高度、碰撞接触面、PD 肌肉刚度与可断裂手部抓握上限自然涌现。

export const POSES = {
  sit: {
    id: 'sit',
    label: '坐姿',
    short: '坐',
    color: '#3FE08E',
    pelvisOffsetY: 0.15,      // 骨盆球心离支撑面高度（半径 0.15m → 贴面零悬空）
    torsoLinkY: 0.30,         // 骨盆到躯干关节偏移
    torsoPitch: 0.08,         // 躯干目标前倾（rad）
    torsoRoll: 0,
    footOffsets: [
      [-0.31, -0.43, 0.12],
      [0.31, -0.43, 0.12],
    ],
    pelvisFriction: 0.90,
    footFriction: 1.05,
    muscleKp: 52,             // PD 姿势保持刚度
    muscleKd: 11,
    gripStiffness: 520,       // 手部弹簧约束刚度 (N/m)
    gripDamping: 42,
    gripBreakForce: 680,      // 单手拉断力上限 (N)
    requiresFootSupport: false,
    desc: '低重心臀部大面积贴座，急刹前滑、急弯稳健',
  },
  prone: {
    id: 'prone',
    label: '趴伏',
    short: '趴',
    color: '#4DA6FF',
    pelvisOffsetY: 0.15,
    torsoLinkY: 0.24,
    torsoPitch: 1.18,         // 水平趴伏，极低质心与极低头顶高度
    torsoRoll: 0,
    footOffsets: [
      [-0.14, -0.02, -0.34],
      [0.14, -0.02, -0.34],
    ],
    pelvisFriction: 1.35,
    footFriction: 1.25,
    muscleKp: 66,
    muscleKd: 16,
    gripStiffness: 840,
    gripDamping: 68,
    gripBreakForce: 1120,
    requiresFootSupport: false,
    desc: '极低质心与头顶高度，抗离心最强且可钻限高杆',
  },
  cling: {
    id: 'cling',
    label: '侧挂抓杠',
    short: '抱挂',
    color: '#FF8A3D',
    pelvisOffsetY: 0.43,      // 双脚踩金属侧踏板，臀部抬高至踏板上方
    torsoLinkY: 0.30,
    torsoPitch: 0.12,
    torsoRoll: 0,
    footOffsets: [
      [-0.10, -0.35, 0.06],
      [0.10, -0.35, -0.06],
    ],
    pelvisFriction: 0.60,
    footFriction: 1.25,
    muscleKp: 44,
    muscleKd: 10,
    gripStiffness: 580,
    gripDamping: 44,
    gripBreakForce: 620,
    requiresFootSupport: true,
    desc: '双脚踩侧踏板、重心外悬，产生明显单侧倾覆力矩',
  },
  stand: {
    id: 'stand',
    label: '站立扎马步',
    short: '站立',
    color: '#FF5A52',
    pelvisOffsetY: 0.46,      // 宽距扎马步站立，高质心倒立摆
    torsoLinkY: 0.32,
    torsoPitch: 0.06,
    torsoRoll: 0,
    footOffsets: [
      [-0.18, -0.38, 0.02],
      [0.18, -0.38, -0.02],
    ],
    pelvisFriction: 0.55,
    footFriction: 1.30,
    muscleKp: 42,
    muscleKd: 9.5,
    gripStiffness: 240,
    gripDamping: 24,
    gripBreakForce: 320,      // 无硬扶手/轻平衡，最怕急加速急刹与限高
    requiresFootSupport: true,
    desc: '高力臂倒立摆，急加速后仰、重砸易弹离、最怕限高杆',
  },
  side_sit: {
    id: 'side_sit',
    label: '印度侧坐',
    short: '侧坐',
    color: '#C77DFF',
    pelvisOffsetY: 0.15,
    torsoLinkY: 0.30,
    torsoPitch: 0.05,
    torsoRoll: 0.16,          // 双腿垂向右侧产生真实侧向偏心
    footOffsets: [
      [0.34, -0.48, 0.08],
      [0.36, -0.48, -0.08],
    ],
    pelvisFriction: 0.72,
    footFriction: 0.90,
    muscleKp: 48,
    muscleKd: 11,
    gripStiffness: 420,
    gripDamping: 34,
    gripBreakForce: 510,
    requiresFootSupport: false,
    desc: '双腿并拢垂向一侧，产生侧偏力矩，外弯更易滑出',
  },
};

export const POSE_LIST = Object.values(POSES);

export const ARCHETYPES = {
  driver: { id: 'driver', label: '制服司机', mass: 74, torsoR: 0.18, color: '#162A48', isDriver: true },
  normal: { id: 'normal', label: '普通乘客', mass: 64, torsoR: 0.175, color: '#3B82F6' },
  gymbro: { id: 'gymbro', label: '110kg 壮汉', mass: 110, torsoR: 0.22, color: '#8B5CF6' },
  light:  { id: 'light',  label: '55kg 瘦子', mass: 55, torsoR: 0.16, color: '#F59E0B' },
  curry:  { id: 'curry',  label: '咖喱哥', mass: 68, torsoR: 0.18, color: '#EA580C' },
  hero:   { id: 'hero',   label: '动作挤车主角', mass: 66, torsoR: 0.175, color: '#FF6338' },
};
