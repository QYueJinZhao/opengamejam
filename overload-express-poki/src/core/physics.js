// Fixed-step rider, train, and route simulation shared by the web modes.
import { FORMATION_GUIDES } from './formations.js';
import { COIN_TYPES, assignRouteCoins, routeCoinBudget } from './coins.js';
import { trackProfile } from './terrain.js';
import { RIDE_HEIGHT, TrainSuspension, WHEEL_RADIUS } from './suspension.js';
import { LEVELS, PASSENGER_META, SQUAD_CARDS, SQUAD_CARD_LIST, STARTER_DECK_IDS, DECK_MAX, SKY_RING_REWARD, buildDailyLevel, buildEndlessLevel } from './levels.js';
import { advanceBridgeRun, BRIDGE_DEPTH, tryBridgeRun } from './bridge_run.js';
const _rn=Math.random;
const _T0='thin',_T1='fat',_T3='vip';
const _S0='running',_S1='loading',_S3='arrived',_S4='acrobat';
const _P0='#FACC15',_P1='#22C55E',_P2='#38BDF8',_P3='#A855F7',_P4='#F59E0B',_P5='#F97316';
const { max: _mx, min: _mn, abs: _ab, sin: _sn, cos: _cs, PI: _PI, round: _rd, floor: _fl, hypot: _hy, sqrt: _sq } = Math;

export { LEVELS, PASSENGER_META, buildDailyLevel, buildEndlessLevel };
export const DT = 1 / 120;
export const PLATFORM_FLOOR = 22;
const DEGREE = _PI / 180;
const MIN_TIPPING_ANGLE = 20 * DEGREE;
const GRIP_WARNING = 0.85;
const GRIP_RESCUE_WINDOW = 0.25;
export const TRAIN_TILT_WARNING = 18 * DEGREE;
export const RIDER_SCALE = 1.3;
export const DRIVE_SPEED = Object.freeze({ brake: 0.18, cruise: 0.30, boost: 1.45 });
const CRAWL_SPEED = 12;
const ON_TIME_POINTS = 20;
const MAX_BOARD_HEIGHT = 550;
const gravityFor = level => level.lowGravity ? 560 : 760;

export function legLength(spec) {
  return spec.id === _T1 ? 11 * RIDER_SCALE : Math.max(10 * RIDER_SCALE, spec.r0 * 0.78);
}

export const LAYER_POINTS = Object.freeze([2, 5, 8, 12, 16]);
export const MAIL_SCORE = 10;
export const CRATE_SCORE = 8;
export const KING_RADIUS = 156;
const KING_CLOSE_RANGE = 90;
const CABLE_REACH = 76;
const SUMO_DOUBLE_GRIP = 1.60;
const SUMO_SINGLE_GRIP = 0.55;
const SUMO_SINGLE_SWAY = 1.75;

export function layerPoints(layer) {
  return LAYER_POINTS[Math.min(layer, LAYER_POINTS.length) - 1];
}

export function kingLayerBonus(points, royal) {
  return Math.round(points * (royal ? 1 : 0.5));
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
    r0: 9.5, r1: 10.5, bone: 18,
    mass: 0.62,
    roofFric: 0.40,
    gripStrength: 0.80,
    gripRange: 44,
    maxGrips: 2,
    crouchShrink: 0.50,
    anchorBothEnds: false,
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
    shoulderBoost: 1.48,
    scoreWeight: 1,
    shirt: '#FFF7ED', vest: _P5, pants: '#1E293B', skin: '#F6C291', hat: '#EA580C', shoe: '#334155',
  },
  {
    id: 'acrobat',
    name: PASSENGER_META.acrobat.name,
    feature: PASSENGER_META.acrobat.role,
    r0: 11, r1: 11, bone: 21,
    mass: 0.64,
    roofFric: 0.50,
    gripStrength: 1.45,
    gripRange: 58,
    maxGrips: 3,
    crouchShrink: 0.50,
    anchorBothEnds: true,
    shoulderBoost: 1.0,
    scoreWeight: 1,
    shirt: _P1, pants: '#1E293B', skin: '#F9CFA8', hat: '#EF4444', accent: '#DCFCE7',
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
    shoulderBoost: 1.0,
    scoreWeight: 3, // Heavy loss feedback. Arrival points use the boarding layer.
    shirt: '#1E293B', pants: '#1F2533', skin: '#FCD9B6', hat: '#1E2433', accent: '#EAB308',
  },
].map(spec => ({
  ...spec,
  r0: spec.r0 * RIDER_SCALE,
  r1: spec.r1 * RIDER_SCALE,
  bone: spec.bone * RIDER_SCALE,
  gripRange: spec.gripRange * RIDER_SCALE,
}));

export const TYPE_MAP = Object.fromEntries(BODY_TYPES.map((t) => [t.id, t]));

function roofFriction(rider, icy, sumoBase, ironFat) {
  if ((ironFat || icy) && rider.typeId === _T1) return 1;
  const adjustment = sumoBase ? 0.12 : icy ? -0.22 : 0;
  return _mx(0.14, _mn(0.99, rider.spec.roofFric + adjustment));
}

function buildTrainAnchors() {
  const anchors = [];
  const span = _mx(120, TRAIN.halfW - 17);
  const step = 36;
  for (let x = -span; x <= span; x += step) {
    anchors.push({ id: `roof_${_rd(x)}`, x: _rd(x), y: TRAIN.roofY - 3, kind: 'roof' });
  }
  anchors.push({ id: 'roof_front', x: span, y: TRAIN.roofY - 3, kind: 'roof' });
  return anchors;
}

export const TRAIN_ANCHORS = buildTrainAnchors();
const ANCHOR_MAP = Object.fromEntries(TRAIN_ANCHORS.map((a) => [a.id, a]));

const EMPTY_EVENTS = Object.freeze([]);

function onTrain(p) {
  return !p.fallen && !p.bridgeRun && !p.returning;
}

