// 程序化资产工厂，为缺少可用 GLB 的物件提供同构表现。

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const PALETTE = {
  skyTop: '#4FA8E8',
  skyHorizon: '#FFD39B',
  fog: '#FFD39B',
  asphalt: '#4A4E59',
  lane: '#F4D35E',
  zebra: '#FFFFFF',
  sidewalk: '#D8C3A5',
  curbRed: '#E63946',
  curbWhite: '#F8F9FA',
  buildingA: '#F2CC8F',
  buildingB: '#E07A5F',
  buildingC: '#81B29A',
  buildingD: '#F4A261',
  green: '#2ECC71',
  yellow: '#F1C40F',
  red: '#E74C3C',
  cream: '#FFF7E6',
  dark: '#2B2D42',
  glass: '#9BD3E8',
  wood: '#8B5E34',
  gold: '#FFC94A',
  turbo: '#18C9D8',
  dust: '#D9CDB8',
};

export const OUT_THEMES = [
  { shirt: '#4FA8E8', pants: '#2B3A55', shoes: '#FFFFFF' },
  { shirt: '#F1C40F', pants: '#5B4636', shoes: '#2B2D42' },
  { shirt: '#FF7B9C', pants: '#2E6F6C', shoes: '#FFF7E6' },
  { shirt: '#7FD8BE', pants: '#37474F', shoes: '#F8F9FA' },
  { shirt: '#B39DDB', pants: '#6A1B4D', shoes: '#2B2D42' },
  { shirt: '#F4A261', pants: '#1D3557', shoes: '#FFFFFF' },
];

export const SKIN_TONES = ['#F2C9A0', '#E0AC7E', '#C68642', '#8D5524'];
export const HAIR_TONES = ['#2B2D42', '#4A3728', '#1B1B1B', '#5D4037'];
export const ACCESSORY_TYPES = ['helmet', 'strawhat', 'cap', 'backpack', 'briefcase'];

const materialCache = new Map();
export function mat(color, opts = {}) {
  const key = `${color}|${opts.emissive ?? ''}|${opts.transparent ?? false}|${opts.opacity ?? 1}|${opts.flat !== false}`;
  if (!materialCache.has(key)) {
    const m = new THREE.MeshLambertMaterial({
      color: new THREE.Color(color),
      flatShading: opts.flat !== false,
      emissive: opts.emissive ? new THREE.Color(opts.emissive) : 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 1,
      transparent: !!opts.transparent,
      opacity: opts.opacity ?? 1,
    });
    m.__shared = true;
    materialCache.set(key, m);
  }
  return materialCache.get(key);
}

export function disposeMaterialCache() {
  for (const m of materialCache.values()) m.dispose();
  materialCache.clear();
}

const box = (w, h, d, color, x, y, z, opts = {}) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  mesh.position.set(x, y, z);
  mesh.castShadow = opts.shadow !== false;
  mesh.receiveShadow = !!opts.receive;
  return mesh;
};

const cyl = (rTop, rBottom, h, seg, color, x, y, z, opts = {}) => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, seg), mat(color, opts));
  mesh.position.set(x, y, z);
  mesh.castShadow = opts.shadow !== false;
  return mesh;
};

function makeWheel(radius, width, color = PALETTE.dark, hubColor = '#B0B7C3') {
  const pivot = new THREE.Group();
  pivot.rotation.z = Math.PI / 2;
  const spin = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 12), mat(color));
  tire.castShadow = true;
  spin.add(tire);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.45, radius * 0.45, width + 0.02, 8), mat(hubColor));
  spin.add(hub);
  pivot.add(spin);
  return { pivot, spin };
}

function makeVehicleGroup() {
  const group = new THREE.Group();
  const chassis = new THREE.Group();
  group.add(chassis);
  return { group, chassis, wheels: [], handlebar: null, headlightMesh: null };
}

