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
    this.shakeAmt = 0;
    this.baseFov = 60;
    this.roll = 0;
  }

  desired(pose) {
    if (pose.mode === 'station') {
      const widthExtra = Math.max(0, Math.max(pose.halfWidthLeft, pose.halfWidthRight) - 0.7);
      const heightExtra = Math.max(0, pose.height - 2.0);
      return {
        x: pose.x - 3.2 - widthExtra * 0.75,
        y: pose.y + 2.35 + heightExtra * 0.35,
        z: pose.z - 4.2 - widthExtra * 0.95,
        lookX: pose.x + 0.75,
        lookY: pose.y + 0.9 + heightExtra * 0.15,
        lookZ: pose.z + 2.4,
        fov: 54,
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
    this.camera.fov += (d.fov - this.camera.fov) * k;
    this.camera.updateProjectionMatrix();

    if (this.shakeAmt > 0.0005) {
      this.shakeAmt *= Math.exp(-dt * 5.5);
      const s = this.shakeAmt;
      this.camera.position.set(
        this.pos.x + (Math.random() - 0.5) * s,
        this.pos.y + (Math.random() - 0.5) * s,
        this.pos.z + (Math.random() - 0.5) * s,
      );
    } else {
      this.camera.position.copy(this.pos);
    }
    this.camera.lookAt(this.look);
    this.roll += (pose.lean * -0.03 - this.roll) * k;
    this.camera.rotation.z += this.roll;
  }

  shake(amount) {
    this.shakeAmt = Math.min(0.55, Math.max(this.shakeAmt, amount));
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
