// Overload Express — Poki Web Edition Entry Point
import { LEVELS, ENDLESS_PERKS, PASSENGER_META, SQUAD_CARDS, SQUAD_CARD_LIST, buildEndlessLevel, buildDailyLevel } from './src/core/levels.js';
import { toggleLang, setLang, L, trRole, trCardName, trSkinName, trTag } from './src/core/i18n.js';
import { World, DT, TRAIN } from './src/core/physics.js';
import { RUN_MOMENT_BY_ID, SceneCamera, runMomentsAtArrival } from './src/core/highlights.js';
import { StageRenderer, VW, VH, ORIGIN_X, GROUND_Y } from './src/core/render.js';
import { AudioEngine } from './src/core/audio.js';
import { ProgressStore } from './src/core/progress.js';
import { ImpactDirector, TowerImpactClock } from './src/core/director.js';
import { FORMATION_GUIDES } from './src/core/formations.js';
import { PokiBridge } from './src/platform/poki_sdk.js';
import { WebPlatform, BRAKE_KEYS, BOOST_KEYS, JUMP_KEYS, DUCK_KEYS, readDriveInput, readDuckInput, readJumpInput } from './src/platform/input_web.js';
import { PokiUI } from './src/platform/ui_poki.js';
const _S0='running',_S1='loading',_S2='waystation';
const _C0='#FACC15',_C1='#38BDF8',_C2='#22C55E',_C3='#FB7185';
const { max: _mx, min: _mn, abs: _ab, sin: _sn, cos: _cs, PI: _PI, round: _rd, floor: _fl, hypot: _hy, sqrt: _sq } = Math;

const platform = new WebPlatform().init();
const poki = new PokiBridge();
const progress = new ProgressStore();
// Optional preview/reset params (?reset=1, ?level=1..18, ?daily=1)
let previewLevelIdx = null;
let previewDaily = false;
try {
  const qs = new URLSearchParams(window.location.search);
  const localPreview = ['127.0.0.1','localhost','[::1]'].includes(window.location.hostname);
  if (localPreview && qs.get('reset') === '1') {
    if (window.localStorage) window.localStorage.removeItem('overload_express_poki_v2');
    progress.data = progress.load();
  }
  if (qs.has('level')) {
    const requested = _mx(0, _mn(LEVELS.length - 1, (parseInt(qs.get('level'), 10) || 1) - 1));
    if (localPreview || progress.isLevelUnlocked(requested)) previewLevelIdx = requested;
  }
  if (qs.get('daily') === '1') previewDaily = true;
  if (qs.get('lang') === 'zh' || qs.get('lang') === 'en') setLang(qs.get('lang'));
} catch (_) {}

function syncDomLang() {
  const title = L('Overload Express', '满载特快');
  document.documentElement.lang = L('en', 'zh-CN');
  document.title = title;
  platform.canvas.setAttribute('aria-label', title);
  document.getElementById('rotate-hint').textContent = L('↻ Rotate view', '↻ 旋转画面');
}
syncDomLang();
const audio = new AudioEngine(platform);
const stage = new StageRenderer();
const ui = new PokiUI(stage);
const _toast=(t,d)=>ui.showToast(t,d);
const _pop=(x,y,t,c,sz)=>stage.addPop(x,y,t,c,sz);
const _bg=(x,y)=>stage.burstGold(x,y);
const _shk=(v)=>stage.addShake(v);
const director = new ImpactDirector(stage);
const towerImpact = new TowerImpactClock();
const sceneCamera = new SceneCamera();
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const scenePhotos = new Map();
const announcedMoments = new Set();

let world = new World(LEVELS[_mn(progress.data.unlockedIdx, LEVELS.length - 1)], 101, {
  deck: progress.getActiveDeckForLevel(LEVELS[_mn(progress.data.unlockedIdx, LEVELS.length - 1)]),
});
let uiMode = 'title';
let modal = null;
const menuHistory = [];
let hasPlayerAction = false;
let paused = false;
let adPaused = false;
let finishFrame = null;
let queuedPhoto = null;
let photoPriority = 0;
let grabPtrId = null;
let grabScreenStart = null;
let perkChoices = [];
let perkRerolled = false;


let resultMeta = {};


// Viewport mapping (1280x720 virtual coordinates, full-bleed 0 black bars)
let viewScale = 1;
let drawnMetrics = -1;
let viewOffX = 0;
let viewOffY = 0;
let leftV = 0;
let rightV = VW;

function computeViewport() {
  const portrait = platform.winH > platform.winW;
  const boarding = uiMode === 'play' && !modal && world.isBoardingPhase();
  const runningPortrait = portrait && uiMode === 'play' && !modal && world.phase === _S0;
  const portraitWidth = modal ? 756 : uiMode === 'title' ? 960 : runningPortrait ? 780 : Math.max(640, TRAIN.halfW * 2 + 145);
  const width = portrait ? portraitWidth : VW;
  const height = portrait && boarding ? 926 : VH;
  const room = platform.winH - (portrait && platform.isTouchDevice ? 54 : 0);
  viewScale = _mn(platform.winW / width, room / height);
  viewOffX = (platform.winW - VW * viewScale) / 2;
  viewOffY = (room - height * viewScale) * (portrait && boarding ? 0.72 : 0.5);
  leftV = -viewOffX / viewScale;
  rightV = (platform.winW - viewOffX) / viewScale;
}

function screenToVirtual(sx, sy) {
  if (!platform.forceLandscape) {
    const rect = platform.canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && (_rd(rect.width) !== platform.winW || _rd(rect.height) !== platform.winH)) {
      platform.refreshMetrics();
    }
  }
  computeViewport();
  return { vx: (sx - viewOffX) / viewScale, vy: (sy - viewOffY) / viewScale };
}

// Active input state
const heldButtons = new Map();
const bufferedDrive = [];
let sprayPtrId = null;
let sprayPt = null;
let sprayTimer = 0;
let lastSprayX = 0;
let lastSprayY = 0;

const drivingKeys = new Set([...BRAKE_KEYS, ...BOOST_KEYS]);
const actionKeys = new Set([...drivingKeys, ...JUMP_KEYS, ...DUCK_KEYS]);
const heldDrive = () => readDriveInput(platform.keys, heldButtons);
const heldDuck = () => readDuckInput(platform.keys, heldButtons);
const heldJump = () => readJumpInput(platform.keys, heldButtons);

