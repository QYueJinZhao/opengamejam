import test from 'node:test';
import assert from 'node:assert/strict';

import { VEHICLES, VEHICLE_ORDER } from '../src/core/vehicles.js';
import { ARM_REACH, CORE_RADIUS, PASSENGER_ARCHETYPES } from '../src/core/passengers.js';
import {
  checkHullClearance,
  computeSuspensionAndCoM,
  dist3D,
  distXZ,
  generateHugSpots,
  resolveCoreHullCollisions,
  verifyAllNpcClearance,
} from '../src/core/hug_physics.js';

function hydrateNpcs(vehicleDef) {
  return vehicleDef.npcs.map((n) => {
    const arch = PASSENGER_ARCHETYPES[n.type] || PASSENGER_ARCHETYPES.normal;
    return {
      ...n,
      localPos: { ...n.localPos },
      coreRadius: arch.coreRadius,
      mass: arch.mass,
      detached: false,
    };
  });
}

test('all 3 compact vehicles have exact expected wheel & NPC counts and zero NPC-to-NPC hull overlap', () => {
  const expected = {
    escooter: { wheels: 2, npcs: 4 },
    moto: { wheels: 2, npcs: 6 },
    tuktuk: { wheels: 3, npcs: 9 },
  };

  for (const id of VEHICLE_ORDER) {
    const v = VEHICLES[id];
    assert.equal(v.wheelCount, expected[id].wheels, `${id} wheelCount`);
    assert.equal(v.wheels.length, expected[id].wheels, `${id} wheels array`);
    assert.equal(v.npcs.length, expected[id].npcs, `${id} NPC count`);
    assert.equal(v.npcs[0].type, 'driver', `${id} must have uniformed driver`);

    const npcs = hydrateNpcs(v);
    const check = verifyAllNpcClearance(npcs, 0.015);
    assert.equal(
      check.valid,
      true,
      `${id} NPC overlap violation: ${JSON.stringify(check.violations)}`,
    );
  }
});

test('zero-overlap hull invariant (dist >= rA + rB + 0.015) holds across ALL generated hug spots on ALL 3 vehicles', () => {
  for (const id of VEHICLE_ORDER) {
    const v = VEHICLES[id];
    const npcs = hydrateNpcs(v);
    const spots = generateHugSpots(v, npcs, CORE_RADIUS);

    assert.ok(spots.length >= 6, `${id} should have plenty of valid hug spots, got ${spots.length}`);

    const stylesFound = new Set();
    for (const spot of spots) {
      stylesFound.add(spot.style);

      // Verify against EVERY active NPC on the vehicle!
      for (const npc of npcs) {
        const required = CORE_RADIUS + npc.coreRadius + 0.015;
        const d3 = dist3D(spot.localPos, npc.localPos);
        const dy = Math.abs(spot.localPos.y - npc.localPos.y);
        const dxz = distXZ(spot.localPos, npc.localPos);
        const eff = dy < 0.58 ? Math.min(d3, dxz) : d3;

        assert.ok(
          eff >= required,
          `${id} spot ${spot.id} violates hull clearance vs ${npc.id}: dist=${eff.toFixed(4)} < ${required.toFixed(4)}`,
        );
      }

      // Soft limb wrap reach must remain <= ARM_REACH (0.78m)
      assert.ok(spot.limbWrap, `${spot.id} must have limbWrap targets`);
      assert.ok(
        spot.limbWrap.armReachUsed <= ARM_REACH + 1e-6,
        `${spot.id} armReachUsed ${spot.limbWrap.armReachUsed} exceeds ARM_REACH ${ARM_REACH}`,
      );
    }

    // All 3 visual non-overlapping hug styles + chassis cling must be available on every vehicle
    assert.ok(stylesFound.has('waist_hug'), `${id} must offer waist_hug`);
    assert.ok(stylesFound.has('shoulder_hug'), `${id} must offer shoulder_hug`);
    assert.ok(stylesFound.has('piggyback_hug'), `${id} must offer piggyback_hug`);
    assert.ok(stylesFound.has('chassis_cling'), `${id} must offer chassis_cling`);
  }
});

