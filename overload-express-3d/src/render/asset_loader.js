// 纯基础图形潮玩资产工厂（0 GLB / 0 Draco）：
// 用球体、方块、圆柱、胶囊、圆锥与圆环组合出风格化载具、关节角色、挂件、神牛与赛道道具，
// 通过顶点色合批（mergeGeometries）保持极低 Draw Call 与零外部模型下载延迟。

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
  const key = `${color}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? 1}|${opts.transparent ?? false}|${opts.opacity ?? 1}|${opts.flat !== false}|${opts.doubleSide ?? false}`;
  if (!materialCache.has(key)) {
    const m = new THREE.MeshLambertMaterial({
      color: new THREE.Color(color),
      flatShading: opts.flat !== false,
      emissive: opts.emissive ? new THREE.Color(opts.emissive) : 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 1,
      transparent: !!opts.transparent,
      opacity: opts.opacity ?? 1,
      side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    });
    m.__shared = true;
    materialCache.set(key, m);
  }
  return materialCache.get(key);
}

export function vertexColorMat(opts = {}) {
  const key = `vc|${opts.flat !== false}|${opts.doubleSide ?? false}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? 0}`;
  if (!materialCache.has(key)) {
    const m = new THREE.MeshLambertMaterial({
      vertexColors: true,
      flatShading: opts.flat !== false,
      side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      emissive: opts.emissive ? new THREE.Color(opts.emissive) : 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 0,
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

const _tmpMat = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();
const _tmpPos = new THREE.Vector3();
const _tmpScale = new THREE.Vector3();
const _tmpCol = new THREE.Color();

/** 将多个基础几何部件按局部变换与颜色烘焙为单个顶点色 BufferGeometry（合批 1 Draw Call） */
export function mergeColoredParts(parts) {
  const geos = [];
  for (const p of parts) {
    const raw = p.geo;
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (g.attributes.uv) g.deleteAttribute('uv');
    _tmpPos.set(...(p.pos ?? [0, 0, 0]));
    _tmpEuler.set(...(p.rot ?? [0, 0, 0]));
    _tmpQuat.setFromEuler(_tmpEuler);
    _tmpScale.set(...(p.scale ?? [1, 1, 1]));
    _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
    g.applyMatrix4(_tmpMat);
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    _tmpCol.set(p.color ?? '#FFFFFF');
    for (let i = 0; i < count; i += 1) {
      colors[i * 3] = _tmpCol.r;
      colors[i * 3 + 1] = _tmpCol.g;
      colors[i * 3 + 2] = _tmpCol.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geos.push(g);
    raw.dispose();
  }
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  if (merged) merged.computeVertexNormals();
  return merged;
}

const box = (w, h, d, color, x, y, z, opts = {}) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  mesh.castShadow = opts.shadow !== false;
  mesh.receiveShadow = !!opts.receive;
  return mesh;
};

const cyl = (rTop, rBottom, h, seg, color, x, y, z, opts = {}) => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, seg), mat(color, opts));
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  mesh.castShadow = opts.shadow !== false;
  return mesh;
};

const sph = (r, ws, hs, color, x, y, z, opts = {}) => {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), mat(color, opts));
  mesh.position.set(x, y, z);
  if (opts.sx || opts.sy || opts.sz) mesh.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
  mesh.castShadow = opts.shadow !== false;
  return mesh;
};

/** 风格化玩具车轮：pivot 负责前轮转向(Y轴)，spin 负责滚动(X轴)，内含胎面+轮毂+辐条 */
function makeWheel(radius, width, color = '#242736', hubColor = '#DDE3EE') {
  const pivot = new THREE.Group();
  const spin = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 14);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, mat(color));
  tire.castShadow = true;
  spin.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.018, 10);
  rimGeo.rotateZ(Math.PI / 2);
  spin.add(new THREE.Mesh(rimGeo, mat(hubColor)));

  const capGeo = new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width + 0.03, 8);
  capGeo.rotateZ(Math.PI / 2);
  spin.add(new THREE.Mesh(capGeo, mat('#4C546B')));

  // 十字辐条（滚动时肉眼可见真实转速）
  const spokeA = new THREE.Mesh(new THREE.BoxGeometry(width + 0.026, radius * 0.96, radius * 0.16), mat('#5F6882'));
  const spokeB = new THREE.Mesh(new THREE.BoxGeometry(width + 0.026, radius * 0.16, radius * 0.96), mat('#5F6882'));
  spin.add(spokeA, spokeB);

  pivot.add(spin);
  return { pivot, spin };
}

function makeVehicleGroup() {
  const group = new THREE.Group();
  const chassis = new THREE.Group();
  group.add(chassis);
  return { group, chassis, wheels: [], handlebar: null, gripHalfWidth: 0, headlightMesh: null, paintColor: null };
}

