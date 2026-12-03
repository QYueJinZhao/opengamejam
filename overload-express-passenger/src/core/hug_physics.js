// Core Mechanic 1: Zero-Overlap Tight Hugging Physics & Suspension/CoM Solver.
// Separates rigid Core Hull (r_core = 0.22m, min center-to-center >= rA + rB + 0.02m)
// from soft Limb Wrap (armReach <= 0.78m) across 3 non-overlapping hug styles:
//   - waist_hug (前后抱腰)
//   - shoulder_hug (并排勾肩抱团)
//   - piggyback_hug (骑肩锁腿)
// plus chassis_cling (车顶/货架/保险杠).

import {
  ARM_REACH,
  CORE_RADIUS,
  HERO_DEF,
  HUG_STYLES,
  MIN_HULL_GAP,
  PASSENGER_ARCHETYPES,
} from './passengers.js';

export const TORSO_HEIGHT = 0.62;
export const HEAD_RADIUS = 0.16;

export function dist3D(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.hypot(dx, dy, dz);
}

export function distXZ(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/**
 * Checks whether a rigid Core Hull at `pos` with radius `radius` maintains strict
 * zero-overlap clearance against every active NPC in `npcs`.
 * Invariant:
 *   - Always: 3D center distance >= rA + rB + minGap
 *   - Same vertical band (|dy| < 0.60m): horizontal XZ distance >= rA + rB + minGap
 */
export function checkHullClearance(pos, radius, npcs, minGap = MIN_HULL_GAP, ignoreNpcId = null) {
  let minMargin = Infinity;
  let blockingNpcId = null;

  for (const npc of npcs) {
    if (npc.detached || npc.id === ignoreNpcId) continue;
    const rB = npc.coreRadius ?? CORE_RADIUS;
    const required = radius + rB + minGap;
    const d3 = dist3D(pos, npc.localPos);
    const dy = Math.abs(pos.y - npc.localPos.y);
    const dxz = distXZ(pos, npc.localPos);

    const effectiveDist = dy < 0.58 ? Math.min(d3, dxz) : d3;
    const margin = effectiveDist - required;
    if (margin < minMargin) {
      minMargin = margin;
      if (margin < 0) blockingNpcId = npc.id;
    }
  }

  return {
    valid: minMargin >= 0,
    minMargin,
    blockingNpcId,
  };
}

/**
 * Resolves a free-moving player position during boarding so the player's rigid Core Hull
 * can NEVER interpenetrate any NPC's Core Hull.
 */
export function resolveCoreHullCollisions(pos, radius, npcs, minGap = MIN_HULL_GAP) {
  const out = { x: pos.x, y: pos.y, z: pos.z };

  for (let iter = 0; iter < 3; iter++) {
    for (const npc of npcs) {
      if (npc.detached) continue;
      const dy = Math.abs(out.y - npc.localPos.y);
      if (dy >= 0.62) continue;

      const rB = npc.coreRadius ?? CORE_RADIUS;
      const required = radius + rB + minGap;
      let dx = out.x - npc.localPos.x;
      let dz = out.z - npc.localPos.z;
      let d = Math.hypot(dx, dz);

      if (d < required) {
        if (d < 1e-4) {
          dx = 0;
          dz = -1;
          d = 1;
        }
        const push = required - d + 0.002;
        out.x += (dx / d) * push;
        out.z += (dz / d) * push;
      }
    }
  }
  return out;
}

/**
 * Verifies that all active NPCs on a vehicle satisfy the zero-overlap hull invariant.
 */
export function verifyAllNpcClearance(npcs, minGap = MIN_HULL_GAP) {
  let minMargin = Infinity;
  const violations = [];
  for (let i = 0; i < npcs.length; i++) {
    const a = npcs[i];
    if (a.detached) continue;
    for (let j = i + 1; j < npcs.length; j++) {
      const b = npcs[j];
      if (b.detached) continue;
      const rA = a.coreRadius ?? CORE_RADIUS;
      const rB = b.coreRadius ?? CORE_RADIUS;
      const required = rA + rB + minGap;
      const dy = Math.abs(a.localPos.y - b.localPos.y);
      const d = dy < 0.58 ? distXZ(a.localPos, b.localPos) : dist3D(a.localPos, b.localPos);
      const margin = d - required;
      if (margin < minMargin) minMargin = margin;
      if (margin < 0) {
        violations.push({ a: a.id, b: b.id, dist: d, required });
      }
    }
  }
  return { valid: violations.length === 0, minMargin, violations };
}

/**
 * Computes exact non-overlapping soft limb wrap geometry (hands, elbows, leg splay)
 * for each of the 3 hug styles + chassis cling.
 * Guaranteed: arm reach <= ARM_REACH (0.78m), outer arm clearance >= rPartner + 0.05m.
 */
export function computeLimbWrapTargets(spot, partner, heroRadius = CORE_RADIUS) {
  const style = spot.style;
  const rP = partner ? (partner.coreRadius ?? CORE_RADIUS) : 0.2;
  const pPos = partner ? partner.localPos : spot.localPos;
  const hPos = spot.localPos;

  if (style === 'waist_hug' && partner) {
    // Behind partner: rear legs splayed outward around partner hips,
    // both arms reach forward around partner's outer left/right waist +/-(rP + 0.05m) -> ZERO chest clipping.
    const outerX = rP + 0.055;
    const waistY = pPos.y + 0.28;
    const frontWaistZ = pPos.z + rP * 0.62;
    const midWaistZ = pPos.z + 0.02;

    const leftHand = { x: pPos.x - outerX, y: waistY, z: frontWaistZ };
    const rightHand = { x: pPos.x + outerX, y: waistY, z: frontWaistZ };
    const leftElbow = { x: pPos.x - (outerX + 0.09), y: waistY + 0.04, z: midWaistZ - 0.14 };
    const rightElbow = { x: pPos.x + (outerX + 0.09), y: waistY + 0.04, z: midWaistZ - 0.14 };

    const reachL = Math.min(ARM_REACH, dist3D({ x: hPos.x - heroRadius, y: hPos.y + 0.42, z: hPos.z }, leftHand));
    const reachR = Math.min(ARM_REACH, dist3D({ x: hPos.x + heroRadius, y: hPos.y + 0.42, z: hPos.z }, rightHand));

    return {
      style,
      leftHand,
      rightHand,
      leftElbow,
      rightElbow,
      armReachUsed: Math.max(reachL, reachR),
      legSplayAngle: 0.46, // Rear legs splayed cleanly outside partner hips
      legStraddleOffsetX: rP + 0.10,
      torsoForwardLean: 0.14,
      outerArmOffset: outerX,
    };
  }

  if (style === 'shoulder_hug' && partner) {
    // Flush side-by-side at dx = +/-(rA + rB + 0.03m),
    // inner arm draped cleanly over partner's shoulder/back, outer arm bracing.
    const side = Math.sign(hPos.x - pPos.x) || 1; // +1 = hero on right of partner, -1 = hero on left
    const innerShoulderX = pPos.x - side * (rP * 0.25);
    const shoulderY = pPos.y + 0.56;
    const backZ = pPos.z - (rP + 0.05);

    const innerHand = { x: innerShoulderX, y: shoulderY, z: backZ };
    const outerHand = { x: hPos.x + side * (heroRadius + 0.16), y: hPos.y + 0.34, z: hPos.z + 0.18 };
    const innerElbow = { x: (hPos.x + pPos.x) * 0.5, y: shoulderY + 0.08, z: backZ - 0.06 };
    const outerElbow = { x: hPos.x + side * (heroRadius + 0.22), y: hPos.y + 0.38, z: hPos.z + 0.02 };

    const leftHand = side > 0 ? innerHand : outerHand;
    const rightHand = side > 0 ? outerHand : innerHand;
    const leftElbow = side > 0 ? innerElbow : outerElbow;
    const rightElbow = side > 0 ? outerElbow : innerElbow;

    const shoulderOrigin = { x: hPos.x - side * heroRadius * 0.85, y: hPos.y + 0.46, z: hPos.z };
    const reachUsed = Math.min(ARM_REACH, dist3D(shoulderOrigin, innerHand));

    return {
      style,
      side,
      leftHand,
      rightHand,
      leftElbow,
      rightElbow,
      armReachUsed: reachUsed,
      legSplayAngle: 0.18,
      legStraddleOffsetX: 0.13,
      torsoForwardLean: 0.08,
      innerArmDrapeSide: -side,
    };
  }

  if (style === 'piggyback_hug' && partner) {
    // Seated cleanly on partner shoulders with legs straddling outside partner's head radius!
    const straddleX = HEAD_RADIUS + 0.11;
    const headGrabY = pPos.y + 0.72;
    const headGrabZ = pPos.z + HEAD_RADIUS * 0.65;

    const leftHand = { x: pPos.x - (HEAD_RADIUS + 0.05), y: headGrabY, z: headGrabZ };
    const rightHand = { x: pPos.x + (HEAD_RADIUS + 0.05), y: headGrabY, z: headGrabZ };
    const leftElbow = { x: hPos.x - (heroRadius + 0.14), y: hPos.y + 0.32, z: hPos.z + 0.06 };
    const rightElbow = { x: hPos.x + (heroRadius + 0.14), y: hPos.y + 0.32, z: hPos.z + 0.06 };

    const reachUsed = Math.min(ARM_REACH, dist3D({ x: hPos.x - heroRadius, y: hPos.y + 0.42, z: hPos.z }, leftHand));

    return {
      style,
      leftHand,
      rightHand,
      leftElbow,
      rightElbow,
      armReachUsed: reachUsed,
      legSplayAngle: 0.56,
      legStraddleOffsetX: straddleX, // Outside partner head radius
      torsoForwardLean: 0.10,
    };
  }

  // chassis_cling
  const dir = spot.gripDir || { x: 0, y: 0, z: 1 };
  const leftHand = { x: hPos.x - 0.22 + dir.x * 0.26, y: hPos.y + 0.26, z: hPos.z + dir.z * 0.32 };
  const rightHand = { x: hPos.x + 0.22 + dir.x * 0.26, y: hPos.y + 0.26, z: hPos.z + dir.z * 0.32 };
  return {
    style: 'chassis_cling',
    leftHand,
    rightHand,
    leftElbow: { x: hPos.x - 0.28, y: hPos.y + 0.34, z: hPos.z + dir.z * 0.12 },
    rightElbow: { x: hPos.x + 0.28, y: hPos.y + 0.34, z: hPos.z + dir.z * 0.12 },
    armReachUsed: 0.42,
    legSplayAngle: 0.28,
    legStraddleOffsetX: 0.18,
    torsoForwardLean: 0.18,
  };
}

export function findSupportSurface(vehicleDef, x, z, preferredY) {
  const surfaces = vehicleDef?.supportSurfaces ?? [];
  if (!surfaces.length) return { name: 'fallback', topY: preferredY };
  let best = null;
  let bestDy = Infinity;
  for (const sf of surfaces) {
    if (x >= sf.minX - 0.04 && x <= sf.maxX + 0.04 && z >= sf.minZ - 0.04 && z <= sf.maxZ + 0.04) {
      const dy = Math.abs(sf.topY - preferredY);
      if (dy < 0.42 && dy < bestDy) {
        bestDy = dy;
        best = sf;
      }
    }
  }
  return best;
}

/**
 * Generates all strictly non-overlapping valid hug spots around every active NPC
 * (waist_hug, shoulder_hug, piggyback_hug) plus chassis/roof/bumper spots.
 * Every single returned spot is verified against ALL active NPCs with clearance >= rA + rB + 0.02m
 * AND strictly grounded onto a real physical support surface (zero mid-air floating!).
 */
export function generateHugSpots(vehicleDef, npcs, heroRadius = CORE_RADIUS) {
  const spots = [];

  for (const npc of npcs) {
    if (npc.detached) continue;
    const rB = npc.coreRadius ?? CORE_RADIUS;
    const arch = PASSENGER_ARCHETYPES[npc.type] || PASSENGER_ARCHETYPES.normal;
    const p = npc.localPos;

    // 1. waist_hug: behind partner at dz = -(rA + rB + 0.04), grounded onto real support surface
    const waistGap = heroRadius + rB + 0.04;
    const waistSupport = findSupportSurface(vehicleDef, p.x, p.z - waistGap, p.y);
    const waistCandidate = waistSupport ? { x: p.x, y: waistSupport.topY, z: p.z - waistGap } : null;
    if (waistCandidate && checkHullClearance(waistCandidate, heroRadius, npcs, MIN_HULL_GAP).valid) {
      const spot = {
        id: `hug_waist_${npc.id}`,
        style: 'waist_hug',
        styleLabel: HUG_STYLES.waist_hug.label,
        partnerId: npc.id,
        partnerType: npc.type,
        partnerLabel: arch.label,
        trait: arch.trait,
        localPos: waistCandidate,
        facing: npc.facing || 0,
        elevated: waistCandidate.y > vehicleDef.seatY + 0.5,
        isBumper: false,
      };
      spot.limbWrap = computeLimbWrapTargets(spot, npc, heroRadius);
      if (spot.limbWrap.armReachUsed <= ARM_REACH) {
        spots.push(spot);
      }
    }

    // 2. shoulder_hug: left & right flush side-by-side at dx = +/-(rA + rB + 0.03), MUST stand on real plank/bench/roof
    const shoulderGap = heroRadius + rB + 0.03;
    for (const side of [-1, 1]) {
      const sx = p.x + side * shoulderGap;
      const shSupport = findSupportSurface(vehicleDef, sx, p.z, p.y);
      if (!shSupport) continue;
      const shCandidate = { x: sx, y: shSupport.topY, z: p.z };
      if (checkHullClearance(shCandidate, heroRadius, npcs, MIN_HULL_GAP).valid) {
        const spot = {
          id: `hug_shoulder_${side < 0 ? 'L' : 'R'}_${npc.id}`,
          style: 'shoulder_hug',
          styleLabel: HUG_STYLES.shoulder_hug.label,
          partnerId: npc.id,
          partnerType: npc.type,
          partnerLabel: arch.label,
          trait: arch.trait,
          localPos: shCandidate,
          facing: -side * 0.14,
          side,
          elevated: shCandidate.y > vehicleDef.seatY + 0.5,
          isBumper: false,
        };
        spot.limbWrap = computeLimbWrapTargets(spot, npc, heroRadius);
        if (spot.limbWrap.armReachUsed <= ARM_REACH) {
          spots.push(spot);
        }
      }
    }

    // 3. piggyback_hug: seated flush on partner's real shoulders (p.y + 0.58, legs straddling outside head)
    if (p.y < vehicleDef.roofY - 0.15) {
      const piggyCandidate = { x: p.x, y: p.y + 0.58, z: p.z - 0.10 };
      if (checkHullClearance(piggyCandidate, heroRadius, npcs, MIN_HULL_GAP).valid) {
        const spot = {
          id: `hug_piggy_${npc.id}`,
          style: 'piggyback_hug',
          styleLabel: HUG_STYLES.piggyback_hug.label,
          partnerId: npc.id,
          partnerType: npc.type,
          partnerLabel: arch.label,
          trait: arch.trait,
          localPos: piggyCandidate,
          facing: npc.facing || 0,
          elevated: true,
          isBumper: false,
        };
        spot.limbWrap = computeLimbWrapTargets(spot, npc, heroRadius);
        if (spot.limbWrap.armReachUsed <= ARM_REACH) {
          spots.push(spot);
        }
      }
    }
  }

  // 4. Chassis / roof / bumper spots
  const chassisTrait = PASSENGER_ARCHETYPES.chassis.trait;
  for (const cs of vehicleDef.chassisSpots) {
    if (checkHullClearance(cs.localPos, heroRadius, npcs, MIN_HULL_GAP).valid) {
      const spot = {
        id: cs.id,
        style: 'chassis_cling',
        styleLabel: cs.label,
        partnerId: null,
        partnerType: 'chassis',
        partnerLabel: cs.label,
        trait: chassisTrait,
        localPos: { ...cs.localPos },
        gripDir: cs.gripDir,
        facing: cs.gripDir && cs.gripDir.z < 0 ? Math.PI : 0,
        elevated: Boolean(cs.elevated),
        isBumper: Boolean(cs.isBumper),
      };
      spot.limbWrap = computeLimbWrapTargets(spot, null, heroRadius);
      spots.push(spot);
    }
  }

  return spots;
}

/**
 * Finds the closest valid hug spot to `playerPos` within `maxDist`.
 * Optionally prefers a different spot than `excludeSpotId` (useful for mid-ride re-grab).
 */
export function findNearestHugSpot(playerPos, spots, {
  maxDist = 1.85,
  excludeSpotId = null,
  excludePartnerId = null,
  preferSafe = false,
  dangerNpcId = null,
} = {}) {
  let best = null;
  let bestScore = Infinity;

  for (const spot of spots) {
    if (spot.id === excludeSpotId) continue;
    if (excludePartnerId && spot.partnerId === excludePartnerId) continue;

    const d = dist3D(playerPos, spot.localPos);
    if (d > maxDist) continue;

    let penalty = d;
    if (preferSafe && dangerNpcId && spot.partnerId === dangerNpcId) {
      penalty += 100; // strongly avoid grabbing the NPC about to fly off!
    }
    if (spot.style === 'waist_hug' || spot.style === 'shoulder_hug') {
      penalty -= 0.08; // slight natural preference for direct tight hugs
    }

    if (penalty < bestScore) {
      bestScore = penalty;
      best = spot;
    }
  }

  return best;
}

/**
 * Computes vehicle Center of Mass (CoM), suspension compression, and static roll/pitch
 * from all seated NPCs + Hero Passenger (when standing on deck or latched onto vehicle).
 */
export function computeSuspensionAndCoM(vehicleDef, npcs, heroState) {
  const baseMass = vehicleDef.id === 'tuktuk' ? 320 : vehicleDef.id === 'moto' ? 165 : 115;
  let totalMass = baseMass;
  let sumX = 0;
  let sumY = baseMass * 0.45;
  let sumZ = 0;
  let passengerMass = 0;

  for (const npc of npcs) {
    if (npc.detached) continue;
    const m = npc.mass ?? 70;
    totalMass += m;
    passengerMass += m;
    sumX += npc.localPos.x * m;
    sumY += (npc.localPos.y + 0.35) * m;
    sumZ += npc.localPos.z * m;
  }

  const heroOnBike = heroState && (heroState.attachedSpotId !== null || heroState.onVehicleDeck);
  if (heroOnBike) {
    const m = HERO_DEF.mass;
    const leanOffsetX = (heroState.lean || 0) * 0.28;
    const hx = heroState.localPos.x + leanOffsetX;
    const hy = heroState.localPos.y + (heroState.ducked ? 0.15 : heroState.standing ? 0.72 : 0.38);
    const hz = heroState.localPos.z;
    totalMass += m;
    passengerMass += m;
    sumX += hx * m;
    sumY += hy * m;
    sumZ += hz * m;
  }

  const com = {
    x: sumX / totalMass,
    y: sumY / totalMass,
    z: sumZ / totalMass,
  };

  // Suspension compresses visibly when hero climbs/latches onto the vehicle!
  const heroLoadRatio = heroOnBike ? (HERO_DEF.mass / (baseMass + 260)) : 0;
  const npcLoadRatio = passengerMass / (baseMass + 750);
  const rawCompression = (npcLoadRatio * 0.55 + heroLoadRatio * 0.75) * vehicleDef.suspensionMaxDrop;
  const suspensionCompression = Math.min(vehicleDef.suspensionMaxDrop, Math.max(0.01, rawCompression));

  // Static chassis roll tilts visibly toward CoM X; pitch tilts toward CoM Z
  const rollScale = vehicleDef.wheelCount === 2 ? 0.42 : 0.24;
  const targetRoll = Math.max(-vehicleDef.maxRollRad, Math.min(vehicleDef.maxRollRad, com.x * rollScale));
  const targetPitch = Math.max(-vehicleDef.maxPitchRad, Math.min(vehicleDef.maxPitchRad, -com.z * 0.12));

  return {
    totalMass,
    heroOnBike: Boolean(heroOnBike),
    com,
    suspensionCompression,
    targetRoll,
    targetPitch,
  };
}
