import {
  WRECK_PHOTO_AT, WRECK_RESULT_DELAY, ARRIVAL_RESULT_DELAY, IMPACT_TIMING,
} from './src/config/feedback.js';
import { SAVE_KEY } from './src/config/progression.js';
import {
  LEVELS, PASSENGER_META, SQUAD_CARDS, SQUAD_CARD_LIST, buildEndlessLevel,
} from './src/core/levels.js';
import { toggleLang, setLang, L, trRole, trCardName, trSkinName, trTag } from './src/core/i18n.js';
import { World, DT } from './src/core/physics.js';
import { RUN_MOMENT_BY_ID, SceneCamera, runMomentsAtArrival } from './src/core/highlights.js';
import { StageRenderer } from './src/core/render.js';
import { VW, VH, ORIGIN_X, GROUND_Y, VIEWPORT } from './src/config/ui.js';
import { AudioEngine } from './src/core/audio.js';
import { ProgressStore } from './src/core/progress.js';
import { ImpactDirector, TowerImpactClock } from './src/core/director.js';
import { PokiBridge } from './src/platform/poki_sdk.js';
import {
  WebPlatform, BRAKE_KEYS, BOOST_KEYS, JUMP_KEYS, DUCK_KEYS, readDriveInput, readDuckInput,
  readJumpInput,
} from './src/platform/input_web.js';
import { PokiUI } from './src/platform/ui_poki.js';

// Overload Express — Poki Web Edition Entry Point
const _S0='running',_S1='loading';
const _C0='#FACC15',_C1='#38BDF8',_C2='#22C55E',_C3='#FB7185';
const { max: _mx, min: _mn, abs: _ab, sin: _sn, cos: _cs, PI: _PI, round: _rd, floor: _fl, hypot: _hy, sqrt: _sq } = Math;