/** 1. 城市小电驴（复古踏板玩具造型） */
function escooter(color) {
  const v = makeVehicleGroup();
  v.paintColor = color;
  const c = v.chassis;
  // 踏板底座与防滑垫
  c.add(box(0.46, 0.12, 1.18, PALETTE.dark, 0, 0.34, 0.02));
  c.add(box(0.5, 0.1, 0.96, color, 0, 0.44, 0.02));
  c.add(box(0.36, 0.03, 0.54, '#393E52', 0, 0.5, 0.08));
  // 复古圆润前挡板 & 挡泥板
  c.add(box(0.46, 0.54, 0.18, color, 0, 0.72, 0.62, { rx: 0.18 }));
  c.add(box(0.34, 0.1, 0.34, PALETTE.cream, 0, 0.72, 0.71, { rx: 0.18 })); // 前脸奶油饰板
  c.add(box(0.24, 0.12, 0.42, color, 0, 0.52, 0.84, { rx: 0.25 })); // 前挡泥板
  // 尾壳与圆润弧腹
  c.add(box(0.52, 0.3, 0.74, color, 0, 0.62, -0.44));
  c.add(box(0.56, 0.08, 0.66, PALETTE.cream, 0, 0.62, -0.44)); // 车身奶油腰线
  // 棕色复古皮座 + 绑带
  c.add(box(0.48, 0.14, 0.9, '#8B5E34', 0, 0.82, -0.26));
  c.add(box(0.5, 0.04, 0.1, '#5D3C20', 0, 0.9, -0.34));
  // 后货架与尾灯
  c.add(box(0.44, 0.06, 0.34, '#D6DCE8', 0, 0.72, -0.88));
  c.add(box(0.22, 0.1, 0.08, '#E63946', 0, 0.66, -0.84));
  // 车头立柱
  c.add(cyl(0.055, 0.075, 0.68, 8, PALETTE.dark, 0, 0.78, 0.58, { rx: 0.22 }));
  // 可转向车把（仪表盘 + 双握把 + 双圆后视镜）
  v.handlebar = new THREE.Group();
  v.handlebar.position.set(0, 1.08, 0.64);
  v.gripHalfWidth = 0.3;
  v.handlebar.add(cyl(0.032, 0.032, 0.68, 8, '#3B4256', 0, 0, 0, { rz: Math.PI / 2 }));
  v.handlebar.add(cyl(0.042, 0.042, 0.16, 8, '#2B2D42', -0.3, 0, 0, { rz: Math.PI / 2 }));
  v.handlebar.add(cyl(0.042, 0.042, 0.16, 8, '#2B2D42', 0.3, 0, 0, { rz: Math.PI / 2 }));
  v.handlebar.add(box(0.22, 0.11, 0.18, color, 0, 0.04, 0.05));
  v.handlebar.add(box(0.14, 0.05, 0.08, '#DCE8F2', 0, 0.1, 0.02)); // 仪表盘
  for (const sx of [-0.22, 0.22]) {
    v.handlebar.add(cyl(0.014, 0.014, 0.18, 6, '#C7CEDA', sx, 0.11, 0.02, { rz: -sx * 0.9 }));
    v.handlebar.add(sph(0.055, 8, 6, '#E8EEF5', sx * 1.15, 0.2, 0.02, { sz: 0.45 }));
  }
  mergeStaticChildren(v.handlebar, false);
  c.add(v.handlebar);
  // 圆滚滚自发光大灯
  const light = sph(0.11, 10, 8, PALETTE.cream, 0, 1.0, 0.8, {
    emissive: PALETTE.yellow,
    emissiveIntensity: 0.65,
    shadow: false,
  });
  c.add(light);
  v.headlightMesh = light;
  // 双轮
  const fw = makeWheel(0.29, 0.14);
  const rw = makeWheel(0.29, 0.14);
  fw.pivot.position.set(0, 0.29, 0.76);
  rw.pivot.position.set(0, 0.29, -0.72);
  v.group.add(fw.pivot, rw.pivot);
  v.wheels.push({ ...fw, front: true }, { ...rw, front: false });
  return v;
}