function retainDriveEdge() {
  if (uiMode !== 'play' || modal || paused || adPaused || world.phase !== _S0) return;
  const next = heldDrive();
  if ((sceneCamera.active || towerImpact.active) && next !== (bufferedDrive.at(-1) ?? world.driveInput)) bufferedDrive.push(next);
  world.setDriveInput(next);
  world.setCrouching(heldDuck());
  world.setJumpHeld(heldJump());
}

function releaseDuck(cancelled = false) {
  if (uiMode !== 'play' || modal || paused || adPaused || heldDuck()) return;
  if (cancelled) world.bridgeBank = null;
  else world.releaseBridgeBank();
}

function clearDriveInput() {
  bufferedDrive.length = 0;
  heldButtons.clear();
  for (const key of actionKeys) platform.keys.delete(key);
  world.clearActions();
}

function resumeGameplay() {
  if (hasPlayerAction && poki.ready && uiMode === 'play' && !modal && world.phase !== 'arrived' && !paused && !adPaused) poki.gameplayStart();
}

function playerAction() {
  if (!hasPlayerAction) {
    hasPlayerAction = true;
    if (!progress.data.hasPlayed) {
      progress.data.hasPlayed = true;
      progress.save();
    }
  }
  resumeGameplay();
}

function openResult() {
  ui.beginResult(resultMeta);
  modal = 'result';
}

function cancelBoardingInput() {
  sprayPtrId = null;
  sprayPt = null;
  world.cancelGrabCrew();
  grabPtrId = null;
  grabScreenStart = null;
}

function openMenu(name) {
  if (modal === name) return;
  if (modal) menuHistory.push(modal);
  clearDriveInput();
  world.bridgeBank = null;
  cancelBoardingInput();
  modal = name;
  poki.gameplayStop();
}

function startLevelObj(levelObj, { showTitle = false } = {}) {

  const detSeed = 1000 + (levelObj.index || 1) * 97 + (levelObj.wave || 0) * 31;
  world = new World(levelObj, detSeed, {
      deck: progress.getActiveDeckForLevel(levelObj),
  });
  world.formationGuideOpen = !showTitle && progress.shouldShowFormation(levelObj.id);
  uiMode = showTitle ? 'title' : 'play';
  modal = null;
  menuHistory.length = 0;
  clearDriveInput();
  cancelBoardingInput();

  resultMeta = {};

  resetTripEffects();
  if (showTitle) {
    // Live 3-second hook: runaway overloaded 3-layer train hurtling across the sunny background!
    const demoTypes = ['fat', 'thin', 'thin', 'thin', 'thin', 'acrobat', 'acrobat', 'vip', 'thin'];
    for (let i = 0; i < demoTypes.length; i++) {
      const t = world.getRoleCard(demoTypes[i]) ? demoTypes[i] : 'thin';
      world.launchAt(-110 + (i % 5) * 52, TRAIN.roofY - 18 - _fl(i / 5) * 44, 0, { free: true, typeId: t });
    }
    world.depart();
    poki.gameplayStop();
  } else {
    resumeGameplay();
  }
}

function rollWaystationChoices() {
  const [first, second, third] = rollPerkChoices();
  return [second, first, third].map(perk => ({ kind: 'perk', perkId: perk.id, perk }));
}

function launchNextEndlessWave(choice = null) {
  const nextWave = (world.level.wave || 1) + 1;
  const perkId = choice?.perkId || choice?.perk?.id || null;
  world.continueEndlessWave(buildEndlessLevel(nextWave), perkId);

  resultMeta = {};

  modal = null;
  uiMode = 'play';
  resetTripEffects();
  audio.fanfare();
  _toast(L(`WAVE ${nextWave} — LET'S ROLL!`, `第 ${nextWave} 波 — 准备出发！`));
  resumeGameplay();
}

function startMainLevel(idx, showTitle = false, preview = false) {
  const safeIdx = _mx(0, _mn(LEVELS.length - 1, idx));
  if (!preview && !progress.isLevelUnlocked(safeIdx)) return false;
  startLevelObj(LEVELS[safeIdx], { showTitle });
  return true;
}

function restartStation() {
  const snapshot = world.phase === 'running' && !world.level.isEndless ? world.departSnapshot : null;
  startLevelObj(world.level.isEndless ? buildEndlessLevel(1) : world.level);
  if (snapshot) {
    world.departSnapshot = snapshot;
    if (world.restoreDepartSnapshotToLoading()) world.depart();
  }
}

function rollPerkChoices() {
  const requiredRole = { ironFat: 'fat', tieCrew: 'acrobat', vipDrop: 'vip' };
  const pool = ENDLESS_PERKS.filter(perk => !requiredRole[perk.id] || world.getRoleCard(requiredRole[perk.id]));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = _fl(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 3);
}

function pauseForAd() {
  adPaused = true;
  audio.setPaused(true);
}
function resumeAfterAd() {
  adPaused = false;
  audio.setPaused(paused);
  resumeGameplay();
}

