// 浏览器冒烟测试：构建体积、真实 WebGL 渲染、装车→发车→驾驶→结算、暂停/转向、渲染预算。
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { statSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { editBoardingRoom, openBoardingRoom, verifyDriverRig } from './boarding_room_flow.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const QA_DIR = resolve(process.env.OE3D_QA_DIR || join(ROOT, 'tests'));
mkdirSync(QA_DIR, { recursive: true });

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
  const dir = join(ROOT, 'dist');
  let total = 0;
  const files = [];
  const walk = (d) => {
    for (const name of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, name.name);
      if (name.isDirectory()) walk(p);
      else {
        const s = statSync(p).size;
        total += s;
        files.push({ file: p.replace(ROOT, ''), kb: +(s / 1024).toFixed(1) });
      }
    }
  };
  walk(dir);
  return { totalKB: +(total / 1024).toFixed(1), files };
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

let server;
let browser;
try {
  const dist = distSize();
  const hasGlbOrWasm = dist.files.some((f) => /\.(glb|gltf|wasm)$/i.test(f.file));
  check(
    'bundle < 1MB with zero GLB/WASM assets',
    dist.totalKB < 1024 && !hasGlbOrWasm,
    `${dist.totalKB} KB (${dist.files.map((f) => f.file).join(', ')})`,
  );
  const port = await findLocalPort();
  const base = process.env.OE3D_BASE || '/';
  const previewUrl = `http://127.0.0.1:${port}${base}`;

  const previewArgs = [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview',
    '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--base', base];
  server = spawn(
    process.execPath,
    previewArgs,
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] },
  );
  let previewOutput = '';
  server.stdout.on('data', (data) => { previewOutput += data.toString().replace(/\x1b\[[0-9;]*m/g, ''); });
  console.log(`Project Vite preview pid=${server.pid} url=${previewUrl}`);
  const up = await waitFor(() => previewOutput.includes(previewUrl) && server.exitCode === null, 10000);
  if (!up) throw new Error('vite preview did not start');

  browser = await puppeteer.launch({
    executablePath: findBrowser(),
    headless: 'new',
    args: [
      '--no-sandbox',
      '--enable-unsafe-swiftshader',
      '--use-gl=angle',
      '--use-angle=swiftshader',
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

  const bootStart = Date.now();
  await page.goto(previewUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
  const ready = await waitFor(() => page.evaluate(() => !!window.__GAME_READY__), 15000);
  const bootMs = Date.now() - bootStart;
  check('game boots (__GAME_READY__)', ready);
  check('instant pure-primitive cold boot < 2.0s with 0 GLB/WASM fetches', ready && bootMs < 2000 && binaryAssetRequests.length === 0, `${bootMs} ms, binaryReqs=${binaryAssetRequests.length}`);
  await page.screenshot({ path: join(QA_DIR, 'smoke_title.png') });

  const titleVisible = await page.$eval('#screen-title', (el) => !el.hidden);
  check('title screen visible', titleVisible);
  const creditsUrl = await page.$eval('#screen-title a[href$="asset-credits.html"]', (link) => link.href);
  const expectedCreditsUrl = new URL('asset-credits.html', previewUrl);
  const credits = await fetch(expectedCreditsUrl);
  check('asset credits available under the game route',
    creditsUrl === expectedCreditsUrl.href && credits.ok && (await credits.text()).includes('Three.js'));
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

  await openBoardingRoom(page);
  await page.screenshot({ path: join(QA_DIR, 'driver_station.png') });
  await editBoardingRoom(page, {
    capture: () => page.screenshot({ path: join(QA_DIR, 'boarding_desktop.png') }),
  });
  check('desktop boarding room: canvas placement, position, four poses, five formations', true);
  await page.click('#screen-station [data-action="load-clear"]');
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
      manualPlacement.offsetAfterNudge[0] - manualPlacement.brushPlacement.offset[0] > 0.06 &&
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
  await new Promise((r) => setTimeout(r, 250));
  await page.screenshot({ path: join(QA_DIR, 'smoke_station.png') });

  await page.evaluate(() => {
    window.__OE3D__.setLoad(99);
    window.__OE3D__.depart();
  });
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

  await page.evaluate(() => window.__OE3D__.steerButton('right', true));
  await new Promise((r) => setTimeout(r, 700));
  await page.evaluate(() => window.__OE3D__.steerButton('right', false));
  const steered = await page.evaluate(() => window.__OE3D__.state().session.x);
  check('steering right moves to the right in the chase view', steered < -0.4, `x=${steered.toFixed(2)}`);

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
  const unloading = await page.evaluate(() => ({
    state: window.__OE3D__.state().session?.state,
    photos: window.__OE3D__.photos().length,
    photoOk: window.__OE3D__.photos()[0]?.dataUrl?.startsWith('data:image/jpeg') ?? false,
    photoVisible: !document.querySelector('#arrival-photo')?.hidden,
  }));
  await page.screenshot({ path: join(QA_DIR, 'smoke_photo.png') });
  check(
    'arrival triggers freeze-frame Polaroid snapshot',
    unloading.state === 'unloading' && unloading.photos >= 1 && unloading.photoOk && unloading.photoVisible,
    JSON.stringify(unloading),
  );

  const finished = await waitFor(
    () => page.evaluate(() => window.__OE3D__.state().mode === 'results'),
    5000,
  );
  const finalState = await page.evaluate(() => window.__OE3D__.state());
  const resultsVisible = await page.$eval('#screen-results', (el) => !el.hidden);
  check(
    'results & profile progress',
    finished &&
      resultsVisible &&
      finalState.profile.maxCompleted >= 1 &&
      finalState.profile.coins > coinsBefore,
    `maxCompleted=${finalState.profile.maxCompleted} coins=${finalState.profile.coins}`,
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

  // 18 人满挂皮卡：司机留在驾驶位，同时检查绘制预算。
  await page.evaluate(async () => {
    window.__OE3D__.app.profile.maxCompleted = 18;
    await window.__OE3D__.startLevel(18, 'truck');
  });
  const pickupStation = await waitFor(
    () => page.evaluate(() => window.__OE3D__.state().session?.state === 'station'),
    6000,
  );
  await verifyDriverRig(page);
  await page.screenshot({ path: join(QA_DIR, 'driver_pickup.png') });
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
      pickupRun.triangles <= 80000,
    JSON.stringify(pickupRun),
  );

  // 清空这一段的障碍，用实际按键隔离转向外摆。
  await page.evaluate(() => {
    const hooks = window.__OE3D__;
    const session = hooks.app.session;
    session.track.entities = [];
    const reportDetach = session.listeners.onDetach;
    hooks.turnDetach = null;
    session.listeners.onDetach = (event) => {
      if (event.reason === 'centrifugal' && !hooks.turnDetach) {
        hooks.turnDetach = { warning: event.warningSeconds, impulse: event.impulse, identity: event.identity?.id };
      }
      reportDetach(event);
    };
  });
  const stageTurn = () => page.evaluate(() => {
    const session = window.__OE3D__.app.session;
    session.x = session.track.roadHalfWidth - 0.38;
    session.vx = 0;
  });
  const seesLeftWarning = () => page.waitForFunction(() => {
    const banner = document.querySelector('.warning-banner.on');
    return banner?.textContent.includes('左侧外摆') && window.__OE3D__.app.items.some((item) => item.flag > 0.25);
  }, { timeout: 8000 });
  await page.waitForFunction(() => window.__OE3D__.app.session.speed >= 17, { timeout: 10000 });
  await stageTurn();
  await page.keyboard.down('d');
  await seesLeftWarning();
  await page.keyboard.up('d');
  const releasedAt = await page.evaluate(() => window.__OE3D__.app.session.elapsed);
  await page.waitForFunction((elapsed) => window.__OE3D__.app.session.elapsed >= elapsed + 0.8,
    { timeout: 7000 }, releasedAt);
  check('easing off after a visible warning keeps all 18 aboard', await page.evaluate(() => {
    const { session } = window.__OE3D__.app;
    return session.dropped === 0 && session.sim.count === 18 && session.getHud().gripWarning === null;
  }));

  await stageTurn();
  await page.keyboard.down('d');
  await seesLeftWarning();
  await page.screenshot({ path: join(QA_DIR, 'grip_warning.png') });
  await page.waitForFunction(() => window.__OE3D__.turnDetach !== null, { timeout: 7000 });
  await page.keyboard.up('d');
  const detachRun = await page.evaluate(() => {
    const { app, turnDetach } = window.__OE3D__;
    const s = app.session;
    const start = app.vehicleView.root.position.clone();
    const projectedDrop = start.clone();
    projectedDrop.x += turnDetach.impulse.x;
    return {
      load: s.sim.count,
      dropped: s.dropped,
      event: turnDetach,
      tumble: app.tumble.some((item) => item.identity.id === turnDetach.identity && item.vx > 0),
      screenLeft: projectedDrop.project(app.camera).x < start.project(app.camera).x,
      causeOnScreen: document.querySelector('.floaters')?.textContent.includes('左侧外摆脱手'),
    };
  });
  await page.screenshot({ path: join(QA_DIR, 'smoke_detach.png') });
  await verifyDriverRig(page);
  check(
    'hard turn shows warning then sheds the exposed rider with a matching cue',
    detachRun.load < 18 && detachRun.dropped > 0 && detachRun.event?.warning >= 0.38
      && detachRun.screenLeft && detachRun.tumble && detachRun.causeOnScreen,
    JSON.stringify(detachRun),
  );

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
  await mobile.goto(previewUrl, { waitUntil: 'networkidle0', timeout: 30000 });
  await waitFor(() => mobile.evaluate(() => !!window.__GAME_READY__), 15000);
  await openBoardingRoom(mobile, true);
  await editBoardingRoom(mobile, {
    touch: true,
    capture: () => mobile.screenshot({ path: join(QA_DIR, 'boarding_mobile.png') }),
  });
  check('portrait boarding room: touch placement and formation controls', true);
  await mobile.tap('#screen-station [data-action="load-max"]');
  await mobile.tap('#screen-station [data-action="depart"]:not([disabled])');
  await new Promise((r) => setTimeout(r, 700));
  const mobileUi = await mobile.evaluate(() => {
    const tc = document.querySelector('.touch-controls');
    const right = document.querySelector('[data-ctl="right"]');
    const bar = document.querySelector('.hud-bar');
    return {
      touchClass: document.body.classList.contains('touch'),
      display: tc ? getComputedStyle(tc).display : 'missing',
      btnW: right ? right.getBoundingClientRect().width : 0,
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
      mobileUi.barRight <= 390 &&
      mobileUi.loadText.startsWith('5') &&
      mobileUi.overflow &&
      mobileUi.state === 'driving',
    JSON.stringify(mobileUi),
  );
  await mobile.close();

  await page.evaluate(() => window.__OE3D__.startLevel(4, 'moto'));
  await verifyDriverRig(page);
  await page.screenshot({ path: join(QA_DIR, 'driver_moto.png') });
  await page.evaluate(() => window.__OE3D__.startLevel(1, 'escooter'));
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
  await verifyDriverRig(page);
  await page.screenshot({ path: join(QA_DIR, 'driver_tuktuk.png') });
  check('fixed driver seats and hand grips verified on all four vehicles', true);
  const cowVisible = await page.evaluate(() => {
    const app = window.__OE3D__.app;
    app.setLoad(99);
    app.departNow();
    const cow = app.session.track.entities.find((entity) => entity.type === 'cow');
    if (!cow) return false;
    app.paused = true;
    app.session.z = cow.z - 6;
    app.session.x = cow.x + (cow.x < 0 ? 2.4 : -2.4);
    app.rig.snap(app._cameraPose(app.session.getVehiclePose()));
    app.trackView.update(app.session.track, app.session.z, app.t, 0);
    return app.trackView.packs.sacredCow?.mesh.count > 0;
  });
  check('stage 7 procedural sacred cow renders cleanly', cowVisible);
  await page.screenshot({ path: join(QA_DIR, 'model_cow.png') });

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
