// Poki Production Bundle Builder
//   node build.mjs          -> dist/        (official Poki SDK v2 kept, for Poki playtest / final submission)
//   node build.mjs --pitch  -> dist-pitch/  (zero external scripts, zero 3rd-party marks: business-team Pitch demo)
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PITCH = process.argv.includes('--pitch');
const OUT = path.join(ROOT, PITCH ? 'dist-pitch' : 'dist');

// Try local esbuild or sibling overload-express-tt/node_modules/esbuild
let esbuild;
try {
  esbuild = await import('esbuild');
} catch {
  const fallback = path.resolve(ROOT, '..', 'overload-express-tt', 'node_modules', 'esbuild', 'lib', 'main.js');
  esbuild = await import(`file:///${fallback.replace(/\\/g, '/')}`);
}

const result = await esbuild.build({
  entryPoints: [path.join(ROOT, 'main.js')],
  bundle: true,
  minify: true,
  write: false,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  // These prefixes name internal gameplay and canvas members in the closed bundle.
  mangleProps: /^_[a-z]\w*$|^(?:suspension|compression|airborne|landingSpeed|tensionTime|detachedCrowns|bottomedOut|clearUnderbody|boostedSkywalks|releaseCrown|releaseTower|crateCooldown|hardBraking|lastGroundedAt|lastJumpAt|railAge|phase|people|trainX|runTime|speed|stationLine|squadFilter|vehicle|level|pendingMailPoints|projectedOnTimeBonus|departureCrewPoints|scoreGains|scorePulse|scoreReferences|clearScoreGains|addScoreGain|cosmeticRequirements|nextPaintGoal|onTimePointsAt|stuntPoints|stuntTime|lastStuntX|landingBrace|airRotation|rescueTime|departureSetup|clockGain|clockFlash|clearBoarding|restoreBoarding|baseRollAngle|timedRun|finalScore|finalCount|onBoardCount|remainingPopulation|runCards|isBoardingPhase|trackDecisions|contactGradeAt|railAt|wreckTime|noseY|tailY)$|^(?:draw|formation|snapTo|gecko|passenger|roof|tunnel|crouch|boarding|capture|paint|stamina|route|skywalk|brake|terminal|camera|preview|sumo|king|player|settle|grip|coin|rider|floor|calculate|resolve|kickOff|track|update|layout|render|tower|jump|contactImpact|manualJump|registerGrip)[A-Z]/,
  reserveProps: /^drawImage$/,
  charset: 'utf8',
  legalComments: 'none',
});

const bundleBuf = result.outputFiles[0].contents;
const rawHtml = await fs.readFile(path.join(ROOT, 'index.html'), 'utf8');
let prodHtml = rawHtml.replace(
  '<script type="module" src="./main.js"></script>',
  '<script src="./game.bundle.js"></script>'
);
if (PITCH) {
  prodHtml = prodHtml.replace(
    /<!-- POKI_SDK_START -->[\s\S]*?<!-- POKI_SDK_END -->/,
    '<script>window.__POKI_PITCH_MODE__=true;</script>'
  );
}
prodHtml = prodHtml.replace(/<!--[\s\S]*?-->/g, '').replace(/\s*\n\s*/g, '').replace(/\s{2,}/g, ' ');

await fs.mkdir(OUT, { recursive: true });
await fs.writeFile(path.join(OUT, 'game.bundle.js'), bundleBuf);
await fs.writeFile(path.join(OUT, 'index.html'), prodHtml, 'utf8');

const totalBytes = bundleBuf.byteLength + Buffer.byteLength(prodHtml, 'utf8');
console.log(JSON.stringify({
  target: PITCH ? 'poki-pitch' : 'poki',
  bytes: totalBytes,
  kb: (totalBytes / 1024).toFixed(1),
  files: ['index.html', 'game.bundle.js'],
  out: OUT,
}));
