// 载具表现层：纯基础图形潮玩载具、避震压缩、过弯侧倾、翘轮抬头、前轮转向与滚动、F2 挂点调试。
import * as THREE from 'three';
import { createVehicleModel } from './asset_loader.js';

const _v = new THREE.Vector3();
const _waveMatrix = new THREE.Matrix4();
const _waveScale = new THREE.Vector3();
const _waveRotation = new THREE.Quaternion();

export class VehicleView {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'vehicle_root';
    scene.add(this.root);
    this.model = null;
    this.vehicleDef = null;
    this.debugGroup = null;
    this.debugVisible = false;
    this.stationGroup = null;
    this.slotMarkers = [];
    this.placementGhost = null;
    this.surfaceCollider = null;
    this.clearanceGauge = null;
    this.buffFx = null;
    this.wheelSpin = 0;
    this.driverHands = [new THREE.Vector3(), new THREE.Vector3()];
    this.time = 0;
  }

  setVehicle(vehicleDef, colorOverride = null) {
    this.clearModel();
    this.vehicleDef = vehicleDef;
    this.model = createVehicleModel(vehicleDef.id, colorOverride);
    this.wheelSpin = 0;
    this.root.add(this.model.group);
    this.buildDebugSlots();
    this.buildStationMarkers();
    this.buildBuffFx();
  }

  clearModel() {
    if (this.model) {
      this.root.remove(this.model.group);
      this.model.group.traverse((o) => {
        if (o.isMesh) {
          if (o.isInstancedMesh) o.dispose();
          if (!o.geometry.userData.assetShared) o.geometry.dispose();
          if (!o.material.__shared) o.material.dispose();
        }
      });
      this.model = null;
    }
    this.debugGroup = null;
    this.stationGroup = null;
    this.slotMarkers = [];
    this.placementGhost = null;
    this.surfaceCollider = null;
    this.clearanceGauge = null;
    this.buffFx = null;
  }

  buildStationMarkers() {
    if (!this.vehicleDef || !this.model) return;
    this.stationGroup = new THREE.Group();
    this.stationGroup.name = 'station_markers';
    this.stationGroup.visible = false;
    this.slotMarkers = [];
    const colors = { 1: '#2ECC71', 2: '#F1C40F', 3: '#E74C3C' };
    const ringGeo = new THREE.RingGeometry(0.151, 0.178, 24);
    ringGeo.rotateX(-Math.PI / 2);
    ringGeo.userData.assetShared = false;
    const coreGeo = new THREE.SphereGeometry(0.055, 8, 6);
    const hitGeo = new THREE.SphereGeometry(0.3, 8, 6);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    for (const slot of this.vehicleDef.slots) {
      const anchor = this.getSlotAnchor(slot);
      const holder = new THREE.Group();
      holder.position.set(...anchor.localPos);

      const ringMat = new THREE.MeshBasicMaterial({
        color: colors[slot.tier],
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
        depthTest: false,
      });
      const ring = new THREE.Mesh(ringGeo.clone(), ringMat);
      ring.userData.slotId = slot.id;
      ring.position.y = 0.05;
      ring.renderOrder = 20;
      holder.add(ring);

      const coreMat = new THREE.MeshBasicMaterial({
        color: colors[slot.tier],
        transparent: true,
        opacity: 0.78,
        depthTest: false,
      });
      const core = new THREE.Mesh(coreGeo.clone(), coreMat);
      core.position.y = 0.22;
      core.renderOrder = 21;
      holder.add(core);

      const hit = new THREE.Mesh(hitGeo.clone(), hitMat.clone());
      hit.position.y = 0.42;
      hit.userData.slotId = slot.id;
      holder.add(hit);

      this.stationGroup.add(holder);
      this.slotMarkers.push({ slot, holder, ring, core, hit, baseColor: colors[slot.tier] });
    }

    // 固定司机专属底座环（深蓝锁环，在站台与乘客绿/黄/红挂点一眼区分）
    if (this.vehicleDef.driver?.seat) {
      const ds = this.vehicleDef.driver.seat;
      const dRing = new THREE.Mesh(
        new THREE.RingGeometry(0.17, 0.24, 24).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          color: '#1E88E5',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.72,
          depthTest: false,
        }),
      );
      dRing.position.set(ds[0], ds[1] + 0.03, ds[2]);
      dRing.renderOrder = 18;
      this.stationGroup.add(dRing);
    }

    // UE 风格 3D 幽灵人形落点预览（悬停车身或空位时实时显示半透明人形剪影与朝向）
    const ghost = new THREE.Group();
    const ghostMat = new THREE.MeshBasicMaterial({
      color: '#5CE1E6',
      transparent: true,
      opacity: 0.45,
      depthTest: false,
      depthWrite: false,
    });
    const ghostRingMat = new THREE.MeshBasicMaterial({
      color: '#5CE1E6',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });
    const gRing = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.25, 20).rotateX(-Math.PI / 2), ghostRingMat);
    gRing.position.y = 0.05;
    gRing.renderOrder = 28;
    const gTip = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.20, 4), ghostRingMat);
    gTip.rotation.x = Math.PI / 2;
    gTip.position.set(0, 0.09, 0.36);
    gTip.renderOrder = 28;
    const gBody = new THREE.Group();
    const gTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.28, 4, 8), ghostMat);
    gTorso.position.set(0, 0.48, 0);
    gTorso.renderOrder = 27;
    const gHead = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 7), ghostMat);
    gHead.position.set(0, 0.88, 0.01);
    gHead.renderOrder = 27;
    gBody.add(gTorso, gHead);
    ghost.add(gRing, gTip, gBody);
    ghost.userData = { body: gBody, ghostMat, ghostRingMat };
    ghost.visible = false;
    this.stationGroup.add(ghost);
    this.placementGhost = ghost;

    // 透明车身放置包络盒（支持在车体/车顶/侧边任意 3D 点落位放人）
    const v = this.vehicleDef;
    const surf = new THREE.Mesh(
      new THREE.BoxGeometry(v.baseHalfWidth * 2 + 0.95, v.baseHeight + 0.65, v.length + 0.65),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    surf.position.set(0, (v.baseHeight + 0.65) * 0.5 + 0.12, 0);
    this.stationGroup.add(surf);
    this.surfaceCollider = surf;

    // 站台 3D 限高警戒参考线（2.25m 晾衣绳净空可视化，切趴伏达标后即时转绿/消隐）
    const gauge = new THREE.Mesh(
      new THREE.BoxGeometry(v.baseHalfWidth * 2 + 1.35, 0.055, 0.055),
      new THREE.MeshBasicMaterial({ color: '#E63946', transparent: true, opacity: 0.78, depthTest: false }),
    );
    gauge.position.set(0, 2.25, 0);
    gauge.renderOrder = 26;
    gauge.visible = false;
    this.stationGroup.add(gauge);
    this.clearanceGauge = gauge;

    this.model.chassis.add(this.stationGroup);
  }

  setPlacementPreview(localPos, yaw = 0, visible = false, pose = 'sit', valid = true) {
    if (!this.placementGhost) return;
    this.placementGhost.visible = !!visible && !!localPos;
    if (this.placementGhost.visible) {
      this.placementGhost.position.set(localPos[0], localPos[1], localPos[2]);
      this.placementGhost.rotation.y = yaw ?? 0;
      const { body, ghostMat, ghostRingMat } = this.placementGhost.userData;
      const col = valid ? '#5CE1E6' : '#FF4D4F';
      if (ghostMat) ghostMat.color.set(col);
      if (ghostRingMat) ghostRingMat.color.set(col);
      if (body) {
        body.rotation.x = pose === 'prone' ? 1.25 : 0;
        body.position.y = pose === 'stand' ? 0.42 : pose === 'prone' ? -0.14 : 0;
      }
    }
  }

  updateStationMarkers(sim, selectedSlotId, visible, time = 0, moveMode = false, hasHeightHazard = false) {
    if (!this.stationGroup) return;
    this.stationGroup.visible = !!visible;
    if (!visible || !sim) return;
    for (let i = 0; i < this.slotMarkers.length; i += 1) {
      const m = this.slotMarkers[i];
      const anchor = this.getSlotAnchor(m.slot);
      const occupied = sim.isOccupied(m.slot.id);
      const pl = occupied ? sim.getPlacement(m.slot.id) : null;
      const [ox, oy, oz] = pl?.offset ?? [0, 0, 0];
      m.holder.position.set(anchor.localPos[0] + ox, anchor.localPos[1] + oy, anchor.localPos[2] + oz);
      const canLoad = !occupied && sim.canLoad(m.slot.id);
      const selected = m.slot.id === selectedSlotId;
      const isMoveTarget = moveMode && selectedSlotId && !selected && (occupied || canLoad);
      const pulse = 1 + Math.sin(time * 5 + i * 0.7) * 0.12;
      m.ring.visible = !selected;
      if (selected) {
        m.core.visible = false;
      } else if (isMoveTarget) {
        m.ring.material.color.set('#FFD23F');
        m.ring.material.opacity = 0.96;
        m.ring.scale.setScalar(1.18 * pulse);
        m.core.visible = !occupied;
        m.core.material.color.set('#FFD23F');
        m.core.position.y = 0.22 + Math.sin(time * 6 + i) * 0.05;
      } else if (occupied) {
        m.ring.material.color.set(m.baseColor);
        m.ring.material.opacity = 0.27;
        m.ring.scale.setScalar(0.98);
        m.core.visible = false;
      } else if (canLoad) {
        m.ring.material.color.set(m.baseColor);
        m.ring.material.opacity = 0.78;
        m.ring.scale.setScalar(pulse);
        m.core.visible = true;
        m.core.material.color.set(m.baseColor);
        m.core.position.y = 0.2 + Math.sin(time * 4 + i) * 0.05;
      } else {
        // 需先放置支撑位
        m.ring.material.color.set('#9BA3B4');
        m.ring.material.opacity = 0.35;
        m.ring.scale.setScalar(0.82);
        m.core.visible = true;
        m.core.material.color.set('#9BA3B4');
        m.core.position.y = 0.16;
      }
    }
    if (this.clearanceGauge) {
      const showWarn = hasHeightHazard && sim.count > 0 && sim.topHeight > 2.26;
      const showSafe = hasHeightHazard && sim.count > 0 && !showWarn && sim.topHeight > 1.95;
      this.clearanceGauge.visible = showWarn || showSafe;
      if (showWarn) {
        this.clearanceGauge.material.color.set('#E63946');
        this.clearanceGauge.material.opacity = 0.58 + Math.sin(time * 8) * 0.24;
      } else if (showSafe) {
        this.clearanceGauge.material.color.set('#2ECC71');
        this.clearanceGauge.material.opacity = 0.34;
      }
    }
  }

  pickSlot(raycaster) {
    if (!this.stationGroup || !this.stationGroup.visible) return null;
    this.root.updateMatrixWorld(true);
    const hits = raycaster.intersectObjects(
      this.slotMarkers.map((m) => m.hit),
      false,
    );
    return hits.length ? hits[0].object.userData.slotId : null;
  }

  /**
   * 站台 3D 拾取：优先命中已放置乘客（方便点击调整），其次空挂点，最后命中车身任意 3D 表面直接落位。
   */
  pickStationTarget(raycaster, sim) {
    if (!this.stationGroup || !this.stationGroup.visible || !this.model) return null;
    this.root.updateMatrixWorld(true);
    // 人体由当前帧的实例网格拾取；脚下可见的落位环仍是一个明确的点击目标。
    const occupiedHits = this.slotMarkers.filter((m) => m.ring.visible && sim?.isOccupied(m.slot.id)).map((m) => m.ring);
    if (occupiedHits.length) {
      const h = raycaster.intersectObjects(occupiedHits, false);
      if (h.length) return { kind: 'occupied', slotId: h[0].object.userData.slotId };
    }
    const emptyHits = this.slotMarkers.filter((m) => !sim?.isOccupied(m.slot.id)).map((m) => m.hit);
    if (emptyHits.length) {
      const h = raycaster.intersectObjects(emptyHits, false);
      if (h.length) {
        const pt = this.model.chassis.worldToLocal(h[0].point.clone());
        return { kind: 'slot', slotId: h[0].object.userData.slotId, localPos: [pt.x, pt.y, pt.z] };
      }
    }
    const surfaceTargets = [];
    const body = this.model.chassis.getObjectByName('body_chassis');
    if (body) surfaceTargets.push(body);
    if (this.surfaceCollider) surfaceTargets.push(this.surfaceCollider);
    if (surfaceTargets.length) {
      const h = raycaster.intersectObjects(surfaceTargets, true);
      if (h.length) {
        const pt = this.model.chassis.worldToLocal(h[0].point.clone());
        const v = this.vehicleDef;
        const clamped = [
          Math.max(-(v.baseHalfWidth + 0.55), Math.min(v.baseHalfWidth + 0.55, pt.x)),
          Math.max(0.45, Math.min(v.baseHeight + 0.9, pt.y)),
          Math.max(-(v.length * 0.5 + 0.4), Math.min(v.length * 0.5 + 0.4, pt.z)),
        ];
        return { kind: 'surface', localPos: clamped };
      }
    }
    return null;
  }

  buildBuffFx() {
    if (!this.model || !this.vehicleDef) return;
    const fx = new THREE.Group();
    fx.name = 'vehicle_buff_fx';
    const w = this.vehicleDef.baseHalfWidth * 2 + 0.55;
    const len = this.vehicleDef.length + 0.35;
    const h = this.vehicleDef.baseHeight;

    // 弹力绑货绳发光环带
    const bungee = new THREE.Mesh(
      new THREE.TorusGeometry(Math.max(w, len) * 0.42, 0.055, 6, 22),
      new THREE.MeshBasicMaterial({ color: '#FF7B24', transparent: true, opacity: 0.85 }),
    );
    bungee.rotation.x = Math.PI / 2;
    bungee.position.y = h * 0.75;
    bungee.visible = false;
    fx.add(bungee);

    // 节庆气球束
    const balloons = new THREE.Group();
    const bColors = ['#FF595E', '#FFCA3A', '#8AC926', '#1982C4', '#FF70A6'];
    const bOffsets = [
      [0, h + 1.45, 0],
      [-0.36, h + 1.25, 0.22],
      [0.36, h + 1.3, 0.18],
      [-0.28, h + 1.2, -0.26],
      [0.3, h + 1.18, -0.24],
    ];
    const orbMaterial = new THREE.MeshLambertMaterial({ emissive: 0xffffff, emissiveIntensity: 0.22 });
    // 原有球体的自发光色与表面色相同，实例色同时作用于这两项。
    orbMaterial.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance *= diffuseColor.rgb;',
      );
    };
    const orbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 9, 7), orbMaterial, bOffsets.length);
    const strings = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.012, 0.012, 1, 4),
      new THREE.MeshBasicMaterial({ color: '#FFF7E6' }),
      bOffsets.length,
    );
    const balloonMatrix = new THREE.Matrix4();
    const balloonColor = new THREE.Color();
    for (let i = 0; i < bOffsets.length; i += 1) {
      const [bx, by, bz] = bOffsets[i];
      orbs.setMatrixAt(i, balloonMatrix.makeTranslation(bx, by, bz));
      orbs.setColorAt(i, balloonColor.set(bColors[i]));
      balloonMatrix.makeScale(1, by - h * 0.7, 1).setPosition(bx * 0.5, (by + h * 0.7) * 0.5, bz * 0.5);
      strings.setMatrixAt(i, balloonMatrix);
    }
    balloons.add(orbs, strings);
    balloons.visible = false;
    fx.add(balloons);

    // 磁铁环是无厚度的平面，每个视角只见一侧，可单趟绘制双面材质。
    const magnet = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(w, len) * 0.52, Math.max(w, len) * 0.62, 24),
      new THREE.MeshBasicMaterial({ color: '#FF4D6D', side: THREE.DoubleSide, transparent: true, opacity: 0.7, forceSinglePass: true }),
    );
    magnet.rotation.x = -Math.PI / 2;
    magnet.position.y = 0.12;
    magnet.visible = false;
    fx.add(magnet);

    // 两道声波从车头向前依次推开，共用一批实例。
    const hornWave = new THREE.InstancedMesh(
      new THREE.TorusGeometry(1, 0.045, 5, 28),
      new THREE.MeshBasicMaterial({ color: '#FFD864', transparent: true, depthWrite: false, toneMapped: false }),
      2,
    );
    hornWave.name = 'horn_sound_waves';
    hornWave.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    hornWave.frustumCulled = false;
    hornWave.count = 0;
    hornWave.visible = false;
    fx.add(hornWave);

    this.model.chassis.add(fx);
    this.buffFx = { group: fx, bungee, balloons, magnet, hornWave };
  }

  buildDebugSlots() {
    if (!this.vehicleDef) return;
    this.debugGroup = new THREE.Group();
    this.debugGroup.visible = this.debugVisible;
    const colors = { 1: '#2ECC71', 2: '#F1C40F', 3: '#E74C3C' };
    for (const slot of this.vehicleDef.slots) {
      const geo = new THREE.OctahedronGeometry(slot.tier === 3 ? 0.12 : 0.16, 0);
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: colors[slot.tier], wireframe: true, depthTest: false }),
      );
      m.position.set(...this.getSlotAnchor(slot).localPos);
      m.renderOrder = 999;
      this.debugGroup.add(m);
    }
    this.model.chassis.add(this.debugGroup);
  }

  getSlotAnchor(slot) {
    return this.model?.slots?.get(slot.id) ?? slot;
  }

  toggleDebug() {
    this.debugVisible = !this.debugVisible;
    if (this.debugGroup) this.debugGroup.visible = this.debugVisible;
    return this.debugVisible;
  }

  /** pose: { x, y, z, speed, steer, suspension, roll, wheelie, turbo, ducking } */
  setPose(pose, dt) {
    this.time += dt;
    this.root.position.set(pose.x, pose.y, pose.z);
    if (!this.model) return;
    const chassis = this.model.chassis;
    const bounce = Math.sin(this.time * 14) * 0.006 * Math.min(1, pose.speed / 6);
    chassis.position.y = -(pose.suspension ?? 0) + bounce;
    chassis.rotation.z = pose.roll ?? 0;
    chassis.rotation.x = -(pose.wheelie ?? 0) * 0.24 + (pose.accelWheelie ?? 0) * -0.05;
    chassis.rotation.y = 0;
    if (this.model.handlebar) {
      if (this.vehicleDef.id === 'truck') this.model.handlebar.rotation.z = -(pose.steer ?? 0) * 0.42;
      else this.model.handlebar.rotation.y = (pose.steer ?? 0) * 0.2;
    }
    const spinDelta = ((pose.speed ?? 0) / 0.32) * dt;
    this.wheelSpin += spinDelta;
    for (const w of this.model.wheels) {
      w.spin.rotation.x = this.wheelSpin;
      if (w.front) w.pivot.rotation.y = (pose.steer ?? 0) * 0.24;
    }
    if (this.model.headlightMesh) {
      this.model.headlightMesh.material.emissiveIntensity = pose.turbo ? 1.4 : 0.6;
    }
    if (this.buffFx) {
      const fx = this.buffFx;
      fx.bungee.visible = !!pose.bungee;
      if (fx.bungee.visible) {
        const s = 1 + Math.sin(this.time * 10) * 0.04;
        fx.bungee.scale.set(s, s, 1);
      }
      fx.balloons.visible = !!pose.balloon;
      if (fx.balloons.visible) {
        fx.balloons.position.y = Math.sin(this.time * 5.5) * 0.1;
        fx.balloons.rotation.z = -(pose.roll ?? 0) * 0.7;
      }
      fx.magnet.visible = !!pose.magnet;
      if (fx.magnet.visible) {
        const s = 1 + Math.sin(this.time * 8) * 0.12;
        fx.magnet.scale.setScalar(s);
      }
      const hw = pose.hornWave ?? 0;
      fx.hornWave.visible = hw > 0 && hw < 1;
      fx.hornWave.count = 0;
      if (fx.hornWave.visible) {
        const nose = this.vehicleDef.length * 0.5;
        for (const delay of [0, 0.22]) {
          if (hw < delay) continue;
          const age = (hw - delay) / (1 - delay);
          _v.set(0, 0.82 + age * 0.35, nose + 0.15 + age * 18);
          _waveScale.set(0.62 + age * 4.0, 0.32 + age * 0.95, 1);
          _waveMatrix.compose(_v, _waveRotation, _waveScale);
          fx.hornWave.setMatrixAt(fx.hornWave.count++, _waveMatrix);
        }
        fx.hornWave.instanceMatrix.needsUpdate = true;
        fx.hornWave.material.color.set(pose.disco ? '#61FFE0' : '#FFD864');
        fx.hornWave.material.opacity = Math.min(0.88, (1 - hw) * 2.8);
      }
    }
    this.root.updateMatrixWorld(true);
  }

  getChassisMatrix() {
    if (!this.model) return null;
    this.model.chassis.updateWorldMatrix(true, false);
    return this.model.chassis.matrixWorld;
  }

  getDriverHands() {
    const { handlebar, gripHalfWidth } = this.model;
    handlebar.updateWorldMatrix(true, false);
    this.driverHands[0].set(-gripHalfWidth, 0, 0).applyMatrix4(handlebar.matrixWorld);
    this.driverHands[1].set(gripHalfWidth, 0, 0).applyMatrix4(handlebar.matrixWorld);
    return this.driverHands;
  }

  getRearWorld(out = _v, offsetY = 0.35) {
    if (!this.model) return out.set(0, 0, 0);
    const len = this.vehicleDef?.length ?? 2.2;
    out.set(0, offsetY, -len * 0.48);
    this.model.group.localToWorld(out);
    return out;
  }

  dispose() {
    this.clearModel();
    this.scene.remove(this.root);
  }
}
