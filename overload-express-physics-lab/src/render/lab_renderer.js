// Three.js 3D 物理实验室可视化渲染器：
// 1:1 绘制 VEHICLE_BOXES 实心车体 + 真实 5 节段关节人物（四肢连杆 + 实时伸向抓握锚点的双臂）
// + 3D 受力可视化（拉力绿→橙→红连线、3D 合成质心铅垂线、可选 Rapier 碰撞壳线框、实心限高杆门架）。

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { VEHICLE_BOXES } from '../physics/rapier_lab.js';

const UP = new THREE.Vector3(0, 1, 0);

function placeLimb(mesh, a, b) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.02, dir.length());
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.scale.set(1, len, 1);
  mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
}

export class LabRenderer {
  constructor(container) {
    this.container = container;
    this.showWireframes = false;
    this.wheelSpin = 0;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#dbeafe');
    this.scene.fog = new THREE.Fog('#dbeafe', 24, 95);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 160);
    this.camera.position.set(3.4, 2.35, 3.2);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.set(0, 1.05, -0.15);
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minDistance = 1.6;
    this.controls.maxDistance = 16;

    this._lastChassisZ = 0;
    this._setupLightsAndTrack();
    this._setupVehicleGroup();
    this._setupHeightBarGroup();
    this._setupDebugOverlays();

    this.riderMeshes = new Map();
    this.wireframeMeshes = [];
    this.gripLines = [];

