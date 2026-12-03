// Overload Physics Lab 3D 主入口：
// 120 Hz 固定物理子步 + Rapier3D WASM + Three.js 实时可视化 + P1–P6 / M1–M6 交互实验室。

import { initRapier, RapierPhysicsLab, SUBSTEP_DT } from './physics/rapier_lab.js';
import { POSE_LIST, POSES } from './physics/poses.js';
import { SCENARIOS, SCENARIO_MAP } from './physics/scenarios.js';
import { LabRenderer } from './render/lab_renderer.js';

const dom = {
  viewport: document.getElementById('viewport'),
  title: document.getElementById('scenario-title'),
  summary: document.getElementById('scenario-summary'),
  expectation: document.getElementById('expectation-box'),
  singleList: document.getElementById('single-list'),
  multiList: document.getElementById('multi-list'),
  poseWrap: document.getElementById('pose-switcher-wrap'),
  poseButtons: document.getElementById('pose-buttons'),
  poseDesc: document.getElementById('pose-desc'),
  timeGroup: document.getElementById('timescale-group'),
  btnWireframe: document.getElementById('btn-wireframe'),
  btnReset: document.getElementById('btn-reset'),
  btnHeroHug: document.getElementById('btn-hero-hug'),
  hintLine: document.getElementById('hint-line'),
  kpiRoll: document.getElementById('kpi-roll'),
  kpiSusp: document.getElementById('kpi-susp'),
  kpiLat: document.getElementById('kpi-lat'),
  kpiClear: document.getElementById('kpi-clear'),
  riderTelemetry: document.getElementById('rider-telemetry'),
};

let lab = null;
let renderer = null;
let currentScenarioId = 'M1';
let currentPoseId = 'sit';
let timeScale = 1.0;
let accumulator = 0;
let lastFrameMs = performance.now();
let uiTick = 0;
const keysDown = new Set();

function loadScenario(scenarioId, poseIdOverride = null) {
  const sc = SCENARIO_MAP[scenarioId] ?? SCENARIO_MAP.P1;
  currentScenarioId = sc.id;
  currentPoseId = poseIdOverride ?? (sc.allowPoseSwitch ? sc.defaultPose : currentPoseId);

  renderer.clearRiders();
  sc.setup(lab, { poseId: currentPoseId, autoTrigger: true });
  accumulator = 0;

  dom.title.textContent = `${sc.code} ${sc.title}`;
  dom.summary.textContent = sc.summary;
  dom.expectation.textContent = `验证目标：${sc.expectation}`;
  dom.poseWrap.style.display = sc.allowPoseSwitch ? 'block' : 'none';
  dom.btnHeroHug.style.display = sc.id === 'M6' ? 'inline-block' : 'none';
  dom.hintLine.textContent = sc.id === 'M6'
    ? 'M6 动作模式：WASD 自由奔跑推挤 · Space 起跳扑车 · E 键实时创建真实「抱腰/勾肩」抓握！'
    : '左键拖拽旋转视角 · 滚轮缩放 · 右键平移 · 点击下方按钮施加真实物理激励 · 按 R 重置';

  // 高亮按钮
  document.querySelectorAll('.sc-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.id === sc.id);
  });
  updatePoseButtons();
  renderTelemetryUI(lab.getTelemetry());
}

function updatePoseButtons() {
  const pose = POSES[currentPoseId] ?? POSES.sit;
  dom.poseDesc.textContent = `${pose.label}：${pose.desc}`;
  document.querySelectorAll('.pose-btn').forEach((b) => {
    const active = b.dataset.pose === currentPoseId;
    b.classList.toggle('active', active);
    b.style.background = active ? POSES[b.dataset.pose].color : '';
  });
}