async function handleTapButton(box) {
  audio.init();
  if (['pick_loadout_slot', 'pick_level', 'depart', 'start_daily', 'start_endless', 'reset', 'undo', 'jump'].includes(box.id)) playerAction();
  switch (box.id) {
    case 'pause':
      openMenu('pause');
      break;
    case 'formation_guide':
      if (!modal && world.phase === 'loading') {
        world.formationGuideOpen = !world.formationGuideOpen;
        audio.legoSnap(true);
      }
      break;
    case 'score_guide':
      if (uiMode === 'play') openMenu('score_guide');
      break;
    case 'play_now': {
      playerAction();
      startMainLevel(_mn(progress.data.unlockedIdx, LEVELS.length - 1), false);
      break;
    }
    case 'open_gate_map':
    case 'open_stations': {

      const curIdx = LEVELS.findIndex((l) => l.id === world.level.id);
      if (curIdx >= 0) ui.stationWorld = box.id === 'open_gate_map' ? (resultMeta.gate.station >= 13 ? 1 : 0) : _fl(curIdx / 6);
      openMenu('stations');
      break;
    }
    case 'station_world_tab':
      ui.stationWorld = box.worldIdx;
      break;
    case 'start_daily':
      progress.claimDailyBonus();
      startLevelObj(buildDailyLevel(), { showTitle: false });
      _toast(L('★ DAILY EXPRESS — CLEAR FOR +60 GOLD!', '★ 每日特快 — 通关赢取 +60 金币！'), 2.6);
      break;
    case 'toggle_lang':
      toggleLang();
      syncDomLang();
      audio.launch(1, true);
      _toast(L('LANGUAGE: ENGLISH', '已切换语言：简体中文'), 1.4);
      break;
    case 'open_garage':
      ui.garageTab = world.level.isEndless ? 'endless' : 'chars';
      ui.crewFocus = box.cardId || resultMeta?.unlockedCard || SQUAD_CARD_LIST[0].id;
      ui.skinFocus = progress.getActiveSkin(world.level.isEndless).id;
      openMenu('garage');
      break;
    case 'open_paint':
      ui.garageTab = world.level.isEndless ? 'endless' : 'paint';
      ui.skinFocus = box.skinId || progress.getActiveSkin(world.level.isEndless).id;
      openMenu('garage');
      break;
    case 'close_modal':
      modal = menuHistory.pop() || null;
      resumeGameplay();
      break;
    case 'garage_tab':
      ui.garageTab = box.tab;
      ui.skinFocus = progress.getActiveSkin(box.tab === 'endless').id;
      break;
    case 'ad_chapter_gate': {
      const station = box.station;
      if (!poki.hasSDK || !progress.chapterGate(station) || adPaused) break;
      if (await poki.rewardedBreak(pauseForAd, resumeAfterAd) &&
          await progress.transaction(() => progress.openChapterWithAd(station))) {
        startMainLevel(station - 1);
      }
      break;
    }
    case 'pick_level':
      startMainLevel(box.idx, false);
      break;
    case 'start_endless':
      if (!progress.isEndlessUnlocked()) break;
      startLevelObj(buildEndlessLevel(1), { showTitle: false });
      break;
    case 'endless_next_wave':

      perkChoices = rollWaystationChoices();
      perkRerolled = false;
      modal = 'perks';
      poki.gameplayStop();
      break;
    case 'ad_reroll_perks':
      if (perkRerolled) break;
      poki.rewardedBreak(pauseForAd, resumeAfterAd).then((ok) => {
        if (!ok) return;
        perkRerolled = true;
        perkChoices = rollWaystationChoices();
        audio.fanfare();
        _toast(L('NEW CHOICES ROLLED!', '已刷新 3 选 1 方案！'));
      });
      break;
    case 'pick_waystation':
      launchNextEndlessWave(box.choice || null);
      break;
    case 'focus_crew':
      if (progress.isRoleUnlocked(box.cardId)) ui.crewFocus = box.cardId;
      break;
    case 'focus_paint':
      ui.skinFocus = box.skinId;
      break;
    case 'equip_cosmetic': {
      const endless = ui.garageTab === 'endless';
      if (await progress.transaction(() => progress.equipCosmetic(box.skinId, endless))) audio.legoSnap(true);
      break;
    }
    case 'save_polaroid': {
      const p = ui.polaroid;
      if (p && p.img && typeof document !== 'undefined') {
        try {
          const out = document.createElement('canvas');
          out.width = 420; out.height = 340;
          const g = out.getContext('2d');
          g.fillStyle = _C1; g.fillRect(0, 0, 420, 340);
          g.strokeStyle = '#0F172A'; g.lineWidth = 8; g.strokeRect(4, 4, 412, 332);
          g.drawImage(p.img, 24, 30, 372, 204);
          g.fillStyle = '#0F172A'; g.font = '900 24px sans-serif'; g.textAlign = 'center';
          g.fillText(p.caption || 'OVERLOAD EXPRESS', 210, 294);
          g.fillStyle = '#64748B'; g.font = '700 13px sans-serif';
          g.fillText(`OVERLOAD EXPRESS · ${world.onBoardCount()} SAVED · ★${world.finalScore}`, 210, 320);
          const a = document.createElement('a');
          a.download = 'overload-express-photo.png';
          a.href = out.toDataURL('image/png');
          a.click();
          _toast(L('📸 PHOTO SAVED!', '📸 纪念照已保存!'), 1.8);
        } catch {}
      }
      break;
    }
    case 'mute':
      audio.toggleMute();
      break;
    case 'toggle_bgm':
      audio.toggleBgm();
      _toast(audio.bgmMuted ? L('MUSIC OFF', '背景音乐已关') : L('MUSIC ON', '背景音乐已开'), 1.2);
      break;
    case 'reset':
      // Poki QA Rule: Mid-run reset NEVER fires an interstitial Commercial Break!
      restartStation();
      break;
    case 'adjust_formation':
    case 'retry': {
      const showFormation = progress.shouldShowFormation(world.level.id);
      if (world.restoreDepartSnapshotToLoading()) {
        world.formationGuideOpen = showFormation;
        clearDriveInput();
        modal = null;
        resultMeta = {};
        resetTripEffects();
        resumeGameplay();
        if (box.id === 'retry' && !showFormation) world.depart();
      } else {
        startLevelObj(world.level.isEndless ? buildEndlessLevel(1) : world.level);
      }
      break;
    }
    case 'next_level': {
      const index = box.idx ?? LEVELS.findIndex(level => level.id === world.level.id) + 1;
      if (index > 0 && index < LEVELS.length && progress.isLevelUnlocked(index)) {
        poki.maybeCommercialBreak(pauseForAd, resumeAfterAd).then(() => startMainLevel(index));
      }
      break;
    }
    case 'pick_loadout_slot': {
      if (!world.canDeploySlot(box.slotIdx)) {
        audio.snap();
        _toast(L('CREW FULL · UNDO OR GO', '人口已满 · 可撤回或发车'), 1.6);
        break;
      }
      if (world.selectLoadoutSlot(box.slotIdx)) {
        audio.characterSwitch(world.squadFilter);
      }
      break;
    }
    case 'undo':
      world.undoLastBatch();
      break;
    case 'depart':
      world.depart();
      break;
    default:
      break;
  }
}

