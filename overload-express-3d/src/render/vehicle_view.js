// 载具表现层：程序化/GLB 双模、避震压缩、过弯侧倾、翘轮抬头、车轮滚动与 F2 挂点调试。
import * as THREE from 'three';
import { createVehicleModel } from './asset_loader.js';

const _v = new THREE.Vector3();

function paintedMaterial(material, originalColor, paint) {
  const result = material.clone();
  const original = new THREE.Color(originalColor);
  const target = new THREE.Color(paint);
  result.onBeforeCompile = (shader) => {
    shader.uniforms.originalPaint = { value: original };
    shader.uniforms.targetPaint = { value: target };
    shader.fragmentShader = `uniform vec3 originalPaint; uniform vec3 targetPaint;\n` +
      shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        vec3 rgb = diffuseColor.rgb;
        vec3 chroma = rgb - vec3(dot(rgb, vec3(0.333333)));
        vec3 sourceChroma = originalPaint - vec3(dot(originalPaint, vec3(0.333333)));
        float weight = smoothstep(0.58, 0.90, dot(normalize(chroma + 1e-5), normalize(sourceChroma)));
        weight *= smoothstep(0.025, 0.12, length(chroma));
        float shade = max(max(rgb.r, rgb.g), rgb.b);
        vec3 repaint = shade * targetPaint / max(max(targetPaint.r, targetPaint.g), targetPaint.b);
        diffuseColor.rgb = mix(rgb, repaint, weight);
      `);
  };
  return result;
}

function createImportedVehicle(source, def, paint) {
  const asset = source.scene.clone(true);
  asset.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(asset, true);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = new THREE.Vector3(def.baseHalfWidth * 2 / size.x, def.baseHeight / size.y, def.length / size.z);
  const group = new THREE.Group();
  group.name = `vehicle_${def.id}`;
  const chassis = new THREE.Group();
  group.add(chassis);
  const body = asset.getObjectByName('body_chassis');
  const toGame = new THREE.Matrix4().makeScale(scale.x, scale.y, scale.z)
    .multiply(new THREE.Matrix4().makeTranslation(-center.x, -bounds.min.y, -center.z));
  const bodyMatrix = toGame.clone().multiply(body.matrixWorld);
  bodyMatrix.decompose(body.position, body.quaternion, body.scale);
  body.castShadow = true;
  if (paint && paint.toLowerCase() !== def.color.toLowerCase()) {
    body.material = paintedMaterial(body.material, def.color, paint);
  }
  chassis.add(body);
  const slots = new Map();
  // Models without Empty nodes use the matching gameplay attachment points.
  for (const slot of def.slots) {
    const marker = asset.getObjectByName(slot.id);
    if (!marker) continue;
    const matrix = toGame.clone().multiply(marker.matrixWorld);
    const direction = new THREE.Vector3(0, 0, 1).transformDirection(matrix);
    slots.set(slot.id, {
      localPos: new THREE.Vector3().setFromMatrixPosition(matrix).toArray(),
      faceYaw: Math.atan2(direction.x, direction.z),
    });
  }
  const wheels = source.wheelNames.map((name) => {
    const mesh = asset.getObjectByName(name);
    const pivot = new THREE.Group();
    const spin = new THREE.Group();
    const matrix = toGame.clone().multiply(mesh.matrixWorld);
    matrix.decompose(pivot.position, pivot.quaternion, pivot.scale);
    mesh.position.set(0, 0, 0);
    mesh.quaternion.identity();
    mesh.scale.setScalar(1);
    mesh.castShadow = true;
    group.add(pivot);
    pivot.add(spin);
    spin.add(mesh);
    return { pivot, spin, front: name.startsWith('wheel_f'), imported: true };
  });
  return { group, chassis, wheels, slots, imported: true };
}

export class VehicleView {
  constructor(scene, assets = {}) {
    this.scene = scene;
    this.assets = assets;
    this.root = new THREE.Group();
    this.root.name = 'vehicle_root';
    scene.add(this.root);
    this.model = null;
    this.vehicleDef = null;
    this.debugGroup = null;
    this.debugVisible = false;
    this.wheelSpin = 0;
    this.time = 0;
  }

  setVehicle(vehicleDef, colorOverride = null) {
    this.clearModel();
    this.vehicleDef = vehicleDef;
    const source = this.assets[vehicleDef.id];
    this.model = source ? createImportedVehicle(source, vehicleDef, colorOverride) :
      createVehicleModel(vehicleDef.id, colorOverride);
    this.wheelSpin = 0;
    this.root.add(this.model.group);
    this.buildDebugSlots();
  }

  clearModel() {
    if (this.model) {
      this.root.remove(this.model.group);
      this.model.group.traverse((o) => {
        if (o.isMesh) {
          if (!o.geometry.userData.assetShared) o.geometry.dispose();
          if (!o.material.__shared) o.material.dispose();
        }
      });
      this.model = null;
    }
    if (this.debugGroup) {
      this.root.remove(this.debugGroup);
      this.debugGroup = null;
    }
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
      this.model.handlebar.rotation.y = (pose.steer ?? 0) * 0.2;
    }
    const spinDelta = ((pose.speed ?? 0) / 0.32) * dt;
    this.wheelSpin += spinDelta;
    for (const w of this.model.wheels) {
      if (w.imported) {
        w.spin.rotation.x = this.wheelSpin;
        if (w.front) w.pivot.rotation.y = (pose.steer ?? 0) * 0.22;
      } else {
        w.spin.rotation.y = this.wheelSpin;
      }
    }
    if (this.model.headlightMesh) {
      this.model.headlightMesh.material.emissiveIntensity = pose.turbo ? 1.4 : 0.6;
    }
    this.root.updateMatrixWorld(true);
  }

  getChassisMatrix() {
    if (!this.model) return null;
    this.model.chassis.updateWorldMatrix(true, false);
    return this.model.chassis.matrixWorld;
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
