// 赛道实体表现层：车流 / 神牛 / 水果摊 / 纸箱 / 限高杆与晾衣绳 / 坡道 / 减速带 / 钞票与道具。
// 所有重复实体使用 InstancedMesh，每帧按可视窗口打包矩阵。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE, mat, createRampGeometry } from './asset_loader.js';
import { fitAsset } from './model_assets.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _c = new THREE.Color();

function compose(x, y, z, rx, ry, rz, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  return _m.compose(_p, _q, _s).clone();
}

function inst(geo, material, count) {
  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, count));
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

class Pack {
  constructor(mesh, fit = null) {
    this.mesh = mesh;
    this.i = 0;
    this.fit = fit;
  }
  add(matrix, color) {
    if (this.i >= this.mesh.instanceMatrix.count) return;
    this.mesh.setMatrixAt(this.i, this.fit ? matrix.multiply(this.fit) : matrix);
    if (color !== undefined) {
      _c.set(color);
      this.mesh.setColorAt(this.i, _c);
    }
    this.i += 1;
  }
  end() {
    this.mesh.count = this.i;
    this.mesh.visible = this.i > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.i = 0;
  }
}

/** 合并杆/绳/旗等静态件为单 Mesh（晾晒布保留独立摆动） */
function mergeStaticInGroup(group) {
  const meshes = group.children.filter((c) => {
    if (!c.isMesh || c.userData.phase !== undefined) return false;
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
  for (const g of geos) g.dispose();
  const mesh = new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  for (const m of meshes) {
    group.remove(m);
    m.geometry.dispose();
  }
  group.add(mesh);
}

const SEDAN_COLORS = ['#5AA9A3', '#4C6FBF', '#C75B5B', '#D9A441', '#8E7CC3'];
const BUS_COLORS = ['#F3E5C3', '#3D6FE0', '#5AA05A', '#E0B03D'];

export class TrackView {
  constructor(scene, assets = {}) {
    this.scene = scene;
    this.assets = assets;
    this.group = new THREE.Group();
    this.group.name = 'track_entities';
    scene.add(this.group);
    this.packs = {};
    this.bars = [];
    this.track = null;
  }

  build(track) {
    this.dispose();
    this.track = track;
    const g = this.group;
    const by = (type) => track.entities.filter((e) => e.type === type);
    const traffic = track.entities.filter((e) => ['car_slow', 'car_lane_change', 'crosser'].includes(e.type));
    const buses = by('bus');
    const cows = by('cow');
    const stalls = by('fruit_stall');
    const cardboard = by('cardboard');
    const ramps = by('ramp');
    const bumps = by('speed_bump');
    const coins = by('coin');
    const bills = by('bill');
    const turbos = by('turbo_can');
    const clocks = by('time_bonus');

    const P = {};
    const reg = (key, geometry, material, count) => {
      const mesh = inst(geometry, material, count);
      g.add(mesh);
      P[key] = new Pack(mesh);
    };
    const model = (name, count, width, height, length, centerY = false) => {
      const asset = this.assets[name];
      if (!asset || !count) return false;
      const mesh = inst(asset.geometry, asset.material, count);
      mesh.name = name;
      g.add(mesh);
      P[name] = new Pack(mesh, fitAsset(asset, width, height, length, centerY));
      return true;
    };

    // ---- 小轿车 / 变道车 / 横穿车 ----
    if (traffic.length) {
      const n = traffic.length;
      if (!model('traffic_sedan', n, 1.9, 1.5, 4.2)) {
        reg('sedanBody', new THREE.BoxGeometry(1.9, 0.55, 4.2), new THREE.MeshLambertMaterial({ color: 0xffffff }), n);
        reg('sedanCabin', new THREE.BoxGeometry(1.66, 0.5, 1.9), mat('#8FB8CC'), n);
        reg('sedanWheel', new THREE.CylinderGeometry(0.32, 0.32, 0.16, 10), mat(PALETTE.dark), n * 4);
      }
      reg('sedanSignal', new THREE.BoxGeometry(1.5, 0.16, 0.1), new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    }

    // ---- 大巴 ----
    if (buses.length && !model('traffic_bus', buses.length, buses[0].w, buses[0].h, buses[0].l)) {
      const n = buses.length;
      reg('busBody', new THREE.BoxGeometry(2.5, 2.3, 9.5), new THREE.MeshLambertMaterial({ color: 0xffffff }), n);
      reg('busWindows', new THREE.BoxGeometry(2.54, 0.55, 7.6), mat('#7FB4CF'), n);
      reg('busWheel', new THREE.CylinderGeometry(0.42, 0.42, 0.2, 10), mat(PALETTE.dark), n * 4);
    }

    // ---- 神牛 ----
    if (cows.length && !model('npc_sacred_cow', cows.length, cows[0].w, cows[0].h, cows[0].l)) {
      const n = cows.length;
      reg('cowBody', new THREE.BoxGeometry(1.35, 0.8, 2.1), mat('#F3EFE2'), n);
      reg('cowHead', new THREE.BoxGeometry(0.5, 0.5, 0.62), mat('#F3EFE2'), n);
      reg('cowLeg', new THREE.BoxGeometry(0.2, 0.55, 0.2), mat('#E8E2D2'), n * 4);
      reg('cowHorn', new THREE.ConeGeometry(0.07, 0.3, 5), mat('#D9C79A'), n * 2);
      reg('cowGarland', new THREE.TorusGeometry(0.44, 0.09, 5, 10), mat('#F28C28'), n);
    }

    // ---- 水果摊 ----
    if (stalls.length && !model('prop_fruit_stall', stalls.length, stalls[0].w, 2.0, stalls[0].l)) {
      const n = stalls.length;
      reg('stallTable', new THREE.BoxGeometry(1.5, 0.75, 0.9), mat(PALETTE.wood), n);
      reg('stallCanopy', new THREE.ConeGeometry(1.25, 0.55, 8, 1, true), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), n);
      reg('stallPole', new THREE.CylinderGeometry(0.04, 0.04, 1.9, 6), mat(PALETTE.dark), n);
      reg('fruitMelon', new THREE.SphereGeometry(0.24, 8, 6), mat('#2F9E44'), n * 2);
      reg('fruitBanana', new THREE.BoxGeometry(0.34, 0.12, 0.2), mat('#F1C40F'), n);
      reg('fruitMango', new THREE.SphereGeometry(0.16, 7, 5), mat('#F4A261'), n * 2);
    }

    // ---- 纸箱 ----
    if (cardboard.length && !model('prop_cardboard_stack', cardboard.length, 1.15, 1.3, 1.15)) {
      reg('cardboard', new THREE.BoxGeometry(0.85, 0.6, 0.85), mat('#C8A06A'), cardboard.length * 2);
    }

    // ---- 坡道 / 减速带 ----
    if (ramps.length) {
      reg('ramp', createRampGeometry(2.8, 0.9, 4), mat('#F1A23C'), ramps.length);
    }
    if (bumps.length) {
      reg('bump', new THREE.BoxGeometry(1, 0.16, 1.2), mat('#F1C40F'), bumps.length);
    }

    // ---- 吃分与道具 ----
    if (coins.length) {
      reg('coin', new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12), new THREE.MeshLambertMaterial({ color: PALETTE.gold, emissive: '#8a6a10', emissiveIntensity: 0.35 }), coins.length);
    }
    if (bills.length && !model('item_fare_bill', bills.length, 0.72, 0.22, 0.45, true)) {
      reg('bill', new THREE.BoxGeometry(0.55, 0.08, 0.32), new THREE.MeshLambertMaterial({ color: '#2ECC71', emissive: '#145c33', emissiveIntensity: 0.25 }), bills.length);
      reg('billBand', new THREE.BoxGeometry(0.58, 0.1, 0.09), mat(PALETTE.gold), bills.length);
    }
    if (turbos.length && !model('item_turbo_can', turbos.length, 0.46, 0.7, 0.38, true)) {
      reg('turbo', new THREE.CylinderGeometry(0.22, 0.22, 0.62, 10), new THREE.MeshLambertMaterial({ color: PALETTE.turbo, emissive: '#0b6a72', emissiveIntensity: 0.4 }), turbos.length);
      reg('turboCap', new THREE.CylinderGeometry(0.14, 0.18, 0.16, 8), mat('#F28C28'), turbos.length);
    }
    if (clocks.length && !model('item_time_bonus', clocks.length, 0.92, 0.82, 0.18, true)) {
      const n = clocks.length;
      reg('clockRing', new THREE.TorusGeometry(0.26, 0.09, 6, 12), new THREE.MeshLambertMaterial({ color: PALETTE.gold, side: THREE.DoubleSide }), n);
      reg('clockFace', new THREE.CylinderGeometry(0.2, 0.2, 0.05, 12), new THREE.MeshLambertMaterial({ color: '#FFFFFF' }), n);
      reg('clockWing', new THREE.BoxGeometry(0.34, 0.1, 0.03), mat('#FFFFFF'), n * 2);
    }

    this.packs = P;

    // ---- 限高杆 / 晾衣绳（数量少，直接用 Group） ----
    for (const e of track.entities) {
      if (e.type !== 'height_bar' && e.type !== 'clothesline') continue;
      const group = new THREE.Group();
      group.position.set(0, 0, e.z);
      const clearance = e.clearance ?? 2.3;
      const half = track.roadHalfWidth - 0.2;
      const wood = e.type === 'clothesline';
      const clothesline = wood ? this.assets.prop_clothesline : null;
      if (clothesline && clothesline.barBottom > 0) {
        const size = clothesline.bounds.getSize(new THREE.Vector3());
        const fit = fitAsset(clothesline, track.roadHalfWidth * 2 + 1.0, clearance * size.y / clothesline.barBottom, 0.6);
        const mesh = new THREE.Mesh(clothesline.geometry, clothesline.material);
        mesh.name = 'prop_clothesline';
        mesh.matrix.copy(fit);
        mesh.matrixAutoUpdate = false;
        group.add(mesh);
        this.group.add(group);
        this.bars.push({ group, cloths: [], z: e.z, type: e.type });
        continue;
      }
      const poleMat = mat(wood ? PALETTE.wood : '#5C677D');
      const cloths = [];
      for (const sx of [-half, half]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, clearance + 0.65, 6), poleMat);
        pole.position.set(sx, (clearance + 0.65) / 2, 0);
        group.add(pole);
      }
      if (wood) {
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, half * 2, 5), mat('#B08968'));
        rope.rotation.z = Math.PI / 2;
        rope.position.set(0, clearance + 0.35, 0);
        group.add(rope);
        const clothColors = ['#E76F51', '#2A9D8F', '#E9C46A', '#F4A261', '#6D9DC5', '#B5838D'];
        for (let i = 0; i < 6; i += 1) {
          const x = -half + 0.6 + i * ((half * 2 - 1.2) / 5);
          const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 0.06), mat(clothColors[i % clothColors.length]));
          cloth.position.set(x, clearance + 0.05, 0);
          cloth.userData.phase = i * 0.9;
          group.add(cloth);
          cloths.push(cloth);
        }
        for (let i = 0; i < 5; i += 1) {
          const bunting = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.26, 3), mat(i % 2 ? PALETTE.yellow : PALETTE.red));
          bunting.position.set(-half + 0.8 + i * ((half * 2 - 1.6) / 4), clearance + 0.62, 0.02);
          bunting.rotation.x = Math.PI;
          group.add(bunting);
        }
      } else {
        for (let i = 0; i < 7; i += 1) {
          const seg = new THREE.Mesh(
            new THREE.BoxGeometry((half * 2) / 7, 0.18, 0.18),
            mat(i % 2 ? PALETTE.curbWhite : PALETTE.curbRed),
          );
          seg.position.set(-half + (i + 0.5) * ((half * 2) / 7), clearance + 0.32, 0);
          group.add(seg);
        }
        const sign = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 0.1), mat(PALETTE.yellow, { emissive: PALETTE.yellow, emissiveIntensity: 0.25 }));
        sign.position.set(0, clearance + 0.85, 0);
        group.add(sign);
      }
      mergeStaticInGroup(group);
      this.group.add(group);
      this.bars.push({ group, cloths, z: e.z, type: e.type });
    }
  }

  update(track, vehicleZ, time, dt) {
    if (!track) return;
    const P = this.packs;
    const start = vehicleZ - 45;
    const end = vehicleZ + 170;
    const visible = (e) => e.active !== false && e.z > start && e.z < end;

    for (const e of track.entities) {
      if (!visible(e)) continue;
      const yawCross = e.type === 'crosser' ? (e.crossDir > 0 ? Math.PI / 2 : -Math.PI / 2) : 0;
      switch (e.type) {
        case 'car_slow':
        case 'car_lane_change':
        case 'crosser': {
          if (!P.sedanSignal) break;
          const yaw = yawCross;
          let sigColor = '#7A2020';
          if (e.type === 'car_lane_change' && (e.state === 'warn' || e.state === 'changing')) {
            sigColor = Math.floor(time * 7) % 2 === 0 ? '#FFC94A' : '#7A5A10';
          }
          if (e.type !== 'crosser') P.sedanSignal.add(compose(e.x, 0.82, e.z - e.l / 2 - 0.04), sigColor);
          if (P.traffic_sedan) {
            P.traffic_sedan.add(compose(e.x, 0, e.z, 0, yaw, 0));
            break;
          }
          const color = SEDAN_COLORS[e.id % SEDAN_COLORS.length];
          P.sedanBody.add(compose(e.x, 0.68, e.z, 0, yaw, 0), color);
          P.sedanCabin.add(compose(e.x, 1.18, e.z, 0, yaw, 0));
          const wheelX = 0.82;
          const wheelZ = 1.3;
          for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
              const ox = sx * wheelX;
              const oz = sz * wheelZ;
              const rx = ox * Math.cos(yaw) + oz * Math.sin(yaw);
              const rz = -ox * Math.sin(yaw) + oz * Math.cos(yaw);
              P.sedanWheel.add(compose(e.x + rx, 0.32, e.z + rz, 0, yaw, Math.PI / 2));
            }
          }
          break;
        }
        case 'bus': {
          if (P.traffic_bus) {
            P.traffic_bus.add(compose(e.x, 0, e.z));
            break;
          }
          if (!P.busBody) break;
          const color = BUS_COLORS[e.id % BUS_COLORS.length];
          P.busBody.add(compose(e.x, 1.38, e.z, 0, 0, 0), color);
          P.busWindows.add(compose(e.x, 1.95, e.z, 0, 0, 0));
          for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
              P.busWheel.add(compose(e.x + sx * 1.05, 0.42, e.z + sz * 3.1, 0, 0, Math.PI / 2));
            }
          }
          break;
        }
        case 'cow': {
          const sway = Math.sin(time * 1.4 + (e.sway ?? 0)) * 0.05;
          if (P.npc_sacred_cow) {
            P.npc_sacred_cow.add(compose(e.x, 0.025, e.z, 0, 0, sway * 0.35));
            break;
          }
          if (!P.cowBody) break;
          P.cowBody.add(compose(e.x, 1.05, e.z, 0, 0, sway));
          P.cowHead.add(compose(e.x, 1.42, e.z + 1.15, 0.12, 0, sway * 1.4));
          for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
              P.cowLeg.add(compose(e.x + sx * 0.45, 0.32, e.z + sz * 0.7, 0, 0, 0));
            }
          }
          for (const sx of [-1, 1]) {
            P.cowHorn.add(compose(e.x + sx * 0.22, 1.78, e.z + 1.25, 0.3, 0, sx * -0.5));
          }
          P.cowGarland.add(compose(e.x, 1.3, e.z + 1.02, Math.PI / 2, 0, 0));
          break;
        }
        case 'fruit_stall': {
          const sx = e.side ?? (e.x < 0 ? -1 : 1);
          if (P.prop_fruit_stall) {
            P.prop_fruit_stall.add(compose(e.x, 0, e.z, 0, -sx * Math.PI / 2, 0));
            break;
          }
          if (!P.stallTable) break;
          P.stallTable.add(compose(e.x, 0.42, e.z, 0, sx * 0.08, 0));
          P.stallCanopy.add(compose(e.x, 1.55, e.z, 0, 0, 0), e.id % 2 ? '#E63946' : '#F1C40F');
          P.stallPole.add(compose(e.x, 0.95, e.z, 0, 0, 0));
          P.fruitMelon.add(compose(e.x - 0.3, 0.95, e.z + 0.18));
          P.fruitMelon.add(compose(e.x + 0.28, 0.95, e.z + 0.2));
          P.fruitBanana.add(compose(e.x + 0.05, 0.95, e.z - 0.16));
          P.fruitMango.add(compose(e.x - 0.25, 0.93, e.z - 0.2));
          P.fruitMango.add(compose(e.x + 0.32, 0.93, e.z - 0.02));
          break;
        }
        case 'cardboard': {
          if (P.prop_cardboard_stack) {
            P.prop_cardboard_stack.add(compose(e.x, 0, e.z, 0, 0.15, 0));
            break;
          }
          if (!P.cardboard) break;
          P.cardboard.add(compose(e.x, 0.3, e.z, 0, 0.2, 0));
          P.cardboard.add(compose(e.x + 0.12, 0.9, e.z - 0.08, 0, -0.25, 0));
          break;
        }
        case 'ramp': {
          if (!P.ramp) break;
          P.ramp.add(compose(e.x, 0, e.z, 0, 0, 0));
          break;
        }
        case 'speed_bump': {
          if (!P.bump) break;
          P.bump.add(compose(0, 0.08, e.z, 0, 0, 0, e.w, 1, 1));
          break;
        }
        case 'coin': {
          if (!P.coin) break;
          const bob = Math.sin(time * 3 + e.id) * 0.08;
          P.coin.add(compose(e.x, e.y + bob, e.z, Math.PI / 2, time * 3 + e.id, 0));
          break;
        }
        case 'bill': {
          const bob = Math.sin(time * 2.6 + e.id) * 0.07;
          if (P.item_fare_bill) {
            P.item_fare_bill.add(compose(e.x, e.y + bob, e.z, -0.28, 0, 0.2));
            break;
          }
          if (!P.bill) break;
          P.bill.add(compose(e.x, e.y + bob, e.z, 0, 0, 0.3));
          P.billBand.add(compose(e.x, e.y + bob, e.z, 0, 0, 0.3));
          break;
        }
        case 'turbo_can': {
          const bob = Math.sin(time * 2.4 + e.id) * 0.08;
          if (P.item_turbo_can) {
            P.item_turbo_can.add(compose(e.x, e.y + bob, e.z, 0.12, time * 1.5));
            break;
          }
          if (!P.turbo) break;
          P.turbo.add(compose(e.x, e.y + bob, e.z, 0.12, time * 1.5, 0));
          P.turboCap.add(compose(e.x, e.y + 0.36 + bob, e.z, 0.12, time * 1.5, 0));
          break;
        }
        case 'time_bonus': {
          const bob = Math.sin(time * 2 + e.id) * 0.1;
          const spin = Math.sin(time * 2.4 + e.id) * 0.5;
          if (P.item_time_bonus) {
            P.item_time_bonus.add(compose(e.x, e.y + bob, e.z, 0, spin));
            break;
          }
          if (!P.clockRing) break;
          P.clockRing.add(compose(e.x, e.y + bob, e.z, 0, spin, 0));
          P.clockFace.add(compose(e.x, e.y + bob, e.z, Math.PI / 2, spin, 0));
          P.clockWing.add(compose(e.x - 0.4, e.y + bob + 0.05, e.z, 0, 0, 0.35 + Math.sin(time * 9 + e.id) * 0.4));
          P.clockWing.add(compose(e.x + 0.4, e.y + bob + 0.05, e.z, 0, 0, -0.35 - Math.sin(time * 9 + e.id) * 0.4));
          break;
        }
        default:
          break;
      }
    }

    for (const key of Object.keys(P)) P[key].end();

    for (const bar of this.bars) {
      if (bar.z < start || bar.z > end) {
        bar.group.visible = false;
        continue;
      }
      bar.group.visible = true;
      for (const cloth of bar.cloths) {
        cloth.rotation.z = Math.sin(time * 2.1 + cloth.userData.phase) * 0.12;
      }
    }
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
    this.packs = {};
    this.bars = [];
    this.track = null;
  }
}