function buildSidebar() {
  dom.singleList.innerHTML = '';
  dom.multiList.innerHTML = '';
  for (const sc of SCENARIOS) {
    const btn = document.createElement('button');
    btn.className = `sc-btn ${sc.group}`;
    btn.dataset.id = sc.id;
    btn.innerHTML = `<span class="code">${sc.code}</span><span>${sc.title}</span>`;
    btn.addEventListener('click', () => loadScenario(sc.id));
    (sc.group === 'single' ? dom.singleList : dom.multiList).appendChild(btn);
  }

  dom.poseButtons.innerHTML = '';
  for (const p of POSE_LIST) {
    const btn = document.createElement('button');
    btn.className = 'pose-btn';
    btn.dataset.pose = p.id;
    btn.textContent = p.short;
    btn.addEventListener('click', () => loadScenario(currentScenarioId, p.id));
    dom.poseButtons.appendChild(btn);
  }
}

function triggerAction(act) {
  if (!lab) return;
  if (act === 'cut_last') {
    // 剪断最后一名非司机在车乘客（M3 优先剪断下层 lower 看上层重力坍塌）
    const target =
      (currentScenarioId === 'M3' && lab.getRider('lower') && !lab.getRider('lower').detached)
        ? lab.getRider('lower')
        : [...lab.riders].reverse().find((r) => !r.isDriver && !r.detached);
    if (target) {
      lab.cutGrip(target.id, { x: 220, y: 35, z: -40 });
    }
    return;
  }
  if (act === 'hero_hug') {
    const res = lab.tryPlayerHugNearest();
    dom.hintLine.textContent = res.ok
      ? `已建立真实物理约束：${res.mode} → ${res.targetId}！现在点「右急弯」测试抓牢效果！`
      : '离车辆或乘客太远，请先按 WASD 靠近车体再按 E！';
    return;
  }
  lab.triggerExcitation(act);
}

function renderTelemetryUI(tel) {
  const absRoll = Math.abs(tel.rollDeg);
  dom.kpiRoll.textContent = `${tel.rollDeg > 0 ? '+' : ''}${tel.rollDeg.toFixed(1)}°`;
  dom.kpiRoll.className = absRoll >= 18 ? 'bad' : absRoll >= 7 ? 'warn' : 'ok';

  dom.kpiSusp.textContent = `${tel.suspDropMm} mm`;
  dom.kpiSusp.className = tel.suspDropMm > 140 ? 'warn' : '';

  dom.kpiLat.textContent = `${tel.latAccel.toFixed(1)} m/s²`;
  if (tel.minPairClearanceMm === null) {
    dom.kpiClear.textContent = '单人';
    dom.kpiClear.className = '';
  } else {
    dom.kpiClear.textContent = `${tel.minPairClearanceMm >= 0 ? '+' : ''}${tel.minPairClearanceMm} mm`;
    dom.kpiClear.className = tel.minPairClearanceMm >= -15 ? 'ok' : 'bad';
  }

  dom.riderTelemetry.innerHTML = tel.riders.map((r) => {
    const ratio = r.maxGripN > 0 ? Math.min(1, r.tensionN / r.maxGripN) : 0;
    const barColor = ratio > 0.8 ? '#ef4444' : ratio > 0.45 ? '#f59e0b' : '#22c55e';
    const statusText = r.detached ? '布娃娃脱落' : r.inContact ? '贴面支撑' : '腾空';
    const hugTag = r.hugType ? ` · ${r.hugType}` : '';
    return `
      <div class="rider-card ${r.detached ? 'detached' : ''}">
        <div class="rc-head">
          <span class="rc-name">${r.label} (${r.mass}kg)</span>
          <span class="rc-tag ${r.detached ? 'off' : ''}">${statusText}</span>
        </div>
        <div class="rc-stats">
          <span>Pose: ${r.poseLabel}${hugTag}</span>
          <span>悬空: ${r.supportGapMm} mm</span>
          <span>触地 Fn: ${r.contactNormalN} N</span>
          <span>拉力: ${r.tensionN}/${r.maxGripN} N</span>
          <span>头顶: ${r.headTopY} m</span>
          <span>倾角: ${r.torsoTiltDeg}°</span>
        </div>
        <div class="bar-track">
          <div class="bar-fill" style="width:${Math.round(ratio * 100)}%;background:${barColor};"></div>
        </div>
      </div>
    `;
  }).join('');
}

