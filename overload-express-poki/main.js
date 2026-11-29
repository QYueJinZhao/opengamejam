// Overload Express — Poki Web Edition Entry Point
import { LEVELS, ENDLESS_PERKS, PASSENGER_META, SQUAD_CARDS, SQUAD_CARD_LIST, SHOP_AD_BANK_COINS, buildEndlessLevel, buildDailyLevel } from './src/core/levels.js';
import { toggleLang, setLang, L, trRole, trCardName, trTierName, trSynName, trTag } from './src/core/i18n.js';
import { World, DT, TRAIN, layerPoints, applyTrainTier } from './src/core/physics.js';
import { StageRenderer, VW, VH, ORIGIN_X, GROUND_Y } from './src/core/render.js';
import { AudioEngine } from './src/core/audio.js';
import { ProgressStore } from './src/core/progress.js';
import { ImpactDirector } from './src/core/director.js';
import { PokiBridge } from './src/platform/poki_sdk.js';
import { WebPlatform } from './src/platform/input_web.js';
import { PokiUI } from './src/platform/ui_poki.js';
const _S0='running',_S1='loading',_S2='waystation',_S4='acrobat';
const _C0='#FACC15',_C1='#38BDF8',_C2='#22C55E',_C3='#FB7185';
const { max: _mx, min: _mn, abs: _ab, sin: _sn, cos: _cs, PI: _PI, round: _rd, floor: _fl, hypot: _hy, sqrt: _sq } = Math;

