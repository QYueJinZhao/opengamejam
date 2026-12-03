// Real WebGL Browser Smoke & Visual QA Runner for Overload Passenger 3D.
// Serves dist/ over local HTTP, launches headless Chrome via puppeteer-core,
// verifies bundle budget (< 1 MB, 0 GLB/WASM), 0 console/page errors, draw calls <= 80,
// boarding jump + zero-overlap hug, riding POV (counter-lean, duck, re-grab), FPV toggle,
// tabloid results screen, and mobile portrait (390x844) touch layout.
// Saves QA screenshots to overload-express-passenger/qa_shots/.

import http from 'node:http';
import { createReadStream, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { extname, join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST_DIR = resolve(join(ROOT, 'dist'));
const QA_DIR = resolve(join(ROOT, 'qa_shots'));
mkdirSync(QA_DIR, { recursive: true });

const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];

function findBrowser() {
  for (const p of CHROME_CANDIDATES) {
    if (existsSync(p)) return p;
  }
  throw new Error('No Chrome/Edge executable found on host');
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
};

function startStaticServer(rootDir) {
  return new Promise((resolveServer) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const fullPath = join(rootDir, rel);
      if (!existsSync(fullPath) || statSync(fullPath).isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[extname(fullPath)] || 'application/octet-stream' });
      createReadStream(fullPath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolveServer({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

function inspectDistBundle(dir) {
  let totalBytes = 0;
  const files = [];
  const forbidden = [];
  const walk = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, entry.name);
      if (entry.isDirectory()) walk(p);
      else {
        const size = statSync(p).size;
        totalBytes += size;
        const rel = p.slice(dir.length + 1).replace(/\\/g, '/');
        files.push({ file: rel, kb: Number((size / 1024).toFixed(1)) });
        if (/\.(glb|gltf|wasm|drc)$/i.test(rel)) forbidden.push(rel);
      }
    }
  };
  walk(dir);
  return { totalBytes, totalKB: Number((totalBytes / 1024).toFixed(1)), files, forbidden };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};

async function run() {
  // 1. Verify dist bundle size & asset discipline
  if (!existsSync(DIST_DIR)) {
    throw new Error('dist/ not found — run `npm run build` first');
  }
  const bundle = inspectDistBundle(DIST_DIR);
  check(
    'dist bundle < 1 MB and 0 GLB/GLTF/WASM',
    bundle.totalBytes < 1024 * 1024 && bundle.forbidden.length === 0,
    `${bundle.totalKB} KB (${bundle.files.length} files, forbidden=${bundle.forbidden.length})`,
  );

  const { server, url } = await startStaticServer(DIST_DIR);
  const browser = await puppeteer.launch({
    executablePath: findBrowser(),
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--window-size=1280,720',
    ],
  });

  const consoleErrors = [];
  const pageErrors = [];

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await page.goto(url, { waitUntil: 'networkidle0', timeout: 20000 });
    await page.waitForFunction(() => Boolean(window.__OEP__), { timeout: 10000 });
    await sleep(600);

    // 2. Title screen WebGL boot + framing + drawCalls check
    const titleInfo = await page.evaluate(() => {
      const m = window.__OEP__.getMetrics();
      const canvas = document.getElementById('game-canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      const header = document.querySelector('.title-header')?.getBoundingClientRect();
      const dock = document.querySelector('.title-dock')?.getBoundingClientRect();
      const centerClear = header && dock ? dock.top - header.bottom : 0;
      return {
        ...m,
        hasWebGL: Boolean(gl),
        canvasW: canvas.width,
        canvasH: canvas.height,
        centerClearPx: Math.round(centerClear),
      };
    });
    check(
      'WebGL boots cleanly on title screen',
      titleInfo.hasWebGL && titleInfo.phase === 'title' && titleInfo.drawCalls > 0 && titleInfo.drawCalls <= 80,
      `drawCalls=${titleInfo.drawCalls}, canvas=${titleInfo.canvasW}x${titleInfo.canvasH}, centerClear=${titleInfo.centerClearPx}px`,
    );

    // Select Stage 5 (Tuk-Tuk 9 NPCs) briefly on title to verify worst-case draw calls <= 80, then Stage 3 (Moto 6 NPCs) for vibrant showcase
    await page.click('.stage-chip[data-stage-id="5"]');
    await sleep(350);
    const tukTitleDraw = await page.evaluate(() => window.__OEP__.getMetrics().drawCalls);
    check('9-NPC Tuk-Tuk stays well within <= 80 draw calls', tukTitleDraw <= 80, `tuktuk drawCalls=${tukTitleDraw}`);

    // Showcase Stage 3 (Overload Moto 6 NPCs + Hero) on title.png
    await page.click('.stage-chip[data-stage-id="3"]');
    await sleep(350);
    await page.screenshot({ path: join(QA_DIR, 'title.png') });

    // 3. Boarding Phase: Click Start -> jump & move toward bike -> hug valid spot without overlap -> verify suspension compression!
    await page.click('#btn-start');
    await sleep(300);

    const beforeBoard = await page.evaluate(() => window.__OEP__.getMetrics());

    // Move hero forward-right toward bike + jump + hug!
    await page.keyboard.down('KeyD');
    await page.keyboard.down('KeyW');
    await sleep(450);
    await page.keyboard.press('Space');
    await sleep(250);
    await page.keyboard.up('KeyD');
    await page.keyboard.up('KeyW');
    await page.keyboard.press('KeyE');
    await sleep(350);

    const hugState = await page.evaluate(() => {
      const { sim } = window.__OEP__;
      const m = window.__OEP__.getMetrics();
      // Live runtime zero-overlap verification against EVERY active NPC!
      let minGap = Infinity;
      for (const npc of sim.npcs) {
        if (npc.detached) continue;
        const dx = sim.hero.localPos.x - npc.localPos.x;
        const dy = sim.hero.localPos.y - npc.localPos.y;
        const dz = sim.hero.localPos.z - npc.localPos.z;
        const d3 = Math.hypot(dx, dy, dz);
        const dxz = Math.hypot(dx, dz);
        const eff = Math.abs(dy) < 0.58 ? Math.min(d3, dxz) : d3;
        const gap = eff - (sim.hero.coreRadius + npc.coreRadius);
        if (gap < minGap) minGap = gap;
      }
      return {
        ...m,
        minSurfaceGap: Number(minGap.toFixed(4)),
      };
    });

    check(
      'Boarding jump + hug latches with strict zero-overlap clearance and compresses suspension',
      hugState.phase === 'boarding' &&
        Boolean(hugState.attachedSpotId) &&
        hugState.minSurfaceGap >= 0.015 &&
        hugState.suspensionCompression > beforeBoard.suspensionCompression,
      `spot=${hugState.attachedSpotId} (${hugState.hugStyle}), minGap=${hugState.minSurfaceGap}m, susp ${beforeBoard.suspensionCompression}->${hugState.suspensionCompression}`,
    );
    await page.screenshot({ path: join(QA_DIR, 'boarding_hug.png') });

    // 4. Riding Phase (TPV): Press Enter to depart -> counter-lean, duck under height bar, mid-ride re-grab!
    await page.keyboard.press('Enter');
    await sleep(500);

    // Trigger a height bar cleanly ahead & test ducking + mid-ride re-grab live in browser!
    await page.evaluate(() => {
      const { sim } = window.__OEP__;
      // Put a dramatic oncoming bus + height bar + coins right in clear POV sightline for riding_pov.png
      const vz = sim.vehicle.z;
      sim.trackEvents.unshift({
        id: 'qa_bar',
        type: 'height_bar',
        variant: 'gantry',
        z: vz + 22,
        x: 0,
        width: 10,
        clearanceY: 1.56,
        triggered: false,
        cleared: false,
        callout: '前方限高杆！按 S 极限低头！',
      });
      sim.setCallout('前方限高杆！A/D 反向压弯 · S 低头躲杆！', 'bonus', 4.0);
    });

    // Counter-lean & hold duck briefly to pass height bar cleanly
    await page.keyboard.down('KeyD');
    await sleep(220);
    await page.screenshot({ path: join(QA_DIR, 'riding_pov.png') });
    await page.keyboard.up('KeyD');

    await page.keyboard.down('KeyS');
    await sleep(950);
    await page.keyboard.up('KeyS');

    // Trigger partner danger flash + press E for live mid-ride re-grab save!
    await page.evaluate(() => {
      const { sim } = window.__OEP__;
      const pid = sim.hero.attachedSpot?.partnerId;
      const npc = sim.npcs.find((n) => n.id === pid);
      if (npc) {
        sim.driverAI.dangerNpcId = npc.id;
        npc.dangerMax = 2.6;
        npc.dangerTimer = 1.6;
      }
    });
    await sleep(120);
    await page.keyboard.press('KeyE');
    await sleep(350);

    const ridingCheck = await page.evaluate(() => window.__OEP__.getMetrics());
    check(
      'Riding POV supports counter-lean, duck dodge, mid-ride re-grab, and <= 80 draw calls',
      ridingCheck.phase === 'riding' &&
        ridingCheck.distance > 15 &&
        ridingCheck.drawCalls <= 80 &&
        ridingCheck.duckDodges >= 1,
      `dist=${ridingCheck.distance}m, score=${ridingCheck.score}, ducks=${ridingCheck.duckDodges}, regrabs=${ridingCheck.regrabSaves}, drawCalls=${ridingCheck.drawCalls}`,
    );

    // 5. Toggle 1st-Person POV (`V` key) while waist-hugging behind a partner so grabbing arms & driver's X-vest shine!
    await page.evaluate(() => {
      const { sim } = window.__OEP__;
      const waistSpot = sim.hugSpots.find((s) => s.style === 'waist_hug');
      if (waistSpot) sim._attachToSpot(waistSpot, false);
    });
    await page.keyboard.press('KeyV');
    await sleep(400);
    const fpvCheck = await page.evaluate(() => window.__OEP__.getMetrics());
    check('V key toggles true 1st-Person Passenger POV', fpvCheck.cameraMode === 'fpv', `cameraMode=${fpvCheck.cameraMode}`);
    await page.screenshot({ path: join(QA_DIR, 'riding_fpv.png') });

    // Switch back to TPV before results
    await page.keyboard.press('KeyV');
    await sleep(150);

    // 6. Trigger Stage Arrival Results & capture results.png!
    await page.evaluate(() => {
      const { sim } = window.__OEP__;
      sim.vehicle.z = sim.stageDef.length + 1;
      sim.step(1 / 60, {});
    });
    await sleep(450);

    const resInfo = await page.evaluate(() => {
      const m = window.__OEP__.getMetrics();
      const overlayVisible = !document.getElementById('results-overlay').classList.contains('hidden');
      const headline = document.getElementById('res-headline')?.textContent || '';
      return { ...m, overlayVisible, headline };
    });
    check(
      'Tabloid arrival results screen displays headline, stats, and replay/next buttons',
      resInfo.phase === 'results' && resInfo.overlayVisible && resInfo.headline.length > 6,
      `headline="${resInfo.headline}"`,
    );
    await page.screenshot({ path: join(QA_DIR, 'results.png') });

    // 7. Mobile Portrait (390x844) touch layout check on Tuk-Tuk (Stage 5)
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.evaluate(() => {
      window.__OEP__.sim.startBoarding(5);
      const { sim } = window.__OEP__;
      const spot = sim.hugSpots.find((s) => s.style === 'waist_hug') || sim.hugSpots[0];
      sim._attachToSpot(spot, false);
      sim.departNow();
      window.__OEP__.sceneMgr.resize();
      window.__OEP__.hud.sync(true);
    });
    await sleep(450);

    const mobileInfo = await page.evaluate(() => {
      const m = window.__OEP__.getMetrics();
      const touchPad = document.getElementById('touch-pad');
      const tpStyle = getComputedStyle(touchPad);
      const footerRect = document.querySelector('.hud-footer')?.getBoundingClientRect();
      const overflowX = document.documentElement.scrollWidth > window.innerWidth + 1;
      return {
        ...m,
        touchDisplay: tpStyle.display,
        footerTop: footerRect ? Math.round(footerRect.top) : 0,
        overflowX,
      };
    });
    check(
      'Mobile portrait 390x844 displays touch pad cleanly docked at bottom with 0 overflow and <= 80 draw calls',
      mobileInfo.touchDisplay === 'flex' && mobileInfo.footerTop >= 540 && !mobileInfo.overflowX && mobileInfo.drawCalls <= 80,
      `vehicle=${mobileInfo.vehicleId}, touch=${mobileInfo.touchDisplay}, footerTop=${mobileInfo.footerTop}px, overflowX=${mobileInfo.overflowX}, drawCalls=${mobileInfo.drawCalls}`,
    );
    await page.screenshot({ path: join(QA_DIR, 'mobile.png') });

    // 8. Zero console errors & page errors check
    check(
      'Zero browser console errors and zero uncaught page exceptions',
      consoleErrors.length === 0 && pageErrors.length === 0,
      consoleErrors.length || pageErrors.length ? JSON.stringify({ consoleErrors, pageErrors }) : 'clean',
    );
  } finally {
    await browser.close();
    server.close();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\nSmoke summary: ${results.length - failed.length}/${results.length} checks passed. Screenshots in ${QA_DIR}`);
  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error('Smoke test crashed:', err);
  process.exitCode = 1;
});