test('3 hug styles compute non-clipping outer limb wrap offsets and expose real partner traits', () => {
  const v = VEHICLES.moto;
  const npcs = hydrateNpcs(v);
  const spots = generateHugSpots(v, npcs, CORE_RADIUS);

  const waist = spots.find((s) => s.style === 'waist_hug');
  const shoulder = spots.find((s) => s.style === 'shoulder_hug');
  const piggy = spots.find((s) => s.style === 'piggyback_hug');

  assert.ok(waist && shoulder && piggy);

  const waistPartner = npcs.find((n) => n.id === waist.partnerId);
  assert.ok(
    waist.limbWrap.outerArmOffset >= waistPartner.coreRadius + 0.05,
    'waist_hug arms must wrap outside partner waist by >= +0.05m',
  );
  assert.ok(waist.limbWrap.legSplayAngle > 0.3, 'waist_hug rear legs should splay outward');

  assert.ok(
    shoulder.limbWrap.innerArmDrapeSide === -shoulder.side,
    'shoulder_hug inner arm drapes over partner shoulder',
  );

  assert.ok(
    piggy.limbWrap.legStraddleOffsetX > 0.22,
    'piggyback_hug legs must straddle outside partner head radius',
  );

  // Verify real partner traits exist and differentiate gameplay
  assert.equal(PASSENGER_ARCHETYPES.gymbro.trait.gripDrainMult, 0.60);
  assert.ok(PASSENGER_ARCHETYPES.curry.trait.speedBoost > 1.5);
  assert.ok(PASSENGER_ARCHETYPES.curry.trait.scoreMult >= 1.35);
  assert.ok(PASSENGER_ARCHETYPES.disco.trait.coinMagnetRadius >= 3.2);
  assert.ok(PASSENGER_ARCHETYPES.driver.trait.gripDrainMult <= 0.60);
  assert.equal(PASSENGER_ARCHETYPES.chassis.trait.requiresDuck, true);
});

test('free boarding collision resolver pushes player core hull outside every NPC hull', () => {
  const v = VEHICLES.escooter;
  const npcs = hydrateNpcs(v);
  const target = npcs[1].localPos;
  const overlappingPos = { x: target.x + 0.05, y: target.y, z: target.z - 0.05 };
  const resolved = resolveCoreHullCollisions(overlappingPos, CORE_RADIUS, npcs);
  const check = checkHullClearance(resolved, CORE_RADIUS, npcs, 0.015);
  assert.equal(check.valid, true, `resolved boarding pos must not overlap NPCs (margin=${check.minMargin})`);
});

test('stepping onto or latching onto vehicle compresses suspension and shifts CoM/roll toward hero', () => {
  const v = VEHICLES.escooter;
  const npcs = hydrateNpcs(v);

  const offBike = computeSuspensionAndCoM(v, npcs, {
    localPos: { x: -2.0, y: 0, z: -2.0 },
    attachedSpotId: null,
    onVehicleDeck: false,
  });

  const onRightSide = computeSuspensionAndCoM(v, npcs, {
    localPos: { x: 0.72, y: 0.74, z: -0.22 },
    attachedSpotId: 'hug_shoulder_R_npc_1',
    onVehicleDeck: true,
    lean: 0.5,
  });

  const onLeftSide = computeSuspensionAndCoM(v, npcs, {
    localPos: { x: -0.72, y: 0.74, z: -0.22 },
    attachedSpotId: 'hug_shoulder_L_npc_1',
    onVehicleDeck: true,
    lean: -0.5,
  });

  assert.ok(
    onRightSide.suspensionCompression > offBike.suspensionCompression + 0.015,
    'suspension must visibly compress when hero climbs onto vehicle',
  );
  assert.ok(onRightSide.com.x > offBike.com.x + 0.05, 'CoM X shifts right when hero latches right');
  assert.ok(onRightSide.targetRoll > offBike.targetRoll + 0.02, 'chassis roll tilts right toward hero CoM');
  assert.ok(onLeftSide.targetRoll < offBike.targetRoll - 0.02, 'chassis roll tilts left toward hero CoM');
});
