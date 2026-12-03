import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const DIST_DIR = path.resolve('dist');
const SHOTS_DIR = path.resolve('qa_shots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

function findChrome() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No Chrome/Edge executable found');
}

const { server, port } = await startStaticServer();
const browser = await puppeteer.launch({
  executablePath: findChrome(),
  headless: 'new',
  args: [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--window-size=1440,900',
  ],
});

const consoleErrors = [];
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(String(err)));

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle0', timeout: 30000 });
  await page.waitForFunction(() => Boolean(window.__PHYS_LAB__), { timeout: 15000 });

  const shots = [
    { name: 'm1_waist_hug.png', sc: 'M1', pose: null, step: 0.7, wire: false },
    { name: 'p1_drop_wire.png', sc: 'P1', pose: 'sit', step: 1.0, wire: true },
    { name: 'p6_heightbar_stand.png', sc: 'P6', pose: 'stand', step: 0.62, wire: false },
    { name: 'm3_piggyback.png', sc: 'M3', pose: null, step: 0.7, wire: false },
    { name: 'm5_heavy_tilt.png', sc: 'M5', pose: null, step: 1.1, wire: false },
    { name: 'm6_action.png', sc: 'M6', pose: null, step: 0.5, wire: false },
  ];

  for (const s of shots) {
    const tel = await page.evaluate(({ sc, pose, step, wire }) => {
      window.__PHYS_LAB__.setWireframes(wire);
      window.__PHYS_LAB__.loadScenario(sc, pose);
      return window.__PHYS_LAB__.stepSeconds(step);
    }, s);
    await new Promise((r) => setTimeout(r, 120));
    await page.screenshot({ path: path.join(SHOTS_DIR, s.name) });
    console.log(`SHOT  ${s.name} -> roll=${tel.rollDeg}° susp=${tel.suspDropMm}mm clear=${tel.minPairClearanceMm} riders=${tel.riders.length}`);
    if (s.sc === 'P1') {
      assert.equal(tel.riders[0].inContact, true, 'P1 must be grounded in browser');
      assert.ok(tel.riders[0].supportGapMm <= 20, `P1 gap=${tel.riders[0].supportGapMm}`);
    }
    if (s.sc === 'M5') {
      assert.ok(Math.abs(tel.rollDeg) >= 5, `M5 must visibly lean in browser (got ${tel.rollDeg}°)`);
    }
  }

  assert.equal(consoleErrors.length, 0, `Console errors found: ${consoleErrors.join(' | ')}`);
  console.log('\nBROWSER WEBGL SMOKE QA PASSED WITH 0 CONSOLE ERRORS!');
} finally {
  await browser.close();
  server.close();
}
