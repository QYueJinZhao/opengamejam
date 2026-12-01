// 街景区块池：程序化道路 / 车道线 / 斑马线 / 路缘 / 建筑立面 / 椰树 / 行道树 / 路灯 / 跨街彩旗 / 起终点。
// 全部静态几何按 InstancedMesh 合批，单关构建一次。路面与物理边界 100% 对齐。
import * as THREE from 'three';
import { PALETTE, mat, mergeStaticChildren } from './asset_loader.js';
import { fitAsset } from './model_assets.js';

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

function compose(x, y, z, rx, ry, rz, sx, sy, sz) {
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
    return;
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
  for (const sx of [-1.7, 1.7]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.5, 6), teal);
    pole.position.set(sx, 1.25, 0);
    pole.castShadow = true;
    g.add(pole);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 2.2), yellow);
  roof.position.set(0, 2.55, -0.15);
  roof.rotation.x = -0.08;
  g.add(roof);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.5), mat(PALETTE.wood));
  bench.position.set(0, 0.55, -0.55);
  g.add(bench);
  for (const sx of [-1.3, 1.3]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.42), mat(PALETTE.dark));
    leg.position.set(sx, 0.28, -0.55);
    g.add(leg);
  }
  const signPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), mat(PALETTE.dark));
  signPole.position.set(2.35, 1.1, 0.8);
  g.add(signPole);
  const sign = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 12), mat('#F8F9FA'));
  sign.rotation.x = Math.PI / 2;
  sign.position.set(2.35, 2.2, 0.8);
  g.add(sign);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 6, 14), mat(PALETTE.curbRed));
  ring.position.copy(sign.position);
  g.add(ring);
  mergeStaticChildren(g, true);
  return g;
}

function makeFinishGate(roadHalfWidth) {
  const g = new THREE.Group();
  g.name = 'finish_gate';
  const blue = mat('#2D6CDF');
  const half = roadHalfWidth + 0.9;
  for (const sx of [-half, half]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.6, 0.6), blue);
    pillar.position.set(sx, 2.3, 0);
    g.add(pillar);
  }

  const segW = (half * 2) / 10;
  const segGeo = new THREE.BoxGeometry(segW, 0.7, 0.3);
  const whiteMat = mat('#F8F9FA');
  const darkMat = mat('#2B2D42');
  for (let i = 0; i < 10; i += 1) {
    const seg = new THREE.Mesh(segGeo, i % 2 === 0 ? whiteMat : darkMat);
    seg.position.set(-half + (i + 0.5) * segW, 4.2, 0);
    g.add(seg);
  }

  const flagGeo = new THREE.ConeGeometry(0.16, 0.34, 3);
  const yellowMat = mat(PALETTE.yellow);
  const redMat = mat(PALETTE.red);
  for (let i = 0; i < 8; i += 1) {
    const flag = new THREE.Mesh(flagGeo, i % 2 ? yellowMat : redMat);
    flag.position.set(-half + (i + 0.5) * ((half * 2) / 8), 4.75, 0);
    g.add(flag);
  }
  mergeStaticChildren(g, false);
  return g;
}

export class StreetPool {
  constructor(scene, assets = {}) {
    this.scene = scene;
    this.assets = assets;
    this.models = new Map();
    this.group = new THREE.Group();
    this.group.name = 'street';
    scene.add(this.group);
  }

  addModel(name, z, placement, width, height, length) {
    const asset = this.assets[name];
    if (!asset) return false;
    if (!this.models.has(name)) this.models.set(name, { asset, entries: [] });
    this.models.get(name).entries.push({
      z, matrix: placement.multiply(fitAsset(asset, width, height, length)),
    });
    return true;
  }