// Unified Pointer Input (Mouse + Touch)
platform.onPointerDown((pts) => {
  if (paused || adPaused) return;
  audio.init();
  for (const pt of pts) {
    const { vx, vy } = screenToVirtual(pt.x, pt.y);
    // Right-click shortcuts on Desktop!
    if (drawnMetrics !== platform.metricsVersion || !ui.acceptsInput(world, uiMode, modal)) continue;
    if (modal === 'result' && !ui.resultReady()) {
      ui.skipResult();
      return;
    }
    if (!pt.isTouch && pt.button === 2) {
      if (uiMode === 'play' && !modal) {
        if (world.phase === _S1 || world.phase === _S2) world.undoLastBatch();
      }
      continue;
    }

    const hit = ui.hitTest(vx, vy);
    const boarding = !modal && uiMode === 'play' && world.isBoardingPhase() && ui.isInPlayArea(vx, vy);
    const local = boarding && grabPtrId === null && sprayPtrId === null && (!hit || hit.id === 'score_guide')
      ? stage.virtualToTrain(vx, vy, world) : null;
    const target = local && world.formationGuideOpen && stage.recommendedPoint;
    // The score strip can share screen space with the top of a guided stack.
    if (target && target.role === world.squadFilter && _hy(target.x - local.x, target.y - local.y) < 15) {
      playerAction();
      world.launchAt(target.x, target.y);
      continue;
    }
    if (modal === 'result') ui.resultFocus = -1;
    if (hit) {
      if (hit.hold) {
        heldButtons.set(pt.id, hit.id);
        if (hit.id === 'jump') world.requestJump();
        retainDriveEdge();
      }
      else handleTapButton(hit);
      continue;
    }
    if (modal) continue;

    if (boarding) {
      if (!local) continue;
      playerAction();
      const scene = stage.virtualToScene(vx, vy);
      const groundY = scene.y - GROUND_Y;
      const picked = world.pickCrewAt(local.x, local.y, scene.x - ORIGIN_X, groundY);
      if (picked && world.startGrabCrew(picked)) {
        grabPtrId = pt.id;
        grabScreenStart = { x: pt.x, y: pt.y };
        if (picked.waiting) world.moveGrabCrew(local.x, local.y, groundY);
        audio.grab(true, picked.typeId === 'fat');
      } else if (world.crewDropZone(local.x, local.y, groundY) === 'platform') {
        continue;
      } else {
        sprayPtrId = pt.id;
        sprayPt = local;
        sprayTimer = 0;
        lastSprayX = local.x;
        lastSprayY = local.y;
        world.launchAt(local.x, local.y);
      }
    } else if (uiMode === 'play' && world.phase === _S0) {
      heldButtons.set(pt.id, null);
    }
  }
});

platform.onPointerMove((pts) => {
  if (modal || paused || adPaused) return;
  for (const pt of pts) {
    if (world.phase === _S0 && heldButtons.has(pt.id)) {
      const old = heldButtons.get(pt.id);
      const point = screenToVirtual(pt.x, pt.y);
      const target = ui.hitTest(point.vx, point.vy);
      const next = target?.hold ? target.id : null;
      heldButtons.set(pt.id, next);
      if (next === 'jump' && old !== next) world.requestJump();
      if (old !== next) retainDriveEdge();
      if (old === 'crouch' && next !== old) releaseDuck();
    } else if (pt.id === grabPtrId && (world.phase === _S1 || world.phase === _S2)) {
      const { vx, vy } = screenToVirtual(pt.x, pt.y);
      const loc = stage.virtualToTrain(vx, vy, world);
      world.moveGrabCrew(loc.x, loc.y, stage.virtualToScene(vx, vy).y - GROUND_Y);
    } else if (pt.id === sprayPtrId && (world.phase === _S1 || world.phase === _S2)) {
      const { vx, vy } = screenToVirtual(pt.x, pt.y);
      const loc = stage.virtualToTrain(vx, vy, world);
      const groundY = stage.virtualToScene(vx, vy).y - GROUND_Y;
      sprayPt = ui.isInPlayArea(vx, vy) && world.crewDropZone(loc.x, loc.y, groundY) !== 'platform' ? loc : null;
    }
  }
});

platform.onPointerUp((pts) => {
  for (const pt of pts) {
    const wasDucking = heldButtons.get(pt.id) === 'crouch';
    if (heldButtons.delete(pt.id)) {
      if (pt.cancelled) bufferedDrive.length = 0;
      else retainDriveEdge();
    }
    if (wasDucking) releaseDuck(pt.cancelled);
    if (pt.id === grabPtrId) {
      grabPtrId = null;
      if (pt.cancelled || _hy(pt.x - grabScreenStart.x, pt.y - grabScreenStart.y) < 4) {
        world.cancelGrabCrew();
      } else {
        const { vx, vy } = screenToVirtual(pt.x, pt.y);
        const loc = stage.virtualToTrain(vx, vy, world);
        const scene = stage.virtualToScene(vx, vy);
        world.releaseGrabCrew(loc.x, loc.y, scene.x - ORIGIN_X, scene.y - GROUND_Y);
      }
      grabScreenStart = null;
    }
    if (pt.id === sprayPtrId) {
      sprayPtrId = null;
      sprayPt = null;
    }
  }
});

// Keyboard Shortcuts (Poki Desktop First!)
platform.onKeyDown((code) => {
  if (adPaused || paused) return;
  audio.init();

  if (modal === 'result') {
    if (!ui.acceptsInput(world, uiMode, modal)) return;
    if (!ui.resultReady()) {
      if (code === 'Space' || code === 'Enter') ui.skipResult();
      return;
    }
    if (!ui.hitboxes.length) return;
    if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(code)) {
      ui.moveResultFocus(code === 'ArrowRight' || code === 'ArrowDown' ? 1 : -1);
    } else if (code === 'KeyR') {
      handleTapButton({ id: 'retry' });
    } else if (code === 'Space' || code === 'Enter') {
      const button = ui.hitboxes[ui.resultFocus] || ui.hitboxes.find(box => box.primary);
      if (button) handleTapButton(button);
    }
    return;
  }
  if (code === 'KeyP' || code === 'Escape') {
    if (modal === 'pause' || ['garage', 'stations', 'score_guide'].includes(modal)) handleTapButton({ id: 'close_modal' });
    else if (!modal && uiMode === 'play' && world.phase !== 'arrived') openMenu('pause');
    return;
  }
  if (code === 'KeyR' && uiMode === 'play' && world.phase !== 'arrived' && (!modal || modal === 'pause')) {
    restartStation();
    return;
  }

  if (uiMode === 'title' && !modal && (code === 'Space' || code === 'Enter')) {
    handleTapButton({ id: 'play_now' });
    return;
  }
  if (modal === 'garage' && ui.garageTab === 'chars') {
    const pick = SQUAD_CARD_LIST[Number(code.slice(5)) - 1];
    if (/^Digit[1-4]$/.test(code) && pick) handleTapButton({ id: 'focus_crew', cardId: pick.id });
    return;
  }
  if (modal || uiMode !== 'play') return;
  if (/^Digit[1-4]$/.test(code) || code === 'Enter' || actionKeys.has(code)) playerAction();
  if (actionKeys.has(code)) retainDriveEdge();

  if (world.phase === _S1 || world.phase === _S2) {
    if (code >= 'Digit1' && code <= 'Digit4') {
      const slotIdx = Number(code.slice(5)) - 1;
      if (world.runCards[slotIdx]) handleTapButton({ id: 'pick_loadout_slot', slotIdx });
    } else if (code === 'KeyZ') {
      world.undoLastBatch();
    } else if (code === 'Space' || code === 'Enter') {
      world.depart();
    }
  } else if (world.phase === _S0 && JUMP_KEYS.includes(code)) {
    world.requestJump();
  }
});

