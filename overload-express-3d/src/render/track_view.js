// 赛道实体表现层：纯基础图形潮玩预制件（车流/神牛/水果摊/纸箱/限高杆与晾衣绳/坡道/减速带/钞票与 7 类道具）。
// 全部重复实体经顶点色合批后用 InstancedMesh 渲染，0 外部 GLB 资源，每帧按可视窗口打包矩阵。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE, mat, vertexColorMat, createRampGeometry, trackPrefabGeometries } from './asset_loader.js';
import { updateCameraFrustum } from './scene.js';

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
  constructor(mesh) {
    this.mesh = mesh;
    this.i = 0;
  }
  add(matrix, color) {
    if (this.i >= this.mesh.instanceMatrix.count) return;
    this.mesh.setMatrixAt(this.i, matrix);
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
  for (const m of meshes) {
    group.remove(m);
    m.geometry.dispose();
  }
  group.add(mesh);
}

const SEDAN_COLORS = ['#5AA9A3', '#4C6FBF', '#C75B5B', '#D9A441', '#8E7CC3'];
const BUS_COLORS = ['#F3E5C3', '#3D6FE0', '#5AA05A', '#E0B03D'];

export class TrackView {
  constructor(scene, camera = null) {
    this.scene = scene;
    this.camera = camera;
    this.frustum = new THREE.Frustum();
    this.entityBounds = new THREE.Sphere();
    this.group = new THREE.Group();
    this.group.name = 'track_entities';
    scene.add(this.group);
    this.prefabs = trackPrefabGeometries();
    for (const geo of Object.values(this.prefabs)) {
      if (geo) geo.userData.assetShared = true;
    }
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
    const boostPads = by('boost_pad');
    const bungees = by('bungee_strap');
    const balloons = by('balloon_pack');
    const horns = by('super_horn');
    const magnets = by('fare_magnet');
    const slicks = by('banana_slick');
    const vips = by('vip_hitchhiker');

    const vcMat = vertexColorMat();
    const P = {};
    const reg = (key, geometry, material, count, name = '') => {
      const mesh = inst(geometry, material, count);
      if (name) mesh.name = name;
      g.add(mesh);
      P[key] = new Pack(mesh);
    };
    const lines = by('clothesline');
    if (lines.length) {
      reg('laundry', new THREE.BoxGeometry(0.44, 0.56, 0.06),
        new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), lines.length * 6);
    }

    // ---- 小轿车 / 变道车 / 横穿车（2 批：多色车身 + 合并细节件 + 转向尾灯） ----
    if (traffic.length) {
      const n = traffic.length;
      reg('sedanBody', new THREE.BoxGeometry(1.9, 0.56, 4.12), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), n);
      reg('sedanDetail', this.prefabs.sedanDetail, vcMat, n);
      reg('sedanSignal', new THREE.BoxGeometry(1.5, 0.16, 0.1), new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    }

