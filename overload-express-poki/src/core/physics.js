import { vehicleById } from './vehicles.js';
// Fixed-step rider, train, and route simulation shared by the web modes.
import { COIN_TYPES, assignRouteCoins, routeCoinBudget } from './coins.js';
import { trackProfile } from './terrain.js';
import { RIDER_LONGITUDINAL_ACCEL_LIMIT, RIDE_HEIGHT, TrainSuspension, TRAIN_ROLL_WARNING, WHEEL_RADIUS } from './suspension.js';
import { LEVELS, PASSENGER_META, SQUAD_CARDS, SQUAD_CARD_LIST, STARTER_DECK_IDS, DECK_MAX, ENDLESS_WAVE_RECRUITS, buildDailyLevel, buildEndlessLevel } from './levels.js';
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
const GRIP_WARNING = 0.85;
const GRIP_RESCUE_WINDOW = 0.25;
export const TRAIN_TILT_WARNING = 18 * DEGREE;
export const RIDER_SCALE = 1.3;
export const DRIVE_SPEED = Object.freeze({ brake: 0.18, coast: 0.50, boost: 1.45 });
const MANUAL_BRAKE_LIMIT = 560;
const BRAKE_CREEP_DECEL = 0.35;
const CRAWL_SPEED = 12;
const MIN_DRIVING_TIME = 0.08;
const COACH_CENTER_Y = -90;
const RIDER_SOLVER_ITERATIONS = 12;
const CROUCH_PRESS_SPEED = 68;
const CROUCH_RELEASE_SPEED = 45;
const CROUCH_WAVE_SPEED = 420;
const CROUCH_REBOUND_DAMPING = 4.6;
const FALL_MAX_SPEED_X = 180;
const FALL_REST_TIME = 0.72;
const SHOULDER_RISE = 18 * RIDER_SCALE;
export const ON_TIME_POINTS = 20;
const ON_TIME_FULL_MARGIN = 6;
const MAX_BOARD_HEIGHT = 550;
const gravityFor = level => level.lowGravity ? 560 : 760;

export function legLength(spec) {
  return spec.id === _T1 ? 11 * RIDER_SCALE : Math.max(10 * RIDER_SCALE, spec.r0 * 0.78);
}

export const LAYER_POINTS = Object.freeze([2, 5, 8, 12, 16]);
export const MAIL_SCORE = 10;
export const CRATE_SCORE = 8;
export const KING_RADIUS = 130;
const KING_CLOSE_RANGE = 90;
const CABLE_REACH = 76;
const ROAD_CABLE_REACH = 110;
const SUMO_DOUBLE_GRIP = 1.60;
const SUMO_SINGLE_GRIP = 0.55;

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

function crouchTravel(spec) {
  return spec.bone * spec.crouchShrink;
}

const MAX_CROUCH_LAYER_DELAY = Math.max(...BODY_TYPES.map(crouchTravel)) / CROUCH_WAVE_SPEED;

function roofFriction(rider, icy, sumoBase) {
  if (icy && rider.typeId === _T1) return 1;
  const adjustment = sumoBase ? 0.12 : icy ? -0.22 : 0;
  return _mx(0.14, _mn(0.99, rider.spec.roofFric + adjustment));
}

function buildTrainAnchors(vehicle = TRAIN) {
  const anchors = [];
  const span = vehicle.id ? vehicle.halfW - 8 : _mx(120, vehicle.halfW - 17);
  const step = vehicle.id ? 23 : 36;
  for (let x = -span; x <= span; x += step) {
    anchors.push({ id: `roof_${_rd(x)}`, x: _rd(x), y: vehicle.roofY - 3, kind: 'roof' });
  }
  anchors.push({ id: 'roof_front', x: span, y: vehicle.roofY - 3, kind: 'roof' });
  return anchors;
}

export const TRAIN_ANCHORS = buildTrainAnchors();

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

function hasMountedShoulder(rider, supportId) {
  for (const grip of rider.grips) {
    if (grip.kind === 'shoulder' && !grip.triangle && grip.targetPart === 1 && grip.targetId === supportId) return true;
  }
  return false;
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
  const wA = A.boardingLocked ? 0 : 1 / A.spec.mass;
  const wB = B.boardingLocked ? 0 : 1 / B.spec.mass;
  const wSum = wA + wB;
  if (!wSum) return;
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
    if (!B.boardingLocked && dy < -minD * 0.45 && A.spec.mass > B.spec.mass * 1.6) {
      if (B.strainMax < 0.95) B.strainMax = 0.95;
    } else if (!A.boardingLocked && dy > minD * 0.45 && B.spec.mass > A.spec.mass * 1.6) {
      if (A.strainMax < 0.95) A.strainMax = 0.95;
    }
  }
}