function escooter(color) {
  const v = makeVehicleGroup();
  const c = v.chassis;
  c.add(box(0.46, 0.16, 1.15, PALETTE.dark, 0, 0.38, 0.02)); // deck
  c.add(box(0.5, 0.1, 0.9, color, 0, 0.46, 0.02));
  const column = cyl(0.06, 0.09, 0.7, 8, PALETTE.dark, 0, 0.78, 0.6);
  column.rotation.x = 0.22;
  c.add(column);
  v.handlebar = new THREE.Group();
  v.handlebar.position.set(0, 1.05, 0.68);
  v.handlebar.add(cyl(0.035, 0.035, 0.68, 6, '#3B3B3B', 0, 0, 0).rotateZ(Math.PI / 2));
  v.handlebar.add(box(0.14, 0.09, 0.16, PALETTE.cream, 0, 0.02, 0.12));
  c.add(v.handlebar);
  c.add(box(0.52, 0.14, 0.62, '#8B5E34', 0, 0.78, -0.32)); // seat
  c.add(box(0.58, 0.06, 0.34, '#6F4A2A', 0, 0.86, -0.35, { shadow: false }));
  c.add(box(0.44, 0.08, 0.34, '#C7CEDA', 0, 0.62, -0.85, { shadow: false })); // rear rack
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), mat(PALETTE.yellow, { emissive: PALETTE.yellow, emissiveIntensity: 0.6 }));
  light.position.set(0, 0.98, 0.86);
  light.castShadow = false;
  c.add(light);
  v.headlightMesh = light;
  c.add(box(0.34, 0.1, 0.5, color, 0, 0.6, -0.62, { shadow: false }));
  const fw = makeWheel(0.29, 0.13);
  const rw = makeWheel(0.29, 0.13);
  fw.pivot.position.set(0, 0.29, 0.78);
  rw.pivot.position.set(0, 0.29, -0.72);
  v.group.add(fw.pivot, rw.pivot);
  v.wheels.push({ ...fw, front: true }, { ...rw, front: false });
  return v;
}

function moto(color) {
  const v = makeVehicleGroup();
  const c = v.chassis;
  c.add(box(0.26, 0.2, 1.3, '#3B3B3B', 0, 0.62, 0.02));
  c.add(box(0.42, 0.3, 0.55, color, 0, 0.88, 0.42)); // tank
  c.add(box(0.36, 0.12, 1.15, '#5B3A24', 0, 0.86, -0.28)); // long seat
  c.add(box(0.5, 0.06, 0.5, '#C7CEDA', 0, 0.72, -0.9)); // rack
  const col = cyl(0.04, 0.05, 0.6, 8, PALETTE.dark, 0, 0.95, 0.78);
  col.rotation.x = 0.18;
  c.add(col);
  v.handlebar = new THREE.Group();
  v.handlebar.position.set(0, 1.08, 0.86);
  v.handlebar.add(cyl(0.03, 0.03, 0.72, 6, '#2B2D42', 0, 0, 0).rotateZ(Math.PI / 2));
  c.add(v.handlebar);
  c.add(cyl(0.05, 0.05, 0.7, 6, '#B0B7C3', 0.24, 0.5, -0.35).rotateX(Math.PI / 2)); // exhaust
  c.add(box(0.8, 0.05, 0.3, '#6B7A8F', 0, 0.5, -0.02)); // footpegs
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), mat(PALETTE.yellow, { emissive: PALETTE.yellow, emissiveIntensity: 0.6 }));
  light.position.set(0, 0.98, 0.98);
  c.add(light);
  v.headlightMesh = light;
  const fw = makeWheel(0.33, 0.14);
  const rw = makeWheel(0.33, 0.14);
  fw.pivot.position.set(0, 0.33, 0.86);
  rw.pivot.position.set(0, 0.33, -0.82);
  v.group.add(fw.pivot, rw.pivot);
  v.wheels.push({ ...fw, front: true }, { ...rw, front: false });
  return v;
}

function tuktuk(color) {
  const v = makeVehicleGroup();
  const c = v.chassis;
  c.add(box(1.28, 0.5, 1.9, color, 0, 0.62, -0.15)); // lower body
  c.add(box(1.16, 0.9, 0.9, color, 0, 1.05, 0.62)); // cabin front
  c.add(box(1.16, 0.7, 0.75, '#F8F1DC', 0, 1.05, -0.62)); // cabin rear panel
  c.add(box(1.34, 0.12, 1.75, '#2ECC71', 0, 1.62, -0.12)); // green roof
  c.add(box(1.2, 0.08, 1.5, PALETTE.cream, 0, 1.72, -0.12)); // roof rack
  c.add(box(0.9, 0.35, 0.06, PALETTE.glass, 0, 1.16, 1.08)); // windshield
  c.add(box(0.46, 0.12, 0.62, '#8B5E34', 0, 0.78, 0.28)); // seat bench
  c.add(box(0.46, 0.12, 0.62, '#8B5E34', 0, 0.78, -0.4));
  // 车门 grab poles
  for (const sx of [-0.62, 0.62]) {
    c.add(cyl(0.03, 0.03, 1.05, 6, '#B0B7C3', sx, 1.02, 0.42));
    c.add(cyl(0.03, 0.03, 1.05, 6, '#B0B7C3', sx, 1.02, -0.28));
  }
  c.add(box(1.2, 0.16, 0.24, '#3B3B3B', 0, 0.34, -1.06)); // rear bumper step
  c.add(box(0.4, 0.16, 0.2, color, 0, 0.55, 1.35)); // front mudguard
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), mat(PALETTE.yellow, { emissive: PALETTE.yellow, emissiveIntensity: 0.7 }));
  light.position.set(0, 0.86, 1.24);
  c.add(light);
  v.headlightMesh = light;
  const fw = makeWheel(0.3, 0.12);
  const rl = makeWheel(0.3, 0.14);
  const rr = makeWheel(0.3, 0.14);
  fw.pivot.position.set(0, 0.3, 1.02);
  rl.pivot.position.set(-0.55, 0.3, -0.86);
  rr.pivot.position.set(0.55, 0.3, -0.86);
  v.group.add(fw.pivot, rl.pivot, rr.pivot);
  v.wheels.push({ ...fw, front: true }, { ...rl, front: false }, { ...rr, front: false });
  return v;
}