platform.onKeyUp((code) => {
  if (DUCK_KEYS.includes(code)) releaseDuck();
  if (actionKeys.has(code)) retainDriveEdge();
});

// Mouse Wheel to cycle equipped loadout slots cleanly
platform.onWheel((dir) => {
  if (uiMode !== 'play' || modal || (world.phase !== _S1 && world.phase !== _S2)) return;
  const slots = Array.isArray(world.runCards) && world.runCards.length ? world.runCards : null;
  if (slots && slots.length > 1) {
    const curIdx = _mx(0, world.activeSlotIdx || 0);
    for (let step = 1; step <= slots.length; step++) {
      const idx = (curIdx + dir * step + slots.length * 10) % slots.length;
      if (world.canDeploySlot(idx) && world.selectLoadoutSlot(idx)) {
        audio.characterSwitch(slots[idx].typeId);
        break;
      }
    }
    return;
  }
  const unlocked = (world.level && world.level.unlockedTypes) || ['thin'];
  if (unlocked.length <= 1) return;
  const curIdx = _mx(0, unlocked.indexOf(world.squadFilter));
  for (let step = 1; step <= unlocked.length; step++) {
    const tid = unlocked[(curIdx + dir * step + unlocked.length * 10) % unlocked.length];
    if (world.canDeploy(tid) && world.selectSquad(tid)) {
      audio.characterSwitch(tid);
      break;
    }
  }
});

platform.onHide(() => {
  paused = true;
  clearDriveInput();
  cancelBoardingInput();
  world.bridgeBank = null;
  audio.setPaused(true);
  poki.gameplayStop();
});
platform.onShow(() => {
  paused = false;
  audio.setPaused(adPaused);
  resumeGameplay();
});

function resetTripEffects() {
  sceneCamera.reset();
  towerImpact.reset();
  director.reset();
  scenePhotos.clear();
  announcedMoments.clear();
  finishFrame = null;
  queuedPhoto = null;
  photoPriority = 0;
  ui.setPolaroid(null);
  stage.clearTransientEffects();
}

function queueSceneShot(id, caption, priority, { first = false, arrival = false, x = 0, y = TRAIN.roofY - 45 } = {}) {
  const shot = { id, caption, priority, first, arrival, x, y };
  if (sceneCamera.request(shot)) queuedPhoto = shot;
}

function rememberPhoto(shot) {
  const img = scenePhotos.get(shot.id) || stage.capturePolaroid(platform.canvas, world, shot.arrival ? null : shot);
  if (!img) return;
  if (!scenePhotos.has(shot.id)) scenePhotos.set(shot.id, img);
  if (shot.priority >= photoPriority) {
    photoPriority = shot.priority;
    ui.setPolaroid(img, shot.caption);
  }
}

function drawShutterFrame(ctx, alpha, left, right) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#fff8e5';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  const width = Math.min(520, (right - left) * 0.65);
  for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
    const x = VW / 2 + dx * width / 2, y = VH * 0.5 + dy * 153;
    ctx.beginPath();
    ctx.moveTo(x - dx * 27, y); ctx.lineTo(x, y); ctx.lineTo(x, y - dy * 27);
    ctx.stroke();
  }
  ctx.restore();
}

