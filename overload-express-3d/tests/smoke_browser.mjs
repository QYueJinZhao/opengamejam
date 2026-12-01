// 浏览器冒烟测试：构建体积、真实 WebGL 渲染、装车→发车→驾驶→结算、暂停/转向、渲染预算。
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { statSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const QA_DIR = resolve(process.env.OE3D_QA_DIR || join(ROOT, 'tests'));
mkdirSync(QA_DIR, { recursive: true });
const BASE = process.env.OE3D_BASE || '/';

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
  check('bundle < 2MB', dist.totalKB < 2048, `${dist.totalKB} KB (${dist.files.map((f) => f.file).join(', ')})`);
  const port = await findLocalPort();
  const previewUrl = `http://127.0.0.1:${port}${BASE}`;

  const previewArgs = [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--base', BASE];
  server = spawn(
    process.execPath,
    previewArgs,
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] },
  );
  let previewOutput = '';
  server.stdout.on('data', (data) => { previewOutput += data.toString(); });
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
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const loc = msg.location?.();
      errors.push(`console: ${msg.text()} @ ${loc?.url ?? ''}`);
    }
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

  const bootStart = Date.now();
  await page.goto(previewUrl, { waitUntil: 'networkidle0', timeout: 30000 });
  const ready = await waitFor(() => page.evaluate(() => !!window.__GAME_READY__), 15000);
  const bootMs = Date.now() - bootStart;
  check('game boots (__GAME_READY__)', ready);
  check('cold boot < 2.5s', ready && bootMs < 2500, `${bootMs} ms`);
  await page.screenshot({ path: join(QA_DIR, 'smoke_title.png') });

  const titleVisible = await page.$eval('#screen-title', (el) => !el.hidden);
  check('title screen visible', titleVisible);
  const creditsUrl = await page.$eval('#screen-title a[href$="asset-credits.html"]', (link) => link.href);
  const credits = await fetch(creditsUrl);
  const creditsText = await credits.text();
  check('asset credits available under the game route',
    creditsUrl === new URL('asset-credits.html', previewUrl).href && credits.ok &&
    creditsText.includes('Meshy') && creditsText.includes('Tripo Studio'));
  const models = await page.evaluate(() => {
    const app = window.__OE3D__.app;
    const triangles = (geometry) => (geometry.index?.count ?? geometry.attributes.position.count) / 3;
    const vehicles = Object.fromEntries(Object.entries(app.vehicleView.assets).map(([id, asset]) => {
      let faces = 0;
      asset.scene.traverse((node) => { if (node.isMesh) faces += triangles(node.geometry); });
      return [id, { wheels: asset.wheelNames.length, faces }];
    }));
    return {
      vehicles,
      street: Object.keys(app.street.assets),
      track: Object.keys(app.trackView.assets),
      commuter: app.crowd.commuters ? triangles(app.crowd.commuters.mesh.geometry) : 0,
      cow: app.trackView.assets.npc_sacred_cow ? triangles(app.trackView.assets.npc_sacred_cow.geometry) : 0,
      accessoryCount: Object.keys(app.crowd.accessoryModels).length,
    };
  });
  check('all four vehicle GLBs and independent wheels loaded',
    Object.keys(models.vehicles).length === 4 &&
    Object.entries({ escooter: 2, moto: 2, tuktuk: 3, truck: 4 }).every(([id, wheels]) =>
      models.vehicles[id]?.wheels === wheels && models.vehicles[id]?.faces <= 2500),
    JSON.stringify(models.vehicles),
  );
  check('street, props, and commuter GLBs loaded',
    models.street.length === 11 && models.track.includes('traffic_sedan') &&
    models.track.includes('traffic_bus') && models.track.includes('item_fare_bill') &&
    models.track.includes('item_turbo_can') && models.track.includes('item_time_bonus') &&
    models.accessoryCount === 5 && models.commuter > 0 && models.commuter <= 1800 &&
    models.cow > 0 && models.cow <= 1200,
    JSON.stringify({ street: models.street.length, commuter: models.commuter, cow: models.cow, track: models.track }),
  );

  await page.evaluate(() => window.__OE3D__.startLevel(1, 'escooter'));
  const station = await waitFor(
    () => page.evaluate(() => window.__OE3D__.state().session?.state === 'station'),
    5000,
  );
  const stationVisible = await page.$eval('#screen-station', (el) => !el.hidden);
  check('level 1 station + load panel', station && stationVisible);
  await new Promise((r) => setTimeout(r, 250));
  await page.screenshot({ path: join(QA_DIR, 'smoke_station.png') });

  await page.evaluate(() => {
    window.__OE3D__.setLoad(99);
    window.__OE3D__.depart();
  });
  await new Promise((r) => setTimeout(r, 900));
  const driving = await page.evaluate(() => window.__OE3D__.state());
  check(
    'depart & driving',
    driving.session?.state === 'driving' && driving.session.z > 1 && driving.session.speed > 3,
    `state=${driving.session?.state} z=${driving.session?.z?.toFixed(1)} speed=${driving.session?.speed?.toFixed(1)} load=${driving.session?.load}`,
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
  await new Promise((r) => setTimeout(r, 500));
  const unloading = await page.evaluate(() => window.__OE3D__.state().session?.state);
  check('arrival begins unloading', unloading === 'unloading', `state=${unloading}`);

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
      tripAfter.load === Math.min(tripAfter.capacity, tripAfter.remaining),
    `remaining ${tripBefore.remaining} -> ${tripAfter.remaining}, auto load=${tripAfter.load}/${tripAfter.capacity}`,
  );

  // 无尽模式：解锁门禁 → 计时递减 → 到站回血 → 结算
  await page.evaluate(() => {
    window.__OE3D__.app.profile.maxCompleted = 6;
    window.__OE3D__.app.startEndless('escooter');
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

  // 18 人满挂皮卡：载客上限内仍满足绘制预算（M3 满载同屏验证）
  await page.evaluate(() => {
    window.__OE3D__.app.profile.maxCompleted = 18;
    window.__OE3D__.startLevel(18, 'truck');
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
      pickupRun.triangles <= 80000,
    JSON.stringify(pickupRun),
  );

  // 满挂高速急变道：外挂乘客应实际甩飞（M1 手感闭环）
  const turnStart = await page.evaluate(() => {
    const hooks = window.__OE3D__;
    const session = hooks.app.session;
    const reportDetach = session.listeners.onDetach;
    hooks.centrifugalDetach = false;
    session.listeners.onDetach = (event) => {
      if (event.reason === 'centrifugal') hooks.centrifugalDetach = true;
      reportDetach(event);
    };
    hooks.steerButton('right', true);
    return session.elapsed;
  });
  await waitFor(() => page.evaluate((start) => {
    const hooks = window.__OE3D__;
    return hooks.centrifugalDetach || hooks.app.session.elapsed >= start + 3.6;
  }, turnStart), 9000);
  await page.evaluate(() => window.__OE3D__.steerButton('right', false));
  const detachRun = await page.evaluate(() => {
    const s = window.__OE3D__.app.session;
    const grips = s.vehicle.slots.map((slot) => s.sim.gripOf(slot.id)).filter((g) => g > 0 && g < 100);
    return {
      load: s.sim.count,
      dropped: s.dropped,
      centrifugal: window.__OE3D__.centrifugalDetach,
      speed: s.speed,
      x: s.x,
      bound: s.track.roadHalfWidth - 0.15,
      minGrip: grips.length ? Math.min(...grips) : null,
    };
  });
  await page.screenshot({ path: join(QA_DIR, 'smoke_detach.png') });
  check(
    'hard turn sheds hangers',
    detachRun.load < 18 && detachRun.dropped > 0 && detachRun.centrifugal,
    `load=${detachRun.load} dropped=${detachRun.dropped} x=${detachRun.x.toFixed(1)}/${detachRun.bound.toFixed(1)} speed=${detachRun.speed.toFixed(1)} minGrip=${detachRun.minGrip ?? 'n/a'}`,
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
  await mobile.evaluate(() => window.__OE3D__.startLevel(1, 'escooter'));
  await mobile.evaluate(() => {
    window.__OE3D__.setLoad(99);
    window.__OE3D__.depart();
  });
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

  await page.evaluate(() => {
    window.__OE3D__.startLevel(1, 'escooter');
    window.__OE3D__.setLoad(0);
  });
  await page.waitForFunction(() => window.__OE3D__.app.crowd.commuters?.mesh.count > 0);
  await page.screenshot({ path: join(QA_DIR, 'model_ground_queue.png') });

  const modelMotion = await page.evaluate(() => {
    const app = window.__OE3D__.app;
    app.profile.maxCompleted = 18;
    app.profile.cosmetics.paint = 'rosa';
    app.startCampaign(7, 'tuktuk');
    const view = app.vehicleView;
    const initial = view.model.wheels[0].spin.rotation.x;
    view.setPose({ ...app.session.getVehiclePose(), speed: 12, steer: 0.8 }, 0.05);
    return {
      model: !!view.model.imported,
      spun: view.model.wheels[0].spin.rotation.x !== initial,
      steered: view.model.wheels[0].pivot.rotation.y > 0,
      repaint: view.model.chassis.getObjectByName('body_chassis').material !==
        view.assets.tuktuk.scene.getObjectByName('body_chassis').material,
    };
  });
  check('imported front wheel steers and spins with paint equipped',
    Object.values(modelMotion).every(Boolean), JSON.stringify(modelMotion));
  const cowVisible = await page.evaluate(() => {
    const app = window.__OE3D__.app;
    app.departNow();
    const cow = app.session.track.entities.find((entity) => entity.type === 'cow');
    if (!cow) return false;
    app.paused = true;
    app.session.z = cow.z - 6;
    app.session.x = cow.x + (cow.x < 0 ? 2.4 : -2.4);
    app.rig.snap(app._cameraPose(app.session.getVehiclePose()));
    app.trackView.update(app.session.track, app.session.z, app.t, 0);
    return app.trackView.packs.npc_sacred_cow?.mesh.count > 0;
  });
  check('stage 7 cow is rendered by the imported GLB', cowVisible);
  await page.screenshot({ path: join(QA_DIR, 'model_cow.png') });

  const assetFailurePage = await browser.newPage();
  await assetFailurePage.setRequestInterception(true);
  let rejectedAsset = false;
  assetFailurePage.on('request', (request) => {
    if (/\/veh_escooter-[^/]+\.glb$/.test(request.url())) {
      rejectedAsset = true;
      void request.respond({ status: 200, contentType: 'model/gltf-binary', body: 'invalid glb' });
    } else {
      void request.continue();
    }
  });
  await assetFailurePage.goto(previewUrl, { waitUntil: 'networkidle0', timeout: 30000 });
  await assetFailurePage.waitForFunction(() => window.__GAME_READY__);
  const fallback = await assetFailurePage.evaluate(() => {
    const app = window.__OE3D__.app;
    return {
      procedural: !app.vehicleView.model.imported,
      others: Object.keys(app.vehicleView.assets).sort(),
      street: Object.keys(app.street.assets).length,
    };
  });
  check('invalid GLB falls back independently',
    rejectedAsset && fallback.procedural && fallback.others.join(',') === 'moto,truck,tuktuk' && fallback.street === 11,
    JSON.stringify(fallback));
  await assetFailurePage.close();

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