function pickup(color) {
  const v = makeVehicleGroup();
  const c = v.chassis;
  c.add(box(1.8, 0.42, 4.35, color, 0, 0.72, 0)); // main body
  c.add(box(1.72, 0.9, 1.4, color, 0, 1.32, 0.95)); // cab
  c.add(box(1.62, 0.16, 1.46, PALETTE.cream, 0, 1.84, 0.95)); // white roof
  c.add(box(1.6, 0.5, 0.06, PALETTE.glass, 0, 1.46, 1.66)); // windshield
  c.add(box(0.06, 0.5, 1.1, PALETTE.glass, -0.87, 1.46, 0.95));
  c.add(box(0.06, 0.5, 1.1, PALETTE.glass, 0.87, 1.46, 0.95));
  c.add(box(1.7, 0.12, 2.3, '#8B5E34', 0, 0.94, -0.95)); // bed floor
  for (const sx of [-0.86, 0.86]) {
    c.add(box(0.08, 0.5, 2.3, PALETTE.cream, sx, 1.15, -0.95)); // bed rails
  }
  c.add(box(1.74, 0.5, 0.08, PALETTE.cream, 0, 1.15, -2.08)); // tailgate
  c.add(box(0.08, 0.75, 0.08, '#B0B7C3', -0.55, 1.6, 0.32)); // roll bar
  c.add(box(0.08, 0.75, 0.08, '#B0B7C3', 0.55, 1.6, 0.32));
  c.add(box(1.18, 0.08, 0.08, '#B0B7C3', 0, 1.95, 0.32));
  c.add(box(0.3, 0.16, 0.5, '#F1C40F', -0.9, 0.8, 0.2)); // side stripe accents
  c.add(box(0.3, 0.16, 0.5, '#F1C40F', 0.9, 0.8, 0.2));
  c.add(box(1.7, 0.18, 0.24, '#3B3B3B', 0, 0.5, -2.2)); // rear step bumper
  c.add(box(1.56, 0.18, 0.3, '#C7CEDA', 0, 0.52, 2.15)); // front bumper
  const lightL = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), mat(PALETTE.cream, { emissive: PALETTE.yellow, emissiveIntensity: 0.5 }));
  lightL.position.set(-0.6, 0.95, 2.18);
  const lightR = lightL.clone();
  lightR.position.x = 0.6;
  c.add(lightL, lightR);
  v.headlightMesh = lightL;
  const wheelsSpec = [
    [-0.92, 0.44, 1.45],
    [0.92, 0.44, 1.45],
    [-0.92, 0.44, -1.25],
    [0.92, 0.44, -1.25],
  ];
  for (const [x, y, z] of wheelsSpec) {
    const w = makeWheel(0.42, 0.18);
    w.pivot.position.set(x, y, z);
    v.group.add(w.pivot);
    v.wheels.push({ ...w, front: z > 0 });
  }
  return v;
}

export const VEHICLE_BUILDERS = {
  escooter,
  moto,
  tuktuk,
  pickup,
};

