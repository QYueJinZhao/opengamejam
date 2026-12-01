// 乘客表现层：单角色骨架等价 + InstancedMesh 合批（躯干/头/发/四肢/鞋/挂件）。
// 支持坐姿/扒挂/车顶蜷伏/奔跑/按压趴平/人肉旗帜/乱蹬/甩飞翻滚的程序化姿态混合。
import * as THREE from 'three';
import { characterGeometries, OUT_THEMES, SKIN_TONES, HAIR_TONES, mat } from './asset_loader.js';
import { accessoryModel } from './model_assets.js';
import { createCommuterBatch } from './commuter_view.js';

const MAX = 80;
const MAX_LIMBS = MAX * 2;
const ARM_LEN = 0.33;
const LEG_LEN = 0.43;
const HIP_Y = 0.78;
const NECK_Y = 0.58;
const HEAD_R = 0.15;

const _m = Array.from({ length: 24 }, () => new THREE.Matrix4());
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3(1, 1, 1);
const _p = new THREE.Vector3();
const _c = new THREE.Color();

function trs(target, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  return target.compose(_p, _q, _s);
}

function partOf(mesh, idx, matrix, color) {
  if (idx >= mesh.instanceMatrix.count) return false;
  mesh.setMatrixAt(idx, matrix);
  if (color !== undefined) {
    _c.set(color);
    mesh.setColorAt(idx, _c);
  }
  return true;
}

export class CrowdRenderer {
  constructor(scene, assets = {}, commuter = null) {
    this.scene = scene;
    const geo = characterGeometries();
    this.group = new THREE.Group();
    this.group.name = 'crowd';
    scene.add(this.group);
    const inst = (geometry, opts = {}) => {
      const material =
        opts.material ??
        new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
      const cap = opts.capacity ?? MAX;
      const mesh = new THREE.InstancedMesh(geometry, material, cap);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.setColorAt(0, _c.set(0xffffff));
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      this.group.add(mesh);
      return mesh;
    };
    this.m = {
      torso: inst(geo.torso),
      head: inst(geo.head),
      hair: inst(geo.hair),
      arm: inst(geo.arm, { capacity: MAX_LIMBS }),
      leg: inst(geo.leg, { capacity: MAX_LIMBS }),
      shoe: inst(geo.shoe, { capacity: MAX_LIMBS }),
      helmet: inst(geo.helmet, { material: mat('#FFD23F') }),
      strawBrim: inst(geo.strawBrim, { material: mat('#E8C46A') }),
      strawTop: inst(geo.strawTop, { material: mat('#E8C46A') }),
      capDome: inst(geo.capDome, { material: mat('#E63946') }),
      capBrim: inst(geo.capBrim, { material: mat('#F8F9FA') }),
      backpack: inst(geo.backpack, { material: mat('#F4A261') }),
      briefcase: inst(geo.briefcase, { material: mat('#8B5E34') }),
    };
    this.accessoryModels = {};
    for (const type of ['helmet', 'strawhat', 'cap', 'backpack', 'briefcase']) {
      const asset = accessoryModel(assets, type);
      if (!asset) continue;
      const mesh = inst(asset.geometry, { material: asset.material });
      mesh.name = `acc_${type}`;
      this.accessoryModels[type] = { mesh, fit: asset.fit, count: 0 };
    }
    this.commuters = createCommuterBatch(commuter, 24);
    if (this.commuters) this.group.add(this.commuters.mesh);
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
  }

  addAccessory(type, anchor) {
    const model = this.accessoryModels[type];
    if (!model) return false;
    if (partOf(model.mesh, model.count, _m[23].multiplyMatrices(anchor, model.fit))) model.count += 1;
    return true;
  }

