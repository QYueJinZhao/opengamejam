// 街景区块池（纯基础图形潮玩街景，0 外部 GLB 模型）：
// 晨光集市的布棚与拱窗、跨城主干道的骑楼和桁架桥、黄金高架的起伏匝道，配套站台与终点彩门。
// 全部静态几何按 InstancedMesh 合批，单关构建一次，Draw Call 稳定极低。
import * as THREE from 'three';
import { PALETTE, mat, mergeStaticChildren } from './asset_loader.js';

const rngOf = (seed) => {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// 柏油颗粒和细长磨痕以米为单位随路面重复，车速直接决定它们掠过镜头的速度。
function makeRoadTexture(roadWidth, roadLength) {
  const width = 64;
  const height = 128;
  const random = rngOf(0xb173);
  const data = new Uint8Array(width * height * 4);
  const base = new THREE.Color(PALETTE.asphalt).lerp(new THREE.Color('#87858C'), 0.22).getHex();
  for (let i = 0; i < data.length; i += 4) {
    const grain = Math.round((random() - 0.5) * 6);
    data[i] = (base >> 16) + grain;
    data[i + 1] = ((base >> 8) & 255) + grain;
    data[i + 2] = (base & 255) + grain;
    data[i + 3] = 255;
  }
  for (let i = 0; i < 32; i += 1) {
    const x = Math.floor(random() * width);
    const y = Math.floor(random() * height);
    const length = 5 + Math.floor(random() * 15);
    const contrast = i % 3 === 0 ? -8 : 10;
    for (let k = 0; k < length; k += 1) {
      const offset = (((y + k) % height) * width + x) * 4;
      const fade = Math.sin(((k + 0.5) / length) * Math.PI);
      for (let channel = 0; channel < 3; channel += 1) {
        data[offset + channel] += Math.round(contrast * fade);
      }
    }
  }
  const map = new THREE.DataTexture(data, width, height);
  map.name = 'asphalt_grain_and_streaks';
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(roadWidth / 5.8, roadLength / 12);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _c = new THREE.Color();

function compose(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  return _m.compose(_p, _q, _s).clone();
}

class Batch {
  constructor(geo, material, count) {
    this.mesh = new THREE.InstancedMesh(geo, material, Math.max(1, count));
    this.mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.idx = 0;
  }

  add(matrix, color) {
    if (this.idx >= this.mesh.instanceMatrix.count) return;
    this.mesh.setMatrixAt(this.idx, matrix);
    if (color !== undefined) {
      _c.set(color);
      this.mesh.setColorAt(this.idx, _c);
    }
    this.idx += 1;
    this.mesh.count = this.idx;
  }
}

function finish(group, batch, colorize = false) {
  if (batch.mesh.count === 0) {
    batch.mesh.geometry.dispose();
    if (!batch.mesh.material.__shared) batch.mesh.material.dispose();
    batch.mesh.dispose();
    return null;
  }
  batch.mesh.instanceMatrix.needsUpdate = true;
  if (colorize && batch.mesh.instanceColor) batch.mesh.instanceColor.needsUpdate = true;
  group.add(batch.mesh);
  return batch.mesh;
}

function faceGeometry(positions, indices) {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  return shape;
}

function archFace() {
  const points = [-0.5, 0, 0, 0.5, 0, 0];
  for (let step = 0; step <= 8; step += 1) {
    const a = step * Math.PI / 8;
    points.push(Math.cos(a) * 0.5, 0.62 + Math.sin(a) * 0.38, 0);
  }
  const triangles = [];
  for (let i = 1; i < points.length / 3 - 1; i += 1) triangles.push(0, i, i + 1);
  return faceGeometry(points, triangles);
}

function awningPanel() {
  // 背墙至檐口是同一幅布。折落的五边下摆在道路一侧留下清楚的波纹剪影。
  return faceGeometry([
    -0.5, 1, 0,  0.5, 1, 0,  -0.5, 0, 1,  0.5, 0, 1,
    -0.5, -0.26, 1,  -0.27, -0.44, 1,  0.27, -0.44, 1,  0.5, -0.26, 1,
  ], [0, 2, 1, 1, 2, 3, 2, 4, 5, 2, 5, 6, 2, 6, 3, 3, 6, 7]);
}

function palmFrond() {
  // 一片几何叶含隆起叶脊和下垂叶尖；沿局部 +Z 长出。
  return faceGeometry([
    0, 0, 0, -0.2, 0.11, 0.38, 0, 0.21, 0.42, 0.2, 0.11, 0.38,
    -0.13, 0.03, 0.73, 0, 0.1, 0.72, 0.13, 0.03, 0.73, 0, -0.22, 1,
  ], [0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 5, 2, 5, 6, 2, 6, 3, 4, 7, 5, 5, 7, 6]);
}

// 不同材质色作为实例色；同类造型无论出现在哪家店或哪段桥都只提交一批。
class StreetKit {
  constructor() {
    this.parts = new Map();
  }
  add(kind, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    if (!this.parts.has(kind)) this.parts.set(kind, []);
    this.parts.get(kind).push({ matrix: compose(x, y, z, rx, ry, rz, w, h, d), color });
  }
  box(color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    this.add('blocks', color, x, y, z, w, h, d, rx, ry, rz);
  }
  arch(x, y, z, width, height, yaw, trim, recess) {
    this.add('arches', trim, x, y, z, width, height, 1, 0, yaw);
    this.add('arches', recess, x + Math.sin(yaw) * 0.035, y, z + Math.cos(yaw) * 0.035,
      width * 0.81, height * 0.87, 1, 0, yaw);
  }
  flush(group, zone) {
    const shapes = {
      blocks: () => new THREE.BoxGeometry(1, 1, 1),
      pennants: () => faceGeometry([-0.5, 0.5, 0, 0.5, 0.5, 0, 0.06, -0.5, 0.07], [0, 2, 1]),
      arches: archFace,
      cloth: awningPanel,
      fronds: palmFrond,
      drums: () => new THREE.CylinderGeometry(0.48, 0.5, 1, 8),
      fruit: () => new THREE.IcosahedronGeometry(0.5, 0),
      clockFaces: () => new THREE.CircleGeometry(0.5, 20),
      onionDome: () => new THREE.LatheGeometry([
        [0.32, 0], [0.46, 0.12], [0.52, 0.27], [0.50, 0.41], [0.39, 0.57],
        [0.24, 0.71], [0.105, 0.82], [0.045, 0.92], [0, 1],
      ].map(([rad, y]) => new THREE.Vector2(rad, y)), 16),
    };
    for (const [kind, instances] of this.parts) {
      const twoSided = kind === 'cloth' || kind === 'fronds' || kind === 'pennants';
      const batch = new Batch(shapes[kind](),
        new THREE.MeshLambertMaterial({ flatShading: true, side: twoSided ? THREE.DoubleSide : THREE.FrontSide }), instances.length);
      for (const { matrix, color } of instances) batch.add(matrix, color);
      batch.mesh.name = zone + '_' + kind;
      finish(group, batch, true);
    }
  }
}

const STONE = '#F2D5AB';
const TIMBER = '#82543F';

function bazaarShop(kit, side, front, z, serial, rng) {
  const colors = ['#C98169', '#D99D7F', '#A9BBB1', '#D8B780', '#C89189'];
  const fabrics = ['#B76650', '#538C86', '#D79A49'];
  const wall = colors[serial % colors.length];
  const fabric = fabrics[serial % fabrics.length];
  const width = 8.6 + rng() * 2.8;
  const height = 5.8 + (serial % 3) * 0.7;
  const depth = 5.5 + rng() * 1.4;
  const x = side * (front + depth / 2);
  const face = side * (front - 0.04);
  const yaw = -side * Math.PI / 2;
  kit.box(wall, x, height / 2, z, depth, height, width);
  // 上层浅凸阳台和街角立柱，拱下的一层退到布棚阴影里。
  kit.box(STONE, side * (front - 0.15), 3.32, z, 0.9, 0.23, width + 0.42);
  kit.box(STONE, x, height + 0.08, z, depth + 0.3, 0.22, width + 0.48);
  for (let bay = -1; bay <= 1; bay += 1) {
    const bz = z + bay * width * 0.29;
    kit.arch(face, 0.14, bz, width * 0.255, 2.75, yaw, '#F0CE9C', '#5F4C4E');
    kit.arch(face, 3.47, bz, 1.4, 1.66, yaw, '#F3D7AD', '#426E70');
    kit.box(fabric, face - side * 0.06, 3.58, bz, 0.22, 0.18, 1.6);
  }
  kit.arch(x, height * 0.47, z - width * 0.5 - 0.04, 1.72, 1.8, Math.PI, STONE, '#537679');
  if (serial % 3 === 0) {
    kit.box(wall, x, height + 0.49, z - width * 0.28, depth * 0.5, 0.78, width * 0.46);
    kit.box(STONE, x, height + 0.92, z - width * 0.28, depth * 0.54, 0.15, width * 0.5);
  }
  const stripes = serial % 3 === 1 ? 5 : 7;
  const span = width * 0.92;
  for (let i = 0; i < stripes; i += 1) {
    const bz = z - span / 2 + (i + 0.5) * span / stripes;
    kit.add('cloth', i % 2 ? '#F3DDB4' : fabric, face, 2.53, bz,
      span / stripes + 0.01, 0.56, 1.65 + (serial % 2) * 0.42, 0, yaw);
  }
  for (const end of [-1, 1]) {
    kit.box(TIMBER, side * (front - 1.64), 1.23, z + end * span * 0.48, 0.10, 2.46, 0.10);
  }
  if (serial % 2 === 0) {
    const counterX = side * (front - 1.02);
    kit.box('#9F6750', counterX, 0.5, z - 0.72, 0.88, 0.8, 3.4);
    kit.box('#E7B670', counterX, 0.95, z - 0.72, 1.04, 0.14, 3.58);
    for (let i = 0; i < 4; i += 1) {
      kit.add('fruit', i % 2 ? '#8EAF70' : '#DB9B56', counterX, 1.14, z - 1.95 + i * 0.74,
        0.61, 0.44 + (i % 2) * 0.12, 0.69);
    }
  }
  if (serial % 4 === 1) kit.add('drums', '#709C98', x, height + 1.02, z + width * 0.23, 1.36, 1.82, 1.36);
}

function palm(kit, x, z, h, side, phase) {
  kit.add('drums', '#987650', x, h / 2, z, 0.36, h, 0.36, 0, 0, side * 0.055);
  for (let i = 0; i < 7; i += 1) {
    const a = phase + i * Math.PI * 2 / 7;
    kit.add('fronds', i % 2 ? '#63986D' : '#3F806E', x - side * h * 0.026, h, z,
      2.1, 2.0, 2.25 + (i % 2) * 0.5, 0, a);
  }
}

function marketClockTower(kit, x, z) {
  const ochre = '#C17F4C', cream = '#F8DDA7', redStone = '#AB7050';
  kit.box(redStone, x, 0.42, z, 5.48, 0.84, 5.48);
  kit.box(ochre, x, 3.68, z, 5.04, 6.4, 5.04);
  kit.arch(x, 0.58, z - 2.55, 2.88, 4.05, Math.PI, cream, '#6F554D');
  kit.arch(x - 2.55, 0.58, z, 2.88, 4.05, -Math.PI / 2, cream, '#6F554D');
  kit.box(cream, x, 6.77, z, 5.38, 0.34, 5.38);
  kit.box('#CF9661', x, 8.0, z, 3.75, 2.25, 3.75);
  kit.box(cream, x, 8.98, z, 4.58, 0.27, 4.58);
  kit.box(ochre, x, 10.62, z, 4.18, 3.15, 4.18);
  const dialY = 10.62;
  for (const yaw of [Math.PI, -Math.PI / 2]) {
    const nx = Math.sin(yaw), nz = Math.cos(yaw);
    const dx = Math.cos(yaw), dz = -Math.sin(yaw);
    kit.add('clockFaces', cream, x + nx * 2.12, dialY, z + nz * 2.12, 2.78, 2.78, 1, 0, yaw);
    kit.add('clockFaces', '#285D61', x + nx * 2.15, dialY, z + nz * 2.15, 2.37, 2.37, 1, 0, yaw);
    for (const [angle, length] of [[-0.85, 0.88], [0.98, 0.6]]) {
      const off = -Math.sin(angle) * length / 2;
      kit.box(cream, x + nx * 2.18 + dx * off, dialY + Math.cos(angle) * length / 2,
        z + nz * 2.18 + dz * off, 0.115, length, 0.045, 0, yaw, angle);
    }
    for (let i = 0; i < 4; i += 1) {
      const a = i * Math.PI / 2, off = Math.sin(a);
      kit.box(cream, x + nx * 2.18 + dx * off, dialY + Math.cos(a), z + nz * 2.18 + dz * off,
        0.09, 0.18, 0.035, 0, yaw, -a);
    }
  }
  kit.box(cream, x, 12.28, z, 4.7, 0.32, 4.7);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    kit.add('drums', redStone, x + sx * 1.84, 12.68, z + sz * 1.84, 0.49, 0.56, 0.49);
    kit.add('fruit', cream, x + sx * 1.84, 13.02, z + sz * 1.84, 0.47, 0.42, 0.47);
  }
  kit.add('drums', redStone, x, 12.79, z, 3.62, 0.8, 3.62);
  kit.add('onionDome', '#D49A57', x, 13.06, z, 4.24, 3.32, 4.24);
  kit.add('fruit', '#EDC170', x, 16.43, z, 0.45, 0.52, 0.45);
  kit.add('drums', '#B87B45', x, 16.86, z, 0.13, 0.66, 0.13);
}

function marketStreet(kit, half, start, end, rng) {
  const towerZ = 57;
  marketClockTower(kit, half + 4.75, towerZ);
  for (const side of [-1, 1]) {
    let serial = side < 0 ? 0 : 2;
    for (let z = start + (side < 0 ? 5 : 11); z < end; z += 13.2 + rng() * 3.8) {
      if (side > 0 && z > -10 && z < 5.8) continue;
      if (side > 0 && Math.abs(z - towerZ) < 8.4) continue;
      bazaarShop(kit, side, half + 4.5 + rng() * 0.9, z, serial, rng);
      if (serial % 4 === 0) palm(kit, side * (half + 2.8), z + 6.2, 4.6, side, rng() * 6);
      serial += 1;
    }
  }
  // 节庆彩旗是高处轻盈的绳线；旗幅与布篷一样柔和，给车道预警留出中心视野。
  for (let z = start + 54; z < end - 18; z += 62) {
    const span = half * 2 + 1.8;
    kit.box('#8E765C', 0, 6.14, z, span, 0.045, 0.045);
    for (const side of [-1, 1]) kit.box(TIMBER, side * span / 2, 3.06, z, 0.13, 6.12, 0.13);
    for (let i = 0; i < 11; i += 1) {
      const x = (i / 10 - 0.5) * (span - 1);
      kit.add('pennants', ['#D4A053', '#85A69C', '#C78470'][i % 3], x, 5.96, z, 0.3, 0.36, 1, 0, 0, (i % 3 - 1) * 0.15);
    }
  }
}

function bridgeBay(kit, side, x, z, span) {
  const steel = '#507A79';
  const ox = side * x;
  const bottom = 1.06, top = 5.15;
  kit.box(steel, ox, bottom, z, 0.29, 0.32, span + 0.18);
  kit.box(steel, ox, top, z, 0.34, 0.34, span + 0.18);
  kit.box('#557F7C', ox, (top + bottom) / 2, z - span / 2, 0.36, top - bottom, 0.36);
  for (const dir of [-1, 1]) {
    const dz = dir * span / 2, dy = top - bottom;
    kit.box('#65928A', ox, (top + bottom) / 2, z + dz / 2, 0.22, Math.hypot(dz, dy), 0.22, Math.atan2(dz, dy));
  }
}

function arterialStreet(kit, half, start, end, rng) {
  const masonry = ['#C79375', '#B2B7A6', '#D5B894', '#B88068'];
  const districtWalls = ['#A6AAA1', '#C59F86', '#B1A399', '#9DAEAB'];
  let section = 0;
  for (let base = start + 3; base < end; base += 68, section += 1) {
    for (const side of [-1, 1]) {
      const front = half + 5.6;
      const x = side * (front + 4.5);
      const z = base + 14 + (side > 0 ? 3 : 0);
      const height = 8.1 + rng() * 3.5;
      const width = 19.5 + rng() * 3;
      const wall = masonry[(section + (side > 0 ? 1 : 0)) % masonry.length];
      // 二楼悬挑骑楼，底层退进两米；粗柱和宽拱在斜向驾驶镜头下有通透的阴影。
      kit.box('#79695E', x + side * 1.2, 1.9, z, 7.2, 3.8, width);
      kit.box(wall, x, (height + 3.7) / 2, z, 9, height - 3.7, width);
      kit.box('#E8C497', x - side * 0.13, 3.75, z, 9.44, 0.32, width + 0.4);
      for (let bay = 0; bay < 5; bay += 1) {
        const bz = z - width / 2 + (bay + 0.5) * width / 5;
        kit.box('#D3AD87', side * front, 1.92, bz - 1.47, 0.65, 3.76, 0.69);
        kit.arch(side * (front - 0.045), 4.18, bz, 2.56, 2.65, -side * Math.PI / 2, STONE, '#577476');
      }
      kit.box('#EDF0D7', x, height, z, 9.35, 0.28, width + 0.48);
      kit.box('#607D78', x, height + 0.66, z - 3.5, 3.6, 1.32, 5.4);
      // 桥外留出前景净空，在后排用错落的平屋顶接上跨城街坊。
      for (let row = 0; row < 3; row++) {
        const variant = (section + row + (side > 0 ? 2 : 0)) % 4;
        const bx = side * (half + 22 + (row % 2) * 8);
        const bz = base + 27 + row * 17;
        const roof = 5.8 + variant * 1.35;
        kit.box(districtWalls[variant], bx, roof / 2, bz, 8.7, roof, 13.6);
        kit.box('#D7BDA1', bx, roof + 0.12, bz, 9.0, 0.24, 14.0);
        kit.box('#8F9992', bx + side * 0.8, roof + 0.78, bz - 2.3, 4.3, 1.32, 5.4);
        kit.box('#728E8B', bx - side * 4.38, roof * 0.67, bz, 0.12, 0.64, 8.4);
      }
      for (let bay = 0; bay < 3; bay += 1) {
        const centerZ = base + 39 + bay * 8.4;
        if (side < 0 || centerZ < -10 || centerZ > 7) bridgeBay(kit, side, half + 2.72, centerZ, 8.4);
      }
      const towerZ = base + 34.7;
      if (side > 0 && towerZ > -9 && towerZ < 5) continue;
      kit.box('#AD866E', side * (half + 2.76), 2.95, towerZ, 1.48, 5.9, 1.65);
      kit.box(STONE, side * (half + 2.76), 6.07, towerZ, 1.78, 0.38, 1.92);
      kit.add('drums', '#D8A76C', side * (half + 2.76), 6.56, towerZ, 0.64, 0.66, 0.64);
    }
    // 城际车站的高位人行桥：宽梁、侧栏与楼梯都立在路外，桥腹离路面超过八米。
    if (section % 2 === 1) {
      const z = base + 19;
      kit.box('#668480', 0, 8.75, z, half * 2 + 12.3, 0.68, 3.1);
      for (const bz of [z - 1.45, z + 1.45]) {
        kit.box('#D4B38A', 0, 9.43, bz, half * 2 + 12.3, 0.76, 0.22);
      }
      for (const side of [-1, 1]) {
        kit.box('#A18F76', side * (half + 4.5), 4.24, z, 0.95, 8.48, 1.45);
        kit.box('#7E958C', side * (half + 5.5), 4.48, z + 6, 2.6, 0.58, 15.25, 0.57);
      }
    }
  }
}

function expressway(kit, half, start, end, rng) {
  const deckWidth = half * 2 + 6.8;
  const sand = '#C6A886', concrete = '#A99078', girder = '#867B71';
  const step = 16;
  let n = 0;
  for (let z = start + step / 2; z < end + step / 2; z += step, n += 1) {
    // 真实桥面剖面：主梁、墩帽和下伸墩柱均在道路平面以下。
    kit.box(concrete, 0, -0.46, z, deckWidth, 0.88, step + 0.02);
    for (const side of [-1, 1]) {
      const x = side * (half + 2.82);
      kit.box('#A98163', x, -0.92, z, 0.76, 1.27, step);
      if (z > -13 && z < 10 && side > 0) continue;
      kit.box('#DBC3A5', x, 0.53, z, 0.36, 0.66, step);
      kit.box('#A76E50', x, 1.23, z, 0.16, 0.12, step);
      for (const offset of [-5.4, 0, 5.4]) {
        kit.box('#BE9574', x, 0.96, z + offset, 0.23, 0.52, 0.22);
      }
    }
    if (n % 2 === 0) {
      kit.box(sand, 0, -1.48, z, deckWidth * 0.87, 0.94, 1.72);
      for (const side of [-1, 1]) {
        kit.box(concrete, side * (half * 0.58), -4.5, z, 1.58, 6.2, 1.98);
      }
    }
  }
  // 并行匝道与主桥一高一低，左路渐升，右侧高架转出城市；留出天空与路侧视野。
  let i = 0;
  for (let z = start + 10; z < end; z += 20, i += 1) {
    const side = -1;
    const x = side * (half + 13 + Math.sin(i * 0.34) * 3.2);
    const nextX = side * (half + 13 + Math.sin((i + 1) * 0.34) * 3.2);
    const y = 1.05 + 2.7 * Math.sin(i * 0.24);
    const nextY = 1.05 + 2.7 * Math.sin((i + 1) * 0.24);
    const midX = (x + nextX) * 0.5, midY = (y + nextY) * 0.5;
    const yaw = Math.atan2(nextX - x, 20), pitch = -Math.atan2(nextY - y, 20);
    const length = Math.hypot(nextX - x, nextY - y, 20) + 0.18;
    kit.box(girder, midX, midY, z + 10, 5.0, 1.1, length, pitch, yaw);
    for (const edge of [-1, 1]) {
      kit.box('#D6AA72', midX + edge * 2.34, midY + 0.73, z + 10, 0.26, 0.65, length, pitch, yaw);
    }
    if (i % 2 === 0) {
      kit.box('#AA947B', x, (y - 7) / 2, z, 1.55, 7 + y, 2.1);
      kit.box(sand, x, y - 0.96, z, 4.35, 0.82, 2.2);
    }
    if (i % 3 === 0) {
      const bx = half + 15.0 + rng() * 5, height = 6.2 + rng() * 4.6;
      kit.box(i % 2 ? '#B99284' : '#9EAEA7', bx, -6.8 + height / 2, z + 6, 7.6, height, 8.7);
      kit.box('#D3C6A9', bx, -6.66 + height, z + 6, 7.97, 0.3, 9.1);
    }
  }
  return crossingFlyover(kit, half, start, end);
}

function crossingFlyover(kit, half, start, end) {
  // 匝道从远处与左侧并行道路并排接近，斜跨主线，沿另一侧延伸后再折回。
  const verge = side => side * (half + (side < 0 ? 22 : 34));
  const controls = [new THREE.Vector3(verge(-1), 5.8, start - 250)];
  let side = 1;
  for (let z = start + 80; z < end - 8; z += 154, side *= -1) {
    controls.push(
      new THREE.Vector3(verge(-side), 6.2, z - 39),
      new THREE.Vector3(-side * (half + 15), 8.65, z - 14),
      new THREE.Vector3(0, 9.25, z),
      new THREE.Vector3(side * (half + 15), 8.85, z + 13),
      new THREE.Vector3(verge(side), 7.2, z + 37),
      new THREE.Vector3(verge(side) + side * 4, 5.7, z + 76),
    );
  }
  controls.push(new THREE.Vector3(verge(-side), 5.5, end + 250));
  const curve = new THREE.CatmullRomCurve3(controls, false, 'centripetal');
  const points = curve.getSpacedPoints(Math.ceil(curve.getLength() / 12));
  // 每个断面同时定义行车面、双侧防撞墙、翼缘和箱梁腹板。相邻跨共用同一断面，
  // 转弯不会断开护栏，车道上方不出现横向封头。
  const profile = [
    [-3.0, 0.74, '#EED1A4'], [-2.68, 0.74, '#CAB491'], [-2.68, 0, '#777978'],
    [2.68, 0, '#CAB491'], [2.68, 0.74, '#EED1A4'], [3.0, 0.74, '#D7AC77'],
    [3.0, 0.18, '#AE9276'], [3.0, -0.49, '#B39F86'], [2.05, -0.49, '#948575'],
    [1.72, -1.04, '#857C73'], [-1.72, -1.04, '#948575'], [-2.05, -0.49, '#B39F86'],
    [-3.0, -0.49, '#AE9276'], [-3.0, 0.18, '#D7AC77'],
  ];
  const positions = [], colors = [], indices = [];
  const tints = profile.map(face => new THREE.Color(face[2]));
  let previous = null;
  let lastPier = null;
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)], next = points[Math.min(i + 1, points.length - 1)];
    const dx = next.x - prev.x, dz = next.z - prev.z, length = Math.hypot(dx, dz);
    const rx = dz / length, rz = -dx / length;
    const section = profile.map(([offset, h]) => [p.x + rx * offset, p.y + h, p.z + rz * offset]);
    if (previous) {
      for (let j = 0; j < profile.length; j += 1) {
        const k = (j + 1) % profile.length, first = positions.length / 3;
        for (const vertex of [previous[j], section[j], previous[k], section[k]]) {
          positions.push(...vertex);
          colors.push(tints[j].r, tints[j].g, tints[j].b);
        }
        indices.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
      }
    }
    previous = section;
    // 桥帽托住箱梁，圆角段保持均匀墩距；主路与左侧低匝道均留出净空。
    const lowerRampX = -(half + 13 + Math.sin((p.z - start - 10) * 0.34 / 20) * 3.2);
    if (Math.abs(p.x) < half + 4.3 || Math.abs(p.x - lowerRampX) < 3.45) continue;
    if (lastPier && p.distanceTo(lastPier) < 25) continue;
    const yaw = Math.atan2(dx, dz);
    kit.box('#AA947C', p.x, (p.y - 8.3) / 2, p.z, 1.62, p.y + 5.7, 1.95, 0, yaw);
    kit.box('#CCB18D', p.x, p.y - 1.36, p.z, 4.74, 0.77, 2.2, 0, yaw);
    lastPier = p;
  }
  const geometry = faceGeometry(positions, indices);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.name = 'coast_crossing_flyover';
  return mesh;
}