// Drain physics events -> crisp comic pops & audio
function handleEvents() {
  if (uiMode === 'title') { world.drainEvents(); return; }
  for (const ev of world.drainEvents()) {
    if (ev.type === 'beat') {
      // The music clock advances independently in tick().
    } else if (ev.type === 'launch') {
      audio.launch(ev.count, ev.special);
      const lTier = typeof world.getStackTierAtY === 'function' ? world.getStackTierAtY(ev.y) : 1;
      if (lTier >= 2) _bg(ev.x, ev.y);
      _shk(_mn(5, 1.5 + ev.count * 0.6));
    } else if (ev.type === 'legoSnap') {
      audio.legoSnap(true);
      _bg(ev.x, ev.y);
      if (ev.tag !== 'PARKOUR READY!') {
        _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, trTag(ev.tag), _C0, 18);
      }
    } else if (ev.type === 'legoTaboo') {
      if (ev.warningTarget) stage.crownWarnings.set(ev.warningTarget, 0.36);
      audio.snap();
      _shk(4);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 26, trTag(ev.text), _C3, 18);
    } else if (ev.type === 'jump') {
      audio.jump(ev.superJump, ev.perfectJump);
      _shk(ev.superJump || ev.perfectJump ? 6.5 : 3.5);
      if (ev.perfectJump) {
        stage.pulseZoom(1.05, 0.26, 0, TRAIN.roofY - 56);
        _bg(0, TRAIN.roofY - 12);
      }
      if (!ev.physicalCombo) {
        const txt = ev.perfectJump ? L('PERFECT JUMP!', '完美起跳！') : ev.superJump ? L('MEGA JUMP!', '超级跳跃！') : L('JUMP!', '跳跃！');
        _pop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 78, txt, _C0, 22);
      }
    } else if (ev.type === 'closeCall') {
      audio.skillChime();
      stage.pulseZoom(1.055, 0.28, ev.x, ev.y);
      _shk(5.5);
      _bg(ev.x, ev.y);
      const cTxt = ev.combo >= 2
        ? L(`⚡ PERFECT DUCK! · ${ev.combo} HITS`, `⚡ 极限缩头 · 连续 ${ev.combo} 次`)
        : L('⚡ PERFECT DUCK!', '⚡ 极限缩头！');
      if (!world.bridgeBank) _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y, cTxt, _C2, 23);
    } else if (ev.type === 'crewDismiss') {
      audio.undo();
      if (ev.refund) _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 20, L('CREW SPOT +1', '人口 +1'), '#94A3B8', 18);
    } else if (ev.type === 'cliffhanger') {
      audio.snap();
      _shk(4);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 36, L('JUMP TO PULL UP!', '按跳跃拉回乘客！'), '#EF4444', 22);
    } else if (ev.type === 'clutchSave') {
      audio.skillChime();
      stage.pulseZoom(1.06, 0.30, ev.x, ev.y);
      _shk(6);
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, L(`CLUTCH SAVE!!`, `绝命拉回!!`), _C2, 24);
    } else if (ev.type === 'bellyBounce') {
      audio.bellyBounce();
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 37, L('BELLY LAUNCH', '肚皮弹射') + ' +' + ev.boost + '%', '#FB923C', 24);
    } else if (ev.type === 'passingWarn') {
      audio.passingHorn();
      _shk(4);
    } else if (ev.type === 'passingClear') {
      audio.skillChime();
      _bg(0, TRAIN.roofY - 60);
      _pop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 82, L('EXPRESS DODGE!', '会车险过! '), _C2, 22);
    } else if (ev.type === 'mailCatch' || ev.type === 'mailClear' || ev.type === 'mailDrop' || ev.type === 'mailMiss') {
      const good = ev.type === 'mailCatch' || ev.type === 'mailClear';
      audio.legoSnap(good);
      const text = ev.type === 'mailCatch' ? L('MAIL ABOARD!', '接到邮袋！') : ev.type === 'mailClear'
        ? L('MAIL SAFE!', '邮袋过桥！') : ev.type === 'mailMiss' ? L('MAIL MISSED', '错过邮袋') : L('MAIL DROPPED!', '邮袋掉了！');
      if (ev.type !== 'mailClear' || !world.carriedTowerCoins()) {
        _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 52, text, good ? '#ffe29e' : '#ffb4a0', 25);
      }
    } else if (ev.type === 'skyRing') {
      if (ev.toy) audio.toyPop(ev.toy, ev.toyStreak);
      else audio.skyRing(ev.tier || ev.combo);
      if (ev.tier) {
        if (ev.count === 1 && world.level.id === 's1') {
          _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 26, L('BRING COINS HOME TO SCORE', '带金币到站就加分'), '#ffcf62', 22);
        } else if (ev.firstHeld) _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 26, L('CARRY TO STATION!', '护送金币到站！'), '#ffcf62', 21);
        if (ev.last && ev.tier === 5) _bg(ev.x, ev.y);
        continue;
      }
      _bg(ev.x, ev.y);
      if (ev.toyStreak > 1) _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, '×' + ev.toyStreak, _C0, 25);
      else if (!ev.toy) _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, L('COIN CAUGHT', '捡到金币'), _C0, 22);
      if (ev.toyStreak === 3 && world.rampFlight) queueSceneShot('air-loot', L('AIR TOY CHAIN!', '空中连爆！'), 2, ev);
    } else if (ev.type === 'bridgeRun') {
      audio.launch(1, true);
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X - 40, GROUND_Y + ev.y - 36, L('SKYWALK!', '跃上天桥！'), _C1, 21);
    } else if (ev.type === 'skywalkClear') {
      _pop(ORIGIN_X - 40, GROUND_Y + ev.y - 36, L('SKYWALK CLEAR!', '跑完黄桥！'), _C1, 21);
    } else if (ev.type === 'engineBoost') {
      audio.throttle();
    } else if (ev.type === 'engineBrake') {
      if (world.speed > world.level.maxSpeed * 0.48) audio.brakeScreech();
    } else if (ev.type === 'duck') {
      audio.duck();
    } else if (ev.type === 'rampLand') {
      audio.landing(ev.strength);
      stage.land(ev.strength);
    } else if (ev.type === 'crateSmash') {
      if (uiMode === 'play' && !modal && !reducedMotion.matches) towerImpact.triggerCrate();
      audio.crateCrack();
      stage.burstCrate(ev.x, ev.y, world);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 28, L('CRATE SMASH!', '木箱撞碎！'), '#ffc16f', 24);
    } else if (ev.type === 'crateBump') {
      audio.bonk();
    } else if (ev.type === 'rockClear') {
      queueSceneShot('rock-clear', L('CLEAN ROCK HOP!', '险跃暗石！'), 2, ev);
    } else if (ev.type === 'gapDrop' || ev.type === 'rockBump') {
      audio.bonk();
      if (ev.type === 'rockBump') stage.railImpact(world, ev.x, ev.y);
      _pop(ORIGIN_X + ev.x, GROUND_Y + TRAIN.roofY - 50,
        ev.type === 'gapDrop' ? L('SHORT JUMP!', '没跳过去！') : L('REAR WHEEL HIT!', '后轮磕石！'), '#ffc16f', 23);
    } else if (ev.type === 'royalRivals') {
      queueSceneShot('royal-rivals', L('ROYAL TUSSLE!', '双王互推！'), 2, ev);
    } else if (ev.type === 'onTime') {
      audio.skillChime();
      _pop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 110, L('ON TIME +', '准点 +') + ev.bonus, _C2, 25);
    } else if (ev.type === 'braking') {
      _shk(4);
      _pop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 88, L('⚠ BRAKE AHEAD', '⚠ 前方进站制动'), '#F59E0B', 20);
    } else if (ev.type === 'towerTension') {
      audio.towerTension();
    } else if (ev.type === 'towerBreak') {
      if (uiMode === 'play' && !modal && !reducedMotion.matches) towerImpact.trigger();
      audio.towerSnap();
      stage.burstTowerSnap(world, ev.x, ev.y);
      if (!reducedMotion.matches) _shk(8);
      if (ev.typeId === 'vip') {
        const king = world.people.find(p => p.id === ev.riderId);
        if (king) stage.releaseCrown(king, world);
      }
    } else if (ev.type === 'snap') {
      audio.snap();
    } else if (ev.type === 'bonk') {
      audio.bonk();
      _shk(7);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 20, L('BONK! DUCK!', '撞头啦！快低头！'), _C3, 24);
      director.observe(ev);
    } else if (ev.type === 'honk') {
      audio.trainHorn();
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X + ev.x - 20, GROUND_Y + ev.y - 20, L('HONK! 🚂', '呜呜—！🚂'), '#FEF08A', 22);
    } else if (ev.type === 'feverStart') {
      audio.feverBurst();
      stage.burstConfetti();
      _shk(7);
      _pop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 96, L('🔥 OVERLOAD FEVER!!', '🔥 超载狂热冲刺!!'), '#FB923C', 28);
    } else if (ev.type === 'strike') {
      audio.bowlingStrike();
      stage.triggerImpactZoom(ev.x, ev.y, L('STRIKE!', '保龄球全倒！'), '#FB7185');
      queueSceneShot('strike', L('STRIKE!', '保龄球全倒！'), 1, ev);
    } else if (ev.type === 'sceneShot') {
      const moment = RUN_MOMENT_BY_ID[ev.moment];
      const first = !announcedMoments.has(moment.id);
      queueSceneShot(moment.id, L(...moment.name), 3, { first, x: ev.x, y: ev.y });
    } else if (ev.type === 'perfectStop') {
      audio.scoreTick(_mn(7, (world.comboCount || 1) + 2));
      _bg(0, TRAIN.roofY - 50);
      _pop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 90, L('★ PERFECT STOP!', '★ 完美稳停！') + (ev.bonus ? ' +' + ev.bonus : ''), _C2, 24);
    } else if (ev.type === 'hairline') {
      audio.scoreTick(7);
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X, GROUND_Y + ev.y - 16, L('HAIRLINE!', '剃头擦边！') + (ev.bonus ? ' +' + ev.bonus : ''), '#FEF08A', 25);
      queueSceneShot('hairline_triple', L('HAIRLINE!', '贴脸过桥！'), 2, ev);
    } else if (ev.type === 'bridgeBank') {
      audio.skyRing(5);
      _bg(0, TRAIN.roofY - 47);
      _pop(ORIGIN_X + 85, GROUND_Y + TRAIN.roofY - 122, L(ev.count + ' COINS SAFE', ev.count + ' 枚金币已存'), '#a8ffe1', 26);
    } else if (ev.type === 'coinSpill') {
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 48, L('-' + ev.count + ' HELD COINS', '掉了 ' + ev.count + ' 枚金币'), '#ffb591', 22);
    } else if (ev.type === 'fall') {
      audio.fall();
      director.observe(ev);
      if (ev.typeId === 'vip') {
        const king = world.people.find(p => p.id === ev.riderId);
        if (king) stage.releaseCrown(king, world);
        queueSceneShot('fallen_king', L('FAREWELL, MAJESTY', '陛下走好！'), 3, ev);
        _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, L(`KING FELL!`, `国王跌落！`), '#F59E0B', 22);
      } else if (ev.comboBroken >= 2) {
        _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 22, L(`COMBO LOST!`, `连击中断！`), _C3, 19);
      } else if (ev.scoreWeight >= 3) {
        _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 22, L('RIDER LOST', '乘客跌落'), _C3, 18);
      }
    } else if (ev.type === 'waystationArrive' || ev.type === 'waystationPass') {
      audio.legoSnap(true);
      _pop(ORIGIN_X, GROUND_Y - 225, ev.banked ? L('CARGO SECURED', '货物已存妥') : L('PLATFORM PASSED', '经过补给站'), '#ffdc82', 22);
    } else if (ev.type === 'waystationDepart') {
      audio.whistle();
      _shk(6);
    } else if (ev.type === 'depart') {
      audio.whistle();
      _shk(7);
    } else if (ev.type === 'endlessWave') {
      _toast(L('WAVE ' + ev.wave + ' · ' + ev.population + ' CREW SPOTS', '第 ' + ev.wave + ' 波 · 可上车 ' + ev.population + ' 人'), 1.8);
    } else if (ev.type === 'arrived') {
      finishArrival(world);
    }
  }
}

