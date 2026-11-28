// Overload Express — Poki Web Edition Entry Point
import { LEVELS, ENDLESS_PERKS, PASSENGER_META, SQUAD_CARDS, SQUAD_CARD_LIST, SHOP_AD_BANK_COINS, buildEndlessLevel, buildDailyLevel } from './src/core/levels.js';
import { toggleLang, setLang, L, trRole, trCardName, trTierName, trSynName, trTag } from './src/core/i18n.js';
import { World, DT, TRAIN, applyTrainTier } from './src/core/physics.js';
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
  try {
    const b = document.querySelector('#rotate-hint b');
    const btns = document.querySelectorAll('#rotate-hint button');
    const fab = document.getElementById('rot-fab');
    if (b) b.textContent = L('ROTATE FOR BEST PLAY', '请横屏游玩体验更佳');
    if (btns[0]) btns[0].textContent = L('⟳ SWITCH TO LANDSCAPE', '⟳ 一键切换横屏');
    if (btns[1]) btns[1].textContent = L('CONTINUE PORTRAIT', '继续竖屏游玩');
    if (fab) fab.textContent = L('⟳ ROTATE', '⟳ 横/竖屏');
  } catch (_) {}
}
syncDomLang();
const audio = new AudioEngine(platform);
const stage = new StageRenderer();
const ui = new PokiUI();
const _toast=(t,d)=>ui.showToast(t,d);
const director = new ImpactDirector(stage);

let world = new World(LEVELS[_mn(progress.data.unlockedIdx, LEVELS.length - 1)], 101, {
  upgrades: progress.getUpgradeBonus(),
  charUpgrades: progress.getCharUpgrades(),
  deck: progress.getActiveDeckForLevel(LEVELS[_mn(progress.data.unlockedIdx, LEVELS.length - 1)]),
  squadCardLevels: progress.getSquadCardLevels(),
});
let uiMode = 'title';
let modal = null;
let paused = false;
let adPaused = false;
let doorHintTimer = 0;
let photoFinishTimer = 0;
let slowMoTimer = 0;
let hitStopTimer = 0;
let grabPtrId = null;
let perkChoices = [];
let perkRerolled = false;
let packState = null;
let lootDraft = null;
let pendingEndlessPerk = null;
let resultMeta = {};
let runRewardClaimed = { tickets: 0, alive: 0 };

// Viewport mapping (1280x720 virtual coordinates, full-bleed 0 black bars)
let viewScale = 1;
let viewOffX = 0;
let viewOffY = 0;
let leftV = 0;
let rightV = VW;

function computeViewport() {
  viewScale = _mn(platform.winW / VW, platform.winH / VH);
  viewOffX = (platform.winW - VW * viewScale) / 2;
  viewOffY = (platform.winH - VH * viewScale) / 2;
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
  lootDraft = null;
  pendingEndlessPerk = null;
  resultMeta = {};
  runRewardClaimed = { tickets: 0, alive: 0 };
  doorHintTimer = 0;
  photoFinishTimer = 0;
  slowMoTimer = 0;
  ui.setPolaroid(null, '');
  grabPtrId = null;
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
    poki.gameplayStart();
  }
}

function rollWaystationChoices(curDeck = []) {
  const vars = SQUAD_CARD_LIST.filter((c) => c.variant).map((c) => c.id);
  for (let i = vars.length - 1; i > 0; i--) {
    const j = _fl(Math.random() * (i + 1));
    [vars[i], vars[j]] = [vars[j], vars[i]];
  }
  const perks = rollPerkChoices();
  const trimId = curDeck.find((id) => SQUAD_CARDS[id]?.starter);
  const choices = [
    { kind: 'addCard', cardId: vars[0] },
    { kind: 'perk', perkId: perks[0].id, perk: perks[0] },
  ];
  if (trimId && curDeck.length > 4) {
    choices.push({ kind: 'trimCard', cardId: trimId, bonusWeight: 3 });
  } else {
    choices.push({ kind: 'addCard', cardId: vars[1] || vars[0] });
  }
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
  runRewardClaimed = { tickets: 0, alive: 0 };
  resultMeta = {};
  lootDraft = null;
  pendingEndlessPerk = null;
  modal = null;
  uiMode = 'play';
  stage.clearTransientEffects();
  audio.fanfare();
  _toast(L(`WAVE ${nextWave} — LET'S ROLL!`, `第 ${nextWave} 波 — 准备出发！`));
  poki.gameplayStart();
}

function startMainLevel(idx, showTitle = false) {
  const safeIdx = _mx(0, _mn(LEVELS.length - 1, idx));
  progress.clearTrialSkin();
  startLevelObj(LEVELS[safeIdx], { showTitle });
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
}

