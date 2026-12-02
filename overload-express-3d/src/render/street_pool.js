// 街景区块池（纯基础图形潮玩街景，0 外部 GLB 模型）：
// 道路 / 车道线 / 斑马线 / 路缘 / 积木风彩色商铺（女儿墙/雨棚/橱窗/窗带/屋顶水箱）
// / 椰子树与几何行道树 / 弯臂复古路灯 / 跨街彩旗 / 候车站台与终点彩门。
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

function makeShelter() {
  const g = new THREE.Group();
  g.name = 'start_shelter';
  const teal = mat('#2EC4B6');
  const yellow = mat('#F1C40F');
  const cream = mat('#FFF7E6');
  for (const sx of [-1.7, 1.7]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.5, 8), teal);
    pole.position.set(sx, 1.25, 0);
    g.add(pole);
  }
  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.65, 0.1), cream);
  backPanel.position.set(0, 1.35, -0.82);
  g.add(backPanel);
  const adBox = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 0.14), mat('#FF7B9C'));
  adBox.position.set(0, 1.45, -0.79);
  g.add(adBox);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.16, 2.25), yellow);
  roof.position.set(0, 2.58, -0.15);
  roof.rotation.x = -0.08;
  g.add(roof);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(4.36, 0.08, 0.18), mat('#E63946'));
  trim.position.set(0, 2.48, 0.94);
  g.add(trim);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.5), mat(PALETTE.wood));
  bench.position.set(0, 0.55, -0.45);
  g.add(bench);
  for (const sx of [-1.3, 1.3]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.42), mat(PALETTE.dark));
    leg.position.set(sx, 0.28, -0.45);
    g.add(leg);
  }
  const signPole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.3, 6), mat(PALETTE.dark));
  signPole.position.set(2.35, 1.15, 0.78);
  g.add(signPole);
  const sign = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.09, 12), mat('#F8F9FA'));
  sign.rotation.x = Math.PI / 2;
  sign.position.set(2.35, 2.25, 0.78);
  g.add(sign);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.04, 6, 14), mat(PALETTE.curbRed));
  ring.position.copy(sign.position);
  g.add(ring);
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
  }

  update() {
    // 纯静态 InstancedMesh 街景，无需逐帧重排矩阵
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
      new THREE.MeshLambertMaterial({ color: PALETTE.asphalt }),
    );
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
          Math.floor(z / 4) % 2 === 0 ? PALETTE.curbWhite : PALETTE.curbRed,
        );
      }
    }
    finish(g, curb, true);

    // 车道虚线
    const dash = new Batch(new THREE.BoxGeometry(0.16, 0.02, 2.4), new THREE.MeshLambertMaterial({ color: PALETTE.lane }), ((track.laneCount - 1) * total) / 6 + 8);
    for (let i = 1; i < track.laneCount; i += 1) {
      const x = (i - track.laneCount / 2) * track.laneWidth;
      for (let z = zStart + 3; z < zStart + total; z += 6.5) {
        dash.add(compose(x, 0.025, z));
      }
    }
    finish(g, dash);

    // 斑马线
    const crossers = track.entities.filter((e) => e.type === 'pedestrian' || e.type === 'crosser');
    if (crossers.length) {
      const zebra = new Batch(new THREE.BoxGeometry(1.0, 0.02, 0.55), new THREE.MeshLambertMaterial({ color: PALETTE.zebra }), crossers.length * 12);
      for (const e of crossers) {
        for (let i = 0; i < 7; i += 1) {
          const x = -halfRoad + 0.9 + i * ((halfRoad * 2 - 1.8) / 6);
          zebra.add(compose(x, 0.03, e.z));
        }
      }
      finish(g, zebra);
    }

    // 积木潮玩街区建筑（主体 + 奶油女儿墙顶边 + 一层暖光橱窗 + 多色遮阳棚 + 上层窗带 + 屋顶水箱）
    const perSide = Math.ceil(total / 12) + 2;
    const body = new Batch(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), perSide * 2);
    const parapet = new Batch(new THREE.BoxGeometry(1, 0.32, 1), mat('#FFF7E6'), perSide * 2);
    const shopFront = new Batch(new THREE.BoxGeometry(0.14, 1.9, 1), mat('#FFE5A3', { emissive: '#D98E32', emissiveIntensity: 0.25 }), perSide * 2);
    const awning = new Batch(new THREE.BoxGeometry(1.35, 0.14, 1), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), perSide * 2);
    const winStrip = new Batch(new THREE.BoxGeometry(0.12, 0.62, 1), mat(PALETTE.glass), perSide * 6);
    const tank = new Batch(new THREE.CylinderGeometry(0.6, 0.6, 0.85, 8), mat('#4FA8E8'), perSide * 2);
    const palette =
      zone === 'spice'
        ? ['#E07A5F', '#F4A261', '#E9C46A', '#D66853']
        : zone === 'coast'
          ? ['#81B29A', '#F2CC8F', '#6EC6CA', '#F4A261']
          : [PALETTE.buildingA, PALETTE.buildingB, PALETTE.buildingC, PALETTE.buildingD];
    const awningColors = ['#E63946', '#2EC4B6', '#F1C40F', '#5E60CE', '#FF7B9C'];
    const facadeX = halfRoad + 3.55;
    for (const side of [-1, 1]) {
      for (let z = zStart + (side === -1 ? 4 : 10); z < zStart + total; z += 13 + rng() * 5) {
        if (side === 1 && z > -9 && z < 4) continue;
        const depth = 5.5 + rng() * 3.5;
        const width = 7.5 + rng() * 4;
        const height = (zone === 'coast' ? 8.5 : 5.6) + rng() * 6.5;
        const x = side * (facadeX + depth / 2);
        const color = palette[Math.floor(rng() * palette.length)];
        body.add(compose(x, height / 2, z, 0, 0, 0, depth, height, width), color);
        parapet.add(compose(x, height + 0.14, z, 0, 0, 0, depth + 0.24, 1, width + 0.24));
        shopFront.add(compose(side * (facadeX - 0.05), 1.35, z, 0, 0, 0, 1, 1, width * 0.62));
        if (rng() < 0.88) {
          awning.add(
            compose(side * (facadeX - 0.64), 2.75, z, 0, 0, side * 0.16, 1, 1, width * 0.7),
            awningColors[Math.floor(rng() * awningColors.length)],
          );
        }
        const floors = Math.min(3, Math.floor((height - 3.6) / 2.2));
        for (let s = 0; s < floors; s += 1) {
          const wy = 4.35 + s * 2.15;
          if (wy + 0.5 < height) {
            winStrip.add(compose(side * (facadeX - 0.05), wy, z, 0, 0, 0, 1, 1, width * 0.72));
          }
        }
        if (rng() < 0.45) {
          tank.add(compose(x + (rng() - 0.5) * depth * 0.32, height + 0.58, z + (rng() - 0.5) * width * 0.28));
        }
      }
    }
    finish(g, body, true);
    finish(g, parapet);
    finish(g, shopFront);
    finish(g, awning, true);
    finish(g, winStrip);
    finish(g, tank);

    // 基础图形椰子树与几何行道树
    const palmZ = [];
    for (let z = zStart + 10; z < zStart + total; z += 16 + rng() * 14) palmZ.push(z);
    const trunks = new Batch(new THREE.CylinderGeometry(0.16, 0.26, 4.4, 7), mat('#9C6644'), palmZ.length * 2);
    const fronds = new Batch(new THREE.BoxGeometry(0.28, 0.07, 2.35), mat('#37B24D'), palmZ.length * 10);
    const coconuts = new Batch(new THREE.SphereGeometry(0.18, 7, 5), mat('#6F4A2A'), palmZ.length * 4);
    const shadeTrunk = new Batch(new THREE.CylinderGeometry(0.2, 0.28, 2.2, 6), mat('#7F5539'), palmZ.length * 2);
    const shadeLeaf = new Batch(new THREE.IcosahedronGeometry(1.15, 0), mat('#57CC63'), palmZ.length * 6);
    for (const z of palmZ) {
      for (const sideSign of [-1, 1]) {
        if (sideSign === 1 && z > -7 && z < 3) continue;
        if (rng() < 0.35) continue;
        const x = sideSign * (halfRoad + 2.55 + rng() * 1.1);
        if (rng() < 0.55) {
          const h = 3.9 + rng() * 1.2;
          trunks.add(compose(x, h / 2, z, 0.05 * sideSign, 0, 0.04 * sideSign, 1, h / 4.4, 1));
          for (let i = 0; i < 5; i += 1) {
            const a = (i / 5) * Math.PI * 2;
            fronds.add(compose(x, h + 0.16, z, 0.48, a, 0));
          }
          coconuts.add(compose(x + 0.16, h - 0.05, z + 0.12));
          coconuts.add(compose(x - 0.16, h - 0.08, z - 0.1));
        } else {
          shadeTrunk.add(compose(x, 1.1, z));
          shadeLeaf.add(compose(x, 2.95, z, 0, rng() * 6, 0, 1.22, 1.12, 1.22));
          shadeLeaf.add(compose(x + 0.58, 2.45, z + 0.28, 0, rng() * 6, 0, 0.82, 0.82, 0.82));
          shadeLeaf.add(compose(x - 0.52, 2.55, z - 0.26, 0, rng() * 6, 0, 0.75, 0.78, 0.75));
        }
      }
    }
    finish(g, trunks);
    finish(g, fronds);
    finish(g, coconuts);
    finish(g, shadeTrunk);
    finish(g, shadeLeaf);

    // 弯臂复古路灯
    const lampCount = Math.ceil(total / 22) * 2;
    const poles = new Batch(new THREE.CylinderGeometry(0.085, 0.12, 4.3, 6), mat('#37474F'), lampCount);
    const arms = new Batch(new THREE.BoxGeometry(0.85, 0.09, 0.09), mat('#37474F'), lampCount);
    const lampHeads = new Batch(new THREE.SphereGeometry(0.24, 8, 6), mat(PALETTE.yellow, { emissive: PALETTE.yellow, emissiveIntensity: 0.7 }), lampCount);
    let lampSide = -1;
    for (let z = zStart + 18; z < zStart + total; z += 26) {
      lampSide *= -1;
      const x = lampSide * (halfRoad + 0.95);
      poles.add(compose(x, 2.15, z));
      arms.add(compose(x - lampSide * 0.36, 4.26, z));
      lampHeads.add(compose(x - lampSide * 0.72, 4.14, z));
    }
    finish(g, poles);
    finish(g, arms);
    finish(g, lampHeads);

    // 跨街彩旗（高度 5.4m，纯视觉氛围）
    const arches = [];
    for (let z = zStart + 30; z < zStart + total - 20; z += 46 + rng() * 22) arches.push(z);
    const archPoles = new Batch(new THREE.CylinderGeometry(0.09, 0.11, 5.6, 6), mat(PALETTE.wood), arches.length * 2);
    const archBar = new Batch(new THREE.BoxGeometry(1, 0.12, 0.12), mat(PALETTE.dark), arches.length);
    const flags = new Batch(new THREE.ConeGeometry(0.2, 0.42, 3), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), arches.length * 9);
    const flagColors = ['#E63946', '#F1C40F', '#2ECC71', '#4FA8E8', '#FF7B9C'];
    for (const z of arches) {
      for (const sideSign of [-1, 1]) {
        archPoles.add(compose(sideSign * (halfRoad + 0.4), 2.8, z));
      }
      archBar.add(compose(0, 5.5, z, 0, 0, 0, halfRoad * 2 + 0.8, 1, 1));
      for (let i = 0; i < 9; i += 1) {
        flags.add(
          compose(-(halfRoad - 0.6) + i * ((halfRoad * 2 - 1.2) / 8), 5.18, z, Math.PI, 0, 0),
          flagColors[i % flagColors.length],
        );
      }
    }
    finish(g, archPoles);
    finish(g, archBar);
    finish(g, flags, true);

    // 起点候车站台 / 终点彩门
    const shelterX = halfRoad + 2.35;
    const shelter = makeShelter();
    shelter.position.set(shelterX, 0, -2.2);
    shelter.rotation.y = -Math.PI / 2;
    g.add(shelter);

    const gate = makeFinishGate(halfRoad);
    gate.position.set(0, 0, L);
    g.add(gate);
  }

  dispose() {
    if (!this.group) return;
    for (const child of [...this.group.children]) {
      child.traverse?.((o) => {
        if (o.isMesh) {
          if (o.isInstancedMesh) o.dispose();
          if (!o.geometry.userData.assetShared) o.geometry.dispose();
          if (o.material && !o.material.__shared) o.material.dispose?.();
        }
      });
      this.group.remove(child);
    }
  }
}