const platform = new WebPlatform().init();
const poki = new PokiBridge();
const progress = new ProgressStore();
// Optional URL preview/reset params (?reset=1, ?tier=0..4, ?stretch=0..2, ?level=1..18, ?daily=1)
let previewLevelIdx = null;
let previewDaily = false;
try {
  const qs = new URLSearchParams(window.location.search);
  if (qs.get('reset') === '1') {
    if (window.localStorage) window.localStorage.removeItem('overload_express_poki_v2');
    progress.data = progress.load();
  }
  if (qs.has('tier')) {
    const t = _mx(0, _mn(4, parseInt(qs.get('tier'), 10) || 0));
    progress.data.trainTier = t;
    progress.data.maxTrainTier = _mx(progress.data.maxTrainTier || 0, t);
    if (typeof progress._syncDeckToCapacity === 'function') progress._syncDeckToCapacity({ autoFill: true });
  }
  if (qs.has('stretch')) {
    const s = _mx(0, _mn(2, parseInt(qs.get('stretch'), 10) || 0));
    const curT = progress.data.trainTier || 0;
    if (!Array.isArray(progress.data.trainStretch)) progress.data.trainStretch = [0, 0, 0, 0, 0];
    progress.data.trainStretch[curT] = s;
  }
  if (qs.has('level')) {
    previewLevelIdx = _mx(0, _mn(LEVELS.length - 1, (parseInt(qs.get('level'), 10) || 1) - 1));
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
  upgrades: progress.getUpgradeBonus(),
  charUpgrades: progress.getCharUpgrades(),
  deck: progress.getActiveDeckForLevel(LEVELS[_mn(progress.data.unlockedIdx, LEVELS.length - 1)]),
  squadCardLevels: progress.getSquadCardLevels(),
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

function syncGarageTrain() {
  const oldMax = world.maxBudget();
  const up = progress.getUpgradeBonus();
  world.upgrades = { ...world.upgrades, ...up };
  world.trainTierObj = applyTrainTier(up.trainTier, up.trainStretch);
  if (world.isBoardingPhase()) {
    const delta = world.maxBudget() - oldMax;
    world.budgetLeft = Math.max(0, world.budgetLeft + delta);
    for (const batch of world.undoStack) {
      if (batch.preState) batch.preState.budgetLeft = Math.max(0, batch.preState.budgetLeft + delta);
    }
    if (world.phase === 'loading' && !world.level.isEndless) {
      world._initDeck = progress.getActiveDeckForLevel(world.level);
      world.deckPool = world._resolveDeckPool();
      if (!world.people.length && !world.stationLine.length) world.buildRunCards();
    }
  }
}

function startLevelObj(levelObj, { showTitle = false } = {}) {

  const detSeed = 1000 + (levelObj.index || 1) * 97 + (levelObj.wave || 0) * 31;
  world = new World(levelObj, detSeed, {
    upgrades: progress.getUpgradeBonus(),
    charUpgrades: progress.getCharUpgrades(),
    deck: progress.getActiveDeckForLevel(levelObj),
    squadCardLevels: progress.getSquadCardLevels(),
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
    const demoTypes = ['fat', 'fat', 'thin', 'thin', 'thin', 'acrobat', 'tall', 'auntie', 'vip', 'thin'];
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

function rollWaystationChoices(curDeck = []) {
  const vars = SQUAD_CARD_LIST.filter(c => c.variant && progress.data.ownedSquadCards[c.id] && !curDeck.includes(c.id)).map(c => c.id);
  for (let i = vars.length - 1; i > 0; i--) {
    const j = _fl(Math.random() * (i + 1));
    [vars[i], vars[j]] = [vars[j], vars[i]];
  }
  const perks = rollPerkChoices();
  const trimId = curDeck.find((id) => SQUAD_CARDS[id]?.starter);
  const perk = index => ({ kind: 'perk', perkId: perks[index].id, perk: perks[index] });
  const choices = [vars[0] ? { kind: 'addCard', cardId: vars[0] } : perk(1), perk(0)];
  if (trimId && curDeck.length > 4) choices.push({ kind: 'trimCard', cardId: trimId, bonusWeight: 3 });
  else choices.push(vars[1] ? { kind: 'addCard', cardId: vars[1] } : perk(2));
  return choices;
}

function launchNextEndlessWave(choice = null) {
  const nextWave = (world.level.wave || 1) + 1;
  let perkId = null;
  let deckAction = null;
  if (choice) {
    if (choice.kind === 'perk') perkId = choice.perkId || choice.perk?.id || null;
    else if (choice.kind === 'addCard') deckAction = { addCardId: choice.cardId };
    else if (choice.kind === 'trimCard') deckAction = { removeCardId: choice.cardId, bonusWeight: choice.bonusWeight || 3 };
  }
  world.continueEndlessWave(buildEndlessLevel(nextWave), perkId, deckAction);

  resultMeta = {};

  pendingEndlessPerk = null;
  modal = null;
  uiMode = 'play';
  stage.clearTransientEffects();
  audio.fanfare();
  _toast(L(`WAVE ${nextWave} — LET'S ROLL!`, `第 ${nextWave} 波 — 准备出发！`));
  resumeGameplay();
}

function startMainLevel(idx, showTitle = false) {
  const safeIdx = _mx(0, _mn(LEVELS.length - 1, idx));
  progress.clearTrialSkin();
  startLevelObj(LEVELS[safeIdx], { showTitle });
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
  const pool = [...ENDLESS_PERKS];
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

function handleTapButton(box) {
  audio.init();
  if (['pick_loadout_slot', 'pick_level', 'depart', 'start_daily', 'start_endless', 'reset', 'undo', 'jump'].includes(box.id)) playerAction();
  switch (box.id) {
    case 'pause':
      openMenu('pause');
      break;
    case 'score_guide':
      if (!modal && world.isBoardingPhase()) openMenu('score_guide');
      break;
    case 'play_now': {
      playerAction();
      startMainLevel(_mn(progress.data.unlockedIdx, LEVELS.length - 1), false);
      break;
    }
    case 'open_stations': {

      const curIdx = LEVELS.findIndex((l) => l.id === world.level.id);
      if (curIdx >= 0) ui.stationWorld = _fl(curIdx / 6);
      openMenu('stations');
      break;
    }
    case 'station_world_tab':
      ui.stationWorld = box.worldIdx;
      break;
    case 'start_daily':
      progress.claimDailyBonus();
      progress.clearTrialSkin();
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
      ui.garageTab = 'train';
      openMenu('garage');
      break;
    case 'open_garage_cards':
      ui.garageTab = 'chars';
      openMenu('garage');
      break;
    case 'open_garage_evolve': {
      ui.garageTab = (progress.canEvolveTrain() || progress.canStretchTrain())
        ? 'train'
        : 'chars';
      openMenu('garage');
      break;
    }
    case 'open_synergies':
      if (world.level.isEndless && (modal === 'perks' || (!modal && world.isBoardingPhase()))) openMenu('synergies');
      break;
    case 'close_modal':
      modal = menuHistory.pop() || null;
      resumeGameplay();
      break;
    case 'garage_tab':
      ui.garageTab = box.tab;
      break;
    case 'pick_level':
      startMainLevel(box.idx, false);
      break;
    case 'ad_try_level':
      poki.rewardedBreak(pauseForAd, resumeAfterAd).then((ok) => {
        if (ok) startMainLevel(box.idx, false);
      });
      break;
    case 'start_endless':
      progress.clearTrialSkin();
      startLevelObj(buildEndlessLevel(1), { showTitle: false });
      break;
    case 'endless_next_wave':

      perkChoices = rollWaystationChoices(world.endlessDeck || world.deckPool || []);
      perkRerolled = false;
      modal = 'perks';
      poki.gameplayStop();
      break;
    case 'ad_reroll_perks':
      if (perkRerolled) break;
      poki.rewardedBreak(pauseForAd, resumeAfterAd).then((ok) => {
        if (!ok) return;
        perkRerolled = true;
        perkChoices = rollWaystationChoices(world.endlessDeck || world.deckPool || []);
        audio.fanfare();
        _toast(L('NEW CHOICES ROLLED!', '已刷新 3 选 1 方案！'));
      });
      break;
    case 'ad_test_drive': {
      const nextT = progress.getNextTrainTier();
      if (!nextT) break;
      poki.rewardedBreak(pauseForAd, resumeAfterAd).then((ok) => {
        if (!ok) return;
        progress.setTrialTrainTier(nextT.tier);
        syncGarageTrain();
        modal = world.phase === 'arrived' ? menuHistory.pop() || 'result' : null;
        resumeGameplay();
        audio.fanfare();
        stage.burstConfetti();
        _toast(L(`TEST DRIVE: ${nextT.name} ACTIVE (1 RUN)!`, `试驾激活：${trTierName(nextT)} (本局生效)！`), 2.6);
      });
      break;
    }
    case 'ad_garage_tickets':
      if (progress.getRemainingGarageAdClaims() <= 0) {
        _toast(L('SESSION LIMIT REACHED!', '本局领取次数已达上限！'));
        break;
      }
      poki.rewardedBreak(pauseForAd, resumeAfterAd).then((ok) => {
        if (!ok) return;
        const r = progress.claimGarageAdTickets(35);
        if (r.ok) {
          audio.fanfare();
          _toast(L(`+35 FREE GOLD! (${r.remaining} LEFT)`, `+35 免费金币！(剩 ${r.remaining} 次)`));
        }
      });
      break;
    case 'pick_waystation':
      launchNextEndlessWave(box.choice || null);
      break;
    case 'toggle_deck_card': {
      const res = progress.toggleDeckCard(box.cardId);
      if (!res.ok) {
        _toast(res.reason || L('CANNOT EDIT DECK!', '无法调整卡组！'));
      } else {
        audio.launch(1, true);
        const card = SQUAD_CARDS[box.cardId];
        const name = (card ? trCardName(card) : L('CARD', '卡牌')).toUpperCase();
        _toast(res.inDeck ? L(`EQUIPPED ${name} (${res.count}/6)`, `已携带 ${name} (${res.count}/6)`) : L(`REMOVED ${name} (${res.count}/6)`, `已卸下 ${name} (${res.count}/6)`));
        world.squadCardLevels = progress.getSquadCardLevels();
        if (world.phase === _S1 && !world.level.isEndless) {
          world._initDeck = progress.getActiveDeckForLevel(world.level);
          world.deckPool = world._resolveDeckPool();
          if (world.onBoardCount() === 0 && typeof world.buildRunCards === 'function') {
            world.buildRunCards();
          }
        }
      }
      break;
    }
    case 'layer_page':
      ui.layerPage = box.nextPage;
      break;
    case 'result_summary':
      ui.setResultPage('summary');
      break;
    case 'result_details':
      ui.setResultPage('details');
      break;
    case 'upgrade_squad_card': {
      const res = progress.upgradeSquadCard(box.cardId);
      if (res.ok) {
        world.squadCardLevels = progress.getSquadCardLevels();
        if (world.phase === _S1 && world.onBoardCount() === 0 && typeof world.buildRunCards === 'function') {
          world.buildRunCards();
        }
        audio.fanfare();
        stage.burstConfetti();
        const card = SQUAD_CARDS[box.cardId];
        const cName = (card ? trCardName(card) : L('CARD', '卡牌')).toUpperCase();
        _toast(L(`★ ${cName} → ★${res.lv} (${res.perkEn})!`, `★ ${cName} 升至 ★${res.lv}（${res.perkZh}）！`));
      } else {
        audio.snap();
        _toast(res.missingStation ? L('S needed at station ' + res.missingStation, '第 ' + res.missingStation + ' 站需达到 S') : L('More gold needed', '金币不足'));
      }
      break;
    }
    case 'ad_shop_bank': {
      if (world.adBankUsed) break;
      poki.rewardedBreak(pauseForAd, resumeAfterAd).then((ok) => {
        if (!ok || world.adBankUsed) return;
        const res = world.grantAdBankCoins(SHOP_AD_BANK_COINS);
        if (res.ok) {
          audio.shopLevelUp();
          _bg(0, TRAIN.roofY - 24);
          _toast(L(`+${SHOP_AD_BANK_COINS} BUDGET! PICK ANY CARD!`, `+${SHOP_AD_BANK_COINS} 预算！可继续放人！`), 2.0);
        }
      });
      break;
    }
    case 'upgrade_savings':
      if (box.missingStation) {
        const s = LEVELS[box.missingStation - 1];
        _toast(L('S needed at station ' + s.index + ' · ' + s.targets[2] + ' points', '第 ' + s.index + ' 站需达到 S · 目标 ' + s.targets[2] + ' 分'), 2.3);
      } else _toast(L('Wallet ' + progress.data.tickets + ' · Cost ' + box.price, '余额 ' + progress.data.tickets + ' · 价格 ' + box.price), 2.3);
      break;
    case 'buy_train_stretch': {
      const res = progress.buyTrainStretch();
      if (res.ok) {
        syncGarageTrain();
        audio.fanfare();
        stage.burstConfetti();
        const tag = res.stretchLv === 2 ? L('XL', '超长') : L('LONG', '加长');
        _toast(L(`CAR STRETCHED: ${tag} ${res.tier.name}! (+1 BUDGET)`, `车厢已加长：${tag} ${trTierName(res.tier)}！(+1 预算)`));
      } else {
        _toast(L('NEED MORE GOLD!', '金币不足！'));
      }
      break;
    }
    case 'select_train_tier': {
      if (progress.selectTrainTier(box.tier)) {
        syncGarageTrain();
        audio.launch(1, true);
        _toast(L(`EQUIPPED: ${world.trainTierObj.name}!`, `已切换列车：${trTierName(world.trainTierObj)}！`));
      }
      break;
    }
    case 'buy_train_tier': {
      const res = progress.buyNextTrainTier();
      if (res.ok) {
        syncGarageTrain();
        audio.fanfare();
        stage.burstConfetti();
        _toast(
          res.newSlot
            ? L(`★ ${res.tier.name} UNLOCKED! +1 LOADOUT SLOT (${res.deckCap}/6)!`, `★ 解锁 ${trTierName(res.tier)}！出战槽扩容至 ${res.deckCap}/6！`)
            : L(`NEW CLASS: ${res.tier.name}!`, `解锁新车型：${trTierName(res.tier)}！`),
          2.6
        );
      } else {
        _toast(L('NEED MORE GOLD!', '金币不足！'));
      }
      break;
    }
    case 'buy_upgrade': {
      const res = progress.buyUpgrade(box.upgradeId);
      if (res.ok) {
        world.upgrades = { ...world.upgrades, ...progress.getUpgradeBonus() };
        const lv = progress.getUpgradeBonus().levels;
        world.upgrades.gripLv = lv.gripPaint;
        world.upgrades.springLv = lv.springs;
        world.upgrades.staminaLv = lv.staminaCup;
        audio.fanfare();
        _toast(L(`UPGRADED TO LV.${res.lv}!`, `已升级至 LV.${res.lv}！`));
      } else {
        _toast(L('NEED MORE GOLD!', '金币不足！'));
      }
      break;
    }
    case 'equip_skin':
      if (progress.equipSkin(box.skinId)) {
        audio.launch(1, true);
        _toast(L('TRAIN EQUIPPED!', '涂装已启用！'));
      }
      break;
    case 'buy_skin_tickets': {
      const res = progress.buySkinWithTickets(box.skinId);
      if (res.ok) { audio.fanfare(); _toast(L(`UNLOCKED ${res.skin.name.toUpperCase()}!`, `解锁涂装：${res.skin.nameZh || res.skin.name}！`)); }
      else _toast(L('NEED MORE GOLD!', '金币不足！'));
      break;
    }
    case 'ad_trial_skin':
      poki.rewardedBreak(pauseForAd, resumeAfterAd).then((ok) => {
        if (ok) {
          progress.setTrialSkin(box.skinId);
          audio.fanfare();
          _toast(L('FREE TRIAL ACTIVE THIS RUN!', '涂装试驾已激活（本局有效）！'));
        }
      });
      break;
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
      poki.maybeCommercialBreak(pauseForAd, resumeAfterAd).then(() => {
        if (!world.level.isEndless && world.departSnapshot && world.restoreDepartSnapshotToLoading({ withReinforce: false })) {
          modal = null; resultMeta = {}; photoFinishTimer = 0; slowMoTimer = 0;
          ui.setPolaroid(null, ''); stage.clearTransientEffects(); resumeGameplay();
          _toast(L('↻ FORMATION RESTORED — TWEAK & GO!', '↻ 已还原上次阵型 — 微调后秒发车！'), 1.8);

        } else {
          startLevelObj(world.level.isEndless ? buildEndlessLevel(1) : world.level, { showTitle: false });
        }
      });
      break;
    case 'next_level': {
      const curIdx = LEVELS.findIndex((l) => l.id === world.level.id);
      poki.maybeCommercialBreak(pauseForAd, resumeAfterAd).then(() => {
        if (curIdx >= 0 && curIdx < LEVELS.length - 1) startMainLevel(curIdx + 1, false);
        else startLevelObj(buildEndlessLevel(1), { showTitle: false });
      });
      break;
    }
    case 'pick_loadout_slot': {
      if (box.unaffordable) {
        audio.snap();
        _toast(
          box.outOfStock
            ? L('OUT OF STOCK! PICK ANOTHER CARD OR HIT GO!', '该卡库存已用完！请换其他卡或发车！')
            : L(`NEED ${box.unitCost || 1} BUDGET · TRIGGER COMBO (+2) OR AD BANK!`, `需要 ${box.unitCost || 1} 预算 · 触发羁绊(+2)或领补给！`),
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
          box.outOfStock
            ? L('OUT OF STOCK! PICK ANOTHER CARD OR HIT GO!', '该卡库存已用完！请换其他卡或发车！')
            : L(`NEED ${box.unitCost || 1} BUDGET · TRIGGER COMBO (+2) OR AD BANK!`, `需要 ${box.unitCost || 1} 预算 · 触发羁绊(+2)或领补给！`),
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
    case 'set_contract':
      if (typeof world.setContract === 'function' && world.setContract(box.contractId)) {
        audio.characterSwitch('vip');
      }
      break;
    case 'cycle_contract':
      if (typeof world.cycleContract === 'function' && world.cycleContract()) {
        const ct = world.getContract();
        audio.characterSwitch('vip');
        _toast(L(`CONTRACT: ${ct.name} — ${ct.desc}`, `挑战契约：${ct.zh} — ${ct.zhDesc}`), 2.0);
      }
      break;
    case 'request_stop':
      if (world.requestSupplyStop()) {
        audio.whistle();
        _toast(L('STOP REQUESTED', '已申请停靠'), 1.1);
      }
      break;
    case 'ad_retry_tweak':
      poki.rewardedBreak(pauseForAd, resumeAfterAd).then((ok) => {
        if (ok && world.restoreDepartSnapshotToLoading({ withReinforce: true, bonusWeight: 3 })) {
          modal = null;
          uiMode = 'play';
          resultMeta = {};
          stage.clearTransientEffects();
          audio.fanfare();
          _toast(L('LAYOUT KEPT +3 BUDGET & +1 STOCK!', '原阵型保留 +3 预算与全卡库存+1！'));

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
      const groundY = vy - GROUND_Y;
      const picked = world.pickCrewAt(local.x, local.y, vx - ORIGIN_X, groundY);
      if (picked && world.startGrabCrew(picked)) {
        grabPtrId = pt.id;
        grabScreenStart = { x: pt.x, y: pt.y };
        if (picked.waiting) world.moveGrabCrew(local.x, local.y, groundY);
        audio.grab(true, picked.typeId === 'fat');
      } else if (world.crewDropZone(local.x, local.y, groundY) === 'platform') {
        continue;
      } else if (local.x > TRAIN.halfW - 56 && local.x < TRAIN.halfW + 78 && local.y > TRAIN.roofY + 8 && local.y < -8) {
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
      world.moveGrabCrew(loc.x, loc.y, vy - GROUND_Y);
    } else if (pt.id === sprayPtrId && (world.phase === _S1 || world.phase === _S2)) {
      const { vx, vy } = screenToVirtual(pt.x, pt.y);
      const loc = stage.virtualToTrain(vx, vy, world);
      sprayPt = ui.isInPlayArea(vx, vy) && world.crewDropZone(loc.x, loc.y, vy - GROUND_Y) !== 'platform' ? loc : null;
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
        world.releaseGrabCrew(loc.x, loc.y, vx - ORIGIN_X, vy - GROUND_Y);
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
    if (modal === 'pause' || ['garage', 'stations', 'synergies', 'score_guide'].includes(modal)) handleTapButton({ id: 'close_modal' });
    else if (!modal && uiMode === 'play' && world.phase !== 'arrived') openMenu('pause');
    return;
  }
  if (code === 'KeyR' && uiMode === 'play' && (!modal || modal === 'pause')) {
    restartStation();
    return;
  }

  if (uiMode === 'title' && !modal && (code === 'Space' || code === 'Enter')) {
    handleTapButton({ id: 'play_now' });
    return;
  }
  if (modal || uiMode !== 'play') return;
  if (/^Digit[1-6]$/.test(code) || ['Space', 'Enter', 'KeyS', 'KeyW', 'ArrowUp', 'ArrowDown'].includes(code)) playerAction();

  if (world.phase === _S1 || world.phase === _S2) {
    if (code >= 'Digit1' && code <= 'Digit6') {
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
            outOfStock: slot.stock <= 0,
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
              outOfStock: world.getStock(tid) <= 0,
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
      if (ev.cardMod || lTier >= 2) _bg(ev.x, ev.y);
      if (lTier >= 2 && uiMode === 'play') {
        _pop(
          ORIGIN_X + ev.x + (ev.x < 0 ? 156 : -156), GROUND_Y + ev.y + 6,
          lTier >= 3 ? L('HIGH SEAT +PTS', '高位加分') : L('MID SEAT +PTS', '中位加分'),
          lTier >= 3 ? '#F97316' : _C0, 18
        );
      }
      _shk(_mn(5, 1.5 + ev.count * 0.6));
    } else if (ev.type === 'slotRefilled') {
      if (uiMode === 'play' && !modal) {
        audio.cardDeal(Boolean(SQUAD_CARDS[ev.cardId]?.variant));
      }
    } else if (ev.type === 'autoSwitch') {
      const nextName = trRole(ev.typeId);
      audio.characterSwitch(ev.typeId);
      _toast(L(`OUT OF STOCK → SWITCHED TO ${nextName}!`, `卡牌已用完 → 切换至 ${nextName}！`), 1.8);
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
      const txt = ev.synergyCombo
        ? trTag(ev.synergyCombo)
        : (ev.perfectJump ? L('🚀 PERFECT JUMP!', '🚀 完美起跳！') : ev.superJump ? L('MEGA JUMP!', '超级跳跃！') : L('JUMP!', '跳跃！'));
      _pop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 78, txt, ev.synergyCombo ? _C1 : _C0, 22);
    } else if (ev.type === 'closeCall') {
      audio.synergyUnlock();
      hitStopTimer = 0.07;
      stage.pulseZoom(1.055, 0.28, ev.x, ev.y);
      _shk(5.5);
      _bg(ev.x, ev.y);
      const cTxt = ev.combo >= 2
        ? L(`⚡ PERFECT DUCK! (×${ev.combo})`, `⚡ 极限缩头！ (×${ev.combo})`)
        : L('⚡ PERFECT DUCK!', '⚡ 极限缩头！');
      if (!world.bridgeBank) _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y, cTxt, _C2, 23);
    } else if (ev.type === 'synergy') {
      // Synergies removed from player-facing HUD & popups for streamlined core gameplay
    } else if (ev.type === 'crewDismiss') {
      audio.undo();
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 20, L(`REFUND +${ev.refund}`, `退回预算 +${ev.refund}`), '#94A3B8', 18);
    } else if (ev.type === 'cliffhanger') {
      audio.snap();
      _shk(4);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 36, L('HOLD ON! TAP JUMP!', '拉住啦! 快点起跳!'), '#EF4444', 22);
    } else if (ev.type === 'clutchSave') {
      audio.synergyUnlock();
      hitStopTimer = 0.08;
      stage.pulseZoom(1.06, 0.30, ev.x, ev.y);
      _shk(6);
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, L(`CLUTCH SAVE!!`, `绝命拉回!!`), _C2, 24);
    } else if (ev.type === 'bellyBounce') {
      audio.bellyBounce();
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 36, L('BOING! BELLY LAUNCH!', '咚! 胖叔肚皮弹射!'), '#FB923C', 22);
    } else if (ev.type === 'wokFlip') {
      audio.launch(1, true);
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, L(`WOK FLIP!`, `极限颠勺!`), _C0, 22);
    } else if (ev.type === 'kingShower') {
      audio.skyRing(3);
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 16, L(`👑 ROYAL TIP!`, `👑 国王撒币!`), '#F59E0B', 20);
    } else if (ev.type === 'hitchhiker') {
      audio.fanfare();
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X - 40, GROUND_Y + ev.y - 36, L(`+6 PTS SCOOP!`, `顺路捞客 +6分!`), _C1, 22);
    } else if (ev.type === 'passingWarn') {
      audio.passingHorn();
      _shk(4);
    } else if (ev.type === 'passingClear') {
      audio.synergyUnlock();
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
        if (ev.count === 1 && !progress.data.trainStretch?.[0] && !progress.data.maxTrainTier) {
          _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 26, L('GOLD UPGRADES YOUR TRAIN', '金币能加长列车'), '#ffcf62', 22);
        } else if (ev.firstHeld) _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 26, L('CARRY TO STATION!', '护送金币到站！'), '#ffcf62', 21);
        if (ev.last && ev.tier === 5) _bg(ev.x, ev.y);
        continue;
      }
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, L('COIN CAUGHT', '捡到金币'), _C0, 22);
    } else if (ev.type === 'bountyReady') {
      audio.fanfare();
      _bg(0, TRAIN.roofY - 60);
      _toast(L('BOUNTY COMPLETE!', '本趟挑战达成！'), 2.6);
    } else if (ev.type === 'bridgeRun') {
      world.bumpCombo(1);
      audio.launch(1, true);
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X - 40, GROUND_Y + ev.y - 36, L('SKYWALK +5 PTS!', '高空跑酷 +5分!'), _C1, 21);
    } else if (ev.type === 'doorRescue') {
      audio.legoSnap(true);
      _bg(ev.x, ev.y);
      const pts = layerPoints(ev.savedLayer || 1);
      if (pts >= 5) {
        hitStopTimer = 0.05;
        stage.pulseZoom(1.045, 0.24, ev.x, ev.y);
      }
      _pop(ORIGIN_X - 48, GROUND_Y + ev.y - 44, pts >= 5 ? L(`DOOR SAVE! +${pts} PTS KEPT`, `车门捞回！保住 +${pts}分`) : L('DOOR CATCH!', '门边救险！'), _C2, 22);
    } else if (ev.type === 'basketCatch') {
      audio.launch(1, true);
      hitStopTimer = 0.075;
      stage.pulseZoom(1.055, 0.28, ev.x, ev.y);
      _shk(5.5);
      _bg(ev.x, ev.y);
      _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 34, L('🍳 PAN SAVE!', '🍳 铁锅神接！'), _C0, 22);
    } else if (ev.type === 'braking') {
      _shk(4);
      _pop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 88, L('⚠ TERMINAL BRAKE! HOLD DUCK!', '⚠ 进站急刹！快按低头！'), '#F59E0B', 20);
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
      } else if ((ev.fare || 0) >= 3) {
        _pop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 22, L('RIDER LOST', '乘客跌落'), _C3, 18);
      }
    } else if (ev.type === 'waystationArrive' || ev.type === 'waystationPass') {
      audio.legoSnap(true);
      _pop(ORIGIN_X, GROUND_Y - 225, L('PLATFORM PASSED', '已到补给站'), '#ffdc82', 22);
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
        _toast(L(`WAVE ${ev.wave} · BUDGET REFILLED (+${ev.interest} SAVED)!`, `第 ${ev.wave} 波 · 预算回满（结余保留 +${ev.interest}）！`), 2.2);
      }
    } else if (ev.type === 'arrived') {
      finishArrival(world);
    }
  }
}

