// 纯逻辑 2D PBD 物理引擎（抖音小游戏 V3 高留存版）：
import { COIN_TYPES, assignRouteCoins, coinScoreLimit, sceneCoinBudget } from './coins.js';
// - 零 DOM、零外部依赖、固定步长 1/120s、零 GC 热循环优化（90人同屏稳 60fps）
// - 6 种真实差异体型：瘦猴 / 胖叔(托肩) / 挂壁娃(直挂车门免涵洞) / 竹竿(跨堆拉索+65%超低缩头) / 大妈(双菜篮兜底安全网) / VIP老板(1人顶3分但滑溜)
// - 10 关逐类解锁 + 迎面强阵风区 + 中途红灯急停 + 3项车队升级 + 8个无尽肉鸽词条 + 开局防滑/气囊神装 + 发车快照重跑

import { LEVELS, PASSENGER_META, SYNERGY_DEFS, DIVERSITY_TIERS, RUN_CONTRACTS, getAvailableContracts, TRAIN_TIERS, SQUAD_CARDS, SQUAD_CARD_LIST, STARTER_DECK_IDS, DECK_MAX, SHOP_AD_BANK_COINS, SKY_RING_REWARD, cardStarFareBonus, getStageBounty, buildDailyLevel, buildEndlessLevel } from './levels.js';
import { advanceBridgeRun, tryBridgeRun } from './bridge_run.js';
const _rn=Math.random;
const _T0='thin',_T1='fat',_T2='tall',_T3='vip';
const _S0='running',_S1='loading',_S3='arrived',_S4='acrobat',_S5='auntie';
const _P0='#FACC15',_P1='#22C55E',_P2='#38BDF8',_P3='#A855F7',_P4='#F59E0B',_P5='#F97316';
const { max: _mx, min: _mn, abs: _ab, sin: _sn, cos: _cs, PI: _PI, round: _rd, floor: _fl, hypot: _hy, sqrt: _sq } = Math;

export { LEVELS, PASSENGER_META, buildDailyLevel, buildEndlessLevel };
export const DT = 1 / 120;
export const PLATFORM_FLOOR = 22;

export function legLength(spec) {
  return spec.id === 'tall' ? 20 : spec.id === 'fat' ? 11 : Math.max(10, spec.r0 * 0.78);
}

export const LAYER_POINTS = Object.freeze([1, 5, 10, 15, 20]);
export const MAIL_SCORE = 10;

export function layerPoints(layer) {
  return LAYER_POINTS[Math.min(layer, LAYER_POINTS.length) - 1];
}

export const TRAIN = {
  halfW: 265,
  roofY: -158,
  floorY: -26,
  noseW: 48,
  noseY: -78,
  tailW: 40,
  tailY: -96,
};

export const BODY_TYPES = [
  {
    id: 'thin',
    name: PASSENGER_META.thin.name,
    feature: PASSENGER_META.thin.feature,
    r0: 10.5, r1: 9.5, bone: 18,
    mass: 0.62,
    roofFric: 0.40,
    gripStrength: 0.80,
    gripRange: 44,
    maxGrips: 2,
    crouchShrink: 0.50,
    anchorBothEnds: false,
    sideCling: false,
    basketCatch: false,
    shoulderBoost: 1.0,
    scoreWeight: 1,
    shirt: _P2, pants: '#1E293B', skin: '#F9CFA8', hat: '#0284C7', accent: _P0,
  },
  {
    id: 'fat',
    name: PASSENGER_META.fat.name,
    feature: PASSENGER_META.fat.role,
    r0: 21, r1: 20, bone: 20,
    mass: 3.5,
    roofFric: 0.94,
    gripStrength: 2.65,
    gripRange: 52,
    maxGrips: 2,
    crouchShrink: 0.46,
    anchorBothEnds: false,
    sideCling: false,
    basketCatch: false,
    shoulderBoost: 1.48,
    scoreWeight: 1,
    shirt: '#FFF7ED', vest: _P5, pants: '#1E293B', skin: '#F6C291', hat: '#EA580C', shoe: '#334155',
  },
  {
    id: 'acrobat',
    name: PASSENGER_META.acrobat.name,
    feature: PASSENGER_META.acrobat.role,
    r0: 10, r1: 9.5, bone: 21,
    mass: 0.58,
    roofFric: 0.50,
    gripStrength: 1.45,
    gripRange: 58,
    maxGrips: 3,
    crouchShrink: 0.50,
    anchorBothEnds: true,
    sideCling: true,
    basketCatch: false,
    shoulderBoost: 1.0,
    scoreWeight: 1,
    shirt: _P1, pants: '#1E293B', skin: '#F9CFA8', hat: '#EF4444', accent: '#DCFCE7',
  },
  {
    id: 'tall',
    name: PASSENGER_META.tall.name,
    feature: PASSENGER_META.tall.role,
    r0: 11.5, r1: 10.5, bone: 50,
    mass: 1.22,
    roofFric: 0.64,
    gripStrength: 1.52,
    gripRange: 84,
    maxGrips: 3,
    crouchShrink: 0.65,
    anchorBothEnds: false,
    sideCling: false,
    basketCatch: false,
    shoulderBoost: 1.18,
    scoreWeight: 1,
    shirt: _P3, pants: '#3B0764', skin: '#F6C79F', hat: _P0, accent: '#E9D5FF',
  },
  {
    id: 'auntie',
    name: PASSENGER_META.auntie.name,
    feature: PASSENGER_META.auntie.feature,
    r0: 16, r1: 14.5, bone: 26,
    mass: 2.30,
    roofFric: 0.80,
    gripStrength: 1.76,
    gripRange: 50,
    maxGrips: 2,
    crouchShrink: 0.48,
    anchorBothEnds: false,
    sideCling: false,
    basketCatch: true, // 方案 A：双侧巨型菜篮兜底安全网
    shoulderBoost: 1.16,
    scoreWeight: 1,
    shirt: '#E89B3C', pants: '#5C3D2E', skin: '#F7C79E', hat: '#E86F7D', accent: '#FFF5EB',
  },
  {
    id: 'vip',
    name: PASSENGER_META.vip.name,
    feature: PASSENGER_META.vip.feature,
    r0: 13.5, r1: 12.5, bone: 24,
    mass: 1.12,
    roofFric: 0.34,
    gripStrength: 0.86,
    gripRange: 44,
    maxGrips: 2,
    crouchShrink: 0.50,
    anchorBothEnds: false,
    sideCling: false,
    basketCatch: false,
    shoulderBoost: 1.0,
    scoreWeight: 3, // 1 人顶 3 分！
    shirt: '#2A3142', pants: '#1F2533', skin: '#FCD9B6', hat: '#1E2433', accent: '#EAB308',
  },
];

export const TYPE_MAP = Object.fromEntries(BODY_TYPES.map((t) => [t.id, t]));
export const DOOR_BAR_XS = [-124, 124];

function buildTrainAnchors() {
  const anchors = [];
  const span = _mx(120, TRAIN.halfW - 17);
  const step = 36;
  for (let x = -span; x <= span; x += step) {
    anchors.push({ id: `roof_${_rd(x)}`, x: _rd(x), y: TRAIN.roofY - 3, kind: 'roof' });
  }
  for (const dx of DOOR_BAR_XS) {
    anchors.push({ id: `door_${dx}_hi`, x: dx, y: -112, kind: 'door' });
    anchors.push({ id: `door_${dx}_lo`, x: dx, y: -64, kind: 'door' });
  }
  anchors.push({ id: 'nose_top', x: TRAIN.halfW + 4, y: TRAIN.roofY + 26, kind: 'side' });
  anchors.push({ id: 'nose_mid', x: TRAIN.halfW + 6, y: -102, kind: 'side' });
  anchors.push({ id: 'nose_bar', x: TRAIN.halfW + _rd(TRAIN.noseW * 0.62), y: TRAIN.noseY - 2, kind: 'nose' });
  anchors.push({ id: 'nose_bumper', x: TRAIN.halfW + TRAIN.noseW - 4, y: -48, kind: 'nose' });
  anchors.push({ id: 'tail_top', x: -TRAIN.halfW - 4, y: TRAIN.roofY + 22, kind: 'side' });
  anchors.push({ id: 'tail_mid', x: -TRAIN.halfW - 6, y: -112, kind: 'side' });
  anchors.push({ id: 'tail_bar', x: -TRAIN.halfW - _rd(TRAIN.tailW * 0.6), y: TRAIN.tailY - 2, kind: 'tail' });
  anchors.push({ id: 'tail_low', x: -TRAIN.halfW - _rd(TRAIN.tailW * 0.65), y: -56, kind: 'tail' });
  anchors.push({ id: 'under_L', x: -48, y: TRAIN.floorY + 2, kind: 'under' });
  anchors.push({ id: 'under_R', x: 48, y: TRAIN.floorY + 2, kind: 'under' });
  return anchors;
}

export const TRAIN_ANCHORS = buildTrainAnchors();
const ANCHOR_MAP = Object.fromEntries(TRAIN_ANCHORS.map((a) => [a.id, a]));

export function applyTrainTier(tierIdx = 0, stretchLv = 0) {
  const t = TRAIN_TIERS[_mx(0, _mn(TRAIN_TIERS.length - 1, _fl(Number(tierIdx) || 0)))] || TRAIN_TIERS[0];
  const sLv = _mx(0, _mn(2, _fl(Number(stretchLv) || 0)));
  const effHalfW = t.halfW + sLv * (t.stretchHalfW || 18);
  TRAIN.halfW = effHalfW;
  TRAIN.noseW = t.noseW;
  TRAIN.tailW = t.tailW;
  DOOR_BAR_XS[0] = -_rd(effHalfW * 0.47);
  DOOR_BAR_XS[1] = _rd(effHalfW * 0.47);
  const next = buildTrainAnchors();
  TRAIN_ANCHORS.length = 0;
  for (const k of Object.keys(ANCHOR_MAP)) delete ANCHOR_MAP[k];
  for (const a of next) {
    TRAIN_ANCHORS.push(a);
    ANCHOR_MAP[a.id] = a;
  }
  return { ...t, stretchLv: sLv, effectiveHalfW: effHalfW };
}
const EMPTY_EVENTS = Object.freeze([]);

function onTrain(p) {
  return !p.fallen && !p.bridgeRun && !p.returning;
}

function nearestCrew(crew, x, y, radius) {
  let best = null;
  for (let i = crew.length - 1; i >= 0; i--) {
    const p = crew[i];
    if (!onTrain(p) || p.flying || p.grabbed) continue;
    const dx = p.p1.x - p.p0.x, dy = p.p1.y - p.p0.y;
    const t = Math.max(0, Math.min(1, ((x - p.p0.x) * dx + (y - p.p0.y) * dy) / (dx * dx + dy * dy || 1)));
    const distance = Math.hypot(x - p.p0.x - dx * t, y - p.p0.y - dy * t);
    if (distance < radius) { best = p; radius = distance; }
  }
  return best;
}