function streetLamps(kit, half, start, end, zone) {
  let i = 0;
  const h = zone === 'coast' ? 5.2 : 4.4;
  for (let z = start + 16; z < end; z += zone === 'market' ? 38 : 29, i += 1) {
    const side = i % 2 ? -1 : 1, x = side * (half + (zone === 'market' ? 1.22 : 1.68));
    if (side > 0 && z > -9 && z < 5) continue;
    kit.box('#536965', x, h / 2, z, 0.12, h, 0.12);
    kit.box('#536965', x - side * 0.47, h, z, 1.05, 0.13, 0.13);
    kit.box('#E7BB70', x - side * 0.92, h - 0.13, z, 0.48, 0.25, 0.32);
  }
}

function makeShelter(zone) {
  const g = new THREE.Group();
  g.name = 'start_shelter';
  const dark = '#4E6769';
  const market = zone === 'market';
  const trim = market ? '#AE6954' : zone === 'coast' ? '#AE8767' : '#527F7C';
  const part = (geo, color, x, y, z, rx = 0) => {
    const mesh = new THREE.Mesh(geo, mat(color));
    mesh.position.set(x, y, z);
    mesh.rotation.x = rx;
    g.add(mesh);
    return mesh;
  };
  const block = (color, x, y, z, w, h, d, rx = 0) => part(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx);
  block('#C6AC8F', 0, 0.11, -0.08, 4.9, 0.2, 2.53);
  for (const x of [-2.0, 2.0]) {
    block(dark, x, 1.45, -0.76, 0.15, 2.75, 0.19);
    if (market) block(TIMBER, x, 1.39, 0.82, 0.12, 2.62, 0.12);
  }
  block('#D9B88F', 0, 1.5, -0.84, 4.08, 1.9, 0.18);
  // 上方车站牌和下面的路线示意，给候车队列一个实际目的地。
  block(dark, 0, 2.07, -0.72, 2.65, 0.7, 0.12);
  block('#E7CB9B', -0.42, 2.06, -0.646, 1.36, 0.055, 0.035);
  for (const x of [-0.97, -0.42, 0.16]) {
    block('#D99E54', x, 2.06, -0.62, 0.11, 0.13, 0.05);
  }
  part(new THREE.CircleGeometry(0.22, 10), '#FFF1CD', 0.92, 2.07, -0.635);
  block(dark, 0.92, 2.13, -0.61, 0.035, 0.14, 0.025);
  block(dark, 0.98, 2.08, -0.61, 0.13, 0.034, 0.025);
  block(TIMBER, 0, 0.66, -0.22, 3.35, 0.15, 0.55);
  block('#A77755', 0, 0.97, -0.49, 3.35, 0.25, 0.13);
  for (const x of [-1.32, 1.32]) block(dark, x, 0.4, -0.22, 0.18, 0.48, 0.43);
  if (market) {
    for (let i = 0; i < 7; i += 1) {
      const x = (i - 3) * 0.72;
      const fabric = i % 2 ? '#E9CC9D' : '#CF944C';
      block(fabric, x, 2.98, -0.09, 0.725, 0.12, 2.8, 0.14);
      block(i % 2 ? '#D7B985' : '#B77840', x, 2.68, 1.27, 0.725, 0.24, 0.11);
    }
  } else {
    block(trim, 0, 3.0, -0.08, 4.95, 0.23, 2.75, 0.06);
    block(STONE, 0, 2.9, 1.29, 5.02, 0.18, 0.19);
  }
  block(dark, 2.62, 1.41, 0.67, 0.1, 2.62, 0.1);
  block(trim, 2.62, 2.52, 0.67, 0.76, 0.86, 0.14);
  block('#F3E3BE', 2.62, 2.53, 0.76, 0.47, 0.41, 0.045);
  block(dark, 2.62, 2.58, 0.79, 0.34, 0.12, 0.025);
  // 站房在候车亭后退一进，绕到车头时仍能从售票窗、遮雨檐和检票通道认出站台。
  block(market ? '#C78969' : '#92A79D', 0, 2.15, -6.2, 13.2, 4.3, 3.8);
  block(STONE, 0, 4.24, -6.1, 13.55, 0.23, 4.05);
  block(trim, 0, 3.69, -4.23, 13.25, 0.25, 0.2);
  for (const x of [-4.5, -1.5, 1.5, 4.5]) {
    block(STONE, x, 1.65, -4.22, 2.18, 2.55, 0.24);
    block(dark, x, 1.68, -4.05, 1.9, 2.28, 0.15);
    block('#829F97', x, 2.22, -3.95, 1.62, 0.91, 0.09);
    block(STONE, x, 1.22, -3.88, 2.21, 0.15, 0.55);
  }
  mergeStaticChildren(g, true);
  return g;
}