/** 2. 印度超载摩托（肌肉街车 + 长条双人坐垫 + 镀铬排气管） */
function moto(color) {
  const v = makeVehicleGroup();
  v.paintColor = color;
  const c = v.chassis;
  // 发动机缸体 + 散热片
  c.add(box(0.32, 0.3, 0.62, '#3D4457', 0, 0.56, 0.04));
  c.add(box(0.38, 0.06, 0.42, '#9AA3B5', 0, 0.62, 0.06));
  c.add(box(0.38, 0.06, 0.42, '#9AA3B5', 0, 0.5, 0.06));
  // 车架与肌肉油箱 + 亮黄赛道条纹
  c.add(box(0.24, 0.16, 1.38, '#2B2D42', 0, 0.68, -0.04));
  c.add(box(0.44, 0.28, 0.43, color, 0, 0.9, 0.61));
  c.add(box(0.46, 0.07, 0.39, PALETTE.yellow, 0, 0.94, 0.61));
  c.add(cyl(0.06, 0.06, 0.04, 8, '#D6DCE8', 0, 1.05, 0.56)); // 油箱盖
  // 超长坐垫 + 尾架 + 侧护杠
  c.add(box(0.38, 0.13, 1.34, '#5B3A24', 0, 0.87, -0.24));
  c.add(box(0.5, 0.06, 0.44, '#D0D6E2', 0, 0.76, -0.94));
  c.add(box(0.24, 0.09, 0.08, '#E63946', 0, 0.82, -1.04)); // 尾灯
  // 双前叉减震管 + 前挡泥板
  for (const sx of [-0.14, 0.14]) {
    c.add(cyl(0.028, 0.032, 0.72, 8, '#C7CEDA', sx, 0.74, 0.76, { rx: 0.24 }));
  }
  c.add(box(0.22, 0.09, 0.44, color, 0, 0.66, 0.88, { rx: 0.2 }));
  // 可转向车把
  v.handlebar = new THREE.Group();
  v.handlebar.position.set(0, 1.08, 0.76);
  v.gripHalfWidth = 0.32;
  v.handlebar.add(cyl(0.028, 0.028, 0.74, 8, '#2B2D42', 0, 0, 0, { rz: Math.PI / 2 }));
  v.handlebar.add(cyl(0.04, 0.04, 0.16, 8, '#E63946', -0.32, 0, 0, { rz: Math.PI / 2 }));
  v.handlebar.add(cyl(0.04, 0.04, 0.16, 8, '#E63946', 0.32, 0, 0, { rz: Math.PI / 2 }));
  v.handlebar.add(cyl(0.065, 0.065, 0.05, 8, '#2B2D42', 0, 0.06, 0.06, { rx: 0.4 }));
  for (const sx of [-0.25, 0.25]) {
    v.handlebar.add(cyl(0.013, 0.013, 0.18, 6, '#C7CEDA', sx, 0.1, 0, { rz: -sx }));
    v.handlebar.add(sph(0.052, 8, 6, '#E8EEF5', sx * 1.15, 0.19, 0, { sz: 0.45 }));
  }
  mergeStaticChildren(v.handlebar, false);
  c.add(v.handlebar);
  // 镀铬排气管 & 双侧脚踏
  c.add(cyl(0.055, 0.045, 0.88, 8, '#D0D6E2', 0.24, 0.46, -0.38, { rx: Math.PI / 2 - 0.08 }));
  c.add(box(0.84, 0.05, 0.26, '#6B7A8F', 0, 0.48, -0.05));
  // 前圆大灯
  const light = sph(0.11, 10, 8, PALETTE.cream, 0, 0.96, 0.94, {
    emissive: PALETTE.yellow,
    emissiveIntensity: 0.65,
    shadow: false,
  });
  c.add(light);
  v.headlightMesh = light;
  const fw = makeWheel(0.33, 0.15);
  const rw = makeWheel(0.33, 0.16);
  fw.pivot.position.set(0, 0.33, 0.86);
  rw.pivot.position.set(0, 0.33, -0.82);
  v.group.add(fw.pivot, rw.pivot);
  v.wheels.push({ ...fw, front: true }, { ...rw, front: false });
  return v;
}

/** 3. 突突三轮车（黄绿双拼东南亚复古棚车） */
function tuktuk(color) {
  const v = makeVehicleGroup();
  v.paintColor = color;
  const c = v.chassis;
  // 下车身 + 奶油装饰条 + 绿顶软棚
  c.add(box(1.32, 0.48, 1.98, color, 0, 0.6, -0.14));
  c.add(box(1.36, 0.1, 1.92, '#2ECC71', 0, 0.72, -0.14));
  c.add(box(1.18, 0.45, 0.49, color, 0, 0.86, 0.92));
  c.add(box(1.22, 0.33, 0.09, '#F8F1DC', 0, 0.97, -1.03));
  // 标志性绿色波浪顶棚 + 行李架
  c.add(box(1.38, 0.14, 1.84, '#27AE60', 0, 1.62, -0.1));
  c.add(box(1.32, 0.07, 1.72, '#2ECC71', 0, 1.7, -0.1));
  c.add(box(1.22, 0.06, 1.46, PALETTE.cream, 0, 1.76, -0.1));
  // 车窗框留出视野，司机坐在前排独立座垫后面。
  c.add(box(1.08, 0.07, 0.09, '#2B2D42', 0, 1.52, 1.05));
  for (const sx of [-0.51, 0.51]) c.add(box(0.08, 0.5, 0.09, '#2B2D42', sx, 1.29, 1.05));
  c.add(box(0.48, 0.1, 0.3, '#5B3A24', 0, 0.81, 0.56));
  v.handlebar = new THREE.Group();
  v.handlebar.position.set(0, 1.13, 0.84);
  v.gripHalfWidth = 0.24;
  v.handlebar.add(cyl(0.025, 0.025, 0.56, 8, '#D6DCE8', 0, 0, 0, { rz: Math.PI / 2 }));
  for (const sx of [-0.24, 0.24]) {
    v.handlebar.add(cyl(0.037, 0.037, 0.12, 8, '#2B2D42', sx, 0, 0, { rz: Math.PI / 2 }));
  }
  mergeStaticChildren(v.handlebar, false);
  c.add(v.handlebar);
  // 座椅长凳 + 镀铬扶手柱（乘客外挂握点）
  c.add(box(0.92, 0.14, 0.46, '#8B5E34', 0, 0.78, 0.12));
  c.add(box(1.02, 0.14, 0.58, '#8B5E34', 0, 0.78, -0.44));
  for (const sx of [-0.63, 0.63]) {
    c.add(cyl(0.032, 0.032, 1.04, 8, '#D6DCE8', sx, 1.12, 0.42));
    c.add(cyl(0.032, 0.032, 1.04, 8, '#D6DCE8', sx, 1.12, -0.28));
    c.add(cyl(0.025, 0.025, 0.72, 6, '#D6DCE8', sx, 1.02, 0.07, { rx: Math.PI / 2 }));
  }
  // 后脚踏杠 + 双尾灯 + 前防撞杠 & 挡泥板
  c.add(box(1.28, 0.14, 0.24, '#3B4256', 0, 0.36, -1.12));
  c.add(box(0.22, 0.12, 0.08, '#E63946', -0.44, 0.74, -1.14));
  c.add(box(0.22, 0.12, 0.08, '#E63946', 0.44, 0.74, -1.14));
  c.add(box(0.42, 0.14, 0.34, color, 0, 0.56, 1.24, { rx: 0.18 }));
  c.add(box(0.96, 0.08, 0.12, '#D6DCE8', 0, 0.46, 1.26));
  // 标志性独眼大灯
  const light = sph(0.14, 10, 8, PALETTE.cream, 0, 0.88, 1.18, {
    emissive: PALETTE.yellow,
    emissiveIntensity: 0.7,
    shadow: false,
  });
  c.add(light);
  v.headlightMesh = light;
  const fw = makeWheel(0.3, 0.14);
  const rl = makeWheel(0.3, 0.16);
  const rr = makeWheel(0.3, 0.16);
  fw.pivot.position.set(0, 0.3, 1.04);
  rl.pivot.position.set(-0.58, 0.3, -0.84);
  rr.pivot.position.set(0.58, 0.3, -0.84);
  v.group.add(fw.pivot, rl.pivot, rr.pivot);
  v.wheels.push({ ...fw, front: true }, { ...rl, front: false }, { ...rr, front: false });
  return v;
}