  update(z) {
    if (Math.abs(z - this.modelZ) < 4) return;
    this.modelZ = z;
    for (const { entries, mesh } of this.models.values()) {
      let count = 0;
      for (const entry of entries) {
        if (entry.z < z - 32 || entry.z > z + 150) continue;
        mesh.setMatrixAt(count, entry.matrix);
        count += 1;
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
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

    // 路面 + 人行道 + 路缘石
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(halfRoad * 2 + 5, total),
      new THREE.MeshLambertMaterial({ color: PALETTE.asphalt }),
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.01, zStart + total / 2);
    road.receiveShadow = true;
    g.add(road);

    const walks = new Batch(new THREE.BoxGeometry(3.2, 0.14, total), mat(PALETTE.sidewalk), 2);
    walks.mesh.receiveShadow = true;
    for (const side of [-1, 1]) {
      walks.add(compose(side * (halfRoad + 1.6), 0.05, zStart + total / 2, 0, 0, 0, 1, 1, 1));
    }
    finish(g, walks);

    const curb = new Batch(new THREE.BoxGeometry(0.3, 0.18, 2), new THREE.MeshLambertMaterial({ color: 0xffffff }), (total / 4 + 1) * 2);
    for (let z = zStart; z < zStart + total; z += 4) {
      for (const side of [-1, 1]) {
        curb.add(compose(side * (halfRoad + 0.15), 0.09, z, 0, 0, 0, 1, 1, 1), Math.floor(z / 4) % 2 === 0 ? PALETTE.curbWhite : PALETTE.curbRed);
      }
    }
    finish(g, curb, true);

    // 车道虚线
    const dash = new Batch(new THREE.BoxGeometry(0.16, 0.02, 2.4), new THREE.MeshLambertMaterial({ color: PALETTE.lane }), ((track.laneCount - 1) * total) / 6 + 8);
    for (let i = 1; i < track.laneCount; i += 1) {
      const x = (i - track.laneCount / 2) * track.laneWidth;
      for (let z = zStart + 3; z < zStart + total; z += 6.5) {
        dash.add(compose(x, 0.025, z, 0, 0, 0, 1, 1, 1));
      }
    }
    finish(g, dash);

    // 斑马线（行人/横穿点位）
    const crossers = track.entities.filter((e) => e.type === 'pedestrian' || e.type === 'crosser');
    if (crossers.length) {
      const zebra = new Batch(new THREE.BoxGeometry(1.0, 0.02, 0.55), new THREE.MeshLambertMaterial({ color: PALETTE.zebra }), crossers.length * 12);
      for (const e of crossers) {
        for (let i = 0; i < 7; i += 1) {
          const x = -halfRoad + 0.9 + i * ((halfRoad * 2 - 1.8) / 6);
          zebra.add(compose(x, 0.03, e.z, 0, 0, 0, 1, 1, 1));
        }
      }
      finish(g, zebra);
    }

    // 建筑立面（双侧实例化，雨棚与窗带严格贴合临街 Z 立面、绝不侵入行车道）
    const perSide = Math.ceil(total / 12) + 2;
    const body = new Batch(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), perSide * 2);
    const awning = new Batch(new THREE.BoxGeometry(1.3, 0.12, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), perSide * 2);
    const winStrip = new Batch(new THREE.BoxGeometry(0.1, 0.55, 1), new THREE.MeshLambertMaterial({ color: PALETTE.glass }), perSide * 6);
    const tank = new Batch(new THREE.CylinderGeometry(0.6, 0.6, 0.8, 8), mat('#4FA8E8'), perSide * 2);
    const palette = [PALETTE.buildingA, PALETTE.buildingB, PALETTE.buildingC, PALETTE.buildingD];
    const shops = ['bldg_shop_a', 'bldg_shop_b', 'bldg_shop_c'];
    const awningColors = ['#E63946', '#2EC4B6', '#F1C40F', '#5E60CE'];
    const facadeX = halfRoad + 3.45;
    for (const side of [-1, 1]) {
      for (let z = zStart + (side === -1 ? 4 : 10); z < zStart + total; z += 13 + rng() * 5) {
        // 避开起点候车站台区域，避免建筑吞没站台
        if (side === 1 && z > -9 && z < 4) continue;
        const depth = 5.5 + rng() * 3.5;
        const width = 7.5 + rng() * 4;
        const height = (zone === 'coast' ? 8.5 : 5.5) + rng() * 6.5;
        const x = side * (facadeX + depth / 2);
        const shop = shops[Math.floor(rng() * shops.length)];
        if (this.addModel(shop, z, compose(x, 0, z, 0, -side * Math.PI / 2, 0, 1, 1, 1), width, height, depth)) continue;
        const color = palette[Math.floor(rng() * palette.length)];
        body.add(compose(x, height / 2, z, 0, 0, 0, depth, height, width), color);
        if (rng() < 0.85) {
          // 雨棚从建筑临街面伸出 1.3m，略向下倾，距路缘仍留 > 2m 安全净空
          awning.add(
            compose(side * (facadeX - 0.62), 3.15, z, 0, 0, side * 0.14, 1, 1, width * 0.66),
            awningColors[Math.floor(rng() * awningColors.length)],
          );
        }
        const floors = Math.min(3, Math.floor((height - 3.6) / 2.2));
        for (let s = 0; s < floors; s += 1) {
          const wy = 4.35 + s * 2.15;
          if (wy + 0.5 < height) {
            winStrip.add(compose(side * (facadeX - 0.04), wy, z, 0, 0, 0, 1, 1, width * 0.7));
          }
        }
        if (rng() < 0.4) {
          tank.add(compose(x + (rng() - 0.5) * depth * 0.35, height + 0.4, z + (rng() - 0.5) * width * 0.3, 0, 0, 0, 1, 1, 1));
        }
      }
    }
    finish(g, body, true);
    finish(g, awning, true);
    finish(g, winStrip);
    finish(g, tank);

    // 椰子树 / 行道树
    const palmZ = [];
    for (let z = zStart + 10; z < zStart + total; z += 16 + rng() * 14) palmZ.push(z);
    const trunks = new Batch(new THREE.CylinderGeometry(0.16, 0.24, 4.4, 6), mat('#9C6644'), palmZ.length * 2);
    const crowns = new Batch(new THREE.ConeGeometry(0.55, 1.5, 5), mat('#2F9E44'), palmZ.length * 10);
    const fronds = new Batch(new THREE.BoxGeometry(0.22, 0.06, 2.2), mat('#43A047'), palmZ.length * 10);
    const shadeTrunk = new Batch(new THREE.CylinderGeometry(0.2, 0.28, 2.2, 6), mat('#7F5539'), palmZ.length * 2);
    const shadeLeaf = new Batch(new THREE.IcosahedronGeometry(1.15, 0), mat('#57CC63'), palmZ.length * 4);
    for (const z of palmZ) {
      for (const sideSign of [-1, 1]) {
        if (rng() < 0.35) continue;
        const x = sideSign * (halfRoad + 2.7 + rng() * 1.4);
        if (rng() < 0.55) {
          const h = 3.8 + rng() * 1.2;
          if (this.addModel('prop_palm_tree', z, compose(x, 0, z, 0, rng() * 6, 0, 1, 1, 1), null, h + 1.2)) continue;
          trunks.add(compose(x, h / 2, z, 0.05 * sideSign, 0, 0.03 * sideSign, 1, h / 4.4, 1));
          for (let i = 0; i < 5; i += 1) {
            const a = (i / 5) * Math.PI * 2;
            fronds.add(compose(x, h + 0.15, z, 0.5, a, 0, 1, 1, 1));
          }
          crowns.add(compose(x, h - 0.1, z, 0, 0, 0, 1.2, 1.2, 1.2));
        } else {
          if (this.addModel('prop_shade_tree', z, compose(x, 0, z, 0, rng() * 6, 0, 1, 1, 1), null, 4.1)) continue;
          shadeTrunk.add(compose(x, 1.1, z, 0, 0, 0, 1, 1, 1));
          shadeLeaf.add(compose(x, 2.9, z, 0, rng() * 6, 0, 1.2, 1.1, 1.2));
          shadeLeaf.add(compose(x + 0.6, 2.4, z + 0.3, 0, rng() * 6, 0, 0.8, 0.8, 0.8));
        }
      }
    }
    finish(g, trunks);
    finish(g, crowns);
    finish(g, fronds);
    finish(g, shadeTrunk);
    finish(g, shadeLeaf);

    // 复古路灯
    const lampCount = Math.ceil(total / 22) * 2;
    const poles = new Batch(new THREE.CylinderGeometry(0.09, 0.12, 4.2, 6), mat('#37474F'), lampCount);
    const lampHeads = new Batch(new THREE.SphereGeometry(0.26, 8, 6), new THREE.MeshLambertMaterial({ color: PALETTE.yellow, emissive: PALETTE.yellow, emissiveIntensity: 0.7 }), lampCount);
    let lampSide = -1;
    for (let z = zStart + 18; z < zStart + total; z += 26) {
      lampSide *= -1;
      const x = lampSide * (halfRoad + 0.9);
      if (this.addModel('prop_lamp_pole', z, compose(x, 0, z, 0, -lampSide * Math.PI / 2, 0, 1, 1, 1), null, 4.45)) continue;
      poles.add(compose(x, 2.1, z, 0, 0, 0, 1, 1, 1));
      lampHeads.add(compose(x, 4.3, z, 0, 0, 0, 1, 1, 1));
    }
    finish(g, poles);
    finish(g, lampHeads);

    // 跨街彩旗（纯装饰，高度 5.4m 不参与碰撞）
    const arches = [];
    for (let z = zStart + 30; z < zStart + total - 20; z += 46 + rng() * 22) arches.push(z);
    const archPoles = new Batch(new THREE.CylinderGeometry(0.09, 0.11, 5.6, 6), mat(PALETTE.wood), arches.length * 2);
    const archBar = new Batch(new THREE.BoxGeometry(1, 0.12, 0.12), mat(PALETTE.dark), arches.length);
    const flags = new Batch(new THREE.ConeGeometry(0.2, 0.42, 3), new THREE.MeshLambertMaterial({ color: 0xffffff }), arches.length * 9);
    const flagColors = ['#E63946', '#F1C40F', '#2ECC71', '#4FA8E8', '#FF7B9C'];
    for (const z of arches) {
      for (const sideSign of [-1, 1]) {
        archPoles.add(compose(sideSign * (halfRoad + 0.4), 2.8, z, 0, 0, 0, 1, 1, 1));
      }
      archBar.add(compose(0, 5.5, z, 0, 0, 0, halfRoad * 2 + 0.8, 1, 1));
      for (let i = 0; i < 9; i += 1) {
        flags.add(compose(-(halfRoad - 0.6) + i * ((halfRoad * 2 - 1.2) / 8), 5.18, z, Math.PI, 0, 0, 1, 1, 1), flagColors[i % flagColors.length]);
      }
    }
    finish(g, archPoles);
    finish(g, archBar);
    finish(g, flags, true);

    // 起点候车站台（面向道路、与排队乘客同侧）/ 终点彩门
    const shelterX = halfRoad + 2.35;
    if (!this.addModel('prop_station_start', -2.2, compose(shelterX, 0, -2.2, 0, -Math.PI / 2, 0, 1, 1, 1), 4.2, 2.7, 2.2)) {
      const shelter = makeShelter();
      shelter.position.set(shelterX, 0, -2.2);
      shelter.rotation.y = -Math.PI / 2;
      g.add(shelter);
    }
    if (!this.addModel('prop_gate_finish', L, compose(0, 0, L, 0, Math.PI, 0, 1, 1, 1), halfRoad * 2 + 3.2, 5.1)) {
      const gate = makeFinishGate(halfRoad);
      gate.position.set(0, 0, L);
      g.add(gate);
    }
    for (const [name, model] of this.models) {
      model.mesh = new THREE.InstancedMesh(model.asset.geometry, model.asset.material, model.entries.length);
      model.mesh.name = name;
      model.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      model.mesh.frustumCulled = false;
      g.add(model.mesh);
    }
    this.update(0);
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
    this.models.clear();
    this.modelZ = Infinity;
  }
}
