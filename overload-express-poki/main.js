// Overload Express — Poki Web Edition Entry Point
import { LEVELS, ENDLESS_PERKS, PASSENGER_META, SQUAD_CARDS, SQUAD_CARD_LIST, SHOP_AD_BANK_COINS, buildEndlessLevel, buildDailyLevel } from './src/core/levels.js';
import { toggleLang, setLang, L, trRole, trCardName, trSkinName, trTag } from './src/core/i18n.js';
import { World, DT, TRAIN, layerPoints } from './src/core/physics.js';
import { StageRenderer, VW, VH, ORIGIN_X, GROUND_Y } from './src/core/render.js';
import { AudioEngine } from './src/core/audio.js';
import { ProgressStore } from './src/core/progress.js';
import { ImpactDirector } from './src/core/director.js';
import { FORMATION_GUIDES } from './src/core/formations.js';
import { PokiBridge } from './src/platform/poki_sdk.js';
import { WebPlatform } from './src/platform/input_web.js';
import { PokiUI } from './src/platform/ui_poki.js';
const _S0='running',_S1='loading',_S2='waystation',_S4='acrobat';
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
  document.documentElement.lang = L('en', 'zh-CN');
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

let world = new World(LEVELS[_mn(progress.data.unlockedIdx, LEVELS.length - 1)], 101, {
  deck: progress.getActiveDeckForLevel(LEVELS[_mn(progress.data.unlockedIdx, LEVELS.length - 1)]),
});
let uiMode = 'title';
let modal = null;
const menuHistory = [];
let hasPlayerAction = false;
let paused = false;
let adPaused = false;
let doorHintTimer = 0;
let photoFinishTimer = 0;
let arrivalRiders = [];
let cascadeIdx = 0;
let cascadeTimer = 0;
let slowMoTimer = 0;
let hitStopTimer = 0;
let grabPtrId = null;
let grabScreenStart = null;
let perkChoices = [];
let perkRerolled = false;


let pendingEndlessPerk = null;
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
  const lookAheadShift = runningPortrait ? -110 * viewScale : 0;
  viewOffX = (platform.winW - VW * viewScale) / 2 + lookAheadShift;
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
let sprayPtrId = null;
let sprayPt = null;
let sprayTimer = 0;
let lastSprayX = 0;
let lastSprayY = 0;

function isDuckHeld() {
  if (platform.keys.has('KeyS') || platform.keys.has('ArrowDown')) return true;
  for (const v of heldButtons.values()) if (v === 'crouch') return true;
  return false;
}

function releaseDuck(cancelled = false) {
  if (uiMode !== 'play' || modal || paused || adPaused || isDuckHeld()) return;
  if (cancelled) world.bridgeBank = null;
  else world.releaseBridgeBank();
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
  ui.beginResult(world.scoreReceipt || world.stationScore(), resultMeta);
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
  heldButtons.clear();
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
  uiMode = showTitle ? 'title' : 'play';
  modal = null;
  menuHistory.length = 0;
  heldButtons.clear();
  cancelBoardingInput();

  pendingEndlessPerk = null;
  resultMeta = {};

  doorHintTimer = 0;
  photoFinishTimer = 0;
  slowMoTimer = 0;
  ui.setPolaroid(null, '');
  stage.clearTransientEffects();
  if (showTitle) {
    // Live 3-second hook: runaway overloaded 3-layer train hurtling across the sunny background!
    const demoTypes = ['fat', 'fat', 'thin', 'thin', 'thin', 'acrobat', 'tall', 'vip', 'thin'];
    for (let i = 0; i < demoTypes.length; i++) {
      const t = demoTypes[i];
      world.pool[t] = (world.pool[t] || 0) + 1;
      world.squadFilter = t;
      world.launchAt(-110 + (i % 5) * 52, TRAIN.roofY - 18 - _fl(i / 5) * 44, 0, { free: true });
    }
    world._manualFilter = false;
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

  pendingEndlessPerk = null;
  modal = null;
  uiMode = 'play';
  stage.clearTransientEffects();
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
    if (world.restoreDepartSnapshotToLoading({ withReinforce: false })) world.depart();
  }
}

