// 浏览器冒烟测试：构建体积、真实 WebGL 渲染、装车→发车→驾驶→结算、暂停/转向、渲染预算。
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { statSync, readdirSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { verifyBoardingTrip } from './boarding_room_flow.mjs';
import { verifyStationEditor } from './station_editor_flow.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST_DIR = resolve(process.env.OE3D_DIST_DIR || join(ROOT, 'dist'));
const taskRoot = join(ROOT, '..', '.workbuddy', 'tasks');
mkdirSync(taskRoot, { recursive: true });
const QA_DIR = process.env.OE3D_QA_DIR ? resolve(process.env.OE3D_QA_DIR) : mkdtempSync(join(taskRoot, 'oe3d-smoke-'));
mkdirSync(QA_DIR, { recursive: true });
console.log(`QA output: ${QA_DIR}`);

async function findLocalPort() {
  const probe = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  await once(probe, 'close');
  return port;
}

const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];

function findBrowser() {
  for (const p of CHROME_CANDIDATES) {
    try {
      statSync(p);
      return p;
    } catch {}
  }
  throw new Error('no Chrome/Edge executable found');
}

function distSize() {
  const dir = DIST_DIR;
  let total = 0;
  const files = [];
  const walk = (d) => {
    for (const name of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, name.name);
      if (name.isDirectory()) walk(p);
      else {
        const s = statSync(p).size;
        total += s;
        files.push({ file: p.slice(DIST_DIR.length + 1), kb: +(s / 1024).toFixed(1) });
      }
    }
  };
  walk(dir);
  return { totalBytes: total, totalKB: +(total / 1024).toFixed(1), files };
}

async function waitFor(fn, timeout = 8000, interval = 100) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, interval));
  }
  return false;
}

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};

async function checkTitleView(page) {
  const result = await page.evaluate(() => {
    const app = window.__OE3D__.app;
    const focus = app.vehicleView.root.position.clone();
    focus.y += app.vehicleView.vehicleDef.baseHeight * 0.8;
    focus.project(app.camera);
    const x = (1 + focus.x) * innerWidth / 2;
    const y = (1 - focus.y) * innerHeight / 2;
    const covered = ['.title-card', '.title-brand'].some((selector) => {
      const rect = document.querySelector(selector)?.getBoundingClientRect();
      return rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
    });
    return { x, y, width: innerWidth, height: innerHeight, covered };
  });
  check(`showcase vehicle visible at ${result.width}×${result.height}`,
    !result.covered && Math.abs(result.x / result.width - 0.5) < 0.14 &&
    Math.abs(result.y / result.height - 0.5) < 0.18, JSON.stringify(result));
}

async function checkStationView(page) {
  const result = await page.evaluate(() => {
    const panel = document.querySelector('[data-ref="station-panel"]').getBoundingClientRect();
    const load = document.querySelector('[data-action="load-plus"]');
    const depart = document.querySelector('[data-action="depart"]');
    const tools = document.querySelector('[data-action="station-tools"]');
    const unload = document.querySelector('[data-action="load-minus"]');
    const minSize = matchMedia('(pointer: coarse)').matches ? 56 : 1;
    const reachable = [load, depart, tools, unload].every((node) => {
      if (!node) return false;
      const rect = node.getBoundingClientRect();
      const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
      return rect.width >= minSize && rect.height >= minSize && node.contains(document.elementFromPoint(x, y));
    });
    return { width: innerWidth, height: innerHeight, panelHeight: panel.height, panelTop: panel.top, reachable,
      drawerClosed: document.querySelector('#station-drawer')?.hidden === true,
      noOverflow: document.documentElement.scrollWidth <= innerWidth };
  });
  check(`station controls reachable within 30% height at ${result.width}×${result.height}`,
    result.panelHeight > 0 && result.height - result.panelTop <= result.height * 0.3 + 1 &&
    result.drawerClosed && result.reachable && result.noOverflow, JSON.stringify(result));
}

