import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import puppeteer from 'puppeteer-core';
import { editBoardingRoom, openBoardingRoom, verifyDriverRig } from './boarding_room_flow.mjs';

const [entry, commit, release] = process.argv.slice(2);
assert.match(commit ?? '', /^[a-f0-9]{40}$/);
assert.match(release ?? '', /^[a-f0-9]{12}-[0-9]{8}T[0-9]{9}Z$/);
const secureEntry = new URL(entry);
assert.equal(secureEntry.protocol, 'http:');
secureEntry.protocol = 'https:';

const browsers = [
  ['chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'],
  ['edge', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'],
].filter(([, path]) => existsSync(path));
assert.ok(browsers.length, 'Public release verification needs an installed Chrome or Edge');
const evidence = process.env.OE3D_QA_DIR;
if (evidence) await mkdir(evidence, { recursive: true });
const run = promisify(execFile);

async function closeBrowser(browser, name) {
  const child = browser.process();
  let timer;
  try {
    const closed = await Promise.race([
      browser.close().then(() => true, () => false),
      new Promise(resolve => { timer = setTimeout(resolve, 5000, false); }),
    ]);
    if (closed) return;
    browser.disconnect();
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
      try {
        await run('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { timeout: 5000 });
      } catch (error) {
        if (child.exitCode === null && child.signalCode === null) throw error;
      }
    }
    console.log(`Closed the owned ${name} QA instance after the shutdown deadline`);
  } finally {
    clearTimeout(timer);
  }
}

for (const [name, executablePath] of browsers) {
  const browser = await puppeteer.launch({ executablePath, headless: true, timeout: 20000 });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const response = await page.goto(entry, { waitUntil: 'domcontentloaded', timeout: 25000 });
    assert.equal(response?.status(), 200);
    assert.equal(page.url(), secureEntry.href, 'The original link must open over trusted HTTPS');
    await page.waitForFunction(() => window.__GAME_READY__ === true, { timeout: 15000 });
    const version = await page.evaluate(async () => {
      const result = await fetch('release.json', { cache: 'no-store' });
      if (!result.ok) throw new Error(`release.json returned ${result.status}`);
      return result.json();
    });
    assert.equal(version.project, 'overload-express-3d');
    assert.equal(version.commit, commit);
    assert.equal(version.release, release);
    assert.equal(await page.evaluate(() => isSecureContext), true);
    assert.equal(await page.evaluate(() => window.__OE3D__.loadingStats().mode), 'procedural-primitives');

    await openBoardingRoom(page);
    const formation = await editBoardingRoom(page, {
      capture: evidence ? () => page.screenshot({ path: join(evidence, `public-${release}-${name}-boarding.png`) }) : undefined,
    });
    const depart = '#screen-station [data-action="depart"]:not([disabled])';
    await page.waitForSelector(depart, { visible: true });
    await page.click(depart);
    await page.waitForFunction(() => {
      const session = window.__OE3D__?.state().session;
      return session?.state === 'driving' && session.z > 2;
    }, { timeout: 10000 });
    assert.deepEqual(await page.evaluate(() => window.__OE3D__.app.session.sim.exportLayout()), formation);
    await verifyDriverRig(page);
    assert.deepEqual(errors, []);
    if (evidence) await page.screenshot({ path: join(evidence, `public-${release}-${name}.png`) });
    console.log(`Public browser verified: ${name}, ${version.release}, boarding controls and driving formation`);
  } finally {
    await closeBrowser(browser, name);
  }
}