function rollPerkChoices() {
  const requiredRole = { ironFat: 'fat', doorRush: 'acrobat', steelTall: 'tall', vipDrop: 'vip' };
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
      if (!modal && world.phase === 'loading' && world.level.fixedBudget) {
        world.formationGuideOpen = !world.formationGuideOpen;
        audio.legoSnap(true);
      }
      break;
    case 'score_guide':
      if (!modal && world.isBoardingPhase()) openMenu('score_guide');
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
      ui.crewFocus = box.cardId;
      break;
    case 'layer_page':
      ui.layerPage = box.nextPage;
      break;
    case 'result_summary':
      ui.setResultPage('summary');
      break;
    case 'result_details':
      ui.setResultPage('details');
      break;
    case 'ad_shop_bank': {
      if (world.level.fixedBudget || world.adBankUsed) break;
      poki.rewardedBreak(pauseForAd, resumeAfterAd).then((ok) => {
        if (!ok || world.adBankUsed) return;
        const res = world.grantAdBankCoins(SHOP_AD_BANK_COINS);
        if (res.ok) {
          audio.shopLevelUp();
          _bg(0, TRAIN.roofY - 24);
          _toast(L(`+${SHOP_AD_BANK_COINS} BOARDING TICKETS`, `+${SHOP_AD_BANK_COINS} 张乘车券 · 可以上客`), 2.0);
        }
      });
      break;
    }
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
          g.drawImage(p.img, 24, 24, 372, 230);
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
      if (!world.level.isEndless && world.departSnapshot && world.restoreDepartSnapshotToLoading({ withReinforce: false })) {
        world.formationGuideOpen = world.level.fixedBudget;
        modal = null; resultMeta = {}; photoFinishTimer = 0; slowMoTimer = 0;
        ui.setPolaroid(null, ''); stage.clearTransientEffects(); resumeGameplay();
        _toast(L('Tweak your crew and go', '已保留阵型，微调后再发车'), 1.8);
      } else {
        startLevelObj(world.level.isEndless ? buildEndlessLevel(1) : world.level);
      }
      break;
    case 'next_level': {
      const index = box.idx ?? LEVELS.findIndex(level => level.id === world.level.id) + 1;
      if (index > 0 && index < LEVELS.length && progress.isLevelUnlocked(index)) {
        poki.maybeCommercialBreak(pauseForAd, resumeAfterAd).then(() => startMainLevel(index));
      }
      break;
    }
    case 'pick_loadout_slot': {
      if (box.unaffordable) {
        audio.snap();
        _toast(
          world.level.fixedBudget
            ? L('NEED BOARDING TICKETS · UNDO A RIDER', '乘车券不足 · 可撤回乘客')
            : box.outOfStock ? L('OUT OF STOCK! PICK ANOTHER CARD OR HIT GO!', '该卡库存已用完！请换其他卡或发车！')
            : L(`NEED ${box.unitCost || 1} TICKETS · TRY RESUPPLY`, `需要 ${box.unitCost || 1} 张乘车券 · 可领补给`),
          1.6
        );
        break;
      }
      if (typeof world.selectLoadoutSlot === 'function' && world.selectLoadoutSlot(box.slotIdx)) {
        audio.characterSwitch(box.typeId || world.squadFilter);
        if ((box.typeId || world.squadFilter) === _S4) doorHintTimer = 2.0;
      }
      break;
    }
    case 'filter': {
      if (box.unaffordable) {
        audio.snap();
        _toast(
          world.level.fixedBudget
            ? L('NEED BOARDING TICKETS · UNDO A RIDER', '乘车券不足 · 可撤回乘客')
            : box.outOfStock ? L('OUT OF STOCK! PICK ANOTHER CARD OR HIT GO!', '该卡库存已用完！请换其他卡或发车！')
            : L(`NEED ${box.unitCost || 1} TICKETS · TRY RESUPPLY`, `需要 ${box.unitCost || 1} 张乘车券 · 可领补给`),
          1.6
        );
        break;
      }
      const tid = box.filter || box.typeId;
      if (tid && world.selectSquad(tid)) {
        audio.characterSwitch(tid);
        if (tid === _S4) doorHintTimer = 2.0;
      }
      break;
    }
    case 'undo':
      world.undoLastBatch();
      break;
    case 'depart':
      world.depart();
      break;
    case 'jump':
      world.triggerJump();
      break;
    case 'request_stop':
      if (world.requestSupplyStop()) {
        audio.whistle();
        _toast(L('STOP REQUESTED', '已申请停靠'), 1.1);
      }
      break;
    case 'ad_retry_tweak':
      if (world.level.fixedBudget) break;
      poki.rewardedBreak(pauseForAd, resumeAfterAd).then((ok) => {
        if (ok && world.restoreDepartSnapshotToLoading({ withReinforce: true, bonusWeight: 3 })) {
          modal = null;
          uiMode = 'play';
          resultMeta = {};
          stage.clearTransientEffects();
          audio.fanfare();
          _toast(L('LAYOUT KEPT +3 TICKETS & +1 STOCK!', '原阵型保留 +3 张乘车券与全卡库存+1！'));

          resumeGameplay();
        }
      });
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
    if (!pt.isTouch && pt.button === 2) {
      if (uiMode === 'play' && !modal) {
        if (world.phase === _S1 || world.phase === _S2) world.undoLastBatch();
        else if (world.phase === _S0 && world.level.showCrouch !== false) heldButtons.set(pt.id, 'crouch');
      }
      continue;
    }

    const hit = ui.hitTest(vx, vy);
    if (modal === 'result') ui.resultFocus = -1;
    if (hit) {
      if (hit.hold) heldButtons.set(pt.id, hit.id);
      else handleTapButton(hit);
      continue;
    }
    if (modal) continue;

    if (uiMode === 'play' && world.isBoardingPhase() && ui.isInPlayArea(vx, vy)) {
      if (grabPtrId !== null || sprayPtrId !== null) continue;
      playerAction();
      const local = stage.virtualToTrain(vx, vy, world);
      const target = world.formationGuideOpen && stage.recommendedPoint;
      if (target && target.role === world.squadFilter && _hy(target.x - local.x, target.y - local.y) < 15) {
        world.launchAt(target.x, target.y);
        continue;
      }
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
      } else if (!world.level.fixedBudget && local.x > TRAIN.halfW - 56 && local.x < TRAIN.halfW + 78 && local.y > TRAIN.roofY + 8 && local.y < -8) {
        world.honkHorn();
      } else {
        sprayPtrId = pt.id;
        sprayPt = local;
        sprayTimer = 0;
        lastSprayX = local.x;
        lastSprayY = local.y;
        world.launchAt(local.x, local.y);
      }
    } else if (uiMode === 'play' && world.phase === _S0 && ui.isInPlayArea(vx, vy)) {
      const lv = world.level;
      const hasJump = Boolean(lv.showJump || (lv.tunnels || []).some((t) => t.walkableDeck) || (lv.ramps || []).length || (typeof world.hasCliffhanger === 'function' && world.hasCliffhanger()));
      // Unified spatial mapping across Desktop & Touch matching bottom buttons: Left = Jump, Right = Hold Duck
      if (hasJump && vx < VW * 0.48) world.triggerJump();
      else if (lv.showCrouch !== false) heldButtons.set(pt.id, 'crouch');
    }
  }
});