/** 将容器下直接挂载的静态网格按顶点色合并为单 Mesh（跳过自发光/动画组，如车把） */
export function mergeStaticChildren(root, castShadow = true) {
  const meshes = root.children.filter((c) => {
    if (!c.isMesh) return false;
    const em = c.material?.emissive;
    return !(em && em.r + em.g + em.b > 0.01);
  });
  if (meshes.length < 2) return;
  const geos = [];
  for (const mesh of meshes) {
    mesh.updateMatrix();
    const g = mesh.geometry.clone().applyMatrix4(mesh.matrix);
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    const col = mesh.material.color;
    for (let i = 0; i < count; i += 1) {
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geos.push(g);
  }
  const merged = mergeGeometries(geos, false);
  if (!merged) {
    for (const g of geos) g.dispose();
    return;
  }
  const mesh = new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.castShadow = castShadow;
  for (const m of meshes) {
    root.remove(m);
    m.geometry.dispose();
  }
  root.add(mesh);
}

export function createVehicleModel(vehicleId, colorOverride = null) {
  const builder = VEHICLE_BUILDERS[vehicleId === 'truck' ? 'pickup' : vehicleId];
  const defaults = {
    escooter: '#7FD8BE',
    moto: '#D64545',
    tuktuk: '#F1C40F',
    truck: '#F4A261',
  };
  const model = builder(colorOverride ?? defaults[vehicleId] ?? '#F4A261');
  model.group.name = `vehicle_${vehicleId}`;
  mergeStaticChildren(model.chassis);
  for (const wheel of model.wheels) mergeStaticChildren(wheel.spin);
  return model;
}

/** 交通车/神牛/道具的简化几何（供 InstancedMesh 合批） */
export function trafficGeometries() {
  return {
    sedanBody: new THREE.BoxGeometry(1.9, 0.55, 4.2),
    sedanCabin: new THREE.BoxGeometry(1.66, 0.5, 1.9),
    wheel: new THREE.CylinderGeometry(0.32, 0.32, 0.16, 10),
    busBody: new THREE.BoxGeometry(2.5, 2.3, 9.5),
    busWindows: new THREE.BoxGeometry(2.54, 0.55, 7.6),
    cowBody: new THREE.BoxGeometry(1.35, 0.8, 2.1),
    cowHead: new THREE.BoxGeometry(0.5, 0.5, 0.6),
    cowLeg: new THREE.BoxGeometry(0.2, 0.55, 0.2),
    stallTable: new THREE.BoxGeometry(1.5, 0.75, 0.9),
    stallCanopy: new THREE.ConeGeometry(1.25, 0.55, 8, 1, true),
    cardboard: new THREE.BoxGeometry(0.85, 0.6, 0.85),
    coin: new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12),
    bill: new THREE.BoxGeometry(0.55, 0.08, 0.32),
    turbo: new THREE.CylinderGeometry(0.22, 0.22, 0.62, 10),
    clock: new THREE.TorusGeometry(0.26, 0.09, 6, 12),
    clockFace: new THREE.CylinderGeometry(0.22, 0.22, 0.05, 12),
    ramp: new THREE.BufferGeometry(),
  };
}

/** 斜坡楔形几何：沿 +Z 行驶方向从 y=0（-hl）平滑抬升至 y=h（+hl） */
export function createRampGeometry(w = 2.8, h = 0.9, l = 4) {
  const geo = new THREE.BufferGeometry();
  const hw = w / 2;
  const hl = l / 2;
  const verts = new Float32Array([
    // 顶面（斜坡，法线朝 +Y / -Z）
    -hw, 0, -hl, -hw, h, hl, hw, h, hl,
    -hw, 0, -hl, hw, h, hl, hw, 0, -hl,
    // 左侧面（法线 -X）
    -hw, 0, -hl, -hw, 0, hl, -hw, h, hl,
    // 右侧面（法线 +X）
    hw, 0, -hl, hw, h, hl, hw, 0, hl,
    // 远端垂直背面（法线 +Z）
    -hw, 0, hl, hw, 0, hl, hw, h, hl,
    -hw, 0, hl, hw, h, hl, -hw, h, hl,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

/** 角色共享几何（CrowdRenderer 的实例化身体部件） */
export function characterGeometries() {
  return {
    torso: new THREE.CapsuleGeometry(0.17, 0.3, 3, 7),
    head: new THREE.SphereGeometry(0.15, 9, 7),
    hair: new THREE.SphereGeometry(0.155, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2),
    arm: new THREE.CapsuleGeometry(0.05, 0.24, 2, 5),
    leg: new THREE.CapsuleGeometry(0.065, 0.3, 2, 5),
    shoe: new THREE.BoxGeometry(0.13, 0.08, 0.22),
    helmet: new THREE.SphereGeometry(0.17, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2.1),
    strawBrim: new THREE.CylinderGeometry(0.3, 0.3, 0.035, 10),
    strawTop: new THREE.ConeGeometry(0.17, 0.16, 8),
    capDome: new THREE.SphereGeometry(0.16, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2.2),
    capBrim: new THREE.BoxGeometry(0.2, 0.03, 0.18),
    backpack: new THREE.BoxGeometry(0.26, 0.34, 0.14),
    briefcase: new THREE.BoxGeometry(0.3, 0.22, 0.08),
  };
}