function makeFinishGate(roadHalfWidth) {
  const g = new THREE.Group();
  g.name = 'finish_gate';
  const blue = mat('#2D6CDF');
  const cream = mat('#FFF7E6');
  const half = roadHalfWidth + 0.9;
  for (const sx of [-half, half]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.45, 0.84), cream);
    base.position.set(sx, 0.22, 0);
    g.add(base);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 4.6, 0.58), blue);
    pillar.position.set(sx, 2.35, 0);
    g.add(pillar);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 0.76), mat(PALETTE.yellow));
    crown.position.set(sx, 4.72, 0);
    g.add(crown);
  }

  const segW = (half * 2) / 10;
  const segGeo = new THREE.BoxGeometry(segW, 0.72, 0.34);
  const whiteMat = mat('#F8F9FA');
  const darkMat = mat('#2B2D42');
  for (let i = 0; i < 10; i += 1) {
    const seg = new THREE.Mesh(segGeo, i % 2 === 0 ? whiteMat : darkMat);
    seg.position.set(-half + (i + 0.5) * segW, 4.2, 0);
    g.add(seg);
  }

  const flagGeo = new THREE.ConeGeometry(0.18, 0.38, 3);
  const yellowMat = mat(PALETTE.yellow);
  const redMat = mat(PALETTE.red);
  for (let i = 0; i < 8; i += 1) {
    const flag = new THREE.Mesh(flagGeo, i % 2 ? yellowMat : redMat);
    flag.position.set(-half + (i + 0.5) * ((half * 2) / 8), 4.82, 0);
    g.add(flag);
  }
  mergeStaticChildren(g, false);
  return g;
}