export function jumpAssist(typeId, support) {
  if (typeId === _T1 || !support || !onTrain(support) || support.flying || support.grabbed) return null;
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
    this.track = trackProfile(this.level.slopes, this.level.ramps, this.level.terrain);
    this.seed = seed;
    this.randomWave = Boolean(options.randomWave);
    this._initDeck = Array.isArray(options.deck) && options.deck.length ? [...options.deck] : null;
    this._squadFilter = 'thin';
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

    this.stationLine = [];
    this.comboCount = 0;
    this.peakCombo = 0;
    this.closeCallCount = 0;
    this._passedTunnels = new Set();
    this._struckTunnels = new Set();
    this._tightTunnels = new Set();
    this.undoStack = [];
    this.departSnapshot = null;

    this._squadFilter = this.getInitialSquad();

    this.deckPool = this._resolveDeckPool();
    this.runCards = [];
    this.activeSlotIdx = 0;
    this.populationLeft = this.maxPopulation();
    this.boardingGift = null;
    this.shopLvUpTimer = 0;

    this.crouching = false;
    this.jumpCooldown = 0;
    this.perfectJumpCount = 0;
    this.jumpBoostTimer = 0;
    this.jumpAnimTimer = 0;
    this.runTime = 0;
    this.crouchBlend = 0;
    this.resetArrivalFeedback();

    this.people = [];
    this.spawnedTotal = 0;
    this.lastLaunchTime = 0;
    this.skywalkClears = new Set();
    this.skywalkDepartures = new Map();
    this.bridgeRunCount = 0;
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
    this.flawless = false; this.feverTimer = 0; this.feverCount = 0; this.hairlineCount = 0; this.clutchSaveCount = 0; this.clutchSaveFare = 0; this.strikeCount = 0;
    this.bellyBounceCount = 0;
    this.grabbedPerson = null;
    this.grabOrigin = null;
    this.clutchSaveCount = 0;
    this.clutchSaveFare = 0;
    this.feverTimer = 0;
    this.feverCount = 0;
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
    this.suspension = new TrainSuspension(this.track, this.trainX, TRAIN);
    this.driveInput = 0;
    this.boostPressed = false;
    this.rampFlight = null;
    this.airLift = 0;
    this.cratesBroken = 0;
    this.boostedSkywalks = new Set();
    this.onTime = false;
    this.onTimeBonus = 0;
    this.terminalBrakeHeld = false;
    this.toyStreak = 0;
    this.lastToyAt = -Infinity;
    this.tipRisk = null;
    this.arrivalLoss = null;
    this.rivalSeconds = new Map();
    this.cannonCoin = false;
    this.kingLoss = null;
    this.lastBonkAt = -Infinity;
    this.fallenTotal = 0;
    this.closeCallCount = 0;
    this.hairlineCount = 0;
    this.perfectStop = false;
    this.terminalFallsBefore = 0;
  }

  noteRouteLoss(rider) {
    const impact = rider.routeImpact;
    const reason = impact && this.time - impact.at <= 2.4 ? impact.reason : 'fall';
    if (rider.typeId === _T3) this.kingLoss = reason === 'king_clash' ? reason : 'king_fell';
    const points = layerPoints(rider.boardingLayer || 1);
    if (!this.arrivalLoss || points > this.arrivalLoss.points ||
        (points === this.arrivalLoss.points && this.arrivalLoss.reason === 'fall')) {
      this.arrivalLoss = { reason, points };
    }
  }

  arrivalTip() {
    if (this.kingLoss) return this.kingLoss;
    if (this.arrivalLoss && this.arrivalLoss.reason !== 'fall') return this.arrivalLoss.reason;
    if (Number.isFinite(this.lastBonkAt)) return 'bridge';
    if (this.arrivalLoss) return 'fall';
    if (!this.finalCount) return 'board';
    if (this.mailbags.some(bag => bag.state === 'ducked')) return 'mail_ducked';
    const score = this.scoreReceipt || this.stationScore();
    if (score.layers.slice(2).some(Boolean) && score.routeCoins < score.routeMax) return 'coins';
    return score.layers.slice(2).some(Boolean) ? 'stack' : score.layers[1] ? 'stack_three' : 'stack_two';
  }

  hasCliffhanger() {
    return this.people.some((p) => !p.fallen && p.cliffhanger);
  }

  setDriveInput(value) {
    const next = this.phase === _S0 ? Math.sign(value) || 0 : 0;
    if (next !== this.driveInput) {
      this.boostPressed = next === 1;
      if (next) this._ep({ type: next === 1 ? 'engineBoost' : 'engineBrake' });
    }
    this.driveInput = next;
    this.crouching = next < 0;
  }

  get boosting() {
    return this.phase === _S0 && this.driveInput > 0 && !this.terminalBrakeActive;
  }

  get arrivalDeadline() {
    return this.level.onTimeTarget ?? Math.round(this.level.distance / (this.level.maxSpeed * 0.96) + 3);
  }

  drivingCue() {
    if (this.phase !== _S0) return null;
    const deck = this.tunnelAlert;
    if (deck && !deck.walkableDeck && deck.dist <= _mx(110, this.speed * 0.42)) {
      return { pedal: 'brake', kind: 'bridge' };
    }
    if (this.passingAlert && (this.passingAlert.active || this.passingAlert.dist <= _mx(145, this.speed * 0.46))) {
      return { pedal: 'brake', kind: 'passing' };
    }
    if (this.terminalBrakeActive) return { pedal: 'brake', kind: 'station' };
    if (this.tipWarning && _ab(this.tilt) >= (this.level.icyRoof ? 13 : 18) * DEGREE) {
      return { pedal: 'brake', kind: 'tilt', progress: this.tipWarning.progress };
    }
    if (this.hasCliffhanger()) return { pedal: 'boost', kind: 'rescue' };
    if (this.people.some(rider => onTrain(rider) && rider.grips.some(grip => grip.tensionTime > 0))) {
      return { pedal: 'brake', kind: 'tension' };
    }
    if (deck?.walkableDeck && deck.dist > -8 && deck.dist <= (deck.jumpAt ?? 125) + _mx(150, this.speed * 0.48) &&
        !this.boostedSkywalks.has(deck.x)) return { pedal: 'boost', kind: 'skywalk' };
    if (!this.rampFlight && (this.level.ramps || []).some((ramp, i) => !this._triggeredRamps.has(i) &&
        ramp.x >= this.trainX - 36 && ramp.x <= this.trainX + _mx(345, this.speed * 0.90))) {
      return { pedal: 'boost', kind: 'ramp' };
    }
    const obstacle = this.track.features.find(feature => feature.x - this.trainX > 120 &&
      feature.x - this.trainX < _mx(260, this.speed * 1.08) &&
      ['rock', 'wash', 'counter', 'seesaw', 'gap', 'crate'].includes(feature.kind));
    if (obstacle) {
      const brake = obstacle.kind === 'wash' || obstacle.kind === 'counter' || obstacle.kind === 'seesaw';
      return { pedal: brake ? 'brake' : 'boost', kind: obstacle.kind };
    }
    if (this.speed > this.level.maxSpeed && this.slopePitch < -0.18) return { pedal: 'brake', kind: 'descent' };
    if (this.speed < this.level.maxSpeed * 0.48 && this.track.gradeAt(this.trainX + 82) > 0.14) {
      return { pedal: 'boost', kind: 'climb' };
    }
    const stop = this.supplyOffer();
    if (stop && stop.x - this.trainX < _mx(135, this.speed * 0.70)) return { pedal: 'brake', kind: 'supply' };
    return null;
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
    p.returning = false;
    p.cliffhanger = p.bridgeRun = p.shoulder = null;
    p.geckoMode = p.geckoLinks = null;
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
    if (p.gifted && this.boardingGift?.role === p.typeId) {
      this.boardingGift.count++;
      p.gifted = false;
    }
    if (!p.usesPopulation) return 0;
    p.usesPopulation = false;
    this.populationLeft++;
    return 1;
  }

  releaseGrabCrew(x, y, platformX = x, platformY = y) {
    const p = this.grabbedPerson;
    if (!p) return null;
    const zone = this.crewDropZone(x, y, platformY);
    const dropY = _mx(-420, _mn(-22, y + p.spec.bone * 0.5));
    const [sn] = zone === 'train' ? this.previewFormation(x, dropY, { moved: p }) : [];
    if (sn?.warning) this._ep({ type: 'legoTaboo', typeId: p.typeId, text: sn.warning, warningTarget: sn.warningTarget, x, y: dropY - 14 });
    if (sn?.blocked) {
      this.cancelGrabCrew();
      return { blocked: true };
    }

    this.grabbedPerson = this.grabOrigin = null;
    p.grabbed = false;
    if (zone === 'refund') {
      const list = p.waiting ? this.stationLine : this.people;
      list.splice(list.indexOf(p), 1);
      this._indexDirty = true;
      const refund = this.refundCrew(p);
      for (const batch of this.undoStack) batch.ids = batch.ids.filter(id => id !== p.id);
      this.undoStack = this.undoStack.filter(batch => batch.ids.length);
      this._ep({ type: 'crewDismiss', x, y, refund, typeId: p.typeId });
      return { dismissed: true, refund };
    }
    if (!sn) {
      this.parkCrew(p, platformX);
      return { parked: true };
    }
    if (p.waiting) {
      this.stationLine.splice(this.stationLine.indexOf(p), 1);
      p.waiting = false;
      this.people.push(p);
      this._indexDirty = true;
    }
    p.boardingLayer = null;
    p.shoulder = sn.support;
    p.cableSeat = sn.cableSeat;
    p.geckoMode = sn.geckoMode;
    p.geckoLinks = sn.links;
    p.shoulderPair = sn.shoulderPair;
    const tx = _mx(-TRAIN.halfW - 24, _mn(TRAIN.halfW + 24, sn.x));
    const ty = sn.snapped ? sn.y : _mn(TRAIN.roofY - 6, sn.y);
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

  _buildPassingTrains(lv) {
    return lv.passingExpress ? [{ ...lv.passingExpress, warned: false, state: 'idle', t: 0 }] : [];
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
          if ((this.crouching || this.crouchBlend > 0.35) && this.onBoardCount() >= 2) {
            this.closeCallCount++;
            this.bumpCombo(1);
            this._ep({ type: 'passingClear', combo: this.comboCount, x: 0, y: TRAIN.roofY - 76 });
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
      if (!p.fallen && !p.flying) { p.p0.oy += 5.5; p.p1.oy += 5.5; p.mood = 'panic'; }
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
    const stops = this.level.mailStops ?? (this.level.mailX ? [this.level.mailX] : []);
    this.mailbags = stops.map(x => ({
      x, state: 'waiting', carrier: null, gates: this.level.tunnels.filter(t => !t.walkableDeck && t.x > x),
      passed: 0, duckedAtPickup: false,
    }));
  }

  get mail() { return this.mailbags[0] ?? null; }

  get nextMail() { return this.mailbags.find(bag => bag.state === 'waiting'); }

  // The lowest roof row cannot reach the bag. A second rider must actually be underneath the reaching hand.
  canReachMail(p) {
    if (!onTrain(p) || p.flying || p.p1.y > TRAIN.roofY - 35) return false;
    if (p.p0.y < TRAIN.roofY - 84) return false;
    return this.people.some(base => base !== p && onTrain(base) && !base.flying &&
      _ab(base.p1.x - p.p0.x) < 43 && base.p1.y > p.p1.y + 9 && _ab(base.p1.y - p.p0.y) < 52);
  }

  stepMail() {
    if (this.phase !== _S0) return;
    for (const bag of this.mailbags) this.updateMailBag(bag);
  }

  updateMailBag(m) {
    if (m.state === 'waiting') {
      const dx = m.x - this.trainX;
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

  trainBaseY() { return this.suspension.baseY(this.track, this.trainX); }

  tunnelClearY(tunnel) {
    const lift = tunnel.lift;
    return tunnel.clearY - (lift ? lift.travel * (0.5 + 0.5 * _cs(this.runTime * 2 * _PI / lift.period)) : 0);
  }

  _buildSkyRings(lv) {
    const dist = (lv && lv.distance) || 3400;
    const lowTuns = (lv?.tunnels || []).filter((t) => !t.walkableDeck);
    const nearLow = (x) => lowTuns.some((t) => x >= t.x - 190 && x <= t.x + t.len + 190);
    const maxCoinPts = routeCoinBudget(lv);
    // Reserve headroom for rare star (+3) & gem (+7) upgrades while keeping total placed coins <= 40% of SS target.
    const profile = lv.routeCoins;
    const rareReserve = profile ? _mn(profile.gems * 7 + profile.stars * 3, maxCoinPts - _mn(11, maxCoinPts))
      : maxCoinPts >= 25 ? 10 : maxCoinPts >= 18 ? 3 : 0;
    const maxCount = profile ? _mn(profile.count, maxCoinPts - rareReserve)
      : _mn(maxCoinPts, _mx(15, maxCoinPts - rareReserve));
    const rings = [];
    let rid = 1;
    const addRing = (x, y, kind = 'sky', val = 1, minGap = 46, toy = null) => {
      if (rings.length >= maxCount) return;
      if (x < 520 || x > dist - 500) return;
      if (rings.some((r) => _ab(r.x - x) < minGap && _ab(r.y - y) < 42)) return;
      rings.push({ id: rid++, x: _rd(x), y: _rd(y), r: toy ? 14 : 26, value: val, kind, toy, collected: false, popT: 0 });
    };
    const stops = lv.midStops || [], obstacles = lv.tunnels || [], ramps = lv.ramps || [];
    const authoredTrack = Boolean(lv.trackDecisions);
    // Give the first crest a complete chain and leave room for ground pickups.
    const arc = [[110, -76, 'balloon'], [195, -92, 'bell'], [278, -116, 'gem'], [365, -101, 'balloon']];
    for (const [i, ramp] of ramps.entries()) {
      const targets = authoredTrack && i > 0 ? arc.slice(0, 1) : arc;
      for (const [dx, dy, toy] of targets) {
        if (!nearLow(ramp.x + dx)) addRing(ramp.x + dx, TRAIN.roofY + dy, 'ramp', 1, 40, toy);
      }
    }
    for (const deck of obstacles) {
      if (!deck.walkableDeck) continue;
      for (const f of authoredTrack ? [0.48] : [0.24, 0.64]) {
        addRing(deck.x + deck.len * f, deck.clearY - (deck.depth ?? BRIDGE_DEPTH) - 12, 'skywalk', 1, 44, 'bell');
      }
    }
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
              x: x + (tier - 1) * 38 + n * 28, y: TRAIN.roofY - RIDE_HEIGHT - (36 + (tier - 1) * 40),
              r: 10, value: 1, collected: false, popT: 0 });
          }
        }
        return;
      }
    };
    const airCount = rings.length;
    if (lv.coinStairsX) addStairs(lv.coinStairsX, dist * 0.71);
    if (rings.length === airCount) addStairs(lv.mailX ? lv.mailX + 105 : 650, dist * 0.83);
    if (authoredTrack) {
      for (const ramp of ramps.slice(1)) {
        for (const [dx, dy, toy] of arc.slice(1)) {
          if (!nearLow(ramp.x + dx)) addRing(ramp.x + dx, TRAIN.roofY + dy, 'ramp', 1, 40, toy);
        }
      }
    }
    const starts = (lv.coinRuns || EMPTY_EVENTS)
      .filter(x => x >= 520 && x + 222 <= dist - 500 && clearSpan(x, x + 222));
    const fillTrail = (start, count) => {
      const limit = _mn(maxCount, rings.length + count);
      for (const [row, height] of [110, 144, 178].entries()) {
        for (let i = 0; i < 5 + row && rings.length < limit; i++) {
          const x = start + i * 28 + row * 11, y = TRAIN.roofY - height;
          if (rings.some(coin => _ab(coin.x - x) < 21 && _ab(coin.y - y) < 21)) continue;
          rings.push({ id: rid++, kind: 'highTrail', tier: row + 3, x, y, r: 10, value: 1,
            collected: false, popT: 0 });
        }
      }
    };
    for (let i = 0; i < starts.length && rings.length < maxCount; i++) {
      fillTrail(starts[i], Math.ceil((maxCount - rings.length) / (starts.length - i)));
    }
    if (profile) {
      for (let x = 600; x + 222 < dist - 500 && rings.length < maxCount; x += 136) {
        if (clearSpan(x, x + 222)) fillTrail(x, maxCount - rings.length);
      }
    }

    rings.sort((a, b) => a.x - b.x);
    assignRouteCoins(rings, lv.id, maxCoinPts, profile);
    const gem = rings.find(r => r.coinType === 'gem');
    const airborneGem = rings.find(r => r.toy === 'gem');
    if (gem && airborneGem) [gem.coinType, airborneGem.coinType] = [airborneGem.coinType, gem.coinType];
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
    const trainY = this.trainBaseY();
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      if (r.popT > 0) r.popT = _mx(0, r.popT - dt);
      if (r.collected || this.phase !== _S0) continue;
      const rx = r.x - this.trainX;
      if (_ab(rx) > TRAIN.halfW + 180) continue;
      const ringY = this.trackY(r.x) + r.y;
      const relativeY = ringY - trainY;
      for (let j = 0; j < this.people.length; j++) {
        const p = this.people[j];
        if (p.fallen || p.flying) continue;
        const rad = r.toy ? r.r + p.spec.r1 + 7 : r.tier ? 21 : r.r + p.spec.r1 + 18;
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
          const flight = this.runTime - p.bellyLaunchAt;
          const risingArc = p.bridgeRun?.phase === 'hop' || p.p1.y < p.bellyLaunchY - 12;
          const nearApex = _ab(p.p1.y - p.p1.oy) <= 1.5;
          if (!this.cannonCoin && (r.coinType === 'gem' || r.coinType === 'star') && flight >= 0.06 && flight <= 0.58 && risingArc && nearApex) {
            this.cannonCoin = true;
            this._ep({ type: 'sceneShot', moment: 'cannonball', x: p.p0.x, y: p.p1.y });
          }
          this.skyRingsCollected = (this.skyRingsCollected || 0) + 1;
          if (!r.tier) this.bumpCombo(1);
          const gain = 1;
          if (r.toy) {
            this.toyStreak = this.runTime - this.lastToyAt < 0.88 ? this.toyStreak + 1 : 1;
            this.lastToyAt = this.runTime;
          }
          const firstHeld = r.tier >= 3 && !this.carriedTowerCoins();
          if (r.tier >= 3) r.carrier = p.id;
          else this.skyRingFare += gain;
          this._ep({
            type: 'skyRing', x: rx, y: relativeY, gain, tier: r.tier, last: r.last, firstHeld,
            combo: this.comboCount, coinType: r.coinType,
            count: this.skyRingsCollected, total: rings.length, toy: r.toy, toyStreak: r.toy ? this.toyStreak : 0,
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
    if (!p) return 1;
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

  getInitialSquad() {
    return this.level.newType || 'thin';
  }

  get squadFilter() {
    return this._squadFilter;
  }

  set squadFilter(typeId) {
    const index = this.runCards.findIndex(slot => slot.typeId === typeId);
    if (index < 0) return;
    this._squadFilter = typeId;
    this.activeSlotIdx = index;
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
    this.deckPool = this._resolveDeckPool();
    this.runCards = this.deckPool.map(cardId => ({ cardId, typeId: SQUAD_CARDS[cardId].typeId }));
    const preferred = this.runCards.findIndex(slot => slot.typeId === this.getInitialSquad());
    this.activeSlotIdx = Math.max(0, preferred);
    this._squadFilter = this.runCards[this.activeSlotIdx].typeId;
  }

  canDeploySlot(idx) {
    const slot = this.runCards[idx];
    return Boolean(slot && this.canDeploy(slot.typeId));
  }

  selectLoadoutSlot(idx) {
    const slot = this.runCards[idx];
    if (!slot) return false;
    this.squadFilter = slot.typeId;
    this._ep({ type: 'selectSquad', typeId: slot.typeId, slotIdx: idx, cardId: slot.cardId });
    return true;
  }

  getRoleCard(typeId) {
    return this.runCards?.find(slot => slot.typeId === typeId) || null;
  }

  isBoardingPhase() {
    return this.phase === _S1 || this.phase === 'waystation';
  }

  selectSquad(typeId) {
    return this.selectLoadoutSlot(this.runCards.findIndex(slot => slot.typeId === typeId));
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
      if (gap) slots.push({ x: (gap.minX + gap.maxX) / 2, y: TRAIN.roofY - 42,
        w: 94, h: 34, tag: 'SPAN GAP', color: '#2DD4BF', kind: 'bridge' });
    } else if (typeId === _T0) {
      slots.push({ x: _rd(-118 * kW), y: TRAIN.roofY - 58, w: 66, h: 30, tag: 'PARKOUR', color: _P2, kind: 'parkour' });
      slots.push({ x: 0, y: TRAIN.roofY - 64, w: 66, h: 30, tag: 'JUMP ZONE', color: _P2, kind: 'parkour' });
      slots.push({ x: _rd(118 * kW), y: TRAIN.roofY - 58, w: 66, h: 30, tag: 'PARKOUR', color: _P2, kind: 'parkour' });
    }
    return slots.filter((sl) => !this.isLegoSlotTaken(sl));
  }

  isLegoSlotTaken(sl) {
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (p.fallen) continue;
      const px = p.flying ? p.flyToX : p.p0.x;
      const py = p.flying ? p.flyToY : p.p0.y;
      if (_hy(px - sl.x, py - sl.y) < 34) return true;
    }
    return false;
  }

  crownAt(x, y, moved = null) {
    return this.people.find(p => p !== moved && p.typeId === _T3 && onTrain(p) && !p.grabbed &&
      _ab(x - (p.flying ? p.flyToX : p.p1.x)) < 30 &&
      y >= (p.flying ? p.flyToY - p.spec.bone : p.p1.y) - 66 &&
      y <= (p.flying ? p.flyToY - p.spec.bone : p.p1.y) + 4);
  }

  sumoPyramid(x, y, moved) {
    if (y > TRAIN.roofY - 34) return null;
    const bases = this.people.filter(p => p !== moved && p.typeId === _T1 && onTrain(p) &&
      !p.flying && !p.grabbed && p.p0.y >= TRAIN.roofY - 38 &&
      !p.grips.some(g => g.kind === 'shoulder'));
    let nearest = null, reach = 31;
    for (let i = 0; i < bases.length; i++) {
      for (let j = i + 1; j < bases.length; j++) {
        const a = bases[i], b = bases[j];
        const width = _ab(a.p1.x - b.p1.x);
        if (width < 36 || width > 88 || _ab(a.p1.y - b.p1.y) > 27) continue;
        if (this.people.some(p => p !== moved && onTrain(p) && (p.flying
          ? p.shoulder === a.id || p.shoulder === b.id || p.shoulderPair?.some(link => link.id === a.id || link.id === b.id)
          : p.grips.some(grip => grip.kind === 'shoulder' && (grip.targetId === a.id || grip.targetId === b.id))))) continue;
        const center = (a.p1.x + b.p1.x) / 2;
        const shouldersY = (a.p1.y + b.p1.y) / 2;
        const distance = _hy(x - center, y - shouldersY + 48);
        if (distance >= reach) continue;
        reach = distance;
        nearest = {
          x: center, y: shouldersY - 29 * RIDER_SCALE,
          shoulderPair: [a, b].map(p => ({ id: p.id, x: p.p1.x, y: p.p1.y })),
        };
      }
    }
    return nearest;
  }

  geckoLanding(x, y, moved) {
    const gap = this.level.roofGap;
    if (gap && x >= gap.minX && x <= gap.maxX && _ab(y - TRAIN.roofY) < 55 &&
        !this.people.some(p => p !== moved && !p.grabbed && p.geckoMode === 'span' && (p.flying || this.isGapSpan(p)))) {
      let left, right;
      for (const anchor of TRAIN_ANCHORS) {
        if (anchor.kind !== 'roof') continue;
        if (anchor.x < gap.minX) left = anchor;
        if (anchor.x > gap.maxX) { right = anchor; break; }
      }
      if (left && right) return { x: (gap.minX + gap.maxX) / 2, y: TRAIN.roofY - 17, geckoMode: 'span', links: [left, right] };
    }
    if (y > TRAIN.roofY - 7 || _ab(x) > TRAIN.halfW) return null;
    // A brace needs one reachable end on each side of the drop.
    const nearest = [null, null];
    const distances = [CABLE_REACH, CABLE_REACH];
    let nearKing = null;
    for (const rider of this.people) {
      if (rider === moved || !onTrain(rider) || rider.flying || rider.grabbed || rider.geckoMode === 'tie') continue;
      const dx = rider.p1.x - x;
      const dist = _hy(dx, rider.p1.y - y);
      if (rider.typeId === _T3) {
        if (dist < CABLE_REACH) nearKing = rider;
        continue;
      }
      if (_ab(dx) < 12) continue;
      const side = dx < 0 ? 0 : 1;
      if (dist < distances[side]) {
        nearest[side] = rider;
        distances[side] = dist;
      }
    }
    if (!nearest[0] || !nearest[1]) {
      return nearKing ? { x, y, blocked: true, warning: 'HANDS OFF!', warningTarget: nearKing.id } : null;
    }
    if (_ab(nearest[0].p1.y - nearest[1].p1.y) > 42) return null;
    const links = nearest.map(p => ({ x: p.p1.x, y: p.p1.y, id: p.id }));
    if (this.people.some(p => p !== moved && this.isRoofTie(p) &&
        links.every(link => p.grips.some(grip => grip.kind === 'tie' && grip.targetId === link.id)))) {
      return { x, y, blocked: true, warning: 'CABLE ALREADY SET!' };
    }
    return { x: (links[0].x + links[1].x) / 2, y: (links[0].y + links[1].y) / 2,
      geckoMode: 'tie', links };
  }

  snapToLegoSlot(cx, cy, typeId = this.squadFilter, moved = null) {
    const king = this.crownAt(cx, cy, moved);
    if (king) {
      if (typeId === _T1) return { x: cx, y: cy, blocked: true, warning: 'TOO HEAVY!', warningTarget: king.id };
      const kx = king.flying ? king.flyToX : king.p1.x;
      const dir = cx >= kx ? 1 : -1;
      const gap = this.level.roofGap;
      const side = [48 * dir, -48 * dir, 78 * dir, -78 * dir].map(delta => kx + delta).find(x =>
        _ab(x) < TRAIN.halfW - 12 && (!gap || x < gap.minX || x > gap.maxX || this.people.some(p => this.isGapSpan(p))) &&
        !this.people.some(p => p !== moved && onTrain(p) &&
          _ab(x - (p.flying ? p.flyToX : p.p0.x)) < 25 && (p.flying ? p.flyToY : p.p0.y) > TRAIN.roofY - 45));
      return { x: side ?? cx, y: side == null ? cy : TRAIN.roofY - 12, blocked: side == null,
        warning: 'CROWN!', warningTarget: king.id };
    }
    if (typeId === _T1 || typeId === _T3) {
      const pyramid = this.sumoPyramid(cx, cy, moved);
      if (pyramid) return pyramid;
    }
    if (cy > TRAIN.roofY + 22 && _ab(cx) <= TRAIN.halfW + TRAIN.noseW) {
      return { x: cx, y: cy, blocked: true, warning: typeId === _T3 ? 'MY SHOES!' : 'ROOF ONLY!' };
    }
    if (typeId === _S4) {
      const landing = this.geckoLanding(cx, cy, moved);
      if (landing) return landing;
    }
    if (!this.level.strictQueue && TYPE_MAP[typeId]) {
      let best = null, closest = 32;
      for (const p of this.people) {
        if (p === moved || p.typeId === _T3 || !onTrain(p) || p.flying || p.grabbed) continue;
        const cableSeat = typeId === _T3 && this.isRoofCable(p);
        if (p.geckoMode === 'tie' && !cableSeat) continue;
        const x = cableSeat ? (p.p0.x + p.p1.x) / 2 : p.p1.x;
        const y = cableSeat ? (p.p0.y + p.p1.y) / 2 : p.p1.y;
        if (this.people.some(sitting => sitting !== moved && onTrain(sitting) &&
            (sitting.flying ? sitting.shoulder === p.id || sitting.shoulderPair?.some(link => link.id === p.id)
              : sitting.grips.some(grip => grip.kind === 'shoulder' && grip.targetId === p.id)))) continue;
        const d = _hy(cx - x, cy - (y - 48));
        if (d < closest) { closest = d; best = { x, y, rider: p, cableSeat }; }
      }
      if (best) {
        if (typeId === _T1 && best.rider.typeId !== _T1) return { x: cx, y: cy, blocked: true, warning: 'TOO HEAVY!' };
        return { x: best.x, y: best.y - 26 * RIDER_SCALE, support: best.rider.id, cableSeat: best.cableSeat };
      }
    }
    if (typeId === _T3) return { x: cx, y: cy, blocked: true, warning: 'MY SHOES!' };
    if (!typeId || typeId === _S4 || typeId === 'mix' || this.level.strictQueue) return null;
    const formation = !moved && this.formationGuideOpen && FORMATION_GUIDES[this.level.id];
    // A crown mark displays the cap, but its bottom anchor is the recipe's base.
    const recipe = formation?.recipe;
    if (recipe && _ab(cy - (TRAIN.roofY - 12)) < 22) {
      const positions = recipe.first.flatMap(([x, , role, , halfWidth]) =>
        role !== typeId ? [] : halfWidth ? [x - halfWidth, x + halfWidth] : [x]);
      const x = positions.find(position => _ab(cx - position) < 24 && !this.people.some(p =>
        !p.fallen && p.typeId === typeId && _ab(p.flyToX - position) < 20));
      if (x !== undefined) return { x, y: TRAIN.roofY - 12 };
    }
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
    if (gap && typeId !== _S4 && cx >= gap.minX && cx <= gap.maxX && !this.people.some(p => this.isGapSpan(p)) && cy < TRAIN.roofY + 2) return 'NO GRIP ON GAP!';
    return '';
  }

  /** Top riders can jump into a skywalk or boost off a ramp. */
  triggerJump({ ramp, skywalk, rescue = false } = {}) {
    if (this.phase !== _S0) return false;
    const hasCliffhanger = this.hasCliffhanger();
    if (this.jumpCooldown > 0 && !hasCliffhanger) return false;
    const ta = this.tunnelAlert;
    const perfect = skywalk ?? Boolean(ta && ta.walkableDeck && ta.dist >= -25 && ta.dist <= 285);
    if (perfect) {
      this.perfectJumpCount = (this.perfectJumpCount || 0) + 1;
      this.bumpCombo(1);
    }
    const ramps = this.level?.ramps || EMPTY_EVENTS;
    const nearRamp = ramp ?? ramps.some(item => _ab(this.trainX - item.x) <= 210);
    const rescueOnly = rescue || (hasCliffhanger && !perfect && !nearRamp);
    this.jumpCooldown = 0.50;
    if (!rescueOnly) this.jumpBoostTimer = perfect ? 0.85 : 0.68;
    this.jumpAnimTimer = 0.42;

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
      if (!onTrain(p) || p.flying) continue;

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

      if (rescueOnly || towerSupports.has(p.id) || p.typeId === _T1 || p.typeId === _T3 ||
          p.geckoMode === 'span' || p.geckoMode === 'tie') continue;

      let assist = null;
      for (const grip of p.grips) {
        if (grip.kind !== 'person' && grip.kind !== 'shoulder') continue;
        const support = byId.get(grip.targetId);
        const next = jumpAssist(p.typeId, support);
        if (!next || (next.kind === 'belly' && grip.kind !== 'shoulder')) continue;
        assist = next;
        p.bellyLaunchAt = this.runTime;
        p.bellyLaunchY = p.p1.y;
        support.bellyBounceAt = this.time;
        support.snapTimer = 0.38;
        this.bellyBounceCount = (this.bellyBounceCount || 0) + 1;
        if (!jumpCues.has(assist.kind)) {
          this._ep({ type: 'bellyBounce',
            x: support.p1.x, y: support.p1.y, boost: _rd((assist.multiplier - 1) * 100) });
        }
        jumpCues.add(assist.kind);
        break;
      }

      const heightAboveRoof = _mx(0, TRAIN.roofY - p.p0.y);
      const layerMult = heightAboveRoof >= 24 ? 1.25 : 0.85;
      const typeMult = p.typeId === _T0 ? 1.42 : 0.72;
      const rampMult = nearRamp ? 1.32 : 1.0;
      const spring = p.typeId === _T0 ? 1.25 : 1;
      const downhill = 1 + _mx(0, -this.slopePitch) * 0.65;
      const canyonMult = this.level && this.level.canyonUpdraft ? 1.15 : 1.0;
      const kick = 3.2 * layerMult * typeMult * (assist?.multiplier ?? 1) * rampMult * spring * downhill * canyonMult * (perfect ? 1.12 : 1);
      p.p0.oy = p.p0.y + kick * 0.82;
      p.p1.oy = p.p1.y + kick * 1.05;
      jumpedCount++;
    }

    this._ep({
      type: 'jump',
      count: jumpedCount,
      tossedBack,
      superJump: nearRamp,
      perfectJump: perfect,
      physicalCombo: jumpCues.size > 0,
      x: 0,
      y: TRAIN.roofY - 70,
    });
    return true;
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
    this.track = trackProfile(nextLevel.slopes, nextLevel.ramps, nextLevel.terrain);
    this.scoreReceipt = null;
    this.resetArrivalFeedback();
    this.terminalBrakeActive = false;
    this.jumpCooldown = 0;
    this.jumpBoostTimer = 0;
    this.jumpAnimTimer = 0;
    this._fallBurstCount = 0;
    this._fallBurstTimer = 0;
    this._bonkBurstCount = 0;
    this._bonkBurstTimer = 0;
    this.tunnelBonkTotal = 0;
    this._passedTunnels.clear();
    this._struckTunnels.clear(); this._tightTunnels.clear();
    this.tempPerks.clear();
    if (perkId) {
      if (perkId === 'brakePads') {
        this.tempPerks.add(perkId);
      } else if (perkId !== 'tieCrew' && perkId !== 'vipDrop') {
        this.perks.add(perkId);
        this.perkLevels[perkId] = _mn(3, (this.perkLevels[perkId] || 0) + 1);
      }
    }

    this.phase = 'loading';
    this.loadLeft = nextLevel.loadTime;
    this.settleTime = 0;
    this.trainX = 0;
    this.suspension.place(this.track, this.trainX);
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
      p.usesPopulation = p.gifted = false;
      delete p.swayZone;
      delete p.swayUntil;
      delete p.savedWobble;
      delete p.swayUnbraced;
      delete p.bellyLaunchAt;
      delete p.skywalks;
      p.p0.ox = p.p0.x; p.p0.oy = p.p0.y;
      p.p1.ox = p.p1.x; p.p1.oy = p.p1.y;
    }

    this.activeWaystation = null;
    this.comboCount = 0;
    this.peakCombo = 0;
    this.feverTimer = 0;
    this.feverCount = 0;
    this.bellyBounceCount = 0;
    this.skywalkClears.clear();
    this.skywalkDepartures.clear();
    this.passingTrains = this._buildPassingTrains(nextLevel);
    this.passingAlert = null;
    this.passingActive = null;
    this.resetMail();
    this.skyRings = this._buildSkyRings(nextLevel);
    this.skyRingsCollected = 0;
    this.skyRingFare = 0;
    this.buildRunCards();
    this.populationLeft = this.maxPopulation();
    const role = perkId === 'tieCrew' ? _S4 : perkId === 'vipDrop' ? _T3 : null;
    this.boardingGift = role ? { role, count: 2 } : null;
    if (role) this.airdropPassengers(role);
    this._ep({ type: 'endlessWave', wave: nextLevel.wave, population: this.populationLeft });
  }

  airdropPassengers(typeId) {
    // Unused free places remain selectable until the player builds a legal seat.
    const targets = typeId === _T3
      ? this.people.filter(p => onTrain(p) && !p.flying && p.typeId !== _T3)
        .map(p => this.isRoofCable(p) ? [(p.p0.x + p.p1.x) / 2, (p.p0.y + p.p1.y) / 2 - 48]
          : [p.p1.x, p.p1.y - 48]).sort((a, b) => _ab(b[0]) - _ab(a[0]))
      : [[-86, TRAIN.roofY - 38], [86, TRAIN.roofY - 38], [0, TRAIN.roofY - 38]];
    for (const [x, y] of targets) {
      if (!this.giftCount(typeId)) break;
      const [seat] = this.previewFormation(x, y, { typeId });
      if (!seat || seat.blocked || !this.launchAt(x, y, 0, { typeId })) continue;
      const p = this.people.at(-1);
      p.flyFromY = -470;
      p.flyDur = 0.32;
      p.p0.y = p.p0.oy = p.flyFromY;
      p.p1.y = p.p1.oy = p.flyFromY - p.spec.bone;
    }
  }

  captureDepartSnapshot() {
    this.departSnapshot = {
      nextPersonId: this.nextPersonId,
      tilt: this.tilt,
      populationLeft: this.populationLeft,
      boardingGift: this.boardingGift && { ...this.boardingGift },
      activeSlotIdx: this.activeSlotIdx,
      airbagCharges: this.gear.airbagCharges,
      people: this.people.filter((p) => !p.fallen).map((p) => ({
        id: p.id,
        typeId: p.typeId,
        cardId: p.cardId || null,
        geckoMode: p.geckoMode,
        hyperShop: Boolean(p.hyperShop),
        usesPopulation: p.usesPopulation, gifted: p.gifted,
        flyToX: p.flyToX, flyToY: p.flyToY,
        flags: [p.isBaseLocked, p.isEdgeGuard, p.isParkourReady].map(Boolean),
        p0: { x: p.p0.x, y: p.p0.y },
        p1: { x: p.p1.x, y: p.p1.y },
        grips: p.grips.map((g) => (g.kind === 'anchor'
          ? { kind: 'anchor', anchorId: g.anchor.id, myPart: g.myPart, restLen: g.restLen }
          : { kind: g.kind, targetId: g.targetId, targetPart: g.targetPart, myPart: g.myPart, restLen: g.restLen, side: g.side || 0, triangle: g.triangle })),
      })),
    };
  }

  maxPopulation() {
    return this.level.maxPop;
  }

  remainingPopulation() {
    return this.populationLeft;
  }

  /** Restore the departure formation and its occupied population slots. */
  restoreDepartSnapshotToLoading() {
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
    this.settleTime = 0; this.runTime = 0; this.crouchBlend = 0;
    this.skywalkClears.clear();
    this.skywalkDepartures.clear();
    this.track = trackProfile(this.level.slopes, this.level.ramps, this.level.terrain);
    this.resetArrivalFeedback();
    this.tunnelBonkTotal = 0;
    this.tunnelAlert = null;
    this.bridgeBank = null;
    this.jumpCooldown = 0; this.jumpBoostTimer = 0; this.jumpAnimTimer = 0;
    this.bridgeRunCount = 0; this.rampSuperJumpCount = 0; this.perfectJumpCount = 0;
    this.comboCount = 0; this.peakCombo = 0; this.closeCallCount = 0; this._passedTunnels.clear(); this._struckTunnels.clear(); this._tightTunnels.clear();
    this.bellyBounceCount = 0;
    this.passingTrains = this._buildPassingTrains(this.level); this.passingAlert = null; this.passingActive = null;
    this.resetMail();
    this.skyRings = this._buildSkyRings(this.level); this.skyRingsCollected = 0; this.skyRingFare = 0;
    this.finalCount = 0; this.finalScore = 0; this.mechanicBonusScore = 0;
    this.scoreReceipt = null;
    this.flawless = false; this.feverTimer = 0; this.feverCount = 0; this.hairlineCount = 0; this.clutchSaveCount = 0; this.clutchSaveFare = 0; this.strikeCount = 0;
    this.stationLine = [];
    this.populationLeft = snap.populationLeft;
    this.boardingGift = snap.boardingGift && { ...snap.boardingGift };
    this.squadFilter = this.runCards[snap.activeSlotIdx].typeId;
    this.gear.superGrip = false; this.gear.airbagCharges = snap.airbagCharges || 0;
    this.people = snap.people.map((sp) => ({
      id: sp.id, typeId: sp.typeId, cardId: sp.cardId || null,
      spec: TYPE_MAP[sp.typeId], flying: false, flyT: 0, flyDur: 0.13, flyFromX: 0, flyFromY: 0, flyToX: sp.flyToX, flyToY: sp.flyToY,
      p0: { x: sp.p0.x, y: sp.p0.y, ox: sp.p0.x, oy: sp.p0.y },
      p1: { x: sp.p1.x, y: sp.p1.y, ox: sp.p1.x, oy: sp.p1.y },
      grips: sp.grips.map((g) => (g.kind === 'anchor'
        ? (ANCHOR_MAP[g.anchorId] ? { kind: 'anchor', anchor: ANCHOR_MAP[g.anchorId], myPart: g.myPart, restLen: g.restLen, strain: 0, breakT: 0 } : null)
        : { kind: g.kind, targetId: g.targetId, targetPart: g.targetPart, myPart: g.myPart, restLen: g.restLen, side: g.side || 0, triangle: g.triangle, strain: 0, breakT: 0 })).filter(Boolean),
      hyperShop: Boolean(sp.hyperShop),
      usesPopulation: sp.usesPopulation, gifted: sp.gifted,
      airTime: 0, fallen: false, bridgeRun: null, returning: false, returnContact: false,
      screamed: false, perfect: true, strainMax: 0, mood: 'happy', tiltHint: 0,
      isBaseLocked: sp.flags[0], isEdgeGuard: sp.flags[1], isParkourReady: sp.flags[2], geckoMode: sp.geckoMode,
    }));
    this._indexDirty = true;
    this.departSnapshot = null;
    this.undoStack.length = 0;
    this.lastLaunchTime = this.time || 0;
    this._ep({ type: 'restoreLoading' });
    return true;
  }

  giftCount(role) {
    return this.boardingGift?.role === role ? this.boardingGift.count : 0;
  }

  canDeploy(typeId) {
    return (this.remainingPopulation() > 0 || this.giftCount(typeId) > 0) && Boolean(this.getRoleCard(typeId));
  }

  undoLastBatch() {
    if (!this.isBoardingPhase() || !this.undoStack.length || this.grabbedPerson) return 0;
    const batch = this.undoStack.pop();
    const ids = new Set(batch.ids);
    let restored = 0;
    const keep = p => {
      if (!ids.has(p.id)) return true;
      this.detachCrew(p);
      this.refundCrew(p);
      restored++;
      return false;
    };
    this.people = this.people.filter(keep);
    this.stationLine = this.stationLine.filter(keep);
    this._indexDirty = true;
    if (restored > 0) this._ep({ type: 'undo', count: restored });
    return restored;
  }

  previewFormation(targetX, targetY, { free = false, moved = null, typeId = this.squadFilter } = {}) {
    const tid = moved?.typeId ?? typeId;
    if (!TYPE_MAP[tid] || (!moved && !free && !this.canDeploy(tid))) return [];
    const snap = this.snapToLegoSlot(targetX, targetY, tid, moved);
    const x = snap?.x ?? targetX, y = snap?.y ?? targetY;
    const gap = this.level.roofGap;
    if (tid === _T1 && !snap?.shoulderPair && !snap?.support && gap && x >= gap.minX && x <= gap.maxX) {
      return [{ typeId: tid, x, y, blocked: true, warning: 'TOO HEAVY!' }];
    }
    if (!snap?.blocked && this.checkPlacementTaboo(x, y, tid) === 'NO GRIP ON GAP!') return [];
    return [{ typeId: tid, x, y, ...snap, snapped: Boolean(snap) }];
  }

  launchAt(targetX, targetY, angleHint = 0, { free = false, typeId = this.squadFilter } = {}) {
    if (!Number.isFinite(targetX) || !Number.isFinite(targetY) || !this.isBoardingPhase() || (!free && !this.canDeploy(typeId))) return 0;
    const cx = _mx(-TRAIN.halfW - 55, _mn(TRAIN.halfW + 65, targetX));
    const cy = _mx(-MAX_BOARD_HEIGHT, _mn(-22, targetY));
    const [slot] = this.previewFormation(cx, cy, { free, typeId });
    if (!slot) return 0;
    if (slot.warning) this._ep({ type: 'legoTaboo', typeId, text: slot.warning, warningTarget: slot.warningTarget, x: cx, y: cy - 14 });
    if (slot.blocked) return 0;

    const gifted = !free && this.giftCount(typeId) > 0;
    const usesPopulation = !free && !gifted;
    const spec = TYPE_MAP[typeId];
    const startX = slot.x;
    const startY = 24;
    const id = this.nextPersonId++;
    this.people.push({
      id,
      typeId,
      cardId: this.getRoleCard(typeId)?.cardId || null,
      usesPopulation, gifted,
      spec,
      flying: true,
      flyT: 0,
      flyDur: 0.12,
      shoulder: slot.support,
      cableSeat: slot.cableSeat,
      shoulderPair: slot.shoulderPair,
      geckoMode: slot.geckoMode,
      geckoLinks: slot.links,
      flyFromX: startX,
      flyFromY: startY,
      flyToX: _mx(-TRAIN.halfW - 44, _mn(TRAIN.halfW + 52, slot.x)),
      flyToY: _mx(-MAX_BOARD_HEIGHT, _mn(-22, slot.y)),
      p0: { x: startX, y: startY, ox: startX, oy: startY },
      p1: { x: startX, y: startY - spec.bone, ox: startX, oy: startY - spec.bone },
      grips: [],
      airTime: 0,
      airSpin: 0,
      lastAng: null,
      fallen: false,
      bridgeRun: null,
      returning: false,
      returnContact: false,
      screamed: false,
      perfect: false,
      strainMax: 0,
      mood: 'happy',
      tiltHint: angleHint,
    });
    if (gifted) this.boardingGift.count--;
    if (usesPopulation) this.populationLeft--;
    this.spawnedTotal++;
    this._indexDirty = true;
    this.lastLaunchTime = this.time || 0;
    this.undoStack.push({ ids: [id] });
    this._ep({ type: 'launch', count: 1, score: spec.scoreWeight, x: cx, y: cy, perfect: false });
    return 1;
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
    this._ep({ type: 'depart', count: this.departCount, score: this.onBoardScore() });
    return true;
  }

  finishFly(p) {
    p.flying = false;
    const byId = this.syncPeopleIndex();
    const canSupport = base => base && onTrain(base) && !base.grabbed && !base.flying && base.typeId !== _T3 &&
      (p.typeId !== _T1 || base.typeId === _T1) && (base.geckoMode !== 'tie' || p.cableSeat) &&
      (!p.cableSeat || this.isRoofCable(base, byId));
    const bases = p.shoulderPair?.map(link => byId.get(link.id)).filter(canSupport);
    const support = bases?.[0] ?? byId.get(p.shoulder);
    if (p.typeId === _T3 && !canSupport(support)) {
      p.fallen = true;
      this.refundCrew(p);
      this._ep({ type: 'legoTaboo', typeId: _T3, text: 'MY SHOES!', x: p.flyToX, y: p.flyToY });
      return;
    }

    const horizontal = p.geckoMode === 'span' || p.geckoMode === 'tie';
    const safe = horizontal
      ? { x: p.flyToX, y: p.flyToY }
      : this.pushOutOfTrain(p.flyToX, p.flyToY, p.spec.r0);
    p.p0.x = safe.x - (horizontal ? p.spec.bone / 2 : 0);
    p.p0.y = safe.y;
    p.p1.x = safe.x + (horizontal ? p.spec.bone / 2 : (p.tiltHint || 0) * 6);
    p.p1.y = horizontal ? safe.y : safe.y - p.spec.bone;
    // 去掉隐形节拍随机差速，保持每次落手物理手感 100% 稳定可预期
    p.p0.ox = p.p0.x;
    p.p0.oy = p.p0.y - 0.22;
    p.p1.ox = p.p1.x;
    p.p1.oy = p.p1.y - 0.22;

    this.attachInitialGrips(p);
    const shoulderGrip = (base, side, restLen, triangle = false, cable = false) =>
      ({ kind: 'shoulder', targetId: base.id, myPart: 0, targetPart: cable ? 2 : 1,
        side, restLen, triangle, strain: 0, breakT: 0 });
    if (bases?.length === 2) {
      p.grips = bases.map((base, i) => shoulderGrip(base, i === 0 ? -1 : 1, p.typeId === _T3
        ? _mx(10, _ab(base.p1.x - p.p0.x) - 3)
        : _mx(16, _hy(base.p1.x - p.p0.x, base.p1.y - p.p0.y) - 1.5), true));
    } else if (canSupport(support)) {
      const linkedShoulder = support.grips.find(g => g.kind === 'shoulder');
      const side = linkedShoulder ? -(linkedShoulder.side || 1) : (support.p0.x > 0 ? -1 : 1);
      p.grips = [shoulderGrip(support, side, 3, false, p.cableSeat)];
    }
    p.shoulder = p.shoulderPair = null;
    p.cableSeat = false;
    this.evaluateLegoPlacement(p);
    this._ep({
      type: 'grab',
      x: safe.x,
      y: safe.y,
      grips: p.grips.length,
      typeId: p.typeId,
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
    p.isEdgeGuard = false;
    p.isParkourReady = false;
    if (p.typeId === _T1) {
      const shoulders = p.grips.filter(g => g.kind === 'shoulder');
      if (shoulders.length === 2) p.legoTag = 'PYRAMID LOCKED!';
      else if (shoulders.length === 1) p.legoTag = 'WOBBLY STACK';
      else if (p.p0.y >= TRAIN.roofY - 36) {
        p.isBaseLocked = true;
        p.legoTag = p.p0.x >= 95 ? 'FRONT ANCHOR!' : 'BASE LOCKED!';
        this.legoSnapCount = (this.legoSnapCount || 0) + 1;
      }
    } else if (p.typeId === _S4) {
      if (p.geckoMode === 'span') {
        p.legoTag = 'GAP BRIDGED!';
      } else if (p.geckoMode === 'tie') {
        p.legoTag = 'CABLE LOCKED!';
      }
    } else if (p.typeId === _T3) {
      p.royalSeat = this.royalSeat(p);
      p.legoTag = p.royalSeat === 'iron' ? 'IRON PALANQUIN!' : p.royalSeat === 'soft' ? 'CABLE PALANQUIN!' : 'ROYAL BALANCE!';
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
    // The King can only retain a placed shoulder connection.
    if (p.typeId === _T3) return;
    const spec = p.spec;
    if (this.isBoardingPhase() && _ab(p.p0.x) > TRAIN.halfW + spec.r0 + 22) return;
    const cands = [];
    const gap = this.level && this.level.roofGap;
    if (p.geckoLinks?.length === 2) {
      const span = p.geckoMode === 'span';
      p.grips = p.geckoLinks.map((link, i) => {
        const point = i === 0 ? p.p0 : p.p1;
        const joint = span ? { kind: 'anchor', anchor: link } : { kind: 'tie', targetId: link.id, targetPart: 1 };
        return { ...joint, myPart: i, restLen: _mx(8, _hy(link.x - point.x, link.y - point.y)), strain: 0, breakT: 0 };
      });
      return;
    }

    for (let i = 0; i < TRAIN_ANCHORS.length; i++) {
      const a = TRAIN_ANCHORS[i];
      // 车顶断口没有中间锚点。
      if (gap && a.kind === 'roof' && a.x >= gap.minX && a.x <= gap.maxX) continue;
      const d0 = _hy(a.x - p.p0.x, a.y - p.p0.y);
      const d1 = _hy(a.x - p.p1.x, a.y - p.p1.y);
      const bestD = _mn(d0, d1);
      const reach = spec.gripRange * 1.15;
      if (bestD <= reach) {
        cands.push({
          priority: bestD * 0.72,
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

    for (let i = 0; i < this.people.length; i++) {
      const o = this.people[i];
      if (o.id === p.id || o.typeId === _T3 || o.flying || !onTrain(o)) continue;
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
        cands.push({
          priority: minD * fatBonus,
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

    cands.sort((a, b) => a.priority - b.priority);
    p.grips.length = 0;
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
      let support = grip && byId.get(grip.targetId);
      if (!support && this.isRoofTie(rider, byId)) {
        const ends = rider.grips.filter(g => g.kind === 'tie').map(g => byId.get(g.targetId));
        support = ends[0].p1.y > ends[1].p1.y ? ends[0] : ends[1];
      }
      if (!support || !onTrain(support) || support.grabbed || support.typeId === _T3) break;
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

  kingRivals() {
    const kings = this.people.filter(p => p.typeId === _T3 && onTrain(p) && !p.grabbed && !p.flying);
    const pairs = [];
    for (let i = 0; i < kings.length; i++) {
      const a = kings[i];
      for (let j = i + 1; j < kings.length; j++) {
        const b = kings[j];
        const distance = _ab(a.p0.x - b.p0.x);
        if (distance < KING_RADIUS) pairs.push({ a, b, distance });
      }
    }
    return pairs;
  }

  pushRivalKings(dt) {
    for (const { a, b, distance } of this.kingRivals()) {
      const direction = Math.sign(b.p0.x - a.p0.x) || 1;
      const closePush = distance < KING_CLOSE_RANGE ? 2.2 : 1;
      const elbow = (1 - distance / KING_RADIUS) * 46 * closePush * dt * direction;
      a.p0.ox += elbow; a.p1.ox += elbow * 1.65;
      b.p0.ox -= elbow; b.p1.ox -= elbow * 1.65;
      const key = Math.min(a.id, b.id) + ':' + Math.max(a.id, b.id);
      const pair = this.rivalSeconds.get(key);
      if (pair) {
        const previously = pair.seconds;
        pair.seconds += dt;
        if (previously < 0.38 && pair.seconds >= 0.38) {
          this._ep({ type: 'royalRivals', x: (a.p1.x + b.p1.x) / 2, y: (a.p1.y + b.p1.y) / 2 });
        }
      }
      else this.rivalSeconds.set(key, { a: a.id, b: b.id, seconds: dt });
      a.routeImpact = { reason: 'king_clash', at: this.time };
      b.routeImpact = { reason: 'king_clash', at: this.time };
    }
  }

  blackBridgeDanger() {
    return this.phase === _S0 && this.level.tunnels.some((bridge, index) => !bridge.walkableDeck &&
      !this._passedTunnels.has(index) && this.trainX >= bridge.x - TRAIN.halfW - 195 &&
      this.trainX <= bridge.x + bridge.len + TRAIN.halfW + 40);
  }

  stationScore() {
    const layers = [0, 0, 0, 0, 0];
    let kingBonus = 0;
    for (const rider of this.people) {
      if (!onTrain(rider) || rider.flying || rider.grabbed) continue;
      const layer = rider.boardingLayer ?? (this.isBoardingPhase() ? this.passengerLayer(rider) : 1);
      while (layers.length < layer) layers.push(0);
      layers[layer - 1]++;
      if (rider.typeId === _T3) {
        kingBonus += kingLayerBonus(layerPoints(layer), this.level.royalBonus);
      }
    }
    const crew = layers.reduce((sum, count, index) => sum + count * layerPoints(index + 1), kingBonus);
    let gold = 0, routeMax = 0, routeCoins = 0, bonusCoins = 0;
    for (const ring of this.skyRings) {
      const bonus = ring.kind === 'gold';
      if (!bonus) routeMax++;
      if (!ring.collected || ring.carrier || ring.lost) continue;
      if (bonus) bonusCoins++; else routeCoins++;
      gold += COIN_TYPES[ring.coinType || 'regular'].points;
    }
    const mail = this.mailbags.reduce((points, bag) => points + (bag.state === 'delivered' ? MAIL_SCORE : 0), 0);
    const crates = this.cratesBroken * CRATE_SCORE;
    const loot = gold + mail + crates;
    return {
      layers, crew, kingBonus, loot, gold, routeMax, routeCoins, bonusCoins, mail, crates,
      onTimeBonus: this.onTimeBonus, total: crew + loot + this.onTimeBonus,
    };
  }

  isRoofTie(p, byId = this.syncPeopleIndex()) {
    return p.geckoMode === 'tie' && onTrain(p) && !p.grabbed && !p.flying && p.grips.filter(g => {
      const target = g.kind === 'tie' && byId.get(g.targetId);
      return target && target.typeId !== _T3 && onTrain(target) && !target.grabbed;
    }).length === 2;
  }

  isRoofCable(p, byId) {
    return this.isRoofTie(p, byId) || this.isGapSpan(p);
  }

  royalSeat(rider, byId = this.syncPeopleIndex()) {
    let shoulders = 0, sumos = 0;
    for (const grip of rider.grips) {
      if (grip.kind !== 'shoulder') continue;
      const base = byId.get(grip.targetId);
      if (!base || !onTrain(base) || base.grabbed || base.typeId === _T3) continue;
      if (grip.targetPart === 2) {
        if (this.isRoofCable(base, byId)) return 'soft';
        continue;
      }
      shoulders++;
      if (grip.triangle && base.typeId === _T1) sumos++;
    }
    return sumos === 2 ? 'iron' : shoulders ? 'solo' : null;
  }

  isGapSpan(p) {
    const gap = this.level.roofGap;
    return Boolean(gap && p.typeId === _S4 && p.geckoMode === 'span' && onTrain(p) && !p.grabbed && !p.flying &&
      p.p0.x >= gap.minX && p.p0.x <= gap.maxX && Math.abs(p.p0.y - TRAIN.roofY) < 57 &&
      p.grips.some(g => g.kind === 'anchor' && g.anchor.x < gap.minX) &&
      p.grips.some(g => g.kind === 'anchor' && g.anchor.x > gap.maxX));
  }

  get lateForMastery() {
    return this.phase === _S3 && Boolean(this.level.trackDecisions) && this.runTime > this.arrivalDeadline;
  }

  rankScore(score) {
    return this.lateForMastery ? _mn(score, this.level.targets[2] - 1) : score;
  }

  rankOf(score) {
    const t = this.level.targets;
    score = this.rankScore(score);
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
      if (this.shopLvUpTimer > 0) this.shopLvUpTimer = _mx(0, this.shopLvUpTimer - dt);
    } else if (this.phase === _S0) {
      this.stepTrainMotion(dt);
    } else if (this.phase === _S3) {
      this.speed *= Math.exp(-8 * dt);
      this.accelX = 0; this.bumpAccY = 0; this.braking = false;
      this.midStopAlert = null;
      this.settleTime += dt;
    }

    const activeCrouch = this.phase === _S0 && this.crouching;
    if (this.jumpCooldown > 0) this.jumpCooldown = _mx(0, this.jumpCooldown - dt);
    if (this.jumpBoostTimer > 0) this.jumpBoostTimer = _mx(0, this.jumpBoostTimer - dt);
    if (this.jumpAnimTimer > 0) this.jumpAnimTimer = _mx(0, this.jumpAnimTimer - dt);
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (p.snapTimer > 0) p.snapTimer = _mx(0, p.snapTimer - dt);
    }
    this.crouchBlend = activeCrouch ? _mn(1, this.crouchBlend + dt * 14) : _mx(0, this.crouchBlend - dt * 8.8);
    const stats = this.massStats(this._stepStats);
    this.stepDrivingLaunch(stats.totalMass);
    this.track.advance(dt, this.suspension.wheels);
    const moving = this.phase === _S0;
    const pose = this.suspension.advance(this.track, dt, this.trainX, this.tilt, this.tiltV, {
      gravity: gravityFor(this.level), mass: stats, drive: moving ? this.driveInput : 0,
      accelX: this.accelX, terminalBrake: this.terminalBrakeActive,
    });
    this.tilt = pose.tilt; this.tiltV = pose.tiltV;
    this.airLift = this.suspension.airborne ? _mx(0, this.trackY(this.trainX) - this.suspension.y) : 0;
    if (moving) this.stepTerrainFeatures();
    if (this.rampFlight && this.suspension.landingSpeed > 0) {
      this.rampFlight = null;
      this._ep({ type: 'rampLand', x: 0, y: 0, strength: this.suspension.landingSpeed });
    }
    this.stepTipping(dt);
    this.stepPhysics(dt, activeCrouch);
    this.stepSkyRings(dt);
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

  stepDrivingLaunch(cargoMass) {
    if (this.phase === _S0 && this.boosting) {
      const speedRatio = this.speed / this.level.maxSpeed;
      const deck = this.tunnelAlert;
      const ramps = this.level.ramps || EMPTY_EVENTS;
      const index = ramps.findIndex((ramp, i) => !this._triggeredRamps.has(i) &&
        this.trainX >= ramp.x && this.trainX < ramp.x + 80);
      const atRail = !this.suspension.airborne || (this.airLift < 18 && this.suspension.vy < 0);
      if (index >= 0 && speedRatio >= 1.02 && !this.rampFlight && atRail) {
        this._triggeredRamps.add(index);
        const strength = _mn(1, (speedRatio - 1) / 0.45);
        this.rampFlight = true;
        this.suspension.launch(strength, cargoMass);
        this.jumpCooldown = 0;
        this.triggerJump({ ramp: true, skywalk: false });
        this._ep({ type: 'rampLaunch', x: 0, y: TRAIN.roofY - 26, strength });
      } else if (speedRatio >= 0.95 && deck?.walkableDeck && deck.dist <= deck.jumpAt && deck.dist > -8 &&
          !this.boostedSkywalks.has(deck.x) && this.triggerJump({ ramp: false, skywalk: true })) {
        this.boostedSkywalks.add(deck.x);
      } else if (this.boostPressed && this.hasCliffhanger()) {
        this.triggerJump({ ramp: false, skywalk: false, rescue: true });
      }
    }
    this.boostPressed = false;
  }

  stepTerrainFeatures() {
    const [rear, front] = this.suspension.wheels;
    const nose = TRAIN.halfW + TRAIN.noseW;
    const c = _cs(this.tilt), s = _sn(this.tilt);
    const frontX = this.trainX + nose * c - TRAIN.floorY * s;
    for (const feature of this.track.features) {
      if (feature.kind === 'rock' && !feature.cleared && rear.x >= feature.x) {
        if (!feature.rearTouched && rear.x <= feature.x + feature.len && rear.contact) {
          feature.rearTouched = true;
          if (this.speed < this.level.maxSpeed) {
            this.speed = _mx(CRAWL_SPEED, this.speed * 0.82);
            this.tiltV += 0.58;
            this._ep({ type: 'rockBump', x: rear.x - this.trainX, y: TRAIN.floorY });
          }
        }
        if (rear.x > feature.x + feature.len) {
          feature.cleared = true;
          if (!feature.rearTouched) this._ep({ type: 'rockClear', x: rear.x - this.trainX, y: TRAIN.floorY });
        }
      }
      if (feature.kind === 'gap' && !feature.checked && front.x >= feature.x + feature.len * 0.38) {
        feature.checked = true;
        const lipClearance = this.trackY(front.x) - front.y - WHEEL_RADIUS;
        if (front.x < feature.x + feature.len && !front.contact && lipClearance < 13 &&
            (this.speed < this.level.maxSpeed * 0.92 || lipClearance < 0)) {
          this.speed = _mx(CRAWL_SPEED, this.speed * 0.55);
          this.suspension.vy += 74;
          this.tiltV += 1.55;
          this._ep({ type: 'gapDrop', x: front.x - this.trainX, y: TRAIN.floorY });
        }
      }
      if (feature.kind !== 'crate' || feature.cleared || frontX < feature.x - feature.len / 2) continue;
      const crateTop = this.trackY(feature.x) - feature.height;
      const bodyX = _mn(nose, (feature.x - this.trainX + TRAIN.floorY * s) / c);
      const bodyY = this.trainBaseY() + bodyX * s + TRAIN.floorY * c;
      if (bodyY < crateTop) {
        if (this.trainX > feature.x + 30) feature.cleared = true;
        continue;
      }
      feature.cleared = true;
      const anchor = this.people.some(rider => rider.typeId === _T1 && onTrain(rider) && !rider.flying &&
        rider.p0.x >= 66 && rider.p0.y > TRAIN.roofY - 42);
      feature.broken = this.speed >= this.level.maxSpeed * (anchor ? 0.83 : 1.04);
      if (feature.broken) this.cratesBroken++;
      else {
        this.speed = _mx(CRAWL_SPEED, this.speed * 0.62);
        this.suspension.vy -= 22;
        this.tiltV += 0.64;
      }
      this._ep({ type: feature.broken ? 'crateSmash' : 'crateBump', x: feature.x - this.trainX,
        y: crateTop - this.trackY(this.trainX), anchor, front: front.contact });
    }
  }

  get tipWarning() {
    if (!this.tipRisk || this.tipRisk.spilled) return null;
    const deck = this.tunnelAlert;
    // Let a low-risk wobble yield to the skywalk takeoff window.
    if (_ab(this.tilt) < MIN_TIPPING_ANGLE && deck?.walkableDeck &&
        deck.dist > -60 && deck.dist <= (deck.jumpAt ?? 125) + 30) return null;
    return this.tipRisk;
  }

  exposedTowerTop() {
    const carrying = new Set(), tied = new Set();
    const byId = this.syncPeopleIndex();
    for (const rider of this.people) {
      if (!onTrain(rider) || rider.flying || rider.cliffhanger) continue;
      if (this.isRoofTie(rider, byId)) {
        for (const grip of rider.grips) {
          const target = grip.kind === 'tie' && byId.get(grip.targetId);
          if (target && onTrain(target)) tied.add(this.boardingStack(target).root.id);
        }
      }
      for (const grip of rider.grips) {
        if (grip.kind === 'shoulder') carrying.add(grip.targetId);
      }
    }

    let top = null, topLayer = 0, tipAngle = Infinity;
    for (const rider of this.people) {
      if (!onTrain(rider) || rider.flying || rider.cliffhanger || carrying.has(rider.id) ||
          !rider.grips.some(grip => grip.kind === 'shoulder')) continue;
      const { layer, root } = this.boardingStack(rider);
      if (tied.has(root.id) || this.isGapSpan(root) || rider.royalSeat === 'soft') continue;
      const singleSumo = rider.typeId === _T1 && rider.sumoSupportCount === 1;
      if (!singleSumo && (root.typeId === _T1 || layer < (rider.typeId === _T3 ? 3 : 4))) continue;

      // Roof friction sets the role order. Height adds leverage to a shoulder hold.
      const gripAngle = singleSumo ? 21 * DEGREE : Math.atan(roofFriction(rider, this.level.icyRoof, false, false));
      const minimum = _mx(MIN_TIPPING_ANGLE, gripAngle - _mx(0, layer - 3) * 1.9 * DEGREE);
      if (minimum < tipAngle || (minimum === tipAngle && layer > topLayer)) {
        top = rider;
        topLayer = layer;
        tipAngle = minimum;
      }
    }
    return top && { rider: top, tipAngle };
  }

  stepTipping(dt) {
    const angle = _ab(this.tilt);
    const warnAngle = (this.level.icyRoof ? 13 : 16) * DEGREE;
    if (this.phase !== _S0 || this.speed < 40 || angle < warnAngle - 2 * DEGREE) {
      this.tipRisk = null;
      return;
    }
    if (this.tipRisk?.spilled || (!this.tipRisk && angle < warnAngle)) return;
    const exposed = this.exposedTowerTop();
    if (!exposed) { this.tipRisk = null; return; }

    const { rider, tipAngle } = exposed;
    if (!this.tipRisk) {
      this.tipRisk = { riderId: rider.id, progress: 0, spilled: false };
      this._ep({ type: 'tipWarning' });
    }
    const risk = this.tipRisk;
    if (risk.riderId !== rider.id) {
      risk.riderId = rider.id;
      risk.progress = 0;
    }
    if (this.crouchBlend >= 0.55 || angle < warnAngle) {
      risk.progress = _mx(0, risk.progress - dt * 3.5);
      return;
    }
    const load = (angle - warnAngle) / (tipAngle - warnAngle);
    risk.progress = _mn(angle < tipAngle ? 0.96 : 1, risk.progress + dt * load / 0.62);
    if (risk.progress < 1) return;

    // Spend this tilt episode on the exposed top. The rest of the tower keeps its grips.
    risk.spilled = true;
    const link = rider.grips.find(grip => this.isTowerJoint(rider, grip));
    rider.grips.length = 0;
    rider.routeImpact = { reason: 'tip', at: this.time };
    const side = Math.sign(this.tilt);
    const snapped = this.releaseTower(rider, link, side);
    for (const point of [rider.p0, rider.p1]) {
      if (!snapped) {
        point.ox = point.x - side * 230 * dt;
        point.oy = point.y + 58 * dt;
      }
    }
    this._ep({ type: 'tipSpill', riderId: rider.id, x: rider.p1.x, y: rider.p1.y, snapped });
  }

  isTowerJoint(rider, grip) {
    if (this.phase !== _S0 || (grip.kind !== 'shoulder' && grip.kind !== 'tie')) return false;
    const target = this._byId.get(grip.targetId);
    return rider.typeId === _T3 || rider.boardingLayer >= 2 || (grip.kind === 'tie' && target?.boardingLayer >= 2);
  }

  releaseTower(rider, grip, side) {
    if (!grip || rider.grips.some(link => link.kind === 'shoulder' || link.kind === 'tie')) return false;
    const contact = grip.myPart === 1 ? rider.p1 : rider.p0;
    const centerX = (rider.p0.x + rider.p1.x) * 0.5;
    const centerY = (rider.p0.y + rider.p1.y) * 0.5;
    const spin = side * 8.1;
    const throwX = side * 205;
    for (const point of [rider.p0, rider.p1]) {
      const vx = throwX - (point.y - centerY) * spin;
      const vy = -104 + (point.x - centerX) * spin;
      point.ox -= vx * DT;
      point.oy -= vy * DT;
    }
    this._ep({ type: 'towerBreak', riderId: rider.id, typeId: rider.typeId, x: contact.x, y: contact.y });
    return true;
  }

  /** 到站时汇总三项得分与主要折损原因。 */
  computeArrivalBreakdown() {
    if (this.phase === 'arrived') this.settleTowerCoins();
    const aliveNow = this.onBoardCount();
    this.flawless = this.departCount >= 4 && this.fallenTotal === 0 && aliveNow >= 4;
    if (this.phase === _S3) {
      for (const mail of this.mailbags) {
        if (mail.state !== 'aboard') continue;
        const arrived = this.people.some(p => p.id === mail.carrier && onTrain(p));
        mail.state = arrived && mail.passed === mail.gates.length ? 'delivered' : 'lost';
      }
    }
    this.scoreReceipt = this.stationScore();
    this.mechanicBonusScore = this.scoreReceipt.total - aliveNow;
    this.finalCount = aliveNow;
    this.finalScore = this.scoreReceipt.total;
  }

  stepTrainMotion(dt) {
    const lv = this.level;
    const rem = lv.distance - this.trainX;
    const groundGrade = this.suspension.airborne ? 0 : this.track.gradeAt(this.trainX);
    // trainX measures horizontal distance, so project gravity onto the rail and back onto X.
    const gradeAccel = -gravityFor(lv) * groundGrade / (1 + groundGrade * groundGrade);
    const mass = this.massStats(this._stepStats).totalMass;
    if (this.driveInput < 0 && this.drivingCue()?.kind === 'supply') this.requestSupplyStop();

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
            this._ep({ type: 'waystationArrive', banked });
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
    const maxDecel = tb?.decel ?? 520;
    const termBrakeSpan = _mx(tb?.dist || lv.brakeDist || 460, this.speed ** 2 / (2 * maxDecel) + this.speed * 0.2 + 100);
    const termWarnSpan = termBrakeSpan + _mx(300, this.speed * 0.9);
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
      targetAccel = -480 + gradeAccel;
    } else if (this.terminalBrakeActive || rem <= termBrakeSpan) {
      if (!this.terminalBrakeActive) this.terminalFallsBefore = this.fallenTotal;
      this.braking = true;
      this.terminalBrakeActive = true;
      if (!this.brakeAlerted) {
        this.brakeAlerted = true;
        this._ep({ type: 'braking', label: (tb && tb.label) || 'TERMINAL BRAKE!' });
      }
      if (this.crouching && this.crouchBlend > 0.5) this.terminalBrakeHeld = true;
      const limit = lv.maxSpeed * (this.driveInput < 0 ? DRIVE_SPEED.brake : this.driveInput > 0 ? 0.88 : DRIVE_SPEED.cruise);
      const desiredV = _mn(limit, _mx(22, _sq(_mx(0, rem - 8) * maxDecel * 0.94)));
      const motorCommand = (desiredV - this.speed) * 6.5 - gradeAccel;
      targetAccel = _mx(-maxDecel, _mn(lv.accel / (1 + mass / 16), motorCommand)) + gradeAccel;
      if (rem <= 12 && this.speed <= 25) {
        this.trainX = lv.distance;
        this.speed = 0; this.accelX = 0; this.braking = false;
        this.terminalBrakeActive = false;
        this.phase = 'arrived';
        this.settleTime = 0;
        if (this.terminalBrakeHeld && this.crouchBlend >= 0.55 && this.onBoardCount() > 0 && this.fallenTotal === this.terminalFallsBefore) {
          this.perfectStop = true;
          this._ep({ type: 'perfectStop' });
        }
        const crewDelivered = this.onBoardCount() > 0;
        this.onTime = crewDelivered && this.runTime <= this.arrivalDeadline;
        const timeMargin = this.arrivalDeadline - this.runTime;
        this.onTimeBonus = this.onTime ? _rd(_mx(1, _mn(ON_TIME_POINTS, timeMargin * ON_TIME_POINTS / 6))) : 0;
        if (this.onTimeBonus) {
          this._ep({ type: 'onTime', bonus: this.onTimeBonus, seconds: this.runTime });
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
    } else if (this.suspension.airborne) {
      this.braking = this.driveInput < 0;
      this.terminalBrakeActive = false;
      this.accelX = 0;
    } else {
      const pedal = this.driveInput;
      this.braking = pedal < 0;
      this.terminalBrakeActive = false;
      const pace = pedal < 0 ? DRIVE_SPEED.brake : pedal > 0 ? DRIVE_SPEED.boost : DRIVE_SPEED.cruise;
      const targetV = lv.maxSpeed * pace;
      const engine = pedal > 0 ? (lv.accel * 2.35 + 690) / (1 + mass / 13)
        : lv.accel * (pedal < 0 ? 0.30 : 0.40) / (1 + mass / 16);
      const decel = pedal < 0 ? 910 : 365;
      const motorCommand = (targetV - this.speed) * (pedal < 0 ? 8 : 5.5);
      targetAccel = _mx(-decel, _mn(engine, motorCommand)) + gradeAccel;
    }

    if (this.feverTimer > 0) this.feverTimer = _mx(0, this.feverTimer - dt);
    if (!midStopHolding) {
      const response = this.terminalBrakeActive || midStopBraking ? 12 : this.driveInput ? 21 : 15;
      this.accelX += (targetAccel - this.accelX) * _mn(1, dt * response);
      const previousSpeed = this.speed;
      const unconstrainedSpeed = previousSpeed + this.accelX * dt;
      this.speed = _mn(lv.maxSpeed * DRIVE_SPEED.boost, _mx(CRAWL_SPEED, unconstrainedSpeed));
      if (dt > 0 && this.speed !== unconstrainedSpeed) this.accelX = (this.speed - previousSpeed) / dt;
      this.trainX = _mn(lv.distance, this.trainX + this.speed * dt);
    }
    this.runTime += dt;
    // Track motion depends on speed and crouching.
    const speedK = this.speed / _mx(1, lv.maxSpeed);
    const bumpMult = _mx(0.42, 1 - 0.32 * (this.crouchBlend || 0));
    const wave = _sn(this.trainX * 0.045) * 0.65 + _sn(this.trainX * 0.11) * 0.35;

    // A clean duck under a black bridge banks the riders' unbanked coins.
    const tuns = lv.tunnels || EMPTY_EVENTS;
    for (let ti = 0; ti < tuns.length; ti++) {
      const tun = tuns[ti];
      if (tun.walkableDeck || this._passedTunnels.has(ti)) continue;
      const trailingEdge = tun.x + tun.len - this.trainX;
      if (trailingEdge < TRAIN.halfW && !this.people.some(p => onTrain(p) &&
        _mn(p.p0.x - p.spec.r0, p.p1.x - p.spec.r1) < trailingEdge + 6)) {
        this._passedTunnels.add(ti);
        if (!this._struckTunnels.has(ti) && (this.crouching || this.crouchBlend > 0.35) && this.onBoardCount() >= 2) {
          if (this.carriedTowerCoins()) {
            const banked = this.settleTowerCoins();
            if (banked) this._ep({ type: 'bridgeBank', count: banked });
          }
          this.closeCallCount++;
          if (this._tightTunnels.has(ti)) {
            this.hairlineCount++;
            this._ep({ type: 'hairline', x: 0, y: this.tunnelClearY(tun) + 10 });
          }
          this.bumpCombo(1);
          this._ep({ type: 'closeCall', combo: this.comboCount, x: 0, y: TRAIN.roofY - 76 });
        }
      }
    }
    this.stepPassingTrains(dt);

    const slopes = lv.slopes || EMPTY_EVENTS;
    this.activeSlope = slopes.find(slope => this.trainX >= slope.x && this.trainX <= slope.x + slope.len) || null;
    const grade = this.track.gradeAt(this.trainX);
    this.slopePitch += (Math.atan(grade) - this.slopePitch) * _mn(1, dt * 10);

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
        this._tunnelInfo.lift = tun.lift;
        this._tunnelInfo.sideDeck = tun.sideDeck;
        this._tunnelInfo.jumpAt = tun.jumpAt ?? 125;
        this._tunnelInfo.dist = dist;
        if (!tun.walkableDeck) {
          let lead = -Infinity;
          for (const p of this.people) {
            if (onTrain(p)) {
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
      }
    }

    for (let i = activeCount; i < this._activeCount; i++) active[i] = null;
    this._activeCount = activeCount;

    const gBase = gravityFor(this.level);
    const gx = _sn(this.tilt) * gBase - this.accelX * 1.28;
    const localGravity = _mx(gBase * 0.28, _mn(gBase * 1.75, gBase - this.suspension.accelY * 0.52));
    const gy = _cs(this.tilt) * localGravity + this.bumpAccY * 0.55;
    const dt2 = dt * dt;
    const cb = this.crouchBlend;
    // Resolve the actual support chain once per tick, outside the constraint solver.
    for (let i = 0; i < activeCount; i++) {
      const rider = active[i];
      let base = rider;
      rider.sumoSupported = false;
      if (rider.typeId === _T3) rider.royalSeat = this.royalSeat(rider, byId);
      if (rider.typeId === _T1) {
        rider.sumoSupportCount = rider.grips.filter(g => {
          const parent = g.kind === 'shoulder' && byId.get(g.targetId);
          return parent && parent.typeId === _T1 && onTrain(parent) && !parent.grabbed;
        }).length;
      }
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
    if (this.phase === _S0 && this.level.unlockedTypes?.includes(_T3)) this.pushRivalKings(dt);
    const passingForce = this.passingActive?.force ?? 0;
    const hill = this.activeSlope ? this.slopePitch : 0;
    const roughDescent = hill < -0.10 ? (this.activeSlope?.roughness ?? 0) : 0;
    const columnHeights = roughDescent ? new Map() : null;
    if (columnHeights) {
      for (let i = 0; i < activeCount; i++) {
        const p = active[i];
        if (p.fallen || !p.grips.length) continue;
        const col = p.boardingColumn ?? p.id;
        columnHeights.set(col, _mx(columnHeights.get(col) || 0, TRAIN.roofY - p.p1.y));
      }
    }
    const pedalForce = this.phase === _S0 && this.driveInput
      ? _mx(0, _ab(this.accelX) - 220) / 365 : 0;
    const roughTrack = this.phase === _S0 && !this.suspension.airborne && this.track.features.some(feature =>
      (feature.kind === 'wash' || feature.kind === 'counter') && this.trainX + 100 >= feature.x &&
      this.trainX - 80 <= feature.x + (feature.len || (feature.count - 1) * feature.spacing + feature.width));
    const roughLoad = roughTrack ? _mx(0, this.speed / this.level.maxSpeed - 0.48) * 3.8 : 0;
    const weightShift = this.terminalBrakeActive || pedalForce > 0.18 || _ab(hill) > 0.12;
    const forward = gx >= 0;
    let frontAnchor = null, rearAnchor = null;
    for (let i = 0; i < activeCount; i++) {
      const sumo = active[i];
      if (sumo.typeId !== _T1) continue;
      sumo.anchoring = false;
      if (!onTrain(sumo) || sumo.flying || sumo.sumoSupportCount > 0 ||
          sumo.p0.y < TRAIN.roofY - 40) continue;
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
      const shielded = !p.fallen && (p.sumoSupported || anchor);
      const height = _mx(0, TRAIN.roofY - p.p1.y);
      const leverage = _mn(1.55, _mx(0, (height - 48) / 100));
      const push = p.fallen ? 0
        : -passingForce * _mn(1.45, height / 92) * (1 - 0.75 * cb) * (shielded ? 0.20 : 1.22) / _mx(0.68, _sq(p.spec.mass));
      let effGx = gx;
      const wobble = this.boardingSway(p, this.phase === _S0 && weightShift ? gx / 660 + this.tiltV * 0.58 : 0);
      effGx += wobble * 250;
      if (p.sumoSupportCount === 1) effGx *= SUMO_SINGLE_SWAY;
      else if (p.sumoSupportCount === 2) effGx /= SUMO_DOUBLE_GRIP;
      p.routeLoad = _ab(push) / 225 * leverage * (this.passingActive?.pressure ?? 1) + _ab(wobble) * 1.1;
      if (!p.fallen && p.typeId !== _T1) {
        const stress = pedalForce * leverage * (1 - 0.75 * cb) * (shielded ? 0.12 : 1) * (p.typeId === _T3 ? 1.30 : 1);
        p.routeLoad += stress;
        p.routeLoad += roughLoad * leverage * (1 - 0.82 * cb) * (shielded ? 0.25 : 1);
        if (stress > 0.8) p.routeImpact = { reason: this.accelX < 0 ? 'brake' : 'accelerate', at: this.time };
      }
      p.roofLoad = 0;
      if (!roughDescent) p.descentMomentum = 0;
      if (weightShift && !p.fallen && p.typeId !== _T1) {
        if (shielded) {
          effGx *= 0.48;
          if (anchor) anchor.anchoring = anchor.escorted = true;
        } else if (!this.terminalBrakeActive) {
          p.routeLoad += leverage * _ab(hill) * 4.5 * (1 - 0.66 * cb) * (p.typeId === _T3 ? 1.18 : 1);
        }
      }
      if (roughDescent && !p.fallen && p.typeId !== _T1) {
        const loadedHeight = columnHeights.get(p.boardingColumn ?? p.id) || height;
        const baseLoad = _mx(0, (loadedHeight - 100) / 105);
        p.descentMomentum = _mx(baseLoad, (p.descentMomentum || 0) * (1 - Math.min(1, dt * 2.8)));
        const sway = _mx(_mx(0, (height - 62) / 90), p.descentMomentum);
        const pulse = 0.72 + 0.28 * _cs(this.trainX * 0.032);
        const rock = roughDescent * sway * pulse * (shielded ? 0.07 : 1);
        effGx += rock * 2100;
        p.routeLoad += rock * (1 - 0.4 * cb);
        p.roofLoad = p.descentMomentum * roughDescent * pulse * (shielded ? 0.07 : 1);
        if (rock >= 0.9) p.routeImpact = { reason: 'downhill', at: this.time };
      }
      if (front && push) frontAnchor.anchoring = frontAnchor.escorted = true;
      const extraLayers = this.phase === _S0 ? _mx(0, (p.boardingLayer || 1) - 5) : 0;
      const topLoad = extraLayers ** 2 * (1 - 0.64 * cb) * (shielded ? 0.52 : 1);
      if (weightShift || passingForce) p.routeLoad += topLoad * (_ab(hill) * 1.1 + (this.terminalBrakeActive ? 0.36 : 0));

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
      const horizontal = p.geckoMode === 'span' || p.geckoMode === 'tie';
      const upright = (!horizontal && !p.fallen && p.grips.length > 0) ? -520 * (1 - cb) : 0;
      p.p1.x += vx + (effGx + push + (weightShift ? effGx * topLoad * 0.24 : 0)) * dt2;
      p.p1.y += vy + (gy + upright) * dt2;

      p.strainMax = 0;
    }

    const ITERS = 6;
    const glueLv = this.getPerkLevel('glue502');
    const glueMult = glueLv === 0 ? 1.0 : (1.30 + (glueLv - 1) * 0.22);
    const globalGripMult = glueMult * (this.gear.superGrip ? 1.32 : 1.0);
    const gripBoost = (1.0 + (this.hasPerk('brakePads') ? 1.75 : 1.25) * cb) * globalGripMult;
    const ironFat = this.hasPerk('ironFat');

    for (let iter = 0; iter < ITERS; iter++) {
      const isLast = iter === ITERS - 1;
      this.solveBones(cb);
      this.solveGrips(gripBoost, ironFat, isLast);
      this.solvePairs(isLast);
      this.solveSurfaces(ironFat, cos, sin);
    }
    this.finishPhysics(dt, activeCrouch);
  }

  boardingSway(rider, load) {
    const weakness = rider.royalSeat === 'soft' ? 0.18 :
      rider.royalSeat === 'solo' ? 0.62 : rider.sumoSupportCount === 1 ? 0.72 : 0;
    if (!weakness || rider.fallen) return 0;
    const sway = _mx(-1, _mn(1, load)) * weakness;
    if (_ab(sway) > 0.26 && this.crouchBlend < 0.45) rider.swayUnbraced = true;
    else if (rider.swayUnbraced && this.crouchBlend >= 0.66) {
      rider.swayUnbraced = false;
      rider.savedWobble = true;
    }
    return sway * (1 - 0.82 * this.crouchBlend);
  }

  solveBones(cb) {
    const active = this._active, n = this._activeCount;
    // 1) 骨骼长度约束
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

  solveGrips(gripBoost, ironFat, isLast) {
    const active = this._active, n = this._activeCount, byId = this._byId;
    // Shoulder, roof and cable constraints.
    for (let i = 0; i < n; i++) {
      const p = active[i];
      if (p.fallen) continue;
      const braced = (p.geckoMode === 'span' || p.geckoMode === 'tie') && p.grips.length >= 2;
      const braceStrength = braced ? 2.2 : p.isBaseLocked ? 1.35 : 1;
      const royalGrip = p.royalSeat === 'iron' ? 1.85 : p.royalSeat === 'soft' ? 1.42 : 1;
      const sumoGrip = p.sumoSupportCount === 2 ? SUMO_DOUBLE_GRIP : p.sumoSupportCount === 1 ? SUMO_SINGLE_GRIP : 1;
      for (let gi = p.grips.length - 1; gi >= 0; gi--) {
        const g = p.grips[gi];
        const pt = g.myPart === 0 ? p.p0 : p.p1;
        let tx; let ty; let targetPt = null; let targetPerson = null;
        let targetBoost = 1.0;
        let restLen = g.restLen;
        let cable = false;

        if (g.kind === 'anchor') {
          tx = g.anchor.x; ty = g.anchor.y;
        } else {
          targetPerson = byId.get(g.targetId);
          cable = g.targetPart === 2;
          if (!targetPerson || !onTrain(targetPerson) || targetPerson.grabbed || targetPerson.typeId === _T3 ||
              (g.kind === 'shoulder' && p.typeId === _T1 && targetPerson.typeId !== _T1) ||
              (cable && !this.isRoofCable(targetPerson, byId))) {
            const structural = this.isTowerJoint(p, g);
            removeGrip(p.grips, gi);
            if (structural) this.releaseTower(p, g, this.accelX > 0 ? -1 : 1);
            continue;
          }
          targetPt = g.targetPart === 0 ? targetPerson.p0 : targetPerson.p1;
          if (g.kind === 'shoulder') {
            tx = targetPt.x;
            ty = targetPt.y;
            if (cable) {
              tx = (targetPerson.p0.x + targetPerson.p1.x) / 2;
              ty = (targetPerson.p0.y + targetPerson.p1.y) / 2 + (-26 + 20 * this.crouchBlend) * RIDER_SCALE;
            } else if (g.triangle) {
              if (p.typeId === _T3) ty -= (25 - 12 * this.crouchBlend) * RIDER_SCALE;
              restLen *= 1 - 0.20 * this.crouchBlend;
            } else {
              tx += (g.side || 1) * 25 * this.crouchBlend;
              ty += (-26 + 31 * this.crouchBlend) * RIDER_SCALE;
            }
            targetBoost = 1.6 * (p.sumoSupported ? 1.5 : 1);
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
        if (d > restLen) {
          const stretch = d - restLen;
          const stiff = g.kind === 'anchor' ? 0.68 : g.kind === 'tie' ? 0.64 : 0.46;
          const corr = (stretch / d) * stiff;
          if (g.kind === 'anchor') {
            pt.x += dx * corr; pt.y += dy * corr;
          } else {
            const wA = 1 / p.spec.mass;
            const wB = 1 / targetPerson.spec.mass;
            const sum = wA + wB;
            pt.x += dx * corr * (wA / sum); pt.y += dy * corr * (wA / sum);
            const force = corr * wB / sum;
            targetPt.x -= dx * force * (cable ? 0.5 : 1);
            targetPt.y -= dy * force * (cable ? 0.5 : 1);
            if (cable) {
              targetPerson.p0.x -= dx * force * 0.5;
              targetPerson.p0.y -= dy * force * 0.5;
            }
          }
          if (isLast) {
            const linkRisk = g.kind === 'anchor' ? 0.72 : 1.28;
            const hyperGrip = p.hyperShop ? 1.15 : 1.0;
            const effGrip = p.spec.gripStrength * gripBoost * targetBoost * braceStrength * royalGrip * sumoGrip * hyperGrip;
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
        if (B.fallen) continue;
        if (_ab(ax - B.p0.x) > 64 || _ab(ay - B.p0.y) > 96) continue;
          resolvePartPair(A, 0, B, 0, isLast);
          resolvePartPair(A, 0, B, 1, isLast);
          resolvePartPair(A, 1, B, 0, isLast);
          resolvePartPair(A, 1, B, 1, isLast);
      }
    }
  }

  solveSurfaces(ironFat, cos, sin) {
    const railY = this.trainBaseY();
    const openGap = this.level.roofGap && !this.people.some(p => this.isGapSpan(p)) ? this.level.roofGap : null;
    const active = this._active, n = this._activeCount;
    // Train, bridge and ground contacts.
    for (let i = 0; i < n; i++) {
      const p = active[i];
      const onSumoBase = p.grips.some((g) => g.kind !== 'anchor' && this._byId.get(g.targetId)?.typeId === _T1);
      const roofGrip = roofFriction(p, this.level.icyRoof, onSumoBase, ironFat);
      const effFric = roofGrip + (1 - roofGrip) * this.crouchBlend * 0.62;
      for (let part = 0; part < 2; part++) {
        const pt = part === 0 ? p.p0 : p.p1;
        const r = part === 0 ? p.spec.r0 : p.spec.r1;
        if (!p.fallen) {
          const out = projectTrainSurface(pt, p.spec, part, this._surfaceOut, p.geckoMode === 'span' ? null : openGap);
          if (out.normalX || out.normalY) {
            pt.x = out.x; pt.y = out.y;
            if (out.normalY < 0) {
              if (p.returning) p.returnContact = true;
              const vx = pt.x - pt.ox;
              pt.ox = pt.x - vx * (1 - effFric);
            }
          }
        }
        if (this.phase === _S0 && !p.fallen) {
          const tunnels = this.level.tunnels;
          for (let ti = 0; ti < tunnels.length; ti++) {
            const tun = tunnels[ti];
            // Side platforms can be reached by a runner, and sit behind the train's path.
            if (tun.sideDeck) continue;
            const localLeft = tun.x - this.trainX;
            const localRight = localLeft + tun.len;
            const x = pt.x * cos - pt.y * sin;
            if (x + r <= localLeft || x - r >= localRight) continue;
            const beam = this.trackY(tun.x) + this.tunnelClearY(tun);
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
            const gap = y - r - beam;
            const cleanDuck = !tun.walkableDeck && this.crouchBlend >= 0.80 && p.grips.length;
            if (part === 1 && cleanDuck && gap >= 0 && gap <= 24) this._tightTunnels.add(ti);
            if (gap < 0) {
              const clearance = beam + r - y + (this.gear.airbagCharges > 0 ? 4 : 2);
              pt.x += clearance * sin;
              pt.y += clearance * cos;
              // A fully ducked rider can scrape the beam and keep their grip.
              if (cleanDuck && clearance <= 28) {
                if (part === 1) this._tightTunnels.add(ti);
                pt.oy = pt.y;
                continue;
              }
              if (this.gear.airbagCharges > 0) {
                // 开局神装安全气囊保命 1 次：安全压低并保住抓手！
                this.gear.airbagCharges--;
                pt.oy = pt.y;
                this._ep({ type: 'airbag', x: pt.x, y: pt.y });
              } else {
                pt.ox = pt.x + 8.5;
                const link = p.grips.find(grip => this.isTowerJoint(p, grip));
                p.grips.length = 0;
                this.releaseTower(p, link, -1);
                p.strainMax = 2.0;
                if (!tun.walkableDeck) {
                  this._struckTunnels.add(ti);
                  this.lastBonkAt = this.time;
                  p.routeImpact = { reason: 'bridge', at: this.time };
                }
                if (!p.screamed) {
                  p.screamed = true;
                  if (!tun.walkableDeck) {
                    this.settleTowerCoins(p.id);
                  }
                  this._ep({ type: 'bonk', x: pt.x, y: pt.y, typeId: p.typeId });
                  this._bonkBurstTimer = 0.55;
                  this._bonkBurstCount++;
                  this.tunnelBonkTotal++;
                  if (this._bonkBurstCount === 3) { this.strikeCount = (this.strikeCount || 0) + 1; this._ep({ type: 'strike', count: 3, x: pt.x, y: pt.y }); }
                  if (p.typeId === _S4) {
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
        this._ep({ type: 'fall', riderId: p.id, coins: this.settleTowerCoins(p.id), x: p.p0.x, y: p.p0.y, typeId: p.typeId, scoreWeight: p.spec.scoreWeight, comboBroken });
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
        if (g.kind === 'anchor' && p.geckoMode === 'span') { g.breakT = 0; continue; }
        const structural = this.isTowerJoint(p, g);
        const gripLoad = g.kind === 'shoulder' ? p.routeLoad || 0
          : g.kind === 'tie' ? (p.routeLoad || 0) * 0.5 : g.anchor?.kind === 'roof' ? p.roofLoad || 0 : 0;
        const strain = g.strain + gripLoad;
        if (structural && strain > GRIP_WARNING) {
          if (!g.tensionTime) {
            const point = g.myPart === 1 ? p.p1 : p.p0;
            this._ep({ type: 'towerTension', x: point.x, y: point.y });
          }
          g.tensionTime = (g.tensionTime || 0) + dt;
        } else if (g.tensionTime) {
          g.tensionTime = 0;
          g.breakT = 0;
        }
        // Give the warned rider a braking window before tilt releases its shoulders.
        if (g.kind === 'shoulder' && this.tipWarning?.riderId === p.id && !this.passingActive) {
          g.breakT = 0;
          continue;
        }
        if (strain > 1.0) {
          g.breakT += dt * (strain - GRIP_WARNING);
          if (g.breakT > 0.30 && (!structural || g.tensionTime + 1e-9 >= GRIP_RESCUE_WINDOW)) {
            if (g.kind === 'shoulder' && p.routeLoad > 1) {
              const side = this.passingActive || this.accelX > 175 ? -1 : 1;
              p.p0.ox -= side * Math.min(4, p.routeLoad * 1.65);
              p.p1.ox -= side * Math.min(5, p.routeLoad * 1.9);
            }
            if (g.kind === 'shoulder' && g.strain <= 1 && p.routeLoad > 0) {
              const reason = this.passingActive ? 'express'
                : this.accelX > 240 && this.boosting ? 'accelerate' : this.braking ? 'brake' : 'slope';
              p.routeImpact = { reason, at: this.time };
            } else if (this.terminalBrakeActive) {
              p.routeImpact = { reason: 'brake', at: this.time };
            }
            removeGrip(p.grips, gi);
            const side = this.passingActive || this.accelX > 175 ? -1 : 1;
            if (!structural || !this.releaseTower(p, g, side)) this._ep({ type: 'snap', x: p.p0.x, y: p.p0.y });
          }
        } else {
          g.breakT = _mx(0, g.breakT - dt * 1.4);
        }
      }

      const cx = (p.p0.x + p.p1.x) * 0.5;
      const cy = (p.p0.y + p.p1.y) * 0.5;
      const fell = cy > -22 || cx < -TRAIN.halfW - 140 || cx > TRAIN.halfW + 150;
      if (fell) {
        if (this.isBoardingPhase()) {
          this.parkCrew(p, cx * _cs(this.tilt) - cy * _sn(this.tilt));
          continue;
        }
        if (this.phase === _S0 && !p.cliffhanger && _ab(cx) < TRAIN.halfW + 140) {
          let ally = null; let bestDx = 135;
          for (let j = 0; j < n; j++) {
            const o = active[j];
            if (o === p || o.fallen || o.cliffhanger) continue;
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
        this._ep({ type: 'fall', riderId: p.id, coins: this.settleTowerCoins(p.id), x: cx, y: cy, typeId: p.typeId, scoreWeight: p.spec.scoreWeight, comboBroken });
        const failKey = p.typeId === _T0
          ? 'thin_fall'
          : p.typeId === _T1
            ? 'fat_fall'
            : p.typeId === _S4 ? 'acrobat_bonk' : 'vip_fail';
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
          const panic = p.strainMax > 0.72 || p.grips.length === 0 || this.braking || Boolean(this.passingActive) || p.swayUntil > this.runTime;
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
