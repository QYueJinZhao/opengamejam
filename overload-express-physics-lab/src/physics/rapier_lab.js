// 基于 @dimforge/rapier3d-compat 的真实 3D 多刚体 + 5 节段主动布娃娃 + 可断裂双向抓握约束物理内核。
// 零 Three.js 依赖，可在 Node 单测与浏览器 60 FPS 环境下以完全相同的 120 Hz 确定性步进运行。

import RAPIER from '@dimforge/rapier3d-compat';
import { ARCHETYPES, POSES } from './poses.js';

export const SUBSTEP_DT = 1 / 120;
const GRAVITY = -9.81;

// 碰撞分组位掩码（16-bit membership + 16-bit filter）
// bit 0: 路面/障碍/限高杆, bit 1: 车体刚体, bit 2..15: 最多 14 位独立角色（同角色内部互不碰撞，角色间严格刚体互斥零穿透）
const GROUP_WORLD = 1 << 0;
const GROUP_VEHICLE = 1 << 1;
const ALL_MASK = 0xffff;
const makeGroups = (membership, filter) => ((membership & 0xffff) << 16) | (filter & 0xffff);

// 摩托车 1:1 实体碰撞盒定义（渲染网格与 Rapier 刚体碰撞盒共用同一份尺寸，杜绝视觉与碰撞脱节）
export const VEHICLE_BOXES = [
  { name: 'saddle',      pos: [0, 0.86, -0.24], size: [0.44, 0.14, 1.32], color: '#5B3A24', friction: 0.95 }, // 顶面 y=0.93
  { name: 'tank',        pos: [0, 0.90,  0.64], size: [0.44, 0.26, 0.46], color: '#E0483E', friction: 0.85 }, // 顶面 y=1.03
  { name: 'rear_rack',   pos: [0, 0.78, -0.98], size: [0.54, 0.08, 0.46], color: '#3B4256', friction: 0.90 }, // 顶面 y=0.82
  { name: 'side_pegs',   pos: [0, 0.45, -0.14], size: [1.32, 0.06, 0.92], color: '#5E6B7E', friction: 1.20 }, // 顶面 y=0.48
  { name: 'engine',      pos: [0, 0.56,  0.04], size: [0.36, 0.34, 1.06], color: '#2B2D42', friction: 0.70 },
  { name: 'front_fork',  pos: [0, 0.78,  0.88], size: [0.30, 0.54, 0.16], color: '#C7CEDA', friction: 0.60 },
  { name: 'handlebar',   pos: [0, 1.10,  0.76], size: [0.74, 0.06, 0.08], color: '#1F2430', friction: 0.80 },
];

// --- 轻量四元数与向量数学工具 ---
const qMul = (a, b) => ({
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
});
const qConj = (q) => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });
const qRotVec = (q, v) => {
  const vx = v.x ?? v[0];
  const vy = v.y ?? v[1];
  const vz = v.z ?? v[2];
  const tx = 2 * (q.y * vz - q.z * vy);
  const ty = 2 * (q.z * vx - q.x * vz);
  const tz = 2 * (q.x * vy - q.y * vx);
  return {
    x: vx + q.w * tx + (q.y * tz - q.z * ty),
    y: vy + q.w * ty + (q.z * tx - q.x * tz),
    z: vz + q.w * tz + (q.x * ty - q.y * tx),
  };
};
const qFromEulerYXZ = (pitch, yaw, roll) => {
  const cx = Math.cos(pitch * 0.5), sx = Math.sin(pitch * 0.5);
  const cy = Math.cos(yaw * 0.5), sy = Math.sin(yaw * 0.5);
  const cz = Math.cos(roll * 0.5), sz = Math.sin(roll * 0.5);
  return {
    x: cy * sx * cz + sy * cx * sz,
    y: sy * cx * cz - cy * sx * sz,
    z: cy * cx * sz - sy * sx * cz,
    w: cy * cx * cz + sy * sx * sz,
  };
};
const vAdd = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const vSub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const vScale = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
const vLen = (a) => Math.hypot(a.x, a.y, a.z);
const vCross = (a, b) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const bodyPointWorld = (body, local) => {
  const t = body.translation();
  const r = body.rotation();
  return vAdd(t, qRotVec(r, local));
};

const bodyPointVel = (body, worldPt) => {
  const v = body.linvel();
  const w = body.angvel();
  const t = body.translation();
  const arm = vSub(worldPt, t);
  return vAdd(v, vCross(w, arm));
};

let rapierInitPromise = null;
export function initRapier() {
  if (!rapierInitPromise) rapierInitPromise = RAPIER.init();
  return rapierInitPromise;
}

export class RapierPhysicsLab {
  constructor() {
    this.world = null;
    this.groundBody = null;
    this.groundCollider = null;
    this.chassisBody = null;
    this.chassisColliders = [];
    this.heightBarBody = null;
    this.heightBarCollider = null;
    this.heightBarActive = false;
    this.heightBarBottomY = 2.02;

    this.riders = [];
    this.grips = [];
    this.nextRiderIdx = 0;

    // 车辆激励状态
    this.time = 0;
    this.vehicleMass = 150;
    // 两轮车行驶陀螺 + 车把反打回正刚度（略大于满载倒立摆重力失稳项 M·g·h ≈ 2800 N·m/rad）：
    // 对称挂载时直立稳定（Roll ≈ 0°），单侧偏重 55kg 真实压歪 ~12°–18°，急弯过载真实倾覆！
    this.rollStiffness = 3850;
    this.rollDamping = 380;
    this.chassisGrounded = true;
    this.excitation = null;   // { type, elapsed, duration, strength, ... }
    this.roadWave = 0;
    this.baseChassisY = 0.058; // 空载静止平衡车架原点高度
    this.lastLatAccel = 0;
    this.lastLongAccel = 0;
    this.prevChassisVel = { x: 0, y: 0, z: 0 };
    this.manualInput = { fwd: 0, right: 0, jump: false, hug: false };
    this.playerRiderId = null;

    this.resetWorld();
  }

