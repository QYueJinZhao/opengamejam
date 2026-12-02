// 轻量几何粒子对象池：车尾尘土、水果炸裂、金币火花、擦肩金弧、涡轮喷焰、彩带礼花、甩飞基础图形挂件。
import * as THREE from 'three';
import { PALETTE, accessoryGeometries, vertexColorMat } from './asset_loader.js';

const MAX_PARTICLES = 180;

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.accessoryGeos = accessoryGeometries();
    this.accessoryMat = vertexColorMat();
    const geo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, material, MAX_PARTICLES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.setColorAt(0, new THREE.Color(0xffffff));
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
    this.particles = [];
    this.accessories = [];
    this.dustTimer = 0;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._c = new THREE.Color();
  }

  spawn(x, y, z, opts = {}) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push({
      x, y, z,
      vx: opts.vx ?? (Math.random() - 0.5) * 2,
      vy: opts.vy ?? Math.random() * 2,
      vz: opts.vz ?? (Math.random() - 0.5) * 2,
      life: opts.life ?? 0.6,
      maxLife: opts.life ?? 0.6,
      size: opts.size ?? 0.7,
      color: opts.color ?? PALETTE.dust,
      gravity: opts.gravity ?? 9,
      drag: opts.drag ?? 1.8,
      spin: Math.random() * 6,
    });
  }

  dust(x, y, z) {
    this.spawn(x, y + 0.1, z, {
      vx: (Math.random() - 0.5) * 1.4,
      vy: 0.6 + Math.random() * 0.8,
      vz: -1 - Math.random() * 1.5,
      life: 0.5 + Math.random() * 0.3,
      size: 0.7 + Math.random() * 0.7,
      color: Math.random() < 0.5 ? PALETTE.dust : '#EFE6D5',
      gravity: 2.5,
    });
  }

  burst(x, y, z, type = 'fruit') {
    const palette =
      type === 'fruit'
        ? ['#2F9E44', '#F1C40F', '#F4A261', '#7CB342']
        : type === 'cardboard'
          ? ['#C8A06A', '#A9814F', '#D9B382']
          : type === 'cow'
            ? ['#F3EFE2', '#F28C28', '#D9C79A']
            : ['#FFC94A', '#FFE9A8'];
    const count = type === 'fruit' ? 14 : 10;
    for (let i = 0; i < count; i += 1) {
      this.spawn(x, y + 0.5, z, {
        vx: (Math.random() - 0.5) * 6,
        vy: 2 + Math.random() * 4,
        vz: (Math.random() - 0.5) * 6,
        life: 0.7 + Math.random() * 0.5,
        size: 0.5 + Math.random() * 0.9,
        color: palette[i % palette.length],
        gravity: 12,
      });
    }
  }

  spark(x, y, z) {
    for (let i = 0; i < 6; i += 1) {
      this.spawn(x, y, z, {
        vx: (Math.random() - 0.5) * 2.4,
        vy: 1.5 + Math.random() * 2,
        vz: (Math.random() - 0.5) * 2.4,
        life: 0.35 + Math.random() * 0.25,
        size: 0.4 + Math.random() * 0.4,
        color: PALETTE.gold,
        gravity: 6,
      });
    }
  }

  nearMiss(x, y, z) {
    for (let i = 0; i < 8; i += 1) {
      this.spawn(x, y + Math.random() * 1.2, z, {
        vx: (Math.random() - 0.5) * 3,
        vy: 0.5 + Math.random(),
        vz: 2 + Math.random() * 3,
        life: 0.3 + Math.random() * 0.2,
        size: 0.5,
        color: '#FFE08A',
        gravity: 1,
      });
    }
  }

  turboFlame(x, y, z) {
    for (let i = 0; i < 2; i += 1) {
      this.spawn(x + (Math.random() - 0.5) * 0.3, y, z, {
        vx: (Math.random() - 0.5) * 1,
        vy: 0.4 + Math.random() * 0.8,
        vz: -4 - Math.random() * 3,
        life: 0.22 + Math.random() * 0.15,
        size: 0.6 + Math.random() * 0.5,
        color: i === 0 ? '#7CE7F0' : '#FFD166',
        gravity: -1,
        drag: 0.5,
      });
    }
  }

  spicyFlame(x, y, z) {
    for (const color of ['#FF3B20', '#FF831A', '#FFD451']) {
      this.spawn(x + (Math.random() - 0.5) * 0.4, y, z, {
        vx: (Math.random() - 0.5) * 1.4,
        vy: 0.45 + Math.random() * 0.85,
        vz: -4 - Math.random() * 3.5,
        life: 0.22 + Math.random() * 0.14,
        size: 0.8 + Math.random() * 0.55,
        color,
        gravity: -1.5,
        drag: 0.6,
      });
    }
  }

  /** 站台落位/调姿的轻快尘星反馈 */
  placePop(x, y, z) {
    const colors = ['#FFF7E6', '#FFD23F', '#00F5D4'];
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 + Math.random() * 0.4;
      this.spawn(x, y + 0.2, z, {
        vx: Math.cos(a) * 1.4,
        vy: 1.2 + Math.random() * 0.9,
        vz: Math.sin(a) * 1.4,
        life: 0.28 + Math.random() * 0.14,
        size: 0.42,
        color: colors[i % colors.length],
        gravity: 5,
        drag: 2.5,
      });
    }
  }

  /** 冲线高光时刻满屏彩带礼花 */
  confetti(x, y, z) {
    const palette = ['#FF595E', '#FFCA3A', '#8AC926', '#1982C4', '#FF70A6', '#00F5D4'];
    for (let i = 0; i < 26; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.8 + Math.random() * 4.2;
      this.spawn(x + (Math.random() - 0.5) * 1.2, y + 1.2 + Math.random() * 0.8, z + (Math.random() - 0.5) * 1.2, {
        vx: Math.cos(a) * spd,
        vy: 3.4 + Math.random() * 4.4,
        vz: Math.sin(a) * spd,
        life: 0.95 + Math.random() * 0.55,
        size: 0.55 + Math.random() * 0.45,
        color: palette[i % palette.length],
        gravity: 4.2,
        drag: 1.5,
      });
    }
  }

  makeAccessory(type) {
    const geo = this.accessoryGeos[type] ?? this.accessoryGeos.helmet;
    return new THREE.Mesh(geo, this.accessoryMat);
  }

  /** 甩飞挂件（帽子/背包/公文包） */
  flyingAccessory(type, x, y, z, vx, vy, vz) {
    const mesh = this.makeAccessory(type);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.accessories.push({
      mesh,
      vx, vy, vz,
      life: 1.6,
      spinX: (Math.random() - 0.5) * 12,
      spinY: (Math.random() - 0.5) * 12,
    });
    if (this.accessories.length > 8) {
      const old = this.accessories.shift();
      this.scene.remove(old.mesh);
    }
  }

  update(dt) {
    const alive = [];
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy -= p.gravity * dt;
      const dragK = Math.exp(-p.drag * dt);
      p.vx *= dragK;
      p.vz *= dragK;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.05 && p.gravity > 0) {
        p.y = 0.05;
        p.vy *= -0.3;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
      alive.push(p);
    }
    this.particles = alive;

    const n = Math.min(alive.length, MAX_PARTICLES);
    for (let i = 0; i < n; i += 1) {
      const p = alive[i];
      const k = p.life / p.maxLife;
      const s = p.size * (0.35 + k * 0.75);
      this._e.set(p.spin + p.life * 5, p.spin, 0);
      this._q.setFromEuler(this._e);
      this._p.set(p.x, p.y, p.z);
      this._s.set(s, s, s);
      this._m.compose(this._p, this._q, this._s);
      this.mesh.setMatrixAt(i, this._m);
      this._c.set(p.color);
      this.mesh.setColorAt(i, this._c);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;

    for (let i = this.accessories.length - 1; i >= 0; i -= 1) {
      const a = this.accessories[i];
      a.life -= dt;
      a.vy -= 11 * dt;
      a.mesh.position.x += a.vx * dt;
      a.mesh.position.y += a.vy * dt;
      a.mesh.position.z += a.vz * dt;
      a.mesh.rotation.x += a.spinX * dt;
      a.mesh.rotation.y += a.spinY * dt;
      if (a.mesh.position.y < 0.1) {
        a.mesh.position.y = 0.1;
        a.vy = Math.abs(a.vy) * 0.35;
        a.vx *= 0.7;
        a.vz *= 0.7;
      }
      if (a.life <= 0) {
        this.scene.remove(a.mesh);
        this.accessories.splice(i, 1);
      }
    }
  }

  reset() {
    this.particles.length = 0;
    this.mesh.count = 0;
    for (const a of this.accessories) {
      this.scene.remove(a.mesh);
    }
    this.accessories.length = 0;
  }

  dispose() {
    this.reset();
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    for (const g of Object.values(this.accessoryGeos)) g?.dispose?.();
  }
}