function removeGrip(grips, index) {
  for (let i = index + 1; i < grips.length; i++) grips[i - 1] = grips[i];
  grips.length--;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let nextPersonId = 1;

function resolvePartPair(A, aPart, B, bPart, isLast) {
  const aPt = aPart === 0 ? A.p0 : A.p1;
  const bPt = bPart === 0 ? B.p0 : B.p1;
  const aR = aPart === 0 ? A.spec.r0 : A.spec.r1;
  const bR = bPart === 0 ? B.spec.r0 : B.spec.r1;
  const wA = 1 / A.spec.mass, wB = 1 / B.spec.mass, wSum = wA + wB;
  const dx = bPt.x - aPt.x;
  const dy = bPt.y - aPt.y;
  const minD = aR + bR - 1.5;
  const d2 = dx * dx + dy * dy;
  if (d2 >= minD * minD || d2 < 1e-6) return;
  if (A.returning && onTrain(B) && dy > 0) A.returnContact = true;
  if (B.returning && onTrain(A) && dy < 0) B.returnContact = true;
  const d = _sq(d2);
  const push = (minD - d) / d;
  const px = dx * push;
  const py = dy * push;
  const fa = wA / wSum;
  const fb = wB / wSum;
  aPt.x -= px * fa;
  aPt.y -= py * fa;
  bPt.x += px * fb;
  bPt.y += py * fb;
  if (isLast) {
    const rvx = (bPt.x - bPt.ox) - (aPt.x - aPt.ox);
    aPt.ox -= rvx * 0.25 * fa;
    bPt.ox += rvx * 0.25 * fb;
    if (dy < -minD * 0.45 && A.spec.mass > B.spec.mass * 1.6) {
      if (B.strainMax < 0.95) B.strainMax = 0.95;
    } else if (dy > minD * 0.45 && B.spec.mass > A.spec.mass * 1.6) {
      if (A.strainMax < 0.95) A.strainMax = 0.95;
    }
  }
}

function projectTrainSurface(point, spec, part, out) {
  const x = point.x, y = point.y, r = part === 0 ? spec.r0 : spec.r1;
  const L = -TRAIN.halfW;
  const R = TRAIN.halfW;
  const T = TRAIN.roofY;
  const B = TRAIN.floorY;
  let outX = x;
  let outY = y;
  let nx = 0;
  let ny = 0;

  if (x > L - r && x < R + r && y > T - r && y < B + r) {
    const penTop = y - (T - r);
    const penLeft = x - (L - r);
    const penRight = (R + r) - x;
    if (penTop <= penLeft && penTop <= penRight) {
      outY = T - r;
      ny = -1;
    } else if (penLeft <= penRight) {
      outX = L - r;
      nx = -1;
    } else {
      outX = R + r;
      nx = 1;
    }
  }

  const nL = TRAIN.halfW - 2;
  const nR = TRAIN.halfW + TRAIN.noseW;
  if (outX > nL - r && outX < nR + r && outY > TRAIN.noseY - r && outY < B + r) {
    const penTop = outY - (TRAIN.noseY - r);
    const penRight = (nR + r) - outX;
    if (penTop <= penRight) { outY = TRAIN.noseY - r; ny = -1; }
    else { outX = nR + r; nx = 1; }
  }

  const tL = -TRAIN.halfW - TRAIN.tailW;
  const tR = -TRAIN.halfW + 2;
  if (outX > tL - r && outX < tR + r && outY > TRAIN.tailY - r && outY < B + r) {
    const penTop = outY - (TRAIN.tailY - r);
    const penLeft = outX - (tL - r);
    if (penTop <= penLeft) { outY = TRAIN.tailY - r; ny = -1; }
    else { outX = tL - r; nx = -1; }
  }

  out.x = outX; out.y = outY; out.normalX = nx; out.normalY = ny;
  return out;
}

export class World {
  constructor(levelOrId = 's1', seed = 20261123, options = {}) {
    this.level = typeof levelOrId === 'string'
      ? (LEVELS.find((l) => l.id === levelOrId) || LEVELS[0])
      : (levelOrId || LEVELS[0]);
    this.seed = seed;
    this.randomWave = Boolean(options.randomWave);
    this.upgrades = {
      fricBonus: options.upgrades?.fricBonus || 0,
      bumpReduce: options.upgrades?.bumpReduce || (options.upgrades?.bumpMult ? 1 - options.upgrades.bumpMult : 0),
      staminaBoost: options.upgrades?.staminaBoost || (options.upgrades?.staminaMult ? options.upgrades.staminaMult - 1 : 0),
      budgetBonus: options.upgrades?.budgetBonus ?? options.upgrades?.coinBonus ?? options.upgrades?.weightBonus ?? 0,
      coinBonus: options.upgrades?.budgetBonus ?? options.upgrades?.coinBonus ?? options.upgrades?.weightBonus ?? 0,
      seatBonus: 0,
      weightBonus: options.upgrades?.budgetBonus ?? options.upgrades?.coinBonus ?? options.upgrades?.weightBonus ?? 0,
      trainTier: options.upgrades?.trainTier || 0,
      trainStretch: options.upgrades?.trainStretch || 0,
      gripLv: options.upgrades?.levels?.gripPaint || options.upgrades?.gripLv || 0,
      springLv: options.upgrades?.levels?.springs || options.upgrades?.springLv || 0,
      staminaLv: options.upgrades?.levels?.staminaCup || options.upgrades?.staminaLv || 0,
    };
    this.trainTierObj = applyTrainTier(this.upgrades.trainTier, this.upgrades.trainStretch);
    this.charUpgrades = {
      thin: 0, fat: 0, acrobat: 0, tall: 0, auntie: 0, vip: 0,
      ...(options.charUpgrades || {}),
    };
    this.draftMode = Boolean(options.draftMode);
    this._initDeck = Array.isArray(options.deck) && options.deck.length ? [...options.deck] : null;
    this.squadCardLevels = { ...(options.squadCardLevels || {}) };
    this.endlessDeck = this.level.isEndless
      ? [...(this._initDeck && this._initDeck.length ? this._initDeck : STARTER_DECK_IDS)]
      : null;
    this._squadFilter = 'thin';
    this._manualFilter = false;
    this.perks = new Set(options.perks || []);
    this.perkLevels = {};
    for (const pid of this.perks) this.perkLevels[pid] = 1;
    this.tempPerks = new Set(); // 单站临时词条（如无限体力饮、风平浪静）
    this.gear = {
      superGrip: Boolean(options.gear?.superGrip),
      airbagCharges: options.gear?.airbag ? 1 : 0,
    };

    // 复用容器以消除每帧 GC
    this._byId = new Map();
    this._active = new Array(128);
    this._aunties = new Array(32);
    this._activeCount = 0;
    this._auntieCount = 0;
    this._stepStats = { totalMass: 0.1, comX: 0.1, norm: 0.1, maxHeight: 0.1 };
    this._surfaceOut = { x: 0.1, y: 0.1, normalX: 0, normalY: 0 };
    this._projectionInput = { x: 0.1, y: 0.1 };
    this._projectionSpec = { r0: 0.1 };
    this._tunnelInfo = {};
    this._windInfo = {};
    this._stopInfo = {};
    this.reset();
  }

  _ep(e){this.events.push(e);}
  reset() {
    this._indexDirty = true;
    this.rng = mulberry32(this.seed);
    this.phase = 'loading';
    this.time = 0;
    this.loadLeft = this.level.loadTime;
    this.settleTime = 0;

    this.trainX = 0;
    this.speed = 0;
    this.accelX = 0;
    this.tilt = 0;
    this.tiltV = 0;
    this.bumpY = 0;
    this.bumpAccY = 0;
    this.railTick = 0;
    this.beatPhase = 0;
    this.bpm = 104;
    this.braking = false;
    this.brakeAlerted = false;

    // 阵风、坡道、飞坡跳台与中途急停运行时状态
    this.activeWind = null;
    this.windAlert = null;
    this.activeSlope = null;
    this.slopePitch = 0;
    this._triggeredRamps = new Set();
    this.midStopStates = (this.level.midStops || []).map((m) => ({
      ...m,
      state: 'idle', // 'idle' | 'braking' | 'holding' | 'done'
      holdLeft: m.holdSec || 0.7,
    }));
    this.midStopAlert = null;

    // Per-card stock limits + Card Album Lv.3 (+1 stock) & Lv.5 (+2 stock) bonus!
    this.pool = { thin: 0, fat: 0, acrobat: 0, tall: 0, auntie: 0, vip: 0 };
    for (const [k, v] of Object.entries(this.level.pool || {})) {
      const lvBonus = _fl(this.getCharLv(k) / 2);
      this.pool[k] = v > 0 ? v + lvBonus : 0;
    }
    this.initialPool = { ...this.pool };
    this.poolDepletedNotified = false;
    this.stationLine = [];
    this.bonusWeight = 0;
    this.synergyBudgetEarned = 0;
    this.comboCount = 0;
    this.peakCombo = 0;
    this.closeCallCount = 0;
    this._passedTunnels = new Set();
    this._struckTunnels = new Set();
    this.undoStack = [];
    this.reinforcedUsed = false;
    this.ticketReinforceUsed = false;
    this.departSnapshot = null;

    this._squadFilter = this.getInitialSquad();
    this._manualFilter = false;
    this._burstSize = 1;

    // Unified Single-Budget + PvZ 1:1 Custom Loadout state
    this.deckPool = this._resolveDeckPool();
    this.runCards = [];
    this.activeSlotIdx = 0;
    this.budgetLeft = this.maxBudget();
    this.adBankUsed = false;
    this.coinPopTimer = 0;
    this.shopLvUpTimer = 0;

    this.crouching = false;
    this.jumpCooldown = 0;
    this.jumpBufferTimer = 0;
    this.perfectJumpCount = 0;
    this.activeSynergies = [];
    this.synergySet = new Set();
    this._emittedSynergies = new Set();
    this._synTimer = 0;
    this.jumpBoostTimer = 0;
    this.jumpAnimTimer = 0;
    this.runTime = 0;
    this.crouchBlend = 0;
    this.stamina = 1.0;
    this._staminaWasExhausted = false;
    this._basketFullCooldown = 0;
    this.leanInput = 0;

    this.people = [];
    this.spawnedTotal = 0;
    this.lastLaunchTime = 0;
    this.fallenTotal = 0;
    this.basketCatchCount = 0;
    this.tallRescueCount = 0;
    this.bridgeRunCount = 0;
    this.doorRescueCount = 0;
    this.legoSnapCount = 0;
    this.rampSuperJumpCount = 0;
    this.terminalBrakeActive = false;
    this.departCount = 0;
    this.peakHeight = 0;
    this.sawWindZone = false;
    this.wasInWind = false;
    this._bonkBurstCount = 0;
    this._bonkBurstTimer = 0;
    this.tunnelBonkTotal = 0;
    this._fallBurstCount = 0;
    this._fallBurstTimer = 0;
    this.peakOnBoard = 0;
    this.peakScore = 0;
    this.finalCount = 0;
    this.finalScore = 0;
    this.mechanicBonusScore = 0;
    this.mechanicBreakdown = [];
    this.fareReceipt = null;
    this.midwayFareBanked = 0;
    this.activeWaystation = null;
    this.contractId = 'standard';
    this.flawless = false; this.feverTimer = 0; this.feverCount = 0; this.feverBonusFare = 0; this.hairlineCount = 0; this.hairlineFare = 0; this.clutchSaveCount = 0; this.clutchSaveFare = 0; this.strikeCount = 0;
    this.duckCharge = 0;
    this.coilWindow = 0;
    this.coilJumpCount = 0;
    this._wasCrouching = false;
    this.steamBraceTimer = 0;
    this.autoDoorUsed = false;
    this.balancedStart = false;
    this.bellyBounceCount = 0;
    this.wokFlipCount = 0;
    this.wokFlipFare = 0;
    this.kingShowerFare = 0;
    this.hitchhikers = this._buildHitchhikers(this.level);
    this.hitchhikersPicked = 0;
    this.hitchhikerFare = 0;
    this.hitchhikerScore = 0;
    this.grabbedPerson = null;
    this.grabOrigin = null;
    this.clutchSaveCount = 0;
    this.clutchSaveFare = 0;
    this.feverTimer = 0;
    this.feverCount = 0;
    this.feverBonusFare = 0;
    this.hairlineCount = 0;
    this.hairlineFare = 0;
    this.honkCount = 0;
    this.hasDraggedCrew = false;
    this.hasUsedCoilJump = false;
    this.passingTrains = this._buildPassingTrains(this.level);
    this.passingAlert = null;
    this.passingActive = null;
    this.resetMail();
    this.skyRings = this._buildSkyRings(this.level);
    this.skyRingsCollected = 0;
    this.skyRingFare = 0;
    this.bridgeBank = null;
    this.bounty = getStageBounty(this.level);
    this.bountyCompleted = false;
    this._bountyNotified = false;
    this.lastFailureReason = '';
    this.events = [];
    this.tunnelAlert = null;
    this.buildRunCards();
  }

  hasVipZone() {
    const lv = this.level || {};
    return Boolean(lv.isDaily || lv.isEndless || (lv.index || 1) >= 4);
  }

  hasContracts() {
    const lv = this.level || {};
    return Boolean(lv.isDaily || lv.isEndless || (lv.index || 1) >= 5);
  }

  hasBounty() {
    const lv = this.level || {};
    return Boolean(lv.isDaily || lv.isEndless || (lv.index || 1) >= 6);
  }

  hasCliffhanger() {
    return this.people.some((p) => !p.fallen && p.cliffhanger);
  }

  pickCrewAt(x, y, platformX = x, platformY = y) {
    if (!this.isBoardingPhase()) return null;
    return nearestCrew(this.stationLine, platformX, platformY, 35) || nearestCrew(this.people, x, y, 30);
  }

  detachCrew(p, detached = null) {
    p.grips.length = 0;
    for (const o of this.people) {
      if (o === p) continue;
      for (let gi = o.grips.length - 1; gi >= 0; gi--) {
        if (o.grips[gi].targetId !== p.id) continue;
        if (detached) detached.push([o, o.grips[gi]]);
        removeGrip(o.grips, gi);
      }
    }
  }

  parkCrew(p, platformX) {
    if (!p.waiting) {
      const index = this.people.indexOf(p);
      if (index < 0) return;
      this.detachCrew(p);
      this.people.splice(index, 1);
      this._indexDirty = true;
      this.stationLine.push(p);
    }
    p.waiting = true;
    p.flying = false;
    p.onSideWall = p.onUnderCarriage = p.returning = false;
    p.cliffhanger = p.bridgeRun = p.shoulder = null;
    p.snapTimer = p.strainMax = p.airTime = 0;
    p.screamed = false;
    p.mood = 'happy';
    const limit = Math.max(225, TRAIN.halfW + 12);
    const x = Math.max(-limit, Math.min(limit, platformX));
    const y = PLATFORM_FLOOR - p.spec.r0 * 0.30 - legLength(p.spec) - 3;
    p.p0.x = p.p0.ox = p.p1.x = p.p1.ox = x;
    p.p0.y = p.p0.oy = y;
    p.p1.y = p.p1.oy = y - p.spec.bone;
    this.evaluateSynergies({ emit: false });
  }

  startGrabCrew(p) {
    if (!p || this.grabbedPerson || !this.isBoardingPhase() || p.fallen || p.flying ||
      !(p.waiting ? this.stationLine : this.people).includes(p)) return false;
    this.hasDraggedCrew = true;
    this.grabbedPerson = p;
    this.grabOrigin = { p0: { ...p.p0 }, p1: { ...p.p1 }, mood: p.mood, grips: p.grips.slice(), detached: [] };
    this.detachCrew(p, this.grabOrigin.detached);
    p.grabbed = true;
    p.dragZone = p.waiting ? 'platform' : 'train';
    p.mood = 'panic';
    this._ep({ type: 'crewGrab', x: p.p1.x, y: p.p1.y, typeId: p.typeId });
    return true;
  }

  cancelGrabCrew() {
    const p = this.grabbedPerson, origin = this.grabOrigin;
    if (!p || !origin) return;
    Object.assign(p.p0, origin.p0);
    Object.assign(p.p1, origin.p1);
    p.grips = origin.grips.filter(g => !g.targetId || this.syncPeopleIndex().has(g.targetId));
    for (const [rider, grip] of origin.detached) {
      if (this.people.includes(rider) && !rider.fallen) rider.grips.push(grip);
    }
    p.mood = origin.mood;
    p.grabbed = false;
    this.grabbedPerson = this.grabOrigin = null;
  }

  crewDropZone(x, y, platformY) {
    if (platformY >= 0 || y > TRAIN.floorY + 20 || (_ab(x) > TRAIN.halfW && platformY >= -45)) return 'platform';
    return _ab(x) > TRAIN.halfW + 46 ? 'refund' : 'train';
  }

  moveGrabCrew(x, y, platformY = y) {
    const p = this.grabbedPerson;
    if (!p) return;
    const sway = _sn((this.time || 0) * 24) * 5;
    p.p1.x = p.p1.ox = x; p.p1.y = p.p1.oy = y;
    p.p0.x = p.p0.ox = x + sway; p.p0.y = p.p0.oy = y + p.spec.bone;
    p.dragZone = this.crewDropZone(x, y, platformY);
    p.mood = 'panic';
  }

  refundCrew(p) {
    if (p.isHitchhiker) return 0;
    const refund = p.boardingCost ?? SQUAD_CARDS[p.cardId]?.cost ?? this.unitCost(p.typeId);
    this.budgetLeft += refund;
    if (p.boardingStock !== false) {
      const slot = this.runCards.find(s => p.cardId ? s.cardId === p.cardId : s.typeId === p.typeId);
      if (!slot || slot.stock < slot.maxStock) {
        if (slot) slot.stock++;
        this.pool[p.typeId] = (this.pool[p.typeId] || 0) + 1;
      }
      this.poolDepletedNotified = false;
    }
    return refund;
  }

  releaseGrabCrew(x, y, platformX = x, platformY = y) {
    const p = this.grabbedPerson;
    if (!p) return null;
    this.grabbedPerson = this.grabOrigin = null;
    p.grabbed = false;
    const zone = this.crewDropZone(x, y, platformY);
    if (zone === 'platform') {
      this.parkCrew(p, platformX);
      return { parked: true };
    }
    if (zone === 'refund') {
      const list = p.waiting ? this.stationLine : this.people;
      list.splice(list.indexOf(p), 1);
      this._indexDirty = true;
      const refund = this.refundCrew(p);
      // Later undo snapshots were taken while this seat was still paid for.
      const slot = this.runCards.findIndex(s => s.cardId === p.cardId);
      const placed = this.undoStack.findIndex(b => b.ids.includes(p.id));
      for (const batch of this.undoStack.slice(placed + 1)) {
        if (!batch.preState) continue;
        batch.preState.budgetLeft += refund;
        if (!p.isHitchhiker && p.boardingStock !== false && slot >= 0 && batch.preState.slotStocks[slot] < this.runCards[slot].maxStock) {
          batch.preState.slotStocks[slot]++;
        }
      }
      if (placed >= 0) {
        const batch = this.undoStack[placed];
        batch.ids = batch.ids.filter(id => id !== p.id);
        if (!batch.ids.length) this.undoStack.splice(placed, 1);
      }
      this.evaluateSynergies({ emit: false });
      this._ep({ type: 'crewDismiss', x, y, refund, typeId: p.typeId });
      return { dismissed: true, refund };
    }
    if (p.waiting) {
      this.stationLine.splice(this.stationLine.indexOf(p), 1);
      p.waiting = false;
      this.people.push(p);
      this._indexDirty = true;
    }
    const sn = this.snapToLegoSlot(x, y + p.spec.bone * 0.5, p.typeId, p);
    p.boardingLayer = null;
    p.shoulder = sn?.support;
    const tx = sn ? sn.x : _mx(-TRAIN.halfW - 24, _mn(TRAIN.halfW + 24, x));
    const ty = sn ? sn.y : _mx(-420, _mn(TRAIN.roofY - 6, y + p.spec.bone * 0.5));
    p.flyToX = tx; p.flyToY = ty;
    this.finishFly(p);
    this._ep({ type: 'crewDrop', x: tx, y: ty, typeId: p.typeId });
    return { dismissed: false, x: tx, y: ty };
  }

  getBalanceState() {
    const count = this.onBoardCount();
    const st = this.massStats(this._stepStats);
    const norm = count > 0 ? _mx(-1, _mn(1, st.norm || 0)) : 0;
    const status = count < 2 ? 'idle' : (_ab(norm) <= 0.24 ? 'balanced' : (norm < 0 ? 'tail' : 'nose'));
    return { norm, status, count };
  }

  _buildHitchhikers(lv) {
    const idx = (lv && lv.index) || 1;
    if (!lv?.isDaily && !lv?.isEndless && idx < 2) return [];
    const dist = lv.distance || 4800;
    const lowTuns = (lv.tunnels || []).filter((t) => !t.walkableDeck);
    const nearLow = (x) => lowTuns.some((t) => x >= t.x - 220 && x <= t.x + t.len + 220);
    const list = [];
    const sky = (lv.tunnels || []).find((t) => t.walkableDeck);
    if (sky && (lv?.isDaily || lv?.isEndless || idx >= 3)) {
      list.push({ id: 1, x: _rd(sky.x + sky.len * 0.5), y: sky.clearY - 82, picked: false, popT: 0, roadside: false });
    }
    // Roadside platform-height hitchhiker(s): exclusive high-value scoop (+6 pts) for door-hanging Geckos!
    for (const frac of [0.36, 0.72]) {
      if (list.length >= 2) break;
      const hx = _rd(dist * frac);
      if (!nearLow(hx) && !list.some((h) => _ab(h.x - hx) < 700)) {
        list.push({ id: list.length + 1, x: hx, y: TRAIN.roofY + 26, picked: false, popT: 0, roadside: true });
      }
    }
    return list;
  }

  _buildPassingTrains(lv) {
    const idx = (lv && lv.index) || 1;
    if (!lv?.isDaily && !(lv?.isEndless && (lv.wave || 1) >= 2) && idx < 7) return [];
    const dist = lv.distance || 6400;
    const tuns = lv.tunnels || [];
    const mids = lv.midStops || [];
    const bad = (x) => tuns.some((t) => _ab(x - (t.x + t.len * 0.5)) < 500) || mids.some((m) => _ab(x - m.x) < 550);
    for (const frac of [0.52, 0.34, 0.68]) {
      const px = _rd(dist * frac);
      if (!bad(px)) return [{ x: px, warned: false, state: 'idle', t: 0 }];
    }
    return [{ x: _rd(dist * 0.52), warned: false, state: 'idle', t: 0 }];
  }

  _triggerKingShower() {
    let kCount = 0; let kx = 0; let ky = TRAIN.roofY - 40;
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (onTrain(p) && p.typeId === _T3) { kCount++; kx = p.p1.x; ky = p.p1.y - 20; }
    }
    if (kCount > 0) {
      const gain = kCount * 2;
      this.kingShowerFare = (this.kingShowerFare || 0) + gain;
      this._ep({ type: 'kingShower', x: kx, y: ky, gain, count: kCount });
    }
  }

  stepHitchhikers(dt) {
    const list = this.hitchhikers;
    if (!list || !list.length) return;
    for (let i = 0; i < list.length; i++) {
      const h = list[i];
      if (h.popT > 0) h.popT = _mx(0, h.popT - dt);
      if (h.picked || this.phase !== _S0) continue;
      const hx = h.x - this.trainX;
      if (_ab(hx) > TRAIN.halfW + 160) continue;
      const hasDoorGecko = _ab(hx) <= TRAIN.halfW + 72 && this.people.some((p) => onTrain(p) && p.onSideWall && p.typeId === _S4);
      const nearCrew = !h.roadside && this.people.some((p) => !p.fallen && !p.flying && (p.bridgeRun ? _hy(p.bridgeRun.x - h.x, p.bridgeRun.y - h.y) <= 72 : _hy(p.p1.x - hx, p.p1.y - h.y) <= 62));
      const canPick = h.roadside
        ? hasDoorGecko
        : ((_ab(hx) <= TRAIN.halfW + 34 && (this.jumpAnimTimer || 0) > 0) || hasDoorGecko || nearCrew);
      if (canPick) {
        h.picked = true;
        h.popT = 0.5;
        this.hitchhikersPicked = (this.hitchhikersPicked || 0) + 1;
        this.hitchhikerFare = (this.hitchhikerFare || 0) + 8;
        this.hitchhikerScore = (this.hitchhikerScore || 0) + 6;
        this.bumpCombo(1);
        // Board a real free Sprinter onto the train roof!
        const spec = TYPE_MAP.thin;
        const bx = _mx(-TRAIN.halfW + 34, _mn(TRAIN.halfW - 34, hx * 0.5));
        const by = TRAIN.roofY - spec.r0 - 6;
        const hp = {
          id: nextPersonId++, typeId: 'thin', cardMod: null, cardId: 'sprinter_trio', cardLv: 1, hyperShop: false,
          spec, flying: false, flyT: 0, flyDur: 0.14, flyFromX: bx, flyFromY: by, flyToX: bx, flyToY: by,
          p0: { x: bx, y: by, ox: bx, oy: by + 1.5 }, p1: { x: bx, y: by - spec.bone, ox: bx, oy: by - spec.bone + 1.5 },
          grips: [], onSideWall: false, onUnderCarriage: false, airTime: 0, basketCount: 0, fallen: false,
          bridgeRun: null, returning: false, returnContact: false, screamed: false, perfect: true, strainMax: 0,
          mood: 'cheer', tiltHint: 0, stackTier: 1, inVipZone: false, isHitchhiker: true, snapTimer: 0.45,
          boardingLayer: 1,
        };
        this.attachInitialGrips(hp);
        this.people.push(hp);
        this._indexDirty = true;
        this._ep({ type: 'hitchhiker', x: hx, y: h.y - 20, gain: 8, scoreGain: 6, byGecko: hasDoorGecko });
      }
    }
  }

  stepPassingTrains(dt) {
    const pts = this.passingTrains;
    this.passingAlert = null;
    this.passingActive = null;
    if (!pts || !pts.length || this.phase !== _S0) return;
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      if (pt.state === 'done') continue;
      const dist = pt.x - this.trainX;
      if (pt.state === 'idle') {
        if (dist <= 620 && dist > 0) {
          this.passingAlert = { dist, active: false };
          if (!pt.warned) {
            pt.warned = true;
            this._ep({ type: 'passingWarn', dist });
          }
        }
        if (dist <= 0) {
          pt.state = 'active';
          pt.t = 0;
        }
      } else if (pt.state === 'active') {
        pt.t += dt;
        const dur = 0.68;
        const prog = _mn(1, pt.t / dur);
        this.passingActive = { prog, force: 225 };
        this.passingAlert = { dist: 0, active: true };
        if (pt.t >= dur) {
          pt.state = 'done';
          const hasSumo = this.people.some((p) => onTrain(p) && p.typeId === _T1);
          if ((this.crouching || this.crouchBlend > 0.35 || hasSumo) && this.onBoardCount() >= 2) {
            this.closeCallCount++;
            this.bumpCombo(1);
            this._triggerKingShower();
            this._ep({ type: 'passingClear', bonus: 2, combo: this.comboCount, x: 0, y: TRAIN.roofY - 76 });
          }
        }
      }
    }
  }

  getComboMult(c = this.comboCount) {
    if (c >= 5) return 1.6;
    if (c >= 4) return 1.4;
    if (c >= 3) return 1.3;
    if (c >= 2) return 1.2;
    if (c >= 1) return 1.1;
    return 1.0;
  }

  honkHorn() {
    if (!this.isBoardingPhase()) return false;
    this.honkCount++;
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (!p.fallen && !p.flying && !p.onSideWall) { p.p0.oy += 5.5; p.p1.oy += 5.5; p.mood = 'panic'; }
    }
    this._ep({ type: 'honk', x: TRAIN.halfW, y: TRAIN.roofY - 36 });
    return true;
  }

  bumpCombo(delta = 1) {
    this.comboCount = (this.comboCount || 0) + delta;
    if (this.comboCount > (this.peakCombo || 0)) this.peakCombo = this.comboCount;
    if (this.phase === _S0 && this.comboCount >= 3 && this.comboCount % 3 === 0 && this.feverTimer <= 0) {
      this.feverTimer = 4.0;
      this.feverCount++;
      const maxD = ((this.level && this.level.distance) || 2400) - 220;
      for (let k = 0; k < 4; k++) {
        const rx = this.trainX + 260 + k * 150;
        if (rx < maxD) this.skyRings.push({ id: this.skyRings.length + 1, x: rx, y: TRAIN.roofY - 92 - (k % 2) * 26, r: 22, value: 1, coinType: 'regular', kind: 'gold', collected: false });
      }
      this._ep({ type: 'feverStart', count: this.feverCount, combo: this.comboCount });
    }
    this._checkLiveBounty();
    return this.comboCount;
  }

  getVipZone() {
    const idx = (this.level && this.level.index) || 1;
    const side = idx % 2 === 1 ? 'front' : 'rear';
    const hw = TRAIN.halfW || 160;
    const w = _mn(74, _mx(58, _rd(hw * 0.36)));
    return side === 'front'
      ? { side, minX: hw - 14 - w, maxX: hw - 14 }
      : { side, minX: -hw + 14, maxX: -hw + 14 + w };
  }

  isInVipZone(x, y) {
    const z = this.getVipZone();
    return y <= TRAIN.roofY + 8 && x >= z.minX && x <= z.maxX;
  }

  isPassengerInVipZone(p) {
    if (!this.hasVipZone() || !p || p.onSideWall || p.onUnderCarriage) return false;
    if (this.phase === _S0 || this.phase === _S3) return Boolean(p.inVipZone);
    return this.isInVipZone(p.p0.x, _mx(p.p0.y, p.p1.y));
  }

  resetMail() {
    this.mail = this.level.mailX ? {
      state: 'waiting', carrier: null, gates: this.level.tunnels.filter(t => !t.walkableDeck && t.x > this.level.mailX),
      passed: 0, duckedAtPickup: false,
    } : null;
  }

  // The lowest roof row cannot reach the bag. A second rider must actually be underneath the reaching hand.
  canReachMail(p) {
    if (!onTrain(p) || p.flying || p.onSideWall || p.onUnderCarriage || p.p1.y > TRAIN.roofY - 35 || p.p0.y < TRAIN.roofY - 84) return false;
    return this.people.some(base => base !== p && onTrain(base) && !base.flying && !base.onSideWall && !base.onUnderCarriage &&
      _ab(base.p1.x - p.p0.x) < 43 && base.p1.y > p.p1.y + 9 && _ab(base.p1.y - p.p0.y) < 52);
  }

  stepMail() {
    const m = this.mail;
    if (!m || this.phase !== 'running') return;
    if (m.state === 'waiting') {
      const dx = this.level.mailX - this.trainX;
      if (dx > TRAIN.halfW + 50) return;
      for (const p of this.people) {
        if (p.fallen || p.flying || _ab(p.p1.x - dx) > 30) continue;
        const reaches = this.canReachMail(p);
        if (this.crouching || this.crouchBlend > 0.25) {
          if (reaches || p.grips.some(g => g.kind === 'shoulder')) m.duckedAtPickup = true;
          continue;
        }
        if (!reaches) continue;
        m.carrier = p.id;
        m.state = 'aboard';
        this._ep({ type: 'mailCatch', x: p.p1.x, y: p.p1.y });
        break;
      }
      if (m.state === 'waiting' && dx < -TRAIN.halfW - 50) {
        m.state = m.duckedAtPickup ? 'ducked' : 'missed';
        this._ep({ type: 'mailMiss', x: 0, y: TRAIN.roofY - 65 });
      }
    } else if (m.state === 'aboard') {
      const p = this.people.find(rider => rider.id === m.carrier);
      const gate = m.gates[m.passed];
      if (!p || p.fallen) m.state = 'lost';
      else if (gate && this.trainX + p.p1.x >= gate.x) {
        if (this.crouchBlend < 0.50) m.state = 'snagged';
        else if (this.trainX + p.p1.x >= gate.x + gate.len + p.spec.r1) {
          m.passed++;
          this._ep({ type: 'mailClear', x: p.p1.x, y: p.p1.y });
        }
      }
      if (m.state !== 'aboard') this._ep({ type: 'mailDrop', x: p?.p1.x || 0, y: p?.p1.y ?? TRAIN.roofY });
    }
  }

  _buildSkyRings(lv) {
    const dist = (lv && lv.distance) || 3400;
    const lowTuns = (lv?.tunnels || []).filter((t) => !t.walkableDeck);
    const nearLow = (x) => lowTuns.some((t) => x >= t.x - 190 && x <= t.x + t.len + 190);
    const maxCoinPts = sceneCoinBudget(lv?.targets?.[3]);
    // Reserve headroom for rare star (+3) & gem (+7) upgrades while keeping total placed coins <= 40% of SS target.
    const rareReserve = maxCoinPts >= 25 ? 10 : (maxCoinPts >= 18 ? 3 : 0);
    const maxCount = Math.max(15, maxCoinPts - rareReserve);
    const rings = [];
    let rid = 1;
    const addRing = (x, y, kind = 'sky', val = 1, minGap = 46) => {
      if (rings.length >= maxCount) return;
      if (x < 520 || x > dist - 500) return;
      if (rings.some((r) => _ab(r.x - x) < minGap && _ab(r.y - y) < 42)) return;
      rings.push({ id: rid++, x: _rd(x), y: _rd(y), r: 26, value: val, kind, collected: false, popT: 0 });
    };
    // 1) Primary coin staircase (1+2+3+4+5 = 15 coins) at heights real towers can touch.
    const stops = lv.midStops || [], obstacles = lv.tunnels || [], ramps = lv.ramps || [];
    const span = 264;
    const addStairs = (from, to) => {
      for (let x = Math.round(from); x + span <= to; x += 60) {
        if (obstacles.some(t => x < t.x + t.len + 120 && x + span > t.x - 120) ||
          stops.some(s => x < s.x + 120 && x + span > s.x - (s.len || 300)) ||
          ramps.some(r => x < r.x + 280 && x + span > r.x - 80)) continue;
        for (let tier = 1; tier <= 5; tier++) {
          for (let n = 0; n < tier; n++) {
            rings.push({ id: rid++, kind: 'stairs', tier, last: n === tier - 1,
              x: x + (tier - 1) * 38 + n * 28, y: TRAIN.roofY - (28 + (tier - 1) * 32),
              r: 10, value: 1, collected: false, popT: 0 });
          }
        }
        return;
      }
    };
    addStairs(lv.mailX ? lv.mailX + 115 : 650, dist * 0.49);
    // 2) Bonus High-Altitude Diamond Ring on jumpable levels (within scene coin budget)
    const hasJump = Boolean(lv?.showJump || (lv?.tunnels || []).some((t) => t.walkableDeck) || (lv?.ramps || []).length || lv?.isDaily || lv?.isEndless);
    if (hasJump) {
      const dx = _rd(dist * 0.48);
      if (!nearLow(dx)) addRing(dx, TRAIN.roofY - 144, 'diamond', 1, 24); else { for (const f of [0.34, 0.64, 0.28, 0.72]) { const dx2 = _rd(dist * f); if (!nearLow(dx2)) { addRing(dx2, TRAIN.roofY - 144, 'diamond', 1, 24); break; } } }
    }
    // 3) Walkable Skywalks: runner trail across the yellow deck (within scene coin budget)
    for (const t of (lv?.tunnels || [])) {
      if (t.walkableDeck) {
        for (const f of [0.22, 0.50, 0.78]) {
          addRing(t.x + t.len * f, t.clearY - 90, 'skywalk', 1, 44);
        }
      }
    }
    // 4) Ramps: parabolic jump arc following the launch trajectory (within scene coin budget)
    for (const rp of (lv?.ramps || [])) {
      const arc = [[85, -108], [155, -138], [225, -112]];
      for (const [dx, dy] of arc) addRing(rp.x + dx, TRAIN.roofY + dy, 'ramp', 1, 44);
    }
    if (lv.id === 's1') {
      addRing(1890, TRAIN.roofY - 66);
      addRing(1990, TRAIN.roofY - 66);
    }
    rings.sort((a, b) => a.x - b.x);
    assignRouteCoins(rings, lv.id, maxCoinPts);
    return rings;
  }

  carriedTowerCoins() {
    let total = 0;
    for (const ring of this.skyRings) if (ring.carrier) total += ring.value;
    return total;
  }

  bankedRouteCoins() {
    return this.skyRings.reduce((n, ring) => n + (ring.collected && !ring.carrier && !ring.lost ? 1 : 0), 0);
  }

  bankedTowerCoins(minTier = 1) {
    let total = 0;
    for (const ring of this.skyRings) {
      if (ring.tier >= minTier && ring.collected && !ring.carrier && !ring.lost) total += ring.value;
    }
    return total;
  }

  releaseBridgeBank() {
    if (!this.bridgeBank || this.phase !== 'running') return 0;
    this.bridgeBank = null;
    const count = this.settleTowerCoins();
    if (count) this._ep({ type: 'bridgeBank', count });
    return count;
  }

  settleTowerCoins(lostId = 0) {
    let total = 0;
    for (const ring of this.skyRings) {
      if (!ring.carrier || (lostId && ring.carrier !== lostId)) continue;
      const rider = this.syncPeopleIndex().get(ring.carrier);
      ring.carrier = 0;
      ring.lost = Boolean(lostId || !rider || rider.fallen || (this.phase === 'arrived' && !onTrain(rider)));

      if (lostId || !ring.lost) total += ring.value;
    }
    if (!lostId) this.skyRingFare += total;
    else if (total) {
      const p = this.syncPeopleIndex().get(lostId);
      this._ep({ type: 'coinSpill', count: total, x: p.p1.x, y: p.p1.y });
    }
    return total;
  }

  stepSkyRings(dt) {
    const rings = this.skyRings;
    if (!rings || !rings.length) return;
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      if (r.popT > 0) r.popT = _mx(0, r.popT - dt);
      if (r.collected || this.phase !== _S0) continue;
      const rx = r.x - this.trainX;
      if (_ab(rx) > TRAIN.halfW + 180) continue;
      for (let j = 0; j < this.people.length; j++) {
        const p = this.people[j];
        if (p.fallen || p.flying) continue;
        const rad = r.tier ? 17 : r.r + (p.spec.r1 || 10) + 18;
        const rad2 = rad * rad;
        let hit = false;
        if (p.bridgeRun) {
          const dx = p.bridgeRun.x - r.x;
          const dy0 = p.bridgeRun.y - r.y;
          const dy1 = (p.bridgeRun.y - p.spec.bone) - r.y;
          hit = (dx * dx + dy0 * dy0 <= rad2) || (dx * dx + dy1 * dy1 <= rad2);
        } else {
          hit = ((p.p1.x - rx) ** 2 + (p.p1.y - r.y) ** 2 <= rad2) || ((p.p0.x - rx) ** 2 + (p.p0.y - r.y) ** 2 <= rad2);
        }
        if (hit) {
          r.collected = true;
          r.popT = 0.45;
          this.skyRingsCollected = (this.skyRingsCollected || 0) + 1;
          if (!r.tier) this.bumpCombo(1);
          const gain = 1;
          const firstHeld = r.tier >= 3 && !this.carriedTowerCoins();
          if (r.tier >= 3) r.carrier = p.id;
          else this.skyRingFare += gain;
          this._ep({
            type: 'skyRing', x: rx, y: r.y, gain, tier: r.tier, last: r.last, firstHeld,
            combo: this.comboCount, coinType: r.coinType,
            count: this.skyRingsCollected, total: rings.length,
          });
          this._checkLiveBounty();
          break;
        }
      }
    }
  }

  getBountyStatus() {
    if (!this.hasBounty()) return null;
    const b = this.bounty;
    if (!b) return null;
    let cur = 0;
    if (b.id === 'stack_l2') {
      for (let i = 0; i < this.people.length; i++) {
        const p = this.people[i];
        if (onTrain(p) && this.getPassengerStackTier(p) >= 2) cur++;
      }
    } else if (b.id === 'close_calls') {
      cur = this.closeCallCount || 0;
    } else if (b.id === 'sky_rings') {
      cur = this.skyRingsCollected || 0;
    } else if (b.id === 'vip_crew') {
      for (let i = 0; i < this.people.length; i++) {
        const p = this.people[i];
        if (onTrain(p) && this.isPassengerInVipZone(p)) cur++;
      }
    } else if (b.id === 'combo_3') {
      cur = _mx(this.peakCombo || 0, this.comboCount || 0);
    }
    return { ...b, current: cur, done: cur >= b.target };
  }

  _checkLiveBounty() {
    if (this.phase !== _S0 || this._bountyNotified || !this.bounty) return;
    if (this.bounty.id === 'stack_l2' || this.bounty.id === 'vip_crew') return;
    const st = this.getBountyStatus();
    if (st && st.done) {
      this._bountyNotified = true;
      this._ep({ type: 'bountyReady', bounty: st });
    }
  }

  getContract() {
    return RUN_CONTRACTS.find((c) => c.id === this.contractId) || RUN_CONTRACTS[0];
  }

  setContract(id) {
    if (this.phase !== _S1 || !this.hasContracts()) return false;
    const avail = getAvailableContracts(this.level);
    const found = avail.find((c) => c.id === id);
    if (!found) return false;
    this.contractId = found.id;
    this.skyRings = this._buildSkyRings(this.level);
    this._ep({ type: 'contractChanged', contractId: found.id });
    return true;
  }

  cycleContract() {
    if (this.phase !== _S1 || !this.hasContracts()) return false;
    const avail = getAvailableContracts(this.level);
    const idx = avail.findIndex((c) => c.id === this.contractId);
    const next = avail[(idx + 1) % avail.length];
    return next ? this.setContract(next.id) : false;
  }

  getStackTierAtY(y) {
    const h = TRAIN.roofY - y;
    if (h >= 94) return 3;
    if (h >= 46) return 2;
    return 1;
  }

  _st(p){return this.getPassengerStackTier(p);}
  getPassengerStackTier(p) {
    if (!p || p.onSideWall || p.onUnderCarriage) return 1;
    const live = this.getStackTierAtY(_mx(p.p0.y, p.p1.y));
    return this.phase === _S0 || this.phase === _S3
      ? _mx(p.stackTier || 1, live)
      : live;
  }

  supplyOffer() {
    if (this.phase !== 'running') return null;
    return this.midStopStates.find(s => s.boarding && s.state === 'idle' && !s.requested &&
      s.x - this.trainX <= 1120 && s.x - this.trainX > 65);
  }

  requestSupplyStop() {
    const stop = this.supplyOffer();
    if (!stop) return false;
    stop.requested = true;
    return true;
  }

  bankWaystation() {
    const fare = this.people.reduce((sum, p) => sum + (onTrain(p) ? this.getPassengerFare(p) : 0), 0);
    const banked = fare ? _mx(2, _rd(fare * 0.25)) : 0;
    this.midwayFareBanked += banked;
    return banked + this.settleTowerCoins();
  }

  resupply(ms) {
    const budgetGain = _mx(5, (ms.resupplyBudget || 4) + 1);
    this.bonusWeight += budgetGain;
    this.budgetLeft += budgetGain;
    for (const s of this.runCards) {
      s.stock++; s.maxStock++;
      this.pool[s.typeId] = (this.pool[s.typeId] || 0) + 1;
    }
    return budgetGain;
  }

  get shopCoins() {
    return this.budgetLeft || 0;
  }

  set shopCoins(v) {
    this.budgetLeft = _mx(0, Number(v) || 0);
  }

  /** 获取开局默认推荐选中的角色（新解锁特殊角色优先，其次为基础或首个可用角色） */
  getInitialSquad() {
    if (this.level && this.level.strictQueue) return 'mix';
    if (this.level && this.level.newType && (this.pool[this.level.newType] || 0) > 0) {
      return this.level.newType;
    }
    const order = ['fat', 'acrobat', 'auntie', 'tall', 'vip', 'thin'];
    const unlocked = (this.level && this.level.unlockedTypes) || ['thin'];
    for (const id of order) {
      if (unlocked.includes(id) && (this.pool[id] || 0) > 0) return id;
    }
    return unlocked.find((id) => (this.pool[id] || 0) > 0) || 'thin';
  }

  get squadFilter() {
    return this._squadFilter;
  }

  set squadFilter(v) {
    this._squadFilter = v;
    this._manualFilter = true;
    if (Array.isArray(this.runCards) && this.runCards.length) {
      let idx = this.runCards.findIndex((s) => s.typeId === v && s.stock > 0);
      if (idx < 0) idx = this.runCards.findIndex((s) => s.typeId === v);
      if (idx >= 0) this.activeSlotIdx = idx;
    }
  }

  get activeCardIdx() {
    return this.activeSlotIdx;
  }

  _resolveDeckPool() {
    const unlocked = new Set((this.level && this.level.unlockedTypes) || ['thin']);
    const raw = this.endlessDeck
      ? this.endlessDeck
      : (this._initDeck && this._initDeck.length ? this._initDeck : STARTER_DECK_IDS);
    const out = [];
    const seen = new Set();
    for (const cid of raw) {
      if (seen.has(cid)) continue;
      const card = SQUAD_CARDS[cid];
      if (card && card.reqTypes.every((t) => unlocked.has(t))) {
        seen.add(cid);
        out.push(cid);
        if (out.length >= DECK_MAX) break;
      }
    }
    if (out.length > 0) return out;
    const starterMatch = STARTER_DECK_IDS.filter((cid) => {
      const card = SQUAD_CARDS[cid];
      return card && card.reqTypes.every((t) => unlocked.has(t));
    });
    return starterMatch.length > 0 ? starterMatch.slice(0, DECK_MAX) : ['sprinter_trio'];
  }

  buildRunCards() {
    const cardIds = this._resolveDeckPool();
    this.deckPool = cardIds;
    const typeCounts = {};
    for (const cid of cardIds) {
      const c = SQUAD_CARDS[cid];
      if (c) typeCounts[c.typeId] = (typeCounts[c.typeId] || 0) + 1;
    }
    const prevPool = { ...(this.initialPool || this.level.pool || {}) };
    const nextPool = { thin: 0, fat: 0, acrobat: 0, tall: 0, auntie: 0, vip: 0 };
    this.runCards = cardIds.map((cid) => {
      const card = SQUAD_CARDS[cid];
      const lv = _mx(1, (this.squadCardLevels && this.squadCardLevels[cid]) || 1);
      const starStock = lv >= 4 ? 2 : (lv >= 2 ? 1 : 0);
      const legacyLvBonus = _fl(this.getCharLv(card.typeId) / 2);
      const lvPoolVal = (this.level && this.level.pool && this.level.pool[card.typeId]) || 0;
      let baseStk;
      if ((typeCounts[card.typeId] || 1) > 1) {
        baseStk = card.variant ? (card.baseStock || 2) : _mx(2, lvPoolVal || card.baseStock || 3);
      } else {
        baseStk = _mx(1, lvPoolVal || card.baseStock || prevPool[card.typeId] || 3);
      }
      const maxStock = baseStk + starStock + legacyLvBonus;
      nextPool[card.typeId] = (nextPool[card.typeId] || 0) + maxStock;
      return {
        cardId: cid,
        typeId: card.typeId,
        mod: card.mod || null,
        cardLv: lv,
        variant: Boolean(card.variant),
        cost: card.cost ?? this.unitCost(card.typeId),
        stock: maxStock,
        maxStock,
      };
    });
    this.pool = nextPool;
    const want = this.getInitialSquad();
    let idx = this.runCards.findIndex((s) => s.typeId === want && s.stock > 0);
    if (idx < 0) idx = this.runCards.findIndex((s) => s.stock > 0);
    this.activeSlotIdx = _mx(0, idx);
    this._squadFilter = this.runCards[this.activeSlotIdx]?.typeId || want || 'thin';
    return this.runCards;
  }

  canDeploySlot(idx) {
    const slot = this.runCards && this.runCards[idx];
    return Boolean(slot && slot.stock > 0 && (this.budgetLeft || 0) >= slot.cost);
  }

  selectLoadoutSlot(idx) {
    if (!this.runCards || idx < 0 || idx >= this.runCards.length) return false;
    const slot = this.runCards[idx];
    if (!slot) return false;
    this.activeSlotIdx = idx;
    this._squadFilter = slot.typeId;
    this._manualFilter = true;
    this._burstSize = 1;
    this._burstLocked = true;
    this._ep({ type: 'selectSquad', typeId: slot.typeId, slotIdx: idx, cardId: slot.cardId });
    return true;
  }

  getRoleCard(typeId) {
    const poolIds = (Array.isArray(this.deckPool) && this.deckPool.length) ? this.deckPool : STARTER_DECK_IDS;
    let best = null;
    for (const cid of poolIds) {
      const c = SQUAD_CARDS[cid];
      if (!c || c.typeId !== typeId) continue;
      if (!best || (c.variant && !best.variant)) best = c;
    }
    if (!best) {
      for (const cid of STARTER_DECK_IDS) {
        const c = SQUAD_CARDS[cid];
        if (c && c.typeId === typeId) { best = c; break; }
      }
    }
    if (!best) return null;
    return {
      card: best,
      cardId: best.id,
      mod: best.mod || null,
      cardLv: _mx(1, (this.squadCardLevels && this.squadCardLevels[best.id]) || 1),
      variant: Boolean(best.variant),
    };
  }

  grantAdBankCoins(amount = SHOP_AD_BANK_COINS) {
    if (!this.isBoardingPhase() || this.adBankUsed) return { ok: false, reason: 'BANK USED' };
    this.adBankUsed = true;
    this.shopCoins = (this.shopCoins || 0) + amount;
    this.coinPopTimer = 0.55;
    this._ep({ type: 'shopCoins', delta: amount, source: 'adBank' });
    return { ok: true, coins: this.shopCoins, delta: amount };
  }

  isBoardingPhase() {
    return this.phase === _S1 || this.phase === 'waystation';
  }

  /** 切换当前选中的登车角色卡（特殊角色强制单发精准卡扣，瘦猴可按需单发或连发） */
  selectSquad(typeId) {
    const unlocked = (this.level && this.level.unlockedTypes) || ['thin'];
    if (!typeId || !unlocked.includes(typeId)) return false;
    this.squadFilter = typeId;
    if (Array.isArray(this.runCards) && this.runCards.length) {
      let sIdx = this.runCards.findIndex((s) => s.typeId === typeId && s.stock > 0);
      if (sIdx < 0) sIdx = this.runCards.findIndex((s) => s.typeId === typeId);
      if (sIdx >= 0) this.activeSlotIdx = sIdx;
    }
    this._burstSize = 1;
    this._burstLocked = true;
    this._ep({ type: 'selectSquad', typeId });
    return true;
  }

  /** 根据当前选中角色，返回车顶/车门上的「乐高推荐磁吸卡槽」列表 */
  getLegoSlots(typeId = this.squadFilter) {
    if (!typeId || typeId === 'mix' || (this.level && this.level.strictQueue)) return [];
    const gap = this.level && this.level.roofGap;
    const inGap = (x) => Boolean(gap && x >= gap.minX - 10 && x <= gap.maxX + 10);
    const slots = [];
    const kW = TRAIN.halfW / 265;
    if (typeId === _T1) {
      const xs = [_rd(182 * kW), _rd(78 * kW), _rd(-78 * kW), _rd(-182 * kW)];
      const tags = ['FRONT', 'SHIELD', 'BASE', 'TAIL'];
      for (let i = 0; i < xs.length; i++) {
        if (inGap(xs[i])) continue;
        slots.push({ x: xs[i], y: TRAIN.roofY - 19, w: 54, h: 36, tag: tags[i], color: _P4, kind: 'base' });
      }
    } else if (typeId === _S4) {
      slots.push({ x: DOOR_BAR_XS[0], y: -96, w: 42, h: 58, tag: 'DOOR L', color: '#2DD4BF', kind: 'door' });
      slots.push({ x: DOOR_BAR_XS[1], y: -96, w: 42, h: 58, tag: 'DOOR R', color: '#2DD4BF', kind: 'door' });
    } else if (typeId === _T2) {
      if (gap) {
        slots.push({ x: 0, y: TRAIN.roofY - 52, w: 94, h: 34, tag: 'SPAN GAP', color: _P3, kind: 'bridge' });
      } else {
        slots.push({ x: 0, y: TRAIN.roofY - 52, w: 78, h: 34, tag: 'BRIDGE', color: _P3, kind: 'bridge' });
      }
      slots.push({ x: _rd(-102 * kW), y: TRAIN.roofY - 50, w: 66, h: 32, tag: 'LEFT', color: _P3, kind: 'bridge' });
      slots.push({ x: _rd(102 * kW), y: TRAIN.roofY - 50, w: 66, h: 32, tag: 'RIGHT', color: _P3, kind: 'bridge' });
    } else if (typeId === _S5) {
      slots.push({ x: _rd(-212 * kW), y: TRAIN.roofY - 18, w: 54, h: 34, tag: 'TAIL NET', color: _P1, kind: 'edge' });
      slots.push({ x: _rd(212 * kW), y: TRAIN.roofY - 18, w: 54, h: 34, tag: 'FRONT NET', color: _P1, kind: 'edge' });
    } else if (typeId === _T3) {
      const fats = this.people.filter((p) => !p.fallen && p.typeId === _T1);
      for (let i = 0; i < fats.length; i++) {
        const f = fats[i];
        slots.push({ x: f.p0.x, y: f.p1.y - 18, w: 48, h: 32, tag: 'ROYAL THRONE', color: _P0, kind: 'vip' });
      }
      slots.push({ x: 0, y: TRAIN.roofY - 50, w: 58, h: 32, tag: 'VIP SEAT', color: _P0, kind: 'vip' });
    } else if (typeId === _T0) {
      slots.push({ x: _rd(-118 * kW), y: TRAIN.roofY - 58, w: 66, h: 30, tag: 'PARKOUR', color: _P2, kind: 'parkour' });
      slots.push({ x: 0, y: TRAIN.roofY - 64, w: 66, h: 30, tag: 'JUMP ZONE', color: _P2, kind: 'parkour' });
      slots.push({ x: _rd(118 * kW), y: TRAIN.roofY - 58, w: 66, h: 30, tag: 'PARKOUR', color: _P2, kind: 'parkour' });
    }
    return slots.filter((sl) => !this.isLegoSlotTaken(sl));
  }

  isLegoSlotTaken(sl) {
    if (sl.kind === 'door') {
      let n = 0;
      for (let i = 0; i < this.people.length; i++) {
        const p = this.people[i];
        if (!p.fallen && p.onSideWall && _ab(p.p0.x - sl.x) < 40) n++;
      }
      return n >= 2;
    }
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (p.fallen || p.onSideWall) continue;
      const px = p.flying ? p.flyToX : p.p0.x;
      const py = p.flying ? p.flyToY : p.p0.y;
      if (_hy(px - sl.x, py - sl.y) < 34) return true;
    }
    return false;
  }

  /** 乐高磁吸：落点距推荐空槽 38px 内时吸附到槽心（严格队列/混合模式不吸附） */
  snapToLegoSlot(cx, cy, typeId = this.squadFilter, moved = null) {
    if (!this.level.strictQueue && TYPE_MAP[typeId]) {
      let best = null, closest = 32;
      for (const p of this.people) {
        if (p === moved || !onTrain(p) || p.flying || p.grabbed || p.onSideWall || p.onUnderCarriage) continue;
        const d = _hy(cx - p.p1.x, cy - (p.p1.y - 48));
        if (d < closest) { closest = d; best = p; }
      }
      if (best) return { x: best.p1.x, y: best.p1.y - 26, support: best.id };
    }
    if (!typeId || typeId === 'mix' || (this.level && this.level.strictQueue)) return null;
    const slots = this.getLegoSlots(typeId);
    let best = null;
    let bd = 38;
    for (let i = 0; i < slots.length; i++) {
      const d = _hy(slots[i].x - cx, slots[i].y - cy);
      if (d <= bd) { bd = d; best = slots[i]; }
    }
    return best ? { x: best.x, y: best.y, slot: best } : null;
  }

  /** Hover preview placement taboo warning (returns concise English warning or '') */
  checkPlacementTaboo(cx, cy, typeId = this.squadFilter) {
    if (!typeId || typeId === 'mix') return '';
    const gap = this.level && this.level.roofGap;
    if (gap && typeId !== _T2 && cx >= gap.minX && cx <= gap.maxX && cy >= TRAIN.roofY - 40) return 'NO GRIP ON GAP!';
    if (typeId === _T1 && cy < TRAIN.roofY - 34) {
      for (let i = 0; i < this.people.length; i++) {
        const p = this.people[i];
        if (p.fallen || p.flying || p.onSideWall) continue;
        if ((p.typeId === _T0 || p.typeId === _T3) && p.p0.y > cy + 10 && _ab(p.p0.x - cx) < 34) return 'TOO HEAVY ON TOP!';
      }
    }
    if (typeId === _T3 && cx >= 145 && cy >= TRAIN.roofY - 30) return 'SLIPPERY NOSE!';
    return '';
  }

  /** Hover preview: predict which synergies would activate if placing typeId at (x, y) */


  /** 阵型羁绊：评估当前车上存活乘客达成的组合，并（可选）发射首次点亮事件 */
  evaluateSynergies({ emit = true } = {}) {
    const ppl = [];
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (onTrain(p) && !p.flying) ppl.push(p);
    }
    const list = [];
    const add = (id, count, links) => {
      const l0 = links[0] || [0, TRAIN.roofY - 40, 0, TRAIN.roofY - 40];
      list.push({ ...SYNERGY_DEFS[id], count, links, x: (l0[0] + l0[2]) / 2, y: (l0[1] + l0[3]) / 2 });
    };
    // 泰山挡风墙：胖叔坐镇底层/车头，身旁/肩上紧贴 ≥2 位队友
    const fats = ppl.filter((p) => p.typeId === _T1 && !p.onSideWall);
    let hl = []; let hc = 0;
    for (const f of fats) {
      const buddies = ppl.filter((o) => o !== f && !o.onSideWall && _hy(o.p0.x - f.p0.x, o.p0.y - f.p0.y) <= 82);
      if (buddies.length >= 2) {
        hc++;
        for (let bi = 0; bi < _mn(3, buddies.length); bi++) hl.push([f.p0.x, f.p0.y, buddies[bi].p0.x, buddies[bi].p0.y]);
      }
    }
    if (hc > 0) add('human_wall', hc, hl);
    // 飞檐跑酷团：≥2 位瘦猴站上二层高台（不依赖胖叔也能凑出高分跑酷流！）
    const highThins = ppl.filter((p) => p.typeId === _T0 && !p.onSideWall && (TRAIN.roofY - p.p0.y) >= 24);
    if (highThins.length >= 2) {
      const pl = [];
      for (let i = 0; i < _mn(3, highThins.length - 1); i++) {
        pl.push([highThins[i].p0.x, highThins[i].p0.y, highThins[i + 1].p0.x, highThins[i + 1].p0.y]);
      }
      add('parkour_squad', 1, pl);
    }
    // 金钟罩专座：VIP 被胖叔宽肩/左右包夹锁死
    let gl = []; let gc = 0;
    for (const v of ppl) {
      if (v.typeId !== _T3 || !v.isVipLocked) continue;
      let t = null; let bd = 1e9;
      for (const o of ppl) {
        if (o === v) continue;
        const d = _hy(o.p0.x - v.p0.x, o.p0.y - v.p0.y) - (o.typeId === _T1 ? 30 : 0);
        if (d < bd) { bd = d; t = o; }
      }
      gc++;
      if (t) gl.push([v.p0.x, v.p0.y, t.p0.x, t.p0.y]);
    }
    if (gc > 0) add('gold_shield', gc, gl);
    // 跨海悬索桥：竹竿跨堆/跨天窗拉索
    let sl = []; let sc = 0;
    for (const t of ppl) {
      if (t.typeId !== _T2 || !t.isCrossBridge) continue;
      sc++;
      for (const g of t.grips) {
        if (g.kind === 'anchor') sl.push([t.p0.x, t.p0.y, g.anchor.x, g.anchor.y]);
        else {
          const o = this.syncPeopleIndex().get(g.targetId);
          if (o) sl.push([t.p0.x, t.p0.y, o.p0.x, o.p0.y]);
        }
      }
    }
    if (sc > 0) add('sky_bridge', sc, sl);
    // 铁桶兜底阵：首尾双大妈，或胖叔车头 + 大妈车尾
    const aunts = ppl.filter((p) => p.typeId === _S5 && !p.onSideWall);
    let nl = null;
    const headA = aunts.find((p) => p.p0.x >= 110);
    const tailA = aunts.find((p) => p.p0.x <= -110);
    if (headA && tailA) nl = [headA.p0.x, headA.p0.y, tailA.p0.x, tailA.p0.y];
    else {
      const headF = fats.find((p) => p.p0.x >= 80);
      const tailF = fats.find((p) => p.p0.x <= -110);
      if (headF && tailA) nl = [headF.p0.x, headF.p0.y, tailA.p0.x, tailA.p0.y];
      else if (headA && tailF) nl = [headA.p0.x, headA.p0.y, tailF.p0.x, tailF.p0.y];
    }
    if (nl) add('iron_net', 1, [nl]);
    // 门神接力队：左右车门各 1 位挂壁娃，或车门 ≥2 位且车顶有瘦猴
    const doors = ppl.filter((p) => p.typeId === _S4 && p.onSideWall);
    const dl = doors.find((p) => p.p0.x < 0);
    const dr = doors.find((p) => p.p0.x > 0);
    if (dl && dr) add('door_chain', 1, [[dl.p0.x, dl.p0.y, dr.p0.x, dr.p0.y]]);
    else if (doors.length >= 2) {
      const th = ppl.find((p) => p.typeId === _T0 && !p.onSideWall);
      if (th) add('door_chain', 1, [[doors[0].p0.x, doors[0].p0.y, th.p0.x, th.p0.y]]);
    }
    this.activeSynergies = list;
    this.synergySet = new Set(list.map((s) => s.id));
    if (emit) {
      for (const s of list) {
        if (this._emittedSynergies.has(s.id)) continue;
        this._emittedSynergies.add(s.id);
        if (this.isBoardingPhase()) {
          this.synergyBudgetEarned = (this.synergyBudgetEarned || 0) + 2;
          this.budgetLeft = (this.budgetLeft || 0) + 2;
          this.coinPopTimer = 0.42;
        }
        this._ep({ type: 'synergy', id: s.id, name: s.name, short: s.short, desc: s.desc, color: s.color, x: s.x, y: s.y });
      }
    }
    return list;
  }

  /** 行车期【▲ 点按起跳】：顶层瘦猴高弹跃上黄顶天桥/飞坡借力、胖叔压舱咬死车顶、车门挂壁娃甩回挂串队友！ */
  triggerJump() {
    if (this.phase !== _S0) return false;
    if ((this.jumpCooldown || 0) > 0 && !this.hasCliffhanger()) {
      this.jumpBufferTimer = 0.28; // 0.28s 宽容输入缓冲，绝命拉手无视冷却
      return false;
    }
    const ta = this.tunnelAlert;
    const perfect = Boolean(ta && ta.walkableDeck && ta.dist >= -25 && ta.dist <= 285);
    if (perfect) {
      this.perfectJumpCount = (this.perfectJumpCount || 0) + 1;
      this.bumpCombo(1);
    }
    const coilJump = (this.duckCharge || 0) >= 0.95 || (this.coilWindow || 0) > 0;
    if (coilJump) {
      this.duckCharge = 0;
      this.coilWindow = 0;
      this.hasUsedCoilJump = true;
      this.coilJumpCount = (this.coilJumpCount || 0) + 1;
      this.bumpCombo(1);
    }
    if (this.trainTierObj?.powerId === 'steamBrace') this.steamBraceTimer = 1.5;
    const synDoor = this.synergySet.has('door_chain');
    const synSky = this.synergySet.has('sky_bridge');
    const synParkour = this.synergySet.has('parkour_squad');
    this.jumpCooldown = 0.50;
    this.jumpBoostTimer = perfect ? 0.85 : 0.68;
    this.jumpAnimTimer = 0.42;
    this.crouching = false;

    // 检查是否处于飞坡跳台附近（借坡超级跳）
    let nearRamp = false;
    const ramps = (this.level && this.level.ramps) || EMPTY_EVENTS;
    for (let i = 0; i < ramps.length; i++) {
      if (_ab(this.trainX - ramps[i].x) <= 210) { nearRamp = true; break; }
    }
    if (nearRamp) this.rampSuperJumpCount = (this.rampSuperJumpCount || 0) + 1;

    const byId = this.syncPeopleIndex();
    let jumpedCount = 0;
    let tossedBack = 0;
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (!onTrain(p) || p.flying || p.onUnderCarriage) continue;

      // 0) 绝命拉手悬空救人：1.8s 内点起跳瞬间拉回车顶中央安全区 (+4T + 连击)!
      if (p.cliffhanger) {
        p.cliffhanger = null;
        const rx = _mx(-TRAIN.halfW + 46, _mn(TRAIN.halfW - 46, p.p0.x * 0.45));
        const ry = TRAIN.roofY - p.spec.r0 - 8;
        p.p0.x = p.p0.ox = rx; p.p0.y = p.p0.oy = ry;
        p.p1.x = p.p1.ox = rx; p.p1.y = p.p1.oy = ry - p.spec.bone;
        p.grips.length = 0; p.screamed = false; p.snapTimer = 0.48;
        this.attachInitialGrips(p);
        this.clutchSaveCount = (this.clutchSaveCount || 0) + 1;
        this.clutchSaveFare = (this.clutchSaveFare || 0) + 4;
        this.bumpCombo(1);
        this._ep({ type: 'clutchSave', x: rx, y: ry - 26, gain: 4, typeId: p.typeId });
        tossedBack++;
        continue;
      }

      // 1) 若是被挂壁娃车门救生钩挂在车侧的队友，点按起跳可直接将其甩回车顶安全区！
      const doorGripIdx = p.grips.findIndex((g) => g.kind === 'doorChain');
      if (doorGripIdx >= 0) {
        const g = p.grips[doorGripIdx];
        const acro = byId.get(g.targetId);
        removeGrip(p.grips, doorGripIdx);
        const landX = acro ? _mx(-TRAIN.halfW + 36, _mn(TRAIN.halfW - 36, acro.p0.x * 0.82)) : 0;
        const landY = TRAIN.roofY - p.spec.r0 - 6;
        p.p0.x = landX; p.p0.y = landY;
        p.p0.ox = landX; p.p0.oy = landY + 2.2;
        p.p1.x = landX; p.p1.y = landY - p.spec.bone;
        p.p1.ox = landX; p.p1.oy = p.p1.y + 2.4;
        this.attachInitialGrips(p);
        p.snapTimer = synDoor ? 0.48 : 0.36;
        p.legoTag = 'CLUTCH TOSS!';
        tossedBack++;
        continue;
      }

      if (p.onSideWall) continue;

      // 2) 胖叔是千斤顶压舱石：起跳时死死咬住车顶底盘不离地，稳住全车重心！
      if (p.typeId === _T1) {
        p.snapTimer = 0.25;
        continue;
      }

      // 3) 检查是否有竹竿横梁提供「人形蹦床」弹射加成 (+35%) 或 胖叔「肚皮蹦床」(+42%!)
      let tallTrampoline = 1.0;
      let bellyMult = 1.0;
      for (let gi = 0; gi < p.grips.length; gi++) {
        const g = p.grips[gi];
        if (g.kind === 'person') {
          const t = byId.get(g.targetId);
          if (t && t.typeId === _T2) { tallTrampoline = synSky ? 1.45 : 1.35; break; }
        }
      }
      if (p.typeId === _T0 || p.typeId === _S4 || p.typeId === _T3) {
        for (let fi = 0; fi < this.people.length; fi++) {
          const f = this.people[fi];
          if (f.typeId === _T1 && onTrain(f) && !f.onSideWall && _ab(p.p0.x - f.p0.x) < 36 && p.p0.y <= f.p1.y + 18 && p.p0.y >= f.p1.y - 40) {
            bellyMult = 1.42;
            f.snapTimer = 0.38;
            this.bellyBounceCount = (this.bellyBounceCount || 0) + 1;
            this.bumpCombo(1);
            this._ep({ type: 'bellyBounce', x: f.p0.x, y: f.p1.y });
            break;
          }
        }
      }

      const heightAboveRoof = _mx(0, TRAIN.roofY - p.p0.y);
      const layerMult = heightAboveRoof >= 24 ? 1.25 : 0.85;
      const typeMult = p.typeId === _T0 ? 1.42 : p.typeId === _T2 ? 1.08 : p.typeId === _T3 ? 0.55 : 0.72;
      const rampMult = nearRamp ? 1.32 : 1.0;
      const charJump = p.typeId === _T0 ? (1 + this.getCharLv('thin') * 0.09) : 1.0;
      const modJump = p.cardMod === 'spring' ? 1.25 : 1.0;
      const cardLvJump = p.cardLv >= 5 ? 1.30 : (p.cardLv >= 4 ? 1.22 : (p.cardLv >= 3 ? 1.18 : (p.cardLv >= 2 ? 1.08 : 1.0)));
      const canyonMult = this.level && this.level.canyonUpdraft ? 1.15 : 1.0;
      const parkourMult = synParkour ? 1.25 : 1.0;
      const tierJump = this.trainTierObj?.powerId === 'nimble' ? 1.08 : 1.0;
      const ctJump = this.getContract().jumpMult || 1.0;
      const coilMult = coilJump ? 1.36 : 1.0;
      const kick = 3.2 * layerMult * typeMult * tallTrampoline * bellyMult * rampMult * parkourMult * charJump * modJump * cardLvJump * canyonMult * tierJump * ctJump * coilMult * (perfect ? 1.12 : 1);
      p.p0.oy = p.p0.y + kick * 0.82;
      p.p1.oy = p.p1.y + kick * 1.05;
      jumpedCount++;
    }

    this._ep({
      type: 'jump',
      count: jumpedCount,
      tossedBack,
      superJump: nearRamp || coilJump,
      coilJump,
      perfectJump: perfect,
      synergyCombo: coilJump ? 'COIL SUPER JUMP!' : (tossedBack > 0 && synDoor ? 'DOOR RELAY!' : (synSky && jumpedCount > 0 ? 'SLINGSHOT!' : (synParkour && perfect ? 'SKY RUNNERS!' : ''))),
      x: 0,
      y: TRAIN.roofY - 70,
    });
    return true;
  }

  get burstSize() {
    return this._burstSize || 1;
  }

  set burstSize(v) {
    this._burstSize = _mx(1, Number(v) || 1);
  }

  hasPerk(id) {
    return this.perks.has(id) || this.tempPerks.has(id);
  }

  getPerkLevel(id) {
    if (this.tempPerks.has(id)) return 1;
    if (!this.perks.has(id)) return 0;
    return _mx(1, this.perkLevels[id] || 1);
  }

  /** 无尽专列：保留车上存活乘客进入下一站，并生效三选一词条 + 杀戮之塔式构筑卡组！ */
  continueEndlessWave(nextLevel, perkId, deckAction = null) {
    this.events.length = 0;
    this.finalCount = 0;
    this.finalScore = 0;
    this.level = nextLevel;
    this.scoreReceipt = null;
    this._passedTunnels.clear();
    this._struckTunnels.clear();
    this.tempPerks.clear();
    if (perkId) {
      if (perkId === 'energyDrink' || perkId === 'calmWind') {
        this.tempPerks.add(perkId);
      } else if (perkId !== 'doorRush' && perkId !== 'vipDrop') {
        this.perks.add(perkId);
        this.perkLevels[perkId] = _mn(3, (this.perkLevels[perkId] || 0) + 1);
      }
    }

    this.phase = 'loading';
    this.loadLeft = nextLevel.loadTime;
    this.settleTime = 0;
    this.trainX = 0;
    this.speed = 0;
    this.accelX = 0;
    this.bumpY = 0;
    this.bumpAccY = 0;
    this.braking = false;
    this.brakeAlerted = false;
    this.activeWind = null;
    this.windAlert = null;
    this.activeSlope = null;
    this.slopePitch = 0;
    this._triggeredRamps = new Set();
    this.tunnelAlert = null;
    this.midStopAlert = null;
    this.bridgeBank = null;
    this.midStopStates = (nextLevel.midStops || []).map((m) => ({
      ...m, state: 'idle', holdLeft: m.holdSec || 0.7,
    }));
    this.crouching = false;
    this.runTime = 0;
    this.crouchBlend = 0;
    this.stamina = 1.0;
    this.leanInput = 0;
    this.reinforcedUsed = false;
    this.ticketReinforceUsed = false;
    this._emittedSynergies = new Set();
    this.perfectJumpCount = 0;
    this.departSnapshot = null;
    this.undoStack.length = 0;
    this.lastLaunchTime = this.time || 0;

    // 保留所有存活乘客并抹平瞬时残余速度
    this.people = this.people.filter(onTrain);
    this._indexDirty = true;
    const survivorIds = new Set(this.people.map((p) => p.id));
    for (const p of this.people) {
      p.grips = p.grips.filter((g) => g.kind === 'anchor' || survivorIds.has(g.targetId));
      p.flying = false;
      p.screamed = false;
      p.p0.ox = p.p0.x; p.p0.oy = p.p0.y;
      p.p1.ox = p.p1.x; p.p1.oy = p.p1.y;
    }

    for (const [k, v] of Object.entries(nextLevel.pool)) {
      this.pool[k] = (this.pool[k] || 0) + v;
    }
    this.poolDepletedNotified = false;
    if (perkId === 'doorRush') this.airdropPassengers('acrobat', 5);
    if (perkId === 'vipDrop') this.airdropPassengers('vip', 2);

    // Update Endless run loadout (up to 6 cards; trim grants +3 permanent Budget)
    if (!this.endlessDeck) this.endlessDeck = [...(this.deckPool || STARTER_DECK_IDS)];
    if (deckAction && deckAction.addCardId && SQUAD_CARDS[deckAction.addCardId] && !this.endlessDeck.includes(deckAction.addCardId) && this.endlessDeck.length < DECK_MAX) {
      this.endlessDeck.push(deckAction.addCardId);
    }
    if (deckAction && deckAction.removeCardId && this.endlessDeck.length > 1) {
      const rmIdx = this.endlessDeck.indexOf(deckAction.removeCardId);
      if (rmIdx >= 0) this.endlessDeck.splice(rmIdx, 1);
    }
    if (deckAction && (deckAction.bonusSeats || deckAction.bonusWeight)) {
      this.bonusWeight = (this.bonusWeight || 0) + (deckAction.bonusWeight || deckAction.bonusSeats || 3);
    }
    const carryOver = _mn(4, _mx(0, _fl(this.budgetLeft || 0)));
    this.synergyBudgetEarned = 0;
    this.midwayFareBanked = 0;
    this.activeWaystation = null;
    this.comboCount = 0;
    this.peakCombo = 0;
    this.duckCharge = 0;
    this.coilWindow = 0;
    this.coilJumpCount = 0;
    this.steamBraceTimer = 0;
    this.autoDoorUsed = false;
    this.balancedStart = false;
    this.bellyBounceCount = 0;
    this.wokFlipCount = 0;
    this.wokFlipFare = 0;
    this.kingShowerFare = 0;
    this.hitchhikers = this._buildHitchhikers(nextLevel);
    this.hitchhikersPicked = 0;
    this.hitchhikerFare = 0;
    this.hitchhikerScore = 0;
    this.passingTrains = this._buildPassingTrains(nextLevel);
    this.passingAlert = null;
    this.passingActive = null;
    this.resetMail();
    this.skyRings = this._buildSkyRings(nextLevel);
    this.skyRingsCollected = 0;
    this.skyRingFare = 0;
    this.bounty = getStageBounty(nextLevel);
    this.bountyCompleted = false;
    this._bountyNotified = false;
    this.buildRunCards();
    this.budgetLeft = this.maxBudget() + carryOver;
    this.coinPopTimer = 0.55;
    this.adBankUsed = false;

    this._ep({
      type: 'endlessWave',
      wave: nextLevel.wave,
      perkId,
      deckAction,
      interest: carryOver,
      budgetLeft: this.budgetLeft,
    });
  }

  /** 站间奖励直接从画面上方落到车上，不占用下一站的普通候车名额。 */
  airdropPassengers(typeId, count) {
    const filter = this._squadFilter;
    const prevManual = this._manualFilter;
    const prevBurst = this._burstSize;
    const undoCount = this.undoStack.length;
    const ids = [];
    this.pool[typeId] += count;
    this.squadFilter = typeId;
    this._burstSize = 1;
    for (let i = 0; i < count; i++) {
      const x = typeId === _S4 ? DOOR_BAR_XS[i % 2] : (i === 0 ? -80 : 80);
      const y = typeId === _S4 ? -112 + _fl(i / 2) * 18 : TRAIN.roofY - 26;
      if (!this.launchAt(x, y, 0, { free: true })) continue;
      const p = this.people[this.people.length - 1];
      p.flyFromY = -470;
      p.flyDur = 0.36;
      p.p0.y = p.p0.oy = p.flyFromY;
      p.p1.y = p.p1.oy = p.flyFromY - p.spec.bone;
      ids.push(p.id);
    }
    this.undoStack.length = _mn(undoCount, this.undoStack.length);
    if (ids.length) this.undoStack.push({ ids });
    this._squadFilter = filter;
    this._manualFilter = prevManual;
    this._burstSize = prevBurst;
  }

  poolTotal() {
    let n = 0;
    for (const v of Object.values(this.pool)) n += v;
    return n;
  }

  availableForFilter(filter = this.squadFilter) {
    if (filter === 'mix') return this.poolTotal();
    return this.pool[filter] || 0;
  }

  captureDepartSnapshot() {
    this.departSnapshot = {
      tilt: this.tilt,
      pool: { ...this.pool },
      budgetLeft: this.budgetLeft,
      bonusWeight: this.bonusWeight,
      synergyBudgetEarned: this.synergyBudgetEarned,
      earnedSynergies: [...this._emittedSynergies],
      runCards: this.runCards.map(card => ({ ...card })),
      activeSlotIdx: this.activeSlotIdx,
      contractId: this.contractId,
      adBankUsed: this.adBankUsed,
      reinforcedUsed: this.reinforcedUsed,
      ticketReinforceUsed: this.ticketReinforceUsed,
      airbagCharges: this.gear.airbagCharges,
      people: this.people.filter((p) => !p.fallen).map((p) => ({
        id: p.id,
        typeId: p.typeId,
        cardMod: p.cardMod || null,
        cardId: p.cardId || null,
        cardLv: p.cardLv || 1,
        hyperShop: Boolean(p.hyperShop),
        boardingCost: p.boardingCost, boardingStock: p.boardingStock, isHitchhiker: p.isHitchhiker,
        onSideWall: p.onSideWall,
        onUnderCarriage: Boolean(p.onUnderCarriage),
        flags: [p.isBaseLocked, p.isDoorHook, p.isCrossBridge, p.isEdgeGuard, p.isVipLocked, p.isParkourReady].map(Boolean),
        p0: { x: p.p0.x, y: p.p0.y },
        p1: { x: p.p1.x, y: p.p1.y },
        grips: p.grips.map((g) => (g.kind === 'anchor'
          ? { kind: 'anchor', anchorId: g.anchor.id, myPart: g.myPart, restLen: g.restLen }
          : { kind: g.kind, targetId: g.targetId, targetPart: g.targetPart, myPart: g.myPart, restLen: g.restLen, side: g.side || 0, chainIdx: g.chainIdx || 0 })),
      })),
    };
  }

  unitCost(typeId) {
    return PASSENGER_META[typeId]?.cost ?? PASSENGER_META[typeId]?.weight ?? 1;
  }

  maxBudget() {
    const upBonus = this.upgrades.budgetBonus ?? this.upgrades.coinBonus ?? this.upgrades.weightBonus ?? 0;
    return (this.level.maxWeight || 12) + upBonus + (this.bonusWeight || 0) + (this.synergyBudgetEarned || 0);
  }

  usedBudget() {
    return _mx(0, this.maxBudget() - (this.budgetLeft || 0));
  }

  remainingBudget() {
    return _mx(0, this.budgetLeft || 0);
  }

  baseSeats() {
    return this.maxBudget();
  }

  maxSeats() {
    return this.maxBudget();
  }

  usedSeats() {
    return this.usedBudget();
  }

  remainingSeats() {
    return this.remainingBudget();
  }

  canAffordCoins(typeId) {
    return (this.budgetLeft || 0) >= this.unitCost(typeId);
  }

  canAffordPlace(typeId) {
    return this.canAffordCoins(typeId);
  }

  /** Unified Single-Budget aliases */
  maxWeight() {
    return this.maxBudget();
  }

  usedWeight() {
    return this.usedBudget();
  }

  remainingWeight() {
    return this.remainingBudget();
  }

  canAffordWeight(typeId) {
    return this.canAffordCoins(typeId);
  }

  getCharLv(typeId) {
    return (this.charUpgrades && this.charUpgrades[typeId]) || 0;
  }

  addBonusWeight(delta = 3, mode = 'ticket') {
    if (!this.isBoardingPhase()) return false;
    if (mode === 'ticket' && this.ticketReinforceUsed) return false;
    if (mode === 'ad' && this.reinforcedUsed) return false;
    if (mode === 'ticket') this.ticketReinforceUsed = true;
    else this.reinforcedUsed = true;
    this.bonusWeight = (this.bonusWeight || 0) + delta;
    this.budgetLeft = (this.budgetLeft || 0) + delta;
    this._ep({ type: 'bonusWeight', delta, mode });
    return true;
  }

  /** Keep layout on retry: restore formation without shield & add +3 Budget & +1 Stock */
  restoreDepartSnapshotToLoading({ withReinforce = true, bonusWeight = 3 } = {}) {
    const snap = this.departSnapshot;
    if (!snap || !snap.people.length) return false;
    this.phase = 'loading';
    this.events.length = 0;
    this.tilt = snap.tilt; this.tiltV = 0;
    this.speed = 0; this.accelX = 0; this.trainX = 0; this.bumpY = 0; this.bumpAccY = 0;
    this.braking = false; this.brakeAlerted = false; this.terminalBrakeActive = false; this.crouching = false;
    this.activeWind = null; this.windAlert = null; this.activeSlope = null; this.slopePitch = 0;
    this._triggeredRamps = new Set(); this.midStopAlert = null;
    this.midStopStates = (this.level.midStops || []).map((m) => ({ ...m, state: 'idle', holdLeft: m.holdSec || 0.7 }));
    this.settleTime = 0; this.runTime = 0; this.crouchBlend = 0; this.stamina = 1.0; this.leanInput = 0;
    this.fallenTotal = 0; this.basketCatchCount = 0; this.tallRescueCount = 0; this.tunnelBonkTotal = 0;
    this.sawWindZone = false; this.wasInWind = false; this.tunnelAlert = null;
    this.bridgeBank = null;
    this.jumpCooldown = 0; this.jumpBoostTimer = 0; this.jumpBufferTimer = 0;
    this.bridgeRunCount = 0; this.doorRescueCount = 0; this.rampSuperJumpCount = 0; this.perfectJumpCount = 0;
    this.comboCount = 0; this.peakCombo = 0; this.closeCallCount = 0; this._passedTunnels.clear(); this._struckTunnels.clear();
    this.duckCharge = 0; this.coilWindow = 0; this.coilJumpCount = 0; this.steamBraceTimer = 0; this.autoDoorUsed = false;
    this.balancedStart = false; this.bellyBounceCount = 0; this.wokFlipCount = 0; this.wokFlipFare = 0; this.kingShowerFare = 0;
    this.hitchhikers = this._buildHitchhikers(this.level); this.hitchhikersPicked = 0; this.hitchhikerFare = 0; this.hitchhikerScore = 0;
    this.passingTrains = this._buildPassingTrains(this.level); this.passingAlert = null; this.passingActive = null;
    this.resetMail();
    this.skyRings = this._buildSkyRings(this.level); this.skyRingsCollected = 0; this.skyRingFare = 0;
    this.bounty = getStageBounty(this.level); this.bountyCompleted = false; this._bountyNotified = false;
    this.finalCount = 0; this.finalScore = 0; this.mechanicBonusScore = 0; this.mechanicBreakdown = [];
    this.scoreReceipt = null;
    this.fareReceipt = null; this.midwayFareBanked = 0; this.activeWaystation = null;
    this.flawless = false; this.feverTimer = 0; this.feverCount = 0; this.feverBonusFare = 0; this.hairlineCount = 0; this.hairlineFare = 0; this.clutchSaveCount = 0; this.clutchSaveFare = 0; this.strikeCount = 0;
    this.stationLine = [];
    if (snap.pool) this.pool = { ...snap.pool };
    if (snap.runCards) {
      this.budgetLeft = snap.budgetLeft;
      this.bonusWeight = snap.bonusWeight;
      this.synergyBudgetEarned = snap.synergyBudgetEarned;
      this._emittedSynergies = new Set(snap.earnedSynergies);
      this.runCards = snap.runCards.map(card => ({ ...card }));
      this.activeSlotIdx = snap.activeSlotIdx;
      this._squadFilter = this.runCards[this.activeSlotIdx]?.typeId || this.getInitialSquad();
      this.contractId = snap.contractId;
      this.adBankUsed = snap.adBankUsed;
      this.reinforcedUsed = snap.reinforcedUsed;
      this.ticketReinforceUsed = snap.ticketReinforceUsed;
    }
    this.gear.superGrip = false; this.gear.airbagCharges = snap.airbagCharges || 0;
    this.people = snap.people.map((sp) => ({
      id: sp.id, typeId: sp.typeId, cardMod: sp.cardMod || null, cardId: sp.cardId || null, cardLv: sp.cardLv || 1,
      spec: TYPE_MAP[sp.typeId], flying: false, flyT: 0, flyDur: 0.13, flyFromX: 0, flyFromY: 0, flyToX: 0, flyToY: 0,
      p0: { x: sp.p0.x, y: sp.p0.y, ox: sp.p0.x, oy: sp.p0.y },
      p1: { x: sp.p1.x, y: sp.p1.y, ox: sp.p1.x, oy: sp.p1.y },
      grips: sp.grips.map((g) => (g.kind === 'anchor'
        ? (ANCHOR_MAP[g.anchorId] ? { kind: 'anchor', anchor: ANCHOR_MAP[g.anchorId], myPart: g.myPart, restLen: g.restLen, strain: 0, breakT: 0 } : null)
        : { kind: g.kind, targetId: g.targetId, targetPart: g.targetPart, myPart: g.myPart, restLen: g.restLen, side: g.side || 0, chainIdx: g.chainIdx || 0, strain: 0, breakT: 0 })).filter(Boolean),
      onSideWall: sp.onSideWall, onUnderCarriage: Boolean(sp.onUnderCarriage),
      hyperShop: Boolean(sp.hyperShop),
      boardingCost: sp.boardingCost, boardingStock: sp.boardingStock, isHitchhiker: sp.isHitchhiker,
      airTime: 0, basketCount: 0, fallen: false, bridgeRun: null, returning: false, returnContact: false,
      screamed: false, perfect: true, strainMax: 0, mood: 'happy', tiltHint: 0,
      isBaseLocked: Boolean(sp.flags && sp.flags[0]), isDoorHook: Boolean(sp.flags && sp.flags[1]),
      isCrossBridge: Boolean(sp.flags && sp.flags[2]), isEdgeGuard: Boolean(sp.flags && sp.flags[3]),
      isVipLocked: Boolean(sp.flags && sp.flags[4]), isParkourReady: Boolean(sp.flags && sp.flags[5]),
    }));
    this._indexDirty = true;
    this.departSnapshot = null;
    this.undoStack.length = 0;
    this.lastLaunchTime = this.time || 0;
    if (withReinforce) {
      this.bonusWeight = (this.bonusWeight || 0) + bonusWeight;
      this.budgetLeft = (this.budgetLeft || 0) + bonusWeight;
      for (const s of (this.runCards || [])) {
        s.stock = (s.stock || 0) + 1;
        s.maxStock = _mx(s.maxStock || 0, s.stock);
        this.pool[s.typeId] = (this.pool[s.typeId] || 0) + 1;
      }
      if (!this.runCards || !this.runCards.length) {
        for (const tid of (this.level.unlockedTypes || ['thin'])) {
          this.pool[tid] = (this.pool[tid] || 0) + 1;
        }
      }
    }
    this._manualFilter = false;
    this.evaluateSynergies({ emit: false });
    this._ep({ type: 'restoreLoading', bonusWeight: withReinforce ? bonusWeight : 0 });
    return true;
  }

  getStock(typeId) {
    if (Array.isArray(this.runCards) && this.runCards.length > 0 && !this.draftMode) {
      let sum = 0;
      for (const s of this.runCards) {
        if (s.typeId === typeId) sum += _mx(0, s.stock || 0);
      }
      if (sum > 0 || this.runCards.some((s) => s.typeId === typeId)) return sum;
    }
    return _mx(0, this.pool[typeId] || 0);
  }

  canDeploy(typeId) {
    return this.getStock(typeId) > 0 && this.canAffordWeight(typeId);
  }

  /** Live Squad Diversity Bonus: rewards mixing 3 / 4 / 5+ unique roles on the train! */
  getDiversityBonus() {
    const seen = new Set();
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (onTrain(p)) seen.add(p.typeId);
    }
    const roles = seen.size;
    for (const tier of DIVERSITY_TIERS) {
      if (roles >= tier.minRoles) {
        return { roles, bonus: tier.bonus, label: tier.label, color: tier.color };
      }
    }
    return { roles, bonus: 0, label: '', color: '#94A3B8' };
  }

  takeNextType() {
    const unlocked = (this.level && this.level.unlockedTypes) || ['thin'];
    let want = (this.squadFilter && this.squadFilter !== 'mix' && unlocked.includes(this.squadFilter))
      ? this.squadFilter
      : unlocked[0];
    if (!this.canDeploy(want)) return null;
    this.pool[want] = _mx(0, (this.pool[want] || 0) - 1);
    return want;
  }

  undoLastBatch() {
    if (!this.isBoardingPhase() || !this.undoStack.length || this.grabbedPerson) return 0;
    const batch = this.undoStack.pop();
    const idSet = new Set(batch.ids);
    let restored = 0;
    const keep = p => {
      if (!idSet.has(p.id)) return true;
      if (p.boardingStock !== false) this.pool[p.typeId] = (this.pool[p.typeId] || 0) + 1;
      restored++;
      return false;
    };
    this.people = this.people.filter(keep);
    this.stationLine = this.stationLine.filter(keep);
    this._indexDirty = true;
    this.evaluateSynergies({ emit: false });
    if (restored > 0) {
      if (batch.preState) {
        this.budgetLeft = batch.preState.budgetLeft;
        this.synergyBudgetEarned = batch.preState.synergyBudgetEarned || 0;
        if (Array.isArray(batch.preState.slotStocks) && Array.isArray(this.runCards)) {
          for (let i = 0; i < this.runCards.length && i < batch.preState.slotStocks.length; i++) {
            this.runCards[i].stock = batch.preState.slotStocks[i];
          }
          for (const tid of Object.keys(this.pool)) this.pool[tid] = 0;
          for (const s of this.runCards) this.pool[s.typeId] = (this.pool[s.typeId] || 0) + s.stock;
        }
        this.activeSlotIdx = batch.preState.activeSlotIdx;
        this._emittedSynergies = new Set(batch.preState.emittedSynergies);
        this._squadFilter = batch.preState.squadFilter;
      } else {
        if (batch.spentCoins) this.budgetLeft = (this.budgetLeft || 0) + batch.spentCoins;
        if (!this._burstLocked) {
          this._burstSize = _mx(1, _mn(3, batch.waveSize || restored));
        }
      }
      this.poolDepletedNotified = false;
      this._ep({ type: 'undo', count: restored });
    }
    return restored;
  }

  _activeLoadoutSlotFor(tid, { free = false } = {}) {
    if (!Array.isArray(this.runCards) || !this.runCards.length) return null;
    const cur = this.runCards[this.activeSlotIdx];
    if (cur && cur.typeId === tid && cur.stock > 0 && (free || (this.budgetLeft || 0) >= cur.cost)) {
      return cur;
    }
    return this.runCards.find((s) => s.typeId === tid && s.stock > 0 && (free || (this.budgetLeft || 0) >= s.cost)) || null;
  }

  previewFormation(targetX, targetY, { free = false } = {}) {
    const unlocked = (this.level && this.level.unlockedTypes) || ['thin'];
    const tid = (this.squadFilter && this.squadFilter !== 'mix' && unlocked.includes(this.squadFilter))
      ? this.squadFilter : unlocked[0];
    const rSlot = this._activeLoadoutSlotFor(tid, { free });
    if (!free && !rSlot && !this.canDeploy(tid)) return [];
    const sn = this.snapToLegoSlot(targetX, targetY, tid);
    const rc = rSlot || this.getRoleCard(tid);
    return [{ typeId: tid, x: sn ? sn.x : targetX, y: sn ? sn.y : targetY, snapped: Boolean(sn), support: sn?.support, cardMod: rc?.mod || null }];
  }

  launchAt(targetX, targetY, angleHint = 0, { free = false } = {}) {
    if (!this.isBoardingPhase()) return 0;
    if (!free && this.poolTotal() <= 0) {
      if (!this.poolDepletedNotified) {
        this.poolDepletedNotified = true;
        this._ep({ type: 'poolEmpty' });
      }
      return 0;
    }

    const cx = _mx(-TRAIN.halfW - 55, _mn(TRAIN.halfW + 65, targetX));
    const cy = _mx(-440, _mn(-22, targetY));
    const formation = this.previewFormation(cx, cy, { free });
    if (!formation.length) return 0;

    const draftSnap = null;
    const preState = {
      budgetLeft: this.budgetLeft || 0,
      synergyBudgetEarned: this.synergyBudgetEarned || 0,
      slotStocks: (this.runCards || []).map((s) => s.stock),
      activeSlotIdx: this.activeSlotIdx || 0,
      emittedSynergies: [...(this._emittedSynergies || [])],
      squadFilter: this._squadFilter,
    };

    let launched = 0;
    let launchedScore = 0;
    let spentCoins = 0;
    const batchIds = [];

    for (const slot of formation) {
      let typeId = null;
      let cardMod = null;
      let cardId = null;
      let cardLv = 1;
      let spentStock = true;
      const hyperShop = false;
      const unlocked = (this.level && this.level.unlockedTypes) || ['thin'];
      const wantType = (this.squadFilter && this.squadFilter !== 'mix' && unlocked.includes(this.squadFilter))
        ? this.squadFilter
        : unlocked[0];
      const rSlot = this._activeLoadoutSlotFor(wantType, { free });
      if (rSlot) {
        if (!free && (this.budgetLeft || 0) < rSlot.cost) break;
        typeId = rSlot.typeId;
        cardMod = rSlot.mod || null;
        cardId = rSlot.cardId;
        cardLv = rSlot.cardLv || 1;
        rSlot.stock = _mx(0, rSlot.stock - 1);
        if ((this.pool[typeId] || 0) > 0) this.pool[typeId]--;
        if (!free) {
          this.budgetLeft = _mx(0, (this.budgetLeft || 0) - rSlot.cost);
          spentCoins += rSlot.cost;
        }
      } else {
        if (free) {
          typeId = wantType;
          spentStock = this.getStock(typeId) > 0;
          if (spentStock) this.pool[typeId]--;
        } else {
          typeId = this.takeNextType();
        }
        if (!typeId) break;
        const rc = this.getRoleCard(typeId);
        cardMod = rc?.mod || null;
        cardId = rc?.cardId || null;
        cardLv = rc?.cardLv || 1;
        if (!free) {
          const uCost = this.unitCost(typeId);
          this.budgetLeft = _mx(0, (this.budgetLeft || 0) - uCost);
          spentCoins += uCost;
        }
      }

      const spec = TYPE_MAP[typeId];
      const startX = slot.x;
      const startY = 24;
      const pid = nextPersonId++;
      this.people.push({
        id: pid,
        typeId,
        cardMod,
        cardId,
        cardLv,
        hyperShop,
        boardingCost: free ? 0 : (rSlot?.cost ?? this.unitCost(typeId)),
        boardingStock: spentStock,
        spec,
        flying: true,
        flyT: 0,
        flyDur: 0.12,
        shoulder: slot.support,
        flyFromX: startX,
        flyFromY: startY,
        flyToX: _mx(-TRAIN.halfW - 44, _mn(TRAIN.halfW + 52, slot.x)),
        flyToY: _mx(-430, _mn(-22, slot.y)),
        p0: { x: startX, y: startY, ox: startX, oy: startY },
        p1: { x: startX, y: startY - spec.bone, ox: startX, oy: startY - spec.bone },
        grips: [],
        onSideWall: false,
        onUnderCarriage: false,
        airTime: 0,
        airSpin: 0,
        lastAng: null,
        basketCount: 0,
        fallen: false,
        bridgeRun: null, returning: false, returnContact: false,
        screamed: false,
        perfect: false,
        strainMax: 0,
        mood: 'happy',
        tiltHint: angleHint,
      });
      batchIds.push(pid);
      this.spawnedTotal++;
      this._indexDirty = true;
      launched++;
      launchedScore += spec.scoreWeight;
    }

    if (launched > 0) {
      this.lastLaunchTime = this.time || 0;
      this.undoStack.push({ ids: batchIds, waveSize: launched, draftSnap, spentCoins, preState });
      if (this.undoStack.length > 24) this.undoStack.shift();
      this._ep({ type: 'launch', count: launched, score: launchedScore, x: cx, y: cy, perfect: false, spentCoins, cardMod: this.people[this.people.length - 1]?.cardMod || null });

      this.coinPopTimer = 0.28;
      if (Array.isArray(this.runCards) && this.runCards.length) {
        const curSlot = this.runCards[this.activeSlotIdx];
        if (!curSlot || !this.canDeploySlot(this.activeSlotIdx)) {
          const nextIdx = this.runCards.findIndex((_, i) => this.canDeploySlot(i));
          const fallbackIdx = curSlot && curSlot.stock <= 0 ? this.runCards.findIndex((s) => s.stock > 0) : -1;
          const pickIdx = nextIdx >= 0 ? nextIdx : fallbackIdx;
          if (pickIdx >= 0 && pickIdx !== this.activeSlotIdx) {
            this.activeSlotIdx = pickIdx;
            this._squadFilter = this.runCards[pickIdx].typeId;
            this._ep({ type: 'autoSwitch', typeId: this._squadFilter, cardId: this.runCards[pickIdx].cardId });
          }
        }
      } else if (this.squadFilter && this.squadFilter !== 'mix' && (this.getStock(this.squadFilter) <= 0 || !this.canDeploy(this.squadFilter))) {
        const unlocked = (this.level && this.level.unlockedTypes) || ['thin'];
        const nextAvail = unlocked.find((id) => this.canDeploy(id)) || (this.getStock(this.squadFilter) <= 0 ? unlocked.find((id) => this.getStock(id) > 0) : null);
        if (nextAvail && nextAvail !== this.squadFilter) {
          this._squadFilter = nextAvail;
          this._ep({ type: 'autoSwitch', typeId: nextAvail });
        }
      }
      if (this.poolTotal() === 0 && !this.poolDepletedNotified) {
        this.poolDepletedNotified = true;
        this._ep({ type: 'poolEmpty' });
      }
    }
    return launched;
  }

  depart() {
    if (!this.isBoardingPhase() || this.grabbedPerson) return false;
    const isWaystation = this.phase === 'waystation';
    if (!isWaystation && this.onBoardCount() === 0) {
      this._ep({ type: 'needPeople' });
      return false;
    }
    for (const p of this.stationLine) this.refundCrew(p);
    this.stationLine.length = 0;
    for (const p of this.people) {
      if (p.flying) this.finishFly(p);
      if (onTrain(p)) {
        if (!isWaystation || p.boardingLayer == null) p.boardingLayer = this.passengerLayer(p);
        p.stackTier = _mx(p.stackTier || 1, this.getStackTierAtY(_mx(p.p0.y, p.p1.y)));
        p.inVipZone = this.isInVipZone(p.p0.x, _mx(p.p0.y, p.p1.y));
      }
    }
    this.departCount = this.onBoardCount();
    if (!this.level.referenceScore) this.departureEstimate = this.lineupHighEstimate();
    const st = this.massStats(this._stepStats);
    this.peakHeight = _mx(this.peakHeight, st.maxHeight);
    if (!isWaystation) {
      this.balancedStart = this.departCount >= 2 && _ab(st.norm || 0) <= 0.24;
    }
    this.evaluateSynergies({ emit: false });
    this.perfectJumpCount = 0;
    if (isWaystation) {
      if (this.activeWaystation) this.activeWaystation.state = 'done';
      this.activeWaystation = null;
      this.phase = 'running';
      this.undoStack.length = 0;
      this.lastLaunchTime = this.time || 0;
      this._ep({ type: 'waystationDepart', count: this.departCount, score: this.onBoardScore() });
      return true;
    }
    this.captureDepartSnapshot();
    this.phase = 'running';
    this.undoStack.length = 0;
    this.lastLaunchTime = this.time || 0;
    this._ep({ type: 'depart', count: this.departCount, score: this.onBoardScore(), balancedStart: Boolean(this.balancedStart) });
    return true;
  }

  finishFly(p) {
    p.flying = false;
    let nearDoor = false;
    if (p.spec.sideCling && p.flyToY > TRAIN.roofY + 8 && p.flyToY < TRAIN.floorY - 6) {
      for (let i = 0; i < DOOR_BAR_XS.length; i++) {
        if (_ab(p.flyToX - DOOR_BAR_XS[i]) <= 58) { nearDoor = true; break; }
      }
    }
    // 隐藏「我应该在车底」彩蛋位：点在车底两轮组之间可直接扒在车底盘！
    const underCar = !nearDoor && p.flyToY >= -52 && _ab(p.flyToX) <= 108;
    p.onSideWall = nearDoor;
    p.onUnderCarriage = underCar;

    if (underCar) {
      const ux = _mx(-78, _mn(78, p.flyToX));
      const uy = TRAIN.floorY + 6;
      const halfB = _mn(18, p.spec.bone * 0.45);
      p.p0.x = ux - halfB; p.p0.y = uy;
      p.p1.x = ux + halfB; p.p1.y = uy;
      p.p0.ox = p.p0.x; p.p0.oy = p.p0.y;
      p.p1.ox = p.p1.x; p.p1.oy = p.p1.y;
      this.attachInitialGrips(p);
      this._ep({
        type: 'grab', x: ux, y: uy, grips: p.grips.length,
        typeId: p.typeId, onSideWall: false, onUnderCarriage: true, scoreWeight: p.spec.scoreWeight,
      });
      return;
    }

    const safe = nearDoor
      ? { x: p.flyToX, y: p.flyToY }
      : this.pushOutOfTrain(p.flyToX, p.flyToY, p.spec.r0);

    p.p0.x = safe.x;
    p.p0.y = safe.y;
    p.p1.x = safe.x + (p.tiltHint || 0) * 6;
    p.p1.y = safe.y - p.spec.bone;
    // 去掉隐形节拍随机差速，保持每次落手物理手感 100% 稳定可预期
    p.p0.ox = p.p0.x;
    p.p0.oy = p.p0.y - 0.22;
    p.p1.ox = p.p1.x;
    p.p1.oy = p.p1.y - 0.22;

    this.attachInitialGrips(p);
    const support = this.syncPeopleIndex().get(p.shoulder);
    if (support && onTrain(support)) {
      p.grips = [{ kind: 'shoulder', targetId: support.id, myPart: 0, targetPart: 1, side: support.grips.find(g => g.kind === 'shoulder')?.side || (support.p0.x > 0 ? -1 : 1), restLen: 3, strain: 0, breakT: 0 }];
    }
    p.shoulder = null;
    this.evaluateLegoPlacement(p);
    this._ep({
      type: 'grab',
      x: safe.x,
      y: safe.y,
      grips: p.grips.length,
      typeId: p.typeId,
      onSideWall: nearDoor,
      scoreWeight: p.spec.scoreWeight,
      legoTag: p.legoTag || '',
      tabooTag: p.tabooTag || '',
    });
    this.evaluateSynergies({ emit: true });
  }

  /** 评估角色落座时的「乐高卡扣咬合技巧」与「摆放禁忌」正负反馈 */
  evaluateLegoPlacement(p) {
    p.snapTimer = 0.38;
    p.legoTag = '';
    p.tabooTag = '';
    p.isBaseLocked = false;
    p.isDoorHook = false;
    p.isCrossBridge = false;
    p.isEdgeGuard = false;
    p.isVipLocked = false;
    p.isParkourReady = false;
    const byId = this.syncPeopleIndex();

    if (p.typeId === _T1) {
      // 胖叔技巧：底层千斤顶 vs 禁忌：高处压塌瘦猴
      let crushedThin = null;
      for (let i = 0; i < this.people.length; i++) {
        const o = this.people[i];
        if (o.id === p.id || o.fallen || o.flying || o.onSideWall) continue;
        if ((o.typeId === _T0 || o.typeId === _T3) && o.p0.y > p.p0.y + 10 && _ab(o.p0.x - p.p0.x) < 34) {
          crushedThin = o;
          break;
        }
      }
      if (crushedThin && p.p0.y < TRAIN.roofY - 34) {
        p.tabooTag = 'TOO HEAVY ON TOP!';
        crushedThin.strainMax = _mx(crushedThin.strainMax, 0.88);
        this._ep({
          type: 'legoTaboo',
          typeId: 'fat',
          text: 'TOO HEAVY ON TOP!',
          x: p.p0.x,
          y: p.p1.y - 14,
        });
      } else if (p.p0.y >= TRAIN.roofY - 36) {
        p.isBaseLocked = true;
        p.legoTag = p.p0.x >= 95 ? 'FRONT ANCHOR!' : 'BASE LOCKED!';
        this.legoSnapCount = (this.legoSnapCount || 0) + 1;
      }
    } else if (p.typeId === _S4) {
      if (p.onSideWall) {
        p.isDoorHook = true;
        p.legoTag = 'DOOR GRIP!';
        this.legoSnapCount = (this.legoSnapCount || 0) + 1;
      } else if (_ab(p.p0.x) < 105 && p.p0.y >= TRAIN.roofY - 45) {
        p.tabooTag = 'TRY THE DOORS!';
        this._ep({
          type: 'legoTaboo',
          typeId: 'acrobat',
          text: 'TRY THE DOORS!',
          x: p.p0.x,
          y: p.p1.y - 14,
        });
      }
    } else if (p.typeId === _T2) {
      let minGripX = p.p0.x;
      let maxGripX = p.p0.x;
      for (let gi = 0; gi < p.grips.length; gi++) {
        const g = p.grips[gi];
        if (g.kind === 'anchor') {
          minGripX = _mn(minGripX, g.anchor.x);
          maxGripX = _mx(maxGripX, g.anchor.x);
        } else {
          const t = byId.get(g.targetId);
          if (t) {
            minGripX = _mn(minGripX, t.p0.x);
            maxGripX = _mx(maxGripX, t.p0.x);
          }
        }
      }
      const gap = this.level && this.level.roofGap;
      const bridgesGap = Boolean(gap && p.p0.x >= gap.minX - 24 && p.p0.x <= gap.maxX + 24);
      if (maxGripX - minGripX >= 36 || bridgesGap || p.grips.length >= 2) {
        p.isCrossBridge = true;
        p.legoTag = bridgesGap ? 'GAP BRIDGED!' : 'CABLE LOCKED!';
        this.legoSnapCount = (this.legoSnapCount || 0) + 1;
      }
    } else if (p.typeId === _S5) {
      if (_ab(p.p0.x) >= 120) {
        p.isEdgeGuard = true;
        p.legoTag = p.p0.x > 0 ? 'FRONT NET READY!' : 'TAIL NET READY!';
        this.legoSnapCount = (this.legoSnapCount || 0) + 1;
      } else {
        let hasLeft = false;
        let hasRight = false;
        for (let i = 0; i < this.people.length; i++) {
          const o = this.people[i];
          if (o.id === p.id || o.fallen || o.flying || o.onSideWall) continue;
          if (o.p0.x < p.p0.x - 24) hasLeft = true;
          if (o.p0.x > p.p0.x + 24) hasRight = true;
        }
        if (hasLeft && hasRight && _ab(p.p0.x) < 75) {
          p.tabooTag = 'PLACE AT EDGES!';
          this._ep({
            type: 'legoTaboo',
            typeId: 'auntie',
            text: 'PLACE AT FRONT OR TAIL!',
            x: p.p0.x,
            y: p.p1.y - 14,
          });
        } else {
          p.legoTag = 'TWIN PANS READY!';
        }
      }
    } else if (p.typeId === _T3) {
      let onFat = false;
      let leftGuard = false;
      let rightGuard = false;
      for (let i = 0; i < this.people.length; i++) {
        const o = this.people[i];
        if (o.id === p.id || o.fallen || o.flying || o.onSideWall) continue;
        if (o.typeId === _T1 && _hy(o.p1.x - p.p0.x, o.p1.y - p.p0.y) <= 46) onFat = true;
        if (o.p0.x < p.p0.x - 12 && _ab(o.p0.y - p.p0.y) < 48) leftGuard = true;
        if (o.p0.x > p.p0.x + 12 && _ab(o.p0.y - p.p0.y) < 48) rightGuard = true;
      }
      if (onFat || (leftGuard && rightGuard)) {
        p.isVipLocked = true;
        p.legoTag = onFat ? 'ROYAL THRONE!' : 'GUARDED VIP!';
        this.legoSnapCount = (this.legoSnapCount || 0) + 1;
        for (let i = 0; i < this.people.length; i++) {
          const o = this.people[i];
          if (o.id === p.id || o.fallen || o.flying || o.onSideWall) continue;
          const d = _hy(o.p1.x - p.p0.x, o.p1.y - p.p0.y);
          if (d <= 54 && o.grips.length < o.spec.maxGrips + 1) {
            p.grips.push({
              kind: 'person',
              targetId: o.id,
              targetPart: 1,
              myPart: 0,
              restLen: _mx(12, d * 0.85),
              strain: 0,
              breakT: 0,
            });
            break;
          }
        }
      } else if (p.p0.x >= 145 && !rightGuard && p.p0.y >= TRAIN.roofY - 30) {
        p.tabooTag = 'SLIPPERY EDGE!';
        this._ep({
          type: 'legoTaboo',
          typeId: 'vip',
          text: 'TOO SLIPPERY HERE!',
          x: p.p0.x,
          y: p.p1.y - 14,
        });
      }
    } else if (p.typeId === _T0) {
      if (p.p0.y < TRAIN.roofY - 34) {
        p.isParkourReady = true;
        p.legoTag = 'PARKOUR READY!';
      }
    }

    if (p.legoTag) {
      this._ep({
        type: 'legoSnap',
        typeId: p.typeId,
        tag: p.legoTag,
        x: p.p0.x,
        y: p.p1.y - 10,
      });
    }
  }

  attachInitialGrips(p) {
    const spec = p.spec;
    const cands = [];
    const gap = this.level && this.level.roofGap;

    for (let i = 0; i < TRAIN_ANCHORS.length; i++) {
      const a = TRAIN_ANCHORS[i];
      if (a.kind === 'door' && !spec.sideCling) continue;
      if (a.kind === 'under' && !p.onUnderCarriage) continue;
      if (p.onUnderCarriage && a.kind !== 'under') continue;
      if (p.onSideWall && a.kind !== 'door') continue;
      // 车顶通风天窗断口区无车顶锚点，倒逼玩家用竹竿跨缝拉索！
      if (gap && a.kind === 'roof' && a.x >= gap.minX && a.x <= gap.maxX) continue;
      const d0 = _hy(a.x - p.p0.x, a.y - p.p0.y);
      const d1 = _hy(a.x - p.p1.x, a.y - p.p1.y);
      const bestD = _mn(d0, d1);
      const reach = p.onUnderCarriage ? 115 : ((a.kind === 'door' && spec.sideCling) ? 88 : spec.gripRange * 1.15);
      if (bestD <= reach) {
        cands.push({
          priority: a.kind === 'door' || a.kind === 'under' ? bestD * 0.4 : bestD * 0.72,
          grip: {
            kind: 'anchor',
            anchor: a,
            myPart: d0 <= d1 ? 0 : 1,
            restLen: _mx(8, bestD * 0.88),
            strain: 0,
            breakT: 0,
          },
        });
      }
    }

    if (!p.onSideWall && !p.onUnderCarriage) {
      for (let i = 0; i < this.people.length; i++) {
        const o = this.people[i];
        if (o.id === p.id || o.flying || !onTrain(o) || o.onSideWall) continue;
        const d00 = _hy(o.p0.x - p.p0.x, o.p0.y - p.p0.y);
        const d01 = _hy(o.p1.x - p.p0.x, o.p1.y - p.p0.y);
        const d11 = _hy(o.p1.x - p.p1.x, o.p1.y - p.p1.y);
        const minD = _mn(d00, d01, d11);
        const reach = spec.gripRange + o.spec.r0;
        if (minD <= reach) {
          let myPart = 0;
          let targetPart = 1;
          if (minD === d00) { myPart = 0; targetPart = 0; }
          else if (minD === d11) { myPart = 1; targetPart = 1; }
          const fatBonus = o.typeId === _T1 ? 0.62 : 1.0;
          const tallSideBonus = (p.typeId === _T2 && _ab(o.p0.x - p.p0.x) > 22) ? 0.72 : 1.0;
          cands.push({
            priority: minD * fatBonus * tallSideBonus,
            grip: {
              kind: 'person',
              targetId: o.id,
              targetPart,
              myPart,
              restLen: _mx(12, minD * 0.90),
              strain: 0,
              breakT: 0,
            },
          });
        }
      }
    }

    cands.sort((a, b) => a.priority - b.priority);
    const usedAnchors = new Set();
    const usedPeople = new Set();
    for (let i = 0; i < cands.length; i++) {
      if (p.grips.length >= spec.maxGrips) break;
      const g = cands[i].grip;
      if (g.kind === 'anchor') {
        if (usedAnchors.has(g.anchor.id)) continue;
        usedAnchors.add(g.anchor.id);
      } else {
        if (usedPeople.has(g.targetId)) continue;
        usedPeople.add(g.targetId);
      }
      p.grips.push(g);
    }

    if (spec.anchorBothEnds && p.grips.length === 1 && cands.length > 1) {
      const g2 = { ...cands[0].grip, myPart: 1 - p.grips[0].myPart };
      p.grips.push(g2);
    }
  }

  pushOutOfTrain(x, y, r, out = {}) {
    this._projectionInput.x = x; this._projectionInput.y = y;
    this._projectionSpec.r0 = r;
    return projectTrainSurface(this._projectionInput, this._projectionSpec, 0, out);
  }

  onBoardCount() {
    let n = 0;
    for (let i = 0; i < this.people.length; i++) {
      if (onTrain(this.people[i])) n++;
    }
    return n;
  }

  /** 计分（VIP 老板 1 人顶 3 分，其余 1 人 1 分） */
  onBoardScore() {
    let s = 0;
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (onTrain(p)) s += p.spec.scoreWeight;
    }
    return s;
  }

  /** Balatro-style deterministic Chips × Mult engine + Auto Build Hand + Live Skill Mult */
  computeBalatroScore(extraChips = 0) {
    const alive = [];
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (onTrain(p)) alive.push(p);
    }
    alive.sort((a, b) => a.p0.x - b.p0.x);
    let chips = _mx(0, extraChips || 0);
    let mult = 1.0;
    let pairCount = 0;
    let maxRun = 1; let curRun = 1;
    let hasL2 = false; let hasL3 = false;
    let hasKing = false; let hasSumo = false; let doorCnt = 0;
    const roleSet = new Set();
    const steps = [];
    for (let i = 0; i < alive.length; i++) {
      const p = alive[i];
      const st = this._st(p);
      if (st === 2) hasL2 = true;
      if (st >= 3) hasL3 = true;
      if (p.typeId === _T3) hasKing = true;
      if (p.typeId === _T1) hasSumo = true;
      if (p.onSideWall) doorCnt++;
      roleSet.add(p.typeId);

      const lvC = (p.cardLv || 1) >= 5 ? 2 : ((p.cardLv || 1) >= 3 ? 1 : 0);
      const pId = this.trainTierObj?.powerId || '';
      const aeroC = (pId === 'aeroShield' && p.p0.x >= 0) ? 1 : 0;
      const baseC = (p.spec.scoreWeight || 1) + (st >= 3 ? 2 : (st === 2 ? 1 : 0)) + lvC + aeroC;
      let mAdd = (st >= 3 ? 0.35 : (st === 2 ? 0.15 : 0)) + (pId === 'steamBrace' && st >= 2 ? 0.20 : 0) + (pId === 'autoDoor' && p.onSideWall ? 0.25 : 0);
      if (i > 0 && alive[i - 1].typeId === p.typeId && _ab(p.p0.x - alive[i - 1].p0.x) <= 72) {
        curRun++;
        if (curRun > maxRun) maxRun = curRun;
        if (pairCount < 6) { mAdd += 0.10; pairCount++; }
      } else {
        curRun = 1;
      }
      if ((p.cardLv || 1) >= 5) mAdd += 0.25;
      else if ((p.cardLv || 1) >= 4) mAdd += 0.15;
      else if ((p.cardLv || 1) >= 3) mAdd += 0.10;

      let mX = 1;
      if (p.typeId === _T3 && alive.length >= 2) {
        const hasGuard = alive.some((o) => o !== p && _hy(o.p0.x - p.p0.x, o.p0.y - p.p0.y) <= 95);
        if (hasGuard) mX = pId === 'magField' ? 1.50 : 1.25;
      }
      chips += baseC;
      mult = (mult + mAdd) * mX;
      steps.push({
        id: p.id, x: p.p0.x, y: p.p1.y, typeId: p.typeId,
        chipAdd: baseC, multAdd: Number(mAdd.toFixed(2)), multX: mX, tier: st,
        runChips: chips, runMult: Number(mult.toFixed(2)),
      });
    }

    // Auto-detect Balatro Roof Build Hand (highest-tier pattern grants bonus mult!)
    let hand = null;
    if (hasKing && hasSumo && alive.length >= 4) {
      mult *= 1.30;
      hand = { id: 'royal', en: 'ROYAL COURT ×1.3', zh: '皇家卫队 ×1.3', col: '#FACC15' };
    } else if (hasL3 && hasL2) {
      mult *= 1.25;
      hand = { id: 'pyramid', en: 'PYRAMID ×1.25', zh: '三层金字塔 ×1.25', col: '#F97316' };
    } else if (roleSet.size >= 4) {
      mult += 0.40;
      hand = { id: 'allstar', en: 'ALL-STAR +0.4×', zh: '全明星 +0.4×', col: '#C084FC' };
    } else if (maxRun >= 3) {
      mult += 0.25;
      hand = { id: 'trio', en: 'TRIO +0.25×', zh: '三连阵 +0.25×', col: '#38BDF8' };
    } else if (doorCnt >= 2) {
      mult += 0.25;
      hand = { id: 'doors', en: 'DOOR SQUAD +0.25×', zh: '外挂小队 +0.25×', col: '#22C55E' };
    }

    // Live Skill Actions feed directly into Mult (+0.15x per feat, capped at +0.60x)
    const skillFeats = (this.closeCallCount || 0) + (this.bridgeRunCount || 0) + (this.basketCatchCount || 0) + (this.perfectJumpCount || 0);
    const airB = (this.trainTierObj?.powerId === 'nimble' && (this.bridgeRunCount > 0 || this.perfectJumpCount > 0)) ? 0.10 : 0;
    const skillMult = _mn(0.70, skillFeats * 0.15 + airB);
    mult += skillMult;

    const cleanMult = Number(mult.toFixed(2));
    return { chips, mult: cleanMult, total: _rd(chips * cleanMult), hand, skillMult, steps };
  }

  passengerLayer(rider) {
    const byId = this.syncPeopleIndex();
    let layer = 1;
    while (rider && layer < this.people.length) {
      const grip = rider.grips.find(g => g.kind === 'shoulder');
      const support = grip && byId.get(grip.targetId);
      if (!support || !onTrain(support) || support.grabbed) break;
      layer++;
      rider = support;
    }
    return layer;
  }

  stationScore() {
    const layers = [0, 0, 0, 0, 0];
    const byId = this.syncPeopleIndex();
    const stackedBases = new Set();
    let kingBonus = 0;
    let sumoCount = 0;
    const harshRoute = Boolean((this.level?.winds || []).length || this.level?.icyRoof);
    for (const rider of this.people) {
      if (!onTrain(rider) || rider.flying || rider.grabbed) continue;
      const layer = rider.boardingLayer ?? (this.isBoardingPhase() ? this.passengerLayer(rider) : 1);
      while (layers.length < layer) layers.push(0);
      layers[layer - 1]++;
      if (rider.typeId === _T3) {
        // King adds +50% layer bonus on arrival (+5 extra on royalBonus routes).
        kingBonus += Math.ceil(layerPoints(layer) * 0.5) + (this.level?.royalBonus ? 5 : 0);
      } else if (rider.typeId === _T1 && !rider.onSideWall) {
        sumoCount++;
      }
      const sh = rider.grips.find(g => g.kind === 'shoulder');
      if (sh && byId.has(sh.targetId)) stackedBases.add(sh.targetId);
    }
    let sumoBonus = 0;
    if (sumoCount > 0) {
      for (const rider of this.people) {
        if (!onTrain(rider) || rider.flying || rider.grabbed || rider.onSideWall || rider.typeId !== _T1) continue;
        // Sumo earns +5 anchor/escort bonus (capped at +10) when supporting a tower OR shielding a windy/icy route.
        if (stackedBases.has(rider.id) || (harshRoute && this.onBoardCount() >= 2)) sumoBonus = _mn(10, sumoBonus + 5);
      }
    }
    const maxSkyBridges = (this.level?.tunnels || []).filter(t => t.walkableDeck).length || 1;
    const skywalkBonus = _mn(maxSkyBridges, this.bridgeRunCount || 0) * 5;
    const roleBonus = kingBonus + sumoBonus + skywalkBonus;
    const crew = layers.reduce((sum, count, index) => sum + count * layerPoints(index + 1), 0);
    let rawGold = 0, routeMax = 0, routeCoins = 0, bonusCoins = 0;
    for (const ring of this.skyRings) {
      const bonus = ring.kind === 'gold';
      if (!bonus) routeMax++;
      if (!ring.collected || ring.carrier || ring.lost) continue;
      if (bonus) bonusCoins++; else routeCoins++;
      rawGold += COIN_TYPES[ring.coinType || 'regular'].points;
    }
    const mail = this.mail?.state === 'delivered' ? MAIL_SCORE : 0;
    const hitchhiker = this.hitchhikerScore || 0;
    const skill = _mn(10, (this.closeCallCount || 0) * 2 + (this.hairlineCount || 0) * 3 + (this.perfectStop ? 3 : 0));
    const combo = this.level.isEndless ? Math.min(15, Math.round((this.computeBalatroScore().mult - 1) * 3)) : 0;
    const other = crew + roleBonus + mail + hitchhiker + skill + combo;
    const gold = Math.min(rawGold, coinScoreLimit(other));
    return {
      layers, crew, roleBonus, kingBonus, sumoBonus, skywalkBonus,
      gold, rawGold, routeMax, routeCoins, bonusCoins, mail, hitchhiker, skill, combo,
      total: other + gold,
    };
  }

  lineupHighEstimate() {
    const score = this.stationScore();
    const tier = score.layers.findLastIndex(count => count > 0) + 1;
    const rawGold = this.skyRings.reduce((sum, r) => sum + (r.tier && r.tier <= tier ? COIN_TYPES[r.coinType].points : 0), 0);
    const other = score.crew + score.roleBonus + (tier >= 2 && this.mail ? MAIL_SCORE : 0) + score.hitchhiker + score.skill + score.combo;
    return other + Math.min(rawGold, coinScoreLimit(other));
  }

  rankOf(score) {
    const t = this.level.targets;
    if (score >= t[3]) return { name: 'SS', idx: 4 };
    if (score >= t[2]) return { name: 'S', idx: 3 };
    if (score >= t[1]) return { name: 'A', idx: 2 };
    if (score >= t[0]) return { name: 'B', idx: 1 };
    return { name: 'C', idx: 0 };
  }

  /** 距离下一段位还差几分（用于结算痛点提示） */
  nextRankGap(score) {
    const labels = ['B', 'A', 'S', 'SS'];
    const t = this.level.targets;
    for (let i = 0; i < 4; i++) {
      if (score < t[i]) return { label: labels[i], need: t[i] - score, target: t[i] };
    }
    return null;
  }

  massStats(out = {}) {
    let totalMass = 0;
    let momentX = 0;
    let maxHeight = 0;
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (!onTrain(p) || p.flying) continue;
      const m = p.spec.mass;
      const cx = (p.p0.x + p.p1.x) * 0.5;
      totalMass += m;
      momentX += cx * m;
      const h = TRAIN.roofY - _mn(p.p0.y, p.p1.y);
      if (h > maxHeight) maxHeight = h;
    }
    const comX = totalMass > 0 ? momentX / totalMass : 0;
    const norm = _mx(-1, _mn(1, comX / TRAIN.halfW));
    out.totalMass = totalMass; out.comX = comX; out.norm = norm; out.maxHeight = maxHeight;
    return out;
  }

  step(dt = DT) {
    this.time += dt;
    this.bpm = this.phase === _S0
      ? 106 + 44 * _mn(1, this.speed / _mx(1, this.level.maxSpeed))
      : 104;
    const prevBeat = this.beatPhase;
    this.beatPhase = (this.beatPhase + dt * (this.bpm / 60)) % 1;
    if (this.beatPhase < prevBeat) {
      this.railTick++;
      this._ep({ type: 'beat', tick: this.railTick, running: this.phase === _S0 });
    }

    if (this.isBoardingPhase()) {
      // 去掉无谓的装车倒计时焦虑，让玩家自由策略布阵，满意后随时点发车；同时驱动站台排队队伍往前补位！
      this.speed = 0; this.accelX = 0; this.bumpAccY = 0; this.braking = false;
      this.activeWind = null; this.windAlert = null; this.midStopAlert = null;
      if (this.coinPopTimer > 0) this.coinPopTimer = _mx(0, this.coinPopTimer - dt);
      if (this.shopLvUpTimer > 0) this.shopLvUpTimer = _mx(0, this.shopLvUpTimer - dt);
    } else if (this.phase === _S0) {
      this.stepTrainMotion(dt);
    } else if (this.phase === _S3) {
      this.speed *= Math.exp(-8 * dt);
      this.accelX = 0; this.bumpAccY = 0; this.braking = false;
      this.activeWind = null; this.windAlert = null; this.midStopAlert = null;
      this.settleTime += dt;
    }

    const freeEnergy = this.hasPerk('energyDrink');
    const staminaScale = 1 + this.upgrades.staminaBoost;
    const activeCrouch = this.phase === _S0 && this.crouching && (freeEnergy || this.stamina > 0.04);
    if (this._basketFullCooldown > 0) this._basketFullCooldown = _mx(0, this._basketFullCooldown - dt);
    if (this.jumpCooldown > 0) this.jumpCooldown = _mx(0, this.jumpCooldown - dt);
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = _mx(0, this.jumpBufferTimer - dt);
      if (this.jumpCooldown <= 0 && this.phase === _S0) { this.jumpBufferTimer = 0; this.triggerJump(); }
    }
    this._synTimer -= dt;
    if (this._synTimer <= 0) { this._synTimer = 0.3; this.evaluateSynergies({ emit: false }); }
    if (this.jumpBoostTimer > 0) this.jumpBoostTimer = _mx(0, this.jumpBoostTimer - dt);
    if (this.jumpAnimTimer > 0) this.jumpAnimTimer = _mx(0, this.jumpAnimTimer - dt);
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (p.snapTimer > 0) p.snapTimer = _mx(0, p.snapTimer - dt);
    }
    if (this.steamBraceTimer > 0) this.steamBraceTimer = _mx(0, this.steamBraceTimer - dt);
    if (activeCrouch) {
      if (!freeEnergy) this.stamina = _mx(0, this.stamina - (dt * 0.30) / staminaScale);
      this.crouchBlend = _mn(1, this.crouchBlend + dt * 12.5);
      this.duckCharge = _mn(1, (this.duckCharge || 0) + dt / 0.42);
      if (this.duckCharge >= 0.95) this.coilWindow = 1.5;
    } else {
      if (this._wasCrouching && this.phase === _S0 && this.trainTierObj?.powerId === 'steamBrace') {
        this.steamBraceTimer = 1.5;
      }
      if (this.phase === _S0 && this.crouching && !freeEnergy && this.stamina <= 0.04 && !this._staminaWasExhausted) {
        this._staminaWasExhausted = true;
        this._ep({ type: 'skillFail', key: 'stamina_empty', x: 0, y: TRAIN.roofY - 60 });
      }
      this.stamina = _mn(1, this.stamina + dt * 0.42 * staminaScale);
      if (this.stamina > 0.25) this._staminaWasExhausted = false;
      this.crouchBlend = _mx(0, this.crouchBlend - dt * 7.2);
      if (this.coilWindow > 0) this.coilWindow = _mx(0, this.coilWindow - dt);
      else this.duckCharge = _mx(0, (this.duckCharge || 0) - dt * 1.4);
    }
    this._wasCrouching = activeCrouch;

    const stats = this.massStats(this._stepStats);
    const massBias = stats.norm * _mn(1.15, stats.totalMass / 18);
    const accelPitch = (this.accelX / 1100) * 0.19;
    const termDive = this.terminalBrakeActive ? ((this.level.terminalBrake && this.level.terminalBrake.noseDive) || 0.14) * 0.62 * (1 - 0.45 * this.crouchBlend) : 0;
    const targetTilt = _mx(-0.46, _mn(0.46, massBias * 0.34 - accelPitch - (this.slopePitch || 0) + termDive));
    this.tiltV += ((targetTilt - this.tilt) * 24 - this.tiltV * 5.8) * dt;
    this.tilt += this.tiltV * dt;

    this.stepPhysics(dt, activeCrouch);
    this.stepMail();
    if (this.bridgeBank) {
      this.bridgeBank.remaining -= dt / 1.2;
      if (this.bridgeBank.remaining <= 0 || this.phase !== _S0 || !this.carriedTowerCoins() ||
        this.terminalBrakeActive || this.activeWind || this.passingAlert || this.hasCliffhanger() ||
        (this.tunnelAlert && this.tunnelAlert.dist < 420)) this.bridgeBank = null;
    }
    const alive = this.onBoardCount();
    const score = this.onBoardScore();
    if (alive > this.peakOnBoard) this.peakOnBoard = alive;
    if (score > this.peakScore) this.peakScore = score;
  }

  /** 到站结算时统计本局「角色技巧与机制高光加分」及「主要折损原因」 */
  computeArrivalBreakdown() {
    this.evaluateSynergies({ emit: false });
    if (this.phase === 'arrived') this.settleTowerCoins();
    const aliveNow = this.onBoardCount();
    this.flawless = this.departCount >= 4 && this.fallenTotal === 0 && aliveNow >= 4;
    const mail = this.mail;
    if (mail?.state === 'aboard' && this.phase === 'arrived') {
      const arrived = this.people.some(p => p.id === mail.carrier && onTrain(p));
      mail.state = arrived && mail.passed === mail.gates.length ? 'delivered' : 'lost';
    }
    this.scoreReceipt = this.stationScore();
    this.mechanicBonusScore = this.scoreReceipt.total - aliveNow;
    this.mechanicBreakdown = [];
    this.finalCount = aliveNow;
    this.finalScore = this.scoreReceipt.total;
    const bs = this.getBountyStatus();
    this.bountyCompleted = Boolean(bs && bs.done && this.rankOf(this.finalScore).idx >= 1);
    this.computeFareReceipt();

    if (this.fallenTotal <= 0) {
      this.lastFailureReason = 'FLAWLESS RUN — ZERO DROPS!';
    } else if (this.tunnelBonkTotal >= 2) {
      const hasWalkable = (this.level.tunnels || []).some((t) => t.walkableDeck);
      this.lastFailureReason = hasWalkable && this.bridgeRunCount === 0
        ? 'TIP: JUMP onto yellow skywalks, HOLD DUCK under black bridges!'
        : 'TIP: Hold [S / ↓] to DUCK before low black bridges!';
    } else if (this.sawWindZone && this.basketCatchCount === 0) {
      this.lastFailureReason = 'TIP: Put SUMO up front to block wind & CHEF at back to catch!';
    } else {
      this.lastFailureReason = 'TIP: Hold DUCK at the finish brake & anchor the front with SUMO!';
    }
  }

  getPassengerFare(p) {
    return ((p && p.cardId && SQUAD_CARDS[p.cardId]?.fare) ?? (p && PASSENGER_META[p.typeId]?.fare) ?? 2) + cardStarFareBonus(p && p.cardLv || 1);
  }

  _worldFareMult() {
    if (this.level.isEndless) {
      return Number((1.2 + _mn(0.8, ((this.level.wave || 1) - 1) * 0.1)).toFixed(1));
    }
    if (this.level.isDaily) return 1.3;
    const w = this.level.world || (this.level.index > 12 ? 3 : this.level.index > 6 ? 2 : 1);
    return w === 3 ? 1.85 : (w === 2 ? 1.4 : 1.0);
  }

  estimatedFare() {
    let passengerFare = 0;
    let overloadFare = 0;
    let vipZoneFare = 0;
    let survivorCount = 0;
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (onTrain(p)) {
        survivorCount++;
        const uf = this.getPassengerFare(p);
        passengerFare += uf;
        const st = this._st(p);
        if (st >= 3) overloadFare += 3;
        else if (st === 2) overloadFare += 1;
        if (this.isPassengerInVipZone(p)) vipZoneFare += _mx(1, _rd(uf * 0.5));
      }
    }
    const ct = this.getContract();
    overloadFare *= (ct.overloadMult || 1);
    const midwayBonus = this.midwayFareBanked || 0;
    const skyRingFare = (this.skyRingFare || 0) + (this.wokFlipFare || 0) + (this.kingShowerFare || 0) + (this.hitchhikerFare || 0) + ((this.clutchSaveFare || 0) + (this.hairlineFare || 0) + (this.feverBonusFare || 0));
    const heldCoins = this.carriedTowerCoins();
    if (survivorCount <= 0 && midwayBonus <= 0 && skyRingFare + heldCoins <= 0) return 0;
    const synergyBonus = (this.activeSynergies?.length || 0) * 4;
    const peakMult = this.getComboMult(_mx(this.peakCombo || 0, this.comboCount || 0));
    const rescueRaw = _mn(20, (
      (this.basketCatchCount || 0)
      + (this.doorRescueCount || 0)
      + (this.tallRescueCount || 0)
      + (this.bridgeRunCount || 0)
      + (this.closeCallCount || 0)
      + (this.perfectJumpCount || 0)
    ) * 2);
    const rescueBonus = _rd(rescueRaw * peakMult);
    const worldMult = this._worldFareMult();
    const flawlessNow = this.phase === _S0 && this.departCount >= 4 && this.fallenTotal === 0 && survivorCount >= 4;
    const flawlessBonus = flawlessNow ? _mx(3, _rd(passengerFare * 0.20)) : 0;
    const contractBonus = (ct.noDropBonus > 0 && flawlessNow) ? ct.noDropBonus : 0;
    const banked = this.bankedRouteCoins();
    const rawSubtotal = passengerFare + overloadFare + vipZoneFare + skyRingFare - banked + synergyBonus + rescueBonus + flawlessBonus;
    return (survivorCount > 0 ? _mx(4, _rd(rawSubtotal * worldMult * ct.fareMult)) : skyRingFare - banked) + banked + heldCoins + midwayBonus + contractBonus;
  }

  computeFareReceipt() {
    const groups = new Map();
    let passengerFare = 0;
    let overloadFare = 0;
    let vipZoneFare = 0;
    let survivorCount = 0;
    let lostCount = 0;
    let lostFare = 0;

    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      const unitFare = this.getPassengerFare(p);
      if (onTrain(p)) {
        survivorCount++;
        passengerFare += unitFare;
        const st = this._st(p);
        if (st >= 3) overloadFare += 3;
        else if (st === 2) overloadFare += 1;
        if (this.isPassengerInVipZone(p)) vipZoneFare += _mx(1, _rd(unitFare * 0.5));
        const key = p.cardId || p.typeId;
        let g = groups.get(key);
        if (!g) {
          g = { cardId: p.cardId || null, typeId: p.typeId, count: 0, unitFare, subtotal: 0 };
          groups.set(key, g);
        }
        g.count++;
        g.subtotal += unitFare;
      } else if (p.fallen) {
        lostCount++;
        lostFare += unitFare;
      }
    }

    const items = [...groups.values()].sort((a, b) => b.subtotal - a.subtotal || b.unitFare - a.unitFare);
    const synergyBonus = (this.activeSynergies?.length || 0) * 4;
    const peakCombo = _mx(this.peakCombo || 0, this.comboCount || 0);
    const comboMult = this.getComboMult(peakCombo);
    const rescueRaw = _mn(20, (
      (this.basketCatchCount || 0)
      + (this.doorRescueCount || 0)
      + (this.tallRescueCount || 0)
      + (this.bridgeRunCount || 0)
      + (this.closeCallCount || 0)
      + (this.perfectJumpCount || 0)
    ) * 2);
    const rescueBonus = _rd(rescueRaw * comboMult);
    const skyRingFare = (this.skyRingFare || 0) + (this.wokFlipFare || 0) + (this.kingShowerFare || 0) + (this.hitchhikerFare || 0) + ((this.clutchSaveFare || 0) + (this.hairlineFare || 0) + (this.feverBonusFare || 0));
    const ct = this.getContract();
    overloadFare *= (ct.overloadMult || 1);
    const flawless = this.departCount >= 4 && this.fallenTotal === 0 && survivorCount >= 4;
    const flawlessBonus = flawless ? _mx(3, _rd(passengerFare * 0.20)) : 0;
    const contractBonus = (ct.noDropBonus > 0 && flawless) ? ct.noDropBonus : 0;
    const bountyBonus = this.bountyCompleted ? ((this.bounty && this.bounty.reward) || 25) : 0;
    const worldMult = this._worldFareMult();
    const midwayBonus = this.midwayFareBanked || 0;
    const routeGold = this.bankedRouteCoins();
    const rawSubtotal = passengerFare + overloadFare + vipZoneFare + skyRingFare - routeGold + synergyBonus + rescueBonus + flawlessBonus;
    const baseTotal = (survivorCount > 0 ? _mx(4, _rd(rawSubtotal * worldMult * ct.fareMult)) : 4 + skyRingFare - routeGold) + routeGold + midwayBonus + contractBonus + bountyBonus;
    this.fareReceipt = {
      items,
      survivorCount,
      passengerFare,
      overloadFare,
      vipZoneFare,
      skyRingFare,
      skyRingsCollected: this.skyRingsCollected || 0,
      towerCoinsLost: this.skyRings.filter(r => r.lost).length,
      towerCoinsBanked: this.bankedTowerCoins(),
      routeCoinsBanked: routeGold,
      peakCombo,
      comboMult,
      synergyBonus,
      rescueBonus,
      flawless,
      flawlessBonus,
      contractId: ct.id,
      contractBonus,
      bountyBonus,
      bountyDone: Boolean(this.bountyCompleted),
      midwayBonus,
      worldMult,
      baseTotal,
      lostCount,
      lostFare,
    };
    return this.fareReceipt;
  }

  stepTrainMotion(dt) {
    const lv = this.level;
    const rem = lv.distance - this.trainX;

    // 1) 中途停靠站点与信号灯检测
    let midStopBraking = false;
    let midStopHolding = false;
    let msAlert = null;
    const stopWarnDist = _mx(820, this.speed * 1.85);
    for (let i = 0; i < this.midStopStates.length; i++) {
      const ms = this.midStopStates[i];
      if (ms.state === 'done' || ms.state === 'boarding') continue;
      const distToStop = ms.x - this.trainX;
      if (ms.boarding && !ms.requested) {
        if (distToStop <= 0) {
          ms.state = 'done';
          this._ep({ type: 'waystationPass', banked: this.bankWaystation() });
        }
        continue;
      }
      if (distToStop < stopWarnDist && distToStop > -120) {
        this._stopInfo.label = ms.label;
        this._stopInfo.dist = distToStop;
        this._stopInfo.state = ms.state;
        msAlert = this._stopInfo;
      }
      if (ms.state === 'idle' && distToStop <= ms.len) {
        ms.state = 'braking';
        this._ep({ type: 'midStop', label: ms.label });
      }
      if (ms.state === 'braking') {
        midStopBraking = true;
        if (this.speed <= 32 || distToStop <= 20) {
          if (ms.boarding) {
            ms.state = 'boarding';
            this.activeWaystation = ms;
            this.speed = 0;
            this.accelX = 0;
            this.braking = false;
            this.phase = 'waystation';
            this.midStopAlert = null;
            const banked = this.bankWaystation();
            const budgetGain = this.resupply(ms);
            this._ep({ type: 'waystationArrive', banked, budgetGain });
            return;
          }
          ms.state = 'holding';
          this.speed = 0;
          this.accelX = 0;
        }
      } else if (ms.state === 'holding') {
        midStopHolding = true;
        ms.holdLeft -= dt * 1.35;
        if (ms.holdLeft <= 0) {
          ms.state = 'done';
          this._ep({ type: 'midStopGo' });
        }
      }
    }
    this.midStopAlert = msAlert;

    const tb = lv.terminalBrake;
    const termBrakeSpan = tb ? _mn(tb.dist || 460, 480) : _mn(lv.brakeDist, 360);
    const termWarnSpan = termBrakeSpan + 340;
    if (rem <= termWarnSpan && rem > termBrakeSpan && !this.brakeAlerted) {
      this.brakeAlerted = true;
      this._ep({ type: 'braking', label: (tb && tb.label) || 'TERMINAL BRAKE!' });
    }

    let targetAccel = 0;
    if (midStopHolding) {
      this.braking = false;
      this.terminalBrakeActive = false;
      this.speed = 0;
      this.accelX = 0;
      targetAccel = 0;
    } else if (midStopBraking) {
      this.braking = true;
      this.terminalBrakeActive = false;
      targetAccel = -480;
    } else if (rem <= termBrakeSpan) {
      this.braking = true;
      this.terminalBrakeActive = true;
      if (!this.brakeAlerted) {
        this.brakeAlerted = true;
        this._ep({ type: 'braking', label: (tb && tb.label) || 'TERMINAL BRAKE!' });
      }
      const effBrakeDist = _mx(180, termBrakeSpan);
      const maxDecel = tb && tb.decel ? tb.decel : 520;
      const ratio = _mx(0, _mn(1, rem / effBrakeDist));
      const desiredV = _mx(115, _sq(ratio) * lv.maxSpeed * 0.88);
      targetAccel = _mx(-maxDecel, (desiredV - this.speed) * 7.8);
      if (rem <= 26 || this.speed <= 118) {
        this.trainX = lv.distance;
        this.speed = 0; this.accelX = 0; this.braking = false;
        this.terminalBrakeActive = false;
        this.phase = 'arrived';
        this.settleTime = 0;
        if ((this.crouching || this.crouchBlend > 0.32) && this.onBoardCount() >= 2 && this.fallenTotal === 0) { this.hairlineFare = (this.hairlineFare || 0) + 3; this.perfectStop = true; this._ep({ type: 'perfectStop', bonus: 3 }); }
        this.computeArrivalBreakdown();
        this._ep({
          type: 'arrived',
          count: this.finalCount,
          score: this.finalScore,
          bonus: this.mechanicBonusScore,
          breakdown: this.mechanicBreakdown,
        });
        return;
      }
    } else {
      this.braking = false;
      this.terminalBrakeActive = false;
      const tierSpd = (this.trainTierObj && this.trainTierObj.speedMult) || 1.0;
      const tierAcc = (this.trainTierObj && this.trainTierObj.accelMult) || 1.0;
      const ct = this.getContract();
      const targetV = lv.maxSpeed * tierSpd * (ct.speedMult || 1.0);
      if (this.speed < targetV) {
        const accelMult = this.speed < 120 ? 1.42 : 0.92;
        targetAccel = lv.accel * accelMult * tierAcc * ((ct.speedMult || 1) > 1 ? 1.12 : 1.0);
      } else {
        targetAccel = (targetV - this.speed) * 2.4;
      }
    }

    if (this.feverTimer > 0) this.feverTimer = _mx(0, this.feverTimer - dt);
    if (!midStopHolding) {
      this.accelX += (targetAccel - this.accelX) * _mn(1, dt * 8);
      this.speed = _mx(0, this.speed + this.accelX * dt);
      this.trainX += this.speed * (this.feverTimer > 0 ? 1.16 : 1) * dt;
    }
    this.runTime += dt;
    // 超速冲刺时铁轨颠簸随之放大，并叠加车库减震与 5 阶列车专属减震手感！
    const speedK = _mn(1.35, this.speed / _mx(1, lv.maxSpeed));
    const tierBump = (this.trainTierObj && this.trainTierObj.bumpMult) || 1.0;
    const ctBump = this.getContract().bumpMult || 1.0;
    const bumpMult = _mx(0.42, (1 - this.upgrades.bumpReduce) * tierBump * ctBump * (1 - 0.32 * (this.crouchBlend || 0)));
    const wave = _sn(this.trainX * 0.045) * 0.65 + _sn(this.trainX * 0.11) * 0.35;

    // Close-Call Duck Detection: cleanly ducking under a low black bridge rewards +2 & increments Combo!
    const tuns = lv.tunnels || EMPTY_EVENTS;
    for (let ti = 0; ti < tuns.length; ti++) {
      const tun = tuns[ti];
      if (tun.walkableDeck || this._passedTunnels.has(ti)) continue;
      const trailingEdge = tun.x + tun.len - this.trainX;
      if (trailingEdge < TRAIN.halfW && !this.people.some(p => onTrain(p) && !p.onSideWall && !p.onUnderCarriage &&
        _mn(p.p0.x - p.spec.r0, p.p1.x - p.spec.r1) < trailingEdge + 6)) {
        this._passedTunnels.add(ti);
        if (!this._struckTunnels.has(ti) && (this.crouching || this.crouchBlend > 0.35) && this.onBoardCount() >= 2) {
          if (this.carriedTowerCoins()) {
            const banked = this.settleTowerCoins();
            if (banked) this._ep({ type: 'bridgeBank', count: banked });
          }
          this.closeCallCount++;
          this.stamina = _mn(1, this.stamina + 0.28);
          let topY = TRAIN.roofY;
          for (let j = 0; j < this.people.length; j++) {
            const pj = this.people[j];
            if (!pj.fallen && !pj.onSideWall && pj.p1.y - pj.spec.r1 < topY) topY = pj.p1.y - pj.spec.r1;
          }
          const clr = topY - (tun.clearY || -240);
          if (clr >= -4 && clr <= 18) {
            this.hairlineCount++;
            this.hairlineFare += 5;
            this._ep({ type: 'hairline', bonus: 5, x: 0, y: (tun.clearY || -240) + 10 });
          }
          this.bumpCombo(1);
          this._triggerKingShower();
          this._ep({ type: 'closeCall', bonus: 2, combo: this.comboCount, mult: this.getComboMult(), x: 0, y: TRAIN.roofY - 76 });
        }
      }
    }
    this.stepSkyRings(dt);
    this.stepHitchhikers(dt);
    this.stepPassingTrains(dt);

    // 1.5) 场景机制 A：高架上下斜坡段（上坡车头昂起后滑，下坡车头俯冲前倾加速）
    let curSlope = null;
    let targetSlopePitch = 0;
    const slopes = lv.slopes || EMPTY_EVENTS;
    for (let i = 0; i < slopes.length; i++) {
      const sl = slopes[i];
      if (this.trainX >= sl.x && this.trainX <= sl.x + sl.len) {
        curSlope = sl;
        const u = (this.trainX - sl.x) / _mx(1, sl.len);
        const env = _sn(_mn(1, _mx(0, u)) * _PI);
        targetSlopePitch = (sl.grade || 0) * (0.45 + 0.55 * env);
        break;
      }
    }
    this.activeSlope = curSlope;
    this.slopePitch += (targetSlopePitch - this.slopePitch) * _mn(1, dt * 7);

    // 1.6) 场景机制 B：铁轨飞坡跳台（压过跳台瞬间车身腾空弹跃，带来刺激的失重抛射感！）
    let rampBumpY = 0;
    let rampAccY = 0;
    const ramps = lv.ramps || EMPTY_EVENTS;
    for (let i = 0; i < ramps.length; i++) {
      const rp = ramps[i];
      const dx = this.trainX - rp.x;
      if (dx >= -35 && dx <= 150) {
        if (!this._triggeredRamps.has(i)) {
          this._triggeredRamps.add(i);
          this._triggerKingShower();
          this._ep({ type: 'rampJump', label: rp.label || 'RAMP JUMP!' });
        }
        const u = (dx + 35) / 185;
        const hump = _sn(u * _PI);
        const amp = (rp.amp || 24) * bumpMult;
        rampBumpY = -amp * hump;
        rampAccY = -_cs(u * _PI * 2) * amp * 13.5 * speedK;
      }
    }

    this.bumpY = wave * 4.2 * speedK * bumpMult + rampBumpY;
    this.bumpAccY = _cs(this.trainX * 0.045) * lv.bumpAmp * speedK * bumpMult + rampAccY;

    // 2) 涵洞预警（覆盖完整车长 2*TRAIN.halfW，距离随车速动态拉远）
    let alert = null;
    const tunWarnDist = _mx(820, this.speed * 1.85);
    for (let i = 0; i < lv.tunnels.length; i++) {
      const tun = lv.tunnels[i];
      if (this._passedTunnels.has(i)) continue;
      const dist = tun.x - this.trainX - TRAIN.halfW;
      if (dist > -tun.len - TRAIN.halfW * 2 - 40 && dist < tunWarnDist) {
        Object.assign(this._tunnelInfo, tun);
        this._tunnelInfo.walkableDeck = Boolean(tun.walkableDeck);
        this._tunnelInfo.dist = dist;
        if (!tun.walkableDeck) {
          let lead = -Infinity;
          for (const p of this.people) {
            if (onTrain(p) && !p.onSideWall && !p.onUnderCarriage) {
              lead = Math.max(lead, p.p0.x + p.spec.r0, p.p1.x + p.spec.r1);
            }
          }
          if (Number.isFinite(lead)) this._tunnelInfo.dist = tun.x - this.trainX - lead;
        }
        alert = this._tunnelInfo;
        break;
      }
    }
    this.tunnelAlert = alert;

    // 3) 迎面强阵风区检测（同样随车速动态提前预警）
    let curWind = null;
    let wAlert = null;
    const winds = lv.winds || EMPTY_EVENTS;
    const windWarnDist = _mx(720, this.speed * 1.7);
    if (!this.hasPerk('calmWind')) {
      for (let i = 0; i < winds.length; i++) {
        const w = winds[i];
        const dist = w.x - this.trainX;
        if (this.trainX >= w.x - 60 && this.trainX <= w.x + w.len) {
          curWind = w;
          Object.assign(this._windInfo, w);
          this._windInfo.dist = 0; this._windInfo.active = true;
          wAlert = this._windInfo;
          break;
        }
        if (dist > 0 && dist < windWarnDist) {
          Object.assign(this._windInfo, w);
          this._windInfo.dist = dist; this._windInfo.active = false;
          wAlert = this._windInfo;
        }
      }
    }
    this.activeWind = curWind;
    if (curWind) {
      this.sawWindZone = true;
      this.wasInWind = true;
    } else if (this.wasInWind) {
      this.wasInWind = false;
    }
    this.windAlert = wAlert;
  }

  syncPeopleIndex() {
    if (this._indexDirty) {
      this._byId.clear();
      for (let i = 0; i < this.people.length; i++) this._byId.set(this.people[i].id, this.people[i]);
      this._indexDirty = false;
    }
    return this._byId;
  }

  stepPhysics(dt, activeCrouch) {
    const active = this._active;
    const aunties = this._aunties;
    const byId = this.syncPeopleIndex();
    let activeCount = 0;
    let auntieCount = 0;
    const deck = this.phase === _S0 && this.tunnelAlert?.walkableDeck ? this.tunnelAlert : null;
    const cos = _cs(this.tilt), sin = _sn(this.tilt);

    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (p.grabbed) continue;
      if (p.flying) {
        p.flyT += dt;
        const u = _mn(1, p.flyT / p.flyDur);
        const ease = 1 - (1 - u) * (1 - u);
        const arc = _sn(u * _PI) * 50;
        const nx = p.flyFromX + (p.flyToX - p.flyFromX) * ease;
        const ny = p.flyFromY + (p.flyToY - p.flyFromY) * ease - arc;
        p.p0.x = nx; p.p0.y = ny;
        p.p1.x = nx; p.p1.y = ny - p.spec.bone;
        if (u >= 1) this.finishFly(p);
      }
      if (!p.flying) {
        if (deck && !p.bridgeRun) tryBridgeRun(this, p, deck, cos, sin);
        if (p.bridgeRun) {
          advanceBridgeRun(this, p, dt, cos, sin, TRAIN);
          continue;
        }
        active[activeCount++] = p;
        if (!p.fallen && p.spec.basketCatch) {
          p.basketCount = 0;
          p.basketLeftCount = 0;
          p.basketRightCount = 0;
          aunties[auntieCount++] = p;
        }
        if (!p.fallen && p.typeId === _S4) {
          p.doorChainCount = 0;
        }
        if (!p.fallen && p.typeId === _T1) {
          p.windShielding = false;
        }
      }
    }

    // 统计大妈左右菜篮及挂壁娃车门挂串当前兜住人数
    for (let i = activeCount; i < this._activeCount; i++) active[i] = null;
    for (let i = auntieCount; i < this._auntieCount; i++) aunties[i] = null;
    this._activeCount = activeCount;
    this._auntieCount = auntieCount;
    for (let i = 0; i < activeCount; i++) {
      const p = active[i];
      if (p.fallen) continue;
      for (let gi = 0; gi < p.grips.length; gi++) {
        const g = p.grips[gi];
        if (g.kind === 'basket') {
          const au = byId.get(g.targetId);
          if (au && !au.fallen) {
            au.basketCount++;
            if ((g.side || 1) < 0) au.basketLeftCount = (au.basketLeftCount || 0) + 1;
            else au.basketRightCount = (au.basketRightCount || 0) + 1;
          }
        } else if (g.kind === 'doorChain') {
          const ac = byId.get(g.targetId);
          if (ac && !ac.fallen) ac.doorChainCount = (ac.doorChainCount || 0) + 1;
        }
      }
    }

    const gBase = (this.level && this.level.lowGravity) ? 560 : 760;
    const gx = _sn(this.tilt) * gBase - this.accelX * 1.28;
    const gy = _cs(this.tilt) * gBase + this.bumpAccY * 2.2;
    const dt2 = dt * dt;
    const cb = this.crouchBlend;
    const windForce = (this.activeWind ? this.activeWind.force : 0) + (this.passingActive ? this.passingActive.force : 0);
    const powerId = this.trainTierObj?.powerId || '';

    for (let i = 0; i < activeCount; i++) {
      const p = active[i];
      if (p.grabbed || p.cliffhanger) continue;
      const damp = p.fallen ? 0.996 : (cb > 0.1 ? 0.968 : 0.985);

      // 阵风力强化对比 + 【胖叔迎风防波堤】（胖叔身后 125px 扇区内减风 75%！）
      let windX = 0;
      if (windForce > 0 && !p.fallen && !p.onSideWall) {
        const heightAboveRoof = _mx(0, TRAIN.roofY - p.p1.y);
        if (heightAboveRoof > 24) {
          const exp = _mn(1.45, heightAboveRoof / 92);
          const massResist = 1 / _mx(0.68, _sq(p.spec.mass));
          const crouchShield = 1 - 0.75 * cb;
          let buddyShield = 1.0;
          for (let gi = 0; gi < p.grips.length; gi++) {
            const g = p.grips[gi];
            if (g.kind !== 'anchor') {
              const t = byId.get(g.targetId);
              if (t && (t.typeId === _T1 || t.typeId === _T2)) { buddyShield = 0.55; break; }
            }
          }
          // 检查前方是否有胖叔撑起避风弧盾
          for (let fi = 0; fi < activeCount; fi++) {
            const f = active[fi];
            if (f.typeId === _T1 && !f.fallen && f.p0.x > p.p0.x && (f.p0.x - p.p0.x) <= 130 && _ab(f.p0.y - p.p0.y) <= 75) {
              buddyShield = _mn(buddyShield, 0.25);
              f.windShielding = true;
              break;
            }
          }
          // Unshielded light crew (mono-Sprinter/King with no Sumo ahead) get pushed harder in strong headwinds!
          const unshieldedMult = (buddyShield >= 0.99 && p.typeId !== _T1 && windForce >= 160) ? 1.38 : 1.0;
          if (this.synergySet.has('human_wall')) buddyShield *= 0.70;
          if (this.synergySet.has('sky_bridge')) buddyShield *= 0.80;
          const tierWind = (this.trainTierObj && this.trainTierObj.windMult) || 1.0;
          const aeroCut = (powerId === 'aeroShield' && p.p0.x >= 0) ? 0.50 : 1.0;
          windX = -windForce * exp * massResist * crouchShield * buddyShield * unshieldedMult * tierWind * aeroCut;
        }
      }

      // 终点进站急刹时：若车头前排有【胖叔】充当千斤顶止动桩，后排乘客前冲惯性减免 50%！
      let effGx = gx;
      if (this.terminalBrakeActive && gx > 60 && !p.fallen && !p.onSideWall && p.typeId !== _T1) {
        for (let fi = 0; fi < activeCount; fi++) {
          const f = active[fi];
          if (f.typeId === _T1 && !f.fallen && f.p0.x > p.p0.x && f.p0.x >= 55) {
            effGx *= 0.48;
            break;
          }
        }
      }

      if (this.terminalBrakeActive && gx > 60 && !p.fallen && !p.onSideWall) {
        if (this.synergySet.has('iron_net')) effGx *= 0.85;
        if (p.typeId === _T3 && p.isVipLocked && this.synergySet.has('gold_shield')) effGx *= 0.70;
      }
      if (powerId === 'magField' && !p.fallen && !p.onSideWall && (TRAIN.roofY - p.p0.y) >= 42) {
        effGx *= 0.58;
      }

      // p0
      let vx = (p.p0.x - p.p0.ox) * damp;
      let vy = (p.p0.y - p.p0.oy) * damp;
      p.p0.ox = p.p0.x; p.p0.oy = p.p0.y;
      p.p0.x += vx + (effGx + windX * 0.45) * dt2;
      p.p0.y += vy + gy * dt2;

      // p1
      vx = (p.p1.x - p.p1.ox) * damp;
      vy = (p.p1.y - p.p1.oy) * damp;
      p.p1.ox = p.p1.x; p.p1.oy = p.p1.y;
      const upright = (!p.fallen && p.grips.length > 0) ? -520 * (1 - cb) : 0;
      p.p1.x += vx + (effGx + windX) * dt2;
      p.p1.y += vy + (gy + upright) * dt2;

      p.strainMax = 0;
    }

    const ITERS = 6;
    const glueLv = this.getPerkLevel('glue502');
    const basketLv = this.getPerkLevel('megaBasket');
    const glueMult = glueLv === 0 ? 1.0 : (1.30 + (glueLv - 1) * 0.22);
    const globalGripMult = glueMult * (this.gear.superGrip ? 1.32 : 1.0);
    const powerGrip = ((this.steamBraceTimer || 0) > 0 ? 0.25 : 0) + (this.balancedStart ? 0.15 : 0);
    const gripBoost = (1.0 + 0.78 * cb + powerGrip) * globalGripMult;
    const basketScale = basketLv === 0 ? 1.0 : (1.40 + (basketLv - 1) * 0.25);
    const ironFat = this.hasPerk('ironFat');
    const steelTall = this.hasPerk('steelTall');
    const fricBonus = this.upgrades.fricBonus;

    for (let iter = 0; iter < ITERS; iter++) {
      const isLast = iter === ITERS - 1;
      this.solveBones(cb);
      this.solveGrips(gripBoost, ironFat, steelTall, isLast);
      this.solvePairs(isLast);
      this.solveSurfaces(fricBonus, ironFat, cos, sin);
    }
    this.catchBaskets(basketScale, dt);
    this.catchDoorChains();
    this.catchTallBraces();
    this.finishPhysics(dt, activeCrouch);
  }

  solveBones(cb) {
    const active = this._active, n = this._activeCount;
    // 1) 骨骼长度约束（竹竿缩头可压低 65%！）
    for (let i = 0; i < n; i++) {
      const p = active[i];
      const duck = !p.fallen ? cb : 0;
      const targetBone = p.spec.bone * (1 - p.spec.crouchShrink * duck);
      const dx = p.p1.x - p.p0.x;
      const dy = p.p1.y - p.p0.y;
      const scale = _mx(_ab(dx), _ab(dy)) || 1;
        const nx = dx / scale, ny = dy / scale;
        const d = _sq(nx * nx + ny * ny) * scale || 0.001;
      const err = (d - targetBone) / d;
      const w0 = 0.45 * (1 - duck * 0.72);
      const w1 = 1 - w0;
      p.p0.x += dx * err * w0; p.p0.y += dy * err * w0;
      p.p1.x -= dx * err * w1; p.p1.y -= dy * err * w1;
      if (!p.fallen && p.grips.length > 0 && duck < 0.2 && p.p1.y > p.p0.y - targetBone * 0.65) {
        p.p1.y -= 0.45 * (1 - duck * 5);
      }
    }
  }

  solveGrips(gripBoost, ironFat, steelTall, isLast) {
    const active = this._active, n = this._activeCount, byId = this._byId;
    // 2) 抓握 / 拉索 / 大妈菜篮锁扣 / 挂壁娃车门挂串约束
    for (let i = 0; i < n; i++) {
      const p = active[i];
      if (p.fallen) continue;
      let tallBrace;
      if (p.typeId === _T2 && p.grips.length >= 2) {
        tallBrace = (p.isCrossBridge ? 1.85 : 1.42) * (steelTall ? 2.0 : 1.0);
      } else {
        tallBrace = p.isBaseLocked ? 1.35 : (p.isVipLocked ? 1.42 : 1.0);
        if (p.isVipLocked && this.synergySet.has('gold_shield')) tallBrace *= 1.35;
      }

      for (let gi = p.grips.length - 1; gi >= 0; gi--) {
        const g = p.grips[gi];
        const pt = g.myPart === 0 ? p.p0 : p.p1;
        let tx; let ty; let targetPt = null; let targetPerson = null;
        let targetBoost = 1.0;

        if (g.kind === 'anchor') {
          tx = g.anchor.x; ty = g.anchor.y;
        } else {
          targetPerson = byId.get(g.targetId);
          if (!targetPerson || targetPerson.fallen || targetPerson.bridgeRun) { removeGrip(p.grips, gi); continue; }
          targetPt = g.targetPart === 0 ? targetPerson.p0 : targetPerson.p1;
          if (g.kind === 'basket') {
            tx = targetPt.x + (g.side || 1) * 23;
            ty = targetPt.y - 6;
            targetBoost = 2.6; // 大妈菜篮锁扣超稳！
          } else if (g.kind === 'shoulder') {
            tx = targetPt.x + (g.side || 1) * 21 * this.crouchBlend;
            ty = targetPt.y - 26 + 31 * this.crouchBlend;
            targetBoost = 1.6;
          } else if (g.kind === 'doorChain') {
            tx = targetPt.x;
            ty = targetPt.y + 18 * (g.chainIdx || 1);
            targetBoost = 2.5; // 挂壁娃车门倒挂金钩超稳！
          } else {
            tx = targetPt.x; ty = targetPt.y;
            targetBoost = (targetPerson.spec.shoulderBoost || 1.0)
              * (ironFat && targetPerson.typeId === _T1 ? 1.35 : 1.0)
              * (targetPerson.typeId === _T1 && this.synergySet.has('human_wall') ? 1.25 : 1.0)
              * (targetPerson.typeId === _T2 && this.synergySet.has('sky_bridge') ? 1.2 : 1.0);
          }
        }

        const dx = tx - pt.x;
        const dy = ty - pt.y;
        const scale = _mx(_ab(dx), _ab(dy)) || 1;
        const nx = dx / scale, ny = dy / scale;
        const d = _sq(nx * nx + ny * ny) * scale || 0.001;
        if (d > g.restLen) {
          const stretch = d - g.restLen;
          const stiff = g.kind === 'anchor' ? 0.68 : (g.kind === 'basket' || g.kind === 'doorChain') ? 0.64 : 0.46;
          const corr = (stretch / d) * stiff;
          if (g.kind === 'anchor') {
            pt.x += dx * corr; pt.y += dy * corr;
          } else {
            const wA = 1 / p.spec.mass;
            const wB = 1 / targetPerson.spec.mass;
            const sum = wA + wB;
            pt.x += dx * corr * (wA / sum); pt.y += dy * corr * (wA / sum);
            targetPt.x -= dx * corr * (wB / sum); targetPt.y -= dy * corr * (wB / sum);
          }
          if (isLast) {
            const linkRisk = g.kind === 'anchor' ? 0.72 : (g.kind === 'basket' || g.kind === 'doorChain') ? 0.52 : 1.28;
            const modGrip = p.cardMod === 'iron' ? 1.30 : (p.cardMod === 'gold' ? 1.25 : 1.0);
            const cardLvGrip = p.cardLv >= 5 ? 1.30 : (p.cardLv >= 4 ? 1.22 : (p.cardLv >= 3 ? 1.18 : (p.cardLv >= 2 ? 1.08 : 1.0)));
            const hyperGrip = p.hyperShop ? 1.15 : 1.0;
            const effGrip = p.spec.gripStrength * gripBoost * targetBoost * tallBrace * modGrip * cardLvGrip * hyperGrip;
            const load = (stretch * (0.55 + p.spec.mass * 0.28) * linkRisk) / (8.4 * effGrip);
            g.strain = g.strain * 0.70 + load * 0.30;
            if (g.strain > p.strainMax) p.strainMax = g.strain;
          }
        } else if (isLast) {
          g.strain *= 0.85;
        }
      }
    }
  }

  solvePairs(isLast) {
    const active = this._active, n = this._activeCount;
    // 3) 零 GC 圆形刚体碰撞
    for (let i = 0; i < n; i++) {
      const A = active[i];
      if (A.fallen) continue;
      const wA = 1 / A.spec.mass;
      const ax = A.p0.x;
      const ay = A.p0.y;
      const aR0 = A.spec.r0;
      const aR1 = A.spec.r1;
      for (let j = i + 1; j < n; j++) {
        const B = active[j];
        if (B.fallen || A.onSideWall !== B.onSideWall) continue;
        if (_ab(ax - B.p0.x) > 64 || _ab(ay - B.p0.y) > 96) continue;
          resolvePartPair(A, 0, B, 0, isLast);
          resolvePartPair(A, 0, B, 1, isLast);
          resolvePartPair(A, 1, B, 0, isLast);
          resolvePartPair(A, 1, B, 1, isLast);
      }
    }
  }

  solveSurfaces(fricBonus, ironFat, cos, sin) {
    const active = this._active, n = this._activeCount;
    // 4) 列车表面、低矮涵洞（含安全气囊护盾）与地面约束
    for (let i = 0; i < n; i++) {
      const p = active[i];
      const onSumoBase = p.grips.some((g) => g.kind !== 'anchor' && this._byId.get(g.targetId)?.typeId === _T1);
      const icyPenalty = (this.level.icyRoof && p.typeId !== _T1 && p.cardMod !== 'iron' && !onSumoBase) ? -0.22 : 0;
      const sumoBaseFric = onSumoBase ? 0.12 : 0;
      const modFric = p.cardMod === 'iron' ? 0.16 : (p.cardMod === 'gold' ? 0.14 : 0);
      const cardLvFric = p.cardLv >= 5 ? 0.09 : (p.cardLv >= 3 ? 0.05 : (p.cardLv >= 2 ? 0.02 : 0));
      const hyperFric = p.hyperShop ? 0.06 : 0;
      const charFric = this.getCharLv(p.typeId) * 0.04;
      const effFric = ironFat && p.typeId === _T1
        ? 1
        : _mx(0.14, _mn(0.99, p.spec.roofFric + fricBonus + icyPenalty + sumoBaseFric + charFric + modFric + cardLvFric + hyperFric));
      for (let part = 0; part < 2; part++) {
        const pt = part === 0 ? p.p0 : p.p1;
        const r = part === 0 ? p.spec.r0 : p.spec.r1;
        if (!p.fallen && !p.onSideWall && !p.onUnderCarriage) {
          const out = projectTrainSurface(pt, p.spec, part, this._surfaceOut);
          if (out.normalX || out.normalY) {
            pt.x = out.x; pt.y = out.y;
            if (out.normalY < 0) {
              if (p.returning) p.returnContact = true;
              const vx = pt.x - pt.ox;
              pt.ox = pt.x - vx * (1 - effFric);
            }
          }
        } else if (!p.fallen && p.onUnderCarriage) {
          // 贴着车底底盘：不穿进车厢内部，也不穿进铁轨下！
          if (pt.y < TRAIN.floorY + 2) pt.y = TRAIN.floorY + 2;
        }
        if (this.phase === _S0 && !p.fallen && !p.onSideWall && !p.onUnderCarriage) {
          const tunnels = this.level.tunnels;
          for (let ti = 0; ti < tunnels.length; ti++) {
            const tun = tunnels[ti];
            const localLeft = tun.x - this.trainX;
            const localRight = localLeft + tun.len;
            const x = tun.walkableDeck ? pt.x * cos - pt.y * sin : pt.x;
            const y = tun.walkableDeck ? this.bumpY + pt.x * sin + pt.y * cos : pt.y;
            if (x + r > localLeft && x - r < localRight && y - r < tun.clearY) {
              const push = tun.clearY + r - y + (this.gear.airbagCharges > 0 ? 4 : 2);
              if (tun.walkableDeck) {
                pt.x += push * sin;
                pt.y += push * cos;
              } else {
                pt.y = tun.clearY + r + (this.gear.airbagCharges > 0 ? 4 : 2);
              }
              if (this.feverTimer > 0) {
                pt.oy = pt.y;
                if (!p._feverHit) {
                  p._feverHit = true;
                  this.feverBonusFare += 2;
                  this._ep({ type: 'feverShield', x: pt.x, y: pt.y });
                }
              } else if (this.gear.airbagCharges > 0) {
                // 开局神装安全气囊保命 1 次：安全压低并保住抓手！
                this.gear.airbagCharges--;
                pt.oy = pt.y;
                this._ep({ type: 'airbag', x: pt.x, y: pt.y });
              } else {
                pt.ox = pt.x + 8.5;
                p.grips.length = 0;
                p.strainMax = 2.0;
                if (!p.screamed) {
                  p.screamed = true;
                  if (!tun.walkableDeck && this.crouchBlend < 0.5) {
                    this._struckTunnels.add(ti);
                    this.settleTowerCoins(p.id);
                  }
                  this._ep({ type: 'bonk', x: pt.x, y: pt.y, typeId: p.typeId });
                  this._bonkBurstTimer = 0.55;
                  this._bonkBurstCount++;
                  this.tunnelBonkTotal++;
                  if (this._bonkBurstCount === 3) { this.strikeCount = (this.strikeCount || 0) + 1; this._ep({ type: 'strike', count: 3, x: pt.x, y: pt.y }); }
                  if (p.typeId === _T2) {
                    this._ep({ type: 'skillFail', key: 'tall_bonk', typeId: 'tall', x: pt.x, y: pt.y });
                  } else if (p.typeId === _S4) {
                    this._ep({ type: 'skillFail', key: 'acrobat_bonk', typeId: 'acrobat', x: pt.x, y: pt.y });
                  } else if (p.typeId === _T3) {
                    this._ep({ type: 'skillFail', key: 'vip_fail', typeId: 'vip', x: pt.x, y: pt.y });
                  }
                }
              }
            }
          }
        }
        if (pt.y + r > 0) {
          pt.y = -r;
          const vx = pt.x - pt.ox;
          pt.ox = pt.x - vx * 0.72;
        }
      }
    }
  }

  catchBaskets(basketScale, dt = DT) {
    const active = this._active, n = this._activeCount, aunties = this._aunties, auntieCount = this._auntieCount;
    // Chef Wok-Flip: after 0.55s safely in a pan during running, toss crew cleanly back to roof center (+3T + Combo)!
    if (this.phase === _S0 && auntieCount > 0) {
      const byId = this._byId;
      for (let i = 0; i < n; i++) {
        const p = active[i];
        if (p.fallen) continue;
        for (let gi = p.grips.length - 1; gi >= 0; gi--) {
          const g = p.grips[gi];
          if (g.kind !== 'basket') continue;
          g.holdT = (g.holdT || 0) + dt;
          if (g.holdT >= 0.55) {
            const au = byId.get(g.targetId);
            if (au && au.basketCount > 0) au.basketCount--;
            removeGrip(p.grips, gi);
            const vx = _mx(-2.6, _mn(2.6, (0 - p.p0.x) * 0.024));
            p.p0.ox = p.p0.x - vx; p.p0.oy = p.p0.y + 4.3;
            p.p1.ox = p.p1.x - vx; p.p1.oy = p.p1.y + 4.5;
            p.returning = true; p.returnContact = false;
            p.snapTimer = 0.4;
            this.wokFlipCount = (this.wokFlipCount || 0) + 1;
            this.wokFlipFare = (this.wokFlipFare || 0) + 3;
            this.bumpCombo(1);
            this._ep({ type: 'wokFlip', x: p.p0.x, y: p.p0.y - 18, who: p.typeId, gain: 3 });
          }
        }
      }
    }
    // 5) 大妈方案 A：双菜篮兜底安全网检测（接住滑落/下坠的瘦猴、挂壁娃、VIP！）
    if (auntieCount > 0) {
      const catchRad = 32 * basketScale * (this.synergySet.has('iron_net') ? 1.25 : 1) * (1 + this.getCharLv('auntie') * 0.15);
      const catchRad2 = catchRad * catchRad;
      for (let i = 0; i < n; i++) {
        const p = active[i];
        if (p.fallen || p.onSideWall || (p.typeId !== _T0 && p.typeId !== _S4 && p.typeId !== _T3)) continue;
        // 已经稳稳待在菜篮里的跳过
        let inBasket = false;
        for (let gi = 0; gi < p.grips.length; gi++) {
          if (p.grips[gi].kind === 'basket') { inBasket = true; break; }
        }
        if (inBasket) continue;

        const vy = p.p0.y - p.p0.oy;
        const vx = _ab(p.p0.x - p.p0.ox);
        // 放宽兜底条件：松手、下坠、急刹猛滑或抓手过载拉扯，经过大妈菜篮口立刻兜住锁死！
        const needsRescue = p.grips.length === 0 || vy > 0.55 || vx > 1.4 || p.strainMax > 0.70;
        if (!needsRescue) continue;

        for (let ai = 0; ai < auntieCount; ai++) {
          const au = aunties[ai];
          if (au.id === p.id) continue;
          const netMult = au.cardMod === 'wideNet' ? 1.30 : 1.0;
          const cap = au.cardMod === 'wideNet' ? 3 : 2;
          const side = p.p0.x < au.p0.x ? -1 : 1;
          const bx = au.p0.x + side * 23;
          const by = au.p0.y - 6;
          const dx = p.p0.x - bx;
          const dy = p.p0.y - by;
          if (dx * dx + dy * dy <= catchRad2 * netMult * netMult) {
            if (au.basketCount >= cap) {
              if (this._basketFullCooldown <= 0) {
                this._basketFullCooldown = 2.2;
                this._ep({ type: 'skillFail', key: 'auntie_full', typeId: 'auntie', x: bx, y: by });
              }
              continue;
            }
            au.basketCount++;
            if (side < 0) au.basketLeftCount = (au.basketLeftCount || 0) + 1;
            else au.basketRightCount = (au.basketRightCount || 0) + 1;
            p.grips.push({
              kind: 'basket',
              targetId: au.id,
              targetPart: 0,
              myPart: 0,
              side,
              restLen: 14,
              strain: 0,
              breakT: 0,
            });
            p.p0.ox = p.p0.x; p.p0.oy = p.p0.y;
            p.p1.ox = p.p1.x; p.p1.oy = p.p1.y;
            p.screamed = false;
            this.basketCatchCount++;
            this.bumpCombo(1);
            this._ep({ type: 'basketCatch', x: bx, y: by, who: p.typeId, combo: this.comboCount, mult: this.getComboMult() });
            p.airTime = 0;
            break;
          }
        }
      }
    }

  }

  /** 挂壁娃车门大范围飞钩救援：挂在左右车门的挂壁娃会自动伸臂/甩钩捞住从车顶滑落或抛飞的高层队友，保住其原层数高分（最多串3人，宽门4人；点起跳可甩回车顶！） */
  catchDoorChains() {
    if (this.phase !== _S0) return;
    const active = this._active;
    const n = this._activeCount;
    for (let i = 0; i < n; i++) {
      const ac = active[i];
      if (ac.fallen || !ac.onSideWall || ac.typeId !== _S4) continue;
      const doorCap = ac.cardMod === 'wideDoor' ? 4 : 3;
      if ((ac.doorChainCount || 0) >= doorCap) continue;
      const reachX = (this.synergySet.has('door_chain') ? 185 : 155) * (ac.cardMod === 'wideDoor' ? 1.25 : 1.0);
      const minDy = ac.cardMod === 'wideDoor' ? -185 : -160;
      const maxDy = ac.cardMod === 'wideDoor' ? 110 : 95;

      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const p = active[j];
        if (p.fallen || p.onSideWall || p.onUnderCarriage) continue;
        if (p.grips.length > 0) continue; // 仅捞已经完全脱手下坠的队友
        const dx = p.p0.x - ac.p0.x;
        const dy = p.p0.y - (ac.p0.y + 16);
        if (_ab(dx) <= reachX && dy >= minDy && dy <= maxDy) {
          ac.doorChainCount = (ac.doorChainCount || 0) + 1;
          const anchorX = ac.p0.x + (ac.p0.x < 0 ? -12 : 12);
          const anchorY = ac.p0.y + 12 + ac.doorChainCount * 10;
          p.p0.x = p.p0.ox = anchorX;
          p.p0.y = p.p0.oy = anchorY;
          p.p1.x = p.p1.ox = anchorX;
          p.p1.y = p.p1.oy = anchorY - p.spec.bone * 0.85;
          p.grips.push({
            kind: 'doorChain',
            targetId: ac.id,
            targetPart: 0,
            myPart: 1,
            chainIdx: ac.doorChainCount,
            restLen: 16,
            strain: 0,
            breakT: 0,
          });
          p.screamed = false;
          this.doorRescueCount = (this.doorRescueCount || 0) + 1;
          this.bumpCombo(1);
          this._ep({ type: 'doorRescue', x: ac.p0.x, y: ac.p0.y, who: p.typeId, savedLayer: p.boardingLayer || 1, combo: this.comboCount, mult: this.getComboMult() });
          p.airTime = 0;
          break;
        }
      }
    }
  }

  /** 竹竿动态主动捞人：86px 范围内若有乘客没抓稳或拉扯过载，竹竿自动伸出长臂紫绳拉牢！ */
  catchTallBraces() {
    const active = this._active;
    const n = this._activeCount;
    const reach2 = 86 * 86;
    for (let i = 0; i < n; i++) {
      const tall = active[i];
      if (tall.fallen || tall.onSideWall || tall.typeId !== _T2) continue;
      if (tall.grips.length >= tall.spec.maxGrips) continue;

      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const o = active[j];
        if (o.fallen || o.onSideWall) continue;
        if (o.grips.length > 0 && o.strainMax < 0.72) continue;
        let already = false;
        for (let gi = 0; gi < tall.grips.length; gi++) {
          if (tall.grips[gi].targetId === o.id) { already = true; break; }
        }
        if (already) continue;

        const dx = o.p1.x - tall.p1.x;
        const dy = o.p1.y - tall.p1.y;
        const d2 = dx * dx + dy * dy;
        if (d2 <= reach2 && d2 > 16) {
          const d = _sq(d2);
          tall.grips.push({
            kind: 'person',
            targetId: o.id,
            targetPart: 1,
            myPart: 1,
            restLen: _mx(14, d * 0.90),
            strain: 0,
            breakT: 0,
          });
          if (o.grips.length === 0) {
            o.grips.push({
              kind: 'person',
              targetId: tall.id,
              targetPart: 1,
              myPart: 1,
              restLen: _mx(14, d * 0.90),
              strain: 0,
              breakT: 0,
            });
          }
          o.airTime = 0;
          this.tallRescueCount++;
          break;
        }
      }
    }
  }

  finishPhysics(dt, activeCrouch) {
    const active = this._active, n = this._activeCount;
    if (this._bonkBurstTimer > 0) {
      this._bonkBurstTimer = _mx(0, this._bonkBurstTimer - dt);
      if (this._bonkBurstTimer === 0) this._bonkBurstCount = 0;
    }
    if (this._fallBurstTimer > 0) {
      this._fallBurstTimer = _mx(0, this._fallBurstTimer - dt);
      if (this._fallBurstTimer === 0) this._fallBurstCount = 0;
    }
    // 6) 抓手断裂与掉落判定
    for (let i = 0; i < n; i++) {
      const p = active[i];
      if (p.grabbed) continue;
      if (p.cliffhanger) {
        if (this.isBoardingPhase()) {
          this.parkCrew(p, p.p0.x);
          continue;
        }
        p.cliffhanger.timeLeft -= dt;
        const ally = this._byId.get(p.cliffhanger.allyId);
        if (p.cliffhanger.timeLeft > 0 && ally && !ally.fallen && this.phase === _S0) {
          const sd = p.cliffhanger.side || 1;
          const sw = _sn((this.time || 0) * 26 + p.id) * 6;
          p.p1.x = p.p1.ox = ally.p0.x + sd * 24;
          p.p1.y = p.p1.oy = ally.p0.y + 18;
          p.p0.x = p.p0.ox = p.p1.x + sd * 8 + sw;
          p.p0.y = p.p0.oy = p.p1.y + p.spec.bone;
          p.mood = 'panic';
          continue;
        }
        p.cliffhanger = null;
        p.fallen = true; p.returning = false; p.grips.length = 0;
        this.fallenTotal++;
        const comboBroken = (this.phase === _S0 && (this.comboCount || 0) >= 2) ? this.comboCount : 0;
        if (this.phase === _S0) this.comboCount = 0;
        this._ep({ type: 'fall', coins: this.settleTowerCoins(p.id), x: p.p0.x, y: p.p0.y, typeId: p.typeId, scoreWeight: p.spec.scoreWeight, fare: this.getPassengerFare(p), comboBroken });
        continue;
      }
      if (p.fallen) {
        if (this.phase === _S0) {
          const shift = this.speed * dt * 0.75;
          p.p0.x -= shift; p.p1.x -= shift;
          p.p0.ox -= shift; p.p1.ox -= shift;
        }
        continue;
      }

      for (let gi = p.grips.length - 1; gi >= 0; gi--) {
        const g = p.grips[gi];
        if (g.strain > 1.0) {
          g.breakT += dt * (g.strain - 0.85);
          if (g.breakT > 0.30) {
            removeGrip(p.grips, gi);
            this._ep({ type: 'snap', x: p.p0.x, y: p.p0.y });
            if (p.typeId === _T2) {
              this._ep({ type: 'skillFail', key: 'tall_snap', typeId: 'tall', x: p.p0.x, y: p.p0.y });
            }
          }
        } else {
          g.breakT = _mx(0, g.breakT - dt * 1.4);
        }
      }

      const cx = (p.p0.x + p.p1.x) * 0.5;
      const cy = (p.p0.y + p.p1.y) * 0.5;
      const underHolding = p.onUnderCarriage && p.grips.length > 0;
      const fell = (!underHolding && cy > -22) || (underHolding && cy > -4) || cx < -TRAIN.halfW - 140 || cx > TRAIN.halfW + 150;
      if (fell) {
        if (this.isBoardingPhase()) {
          this.parkCrew(p, cx * _cs(this.tilt) - cy * _sn(this.tilt));
          continue;
        }
        if (this.phase === _S0 && this.trainTierObj?.powerId === 'autoDoor' && !this.autoDoorUsed && !p.onSideWall) {
          this.autoDoorUsed = true;
          const rx = _mx(-TRAIN.halfW + 44, _mn(TRAIN.halfW - 44, cx * 0.4));
          const ry = TRAIN.roofY - p.spec.r0 - 8;
          p.p0.x = p.p0.ox = rx; p.p0.y = p.p0.oy = ry;
          p.p1.x = p.p1.ox = rx; p.p1.y = p.p1.oy = ry - p.spec.bone;
          p.grips.length = 0; p.screamed = false; p.snapTimer = 0.45;
          this.attachInitialGrips(p);
          this.doorRescueCount = (this.doorRescueCount || 0) + 1;
          this.bumpCombo(1);
          this._ep({ type: 'autoDoorSave', x: rx, y: ry - 20, typeId: p.typeId });
          continue;
        }
        if (this.phase === _S0 && !p.onSideWall && !p.onUnderCarriage && !p.cliffhanger && _ab(cx) < TRAIN.halfW + 140) {
          let ally = null; let bestDx = 135;
          for (let j = 0; j < n; j++) {
            const o = active[j];
            if (o === p || o.fallen || o.cliffhanger || o.onSideWall) continue;
            const dx = _ab(o.p0.x - cx);
            if (dx < bestDx && _ab(o.p0.y - cy) <= 190) { bestDx = dx; ally = o; }
          }
          if (ally) {
            p.cliffhanger = { allyId: ally.id, timeLeft: 1.8, side: cx < 0 ? -1 : 1 };
            p.grips.length = 0;
            p.mood = 'panic';
            this._ep({ type: 'cliffhanger', x: ally.p0.x, y: ally.p0.y, typeId: p.typeId });
            continue;
          }
        }
        p.fallen = true;
        p.returning = false;
        p.grips.length = 0;
        this.fallenTotal++;
        const comboBroken = (this.phase === _S0 && (this.comboCount || 0) >= 2) ? this.comboCount : 0;
        if (this.phase === _S0) this.comboCount = 0;
        this._fallBurstTimer = 1.0;
        this._fallBurstCount++;
        if (this._fallBurstCount === 3) { this.strikeCount = (this.strikeCount || 0) + 1; this._ep({ type: 'strike', count: 3, x: cx, y: cy }); }
        this._ep({ type: 'fall', coins: this.settleTowerCoins(p.id), x: cx, y: cy, typeId: p.typeId, scoreWeight: p.spec.scoreWeight, fare: this.getPassengerFare(p), comboBroken });
        const failKey = p.typeId === _T0
          ? (this.activeWind ? 'thin_wind' : 'thin_fall')
          : p.typeId === _T1
            ? 'fat_fall'
            : p.typeId === _S4
              ? (p.onSideWall ? 'acrobat_door' : 'acrobat_bonk')
              : p.typeId === _S5
                ? 'auntie_fall'
                : p.typeId === _T3
                  ? 'vip_fail'
                  : 'tall_snap';
        this._ep({ type: 'skillFail', key: failKey, typeId: p.typeId, x: cx, y: cy });
      } else {
        if (p.returning && (p.returnContact || p.grips.length > 0)) {
          p.returning = false; p.returnContact = false;
          if (!p.grips.length) this.attachInitialGrips(p);
          if (this.phase === _S0) { this.hairlineFare = (this.hairlineFare || 0) + 2; this.bumpCombo(1); }
        }
        if (this.phase === _S0) {
          if (p.grips.length === 0 && cy < TRAIN.roofY - 24) {
            p.airTime = (p.airTime || 0) + dt;
          } else if (p.grips.length > 0) {
            p.airTime = 0;
          }
        }
        const victory = this.phase === _S3 && this.rankOf(this.finalScore).idx >= 1;
        if (victory) {
          p.mood = 'cheer';
        } else {
          const panic = p.strainMax > 0.72 || p.grips.length === 0 || this.braking || Boolean(this.activeWind);
          p.mood = panic ? 'panic' : (activeCrouch ? 'crouch' : 'happy');
        }
      }
    }

    // 清理甩出视野外的落车乘客
    if (this.people.length > 105) {
      let kept = 0;
      for (let i = 0; i < this.people.length; i++) {
        const p = this.people[i];
        if (!p.fallen || p.p0.x > -900) this.people[kept++] = p;
      }
      if (kept !== this.people.length) this._indexDirty = true;
      this.people.length = kept;
    }
  }

  drainEvents(consume) {
    const count = this.events.length;
    if (consume) {
      for (let i = 0; i < count; i++) consume(this.events[i]);
      const left = this.events.length - count;
      for (let i = 0; i < left; i++) this.events[i] = this.events[count + i];
      this.events.length = left;
      return count;
    }
    if (count === 0) return EMPTY_EVENTS;
    const out = this.events.slice();
    this.events.length = 0;
    return out;
  }
}