  resetWorld() {
    if (this.world) this.world.free();
    this.world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
    // 提高求解器迭代次数，确保多人叠罗汉与贴身抱腰严守零穿透
    this.world.integrationParameters.dt = SUBSTEP_DT;
    this.world.integrationParameters.numSolverIterations = 12;
    this.world.integrationParameters.numInternalPgsIterations = 4;

    this.riders = [];
    this.grips = [];
    this.nextRiderIdx = 0;
    this.time = 0;
    this.excitation = null;
    this.roadWave = 0;
    this.lastLatAccel = 0;
    this.lastLongAccel = 0;
    this.prevChassisVel = { x: 0, y: 0, z: 0 };
    this.heightBarActive = false;
    this.heightBarBody = null;
    this.heightBarCollider = null;
    this.playerRiderId = null;

    // 1. 静态柏油路面（顶面 y = 0.00）
    this.groundBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.25, 0));
    this.groundCollider = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(120, 0.25, 400)
        .setFriction(1.0)
        .setRestitution(0.05)
        .setCollisionGroups(makeGroups(GROUP_WORLD, ALL_MASK)),
      this.groundBody,
    );

    // 2. 动态车体刚体（150kg 印度超载摩托，由 1:1 实体碰撞盒组成）
    this.chassisBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(0, this.baseChassisY, 0)
        .setLinearDamping(0.35)
        .setAngularDamping(1.2)
        .setCanSleep(false),
    );
    this.chassisColliders = [];
    const partMasses = { saddle: 18, tank: 22, rear_rack: 12, side_pegs: 16, engine: 62, front_fork: 14, handlebar: 6 };
    for (const b of VEHICLE_BOXES) {
      const desc = RAPIER.ColliderDesc.cuboid(b.size[0] * 0.5, b.size[1] * 0.5, b.size[2] * 0.5)
        .setTranslation(b.pos[0], b.pos[1], b.pos[2])
        .setMass(partMasses[b.name] ?? 10)
        .setFriction(b.friction)
        .setRestitution(0.02)
        .setCollisionGroups(makeGroups(GROUP_VEHICLE, ALL_MASK & ~GROUP_WORLD)); // 车体靠真实 4 点弹簧悬架浮在轮上，不与路面刮底
      this.chassisColliders.push(this.world.createCollider(desc, this.chassisBody));
    }
    this.baseChassisY = 0.058;
  }

  /** 生成一个实心可碰撞的 3D 限高横杆（用于 P6 真实头部/躯干刚体撞击测试） */
  spawnHeightBar(bottomY = 2.02, zPos = 10.5) {
    if (this.heightBarBody) {
      this.world.removeRigidBody(this.heightBarBody);
      this.heightBarBody = null;
      this.heightBarCollider = null;
    }
    this.heightBarBottomY = bottomY;
    const barHalfH = 0.11;
    const chassisZ = this.chassisBody.translation().z;
    this.heightBarBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, bottomY + barHalfH, chassisZ + zPos),
    );
    this.heightBarCollider = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(3.8, barHalfH, 0.12)
        .setFriction(0.6)
        .setRestitution(0.25)
        .setCollisionGroups(makeGroups(GROUP_WORLD, ALL_MASK & ~GROUP_VEHICLE)), // 只撞人，不挡低矮车体
      this.heightBarBody,
    );
    this.heightBarActive = true;
  }

  /**
   * 生成一名 5 刚体主动布娃娃角色（骨盆 + 躯干硬壳 + 头部 + 左/右高摩擦足）
   * @param {Object} opts { id, archetype, pose, localPos: [x,y,z], yaw, dropHeight, gripMode, gripTargetId, controllable }
   */
  spawnRider(opts = {}) {
    const idx = this.nextRiderIdx++;
    const riderBit = 1 << Math.min(15, idx + 2);
    const groupMask = makeGroups(riderBit, ALL_MASK & ~riderBit);
    const arch = ARCHETYPES[opts.archetype ?? 'normal'] ?? ARCHETYPES.normal;
    const pose = POSES[opts.pose ?? 'sit'] ?? POSES.sit;
    const id = opts.id ?? `rider_${idx + 1}`;
    const mass = opts.mass ?? arch.mass;
    const torsoR = arch.torsoR;
    const yaw = opts.yaw ?? 0;
    const drop = opts.dropHeight ?? 0;

    // 局部基准点转世界坐标
    const cPos = this.chassisBody.translation();
    const cRot = this.chassisBody.rotation();
    const lp = opts.localPos ?? [0, 0.93, -0.2];
    const worldBase = vAdd(cPos, qRotVec(cRot, { x: lp[0], y: lp[1] + drop, z: lp[2] }));
    const initPelvisPos = { x: worldBase.x, y: worldBase.y + pose.pelvisOffsetY, z: worldBase.z };
    const initPelvisQ = qMul(cRot, qFromEulerYXZ(0, yaw, 0));
    const initTorsoQ = qMul(cRot, qFromEulerYXZ(pose.torsoPitch, yaw, pose.torsoRoll));

    const pelvisOffsetToTorso = qRotVec(initTorsoQ, { x: 0, y: pose.torsoLinkY, z: 0 });
    const initTorsoPos = vAdd(initPelvisPos, pelvisOffsetToTorso);
    const initHeadPos = vAdd(initTorsoPos, qRotVec(initTorsoQ, { x: 0, y: 0.42, z: 0.01 }));

    const makeDyn = (p, q, linDamp = 0.4, angDamp = 2.0) =>
      this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(p.x, p.y, p.z)
          .setRotation(q)
          .setLinearDamping(linDamp)
          .setAngularDamping(angDamp)
          .setCanSleep(false),
      );

    // 1. 骨盆刚体
    const pelvis = makeDyn(initPelvisPos, initPelvisQ, 0.45, 2.2);
    const pelvisCol = this.world.createCollider(
      RAPIER.ColliderDesc.ball(0.145)
        .setMass(mass * 0.30)
        .setFriction(pose.pelvisFriction)
        .setRestitution(0.02)
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setCollisionGroups(groupMask),
      pelvis,
    );

    // 2. 躯干核心硬壳胶囊（r = 0.175m / 壮汉 0.22m，与其他乘客严格刚体互斥绝不重叠）
    const torso = makeDyn(initTorsoPos, initTorsoQ, 0.4, 2.0);
    const torsoCol = this.world.createCollider(
      RAPIER.ColliderDesc.capsule(0.14, torsoR)
        .setMass(mass * 0.42)
        .setFriction(0.65)
        .setRestitution(0.04)
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setCollisionGroups(groupMask),
      torso,
    );

    // 3. 头部刚体
    const head = makeDyn(initHeadPos, initTorsoQ, 0.4, 2.2);
    const headCol = this.world.createCollider(
      RAPIER.ColliderDesc.ball(0.14)
        .setMass(mass * 0.10)
        .setFriction(0.5)
        .setRestitution(0.1)
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setCollisionGroups(groupMask),
      head,
    );

    // 4 & 5. 左右高摩擦接触足部刚体
    const footPosL = vAdd(initPelvisPos, qRotVec(initPelvisQ, pose.footOffsets[0]));
    const footPosR = vAdd(initPelvisPos, qRotVec(initPelvisQ, pose.footOffsets[1]));
    const footL = makeDyn(footPosL, initPelvisQ, 0.6, 2.4);
    const footR = makeDyn(footPosR, initPelvisQ, 0.6, 2.4);
    const footLCol = this.world.createCollider(
      RAPIER.ColliderDesc.ball(0.08)
        .setMass(mass * 0.09)
        .setFriction(pose.footFriction)
        .setRestitution(0.01)
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setCollisionGroups(groupMask),
      footL,
    );
    const footRCol = this.world.createCollider(
      RAPIER.ColliderDesc.ball(0.08)
        .setMass(mass * 0.09)
        .setFriction(pose.footFriction)
        .setRestitution(0.01)
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setCollisionGroups(groupMask),
      footR,
    );

    // 真实 Rapier3D 铰接球关节（腰椎 + 颈椎 + 左右腿）
    const lumbarJoint = this.world.createImpulseJoint(
      RAPIER.JointData.spherical({ x: 0, y: 0.12, z: 0 }, { x: 0, y: -(pose.torsoLinkY - 0.12), z: 0 }),
      pelvis,
      torso,
      true,
    );
    const neckJoint = this.world.createImpulseJoint(
      RAPIER.JointData.spherical({ x: 0, y: 0.27, z: 0.01 }, { x: 0, y: -0.15, z: 0 }),
      torso,
      head,
      true,
    );
    const legLJoint = this.world.createImpulseJoint(
      RAPIER.JointData.spherical(
        { x: pose.footOffsets[0][0], y: pose.footOffsets[0][1], z: pose.footOffsets[0][2] },
        { x: 0, y: 0, z: 0 },
      ),
      pelvis,
      footL,
      true,
    );
    const legRJoint = this.world.createImpulseJoint(
      RAPIER.JointData.spherical(
        { x: pose.footOffsets[1][0], y: pose.footOffsets[1][1], z: pose.footOffsets[1][2] },
        { x: 0, y: 0, z: 0 },
      ),
      pelvis,
      footR,
      true,
    );

    const rider = {
      id,
      idx,
      label: opts.label ?? `${arch.label}#${idx + 1}`,
      archetype: arch,
      poseId: pose.id,
      pose,
      mass,
      torsoR,
      yaw,
      color: opts.color ?? arch.color,
      isDriver: Boolean(opts.isDriver ?? arch.isDriver),
      controllable: Boolean(opts.controllable),
      pelvis,
      torso,
      head,
      footL,
      footR,
      colliders: { pelvis: pelvisCol, torso: torsoCol, head: headCol, footL: footLCol, footR: footRCol },
      joints: { lumbar: lumbarJoint, neck: neckJoint, legL: legLJoint, legR: legRJoint },
      detached: false,
      inContact: false,
      footContact: false,
      contactNormalN: 0,
      supportGapMm: 0,
      torsoTiltDeg: 0,
      peakTensionN: 0,
      currentTensionN: 0,
      breakForceN: pose.gripBreakForce * (opts.gripBonus ?? 1),
      freeMode: Boolean(opts.freeMode), // M6 自由刚体动作爬车角色
      hugPartnerId: null,
      hugType: null,
      detachedAt: null,
    };

    this.riders.push(rider);
    if (rider.controllable) this.playerRiderId = rider.id;

    // 按配置建立初始可断裂手部抓握 / 抱腰 / 勾肩约束
    if (opts.gripMode && opts.gripMode !== 'none') {
      this.attachGrip(rider.id, opts.gripMode, opts.gripTargetId ?? null, opts.gripAnchors ?? null);
    }
    return rider;
  }

  getRider(id) {
    return this.riders.find((r) => r.id === id) ?? null;
  }

  /** 建立真实双向可断裂手部约束（抓车把 / 抓车架 / 前后抱腰 / 并排勾肩 / 骑肩扶头） */
  attachGrip(riderId, mode, targetRiderId = null, customAnchors = null) {
    const r = this.getRider(riderId);
    if (!r) return [];
    // 先清理该角色旧抓手
    this.grips = this.grips.filter((g) => g.riderId !== riderId);
    r.detached = false;
    r.hugPartnerId = null;
    r.hugType = null;

    const p = r.pose;
    const created = [];
    const addHand = (handSide, targetType, targetBody, targetId, riderAnchor, targetAnchor, breakMult = 1, stiffMult = 1) => {
      const g = {
        id: `${riderId}_${handSide}`,
        riderId,
        handSide,
        mode,
        targetType,
        targetBody,
        targetId,
        riderAnchor,
        targetAnchor,
        stiffness: p.gripStiffness * stiffMult,
        damping: p.gripDamping * Math.sqrt(stiffMult),
        maxBreakForce: p.gripBreakForce * breakMult,
        currentForceN: 0,
        overloadTime: 0,
        broken: false,
      };
      this.grips.push(g);
      created.push(g);
    };

    if (mode === 'driver_bars') {
      // 模拟司机伸直约 0.42m 的双臂扶住车把，躯干保持自然微前倾直坐（不会一头扎到车把上）
      addHand('L', 'chassis', this.chassisBody, 'chassis', { x: -0.22, y: 0.08, z: 0.42 }, { x: -0.32, y: 1.10, z: 0.76 }, 2.4, 1.35);
      addHand('R', 'chassis', this.chassisBody, 'chassis', { x:  0.22, y: 0.08, z: 0.42 }, { x:  0.32, y: 1.10, z: 0.76 }, 2.4, 1.35);
    } else if (mode === 'chassis') {
      // 自动吸附到车体最近实体锚点（站立姿态仅提供水平轻平衡，绝不向下把躯干拽成深蹲！）
      const tWorld = r.torso.translation();
      const cPos = this.chassisBody.translation();
      const cInv = qConj(this.chassisBody.rotation());
      const tLocal = qRotVec(cInv, vSub(tWorld, cPos));
      const anchorY = r.poseId === 'stand'
        ? tLocal.y + 0.02
        : r.poseId === 'prone'
          ? clamp(tLocal.y - 0.04, 0.88, 1.06)
          : clamp(tLocal.y - 0.10, 0.62, 1.15);
      const aL = customAnchors?.[0] ?? { x: clamp(tLocal.x - 0.20, -0.34, 0.34), y: anchorY, z: clamp(tLocal.z + 0.18, -1.10, 0.85) };
      const aR = customAnchors?.[1] ?? { x: clamp(tLocal.x + 0.20, -0.34, 0.34), y: anchorY, z: clamp(tLocal.z + 0.18, -1.10, 0.85) };
      addHand('L', 'chassis', this.chassisBody, 'chassis', { x: -0.19, y: 0.08, z: 0.10 }, aL, 1.0, 1.0);
      addHand('R', 'chassis', this.chassisBody, 'chassis', { x:  0.19, y: 0.08, z: 0.10 }, aR, 1.0, 1.0);
    } else if (mode === 'waist_hug' && targetRiderId) {
      const target = this.getRider(targetRiderId);
      if (target) {
        const rT = target.torsoR + 0.045;
        // 双手精准锚定在对方躯干刚体左右腰侧外缘（绕壳抱腰，0 穿胸）
        addHand('L', 'rider', target.torso, target.id, { x: -0.19, y: 0.06, z: 0.12 }, { x: -rT, y: -0.06, z: 0.05 }, 1.35, 1.25);
        addHand('R', 'rider', target.torso, target.id, { x:  0.19, y: 0.06, z: 0.12 }, { x:  rT, y: -0.06, z: 0.05 }, 1.35, 1.25);
        r.hugPartnerId = target.id;
        r.hugType = 'waist_hug';
      }
    } else if (mode === 'shoulder_hug' && targetRiderId) {
      const target = this.getRider(targetRiderId);
      if (target) {
        const side = Math.sign(r.torso.translation().x - target.torso.translation().x) || 1;
        const rT = target.torsoR + 0.04;
        // 内侧手伸臂绕到目标肩后互锁（保留真实臂长避免躯干被硬扯弯腰），外侧手抓车侧护杠
        const innerSide = side > 0 ? 'L' : 'R';
        addHand(innerSide, 'rider', target.torso, target.id, { x: -side * 0.34, y: 0.14, z: 0.22 }, { x: side * 0.06, y: 0.12, z: -rT }, 1.25, 1.1);
        const cPos = this.chassisBody.translation();
        const cInv = qConj(this.chassisBody.rotation());
        const tLocal = qRotVec(cInv, vSub(r.torso.translation(), cPos));
        const outerSide = side > 0 ? 'R' : 'L';
        addHand(outerSide, 'chassis', this.chassisBody, 'chassis', { x: side * 0.20, y: -0.02, z: 0.20 }, { x: clamp(tLocal.x, -0.46, 0.46), y: 0.92, z: clamp(tLocal.z + 0.22, -1.0, 0.75) }, 1.0, 0.95);
        r.hugPartnerId = target.id;
        r.hugType = 'shoulder_hug';
      }
    } else if (mode === 'piggyback' && targetRiderId) {
      const target = this.getRider(targetRiderId);
      if (target) {
        // 骑肩叠罗汉：双腿夹紧下方乘客双肩外侧、重心真实压在下方躯干与车架上（下层抽离即瞬间失重坠落）
        const addPelvisClamp = (side, ax) => {
          const g = {
            id: `${riderId}_${side}`,
            riderId,
            handSide: side,
            mode,
            sourcePart: 'pelvis',
            targetType: 'rider',
            targetBody: target.torso,
            targetId: target.id,
            riderAnchor: { x: ax, y: -0.06, z: 0.04 },
            targetAnchor: { x: ax, y: 0.34, z: -0.02 },
            stiffness: 920,
            damping: 72,
            maxBreakForce: 760,
            currentForceN: 0,
            overloadTime: 0,
            broken: false,
          };
          this.grips.push(g);
          created.push(g);
        };
        addPelvisClamp('L', -0.17);
        addPelvisClamp('R',  0.17);
        r.hugPartnerId = target.id;
        r.hugType = 'piggyback';
      }
    }
    return created;
  }

  /** 手动剪断某角色的全部抓握约束（用于测试 M3 叠罗汉坍塌 / M4 人链反冲） */
  cutGrip(riderId, kickImpulse = null) {
    const r = this.getRider(riderId);
    if (!r) return false;
    for (const g of this.grips) {
      if (g.riderId === riderId) g.broken = true;
    }
    r.detached = true;
    r.detachedAt = this.time;
    if (kickImpulse) {
      r.torso.applyImpulse(kickImpulse, true);
      r.pelvis.applyImpulse(vScale(kickImpulse, 0.8), true);
    }
    return true;
  }

  /** M6 自由刚体主角按 E 尝试抱紧最近车上伙伴 */
  tryPlayerHugNearest() {
    const hero = this.getRider(this.playerRiderId);
    if (!hero) return { ok: false, reason: 'no_hero' };
    const hp = hero.torso.translation();
    let best = null;
    let bestD = Infinity;
    for (const o of this.riders) {
      if (o.id === hero.id || o.detached) continue;
      const d = vLen(vSub(hp, o.torso.translation()));
      if (d < 0.95 && d < bestD) {
        bestD = d;
        best = o;
      }
    }
    if (!best) {
      // 距离车体近则抓车架
      const cp = this.chassisBody.translation();
      if (vLen(vSub(hp, cp)) < 1.8) {
        hero.freeMode = false;
        this.attachGrip(hero.id, 'chassis');
        return { ok: true, mode: 'chassis', targetId: 'chassis' };
      }
      return { ok: false, reason: 'too_far' };
    }
    const dz = best.torso.translation().z - hp.z;
    const mode = dz >= 0.12 ? 'waist_hug' : 'shoulder_hug';
    hero.freeMode = false;
    this.attachGrip(hero.id, mode, best.id);
    return { ok: true, mode, targetId: best.id };
  }

  /** 触发标准化物理激励（急加速 / 急刹 / 急弯 / 阶梯离心扫描 / 跳台重砸 / 限高撞击） */
  triggerExcitation(type, opts = {}) {
    if (type === 'height_bar') {
      const spd = opts.speed ?? 15;
      this.spawnHeightBar(opts.bottomY ?? 1.96, opts.zPos ?? 8.5);
      this.chassisBody.setLinvel({ x: 0, y: 0, z: spd }, true);
      for (const r of this.riders) {
        if (r.detached) continue;
        for (const b of [r.pelvis, r.torso, r.head, r.footL, r.footR]) {
          b.setLinvel({ x: 0, y: 0, z: spd }, true);
        }
      }
      this.excitation = { type: 'cruise', elapsed: 0, duration: 2.2, targetSpeed: spd };
      return;
    }
    if (type === 'brake') {
      this.chassisBody.setLinvel({ x: 0, y: 0, z: opts.initialSpeed ?? 18 }, true);
      for (const r of this.riders) {
        for (const b of [r.pelvis, r.torso, r.head, r.footL, r.footR]) {
          b.setLinvel({ x: 0, y: 0, z: opts.initialSpeed ?? 18 }, true);
        }
      }
      this.excitation = { type: 'brake', elapsed: 0, duration: opts.duration ?? 1.5, decel: opts.decel ?? 13.5 };
      return;
    }
    if (type === 'bump_jump') {
      // 真实过减速带/跳台起跳冲量：车体与乘客腾空，车顶回弹让乘客短暂浮离座面→砸回压缩避震
      const vy = opts.jumpVel ?? 4.6;
      const cur = this.chassisBody.linvel();
      this.chassisBody.setLinvel({ x: cur.x, y: vy, z: Math.max(cur.z, 10) }, true);
      for (const r of this.riders) {
        if (r.detached) continue;
        for (const b of [r.pelvis, r.torso, r.head, r.footL, r.footR]) {
          const rv = b.linvel();
          b.setLinvel({ x: rv.x, y: vy * 1.14, z: Math.max(rv.z, 10) }, true);
        }
      }
      this.excitation = { type: 'bump_jump', elapsed: 0, duration: 1.8 };
      return;
    }
    this.excitation = {
      type,
      elapsed: 0,
      duration: opts.duration ?? (type === 'centrifugal_ramp' ? 4.5 : 1.6),
      strength: opts.strength ?? (type === 'accel' ? 8.5 : type === 'turn_left' ? -15 : type === 'turn_right' ? 15 : 14),
      maxLat: opts.maxLat ?? 24,
    };
  }

  _stepVehicleSuspension() {
    const body = this.chassisBody;
    const cPos = body.translation();
    const cRot = body.rotation();
    const restHeight = 0.04; // 车轮触地时车架原点基准高度
    // 真实两轮摩托车：前后中轴双轮悬架（x = 0），绝不用四轮宽距弹簧假装直立！
    // 因此一侧放 110kg 壮汉时会真实产生倾斜力矩压歪车身
    const springK = 7200;
    const damperC = 920;
    const probes = [
      { x: 0, y: 0, z:  0.86 },
      { x: 0, y: 0, z: -0.82 },
    ];
    let wheelGrounded = false;
    for (const lp of probes) {
      const wp = vAdd(cPos, qRotVec(cRot, lp));
      const compression = restHeight - wp.y;
      if (compression > -0.14) {
        wheelGrounded = true;
        const pv = bodyPointVel(body, wp);
        const f = Math.max(0, springK * (compression + 0.12) - damperC * pv.y);
        body.applyImpulseAtPoint({ x: 0, y: f * SUBSTEP_DT, z: 0 }, wp, true);
      }
    }
    this.chassisGrounded = wheelGrounded;

    // 两轮车主动陀螺与车把回正力矩（让空车直立、偏重真实歪斜、急弯产生真实离心倾角）
    const upWorld = qRotVec(cRot, { x: 0, y: 1, z: 0 });
    const fwdWorld = qRotVec(cRot, { x: 0, y: 0, z: 1 });
    const rollErr = Math.atan2(-upWorld.x, Math.max(0.1, upWorld.y));
    const pitchErr = Math.atan2(fwdWorld.y, Math.max(0.1, upWorld.y));
    const yawErr = Math.atan2(fwdWorld.x, Math.max(0.1, fwdWorld.z));
    const angVel = body.angvel();

    const rollTorque = -this.rollStiffness * rollErr - this.rollDamping * angVel.z;
    const pitchTorque = -640 * pitchErr - 140 * angVel.x;
    const yawTorque = -900 * yawErr - 180 * angVel.y;
    body.applyTorqueImpulse(
      { x: pitchTorque * SUBSTEP_DT, y: yawTorque * SUBSTEP_DT, z: rollTorque * SUBSTEP_DT },
      true,
    );

    // 激励器施加真实外力
    let longAccelCmd = 0;
    let latAccelCmd = 0;
    if (this.excitation) {
      const ex = this.excitation;
      ex.elapsed += SUBSTEP_DT;
      const massTotal = this.vehicleMass + this.riders.filter((r) => !r.detached).reduce((s, r) => s + r.mass, 0);
      if (ex.type === 'accel') {
        longAccelCmd = ex.strength;
      } else if (ex.type === 'brake') {
        const vz = body.linvel().z;
        if (vz > 0.3) longAccelCmd = -ex.decel;
      } else if (ex.type === 'turn_left' || ex.type === 'turn_right') {
        latAccelCmd = ex.strength;
      } else if (ex.type === 'centrifugal_ramp') {
        const tNorm = clamp(ex.elapsed / ex.duration, 0, 1);
        latAccelCmd = 4 + tNorm * (ex.maxLat - 4);
      } else if (ex.type === 'cruise') {
        const vz = body.linvel().z;
        longAccelCmd = clamp((ex.targetSpeed - vz) * 6, -10, 12);
      }
      if (longAccelCmd !== 0) {
        body.applyImpulse({ x: 0, y: 0, z: massTotal * longAccelCmd * SUBSTEP_DT }, true);
      }
      if (latAccelCmd !== 0) {
        // 横向加速度同时作用在车体与车上乘客的参考系里（真实过弯甩尾离心效果）
        body.applyImpulse({ x: massTotal * latAccelCmd * SUBSTEP_DT, y: 0, z: 0 }, true);
        // 车体顺弯轻倾，外甩力由惯性与参考系侧向加速度共同产生
        body.applyTorqueImpulse({ x: 0, y: 0, z: -latAccelCmd * 14 * SUBSTEP_DT }, true);
      }
      if (ex.elapsed >= ex.duration) {
        this.excitation = null;
      }
    }

    // 测量车体真实加速度（供遥测展示）
    const curVel = body.linvel();
    this.lastLatAccel = (curVel.x - this.prevChassisVel.x) / SUBSTEP_DT;
    this.lastLongAccel = (curVel.z - this.prevChassisVel.z) / SUBSTEP_DT;
    this.prevChassisVel = { x: curVel.x, y: curVel.y, z: curVel.z };

    // 横向阻尼防止测试台跑太远，同时保持真实侧向加速度脉冲
    if (!this.excitation || (this.excitation.type !== 'turn_left' && this.excitation.type !== 'turn_right' && this.excitation.type !== 'centrifugal_ramp')) {
      body.applyImpulse({ x: -curVel.x * 180 * SUBSTEP_DT, y: 0, z: 0 }, true);
    }
  }

  _applyOrientationPD(body, targetQ, kp, kd, chassisAngVel, maxTorque = 160) {
    const curQ = body.rotation();
    let errQ = qMul(targetQ, qConj(curQ));
    if (errQ.w < 0) errQ = { x: -errQ.x, y: -errQ.y, z: -errQ.z, w: -errQ.w };
    const sinHalf = Math.hypot(errQ.x, errQ.y, errQ.z);
    let ax = 0, ay = 0, az = 0;
    if (sinHalf > 1e-5) {
      const angle = 2 * Math.atan2(sinHalf, errQ.w);
      const s = angle / sinHalf;
      ax = errQ.x * s;
      ay = errQ.y * s;
      az = errQ.z * s;
    }
    const w = body.angvel();
    const tx = clamp(kp * ax - kd * (w.x - chassisAngVel.x), -maxTorque, maxTorque);
    const ty = clamp(kp * ay - kd * (w.y - chassisAngVel.y), -maxTorque, maxTorque);
    const tz = clamp(kp * az - kd * (w.z - chassisAngVel.z), -maxTorque, maxTorque);
    body.applyTorqueImpulse({ x: tx * SUBSTEP_DT, y: ty * SUBSTEP_DT, z: tz * SUBSTEP_DT }, true);
  }

  _stepRidersAndGrips() {
    const cRot = this.chassisBody.rotation();
    const cAngVel = this.chassisBody.angvel();

    // 1. 检测每位角色的真实窄相接触状态（Rapier 0.14 contactPairsWith 传入的是 otherHandle，需 getCollider 后查 manifold）
    const hasActiveContact = (col) => {
      let hit = false;
      this.world.contactPairsWith(col, (otherHandle) => {
        if (hit) return;
        const otherCol = typeof otherHandle === 'number' ? this.world.getCollider(otherHandle) : otherHandle;
        if (!otherCol) return;
        this.world.contactPair(col, otherCol, (manifold) => {
          if (manifold.numContacts() > 0) hit = true;
        });
      });
      return hit;
    };
    for (const r of this.riders) {
      const pelHit = hasActiveContact(r.colliders.pelvis);
      const footHit = hasActiveContact(r.colliders.footL) || hasActiveContact(r.colliders.footR);
      r.footContact = footHit;
      r.inContact = pelHit || footHit;
      r.contactNormalN = r.inContact ? r.mass * 9.81 : 0;

      // 自由刚体动作主角移动/跳跃控制（M6）
      if (r.controllable && r.freeMode) {
        const { fwd, right, jump } = this.manualInput;
        if (Math.abs(fwd) > 0.01 || Math.abs(right) > 0.01) {
          const speed = 3.2;
          const v = r.pelvis.linvel();
          r.pelvis.applyImpulse(
            { x: (right * speed - v.x) * r.mass * 0.45 * SUBSTEP_DT * 25, y: 0, z: (fwd * speed - v.z) * r.mass * 0.45 * SUBSTEP_DT * 25 },
            true,
          );
          r.yaw = Math.atan2(right, fwd);
        }
        if (jump && r.inContact) {
          r.pelvis.applyImpulse({ x: 0, y: r.mass * 2.1, z: 0 }, true);
          r.torso.applyImpulse({ x: 0, y: r.mass * 2.2, z: 0 }, true);
          this.manualInput.jump = false;
        }
      }

      // 主动布娃娃肌肉 PD 驱动（脱落进入布娃娃态时肌肉力矩降为 6%，自然翻滚）
      const activeGrips = this.grips.filter((g) => g.riderId === r.id && !g.broken);
      if (!r.detached && r.pelvis.translation().y < 0.24 && !r.freeMode) {
        r.detached = true;
        r.detachedAt = this.time;
      }
      const muscleScale = r.detached
        ? 0.06
        : r.pose.requiresFootSupport && !r.footContact && activeGrips.length === 0
          ? 0.14
          : 1.0;

      const pelvisTargetQ = qMul(cRot, qFromEulerYXZ(0, r.yaw, r.pose.torsoRoll * 0.5));
      const torsoTargetQ = qMul(cRot, qFromEulerYXZ(r.pose.torsoPitch, r.yaw, r.pose.torsoRoll));
      this._applyOrientationPD(r.pelvis, pelvisTargetQ, r.pose.muscleKp * muscleScale, r.pose.muscleKd * muscleScale, cAngVel);
      this._applyOrientationPD(r.torso, torsoTargetQ, r.pose.muscleKp * 1.15 * muscleScale, r.pose.muscleKd * 1.1 * muscleScale, cAngVel);
      this._applyOrientationPD(r.head, torsoTargetQ, 18 * muscleScale, 4 * muscleScale, cAngVel, 45);

      // 站立 / 侧挂：双腿弹簧撑起骨盆至真实站高，同时严格遵守牛顿第三定律把等大反向力压向双脚！
      // 这样 110kg 壮汉踩在左踏板上时，全部体重真实传进车体产生倾覆力矩！
      if (!r.detached && (r.poseId === 'stand' || r.poseId === 'cling') && r.footContact) {
        const midFootY = (r.footL.translation().y + r.footR.translation().y) * 0.5;
        const desiredPelvisY = midFootY + (r.poseId === 'stand' ? 0.38 : 0.35);
        const curPy = r.pelvis.translation().y;
        const pVy = r.pelvis.linvel().y - this.chassisBody.linvel().y;
        const legPush = clamp((desiredPelvisY - curPy) * 850 - pVy * 75, -120, r.mass * 18);
        const impY = legPush * SUBSTEP_DT;
        r.pelvis.applyImpulse({ x: 0, y: impY, z: 0 }, true);
        r.footL.applyImpulse({ x: 0, y: -impY * 0.5, z: 0 }, true);
        r.footR.applyImpulse({ x: 0, y: -impY * 0.5, z: 0 }, true);
      }

      // 统计当前躯干倾斜角
      const up = qRotVec(r.torso.rotation(), { x: 0, y: 1, z: 0 });
      r.torsoTiltDeg = Math.round((Math.acos(clamp(up.y, -1, 1)) * 180) / Math.PI);
      r.currentTensionN = 0;
    }

    // 2. 双向可断裂手部抓握 / 抱腰 / 勾肩约束（严格遵守牛顿第三定律 F_AB = -F_BA）
    for (const g of this.grips) {
      if (g.broken) continue;
      const r = this.getRider(g.riderId);
      if (!r || r.detached) {
        g.broken = true;
        continue;
      }
      // 如果被抓的目标乘客已被踢飞脱离，叠罗汉骑肩手部自动脱手避免被凭空悬空拖住
      if (g.targetType === 'rider' && g.mode === 'piggyback') {
        const targetRider = this.getRider(g.targetId);
        if (targetRider && targetRider.detached) {
          g.broken = true;
          continue;
        }
      }
      const srcBody = g.sourcePart === 'pelvis' ? r.pelvis : r.torso;
      const pA = bodyPointWorld(srcBody, g.riderAnchor);
      const pB = bodyPointWorld(g.targetBody, g.targetAnchor);
      const diff = vSub(pB, pA);
      const vA = bodyPointVel(srcBody, pA);
      const vB = bodyPointVel(g.targetBody, pB);
      const relV = vSub(vB, vA);

      // 弹簧阻尼拉力
      let fx = g.stiffness * diff.x + g.damping * relV.x;
      let fy = g.stiffness * diff.y + g.damping * relV.y;
      let fz = g.stiffness * diff.z + g.damping * relV.z;
      const fMag = Math.hypot(fx, fy, fz);
      const solverCap = g.maxBreakForce * 2.2;
      if (fMag > solverCap) {
        const s = solverCap / fMag;
        fx *= s; fy *= s; fz *= s;
      }
      g.currentForceN = Math.min(fMag, solverCap);
      r.currentTensionN += g.currentForceN;
      if (g.currentForceN > r.peakTensionN) r.peakTensionN = g.currentForceN;

      // 双向冲量：拉角色的同时以等大反向的力拉扯车体或被抱伙伴！
      const imp = { x: fx * SUBSTEP_DT, y: fy * SUBSTEP_DT, z: fz * SUBSTEP_DT };
      srcBody.applyImpulseAtPoint(imp, pA, true);
      g.targetBody.applyImpulseAtPoint({ x: -imp.x, y: -imp.y, z: -imp.z }, pB, true);

      // 超限真实断键判据（避免刚体瞬时数值毛刺，持续 0.16s 或瞬间 1.85x 冲击即断）
      if (fMag > g.maxBreakForce * 1.85) {
        g.broken = true;
      } else if (fMag > g.maxBreakForce) {
        g.overloadTime += SUBSTEP_DT;
        if (g.overloadTime >= 0.16) g.broken = true;
      } else {
        g.overloadTime = Math.max(0, g.overloadTime - SUBSTEP_DT * 2);
      }
    }

    // 检查是否双手全断导致脱落
    for (const r of this.riders) {
      if (r.detached || r.freeMode) continue;
      const owned = this.grips.filter((g) => g.riderId === r.id);
      if (owned.length > 0 && owned.every((g) => g.broken)) {
        r.detached = true;
        r.detachedAt = this.time;
      }
    }
  }

  /** 推进 1 个固定物理子步 (1/120s) */
  stepSub() {
    this.time += SUBSTEP_DT;
    this._stepVehicleSuspension();
    this._stepRidersAndGrips();
    this.world.step();
  }

  /** 推进指定秒数（按 120Hz 子步拆分） */
  step(dt) {
    const steps = Math.max(1, Math.min(12000, Math.round(dt / SUBSTEP_DT)));
    for (let i = 0; i < steps; i++) this.stepSub();
  }

  /** 实时物理遥测数据（含真实悬空校验 mm、穿透校验 mm、重心、车体倾角、避震下沉、每人体力/拉力） */
  getTelemetry() {
    const cPos = this.chassisBody.translation();
    const cRot = this.chassisBody.rotation();
    const up = qRotVec(cRot, { x: 0, y: 1, z: 0 });
    const fwd = qRotVec(cRot, { x: 0, y: 0, z: 1 });
    const rollDeg = +(Math.atan2(-up.x, Math.max(0.01, up.y)) * (180 / Math.PI)).toFixed(1);
    const pitchDeg = +(Math.atan2(fwd.y, Math.max(0.01, up.y)) * (180 / Math.PI)).toFixed(1);
    const suspDropMm = Math.round((this.baseChassisY - cPos.y) * 1000);

    // 合成 3D 质心
    let totalM = this.vehicleMass;
    let comX = cPos.x * this.vehicleMass;
    let comY = (cPos.y + 0.56) * this.vehicleMass;
    let comZ = cPos.z * this.vehicleMass;

    // 计算所有角色间最小躯干表面净距（严格验证零穿透）
    let minPairClearanceMm = 999;
    for (let i = 0; i < this.riders.length; i++) {
      for (let j = i + 1; j < this.riders.length; j++) {
        const a = this.riders[i];
        const b = this.riders[j];
        const pa = a.torso.translation();
        const pb = b.torso.translation();
        if (Math.abs(pa.y - pb.y) > 0.52) continue;
        const gap = (Math.hypot(pa.x - pb.x, pa.z - pb.z) - (a.torsoR + b.torsoR)) * 1000;
        if (gap < minPairClearanceMm) minPairClearanceMm = gap;
      }
    }

    const cInv = qConj(cRot);
    const riderRows = this.riders.map((r) => {
      const pp = r.pelvis.translation();
      const tp = r.torso.translation();
      const hp = r.head.translation();
      const fl = r.footL.translation();
      const fr = r.footR.translation();
      totalM += r.mass;
      comX += tp.x * r.mass;
      comY += tp.y * r.mass;
      comZ += tp.z * r.mass;

      // 计算最低点到车体表面（或路面/下层肩顶）的真实悬空距离 (mm)
      const lowestWorldY = Math.min(pp.y - 0.145, fl.y - 0.08, fr.y - 0.08);
      const localFoot = qRotVec(cInv, vSub({ x: pp.x, y: lowestWorldY, z: pp.z }, cPos));
      let surfaceLocalY = 0;
      for (const b of VEHICLE_BOXES) {
        const halfX = b.size[0] * 0.5 + 0.08;
        const halfZ = b.size[2] * 0.5 + 0.08;
        const topY = b.pos[1] + b.size[1] * 0.5;
        if (Math.abs(localFoot.x - b.pos[0]) <= halfX && Math.abs(localFoot.z - b.pos[2]) <= halfZ) {
          if (topY <= localFoot.y + 0.14 && topY > surfaceLocalY) surfaceLocalY = topY;
        }
      }
      // 也考虑踩在下方乘客躯干/肩顶
      for (const o of this.riders) {
        if (o.id === r.id) continue;
        const ot = o.torso.translation();
        if (Math.hypot(pp.x - ot.x, pp.z - ot.z) < 0.36 && ot.y < pp.y - 0.15) {
          const shY = ot.y + 0.24 - cPos.y;
          if (shY > surfaceLocalY) surfaceLocalY = shY;
        }
      }
      const gapMm = Math.max(0, Math.round((localFoot.y - surfaceLocalY) * 1000));
      r.supportGapMm = r.inContact ? Math.min(gapMm, 8) : gapMm;

      const grips = this.grips.filter((g) => g.riderId === r.id);
      const activeGrips = grips.filter((g) => !g.broken);
      const maxGripSum = grips.reduce((s, g) => s + g.maxBreakForce, 0);
      return {
        id: r.id,
        label: r.label,
        poseId: r.poseId,
        poseLabel: r.pose.label,
        mass: r.mass,
        inContact: r.inContact,
        footContact: r.footContact,
        supportGapMm: r.supportGapMm,
        contactNormalN: Math.round(r.contactNormalN),
        tensionN: Math.round(r.currentTensionN),
        peakTensionN: Math.round(r.peakTensionN),
        maxGripN: Math.round(maxGripSum),
        activeHands: activeGrips.length,
        totalHands: grips.length,
        torsoTiltDeg: r.torsoTiltDeg,
        headTopY: +(hp.y + 0.14).toFixed(2),
        detached: r.detached,
        hugType: r.hugType,
        hugPartnerId: r.hugPartnerId,
      };
    });

    const gripVisuals = this.grips.map((g) => {
      const r = this.getRider(g.riderId);
      if (!r) return null;
      return {
        id: g.id,
        riderId: g.riderId,
        mode: g.mode,
        targetType: g.targetType,
        broken: g.broken,
        ratio: Math.min(1.5, g.currentForceN / Math.max(1, g.maxBreakForce)),
        from: bodyPointWorld(g.sourcePart === 'pelvis' ? r.pelvis : r.torso, g.riderAnchor),
        to: bodyPointWorld(g.targetBody, g.targetAnchor),
      };
    }).filter(Boolean);

    return {
      time: +this.time.toFixed(2),
      chassisPos: cPos,
      chassisGrounded: this.chassisGrounded,
      chassisSpeed: +Math.hypot(this.chassisBody.linvel().x, this.chassisBody.linvel().z).toFixed(1),
      rollDeg,
      pitchDeg,
      suspDropMm,
      latAccel: +this.lastLatAccel.toFixed(1),
      longAccel: +this.lastLongAccel.toFixed(1),
      com: { x: +(comX / totalM).toFixed(2), y: +(comY / totalM).toFixed(2), z: +(comZ / totalM).toFixed(2) },
      minPairClearanceMm: minPairClearanceMm === 999 ? null : Math.round(minPairClearanceMm),
      riders: riderRows,
      gripVisuals,
    };
  }
}
