// Main Entrypoint: wires GameSim, SceneManager, HUDController, SoundFX, and 60 FPS loop.

import { GameSim } from './core/game_sim.js';
import { SceneManager } from './render/scene_manager.js';
import { HUDController } from './ui/hud.js';
import { SoundFX } from './audio/sfx.js';

const canvas = document.getElementById('game-canvas');
const sim = new GameSim();
const sfx = new SoundFX();
const sceneMgr = new SceneManager(canvas);
const hud = new HUDController(sim, sfx);

let lastTime = performance.now();
let accumulator = 0;
const FIXED_DT = 1 / 60;
let frameCount = 0;
let fpsEstimate = 60;
let fpsAccum = 0;

function processEvents() {
  const evs = sim.consumeEvents();
  for (const ev of evs) {
    switch (ev.type) {
      case 'jump':
        sfx.playJump();
        break;
      case 'hug_latched':
        sfx.playHug();
        break;
      case 'departed':
        sfx.playDepart();
        break;
      case 'coin':
        sfx.playCoin();
        break;
      case 'height_bar_dodge':
        sfx.playDodgeBonus();
        break;
      case 'regrab_save':
        sfx.playRegrabSave();
        break;
      case 'regrab':
        sfx.playHug();
        break;
      case 'height_bar_hit':
      case 'near_scrape':
      case 'partner_lost':
        sfx.playBonk();
        break;
      case 'npc_danger':
        sfx.playDangerBeep();
        break;
      case 'obstacle_warn':
        sfx.playHorn();
        break;
      case 'win':
        sfx.playWin();
        break;
      case 'wipeout':
        sfx.playWipeout();
        break;
    }
  }
}

function tick(now) {
  requestAnimationFrame(tick);
  const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  frameCount += 1;
  fpsAccum += rawDt;
  if (fpsAccum >= 0.5) {
    fpsEstimate = Math.round(frameCount / fpsAccum);
    frameCount = 0;
    fpsAccum = 0;
  }

  accumulator += rawDt;
  let stepped = false;
  while (accumulator >= FIXED_DT) {
    const input = hud.sampleInput();
    sim.step(FIXED_DT, input);
    accumulator -= FIXED_DT;
    stepped = true;
  }

  if (stepped) {
    processEvents();
  }

  sceneMgr.syncAndRender(sim, rawDt);
  hud.sync(false);
}

// Clean runtime debug & QA smoke inspection handle
window.__OEP__ = {
  sim,
  sceneMgr,
  hud,
  sfx,
  getMetrics() {
    return {
      phase: sim.phase,
      stageId: sim.stageId,
      vehicleId: sim.vehicleDef.id,
      cameraMode: sim.cameraMode,
      drawCalls: sceneMgr.lastDrawCalls,
      fps: fpsEstimate,
      grip: Number(sim.hero.grip.toFixed(1)),
      score: Math.round(sim.score),
      distance: Number(sim.vehicle.z.toFixed(1)),
      attachedSpotId: sim.hero.attachedSpotId,
      hugStyle: sim.hero.attachedSpot?.style || null,
      duckDodges: sim.duckDodges,
      regrabSaves: sim.regrabSaves,
      suspensionCompression: Number(sim.vehicle.suspensionCompression.toFixed(4)),
    };
  },
};

requestAnimationFrame(tick);