let server;
let browser;
try {
  const dist = distSize();
  const hasGlbOrWasm = dist.files.some((f) => /\.(glb|gltf|wasm)$/i.test(f.file));
  check(
    'bundle < 1MB with zero GLB/WASM assets',
    dist.totalBytes < 1000000 && !hasGlbOrWasm,
    `${dist.totalKB} KB (${dist.files.map((f) => f.file).join(', ')})`,
  );
  const port = await findLocalPort();
  const base = process.env.OE3D_BASE || '/';
  if (!/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(base)) throw new Error('Invalid preview base path');
  const URL = `http://127.0.0.1:${port}${base}`;

  const previewArgs = [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--base', base, '--outDir', DIST_DIR, '--host', '127.0.0.1', '--port', String(port), '--strictPort'];
  server = spawn(
    process.execPath,
    previewArgs,
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] },
  );
  let previewOutput = '';
  server.stdout.on('data', (data) => { previewOutput += data.toString().replace(/\x1b\[[0-9;]*m/g, ''); });
  console.log(`Project Vite preview pid=${server.pid} url=${URL}`);
  const up = await waitFor(() => previewOutput.includes(URL) && server.exitCode === null, 10000);
  if (!up) throw new Error('vite preview did not start');

  browser = await puppeteer.launch({
    executablePath: findBrowser(),
    headless: 'new',
    args: [
      '--no-sandbox',
      '--enable-unsafe-swiftshader',
      ...(process.env.OE3D_SOFTWARE_GL === '1' ? ['--use-gl=angle', '--use-angle=swiftshader'] : []),
      '--js-flags=--expose-gc',
      '--window-size=1280,720',
    ],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  const errors = [];
  const binaryAssetRequests = [];
  page.on('request', (req) => {
    if (/\.(glb|gltf|wasm)(\?|$)/i.test(req.url())) binaryAssetRequests.push(req.url());
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const loc = msg.location?.();
      errors.push(`console: ${msg.text()} @ ${loc?.url ?? ''}`);
    }
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  const ready = await waitFor(() => page.evaluate(() => window.__GAME_READY__ &&
    performance.getEntriesByName('oe3d-controls-ready').length > 0), 15000);
  const bootMs = await page.evaluate(() => Math.ceil(Math.max(
    ...performance.getEntriesByName('oe3d-first-frame').map((e) => e.startTime),
    ...performance.getEntriesByName('oe3d-controls-ready').map((e) => e.startTime))));
  check('game boots (__GAME_READY__)', ready);
  check('interactive first frame < 800ms with 0 GLB/WASM fetches', ready && bootMs < 800 && binaryAssetRequests.length === 0, `${bootMs} ms, binaryReqs=${binaryAssetRequests.length}`);
  await page.waitForFunction(() => {
    const splash = document.querySelector('#boot-splash');
    return !splash || getComputedStyle(splash).visibility === 'hidden';
  });
  await page.screenshot({ path: join(QA_DIR, 'smoke_title.png') });

  const titleVisible = await page.$eval('#screen-title', (el) => !el.hidden);
  check('title screen visible', titleVisible);
  const bootStats = await page.evaluate(() => {
    const app = window.__OE3D__.app;
    const stats = window.__OE3D__.loadingStats();
    const splash = document.getElementById('boot-splash');
    const triangles = (geometry) => (geometry.index?.count ?? geometry.attributes.position.count) / 3;
    let vehFaces = 0;
    const body = app.vehicleView.model.chassis.getObjectByName('body_chassis');
    if (body?.isMesh) vehFaces += triangles(body.geometry);
    for (const w of app.vehicleView.model.wheels) {
      w.spin.traverse((node) => { if (node.isMesh) vehFaces += triangles(node.geometry); });
    }
    return {
      splashDone: !splash || splash.classList.contains('done'),
      mode: stats.mode,
      glbCount: stats.glbCount,
      dracoUsed: stats.dracoUsed,
      wheels: app.vehicleView.model.wheels.length,
      vehFaces,
      hasBodyChassis: !!body,
    };
  });
  check(
    'pure procedural boot renders merged geometric vehicle without GLB/Draco',
    bootStats.splashDone &&
      bootStats.mode === 'procedural-primitives' &&
      bootStats.glbCount === 0 &&
      bootStats.dracoUsed === false &&
      bootStats.hasBodyChassis &&
      bootStats.wheels === 2 &&
      bootStats.vehFaces > 100 &&
      bootStats.vehFaces <= 2500,
    JSON.stringify(bootStats),
  );

  await checkTitleView(page);
  const earlyPrints = await page.evaluate(() => performance.getEntriesByType('resource')
    .filter((entry) => /\/route-[^/]+\.webp(?:\?|$)/.test(entry.name)).length);
  await page.click('[data-action="play"]');
  const placards = await page.$$eval('.route-art[data-zone]', async (nodes) => Promise.all(nodes.map(async (node) => {
    const image = new Image();
    const url = getComputedStyle(node).backgroundImage.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
    if (!url) return null;
    image.src = url;
    await image.decode();
    return { zone: node.dataset.zone, width: image.naturalWidth, height: image.naturalHeight,
      local: new URL(image.src).origin === location.origin, boxWidth: node.getBoundingClientRect().width };
  })));
  check('three local route prints load on the dispatch board after the title', earlyPrints === 0 && placards.length === 3 &&
    placards.every((p, i) => p && p.zone === String(i + 1) && p.local && p.width >= 300 &&
      p.width >= p.height * 2 && p.boxWidth > 60), JSON.stringify(placards));
  await page.screenshot({ path: join(QA_DIR, 'smoke_routes.png') });
  const lockedStop = '[data-action="locked-level"][data-id="3"]';
  await page.click(lockedStop);
  await page.click(lockedStop);
  const lockHints = await page.$$eval('.toast[data-screen="levels"]', (nodes) => nodes.map((node) => node.textContent));
  check('locked stop explains its prerequisite on each press', lockHints.length === 2 &&
    lockHints.every((text) => text === '通关 S2 后解锁 S3'), JSON.stringify(lockHints));
  await page.click('[data-action="start-level"][data-id="1"]');
  const station = await waitFor(
    () => page.evaluate(() => window.__OE3D__.state().session?.state === 'station'),
    6000,
  );
  const stage1Assets = await page.evaluate(() => {
    const app = window.__OE3D__.app;
    return {
      headCount: app.crowd.m.head.count,
      faceCount: app.crowd.m.face.count,
      handCount: app.crowd.m.hand.count,
      prefabs: Object.keys(app.trackView.prefabs).length,
    };
  });
  check(
    'stage 1 renders articulated geometric commuters & track prefabs instantaneously',
    stage1Assets.headCount >= 5 &&
      stage1Assets.faceCount >= 5 &&
      stage1Assets.handCount >= 10 &&
      stage1Assets.prefabs === 8,
    JSON.stringify(stage1Assets),
  );
  const stationVisible = await page.$eval('#screen-station', (el) => !el.hidden);
  await checkStationView(page);
  await page.setViewport({ width: 640, height: 360, deviceScaleFactor: 1 });
  await checkStationView(page);
  await page.click('[data-action="station-tools"]');
  await page.click('[data-action="align-mode"][data-val="grid"]');
  const aligned = await page.evaluate(() => window.__OE3D__.app.session.sim.alignMode);
  await page.click('[data-action="align-mode"][data-val="free"]');
  await page.click('[data-action="station-tools"]');
  check('station drawer applies alignment and closes in small embed', aligned === 'grid' &&
    await page.$eval('#station-drawer', (el) => el.hidden), `alignment=${aligned}`);
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  const manualPlacement = await page.evaluate(() => {
    const s = window.__OE3D__.app.session;
    const emptyLoad = window.__OE3D__.state().session?.load;
    const stationPhysicsOff = s.sim.physicsActive === false;
    // 用放置预设笔刷决定新放人的姿势与朝向
    window.__OE3D__.setBrush({ pose: 'stand', yaw: Math.PI });
    const ok1 = window.__OE3D__.placeSlot('slot_t1_01');
    const brushPlacement = { ...s.sim.getPlacement('slot_t1_01') };
    // 点击已放乘客微调位置、姿态、朝向，再换位到另一个挂点
    window.__OE3D__.selectSlot('slot_t1_01');
    const nudged = window.__OE3D__.nudgeSelected(0.16, 0.12, 0.08);
    const offsetAfterNudge = [...s.sim.getPlacement('slot_t1_01').offset];
    const poseChanged = window.__OE3D__.cyclePose();
    const yawRotated = window.__OE3D__.rotateYaw();
    window.__OE3D__.setBrush({ pose: 'auto', yaw: 'auto' });
    const ok2 = window.__OE3D__.placeSlot('slot_t2_front_01');
    const swapped = window.__OE3D__.moveSelectedTo('slot_t1_01');
    // 在车身相同 3D 表面点再放 1 人，再依次切换对齐方式，验证严格 0 重叠
    const surfacePlaced = window.__OE3D__.placeAtLocalPos([0.18, 0.8, 0.45]);
    const alignOverlaps = ['grid', 'center', 'symmetry', 'compact', 'free'].map((m) => {
      window.__OE3D__.setAlignMode(m);
      return s.sim.findOverlaps().length;
    });
    const stillStaticInStation = s.sim.physicsActive === false && s.sim.roll === 0 && s.sim.suspension === 0;
    return {
      emptyLoad,
      stationPhysicsOff,
      ok1,
      brushPlacement,
      nudged,
      offsetAfterNudge,
      poseChanged,
      yawRotated,
      ok2,
      swapped,
      surfacePlaced,
      alignOverlaps,
      stillStaticInStation,
      load: window.__OE3D__.state().session?.load,
    };
  });
  check(
    'station supports brush pose/yaw, surface placement, 5 non-overlapping alignments, and keeps physics off until driving',
    station &&
      stationVisible &&
      manualPlacement.emptyLoad === 0 &&
      manualPlacement.stationPhysicsOff &&
      manualPlacement.ok1 &&
      manualPlacement.brushPlacement.pose === 'stand' &&
      Math.abs(manualPlacement.brushPlacement.yaw - Math.PI) < 0.05 &&
      manualPlacement.nudged &&
      manualPlacement.offsetAfterNudge[0] > 0.1 &&
      manualPlacement.poseChanged &&
      manualPlacement.yawRotated &&
      manualPlacement.ok2 &&
      manualPlacement.swapped &&
      manualPlacement.surfacePlaced &&
      manualPlacement.alignOverlaps.every((n) => n === 0) &&
      manualPlacement.stillStaticInStation &&
      manualPlacement.load === 3,
    JSON.stringify(manualPlacement),
  );
  await page.evaluate(() => window.__OE3D__.selectSlot('slot_t1_01'));
  await page.click('[data-action="station-tools"]');
  const offsetX = () => page.evaluate(() => window.__OE3D__.app.session.sim.getPlacement('slot_t1_01').offset[0]);
  const beforeNudge = await offsetX();
  await page.click('[data-action="nudge"][data-dx="0.08"]');
  const afterNudge = await offsetX();
  await page.keyboard.press('Escape');
  check('drawer moves a selected passenger and Escape returns to station', afterNudge > beforeNudge &&
    await page.$eval('#station-drawer', (el) => el.hidden), `x ${beforeNudge} -> ${afterNudge}`);
  await new Promise((r) => setTimeout(r, 250));
  const wobbleRes = await page.evaluate(() => {
    const preview = window.__OE3D__.wobbleTest();
    return {
      verdict: preview?.verdict ?? '',
      physicsOff: window.__OE3D__.app.session?.sim.physicsActive === false,
      wobbleBtn: !!document.querySelector('[data-action="wobble-test"]'),
      quipText: document.querySelector('[data-ref="station-quip"]')?.textContent?.trim() ?? '',
    };
  });
  check(
    'v3.3 station wobble preview animates without enabling physics',
    wobbleRes.wobbleBtn && wobbleRes.verdict.length > 0 && wobbleRes.physicsOff && wobbleRes.quipText === wobbleRes.verdict,
    JSON.stringify(wobbleRes),
  );
  await page.screenshot({ path: join(QA_DIR, 'smoke_station.png') });

  await page.click('[data-action="station-tools"]');
  await page.click('[data-action="load-max"]');
  await page.click('[data-action="close-station-tools"]');
  await page.click('[data-action="depart"]');
  await new Promise((r) => setTimeout(r, 900));
  const driving = await page.evaluate(() => ({
    ...window.__OE3D__.state(),
    physicsActive: window.__OE3D__.app.session?.sim.physicsActive,
  }));
  check(
    'depart engages physics & driving',
    driving.session?.state === 'driving' && driving.session.z > 1 && driving.session.speed > 3 && driving.physicsActive === true,
    `state=${driving.session?.state} z=${driving.session?.z?.toFixed(1)} speed=${driving.session?.speed?.toFixed(1)} load=${driving.session?.load} physicsActive=${driving.physicsActive}`,
  );

  const info = await page.evaluate(() => window.__OE3D__.info());
  const bd = await page.evaluate(() => window.__OE3D__.breakdown());
  console.log('CALL BREAKDOWN', JSON.stringify(bd));
  check('draw calls <= 80', info.calls > 0 && info.calls <= 80, `calls=${info.calls}`);
  check('triangles <= 80k', info.triangles > 0 && info.triangles <= 80000, `tris=${info.triangles}`);
  await page.screenshot({ path: join(QA_DIR, 'smoke_driving.png') });

  const hornRes = await page.evaluate(() => {
    const first = window.__OE3D__.manualHorn();
    const second = window.__OE3D__.manualHorn();
    const btn = document.querySelector('[data-action="manual-horn"]');
    return {
      firstOk: first?.ok === true,
      secondBlocked: second?.ok === false && second?.reason === 'cooldown',
      hornBtnExists: !!btn,
      cd: window.__OE3D__.app.session?.manualHornCd ?? 0,
    };
  });
  check(
    'v3.3 active manual comedy horn fires with cooldown',
    hornRes.firstOk && hornRes.secondBlocked && hornRes.hornBtnExists && hornRes.cd > 3.5,
    JSON.stringify(hornRes),
  );

  await page.evaluate(() => window.__OE3D__.steerButton('right', true));
  await new Promise((r) => setTimeout(r, 700));
  await page.evaluate(() => window.__OE3D__.steerButton('right', false));
  const steered = await page.evaluate(() => window.__OE3D__.state().session.x);
  check('steering moves laterally', steered > 0.4, `x=${steered.toFixed(2)}`);

  await page.evaluate(() => window.__OE3D__.setVirtual('duck', true));
  const duckWait = await waitFor(
    () => page.evaluate(() => window.__OE3D__.app.session.sim.ducking === true),
    2500,
    50,
  );
  const duckInfo = await page.evaluate(() => ({
    ducking: window.__OE3D__.app.session.sim.ducking,
    virtual: window.__OE3D__.app.input.virtualDuck,
    lastInput: window.__OE3D__.app.lastInput,
    state: window.__OE3D__.app.session.state,
  }));
  await page.evaluate(() => window.__OE3D__.setVirtual('duck', false));
  check('duck virtual button', duckWait && duckInfo.ducking === true, JSON.stringify(duckInfo));

  await page.evaluate(() => window.__OE3D__.app.togglePause(true));
  const zBefore = await page.evaluate(() => window.__OE3D__.state().session.z);
  await new Promise((r) => setTimeout(r, 400));
  const pausedState = await page.evaluate(() => window.__OE3D__.state());
  check(
    'pause freezes run',
    pausedState.paused === true && Math.abs(pausedState.session.z - zBefore) < 0.001,
    `z ${zBefore.toFixed(2)} -> ${pausedState.session.z.toFixed(2)}`,
  );
  await page.evaluate(() => window.__OE3D__.app.togglePause(false));

  const coinsBefore = await page.evaluate(() => window.__OE3D__.state().profile.coins);
  await page.evaluate(() => window.__OE3D__.arriveNow());
  await new Promise((r) => setTimeout(r, 420));
  const unloading = await page.evaluate(async () => {
    const posterUrl = await window.__OE3D__.exportPoster();
    return {
      state: window.__OE3D__.state().session?.state,
      photos: window.__OE3D__.photos().length,
      photoOk: window.__OE3D__.photos()[0]?.dataUrl?.startsWith('data:image/jpeg') ?? false,
      photoVisible: !document.querySelector('#arrival-photo')?.hidden,
      headline: window.__OE3D__.photos()[0]?.tabloid?.headline ?? '',
      posterOk: typeof posterUrl === 'string' && posterUrl.startsWith('data:image/png') && posterUrl.length > 5000,
      posterBase64: typeof posterUrl === 'string' ? posterUrl.replace(/^data:image\/png;base64,/, '') : '',
    };
  });
  if (unloading.posterBase64) {
    writeFileSync(join(QA_DIR, 'smoke_poster.png'), Buffer.from(unloading.posterBase64, 'base64'));
  }
  await page.screenshot({ path: join(QA_DIR, 'smoke_photo.png') });
  check(
    'arrival triggers freeze-frame Polaroid & downloadable viral tabloid poster PNG',
    unloading.state === 'unloading' && unloading.photos >= 1 && unloading.photoOk && unloading.photoVisible && unloading.headline.length > 0 && unloading.posterOk,
    JSON.stringify({ state: unloading.state, photos: unloading.photos, headline: unloading.headline, posterOk: unloading.posterOk }),
  );

  const finished = await waitFor(
    () => page.evaluate(() => window.__OE3D__.state().mode === 'results'),
    5000,
  );
  const finalState = await page.evaluate(() => window.__OE3D__.state());
  const resultsVisible = await page.$eval('#screen-results', (el) => !el.hidden);
  const shareCheck = await page.evaluate(() => {
    const share = window.__OE3D__.challengeShare();
    return {
      hasBtn: !!document.querySelector('#screen-results [data-action="copy-challenge"]'),
      hasQuery: share?.query?.startsWith('?ch=1') ?? false,
      hasText: share?.text?.includes('热搜战书') ?? false,
    };
  });
  check(
    'results & profile progress + v3.3 challenge link share',
    finished &&
      resultsVisible &&
      finalState.profile.maxCompleted >= 1 &&
      finalState.profile.coins > coinsBefore &&
      shareCheck.hasBtn &&
      shareCheck.hasQuery &&
      shareCheck.hasText,
    `maxCompleted=${finalState.profile.maxCompleted} coins=${finalState.profile.coins} share=${JSON.stringify(shareCheck)}`,
  );
  await page.screenshot({ path: join(QA_DIR, 'smoke_results.png') });

  await page.evaluate(() => window.__OE3D__.startLevel(2, 'escooter'));
  await new Promise((r) => setTimeout(r, 400));
  const level2 = await page.evaluate(() => window.__OE3D__.state());
  check('level 2 unlocked & station', level2.session?.state === 'station', `level2 state=${level2.session?.state}`);

  // 多趟闭环：只送一半 → 回站补装 → 再送达
  await page.evaluate(() => window.__OE3D__.startLevel(1, 'escooter'));
  await waitFor(() => page.evaluate(() => window.__OE3D__.state().session?.state === 'station'), 5000);
  const tripBefore = await page.evaluate(() => {
    const s = window.__OE3D__.app.session;
    return { remaining: s.passengersRemaining, capacity: s.capacity, state: s.state };
  });
  await page.evaluate(() => {
    window.__OE3D__.setLoad(2);
    window.__OE3D__.depart();
  });
  await new Promise((r) => setTimeout(r, 600));
  await page.evaluate(() => window.__OE3D__.arriveNow());
  const backAtStation = await waitFor(
    () => page.evaluate(() => window.__OE3D__.state().session?.state === 'station'),
    8000,
  );
  const tripAfter = await page.evaluate(() => {
    const s = window.__OE3D__.app.session;
    return { remaining: s.passengersRemaining, load: s.sim.count, capacity: s.capacity, state: s.state };
  });
  check(
    'multi-trip return & reload',
    backAtStation &&
      tripAfter.state === 'station' &&
      tripAfter.remaining === tripBefore.remaining - 2 &&
      tripAfter.load === 0,
    `remaining ${tripBefore.remaining} -> ${tripAfter.remaining}, return empty load=${tripAfter.load}/${tripAfter.capacity}`,
  );

  // 无尽模式：解锁门禁 → 按需加载神牛 → 计时递减 → 到站回血 → 结算
  await page.evaluate(async () => {
    window.__OE3D__.app.profile.maxCompleted = 6;
    await window.__OE3D__.app.startEndless('escooter');
  });
  const endlessStation = await waitFor(
    () => page.evaluate(() => window.__OE3D__.state().session?.state === 'station'),
    5000,
  );
  const endless0 = await page.evaluate(() => ({
    endless: window.__OE3D__.app.endless,
    timeLeft: window.__OE3D__.app.session.timeLeft,
  }));
  await page.evaluate(() => {
    window.__OE3D__.setLoad(99);
    window.__OE3D__.depart();
  });
  await new Promise((r) => setTimeout(r, 1200));
  const endless1 = await page.evaluate(() => window.__OE3D__.app.session.timeLeft);
  await page.evaluate(() => window.__OE3D__.arriveNow());
  await new Promise((r) => setTimeout(r, 150));
  const endlessArrive = await page.evaluate(() => window.__OE3D__.app.session.timeLeft);
  const endlessBack = await waitFor(
    () => page.evaluate(() => window.__OE3D__.state().session?.state === 'station'),
    8000,
  );
  const endless2 = await page.evaluate(() => ({
    timeLeft: window.__OE3D__.app.session.timeLeft,
    trips: window.__OE3D__.app.session.trips,
  }));
  await page.evaluate(() => window.__OE3D__.finishNow());
  const endlessResults = await waitFor(
    () => page.evaluate(() => window.__OE3D__.state().mode === 'results'),
    5000,
  );
  check(
    'endless timer drains, arrival heals',
    endlessStation &&
      endless0.endless === true &&
      endless1 < endless0.timeLeft &&
      endlessArrive > endless1 + 5 &&
      endlessBack &&
      endless2.trips >= 1 &&
      endlessResults,
    `time ${endless0.timeLeft.toFixed(1)} -> ${endless1.toFixed(1)} -> ${endlessArrive.toFixed(1)} (station ${endless2.timeLeft.toFixed(1)}, trips=${endless2.trips})`,
  );

  // 18 人满挂皮卡：按需加载皮卡 GLB 并满足绘制预算（M3 满载同屏验证）
  await page.evaluate(async () => {
    window.__OE3D__.app.profile.maxCompleted = 18;
    await window.__OE3D__.startLevel(18, 'truck');
  });
  const pickupStation = await waitFor(
    () => page.evaluate(() => window.__OE3D__.state().session?.state === 'station'),
    6000,
  );
  await page.evaluate(() => {
    window.__OE3D__.setLoad(99);
    window.__OE3D__.depart();
  });
  await new Promise((r) => setTimeout(r, 900));
  const pickupRun = await page.evaluate(() => ({
    load: window.__OE3D__.app.session.sim.count,
    capacity: window.__OE3D__.app.session.capacity,
    state: window.__OE3D__.app.session.state,
    ...window.__OE3D__.info(),
  }));
  const pickupBreakdown = await page.evaluate(() => window.__OE3D__.breakdown());
  console.log('PICKUP BREAKDOWN', JSON.stringify(pickupBreakdown));
  await page.screenshot({ path: join(QA_DIR, 'smoke_pickup18.png') });
  check(
    'pickup 18 riders within budget',
    pickupStation &&
      pickupRun.state === 'driving' &&
      pickupRun.load === 18 &&
      pickupRun.calls <= 80 &&
      pickupRun.triangles <= 70000,
    JSON.stringify(pickupRun),
  );

  const cadence = await page.evaluate(async () => {
    const hooks = window.__OE3D__;
    const gl = hooks.app.renderer.getContext();
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const times = [];
    let calls = 0, triangles = 0, minLoad = hooks.app.session.loadCount;
    for (let i = 0; i <= 120; i += 1) {
      times.push(await new Promise(requestAnimationFrame));
      const info = hooks.info();
      calls = Math.max(calls, info.calls);
      triangles = Math.max(triangles, info.triangles);
      minLoad = Math.min(minLoad, hooks.app.session.loadCount);
    }
    const intervals = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
    return { renderer, minLoad, calls, triangles, fps: 120000 / (times[120] - times[0]), p95Ms: intervals[113] };
  });
  check('18-rider driving cadence and peak geometry over 120 frames', cadence.minLoad === 18 &&
    Math.round(cadence.fps) >= 60 && cadence.p95Ms <= 18 && cadence.calls <= 80 && cadence.triangles <= 70000,
    JSON.stringify(cadence));

  // 移除道路碰撞变量，走实际驾驶输入验证持续顶墙不会甩掉外挂。
  const turnStart = await page.evaluate(() => {
    const session = window.__OE3D__.app.session;
    session.track.entities = [];
    return session.elapsed;
  });
  await page.keyboard.down('ArrowRight');
  const held = await waitFor(() => page.evaluate(
    (start) => window.__OE3D__.app.session.elapsed >= start + 3.6, turnStart), 15000);
  const wall = await page.evaluate(() => {
    const s = window.__OE3D__.app.session;
    return { load: s.sim.count, dropped: s.dropped, x: s.x, bound: s.track.roadHalfWidth - 0.15,
      vx: s.vx, latAccel: s.sim.latAccel };
  });
  await page.keyboard.up('ArrowRight');
  check('holding the guardrail keeps all 18 riders', held && wall.load === 18 && wall.dropped === 0 &&
    Math.abs(wall.x - wall.bound) < 0.01 && wall.vx === 0 && Math.abs(wall.latAccel) < 0.1, JSON.stringify(wall));

  for (const save of [true, false]) {
    const grip = await page.evaluate(async (save) => {
      const hooks = window.__OE3D__, app = hooks.app;
      await hooks.startLevel(18, 'tuktuk');
      const s = app.session, id = 'slot_t3_left_01';
      s.placeSlot('slot_t1_01', { archetype: 'normal' });
      s.placeSlot(id, { archetype: 'normal', pose: 'cling' });
      app.departNow();
      s.speed = 18;
      s.track.entities = [{ id: 9, type: 'banana_slick', kind: 'obstacle', x: -0.05, z: 0.4, w: 2, l: 1 }];
      for (let i = 0; i < 90 && s.sim.stateOf(id) !== 'grace'; i++) s.update(1 / 60);
      app.visual(1 / 60);
      const marked = app.crowd.m.gripMark.count;
      const text = () => document.querySelector('[data-ref="stunt-banner"]').textContent;
      const warning = document.querySelector('[data-ref="warning"]');
      const prompt = warning.classList.contains('on') ? warning.textContent : '';
      const before = s.coins;
      for (let i = 0; i < 46; i++) s.update(1 / 60, { duck: save });
      return { marked, prompt, aboard: s.sim.isOccupied(id), reward: s.coins - before, savedText: text(),
        lossText: document.querySelector('[data-ref="floaters"]').textContent };
    }, save);
    const outcome = save ? grip.aboard && grip.reward === 15 && grip.savedText.includes('惊险捞回')
      : !grip.aboard && grip.reward === 0 && !grip.savedText.includes('惊险捞回') && grip.lossText.includes('打滑甩飞');
    check(save ? 'warning marker and rescue award on duck' : 'ignoring warning shows the cause of the fall',
      grip.marked > 0 && grip.prompt.includes('抓不住啦') && outcome, JSON.stringify(grip));
  }

  // 非模拟模式实机验证：同样满挂高速急转弯，车身保持水平且 0 掉落
  await page.evaluate(async () => {
    await window.__OE3D__.startLevel(18, 'truck');
    window.__OE3D__.setPhysicsMode('static');
    window.__OE3D__.setLoad(99);
    window.__OE3D__.depart();
    window.__OE3D__.app.session.track.entities = [];
    window.__OE3D__.steerButton('right', true);
  });
  await new Promise((r) => setTimeout(r, 1200));
  const staticCheck = await page.evaluate(() => {
    window.__OE3D__.steerButton('right', false);
    const s = window.__OE3D__.app.session;
    const out = {
      physicsMode: s.physicsMode,
      physicsActive: s.sim.physicsActive,
      load: s.sim.count,
      dropped: s.dropped,
      roll: s.sim.roll,
    };
    window.__OE3D__.setPhysicsMode('physics');
    return out;
  });
  check(
    'non-simulated mode keeps formation static during hard turns',
    staticCheck.physicsMode === 'static' &&
      staticCheck.physicsActive === false &&
      staticCheck.load === 18 &&
      staticCheck.dropped === 0 &&
      Math.abs(staticCheck.roll) < 1e-4,
    JSON.stringify(staticCheck),
  );

  // 构造最重表现组合，沿整条 S18 用当前相机和实际 WebGL 渲染器读回预算。
  const stress = await page.evaluate(async () => {
    const hooks = window.__OE3D__, app = hooks.app;
    await hooks.startLevel(18, 'truck');
    hooks.setLoad(99);
    hooks.depart();
    const s = app.session;
    for (const id of s.sim.occupied) s.sim.gripState.set(id, 'grace');
    s.balloonTimer = s.bungeeTimer = s.magnetTimer = 4;
    s.hornWaveTimer = 0.375;
    s.speed = 20;
    let calls = 0, triangles = 0, samples = 0, peakAt = 0;
    for (let z = 0; z < s.track.length; z += 5) {
      s.z = z;
      app.rig.snap(app._cameraPose(s.getVehiclePose()));
      app.visual(1 / 60);
      app.renderer.render(app.scene, app.camera);
      const info = hooks.info();
      if (info.calls > calls) { calls = info.calls; peakAt = z; }
      triangles = Math.max(triangles, info.triangles);
      samples++;
    }
    return { samples, calls, triangles, peakAt, marks: app.crowd.m.gripMark.count,
      waves: app.vehicleView.buffFx.hornWave.count };
  });
  check('S18 combined effects stay within budget along the course', stress.samples >= 100 && stress.marks === 18 &&
    stress.waves === 2 && stress.calls <= 80 && stress.triangles <= 70000, JSON.stringify(stress));

  const landing = await page.evaluate(async () => {
    const hooks = window.__OE3D__, app = hooks.app;
    await hooks.startLevel(1, 'escooter');
    const s = app.session;
    s.placeSlot('slot_t1_01', { pose: 'stand' });
    app.departNow();
    s.track.entities = [];
    s.update(1 / 60, { jump: true });
    const jumped = !s.grounded;
    for (let i = 0; i < 120 && !s.grounded; i++) s.update(1 / 60);
    const triggered = app.crowd.landingAge === 0;
    const heights = [];
    for (let i = 0; i < 36; i++) {
      s.update(1 / 60);
      app.visual(1 / 60);
      const bone = app.vehicleView.root.matrix.clone();
      const heads = app.crowd.m.head;
      const riderIndex = heads.userData.stationOwners.slice(0, heads.count).findIndex(rider => rider?.slotId === 'slot_t1_01');
      if (riderIndex < 0) throw new Error('落地中的乘客缺少头部实例');
      heads.getMatrixAt(riderIndex, bone);
      bone.premultiply(app.vehicleView.getChassisMatrix().clone().invert());
      heights.push(bone.elements[13]);
    }
    const cam = app.rig.desired(app._cameraPose(s.getVehiclePose()));
    return { jumped, triggered, load: s.sim.count, low: Math.min(...heights.slice(0, 10)),
      rebound: Math.max(...heights.slice(10, 22)), settled: heights.at(-1),
      textured: !!app.scene.getObjectByName('asphalt')?.material.map, cameraHeight: cam.y - s.y, distance: s.z - cam.z };
  });
  check('flat jump keeps rider and shows compression, rebound and textured chase view', landing.jumped &&
    landing.triggered && landing.load === 1 && landing.low < landing.settled - 0.08 &&
    landing.rebound > landing.settled + 0.035 && landing.textured && landing.cameraHeight < 3.3 &&
    landing.distance < 8, JSON.stringify(landing));

  // 连续 10 局：JS 堆 / 几何体 / 纹理不得持续增长
  await page.evaluate(() => window.gc?.());
  const memBefore = await page.evaluate(() => {
    window.gc?.();
    return {
      heap: performance.memory?.usedJSHeapSize ?? 0,
      geo: window.__OE3D__.info().geometries,
      tex: window.__OE3D__.info().textures,
    };
  });
  let roundsOk = true;
  for (let i = 0; i < 10; i += 1) {
    await page.evaluate(() => window.__OE3D__.startLevel(1, 'escooter'));
    const atStation = await waitFor(
      () => page.evaluate(() => window.__OE3D__.state().session?.state === 'station'),
      5000,
    );
    if (!atStation) {
      roundsOk = false;
      break;
    }
    await page.evaluate(() => {
      window.__OE3D__.setLoad(99);
      window.__OE3D__.depart();
    });
    await new Promise((r) => setTimeout(r, 500));
    await page.evaluate(() => window.__OE3D__.arriveNow());
    const roundDone = await waitFor(
      () => page.evaluate(() => window.__OE3D__.state().mode === 'results'),
      6000,
    );
    if (!roundDone) {
      roundsOk = false;
      break;
    }
  }
  await page.evaluate(() => window.gc?.());
  await new Promise((r) => setTimeout(r, 250));
  const memAfter = await page.evaluate(() => {
    window.gc?.();
    return {
      heap: performance.memory?.usedJSHeapSize ?? 0,
      geo: window.__OE3D__.info().geometries,
      tex: window.__OE3D__.info().textures,
    };
  });
  const heapGrowthMB = (memAfter.heap - memBefore.heap) / (1024 * 1024);
  check(
    '10 rounds memory stable',
    roundsOk && heapGrowthMB < 24 && memAfter.geo - memBefore.geo < 80 && memAfter.tex - memBefore.tex <= 8,
    `heap ${(memBefore.heap / 1048576).toFixed(1)} -> ${(memAfter.heap / 1048576).toFixed(1)} MB (Δ${heapGrowthMB.toFixed(1)}), geo ${memBefore.geo}->${memAfter.geo}, tex ${memBefore.tex}->${memAfter.tex}, roundsOk=${roundsOk}`,
  );

  // 商店：购买扣币一次、重复购买仅装备不重复扣费
  await page.evaluate(() => window.__OE3D__.app.enterMenu(false));
  await new Promise((r) => setTimeout(r, 250));
  const coinsBase = await page.evaluate(() => window.__OE3D__.app.profile.coins);
  await page.evaluate(() => window.__OE3D__.app.buy('horns', 'indian'));
  const buy1 = await page.evaluate(() => ({
    coins: window.__OE3D__.app.profile.coins,
    owned: window.__OE3D__.app.profile.cosmetics.ownedHorns,
    horn: window.__OE3D__.app.profile.cosmetics.horn,
  }));
  await page.evaluate(() => window.__OE3D__.app.buy('horns', 'indian'));
  const buy2 = await page.evaluate(() => window.__OE3D__.app.profile.coins);
  check(
    'shop purchase & equip once',
    buy1.owned.includes('indian') && buy1.horn === 'indian' && buy1.coins === coinsBase - 120 && buy2 === buy1.coins,
    `coins ${coinsBase} -> ${buy1.coins} -> ${buy2}, owned=${buy1.owned.join(',')}`,
  );
  await page.evaluate(() => document.querySelector('[data-action="tab"][data-id="garage"]')?.click());
  await new Promise((r) => setTimeout(r, 300));
  await page.screenshot({ path: join(QA_DIR, 'smoke_shop.png') });

  await page.evaluate(() => window.__OE3D__.app.enterMenu(true));
  await new Promise((r) => setTimeout(r, 300));
  const menu = await page.evaluate(() => window.__OE3D__.state().mode);
  check('return to level select', menu === 'menu');

  // 手机竖屏：触控层可见、无横向溢出、可跑单
  const mobile = await browser.newPage();
  mobile.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`mobile console: ${msg.text()}`);
  });
  mobile.on('pageerror', (err) => errors.push(`mobile pageerror: ${err.message}`));
  await mobile.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await mobile.goto(URL, { waitUntil: 'networkidle0', timeout: 30000 });
  await waitFor(() => mobile.evaluate(() => !!window.__GAME_READY__), 15000);
  await checkTitleView(mobile);
  await mobile.screenshot({ path: join(QA_DIR, 'mobile_title.png') });
  await mobile.tap('[data-action="play"]');
  await mobile.screenshot({ path: join(QA_DIR, 'mobile_routes.png') });
  await mobile.tap('[data-action="start-level"][data-id="1"]');
  await checkStationView(mobile);
  await mobile.screenshot({ path: join(QA_DIR, 'mobile_station.png') });
  await mobile.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await checkStationView(mobile);
  await mobile.screenshot({ path: join(QA_DIR, 'landscape_station.png') });
  await mobile.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await mobile.tap('[data-action="station-tools"]');
  await mobile.tap('[data-action="load-max"]');
  await mobile.tap('[data-action="close-station-tools"]');
  await mobile.tap('[data-action="depart"]');
  await mobile.tap('[data-action="manual-horn"]');
  await new Promise((r) => setTimeout(r, 700));
  const mobileUi = await mobile.evaluate(() => {
    const tc = document.querySelector('.touch-controls');
    const right = document.querySelector('[data-ctl="right"]');
    const bar = document.querySelector('.hud-bar');
    const horn = document.querySelector('[data-action="manual-horn"]').getBoundingClientRect();
    const overlapsHorn = [...document.querySelectorAll('[data-ctl]')].some((button) => {
      const r = button.getBoundingClientRect();
      return horn.left < r.right && r.left < horn.right && horn.top < r.bottom && r.top < horn.bottom;
    });
    return {
      touchClass: document.body.classList.contains('touch'),
      display: tc ? getComputedStyle(tc).display : 'missing',
      btnW: right ? right.getBoundingClientRect().width : 0,
      hornReachable: horn.left > innerWidth / 2 && !overlapsHorn && window.__OE3D__.app.session.manualHornCd > 0,
      barRight: bar ? bar.getBoundingClientRect().right : 0,
      loadText: document.querySelector('[data-ref="hud-load"]')?.textContent?.trim() ?? '',
      overflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
      state: window.__OE3D__.state().session?.state,
    };
  });
  await mobile.screenshot({ path: join(QA_DIR, 'smoke_mobile.png') });
  check(
    'mobile portrait touch layout',
    mobileUi.touchClass &&
      mobileUi.display === 'flex' &&
      mobileUi.btnW >= 60 &&
      mobileUi.hornReachable &&
      mobileUi.barRight <= 390 &&
      mobileUi.loadText.startsWith('5') &&
      mobileUi.overflow &&
      mobileUi.state === 'driving',
    JSON.stringify(mobileUi),
  );
  await mobile.close();

  await page.evaluate(() => window.__OE3D__.app.enterMenu(false));
  await page.click('[data-action="play"]');
  await page.click('[data-action="start-level"][data-id="1"]');
  const trips = [];
  while (trips.length < 5 && await page.$eval('#screen-station', (el) => !el.hidden)) {
    await page.click('[data-action="station-tools"]');
    await page.click('[data-action="load-max"]');
    await page.click('[data-action="close-station-tools"]');
    await page.click('[data-action="depart"]');
    await page.keyboard.down('s');
    let steeringKey = null;
    let laneChanges = 0;
    try {
      // 只读取道路位置选择可通行车道。实际移动全部通过浏览器键盘事件。
      const deadline = Date.now() + 60000;
      while (Date.now() < deadline) {
        const command = await page.evaluate(() => {
          const s = window.__OE3D__.app.session;
          if (s.state !== 'driving') return 'arrived';
          const traffic = s.track.entities.filter((e) => e.active !== false && e.kind !== 'pickup'
            && e.z > s.z - 4 && e.z < s.z + 27);
          const lanes = [-s.track.laneWidth, 0, s.track.laneWidth].sort((a, b) => Math.abs(a - s.x) - Math.abs(b - s.x));
          const lane = lanes.find((x) => traffic.every((e) => Math.abs(e.x - x) > 1.95));
          if (lane == null || Math.abs(lane - s.x) < 0.4) return null;
          return lane < s.x ? 'ArrowLeft' : 'ArrowRight';
        });
        if (command === 'arrived') break;
        if (command !== steeringKey) {
          if (steeringKey) await page.keyboard.up(steeringKey);
          if (command) { await page.keyboard.down(command); laneChanges++; }
          steeringKey = command;
        }
        await new Promise((done) => setTimeout(done, 90));
      }
      await page.waitForFunction(() => ['station', 'results'].includes(window.__OE3D__.app.session?.state),
        { timeout: 6000 });
    } finally {
      if (steeringKey) await page.keyboard.up(steeringKey);
      await page.keyboard.up('s');
    }
    trips.push(await page.evaluate((laneChanges) => {
      const s = window.__OE3D__.app.session;
      return { state: s.state, delivered: s.delivered, remaining: s.passengersRemaining, elapsed: s.elapsed, laneChanges };
    }, laneChanges));
  }
  const end = trips.at(-1);
  check('S1 played from title through the finish using only player controls',
    end?.state === 'results' && end?.remaining === 0 && end?.delivered === 5 && end?.elapsed > 5 &&
      trips.some((trip) => trip.laneChanges > 0), JSON.stringify(trips));

  await page.evaluate(async () => {
    await window.__OE3D__.startLevel(1, 'escooter');
    window.__OE3D__.setLoad(0);
  });
  await page.waitForFunction(() => window.__OE3D__.app.crowd.m.head.count > 0);
  await page.screenshot({ path: join(QA_DIR, 'model_ground_queue.png') });

  const modelMotion = await page.evaluate(async () => {
    const app = window.__OE3D__.app;
    app.profile.maxCompleted = 18;
    app.profile.cosmetics.paint = 'rosa';
    await app.startCampaign(7, 'tuktuk');
    const view = app.vehicleView;
    const initial = view.model.wheels[0].spin.rotation.x;
    view.setPose({ ...app.session.getVehiclePose(), speed: 12, steer: 0.8 }, 0.05);
    return {
      hasChassis: !!view.model.chassis.getObjectByName('body_chassis'),
      wheels: view.model.wheels.length === 3,
      spun: view.model.wheels[0].spin.rotation.x !== initial,
      steered: view.model.wheels[0].pivot.rotation.y > 0,
      repaint: view.model.paintColor?.toLowerCase() === '#ff8fb1',
    };
  });
  check(
    'procedural tuktuk front wheel steers/spins with custom paint',
    Object.values(modelMotion).every(Boolean),
    JSON.stringify(modelMotion),
  );
  const cowHop = await page.evaluate(() => {
    const app = window.__OE3D__.app;
    app.setLoad(99);
    app.departNow();
    const s = app.session;
    const cow = s.track.entities.find((entity) => entity.type === 'cow');
    if (!cow) return null;
    s.track.entities = [cow];
    s.z = cow.z - 10;
    s.x = cow.x + (cow.x < 0 ? 2.4 : -2.4);
    const from = cow.x;
    const horn = window.__OE3D__.manualHorn();
    const startX = cow.x;
    for (let i = 0; i < 12; i++) s.update(1 / 60);
    app.rig.snap(app._cameraPose(s.getVehiclePose()));
    app.visual(1 / 60);
    const mesh = app.trackView.packs.sacredCow.mesh;
    const matrix = mesh.matrix.clone();
    mesh.getMatrixAt(0, matrix);
    app.paused = true;
    return { from, startX, midX: cow.x, renderX: matrix.elements[12], renderY: matrix.elements[13],
      cowCount: mesh.count, nudged: horn.cowsNudged, waves: app.vehicleView.buffFx.hornWave.count };
  });
  check('horn emits two rings as the visible cow hops with its collider', cowHop?.cowCount === 1 &&
    cowHop.nudged === 1 && cowHop.startX === cowHop.from && Math.abs(cowHop.midX - cowHop.from) > 0.05 &&
    Math.abs(cowHop.renderX - cowHop.midX) < 0.001 && cowHop.renderY > 0.25 && cowHop.waves === 2, JSON.stringify(cowHop));
  await page.screenshot({ path: join(QA_DIR, 'model_cow.png') });

  // 用同一驾驶机位采三段街景，同时覆盖旧天球半径以外的长路线。
  for (const [id, vehicle, zone, z] of [
    [1, 'escooter', 'market', 19], [4, 'moto', 'market', 29], [7, 'tuktuk', 'spice', 55], [13, 'truck', 'coast', 22],
    [18, 'truck', 'coast', 445],
  ]) {
    const district = await page.evaluate(async ({ id, vehicle, z }) => {
      const hooks = window.__OE3D__, app = hooks.app;
      app.profile.maxCompleted = 18;
      await hooks.startLevel(id, vehicle);
      hooks.setLoad(3);
      hooks.depart();
      const s = app.session;
      s.z = z;
      s.speed = 16;
      app.paused = true;
      app.rig.snap(app._cameraPose(s.getVehiclePose()));
      app.visual(1 / 60);
      app.renderer.render(app.scene, app.camera);
      return { mode: s.state, vehicle: app.vehicleView.vehicleDef.id, z: s.z, theme: app.ctx.sky.material.uniforms.district.value,
        groundY: app.ctx.ground.position.y, calls: hooks.info().calls, triangles: hooks.info().triangles };
    }, { id, vehicle, z });
    check(`S${id} ${zone} draws its district in the chase camera`, district.mode === 'driving' &&
      district.vehicle === vehicle && district.z === z && district.theme === Math.min(2, Math.floor((id - 1) / 6)) &&
      (zone === 'coast' ? district.groundY < -5 : Math.abs(district.groundY) < 0.1) &&
      district.calls <= 80 && district.triangles <= 80000, JSON.stringify(district));
    await page.screenshot({ path: join(QA_DIR, `district_s${id}.png`) });
  }

  const skyProbe = await page.evaluate(() => {
    const { camera, ctx, renderer, scene } = window.__OE3D__.app;
    const position = camera.position.clone(), rotation = camera.quaternion.clone();
    const objects = scene.children.map((object) => [object, object.visible]);
    const gl = renderer.getContext();
    function sample(z) {
      camera.position.set(0, 2, z);
      camera.lookAt(0, 2, z + 1);
      renderer.render(scene, camera);
      return [0.53, 0.90].map((fraction) => {
        const rgba = new Uint8Array(4);
        gl.readPixels(Math.floor(gl.drawingBufferWidth / 2), Math.floor(gl.drawingBufferHeight * fraction),
          1, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
        return Array.from(rgba).slice(0, 3);
      });
    }
    try {
      for (const [object] of objects) object.visible = object === ctx.sky;
      return { start: sample(0), far: sample(445) };
    } finally {
      for (const [object, visible] of objects) object.visible = visible;
      camera.position.copy(position);
      camera.quaternion.copy(rotation);
      renderer.render(scene, camera);
    }
  });
  const pixelDistance = (a, b) => Math.max(...a.map((channel, i) => Math.abs(channel - b[i])));
  check('sky gradient remains visible and anchored after travelling 445 m',
    pixelDistance(...skyProbe.start) > 32 && skyProbe.start.every((rgb, i) =>
      pixelDistance(rgb, skyProbe.far[i]) <= 2), JSON.stringify(skyProbe));

  await page.evaluate(() => window.__OE3D__.app.enterMenu(false));
  await verifyBoardingTrip(page);
  check('release boarding and driving flow on the candidate build', true);
  const editor = await verifyStationEditor(browser, URL, QA_DIR);
  check('station passenger picking, gizmos, camera, comparison, four fixed drivers and touch editing', true, JSON.stringify(editor));
  check('zero GLB/WASM requests throughout full session', binaryAssetRequests.length === 0, `count=${binaryAssetRequests.length}`);
  check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  if (errors.length) {
    writeFileSync(join(QA_DIR, 'smoke_errors.log'), errors.join('\n'));
  }
} catch (err) {
  console.error('SMOKE CRASH:', err);
  results.push({ name: 'smoke run', ok: false, detail: String(err) });
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server?.exitCode === null && server.signalCode === null) {
    const exited = once(server, 'exit');
    server.kill();
    await exited;
  }
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} smoke checks passed`);
writeFileSync(join(QA_DIR, 'smoke_report.json'), JSON.stringify(results, null, 2));
process.exit(failed.length ? 1 : 0);