async function finishArrival(trip) {
  poki.gameplayStop();
  const rank = trip.rankOf(trip.finalScore);
  const runMoments = runMomentsAtArrival(trip);
  const rec = await progress.settleArrival(trip.level, trip.rankScore(trip.finalScore), rank.name, trip.finalCount);
  if (trip !== world || world.phase !== 'arrived') return;
  if (rec.gate) rec.gateAdAvailable = Boolean(poki.hasSDK && window.PokiSDK?.rewardedBreak);
  const fresh = runMoments.find(id => !announcedMoments.has(id));
  const moment = RUN_MOMENT_BY_ID[fresh || runMoments[0]];
  if (moment) rec.sceneTitle = { en: moment.name[0], zh: moment.name[1], color: moment.color };
  resultMeta = rec;
  const needArrivalShot = fresh || !ui.polaroid?.img;
  finishFrame = { age: 0, shown: !needArrivalShot };
  if (needArrivalShot) {
    const caption = moment ? L(...moment.name) : rank.idx > 0 ? L('SAFE DELIVERY', '满载到站') : L('NEXT TIME', '下次一定');
    queueSceneShot(moment?.id || 'station', caption, fresh ? 4 : 1, { first: Boolean(fresh), arrival: true });
  }
  if (rank.idx > 0) {
    audio.fanfare();
    if (!reducedMotion.matches) stage.burstConfetti();
  }
}

// Refresh the visible wallet and station records after another tab commits a result.
window.addEventListener('storage', event => {
  if (event.key === 'overload_express_poki_v2') progress.data = progress.load();
});

// New players board immediately. Returning players can continue or choose another route.
if (previewDaily) {
  startLevelObj(buildDailyLevel(), { showTitle: false });
} else {
  startMainLevel(
    previewLevelIdx !== null ? previewLevelIdx : _mn(progress.data.unlockedIdx, LEVELS.length - 1),
    previewLevelIdx === null && progress.data.hasPlayed,
    previewLevelIdx !== null
  );
}
poki.init().then(resumeGameplay);

let lastMs = performance.now();
let acc = 0;
let bgmAcc = 0;
let bgmStep = 0;

