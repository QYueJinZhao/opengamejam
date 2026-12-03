// 黄金时刻场景：渐变天空、暖雾、追踪日光阴影、斜后方追尾相机与镜头震动。
import * as THREE from 'three';

const ZONE_SKY = {
  market: { top: '#60B9CA', horizon: '#FFD7A3', skyline: '#C48D77', ground: '#C7A277', fogNear: 45, fogFar: 146, sun: 1.64, district: 0 },
  spice: { top: '#51A9CA', horizon: '#FFDFAC', skyline: '#829A9A', ground: '#B0A38C', fogNear: 51, fogFar: 162, sun: 1.76, district: 1 },
  coast: { top: '#83AED3', horizon: '#FFD19F', skyline: '#A68E9D', ground: '#C7A78F', fogNear: 65, fogFar: 188, sun: 1.58, district: 2 },
};

const _viewProjection = new THREE.Matrix4();

export function updateCameraFrustum(camera, frustum) {
  camera.updateWorldMatrix(true, false);
  _viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(_viewProjection);
}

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
  const geo = new THREE.SphereGeometry(1, 24, 12);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(ZONE_SKY.market.top) },
      horizonColor: { value: new THREE.Color(ZONE_SKY.market.horizon) },
      skylineColor: { value: new THREE.Color(ZONE_SKY.market.skyline) },
      district: { value: 0 },
    },
    vertexShader: `
      varying vec3 skyDirection;
      void main() {
        skyDirection = position;
        // 只应用视线旋转。车走到长路线尽头时，天空仍在最远处。
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = clip.xyww;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 skylineColor;
      uniform float district;
      varying vec3 skyDirection;
      float ink(float edge, float v) {
        return smoothstep(edge - 0.0015, edge + 0.0015, v);
      }
      void main() {
        vec3 d = normalize(skyDirection);
        float h = d.y;
        float a = atan(d.x, d.z);
        vec3 col = mix(horizonColor, topColor, smoothstep(-0.018, 0.33, h));
        vec3 sunlight = vec3(1.0, 0.88, 0.60);
        float sunDistance = distance(d, normalize(vec3(-0.35, 0.24, 1.0)));
        col = mix(col, sunlight, 0.24 * (1.0 - smoothstep(0.050, 0.145, sunDistance)));
        col = mix(col, vec3(1.0, 0.96, 0.81), 1.0 - ink(0.049, sunDistance));

        // 两组横向云带与远处屋顶共用天幕，不增加透明面或绘制调用。
        float cloudArc = sin(a * 5.0 + 0.8) + 0.40 * sin(a * 9.0);
        float curl = 0.205 + 0.031 * sin(a * 3.0);
        float cloud = (1.0 - smoothstep(0.005, 0.016, abs(h - curl))) * smoothstep(0.38, 0.9, cloudArc);
        cloud += (1.0 - smoothstep(0.002, 0.008, abs(h - curl - 0.025))) * smoothstep(0.84, 1.24, cloudArc);
        col = mix(col, vec3(1.0, 0.91, 0.76), cloud * 0.60);
        float ridge = 0.028 + 0.018 * sin(a * 7.0) + 0.013 * sin(a * 13.0);
        col = mix(col, skylineColor, 0.30 * (1.0 - ink(ridge, h)));
        float block = floor(a * 11.0);
        float u = fract(a * 11.0);
        float variation = fract(sin(block * 54.73) * 865.1);
        float roof = 0.012 + 0.050 * variation;
        if (district < 0.5) roof += 0.023 * sqrt(max(0.0, 1.0 - pow(abs(u - 0.5) * 3.4, 2.0)));
        else if (district < 1.5) roof += 0.025 * step(0.26, u) * step(u, 0.58);
        else roof = ridge * 0.65 + 0.035 * variation * step(0.28, u);
        col = mix(col, skylineColor, 0.48 * (1.0 - ink(roof, h)));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = 1000;
  return mesh;
}

export function createScene() {
  const scene = new THREE.Scene();
  const sky = createSky();
  scene.add(sky);
  scene.fog = new THREE.Fog(new THREE.Color(ZONE_SKY.market.horizon), 55, 165);
  scene.background = new THREE.Color(ZONE_SKY.market.horizon);

  const hemi = new THREE.HemisphereLight(0xfff3de, 0x9dbcc4, 1.05);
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
  ctx.sky.material.uniforms.skylineColor.value.set(mood.skyline);
  ctx.sky.material.uniforms.district.value = mood.district;
  ctx.ground.material.color.set(mood.ground);
  ctx.ground.position.y = zone === 'coast' ? -6.8 : -0.04;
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
    this.lastDriveZ = null;
  }

  desired(pose) {
    if (pose.mode === 'station' && pose.actionPov) {
      const [px, py, pz] = pose.actionPov.pos;
      const [lx, ly, lz] = pose.actionPov.look;
      return { x: px, y: py, z: pz, lookX: lx, lookY: ly, lookZ: lz, fov: 54 };
    }
    if (pose.mode === 'station') {
      const widthExtra = Math.max(0, Math.max(pose.halfWidthLeft, pose.halfWidthRight) - 0.7);
      const heightExtra = Math.max(0, pose.height - 2.0);
      const radius = 4.9 + widthExtra * 1.15 + (pose.vehicleLength ?? 2.2) * 0.42;
      const editor = pose.stationEditor;
      const orbit = editor?.orbit ?? -0.68;
      const eyeHeight = 1.7 + heightExtra * 0.22;
      const pitch = THREE.MathUtils.clamp(Math.atan2(eyeHeight, radius) + (editor?.pitchDelta ?? 0), 0.04, 1.36);
      const distance = Math.hypot(radius, eyeHeight) / (editor?.zoom ?? 1);
      const horizontal = Math.cos(pitch) * distance;
      const lookX = pose.x + (editor?.pivot.x ?? 0);
      const lookY = pose.y + 0.85 + heightExtra * 0.18 + (editor?.pivot.y ?? 0);
      const lookZ = pose.z + 0.1 + (editor?.pivot.z ?? 0);
      return {
        x: lookX + Math.sin(orbit) * horizontal,
        y: Math.max(0.32, lookY + Math.sin(pitch) * distance),
        z: lookZ - Math.cos(orbit) * horizontal,
        lookX, lookY, lookZ,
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
    const halfWidth = Math.max(pose.halfWidthLeft, pose.halfWidthRight);
    const widthExtra = Math.max(0, halfWidth - 0.9);
    const heightExtra = Math.max(0, pose.height - 2.4);
    const length = pose.vehicleLength ?? 2.2;
    const fov = this.baseFov + (pose.turbo ? 7 : 0) + Math.min(4, pose.speed * 0.08);
    const halfView = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * this.camera.aspect;
    // 窄视口给车尾两侧外挂预留空间；长皮卡与两层人塔稍微拉开。
    const dist = Math.max(
      5.9 + widthExtra * 0.55 + heightExtra * 0.38 + Math.max(0, length - 2.2) * 0.35 + pose.speed * 0.025,
      length * 0.47 + (halfWidth + 0.26) / (halfView * 0.87),
    );
    const side = Math.min(1, this.camera.aspect) * (1.05 + widthExtra * 0.15);
    const height = 2.57 + heightExtra * 0.55 + Math.max(0, length - 2.2) * 0.08;
    const maxCamX = Math.max(2.6, (pose.roadHalfWidth ?? 5.6) - 0.65);
    const rawX = pose.x + side + pose.lean * 0.4;
    const camX = Math.max(-maxCamX, Math.min(maxCamX, rawX));
    return {
      x: camX,
      y: pose.y * 0.78 + height,
      z: pose.z - dist,
      lookX: pose.x + pose.lean * 0.3,
      lookY: pose.y * 0.8 + 1.02 + heightExtra * 0.17,
      lookZ: pose.z + 5.4,
      fov,
    };
  }

  update(dt, pose) {
    const d = this.desired(pose);
    // 跟随车辆的前进位移，仅对构图偏移阻尼，避免高速时镜头多拖出几米。
    if (pose.mode === 'driving' && this.lastDriveZ !== null) {
      const advance = pose.z - this.lastDriveZ;
      this.pos.z += advance;
      this.look.z += advance;
    }
    this.lastDriveZ = pose.mode === 'driving' ? pose.z : null;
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
    this.lastDriveZ = pose.mode === 'driving' ? pose.z : null;
    this.pos.set(d.x, d.y, d.z);
    this.look.set(d.lookX, d.lookY, d.lookZ);
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
    this.camera.fov = d.fov;
    this.camera.updateProjectionMatrix();
  }
}

export { ZONE_SKY };