const platform = new WebPlatform().init();
const poki = new PokiBridge();
const progress = new ProgressStore();
// Optional preview/reset params (?reset=1, ?level=1..18)
let previewLevelIdx = null;
try {
  const qs = new URLSearchParams(window.location.search);
  const localPreview = ['127.0.0.1','localhost','[::1]'].includes(window.location.hostname);
  if (localPreview && qs.get('reset') === '1') {
    if (window.localStorage) window.localStorage.removeItem(SAVE_KEY);
    progress.data = progress.load();
  }
  if (qs.has('level')) {
    const requested = _mx(0, _mn(LEVELS.length - 1, (parseInt(qs.get('level'), 10) || 1) - 1));
    if (localPreview || progress.isLevelUnlocked(requested)) previewLevelIdx = requested;
  }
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

const firstLevel = LEVELS[_mn(progress.data.unlockedIdx, LEVELS.length - 1)];
let world = new World(firstLevel, 101, {
  deck: progress.getActiveDeckForLevel(firstLevel),
  vehicleId: progress.getVehicleId(firstLevel),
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
  const portraitLayout = VIEWPORT.portrait;
  const portraitWidth = modal ? portraitLayout.modal : uiMode === 'title' ? portraitLayout.title
    : runningPortrait ? portraitLayout.driving : Math.max(portraitLayout.boardingMin, world.vehicle.halfW * 2 + portraitLayout.vehicleMargin);
  const width = portrait ? portraitWidth : VW;
  const height = portrait && boarding ? portraitLayout.boardingHeight : VH;
  const room = platform.winH - (portrait && platform.isTouchDevice ? portraitLayout.footer : 0);
  viewScale = _mn(platform.winW / width, room / height);
  viewOffX = (platform.winW - VW * viewScale) / 2;
  viewOffY = (room - height * viewScale) * (portrait && boarding ? portraitLayout.boardingAlignment : 0.5);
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
  // Translate against the painted frame. A pointer can switch input mode before redraw.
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

function retainDriveEdge(jumpPressed = false) {
  if (uiMode !== 'play' || modal || paused || adPaused || world.phase !== _S0) return;
  const next = heldDrive();
  if ((sceneCamera.active || towerImpact.active) && next !== (bufferedDrive.at(-1) ?? world.driveInput)) bufferedDrive.push(next);
  world.setDriveInput(next);
  world.setCrouching(heldDuck());
  const jumpHeld = heldJump();
  if (jumpPressed && jumpHeld && !world.jumpHeld) world.requestJump();
  world.setJumpHeld(jumpHeld);
}

function clearDriveInput() {
  bufferedDrive.length = 0;
  heldButtons.clear();
  for (const key of actionKeys) platform.keys.delete(key);
  world.clearActions();
}

function resumeGameplay() {
  if (hasPlayerAction && poki.ready && uiMode === 'play' && !modal && (world.phase === _S0 || world.isBoardingPhase()) && !paused && !adPaused) poki.gameplayStart();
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
  cancelBoardingInput();
  modal = name;
  poki.gameplayStop();
}

function startLevelObj(levelObj, { showTitle = false, setup = null } = {}) {

  const detSeed = 1000 + (levelObj.index || 1) * 97 + (levelObj.wave || 0) * 31;
  world = new World(levelObj, detSeed, {
      deck: progress.getActiveDeckForLevel(levelObj),
      vehicleId: progress.getVehicleId(levelObj),
  });
  uiMode = showTitle ? 'title' : 'play';
  modal = null;
  menuHistory.length = 0;
  clearDriveInput();
  cancelBoardingInput();

  resultMeta = {};

  resetTripEffects();
  if (showTitle) {
    // The title uses the same attachment rules as boarding, including the short wheelbase.
    for (const side of [-1, 1]) {
      const x = side * world.vehicle.halfW * 0.72;
      for (let layer = 0; layer < 3; layer++) {
        const support = layer && world.people.at(-1);
        if (world.launchAt(support ? support.p1.x + 5 * side : x,
            support ? support.p1.y - 48 : world.vehicle.roofY - 12, 0, { free: true, typeId: 'thin' })) {
          world.finishFly(world.people.at(-1));
        }
      }
    }
    world.depart();
    poki.gameplayStop();
  } else {
    world.restoreBoarding(setup);
    resumeGameplay();
  }
}

function launchNextEndlessWave() {
  const nextWave = (world.level.wave || 1) + 1;
  if (!world.continueEndlessWave(buildEndlessLevel(nextWave))) return;

  resultMeta = {};

  modal = null;
  uiMode = 'play';
  resetTripEffects();
  audio.fanfare();
  resumeGameplay();
}

function startMainLevel(idx, showTitle = false, preview = false) {
  const safeIdx = _mx(0, _mn(LEVELS.length - 1, idx));
  if (!preview && !progress.isLevelUnlocked(safeIdx)) return false;
  startLevelObj(LEVELS[safeIdx], { showTitle });
  return true;
}

function restartStation(keepCrew = false) {
  const setup = keepCrew ? world.departureSetup : null;
  startLevelObj(world.level.isEndless ? buildEndlessLevel(1) : world.level, { setup });
}

function pauseForAd() {
  adPaused = true;
  clearDriveInput();
  cancelBoardingInput();
  audio.setPaused(true);
}

function resumeAfterAd() {
  adPaused = false;
  audio.setPaused(paused);
  resumeGameplay();
}

async function handleTapButton(box) {
  audio.init();
  if (['pick_loadout_slot', 'pick_level', 'depart', 'reset', 'undo', 'jump'].includes(box.id)) playerAction();
  switch (box.id) {
    case 'pause':
      openMenu('pause');
      break;
    case 'score_guide':
      openMenu('score_guide');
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
    case 'toggle_lang':
      toggleLang();
      syncDomLang();
      audio.launch(1, true);
      _toast(L('LANGUAGE: ENGLISH', '已切换语言：简体中文'), 1.4);
      break;
    case 'open_garage':
      ui.garageTab = 'vehicles';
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
      if (modal === 'endless_vehicle') ui.endlessDraft = null;
      modal = menuHistory.pop() || null;
      resumeGameplay();
      break;
    case 'garage_tab':
      ui.garageTab = box.tab;
      ui.skinFocus = progress.getActiveSkin(box.tab === 'endless').id;
      break;
    case 'pick_vehicle': {
      if (!await progress.transaction(() => progress.selectVehicle(box.vehicleId, world.level.isEndless))) break;
      if (world.isBoardingPhase() && !world.onBoardCount() && !world.stationLine.length) {
        const level = world.level;
        startLevelObj(level);
        openMenu('garage');
      } else {
        _toast(L('SELECTED FOR THE NEXT BOARDING', '下次装人使用'), 1.6);
      }
      break;
    }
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
    case 'start_endless': {
      if (!progress.isEndlessUnlocked() || modal === 'endless_vehicle') break;
      const level = buildEndlessLevel(1);
      const vehicleId = progress.getVehicleId(level);
      ui.endlessDraft = { level, vehicleId, starting: false };
      ui.focusByScreen.set('endless_vehicle', `pick_endless_vehicle:${vehicleId}`);
      openMenu('endless_vehicle');
      break;
    }
    case 'pick_endless_vehicle': {
      const draft = ui.endlessDraft;
      if (modal === 'endless_vehicle' && draft && !draft.starting && progress.isVehicleUnlocked(box.vehicleId)) {
        draft.vehicleId = box.vehicleId;
      }
      break;
    }
    case 'confirm_endless': {
      const draft = ui.endlessDraft;
      if (modal !== 'endless_vehicle' || !draft || draft.starting) break;
      draft.starting = true;
      try {
        const selected = await progress.transaction(() => ui.endlessDraft === draft &&
          progress.isEndlessUnlocked() && progress.selectVehicle(draft.vehicleId, true));
        if (selected && ui.endlessDraft === draft && modal === 'endless_vehicle') {
          ui.endlessDraft = null;
          playerAction();
          startLevelObj(draft.level);
        }
      } finally {
        draft.starting = false;
      }
      break;
    }
    case 'endless_next_wave':
      launchNextEndlessWave();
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
    case 'retry':
      restartStation(true);
      break;
    case 'clear_boarding':
      if (world.clearBoarding()) audio.undo();
      break;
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
        if (world.phase === _S1) world.undoLastBatch();
      }
      continue;
    }

    const hit = ui.hitTest(vx, vy);
    const boarding = !modal && uiMode === 'play' && world.isBoardingPhase() && ui.isInPlayArea(vx, vy);
    const local = boarding && grabPtrId === null && sprayPtrId === null && (!hit || hit.id === 'score_guide')
      ? stage.virtualToTrain(vx, vy, world) : null;
    ui.keyboardFocus = false;
    if (hit) {
      if (hit.hold) {
        heldButtons.set(pt.id, hit.id);
        retainDriveEdge(hit.id === 'jump');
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
      if (picked?.boardingLocked) {
        _toast(L('VETERAN · SEAT LOCKED', '老乘客 · 位置已锁定'), 1.4);
      } else if (picked && world.startGrabCrew(picked)) {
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
      if (old !== next) retainDriveEdge(next === 'jump');
    } else if (pt.id === grabPtrId && world.phase === _S1) {
      const { vx, vy } = screenToVirtual(pt.x, pt.y);
      const loc = stage.virtualToTrain(vx, vy, world);
      world.moveGrabCrew(loc.x, loc.y, stage.virtualToScene(vx, vy).y - GROUND_Y);
    } else if (pt.id === sprayPtrId && world.phase === _S1) {
      const { vx, vy } = screenToVirtual(pt.x, pt.y);
      const loc = stage.virtualToTrain(vx, vy, world);
      const groundY = stage.virtualToScene(vx, vy).y - GROUND_Y;
      sprayPt = ui.isInPlayArea(vx, vy) && world.crewDropZone(loc.x, loc.y, groundY) !== 'platform' ? loc : null;
    }
  }
});

platform.onPointerUp((pts) => {
  for (const pt of pts) {
    if (heldButtons.delete(pt.id)) {
      if (pt.cancelled) bufferedDrive.length = 0;
      else retainDriveEdge();
    }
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
platform.onKeyDown((code, event) => {
  if (adPaused || paused) return;
  audio.init();
  if (modal === 'wreck') {
    if (!event.repeat && (code === 'Space' || code === 'Enter' || code === 'KeyR')) {
      event.preventDefault();
      platform.keys.delete(code);
      restartStation(true);
    }
    return;
  }

  const canNavigate = modal || uiMode === 'title' || world.isBoardingPhase();
  const ready = canNavigate && ui.acceptsInput(world, uiMode, modal);
  if (ready && code === 'Tab' && !event.ctrlKey && !event.altKey && !event.metaKey) {
    event.preventDefault();
    ui.moveMenuFocus(event.shiftKey ? -1 : 1);
    return;
  }
  if (ready && (modal || uiMode === 'title') && ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(code)) {
    ui.moveMenuFocus(code === 'ArrowRight' || code === 'ArrowDown' ? 1 : -1, true);
    return;
  }

  if (modal === 'result') {
    if (!ui.acceptsInput(world, uiMode, modal)) return;
    if (!ui.resultReady()) {
      if (code === 'Space' || code === 'Enter') ui.skipResult();
      return;
    }
    if (!ui.hitboxes.length) return;
    if (code === 'KeyR') {
      handleTapButton({ id: 'retry' });
    } else if (code === 'Space' || code === 'Enter') {
      const button = ui.focusedMenuBox() || ui.hitboxes.find(box => box.primary);
      if (button) handleTapButton(button);
    }
    return;
  }
  if (code === 'KeyP' || code === 'Escape') {
    if (modal === 'pause' || ['garage', 'stations', 'score_guide', 'endless_vehicle'].includes(modal)) handleTapButton({ id: 'close_modal' });
    else if (!modal && uiMode === 'play' && world.phase !== 'arrived') {
      ui.keyboardFocus = true;
      openMenu('pause');
    }
    return;
  }
  if (code === 'KeyR' && uiMode === 'play' && world.phase !== 'arrived' && (!modal || modal === 'pause')) {
    restartStation();
    return;
  }

  if (ready && (code === 'Space' || code === 'Enter')) {
    const button = ui.focusedMenuBox();
    if (button) {
      platform.keys.delete(code);
      handleTapButton(button);
      return;
    }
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
  if (actionKeys.has(code)) retainDriveEdge(JUMP_KEYS.includes(code));

  if (world.phase === _S1) {
    if (code >= 'Digit1' && code <= 'Digit4') {
      const slotIdx = Number(code.slice(5)) - 1;
      if (world.runCards[slotIdx]) handleTapButton({ id: 'pick_loadout_slot', slotIdx });
    } else if (code === 'KeyZ') {
      world.undoLastBatch();
    } else if (!event.repeat && (code === 'Space' || code === 'Enter')) {
      world.depart();
    }
  }
});

platform.onKeyUp((code) => {
  if (actionKeys.has(code)) retainDriveEdge();
});

// Mouse Wheel to cycle equipped loadout slots cleanly
platform.onWheel((dir) => {
  if (uiMode !== 'play' || modal || (world.phase !== _S1)) return;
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
  ui.clearScoreGains();
  stage.clearTransientEffects();
}

function queueSceneShot(id, caption, priority, { first = false, arrival = false, x = 0, y = world.vehicle.roofY - 45 } = {}) {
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

function showLootGain(event, pending = false, label = '', time = 0) {
  const c = _cs(world.tilt), s = _sn(world.tilt);
  const x = pending ? event.x * c - event.y * s : event.x;
  const y = pending ? event.x * s + event.y * c : event.y;
  const baseY = event.type === 'crateSmash' ? stage.trackGround(world, world.trainX) : stage.trainBaseY(world);
  const origin = stage.sceneToVirtual(ORIGIN_X + x, baseY + y);
  ui.addScoreGain(origin, event.gain, pending, label, time);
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
    } else if (ev.type === 'grab' && ev.layer) {
      if (world.isBoardingPhase()) {
        const gain = world.riderArrivalPoints(ev.layer, ev.typeId);
        stage.addPop(ORIGIN_X + ev.headX, stage.trainBaseY(world) + ev.headY - 27,
          '+' + gain, undefined, 20, ev.layer, ev.typeId === 'vip');
      }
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
      audio.jump();
      stage.hop();
      _pop(ORIGIN_X, stage.trainBaseY(world) + world.vehicle.roofY - 24, L('JUMP!', '跳跃！'), _C0, 18);
    } else if (ev.type === 'closeCall') {
      audio.skillChime();
      stage.pulseZoom(1.055, 0.28, ev.x, ev.y);
      _shk(5.5);
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y, L('PERFECT DUCK!', '极限缩头！'), _C2, 23);
    } else if (ev.type === 'crewDismiss') {
      audio.undo();
      if (ev.refund) _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 20, L('CREW SPOT +1', '人口 +1'), '#94A3B8', 18);
    } else if (ev.type === 'mailCatch' || ev.type === 'mailClear' || ev.type === 'mailDrop' || ev.type === 'mailMiss') {
      const good = ev.type === 'mailCatch' || ev.type === 'mailClear';
      audio.legoSnap(good);
      if (ev.type === 'mailCatch') showLootGain(ev, true);
      else {
        const text = ev.type === 'mailClear' ? L('MAIL SAFE!', '邮袋过桥！')
          : ev.type === 'mailMiss' ? L('MAIL MISSED', '错过邮袋') : L('MAIL DROPPED!', '邮袋掉了！');
        _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 52, text, good ? '#ffe29e' : '#ffb4a0', 25);
      }
    } else if (ev.type === 'skyRing') {
      if (ev.toy) audio.toyPop(ev.toy, ev.toyStreak);
      else audio.skyRing(ev.tier);
      _bg(ev.x, ev.y);
      showLootGain(ev);
      if (ev.toyStreak === 3 && world.rampFlight) queueSceneShot('air-loot', L('AIR TOY CHAIN!', '空中连爆！'), 2, ev);
    } else if (ev.type === 'bridgeRun') {
      audio.launch(1, true);
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X - 40, GROUND_Y + ev.y - 36, L('SKYWALK!', '跃上天桥！'), _C1, 21);
    } else if (ev.type === 'skywalkClear') {
      _pop(ORIGIN_X - 40, GROUND_Y + ev.y - 36, L('SKYWALK CLEAR!', '跑完黄桥！'), _C1, 21);
    } else if (ev.type === 'engineBoost') {
      stage.tractionBurst(world, false);
    } else if (ev.type === 'engineBrake') {
      if (world.speed > world.level.maxSpeed * 0.48) {
        audio.brakeScreech();
        stage.tractionBurst(world, true);
      }
    } else if (ev.type === 'duck') {
      audio.duck();
    } else if (ev.type === 'duckRelease') {
      audio.duckRelease();
    } else if (ev.type === 'rampLand') {
      audio.landing(ev.strength, ev.kind);
      stage.land(ev.strength, world, ev.kind);
    } else if (ev.type === 'stunt') {
      audio.scoreTick(ev.flip ? 4 : 2);
      showLootGain(ev, false, ev.flip ? L('360° FLIP!', '360° 空翻！') : L('SMOOTH!', '完美贴坡！'), ev.time);
    } else if (ev.type === 'crateSmash') {
      if (uiMode === 'play' && !modal && !reducedMotion.matches) towerImpact.triggerCrate();
      audio.crateCrack();
      stage.burstCrate(ev.x, ev.y, world);
      showLootGain(ev);
    } else if (ev.type === 'crateBump') {
      audio.bonk();
    } else if (ev.type === 'rockClear') {
      queueSceneShot('rock-clear', L('CLEAN ROCK HOP!', '险跃暗石！'), 2, ev);
    } else if (ev.type === 'gapDrop' || ev.type === 'rockBump') {
      audio.bonk();
      if (ev.type === 'rockBump') stage.railImpact(world, ev.x, ev.y);
      _pop(ORIGIN_X + ev.x, GROUND_Y + world.vehicle.roofY - 50,
        ev.type === 'gapDrop' ? L('SHORT JUMP!', '没跳过去！') : L('REAR WHEEL HIT!', '后轮磕石！'), '#ffc16f', 23);
    } else if (ev.type === 'royalRivals') {
      queueSceneShot('royal-rivals', L('ROYAL TUSSLE!', '双王互推！'), 2, ev);
    } else if (ev.type === 'onTime') {
      audio.skillChime();
      _pop(ORIGIN_X, GROUND_Y + world.vehicle.roofY - 110, L('ON TIME +', '准点 +') + ev.bonus, _C2, 25);
    } else if (ev.type === 'braking') {
      _shk(4);
      _pop(ORIGIN_X, GROUND_Y + world.vehicle.roofY - 88, L('FINISH CROSSED!', '已冲线！'), '#F59E0B', 20);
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
      _pop(ORIGIN_X + ev.x - 20, GROUND_Y + ev.y - 20, L('HONK!', '滴滴！'), '#FEF08A', 22);
    } else if (ev.type === 'strike') {
      audio.bowlingStrike();
      stage.triggerImpactZoom(ev.x, ev.y, L('STRIKE!', '保龄球全倒！'), '#FB7185');
      queueSceneShot('strike', L('STRIKE!', '保龄球全倒！'), 1, ev);
    } else if (ev.type === 'sceneShot') {
      const moment = RUN_MOMENT_BY_ID[ev.moment];
      const first = !announcedMoments.has(moment.id);
      queueSceneShot(moment.id, L(...moment.name), 3, { first, x: ev.x, y: ev.y });
    } else if (ev.type === 'perfectStop') {
      audio.scoreTick(3);
      _bg(0, world.vehicle.roofY - 50);
      _pop(ORIGIN_X, GROUND_Y + world.vehicle.roofY - 90, L('★ PERFECT STOP!', '★ 完美稳停！') + (ev.bonus ? ' +' + ev.bonus : ''), _C2, 24);
    } else if (ev.type === 'hairline') {
      audio.scoreTick(7);
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X, GROUND_Y + ev.y - 16, L('HAIRLINE!', '剃头擦边！') + (ev.bonus ? ' +' + ev.bonus : ''), '#FEF08A', 25);
      queueSceneShot('hairline_triple', L('HAIRLINE!', '贴脸过桥！'), 2, ev);
    } else if (ev.type === 'fall') {
      audio.fall();
      director.observe(ev);
      if (ev.typeId === 'vip') {
        audio.kingFall();
        const king = world.people.find(p => p.id === ev.riderId);
        if (king) stage.releaseCrown(king, world);
        queueSceneShot('fallen_king', L('FAREWELL, MAJESTY', '陛下走好！'), 3, ev);
        _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, L(`KING FELL!`, `国王跌落！`), '#F59E0B', 22);
      } else if (ev.scoreWeight >= 3) {
        _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 22, L('RIDER LOST', '乘客跌落'), _C3, 18);
      }
    } else if (ev.type === 'depart') {
      audio.departure();
      _shk(7);
    } else if (ev.type === 'endlessWave') {
      _toast(L(`WAVE ${ev.wave} · ${ev.veterans} LOCKED · +${ev.population} SEATS`,
        `第 ${ev.wave} 波 · ${ev.veterans} 人锁定 · 新增 ${ev.population} 位`), 2);
    } else if (ev.type === 'rollRisk') {
      audio.fall();
    } else if (ev.type === 'crash' && uiMode === 'play') {
      poki.gameplayStop();
      sceneCamera.reset();
      towerImpact.reset();
      if (!reducedMotion.matches) towerImpact.triggerWreck();
      queuedPhoto = null;
      photoPriority = 0;
      const title = { en: 'WIPEOUT', zh: '翻车了！', color: '#E46C59' };
      resultMeta = { sceneTitle: title };
      finishFrame = { age: 0, shown: false, crash: true };
      audio.landing(ev.strength, 'hard');
      if (!reducedMotion.matches) _shk(8);
    } else if (ev.type === 'wreckImpact' && uiMode === 'play') {
      audio.landing(ev.strength, 'hard');
      if (ev.onRail) stage.railImpact(world, ev.x, ev.y, ev.direction);
      if (!reducedMotion.matches) _shk(Math.min(5, ev.strength / 100));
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
startMainLevel(
  previewLevelIdx !== null ? previewLevelIdx : _mn(progress.data.unlockedIdx, LEVELS.length - 1),
  previewLevelIdx === null && progress.data.hasPlayed,
  previewLevelIdx !== null
);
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
    if (uiMode === 'play' && !modal && world.phase !== 'arrived' && !world.suspension.airborne) {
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
    if (sprayPtrId !== null && sprayPt && world.phase === _S1 && !modal) {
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
    const impactDt = towerImpact.advance(finishFrame?.crash ? rawDt : elapsed);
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
      if (finishFrame && (finishFrame.crash || finishFrame.shown)) {
        finishFrame.age += rawDt;
        const resultDelay = finishFrame.crash ? WRECK_RESULT_DELAY : ARRIVAL_RESULT_DELAY;
        if (finishFrame.shown && finishFrame.age >= resultDelay && !sceneCamera.active) {
          if (finishFrame.crash) modal = 'wreck';
          else openResult();
          finishFrame = null;
          computeViewport();
        }
      }
    }
    const simDt = duringTowerImpact ? _mn(rawDt, impactDt) : rawDt * (viewfinder.scale ?? 1);
    if (!modal) {
      if (uiMode === 'title' && ((world.phase === 'arrived' && world.settleTime >= 0.7) || (world.phase === 'crashed' && world.wreckTime >= 0.7))) {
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
        if (uiMode === 'title' && ['ramp', 'skywalk'].includes(world.drivingCue()?.kind) && world.time - world.lastJumpAt >= 0.5) world.requestJump();
        world.step(DT);
        acc -= DT;
        if (uiMode === 'play' && world.events.some(event => event.type === 'crash' ||
            (!reducedMotion.matches && (event.type === 'towerBreak' || event.type === 'crateSmash')))) {
          handleEvents();
          if (towerImpact.active || finishFrame?.crash) {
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
  audio.updateMovement(world.speed / world.level.maxSpeed, world.suspension.wheels.some(wheel => wheel.contact),
    !paused && !adPaused && uiMode === 'play' && !modal && world.phase === _S0, world.vehicle.id);

  // Hover preview for physical placement on the roof.
  const grabbed = world.grabbedPerson;
  let previewPt = grabbed
    ? (grabbed.dragZone === 'train' ? { x: grabbed.p1.x, y: grabbed.p1.y + grabbed.spec.bone / 2 } : null)
    : sprayPt;
  let cursor = grabbed ? 'grabbing' : '';
  const pointer = platform.hover.active ? screenToVirtual(platform.hover.x, platform.hover.y) : null;
  if (!previewPt && uiMode === 'play' && !modal && world.phase === _S1 && pointer) {
    const { vx, vy } = pointer;
    if (!world.grabbedPerson && ui.isInPlayArea(vx, vy)) {
      const loc = stage.virtualToTrain(vx, vy, world);
      const scene = stage.virtualToScene(vx, vy);
      const picked = world.pickCrewAt(loc.x, loc.y, scene.x - ORIGIN_X, scene.y - GROUND_Y);
      if (picked) cursor = picked.boardingLocked ? 'not-allowed' : 'grab';
      else if (world.crewDropZone(loc.x, loc.y, scene.y - GROUND_Y) !== 'platform') previewPt = loc;
    }
  }
  const ctx = platform.ctx;
  ctx.save();
  ctx.setTransform(platform.dpr, 0, 0, platform.dpr, 0, 0);
  if (platform.winH > platform.winW) {
    ctx.fillStyle = '#163F47';
    ctx.fillRect(0, 0, platform.winW, platform.winH);
  }
  ctx.translate(viewOffX, viewOffY);
  ctx.scale(viewScale, viewScale);

  const topV = -viewOffY / viewScale;
  const bottomV = (platform.winH - viewOffY) / viewScale;
  const rotateFooter = platform.winH > platform.winW && platform.isTouchDevice ? VIEWPORT.portrait.footer / viewScale : 0;
  const crashPhoto = !modal && finishFrame?.crash && !finishFrame.shown && finishFrame.age >= WRECK_PHOTO_AT;
  const cleanPhoto = !modal && Boolean(crashPhoto || queuedPhoto || viewfinder.shot);
  stage.draw(ctx, world, previewPt, {
    topV, bottomV,
    showPlayHud: uiMode === 'play' && !modal && !cleanPhoto,
    isTouch: platform.isTouchDevice,
    skin: progress.getActiveSkin(world.level.isEndless),
    riderSkins: world.level.isEndless ? {} : progress.getRiderSkins(),
    leftV,
    rightV,
  });
  if (crashPhoto) {
    rememberPhoto({ id: 'train-wreck', caption: L('WIPEOUT', '翻车了！'), priority: 5, arrival: true });
    finishFrame.shown = true;
    if (!reducedMotion.matches) audio.shutterSnap();
  }
  if (!modal && queuedPhoto) {
    rememberPhoto(queuedPhoto);
    queuedPhoto = null;
  }
  if (viewfinder.shot && !modal) {
    rememberPhoto(viewfinder.shot);
    if (finishFrame && viewfinder.shot.arrival) finishFrame.shown = true;
  }
  if (!modal && !cleanPhoto && !reducedMotion.matches && (finishFrame?.crash && finishFrame.age < IMPACT_TIMING.wreckHold || towerImpact.hold > 0)) {
    ctx.fillStyle = 'rgba(255,248,229,.28)';
    ctx.fillRect(leftV, topV, rightV - leftV, bottomV - topV);
  }
  if (viewfinder.flash && !modal) drawShutterFrame(ctx, viewfinder.flash, leftV, rightV);
  if (uiMode === 'play' && !modal && stage.banner && (world.phase === 'arrived' ||
      (!world.tunnelAlert && !world.terminalBrakeActive && !world.tipWarning))) {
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
    pointer,
    resultMeta,
  });
  if (pointer && !grabbed) {
    const button = ui.hitTest(pointer.vx, pointer.vy, true);
    if (button) cursor = button.disabled ? 'not-allowed' : 'pointer';
  }
  if (platform.canvas.style.cursor !== cursor) platform.canvas.style.cursor = cursor;
  drawnMetrics = platform.metricsVersion;
  if (rotateFooter) {
    ctx.fillStyle = '#163F47';
    ctx.fillRect(leftV, bottomV - rotateFooter, rightV - leftV, rotateFooter + 1);
  }

  ctx.restore();
}

requestAnimationFrame(tick);