function projectTrainSurface(point, spec, part, out, vehicle = TRAIN) {
  const x = point.x, y = point.y, r = part === 0 ? spec.r0 : spec.r1;
  const L = -vehicle.halfW;
  const R = vehicle.halfW;
  const T = vehicle.roofY;
  const B = vehicle.floorY;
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

  const nL = vehicle.halfW - 2;
  const nR = vehicle.halfW + vehicle.noseW;
  if (outX > nL - r && outX < nR + r && outY > vehicle.noseY - r && outY < B + r) {
    const penTop = outY - (vehicle.noseY - r);
    const penRight = (nR + r) - outX;
    if (penTop <= penRight) { outY = vehicle.noseY - r; ny = -1; }
    else { outX = nR + r; nx = 1; }
  }

  const tL = -vehicle.halfW - vehicle.tailW;
  const tR = -vehicle.halfW + 2;
  if (outX > tL - r && outX < tR + r && outY > vehicle.tailY - r && outY < B + r) {
    const penTop = outY - (vehicle.tailY - r);
    const penLeft = outX - (tL - r);
    if (penTop <= penLeft) { outY = vehicle.tailY - r; ny = -1; }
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
    this.vehicle = vehicleById(options.vehicleId ?? this.level.vehicleId) || TRAIN;
    this.vehicleAnchors = this.vehicle.id ? buildTrainAnchors(this.vehicle) : TRAIN_ANCHORS;
    this.track = trackProfile(this.level.slopes, this.level.ramps, this.level.terrain);
    this.seed = seed;
    this.randomWave = Boolean(options.randomWave);
    this._initDeck = Array.isArray(options.deck) && options.deck.length ? [...options.deck] : null;
    this._squadFilter = 'thin';

    // 复用容器以消除每帧 GC
    this._byId = new Map();
    this._active = new Array(128);
    this._activeCount = 0;
    this._stepStats = { totalMass: 0.1, comX: 0.1, norm: 0.1, maxHeight: 0.1 };
    this._surfaceOut = { x: 0.1, y: 0.1, normalX: 0, normalY: 0 };
    this._projectionInput = { x: 0.1, y: 0.1 };
    this._projectionSpec = { r0: 0.1 };
    this._tunnelInfo = {};
    this.reset();
  }

  _ep(e) { this.events.push(e); }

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
    this.railTick = 0;
    this.beatPhase = 0;
    this.bpm = 104;
    this.braking = false;
    this.brakeAlerted = false;

    // Track features and contact events for this trip.
    this.activeSlope = null;
    this.slopePitch = 0;
    this._triggeredRamps = new Set();
    this.stationLine = [];
    this.closeCallCount = 0;
    this._passedTunnels = new Set();
    this._struckTunnels = new Set();
    this._tightTunnels = new Set();
    this.undoStack = [];
    this.departSumoCount = 0;

    this._squadFilter = this.getInitialSquad();

    this.deckPool = this._resolveDeckPool();
    this.runCards = [];
    this.activeSlotIdx = 0;
    this.populationLeft = this.maxPopulation();
    this.shopLvUpTimer = 0;

    this.crouching = false;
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
    this.scoreReceipt = null;
    this.mechanicBonusScore = 0;
    this.flawless = false;
    this.strikeCount = 0;
    this.grabbedPerson = null;
    this.grabOrigin = null;
    this.hairlineCount = 0;
    this.honkCount = 0;
    this.hasDraggedCrew = false;
    this.resetMail();
    this.skyRings = this._buildSkyRings(this.level);
    this.skyRingsCollected = 0;
    this.events = [];
    this.tunnelAlert = null;
    this.buildRunCards();
  }

  resetArrivalFeedback() {
    this.motorAccel = 0;
    this.wreckTime = 0;
    this.rollWarned = false;
    this.crouchBlend = 0;
    this.crouchTransitions = [{ at: this.time, from: {}, down: false }];
    this.flatSumoDeparture = false;
    this.droveThisRun = false;
    this.drivingTime = 0;
    this.suspension = new TrainSuspension(this.track, this.trainX, this.vehicle);
    this.driveInput = 0;
    this.jumpBufferedUntil = -Infinity;
    this.jumpHeld = false;
    this.lastJumpAt = -Infinity;
    this.lastRailSupportAt = -Infinity;
    this.ollieUsed = false;
    this.ollieBoardedSkywalk = false;
    this.gripImpact = null;
    this.hardBraking = false;
    for (const rider of this.people || EMPTY_EVENTS) rider.gripImpact = null;
    this.rampFlight = null;
    this.airLift = 0;
    this.cratesBroken = 0;
    this.stuntPoints = 0;
    this.stuntTime = 0;
    this.lastStuntX = -Infinity;
    this.crouchStartedAt = Infinity;
    this.departureSetup = null;
    this.onTime = false;
    this.onTimeBonus = 0;
    this.departureCrewPoints = 0;
    this.terminalBrakeHeld = false;
    this.toyStreak = 0;
    this.lastToyAt = -Infinity;
    this.arrivalLoss = null;
    this.rivalSeconds = new Map();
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
    if (this.phase === 'crashed') return 'crash';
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

  setDriveInput(value) {
    const next = this.phase === _S0 ? Math.sign(value) || 0 : 0;
    if (next && next !== this.driveInput && !this.suspension.airborne) {
      this._ep({ type: next === 1 ? 'engineBoost' : 'engineBrake' });
    }
    this.driveInput = next;
  }

  setCrouching(value) {
    const duck = this.phase === _S0 && Boolean(value);
    if (duck === this.crouching) return;
    if (this.phase === _S0) this._ep({ type: duck ? 'duck' : 'duckRelease' });
    this.crouching = duck;
    this.crouchStartedAt = duck ? this.time : Infinity;
  }

  crouchAt(time, spec = TYPE_MAP.thin) {
    const transitions = this.crouchTransitions;
    let i = transitions.length - 1;
    while (i > 0 && transitions[i].at > time) i--;
    const { at, from, down } = transitions[i];
    const elapsed = _mx(0, time - at);
    const start = from[spec.id] ?? 0;
    const travel = crouchTravel(spec);
    if (down) return _mn(1, start + elapsed * CROUCH_PRESS_SPEED / travel);
    const extension = elapsed * CROUCH_RELEASE_SPEED / travel;
    if (start <= 0) return _mn(0, start + extension);
    const remaining = start - extension;
    if (remaining >= 0) return remaining;
    // Continue the release velocity past standing, then settle. Partial releases rebound less.
    const rebound = -remaining / start;
    return rebound < 2.2 ? remaining * Math.exp(-CROUCH_REBOUND_DAMPING * rebound) : 0;
  }

  advanceCrouch(dt, active) {
    const transitions = this.crouchTransitions;
    if (transitions.at(-1).down !== active) {
      const at = this.time - dt;
      const from = Object.fromEntries(BODY_TYPES.map(spec => [spec.id, this.crouchAt(at, spec)]));
      transitions.push({ at, from, down: active });
    }
    const oldest = this.time - this.people.length * MAX_CROUCH_LAYER_DELAY;
    while (transitions.length > 1 && transitions[1].at <= oldest) transitions.shift();
    this.crouchBlend = _mx(0, this.crouchAt(this.time));
  }

  setJumpHeld(value) {
    this.jumpHeld = this.phase === _S0 && Boolean(value);
  }

  requestJump() {
    if (this.phase !== _S0) return false;
    this.jumpBufferedUntil = this.time + 0.15;
    return true;
  }

  clearActions() {
    this.setDriveInput(0);
    this.setCrouching(false);
    this.setJumpHeld(false);
    this.jumpBufferedUntil = -Infinity;
  }

  stepJumpInput() {
    if (this.phase !== _S0 || this.jumpBufferedUntil < this.time || !this.triggerJump()) return;
    this.jumpBufferedUntil = -Infinity;
    this.droveThisRun = true;
  }

  registerGripImpact(reason, strength, rider = null) {
    if (this.phase !== _S0 || !['bridge', 'crate', 'rock', 'landing', 'brake', 'king_clash'].includes(reason)) return false;
    if (!Number.isFinite(strength) || strength <= 0) return false;
    if (reason === 'brake' && this.crouching) return false;
    const impact = { reason, strength, at: this.time, until: this.time + 0.35 };
    (rider || this).gripImpact = impact;
    return true;
  }

  gripImpactFor(rider) {
    if (this.phase !== _S0) return null;
    const local = rider.gripImpact;
    return local?.until >= this.time ? local : this.gripImpact?.until >= this.time ? this.gripImpact : null;
  }

  get boosting() {
    return this.phase === _S0 && this.driveInput > 0 && !this.suspension.airborne && !this.terminalBrakeActive;
  }

  get arrivalDeadline() {
    return this.level.onTimeTarget ?? Math.round(this.level.distance / (this.level.maxSpeed * 0.96) + 3);
  }

  get timedRun() {
    return _mx(0, this.runTime - this.stuntTime);
  }

  onTimePointsAt(elapsed) {
    const margin = this.arrivalDeadline - elapsed;
    return margin < 0 ? 0 : _rd(_mx(1, _mn(ON_TIME_POINTS, margin * ON_TIME_POINTS / ON_TIME_FULL_MARGIN)));
  }

  get projectedOnTimeBonus() {
    if (this.phase !== _S0) return this.onTimeBonus;
    const remaining = _mx(0, 1 - this.trainX / this.level.distance);
    const pace = _mx(0, this.arrivalDeadline - ON_TIME_FULL_MARGIN - 1.25);
    return this.onTimePointsAt(this.timedRun + remaining * pace);
  }

  get pendingMailPoints() {
    return this.mailbags.reduce((points, bag) => points + (bag.state === 'aboard' ? MAIL_SCORE : 0), 0);
  }

  drivingCue() {
    if (this.phase !== _S0) return null;
    if (this.rollWarning) return { pedal: this.tilt < 0 ? 'brake' : 'boost', kind: 'rollover' };
    const deck = this.tunnelAlert;
    if (deck && !deck.walkableDeck && deck.dist <= _mx(110, this.speed * 0.42)) {
      return { pedal: 'brake', kind: 'bridge' };
    }
    if (this.terminalBrakeActive) return { pedal: 'brake', kind: 'station' };
    if (this.tipWarning && _ab(this.tilt) >= (this.level.icyRoof ? 13 : 18) * DEGREE) {
      return { pedal: 'brake', kind: 'tilt', progress: this.tipWarning.progress };
    }
    if (this.people.some(rider => onTrain(rider) && rider.grips.some(grip => grip.tensionTime > 0))) {
      return { pedal: 'brake', kind: 'tension' };
    }
    if (deck?.walkableDeck && deck.dist > -8 && deck.dist <= (deck.jumpAt ?? 125) + _mx(150, this.speed * 0.48) &&
        !this.skywalkDepartures.has(deck.x)) return { pedal: 'boost', kind: 'skywalk' };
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
    p.bridgeRun = p.shoulder = null;
    p.geckoMode = p.geckoLinks = p.seatPose = null;
    p.shoulderOffset = 0;
    p.snapTimer = p.strainMax = p.airTime = 0;
    p.screamed = false;
    p.mood = 'happy';
    const limit = Math.max(225, this.vehicle.halfW + 12);
    const x = Math.max(-limit, Math.min(limit, platformX));
    const y = PLATFORM_FLOOR - p.spec.r0 * 0.30 - legLength(p.spec) - 3;
    p.p0.x = p.p0.ox = p.p1.x = p.p1.ox = x;
    p.p0.y = p.p0.oy = y;
    p.p1.y = p.p1.oy = y - p.spec.bone;
  }

  startGrabCrew(p) {
    if (!p || p.boardingLocked || this.grabbedPerson || !this.isBoardingPhase() || p.fallen || p.flying ||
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
    if (platformY >= 0 || y > this.vehicle.floorY + 20 || (_ab(x) > this.vehicle.halfW && platformY >= -45)) return 'platform';
    return _ab(x) > this.vehicle.halfW + 46 ? 'refund' : 'train';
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
    p.seatPose = sn.seatPose;
    p.shoulderOffset = sn.shoulderOffset;
    p.shoulder = sn.support;
    p.cableSeat = sn.cableSeat;
    p.geckoMode = sn.geckoMode;
    p.geckoLinks = sn.links;
    p.shoulderPair = sn.shoulderPair;
    const tx = _mx(-this.vehicle.halfW - 24, _mn(this.vehicle.halfW + 24, sn.x));
    const ty = sn.snapped ? sn.y : _mn(this.vehicle.roofY - 6, sn.y);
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

  honkHorn() {
    if (!this.isBoardingPhase()) return false;
    this.honkCount++;
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (!p.fallen && !p.flying) { p.p0.oy += 5.5; p.p1.oy += 5.5; p.mood = 'panic'; }
    }
    this._ep({ type: 'honk', x: this.vehicle.halfW, y: this.vehicle.roofY - 36 });
    return true;
  }

  resetMail() {
    const stops = this.level.mailStops ?? (this.level.mailX ? [this.level.mailX] : []);
    this.mailbags = stops.map(x => ({
      x, y: this.vehicle.roofY - (this.vehicle.id ? 78 : 61), state: 'waiting', carrier: null, gates: this.level.tunnels.filter(t => !t.walkableDeck && t.x > x),
      passed: 0, duckedAtPickup: false,
    }));
  }

  get mail() { return this.mailbags[0] ?? null; }

  get nextMail() { return this.mailbags.find(bag => bag.state === 'waiting'); }

  // The lowest roof row cannot reach the bag. A second rider must actually be underneath the reaching hand.
  canReachMail(p) {
    if (!onTrain(p) || p.flying || p.p1.y > this.vehicle.roofY - 35) return false;
    if (p.p0.y < this.vehicle.roofY - 84) return false;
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
      if (dx > this.vehicle.halfW + 50) return;
      for (const p of this.people) {
        if (p.fallen || p.flying || _ab(p.p1.x - dx) > 30) continue;
        const relative = this.trackY(m.x) + m.y - this.trainBaseY();
        const handY = p.p1.y * _cs(this.tilt) + p.p1.x * _sn(this.tilt);
        const reaches = this.vehicle.id
          ? onTrain(p) && this.passengerLayer(p) >= 2 && _ab(handY - relative) <= 33
          : this.canReachMail(p);
        if (this.crouching || this.crouchBlend > 0.25) {
          if (reaches || p.grips.some(g => g.kind === 'shoulder')) m.duckedAtPickup = true;
          continue;
        }
        if (!reaches) continue;
        m.carrier = p.id;
        m.state = 'aboard';
        this._ep({ type: 'mailCatch', x: p.p1.x, y: p.p1.y, gain: MAIL_SCORE });
        break;
      }
      if (m.state === 'waiting' && dx < -this.vehicle.halfW - 50) {
        m.state = m.duckedAtPickup ? 'ducked' : 'missed';
        this._ep({ type: 'mailMiss', x: 0, y: this.vehicle.roofY - 65 });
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
      if (m.state !== 'aboard') this._ep({ type: 'mailDrop', x: p?.p1.x || 0, y: p?.p1.y ?? this.vehicle.roofY });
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
    const obstacles = lv.tunnels || [], ramps = lv.ramps || [];
    const authoredTrack = Boolean(lv.trackDecisions);
    // Give the first crest a complete chain and leave room for ground pickups.
    const arc = [[110, -76, 'balloon'], [195, -92, 'bell'], [278, -116, 'gem'], [365, -101, 'balloon']];
    for (const [i, ramp] of ramps.entries()) {
      const targets = authoredTrack && i > 0 ? arc.slice(0, 1) : arc;
      for (const [dx, dy, toy] of targets) {
        if (!nearLow(ramp.x + dx)) addRing(ramp.x + dx, this.vehicle.roofY + dy, 'ramp', 1, 40, toy);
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
        !ramps.some(r => from < r.x + 280 && to > r.x - 80) &&
        !this.track.features.some(f => f.kind === 'gap' && from < f.x + f.len && to > f.x);
    };
    const span = authoredTrack ? 208 : 264;
    const addStairs = (from, to) => {
      for (let x = Math.round(from); x + span <= to; x += 60) {
        if (!clearSpan(x, x + span)) continue;
        for (let tier = 1; tier <= 5; tier++) {
          const count = Math.min(tier, maxCount - rings.length);
          if (count <= 0) break;
          for (let n = 0; n < count; n++) {
            rings.push({ id: rid++, kind: 'stairs', tier, last: n === count - 1,
              x: x + (tier - 1) * (authoredTrack ? 29 : 38) + n * (authoredTrack ? 22 : 28),
              y: this.vehicle.roofY - RIDE_HEIGHT - (36 + (tier - 1) * 40),
              r: 10, value: 1, collected: false, popT: 0 });
          }
        }
        return;
      }
    };
    const airCount = rings.length;
    if (lv.coinStairsX) addStairs(lv.coinStairsX, dist * 0.71);
    if (rings.length === airCount) addStairs(lv.mailX ? lv.mailX + 105 : 650, dist * 0.83);
    if (authoredTrack && rings.length === airCount) addStairs(520, dist - 500);
    if (authoredTrack) {
      for (const ramp of ramps.slice(1)) {
        for (const [dx, dy, toy] of arc.slice(1)) {
          if (!nearLow(ramp.x + dx)) addRing(ramp.x + dx, this.vehicle.roofY + dy, 'ramp', 1, 40, toy);
        }
      }
    }
    const trailSpan = authoredTrack ? 184 : 232;
    const starts = (lv.coinRuns || EMPTY_EVENTS)
      .filter(x => x >= 520 && x + trailSpan <= dist - 500 && clearSpan(x, x + trailSpan));
    const fillTrail = (start, count) => {
      const limit = _mn(maxCount, rings.length + count);
      const guideRows = this.vehicle.id ? [34, 75, 132, 168] : [110, 144, 178];
      for (const [row, height] of guideRows.entries()) {
        for (let i = 0; i < 5 + row && rings.length < limit; i++) {
          const x = start + i * (authoredTrack ? 21 : 28) + row * 11, y = this.vehicle.roofY - height;
          if (rings.some(coin => _ab(coin.x - x) < 21 && _ab(coin.y - y) < 21)) continue;
          rings.push({ id: rid++, kind: 'highTrail', tier: row + (this.vehicle.id ? 1 : 3), x, y, r: 10, value: 1,
            collected: false, popT: 0 });
        }
      }
    };
    for (let i = 0; i < starts.length && rings.length < maxCount; i++) {
      fillTrail(starts[i], Math.ceil((maxCount - rings.length) / (starts.length - i)));
    }
    if (profile) {
      for (let x = 520; x + trailSpan < dist - 500 && rings.length < maxCount; x += 63) {
        if (clearSpan(x, x + trailSpan)) fillTrail(x, maxCount - rings.length);
      }
    }

    rings.sort((a, b) => a.x - b.x);
    assignRouteCoins(rings, lv.id, maxCoinPts, profile);
    const gem = rings.find(r => r.coinType === 'gem');
    const airborneGem = rings.find(r => r.toy === 'gem');
    if (gem && airborneGem) [gem.coinType, airborneGem.coinType] = [airborneGem.coinType, gem.coinType];
    if (this.vehicle.id) for (const ring of rings) {
      if (ring.coinType !== 'regular' || ring.toy) ring.minLayer = ring.tier >= 3 ? 3 : 2;
    }
    return rings;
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
      if (_ab(rx) > this.vehicle.halfW + 180) continue;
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
        if (hit && (!r.minLayer || (p.bridgeRun ? p.boardingLayer || 1 : this.passengerLayer(p)) >= r.minLayer)) {
          r.collected = true;
          r.popT = 0.45;
          this.skyRingsCollected = (this.skyRingsCollected || 0) + 1;
          const gain = COIN_TYPES[r.coinType || 'regular'].points;
          if (r.toy) {
            this.toyStreak = this.runTime - this.lastToyAt < 0.88 ? this.toyStreak + 1 : 1;
            this.lastToyAt = this.runTime;
          }
          this._ep({
            type: 'skyRing', x: rx, y: relativeY, gain, tier: r.tier, last: r.last, coinType: r.coinType,
            count: this.skyRingsCollected, total: rings.length, toy: r.toy, toyStreak: r.toy ? this.toyStreak : 0,
          });
          break;
        }
      }
    }
  }

  getStackTierAtY(y) {
    const h = this.vehicle.roofY - y;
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
    return this.phase === _S1;
  }

  selectSquad(typeId) {
    return this.selectLoadoutSlot(this.runCards.findIndex(slot => slot.typeId === typeId));
  }

  /** 根据当前选中角色，返回车顶/车门上的「乐高推荐磁吸卡槽」列表 */
  getLegoSlots(typeId = this.squadFilter) {
    if (!typeId || typeId === 'mix' || (this.level && this.level.strictQueue)) return [];
    const slots = [];
    const kW = this.vehicle.halfW / 265;
    if (typeId === _T1) {
      const xs = [_rd(182 * kW), _rd(78 * kW), _rd(-78 * kW), _rd(-182 * kW)];
      const tags = ['FRONT', 'SHIELD', 'BASE', 'TAIL'];
      for (let i = 0; i < xs.length; i++) {
        slots.push({ x: xs[i], y: this.vehicle.roofY - 19, w: 54, h: 36, tag: tags[i], color: _P4, kind: 'base' });
      }
    } else if (typeId === _T0) {
      slots.push({ x: _rd(-118 * kW), y: this.vehicle.roofY - 58, w: 66, h: 30, tag: 'PARKOUR', color: _P2, kind: 'parkour' });
      slots.push({ x: 0, y: this.vehicle.roofY - 64, w: 66, h: 30, tag: 'JUMP ZONE', color: _P2, kind: 'parkour' });
      slots.push({ x: _rd(118 * kW), y: this.vehicle.roofY - 58, w: 66, h: 30, tag: 'PARKOUR', color: _P2, kind: 'parkour' });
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
    if (y > this.vehicle.roofY - 34) return null;
    const bases = this.people.filter(p => p !== moved && p.typeId === _T1 && onTrain(p) &&
      !p.flying && !p.grabbed && p.p0.y >= this.vehicle.roofY - 38 &&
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
    if (y > this.vehicle.roofY - 7 || _ab(x) > this.vehicle.halfW) return null;
    // A brace needs one reachable end on each side of the drop.
    const nearest = [null, null];
    const reach = this.vehicle.id ? ROAD_CABLE_REACH : CABLE_REACH;
    const distances = [reach, reach];
    let nearKing = null;
    for (const rider of this.people) {
      if (rider === moved || !onTrain(rider) || rider.flying || rider.grabbed || rider.geckoMode === 'tie') continue;
      const dx = rider.p1.x - x;
      const dist = _hy(dx, rider.p1.y - y);
      if (rider.typeId === _T3) {
        if (dist < reach) nearKing = rider;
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
    if (this.vehicle.id && this.boardingStack(nearest[0]).root === this.boardingStack(nearest[1]).root) return null;
    const links = nearest.map(p => ({ x: p.p1.x, y: p.p1.y, id: p.id }));
    if (this.people.some(p => p !== moved && this.isRoofTie(p) &&
        links.every(link => p.grips.some(grip => grip.kind === 'tie' && grip.targetId === link.id)))) {
      return { x, y, blocked: true, warning: 'CABLE ALREADY SET!' };
    }
    return { x: (links[0].x + links[1].x) / 2, y: (links[0].y + links[1].y) / 2,
      geckoMode: 'tie', links };
  }

  snapToLegoSlot(cx, cy, typeId = this.squadFilter, moved = null) {
    const vehicle = this.vehicle;
    if (vehicle.id && cy >= vehicle.roofY - 18 && Math.abs(cx) >= vehicle.halfW - 2 &&
        cx >= -vehicle.halfW - vehicle.tailW - 18 && cx <= vehicle.halfW + vehicle.noseW + 18) {
      const nose = cx > 0;
      const seatPose = nose ? 'nose' : 'tail';
      const occupied = this.people.some(p => p !== moved && onTrain(p) && p.seatPose === seatPose);
      const blocked = occupied || typeId === _T3;
      return {
        x: nose ? vehicle.halfW + vehicle.noseW * 0.36 : -vehicle.halfW - vehicle.tailW * 0.48,
        y: nose ? vehicle.noseY - TYPE_MAP[typeId].r0 - 2 : vehicle.tailY + 5,
        seatPose, blocked, warning: typeId === _T3 ? 'MY SHOES!' : occupied ? 'SEAT TAKEN!' : '',
      };
    }
    const king = this.crownAt(cx, cy, moved);
    if (king) {
      if (typeId === _T1) return { x: cx, y: cy, blocked: true, warning: 'TOO HEAVY!', warningTarget: king.id };
      const kx = king.flying ? king.flyToX : king.p1.x;
      const dir = cx >= kx ? 1 : -1;
      const side = [48 * dir, -48 * dir, 78 * dir, -78 * dir].map(delta => kx + delta).find(x =>
        _ab(x) < this.vehicle.halfW - 12 &&
        !this.people.some(p => p !== moved && onTrain(p) &&
          _ab(x - (p.flying ? p.flyToX : p.p0.x)) < 25 && (p.flying ? p.flyToY : p.p0.y) > this.vehicle.roofY - 45));
      return { x: side ?? cx, y: side == null ? cy : this.vehicle.roofY - 12, blocked: side == null,
        warning: 'CROWN!', warningTarget: king.id };
    }
    if (typeId === _T1 || typeId === _T3) {
      const pyramid = this.sumoPyramid(cx, cy, moved);
      if (pyramid) return pyramid;
    }
    if (cy > this.vehicle.roofY + 22 && _ab(cx) <= this.vehicle.halfW + this.vehicle.noseW) {
      return { x: cx, y: cy, blocked: true, warning: typeId === _T3 ? 'MY SHOES!' : 'ROOF ONLY!' };
    }
    if (typeId === _S4) {
      const landing = this.geckoLanding(cx, cy, moved);
      if (landing) return landing;
    }
    if (!this.level.strictQueue && TYPE_MAP[typeId]) {
      let best = null, closest = 32;
      for (const p of this.people) {
        if (p === moved || p.typeId === _T3 || p.seatPose || !onTrain(p) || p.flying || p.grabbed) continue;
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
        const offset = vehicle.id && !best.cableSeat ? _mx(-14, _mn(14, (cx - best.x) * 0.65)) : 0;
        return { x: best.x + offset, y: best.y - (best.cableSeat ? 26 * RIDER_SCALE : SHOULDER_RISE),
          support: best.rider.id, cableSeat: best.cableSeat, shoulderOffset: offset };
      }
    }
    if (typeId === _T3) return { x: cx, y: cy, blocked: true, warning: 'MY SHOES!' };
    if (!typeId || typeId === _S4 || typeId === 'mix' || this.level.strictQueue) return null;
    const slots = this.getLegoSlots(typeId);
    let best = null;
    let bd = 38;
    for (let i = 0; i < slots.length; i++) {
      const d = _hy(slots[i].x - cx, slots[i].y - cy);
      if (d <= bd) { bd = d; best = slots[i]; }
    }
    return best ? { x: best.x, y: best.y, slot: best } : null;
  }

  triggerJump() {
    if (this.phase !== _S0 || this.ollieUsed ||
        this.time - this.lastRailSupportAt > 0.12) return false;
    this.jumpAnimTimer = 0.32;
    this.lastJumpAt = this.time;
    this.ollieUsed = true;
    this.ollieBoardedSkywalk = false;
    this.tiltV = this.suspension.ollie(this.tiltV);
    this._ep({ type: 'jump' });
    return true;
  }

  // Carry the actual arrival formation and allot this wave's recruits.
  continueEndlessWave(nextLevel) {
    if (!this.level.isEndless || this.phase !== _S3 || !this.finalCount || this.rankOf(this.finalScore).idx < 1 ||
        !nextLevel?.isEndless || nextLevel.wave !== this.level.wave + 1) return false;
    const survivors = this.people.filter(p => p.boardingLocked && onTrain(p));
    if (!survivors.length) return false;
    const nextPersonId = this.nextPersonId;
    this.level = nextLevel;
    this.track = trackProfile(nextLevel.slopes, nextLevel.ramps, nextLevel.terrain);
    this.reset();
    this.people = survivors;
    this.nextPersonId = nextPersonId;
    const survivorIds = new Set(survivors.map(p => p.id));
    for (const p of survivors) {
      p.grips = p.grips.filter((g) => g.kind === 'anchor' || survivorIds.has(g.targetId));
      for (const grip of p.grips) grip.breakT = grip.strain = grip.tensionTime = 0;
      p.gripImpact = null;
      p.strainMax = p.snapTimer = p.airTime = 0;
      p.anchoring = false;
      p.screamed = false;
      p.mood = 'happy';
      delete p.routeImpact;
      delete p.boardingLayer;
      delete p.boardingColumn;
      p.usesPopulation = false;
      delete p.swayZone;
      delete p.swayUntil;
      delete p.savedWobble;
      delete p.swayUnbraced;
      delete p.skywalks;
      p.p0.ox = p.p0.x; p.p0.oy = p.p0.y;
      p.p1.ox = p.p1.x; p.p1.oy = p.p1.y;
    }

    this.populationLeft = _mn(ENDLESS_WAVE_RECRUITS, _mx(0, this.maxPopulation() - survivors.length));
    this._ep({ type: 'endlessWave', wave: nextLevel.wave, population: this.populationLeft, veterans: survivors.length });
    return true;
  }

  maxPopulation() {
    return this.level.maxPop;
  }

  remainingPopulation() {
    return this.populationLeft;
  }

  canDeploy(typeId) {
    return this.remainingPopulation() > 0 && Boolean(this.getRoleCard(typeId));
  }

  undoLastBatch() {
    if (!this.isBoardingPhase() || !this.undoStack.length || this.grabbedPerson) return 0;
    const batch = this.undoStack.pop();
    const ids = new Set(batch.ids);
    let restored = 0;
    const keep = p => {
      if (p.boardingLocked || !ids.has(p.id)) return true;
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
    return [{ typeId: tid, x, y, ...snap, snapped: Boolean(snap) }];
  }

  launchAt(targetX, targetY, angleHint = 0, { free = false, typeId = this.squadFilter } = {}) {
    if (!Number.isFinite(targetX) || !Number.isFinite(targetY) || !this.isBoardingPhase() || (!free && !this.canDeploy(typeId))) return 0;
    const cx = _mx(-this.vehicle.halfW - 55, _mn(this.vehicle.halfW + 65, targetX));
    const cy = _mx(-MAX_BOARD_HEIGHT, _mn(-22, targetY));
    const [slot] = this.previewFormation(cx, cy, { free, typeId });
    if (!slot) return 0;
    if (slot.warning) this._ep({ type: 'legoTaboo', typeId, text: slot.warning, warningTarget: slot.warningTarget, x: cx, y: cy - 14 });
    if (slot.blocked) return 0;

    const usesPopulation = !free;
    const spec = TYPE_MAP[typeId];
    const startX = slot.x;
    const startY = 24;
    const id = this.nextPersonId++;
    this.people.push({
      id,
      typeId,
      cardId: this.getRoleCard(typeId)?.cardId || null,
      usesPopulation,
      spec,
      flying: true,
      flyT: 0,
      flyDur: 0.12,
      seatPose: slot.seatPose,
      shoulderOffset: slot.shoulderOffset,
      shoulder: slot.support,
      cableSeat: slot.cableSeat,
      shoulderPair: slot.shoulderPair,
      geckoMode: slot.geckoMode,
      geckoLinks: slot.links,
      flyFromX: startX,
      flyFromY: startY,
      flyToX: _mx(-this.vehicle.halfW - 44, _mn(this.vehicle.halfW + 52, slot.x)),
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
    if (this.onBoardCount() === 0) {
      this._ep({ type: 'needPeople' });
      return false;
    }
    for (const p of this.stationLine) this.refundCrew(p);
    this.stationLine.length = 0;
    for (const p of this.people) {
      if (p.boardingLocked) p.boardingLocked = false;
      if (p.flying) this.finishFly(p);
      if (onTrain(p)) {
        const stack = this.boardingStack(p);
        p.boardingLayer = stack.layer;
        p.boardingColumn = stack.root.id;
        p.stackTier = _mx(p.stackTier || 1, this.getStackTierAtY(_mx(p.p0.y, p.p1.y)));
      }
    }
    this.departCount = this.onBoardCount();
    if (!this.level.isEndless) {
      this.departureSetup = structuredClone({
        station: this.level.id, vehicleId: this.vehicle.id, people: this.people.filter(onTrain),
        nextPersonId: this.nextPersonId, populationLeft: this.populationLeft, slot: this.activeSlotIdx,
      });
    }
    this.departureCrewPoints = this.stationScore().crew;
    this.flatSumoDeparture = Boolean(this.level.trackDecisions) &&
      this.people.filter(onTrain).every(p => p.typeId === _T1 && p.boardingLayer === 1);
    const st = this.massStats(this._stepStats);
    this.peakHeight = _mx(this.peakHeight, st.maxHeight);
    this.departSumoCount = this.people.filter(p => onTrain(p) && p.typeId === _T1).length;
    this.phase = 'running';
    this.undoStack.length = 0;
    this.lastLaunchTime = this.time || 0;
    this._ep({ type: 'depart', count: this.departCount, score: this.onBoardScore() });
    return true;
  }

  restoreBoarding(setup) {
    if (!setup || !this.isBoardingPhase() || setup.station !== this.level.id ||
        setup.vehicleId !== this.vehicle.id || this.people.length) return false;
    this.people = structuredClone(setup.people);
    for (const p of this.people) {
      p.spec = TYPE_MAP[p.typeId];
      p.p0.ox = p.p0.x; p.p0.oy = p.p0.y;
      p.p1.ox = p.p1.x; p.p1.oy = p.p1.y;
    }
    this.nextPersonId = setup.nextPersonId;
    this.populationLeft = setup.populationLeft;
    this.selectLoadoutSlot(setup.slot);
    this._indexDirty = true;
    return true;
  }

  clearBoarding() {
    if (!this.isBoardingPhase() || this.grabbedPerson) return false;
    for (const p of [...this.people, ...this.stationLine]) {
      if (!p.boardingLocked) this.refundCrew(p);
    }
    this.people = this.people.filter(p => p.boardingLocked);
    this.stationLine.length = this.undoStack.length = 0;
    this._indexDirty = true;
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

    const horizontal = p.geckoMode === 'tie';
    const safe = horizontal || p.seatPose
      ? { x: p.flyToX, y: p.flyToY }
      : this.pushOutOfTrain(p.flyToX, p.flyToY, p.spec.r0);
    const bearing = p.seatPose === 'nose' ? 45 * DEGREE : p.seatPose === 'tail' ? 26 * DEGREE
      : this.vehicle.id && support ? _mx(-30, _mn(30, (p.shoulderOffset || 0) * 2.2)) * DEGREE : 0;
    p.p0.x = safe.x - (horizontal ? p.spec.bone / 2 : p.seatPose === 'tail' ? 8 : 0);
    p.p0.y = safe.y;
    p.p1.x = p.p0.x + (horizontal ? p.spec.bone : _sn(bearing) * p.spec.bone + (p.tiltHint || 0) * 6);
    p.p1.y = horizontal ? safe.y : safe.y - _cs(bearing) * p.spec.bone;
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
      layer: onTrain(p) ? this.passengerLayer(p) : 0,
      headX: p.p1.x,
      headY: p.p1.y,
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
      else if (p.p0.y >= this.vehicle.roofY - 36) {
        p.isBaseLocked = true;
        p.legoTag = p.p0.x >= this.vehicle.halfW * 0.59 ? 'FRONT ANCHOR!' : 'BASE LOCKED!';
        this.legoSnapCount = (this.legoSnapCount || 0) + 1;
      }
    } else if (p.typeId === _S4) {
      if (p.geckoMode === 'tie') {
        p.legoTag = 'CABLE LOCKED!';
      }
    } else if (p.typeId === _T3) {
      p.royalSeat = this.royalSeat(p);
      p.legoTag = p.royalSeat === 'iron' ? 'IRON PALANQUIN!' : p.royalSeat === 'soft' ? 'CABLE PALANQUIN!' : 'ROYAL BALANCE!';
    } else if (p.typeId === _T0) {
      if (p.p0.y < this.vehicle.roofY - 34) {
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
    if (this.isBoardingPhase() && _ab(p.p0.x) > this.vehicle.halfW + spec.r0 + 22) return;
    const cands = [];
    if (p.seatPose) {
      const front = p.seatPose === 'nose';
      const mountX = front ? this.vehicle.halfW + this.vehicle.noseW * 0.70 : -this.vehicle.halfW - this.vehicle.tailW * 0.88;
      const mountY = front ? this.vehicle.noseY : this.vehicle.tailY;
      const mount = (part, x, y) => {
        const pt = part ? p.p1 : p.p0;
        return { kind: 'anchor', anchor: { x, y }, myPart: part, restLen: _mx(2, _hy(pt.x - x, pt.y - y) * 0.94),
          strain: 0, breakT: 0 };
      };
      p.grips = front ? [mount(0, this.vehicle.halfW - 6, mountY), mount(1, mountX, mountY - 7)]
        : [mount(1, mountX, mountY)];
      return;
    }
    if (p.geckoLinks?.length === 2) {
      p.grips = p.geckoLinks.map((link, i) => {
        const point = i === 0 ? p.p0 : p.p1;
        return { kind: 'tie', targetId: link.id, targetPart: 1, myPart: i, restLen: _mx(8, _hy(link.x - point.x, link.y - point.y)), strain: 0, breakT: 0 };
      });
      return;
    }

    for (let i = 0; i < this.vehicleAnchors.length; i++) {
      const a = this.vehicleAnchors[i];
      const d0 = _hy(a.x - p.p0.x, a.y - p.p0.y);
      const d1 = _hy(a.x - p.p1.x, a.y - p.p1.y);
      const bestD = _mn(d0, d1);
      const reach = this.vehicle.id && p.typeId === _T0 ? 36 : spec.gripRange * 1.15;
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
      const reach = this.vehicle.id && p.typeId === _T0 ? 36 : spec.gripRange + o.spec.r0;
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
    return projectTrainSurface(this._projectionInput, this._projectionSpec, 0, out, this.vehicle);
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

  placementLayer(slot) {
    const byId = this.syncPeopleIndex();
    let support = byId.get(slot.shoulderPair?.[0].id ?? slot.support);
    if (!support && slot.geckoMode === 'tie') {
      const [a, b] = slot.links.map(link => byId.get(link.id));
      if (a && b) support = a.p1.y > b.p1.y ? a : b;
    }
    return support ? this.passengerLayer(support) + 1 : 1;
  }

  riderArrivalPoints(layer, typeId) {
    const points = layerPoints(layer);
    return points + (typeId === _T3 ? kingLayerBonus(points, this.level.royalBonus) : 0);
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
      this.registerGripImpact('king_clash', _ab(elbow) / dt, a);
      this.registerGripImpact('king_clash', _ab(elbow) / dt, b);
    }
  }

  blackBridgeDanger() {
    return this.phase === _S0 && this.level.tunnels.some((bridge, index) => !bridge.walkableDeck &&
      !this._passedTunnels.has(index) && this.trainX >= bridge.x - this.vehicle.halfW - 195 &&
      this.trainX <= bridge.x + bridge.len + this.vehicle.halfW + 40);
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
    let gold = 0, routeCoins = 0;
    for (const ring of this.skyRings) {
      if (!ring.collected) continue;
      routeCoins++;
      gold += COIN_TYPES[ring.coinType || 'regular'].points;
    }
    const mail = this.mailbags.reduce((points, bag) => points + (bag.state === 'delivered' ? MAIL_SCORE : 0), 0);
    const crates = this.cratesBroken * CRATE_SCORE;
    const loot = gold + mail + crates + this.stuntPoints;
    return {
      layers, crew, kingBonus, loot, gold, routeMax: this.skyRings.length, routeCoins, mail, crates,
      ...(this.stuntPoints ? { stunts: this.stuntPoints } : {}),
      onTimeBonus: this.onTimeBonus, total: crew + loot + this.onTimeBonus,
    };
  }

  scoreReferences(crewScore = this.scoreReceipt?.crew ?? 0) {
    // Reference a full roster divided into five-layer towers, or this run's stronger departure.
    const hasKing = Boolean(this.getRoleCard(_T3));
    let crew = 0;
    for (let i = 0; i < this.maxPopulation(); i++) {
      const layer = i % LAYER_POINTS.length + 1;
      const top = layer === LAYER_POINTS.length || i === this.maxPopulation() - 1;
      crew += this.riderArrivalPoints(layer, hasKing && top && layer > 1 ? _T3 : _T0);
    }
    const coins = this.skyRings.reduce((points, ring) => points + COIN_TYPES[ring.coinType || 'regular'].points, 0);
    const crates = this.track.features.filter(feature => feature.kind === 'crate').length;
    return {
      crew: _mx(crew, this.departureCrewPoints || 0, crewScore),
      loot: _mx(this.scoreReceipt?.loot || 0, coins + this.mailbags.length * MAIL_SCORE + crates * CRATE_SCORE +
        (this.level.ramps?.length || 0) * 3 + 10),
      onTimeBonus: ON_TIME_POINTS,
    };
  }

  isRoofTie(p, byId = this.syncPeopleIndex()) {
    return p.geckoMode === 'tie' && onTrain(p) && !p.grabbed && !p.flying && p.grips.filter(g => {
      const target = g.kind === 'tie' && byId.get(g.targetId);
      return target && target.typeId !== _T3 && onTrain(target) && !target.grabbed;
    }).length === 2;
  }

  isRoofCable(p, byId) {
    return this.isRoofTie(p, byId);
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

  get lateForMastery() {
    return this.phase === _S3 && Boolean(this.level.trackDecisions) && this.timedRun > this.arrivalDeadline;
  }

  get idleFlatSumos() {
    return this.phase === _S3 && this.flatSumoDeparture && !this.droveThisRun;
  }

  get endlessCrewLost() {
    return this.level.isEndless && this.phase === _S3 && this.finalCount === 0;
  }

  rankScore(score) {
    if (this.endlessCrewLost) return 0;
    if (this.idleFlatSumos) return _mn(score, this.level.targets[0] - 1);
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
    let momentY = 0;
    let maxHeight = 0;
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (!onTrain(p) || p.flying) continue;
      const m = p.spec.mass;
      const cx = (p.p0.x + p.p1.x) * 0.5;
      totalMass += m;
      momentX += cx * m;
      momentY += (p.p0.y + p.p1.y) * 0.5 * m;
      const h = this.vehicle.roofY - _mn(p.p0.y, p.p1.y);
      if (h > maxHeight) maxHeight = h;
    }
    const comX = totalMass > 0 ? momentX / totalMass : 0;
    const comY = totalMass > 0 ? momentY / totalMass : 0;
    const norm = _mx(-1, _mn(1, comX / this.vehicle.halfW));
    out.totalMass = totalMass; out.comX = comX; out.comY = comY; out.norm = norm; out.maxHeight = maxHeight;
    return out;
  }

  step(dt = DT) {
    this.time += dt;
    if (this.phase === 'crashed') {
      this.stepWreck(dt);
      return;
    }
    this.bpm = this.phase === _S0
      ? 106 + 44 * _mn(1, this.speed / _mx(1, this.level.maxSpeed))
      : 104;
    const prevBeat = this.beatPhase;
    this.beatPhase = (this.beatPhase + dt * (this.bpm / 60)) % 1;
    if (this.beatPhase < prevBeat) {
      this.railTick++;
      this._ep({ type: 'beat', tick: this.railTick, running: this.phase === _S0 });
    }

    const running = this.phase === _S0;
    this.track.advance(dt, this.suspension.wheels);
    if (this.isBoardingPhase()) {
      // 去掉无谓的装车倒计时焦虑，让玩家自由策略布阵，满意后随时点发车；同时驱动站台排队队伍往前补位！
      this.speed = 0; this.accelX = 0; this.braking = false;
      if (this.shopLvUpTimer > 0) this.shopLvUpTimer = _mx(0, this.shopLvUpTimer - dt);
    } else if (this.phase === _S0) {
      if (this.suspension.wheels.some(wheel => wheel.contact)) {
        this.lastRailSupportAt = this.time;
        this.ollieUsed = false;
      }
      this.stepJumpInput();
      if (this.flatSumoDeparture && !this.droveThisRun && (this.driveInput || this.crouching)) {
        this.drivingTime += dt;
        this.droveThisRun = this.drivingTime >= MIN_DRIVING_TIME;
      }
      this.stepTrainMotion(dt);
      if (this.phase === 'crashed') return;
      const hardBrake = !this.crouching && this.driveInput < 0 && this.braking &&
        !this.terminalBrakeActive && this.accelX <= -MANUAL_BRAKE_LIMIT * 0.96 && this.speed > this.level.maxSpeed * 0.65;
      if (hardBrake && !this.hardBraking) this.registerGripImpact('brake', -this.accelX);
      this.hardBraking = hardBrake;
    } else if (this.phase === _S3) {
      this.speed *= Math.exp(-8 * dt);
      this.accelX = 0; this.braking = false;
      this.settleTime += dt;
    }

    const activeCrouch = this.phase === _S0 && this.crouching;
    if (this.jumpAnimTimer > 0) this.jumpAnimTimer = _mx(0, this.jumpAnimTimer - dt);
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (p.snapTimer > 0) p.snapTimer = _mx(0, p.snapTimer - dt);
    }
    this.advanceCrouch(dt, activeCrouch);
    const stats = this.massStats(this._stepStats);
    const moving = this.phase === _S0;
    if (!running) {
      const pose = this.suspension.advance(this.track, dt, this.trainX, this.tilt, this.tiltV, {
        gravity: gravityFor(this.level), mass: stats, drive: 0,
      });
      this.tilt = pose.tilt; this.tiltV = pose.tiltV;
    }
    this.airLift = this.suspension.airborne ? _mx(0, this.trackY(this.trainX) - this.suspension.y) : 0;
    if (moving && this.suspension.tookOff && this.suspension.airborne && !this.rampFlight) {
      const index = (this.level.ramps || EMPTY_EVENTS).findIndex((ramp, i) =>
        !this._triggeredRamps.has(i) && _ab(this.trainX - ramp.x) < (ramp.span ?? 360) / 2 + 150);
      if (index >= 0) {
        this._triggeredRamps.add(index);
        this.rampFlight = true;
        this._ep({ type: 'rampLaunch', x: 0, y: this.vehicle.roofY - 26, strength: _ab(this.suspension.vy) / 300 });
      }
    }
    if (moving) this.stepTerrainFeatures();
    if (moving && this.suspension.landed) {
      this.rampFlight = null;
      const { landingKind: kind, landingSpeed: strength } = this.suspension;
      if (kind || strength > 35) this._ep({ type: 'rampLand', x: 0, y: 0, kind, strength });
      if (kind === 'clean' && this.trainX - this.lastStuntX >= 84) {
        this.lastStuntX = this.trainX;
        this.stuntPoints += 3;
        this.stuntTime += 0.5;
        this._ep({ type: 'stunt', x: 0, y: -32, gain: 3, time: 0.5 });
        if (this.suspension.landingFlip) {
          this.stuntPoints += 10;
          this.stuntTime += 1;
          this._ep({ type: 'stunt', x: 0, y: -75, gain: 10, time: 1, flip: true });
        }
      }
      if (kind === 'hard' || (kind !== 'clean' && strength > 260) || strength > 500) {
        this.registerGripImpact('landing', kind === 'hard' ? _mx(295, strength) : strength);
      }
    }
    this.stepPhysics(dt, activeCrouch);
    this.stepSkyRings(dt);
    this.stepMail();
    const alive = this.onBoardCount();
    const score = this.onBoardScore();
    if (alive > this.peakOnBoard) this.peakOnBoard = alive;
    if (score > this.peakScore) this.peakScore = score;
  }

  stepTerrainFeatures() {
    const [rear, front] = this.suspension.wheels;
    const nose = this.vehicle.halfW + this.vehicle.noseW;
    const c = _cs(this.tilt), s = _sn(this.tilt);
    const frontX = this.trainX + nose * c - this.vehicle.floorY * s;
    for (const feature of this.track.features) {
      if (feature.kind === 'rock' && this.suspension.contactImpactSpeed > 170 &&
          this.suspension.contactImpactX >= feature.x && this.suspension.contactImpactX <= feature.x + feature.len) {
        this.registerGripImpact('rock', this.suspension.contactImpactSpeed);
        if (!feature.bumped) {
          feature.bumped = true;
          this._ep({ type: 'rockBump', x: this.suspension.contactImpactX - this.trainX,
            y: this.track.railAt(this.suspension.contactImpactX) - this.trackY(this.trainX) });
        }
      }
      if (feature.kind === 'rock' && !feature.cleared && rear.x >= feature.x) {
        if (!feature.rearTouched && rear.x <= feature.x + feature.len && rear.contact) {
          feature.rearTouched = true;
        }
        if (rear.x > feature.x + feature.len) {
          feature.cleared = true;
          if (!feature.rearTouched) this._ep({ type: 'rockClear', x: rear.x - this.trainX, y: this.vehicle.floorY });
        }
      }
      if (feature.kind === 'gap' && !feature.checked && front.x >= feature.x + feature.len * 0.38) {
        feature.checked = true;
        const lipClearance = this.trackY(front.x) - front.y - WHEEL_RADIUS;
        if (front.x < feature.x + feature.len && !front.contact && lipClearance < 13 &&
            (this.speed < this.level.maxSpeed * 0.92 || lipClearance < 0)) {
          this._ep({ type: 'gapDrop', x: front.x - this.trainX, y: this.vehicle.floorY });
        }
      }
      if (feature.kind !== 'crate' || feature.cleared || frontX < feature.x - feature.len / 2) continue;
      const crateTop = this.trackY(feature.x) - feature.height;
      const bodyX = _mn(nose, (feature.x - this.trainX + this.vehicle.floorY * s) / c);
      const bodyY = this.trainBaseY() + bodyX * s + this.vehicle.floorY * c;
      if (bodyY < crateTop) {
        if (this.trainX > feature.x + 30) feature.cleared = true;
        continue;
      }
      feature.cleared = true;
      const weight = 1 + this.massStats(this._stepStats).totalMass / 12;
      const impactEnergy = 0.5 * weight * this.speed ** 2;
      const breakEnergy = 0.53 * this.level.maxSpeed ** 2;
      const leadSumo = this.people.some(rider => rider.typeId === _T1 && onTrain(rider) &&
        !rider.flying && rider.p0.x >= this.vehicle.halfW * 0.5 && rider.p0.y >= this.vehicle.roofY - 45);
      feature.broken = leadSumo || impactEnergy >= breakEnergy * (this.vehicle.id === 'car' ? 0.68 : 1);
      if (feature.broken) this.cratesBroken++;
      // Wood absorbs work across its crush distance. Intact crates retain wheel contact.
      if (feature.broken) feature.crushEnd = this.trainX + feature.len;
      else this.registerGripImpact('crate', this.speed);
      this._ep({ type: feature.broken ? 'crateSmash' : 'crateBump', x: feature.x - this.trainX,
        y: crateTop - this.trackY(this.trainX), front: front.contact, gain: feature.broken ? CRATE_SCORE : 0 });
    }
  }

  get tipWarning() {
    if (this.phase !== _S0) return null;
    let warning = null;
    for (const rider of this.people) {
      if (!onTrain(rider) || rider.flying) continue;
      for (const grip of rider.grips) {
        if ((grip.kind === 'shoulder' || grip.kind === 'tie') && grip.strain > GRIP_WARNING &&
            (!warning || grip.strain > warning.strain)) {
          warning = { riderId: rider.id, strain: grip.strain, progress: _mn(1, grip.strain / 2) };
        }
      }
    }
    return warning;
  }

  get rollWarning() {
    return this.phase === _S0 && _ab(this.tilt + this.slopePitch) >=
      (this.vehicle.id ? this.suspension.rollAngle : TRAIN_ROLL_WARNING);
  }

  get wreckSettled() {
    return this.phase === 'crashed' && this.wreckQuietTime >= 0.12;
  }

  crash(dt) {
    this.phase = 'crashed';
    this.wreckTime = 0;
    this.wreckQuietTime = 0;
    this.lastWreckImpact = -Infinity;
    this.tunnelAlert = null;
    this.terminalBrakeActive = false;
    this.braking = false;
    this.clearActions();
    const cos = _cs(this.tilt), sin = _sn(this.tilt);
    const crew = this.people.filter(p => !p.fallen);
    for (const rider of crew) {
      this.startRiderFall(rider, dt, cos, sin, true);
      rider.fallen = true;
      rider.bridgeRun = null;
      rider.returning = rider.flying = false;
      rider.grips.length = 0;
    }
    this.suspension.startWreck(this.tilt, this.tiltV, this.speed);
    this.fallenTotal += crew.length;
    this.finalCount = this.finalScore = 0;
    this.scoreReceipt = { layers: [0, 0, 0, 0, 0], crew: 0, loot: 0, onTimeBonus: 0, total: 0 };
    this._ep({ type: 'crash', strength: _ab(this.suspension.vy) + _ab(this.tiltV) * 60 });
  }

  stepWreck(dt) {
    this.wreckTime += dt;
    this.track.advance(dt, this.suspension.wheels);
    const motion = this.suspension.advanceWreck(this.track, dt, gravityFor(this.level));
    this.trainX = motion.x;
    this.speed = motion.speed;
    this.tilt = motion.tilt;
    this.tiltV = motion.tiltV;
    const hit = this.suspension.wreckContact;
    if (hit?.impact > 110 && this.wreckTime - this.lastWreckImpact >= 0.12) {
      this.lastWreckImpact = this.wreckTime;
      this._ep({ type: 'wreckImpact', x: hit.x - this.trainX, y: hit.y - this.trackY(this.trainX),
        strength: hit.impact, onRail: hit.onRail, direction: Math.sign(hit.slide) || 1 });
    }
    const cos = _cs(this.tilt), sin = _sn(this.tilt);
    this.separateWreckRiders();
    let ridersAtRest = true;
    for (const rider of this.people) {
      const fall = rider.fallMotion;
      if (fall?.alpha > 0) this.advanceRiderFall(rider, dt, cos, sin);
      if (fall?.wreckSpin !== undefined && (!fall.landed || _ab(fall.vx) >= 12)) ridersAtRest = false;
    }
    this.wreckQuietTime = this.suspension.wreckAtRest && ridersAtRest ? this.wreckQuietTime + dt : 0;
  }

  separateWreckRiders() {
    for (let i = 0; i < this.people.length; i++) {
      const a = this.people[i], left = a.fallMotion;
      if (!left?.landed || left.wreckSpin === undefined) continue;
      for (let j = i + 1; j < this.people.length; j++) {
        const b = this.people[j], right = b.fallMotion;
        if (!right?.landed || right.wreckSpin === undefined) continue;
        const spacing = (a.spec.r0 + b.spec.r0) * 0.6;
        const dx = right.x - left.x, dy = right.y - left.y;
        if (_ab(dx) >= spacing || _ab(dy) >= spacing) continue;
        const overlap = _sq(spacing ** 2 - dy ** 2) - _ab(dx);
        if (overlap <= 0) continue;
        const separation = overlap * (Math.sign(dx) || 1);
        const totalMass = a.spec.mass + b.spec.mass;
        left.x -= separation * b.spec.mass / totalMass;
        right.x += separation * a.spec.mass / totalMass;
      }
    }
  }

  isTowerJoint(rider, grip) {
    if (this.phase !== _S0 || (grip.kind !== 'shoulder' && grip.kind !== 'tie')) return false;
    const target = this._byId.get(grip.targetId);
    return rider.typeId === _T3 || rider.boardingLayer >= 2 || (grip.kind === 'tie' && target?.boardingLayer >= 2);
  }

  releaseTower(rider, grip) {
    if (!grip || rider.grips.some(link => link.kind === 'shoulder' || link.kind === 'tie')) return false;
    const contact = grip.myPart === 1 ? rider.p1 : rider.p0;
    const impact = this.gripImpactFor(rider) || rider.routeImpact;
    this._ep({ type: 'towerBreak', riderId: rider.id, typeId: rider.typeId, x: contact.x, y: contact.y, reason: impact?.reason || 'support' });
    return true;
  }

  releaseUnsupportedLinks(support, impact) {
    if (!impact || !this.vehicle.id) return;
    const queue = [support.id];
    const disconnected = new Set(queue);
    for (const id of queue) {
      for (const rider of this.people) {
        if (!onTrain(rider) || disconnected.has(rider.id)) continue;
        for (let i = rider.grips.length - 1; i >= 0; i--) {
          const grip = rider.grips[i];
          if (grip.targetId !== id || !this.isTowerJoint(rider, grip)) continue;
          rider.gripImpact = impact;
          rider.routeImpact = { at: impact.at, reason: impact.reason };
          removeGrip(rider.grips, i);
          this.releaseTower(rider, grip);
          if (!rider.grips.length) {
            disconnected.add(rider.id);
            queue.push(rider.id);
          }
        }
      }
    }
  }

  /** 到站时汇总三项得分与主要折损原因。 */
  computeArrivalBreakdown() {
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
    if (this.level.isEndless && this.phase === _S3) {
      const cleared = this.rankOf(this.finalScore).idx >= 1;
      for (const rider of this.people) {
        if (!onTrain(rider)) continue;
        rider.boardingLocked = true;
        rider.mood = cleared ? 'cheer' : 'happy';
      }
    }
  }

  stepTrainMotion(dt) {
    const lv = this.level;
    const rem = lv.distance - this.trainX;
    const airborne = this.suspension.airborne;
    const gradeAccel = airborne ? 0 : this.suspension.groundAccelX;
    const stats = this.massStats(this._stepStats);
    const mass = stats.totalMass;
    const tb = lv.terminalBrake;
    const maxDecel = tb?.decel ?? 520;
    const termBrakeSpan = _mx(tb?.dist || lv.brakeDist || 460, this.speed ** 2 / (2 * maxDecel) + this.speed * 0.2 + 100);
    const termWarnSpan = termBrakeSpan + _mx(300, this.speed * 0.9);
    if (rem <= termWarnSpan && rem > termBrakeSpan && !this.brakeAlerted) {
      this.brakeAlerted = true;
      this._ep({ type: 'braking', label: (tb && tb.label) || 'TERMINAL BRAKE!' });
    }

    let targetAccel = 0;
    if (airborne) {
      this.braking = false;
      targetAccel = this.motorAccel;
    } else if (this.terminalBrakeActive || rem <= termBrakeSpan) {
      if (!this.terminalBrakeActive) this.terminalFallsBefore = this.fallenTotal;
      this.braking = true;
      this.terminalBrakeActive = true;
      if (!this.brakeAlerted) {
        this.brakeAlerted = true;
        this._ep({ type: 'braking', label: (tb && tb.label) || 'TERMINAL BRAKE!' });
      }
      if (this.crouching && this.crouchBlend > 0.5) this.terminalBrakeHeld = true;
      const limit = lv.maxSpeed * (this.driveInput < 0 ? DRIVE_SPEED.brake : this.driveInput > 0 ? 0.88 : DRIVE_SPEED.coast);
      const desiredV = _mn(limit, _mx(22, _sq(_mx(0, rem - 8) * maxDecel * 0.94)));
      const speedError = (desiredV - this.speed) * 6.5 - gradeAccel;
      const motorCommand = this.driveInput < 0 ? _mn(0, speedError) : speedError;
      targetAccel = _mx(-maxDecel, _mn(lv.accel / (1 + mass / 16), motorCommand));
      if (rem <= 12 && _ab(this.speed) <= 25) {
        this.trainX = lv.distance;
        this.suspension.place(this.track, this.trainX);
        this.speed = 0; this.accelX = 0; this.braking = false;
        this.terminalBrakeActive = false;
        this.phase = 'arrived';
        this.settleTime = 0;
        if (this.terminalBrakeHeld && this.crouchBlend >= 0.55 && this.onBoardCount() > 0 && this.fallenTotal === this.terminalFallsBefore) {
          this.perfectStop = true;
          this._ep({ type: 'perfectStop' });
        }
        const crewDelivered = this.onBoardCount() > 0;
        this.onTime = crewDelivered && this.timedRun <= this.arrivalDeadline;
        this.onTimeBonus = this.onTime ? this.onTimePointsAt(this.timedRun) : 0;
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
    } else {
      const pedal = this.driveInput;
      this.braking = pedal < 0;
      this.terminalBrakeActive = false;
      if (pedal < 0) {
        targetAccel = this.speed < 0 ? _mn(MANUAL_BRAKE_LIMIT, -this.speed * 7)
          : _mx(-MANUAL_BRAKE_LIMIT, _mn(-BRAKE_CREEP_DECEL, (lv.maxSpeed * DRIVE_SPEED.brake - this.speed) * 4));
      } else if (pedal > 0) {
        const peak = _mx(580, _mn(680, 510 + lv.accel * 0.65)) * (this.vehicle.id === 'moto' ? 1.12 : 1) / (1 + mass / 12);
        const speedGap = lv.maxSpeed * DRIVE_SPEED.boost - this.speed;
        targetAccel = peak * Math.tanh(7.5 * speedGap / peak);
      } else {
        const speedGap = lv.maxSpeed * DRIVE_SPEED.coast - this.speed;
        const response = speedGap > 0 ? _mn(1.5, lv.accel / 140) / (1 + mass / 22) : 0.14 + 0.00025 * this.speed;
        targetAccel = speedGap * response;
      }
    }

    const manualBrake = this.driveInput < 0 && !this.terminalBrakeActive;
    const crawl = this.terminalBrakeActive || (!manualBrake && _ab(this.track.gradeAt(this.trainX)) < 0.08);
    if (!airborne) {
      for (const feature of this.track.features) {
        if (feature.crushEnd > this.trainX) targetAccel -= 4500 / (feature.len * (1 + mass / 12));
      }
      if (crawl && this.speed >= 0 && this.speed < CRAWL_SPEED) {
        targetAccel = _mx(targetAccel, (CRAWL_SPEED - this.speed) * 6 - gradeAccel);
      } else if (this.driveInput < 0 && (manualBrake ? this.speed >= 0 : this.speed >= CRAWL_SPEED)) {
        targetAccel = _mn(-BRAKE_CREEP_DECEL - gradeAccel, targetAccel);
        this.motorAccel = _mn(-gradeAccel, this.motorAccel);
      }
      const response = this.terminalBrakeActive ? 16 : this.driveInput < 0 ? 12 : 26;
      this.motorAccel += (targetAccel - this.motorAccel) * (1 - Math.exp(-dt * response));
    }
    const motion = this.suspension.advance(this.track, dt, this.trainX, this.tilt, this.tiltV, {
      gravity: gravityFor(lv), mass: stats, drive: this.driveInput, accelX: this.accelX,
      terminalBrake: this.terminalBrakeActive, speed: this.speed, motor: this.motorAccel, crawlSpeed: crawl ? CRAWL_SPEED : 0,
      brakeMinDecel: BRAKE_CREEP_DECEL,
      jumpHeld: this.jumpHeld,
      landingBrace: this.time - this.crouchStartedAt >= 0.15,
      rescueTime: this.vehicle.id === 'scooter' && lv.index > 0 && lv.index <= 2 ? 0.55 : this.suspension.rescueTime,
    });
    this.trainX = motion.x; this.speed = motion.speed; this.accelX = motion.accelX;
    this.tilt = motion.tilt; this.tiltV = motion.tiltV;
    this.runTime += dt;
    if (this.suspension.crashed) {
      this.crash(dt);
      return;
    }
    if (this.rollWarning && !this.rollWarned) this._ep({ type: 'rollRisk' });
    this.rollWarned = this.rollWarning;

    // Recognize a complete duck after the crew and rear bumper clear the bridge.
    const tuns = lv.tunnels || EMPTY_EVENTS;
    for (let ti = 0; ti < tuns.length; ti++) {
      const tun = tuns[ti];
      if (tun.walkableDeck || this._passedTunnels.has(ti)) continue;
      const trailingEdge = tun.x + tun.len - this.trainX;
      if (trailingEdge < -this.vehicle.halfW - 30 && !this.people.some(p => onTrain(p) &&
        _mn(p.p0.x - p.spec.r0, p.p1.x - p.spec.r1) < trailingEdge + 6)) {
        this._passedTunnels.add(ti);
        if (!this._struckTunnels.has(ti) && (this.crouching || this.crouchBlend > 0.35) && this.onBoardCount() >= 2) {
          this.closeCallCount++;
          if (this._tightTunnels.has(ti)) {
            this.hairlineCount++;
            this._ep({ type: 'hairline', x: 0, y: this.tunnelClearY(tun) + 10 });
          }
              this._ep({ type: 'closeCall', x: 0, y: this.vehicle.roofY - 76 });
        }
      }
    }

    const slopes = lv.slopes || EMPTY_EVENTS;
    this.activeSlope = slopes.find(slope => this.trainX >= slope.x && this.trainX <= slope.x + slope.len) || null;
    const grade = this.track.gradeAt(this.trainX);
    this.slopePitch += (Math.atan(grade) - this.slopePitch) * _mn(1, dt * 10);


    // 2) 涵洞预警（覆盖完整车长 2*this.vehicle.halfW，距离随车速动态拉远）
    let alert = null;
    const tunWarnDist = _mx(820, this.speed * 1.85);
    for (let i = 0; i < lv.tunnels.length; i++) {
      const tun = lv.tunnels[i];
      if (this._passedTunnels.has(i)) continue;
      const dist = tun.x - this.trainX - this.vehicle.halfW;
      if (dist > -tun.len - this.vehicle.halfW * 2 - 40 && dist < tunWarnDist) {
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
    // A short wheelbase can touch down before the top rider reaches the deck's entry lip.
    const transferring = this.suspension.ollieTime !== null || (this.vehicle.id && this.time - this.lastJumpAt <= 0.45);
    const deck = this.phase === _S0 && transferring && this.tunnelAlert?.walkableDeck
      ? this.tunnelAlert : null;
    const cos = _cs(this.tilt), sin = _sn(this.tilt);

    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      if (p.grabbed) continue;
      if (p.fallen) {
        if (p.fallMotion?.alpha > 0) this.advanceRiderFall(p, dt, cos, sin);
        continue;
      }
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
        if (deck && !this.ollieBoardedSkywalk && !p.bridgeRun && tryBridgeRun(this, p, deck, cos, sin)) {
          this.ollieBoardedSkywalk = true;
        }
        if (p.bridgeRun) {
          advanceBridgeRun(this, p, dt, cos, sin, this.vehicle);
          continue;
        }
        active[activeCount++] = p;
      }
    }

    for (let i = activeCount; i < this._activeCount; i++) active[i] = null;
    this._activeCount = activeCount;
    // Resolve lower riders first, including when a saved formation has a different insertion order.
    for (let i = 1; i < activeCount; i++) {
      const rider = active[i];
      let j = i;
      while (j > 0 && active[j - 1].p0.y < rider.p0.y) {
        active[j] = active[j - 1];
        j--;
      }
      active[j] = rider;
    }

    const gBase = gravityFor(this.level);
    const localGravity = gBase - this.suspension.accelY;
    const riderAx = _mx(-RIDER_LONGITUDINAL_ACCEL_LIMIT, _mn(RIDER_LONGITUDINAL_ACCEL_LIMIT, this.accelX));
    const gx = sin * localGravity - cos * riderAx;
    const gy = cos * localGravity + sin * riderAx;
    const dt2 = dt * dt;
    let anyCrouched = false;
    for (let i = 0; i < activeCount; i++) active[i].supportedMass = 0;
    // Resolve the actual support chain once per tick, outside the constraint solver.
    for (let i = 0; i < activeCount; i++) {
      const rider = active[i];
      if (rider.boardingLocked) continue;
      let base = rider;
      rider.sumoSupported = false;
      const duckSupports = rider.duckSupports ??= [];
      duckSupports.length = 0;
      if (rider.typeId === _T3) rider.royalSeat = this.royalSeat(rider, byId);
      if (rider.typeId === _T1) {
        rider.sumoSupportCount = rider.grips.filter(g => {
          const parent = g.kind === 'shoulder' && byId.get(g.targetId);
          return parent && parent.typeId === _T1 && onTrain(parent) && !parent.grabbed;
        }).length;
      }
      let depth = 0, supportTravel = 0;
      for (; depth < activeCount; depth++) {
        const link = base.grips.find(g => g.kind === 'shoulder');
        base = link && byId.get(link.targetId);
        if (!base || !onTrain(base) || base.grabbed || base.flying || base.bridgeRun || base === rider) break;
        supportTravel += crouchTravel(base.spec);
        if (duckSupports.length === depth && !link.triangle && link.targetPart === 1) {
          duckSupports.push(base.id);
        }
        base.supportedMass += rider.spec.mass;
        if (base.typeId === _T1) rider.sumoSupported = true;
      }
      const stance = this.crouchAt(this.time - supportTravel / CROUCH_WAVE_SPEED, rider.spec);
      const stanceChange = stance - (rider.stanceBlend || 0);
      if (stanceChange) {
        // Adjust the rest pose without turning its change in length into a Verlet kick.
        const { p0, p1, spec } = rider;
        const dx = p1.x - p0.x, dy = p1.y - p0.y;
        const shift = crouchTravel(spec) * stanceChange / (_hy(dx, dy) || 1);
        const w0 = 0.45 * (1 - stance * 0.72), w1 = 1 - w0;
        p0.x += dx * shift * w0; p0.ox += dx * shift * w0;
        p0.y += dy * shift * w0; p0.oy += dy * shift * w0;
        p1.x -= dx * shift * w1; p1.ox -= dx * shift * w1;
        p1.y -= dy * shift * w1; p1.oy -= dy * shift * w1;
      }
      rider.stanceBlend = stance;
      anyCrouched ||= rider.stanceBlend > 0;
    }
    if (this.phase === _S0 && this.level.unlockedTypes?.includes(_T3)) this.pushRivalKings(dt);
    const weightShift = _ab(gx) > 180 || _ab(this.tiltV) > 0.4;
    const forward = gx >= 0;
    let frontAnchor = null, rearAnchor = null;
    for (let i = 0; i < activeCount; i++) {
      const sumo = active[i];
      if (sumo.typeId !== _T1) continue;
      sumo.anchoring = false;
      if (!onTrain(sumo) || sumo.flying || sumo.sumoSupportCount > 0 ||
          sumo.p0.y < this.vehicle.roofY - 40) continue;
      if (!frontAnchor || sumo.p0.x > frontAnchor.p0.x) frontAnchor = sumo;
      if (!rearAnchor || sumo.p0.x < rearAnchor.p0.x) rearAnchor = sumo;
    }

    for (let i = 0; i < activeCount; i++) {
      const p = active[i];
      if (p.grabbed || p.boardingLocked) continue;
      const cb = _mx(0, p.stanceBlend);
      const damp = cb > 0.1 ? 0.968 : p.grips.some(g => g.kind === 'shoulder') ? 0.980 : 0.985;
      const lateralDamp = p.duckSupports?.length ? damp * (1 - 0.19 * cb) : damp;

      const x = p.p0.x;
      const front = frontAnchor && frontAnchor !== p && frontAnchor.p0.x > _mx(45, x);
      const rear = rearAnchor && rearAnchor !== p && rearAnchor.p0.x < _mn(-45, x);
      const anchor = forward ? (front ? frontAnchor : null) : (rear ? rearAnchor : null);
      this.boardingSway(p, this.phase === _S0 && weightShift ? gx / 660 + this.tiltV * 0.58 : 0);
      if (weightShift && anchor && p.typeId !== _T1) anchor.anchoring = true;

      let postureX = 0, postureY = 0, upright = 0;
      if (!p.fallen && p.geckoMode !== 'span' && p.geckoMode !== 'tie' && p.grips.length > 0) {
        const dx = p.p1.x - p.p0.x, dy = p.p0.y - p.p1.y;
        const length = _mx(8, _hy(dx, dy)), angle = Math.atan2(dx, dy);
        const angularV = ((p.p1.x - p.p1.ox - p.p0.x + p.p0.ox) * _cs(angle) +
          (p.p1.y - p.p1.oy - p.p0.y + p.p0.oy) * _sn(angle)) / (length * dt) + this.tiltV;
        const bracing = 1 + _mn(4, p.supportedMass / p.spec.mass) * _mx(0, _mn(1, gy / gBase));
        const mounted = p.grips.some(g => g.kind === 'shoulder');
        const spring = (p.typeId === _T3 ? 24 : mounted ? 80 + 40 * cb : 175 + 85 * cb) * bracing;
        const limit = 160 * bracing;
        const lean = p.seatPose === 'nose' ? 45 * DEGREE : p.seatPose === 'tail' ? 26 * DEGREE
          : (p.shoulderOffset || 0) * (1.5 * DEGREE) * (1 - cb * 0.8);
        const torque = _mx(-limit, _mn(limit, (lean - angle - this.tilt) * spring - angularV * 9 * _sq(bracing))) * (1 - cb * 0.26);
        postureX = _cs(angle) * length * torque;
        postureY = _sn(angle) * length * torque;
        upright = 180 * _mx(0, gy / gBase) * (1 - cb);
      }

      // p0
      let vx = (p.p0.x - p.p0.ox) * lateralDamp;
      let vy = (p.p0.y - p.p0.oy) * damp;
      p.p0.ox = p.p0.x; p.p0.oy = p.p0.y;
      const omega = this.tiltV, alpha = this.suspension.angularAccel;
      const footArmY = p.p0.y - COACH_CENTER_Y;
      p.p0.x += vx + (gx + alpha * footArmY + omega * omega * p.p0.ox + 2 * omega * vy / dt - postureX * 0.45) * dt2;
      p.p0.y += vy + (gy - alpha * p.p0.ox + omega * omega * footArmY - 2 * omega * vx / dt - postureY * 0.45 + upright * (0.45 / 0.55)) * dt2;

      // p1
      vx = (p.p1.x - p.p1.ox) * lateralDamp;
      vy = (p.p1.y - p.p1.oy) * damp;
      p.p1.ox = p.p1.x; p.p1.oy = p.p1.y;
      const headArmY = p.p1.y - COACH_CENTER_Y;
      p.p1.x += vx + (gx + alpha * headArmY + omega * omega * p.p1.ox + 2 * omega * vy / dt + postureX * 0.55) * dt2;
      p.p1.y += vy + (gy - alpha * p.p1.ox + omega * omega * headArmY - 2 * omega * vx / dt + postureY * 0.55 - upright) * dt2;

      p.strainMax = 0;
    }

    for (let iter = 0; iter < RIDER_SOLVER_ITERATIONS; iter++) {
      const isLast = iter === RIDER_SOLVER_ITERATIONS - 1;
      this.solveBones();
      this.solveGrips(isLast);
      this.solvePairs(isLast, anyCrouched);
      this.solveSurfaces(cos, sin);
    }
    this.finishPhysics(dt, activeCrouch, cos, sin);
  }

  startRiderFall(p, dt, cos, sin, wreck = false) {
    const { p0, p1 } = p;
    const dx = (p0.x - p0.ox + p1.x - p1.ox) * 0.5 / dt;
    const dy = (p0.y - p0.oy + p1.y - p1.oy) * 0.5 / dt;
    const armX = p0.x * cos - p0.y * sin, armY = p0.x * sin + p0.y * cos;
    const spin = wreck ? this.tiltV : 0;
    const carryX = this.speed + dx * cos - dy * sin - spin * armY;
    const vx = wreck ? FALL_MAX_SPEED_X * Math.tanh(carryX / FALL_MAX_SPEED_X)
      : _mx(-FALL_MAX_SPEED_X, _mn(FALL_MAX_SPEED_X, carryX));
    const vy = _mx(wreck ? -130 : -55, _mn(220, this.suspension.vy + dx * sin + dy * cos + spin * armX));
    const lean = Math.atan2(p1.x - p0.x, p0.y - p1.y) + this.tilt;
    p.fallMotion = {
      x: this.trainX + armX,
      y: this.trainBaseY() + armY,
      vx, vy, lean, restLean: (Math.sign(vx) || 1) * -0.28,
      landed: false, groundAge: 0, alpha: 1,
    };
    if (wreck) p.fallMotion.wreckSpin = _mx(-7, _mn(7, spin));
  }

  advanceRiderFall(p, dt, cos, sin) {
    const fall = p.fallMotion;
    const wreck = fall.wreckSpin !== undefined;
    const inertia = wreck ? _sq(p.spec.mass) : 1;
    fall.x += fall.vx * dt;
    fall.vx *= Math.exp(-dt * (fall.landed ? 11 : 3.8 / inertia));
    if (!fall.landed) {
      fall.vy += gravityFor(this.level) * dt;
      fall.y += fall.vy * dt;
      if (wreck) {
        fall.lean += fall.wreckSpin * dt;
        fall.wreckSpin *= Math.exp(-3 * dt);
      }
    }
    const rail = this.track.railAt(fall.x);
    const seatY = (rail ?? this.trackY(fall.x) + (wreck ? 145 : 42)) - (p.spec.r0 * 0.42 + 8);
    if (fall.landed || fall.y >= seatY) {
      fall.y = seatY;
      if (wreck && !fall.wreckBounced && fall.vy > 95) {
        fall.wreckBounced = true;
        fall.vy = -_mn(42, fall.vy * 0.17 / inertia);
        fall.vx *= 0.55;
      } else {
        fall.landed = true;
        fall.vy = 0;
        fall.groundAge += dt;
        if (!wreck) fall.alpha = _mx(0, _mn(1, (FALL_REST_TIME - fall.groundAge) / 0.28));
      }
    }
    if (!wreck || fall.landed) {
      const leanError = fall.restLean - fall.lean;
      fall.lean += Math.atan2(_sn(leanError), _cs(leanError)) * (1 - Math.exp(-dt * (fall.landed ? 21 : 9)));
    }
    const x = fall.x - this.trainX, y = fall.y - this.trainBaseY();
    const hx = x + _sn(fall.lean) * p.spec.bone, hy = y - _cs(fall.lean) * p.spec.bone;
    p.p0.x = p.p0.ox = x * cos + y * sin;
    p.p0.y = p.p0.oy = y * cos - x * sin;
    p.p1.x = p.p1.ox = hx * cos + hy * sin;
    p.p1.y = p.p1.oy = hy * cos - hx * sin;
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

  solveBones() {
    const active = this._active, n = this._activeCount;
    // 1) 骨骼长度约束
    for (let i = 0; i < n; i++) {
      const p = active[i];
      if (p.boardingLocked) continue;
      const duck = !p.fallen ? p.stanceBlend || 0 : 0;
      const targetBone = p.spec.bone - crouchTravel(p.spec) * duck;
      const dx = p.p1.x - p.p0.x;
      const dy = p.p1.y - p.p0.y;
      const d = _hy(dx, dy) || 0.001;
      const err = (d - targetBone) / d;
      const w0 = 0.45 * (1 - duck * 0.72);
      const w1 = 1 - w0;
      p.p0.x += dx * err * w0; p.p0.y += dy * err * w0;
      p.p1.x -= dx * err * w1; p.p1.y -= dy * err * w1;
    }
  }

  solveGrips(isLast) {
    const active = this._active, n = this._activeCount, byId = this._byId;
    // Shoulder, roof and cable constraints.
    for (let i = 0; i < n; i++) {
      const p = active[i];
      if (p.fallen || p.boardingLocked) continue;
      const stance = p.stanceBlend || 0;
      const gripBoost = 1 + 1.25 * _mx(0, stance);
      const braced = (p.geckoMode === 'tie') && p.grips.length >= 2;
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
            if (targetPerson?.routeImpact) p.routeImpact = targetPerson.routeImpact;
            if (structural) this.releaseTower(p, g);
            continue;
          }
          targetPt = g.targetPart === 0 ? targetPerson.p0 : targetPerson.p1;
          if (g.kind === 'shoulder') {
            tx = targetPt.x;
            ty = targetPt.y;
            if (cable) {
              tx = (targetPerson.p0.x + targetPerson.p1.x) / 2;
              ty = (targetPerson.p0.y + targetPerson.p1.y) / 2 + (-26 + 20 * stance) * RIDER_SCALE;
            } else if (g.triangle) {
              if (p.typeId === _T3) ty -= (25 - 12 * stance) * RIDER_SCALE;
              restLen *= 1 - 0.20 * stance;
            } else {
              tx += (p.shoulderOffset || 0) * (1 - 0.70 * stance);
              ty += -SHOULDER_RISE + 16 * RIDER_SCALE * stance;
            }
            targetBoost = 1.6 * (p.sumoSupported ? 1.5 : 1);
          } else {
            tx = targetPt.x; ty = targetPt.y;
            targetBoost = targetPerson.spec.shoulderBoost || 1;
          }
        }

        const dx = tx - pt.x;
        const dy = ty - pt.y;
        const scale = _mx(_ab(dx), _ab(dy)) || 1;
        const nx = dx / scale, ny = dy / scale;
        const d = _sq(nx * nx + ny * ny) * scale || 0.001;
        if (d > restLen) {
          const stretch = d - restLen;
          const stiff = g.kind === 'anchor' ? 0.68 : g.kind === 'tie' ? 0.64 : g.kind === 'shoulder' ? 0.75 : 0.46;
          const corr = (stretch / d) * stiff;
          if (g.kind === 'anchor') {
            pt.x += dx * corr; pt.y += dy * corr;
          } else {
            const wA = 1 / p.spec.mass;
            const wB = targetPerson.boardingLocked ? 0 : 1 / targetPerson.spec.mass;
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
            if (g.kind === 'shoulder' && targetPt) {
              const a = targetPerson.boardingLocked ? 0.08 : 0.08 * targetPerson.spec.mass / (p.spec.mass + targetPerson.spec.mass);
              const b = 0.08 - a;
              const vx = pt.x - pt.ox - (targetPt.x - targetPt.ox), vy = pt.y - pt.oy - (targetPt.y - targetPt.oy);
              pt.ox += vx * a; pt.oy += vy * a;
              targetPt.ox -= vx * b * (cable ? 0.5 : 1); targetPt.oy -= vy * b * (cable ? 0.5 : 1);
              if (cable) { targetPerson.p0.ox -= vx * b * 0.5; targetPerson.p0.oy -= vy * b * 0.5; }
            }
            const linkRisk = g.kind === 'anchor' ? 0.72 : 1.28;
            const effGrip = p.spec.gripStrength * gripBoost * targetBoost * braceStrength * royalGrip * sumoGrip;
            const load = (stretch * (0.55 + p.spec.mass * 0.28) * linkRisk) / ((g.kind === 'shoulder' ? 10.0 : 8.4) * effGrip);
            g.strain = g.strain * 0.70 + load * 0.30;
            if (g.strain > p.strainMax) p.strainMax = g.strain;
          }
        } else if (isLast) {
          g.strain *= 0.85;
        }
      }
    }
  }

  solvePairs(isLast, ducking = false) {
    const active = this._active, n = this._activeCount;
    // 3) 零 GC 圆形刚体碰撞
    for (let i = 0; i < n; i++) {
      const A = active[i];
      if (A.fallen) continue;
      const ax = A.p0.x;
      const ay = A.p0.y;
      const aR0 = A.spec.r0;
      const aR1 = A.spec.r1;
      for (let j = i + 1; j < n; j++) {
        const B = active[j];
        if (B.fallen || (A.boardingLocked && B.boardingLocked)) continue;
        if (_ab(ax - B.p0.x) > 64 || _ab(ay - B.p0.y) > 96) continue;
        // A mounted pair already has its spacing set by the shoulder joint.
        // Exclude its overlapping body circles so a duck cannot push the joint sideways.
        if (hasMountedShoulder(A, B.id) || hasMountedShoulder(B, A.id)) continue;
        // Deep crouches compress the full column, so even non-adjacent linked riders overlap.
        if (ducking && (A.duckSupports?.includes(B.id) || B.duckSupports?.includes(A.id))) continue;
        resolvePartPair(A, 0, B, 0, isLast);
        resolvePartPair(A, 0, B, 1, isLast);
        resolvePartPair(A, 1, B, 0, isLast);
        resolvePartPair(A, 1, B, 1, isLast);
      }
    }
  }

  solveSurfaces(cos, sin) {
    const railY = this.trainBaseY();
    const active = this._active, n = this._activeCount;
    // Train, bridge and ground contacts.
    for (let i = 0; i < n; i++) {
      const p = active[i];
      if (p.boardingLocked) continue;
      const onSumoBase = p.grips.some((g) => g.kind !== 'anchor' && this._byId.get(g.targetId)?.typeId === _T1);
      const roofGrip = roofFriction(p, this.level.icyRoof, onSumoBase);
      const stance = _mx(0, p.stanceBlend ?? this.crouchBlend);
      const effFric = roofGrip + (1 - roofGrip) * stance * 0.62;
      for (let part = 0; part < 2; part++) {
        const pt = part === 0 ? p.p0 : p.p1;
        const r = part === 0 ? p.spec.r0 : p.spec.r1;
        if (!p.fallen && !(p.seatPose === 'tail' && part === 0)) {
          const out = projectTrainSurface(pt, p.spec, part, this._surfaceOut, this.vehicle);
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
            const cleanDuck = !tun.walkableDeck && stance >= 0.80 && p.grips.length;
            if (part === 1 && cleanDuck && gap >= 0 && gap <= 24) this._tightTunnels.add(ti);
            if (gap < 0) {
              const clearance = beam + r - y + 2;
              pt.x += clearance * sin;
              pt.y += clearance * cos;
              // A fully ducked rider can scrape the beam and keep their grip.
              if (cleanDuck && clearance <= 28) {
                if (part === 1) this._tightTunnels.add(ti);
                pt.oy = pt.y;
                continue;
              }
              // Move the Verlet history by the same penetration correction before applying a small impact.
              pt.ox += clearance * sin;
              pt.oy += clearance * cos;
              if (p.lastBridgeImpactAt !== this.time) {
                p.lastBridgeImpactAt = this.time;
                const knock = _mn(1.5, this.speed * DT * 0.24);
                for (const part of [p.p0, p.p1]) part.ox = _mx(part.ox, part.x + knock);
              }
              this.registerGripImpact('bridge', this.speed, p);
              const link = p.grips.find(grip => this.isTowerJoint(p, grip));
              p.grips.length = 0;
              this.releaseTower(p, link);
              this.releaseUnsupportedLinks(p, this.gripImpactFor(p));
              p.strainMax = 2.0;
              if (!tun.walkableDeck) {
                this._struckTunnels.add(ti);
                this.lastBonkAt = this.time;
                p.routeImpact = { reason: 'bridge', at: this.time };
              }
              if (!p.screamed) {
                p.screamed = true;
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
        if (pt.y + r > 0) {
          pt.y = -r;
          const vx = pt.x - pt.ox;
          pt.ox = pt.x - vx * 0.72;
        }
      }
    }
  }

  finishPhysics(dt, activeCrouch, cos = _cs(this.tilt), sin = _sn(this.tilt)) {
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
      if (p.grabbed || p.boardingLocked) continue;
      if (p.fallen) continue;

      for (let gi = p.grips.length - 1; gi >= 0; gi--) {
        const g = p.grips[gi];
        const structural = this.isTowerJoint(p, g);
        const strain = g.strain;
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
        const impact = this.gripImpactFor(p);
        if (!impact) {
          g.breakT = 0;
        } else if (strain > 1.0) {
          g.breakT += dt * (strain - GRIP_WARNING);
          if (g.breakT > 0.30 && (!structural || g.tensionTime + 1e-9 >= GRIP_RESCUE_WINDOW)) {
            p.routeImpact = { reason: impact.reason, at: this.time };
            removeGrip(p.grips, gi);
            if (!structural || !this.releaseTower(p, g)) this._ep({ type: 'snap', x: p.p0.x, y: p.p0.y });
            if (!p.grips.length) this.releaseUnsupportedLinks(p, impact);
          }
        } else {
          g.breakT = _mx(0, g.breakT - dt * 1.4);
        }
      }

      if (!p.grips.length && !p.returning && this.gripImpactFor(p)) {
        for (const part of [p.p0, p.p1]) {
          part.ox = part.x - _mx(-200 * dt, _mn(200 * dt, part.x - part.ox));
          part.oy = _mn(part.oy, part.y + 155 * dt);
        }
      }
      const cx = (p.p0.x + p.p1.x) * 0.5;
      const cy = (p.p0.y + p.p1.y) * 0.5;
      const fell = (cy > -22 && !(p.seatPose === 'tail' && p.grips.length)) || cx < -this.vehicle.halfW - 140 || cx > this.vehicle.halfW + 150;
      if (fell) {
        if (this.isBoardingPhase()) {
          this.parkCrew(p, cx * _cs(this.tilt) - cy * _sn(this.tilt));
          continue;
        }
        p.fallen = true;
        p.returning = false;
        p.grips.length = 0;
        this.startRiderFall(p, dt, cos, sin);
        this.fallenTotal++;
        this.noteRouteLoss(p);
        this._fallBurstTimer = 1.0;
        this._fallBurstCount++;
        if (this._fallBurstCount === 3) { this.strikeCount = (this.strikeCount || 0) + 1; this._ep({ type: 'strike', count: 3, x: cx, y: cy }); }
        this._ep({ type: 'fall', riderId: p.id, x: cx, y: cy, typeId: p.typeId, scoreWeight: p.spec.scoreWeight });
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
        }
        if (this.phase === _S0) {
          if (p.grips.length === 0 && cy < this.vehicle.roofY - 24) {
            p.airTime = (p.airTime || 0) + dt;
          } else if (p.grips.length > 0) {
            p.airTime = 0;
          }
        }
        const victory = this.phase === _S3 && this.rankOf(this.finalScore).idx >= 1;
        if (victory) {
          p.mood = 'cheer';
        } else {
          const panic = p.strainMax > 0.72 || p.grips.length === 0 || this.braking || p.swayUntil > this.runTime;
          p.mood = panic ? 'panic' : (activeCrouch ? 'crouch' : 'happy');
        }
      }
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
