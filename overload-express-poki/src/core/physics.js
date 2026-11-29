// Fixed-step rider, train, and route simulation shared by the web modes.
import { FORMATION_GUIDES } from './formations.js';
import { COIN_TYPES, assignRouteCoins, routeCoinBudget } from './coins.js';
import { trackProfile } from './terrain.js';
import { LEVELS, PASSENGER_META, SQUAD_CARDS, SQUAD_CARD_LIST, STARTER_DECK_IDS, DECK_MAX, SHOP_AD_BANK_COINS, SKY_RING_REWARD, buildDailyLevel, buildEndlessLevel } from './levels.js';
import { advanceBridgeRun, BRIDGE_DEPTH, tryBridgeRun } from './bridge_run.js';
const _rn=Math.random;
const _T0='thin',_T1='fat',_T2='tall',_T3='vip';
const _S0='running',_S1='loading',_S3='arrived',_S4='acrobat';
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

export function kingLayerBonus(points, royal) {
  return Math.round(points * 0.5) + (royal ? 6 : 0);
}

// All paint colors share these physical dimensions and attachment points.
export const TRAIN = {
  halfW: 160,
  roofY: -158,
  floorY: -26,
  noseW: 48,
  noseY: -78,
  tailW: 32,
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
    shoulderBoost: 1.18,
    scoreWeight: 1,
    shirt: _P3, pants: '#3B0764', skin: '#F6C79F', hat: _P0, accent: '#E9D5FF',
  },
  {
    id: 'vip',
    name: PASSENGER_META.vip.name,
    feature: PASSENGER_META.vip.feature,
    r0: 13.5, r1: 12.5, bone: 24,
    mass: 1.12,
    roofFric: 0.34,
    gripStrength: 0.72,
    gripRange: 44,
    maxGrips: 2,
    crouchShrink: 0.50,
    anchorBothEnds: false,
    sideCling: false,
    shoulderBoost: 1.0,
    scoreWeight: 3, // 1 人顶 3 分！
    shirt: '#2A3142', pants: '#1F2533', skin: '#FCD9B6', hat: '#1E2433', accent: '#EAB308',
  },
];

export const TYPE_MAP = Object.fromEntries(BODY_TYPES.map((t) => [t.id, t]));
export const DOOR_BAR_XS = [-_rd(TRAIN.halfW * 0.47), _rd(TRAIN.halfW * 0.47)];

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

const EMPTY_EVENTS = Object.freeze([]);

function onTrain(p) {
  return !p.fallen && !p.bridgeRun && !p.returning;
}