function handleTapButton(box) {
  audio.init();
  switch (box.id) {
    case 'play_now': {
      const daily = progress.claimDailyBonus();
      startMainLevel(_mn(progress.data.unlockedIdx, LEVELS.length - 1), false);
      if (daily.claimed) {
        _toast(L(`★ DAY ${daily.streak} CHECK-IN: +${daily.reward} TIX!`, `★ 连续签到第 ${daily.streak} 天：+${daily.reward} 车票！`), 2.6);
      }
      break;
    }
    case 'open_stations': {
      const curIdx = LEVELS.findIndex((l) => l.id === world.level.id);
      if (curIdx >= 0) ui.stationWorld = _fl(curIdx / 6);
      modal = 'stations';
      poki.gameplayStop();
      break;
    }
    case 'station_world_tab':
      ui.stationWorld = box.worldIdx;
      break;
    case 'start_daily':
      progress.clearTrialSkin();
      startLevelObj(buildDailyLevel(), { showTitle: false });
      _toast(L('★ DAILY EXPRESS — CLEAR FOR +60 TIX & GOLD PACK!', '★ 每日特快 — 通关赢取 +60 车票与黄金卡包！'), 2.6);
      break;
    case 'toggle_lang':
      toggleLang();
      syncDomLang();
      audio.launch(1, true);
      _toast(L('LANGUAGE: ENGLISH', '已切换语言：简体中文'), 1.4);
      break;
    case 'open_garage':
      modal = 'garage';
      poki.gameplayStop();
      break;
    case 'open_garage_cards':
      ui.garageTab = 'chars';
      modal = 'garage';
      poki.gameplayStop();
      break;
    case 'open_garage_evolve': {
      const g = typeof progress.getNextGoalSummary === 'function' ? progress.getNextGoalSummary() : null;
      ui.garageTab = (progress.canEvolveTrain() || progress.canStretchTrain())
        ? 'train'
        : (g && g.kind === 'card' ? 'chars' : 'chars');
      modal = 'garage';
      poki.gameplayStop();
      break;
    }
    case 'open_synergies':
      modal = 'synergies';
      poki.gameplayStop();
      break;
    case 'close_modal':
      modal = null;
      if (uiMode === 'play') poki.gameplayStart();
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
        const up = progress.getUpgradeBonus();
        world.upgrades = { ...world.upgrades, ...up };
        world.trainTierObj = applyTrainTier(up.trainTier, up.trainStretch);
        modal = null;
        if (uiMode === 'play') poki.gameplayStart();
        audio.fanfare();
        stage.burstConfetti();
        _toast(L(`TEST DRIVE: ${nextT.name} ACTIVE (1 RUN)!`, `试驾激活：${trTierName(nextT)} (本局生效)！`), 2.6);
      });
      break;
    }
    case 'open_earned_pack': {
      const pType = (resultMeta && resultMeta.earnedPack) || 'commuter';
      const opened = progress.openBoosterPack(pType);
      if (opened) {
        resultMeta.packOpened = true;
        packState = { ...opened, t: 0, doubled: false, returnModal: 'result' };
        modal = 'pack';
        audio.fanfare();
        stage.burstConfetti();
        poki.gameplayStop();
      }
      break;
    }
    case 'ad_free_pack': {
      if (progress.getRemainingFreePackClaims() <= 0) {
        _toast(L('FREE PACK LIMIT REACHED!', '今日免费开包次数已用完！'));
        break;
      }
      poki.rewardedBreak(pauseForAd, resumeAfterAd).then((ok) => {
        if (!ok) return;
        const opened = progress.openBoosterPack('commuter', { fromAd: true });
        if (opened) {
          packState = { ...opened, t: 0, doubled: false, returnModal: 'garage' };
          modal = 'pack';
          audio.fanfare();
          stage.burstConfetti();
        }
      });
      break;
    }
    case 'ad_double_pack':
      if (!packState || packState.doubled) break;
      poki.rewardedBreak(pauseForAd, resumeAfterAd).then((ok) => {
        if (!ok || !packState || packState.doubled) return;
        progress.doublePackDrops(packState);
        packState.doubled = true;
        audio.fanfare();
        stage.burstConfetti();
        _toast(L('2× CARDS DOUBLED!', '卡牌数量已翻倍！'));
      });
      break;
    case 'close_pack': {
      const ret = packState ? packState.returnModal : null;
      packState = null;
      modal = ret;
      if (!modal && uiMode === 'play') poki.gameplayStart();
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
          _toast(L(`+35 FREE TICKETS! (${r.remaining} LEFT)`, `+35 免费车票！(剩 ${r.remaining} 次)`));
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
    case 'claim_loot_card': {
      const activeDraft = (resultMeta && resultMeta.lootDraft) || lootDraft;
      if (!activeDraft || activeDraft.picksLeft <= 0) break;
      const slot = activeDraft.cards && activeDraft.cards[box.slotIdx];
      if (!slot || slot.claimed) break;
      slot.flipped = true;
      const granted = progress.grantLootCard(box.cardId);
      slot.claimed = true;
      activeDraft.picksLeft = _mx(0, activeDraft.picksLeft - 1);
      if (activeDraft.picksLeft <= 0) {
        activeDraft.allClaimed = true;
        for (const s of (activeDraft.cards || [])) s.flipped = true;
      }
      audio.fanfare();
      stage.burstConfetti();
      const card = SQUAD_CARDS[box.cardId];
      const cName = (card ? trCardName(card) : L('CARD', '卡牌')).toUpperCase();
      if (granted?.isNew) {
        _toast(granted.autoEquipped ? L(`★ NEW ${cName} → EQUIPPED!`, `★ 新卡 ${cName} → 已自动上阵！`) : L(`★ UNLOCKED ${cName}!`, `★ 解锁新卡 ${cName}！`));
      } else if (granted?.readyToUpgrade) {
        _toast(L(`★ ${cName} READY TO ★ UPGRADE IN GARAGE!`, `★ ${cName} 碎片已满！可去车库升星！`));
      } else if (granted) {
        _toast(`+1 ${cName} (${granted.copies}/${granted.needCopies})`);
      }
      world.squadCardLevels = progress.getSquadCardLevels();
      break;
    }
    case 'buy_squad_card': {
      const res = progress.buySquadCard(box.cardId);
      if (res.ok) {
        world.squadCardLevels = progress.getSquadCardLevels();
        if (world.phase === _S1 && !world.level.isEndless) {
          world._initDeck = progress.getActiveDeckForLevel(world.level);
          world.deckPool = world._resolveDeckPool();
          if (world.onBoardCount() === 0 && typeof world.buildRunCards === 'function') world.buildRunCards();
        }
        audio.fanfare();
        stage.burstConfetti();
        const card = SQUAD_CARDS[box.cardId];
        const cName = (card ? trCardName(card) : L('CARD', '卡牌')).toUpperCase();
        _toast(res.autoEquipped ? L(`★ BOUGHT ${cName} → EQUIPPED!`, `★ 已购入 ${cName} → 已上阵！`) : L(`★ BOUGHT ${cName}!`, `★ 已购入 ${cName}！`));
      } else {
        audio.snap();
        _toast(res.reason || L('NEED MORE TICKETS!', '车票不足！'));
      }
      break;
    }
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
        _toast(res.reason || L('NEED MORE COPIES OR TIX!', '碎片或车票不足！'));
      }
      break;
    }
    case 'ad_take_all_loot': {
      const activeDraft = (resultMeta && resultMeta.lootDraft) || lootDraft;
      if (!activeDraft || activeDraft.bonusPickUnlocked) break;
      poki.rewardedBreak(pauseForAd, resumeAfterAd).then((ok) => {
        if (!ok || activeDraft.bonusPickUnlocked) return;
        activeDraft.bonusPickUnlocked = true;
        activeDraft.adTakenAll = true;
        activeDraft.picksAllowed = (activeDraft.picksAllowed || 1) + 1;
        activeDraft.picksLeft = (activeDraft.picksLeft || 0) + 1;
        activeDraft.flipsLeft = 0;
        activeDraft.allClaimed = false;
        for (const s of (activeDraft.cards || [])) s.flipped = true;
        audio.fanfare();
        _toast(L('★ +1 BONUS PICK! TAP ANY REVEALED CARD!', '★ 已解锁补领！任选 1 张已翻开的牌！'));
      });
      break;
    }
    case 'ad_shop_bank': {
      if (world.adBankUsed) break;
      poki.rewardedBreak(pauseForAd, resumeAfterAd).then((ok) => {
        if (!ok || world.adBankUsed) return;
        const res = world.grantAdBankCoins(SHOP_AD_BANK_COINS);
        if (res.ok) {
          audio.shopLevelUp();
          stage.burstGold(0, TRAIN.roofY - 24);
          _toast(L(`+${SHOP_AD_BANK_COINS} BUDGET! PICK ANY CARD!`, `+${SHOP_AD_BANK_COINS} 预算！可继续放人！`), 2.0);
        }
      });
      break;
    }
    case 'buy_train_stretch': {
      const res = progress.buyTrainStretch();
      if (res.ok) {
        const up = progress.getUpgradeBonus();
        world.upgrades = { ...world.upgrades, ...up };
        world.trainTierObj = applyTrainTier(up.trainTier, up.trainStretch);
        audio.fanfare();
        stage.burstConfetti();
        const tag = res.stretchLv === 2 ? L('XL', '超长') : L('LONG', '加长');
        _toast(L(`CAR STRETCHED: ${tag} ${res.tier.name}! (+1 BUDGET)`, `车厢已加长：${tag} ${trTierName(res.tier)}！(+1 预算)`));
      } else {
        _toast(L('NEED MORE TICKETS!', '车票不足！'));
      }
      break;
    }
    case 'select_train_tier': {
      if (progress.selectTrainTier(box.tier)) {
        const up = progress.getUpgradeBonus();
        world.upgrades = { ...world.upgrades, ...up };
        world.trainTierObj = applyTrainTier(up.trainTier, up.trainStretch);
        if (world.phase === _S1 && !world.level.isEndless) {
          world._initDeck = progress.getActiveDeckForLevel(world.level);
          world.deckPool = world._resolveDeckPool();
          if (world.onBoardCount() === 0 && typeof world.buildRunCards === 'function') world.buildRunCards();
        }
        audio.launch(1, true);
        _toast(L(`EQUIPPED: ${world.trainTierObj.name}!`, `已切换列车：${trTierName(world.trainTierObj)}！`));
      }
      break;
    }
    case 'buy_train_tier': {
      const res = progress.buyNextTrainTier();
      if (res.ok) {
        const up = progress.getUpgradeBonus();
        world.upgrades = { ...world.upgrades, ...up, trainTier: res.tier.tier };
        world.trainTierObj = applyTrainTier(res.tier.tier, up.trainStretch);
        if (world.phase === _S1 && !world.level.isEndless) {
          world._initDeck = progress.getActiveDeckForLevel(world.level);
          world.deckPool = world._resolveDeckPool();
          if (world.onBoardCount() === 0 && typeof world.buildRunCards === 'function') world.buildRunCards();
        }
        audio.fanfare();
        stage.burstConfetti();
        _toast(
          res.newSlot
            ? L(`★ ${res.tier.name} UNLOCKED! +1 LOADOUT SLOT (${res.deckCap}/6)!`, `★ 解锁 ${trTierName(res.tier)}！出战槽扩容至 ${res.deckCap}/6！`)
            : L(`NEW CLASS: ${res.tier.name}!`, `解锁新车型：${trTierName(res.tier)}！`),
          2.6
        );
      } else {
        _toast(L('NEED MORE TICKETS!', '车票不足！'));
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
        _toast(L('NEED MORE TICKETS!', '车票不足！'));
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
      else _toast(L('NEED MORE TICKETS!', '车票不足！'));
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
      startLevelObj(world.level.isEndless ? buildEndlessLevel(1) : world.level, { showTitle: false });
      break;
    case 'retry':
      poki.maybeCommercialBreak(pauseForAd, resumeAfterAd).then(() => {
        if (!world.level.isEndless && world.departSnapshot && world.restoreDepartSnapshotToLoading({ withReinforce: false })) {
          modal = null; lootDraft = null; resultMeta = {}; photoFinishTimer = 0; slowMoTimer = 0;
          ui.setPolaroid(null, ''); stage.clearTransientEffects(); poki.gameplayStart();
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
    case 'choose_waystation': {
      const r = typeof world.chooseWaystation === 'function' ? world.chooseWaystation(box.choiceId) : { ok: false };
      if (r.ok) {
        audio.fanfare();
        stage.burstGold(0, TRAIN.roofY - 36);
        _toast(
          r.choice === 'secure'
            ? L(`🛡 FORTIFIED! +25% GRIP · BANKED +${r.banked}T!`, `🛡 加固保底！抓力+25% · 已锁存 +${r.banked}票！`)
            : L(`+ REINFORCED! +${r.budgetGain} BUDGET & +1 STK!`, `+ 增援到位！+${r.budgetGain}预算 · 全卡库存+1！`),
          2.4
        );
      }
      break;
    }
    case 'ad_retry_tweak':
      poki.rewardedBreak(pauseForAd, resumeAfterAd).then((ok) => {
        if (ok && world.restoreDepartSnapshotToLoading({ withReinforce: true, bonusWeight: 3 })) {
          modal = null;
          uiMode = 'play';
          resultMeta = {};
          stage.clearTransientEffects();
          audio.fanfare();
          _toast(L('LAYOUT KEPT +3 BUDGET & +1 STOCK!', '原阵型保留 +3 预算与全卡库存+1！'));
          poki.gameplayStart();
        }
      });
      break;
    case 'ad_vip_boost':
      if (resultMeta.vipBoosted) break;
      poki.rewardedBreak(pauseForAd, resumeAfterAd).then((ok) => {
        if (!ok || resultMeta.vipBoosted) return;
        world.finalScore += 3;
        world.mechanicBonusScore = (world.mechanicBonusScore || 0) + 3;
        world.mechanicBreakdown = [
          ...(world.mechanicBreakdown || []),
          { id: 'vip_boost', icon: 'crown', label: 'BONUS +3', bonus: 3, color: _C0 },
        ];
        const rank = world.rankOf(world.finalScore);
        const rec = progress.recordRunResult(world.level, world.finalScore, rank.name, world.finalCount, {
          prevEarnedTickets: runRewardClaimed.tickets,
          prevAlive: runRewardClaimed.alive,
          fareReceipt: world.fareReceipt,
        });
        runRewardClaimed = { tickets: rec.grossTickets, alive: rec.maxAlive };
        resultMeta = {
          ...resultMeta, ...rec,
          earnedTickets: (resultMeta.earnedTickets || 0) + rec.earnedTickets,
          vipBoosted: true,
        };
        ui.startResultAnim();
        audio.fanfare();
        stage.burstConfetti();
        _toast(L(`+3 BONUS! NOW ${rank.name} RANK!`, `加分 +3！当前评级 ${rank.name}！`));
      });
      break;
    case 'ad_double_tickets':
      if (!resultMeta.ticketsDoubled && resultMeta.earnedTickets > 0) {
        poki.rewardedBreak(pauseForAd, resumeAfterAd).then((ok) => {
          if (ok) {
            resultMeta.ticketsDoubled = true;
            progress.grantExtraTickets(resultMeta.earnedTickets);
            audio.fanfare();
            _toast(L(`2× TICKETS! +${resultMeta.earnedTickets} EXTRA!`, `车票翻倍！额外 +${resultMeta.earnedTickets}！`));
          }
        });
      }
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
    if (!pt.isTouch && pt.button === 2) {
      if (uiMode === 'play' && !modal) {
        if (world.phase === _S1 || world.phase === _S2) world.undoLastBatch();
        else if (world.phase === _S0 && world.level.showCrouch !== false) heldButtons.set(pt.id, 'crouch');
      }
      continue;
    }

    if (modal === 'result' && ui.resultAnim.active && ui.resultAnim.t < 2.85) {
      ui.resultAnim.t = 3.5;
      if (!ui.resultAnim.stamped) { ui.resultAnim.stamped = true; audio.rankStamp(world.rankOf(world.finalScore).idx); }
      if (resultMeta && resultMeta.lootDraft) {
        resultMeta.lootDraft.t = 3.5;
        for (const s of (resultMeta.lootDraft.cards || [])) if (s.flipped) s.flipT = 1;
      }
      continue;
    }
    const hit = ui.hitTest(vx, vy);
    if (hit) {
      if (hit.hold) heldButtons.set(pt.id, hit.id);
      else handleTapButton(hit);
      continue;
    }
    if (modal) continue;

    if (uiMode === 'play' && (world.phase === _S1 || (world.phase === _S2 && !world.waystationChoicePending)) && ui.isInPlayArea(vx, vy)) {
      const local = stage.virtualToTrain(vx, vy, world);
      const picked = typeof world.pickCrewAt === 'function' ? world.pickCrewAt(local.x, local.y) : null;
      if (picked && world.startGrabCrew(picked)) {
        grabPtrId = pt.id;
        audio.grab(true, picked.typeId === 'fat');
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
      if (pt.isTouch) {
        if (hasJump && vx < VW * 0.48) world.triggerJump();
        else if (lv.showCrouch !== false) heldButtons.set(pt.id, 'crouch');
      } else {
        // Desktop Left Click while running = Jump (if available) else Duck
        if (hasJump) world.triggerJump();
        else if (lv.showCrouch !== false) heldButtons.set(pt.id, 'crouch');
      }
    }
  }
});

platform.onPointerMove((pts) => {
  if (modal || paused || adPaused) return;
  for (const pt of pts) {
    if (pt.id === grabPtrId && (world.phase === _S1 || world.phase === _S2)) {
      const { vx, vy } = screenToVirtual(pt.x, pt.y);
      const loc = stage.virtualToTrain(vx, vy, world);
      world.moveGrabCrew(loc.x, loc.y);
    } else if (pt.id === sprayPtrId && (world.phase === _S1 || world.phase === _S2)) {
      const { vx, vy } = screenToVirtual(pt.x, pt.y);
      sprayPt = stage.virtualToTrain(vx, vy, world);
    }
  }
});

platform.onPointerUp((pts) => {
  for (const pt of pts) {
    heldButtons.delete(pt.id);
    if (pt.id === grabPtrId) {
      grabPtrId = null;
      const { vx, vy } = screenToVirtual(pt.x, pt.y);
      const loc = stage.virtualToTrain(vx, vy, world);
      world.releaseGrabCrew(loc.x, loc.y);
    }
    if (pt.id === sprayPtrId) {
      sprayPtrId = null;
      sprayPt = null;
    }
  }
});

// Keyboard Shortcuts (Poki Desktop First!)
platform.onKeyDown((code) => {
  if (adPaused) return;
  audio.init();
  if (code === 'Escape' || code === 'KeyP') {
    if (modal === 'pause') { modal = null; poki.gameplayStart(); }
    else if (!modal && uiMode === 'play') { modal = 'pause'; poki.gameplayStop(); }
    return;
  }
  if (code === 'KeyR' && uiMode === 'play' && (!modal || modal === 'result' || modal === 'pause')) {
    startLevelObj(world.level.isEndless ? buildEndlessLevel(1) : world.level, { showTitle: false });
    return;
  }
  if (modal === 'pack' && (code === 'Space' || code === 'Enter' || code === 'Escape')) {
    if (!packState || packState.t >= 0.85) handleTapButton({ id: 'close_pack' });
    return;
  }
  if (modal === 'result') {
    if (code >= 'Digit1' && code <= 'Digit3' && (resultMeta?.lootDraft?.t || 0) >= 0.45) {
      const idx = Number(code.slice(5)) - 1;
      const slot = resultMeta?.lootDraft?.cards?.[idx];
      if (slot && !slot.claimed && resultMeta.lootDraft.picksLeft > 0) {
        handleTapButton({ id: 'claim_loot_card', slotIdx: idx, cardId: slot.cardId });
      }
      return;
    }
    if (code === 'Space' || code === 'Enter') {
      const passed = world.rankOf(world.finalScore).idx >= 1;
      if (passed) {
        const curIdx = LEVELS.findIndex((l) => l.id === world.level.id);
        if (world.level.isDaily) handleTapButton({ id: 'open_stations' });
        else if (world.level.isEndless) handleTapButton({ id: 'endless_next_wave' });
        else if (curIdx >= 0 && curIdx < LEVELS.length - 1) startMainLevel(curIdx + 1, false);
        else startLevelObj(buildEndlessLevel(1), { showTitle: false });
      } else {
        startLevelObj(world.level, { showTitle: false });
      }
    }
    return;
  }
  if (uiMode === 'title' && (code === 'Space' || code === 'Enter')) {
    handleTapButton({ id: 'play_now' });
    return;
  }
  if (modal || uiMode !== 'play') return;

  if (world.phase === _S1 || world.phase === _S2) {
    if (world.phase === _S2 && world.waystationChoicePending) {
      if (code === 'Digit1') handleTapButton({ id: 'choose_waystation', choiceId: 'reinforce' });
      else if (code === 'Digit2') handleTapButton({ id: 'choose_waystation', choiceId: 'secure' });
      return;
    }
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
      if (!(world.phase === _S2 && world.waystationChoicePending)) world.undoLastBatch();
    } else if (code === 'Space' || code === 'Enter') {
      if (!(world.phase === _S2 && world.waystationChoicePending)) world.depart();
    }
  } else if (world.phase === _S0) {
    if (code === 'KeyW' || code === 'ArrowUp' || code === 'Space') {
      const lv = world.level || {};
      const canJump = Boolean(lv.showJump || (lv.tunnels || []).some((t) => t.walkableDeck) || (lv.ramps || []).length || lv.isEndless || lv.isDaily || (typeof world.hasCliffhanger === 'function' && world.hasCliffhanger()));
      if (canJump) world.triggerJump();
    }
  }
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
  audio.setPaused(true);
  poki.gameplayStop();
});
platform.onShow(() => {
  paused = false;
  audio.setPaused(adPaused);
  if (uiMode === 'play' && !modal) poki.gameplayStart();
});

// Drain physics events -> crisp comic pops & audio
function handleEvents() {
  if (uiMode === 'title') { world.drainEvents(); return; }
  for (const ev of world.drainEvents()) {
    if (ev.type === 'beat') {
      if (uiMode === 'play' && !modal) {
        audio.railBeat(ev.tick, ev.running, Boolean(world.terminalBrakeActive));
      }
    } else if (ev.type === 'launch') {
      audio.launch(ev.count, ev.special);
      const lTier = typeof world.getStackTierAtY === 'function' ? world.getStackTierAtY(ev.y) : 1;
      if (ev.cardMod || lTier >= 2) stage.burstGold(ev.x, ev.y);
      if (lTier >= 2 && uiMode === 'play') {
        stage.addPop(
          ORIGIN_X + ev.x, GROUND_Y + ev.y - 28,
          lTier >= 3 ? L('🔥 L3 TOWER! +PTS', '🔥 3层高塔! 加分!') : L('▲ L2 STACK! +PTS', '▲ 2层叠高! 加分!'),
          lTier >= 3 ? '#F97316' : _C0, 20
        );
      }
      stage.addShake(_mn(5, 1.5 + ev.count * 0.6));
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
      stage.burstGold(ev.x, ev.y);
      stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, trTag(ev.tag), _C0, 18);
    } else if (ev.type === 'legoTaboo') {
      audio.snap();
      stage.addShake(4);
      stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 26, L(ev.text, '禁忌排斥 -1'), _C3, 18);
    } else if (ev.type === 'jump') {
      audio.jump(ev.superJump, ev.perfectJump);
      stage.addShake(ev.superJump || ev.perfectJump ? 6.5 : 3.5);
      if (ev.perfectJump) {
        hitStopTimer = 0.06;
        stage.pulseZoom(1.05, 0.26, 0, TRAIN.roofY - 56);
        stage.burstGold(0, TRAIN.roofY - 12);
      }
      const txt = ev.synergyCombo
        ? trTag(ev.synergyCombo)
        : (ev.perfectJump ? L('🚀 PERFECT JUMP! +2T', '🚀 完美起跳！+2票') : ev.superJump ? L('MEGA JUMP!', '超级跳跃！') : L('JUMP!', '跳跃！'));
      stage.addPop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 78, txt, ev.synergyCombo ? _C1 : _C0, 22);
    } else if (ev.type === 'closeCall') {
      audio.synergyUnlock();
      hitStopTimer = 0.07;
      stage.pulseZoom(1.055, 0.28, ev.x, ev.y);
      stage.addShake(5.5);
      stage.burstGold(ev.x, ev.y);
      const cTxt = ev.combo >= 2
        ? L(`⚡ PERFECT DUCK! +2T (×${ev.combo})`, `⚡ 极限缩头！+2票 (×${ev.combo})`)
        : L('⚡ PERFECT DUCK! +2T', '⚡ 极限缩头！+2票');
      stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y, cTxt, _C2, 23);
    } else if (ev.type === 'synergy') {
      // Synergies removed from player-facing HUD & popups for streamlined core gameplay
    } else if (ev.type === 'crewDismiss') {
      audio.undo();
      stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 20, L(`REFUND +${ev.refund}`, `退回预算 +${ev.refund}`), '#94A3B8', 18);
    } else if (ev.type === 'cliffhanger') {
      audio.snap();
      stage.addShake(4);
      stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 36, L('HOLD ON! TAP JUMP!', '拉住啦! 快点起跳!'), '#EF4444', 22);
    } else if (ev.type === 'clutchSave') {
      audio.synergyUnlock();
      hitStopTimer = 0.08;
      stage.pulseZoom(1.06, 0.30, ev.x, ev.y);
      stage.addShake(6);
      stage.burstGold(ev.x, ev.y);
      stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, L(`CLUTCH SAVE!! +${ev.gain}T`, `绝命拉回!! +${ev.gain}票`), _C2, 24);
    } else if (ev.type === 'bellyBounce') {
      audio.bellyBounce();
      stage.burstGold(ev.x, ev.y);
      stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 36, L('BOING! BELLY LAUNCH!', '咚! 胖叔肚皮弹射!'), '#FB923C', 22);
    } else if (ev.type === 'wokFlip') {
      audio.launch(1, true);
      stage.burstGold(ev.x, ev.y);
      stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, L(`WOK FLIP! +${ev.gain || 3}T`, `极限颠勺! +${ev.gain || 3}票`), _C0, 22);
    } else if (ev.type === 'kingShower') {
      audio.skyRing(3);
      stage.burstGold(ev.x, ev.y);
      stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 16, L(`👑 ROYAL TIP! +${ev.gain}T`, `👑 国王撒币! +${ev.gain}票`), '#F59E0B', 20);
    } else if (ev.type === 'hitchhiker') {
      audio.fanfare();
      stage.burstGold(ev.x, ev.y);
      stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, L(`+1 PICKUP! +${ev.gain}T`, `顺路捞人! +${ev.gain}票`), _C1, 22);
    } else if (ev.type === 'passingWarn') {
      audio.passingHorn();
      stage.addShake(4);
    } else if (ev.type === 'passingClear') {
      audio.synergyUnlock();
      stage.burstGold(0, TRAIN.roofY - 60);
      stage.addPop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 82, L('EXPRESS DODGE! +2★', '会车险过! +2分'), _C2, 22);
    } else if (ev.type === 'autoDoorSave') {
      audio.legoSnap(true);
      stage.burstGold(ev.x, ev.y);
      stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 22, L('AUTO-DOOR SAVE!', '自动宽门兜底!'), _C2, 21);
    } else if (ev.type === 'skyRing') {
      audio.skyRing(ev.combo);
      stage.burstGold(ev.x, ev.y);
      const mTxt = (ev.mult || 1) > 1 ? ` (×${ev.mult.toFixed(1)})` : '';
      stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, L(`◎ +${ev.gain}T${mTxt}`, `◎ +${ev.gain}票${mTxt}`), _C0, 22);
    } else if (ev.type === 'bountyReady') {
      audio.fanfare();
      stage.burstGold(0, TRAIN.roofY - 60);
      _toast(L(`★ BOUNTY COMPLETE! FINISH FOR +${ev.bounty.reward} TIX!`, `★ 悬赏已达成！顺利到站领 +${ev.bounty.reward} 票！`), 2.6);
    } else if (ev.type === 'bridgeRun') {
      world.bumpCombo(1);
      audio.launch(1, true);
      stage.burstGold(ev.x, ev.y);
      stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 28, L('SKYWALK RUN! +2★ +2T', '高空漫步！+2分 +2票'), _C1, 21);
    } else if (ev.type === 'doorRescue') {
      audio.legoSnap(true);
      stage.burstGold(ev.x, ev.y);
      stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, L('DOOR CATCH! +2★ +2T', '门边救险！+2分 +2票'), _C2, 21);
    } else if (ev.type === 'basketCatch') {
      audio.launch(1, true);
      hitStopTimer = 0.075;
      stage.pulseZoom(1.055, 0.28, ev.x, ev.y);
      stage.addShake(5.5);
      stage.burstGold(ev.x, ev.y);
      stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 34, L('🍳 PAN SAVE! +2T', '🍳 铁锅神接！+2票'), _C0, 22);
    } else if (ev.type === 'braking') {
      stage.addShake(4);
      stage.addPop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 88, L('⚠ TERMINAL BRAKE! HOLD DUCK!', '⚠ 进站急刹！快按低头！'), '#F59E0B', 20);
    } else if (ev.type === 'bonk') {
      audio.bonk();
      stage.addShake(7);
      stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 20, L('BONK! DUCK!', '撞头啦！快低头！'), _C3, 24);
      director.observe(ev);
    } else if (ev.type === 'honk') {
      audio.trainHorn();
      stage.burstGold(ev.x, ev.y);
      stage.addPop(ORIGIN_X + ev.x - 20, GROUND_Y + ev.y - 20, L('HONK! 🚂', '呜呜—！🚂'), '#FEF08A', 22);
    } else if (ev.type === 'feverStart') {
      audio.feverBurst();
      stage.burstConfetti();
      stage.addShake(7);
      stage.addPop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 96, L('🔥 OVERLOAD FEVER!!', '🔥 超载狂热冲刺!!'), '#FB923C', 28);
    } else if (ev.type === 'feverShield') {
      audio.scoreTick(6);
      stage.burstGold(ev.x, ev.y);
      stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, L('FEVER SHIELD +2T', '狂热护盾 +2票'), _C1, 19);
    } else if (ev.type === 'strike') {
      if (uiMode === 'play') {
        slowMoTimer = 0.55;
        audio.bowlingStrike();
        stage.triggerImpactZoom(ev.x, ev.y, L('STRIKE!! 🎳', '保龄球全倒!! 🎳'), '#FB7185');
        ui.setPolaroid(stage.capturePolaroid(platform.canvas), L('STRIKE! FLYING!', '保龄球全倒!'));
      }
    } else if (ev.type === 'perfectStop') {
      audio.scoreTick(_mn(7, (world.comboCount || 1) + 2));
      stage.burstGold(0, TRAIN.roofY - 50);
      stage.addPop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 90, L('★ PERFECT STOP! +3T', '★ 完美稳停! +3票'), _C2, 24);
    } else if (ev.type === 'hairline') {
      audio.scoreTick(7);
      stage.burstGold(ev.x, ev.y);
      stage.addPop(ORIGIN_X, GROUND_Y + ev.y - 16, L('HAIRLINE! +5T', '剃头擦边! +5票'), '#FEF08A', 25);
    } else if (ev.type === 'fall') {
      audio.fall();
      director.observe(ev);
      if (world.fallenTotal === 2 && !ui.polaroid) {
        ui.setPolaroid(stage.capturePolaroid(platform.canvas), L('CHAOS IN FLIGHT!', '全员放飞现场!'));
      }
      if (ev.typeId === 'vip') {
        stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 24, L(`KING FELL! -${ev.fare || 10}T`, `国王跌落！-${ev.fare || 10}票`), '#F59E0B', 22);
      } else if (ev.comboBroken >= 2) {
        stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 22, L(`COMBO LOST! -${ev.fare || 2}T`, `连击中断！-${ev.fare || 2}票`), _C3, 19);
      } else if ((ev.fare || 0) >= 3) {
        stage.addPop(ORIGIN_X + ev.x, GROUND_Y + ev.y - 22, L(`-${ev.fare}T`, `-${ev.fare}票`), _C3, 18);
      }
    } else if (ev.type === 'waystationArrive') {
      audio.fanfare();
      stage.burstGold(0, TRAIN.roofY - 36);
      _toast(
        L(
          `WAYSTATION! BANKED +${ev.fareBonus}T · PICK YOUR STRATEGY!`,
          `中途补给站！先存 +${ev.fareBonus}票 · 请选择本段战术！`
        ),
        2.6
      );
    } else if (ev.type === 'waystationDepart') {
      audio.whistle();
      stage.addShake(6);
    } else if (ev.type === 'depart') {
      audio.whistle();
      stage.addShake(7);
      if (ev.balancedStart) {
        stage.addPop(ORIGIN_X, GROUND_Y + TRAIN.roofY - 76, L('⚖ BALANCED START! +15% GRIP', '⚖ 配重完美! 抓力+15%'), _C2, 20);
      }
    } else if (ev.type === 'endlessWave') {
      if (ev.interest > 0) {
        _toast(L(`WAVE ${ev.wave} · BUDGET REFILLED (+${ev.interest} SAVED)!`, `第 ${ev.wave} 波 · 预算回满（结余保留 +${ev.interest}）！`), 2.2);
      }
    } else if (ev.type === 'arrived') {
      progress.clearTrialTrainTier();
      const rank = world.rankOf(world.finalScore);
      const passed = rank.idx >= 1;
      const rec = progress.recordRunResult(world.level, world.finalScore, rank.name, world.finalCount, {
        comboCount: world.comboCount || 0,
        fareReceipt: world.fareReceipt,
      });
      runRewardClaimed = { tickets: rec.grossTickets, alive: rec.maxAlive };
      lootDraft = (passed && rec.grantLootDraft) ? progress.createResultLootDraft(rank.idx, world.level) : null;
      resultMeta = { ...rec, lootDraft };
      if (passed) {
        const cap = world.hairlineCount > 0 ? L('HAIRLINE HERO!', '剃头擦边王!') : (world.feverCount > 0 ? L('FEVER EXPRESS!', '狂热特快打卡!') : L('SAFE DELIVERY!', '满载打卡!'));
        ui.setPolaroid(stage.capturePolaroid(platform.canvas), cap);
        audio.shutterSnap();
        audio.fanfare();
        stage.burstConfetti();
        stage.triggerPhotoFinish();
        photoFinishTimer = 0.45;
      } else {
        if (!ui.polaroid) ui.setPolaroid(stage.capturePolaroid(platform.canvas), L('NEXT TIME!', '下次一定!'));
        ui.startResultAnim();
        modal = 'result';
      }
      if (rec.worldPromoBonus > 0) {
        _toast(L(`★ NEW WORLD UNLOCKED! +${rec.worldPromoBonus} TIX & EPIC CARDS!`, `★ 晋级新世界！奖励 +${rec.worldPromoBonus} 车票并解锁新卡池！`), 3.2);
      } else if (world.bountyCompleted && world.bounty) {
        _toast(L(`★ BOUNTY CLEARED: +${world.bounty.reward} TIX!`, `★ 局内悬赏达成：+${world.bounty.reward} 车票！`), 2.6);
      }
      poki.gameplayStop();
    }
  }
}