    // ---- 大巴（2 批：多色车身 + 合并车窗/空调/四轮） ----
    if (buses.length) {
      const n = buses.length;
      reg('busBody', new THREE.BoxGeometry(2.5, 2.18, 9.4), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), n);
      reg('busDetail', this.prefabs.busDetail, vcMat, n);
    }

    // ---- 神牛（1 批合批软萌潮玩神牛） ----
    if (cows.length) {
      reg('sacredCow', this.prefabs.sacredCow, vcMat, cows.length, 'procedural_sacred_cow');
    }

    // ---- 水果摊（2 批：合批木桌与水果堆 + 多色伞棚） ----
    if (stalls.length) {
      const n = stalls.length;
      reg('stallBase', this.prefabs.fruitStallBase, vcMat, n);
      reg('stallCanopy', new THREE.ConeGeometry(1.25, 0.56, 8, 1, true), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, flatShading: true }), n);
    }

    // ---- 纸箱堆（1 批错位双层纸箱） ----
    if (cardboard.length) {
      reg('cardboard', this.prefabs.cardboardStack, vcMat, cardboard.length);
    }

    // ---- 坡道 / 减速带 ----
    if (ramps.length) {
      reg('ramp', createRampGeometry(2.8, 0.9, 4), mat('#F1A23C'), ramps.length);
    }
    if (bumps.length) {
      reg('bump', new THREE.BoxGeometry(1, 0.16, 1.2), mat('#F1C40F'), bumps.length);
    }

    // ---- 吃分与 7 类路上道具 ----
    if (coins.length) {
      reg('coin', new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12), new THREE.MeshLambertMaterial({ color: PALETTE.gold, emissive: '#8a6a10', emissiveIntensity: 0.35 }), coins.length);
    }
    if (bills.length) {
      reg('bill', this.prefabs.bill, vertexColorMat({ emissive: '#145c33', emissiveIntensity: 0.22 }), bills.length);
    }
    if (turbos.length) {
      reg('turbo', this.prefabs.turboCan, vertexColorMat({ emissive: '#0b6a72', emissiveIntensity: 0.28 }), turbos.length);
    }
    if (clocks.length) {
      reg('clock', this.prefabs.timeClock, vertexColorMat({ emissive: '#6e5208', emissiveIntensity: 0.2 }), clocks.length);
    }
    if (boostPads.length) {
      const n = boostPads.length;
      reg('boostBase', new THREE.BoxGeometry(2.2, 0.04, 4.6), new THREE.MeshLambertMaterial({ color: '#0b6a55', emissive: '#0a4a3a', emissiveIntensity: 0.45 }), n);
      reg('boostArrow', new THREE.ConeGeometry(0.55, 0.95, 3), new THREE.MeshBasicMaterial({ color: '#45f7b8' }), n * 3);
    }
    if (bungees.length) {
      const n = bungees.length;
      reg('bungeeCoil', new THREE.TorusGeometry(0.34, 0.11, 7, 14), new THREE.MeshLambertMaterial({ color: '#FF6B1A', emissive: '#8f3000', emissiveIntensity: 0.45 }), n);
      reg('bungeeHook', new THREE.BoxGeometry(0.14, 0.42, 0.14), mat('#FFD23F'), n);
    }
    if (balloons.length) {
      const n = balloons.length;
      reg('balloonOrb', new THREE.SphereGeometry(0.24, 9, 7), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: '#222222', emissiveIntensity: 0.22 }), n * 3);
      reg('balloonString', new THREE.CylinderGeometry(0.015, 0.015, 0.65, 5), mat('#FFF7E6'), n);
    }
    if (horns.length) {
      const n = horns.length;
      reg('hornBell', new THREE.ConeGeometry(0.34, 0.72, 10), new THREE.MeshLambertMaterial({ color: '#FFC94A', emissive: '#946200', emissiveIntensity: 0.45 }), n);
      reg('hornRing', new THREE.TorusGeometry(0.36, 0.06, 6, 12), new THREE.MeshBasicMaterial({ color: '#FFF0A8' }), n);
    }
    if (magnets.length) {
      const n = magnets.length;
      reg('magnetArc', new THREE.TorusGeometry(0.32, 0.1, 6, 12, Math.PI), new THREE.MeshLambertMaterial({ color: '#E63946', emissive: '#781020', emissiveIntensity: 0.45 }), n);
      reg('magnetTip', new THREE.BoxGeometry(0.16, 0.22, 0.16), new THREE.MeshLambertMaterial({ color: '#D8E4FF', emissive: '#3860aa', emissiveIntensity: 0.35 }), n * 2);
    }
    if (slicks.length) {
      const n = slicks.length;
      reg('slickPool', new THREE.CylinderGeometry(0.95, 1.0, 0.03, 12), new THREE.MeshLambertMaterial({ color: '#2b2d42', emissive: '#1d3557', emissiveIntensity: 0.25 }), n);
      reg('bananaPeel', new THREE.ConeGeometry(0.22, 0.34, 5), mat('#FFE135'), n * 2);
    }
    if (vips.length) {
      const n = vips.length;
      reg('vipRing', new THREE.TorusGeometry(0.55, 0.06, 6, 14), new THREE.MeshBasicMaterial({ color: '#FFD23F' }), n);
      reg('vipSign', new THREE.BoxGeometry(0.46, 0.3, 0.06), new THREE.MeshLambertMaterial({ color: '#FFD23F', emissive: '#8f6500', emissiveIntensity: 0.4 }), n);
    }

    this.packs = P;

    // ---- 限高杆 / 晾衣绳（基础图形组合并合批静态件，保留晾晒衣动态摆动） ----
    for (const e of track.entities) {
      if (e.type !== 'height_bar' && e.type !== 'clothesline') continue;
      const group = new THREE.Group();
      group.position.set(0, 0, e.z);
      const clearance = e.clearance ?? 2.25;
      const half = track.roadHalfWidth - 0.2;
      const wood = e.type === 'clothesline';
      const poleMat = mat(wood ? PALETTE.wood : '#5C677D');
      const cloths = [];
      for (const sx of [-half, half]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, clearance + 0.72, 6), poleMat);
        pole.position.set(sx, (clearance + 0.72) / 2, 0);
        group.add(pole);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 7, 5), mat(PALETTE.yellow));
        cap.position.set(sx, clearance + 0.72, 0);
        group.add(cap);
      }
      if (wood) {
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, half * 2, 5), mat('#B08968'));
        rope.rotation.z = Math.PI / 2;
        rope.position.set(0, clearance + 0.35, 0);
        group.add(rope);
        const clothColors = ['#E76F51', '#2A9D8F', '#E9C46A', '#F4A261', '#6D9DC5', '#B5838D'];
        for (let i = 0; i < 6; i += 1) {
          const x = -half + 0.6 + i * ((half * 2 - 1.2) / 5);
          cloths.push({ x, y: clearance + 0.05, phase: i * 0.9, color: clothColors[i] });
        }
        for (let i = 0; i < 5; i += 1) {
          const bunting = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 3), mat(i % 2 ? PALETTE.yellow : PALETTE.red));
          bunting.position.set(-half + 0.8 + i * ((half * 2 - 1.6) / 4), clearance + 0.62, 0.02);
          bunting.rotation.x = Math.PI;
          group.add(bunting);
        }
      } else {
        for (let i = 0; i < 7; i += 1) {
          const seg = new THREE.Mesh(
            new THREE.BoxGeometry((half * 2) / 7, 0.2, 0.2),
            mat(i % 2 ? PALETTE.curbWhite : PALETTE.curbRed),
          );
          seg.position.set(-half + (i + 0.5) * ((half * 2) / 7), clearance + 0.32, 0);
          group.add(seg);
        }
        const sign = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.52, 0.12), mat(PALETTE.yellow, { emissive: PALETTE.yellow, emissiveIntensity: 0.25 }));
        sign.position.set(0, clearance + 0.85, 0);
        group.add(sign);
      }
      mergeStaticInGroup(group);
      this.group.add(group);
      this.bars.push({ group, cloths, z: e.z, type: e.type });
    }
  }

  update(track, vehicleZ, time) {
    if (!track) return;
    if (this.camera) updateCameraFrustum(this.camera, this.frustum);
    const P = this.packs;
    const start = vehicleZ - 45;
    const end = vehicleZ + 170;
    const visible = (e) => e.active !== false && e.z > start && e.z < end;

    for (const e of track.entities) {
      if (!visible(e)) continue;
      if (this.camera) {
        this.entityBounds.center.set(e.x ?? 0, e.y ?? 1, e.z);
        // 7m 覆盖含保险杠的大巴及整辆侧跳的牛；横跨道路的减速带随宽度扩大。
        this.entityBounds.radius = Math.max(7, (e.w ?? 0) * 0.65, (e.l ?? 0) * 0.65);
        if (!this.frustum.intersectsSphere(this.entityBounds)) continue;
      }
      const yawCross = e.type === 'crosser' ? (e.crossDir > 0 ? Math.PI / 2 : -Math.PI / 2) : 0;
      switch (e.type) {
        case 'car_slow':
        case 'car_lane_change':
        case 'crosser': {
          if (!P.sedanBody) break;
          const yaw = yawCross;
          let sigColor = '#7A2020';
          if (e.type === 'car_lane_change' && (e.state === 'warn' || e.state === 'changing')) {
            sigColor = Math.floor(time * 7) % 2 === 0 ? '#FFC94A' : '#7A5A10';
          }
          if (e.type !== 'crosser') P.sedanSignal.add(compose(e.x, 0.82, e.z - e.l / 2 - 0.04), sigColor);
          const color = SEDAN_COLORS[e.id % SEDAN_COLORS.length];
          P.sedanBody.add(compose(e.x, 0.68, e.z, 0, yaw, 0), color);
          P.sedanDetail.add(compose(e.x, 0, e.z, 0, yaw, 0));
          break;
        }
        case 'bus': {
          if (!P.busBody) break;
          const color = BUS_COLORS[e.id % BUS_COLORS.length];
          P.busBody.add(compose(e.x, 1.42, e.z, 0, 0, 0), color);
          P.busDetail.add(compose(e.x, 0, e.z, 0, 0, 0));
          break;
        }
        case 'cow': {
          if (!P.sacredCow) break;
          const hop = e.hornHop ?? 0;
          const dir = e.hornHopDir ?? 0;
          const sway = Math.sin(time * 1.4 + (e.sway ?? 0)) * 0.05;
          P.sacredCow.add(compose(e.x, 0.02 + hop * 0.52, e.z,
            -hop * 0.11, dir * hop * 0.28, sway * (1 - hop) - dir * hop * 0.13));
          break;
        }
        case 'fruit_stall': {
          if (!P.stallBase) break;
          const sx = e.side ?? (e.x < 0 ? -1 : 1);
          P.stallBase.add(compose(e.x, 0, e.z, 0, sx * 0.08, 0));
          P.stallCanopy.add(compose(e.x, 1.62, e.z, 0, 0, 0), e.id % 2 ? '#E63946' : '#F1C40F');
          break;
        }
        case 'cardboard': {
          if (!P.cardboard) break;
          P.cardboard.add(compose(e.x, 0, e.z, 0, (e.id % 5) * 0.2, 0));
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
          if (!P.bill) break;
          const bob = Math.sin(time * 2.6 + e.id) * 0.07;
          P.bill.add(compose(e.x, e.y + bob, e.z, -0.22, time * 1.6 + e.id, 0.25));
          break;
        }
        case 'turbo_can': {
          if (!P.turbo) break;
          const bob = Math.sin(time * 2.4 + e.id) * 0.08;
          P.turbo.add(compose(e.x, e.y + bob, e.z, 0.14, time * 1.8, 0));
          break;
        }
        case 'time_bonus': {
          if (!P.clock) break;
          const bob = Math.sin(time * 2 + e.id) * 0.1;
          const spin = Math.sin(time * 2.4 + e.id) * 0.55;
          P.clock.add(compose(e.x, e.y + bob, e.z, 0, spin, 0));
          break;
        }
        case 'boost_pad': {
          if (!P.boostBase) break;
          P.boostBase.add(compose(e.x, 0.025, e.z, 0, 0, 0));
          const phase = (time * 3.5 + e.id) % 1;
          for (let i = 0; i < 3; i += 1) {
            const oz = -1.35 + i * 1.35 + (phase - 0.5) * 0.35;
            P.boostArrow.add(compose(e.x, 0.07, e.z + oz, Math.PI / 2, 0, 0, 1, 1, 0.25));
          }
          break;
        }
        case 'bungee_strap': {
          if (!P.bungeeCoil) break;
          const bob = Math.sin(time * 3 + e.id) * 0.09;
          const spin = time * 2.2 + e.id;
          P.bungeeCoil.add(compose(e.x, e.y + bob, e.z, 0.35, spin, 0));
          P.bungeeHook.add(compose(e.x, e.y + bob + 0.34, e.z, 0, spin, 0));
          break;
        }
        case 'balloon_pack': {
          if (!P.balloonOrb) break;
          const bob = Math.sin(time * 2.6 + e.id) * 0.14;
          const colors = ['#FF595E', '#FFCA3A', '#8AC926', '#1982C4', '#FF70A6'];
          P.balloonOrb.add(compose(e.x, e.y + bob + 0.22, e.z, 0, 0, 0), colors[e.id % colors.length]);
          P.balloonOrb.add(compose(e.x - 0.22, e.y + bob, e.z + 0.08, 0, 0, 0), colors[(e.id + 1) % colors.length]);
          P.balloonOrb.add(compose(e.x + 0.22, e.y + bob + 0.04, e.z - 0.08, 0, 0, 0), colors[(e.id + 2) % colors.length]);
          P.balloonString.add(compose(e.x, e.y + bob - 0.34, e.z, 0, 0, 0));
          break;
        }
        case 'super_horn': {
          if (!P.hornBell) break;
          const bob = Math.sin(time * 3.2 + e.id) * 0.09;
          const spin = time * 2 + e.id;
          P.hornBell.add(compose(e.x, e.y + bob, e.z, 0, spin, Math.PI / 2));
          const pulse = 1 + Math.sin(time * 6 + e.id) * 0.14;
          P.hornRing.add(compose(e.x, e.y + bob, e.z, 0, spin + Math.PI / 2, 0, pulse, pulse, pulse));
          break;
        }
        case 'fare_magnet': {
          if (!P.magnetArc) break;
          const bob = Math.sin(time * 2.8 + e.id) * 0.09;
          const spin = time * 2.4 + e.id;
          P.magnetArc.add(compose(e.x, e.y + bob + 0.06, e.z, 0, spin, 0));
          const c = Math.cos(spin);
          const sn = Math.sin(spin);
          P.magnetTip.add(compose(e.x - 0.32 * c, e.y + bob - 0.06, e.z + 0.32 * sn, 0, spin, 0));
          P.magnetTip.add(compose(e.x + 0.32 * c, e.y + bob - 0.06, e.z - 0.32 * sn, 0, spin, 0));
          break;
        }
        case 'banana_slick': {
          if (!P.slickPool) break;
          P.slickPool.add(compose(e.x, 0.02, e.z, 0, e.id * 0.7, 0));
          P.bananaPeel.add(compose(e.x - 0.3, 0.16, e.z + 0.2, 0.3, e.id, 0.2));
          P.bananaPeel.add(compose(e.x + 0.35, 0.16, e.z - 0.25, -0.25, e.id + 1, -0.25));
          break;
        }
        case 'vip_hitchhiker': {
          if (!P.vipRing) break;
          const pulse = 1 + Math.sin(time * 5 + e.id) * 0.12;
          P.vipRing.add(compose(e.x, 0.06, e.z, Math.PI / 2, 0, 0, pulse, pulse, 1));
          P.vipSign.add(compose(e.x, 2.08 + Math.sin(time * 4 + e.id) * 0.08, e.z, 0, time * 1.4, 0));
          break;
        }
        default:
          break;
      }
    }

    for (const bar of this.bars) {
      if (bar.z < start || bar.z > end) {
        bar.group.visible = false;
        continue;
      }
      bar.group.visible = true;
      for (const cloth of bar.cloths) {
        const angle = Math.sin(time * 2.1 + cloth.phase) * 0.12;
        P.laundry.add(compose(cloth.x, cloth.y, bar.z, 0, 0, angle), cloth.color);
      }
    }
    for (const key of Object.keys(P)) P[key].end();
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