    this._onResize = () => {
      const cw = container.clientWidth || window.innerWidth;
      const ch = container.clientHeight || window.innerHeight;
      this.camera.aspect = cw / ch;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(cw, ch);
    };
    window.addEventListener('resize', this._onResize);
  }

  _setupLightsAndTrack() {
    const hemi = new THREE.HemisphereLight('#ffffff', '#64748b', 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff7ed', 1.45);
    sun.position.set(8, 16, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 60;
    const d = 14;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);
    this.sunLight = sun;

    // 试车场地面与标距赛道网格
    const groundMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.92, metalness: 0.05 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 420), groundMat);
    ground.rotation.x = -Math.PI * 0.5;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // 标尺路面纹理（每 2m 标线，高速前进与急刹一眼可读）
    const roadTexCanvas = document.createElement('canvas');
    roadTexCanvas.width = 512;
    roadTexCanvas.height = 512;
    const ctx = roadTexCanvas.getContext('2d');
    ctx.fillStyle = '#3b4252';
    ctx.fillRect(0, 0, 512, 512);
    // 两侧黄线与中虚线
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(18, 0, 14, 512);
    ctx.fillRect(480, 0, 14, 512);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(250, 30, 12, 200);
    ctx.fillRect(250, 290, 12, 200);
    // 横向 1m 实验室刻度
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, 0, 512, 4);
    ctx.fillRect(0, 256, 512, 4);

    const roadTex = new THREE.CanvasTexture(roadTexCanvas);
    roadTex.wrapS = THREE.RepeatWrapping;
    roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.repeat.set(1, 75);
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 300),
      new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.88 }),
    );
    road.rotation.x = -Math.PI * 0.5;
    road.position.set(0, 0.004, 80);
    road.receiveShadow = true;
    this.scene.add(road);

    const grid = new THREE.GridHelper(240, 120, '#64748b', '#475569');
    grid.position.y = 0.008;
    grid.material.opacity = 0.35;
    grid.material.transparent = true;
    this.scene.add(grid);
  }

  _setupVehicleGroup() {
    this.vehicleGroup = new THREE.Group();
    this.vehicleWireGroup = new THREE.Group();
    this.vehicleGroup.add(this.vehicleWireGroup);

    // 1:1 渲染 VEHICLE_BOXES 实心刚体零件
    for (const b of VEHICLE_BOXES) {
      const geo = new THREE.BoxGeometry(b.size[0], b.size[1], b.size[2]);
      const mat = new THREE.MeshStandardMaterial({
        color: b.color,
        roughness: b.name === 'tank' ? 0.32 : b.name === 'front_fork' ? 0.25 : 0.72,
        metalness: b.name === 'front_fork' || b.name === 'side_pegs' ? 0.65 : 0.15,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(b.pos[0], b.pos[1], b.pos[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.vehicleGroup.add(mesh);

      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({ color: '#38bdf8' }),
      );
      wire.position.copy(mesh.position);
      this.vehicleWireGroup.add(wire);
    }

    // 轮胎（真实落地视觉半径 0.32m，中心 y = 0.32m）
    const makeWheel = (zPos) => {
      const g = new THREE.Group();
      g.position.set(0, 0.32, zPos);
      const tire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.14, 24),
        new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.9 }),
      );
      tire.rotation.z = Math.PI * 0.5;
      tire.castShadow = true;
      g.add(tire);
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.19, 0.15, 16),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.75, roughness: 0.25 }),
      );
      rim.rotation.z = Math.PI * 0.5;
      g.add(rim);
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.36, 0.04),
        new THREE.MeshStandardMaterial({ color: '#475569' }),
      );
      g.add(spoke);
      return g;
    };
    this.frontWheel = makeWheel(0.86);
    this.rearWheel = makeWheel(-0.82);
    this.vehicleGroup.add(this.frontWheel, this.rearWheel);

    // 车灯与排气管装饰（不改变任何碰撞盒）
    const headlight = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.10, 0.10, 16),
      new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#fde047', emissiveIntensity: 0.7 }),
    );
    headlight.rotation.x = Math.PI * 0.5;
    headlight.position.set(0, 0.98, 0.96);
    this.vehicleGroup.add(headlight);

    const taillight = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.07, 0.05),
      new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.6 }),
    );
    taillight.position.set(0, 0.78, -1.22);
    this.vehicleGroup.add(taillight);

    const exhaust = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.05, 0.85, 12),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.8, roughness: 0.25 }),
    );
    exhaust.rotation.x = Math.PI * 0.5;
    exhaust.position.set(0.24, 0.36, -0.52);
    this.vehicleGroup.add(exhaust);

    this.scene.add(this.vehicleGroup);
  }

  _setupHeightBarGroup() {
    this.heightBarGroup = new THREE.Group();
    const stripeCanvas = document.createElement('canvas');
    stripeCanvas.width = 256;
    stripeCanvas.height = 64;
    const ctx = stripeCanvas.getContext('2d');
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#ef4444' : '#ffffff';
      ctx.fillRect(i * 32, 0, 32, 64);
    }
    const tex = new THREE.CanvasTexture(stripeCanvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);

    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(7.6, 0.22, 0.24),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 }),
    );
    beam.castShadow = true;
    this.heightBarGroup.add(beam);

    const pillarGeo = new THREE.BoxGeometry(0.22, 3.2, 0.22);
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.5 });
    const pL = new THREE.Mesh(pillarGeo, pillarMat);
    pL.position.set(-3.7, -1.1, 0);
    const pR = new THREE.Mesh(pillarGeo, pillarMat);
    pR.position.set(3.7, -1.1, 0);
    this.heightBarGroup.add(pL, pR);

    this.heightBarGroup.visible = false;
    this.scene.add(this.heightBarGroup);
  }

  _setupDebugOverlays() {
    // 3D 合成质心球 + 地面投影铅垂线
    this.comSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#ec4899', depthTest: false }),
    );
    this.comSphere.renderOrder = 99;
    this.scene.add(this.comSphere);

    const plumbGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, -1, 0)]);
    this.comPlumb = new THREE.Line(
      plumbGeo,
      new THREE.LineBasicMaterial({ color: '#ec4899' }),
    );
    this.scene.add(this.comPlumb);

    this.comRing = new THREE.Mesh(
      new THREE.RingGeometry(0.09, 0.14, 24),
      new THREE.MeshBasicMaterial({ color: '#ec4899', side: THREE.DoubleSide }),
    );
    this.comRing.rotation.x = -Math.PI * 0.5;
    this.comRing.position.y = 0.015;
    this.scene.add(this.comRing);

    this.gripGroup = new THREE.Group();
    this.scene.add(this.gripGroup);
  }

  _createRiderVisual(rider) {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: '#c68642', roughness: 0.7 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: rider.color, roughness: 0.55 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: rider.isDriver ? '#0f172a' : '#1e293b', roughness: 0.78 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });

    // 1. 骨盆
    const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), pantsMat);
    pelvis.castShadow = true;
    group.add(pelvis);

    // 2. 躯干硬壳胶囊（1:1 对应 Rapier capsule(0.14, torsoR)）
    const torsoGroup = new THREE.Group();
    const torsoMesh = new THREE.Mesh(new THREE.CapsuleGeometry(rider.torsoR, 0.28, 8, 16), shirtMat);
    torsoMesh.castShadow = true;
    torsoGroup.add(torsoMesh);

    if (rider.isDriver) {
      // 制服司机：亮黄反光背心条纹，一眼与乘客区分
      const vest = new THREE.Mesh(
        new THREE.CylinderGeometry(rider.torsoR + 0.012, rider.torsoR + 0.012, 0.09, 16),
        new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#eab308', emissiveIntensity: 0.25 }),
      );
      torsoGroup.add(vest);
    }
    group.add(torsoGroup);

    // 3. 头部 + 面部朝向标识（双眼 + 司机大檐帽）
    const headGroup = new THREE.Group();
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 14), skinMat);
    headMesh.castShadow = true;
    headGroup.add(headMesh);
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.045, 0.06),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2 }),
    );
    visor.position.set(0, 0.02, 0.12);
    headGroup.add(visor);
    if (rider.isDriver) {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.155, 0.07, 16),
        new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.5 }),
      );
      cap.position.set(0, 0.12, 0);
      const brim = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.02, 0.12),
        new THREE.MeshStandardMaterial({ color: '#0f172a' }),
      );
      brim.position.set(0, 0.09, 0.12);
      headGroup.add(cap, brim);
    }
    group.add(headGroup);

    // 4 & 5. 双脚（1:1 对应 ball(0.08)）
    const footL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), shoeMat);
    const footR = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), shoeMat);
    footL.castShadow = true;
    footR.castShadow = true;
    group.add(footL, footR);

    // 连杆双腿与双臂（按真实世界坐标实时拉伸对齐关节与手部抓握锚点）
    const limbGeo = new THREE.CylinderGeometry(0.052, 0.046, 1, 10);
    const armGeo = new THREE.CylinderGeometry(0.042, 0.036, 1, 10);
    const legL = new THREE.Mesh(limbGeo, pantsMat);
    const legR = new THREE.Mesh(limbGeo, pantsMat);
    const armL = new THREE.Mesh(armGeo, skinMat);
    const armR = new THREE.Mesh(armGeo, skinMat);
    legL.castShadow = legR.castShadow = armL.castShadow = armR.castShadow = true;
    group.add(legL, legR, armL, armR);

    // 碰撞壳线框（用于验证 0 穿透、0 悬空）
    const wireMat = new THREE.MeshBasicMaterial({ color: '#22d3ee', wireframe: true });
    const wTorso = new THREE.Mesh(new THREE.CapsuleGeometry(rider.torsoR, 0.28, 6, 12), wireMat);
    const wPelvis = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), wireMat);
    const wHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), wireMat);
    torsoGroup.add(wTorso);
    pelvis.add(wPelvis);
    headGroup.add(wHead);

    this.scene.add(group);
    return { group, pelvis, torsoGroup, headGroup, footL, footR, legL, legR, armL, armR, wires: [wTorso, wPelvis, wHead] };
  }

  clearRiders() {
    for (const v of this.riderMeshes.values()) {
      this.scene.remove(v.group);
    }
    this.riderMeshes.clear();
    this._lastChassisZ = 0;
    this.camera.position.set(3.4, 2.35, 3.2);
    this.controls.target.set(0, 1.05, -0.15);
  }

  setWireframes(enabled) {
    this.showWireframes = enabled;
  }

  syncAndRender(lab, telemetry) {
    // 1. 同步车体刚体位姿 + 镜头平滑跟随前进 Z 轴
    const cPos = lab.chassisBody.translation();
    const cRot = lab.chassisBody.rotation();
    this.vehicleGroup.position.set(cPos.x, cPos.y, cPos.z);
    this.vehicleGroup.quaternion.set(cRot.x, cRot.y, cRot.z, cRot.w);
    this.vehicleWireGroup.visible = this.showWireframes;

    const dz = cPos.z - this._lastChassisZ;
    this._lastChassisZ = cPos.z;
    if (Math.abs(dz) > 1e-6) {
      this.camera.position.z += dz;
      this.controls.target.z += dz;
      this.sunLight.position.z = cPos.z + 10;
      this.sunLight.target.position.set(0, 0, cPos.z);
      this.sunLight.target.updateMatrixWorld();
    }
    this.wheelSpin += dz / 0.32;
    this.frontWheel.rotation.x = this.wheelSpin;
    this.rearWheel.rotation.x = this.wheelSpin;

    // 2. 同步实心限高杆门架
    if (lab.heightBarActive && lab.heightBarBody) {
      const bp = lab.heightBarBody.translation();
      this.heightBarGroup.visible = true;
      this.heightBarGroup.position.set(bp.x, bp.y, bp.z);
    } else {
      this.heightBarGroup.visible = false;
    }

    // 3. 同步所有 5 节段主动布娃娃角色
    const liveIds = new Set(lab.riders.map((r) => r.id));
    for (const [id, vis] of this.riderMeshes.entries()) {
      if (!liveIds.has(id)) {
        this.scene.remove(vis.group);
        this.riderMeshes.delete(id);
      }
    }

    for (const r of lab.riders) {
      let vis = this.riderMeshes.get(r.id);
      if (!vis) {
        vis = this._createRiderVisual(r);
        this.riderMeshes.set(r.id, vis);
      }
      const pp = r.pelvis.translation();
      const pr = r.pelvis.rotation();
      const tp = r.torso.translation();
      const tr = r.torso.rotation();
      const hp = r.head.translation();
      const hr = r.head.rotation();
      const fl = r.footL.translation();
      const fr = r.footR.translation();

      vis.pelvis.position.set(pp.x, pp.y, pp.z);
      vis.pelvis.quaternion.set(pr.x, pr.y, pr.z, pr.w);
      vis.torsoGroup.position.set(tp.x, tp.y, tp.z);
      vis.torsoGroup.quaternion.set(tr.x, tr.y, tr.z, tr.w);
      vis.headGroup.position.set(hp.x, hp.y, hp.z);
      vis.headGroup.quaternion.set(hr.x, hr.y, hr.z, hr.w);
      vis.footL.position.set(fl.x, fl.y, fl.z);
      vis.footR.position.set(fr.x, fr.y, fr.z);

      for (const w of vis.wires) w.visible = this.showWireframes;

      // 双腿连杆：髋部 → 脚部
      const qP = new THREE.Quaternion(pr.x, pr.y, pr.z, pr.w);
      const hipL = new THREE.Vector3(-0.11, -0.04, 0).applyQuaternion(qP).add(vis.pelvis.position);
      const hipR = new THREE.Vector3( 0.11, -0.04, 0).applyQuaternion(qP).add(vis.pelvis.position);
      placeLimb(vis.legL, hipL, vis.footL.position);
      placeLimb(vis.legR, hipR, vis.footR.position);

      // 双臂连杆：肩部 → 实时抓握锚点（未抓握时自然垂于体侧）
      const qT = new THREE.Quaternion(tr.x, tr.y, tr.z, tr.w);
      const shL = new THREE.Vector3(-(r.torsoR + 0.03), 0.14, 0).applyQuaternion(qT).add(vis.torsoGroup.position);
      const shR = new THREE.Vector3(  r.torsoR + 0.03,  0.14, 0).applyQuaternion(qT).add(vis.torsoGroup.position);

      const gL = telemetry.gripVisuals.find((g) => g.riderId === r.id && g.id.endsWith('_L') && !g.broken);
      const gR = telemetry.gripVisuals.find((g) => g.riderId === r.id && g.id.endsWith('_R') && !g.broken);
      const isPiggy = r.hugType === 'piggyback';
      const handL = (gL && !isPiggy)
        ? new THREE.Vector3(gL.to.x, gL.to.y, gL.to.z)
        : isPiggy
          ? new THREE.Vector3(-(r.torsoR + 0.24), 0.18, 0.16).applyQuaternion(qT).add(vis.torsoGroup.position)
          : new THREE.Vector3(-(r.torsoR + 0.08), -0.18, 0.14).applyQuaternion(qT).add(vis.torsoGroup.position);
      const handR = (gR && !isPiggy)
        ? new THREE.Vector3(gR.to.x, gR.to.y, gR.to.z)
        : isPiggy
          ? new THREE.Vector3(  r.torsoR + 0.24,  0.18, 0.16).applyQuaternion(qT).add(vis.torsoGroup.position)
          : new THREE.Vector3(  r.torsoR + 0.08, -0.18, 0.14).applyQuaternion(qT).add(vis.torsoGroup.position);

      placeLimb(vis.armL, shL, handL);
      placeLimb(vis.armR, shR, handR);
    }

    // 4. 更新手部双向拉力彩色连线（绿→橙→红）
    while (this.gripGroup.children.length > 0) {
      const child = this.gripGroup.children.pop();
      child.geometry.dispose();
      child.material.dispose();
    }
    for (const g of telemetry.gripVisuals) {
      if (g.broken) continue;
      const color = g.ratio >= 0.8 ? '#ef4444' : g.ratio >= 0.45 ? '#f59e0b' : '#22c55e';
      const pts = [
        new THREE.Vector3(g.from.x, g.from.y, g.from.z),
        new THREE.Vector3(g.to.x, g.to.y, g.to.z),
      ];
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color, depthTest: false }),
      );
      line.renderOrder = 95;
      this.gripGroup.add(line);
    }

    // 5. 更新 3D 合成质心与地面铅垂投影
    const com = telemetry.com;
    this.comSphere.position.set(com.x, com.y, com.z);
    this.comRing.position.set(com.x, 0.015, com.z);
    const pArr = this.comPlumb.geometry.attributes.position.array;
    pArr[0] = com.x; pArr[1] = com.y; pArr[2] = com.z;
    pArr[3] = com.x; pArr[4] = 0.015; pArr[5] = com.z;
    this.comPlumb.geometry.attributes.position.needsUpdate = true;

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