function bindEvents() {
  dom.timeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-scale]');
    if (!btn) return;
    timeScale = parseFloat(btn.dataset.scale);
    dom.timeGroup.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
  });

  dom.btnWireframe.addEventListener('click', () => {
    const next = !renderer.showWireframes;
    renderer.setWireframes(next);
    dom.btnWireframe.textContent = `碰撞壳线框: ${next ? '开' : '关'}`;
  });

  dom.btnReset.addEventListener('click', () => loadScenario(currentScenarioId, currentPoseId));

  document.querySelectorAll('.btn-imp').forEach((btn) => {
    btn.addEventListener('click', () => triggerAction(btn.dataset.act));
  });

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    keysDown.add(k);
    if (k === 'r') loadScenario(currentScenarioId, currentPoseId);
    if (k === ' ' && currentScenarioId === 'M6') {
      e.preventDefault();
      lab.manualInput.jump = true;
    }
    if (k === 'e' && currentScenarioId === 'M6') {
      triggerAction('hero_hug');
    }
  });
  window.addEventListener('keyup', (e) => keysDown.delete(e.key.toLowerCase()));
}

function syncManualInput() {
  if (!lab) return;
  lab.manualInput.fwd = (keysDown.has('w') || keysDown.has('arrowup') ? 1 : 0) - (keysDown.has('s') || keysDown.has('arrowdown') ? 1 : 0);
  lab.manualInput.right = (keysDown.has('d') || keysDown.has('arrowright') ? 1 : 0) - (keysDown.has('a') || keysDown.has('arrowleft') ? 1 : 0);
}

function animate(nowMs) {
  requestAnimationFrame(animate);
  const frameDt = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
  lastFrameMs = nowMs;

  syncManualInput();
  if (timeScale > 0) {
    accumulator += frameDt * timeScale;
    let subCount = 0;
    while (accumulator >= SUBSTEP_DT && subCount < 10) {
      lab.stepSub();
      accumulator -= SUBSTEP_DT;
      subCount++;
    }
  }

  const tel = lab.getTelemetry();
  renderer.syncAndRender(lab, tel);

  uiTick++;
  if (uiTick % 4 === 0) {
    renderTelemetryUI(tel);
  }
}

async function boot() {
  buildSidebar();
  renderer = new LabRenderer(dom.viewport);
  await initRapier();
  lab = new RapierPhysicsLab();
  bindEvents();

  // 默认进入 M1（前后抱腰零穿透传力），用户也可随时点左侧 P1–P6 / M1–M6
  loadScenario('M1');

  // 暴露自动化测试钩子
  window.__PHYS_LAB__ = {
    getState: () => ({
      scenarioId: currentScenarioId,
      poseId: currentPoseId,
      timeScale,
      telemetry: lab.getTelemetry(),
    }),
    loadScenario: (id, pose) => loadScenario(id, pose),
    triggerAction: (act) => triggerAction(act),
    stepSeconds: (s) => {
      lab.step(s);
      const tel = lab.getTelemetry();
      renderer.syncAndRender(lab, tel);
      renderTelemetryUI(tel);
      return tel;
    },
    setWireframes: (v) => {
      renderer.setWireframes(v);
      dom.btnWireframe.textContent = `碰撞壳线框: ${v ? '开' : '关'}`;
    },
  };

  lastFrameMs = performance.now();
  requestAnimationFrame(animate);
}

boot().catch((err) => {
  console.error('Physics lab boot failed:', err);
  dom.summary.textContent = `初始化失败: ${err?.message ?? err}`;
});