export class StreetPool {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'street';
    scene.add(this.group);
    this.staticBatches = [];
    this.viewFrustum = new THREE.Frustum();
    this.lastProjection = new THREE.Matrix4();
  }

  update(_vehicleZ, camera) {
    if (!camera) return;
    camera.updateWorldMatrix(true, false);
    _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.lastProjection.equals(_m)) return;
    this.lastProjection.copy(_m);
    this.viewFrustum.setFromProjectionMatrix(_m);
    for (const batch of this.staticBatches) {
      const { mesh, bounds, matrices, colors, indices } = batch;
      let count = 0;
      let firstChange = indices.length;
      let lastChange = -1;
      for (let i = 0; i < bounds.length; i += 1) {
        if (!this.viewFrustum.intersectsSphere(bounds[i])) continue;
        if (indices[count] !== i) {
          indices[count] = i;
          mesh.instanceMatrix.array.set(matrices.subarray(i * 16, i * 16 + 16), count * 16);
          if (colors) mesh.instanceColor.array.set(colors.subarray(i * 3, i * 3 + 3), count * 3);
          firstChange = Math.min(firstChange, count);
          lastChange = count;
        }
        count += 1;
      }
      mesh.count = count;
      if (lastChange < 0) continue;
      const length = lastChange - firstChange + 1;
      mesh.instanceMatrix.addUpdateRange(firstChange * 16, length * 16);
      mesh.instanceMatrix.needsUpdate = true;
      if (colors) {
        mesh.instanceColor.addUpdateRange(firstChange * 3, length * 3);
        mesh.instanceColor.needsUpdate = true;
      }
    }
  }

  build(track, zone = 'market') {
    this.dispose();
    const g = this.group;
    const rng = rngOf(track.seed);
    const L = track.length;
    const halfRoad = track.roadHalfWidth;
    const zStart = -40;
    const total = L + 80;

    // 路面 + 人行道 + 红白路缘石
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(halfRoad * 2 + 5, total),
      new THREE.MeshLambertMaterial({ map: makeRoadTexture(halfRoad * 2 + 5, total) }),
    );
    road.name = 'asphalt';
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.01, zStart + total / 2);
    road.receiveShadow = true;
    g.add(road);

    const walks = new Batch(new THREE.BoxGeometry(3.4, 0.14, total), mat(PALETTE.sidewalk), 2);
    walks.mesh.receiveShadow = true;
    for (const side of [-1, 1]) {
      walks.add(compose(side * (halfRoad + 1.7), 0.05, zStart + total / 2));
    }
    finish(g, walks);

    const curb = new Batch(new THREE.BoxGeometry(0.3, 0.18, 2), new THREE.MeshLambertMaterial({ color: 0xffffff }), (total / 4 + 1) * 2);
    for (let z = zStart; z < zStart + total; z += 4) {
      for (const side of [-1, 1]) {
        curb.add(
          compose(side * (halfRoad + 0.15), 0.09, z),
          Math.floor(z / 4) % 2 === 0 ? '#F2E4CF' : '#B86D58',
        );
      }
    }
    finish(g, curb, true);

    // 标线是贴在柏油上的漆面，顶面高度与原先的薄方块一致。
    const crossers = track.entities.filter((e) => e.type === 'pedestrian' || e.type === 'crosser');
    const markingCapacity = Math.ceil((track.laneCount - 1) * total / 6) + 8 + crossers.length * 7;
    const markingFace = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const markings = new Batch(markingFace, new THREE.MeshLambertMaterial({ color: 0xffffff }), markingCapacity);
    for (let i = 1; i < track.laneCount; i += 1) {
      const x = (i - track.laneCount / 2) * track.laneWidth;
      for (let z = zStart + 3; z < zStart + total; z += 6.5) {
        markings.add(compose(x, 0.035, z, 0, 0, 0, 0.16, 1, 2.4), PALETTE.lane);
      }
    }
    for (const e of crossers) {
      for (let i = 0; i < 7; i += 1) {
        const x = -halfRoad + 0.9 + i * ((halfRoad * 2 - 1.8) / 6);
        markings.add(compose(x, 0.04, e.z, 0, 0, 0, 1, 1, 0.55), PALETTE.zebra);
      }
    }
    finish(g, markings, true);

    // 每区使用独立的纵深、建筑构造和道路外地标。
    const kit = new StreetKit();
    const end = zStart + total;
    if (zone === 'coast') g.add(expressway(kit, halfRoad, zStart, end, rng));
    else if (zone === 'spice') arterialStreet(kit, halfRoad, zStart, end, rng);
    else marketStreet(kit, halfRoad, zStart, end, rng);
    streetLamps(kit, halfRoad, zStart, end, zone);
    kit.flush(g, zone);

    // 起点候车站台 / 终点彩门
    const shelterX = halfRoad + 2.35;
    const shelter = makeShelter(zone);
    shelter.position.set(shelterX, 0, -2.2);
    shelter.rotation.y = -Math.PI / 2;
    g.add(shelter);

    const gate = makeFinishGate(halfRoad);
    gate.position.set(0, 0, L);
    g.add(gate);

    // Three.js 默认对 InstancedMesh 整批剔除。缓存静态实例的包围球和原始矩阵，
    // 同街景转动相机或折返时，可直接恢复之前离开画面的实例。
    for (const mesh of g.children) {
      if (!mesh.isInstancedMesh || mesh.castShadow) continue;
      mesh.geometry.computeBoundingSphere();
      mesh.updateWorldMatrix(true, false);
      const bounds = [];
      const indices = new Int32Array(mesh.count);
      for (let i = 0; i < mesh.count; i += 1) {
        mesh.getMatrixAt(i, _m);
        _m.premultiply(mesh.matrixWorld);
        bounds.push(mesh.geometry.boundingSphere.clone().applyMatrix4(_m));
        indices[i] = i;
      }
      this.staticBatches.push({ mesh, bounds, indices,
        matrices: mesh.instanceMatrix.array.slice(0, mesh.count * 16),
        colors: mesh.instanceColor?.array.slice(0, mesh.count * 3),
      });
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor?.setUsage(THREE.DynamicDrawUsage);
    }
  }

  dispose() {
    if (!this.group) return;
    this.staticBatches.length = 0;
    this.lastProjection.identity();
    for (const child of [...this.group.children]) {
      child.traverse?.((o) => {
        if (o.isMesh) {
          if (o.isInstancedMesh) o.dispose();
          if (!o.geometry.userData.assetShared) o.geometry.dispose();
          if (o.material && !o.material.__shared) {
            o.material.map?.dispose();
            o.material.dispose?.();
          }
        }
      });
      this.group.remove(child);
    }
  }
}
