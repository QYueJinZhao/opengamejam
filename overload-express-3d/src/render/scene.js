// 黄金时刻场景：渐变天空、暖雾、追踪日光阴影、斜后方追尾相机与镜头震动。
import * as THREE from 'three';
import { PALETTE } from './asset_loader.js';

const ZONE_SKY = {
  market: { top: '#4FA8E8', horizon: '#FFD39B', fogNear: 55, fogFar: 165, sun: 1.75 },
  spice: { top: '#3F9DE8', horizon: '#FFC987', fogNear: 50, fogFar: 150, sun: 1.85 },
  coast: { top: '#5AB4F0', horizon: '#FFE0AE', fogNear: 65, fogFar: 190, sun: 1.65 },
};

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !mobile || (navigator.deviceMemory ?? 4) >= 4;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return renderer;
}

function createSky() {
  const geo = new THREE.SphereGeometry(400, 24, 12);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(PALETTE.skyTop) },
      horizonColor: { value: new THREE.Color(PALETTE.skyHorizon) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorldPos = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        float t = smoothstep(0.0, 0.55, max(h, 0.0));
        vec3 col = mix(horizonColor, topColor, t);
        col = mix(vec3(1.0, 0.86, 0.62), col, smoothstep(-0.05, 0.08, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'sky';
  mesh.frustumCulled = false;
  return mesh;
}

export function createScene() {
  const scene = new THREE.Scene();
  const sky = createSky();
  scene.add(sky);
  scene.fog = new THREE.Fog(new THREE.Color(ZONE_SKY.market.horizon), 55, 165);
  scene.background = new THREE.Color(ZONE_SKY.market.horizon);

  const hemi = new THREE.HemisphereLight(0x87ceeb, 0xe8b88a, 0.95);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff1d6, 1.75);
  sun.position.set(26, 38, -18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -24;
  sun.shadow.camera.right = 24;
  sun.shadow.camera.top = 24;
  sun.shadow.camera.bottom = -24;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 120;
  sun.shadow.bias = -0.0008;
  scene.add(sun);
  scene.add(sun.target);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(420, 900),
    new THREE.MeshLambertMaterial({ color: '#D9BE94' }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.04, 200);
  ground.receiveShadow = true;
  ground.name = 'ground';
  scene.add(ground);

  return { scene, sky, sun, hemi, ground };
}

export function applyZoneMood(ctx, zone) {
  const mood = ZONE_SKY[zone] ?? ZONE_SKY.market;
  ctx.sky.material.uniforms.topColor.value.set(mood.top);
  ctx.sky.material.uniforms.horizonColor.value.set(mood.horizon);
  ctx.scene.fog.color.set(mood.horizon);
  ctx.scene.fog.near = mood.fogNear;
  ctx.scene.fog.far = mood.fogFar;
  ctx.scene.background.set(mood.horizon);
  ctx.sun.intensity = mood.sun;
}

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.pos = new THREE.Vector3(2.2, 3.6, -8.4);
    this.look = new THREE.Vector3(0, 1.2, 4);
    this.trauma = 0;
    this.shakePhase = 0;
    this.joltY = 0;
    this.joltVel = 0;
    this.baseFov = 60;
    this.roll = 0;
  }

  desired(pose) {
    if (pose.mode === 'station') {
      const widthExtra = Math.max(0, Math.max(pose.halfWidthLeft, pose.halfWidthRight) - 0.7);
      const heightExtra = Math.max(0, pose.height - 2.0);
      const radius = (4.9 + widthExtra * 1.15 + (pose.vehicleLength ?? 2.2) * 0.42)
        * (pose.stationFrameScale ?? 1);
      const orbit = pose.stationOrbit ?? -0.68;
      return {
        x: pose.x + Math.sin(orbit) * radius,
        y: pose.y + 2.55 + heightExtra * 0.4,
        z: pose.z - Math.cos(orbit) * radius,
        lookX: pose.x,
        lookY: pose.y + 0.85 + heightExtra * 0.18,
        lookZ: pose.z + 0.1,
        fov: 50,
      };
    }
    if (pose.mode === 'photo') {
      // 冲线高光英雄特写机位：向路中心偏置并限制在拱门内侧，避免终点立柱遮挡画面
      const widthExtra = Math.max(0, Math.max(pose.halfWidthLeft, pose.halfWidthRight) - 0.7);
      const heightExtra = Math.max(0, pose.height - 2.0);
      const dist = 4.15 + widthExtra * 1.05 + (pose.vehicleLength ?? 2.2) * 0.32;
      const sideSign = pose.x > 0.2 ? -1 : 1;
      const maxX = Math.max(2.0, (pose.roadHalfWidth ?? 5.6) - 1.45);
      const camX = Math.max(-maxX, Math.min(maxX, pose.x + sideSign * dist * 0.56));
      return {
        x: camX,
        y: pose.y + 1.55 + heightExtra * 0.3,
        z: pose.z + dist * 0.78,
        lookX: pose.x,
        lookY: pose.y + 1.0 + heightExtra * 0.2,
        lookZ: pose.z,
        fov: 46,
      };
    }
    const widthExtra = Math.max(pose.halfWidthLeft, pose.halfWidthRight) - 0.9;
    const heightExtra = Math.max(0, pose.height - 2.4);
    const dist = 8.1 + Math.max(0, widthExtra) * 1.0 + heightExtra * 0.45 + pose.speed * 0.055;
    const side = 1.65 + Math.max(0, widthExtra) * 0.2;
    const height = 3.55 + heightExtra * 0.5 + pose.y * 0.4;
    const maxCamX = Math.max(2.6, (pose.roadHalfWidth ?? 5.6) - 0.65);
    const rawX = pose.x + side + pose.lean * 0.4;
    const camX = Math.max(-maxCamX, Math.min(maxCamX, rawX));
    return {
      x: camX,
      y: pose.y + height,
      z: pose.z - dist,
      lookX: pose.x + pose.lean * 0.3,
      lookY: pose.y + 1.25,
      lookZ: pose.z + 5.2,
      fov: this.baseFov + (pose.turbo ? 7 : 0) + Math.min(4, pose.speed * 0.08),
    };
  }

  update(dt, pose) {
    const d = this.desired(pose);
    const k = 1 - Math.exp(-dt * 4.2);
    this.pos.x += (d.x - this.pos.x) * k;
    this.pos.y += (d.y - this.pos.y) * k;
    this.pos.z += (d.z - this.pos.z) * k;
    const lk = 1 - Math.exp(-dt * 6);
    this.look.x += (d.lookX - this.look.x) * lk;
    this.look.y += (d.lookY - this.look.y) * lk;
    this.look.z += (d.lookZ - this.look.z) * lk;
    // 非对称 FOV 阻尼：提速扩视野迅速响应，减速回正更利落
    const fovRate = d.fov > this.camera.fov ? 5.5 : 9.0;
    const fk = 1 - Math.exp(-dt * fovRate);
    this.camera.fov += (d.fov - this.camera.fov) * fk;
    this.camera.updateProjectionMatrix();

    // 落地微沉临界阻尼弹簧（Landing Jolt）
    if (Math.abs(this.joltY) > 0.0005 || Math.abs(this.joltVel) > 0.0005) {
      const omega = 18;
      const e = Math.exp(-omega * dt);
      const nextY = (this.joltY + (this.joltVel + omega * this.joltY) * dt) * e;
      this.joltVel = (this.joltVel - omega * omega * this.joltY * dt) * e;
      this.joltY = nextY;
    } else {
      this.joltY = 0;
      this.joltVel = 0;
    }

    // Trauma² 多频正弦镜头震动（线性衰减，无随机噪点跳变）
    let shakeRoll = 0;
    if (this.trauma > 0.001) {
      this.trauma = Math.max(0, this.trauma - dt * 1.85);
      this.shakePhase += dt * 32;
      const s = this.trauma * this.trauma * 0.42;
      const ox = (Math.sin(this.shakePhase * 1.13) + Math.sin(this.shakePhase * 1.71) * 0.5) * s * 0.65;
      const oy = (Math.sin(this.shakePhase * 1.37 + 1.2) + Math.cos(this.shakePhase * 2.03) * 0.4) * s * 0.55;
      shakeRoll = Math.sin(this.shakePhase * 1.29 + 0.6) * s * 0.08;
      this.camera.position.set(this.pos.x + ox, this.pos.y + oy + this.joltY, this.pos.z);
    } else {
      this.camera.position.set(this.pos.x, this.pos.y + this.joltY, this.pos.z);
    }
    this.camera.lookAt(this.look);
    this.roll += (pose.lean * -0.03 - this.roll) * k;
    this.camera.rotation.z += this.roll + shakeRoll;
  }

  shake(amount) {
    this.trauma = Math.min(1, Math.max(this.trauma, amount));
  }

  landingJolt(speed) {
    const dip = Math.min(0.18, Math.max(0.04, speed * 0.018));
    this.joltVel = Math.min(this.joltVel, -dip * 14);
  }

  snap(pose) {
    const d = this.desired(pose);
    this.pos.set(d.x, d.y, d.z);
    this.look.set(d.lookX, d.lookY, d.lookZ);
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
    this.camera.fov = d.fov;
    this.camera.updateProjectionMatrix();
  }
}

export { ZONE_SKY };