/** 4. 敞篷皮卡（厚重玩具越野货斗 + 金属防滚架 + 进气格栅） */
function pickup(color) {
  const v = makeVehicleGroup();
  v.paintColor = color;
  const c = v.chassis;
  // 主底盘 + 引擎盖 + 驾驶室
  c.add(box(1.86, 0.48, 4.38, color, 0, 0.76, 0));
  c.add(box(1.9, 0.1, 4.24, PALETTE.cream, 0, 0.84, 0)); // 车身奶油饰带
  c.add(box(1.74, 0.27, 0.92, color, 0, 1.08, 1.72));
  c.add(box(1.68, 0.14, 1.5, PALETTE.cream, 0, 1.82, 0.94));
  // 开放式驾驶室，保留车门、车窗框、座椅与右置方向盘。
  c.add(box(1.65, 0.15, 0.22, '#3B4256', 0, 1.23, 1.35));
  for (const sx of [-0.8, 0.8]) {
    c.add(box(0.12, 0.33, 1.36, color, sx, 1.14, 0.88));
    c.add(box(0.09, 0.57, 0.09, '#546176', sx, 1.52, 1.52));
    c.add(box(0.09, 0.57, 0.09, '#546176', sx, 1.52, 0.24));
  }
  for (const sx of [-0.4, 0.36]) {
    c.add(box(0.5, 0.1, 0.37, '#8B5E34', sx, 0.99, 0.84));
    c.add(box(0.5, 0.27, 0.1, '#8B5E34', sx, 1.13, 0.66));
  }
  v.handlebar = new THREE.Group();
  v.handlebar.position.set(-0.4, 1.36, 1.2);
  v.gripHalfWidth = 0.15;
  const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.024, 6, 12), mat('#2B2D42'));
  v.handlebar.add(steeringWheel, box(0.3, 0.04, 0.045, '#2B2D42', 0, 0, 0));
  mergeStaticChildren(v.handlebar, false);
  c.add(v.handlebar);
  for (const sx of [-0.98, 0.98]) {
    c.add(box(0.14, 0.16, 0.1, '#2B2D42', sx, 1.32, 1.44));
  }
  // 轮拱护板（4 处）
  for (const [wx, wz] of [[-0.92, 1.45], [0.92, 1.45], [-0.92, -1.25], [0.92, -1.25]]) {
    c.add(box(0.18, 0.24, 0.94, '#2B2D42', wx, 0.78, wz));
  }
  // 木板货斗 + 高护栏 + 尾门
  c.add(box(1.72, 0.12, 2.34, '#8B5E34', 0, 0.96, -0.96));
  for (const sx of [-0.88, 0.88]) {
    c.add(box(0.1, 0.48, 2.34, color, sx, 1.18, -0.96));
    c.add(box(0.12, 0.08, 2.36, PALETTE.cream, sx, 1.44, -0.96));
  }
  c.add(box(1.82, 0.48, 0.1, color, 0, 1.18, -2.1));
  c.add(box(1.84, 0.08, 0.12, PALETTE.cream, 0, 1.44, -2.1));
  // 金属防滚架 + 顶射灯架
  c.add(cyl(0.048, 0.048, 0.8, 8, '#D6DCE8', -0.62, 1.62, 0.26));
  c.add(cyl(0.048, 0.048, 0.8, 8, '#D6DCE8', 0.62, 1.62, 0.26));
  c.add(cyl(0.048, 0.048, 1.32, 8, '#D6DCE8', 0, 2.0, 0.26, { rz: Math.PI / 2 }));
  // 进气格栅 + 保险杠 + 双尾灯
  c.add(box(1.16, 0.28, 0.08, '#2B2D42', 0, 0.82, 2.2));
  c.add(box(1.06, 0.06, 0.1, '#D6DCE8', 0, 0.88, 2.21));
  c.add(box(1.06, 0.06, 0.1, '#D6DCE8', 0, 0.76, 2.21));
  c.add(box(1.82, 0.18, 0.28, '#D6DCE8', 0, 0.52, 2.18));
  c.add(box(1.82, 0.18, 0.24, '#3B4256', 0, 0.5, -2.22));
  c.add(box(0.28, 0.16, 0.08, '#E63946', -0.7, 0.88, -2.18));
  c.add(box(0.28, 0.16, 0.08, '#E63946', 0.7, 0.88, -2.18));
  // 双圆前大灯
  const lightL = sph(0.13, 10, 8, PALETTE.cream, -0.68, 0.86, 2.2, {
    emissive: PALETTE.yellow,
    emissiveIntensity: 0.6,
    shadow: false,
  });
  const lightR = lightL.clone();
  lightR.position.x = 0.68;
  c.add(lightL, lightR);
  v.headlightMesh = lightL;
  const wheelsSpec = [
    [-0.94, 0.42, 1.45],
    [0.94, 0.42, 1.45],
    [-0.94, 0.42, -1.25],
    [0.94, 0.42, -1.25],
  ];
  for (const [x, y, z] of wheelsSpec) {
    const w = makeWheel(0.42, 0.2);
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
export function mergeStaticChildren(root, castShadow = true, meshName = '') {
  const meshes = root.children.filter((c) => {
    if (!c.isMesh) return false;
    const em = c.material?.emissive;
    return !(em && em.r + em.g + em.b > 0.01);
  });
  if (meshes.length < 2) return;
  const geos = [];
  for (const mesh of meshes) {
    mesh.updateMatrix();
    const raw = mesh.geometry;
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (g.attributes.uv) g.deleteAttribute('uv');
    g.applyMatrix4(mesh.matrix);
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
  for (const g of geos) g.dispose();
  if (!merged) return;
  merged.computeVertexNormals();
  const mesh = new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  if (meshName) mesh.name = meshName;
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
  const paint = colorOverride ?? defaults[vehicleId] ?? '#F4A261';
  const model = builder(paint);
  model.group.name = `vehicle_${vehicleId}`;
  mergeStaticChildren(model.chassis, true, 'body_chassis');
  for (const wheel of model.wheels) mergeStaticChildren(wheel.spin, true);
  return model;
}

/** 斜坡楔形几何：沿 +Z 行驶方向从 y=0（-hl）平滑抬升至 y=h（+hl） */
export function createRampGeometry(w = 2.8, h = 0.9, l = 4) {
  const geo = new THREE.BufferGeometry();
  const hw = w / 2;
  const hl = l / 2;
  const verts = new Float32Array([
    -hw, 0, -hl, -hw, h, hl, hw, h, hl,
    -hw, 0, -hl, hw, h, hl, hw, 0, -hl,
    -hw, 0, -hl, -hw, 0, hl, -hw, h, hl,
    hw, 0, -hl, hw, h, hl, hw, 0, hl,
    -hw, 0, hl, hw, 0, hl, hw, h, hl,
    -hw, 0, hl, hw, h, hl, -hw, h, hl,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

/** 5 种精致合并的基础图形挂件（每种 1 Draw Call，供角色和甩飞特效共用） */
export function accessoryGeometries() {
  return {
    helmet: mergeColoredParts([
      { geo: new THREE.SphereGeometry(0.185, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2.05), color: '#FFD23F', pos: [0, 0.02, 0] },
      { geo: new THREE.CylinderGeometry(0.198, 0.205, 0.032, 10), color: '#F1B814', pos: [0, 0.015, 0.01] },
      { geo: new THREE.BoxGeometry(0.055, 0.06, 0.26), color: '#FFF7E6', pos: [0, 0.175, 0] },
    ]),
    strawhat: mergeColoredParts([
      { geo: new THREE.CylinderGeometry(0.32, 0.34, 0.032, 12), color: '#E8C46A', pos: [0, 0.04, 0] },
      { geo: new THREE.ConeGeometry(0.18, 0.18, 10), color: '#E2BA58', pos: [0, 0.135, 0] },
      { geo: new THREE.CylinderGeometry(0.172, 0.176, 0.04, 10), color: '#E63946', pos: [0, 0.072, 0] },
    ]),
    cap: mergeColoredParts([
      { geo: new THREE.SphereGeometry(0.175, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2.15), color: '#E63946', pos: [0, 0.02, 0] },
      { geo: new THREE.BoxGeometry(0.21, 0.03, 0.2), color: '#FFF7E6', pos: [0, 0.045, 0.17], rot: [-0.14, 0, 0] },
      { geo: new THREE.SphereGeometry(0.032, 6, 5), color: '#FFF7E6', pos: [0, 0.195, 0] },
    ]),
    backpack: mergeColoredParts([
      { geo: new THREE.BoxGeometry(0.28, 0.34, 0.15), color: '#F4A261', pos: [0, 0, 0] },
      { geo: new THREE.BoxGeometry(0.22, 0.15, 0.06), color: '#E76F51', pos: [0, -0.06, -0.09] },
      { geo: new THREE.BoxGeometry(0.24, 0.06, 0.16), color: '#2B2D42', pos: [0, 0.15, 0] },
      { geo: new THREE.BoxGeometry(0.06, 0.05, 0.04), color: '#FFD23F', pos: [0, -0.01, -0.11] },
    ]),
    briefcase: mergeColoredParts([
      { geo: new THREE.BoxGeometry(0.32, 0.23, 0.09), color: '#8B5E34', pos: [0, 0, 0] },
      { geo: new THREE.BoxGeometry(0.12, 0.045, 0.035), color: '#2B2D42', pos: [0, 0.135, 0] },
      { geo: new THREE.BoxGeometry(0.04, 0.04, 0.1), color: '#FFC94A', pos: [-0.09, 0.05, 0] },
      { geo: new THREE.BoxGeometry(0.04, 0.04, 0.1), color: '#FFC94A', pos: [0.09, 0.05, 0] },
    ]),
  };
}

/** 角色共享几何（潮玩胶囊关节小人：球头 + 豆豆眼腮红 + 胶囊四肢 + 圆润手脚 + 合批挂件） */
export function characterGeometries() {
  return {
    torso: new THREE.CapsuleGeometry(0.178, 0.28, 4, 9),
    head: new THREE.SphereGeometry(0.168, 11, 8),
    face: mergeColoredParts([
      // 豆豆眼（让站台调朝向与拍立得表情一眼可辨）
      { geo: new THREE.SphereGeometry(0.026, 7, 5), color: '#1E2235', pos: [-0.058, 0.025, 0.152] },
      { geo: new THREE.SphereGeometry(0.026, 7, 5), color: '#1E2235', pos: [0.058, 0.025, 0.152] },
      // 腮红
      { geo: new THREE.SphereGeometry(0.024, 6, 4), color: '#F28B82', pos: [-0.1, -0.02, 0.128], scale: [1.1, 0.65, 0.5] },
      { geo: new THREE.SphereGeometry(0.024, 6, 4), color: '#F28B82', pos: [0.1, -0.02, 0.128], scale: [1.1, 0.65, 0.5] },
    ]),
    hair: mergeColoredParts([
      { geo: new THREE.SphereGeometry(0.175, 10, 6, 0, Math.PI * 2, 0, Math.PI / 1.95), color: '#FFFFFF', pos: [0, 0.012, -0.01] },
      { geo: new THREE.BoxGeometry(0.15, 0.055, 0.07), color: '#FFFFFF', pos: [0, 0.095, 0.135], rot: [0.22, 0, 0] },
    ]),
    arm: new THREE.CapsuleGeometry(0.054, 0.22, 3, 6),
    hand: new THREE.SphereGeometry(0.054, 7, 5),
    leg: new THREE.CapsuleGeometry(0.068, 0.29, 3, 6),
    shoe: new THREE.BoxGeometry(0.14, 0.088, 0.23),
    ...accessoryGeometries(),
  };
}

/** 赛道合批基础图形预制件（小轿车细节、大巴细节、神牛、水果摊、纸箱、钞票、涡轮罐、时钟） */
export function trackPrefabGeometries() {
  const sedanDetail = mergeColoredParts([
    // 车窗与顶棚
    { geo: new THREE.BoxGeometry(1.66, 0.5, 1.92), color: '#8AC4DC', pos: [0, 1.18, -0.06] },
    { geo: new THREE.BoxGeometry(1.58, 0.08, 1.82), color: '#FFF7E6', pos: [0, 1.44, -0.06] },
    // 前后保险杠与格栅
    { geo: new THREE.BoxGeometry(1.94, 0.18, 0.22), color: '#393E52', pos: [0, 0.44, 2.08] },
    { geo: new THREE.BoxGeometry(1.94, 0.18, 0.22), color: '#393E52', pos: [0, 0.44, -2.08] },
    // 前大灯
    { geo: new THREE.BoxGeometry(0.32, 0.16, 0.08), color: '#FFF4C2', pos: [-0.66, 0.72, 2.1] },
    { geo: new THREE.BoxGeometry(0.32, 0.16, 0.08), color: '#FFF4C2', pos: [0.66, 0.72, 2.1] },
    // 四轮 + 轮毂
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].flatMap((sz) => [
        { geo: new THREE.CylinderGeometry(0.32, 0.32, 0.18, 10), color: '#242736', pos: [sx * 0.88, 0.32, sz * 1.3], rot: [0, 0, Math.PI / 2] },
        { geo: new THREE.CylinderGeometry(0.16, 0.16, 0.2, 8), color: '#DDE3EE', pos: [sx * 0.88, 0.32, sz * 1.3], rot: [0, 0, Math.PI / 2] },
      ]),
    ),
  ]);

  const busDetail = mergeColoredParts([
    // 车窗环带 & 奶油顶
    { geo: new THREE.BoxGeometry(2.56, 0.62, 7.8), color: '#7FB4CF', pos: [0, 1.98, 0.1] },
    { geo: new THREE.BoxGeometry(2.46, 0.12, 9.2), color: '#FFF7E6', pos: [0, 2.58, 0] },
    // 车顶空调箱
    { geo: new THREE.BoxGeometry(1.4, 0.24, 1.8), color: '#D6DCE8', pos: [0, 2.74, 1.2] },
    { geo: new THREE.BoxGeometry(1.4, 0.24, 1.8), color: '#D6DCE8', pos: [0, 2.74, -1.6] },
    // 前挡风玻璃 + 双大灯 + 保险杠 + 双尾灯
    { geo: new THREE.BoxGeometry(2.26, 0.9, 0.1), color: '#7FB4CF', pos: [0, 1.85, 4.74] },
    { geo: new THREE.BoxGeometry(2.56, 0.24, 0.24), color: '#393E52', pos: [0, 0.44, 4.74] },
    { geo: new THREE.BoxGeometry(2.56, 0.24, 0.24), color: '#393E52', pos: [0, 0.44, -4.74] },
    { geo: new THREE.BoxGeometry(0.36, 0.22, 0.1), color: '#FFF4C2', pos: [-0.88, 0.88, 4.75] },
    { geo: new THREE.BoxGeometry(0.36, 0.22, 0.1), color: '#FFF4C2', pos: [0.88, 0.88, 4.75] },
    { geo: new THREE.BoxGeometry(0.34, 0.22, 0.1), color: '#E63946', pos: [-0.9, 0.9, -4.75] },
    { geo: new THREE.BoxGeometry(0.34, 0.22, 0.1), color: '#E63946', pos: [0.9, 0.9, -4.75] },
    // 四大车轮 + 轮毂
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].flatMap((sz) => [
        { geo: new THREE.CylinderGeometry(0.44, 0.44, 0.24, 10), color: '#242736', pos: [sx * 1.12, 0.44, sz * 3.1], rot: [0, 0, Math.PI / 2] },
        { geo: new THREE.CylinderGeometry(0.22, 0.22, 0.26, 8), color: '#DDE3EE', pos: [sx * 1.12, 0.44, sz * 3.1], rot: [0, 0, Math.PI / 2] },
      ]),
    ),
  ]);

  // 软萌基础图形神牛（圆润躯干 + 驼峰 + 豆豆眼粉鼻 + 弯角 + 橘色花环 + 金铃铛，1 Draw Call）
  const sacredCow = mergeColoredParts([
    // 躯干与肩峰
    { geo: new THREE.BoxGeometry(1.18, 0.78, 1.88), color: '#F7F3E7', pos: [0, 0.98, -0.05] },
    { geo: new THREE.SphereGeometry(0.36, 9, 7), color: '#EFE9D8', pos: [0, 1.44, 0.42], scale: [0.95, 0.75, 1.1] },
    // 奶牛斑点
    { geo: new THREE.BoxGeometry(1.21, 0.34, 0.54), color: '#DFD6C3', pos: [0, 1.08, -0.45] },
    // 脑袋 + 粉红鼻吻 + 豆豆眼 + 大耳朵
    { geo: new THREE.BoxGeometry(0.56, 0.52, 0.64), color: '#F7F3E7', pos: [0, 1.32, 1.06], rot: [0.1, 0, 0] },
    { geo: new THREE.BoxGeometry(0.46, 0.24, 0.22), color: '#F4A6A6', pos: [0, 1.18, 1.38] },
    { geo: new THREE.SphereGeometry(0.055, 7, 5), color: '#1E2235', pos: [-0.21, 1.4, 1.33] },
    { geo: new THREE.SphereGeometry(0.055, 7, 5), color: '#1E2235', pos: [0.21, 1.4, 1.33] },
    { geo: new THREE.BoxGeometry(0.26, 0.12, 0.14), color: '#EFE5D1', pos: [-0.36, 1.46, 0.98], rot: [0, 0, 0.3] },
    { geo: new THREE.BoxGeometry(0.26, 0.12, 0.14), color: '#EFE5D1', pos: [0.36, 1.46, 0.98], rot: [0, 0, -0.3] },
    // 弯牛角
    { geo: new THREE.ConeGeometry(0.075, 0.36, 6), color: '#D9C08B', pos: [-0.24, 1.72, 1.1], rot: [0.28, 0, 0.48] },
    { geo: new THREE.ConeGeometry(0.075, 0.36, 6), color: '#D9C08B', pos: [0.24, 1.72, 1.1], rot: [0.28, 0, -0.48] },
    // 万寿菊花环 + 金色颈铃
    { geo: new THREE.TorusGeometry(0.38, 0.095, 6, 12), color: '#FF7B24', pos: [0, 1.18, 0.84], rot: [Math.PI / 2 - 0.35, 0, 0] },
    { geo: new THREE.SphereGeometry(0.1, 8, 6), color: '#FFC94A', pos: [0, 0.84, 0.98] },
    // 四条腿 + 黑蹄 + 尾巴
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].flatMap((sz) => [
        { geo: new THREE.BoxGeometry(0.22, 0.56, 0.22), color: '#EFE9D8', pos: [sx * 0.4, 0.34, sz * 0.66 - 0.05] },
        { geo: new THREE.BoxGeometry(0.24, 0.12, 0.24), color: '#393E52', pos: [sx * 0.4, 0.06, sz * 0.66 - 0.05] },
      ]),
    ),
    { geo: new THREE.CylinderGeometry(0.035, 0.025, 0.58, 6), color: '#EFE9D8', pos: [0, 0.88, -1.06], rot: [0.32, 0, 0] },
    { geo: new THREE.SphereGeometry(0.075, 6, 5), color: '#5D4037', pos: [0, 0.58, -1.16] },
  ]);

  // 水果摊主体（木桌 + 四腿 + 撑杆 + 西瓜/香蕉/芒果，1 Draw Call）
  const fruitStallBase = mergeColoredParts([
    { geo: new THREE.BoxGeometry(1.52, 0.14, 0.96), color: '#A37041', pos: [0, 0.78, 0] },
    { geo: new THREE.BoxGeometry(1.42, 0.46, 0.84), color: '#8B5E34', pos: [0, 0.48, 0] },
    ...[-0.64, 0.64].flatMap((sx) =>
      [-0.36, 0.36].map((sz) => ({
        geo: new THREE.BoxGeometry(0.1, 0.76, 0.1),
        color: '#6F4A2A',
        pos: [sx, 0.38, sz],
      })),
    ),
    { geo: new THREE.CylinderGeometry(0.045, 0.045, 1.85, 6), color: '#393E52', pos: [0, 0.95, 0] },
    { geo: new THREE.SphereGeometry(0.22, 8, 6), color: '#2F9E44', pos: [-0.36, 0.98, 0.18] },
    { geo: new THREE.SphereGeometry(0.22, 8, 6), color: '#37B24D', pos: [0.3, 0.98, 0.2] },
    { geo: new THREE.BoxGeometry(0.36, 0.12, 0.22), color: '#F1C40F', pos: [0.02, 0.92, -0.16], rot: [0, 0.25, 0] },
    { geo: new THREE.SphereGeometry(0.15, 7, 5), color: '#F4A261', pos: [-0.28, 0.95, -0.2] },
    { geo: new THREE.SphereGeometry(0.15, 7, 5), color: '#FF922B', pos: [0.36, 0.95, -0.14] },
  ]);

  // 纸箱堆（双层错位纸箱 + 封箱胶带，1 Draw Call）
  const cardboardStack = mergeColoredParts([
    { geo: new THREE.BoxGeometry(0.92, 0.62, 0.92), color: '#C8A06A', pos: [0, 0.31, 0], rot: [0, 0.18, 0] },
    { geo: new THREE.BoxGeometry(0.94, 0.06, 0.16), color: '#9E7744', pos: [0, 0.62, 0], rot: [0, 0.18, 0] },
    { geo: new THREE.BoxGeometry(0.76, 0.56, 0.76), color: '#D4AF7A', pos: [0.08, 0.9, -0.06], rot: [0, -0.24, 0] },
    { geo: new THREE.BoxGeometry(0.78, 0.06, 0.14), color: '#9E7744', pos: [0.08, 1.18, -0.06], rot: [0, -0.24, 0] },
  ]);

  // 钞票束（绿钞 + 金腰封，1 Draw Call）
  const bill = mergeColoredParts([
    { geo: new THREE.BoxGeometry(0.62, 0.12, 0.36), color: '#2ECC71', pos: [0, 0, 0] },
    { geo: new THREE.BoxGeometry(0.14, 0.14, 0.39), color: '#FFC94A', pos: [0, 0, 0] },
  ]);

  // 涡轮氮气罐（青蓝罐体 + 橙盖 + 白条纹，1 Draw Call）
  const turboCan = mergeColoredParts([
    { geo: new THREE.CylinderGeometry(0.22, 0.22, 0.58, 10), color: '#18C9D8', pos: [0, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.23, 0.23, 0.12, 10), color: '#FFF7E6', pos: [0, 0.02, 0] },
    { geo: new THREE.CylinderGeometry(0.14, 0.19, 0.16, 8), color: '#FF7B24', pos: [0, 0.36, 0] },
  ]);

  // 飞翼减秒时钟（金环 + 白表盘 + 红指针 + 双小翅，1 Draw Call）
  const timeClock = mergeColoredParts([
    { geo: new THREE.TorusGeometry(0.27, 0.08, 6, 12), color: '#FFC94A', pos: [0, 0, 0] },
    { geo: new THREE.CylinderGeometry(0.22, 0.22, 0.06, 12), color: '#FFFFFF', pos: [0, 0, 0], rot: [Math.PI / 2, 0, 0] },
    { geo: new THREE.BoxGeometry(0.04, 0.14, 0.08), color: '#E63946', pos: [0, 0.05, 0.02] },
    { geo: new THREE.BoxGeometry(0.12, 0.04, 0.08), color: '#2B2D42', pos: [0.05, 0, 0.02] },
    { geo: new THREE.BoxGeometry(0.32, 0.11, 0.03), color: '#FFF7E6', pos: [-0.4, 0.06, 0], rot: [0, 0, 0.25] },
    { geo: new THREE.BoxGeometry(0.32, 0.11, 0.03), color: '#FFF7E6', pos: [0.4, 0.06, 0], rot: [0, 0, -0.25] },
  ]);

  return {
    sedanDetail,
    busDetail,
    sacredCow,
    fruitStallBase,
    cardboardStack,
    bill,
    turboCan,
    timeClock,
  };
}