platform.onPointerMove((pts) => {
  if (modal || paused || adPaused) return;
  for (const pt of pts) {
    if (pt.id === grabPtrId && (world.phase === _S1 || world.phase === _S2)) {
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
    const wasDuck = heldButtons.get(pt.id) === 'crouch';
    heldButtons.delete(pt.id);
    if (wasDuck) releaseDuck(pt.cancelled);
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
    if (!ui.acceptsInput(world, uiMode, modal) || !ui.resultReady()) return;
    if (code === 'Escape') {
      if (ui.resultPage !== 'summary') ui.setResultPage('summary');
    } else if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(code)) {
      ui.moveResultFocus(code === 'ArrowRight' || code === 'ArrowDown' ? 1 : -1);
    } else if (code === 'KeyR') {
      handleTapButton({ id: world.level.isEndless ? 'start_endless' : 'retry' });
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
    if (/^Digit[1-5]$/.test(code) && pick) handleTapButton({ id: 'focus_crew', cardId: pick.id });
    return;
  }
  if (modal || uiMode !== 'play') return;
  if (/^Digit[1-5]$/.test(code) || ['Space', 'Enter', 'KeyS', 'KeyW', 'ArrowUp', 'ArrowDown'].includes(code)) playerAction();

  if (world.phase === _S1 || world.phase === _S2) {
    if (code >= 'Digit1' && code <= 'Digit5') {
      const idx = Number(code.slice(5)) - 1;
      const slots = Array.isArray(world.runCards) && world.runCards.length ? world.runCards : null;
      if (slots && slots[idx]) {
        const slot = slots[idx];
        if (world.canDeploySlot(idx)) {
          if (world.selectLoadoutSlot(idx)) {
            audio.characterSwitch(slot.typeId);
            if (slot.typeId === _S4) doorHintTimer = 2.0;
          }
        } else {
          handleTapButton({
            id: 'pick_loadout_slot',
            slotIdx: idx,
            cardId: slot.cardId,
            typeId: slot.typeId,
            unaffordable: true,
            outOfStock: !world.level.fixedBudget && slot.stock <= 0,
            unitCost: slot.cost,
          });
        }
      } else {
        const unlocked = (world.level && world.level.unlockedTypes) || ['thin'];
        const tid = unlocked[idx];
        if (tid) {
          if (world.canDeploy(tid) && world.selectSquad(tid)) {
            audio.characterSwitch(tid);
            if (tid === _S4) doorHintTimer = 2.0;
          } else {
            handleTapButton({
              id: 'filter',
              filter: tid,
              typeId: tid,
              unaffordable: true,
              outOfStock: !world.level.fixedBudget && world.getStock(tid) <= 0,
              unitCost: world.unitCost(tid),
            });
          }
        }
      }
    } else if (code === 'KeyZ') {
      world.undoLastBatch();
    } else if (code === 'Space' || code === 'Enter') {
      world.depart();
    }
  } else if (world.phase === _S0) {
    if (code === 'KeyE') handleTapButton({ id: 'request_stop' });
    if (code === 'KeyW' || code === 'ArrowUp' || code === 'Space') {
      const lv = world.level || {};
      const canJump = Boolean(lv.showJump || (lv.tunnels || []).some((t) => t.walkableDeck) || (lv.ramps || []).length || lv.isEndless || lv.isDaily || (typeof world.hasCliffhanger === 'function' && world.hasCliffhanger()));
      if (canJump) world.triggerJump();
    }
  }
});

platform.onKeyUp((code) => {
  if (code === 'KeyS' || code === 'ArrowDown') releaseDuck();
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
        if (slots[idx].typeId === _S4) doorHintTimer = 2.0;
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
      if (tid === _S4) doorHintTimer = 2.0;
      break;
    }
  }
});

