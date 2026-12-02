export const PHYSICS_TUNING = {
  overturn: { minAngle: 120 * Math.PI / 180, settledSeconds: 2, maxSpeed: 0.55, maxAngularSpeed: 0.008 },
  seesaw: { limitAngle: 25 * Math.PI / 180, returnSpring: 1.4, damping: 0.8, stopSpring: 130, stopDamping: 18 },
};

export const PHYSICS_CONFIG = {
  groundBaseY: 470, baseFps: 60, millisecondsPerSecond: 1000, maxStep: 1 / 30,
  engine: {
    gravity: { x: 0, y: 1.32, scale: 0.001 },
    positionIterations: 12, velocityIterations: 10, constraintIterations: 6,
  },
  impactSpeed: 2.4,
};

export const VEHICLE_CONFIG = {
  gridClearance: 62, bodyInset: 2, frictionStaticScale: 1.35,
  body: { restitution: 0.04, frictionAir: 0.004, chamferRadius: 3 },
  wheel: {
    yOffset: 4, frictionStatic: 1.5, restitution: 0.08, frictionAir: 0.008,
    freeRestLength: 28, minRestLength: 18, strutOffset: 18,
    strutStiffness: 0.22, strutDamping: 0.25,
  },
  joints: {
    anchorRatio: 0.36, weldStiffness: 0.92, weldDamping: 0.25,
    centerStiffness: 0.85, centerDamping: 0.22, hingeStiffness: 0.96, hingeDamping: 0.14,
    breakRatio: 0.55, materialStrengthScale: 0.10,
  },
  suspension: {
    chargeRate: 3.8, decayRate: 7, minRelease: 0.18,
    reboundSeconds: 0.14, reboundScale: 1.32, compression: 0.48, stressRatio: 0.55,
  },
  drive: {
    engineRange: 280, distanceFalloff: 115,
    maxShare: 1.6, idleShare: 0.35, powerShare: 0.65,
    maxGain: 0.28, baseGain: 0.10, powerGain: 0.08,
    airStep: 0.0075, maxAirSpeed: 0.14, noEngineHz: 2, warningOffsetY: 50,
  },
  crashWheel: { minSpeedX: 6, speedScale: 1.35, speedY: -6.2 },
  arrivalDamping: 0.90, fallbackCenterOffsetY: 120,
  rocketDirections: [{ label: '后推 →', angle: 0 }, { label: '下喷 ↑', angle: -Math.PI / 2 }, { label: '反推 ←', angle: Math.PI }],
};

export const TERRAIN_CONFIG = {
  sampleStep: 46, startX: -320, endPadding: 900,
  slab: { height: 60, overlap: 3, friction: 0.96, frictionStatic: 1.3, restitution: 0 },
  ice: { friction: 0.05, frictionStatic: 0.06 },
  seesaw: {
    height: 18, yOffset: 4, density: 0.0038, friction: 0.92, frictionStatic: 1.3,
    frictionAir: 0.015, restitution: 0.05, pivotStiffness: 1,
    limits: PHYSICS_TUNING.seesaw,
  },
  rope: {
    defaultPlanks: 9, gap: 2, height: 14, yOffset: 6, density: 0.0028,
    friction: 0.95, frictionStatic: 1.3, frictionAir: 0.015, restitution: 0.04,
    anchorRatio: 0.48, anchorStiffness: 0.95, anchorDamping: 0.2,
    linkStiffness: 0.92, linkDamping: 0.22, linkLength: 2,
  },
  bridge: { height: 30, friction: 0.4, restitution: 0.15 },
  crate: { size: 42, yOffset: 24, density: 0.0008, friction: 0.5, restitution: 0.25 },
};

export const CARGO_CONFIG = {
  seam: 1.2, frictionStaticScale: 1.35, frictionAir: 0.005, groundClearance: 36,
  defaultQueue: ['L', 'T', 'I', 'O', 'Z', 'J'], defaultTethers: 2,
  snap: { radius: 18, nudgeRadii: [4, 8, 14, 22], directions: 8, soundIntervalMs: 120 },
  tether: { maxDistance: 220, minLength: 24, restScale: 1.02, k: 0.00032, breakOverRatio: 1.15 },
};

export const RULES_CONFIG = {
  quotaFallback: 3, departureQuotaFallback: 1,
  aboard: { rangeX: 240, below: 95, above: 420 },
  heightScore: { step: 48, min: 1, max: 3 },
  cratePoints: 8, flipPoints: 20, flipAngle: 5.2, flipPopOffsetY: 60,
  flingMeterScale: 14, flingThresholdY: -40, crashDepth: 260,
  flyingFinishSeconds: 2.8, flyingFinishDepth: 120, flyingFinishBase: 25, flyingFinishMultiplier: 2,
  overturn: PHYSICS_TUNING.overturn,
};

export const TIMING_CONFIG = { fixedStep: 1 / 60, maxRenderDelta: 0.05 };