function tick(now) {
  requestAnimationFrame(tick);
  const elapsed = _mx(0, (now - lastMs) / 1000);
  const rawDt = _mn(0.05, elapsed);
  lastMs = now;
  computeViewport();
  let viewfinder = {};

  if (!paused && !adPaused) {
    if (uiMode === 'play' && !modal && world.phase !== 'arrived') {
      const running = world.phase === _S0;
      const pace = _mn(1.28, _mx(0.65, world.speed / world.level.maxSpeed));
      const stepDur = running ? 0.175 / pace : 0.26;
      bgmAcc += rawDt;
      if (bgmAcc >= stepDur) {
        bgmAcc -= stepDur;
        audio.railBeat(bgmStep++, running, Boolean(world.terminalBrakeActive));
      }
    }
    ui.update(rawDt);
    if (modal === 'result' && ui.stampPending && ui.resultAge >= ui.gradeAt) {
      ui.stampPending = false;
      audio.rankStamp(world.rankOf(world.finalScore).idx);
    }
    if (modal === 'result' && ui.awardPending && ui.resultAge >= ui.awardAt) {
      ui.awardPending = false;
      audio.scoreTick(6);
    }


    // Spray drag launch (guarded against accidental double-spend on quick clicks)
    if (sprayPtrId !== null && sprayPt && (world.phase === _S1 || world.phase === _S2) && !modal) {
      sprayTimer += rawDt;
      const moved = _hy(sprayPt.x - lastSprayX, sprayPt.y - lastSprayY);
      if (sprayTimer >= 0.28 || moved >= 56) {
        sprayTimer = 0;
        lastSprayX = sprayPt.x;
        lastSprayY = sprayPt.y;
        world.launchAt(sprayPt.x, sprayPt.y);
      }
    }

    director.advance(rawDt);
    const duringTowerImpact = towerImpact.active;
    const impactDt = towerImpact.advance(elapsed);
    if (uiMode === 'play' && !modal) {
      viewfinder = sceneCamera.advance(rawDt, duringTowerImpact || world.blackBridgeDanger(), reducedMotion.matches);
      if (viewfinder.shot?.first) {
        const shot = viewfinder.shot;
        announcedMoments.add(shot.id);
        stage.showBanter(shot.caption, '#ffe089', 1.0);
        audio.trainHorn();
        if (viewfinder.animated) stage.pulseZoom(1.04, 0.34, shot.x, shot.y);
      }
      if (viewfinder.animated) audio.shutterSnap();
      if (finishFrame?.shown) {
        finishFrame.age += rawDt;
        if (!sceneCamera.active && finishFrame.age >= 0.08) {
          openResult();
          finishFrame = null;
          computeViewport();
        }
      }
    }
    const simDt = duringTowerImpact ? _mn(rawDt, impactDt) : rawDt * (viewfinder.scale ?? 1);
    if (!modal) {
      if (uiMode === 'title' && world.phase === 'arrived' && world.settleTime >= 0.7) {
        startLevelObj(world.level, { showTitle: true });
      }
      const pedal = uiMode === 'title' && world.phase === _S0
        ? world.drivingCue()?.pedal === 'brake' ? -1 : 1
        : uiMode === 'play' ? heldDrive() : 0;
      director.beginFrame();
      acc += simDt;
      while (acc >= DT) {
        world.setDriveInput(bufferedDrive.shift() ?? pedal);
        world.setCrouching(uiMode === 'play' ? heldDuck() : world.drivingCue()?.pedal === 'brake');
        world.setJumpHeld(uiMode === 'play' ? heldJump() : world.time - world.lastJumpAt < 0.3);
        if (uiMode === 'title' && ['ramp', 'skywalk'].includes(world.drivingCue()?.kind) && world.jumpCooldown <= 0) world.requestJump();
        world.step(DT);
        acc -= DT;
        if (uiMode === 'play' && !reducedMotion.matches &&
            world.events.some(event => event.type === 'towerBreak' || event.type === 'crateSmash')) {
          handleEvents();
          if (towerImpact.active) {
            acc = 0;
            break;
          }
        }
      }
      handleEvents();
      director.endFrame();
    }
    stage.updateFx(rawDt, world);
  }

  // Hover preview point (Desktop mouse hover during loading or waystation!)
  const grabbed = world.grabbedPerson;
  let previewPt = grabbed ? { x: grabbed.p0.x, y: grabbed.p0.y + grabbed.spec.bone / 2 } : sprayPt;
  let cursor = grabbed ? 'grabbing' : '';
  if (!previewPt && uiMode === 'play' && !modal && (world.phase === _S1 || world.phase === _S2) && platform.hover.active) {
    const { vx, vy } = screenToVirtual(platform.hover.x, platform.hover.y);
    if (!world.grabbedPerson && ui.isInPlayArea(vx, vy)) {
      const loc = stage.virtualToTrain(vx, vy, world);
      const scene = stage.virtualToScene(vx, vy);
      if (world.pickCrewAt(loc.x, loc.y, scene.x - ORIGIN_X, scene.y - GROUND_Y)) cursor = 'grab';
      else if (world.crewDropZone(loc.x, loc.y, scene.y - GROUND_Y) !== 'platform') previewPt = loc;
    }
  }
  if (platform.canvas.style.cursor !== cursor) platform.canvas.style.cursor = cursor;

  const ctx = platform.ctx;
  ctx.save();
  ctx.setTransform(platform.dpr, 0, 0, platform.dpr, 0, 0);
  if (platform.winH > platform.winW) {
    ctx.fillStyle = '#172b39';
    ctx.fillRect(0, 0, platform.winW, platform.winH);
  }
  ctx.translate(viewOffX, viewOffY);
  ctx.scale(viewScale, viewScale);

  const topV = -viewOffY / viewScale;
  const bottomV = (platform.winH - viewOffY) / viewScale;
  const rotateFooter = platform.winH > platform.winW && platform.isTouchDevice ? 54 / viewScale : 0;
  const cleanPhoto = !modal && Boolean(queuedPhoto || viewfinder.shot);
  stage.draw(ctx, world, previewPt, {
    topV, bottomV,
    showPlayHud: uiMode === 'play' && !modal && !cleanPhoto,
    isTouch: platform.isTouchDevice,
    skin: progress.getActiveSkin(world.level.isEndless),
    riderSkins: world.level.isEndless ? {} : progress.getRiderSkins(),
    leftV,
    rightV,
    formationGuide: world.formationGuideOpen && FORMATION_GUIDES[world.level.id],
  });
  if (!modal && queuedPhoto) {
    rememberPhoto(queuedPhoto);
    queuedPhoto = null;
  }
  if (viewfinder.shot && !modal) {
    rememberPhoto(viewfinder.shot);
    if (finishFrame && viewfinder.shot.arrival) finishFrame.shown = true;
  }
  if (viewfinder.flash && !modal) drawShutterFrame(ctx, viewfinder.flash, leftV, rightV);
  if (uiMode === 'play' && !modal && stage.banner && (world.phase === 'arrived' ||
      (!world.tunnelAlert && !world.passingAlert && !world.terminalBrakeActive && !world.tipWarning))) {
    stage.drawBanterBanner(ctx);
  }

  ui.draw(ctx, {
    world,
    uiMode,
    modal,
    muted: audio.muted,
    bgmMuted: audio.bgmMuted,
    viewScale,
    topV, bottomV: bottomV - rotateFooter,
    progress,
    leftV,
    rightV,
    isTouch: platform.isTouchDevice,
    perkChoices,
    perkRerolled,


    resultMeta,
  });
  drawnMetrics = platform.metricsVersion;
  if (rotateFooter) {
    ctx.fillStyle = '#172b39';
    ctx.fillRect(leftV, bottomV - rotateFooter, rightV - leftV, rotateFooter + 1);
  }

  ctx.restore();
}

requestAnimationFrame(tick);