platform.onHide(() => {
  paused = true;
  heldButtons.clear();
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

// Drain physics events -> crisp comic pops & audio
function handleEvents() {
  if (uiMode === 'title') { world.drainEvents(); return; }
  for (const ev of world.drainEvents()) {
    if (ev.type === 'beat') {
      // BGM rhythm is driven independently on wall-clock rawDt in tick() so hitStop/slowMo never stutters music.
    } else if (ev.type === 'launch') {
      audio.launch(ev.count, ev.special);
      const lTier = typeof world.getStackTierAtY === 'function' ? world.getStackTierAtY(ev.y) : 1;
      if (lTier >= 2) _bg(ev.x, ev.y);
      _shk(_mn(5, 1.5 + ev.count * 0.6));
    } else if (ev.type === 'slotRefilled') {
      if (uiMode === 'play' && !modal) {
        audio.cardDeal(false);
      }
    } else if (ev.type === 'autoSwitch') {
      const nextName = trRole(ev.typeId);
      audio.characterSwitch(ev.typeId);
      const left = world.remainingBudget();
      _toast(L(nextName + ' READY · ' + left + ' TICKETS LEFT', '已切换至' + nextName + ' · 剩余乘车券 ' + left), 1.8);
    } else if (ev.type === 'legoSnap') {
      audio.legoSnap(true);
      _bg(ev.x, ev.y);
      if (ev.tag !== 'PARKOUR READY!' || world.level.showJump) {
        _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, trTag(ev.tag), _C0, 18);
      }
    } else if (ev.type === 'legoTaboo') {
      audio.snap();
      _shk(4);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 26, L(ev.text, '禁忌排斥 -1'), _C3, 18);
    } else if (ev.type === 'jump') {
      audio.jump(ev.superJump, ev.perfectJump);
      _shk(ev.superJump || ev.perfectJump ? 6.5 : 3.5);
      if (ev.perfectJump) {
        hitStopTimer = 0.06;
        stage.pulseZoom(1.05, 0.26, 0, TRAIN.roofY - 56);
        _bg(0, TRAIN.roofY - 12);
      }
      if (!ev.physicalCombo) {
        const txt = ev.perfectJump ? L('PERFECT JUMP!', '完美起跳！') : ev.superJump ? L('MEGA JUMP!', '超级跳跃！') : L('JUMP!', '跳跃！');
        _pop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 78, txt, _C0, 22);
      }
    } else if (ev.type === 'closeCall') {
      audio.skillChime();
      hitStopTimer = 0.07;
      stage.pulseZoom(1.055, 0.28, ev.x, ev.y);
      _shk(5.5);
      _bg(ev.x, ev.y);
      const cTxt = ev.combo >= 2
        ? L(`⚡ PERFECT DUCK! · ${ev.combo} HITS`, `⚡ 极限缩头 · 连续 ${ev.combo} 次`)
        : L('⚡ PERFECT DUCK!', '⚡ 极限缩头！');
      if (!world.bridgeBank) _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y, cTxt, _C2, 23);
    } else if (ev.type === 'crewDismiss') {
      audio.undo();
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 20, L(`REFUND +${ev.refund}`, `退回乘车券 +${ev.refund}`), '#94A3B8', 18);
    } else if (ev.type === 'cliffhanger') {
      audio.snap();
      _shk(4);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 36, L('HOLD ON! TAP JUMP!', '拉住啦! 快点起跳!'), '#EF4444', 22);
    } else if (ev.type === 'clutchSave') {
      audio.skillChime();
      hitStopTimer = 0.08;
      stage.pulseZoom(1.06, 0.30, ev.x, ev.y);
      _shk(6);
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, L(`CLUTCH SAVE!!`, `绝命拉回!!`), _C2, 24);
    } else if (ev.type === 'bellyBounce' || ev.type === 'springboardLaunch') {
      const belly = ev.type === 'bellyBounce';
      if (belly) audio.bellyBounce();
      else audio.launch(1, true);
      _bg(ev.x, ev.y);
      const label = belly ? L('BELLY LAUNCH', '肚皮弹射') : L('STRETCHY SPRINGBOARD', '竹竿弹射');
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 37, label + ' +' + ev.boost + '%', belly ? '#FB923C' : '#e9bcff', 24);
    } else if (ev.type === 'doorToss') {
      audio.launch(1, true);
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 35, L('DOOR TOSS!', '门钩甩回！'), _C2, 24);
    } else if (ev.type === 'hitchhiker') {
      if (ev.pocket) _toast(L('Gecko fare +' + ev.pocket + ' gold', '路边客车资 +' + ev.pocket + ' 金币'), 1.4);
      audio.fanfare();
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X - 40, GROUND_Y + ev.y - 36, L('SCOOP +' + ev.scoreGain + ' PTS', '顺路捞客 +' + ev.scoreGain + ' 分'), _C1, 22);
    } else if (ev.type === 'passingWarn') {
      audio.passingHorn();
      _shk(4);
    } else if (ev.type === 'passingClear') {
      audio.skillChime();
      _bg(0, TRAIN.roofY - 60);
      _pop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 82, L('EXPRESS DODGE!', '会车险过! '), _C2, 22);
    } else if (ev.type === 'autoDoorSave') {
      audio.legoSnap(true);
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 22, L('AUTO-DOOR SAVE!', '自动宽门兜底!'), _C2, 21);
    } else if (ev.type === 'mailCatch' || ev.type === 'mailClear' || ev.type === 'mailDrop' || ev.type === 'mailMiss') {
      const good = ev.type === 'mailCatch' || ev.type === 'mailClear';
      audio.legoSnap(good);
      const text = ev.type === 'mailCatch' ? L('MAIL ABOARD!', '接到邮袋！') : ev.type === 'mailClear'
        ? L('MAIL SAFE!', '邮袋过桥！') : ev.type === 'mailMiss' ? L('MAIL MISSED', '错过邮袋') : L('MAIL DROPPED!', '邮袋掉了！');
      if (ev.type !== 'mailClear' || !world.carriedTowerCoins()) {
        _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 52, text, good ? '#ffe29e' : '#ffb4a0', 25);
      }
    } else if (ev.type === 'skyRing') {
      audio.skyRing(ev.tier || ev.combo);
      if (ev.tier) {
        if (ev.count === 1 && world.level.id === 's1') {
          _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 26, L('BANK GOLD TO STAR UP CREW', '到站赢金币，给角色升星'), '#ffcf62', 22);
        } else if (ev.firstHeld) _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 26, L('CARRY TO STATION!', '护送金币到站！'), '#ffcf62', 21);
        if (ev.last && ev.tier === 5) _bg(ev.x, ev.y);
        continue;
      }
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, L('COIN CAUGHT', '捡到金币'), _C0, 22);
    } else if (ev.type === 'bridgeRun') {
      world.bumpCombo(1);
      audio.launch(1, true);
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X - 40, GROUND_Y + ev.y - 36, L('SKYWALK!', '跃上天桥！'), _C1, 21);
    } else if (ev.type === 'skywalkScore') {
      _pop(ORIGIN_X - 40, GROUND_Y + ev.y - 36, L('SKYWALK +', '完成天桥 +') + ev.points, _C1, 21);
    } else if (ev.type === 'doorRescue') {
      audio.legoSnap(true);
      _bg(ev.x, ev.y);
      const pts = layerPoints(ev.savedLayer || 1);
      if (pts >= 5) {
        hitStopTimer = 0.05;
        stage.pulseZoom(1.045, 0.24, ev.x, ev.y);
      }
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 38, L('HOOK CAUGHT · TAP JUMP', '门钩接住 · 点跳甩回'), _C2, 22);
    } else if (ev.type === 'braking') {
      _shk(4);
      _pop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 88, L('⚠ BRAKE AHEAD', '⚠ 前方进站制动'), '#F59E0B', 20);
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
    } else if (ev.type === 'feverShield') {
      audio.scoreTick(6);
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, L('FEVER SHIELD', '狂热护盾 '), _C1, 19);
    } else if (ev.type === 'strike') {
      if (uiMode === 'play') {
        slowMoTimer = 0.55;
        audio.bowlingStrike();
        stage.triggerImpactZoom(ev.x, ev.y, L('STRIKE!! 🎳', '保龄球全倒!! 🎳'), '#FB7185');
        ui.setPolaroid(stage.capturePolaroid(platform.canvas), L('STRIKE! FLYING!', '保龄球全倒!'));
      }
    } else if (ev.type === 'perfectStop') {
      audio.scoreTick(_mn(7, (world.comboCount || 1) + 2));
      _bg(0, TRAIN.roofY - 50);
      _pop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 90, L('★ PERFECT STOP!', '★ 完美稳停! '), _C2, 24);
    } else if (ev.type === 'hairline') {
      audio.scoreTick(7);
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X, GROUND_Y + ev.y - 16, L('HAIRLINE!', '剃头擦边! '), '#FEF08A', 25);
    } else if (ev.type === 'bridgeBank') {
      audio.skyRing(5);
      _bg(0, TRAIN.roofY - 47);
      _pop(ORIGIN_X + 85, GROUND_Y + TRAIN.roofY - 122, L(ev.count + ' COINS SAFE', ev.count + ' 枚金币已存'), '#a8ffe1', 26);
    } else if (ev.type === 'coinSpill') {
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 48, L('-' + ev.count + ' HELD COINS', '掉了 ' + ev.count + ' 枚金币'), '#ffb591', 22);
    } else if (ev.type === 'fall') {
      audio.fall();
      director.observe(ev);
      if (world.fallenTotal === 2 && !ui.polaroid) {
        ui.setPolaroid(stage.capturePolaroid(platform.canvas), L('CHAOS IN FLIGHT!', '全员放飞现场!'));
      }
      if (ev.typeId === 'vip') {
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
      if (ev.balancedStart) {
        _pop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 76, L('⚖ BALANCED START! +15% GRIP', '⚖ 配重完美! 抓力+15%'), _C2, 20);
      }
    } else if (ev.type === 'endlessWave') {
      if (ev.interest > 0) {
        _toast(L(`WAVE ${ev.wave} · TICKETS REFILLED (+${ev.interest} SAVED)!`, `第 ${ev.wave} 波 · 乘车券已补满（结余保留 +${ev.interest}）！`), 2.2);
      }
    } else if (ev.type === 'arrived') {
      finishArrival(world);
    }
  }
}

