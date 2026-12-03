// 乘客表现层：纯基础图形潮玩关节小人 + InstancedMesh 合批（躯干/球头/豆豆眼腮红/发/四肢/圆手/鞋/5类合批挂件）。
// 支持坐姿/抱挂/趴伏/站立/欢呼/奔跑/按压缩身/人肉旗帜/甩飞翻滚的实时程序化关节动画，0 外部 GLB 模型。
import * as THREE from 'three';
import { characterGeometries, mergeColoredParts, OUT_THEMES, SKIN_TONES, HAIR_TONES, vertexColorMat } from './asset_loader.js';
import { updateCameraFrustum } from './scene.js';

const MAX = 80;
const MAX_LIMBS = MAX * 2;
const ARM_LEN = 0.31;
const LEG_LEN = 0.43;
const HIP_Y = 0.78;
const NECK_Y = 0.56;
const LANDING_TIME = 0.48;

const _m = Array.from({ length: 24 }, () => new THREE.Matrix4());
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3(1, 1, 1);
const _p = new THREE.Vector3();
const _c = new THREE.Color();
const _shirt = new THREE.Color();
const _pants = new THREE.Color();
const _warningRed = new THREE.Color('#FF3327');
const _armAxis = new THREE.Vector3(0, 1, 0);
const _armDirection = new THREE.Vector3();
const _shoulder = new THREE.Vector3();
const _elbow = new THREE.Vector3();

function driverLimb(from, to, width) {
  _armDirection.subVectors(from, to);
  const length = _armDirection.length();
  _q.setFromUnitVectors(_armAxis, _armDirection.normalize());
  return _m[16].compose(_p.lerpVectors(from, to, 0.5), _q, _s.set(width, length / ARM_LEN, width));
}

function trs(target, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  return target.compose(_p, _q, _s);
}