  /**
   * items: [{
   *   matrix: Matrix4 根变换（脚底/坐点，含朝向与载具变换）,
   *   pose: 'sit'|'cling'|'roof'|'idle'|'run'|'tumble',
   *   identity: {outfit, skin, id, accessory},
   *   duck: 0~1, flag: 0~1, leanDir: -1|1 (旗帜倾倒方向),
   *   reach: 0~1, lean: 外挂伸手方向 -1|1,
   *   phase, scale, tumble: 0~1, groundShadow: bool
   * }]
   */
  update(items, dt) {
    this.time += dt;
    const counts = {
      torso: 0, head: 0, hair: 0, arm: 0, leg: 0, shoe: 0,
      helmet: 0, strawBrim: 0, strawTop: 0, capDome: 0, capBrim: 0,
      backpack: 0, briefcase: 0, blob: 0,
    };
    const m = this.m;
    for (const accessory of Object.values(this.accessoryModels)) accessory.count = 0;
    if (this.commuters) this.commuters.mesh.count = 0;

    for (const item of items) {
      const root = item.matrix;
      const pose = item.pose ?? 'idle';
      const id = item.identity ?? {};
      const outfit = OUT_THEMES[Math.abs((id.outfit ?? 0) | 0) % OUT_THEMES.length] ?? OUT_THEMES[0];
      const skin = SKIN_TONES[Math.abs((id.skin ?? 0) | 0) % SKIN_TONES.length] ?? SKIN_TONES[0];
      const hair = HAIR_TONES[Math.abs((id.id ?? 0) | 0) % HAIR_TONES.length] ?? HAIR_TONES[0];
      const phase = item.phase ?? (id.id ?? 0) * 0.7;
      const scale = item.scale ?? 1;
      const t = this.time + phase;
      const duck = item.duck ?? 0;
      const flag = item.flag ?? 0;
      const imported = this.commuters?.add(pose, t, root, outfit.shirt);

      let hipsY = HIP_Y;
      let torsoPitch = 0.04 + Math.sin(t * 1.6) * 0.02;
      let legBase = 0.03;
      let legSwing = 0;
      let armBase = 0.08;
      let armSwing = 0;
      let headPitch = 0;
      let armUp = 0;

      if (pose === 'sit') {
        hipsY = 0.04;
        torsoPitch = 0.05;
        legBase = -1.28;
        armBase = -0.85;
        headPitch = 0.02;
      } else if (pose === 'cling') {
        hipsY = 0.36;
        torsoPitch = 0.12;
        legBase = -0.45;
        armBase = -2.35;
        armUp = 0.1;
      } else if (pose === 'roof') {
        hipsY = 0.3;
        torsoPitch = 0.95;
        legBase = 1.15;
        armBase = -2.75;
        headPitch = -0.45;
      } else if (pose === 'run') {
        legSwing = Math.sin(t * 10) * 0.85;
        armSwing = Math.sin(t * 10) * 0.7;
        torsoPitch = 0.14;
        hipsY = HIP_Y + Math.abs(Math.sin(t * 10)) * 0.05;
      } else if (pose === 'tumble') {
        const k = item.tumble ?? 0;
        legSwing = Math.sin(t * 16) * 0.9;
        armSwing = Math.cos(t * 15) * 0.9;
        torsoPitch = 0.2 + Math.sin(t * 7) * 0.25;
        hipsY = HIP_Y * (1 - k * 0.1);
        armBase = -1.2 + Math.sin(t * 11) * 0.6;
      }

      if (duck > 0.01) {
        torsoPitch += duck * 0.95;
        headPitch += duck * 0.25;
        hipsY -= duck * 0.1;
        armBase = armBase * (1 - duck) + -2.3 * duck;
        legBase += duck * 0.12;
      }

      const leanDir = item.leanDir ?? (item.identity?.zone === 'left' ? 1 : -1);
      const lean = flag * 0.85 * leanDir;
      let kick = 0;
      if (flag > 0.05) {
        kick = Math.sin(t * 19) * 0.75 * flag;
        torsoPitch += Math.sin(t * 8) * 0.05 * flag;
      }

      const body = _m[0].multiplyMatrices(root, trs(_m[1], 0, 0, 0, 0, 0, lean, scale, scale, scale));
      const hips = _m[2].multiplyMatrices(body, trs(_m[3], 0, hipsY, 0));
      const torsoF = _m[4].multiplyMatrices(hips, trs(_m[5], 0, 0, 0, torsoPitch));

      // 躯干
      const torsoM = _m[6].multiplyMatrices(torsoF, trs(_m[7], 0, 0.32, 0));
      if (!imported && partOf(m.torso, counts.torso, torsoM, outfit.shirt)) counts.torso += 1;

      // 头 + 头发（headM 需跨挂件阶段保留，固定占用 8/9 号槽）
      const headM = _m[8]
        .multiplyMatrices(torsoF, trs(_m[9], 0, NECK_Y, 0.01, headPitch))
        .multiply(trs(_m[10], 0, 0.1, 0.02));
      if (!imported && partOf(m.head, counts.head, headM, skin)) counts.head += 1;
      const hairM = _m[11].multiplyMatrices(headM, trs(_m[10], 0, 0.012, -0.01));
      if (!imported && partOf(m.hair, counts.hair, hairM, hair)) counts.hair += 1;

      // 手臂
      const shoulderY = 0.54;
      const armSpread = 0.12;
      for (const sideSign of [-1, 1]) {
        let ax = armBase + armSwing * sideSign * (pose === 'run' ? 1 : 0);
        let az = armSpread * sideSign;
        if (sideSign < 0 && item.reach > 0) {
          az += item.reach * 1.25 * (item.lean ?? -1);
          ax += -item.reach * 0.9;
        }
        const shoulder = _m[12].multiplyMatrices(
          torsoF,
          trs(_m[13], sideSign * 0.2, shoulderY, 0),
        );
        const armRot = _m[14].multiplyMatrices(shoulder, trs(_m[15], 0, 0, 0, ax, 0, az));
        const armM = _m[16].multiplyMatrices(armRot, trs(_m[17], 0, -ARM_LEN / 2, 0));
        if (!imported && partOf(m.arm, counts.arm, armM, outfit.shirt)) counts.arm += 1;
        if (sideSign === 1 && id.accessory === 'briefcase') {
          const caseM = _m[18].multiplyMatrices(armRot, trs(_m[17], 0, -ARM_LEN - 0.08, 0.02));
          if (!this.addAccessory('briefcase', caseM) && partOf(m.briefcase, counts.briefcase, caseM)) counts.briefcase += 1;
        }
      }

      // 腿 + 鞋
      for (const sideSign of [-1, 1]) {
        const legAngle = legBase + (pose === 'run' || pose === 'tumble' ? legSwing * sideSign : 0) + kick;
        const hip = _m[12].multiplyMatrices(hips, trs(_m[13], sideSign * 0.095, 0.02, 0));
        const legRot = _m[14].multiplyMatrices(hip, trs(_m[15], 0, 0, 0, legAngle));
        const legM = _m[16].multiplyMatrices(legRot, trs(_m[17], 0, -LEG_LEN / 2, 0));
        if (!imported && partOf(m.leg, counts.leg, legM, outfit.pants)) counts.leg += 1;
        const shoeM = _m[16].multiplyMatrices(legRot, trs(_m[17], 0, -LEG_LEN - 0.02, 0.05, -0.1));
        if (!imported && partOf(m.shoe, counts.shoe, shoeM, outfit.shoes)) counts.shoe += 1;
      }

      // 挂件
      const acc = id.accessory;
      if (acc === 'helmet') {
        const helmM = _m[12].multiplyMatrices(headM, trs(_m[13], 0, 0.14, 0));
        if (!this.addAccessory(acc, helmM)) {
          helmM.multiply(trs(_m[13], 0, -0.095, 0, 0, 0, 0, 1.02, 0.9, 1.05));
          if (partOf(m.helmet, counts.helmet, helmM)) counts.helmet += 1;
        }
      } else if (acc === 'strawhat') {
        const brimM = _m[12].multiplyMatrices(headM, trs(_m[13], 0, 0.18, 0));
        if (!this.addAccessory(acc, brimM)) {
          brimM.multiply(trs(_m[13], 0, -0.06, 0));
          if (partOf(m.strawBrim, counts.strawBrim, brimM)) counts.strawBrim += 1;
          const topM = _m[12].multiplyMatrices(headM, trs(_m[13], 0, 0.2, 0));
          if (partOf(m.strawTop, counts.strawTop, topM)) counts.strawTop += 1;
        }
      } else if (acc === 'cap') {
        const domeM = _m[12].multiplyMatrices(headM, trs(_m[13], 0, 0.14, 0.04));
        if (!this.addAccessory(acc, domeM)) {
          domeM.multiply(trs(_m[13], 0, -0.085, -0.04));
          if (partOf(m.capDome, counts.capDome, domeM)) counts.capDome += 1;
          const brimM = _m[12].multiplyMatrices(headM, trs(_m[13], 0, 0.075, 0.17, -0.18));
          if (partOf(m.capBrim, counts.capBrim, brimM)) counts.capBrim += 1;
        }
      } else if (acc === 'backpack') {
        const packM = _m[12].multiplyMatrices(torsoF, trs(_m[13], 0, 0.32, -0.21, -0.08));
        if (!this.addAccessory(acc, packM) && partOf(m.backpack, counts.backpack, packM)) counts.backpack += 1;
      }

      // 地面轻影
      if (item.groundShadow && counts.blob < this.blob.instanceMatrix.count) {
        const pos = _p.setFromMatrixPosition(root);
        const blobM = trs(_m[19], pos.x, 0.02, pos.z, -Math.PI / 2, 0, 0, 1, 1, 1);
        this.blob.setMatrixAt(counts.blob, blobM);
        counts.blob += 1;
      }
    }
    this.commuters?.end();
    for (const { mesh, count } of Object.values(this.accessoryModels)) {
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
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

  dispose() {
    this.scene.remove(this.group);
    for (const mesh of Object.values(this.m)) {
      mesh.geometry.dispose();
      if (mesh.material && !mesh.material.__shared) mesh.material.dispose();
    }
    this.blob.geometry.dispose();
    this.blob.material.dispose();
    this.commuters?.dispose();
    for (const { mesh } of Object.values(this.accessoryModels)) mesh.dispose();
  }
}
