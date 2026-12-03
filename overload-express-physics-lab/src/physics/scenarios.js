// 12 个标准化真实 3D 物理测试场景：
// 单体 Pose 对比矩阵 P1–P6（支持实时切换 坐/趴/抱挂/站立/侧坐）
// 多人 Pose 耦合交互矩阵 M1–M6（零穿透抱腰、并排勾肩配平、叠罗汉承重、三人串联反冲、偏重倾覆、自由刚体挤车）

import { POSES } from './poses.js';

function poseSpawnAnchor(poseId, side = 1) {
  if (poseId === 'cling') {
    return { localPos: [side * 0.48, 0.48, -0.18], gripMode: 'chassis' };
  }
  if (poseId === 'stand') {
    return { localPos: [0, 0.93, -0.28], gripMode: 'chassis' };
  }
  if (poseId === 'prone') {
    return { localPos: [0, 0.93, -0.26], gripMode: 'chassis' };
  }
  if (poseId === 'side_sit') {
    return { localPos: [0.06, 0.93, -0.28], gripMode: 'chassis' };
  }
  return { localPos: [0, 0.93, -0.26], gripMode: 'chassis' };
}

export const SCENARIOS = [
  // ================= 单体 Pose 测试矩阵 P1–P6 =================
  {
    id: 'P1',
    group: 'single',
    code: 'P1',
    title: '重力落位零悬空',
    short: 'P1 落位零悬空',
    allowPoseSwitch: true,
    defaultPose: 'sit',
    summary: '从支撑面上方 +0.25m 纯重力自由释放，验证所有 Pose 落位后严格贴合车座/踏板且 0 悬空。',
    expectation: '自由落体后触面法向力 Fn > 0，悬空误差 ≤ 10mm，车体避震同步下压。',
    setup(lab, { poseId = 'sit' } = {}) {
      lab.resetWorld();
      const sp = poseSpawnAnchor(poseId);
      lab.spawnRider({
        id: 'tester',
        label: `测试者(${POSES[poseId]?.short ?? poseId})`,
        archetype: 'normal',
        pose: poseId,
        localPos: sp.localPos,
        dropHeight: 0.25,
        gripMode: poseId === 'cling' ? 'chassis' : 'none',
      });
    },
  },
  {
    id: 'P2',
    group: 'single',
    code: 'P2',
    title: '急加速后仰对照',
    short: 'P2 急加速后仰',
    allowPoseSwitch: true,
    defaultPose: 'stand',
    summary: '施加 +9.5 m/s² 急加速冲量，观察高质心站立倒立摆剧烈后仰 vs 坐姿/趴伏稳态贴合。',
    expectation: '站立后仰角度最大且最易脱手；趴伏几乎不后仰。可切换 Pose 对比实测倾角。',
    setup(lab, { poseId = 'stand', autoTrigger = true } = {}) {
      lab.resetWorld();
      lab.spawnRider({
        id: 'driver',
        label: '制服司机',
        archetype: 'driver',
        pose: 'sit',
        localPos: [0, 0.93, 0.22],
        gripMode: 'driver_bars',
      });
      const sp = poseSpawnAnchor(poseId);
      lab.spawnRider({
        id: 'tester',
        label: `测试者(${POSES[poseId]?.short ?? poseId})`,
        archetype: 'normal',
        pose: poseId,
        localPos: [sp.localPos[0], sp.localPos[1], poseId === 'cling' ? -0.26 : -0.44],
        gripMode: sp.gripMode,
      });
      if (autoTrigger) {
        lab.step(0.35);
        lab.triggerExcitation('accel', { strength: 9.5, duration: 1.8 });
      }
    },
  },
  {
    id: 'P3',
    group: 'single',
    code: 'P3',
    title: '急刹前冲对照',
    short: 'P3 急刹前冲',
    allowPoseSwitch: true,
    defaultPose: 'sit',
    summary: '18 m/s 高速行驶触发 -14 m/s² 急刹，验证无扶手高重心前扑与坐姿碰撞阻挡。',
    expectation: '站立前冲幅度最大、最易脱手前甩；坐姿与趴伏依靠低质心与躯干摩擦力稳住。',
    setup(lab, { poseId = 'sit', autoTrigger = true } = {}) {
      lab.resetWorld();
      const sp = poseSpawnAnchor(poseId);
      lab.spawnRider({
        id: 'tester',
        label: `测试者(${POSES[poseId]?.short ?? poseId})`,
        archetype: 'normal',
        pose: poseId,
        localPos: sp.localPos,
        gripMode: sp.gripMode,
      });
      if (autoTrigger) {
        lab.step(0.35);
        lab.triggerExcitation('brake', { initialSpeed: 18, decel: 14, duration: 1.6 });
      }
    },
  },
  {
    id: 'P4',
    group: 'single',
    code: 'P4',
    title: '阶梯离心甩飞扫描',
    short: 'P4 离心甩飞排序',
    allowPoseSwitch: true,
    defaultPose: 'stand',
    summary: '横向加速度从 4 → 26 m/s² 连续攀升，实测不同 Pose 真实手部拉力飙红→断键→布娃娃甩飞的阈值排序。',
    expectation: '真实物理甩飞先后：站立 / 侧坐 / 侧挂 先于 坐姿，趴伏抗离心极限最高。',
    setup(lab, { poseId = 'stand', autoTrigger = true } = {}) {
      lab.resetWorld();
      const sp = poseSpawnAnchor(poseId);
      lab.spawnRider({
        id: 'tester',
        label: `测试者(${POSES[poseId]?.short ?? poseId})`,
        archetype: 'normal',
        pose: poseId,
        localPos: sp.localPos,
        gripMode: sp.gripMode,
      });
      if (autoTrigger) {
        lab.step(0.35);
        lab.triggerExcitation('centrifugal_ramp', { duration: 4.5, maxLat: 26 });
      }
    },
  },
  {
    id: 'P5',
    group: 'single',
    code: 'P5',
    title: '跳台重砸弹跳',
    short: 'P5 跳台重砸',
    allowPoseSwitch: true,
    defaultPose: 'stand',
    summary: '整车以 vy = 4.6 m/s 腾空起跳并重力砸回柏油路，验证失重离面→避震压底→反弹冲击。',
    expectation: '腾空期间接触力归零，落地重砸时避震明显下沉，站立最易因脚底离板失衡。',
    setup(lab, { poseId = 'stand', autoTrigger = true } = {}) {
      lab.resetWorld();
      const sp = poseSpawnAnchor(poseId);
      lab.spawnRider({
        id: 'tester',
        label: `测试者(${POSES[poseId]?.short ?? poseId})`,
        archetype: 'normal',
        pose: poseId,
        localPos: sp.localPos,
        gripMode: sp.gripMode,
      });
      if (autoTrigger) {
        lab.step(0.35);
        lab.triggerExcitation('bump_jump', { jumpVel: 4.6 });
      }
    },
  },
  {
    id: 'P6',
    group: 'single',
    code: 'P6',
    title: '限高横杆刚体撞击',
    short: 'P6 限高杆撞击',
    allowPoseSwitch: true,
    defaultPose: 'stand',
    summary: '前方固定 y = 1.98m 红白实心限高杆，15 m/s 冲过：站立头胸实打实撞杆甩飞，切「趴伏」轻松贴座钻过！',
    expectation: '站立头顶 > 2.0m 触发真实刚体撞击脱落；切换「趴伏」头顶 < 1.8m 安全无伤通过。',
    setup(lab, { poseId = 'stand', autoTrigger = true } = {}) {
      lab.resetWorld();
      const sp = poseSpawnAnchor(poseId);
      lab.spawnRider({
        id: 'tester',
        label: `测试者(${POSES[poseId]?.short ?? poseId})`,
        archetype: 'normal',
        pose: poseId,
        localPos: sp.localPos,
        gripMode: sp.gripMode,
      });
      if (autoTrigger) {
        lab.step(0.35);
        lab.triggerExcitation('height_bar', { bottomY: 1.74, zPos: 8.5, speed: 15 });
      } else {
        lab.spawnHeightBar(1.74, 8.5);
      }
    },
  },

  // ================= 多人 Pose 物理耦合矩阵 M1–M6 =================
  {
    id: 'M1',
    group: 'multi',
    code: 'M1',
    title: '前后抱腰零穿透传力',
    short: 'M1 前后抱腰传力',
    allowPoseSwitch: false,
    defaultPose: 'sit',
    summary: '制服司机抓车把 + 后座乘客「双手绕壳抱腰」约束，躯干硬壳刚体互斥；点急刹/急弯观察真实双向传力。',
    expectation: '两躯干表面最小净距 ≥ 0mm 零穿胸；后座拉力实时反作用在司机躯干上，急刹不会穿模叠加。',
    setup(lab) {
      lab.resetWorld();
      lab.spawnRider({
        id: 'driver',
        label: '制服司机',
        archetype: 'driver',
        pose: 'sit',
        localPos: [0, 0.93, 0.22],
        gripMode: 'driver_bars',
      });
      lab.spawnRider({
        id: 'rear',
        label: '抱腰乘客',
        archetype: 'normal',
        pose: 'sit',
        localPos: [0, 0.93, -0.24],
        gripMode: 'waist_hug',
        gripTargetId: 'driver',
      });
    },
  },
  {
    id: 'M2',
    group: 'multi',
    code: 'M2',
    title: '并排勾肩抱团配平',
    short: 'M2 并排勾肩配平',
    allowPoseSwitch: false,
    defaultPose: 'cling',
    summary: '司机 + 左右双侧挂乘客（内手互勾司机/同伴肩膀、外手抓护杠），两侧配平车体直立；点「剪断末位抓手」看瞬间失衡歪车！',
    expectation: '双侧对称时车身倾角 |Roll| < 4°；剪断一侧抓手脱落瞬间，车身立刻向保留侧真实歪斜。',
    setup(lab) {
      lab.resetWorld();
      lab.spawnRider({
        id: 'driver',
        label: '制服司机',
        archetype: 'driver',
        pose: 'sit',
        localPos: [0, 0.93, 0.22],
        gripMode: 'driver_bars',
      });
      lab.spawnRider({
        id: 'left_cling',
        label: '左侧挂乘客',
        archetype: 'normal',
        pose: 'cling',
        localPos: [-0.48, 0.48, -0.16],
        gripMode: 'shoulder_hug',
        gripTargetId: 'driver',
      });
      lab.spawnRider({
        id: 'right_cling',
        label: '右侧挂乘客',
        archetype: 'normal',
        color: '#EA580C',
        pose: 'cling',
        localPos: [0.48, 0.48, -0.16],
        gripMode: 'shoulder_hug',
        gripTargetId: 'driver',
      });
    },
  },
  {
    id: 'M3',
    group: 'multi',
    code: 'M3',
    title: '叠罗汉骑肩承重',
    short: 'M3 叠罗汉骑肩',
    allowPoseSwitch: false,
    defaultPose: 'sit',
    summary: '下层坐姿稳坐车座，上层乘客纯重力压在下层双肩并双手扶头；实时观察避震额外下沉与剪断下层时的连环重力坍塌。',
    expectation: '叠罗汉整体质心显著抬高且避震下压更深；点击「剪断/踢走下层」时上层失去支撑自然跌落。',
    setup(lab) {
      lab.resetWorld();
      lab.spawnRider({
        id: 'driver',
        label: '制服司机',
        archetype: 'driver',
        pose: 'sit',
        localPos: [0, 0.93, 0.24],
        gripMode: 'driver_bars',
      });
      lab.spawnRider({
        id: 'lower',
        label: '下层承重座',
        archetype: 'normal',
        pose: 'sit',
        localPos: [0, 0.93, -0.26],
        gripMode: 'waist_hug',
        gripTargetId: 'driver',
      });
      lab.spawnRider({
        id: 'upper',
        label: '上层骑肩者',
        archetype: 'light',
        pose: 'sit',
        localPos: [0, 1.62, -0.28],
        gripMode: 'piggyback',
        gripTargetId: 'lower',
      });
    },
  },
  {
    id: 'M4',
    group: 'multi',
    code: 'M4',
    title: '三人串联人链反冲',
    short: 'M4 三人串联人链',
    allowPoseSwitch: false,
    defaultPose: 'sit',
    summary: '司机 ← 乘客A(抱司机) ← 乘客B(抱A) ← 尾架乘客C(抱B)，形成真实多级串联力链；触发急弯或剪断C观察拉力级联传导。',
    expectation: '末位乘客C受力通过人链逐级向B与A传导，最尾端拉力峰值最高、最先断键脱离。',
    setup(lab) {
      lab.resetWorld();
      lab.spawnRider({
        id: 'driver',
        label: '制服司机',
        archetype: 'driver',
        pose: 'sit',
        localPos: [0, 0.93, 0.28],
        gripMode: 'driver_bars',
      });
      lab.spawnRider({
        id: 'chain_a',
        label: '链节A(抱司机)',
        archetype: 'normal',
        pose: 'sit',
        localPos: [0, 0.93, -0.14],
        gripMode: 'waist_hug',
        gripTargetId: 'driver',
      });
      lab.spawnRider({
        id: 'chain_b',
        label: '链节B(抱A)',
        archetype: 'curry',
        pose: 'sit',
        localPos: [0, 0.93, -0.56],
        gripMode: 'waist_hug',
        gripTargetId: 'chain_a',
      });
      lab.spawnRider({
        id: 'chain_c',
        label: '末位C(尾架抱B)',
        archetype: 'light',
        pose: 'sit',
        localPos: [0, 0.82, -0.98],
        gripMode: 'waist_hug',
        gripTargetId: 'chain_b',
      });
    },
  },
  {
    id: 'M5',
    group: 'multi',
    code: 'M5',
    title: '110kg 壮汉 vs 55kg 瘦子',
    short: 'M5 110kg偏重倾覆',
    allowPoseSwitch: false,
    defaultPose: 'cling',
    summary: '左侧挂载 110kg 肌肉壮汉、右侧挂载 55kg 瘦子（2:1 真实质量不对称），直接测量车身向壮汉一侧的真实重力倾覆角。',
    expectation: '无需任何作弊脚本，两轮车因左侧多出 55kg 力矩自然向左压歪 6°–18°，急弯更易翻车。',
    setup(lab) {
      lab.resetWorld();
      lab.spawnRider({
        id: 'driver',
        label: '制服司机',
        archetype: 'driver',
        pose: 'sit',
        localPos: [0, 0.93, 0.22],
        gripMode: 'driver_bars',
      });
      lab.spawnRider({
        id: 'heavy_l',
        label: '左侧 110kg 壮汉',
        archetype: 'gymbro',
        pose: 'cling',
        localPos: [-0.52, 0.48, -0.18],
        gripMode: 'shoulder_hug',
        gripTargetId: 'driver',
      });
      lab.spawnRider({
        id: 'light_r',
        label: '右侧 55kg 瘦子',
        archetype: 'light',
        pose: 'cling',
        localPos: [0.50, 0.48, -0.18],
        gripMode: 'shoulder_hug',
        gripTargetId: 'driver',
      });
    },
  },
  {
    id: 'M6',
    group: 'multi',
    code: 'M6',
    title: '自由刚体动作跳车抱人',
    short: 'M6 自由跳车抱人',
    allowPoseSwitch: false,
    defaultPose: 'sit',
    summary: '车上坐着司机与乘客，你操控地面上的橙衣自由刚体角色：WASD 跑位、Space 起跳扑车、E 键实时创建真实「抱腰/勾肩」抓握！',
    expectation: '自由刚体碰撞真实推挤车上乘客而不重叠，按 E 吸附后触发急弯即可真实挂在车上扛离心力。',
    setup(lab) {
      lab.resetWorld();
      lab.spawnRider({
        id: 'driver',
        label: '制服司机',
        archetype: 'driver',
        pose: 'sit',
        localPos: [0, 0.93, 0.24],
        gripMode: 'driver_bars',
      });
      lab.spawnRider({
        id: 'npc_rear',
        label: '车上乘客',
        archetype: 'normal',
        pose: 'sit',
        localPos: [0, 0.93, -0.24],
        gripMode: 'waist_hug',
        gripTargetId: 'driver',
      });
      lab.spawnRider({
        id: 'hero',
        label: '可操控主角(WASD/Space/E)',
        archetype: 'hero',
        pose: 'stand',
        localPos: [1.15, 0.0, -0.22],
        yaw: -Math.PI * 0.5,
        gripMode: 'none',
        controllable: true,
        freeMode: true,
      });
    },
  },
];

export const SCENARIO_MAP = Object.fromEntries(SCENARIOS.map((s) => [s.id, s]));