export class CrowdRenderer {
  constructor(scene, camera = null) {
    this.scene = scene;
    this.camera = camera;
    this.frustum = new THREE.Frustum();
    this.riderBounds = new THREE.Sphere();
    const geo = characterGeometries();
    this.group = new THREE.Group();
    this.group.name = 'crowd';
    scene.add(this.group);

    const inst = (geometry, opts = {}) => {
      const colored = opts.perInstanceColor !== false;
      const material =
        opts.material ??
        new THREE.MeshLambertMaterial({
          color: 0xffffff,
          flatShading: true,
          vertexColors: !!opts.vertexColors,
        });
      const cap = opts.capacity ?? MAX;
      const mesh = new THREE.InstancedMesh(geometry, material, cap);
      mesh.userData.stationOwners = [];
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      if (colored) {
        mesh.setColorAt(0, _c.set(0xffffff));
        mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      }
      this.group.add(mesh);
      return mesh;
    };

    const vcMat = vertexColorMat();
    const gripMark = mergeColoredParts([
      { geo: new THREE.CylinderGeometry(0.082, 0.037, 0.25, 6), pos: [0, 0.18, 0] },
      { geo: new THREE.OctahedronGeometry(0.063), pos: [0, -0.035, 0] },
    ]);
    this.m = {
      torso: inst(geo.torso),
      head: inst(geo.head),
      face: inst(geo.face, { material: vcMat, perInstanceColor: false }),
      hair: inst(geo.hair, { vertexColors: true }),
      arm: inst(geo.arm, { capacity: MAX_LIMBS + 2 }),
      hand: inst(geo.hand, { capacity: MAX_LIMBS }),
      leg: inst(geo.leg, { capacity: MAX_LIMBS }),
      shoe: inst(geo.shoe, { capacity: MAX_LIMBS }),
      helmet: inst(geo.helmet, { material: vcMat, perInstanceColor: false }),
      strawhat: inst(geo.strawhat, { material: vcMat, perInstanceColor: false }),
      cap: inst(geo.cap, { material: vcMat, perInstanceColor: false }),
      backpack: inst(geo.backpack, { material: vcMat, perInstanceColor: false }),
      briefcase: inst(geo.briefcase, { material: vcMat, perInstanceColor: false }),
      curryPot: inst(geo.curryPot, { material: vcMat, perInstanceColor: false }),
      discoAfro: inst(geo.discoAfro, { material: vcMat, perInstanceColor: false }),
      gymBand: inst(geo.gymBand, { material: vcMat, perInstanceColor: false }),
      driverCap: inst(geo.driverCap, { material: vcMat, perInstanceColor: false, capacity: 4 }),
      driverVest: inst(geo.driverVest, { material: vcMat, perInstanceColor: false, capacity: 4 }),
      driverScarf: inst(geo.driverScarf, { material: vcMat, perInstanceColor: false, capacity: 4 }),
      gripMark: inst(gripMark, { material: new THREE.MeshBasicMaterial({ toneMapped: false }) }),
    };
    this.m.gripMark.name = 'rider_grip_warning';
    this.stationParts = Object.values(this.m).filter((mesh) => mesh !== this.m.gripMark);
    this.pickProxy = new THREE.Mesh(geo.torso, this.m.torso.material);
    this.pickHits = [];

    const blobGeo = new THREE.CircleGeometry(0.34, 10);
    this.blob = new THREE.InstancedMesh(
      blobGeo,
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false }),
      MAX,
    );
    this.blob.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.blob.frustumCulled = false;
    this.blob.count = 0;
    this.group.add(this.blob);
    this.time = 0;
    this.landingAge = LANDING_TIME;
    this.landingStrength = 0;
  }

  land(speed) {
    this.landingAge = 0;
    this.landingStrength = THREE.MathUtils.clamp(speed / 7, 0, 1.25);
  }

  /**
   * items: [{
   *   matrix: Matrix4 根变换（脚底/坐点，含朝向与载具变换）,
   *   pose: 'driver'|'sit'|'cling'|'prone'|'roof'|'stand'|'cheer'|'idle'|'run'|'tumble',
   *   identity: {outfit, skin, id, accessory, vip, archetype},
   *   slotId: 已上车乘客的挂点；driverHands: 司机的两个世界坐标握点,
   *   riding: bool, gripState: 'normal'|'flag'|'grace', duck: 0~1, flag: 0~1, leanDir: -1|1,
   *   reach: 0~1, lean: 外挂伸手方向 -1|1,
   *   phase, scale, tumble: 0~1, groundShadow: bool
   * }]
   */
  update(items, dt, stationPicking = true) {
    this.time += dt;
    this.landingAge = Math.min(LANDING_TIME, this.landingAge + dt);
    if (this.camera) updateCameraFrustum(this.camera, this.frustum);
    const counts = {
      torso: 0,
      head: 0,
      face: 0,
      hair: 0,
      arm: 0,
      hand: 0,
      leg: 0,
      shoe: 0,
      helmet: 0,
      strawhat: 0,
      cap: 0,
      backpack: 0,
      briefcase: 0,
      curryPot: 0,
      discoAfro: 0,
      gymBand: 0,
      driverCap: 0,
      driverVest: 0,
      driverScarf: 0,
      gripMark: 0,
      blob: 0,
    };
    const m = this.m;
    let owner = null;
    const partOf = (mesh, idx, matrix, color) => {
      if (idx >= mesh.instanceMatrix.count) return false;
      mesh.setMatrixAt(idx, matrix);
      if (stationPicking || mesh === m.head) mesh.userData.stationOwners[idx] = owner;
      if (color !== undefined) mesh.setColorAt(idx, _c.set(color));
      return true;
    };

    for (const item of items) {
      const root = item.matrix;
      const scale = item.scale ?? 1;
      if (this.camera) {
        // 根位置到额顶警告、横飘手脚、挂件均包含在同一个保守包围球内。
        this.riderBounds.center.set(0, 0.65 * scale, 0).applyMatrix4(root);
        this.riderBounds.radius = 2.25 * scale * root.getMaxScaleOnAxis();
        if (!this.frustum.intersectsSphere(this.riderBounds)) continue;
      }
      const pose = item.pose ?? 'idle';
      owner = item.slotId || pose === 'driver' ? item : null;
      const id = item.identity ?? {};
      const arch = id.archetype ?? 'normal';
      const gymbro = arch === 'gymbro';
      const acrobat = arch === 'acrobat';
      const disco = arch === 'disco';
      const rich = arch === 'rich';
      const isDriver = pose === 'driver';
      const outfit = OUT_THEMES[Math.abs((id.outfit ?? 0) | 0) % OUT_THEMES.length] ?? OUT_THEMES[0];
      let shirt = isDriver ? '#162A48' : rich ? '#F4C430' : outfit.shirt;
      let pants = isDriver ? '#1B2230' : rich ? '#1D3557' : outfit.pants;
      const skin = SKIN_TONES[Math.abs((id.skin ?? 0) | 0) % SKIN_TONES.length] ?? SKIN_TONES[0];
      const hair = HAIR_TONES[Math.abs((id.id ?? 0) | 0) % HAIR_TONES.length] ?? HAIR_TONES[0];
      const phase = item.phase ?? (id.id ?? 0) * 0.7;
      const t = this.time + phase;
      const duck = item.duck ?? 0;
      const flag = item.flag ?? 0;
      const critical = item.riding && item.gripState === 'grace';
      const warning = critical || (item.riding && item.gripState === 'flag');
      const tremor = critical ? Math.sin(t * 54) : 0;
      if (critical) {
        const pulse = 0.55 + tremor * 0.42;
        shirt = _shirt.set(shirt).lerp(_warningRed, pulse);
        pants = _pants.set(pants).lerp(_warningRed, pulse * 0.8);
      }

      let hipsY = HIP_Y;
      let torsoPitch = 0.04 + Math.sin(t * 1.8) * 0.025;
      let legBase = 0.03;
      let legSwing = 0;
      let armBase = 0.1;
      let armSwing = 0;
      let headPitch = 0;
      let headYaw = 0;
      let armUp = 0;

      if (pose === 'idle') {
        hipsY = HIP_Y + Math.sin(t * 2.4) * 0.015;
        headYaw = Math.sin(t * 1.1) * 0.22;
        armSwing = Math.sin(t * 1.6) * 0.08;
      } else if (pose === 'driver') {
        hipsY = 0.02;
        torsoPitch = 0.22;
        legBase = -0.87;
        headPitch = 0.02;
        headYaw = (item.driverSteer ?? 0) * 0.12;
      } else if (pose === 'sit') {
        hipsY = 0.04;
        torsoPitch = 0.05 + Math.sin(t * 3.2) * 0.02;
        legBase = -1.28;
        armBase = -0.88;
        headPitch = 0.02;
      } else if (pose === 'cling') {
        // 脚底精准踩在金属踏板/护杠上（local y = 0），躯干略微贴近车体
        hipsY = 0.43;
        torsoPitch = 0.14;
        legBase = -0.26;
        armBase = -2.35;
        armUp = 0.12;
      } else if (pose === 'roof' || pose === 'prone') {
        // 腹部紧贴座椅/车顶实体平面（修正旧版 0.18 造成的 7cm 悬空）
        hipsY = 0.11;
        torsoPitch = 1.36;
        legBase = 1.42;
        armBase = -2.85;
        headPitch = -0.82; // 趴伏时抬头往前张望
      } else if (pose === 'stand') {
        // 真实印度摩托站立杂技：微屈膝扎马步，鞋底严丝合缝踩在车面/肩顶
        hipsY = 0.44;
        torsoPitch = 0.12 + Math.sin(t * 4.2) * 0.035;
        legBase = -0.18;
        armBase = -0.28;
        armUp = item.handholdWorld ? 0.45 : 1.24;
        headPitch = -0.1;
      } else if (pose === 'cheer') {
        hipsY = 0.18 + Math.abs(Math.sin(t * 9.5)) * 0.11;
        torsoPitch = -0.06;
        legBase = -0.55;
        armBase = -2.9 + Math.sin(t * 15) * 0.28;
        armUp = 0.48;
        headPitch = -0.16;
      } else if (pose === 'run') {
        legSwing = Math.sin(t * 10.5) * 0.88;
        armSwing = Math.sin(t * 10.5) * 0.74;
        torsoPitch = 0.14;
        hipsY = HIP_Y + Math.abs(Math.sin(t * 10.5)) * 0.055;
      } else if (pose === 'tumble') {
        const k = item.tumble ?? 0;
        legSwing = Math.sin(t * 16) * 0.95;
        armSwing = Math.cos(t * 15) * 0.95;
        torsoPitch = 0.2 + Math.sin(t * 7) * 0.28;
        hipsY = HIP_Y * (1 - k * 0.1);
        armBase = -1.25 + Math.sin(t * 11) * 0.65;
      }

      if (duck > 0.01) {
        torsoPitch += duck * 0.95;
        headPitch -= duck * 0.18;
        hipsY -= duck * 0.1;
        armBase = armBase * (1 - duck) + -2.3 * duck;
        legBase += duck * 0.12;
      }

      let squash = 0;
      if (item.riding && this.landingAge < LANDING_TIME) {
        const delay = Math.abs((id.id ?? 0) % 4) * 0.009;
        const progress = Math.max(0, (this.landingAge - delay) / (LANDING_TIME - delay));
        squash = Math.sin(progress * Math.PI * 3) * Math.exp(-progress * 2.25)
          * this.landingStrength * (1 - duck * 0.48);
        hipsY -= (pose === 'stand' ? 0.24 : 0.095) * squash;
        torsoPitch += 0.32 * squash;
        legBase -= 0.52 * squash;
        armBase -= 0.27 * squash;
      }

      const leanDir = item.leanDir ?? (item.identity?.zone === 'left' ? 1 : -1);
      // 真实力学惯性：加速后仰/急刹前倾 + 过弯离心侧摆与站立反倾压弯
      const inertialPitch = item.riding ? THREE.MathUtils.clamp(-(item.accel ?? 0) * 0.022, -0.22, 0.24) : 0;
      const inertialRoll = item.riding ? THREE.MathUtils.clamp(-(item.latAccel ?? 0) * 0.014, -0.26, 0.26) : 0;
      const counterLean = pose === 'stand' && item.riding ? -(item.vehicleRoll ?? 0) * 0.58 : 0;
      torsoPitch += inertialPitch;
      const lean = flag * 0.85 * leanDir + counterLean + inertialRoll + tremor * 0.075 + (disco ? Math.sin(t * 9) * 0.08 : 0);
      let kick = 0;
      if (flag > 0.05) {
        kick = Math.sin(t * 19) * 0.78 * flag;
        torsoPitch += Math.sin(t * 8) * 0.05 * flag;
      }

      const widthScale = (acrobat ? scale * 0.9 : scale) * (1 + squash * 0.05);
      const heightScale = (acrobat ? scale * 1.06 : scale) * (1 - squash * 0.13);
      const body = _m[0].multiplyMatrices(root, trs(_m[1], tremor * 0.045, 0, 0, 0, 0, lean, widthScale, heightScale, widthScale));
      const hips = _m[2].multiplyMatrices(body, trs(_m[3], 0, hipsY, 0));
      const torsoF = _m[4].multiplyMatrices(hips, trs(_m[5], 0, 0, 0, torsoPitch));

      // 躯干（司机专属高亮荧光反光背心 + 飘动红围巾，与乘客一眼区分）
      const torsoM = _m[6].multiplyMatrices(torsoF, trs(_m[7], 0, 0.31, 0));
      if (gymbro) torsoM.scale(_s.set(1.28, 1, 1.18));
      if (partOf(m.torso, counts.torso, torsoM, shirt)) counts.torso += 1;
      if (isDriver) {
        if (partOf(m.driverVest, counts.driverVest, torsoM)) counts.driverVest += 1;
        const scarfSway = Math.sin(t * 11) * (item.riding ? 0.24 : 0.06);
        const scarfM = _m[18].multiplyMatrices(torsoF, trs(_m[19], 0, 0.51, -0.01, 0, scarfSway, 0));
        if (partOf(m.driverScarf, counts.driverScarf, scarfM)) counts.driverScarf += 1;
      }

      // 球头 + 豆豆眼腮红 + 头发（headM 保留在槽 8，供挂件复用）
      const headM = _m[8]
        .multiplyMatrices(torsoF, trs(_m[9], 0, NECK_Y, 0.01, headPitch, headYaw, 0))
        .multiply(trs(_m[10], 0, 0.12, 0.02));
      if (partOf(m.head, counts.head, headM, skin)) counts.head += 1;
      if (warning) {
        // 取抖动后的世界头位，标志始终朝上，避开咖喱锅和爆炸头。
        const headPos = _p.setFromMatrixPosition(headM);
        const lift = arch === 'curry' ? 0.68 : disco ? 0.57 : 0.43;
        const wobble = Math.sin(t * (critical ? 54 : 21));
        const signM = trs(_m[19], headPos.x + wobble * 0.035, headPos.y + lift, headPos.z, 0, 0, wobble * 0.16);
        if (partOf(m.gripMark, counts.gripMark, signM, critical ? '#FF3426' : '#FF6A24')) counts.gripMark += 1;
      }
      if (partOf(m.face, counts.face, headM)) counts.face += 1;
      if (isDriver) {
        if (partOf(m.driverCap, counts.driverCap, headM)) counts.driverCap += 1;
      } else if (disco) {
        if (partOf(m.discoAfro, counts.discoAfro, headM)) counts.discoAfro += 1;
      } else if (partOf(m.hair, counts.hair, headM, hair)) {
        counts.hair += 1;
      }
      if (gymbro && partOf(m.gymBand, counts.gymBand, headM)) counts.gymBand += 1;
      if (arch === 'curry') {
        const potM = _m[12].multiplyMatrices(headM, trs(_m[13], 0, 0.24, 0.02, 0, 0, Math.sin(t * 7) * 0.14));
        if (partOf(m.curryPot, counts.curryPot, potM)) counts.curryPot += 1;
      }

      // 手臂 + 球形小手（司机双臂 IK 握把；乘客若存在零重叠环抱则双臂绕壳抱腰/勾肩，否则单手 IK 搭肩）
      const shoulderY = 0.52;
      const armSpread = 0.14 + armUp;
      const hugInfo = !isDriver && flag < 0.35 && duck < 0.35 && item.hug ? item.hug : null;
      const handTarget = !isDriver && !hugInfo?.leftTargetWorld && !hugInfo?.rightTargetWorld && flag < 0.35 && duck < 0.35 && item.handholdWorld ? item.handholdWorld : null;
      let linkArmSide = 0;
      if (handTarget) {
        const lPos = _shoulder.set(-0.21, shoulderY, 0).applyMatrix4(torsoF);
        const rPos = _elbow.set(0.21, shoulderY, 0).applyMatrix4(torsoF);
        const dl = lPos.distanceTo(handTarget);
        const dr = rPos.distanceTo(handTarget);
        if (Math.min(dl, dr) <= 0.88) linkArmSide = dl <= dr ? -1 : 1;
      }
      for (const sideSign of [-1, 1]) {
        const shoulder = _m[12].multiplyMatrices(torsoF, trs(_m[13], sideSign * 0.21, shoulderY, 0));
        const grip = item.driverHands?.[sideSign < 0 ? 0 : 1];
        if (grip) {
          _shoulder.setFromMatrixPosition(shoulder);
          _elbow.set(sideSign * 0.075, -0.18, -0.08).applyMatrix4(shoulder).lerp(grip, 0.42);
          if (partOf(m.arm, counts.arm, driverLimb(_shoulder, _elbow, scale * 1.12), '#162A48')) counts.arm += 1;
          if (partOf(m.arm, counts.arm, driverLimb(_elbow, grip, scale * 0.85), skin)) counts.arm += 1;
          const handM = _m[16].compose(grip, _q, _s.setScalar(scale));
          if (partOf(m.hand, counts.hand, handM, '#1B2230')) counts.hand += 1; // 司机骑行手套
          continue;
        }
        const hugTarget = sideSign < 0 ? hugInfo?.leftTargetWorld : hugInfo?.rightTargetWorld;
        if (hugTarget) {
          _shoulder.setFromMatrixPosition(shoulder);
          if (_shoulder.distanceTo(hugTarget) <= 0.92) {
            // 肘部向躯干外侧/后侧拱出，让双臂从硬壳外缘绕抱对方腰或肩背，彻底避免穿胸
            const outX = hugInfo.type === 'waist_hug' ? sideSign * 0.14 : sideSign * 0.05;
            const outZ = hugInfo.type === 'shoulder_hug' ? -0.12 : 0.04;
            _elbow.set(outX, -0.14, outZ).applyMatrix4(shoulder).lerp(hugTarget, 0.48);
            if (partOf(m.arm, counts.arm, driverLimb(_shoulder, _elbow, scale * (gymbro ? 1.18 : 0.98)), shirt)) counts.arm += 1;
            if (partOf(m.arm, counts.arm, driverLimb(_elbow, hugTarget, scale * 0.85), skin)) counts.arm += 1;
            const handM = _m[16].compose(hugTarget, _q, _s.setScalar(scale));
            if (partOf(m.hand, counts.hand, handM, skin)) counts.hand += 1;
            continue;
          }
        }
        if (handTarget && sideSign === linkArmSide) {
          _shoulder.setFromMatrixPosition(shoulder);
          _elbow.copy(_shoulder).lerp(handTarget, 0.5);
          _elbow.y -= 0.08;
          if (partOf(m.arm, counts.arm, driverLimb(_shoulder, _elbow, scale * (gymbro ? 1.18 : 0.96)), shirt)) counts.arm += 1;
          if (partOf(m.arm, counts.arm, driverLimb(_elbow, handTarget, scale * 0.84), skin)) counts.arm += 1;
          const handM = _m[16].compose(handTarget, _q, _s.setScalar(scale));
          if (partOf(m.hand, counts.hand, handM, skin)) counts.hand += 1;
          continue;
        }
        const swingAmt = pose === 'run' || pose === 'tumble' || pose === 'idle' ? 1 : 0;
        let ax = armBase + armSwing * sideSign * swingAmt;
        let az = armSpread * sideSign + (pose === 'stand' ? Math.sin(t * 4.5) * 0.2 : 0);
        if (item.riding && flag > 0.05) {
          if (sideSign === leanDir) {
            az += sideSign * flag * (1.1 + Math.sin(t * 14) * 0.25);
          } else {
            ax += (-2.35 - ax) * flag;
          }
        }
        if (sideSign < 0 && item.reach > 0) {
          az += item.reach * 1.25 * (item.lean ?? -1);
          ax += -item.reach * 0.9;
        }
        const armRot = _m[14].multiplyMatrices(shoulder, trs(_m[15], 0, 0, 0, ax, 0, az));
        const armM = _m[16].multiplyMatrices(armRot, trs(_m[17], 0, -ARM_LEN / 2, 0));
        if (gymbro) armM.scale(_s.set(1.26, 1, 1.26));
        if (partOf(m.arm, counts.arm, armM, shirt)) counts.arm += 1;
        const handM = _m[16].multiplyMatrices(armRot, trs(_m[17], 0, -ARM_LEN - 0.03, 0));
        if (partOf(m.hand, counts.hand, handM, skin)) counts.hand += 1;
        if (sideSign === 1 && (rich || id.accessory === 'briefcase')) {
          const caseM = _m[18].multiplyMatrices(armRot, trs(_m[17], 0, -ARM_LEN - 0.13, 0.02));
          if (partOf(m.briefcase, counts.briefcase, caseM)) counts.briefcase += 1;
        }
      }

      // 腿 + 玩具圆鞋（前后抱腰双腿外展夹紧前人胯侧；骑肩双腿分跨脖颈外侧；站立扎马步；侧坐并腿）
      const sideSaddle = pose === 'sit' && Math.abs(Math.sin(item.yaw ?? 0)) > 0.7;
      const isWaistHug = hugInfo?.type === 'waist_hug' && pose === 'sit';
      const isPiggyback = hugInfo?.type === 'piggyback_hug';
      const stanceX = isPiggyback ? 0.165 : pose === 'stand' ? 0.145 : isWaistHug ? 0.14 : sideSaddle ? 0.06 : 0.095;
      const stanceSplay = isPiggyback ? 0.26 : isWaistHug ? 0.24 : pose === 'stand' ? 0.16 : 0;
      for (const sideSign of [-1, 1]) {
        const legAngle = legBase + (pose === 'run' || pose === 'tumble' ? legSwing * sideSign : 0) + kick * sideSign;
        const hip = _m[12].multiplyMatrices(hips, trs(_m[13], sideSign * stanceX, 0.02, sideSaddle ? sideSign * 0.025 : 0));
        const legRot = _m[14].multiplyMatrices(hip, trs(_m[15], 0, 0, 0, legAngle, 0, sideSign * stanceSplay));
        const legM = _m[16].multiplyMatrices(legRot, trs(_m[17], 0, -LEG_LEN / 2, 0));
        if (partOf(m.leg, counts.leg, legM, pants)) counts.leg += 1;
        const shoeM = _m[16].multiplyMatrices(legRot, trs(_m[17], 0, -LEG_LEN - 0.02, 0.055, -0.1));
        if (partOf(m.shoe, counts.shoe, shoeM, isDriver ? '#111622' : outfit.shoes)) counts.shoe += 1;
      }

      // 5 类合批基础图形挂件（VIP 自动戴亮金安全帽；司机已戴专属大檐风镜帽）
      const acc = isDriver ? null : id.vip ? 'helmet' : id.accessory;
      if (acc === 'helmet') {
        const helmM = _m[12].multiplyMatrices(headM, trs(_m[13], 0, 0.035, 0));
        if (partOf(m.helmet, counts.helmet, helmM)) counts.helmet += 1;
      } else if (acc === 'strawhat') {
        const hatM = _m[12].multiplyMatrices(headM, trs(_m[13], 0, 0.09, 0));
        if (partOf(m.strawhat, counts.strawhat, hatM)) counts.strawhat += 1;
      } else if (acc === 'cap') {
        const capM = _m[12].multiplyMatrices(headM, trs(_m[13], 0, 0.045, 0));
        if (partOf(m.cap, counts.cap, capM)) counts.cap += 1;
      } else if (acc === 'backpack') {
        const packM = _m[12].multiplyMatrices(torsoF, trs(_m[13], 0, 0.32, -0.22, -0.06));
        if (partOf(m.backpack, counts.backpack, packM)) counts.backpack += 1;
      }

      // 地面接触阴影
      if (item.groundShadow && counts.blob < this.blob.instanceMatrix.count) {
        const pos = _p.setFromMatrixPosition(root);
        const blobM = trs(_m[19], pos.x, 0.02, pos.z, -Math.PI / 2, 0, 0, 1, 1, 1);
        this.blob.setMatrixAt(counts.blob, blobM);
        counts.blob += 1;
      }
    }

    for (const key of Object.keys(counts)) {
      if (key === 'blob') {
        this.blob.count = counts.blob;
        this.blob.visible = counts.blob > 0;
        this.blob.instanceMatrix.needsUpdate = true;
        continue;
      }
      const mesh = m[key];
      mesh.count = counts[key];
      mesh.visible = counts[key] > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  pickStationPerson(raycaster) {
    this.group.updateWorldMatrix(true, true);
    const { pickProxy, pickHits } = this;
    let closest = Infinity;
    let person = null;
    for (const mesh of this.stationParts) {
      if (!mesh.visible) continue;
      pickProxy.geometry = mesh.geometry;
      pickProxy.material = mesh.material;
      for (let i = 0; i < mesh.count; i++) {
        const owner = mesh.userData.stationOwners[i];
        if (!owner) continue;
        // 按当前帧实例的精确三角形拾取，车体移动/换车后也不依赖旧实例包围球。
        mesh.getMatrixAt(i, pickProxy.matrixWorld);
        pickProxy.matrixWorld.premultiply(mesh.matrixWorld);
        pickHits.length = 0;
        pickProxy.raycast(raycaster, pickHits);
        for (const hit of pickHits) {
          if (hit.distance < closest) {
            closest = hit.distance;
            person = owner;
          }
        }
      }
    }
    if (!person) return null;
    if (person.pose === 'driver') return { kind: 'driver', distance: closest };
    return { kind: 'occupied', slotId: person.slotId, distance: closest };
  }

  dispose() {
    this.scene.remove(this.group);
    for (const mesh of Object.values(this.m)) {
      mesh.geometry.dispose();
      if (mesh.material && !mesh.material.__shared) mesh.material.dispose();
    }
    this.blob.geometry.dispose();
    this.blob.material.dispose();
  }
}