async function finishArrival(trip) {
  poki.gameplayStop();
  const rank = trip.rankOf(trip.finalScore);
  const passed = rank.idx >= 1;
  const rec = await progress.settleArrival(trip.level, trip.finalScore, rank.name, trip.finalCount);
  if (rec.gate) rec.gateAdAvailable = Boolean(poki.hasSDK && window.PokiSDK?.rewardedBreak);
  if (trip !== world || world.phase !== 'arrived') return;
  resultMeta = rec;
  if (passed) {
    const cap = world.hairlineCount > 0 ? L('HAIRLINE HERO!', '剃头擦边王!') : (world.feverCount > 0 ? L('FEVER EXPRESS!', '狂热特快打卡!') : L('SAFE DELIVERY!', '满载打卡!'));
    ui.setPolaroid(stage.capturePolaroid(platform.canvas), cap);
    audio.shutterSnap();
    audio.fanfare();
    stage.burstConfetti();
    stage.triggerPhotoFinish();
    arrivalRiders = world.people.filter(p => !p.fallen && !p.bridgeRun && !p.returning);
    cascadeIdx = 0;
    cascadeTimer = 0.08;
    photoFinishTimer = 0.35 + _mn(0.95, arrivalRiders.length * 0.085);
  } else {
    if (!ui.polaroid) ui.setPolaroid(stage.capturePolaroid(platform.canvas), L('NEXT TIME!', '下次一定!'));
    openResult();
  }
  if (rec.unlockedNext && world.level.index % 6 === 0) _toast(L('New world unlocked!', '新世界已解锁！'), 2.6);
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
  const rawDt = _mn(0.05, _mx(0, (now - lastMs) / 1000));
  lastMs = now;
  computeViewport();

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
    if (modal === 'result' && ui.resultPage === 'summary' && ui.stampPending && ui.resultAge >= ui.gradeAt) {
      ui.stampPending = false;
      audio.rankStamp(world.rankOf(world.finalScore).idx);
    }
    if (modal === 'result' && ui.awardPending && ui.resultAge >= ui.awardAt) {
      ui.awardPending = false;
      audio.scoreTick(6);
    }

    if (doorHintTimer > 0) doorHintTimer = _mx(0, doorHintTimer - rawDt);

    if (photoFinishTimer > 0) {
      if (cascadeIdx < arrivalRiders.length && (cascadeTimer -= rawDt) <= 0) {
        const rider = arrivalRiders[cascadeIdx++];
        const points = layerPoints(rider.boardingLayer || 1);
        cascadeTimer = 0.075;
        audio.scoreTick(Math.min(9, cascadeIdx));
        _pop(ORIGIN_X + rider.p0.x, GROUND_Y + rider.p1.y - 24, '+' + points, points > 1 ? _C0 : _C1, 22);
      }
      photoFinishTimer = _mx(0, photoFinishTimer - rawDt);
      if (photoFinishTimer === 0 && !modal && world.phase === 'arrived') {
        arrivalRiders = [];
        openResult();
      }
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

    if (hitStopTimer > 0) hitStopTimer = _mx(0, hitStopTimer - rawDt);
    if (slowMoTimer > 0) slowMoTimer = _mx(0, slowMoTimer - rawDt);
    const simDt = hitStopTimer > 0 ? 0 : director.advance(rawDt) * (slowMoTimer > 0 ? 0.28 : 1);
    if (!modal) {
      if (uiMode === 'title' && world.phase === _S0) {
        // Seamless looping live background showcase with smart auto-duck / auto-jump
        if (world.trainX > (world.level.distance || 2400) - 420) world.trainX = 220;
        const ta = world.tunnelAlert;
        world.crouching = Boolean(ta && !ta.walkableDeck && ta.dist < 180 && ta.dist > -(ta.len || 200));
        if (ta && ta.walkableDeck && ta.dist > 40 && ta.dist < 130 && !world.crouching) world.triggerJump();
      } else {
        world.crouching = uiMode === 'play' && world.phase === _S0 && isDuckHeld();
      }
      director.beginFrame();
      acc += simDt;
      while (acc >= DT) {
        world.step(DT);
        acc -= DT;
      }
      handleEvents();
      director.endFrame();
    }
    stage.updateFx(rawDt, world);
  }

  // Hover preview point (Desktop mouse hover during loading or waystation!)
  let previewPt = sprayPt;
  let cursor = world.grabbedPerson ? 'grabbing' : '';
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
  stage.draw(ctx, world, previewPt, {
    topV, bottomV,
    showPlayHud: uiMode === 'play' && !modal,
    isTouch: platform.isTouchDevice,
    skin: progress.getActiveSkin(world.level.isEndless),
    riderSkins: world.level.isEndless ? {} : progress.getRiderSkins(),
    leftV,
    rightV,
    doorHintTimer,
    formationGuide: world.formationGuideOpen && world.level.fixedBudget && FORMATION_GUIDES[world.level.id],
  });
  if (uiMode === 'play' && !modal && stage.banner && !world.tunnelAlert && !world.passingAlert && !world.terminalBrakeActive) {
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
    duckHeld: isDuckHeld(),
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