export function jumpAssist(typeId, support) {
  if (typeId === _T1 || !support || !onTrain(support) || support.flying || support.grabbed || support.onSideWall) return null;
  if (support.typeId === _T2) return { kind: 'springboard', multiplier: 1.40 };
  if (typeId === _T0 && support.typeId === _T1) return { kind: 'belly', multiplier: 1.42 };
  return null;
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

function projectTrainSurface(point, spec, part, out, gap = null) {
  const x = point.x, y = point.y, r = part === 0 ? spec.r0 : spec.r1;
  const L = -TRAIN.halfW;
  const R = TRAIN.halfW;
  const T = TRAIN.roofY;
  const B = TRAIN.floorY;
  let outX = x;
  let outY = y;
  let nx = 0;
  let ny = 0;

  if (!(gap && x > gap.minX + r && x < gap.maxX - r) && x > L - r && x < R + r && y > T - r && y < B + r) {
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
    this.track = trackProfile(this.level.slopes, this.level.ramps);
    this.seed = seed;
    this.randomWave = Boolean(options.randomWave);
    this.draftMode = Boolean(options.draftMode);
    this._initDeck = Array.isArray(options.deck) && options.deck.length ? [...options.deck] : null;
    this._squadFilter = 'thin';
    this._manualFilter = false;
    this.perks = new Set(options.perks || []);
    this.perkLevels = {};
    for (const pid of this.perks) this.perkLevels[pid] = 1;
    this.tempPerks = new Set();
    this.gear = {
      superGrip: Boolean(options.gear?.superGrip),
      airbagCharges: options.gear?.airbag ? 1 : 0,
    };

    // 复用容器以消除每帧 GC
    this._byId = new Map();
    this._active = new Array(128);
    this._activeCount = 0;
    this._stepStats = { totalMass: 0.1, comX: 0.1, norm: 0.1, maxHeight: 0.1 };
    this._surfaceOut = { x: 0.1, y: 0.1, normalX: 0, normalY: 0 };
    this._projectionInput = { x: 0.1, y: 0.1 };
    this._projectionSpec = { r0: 0.1 };
    this._tunnelInfo = {};
    this._stopInfo = {};
    this.reset();
  }

  _ep(e){this.events.push(e);}
  reset() {
    this._indexDirty = true;
    this.rng = mulberry32(this.seed);
    this.phase = 'loading';
    this.nextPersonId = 1;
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
    this.activeSlope = null;
    this.slopePitch = 0;
    this._triggeredRamps = new Set();
    this.midStopStates = (this.level.midStops || []).map((m) => ({
      ...m,
      state: 'idle', // 'idle' | 'braking' | 'holding' | 'done'
      holdLeft: m.holdSec || 0.7,
    }));
    this.midStopAlert = null;

    // Limited supplies belong to the alternate modes. Campaign cards draw only from the station budget.
    this.pool = { thin: 0, fat: 0, acrobat: 0, tall: 0, vip: 0 };
    for (const [k, v] of Object.entries(this.level.pool || {})) {
      this.pool[k] = v;
    }
    this.initialPool = { ...this.pool };
    this.poolDepletedNotified = false;
    this.stationLine = [];
    this.bonusWeight = 0;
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
    this.jumpBoostTimer = 0;
    this.jumpAnimTimer = 0;
    this.runTime = 0;
    this.crouchBlend = 0;
    this.stamina = 1.0;
    this.resetArrivalFeedback();
    this.leanInput = 0;

    this.people = [];
    this.spawnedTotal = 0;
    this.lastLaunchTime = 0;
    this.skywalkAwards = new Map();
    this.skywalkDepartures = new Map();
    this.tallRescueCount = 0;
    this.bridgeRunCount = 0;
    this.doorRescueCount = 0;
    this.legoSnapCount = 0;
    this.rampSuperJumpCount = 0;
    this.terminalBrakeActive = false;
    this.departCount = 0;
    this.peakHeight = 0;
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
    this.activeWaystation = null;
    this.flawless = false; this.feverTimer = 0; this.feverCount = 0; this.feverBonusFare = 0; this.hairlineCount = 0; this.clutchSaveCount = 0; this.clutchSaveFare = 0; this.strikeCount = 0;
    this.duckCharge = 0;
    this.coilWindow = 0;
    this.coilJumpCount = 0;
    this._wasCrouching = false;
    this.balancedStart = false;
    this.bellyBounceCount = 0;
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
    this.events = [];
    this.tunnelAlert = null;
    this.buildRunCards();
  }

  resetArrivalFeedback() {
    this.arrivalLoss = null;
    this.lastBonkAt = -Infinity;
    this.lastExhaustedAt = -Infinity;
    this._staminaWasExhausted = false;
    this.fallenTotal = 0;
    this.closeCallCount = 0;
    this.hairlineCount = 0;
    this.perfectStop = false;
  }

  noteRouteLoss(rider) {
    const impact = rider.routeImpact;
    const reason = impact && this.time - impact.at <= 2.4 ? impact.reason : 'fall';
    const points = layerPoints(rider.boardingLayer || 1);
    if (!this.arrivalLoss || points > this.arrivalLoss.points ||
        (points === this.arrivalLoss.points && this.arrivalLoss.reason === 'fall')) {
      this.arrivalLoss = { reason, points };
    }
  }

  arrivalTip() {
    if (this.arrivalLoss && this.arrivalLoss.reason !== 'fall') return this.arrivalLoss.reason;
    if (Number.isFinite(this.lastBonkAt)) return 'bridge';
    if (Number.isFinite(this.lastExhaustedAt)) return 'stamina';
    if (this.arrivalLoss) return 'fall';
    if (!this.finalCount) return 'board';
    if (this.mail?.state === 'ducked') return 'mail_ducked';
    const score = this.scoreReceipt || this.stationScore();
    if (score.layers.slice(2).some(Boolean) && score.routeCoins < score.routeMax) return 'coins';
    return score.layers.slice(2).some(Boolean) ? 'stack' : score.layers[1] ? 'stack_three' : 'stack_two';
  }

  hasCliffhanger() {
    return this.people.some((p) => !p.fallen && p.cliffhanger);
  }

  canJump() {
    const level = this.level;
    return Boolean(level.showJump || level.tunnels.some(tunnel => tunnel.walkableDeck) ||
      level.ramps?.length || level.isEndless || level.isDaily || this.hasCliffhanger());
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
    if (!this.level.fixedBudget && p.boardingStock !== false) {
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
    if (zone === 'platform' || (zone === 'train' && this.checkPlacementTaboo(x, y, p.typeId) === 'NO GRIP ON GAP!')) {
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
        if (!this.level.fixedBudget && !p.isHitchhiker && p.boardingStock !== false && slot >= 0 && batch.preState.slotStocks[slot] < this.runCards[slot].maxStock) {
          batch.preState.slotStocks[slot]++;
        }
      }
      if (placed >= 0) {
        const batch = this.undoStack[placed];
        batch.ids = batch.ids.filter(id => id !== p.id);
        if (!batch.ids.length) this.undoStack.splice(placed, 1);
      }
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
    if (this.level.fixedBudget && p.typeId === _S4 && !sn) {
      this.parkCrew(p, platformX);
      return { parked: true };
    }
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
    if (!lv.isDaily && !lv.isEndless) return (lv.roadsideStops || []).map((x, i) =>
      ({ id: i + 1, x, y: TRAIN.roofY + 26, picked: false, popT: 0, roadside: true }));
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
    if (lv.fixedBudget) return lv.passingExpress ? [{ ...lv.passingExpress, warned: false, state: 'idle', t: 0 }] : [];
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

  stepHitchhikers(dt) {
    const list = this.hitchhikers;
    if (!list || !list.length) return;
    for (let i = 0; i < list.length; i++) {
      const h = list[i];
      if (h.popT > 0) h.popT = _mx(0, h.popT - dt);
      if (h.picked || this.phase !== _S0) continue;
      const hx = h.x - this.trainX;
      if (_ab(hx) > TRAIN.halfW + 160) continue;
      const hook = this.people.find(p => onTrain(p) && p.onSideWall && p.typeId === _S4 &&
        _ab(hx - p.p0.x) <= 120);
      const hasDoorGecko = Boolean(hook);
      const ground = this.trackY(h.x);
      const y = h.y + ground - this.trackY(this.trainX) - this.bumpY;
      const nearCrew = !h.roadside && this.people.some(p => !p.fallen && !p.flying &&
        (p.bridgeRun ? _hy(p.bridgeRun.x - h.x, p.bridgeRun.y - h.y - ground) <= 72 : _hy(p.p1.x - hx, p.p1.y - y) <= 62));
      const canPick = h.roadside
        ? hasDoorGecko
        : ((_ab(hx) <= TRAIN.halfW + 34 && (this.jumpAnimTimer || 0) > 0) || hasDoorGecko || nearCrew);
      if (canPick) {
        h.picked = true;
        h.popT = 0.5;
        this.hitchhikersPicked = (this.hitchhikersPicked || 0) + 1;
        this.hitchhikerFare = (this.hitchhikerFare || 0) + 8;
        this.hitchhikerScore = (this.hitchhikerScore || 0) + (h.roadside ? 8 : 6);
        this.bumpCombo(1);
        // Board a real free Sprinter onto the train roof!
        const spec = TYPE_MAP.thin;
        const bx = _mx(-TRAIN.halfW + 34, _mn(TRAIN.halfW - 34, hx * 0.5));
        const by = TRAIN.roofY - spec.r0 - 6;
        const hp = {
          id: this.nextPersonId++, typeId: 'thin', cardId: 'sprinter_trio', hyperShop: false,
          spec, flying: false, flyT: 0, flyDur: 0.14, flyFromX: bx, flyFromY: by, flyToX: bx, flyToY: by,
          p0: { x: bx, y: by, ox: bx, oy: by + 1.5 }, p1: { x: bx, y: by - spec.bone, ox: bx, oy: by - spec.bone + 1.5 },
          grips: [], onSideWall: false, onUnderCarriage: false, airTime: 0, fallen: false,
          bridgeRun: null, returning: false, returnContact: false, screamed: false, perfect: true, strainMax: 0,
          mood: 'cheer', tiltHint: 0, stackTier: 1, isHitchhiker: true, snapTimer: 0.45,
          boardingLayer: 1,
        };
        this.attachInitialGrips(hp);
        this.people.push(hp);
        this._indexDirty = true;
        this._ep({ type: 'hitchhiker', x: hx, y: h.y - 20, gain: 8, scoreGain: h.roadside ? 8 : 6, byGecko: hasDoorGecko, stopX: h.x, pocket: h.pocket });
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
        const dur = pt.duration ?? 0.68;
        const prog = _mn(1, pt.t / dur);
        this.passingActive = { prog, force: pt.force ?? 225, pressure: pt.pressure ?? 1 };
        this.passingAlert = { dist: 0, active: true };
        if (pt.t >= dur) {
          pt.state = 'done';
          const hasSumo = this.people.some((p) => onTrain(p) && p.typeId === _T1);
          if ((this.crouching || this.crouchBlend > 0.35 || hasSumo) && this.onBoardCount() >= 2) {
            this.closeCallCount++;
            this.bumpCombo(1);
            this._ep({ type: 'passingClear', bonus: 2, combo: this.comboCount, x: 0, y: TRAIN.roofY - 76 });
          }
        }
      }
    }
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
      const maxD = this.level.distance - 220;
      const placed = this.skyRings.reduce((sum, coin) => sum + COIN_TYPES[coin.coinType || 'regular'].points, 0);
      const count = Math.min(4, routeCoinBudget(this.level) - placed);
      for (let k = 0; k < count; k++) {
        const rx = this.trainX + 260 + k * 150;
        if (rx < maxD) this.skyRings.push({ id: this.skyRings.length + 1, x: rx, y: TRAIN.roofY - 92 - (k % 2) * 26, r: 22, value: 1, coinType: 'regular', kind: 'gold', collected: false });
      }
      this._ep({ type: 'feverStart', count: this.feverCount, combo: this.comboCount });
    }
    return this.comboCount;
  }

  resetMail() {
    this.mail = this.level.mailX ? {
      state: 'waiting', carrier: null, gates: this.level.tunnels.filter(t => !t.walkableDeck && t.x > this.level.mailX),
      passed: 0, duckedAtPickup: false,
    } : null;
  }

  // The lowest roof row cannot reach the bag. A second rider must actually be underneath the reaching hand.
  canReachMail(p) {
    if (!onTrain(p) || p.flying || p.onSideWall || p.onUnderCarriage || p.p1.y > TRAIN.roofY - 35) return false;
    if (p.slungUntil > this.time && p.p0.y < TRAIN.roofY - 42) return true;
    if (p.p0.y < TRAIN.roofY - 84) return false;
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

  trackY(x) { return this.track.yAt(x); }

  _buildSkyRings(lv) {
    const dist = (lv && lv.distance) || 3400;
    const lowTuns = (lv?.tunnels || []).filter((t) => !t.walkableDeck);
    const nearLow = (x) => lowTuns.some((t) => x >= t.x - 190 && x <= t.x + t.len + 190);
    const maxCoinPts = routeCoinBudget(lv);
    // Reserve headroom for rare star (+3) & gem (+7) upgrades while keeping total placed coins <= 40% of SS target.
    const rareReserve = maxCoinPts >= 25 ? 10 : (maxCoinPts >= 18 ? 3 : 0);
    const maxCount = Math.min(maxCoinPts, Math.max(15, maxCoinPts - rareReserve));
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
    const clearSpan = (from, to) => {
      for (let x = from; x <= to; x += 10) if (_ab(this.track.gradeAt(x)) > 0.04) return false;
      return _ab(this.track.gradeAt(to)) <= 0.04 &&
        !obstacles.some(t => from < t.x + t.len + 120 && to > t.x - 120) &&
        !stops.some(s => from < s.x + 120 && to > s.x - (s.len || 300)) &&
        !ramps.some(r => from < r.x + 280 && to > r.x - 80);
    };
    const span = 264;
    const addStairs = (from, to) => {
      for (let x = Math.round(from); x + span <= to; x += 60) {
        if (!clearSpan(x, x + span)) continue;
        for (let tier = 1; tier <= 5; tier++) {
          const count = Math.min(tier, maxCount - rings.length);
          if (count <= 0) break;
          for (let n = 0; n < count; n++) {
            rings.push({ id: rid++, kind: 'stairs', tier, last: n === count - 1,
              x: x + (tier - 1) * 38 + n * 28, y: TRAIN.roofY - (28 + (tier - 1) * 32),
              r: 10, value: 1, collected: false, popT: 0 });
          }
        }
        return;
      }
    };
    if (lv.coinStairsX) addStairs(lv.coinStairsX, dist * 0.62);
    if (!rings.length) addStairs(lv.mailX ? lv.mailX + 115 : 650, dist * 0.49);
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
          addRing(t.x + t.len * f, t.clearY - (t.depth ?? 78) - 12, 'skywalk', 1, 44);
        }
      }
    }
    // 4) Ramps: parabolic jump arc following the launch trajectory (within scene coin budget)
    for (const rp of (lv?.ramps || [])) {
      const arc = [[85, -108], [155, -138], [225, -112]];
      for (const [dx, dy] of arc) addRing(rp.x + dx, TRAIN.roofY + dy - (rp.highCoins ? 27 : 0), 'ramp', 1, 44);
    }
    if (lv.id === 's1') {
      addRing(1890, TRAIN.roofY - 66);
      addRing(1990, TRAIN.roofY - 66);
    }
    rings.sort((a, b) => a.x - b.x);
    assignRouteCoins(rings, lv.id, maxCoinPts);
    const highRamp = ramps.find(r => r.highCoins);
    if (highRamp) {
      const gem = rings.find(r => r.coinType === 'gem');
      const jump = rings.find(r => r.kind === 'ramp' && Math.abs(r.x - highRamp.x - 155) <= 5);
      if (gem && jump) [gem.coinType, jump.coinType] = [jump.coinType, gem.coinType];
    }

    // Leave a small share of the route placement budget available for the first combo.
    const trailBudget = maxCoinPts - 4;
    let pointsLeft = trailBudget - rings.reduce((sum, coin) => sum + COIN_TYPES[coin.coinType].points, 0);
    for (const start of lv.coinRuns || EMPTY_EVENTS) {
      if (pointsLeft <= 0) break;
      if (start < 520 || start + 190 > dist - 500 || !clearSpan(start, start + 190)) continue;
      for (const [row, height] of [110, 144, 178].entries()) {
        for (let i = 0; i < 5 + row && pointsLeft > 0; i++) {
          const x = start + i * 28 + row * 11, y = TRAIN.roofY - height;
          if (rings.some(coin => _ab(coin.x - x) < 21 && _ab(coin.y - y) < 21)) continue;
          rings.push({ id: rid++, kind: 'highTrail', tier: row + 3, x, y, r: 10, value: 1,
            coinType: 'regular', collected: false, popT: 0 });
          pointsLeft--;
        }
      }
    }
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
      const ringY = this.trackY(r.x) + r.y;
      const relativeY = ringY - this.trackY(this.trainX) - this.bumpY;
      for (let j = 0; j < this.people.length; j++) {
        const p = this.people[j];
        if (p.fallen || p.flying) continue;
        const rad = r.tier ? 17 : r.r + (p.spec.r1 || 10) + 18;
        const rad2 = rad * rad;
        let hit = false;
        if (p.bridgeRun) {
          const dx = p.bridgeRun.x - r.x;
          const dy0 = p.bridgeRun.y - ringY;
          const dy1 = dy0 - p.spec.bone;
          hit = (dx * dx + dy0 * dy0 <= rad2) || (dx * dx + dy1 * dy1 <= rad2);
        } else {
          const cos = _cs(this.tilt), sin = _sn(this.tilt);
          const x = rx * cos + relativeY * sin;
          const y = relativeY * cos - rx * sin;
          hit = ((p.p1.x - x) ** 2 + (p.p1.y - y) ** 2 <= rad2) || ((p.p0.x - x) ** 2 + (p.p0.y - y) ** 2 <= rad2);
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
            type: 'skyRing', x: rx, y: relativeY, gain, tier: r.tier, last: r.last, firstHeld,
            combo: this.comboCount, coinType: r.coinType,
            count: this.skyRingsCollected, total: rings.length,
          });
          break;
        }
      }
    }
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
      s.x - this.trainX <= 1120 && s.x - this.trainX > 65) || null;
  }

  requestSupplyStop() {
    const stop = this.supplyOffer();
    if (!stop) return false;
    stop.requested = true;
    return true;
  }

  bankWaystation() {
    return this.settleTowerCoins();
  }

  resupply(ms) {
    if (this.level.fixedBudget) return 0;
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
    if (this.level.fixedBudget) return this.level.newType || 'thin';
    if (this.level && this.level.newType && (this.pool[this.level.newType] || 0) > 0) {
      return this.level.newType;
    }
    const order = ['fat', 'acrobat', 'tall', 'vip', 'thin'];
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
    const raw = this._initDeck?.length ? this._initDeck : SQUAD_CARD_LIST.map(card => card.id);
    const out = [];
    const seen = new Set();
    for (const cid of raw) {
      if (seen.has(cid)) continue;
      const card = SQUAD_CARDS[cid];
      if (card && unlocked.has(card.typeId)) {
        seen.add(cid);
        out.push(cid);
        if (out.length >= DECK_MAX) break;
      }
    }
    if (out.length > 0) return out;
    const starterMatch = STARTER_DECK_IDS.filter((cid) => {
      const card = SQUAD_CARDS[cid];
      return card && unlocked.has(card.typeId);
    });
    return starterMatch.length > 0 ? starterMatch.slice(0, DECK_MAX) : ['sprinter_trio'];
  }

  buildRunCards() {
    const cardIds = this._resolveDeckPool();
    this.deckPool = cardIds;
    const nextPool = Object.fromEntries(Object.keys(TYPE_MAP).map(type => [type, 0]));
    this.runCards = cardIds.map(cid => {
      const card = SQUAD_CARDS[cid];
      const slot = { cardId: cid, typeId: card.typeId, cost: card.cost };
      if (!this.level.fixedBudget) {
        const stock = this.level.pool?.[card.typeId] ?? this.level.maxWeight;
        nextPool[card.typeId] = stock;
        Object.assign(slot, { stock, maxStock: stock });
      }
      return slot;
    });
    this.pool = nextPool;
    const want = this.getInitialSquad();
    let idx = this.runCards.findIndex(s => s.typeId === want && (this.level.fixedBudget || s.stock > 0));
    if (idx < 0) idx = this.runCards.findIndex(s => this.level.fixedBudget || s.stock > 0);
    this.activeSlotIdx = _mx(0, idx);
    this._squadFilter = this.runCards[this.activeSlotIdx]?.typeId || want || 'thin';
    return this.runCards;
  }

  canDeploySlot(idx) {
    const slot = this.runCards && this.runCards[idx];
    return Boolean(slot && (this.level.fixedBudget || slot.stock > 0) && this.remainingBudget() >= slot.cost);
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
    return this.runCards?.find(slot => slot.typeId === typeId) || null;
  }

  grantAdBankCoins(amount = SHOP_AD_BANK_COINS) {
    if (this.level.fixedBudget || !this.isBoardingPhase() || this.adBankUsed) return { ok: false, reason: 'BANK USED' };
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
    if (!typeId || !unlocked.includes(typeId) || (this.level.fixedBudget && !this.getRoleCard(typeId))) return false;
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
    if (this.level.fixedBudget && typeId === _S4) {
      // Occupancy comes from the two physical handrails on each door, including riders still boarding.
      const side = cx < 0 ? -1 : 1;
      for (const x of [side * 124, -side * 124]) {
        for (const y of [-96, -68]) {
          if (!this.people.some(p => p !== moved && !p.fallen && p.typeId === _S4 &&
              Math.abs((p.flying ? p.flyToX : p.p0.x) - x) < 36 &&
              Math.abs((p.doorRailY ?? p.flyToY) - y) < 12)) return { x, y };
        }
      }
      return null;
    }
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
    const formation = !moved && this.formationGuideOpen && FORMATION_GUIDES[this.level.id];
    const marks = formation?.marks;
    // Keep shoulder drops and the door grips above in control of their own placement.
    const guide = marks && _ab(cy - (TRAIN.roofY - 12)) < 22 && marks.find(([role, kind, x]) =>
      (kind === 'crown' ? typeId === 'thin' : kind !== 'span' && role === typeId) &&
      _ab(cx - x) < 24 && !this.people.some(p => !p.fallen && !p.onSideWall && p.typeId === typeId &&
        _ab((p.flying ? p.flyToX : p.p0.x) - x) < 44));
    if (guide) {
      cx = guide[2];
      cy = formation.recipe
        ? formation.recipe.extras.find(([role, x]) => role === typeId && x === cx)?.[2] ?? TRAIN.roofY - 12
        : TRAIN.roofY - (guide[1] === 'front' ? 14 : guide[1] === 'spring' ? 10 : 12);
    }
    const slots = this.getLegoSlots(typeId);
    let best = null;
    let bd = 38;
    for (let i = 0; i < slots.length; i++) {
      const d = _hy(slots[i].x - cx, slots[i].y - cy);
      if (d <= bd) { bd = d; best = slots[i]; }
    }
    return best ? { x: best.x, y: best.y, slot: best } : guide ? { x: cx, y: cy } : null;
  }

  /** Hover preview placement taboo warning (returns concise English warning or '') */
  checkPlacementTaboo(cx, cy, typeId = this.squadFilter) {
    if (!typeId || typeId === 'mix') return '';
    const gap = this.level && this.level.roofGap;
    if (gap && typeId !== _T2 && cx >= gap.minX && cx <= gap.maxX && !this.people.some(p => this.isGapSpan(p)) && cy < TRAIN.roofY + 2) return 'NO GRIP ON GAP!';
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

  /** 行车期【▲ 点按起跳】：顶层瘦猴高弹跃上黄顶天桥/飞坡借力、胖叔压舱咬死车顶、车门挂壁娃甩回挂串队友！ */
  triggerJump() {
    if (this.phase !== _S0) return false;
    const hasCliffhanger = this.hasCliffhanger();
    if ((this.jumpCooldown || 0) > 0 && !hasCliffhanger) {
      this.jumpBufferTimer = 0.28; // 0.28s 宽容输入缓冲，绝命拉手无视冷却
      return false;
    }
    const ta = this.tunnelAlert;
    const perfect = Boolean(ta && ta.walkableDeck && ta.dist >= -25 && ta.dist <= 285);
    if (perfect) {
      this.perfectJumpCount = (this.perfectJumpCount || 0) + 1;
      this.bumpCombo(1);
    }
    const ramps = this.level?.ramps || EMPTY_EVENTS;
    const nearRamp = ramps.some(ramp => _ab(this.trainX - ramp.x) <= 210);
    const rescueOnly = hasCliffhanger && !perfect && !nearRamp;
    const coilJump = !rescueOnly && ((this.duckCharge || 0) >= 0.95 || (this.coilWindow || 0) > 0);
    if (coilJump) {
      this.duckCharge = 0;
      this.coilWindow = 0;
      this.hasUsedCoilJump = true;
      this.coilJumpCount = (this.coilJumpCount || 0) + 1;
      this.bumpCombo(1);
    }
    this.jumpCooldown = 0.50;
    if (!rescueOnly) this.jumpBoostTimer = perfect ? 0.85 : 0.68;
    this.jumpAnimTimer = 0.42;
    this.crouching = false;

    if (nearRamp) this.rampSuperJumpCount = (this.rampSuperJumpCount || 0) + 1;

    const byId = this.syncPeopleIndex();
    const towerSupports = new Set();
    if (perfect) {
      for (const rider of this.people) {
        if (!onTrain(rider)) continue;
        for (const grip of rider.grips) if (grip.kind === 'shoulder') towerSupports.add(grip.targetId);
      }
    }
    let jumpedCount = 0;
    let tossedBack = 0;
    const jumpCues = new Set();
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (!onTrain(p) || p.flying || p.onUnderCarriage) continue;

      // 0) 绝命拉手悬空救人：1.8s 内点起跳瞬间拉回车顶中央安全区 (+4T + 连击)!
      if (p.cliffhanger) {
        p.cliffhanger = null;
        delete p.routeImpact;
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
        p.onSideWall = false;
        delete p.routeImpact;
        this.attachInitialGrips(p);
        p.snapTimer = 0.36;
        if (!jumpCues.has('doorToss')) this._ep({ type: 'doorToss', x: landX, y: landY });
        jumpCues.add('doorToss');
        tossedBack++;
        continue;
      }

      if (rescueOnly || p.onSideWall || towerSupports.has(p.id)) continue;

      // 2) 胖叔是千斤顶压舱石：起跳时死死咬住车顶底盘不离地，稳住全车重心！
      if (p.typeId === _T1) {
        p.snapTimer = 0.25;
        continue;
      }

      let assist = null;
      for (const grip of p.grips) {
        if (grip.kind !== 'person' && grip.kind !== 'shoulder') continue;
        const support = byId.get(grip.targetId);
        const next = jumpAssist(p.typeId, support);
        if (!next || (next.kind === 'belly' && grip.kind !== 'shoulder')) continue;
        assist = next;
        if (assist.kind === 'springboard') p.slungUntil = this.time + 0.8;
        else {
          support.snapTimer = 0.38;
          this.bellyBounceCount = (this.bellyBounceCount || 0) + 1;
        }
        if (!jumpCues.has(assist.kind)) {
          this._ep({ type: assist.kind === 'belly' ? 'bellyBounce' : 'springboardLaunch',
            x: support.p1.x, y: support.p1.y, boost: _rd((assist.multiplier - 1) * 100) });
        }
        jumpCues.add(assist.kind);
        break;
      }

      const heightAboveRoof = _mx(0, TRAIN.roofY - p.p0.y);
      const layerMult = heightAboveRoof >= 24 ? 1.25 : 0.85;
      const typeMult = p.typeId === _T0 ? 1.42 : p.typeId === _T2 ? 1.08 : p.typeId === _T3 ? 0.55 : 0.72;
      const rampMult = nearRamp ? 1.32 : 1.0;
      const spring = p.typeId === _T0 ? 1.25 : 1;
      const downhill = 1 + _mx(0, -this.slopePitch) * 0.65;
      const canyonMult = this.level && this.level.canyonUpdraft ? 1.15 : 1.0;
      const coilMult = coilJump ? 1.36 : 1.0;
      const kick = 3.2 * layerMult * typeMult * (assist?.multiplier ?? 1) * rampMult * spring * downhill * canyonMult * coilMult * (perfect ? 1.12 : 1);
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
      physicalCombo: jumpCues.size > 0,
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
  continueEndlessWave(nextLevel, perkId) {
    this.events.length = 0;
    this.finalCount = 0;
    this.finalScore = 0;
    this.level = nextLevel;
    this.track = trackProfile(nextLevel.slopes, nextLevel.ramps);
    this.scoreReceipt = null;
    this.resetArrivalFeedback();
    this.terminalBrakeActive = false;
    this.jumpCooldown = 0;
    this.jumpBufferTimer = 0;
    this.jumpBoostTimer = 0;
    this.jumpAnimTimer = 0;
    this._wasCrouching = false;
    this._fallBurstCount = 0;
    this._fallBurstTimer = 0;
    this._bonkBurstCount = 0;
    this._bonkBurstTimer = 0;
    this.tunnelBonkTotal = 0;
    this._passedTunnels.clear();
    this._struckTunnels.clear();
    this.tempPerks.clear();
    if (perkId) {
      if (perkId === 'energyDrink') {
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
      delete p.routeImpact;
      delete p.boardingLayer;
      delete p.boardingColumn;
      p.escorted = false;
      p._feverHit = false;
      p.p0.ox = p.p0.x; p.p0.oy = p.p0.y;
      p.p1.ox = p.p1.x; p.p1.oy = p.p1.y;
    }

    for (const [k, v] of Object.entries(nextLevel.pool)) {
      this.pool[k] = (this.pool[k] || 0) + v;
    }
    this.poolDepletedNotified = false;
    if (perkId === 'doorRush') this.airdropPassengers('acrobat', 5);
    if (perkId === 'vipDrop') this.airdropPassengers('vip', 2);

    const carryOver = _mn(4, _mx(0, _fl(this.budgetLeft || 0)));
    this.activeWaystation = null;
    this.comboCount = 0;
    this.peakCombo = 0;
    this.feverTimer = 0;
    this.feverCount = 0;
    this.duckCharge = 0;
    this.coilWindow = 0;
    this.coilJumpCount = 0;
    this.balancedStart = false;
    this.bellyBounceCount = 0;
    this.skywalkAwards.clear();
    this.skywalkDepartures.clear();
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
    this.buildRunCards();
    this.budgetLeft = this.maxBudget() + carryOver;
    this.coinPopTimer = 0.55;
    this.adBankUsed = false;

    this._ep({
      type: 'endlessWave',
      wave: nextLevel.wave,
      perkId,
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
    if (this.level.fixedBudget) return this.remainingBudget();
    let n = 0;
    for (const v of Object.values(this.pool)) n += v;
    return n;
  }

  availableForFilter(filter = this.squadFilter) {
    if (filter === 'mix') return this.poolTotal();
    return this.getStock(filter);
  }

  captureDepartSnapshot() {
    this.departSnapshot = {
      nextPersonId: this.nextPersonId,
      tilt: this.tilt,
      pool: { ...this.pool },
      budgetLeft: this.budgetLeft,
      bonusWeight: this.bonusWeight,
      runCards: this.runCards.map(card => ({ ...card })),
      activeSlotIdx: this.activeSlotIdx,
      adBankUsed: this.adBankUsed,
      reinforcedUsed: this.reinforcedUsed,
      ticketReinforceUsed: this.ticketReinforceUsed,
      airbagCharges: this.gear.airbagCharges,
      people: this.people.filter((p) => !p.fallen).map((p) => ({
        id: p.id,
        typeId: p.typeId,
        cardId: p.cardId || null,
        hyperShop: Boolean(p.hyperShop),
        doorRailY: p.doorRailY, boardingCost: p.boardingCost, boardingStock: p.boardingStock, isHitchhiker: p.isHitchhiker,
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
    if (this.level.fixedBudget) return this.level.maxWeight;
    return (this.level.maxWeight || 12) + (this.bonusWeight || 0);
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

  addBonusWeight(delta = 3, mode = 'ticket') {
    if (this.level.fixedBudget || !this.isBoardingPhase()) return false;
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
    if (this.level.fixedBudget) withReinforce = false;
    const snap = this.departSnapshot;
    if (!snap || !snap.people.length) return false;
    this.phase = 'loading';
    this.events.length = 0;
    this.nextPersonId = snap.nextPersonId;
    this.tilt = snap.tilt; this.tiltV = 0;
    this.speed = 0; this.accelX = 0; this.trainX = 0; this.bumpY = 0; this.bumpAccY = 0;
    this.braking = false; this.brakeAlerted = false; this.terminalBrakeActive = false; this.crouching = false;
    this.activeSlope = null; this.slopePitch = 0;
    this._triggeredRamps = new Set(); this.midStopAlert = null;
    this.midStopStates = (this.level.midStops || []).map((m) => ({ ...m, state: 'idle', holdLeft: m.holdSec || 0.7 }));
    this.settleTime = 0; this.runTime = 0; this.crouchBlend = 0; this.stamina = 1.0; this.leanInput = 0;
    this.skywalkAwards.clear();
    this.skywalkDepartures.clear();
    this.resetArrivalFeedback();
    this.tallRescueCount = 0; this.tunnelBonkTotal = 0;
    this.tunnelAlert = null;
    this.bridgeBank = null;
    this.jumpCooldown = 0; this.jumpBoostTimer = 0; this.jumpBufferTimer = 0;
    this.bridgeRunCount = 0; this.doorRescueCount = 0; this.rampSuperJumpCount = 0; this.perfectJumpCount = 0;
    this.comboCount = 0; this.peakCombo = 0; this.closeCallCount = 0; this._passedTunnels.clear(); this._struckTunnels.clear();
    this.duckCharge = 0; this.coilWindow = 0; this.coilJumpCount = 0;
    this.balancedStart = false; this.bellyBounceCount = 0;
    this.hitchhikers = this._buildHitchhikers(this.level); this.hitchhikersPicked = 0; this.hitchhikerFare = 0; this.hitchhikerScore = 0;
    this.passingTrains = this._buildPassingTrains(this.level); this.passingAlert = null; this.passingActive = null;
    this.resetMail();
    this.skyRings = this._buildSkyRings(this.level); this.skyRingsCollected = 0; this.skyRingFare = 0;
    this.finalCount = 0; this.finalScore = 0; this.mechanicBonusScore = 0;
    this.scoreReceipt = null;
    this.flawless = false; this.feverTimer = 0; this.feverCount = 0; this.feverBonusFare = 0; this.hairlineCount = 0; this.clutchSaveCount = 0; this.clutchSaveFare = 0; this.strikeCount = 0;
    this.stationLine = [];
    if (snap.pool) this.pool = { ...snap.pool };
    if (snap.runCards) {
      this.budgetLeft = snap.budgetLeft;
      this.bonusWeight = snap.bonusWeight;
      this.runCards = snap.runCards.map(card => ({ ...card }));
      this.activeSlotIdx = snap.activeSlotIdx;
      this._squadFilter = this.runCards[this.activeSlotIdx]?.typeId || this.getInitialSquad();
      this.adBankUsed = snap.adBankUsed;
      this.reinforcedUsed = snap.reinforcedUsed;
      this.ticketReinforceUsed = snap.ticketReinforceUsed;
    }
    this.gear.superGrip = false; this.gear.airbagCharges = snap.airbagCharges || 0;
    this.people = snap.people.map((sp) => ({
      id: sp.id, typeId: sp.typeId, cardId: sp.cardId || null,
      spec: TYPE_MAP[sp.typeId], flying: false, flyT: 0, flyDur: 0.13, flyFromX: 0, flyFromY: 0, flyToX: 0, flyToY: 0,
      p0: { x: sp.p0.x, y: sp.p0.y, ox: sp.p0.x, oy: sp.p0.y },
      p1: { x: sp.p1.x, y: sp.p1.y, ox: sp.p1.x, oy: sp.p1.y },
      grips: sp.grips.map((g) => (g.kind === 'anchor'
        ? (ANCHOR_MAP[g.anchorId] ? { kind: 'anchor', anchor: ANCHOR_MAP[g.anchorId], myPart: g.myPart, restLen: g.restLen, strain: 0, breakT: 0 } : null)
        : { kind: g.kind, targetId: g.targetId, targetPart: g.targetPart, myPart: g.myPart, restLen: g.restLen, side: g.side || 0, chainIdx: g.chainIdx || 0, strain: 0, breakT: 0 })).filter(Boolean),
      onSideWall: sp.onSideWall, onUnderCarriage: Boolean(sp.onUnderCarriage),
      hyperShop: Boolean(sp.hyperShop),
      doorRailY: sp.doorRailY, boardingCost: sp.boardingCost, boardingStock: sp.boardingStock, isHitchhiker: sp.isHitchhiker,
      airTime: 0, fallen: false, bridgeRun: null, returning: false, returnContact: false,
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
    this._ep({ type: 'restoreLoading', bonusWeight: withReinforce ? bonusWeight : 0 });
    return true;
  }

  getStock(typeId) {
    if (this.level.fixedBudget) return this.getRoleCard(typeId) ? Math.floor(this.remainingBudget() / this.unitCost(typeId)) : 0;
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

  takeNextType() {
    const unlocked = (this.level && this.level.unlockedTypes) || ['thin'];
    let want = (this.squadFilter && this.squadFilter !== 'mix' && unlocked.includes(this.squadFilter))
      ? this.squadFilter
      : unlocked[0];
    if (!this.canDeploy(want)) return null;
    if (!this.level.fixedBudget) this.pool[want] = _mx(0, (this.pool[want] || 0) - 1);
    return want;
  }

  undoLastBatch() {
    if (!this.isBoardingPhase() || !this.undoStack.length || this.grabbedPerson) return 0;
    const batch = this.undoStack.pop();
    const idSet = new Set(batch.ids);
    let restored = 0;
    const keep = p => {
      if (!idSet.has(p.id)) return true;
      if (!this.level.fixedBudget && p.boardingStock !== false) this.pool[p.typeId] = (this.pool[p.typeId] || 0) + 1;
      restored++;
      return false;
    };
    this.people = this.people.filter(keep);
    this.stationLine = this.stationLine.filter(keep);
    this._indexDirty = true;
    if (restored > 0) {
      if (batch.preState) {
        this.budgetLeft = batch.preState.budgetLeft;
        if (Array.isArray(batch.preState.slotStocks) && Array.isArray(this.runCards)) {
          for (let i = 0; i < this.runCards.length && i < batch.preState.slotStocks.length; i++) {
            this.runCards[i].stock = batch.preState.slotStocks[i];
          }
          for (const tid of Object.keys(this.pool)) this.pool[tid] = 0;
          for (const s of this.runCards) this.pool[s.typeId] = (this.pool[s.typeId] || 0) + s.stock;
        }
        this.activeSlotIdx = batch.preState.activeSlotIdx;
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
    if (cur && cur.typeId === tid && (this.level.fixedBudget || cur.stock > 0) && (free || this.remainingBudget() >= cur.cost)) {
      return cur;
    }
    return this.runCards.find(s => s.typeId === tid && (this.level.fixedBudget || s.stock > 0) && (free || this.remainingBudget() >= s.cost)) || null;
  }

  previewFormation(targetX, targetY, { free = false } = {}) {
    const unlocked = (this.level && this.level.unlockedTypes) || ['thin'];
    const tid = (this.squadFilter && this.squadFilter !== 'mix' && unlocked.includes(this.squadFilter))
      ? this.squadFilter : unlocked[0];
    const rSlot = this._activeLoadoutSlotFor(tid, { free });
    if (!free && !rSlot && !this.canDeploy(tid)) return [];
    const sn = this.snapToLegoSlot(targetX, targetY, tid);
    if (this.level.fixedBudget && tid === _S4 && !sn) return [];
    if (this.checkPlacementTaboo(sn?.x ?? targetX, sn?.y ?? targetY, tid) === 'NO GRIP ON GAP!') return [];
    const rc = rSlot || this.getRoleCard(tid);
    return [{
      typeId: tid, x: sn?.x ?? targetX, y: sn?.y ?? targetY, snapped: Boolean(sn), support: sn?.support,
      door: Boolean(sn && tid === 'acrobat' && (this.level.fixedBudget || sn.slot?.label?.startsWith('DOOR'))),
    }];
  }

  launchAt(targetX, targetY, angleHint = 0, { free = false } = {}) {
    if (!this.isBoardingPhase()) return 0;
    if (!free && this.level.fixedBudget && !this.canDeploySlot(this.activeSlotIdx)) return 0;
    if (!free && !this.level.fixedBudget && this.poolTotal() <= 0) {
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
      slotStocks: this.level.fixedBudget ? null : this.runCards.map(s => s.stock),
      activeSlotIdx: this.activeSlotIdx || 0,
      squadFilter: this._squadFilter,
    };

    let launched = 0;
    let launchedScore = 0;
    let spentCoins = 0;
    const batchIds = [];

    for (const slot of formation) {
      let typeId = null;
      let cardId = null;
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
        cardId = rSlot.cardId;
        if (!this.level.fixedBudget) {
          rSlot.stock--;
          this.pool[typeId]--;
        }
        if (!free) {
          this.budgetLeft = _mx(0, (this.budgetLeft || 0) - rSlot.cost);
          spentCoins += rSlot.cost;
        }
      } else {
        if (free) {
          typeId = wantType;
          spentStock = !this.level.fixedBudget && this.getStock(typeId) > 0;
          if (spentStock) this.pool[typeId]--;
        } else {
          typeId = this.takeNextType();
        }
        if (!typeId) break;
        const rc = this.getRoleCard(typeId);
        cardId = rc?.cardId || null;
        if (!free) {
          const uCost = this.unitCost(typeId);
          this.budgetLeft = _mx(0, (this.budgetLeft || 0) - uCost);
          spentCoins += uCost;
        }
      }

      const spec = TYPE_MAP[typeId];
      const startX = slot.x;
      const startY = 24;
      const pid = this.nextPersonId++;
      this.people.push({
        id: pid,
        typeId,
        cardId,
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
      if (!this.level.fixedBudget && this.undoStack.length > 24) this.undoStack.shift();
      this._ep({ type: 'launch', count: launched, score: launchedScore, x: cx, y: cy, perfect: false, spentCoins });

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
      if (!this.level.fixedBudget && this.poolTotal() === 0 && !this.poolDepletedNotified) {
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
        if (!isWaystation || p.boardingLayer == null) {
          const stack = this.boardingStack(p);
          p.boardingLayer = stack.layer;
          p.boardingColumn = stack.root.id;
        }
        p.stackTier = _mx(p.stackTier || 1, this.getStackTierAtY(_mx(p.p0.y, p.p1.y)));
      }
    }
    this.departCount = this.onBoardCount();
    const st = this.massStats(this._stepStats);
    this.peakHeight = _mx(this.peakHeight, st.maxHeight);
    if (!isWaystation) {
      this.balancedStart = this.departCount >= 2 && _ab(st.norm || 0) <= 0.24;
    }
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
    p.doorRailY = nearDoor ? p.flyToY : null;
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
      const linkedShoulder = support.grips.find(g => g.kind === 'shoulder');
      const side = linkedShoulder ? -(linkedShoulder.side || 1) : (support.p0.x > 0 ? -1 : 1);
      p.grips = [{ kind: 'shoulder', targetId: support.id, myPart: 0, targetPart: 1, side, restLen: 3, strain: 0, breakT: 0 }];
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
      const bridgesGap = Boolean(gap && p.p0.x >= gap.minX && p.p0.x <= gap.maxX && Math.abs(p.p0.y - TRAIN.roofY) < 57);
      if (maxGripX - minGripX >= 36 || bridgesGap || p.grips.length >= 2) {
        p.isCrossBridge = true;
        p.legoTag = bridgesGap ? 'GAP BRIDGED!' : 'CABLE LOCKED!';
        this.legoSnapCount = (this.legoSnapCount || 0) + 1;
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
    if (gap && p.typeId === _T2 && p.p0.x >= gap.minX && p.p0.x <= gap.maxX && Math.abs(p.p0.y - TRAIN.roofY) < 57) {
      const roof = TRAIN_ANCHORS.filter(a => a.kind === 'roof');
      const edges = [roof.findLast(a => a.x < gap.minX), roof.find(a => a.x > gap.maxX)];
      if (edges.every(Boolean)) {
        p.grips = edges.map(anchor => ({ kind: 'anchor', anchor, myPart: 0,
          restLen: Math.hypot(anchor.x - p.p0.x, anchor.y - p.p0.y), strain: 0, breakT: 0 }));
        return;
      }
    }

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

  boardingStack(rider) {
    const byId = this.syncPeopleIndex();
    let layer = 1;
    while (rider && layer < this.people.length) {
      const grip = rider.grips.find(g => g.kind === 'shoulder');
      const support = grip && byId.get(grip.targetId);
      if (!support || !onTrain(support) || support.grabbed) break;
      layer++;
      rider = support;
    }
    return { layer, root: rider };
  }

  passengerLayer(rider) {
    return this.boardingStack(rider).layer;
  }

  beginSkywalk(rider, bridgeX) {
    const column = rider.boardingColumn ?? rider.id;
    let departures = this.skywalkDepartures.get(bridgeX);
    if (!departures) this.skywalkDepartures.set(bridgeX, departures = new Set());
    if (departures.has(column)) return false;
    departures.add(column);
    return true;
  }

  drivingScore() {
    return _mn(10, this.closeCallCount * 2 + this.hairlineCount * 3 + (this.perfectStop ? 3 : 0));
  }

  stationScore() {
    const layers = [0, 0, 0, 0, 0];
    const byId = this.syncPeopleIndex();
    const stackedBases = new Set();
    let kingBonus = 0;
    let sumoBonus = 0;
    let gapBonus = 0;
    for (const rider of this.people) {
      if (!onTrain(rider) || rider.flying || rider.grabbed) continue;
      const layer = rider.boardingLayer ?? (this.isBoardingPhase() ? this.passengerLayer(rider) : 1);
      while (layers.length < layer) layers.push(0);
      layers[layer - 1]++;
      if (rider.typeId === _T3) {
        kingBonus += kingLayerBonus(layerPoints(layer), this.level.royalBonus);
      } else if (rider.typeId === _T1 && !rider.onSideWall) {
        if (rider.escorted) sumoBonus = 8;
      }
      if (this.isGapSpan(rider)) gapBonus = 8;
      const sh = rider.grips.find(g => g.kind === 'shoulder');
      if (sh && byId.has(sh.targetId)) stackedBases.add(sh.targetId);
    }
    if (!sumoBonus && [...stackedBases].some(id => {
      const rider = byId.get(id);
      return rider && onTrain(rider) && rider.typeId === _T1 && !rider.onSideWall;
    })) sumoBonus = 8;
    const skywalkBonus = [...this.skywalkAwards.values()].reduce((sum, n) => sum + n, 0);
    const roleBonus = kingBonus + sumoBonus + skywalkBonus + gapBonus;
    const crew = layers.reduce((sum, count, index) => sum + count * layerPoints(index + 1), 0);
    let gold = 0, routeMax = 0, routeCoins = 0, bonusCoins = 0;
    for (const ring of this.skyRings) {
      const bonus = ring.kind === 'gold';
      if (!bonus) routeMax++;
      if (!ring.collected || ring.carrier || ring.lost) continue;
      if (bonus) bonusCoins++; else routeCoins++;
      gold += COIN_TYPES[ring.coinType || 'regular'].points;
    }
    const mail = this.mail?.state === 'delivered' ? MAIL_SCORE : 0;
    const hitchhiker = this.hitchhikerScore || 0;
    const skill = this.drivingScore();
    const other = crew + roleBonus + mail + hitchhiker + skill;
    return {
      layers, crew, roleBonus, kingBonus, sumoBonus, skywalkBonus, gapBonus,
      gold, routeMax, routeCoins, bonusCoins, mail, hitchhiker, skill,
      total: other + gold,
    };
  }

  isGapSpan(p) {
    const gap = this.level.roofGap;
    return Boolean(gap && p.typeId === 'tall' && p.isCrossBridge && onTrain(p) && !p.grabbed && !p.flying &&
      p.p0.x >= gap.minX && p.p0.x <= gap.maxX && Math.abs(p.p0.y - TRAIN.roofY) < 57 &&
      p.grips.some(g => g.kind === 'anchor' && g.anchor.x < gap.minX) &&
      p.grips.some(g => g.kind === 'anchor' && g.anchor.x > gap.maxX));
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
      this.midStopAlert = null;
      if (this.coinPopTimer > 0) this.coinPopTimer = _mx(0, this.coinPopTimer - dt);
      if (this.shopLvUpTimer > 0) this.shopLvUpTimer = _mx(0, this.shopLvUpTimer - dt);
    } else if (this.phase === _S0) {
      this.stepTrainMotion(dt);
    } else if (this.phase === _S3) {
      this.speed *= Math.exp(-8 * dt);
      this.accelX = 0; this.bumpAccY = 0; this.braking = false;
      this.midStopAlert = null;
      this.settleTime += dt;
    }

    const freeEnergy = this.hasPerk('energyDrink');
    const activeCrouch = this.phase === _S0 && this.crouching && (freeEnergy || this.stamina > 0.04);
    if (this.jumpCooldown > 0) this.jumpCooldown = _mx(0, this.jumpCooldown - dt);
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = _mx(0, this.jumpBufferTimer - dt);
      if (this.jumpCooldown <= 0 && this.phase === _S0) { this.jumpBufferTimer = 0; this.triggerJump(); }
    }
    if (this.jumpBoostTimer > 0) this.jumpBoostTimer = _mx(0, this.jumpBoostTimer - dt);
    if (this.jumpAnimTimer > 0) this.jumpAnimTimer = _mx(0, this.jumpAnimTimer - dt);
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (p.snapTimer > 0) p.snapTimer = _mx(0, p.snapTimer - dt);
    }
    if (activeCrouch) {
      if (!freeEnergy) this.stamina = _mx(0, this.stamina - dt * 0.30);
      this.crouchBlend = _mn(1, this.crouchBlend + dt * 12.5);
      this.duckCharge = _mn(1, (this.duckCharge || 0) + dt / 0.42);
      if (this.duckCharge >= 0.95) this.coilWindow = 1.5;
    } else {
      if (this.phase === _S0 && this.crouching && !freeEnergy && this.stamina <= 0.04 && !this._staminaWasExhausted) {
        this._staminaWasExhausted = true;
        this.lastExhaustedAt = this.time;
        this._ep({ type: 'skillFail', key: 'stamina_empty', x: 0, y: TRAIN.roofY - 60 });
      }
      this.stamina = _mn(1, this.stamina + dt * 0.42);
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
        this.terminalBrakeActive || this.passingAlert || this.hasCliffhanger() ||
        (this.tunnelAlert && this.tunnelAlert.dist < 420)) this.bridgeBank = null;
    }
    const alive = this.onBoardCount();
    const score = this.onBoardScore();
    if (alive > this.peakOnBoard) this.peakOnBoard = alive;
    if (score > this.peakScore) this.peakScore = score;
  }

  /** 到站结算时统计本局「角色技巧与机制高光加分」及「主要折损原因」 */
  computeArrivalBreakdown() {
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
    this.finalCount = aliveNow;
    this.finalScore = this.scoreReceipt.total;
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
      if (ms.autoBank) {
        if (distToStop <= 0) {
          ms.state = 'done';
          this._ep({ type: 'waystationPass', banked: this.bankWaystation() });
        }
        continue;
      }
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
    const termBrakeSpan = tb?.dist || lv.brakeDist || 460;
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
      const maxDecel = tb?.decel ?? 520;
      const desiredV = _mx(22, _sq(_mx(0, rem - 8) * maxDecel * 0.70));
      targetAccel = _mx(-maxDecel, (desiredV - this.speed) * 6.5);
      if (rem <= 12 && this.speed <= 25) {
        this.trainX = lv.distance;
        this.speed = 0; this.accelX = 0; this.braking = false;
        this.terminalBrakeActive = false;
        this.phase = 'arrived';
        this.settleTime = 0;
        if ((this.crouching || this.crouchBlend > 0.32) && this.onBoardCount() >= 2 && this.fallenTotal === 0) {
          const beforeStop = this.drivingScore();
          this.perfectStop = true;
          this._ep({ type: 'perfectStop', bonus: this.drivingScore() - beforeStop });
        }
        this.computeArrivalBreakdown();
        this._ep({
          type: 'arrived',
          count: this.finalCount,
          score: this.finalScore,
          bonus: this.mechanicBonusScore,
        });
        return;
      }
    } else {
      this.braking = false;
      this.terminalBrakeActive = false;
      const grade = this.track.gradeAt(this.trainX);
      const targetV = lv.maxSpeed * (1 - grade * 0.82);
      const load = _mx(0, 1 - this.massStats(this._stepStats).totalMass / 110);
      const engine = lv.accel * (0.66 + load * 0.60);
      targetAccel = _mx(-engine, _mn(engine, (targetV - this.speed) * 3.2)) - grade * 180;
    }

    if (this.feverTimer > 0) this.feverTimer = _mx(0, this.feverTimer - dt);
    if (!midStopHolding) {
      this.accelX += (targetAccel - this.accelX) * _mn(1, dt * 8);
      this.speed = _mx(0, this.speed + this.accelX * dt);
      this.trainX = _mn(lv.distance, this.trainX + this.speed * dt);
    }
    this.runTime += dt;
    // Track motion depends on speed and crouching.
    const speedK = _mn(1.35, this.speed / _mx(1, lv.maxSpeed));
    const bumpMult = _mx(0.42, 1 - 0.32 * (this.crouchBlend || 0));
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
          const beforeDuck = this.drivingScore();
          this.closeCallCount++;
          const afterDuck = this.drivingScore();
          this.stamina = _mn(1, this.stamina + 0.28);
          let topY = TRAIN.roofY;
          for (let j = 0; j < this.people.length; j++) {
            const pj = this.people[j];
            if (!pj.fallen && !pj.onSideWall && pj.p1.y - pj.spec.r1 < topY) topY = pj.p1.y - pj.spec.r1;
          }
          const clr = topY - (tun.clearY || -240);
          if (clr >= -4 && clr <= 18) {
            this.hairlineCount++;
            this._ep({ type: 'hairline', bonus: this.drivingScore() - afterDuck, x: 0, y: (tun.clearY || -240) + 10 });
          }
          this.bumpCombo(1);
          this._ep({ type: 'closeCall', bonus: afterDuck - beforeDuck, combo: this.comboCount, x: 0, y: TRAIN.roofY - 76 });
        }
      }
    }
    this.stepSkyRings(dt);
    this.stepHitchhikers(dt);
    this.stepPassingTrains(dt);

    const slopes = lv.slopes || EMPTY_EVENTS;
    this.activeSlope = slopes.find(slope => this.trainX >= slope.x && this.trainX <= slope.x + slope.len) || null;
    const grade = this.track.gradeAt(this.trainX);
    this.slopePitch += (Math.atan(grade) - this.slopePitch) * _mn(1, dt * 10);

    const ramps = lv.ramps || EMPTY_EVENTS;
    for (let i = 0; i < ramps.length; i++) {
      const ramp = ramps[i];
      if (this.trainX >= ramp.x && this.trainX <= ramp.x + 150 && !this._triggeredRamps.has(i)) {
        this._triggeredRamps.add(i);
        this._ep({ type: 'rampJump', label: ramp.label || 'RAMP JUMP!' });
      }
    }
    this.bumpY = wave * 4.2 * speedK * bumpMult;
    this.bumpAccY = _cs(this.trainX * 0.045) * lv.bumpAmp * speedK * bumpMult;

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
        this._tunnelInfo.jumpAt = tun.jumpAt ?? 125;
        this._tunnelInfo.dist = dist;
        if (!tun.walkableDeck) {
          let lead = -Infinity;
          for (const p of this.people) {
            if (onTrain(p) && !p.onSideWall && !p.onUnderCarriage) {
              const c = _cs(this.tilt), s = _sn(this.tilt);
              lead = Math.max(lead, p.p0.x * c - p.p0.y * s + p.spec.r0, p.p1.x * c - p.p1.y * s + p.spec.r1);
            }
          }
          if (Number.isFinite(lead)) this._tunnelInfo.dist = tun.x - this.trainX - lead;
        }
        alert = this._tunnelInfo;
        break;
      }
    }
    this.tunnelAlert = alert;

  }

  syncPeopleIndex() {
    if (this._indexDirty) {
      this._byId.clear();
      for (const person of this.people) this._byId.set(person.id, person);
      this._indexDirty = false;
    }
    return this._byId;
  }

  stepPhysics(dt, activeCrouch) {
    const active = this._active;
    const byId = this.syncPeopleIndex();
    let activeCount = 0;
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
        if (!p.fallen && p.typeId === _S4) {
          p.doorChainCount = 0;
        }
      }
    }

    // Count the riders held by each Gecko.
    for (let i = activeCount; i < this._activeCount; i++) active[i] = null;
    this._activeCount = activeCount;
    for (let i = 0; i < activeCount; i++) {
      const p = active[i];
      if (p.fallen) continue;
      for (let gi = 0; gi < p.grips.length; gi++) {
        const g = p.grips[gi];
        if (g.kind === 'doorChain') {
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
    // Resolve the actual support chain once per tick, outside the constraint solver.
    for (let i = 0; i < activeCount; i++) {
      const rider = active[i];
      let base = rider;
      rider.sumoSupported = false;
      for (let depth = 0; depth < activeCount; depth++) {
        const link = base.grips.find(g => g.kind === 'shoulder');
        base = link && byId.get(link.targetId);
        if (!base || !onTrain(base) || base === rider) break;
        if (base.typeId === _T1) {
          rider.sumoSupported = true;
          if (this.phase === _S0) base.escorted = true;
          break;
        }
      }
    }
    const passingForce = this.passingActive?.force ?? 0;
    const hill = this.activeSlope ? this.slopePitch : 0;
    const weightShift = this.terminalBrakeActive || _ab(hill) > 0.12;
    const forward = this.terminalBrakeActive || hill < 0;
    let frontAnchor = null, rearAnchor = null;
    for (let i = 0; i < activeCount; i++) {
      const sumo = active[i];
      if (sumo.typeId !== _T1 || !onTrain(sumo) || sumo.flying || sumo.onSideWall || sumo.onUnderCarriage) continue;
      sumo.anchoring = false;
      if (!frontAnchor || sumo.p0.x > frontAnchor.p0.x) frontAnchor = sumo;
      if (!rearAnchor || sumo.p0.x < rearAnchor.p0.x) rearAnchor = sumo;
    }

    for (let i = 0; i < activeCount; i++) {
      const p = active[i];
      if (p.grabbed || p.cliffhanger) continue;
      const damp = p.fallen ? 0.996 : (cb > 0.1 ? 0.968 : 0.985);

      const x = p.p0.x;
      const front = frontAnchor && frontAnchor !== p && frontAnchor.p0.x > _mx(45, x);
      const rear = rearAnchor && rearAnchor !== p && rearAnchor.p0.x < _mn(-45, x);
      const anchor = forward || passingForce ? (front ? frontAnchor : null) : (rear ? rearAnchor : null);
      const shielded = !p.fallen && !p.onSideWall && (p.sumoSupported || anchor);
      const height = _mx(0, TRAIN.roofY - p.p1.y);
      const leverage = _mn(1.55, _mx(0, (height - 48) / 100));
      const push = p.fallen || p.onSideWall ? 0
        : -passingForce * _mn(1.45, height / 92) * (1 - 0.75 * cb) * (shielded ? 0.20 : 1.22) / _mx(0.68, _sq(p.spec.mass));
      let effGx = gx;
      p.routeLoad = _ab(push) / 225 * leverage * (this.passingActive?.pressure ?? 1);
      if (weightShift && !p.fallen && !p.onSideWall && p.typeId !== _T1) {
        if (shielded) {
          effGx *= 0.48;
          if (anchor) anchor.anchoring = anchor.escorted = true;
        } else if (this.level.fixedBudget && !this.terminalBrakeActive) {
          p.routeLoad += leverage * _ab(hill) * 4.5 * (1 - 0.66 * cb) * (p.typeId === _T3 ? 1.18 : 1);
        }
      }
      if (front && push) frontAnchor.anchoring = frontAnchor.escorted = true;

      // p0
      let vx = (p.p0.x - p.p0.ox) * damp;
      let vy = (p.p0.y - p.p0.oy) * damp;
      p.p0.ox = p.p0.x; p.p0.oy = p.p0.y;
      p.p0.x += vx + (effGx + push * 0.45) * dt2;
      p.p0.y += vy + gy * dt2;

      // p1
      vx = (p.p1.x - p.p1.ox) * damp;
      vy = (p.p1.y - p.p1.oy) * damp;
      p.p1.ox = p.p1.x; p.p1.oy = p.p1.y;
      const upright = (!p.fallen && p.grips.length > 0) ? -520 * (1 - cb) : 0;
      p.p1.x += vx + (effGx + push) * dt2;
      p.p1.y += vy + (gy + upright) * dt2;

      p.strainMax = 0;
    }

    const ITERS = 6;
    const glueLv = this.getPerkLevel('glue502');
    const glueMult = glueLv === 0 ? 1.0 : (1.30 + (glueLv - 1) * 0.22);
    const globalGripMult = glueMult * (this.gear.superGrip ? 1.32 : 1.0);
    const powerGrip = (this.balancedStart ? 0.15 : 0);
    const gripBoost = (1.0 + 0.78 * cb + powerGrip) * globalGripMult;
    const ironFat = this.hasPerk('ironFat');
    const steelTall = this.hasPerk('steelTall');

    for (let iter = 0; iter < ITERS; iter++) {
      const isLast = iter === ITERS - 1;
      this.solveBones(cb);
      this.solveGrips(gripBoost, ironFat, steelTall, isLast);
      this.solvePairs(isLast);
      this.solveSurfaces(ironFat, cos, sin);
    }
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
    // 肩部、车顶固定点与车门钩索的抓握约束。
    for (let i = 0; i < n; i++) {
      const p = active[i];
      if (p.fallen) continue;
      let tallBrace;
      if (p.typeId === _T2 && p.grips.length >= 2) {
        tallBrace = (p.isCrossBridge ? 1.85 : 1.42) * (steelTall ? 2.0 : 1.0);
      } else {
        tallBrace = p.isBaseLocked ? 1.35 : (p.isVipLocked ? 1.42 : 1.0);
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
          if (g.kind === 'shoulder') {
            tx = targetPt.x + (g.side || 1) * 21 * this.crouchBlend;
            ty = targetPt.y - 26 + 31 * this.crouchBlend;
            targetBoost = 1.6 * (p.sumoSupported ? 1.5 : 1);
          } else if (g.kind === 'doorChain') {
            tx = targetPt.x;
            ty = targetPt.y + 18 * (g.chainIdx || 1);
            targetBoost = 2.5; // 挂壁娃车门倒挂金钩超稳！
          } else {
            tx = targetPt.x; ty = targetPt.y;
            targetBoost = (targetPerson.spec.shoulderBoost || 1.0)
              * (ironFat && targetPerson.typeId === _T1 ? 1.35 : 1.0);
          }
        }

        const dx = tx - pt.x;
        const dy = ty - pt.y;
        const scale = _mx(_ab(dx), _ab(dy)) || 1;
        const nx = dx / scale, ny = dy / scale;
        const d = _sq(nx * nx + ny * ny) * scale || 0.001;
        if (d > g.restLen) {
          const stretch = d - g.restLen;
          const stiff = g.kind === 'anchor' ? 0.68 : g.kind === 'doorChain' ? 0.64 : 0.46;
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
            const linkRisk = g.kind === 'anchor' ? 0.72 : g.kind === 'doorChain' ? 0.52 : 1.28;
            const modGrip = p.typeId === _T2 ? 1.30 : 1;

            const hyperGrip = p.hyperShop ? 1.15 : 1.0;
            const effGrip = p.spec.gripStrength * gripBoost * targetBoost * tallBrace * modGrip * hyperGrip;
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

  solveSurfaces(ironFat, cos, sin) {
    const railY = this.trackY(this.trainX) + this.bumpY;
    const openGap = this.level.roofGap && !this.people.some(p => this.isGapSpan(p)) ? this.level.roofGap : null;
    const active = this._active, n = this._activeCount;
    // 4) 列车表面、低矮涵洞（含安全气囊护盾）与地面约束
    for (let i = 0; i < n; i++) {
      const p = active[i];
      const onSumoBase = p.grips.some((g) => g.kind !== 'anchor' && this._byId.get(g.targetId)?.typeId === _T1);
      const icyPenalty = this.level.icyRoof && !onSumoBase ? -0.22 : 0;
      const sumoBaseFric = onSumoBase ? 0.12 : 0;
      const effFric = (ironFat || this.level.icyRoof) && p.typeId === _T1
        ? 1
        : _mx(0.14, _mn(0.99, p.spec.roofFric + icyPenalty + sumoBaseFric));
      for (let part = 0; part < 2; part++) {
        const pt = part === 0 ? p.p0 : p.p1;
        const r = part === 0 ? p.spec.r0 : p.spec.r1;
        if (!p.fallen && !p.onSideWall && !p.onUnderCarriage) {
          const out = projectTrainSurface(pt, p.spec, part, this._surfaceOut, p.typeId === _T2 ? null : openGap);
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
            // Side platforms can be reached by a runner, and sit behind the train's path.
            if (tun.sideDeck) continue;
            const localLeft = tun.x - this.trainX;
            const localRight = localLeft + tun.len;
            const x = pt.x * cos - pt.y * sin;
            if (x + r <= localLeft || x - r >= localRight) continue;
            const beam = this.trackY(tun.x) + tun.clearY;
            const y = railY + pt.x * sin + pt.y * cos;
            if (tun.walkableDeck) {
              const top = beam - (tun.depth ?? BRIDGE_DEPTH);
              const previousY = railY + pt.ox * sin + pt.oy * cos;
              if (y + r <= top) continue;
              if (previousY + r <= top + 4) {
                const correction = y + r - top;
                pt.x -= correction * sin;
                pt.y -= correction * cos;
                pt.oy = pt.y;
                continue;
              }
            }
            if (y - r < beam) {
              const clearance = beam + r - y + (this.gear.airbagCharges > 0 ? 4 : 2);
              pt.x += clearance * sin;
              pt.y += clearance * cos;
              // A fully ducked rider can scrape the beam and keep their grip.
              if (!tun.walkableDeck && this.crouchBlend >= 0.80 && clearance <= 28 && p.grips.length) {
                pt.oy = pt.y;
                continue;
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
                if (!tun.walkableDeck) {
                  this.lastBonkAt = this.time;
                  const reason = this.time - this.lastExhaustedAt < 0.85 ? 'stamina' : 'bridge';
                  p.routeImpact = { reason, at: this.time };
                }
                if (!p.screamed) {
                  p.screamed = true;
                  if (!tun.walkableDeck) {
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

  /** 挂壁娃车门大范围飞钩救援：挂在左右车门的挂壁娃会自动伸臂/甩钩捞住从车顶滑落或抛飞的高层队友，保住其原层数高分（最多串3人，宽门4人；点起跳可甩回车顶！） */
  catchDoorChains() {
    if (this.phase !== _S0) return;
    const active = this._active;
    const n = this._activeCount;
    for (let i = 0; i < n; i++) {
      const ac = active[i];
      if (ac.fallen || !ac.onSideWall || ac.typeId !== _S4) continue;
      if ((ac.doorChainCount || 0) >= 4) continue;
      const reachX = 194, minDy = -185, maxDy = 110;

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
          this._ep({ type: 'doorRescue', x: ac.p0.x, y: ac.p0.y, who: p.typeId, savedLayer: p.boardingLayer || 1, combo: this.comboCount });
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
          const sw = _sn(this.runTime * 26 + p.id) * 6;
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
        this.noteRouteLoss(p);
        const comboBroken = (this.phase === _S0 && (this.comboCount || 0) >= 2) ? this.comboCount : 0;
        if (this.phase === _S0) this.comboCount = 0;
        this._ep({ type: 'fall', coins: this.settleTowerCoins(p.id), x: p.p0.x, y: p.p0.y, typeId: p.typeId, scoreWeight: p.spec.scoreWeight, comboBroken });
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
        if (g.kind === 'anchor' && p.isCrossBridge && this.level.roofGap) { g.breakT = 0; continue; }
        const strain = g.strain + (g.kind === 'shoulder' ? p.routeLoad || 0 : 0);
        if (strain > 1.0) {
          g.breakT += dt * (strain - 0.85);
          if (g.breakT > 0.30) {
            if (g.kind === 'shoulder' && p.routeLoad > 1) {
              p.p0.ox += Math.min(5, p.routeLoad * 1.8);
              p.p1.ox += Math.min(6, p.routeLoad * 2.1);
            }
            if (g.kind === 'shoulder' && g.strain <= 1 && p.routeLoad > 0) {
              p.routeImpact = { reason: this.passingActive ? 'express' : 'slope', at: this.time };
            } else if (this.terminalBrakeActive) {
              p.routeImpact = { reason: 'brake', at: this.time };
            }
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
        this.noteRouteLoss(p);
        const comboBroken = (this.phase === _S0 && (this.comboCount || 0) >= 2) ? this.comboCount : 0;
        if (this.phase === _S0) this.comboCount = 0;
        this._fallBurstTimer = 1.0;
        this._fallBurstCount++;
        if (this._fallBurstCount === 3) { this.strikeCount = (this.strikeCount || 0) + 1; this._ep({ type: 'strike', count: 3, x: cx, y: cy }); }
        this._ep({ type: 'fall', coins: this.settleTowerCoins(p.id), x: cx, y: cy, typeId: p.typeId, scoreWeight: p.spec.scoreWeight, comboBroken });
        const failKey = p.typeId === _T0
          ? 'thin_fall'
          : p.typeId === _T1
            ? 'fat_fall'
            : p.typeId === _S4
              ? (p.onSideWall ? 'acrobat_door' : 'acrobat_bonk')
              : p.typeId === _T3
                  ? 'vip_fail'
                  : 'tall_snap';
        this._ep({ type: 'skillFail', key: failKey, typeId: p.typeId, x: cx, y: cy });
      } else {
        if (p.returning && (p.returnContact || p.grips.length > 0)) {
          p.returning = false; p.returnContact = false;
          if (!p.grips.length) this.attachInitialGrips(p);
          if (this.phase === _S0) this.bumpCombo(1);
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
          const panic = p.strainMax > 0.72 || p.grips.length === 0 || this.braking || Boolean(this.passingActive);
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