async function finishArrival(trip) {
  poki.gameplayStop();
  progress.clearTrialTrainTier();
  const rank = trip.rankOf(trip.finalScore);
  const passed = rank.idx >= 1;
  const rec = await progress.settleArrival(trip.level, trip.finalScore, rank.name, trip.finalCount, { fareReceipt: trip.fareReceipt });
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
    previewLevelIdx === null && progress.data.hasPlayed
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
      const stepDur = running ? (world.terminalBrakeActive ? 0.145 : 0.175) : 0.26;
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

    if (doorHintTimer > 0) doorHintTimer = _mx(0, doorHintTimer - rawDt);

    for (const pp of (world.people || [])) {
      if (pp.cascadePopT > 0) pp.cascadePopT = _mx(0, pp.cascadePopT - rawDt * 3.8);
    }
    if (photoFinishTimer > 0) {
      if (cascadeIdx < arrivalRiders.length && (cascadeTimer -= rawDt) <= 0) {
        const rider = arrivalRiders[cascadeIdx++];
        const points = layerPoints(rider.boardingLayer || 1);
        cascadeTimer = 0.075;
        audio.scoreTick(Math.min(9, cascadeIdx));
        rider.cascadePopT = 1;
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
      if (world.pickCrewAt(loc.x, loc.y, vx - ORIGIN_X, vy - GROUND_Y)) cursor = 'grab';
      else if (world.crewDropZone(loc.x, loc.y, vy - GROUND_Y) !== 'platform') previewPt = loc;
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
    skin: progress.getActiveSkin(),
    leftV,
    rightV,
    doorHintTimer,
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