// Boot on sunny live-train Title Screen (or direct preview level/daily if query param set)!
if (previewDaily) {
  startLevelObj(buildDailyLevel(), { showTitle: false });
} else {
  startMainLevel(
    previewLevelIdx !== null ? previewLevelIdx : _mn(progress.data.unlockedIdx, LEVELS.length - 1),
    previewLevelIdx === null
  );
}
poki.init();

let lastMs = performance.now();
let acc = 0;

function tick(now) {
  requestAnimationFrame(tick);
  const rawDt = _mn(0.05, _mx(0, (now - lastMs) / 1000));
  lastMs = now;
  computeViewport();

  if (!paused && !adPaused) {
    ui.update(rawDt);
    if (packState) packState.t += rawDt;
    if (modal === 'result' && ui.resultAnim.active) {
      const prevT = ui.resultAnim.t - rawDt;
      const curT = ui.resultAnim.t;
      // Progressive audio chimes: Crew Tally (0.14 / 0.34 / 0.54) -> Achievements (0.80 / 1.02 / 1.24) -> Rank Slam (1.52) -> TIX (2.02)
      const ticks = [0.14, 0.34, 0.54, 0.80, 1.02, 1.24, 2.02];
      for (let ti = 0; ti < ticks.length; ti++) {
        if (prevT < ticks[ti] && curT >= ticks[ti]) audio.scoreTick(ti + 1);
      }
      if (!ui.resultAnim.stamped && curT >= 1.52) {
        ui.resultAnim.stamped = true;
        audio.rankStamp(world.rankOf(world.finalScore).idx);
      }
      if (resultMeta && resultMeta.lootDraft) {
        resultMeta.lootDraft.t += rawDt;
        const canFlipOpen = curT >= 2.62;
        for (const s of (resultMeta.lootDraft.cards || [])) {
          if (s.flipped && canFlipOpen && (s.flipT || 0) < 1) s.flipT = _mn(1, (s.flipT || 0) + rawDt * 4.2);
        }
      }
    }
    if (doorHintTimer > 0) doorHintTimer = _mx(0, doorHintTimer - rawDt);
    if (photoFinishTimer > 0) {
      photoFinishTimer = _mx(0, photoFinishTimer - rawDt);
      if (photoFinishTimer === 0 && !modal && world.phase === 'arrived') {
        ui.startResultAnim();
        modal = 'result';
      }
    }

    // Spray drag launch
    if (sprayPtrId && sprayPt && (world.phase === _S1 || world.phase === _S2) && !modal) {
      sprayTimer += rawDt;
      const moved = _hy(sprayPt.x - lastSprayX, sprayPt.y - lastSprayY);
      if (sprayTimer >= 0.16 || moved >= 38) {
        sprayTimer = 0;
        lastSprayX = sprayPt.x;
        lastSprayY = sprayPt.y;
        world.launchAt(sprayPt.x, sprayPt.y);
      }
    }

    if (hitStopTimer > 0) hitStopTimer = _mx(0, hitStopTimer - rawDt);
    if (slowMoTimer > 0) slowMoTimer = _mx(0, slowMoTimer - rawDt);
    const simDt = hitStopTimer > 0 ? 0 : director.advance(rawDt) * (slowMoTimer > 0 ? 0.28 : 1);
    if (modal !== 'pause') {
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
  if (!previewPt && uiMode === 'play' && !modal && (world.phase === _S1 || world.phase === _S2) && platform.hover.active) {
    const { vx, vy } = screenToVirtual(platform.hover.x, platform.hover.y);
    if (ui.isInPlayArea(vx, vy)) previewPt = stage.virtualToTrain(vx, vy, world);
  }

  const ctx = platform.ctx;
  ctx.save();
  ctx.setTransform(platform.dpr, 0, 0, platform.dpr, 0, 0);
  ctx.translate(viewOffX, viewOffY);
  ctx.scale(viewScale, viewScale);

  stage.draw(ctx, world, previewPt, {
    showPlayHud: uiMode === 'play' && !modal,
    skin: progress.getActiveSkin(),
    leftV,
    rightV,
    doorHintTimer,
  });
  if (uiMode === 'play' && !modal && stage.banner) {
    stage.drawBanterBanner(ctx);
  }

  ui.draw(ctx, {
    world,
    uiMode,
    modal,
    muted: audio.muted,
    bgmMuted: audio.bgmMuted,
    progress,
    leftV,
    rightV,
    isTouch: platform.isTouchDevice,
    duckHeld: isDuckHeld(),
    perkChoices,
    perkRerolled,
    packState,
    lootDraft,
    resultMeta,
  });

  ctx.restore();
}

requestAnimationFrame(tick);
