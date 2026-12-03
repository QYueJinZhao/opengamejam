// Stylized procedural 3D characters:
// - Uniformed NPC Driver (peaked navy cap + cyan goggles + orange/neon-lime reflective X-vest + red scarf)
// - Quirky NPC Passengers (gymbro / curry / disco / tycoon / normal) — 1 draw call each!
// - Articulated Hero Passenger (coral-orange jersey + golden headband + cyan backpack) — 6 draw calls,
//   with non-overlapping limb wrap for waist_hug, shoulder_hug, piggyback_hug, and FPV arm visibility.

import * as THREE from 'three';
import { HERO_DEF, PASSENGER_ARCHETYPES } from '../core/passengers.js';
import { mergeColoredParts } from './geom_utils.js';

export function createCharacterMaterial() {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.06,
  });
}

/**
 * Builds a single-mesh (1 draw call) stylized NPC passenger or uniformed driver.
 * Origin is at the seat/hip base (localPos.y); torso rises up to ~0.95m above origin.
 */
export function createNpcMesh(type, sharedMat = null) {
  const arch = PASSENGER_ARCHETYPES[type] || PASSENGER_ARCHETYPES.normal;
  const parts = [];
  const isGym = type === 'gymbro';
  const torsoR = isGym ? 0.22 : type === 'tycoon' ? 0.21 : 0.185;
  const shoulderW = isGym ? 0.25 : 0.205;

  // Seated legs (splayed slightly to sit cleanly on scooter/moto/tuktuk)
  parts.push(
    { geom: new THREE.CylinderGeometry(0.068, 0.06, 0.38, 7), color: arch.pantsColor, pos: [-0.12, -0.06, 0.14], rot: [1.18, 0, 0.14] },
    { geom: new THREE.CylinderGeometry(0.068, 0.06, 0.38, 7), color: arch.pantsColor, pos: [0.12, -0.06, 0.14], rot: [1.18, 0, -0.14] },
    // Lower calves
    { geom: new THREE.CylinderGeometry(0.056, 0.05, 0.36, 7), color: arch.pantsColor, pos: [-0.15, -0.26, 0.29], rot: [0.12, 0, 0.08] },
    { geom: new THREE.CylinderGeometry(0.056, 0.05, 0.36, 7), color: arch.pantsColor, pos: [0.15, -0.26, 0.29], rot: [0.12, 0, -0.08] },
    // Shoes
    { geom: new THREE.BoxGeometry(0.10, 0.07, 0.17), color: 0x222228, pos: [-0.16, -0.44, 0.34] },
    { geom: new THREE.BoxGeometry(0.10, 0.07, 0.17), color: 0x222228, pos: [0.16, -0.44, 0.34] },
  );

  // Pelvis + Torso (kept strictly inside rigid core hull r <= 0.22/0.25!)
  parts.push(
    { geom: new THREE.CylinderGeometry(torsoR * 0.92, torsoR * 0.85, 0.14, 10), color: arch.pantsColor, pos: [0, 0.05, 0] },
    { geom: new THREE.CylinderGeometry(torsoR, torsoR * 0.88, 0.48, 10), color: arch.shirtColor, pos: [0, 0.34, 0] },
  );

  // Head + Neck
  const headY = 0.74;
  parts.push(
    { geom: new THREE.CylinderGeometry(0.06, 0.065, 0.10, 8), color: arch.skinColor, pos: [0, 0.59, 0] },
    { geom: new THREE.SphereGeometry(0.155, 10, 8), color: arch.skinColor, pos: [0, headY, 0] },
    // Eyes (facing +Z)
    { geom: new THREE.BoxGeometry(0.032, 0.032, 0.025), color: 0x161820, pos: [-0.055, headY + 0.02, 0.142] },
    { geom: new THREE.BoxGeometry(0.032, 0.032, 0.025), color: 0x161820, pos: [0.055, headY + 0.02, 0.142] },
  );

  // Arms
  if (type === 'driver') {
    // Reaching forward to hold handlebars
    parts.push(
      { geom: new THREE.CylinderGeometry(0.055, 0.048, 0.44, 7), color: arch.shirtColor, pos: [-shoulderW, 0.44, 0.18], rot: [1.22, 0, -0.14] },
      { geom: new THREE.CylinderGeometry(0.055, 0.048, 0.44, 7), color: arch.shirtColor, pos: [shoulderW, 0.44, 0.18], rot: [1.22, 0, 0.14] },
      { geom: new THREE.SphereGeometry(0.052, 7, 6), color: arch.skinColor, pos: [-0.21, 0.36, 0.39] },
      { geom: new THREE.SphereGeometry(0.052, 7, 6), color: arch.skinColor, pos: [0.21, 0.36, 0.39] },
    );
  } else {
    // Natural forward-clinging passenger arms holding the rider/rail ahead
    const armCol = isGym ? arch.skinColor : arch.shirtColor;
    const armR = isGym ? 0.068 : 0.052;
    parts.push(
      { geom: new THREE.CylinderGeometry(armR, armR * 0.88, 0.36, 7), color: armCol, pos: [-shoulderW - 0.01, 0.34, 0.14], rot: [1.18, 0, 0.16] },
      { geom: new THREE.CylinderGeometry(armR, armR * 0.88, 0.36, 7), color: armCol, pos: [shoulderW + 0.01, 0.34, 0.14], rot: [1.18, 0, -0.16] },
      { geom: new THREE.SphereGeometry(0.048, 7, 6), color: arch.skinColor, pos: [-shoulderW + 0.02, 0.28, 0.30] },
      { geom: new THREE.SphereGeometry(0.048, 7, 6), color: arch.skinColor, pos: [shoulderW - 0.02, 0.28, 0.30] },
    );
  }

  // Distinct Role-Specific Uniforms & Quirky Props!
  if (type === 'driver') {
    // 1. Orange Reflective Vest shell
    parts.push(
      { geom: new THREE.CylinderGeometry(torsoR + 0.016, torsoR * 0.90 + 0.016, 0.40, 10), color: arch.vestColor, pos: [0, 0.34, 0] },
      // Neon-lime Reflective X-stripes on BACK (-Z) so passenger sees them clearly in POV!
      { geom: new THREE.BoxGeometry(0.30, 0.045, 0.025), color: arch.vestStripeColor, pos: [0, 0.36, -(torsoR + 0.015)], rot: [0, 0, 0.68] },
      { geom: new THREE.BoxGeometry(0.30, 0.045, 0.025), color: arch.vestStripeColor, pos: [0, 0.36, -(torsoR + 0.015)], rot: [0, 0, -0.68] },
      // Neon-lime Reflective X-stripes on FRONT (+Z)
      { geom: new THREE.BoxGeometry(0.28, 0.042, 0.025), color: arch.vestStripeColor, pos: [0, 0.36, torsoR + 0.015], rot: [0, 0, 0.68] },
      { geom: new THREE.BoxGeometry(0.28, 0.042, 0.025), color: arch.vestStripeColor, pos: [0, 0.36, torsoR + 0.015], rot: [0, 0, -0.68] },
      // Waist reflective band
      { geom: new THREE.CylinderGeometry(torsoR + 0.02, torsoR + 0.02, 0.045, 10), color: arch.vestStripeColor, pos: [0, 0.19, 0] },
      // Red scarf around neck + fluttering rear tail
      { geom: new THREE.TorusGeometry(0.11, 0.036, 6, 12), color: arch.scarfColor, pos: [0, 0.58, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.085, 0.03, 0.26), color: arch.scarfColor, pos: [0.06, 0.54, -0.22], rot: [-0.25, 0.2, 0] },
      // Peaked navy chauffeur cap + visor brim + gold crest
      { geom: new THREE.CylinderGeometry(0.185, 0.155, 0.11, 10), color: arch.capColor, pos: [0, headY + 0.125, -0.01] },
      { geom: new THREE.BoxGeometry(0.24, 0.028, 0.15), color: 0x0b1224, pos: [0, headY + 0.08, 0.13], rot: [0.16, 0, 0] },
      { geom: new THREE.BoxGeometry(0.06, 0.045, 0.025), color: 0xffd23f, pos: [0, headY + 0.135, 0.16] },
      // Bright Cyan Goggles (visible front & side strap)
      { geom: new THREE.BoxGeometry(0.25, 0.068, 0.08), color: arch.gogglesColor, pos: [0, headY + 0.03, 0.13] },
      { geom: new THREE.TorusGeometry(0.158, 0.018, 6, 12), color: 0x101828, pos: [0, headY + 0.03, 0], rot: [Math.PI / 2, 0, 0] },
    );
  } else if (type === 'gymbro') {
    // Muscular chest highlight + yellow stripe + mohawk + sweatband
    parts.push(
      { geom: new THREE.BoxGeometry(0.28, 0.055, 0.025), color: arch.accentColor, pos: [0, 0.42, -(torsoR + 0.01)] },
      { geom: new THREE.TorusGeometry(0.155, 0.024, 6, 12), color: arch.accentColor, pos: [0, headY + 0.06, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.075, 0.12, 0.22), color: 0x1a1820, pos: [0, headY + 0.16, -0.01] },
    );
  } else if (type === 'curry') {
    // Iconic vibrant red turban + golden center gem + bold mustache
    parts.push(
      { geom: new THREE.SphereGeometry(0.195, 10, 8), color: arch.turbanColor, pos: [0, headY + 0.11, -0.01], scale: [1.06, 0.72, 1.06] },
      { geom: new THREE.TorusGeometry(0.16, 0.045, 6, 12), color: arch.turbanColor, pos: [0, headY + 0.08, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.OctahedronGeometry(0.048, 0), color: arch.accentColor, pos: [0, headY + 0.14, 0.16] },
      { geom: new THREE.BoxGeometry(0.13, 0.03, 0.04), color: 0x1e1410, pos: [0, headY - 0.045, 0.15] },
      // Spice belt sash
      { geom: new THREE.CylinderGeometry(torsoR + 0.014, torsoR + 0.014, 0.07, 10), color: arch.turbanColor, pos: [0, 0.16, 0] },
    );
  } else if (type === 'disco') {
    // Big round retro afro + shiny cyan lapel collar + shades
    parts.push(
      { geom: new THREE.SphereGeometry(0.22, 10, 8), color: arch.hairColor, pos: [0, headY + 0.13, -0.02] },
      { geom: new THREE.BoxGeometry(0.24, 0.06, 0.05), color: 0x121520, pos: [0, headY + 0.02, 0.14] },
      { geom: new THREE.CylinderGeometry(torsoR + 0.02, torsoR + 0.01, 0.07, 10), color: arch.accentColor, pos: [0, 0.54, 0] },
    );
  } else if (type === 'tycoon') {
    // Chunky golden chain + sunglasses + slick hair + gold briefcase
    parts.push(
      { geom: new THREE.TorusGeometry(0.14, 0.026, 6, 12), color: arch.accentColor, pos: [0, 0.52, 0.04], rot: [1.2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.23, 0.055, 0.05), color: 0x111116, pos: [0, headY + 0.02, 0.14] },
      { geom: new THREE.SphereGeometry(0.158, 9, 6), color: 0x262228, pos: [0, headY + 0.05, -0.02], scale: [1, 0.72, 1] },
      { geom: new THREE.BoxGeometry(0.08, 0.22, 0.28), color: arch.accentColor, pos: [0.27, 0.18, 0.08] },
    );
  } else {
    // Normal commuter: neat hair + cheerful yellow messenger bag
    parts.push(
      { geom: new THREE.SphereGeometry(0.16, 9, 7), color: 0x231d1b, pos: [0, headY + 0.055, -0.02], scale: [1, 0.74, 1] },
      { geom: new THREE.BoxGeometry(0.22, 0.24, 0.10), color: arch.accentColor, pos: [0, 0.34, -(torsoR + 0.05)] },
    );
  }

  const geom = mergeColoredParts(parts);
  // Each NPC gets its own lightweight clone material ONLY when flashing red (or reuse sharedMat and swap on danger)
  const mat = sharedMat ? sharedMat.clone() : createCharacterMaterial();
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * Builds the Hero Passenger articulated rig (6 draw calls total):
 *   - Torso + Coral-Orange Jersey + Cyan Backpack + Shorts (hidden in FPV)
 *   - Head + Golden Headband + Fluttering Tails (hidden in FPV)
 *   - Left Arm + Right Arm (visible in BOTH TPV and FPV, wrap cleanly around partner waist/shoulder!)
 *   - Left Leg + Right Leg (splayed cleanly outside partner hips / head)
 */
export function createHeroRig(sharedMat = null) {
  const mat = sharedMat || createCharacterMaterial();
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // 1. Torso + Coral-Orange Jersey + Bright Cyan Backpack
  const torsoGeom = mergeColoredParts([
    // Shorts/pelvis
    { geom: new THREE.CylinderGeometry(0.175, 0.165, 0.15, 10), color: HERO_DEF.shortsColor, pos: [0, 0.06, 0] },
    // Coral-orange jersey
    { geom: new THREE.CylinderGeometry(0.188, 0.17, 0.46, 10), color: HERO_DEF.jerseyColor, pos: [0, 0.35, 0] },
    // White athletic racing stripe on chest & back
    { geom: new THREE.BoxGeometry(0.24, 0.06, 0.39), color: 0xfff8e7, pos: [0, 0.39, 0] },
    // Bright Cyan Backpack (distinctive hero silhouette from 3rd-person Passenger POV!)
    { geom: new THREE.BoxGeometry(0.26, 0.34, 0.15), color: HERO_DEF.backpackColor, pos: [0, 0.36, -0.23] },
    // Backpack top flap & golden zip pocket
    { geom: new THREE.BoxGeometry(0.24, 0.10, 0.165), color: 0x16a8be, pos: [0, 0.49, -0.23] },
    { geom: new THREE.BoxGeometry(0.18, 0.10, 0.04), color: HERO_DEF.headbandColor, pos: [0, 0.28, -0.31] },
    // Backpack straps
    { geom: new THREE.BoxGeometry(0.042, 0.32, 0.39), color: 0x1598ad, pos: [-0.12, 0.40, -0.02] },
    { geom: new THREE.BoxGeometry(0.042, 0.32, 0.39), color: 0x1598ad, pos: [0.12, 0.40, -0.02] },
  ]);
  const torsoMesh = new THREE.Mesh(torsoGeom, mat);
  bodyPivot.add(torsoMesh);

  // 2. Head + Golden Headband + Twin Fluttering Tails
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, 0);
  const headGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.058, 0.062, 0.10, 8), color: HERO_DEF.skinColor, pos: [0, -0.13, 0] },
    { geom: new THREE.SphereGeometry(0.155, 10, 8), color: HERO_DEF.skinColor, pos: [0, 0, 0] },
    // Spiky dark hair
    { geom: new THREE.SphereGeometry(0.162, 10, 7), color: 0x1f1c26, pos: [0, 0.06, -0.02], scale: [1.02, 0.75, 1.04] },
    // Golden Headband
    { geom: new THREE.TorusGeometry(0.158, 0.028, 7, 14), color: HERO_DEF.headbandColor, pos: [0, 0.045, 0], rot: [Math.PI / 2, 0, 0] },
    // Fluttering golden headband knot & twin tails behind head
    { geom: new THREE.BoxGeometry(0.045, 0.032, 0.22), color: HERO_DEF.headbandColor, pos: [-0.04, 0.02, -0.24], rot: [-0.18, -0.28, 0] },
    { geom: new THREE.BoxGeometry(0.045, 0.032, 0.19), color: HERO_DEF.headbandColor, pos: [0.04, 0.00, -0.22], rot: [-0.28, 0.24, 0] },
    // Determined eyes
    { geom: new THREE.BoxGeometry(0.034, 0.034, 0.024), color: 0x141720, pos: [-0.055, 0.005, 0.145] },
    { geom: new THREE.BoxGeometry(0.034, 0.034, 0.024), color: 0x141720, pos: [0.055, 0.005, 0.145] },
  ]);
  const headMesh = new THREE.Mesh(headGeom, mat);
  headGroup.add(headMesh);
  bodyPivot.add(headGroup);

  // 3 & 4. Articulated Left & Right Arms (origin at shoulder, extends along +Z so lookAt aims cleanly!)
  const makeArmMesh = () => {
    const g = mergeColoredParts([
      { geom: new THREE.CylinderGeometry(0.056, 0.048, 0.24, 7), color: HERO_DEF.jerseyColor, pos: [0, 0, 0.12], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.046, 0.040, 0.28, 7), color: HERO_DEF.skinColor, pos: [0, 0, 0.36], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.054, 7, 6), color: HERO_DEF.skinColor, pos: [0, 0, 0.51] },
    ]);
    return new THREE.Mesh(g, mat);
  };
  const leftArm = makeArmMesh();
  const rightArm = makeArmMesh();
  leftArm.position.set(-0.21, 0.48, 0.0);
  rightArm.position.set(0.21, 0.48, 0.0);
  bodyPivot.add(leftArm, rightArm);

  // 5 & 6. Articulated Left & Right Legs (origin at hip, extends downward along -Y)
  const makeLegMesh = () => {
    const g = mergeColoredParts([
      { geom: new THREE.CylinderGeometry(0.066, 0.058, 0.24, 7), color: HERO_DEF.shortsColor, pos: [0, -0.12, 0] },
      { geom: new THREE.CylinderGeometry(0.052, 0.046, 0.28, 7), color: HERO_DEF.skinColor, pos: [0, -0.35, 0] },
      { geom: new THREE.BoxGeometry(0.095, 0.07, 0.17), color: HERO_DEF.shoeColor, pos: [0, -0.50, 0.035] },
      { geom: new THREE.BoxGeometry(0.098, 0.028, 0.175), color: HERO_DEF.jerseyColor, pos: [0, -0.53, 0.035] },
    ]);
    return new THREE.Mesh(g, mat);
  };
  const leftLeg = makeLegMesh();
  const rightLeg = makeLegMesh();
  leftLeg.position.set(-0.11, 0.02, 0);
  rightLeg.position.set(0.11, 0.02, 0);
  bodyPivot.add(leftLeg, rightLeg);

  const tmpTarget = new THREE.Vector3();

  function setFirstPersonMode(isFpv) {
    torsoMesh.visible = !isFpv;
    headMesh.visible = !isFpv;
    leftLeg.visible = !isFpv;
    rightLeg.visible = !isFpv;
    // Keep arms visible in FPV so you see your hands grabbing your partner / chassis!
    leftArm.visible = true;
    rightArm.visible = true;
  }

  /**
   * Updates hero pose & non-overlapping soft limb wrap geometry each frame.
   */
  function updatePose(sim, animTime, isFpv = false) {
    setFirstPersonMode(isFpv);
    const hero = sim.hero;
    const spot = hero.attachedSpot;

    // Reset base pivot
    bodyPivot.position.set(0, 0, 0);
    bodyPivot.rotation.set(0, 0, 0);
    headGroup.rotation.set(0, 0, 0);

    // 1. Free walking / jumping during boarding (unlatched)
    if (!spot) {
      bodyPivot.position.y = 0.54; // feet touch y=0!
      const speed = Math.hypot(hero.vel.x, hero.vel.z);
      const moving = sim.phase === 'boarding' && (Math.abs(hero.vel.x) > 0.01 || Math.abs(hero.vel.z) > 0.01);
      const stride = !hero.grounded ? 0.55 : Math.sin(animTime * 11) * (moving ? 0.55 : 0.06);

      leftLeg.position.set(-0.11, 0.02, 0);
      rightLeg.position.set(0.11, 0.02, 0);
      leftLeg.rotation.set(stride, 0, 0);
      rightLeg.rotation.set(-stride, 0, 0);

      leftArm.position.set(-0.22, 0.48, 0);
      rightArm.position.set(0.22, 0.48, 0);
      leftArm.scale.set(1, 1, 0.92);
      rightArm.scale.set(1, 1, 0.92);
      leftArm.rotation.set(1.25 - stride * 0.6, 0, 0.15);
      rightArm.rotation.set(1.25 + stride * 0.6, 0, -0.15);
      return;
    }

    // 2. Latched onto a valid non-overlapping hug spot!
    const style = spot.style;
    const lean = hero.lean || 0;
    const ducked = hero.ducked;
    const standing = hero.standing;

    // Body height & pitch for Duck (S) vs Stand/Surf (W / 4) vs Hug/Sit
    if (ducked) {
      bodyPivot.position.y = -0.22;
      bodyPivot.rotation.x = 0.72; // tucked low to clear height bars!
      bodyPivot.rotation.z = -lean * 0.25;
    } else if (standing) {
      // Indian-moto surf pose! Standing tall with arms wide out for 2.5x viral heat!
      bodyPivot.position.y = 0.54;
      bodyPivot.rotation.x = -0.04;
      bodyPivot.rotation.z = -lean * 0.34;
      leftLeg.position.set(-0.14, 0.02, 0);
      rightLeg.position.set(0.14, 0.02, 0);
      leftLeg.rotation.set(0.08, 0, -0.14);
      rightLeg.rotation.set(-0.08, 0, 0.14);

      const wave = Math.sin(animTime * 8) * 0.16;
      leftArm.position.set(-0.21, 0.48, 0);
      rightArm.position.set(0.21, 0.48, 0);
      leftArm.scale.set(1, 1, 1.0);
      rightArm.scale.set(1, 1, 1.0);
      leftArm.rotation.set(-0.2 + wave, -1.35, 0);
      rightArm.rotation.set(-0.2 - wave, 1.35, 0);
      return;
    } else {
      bodyPivot.position.y = 0.0;
      bodyPivot.rotation.x = style === 'waist_hug' ? 0.14 : 0.08;
      bodyPivot.rotation.z = -lean * 0.38;
    }

    // Exact non-overlapping soft limb wrap per hug style!
    const lw = spot.limbWrap;
    if (style === 'waist_hug') {
      // Rear legs splayed cleanly outward around partner hips
      const splay = lw ? lw.legSplayAngle : 0.46;
      leftLeg.position.set(-0.16, 0.02, 0.04);
      rightLeg.position.set(0.16, 0.02, 0.04);
      leftLeg.rotation.set(-0.95, 0.25, -splay);
      rightLeg.rotation.set(-0.95, -0.25, splay);

      // Both arms bow outward past +/-(rPartner + 0.055m) and wrap around partner waist with ZERO chest clipping!
      const outerX = lw ? lw.outerArmOffset + 0.02 : 0.29;
      leftArm.position.set(-0.22, 0.44, 0.0);
      rightArm.position.set(0.22, 0.44, 0.0);
      leftArm.scale.set(1, 1, 1.12);
      rightArm.scale.set(1, 1, 1.12);
      // Aim each arm outward past partner's outer waist flank (local space -> zero frame-lag)
      const dxL = -(outerX - 0.22);
      const dyArm = -0.14;
      const dzArm = 0.48;
      const pitchArm = -Math.atan2(dyArm, Math.hypot(dxL, dzArm));
      const yawL = Math.atan2(dxL, dzArm);
      leftArm.rotation.set(pitchArm, yawL, 0);
      rightArm.rotation.set(pitchArm, -yawL, 0);
    } else if (style === 'shoulder_hug') {
      // Flush side-by-side: inner arm draped over partner's shoulder/back, outer arm bracing
      const side = spot.side || 1; // +1 = hero on right of partner -> left arm is inner arm
      leftLeg.position.set(-0.11, 0.02, 0.05);
      rightLeg.position.set(0.11, 0.02, 0.05);
      leftLeg.rotation.set(-1.05, 0, -0.14);
      rightLeg.rotation.set(-1.05, 0, 0.14);

      leftArm.position.set(-0.21, 0.46, 0);
      rightArm.position.set(0.21, 0.46, 0);
      leftArm.scale.set(1, 1, 1.05);
      rightArm.scale.set(1, 1, 1.05);

      if (side > 0) {
        // Hero on right: LEFT arm drapes over partner's shoulder (-X)
        leftArm.rotation.set(-0.12, -1.18, 0);
        rightArm.rotation.set(0.35, 0.35, 0);
      } else {
        // Hero on left: RIGHT arm drapes over partner's shoulder (+X)
        rightArm.rotation.set(-0.12, 1.18, 0);
        leftArm.rotation.set(0.35, -0.35, 0);
      }
    } else if (style === 'piggyback_hug') {
      // Seated cleanly on partner shoulders: legs straddling outside head radius!
      const straddleX = lw ? lw.legStraddleOffsetX : 0.27;
      leftLeg.position.set(-straddleX * 0.65, 0.04, 0.06);
      rightLeg.position.set(straddleX * 0.65, 0.04, 0.06);
      leftLeg.rotation.set(-0.55, 0.18, -0.42);
      rightLeg.rotation.set(-0.55, -0.18, 0.42);

      // Hands bracing down onto partner's shoulders/head flank outside head radius
      leftArm.position.set(-0.21, 0.44, 0.02);
      rightArm.position.set(0.21, 0.44, 0.02);
      leftArm.scale.set(1, 1, 0.96);
      rightArm.scale.set(1, 1, 0.96);
      leftArm.rotation.set(0.68, 0.16, -0.15);
      rightArm.rotation.set(0.68, -0.16, 0.15);
    } else {
      // chassis_cling: clinging tight to roof rack / rear bumper / rail
      leftLeg.position.set(-0.13, 0.02, 0.04);
      rightLeg.position.set(0.13, 0.02, 0.04);
      leftLeg.rotation.set(-0.85, 0, -0.22);
      rightLeg.rotation.set(-0.85, 0, 0.22);

      leftArm.position.set(-0.21, 0.45, 0.02);
      rightArm.position.set(0.21, 0.45, 0.02);
      leftArm.scale.set(1, 1, 1.0);
      rightArm.scale.set(1, 1, 1.0);
      leftArm.rotation.set(0.32, 0.12, 0);
      rightArm.rotation.set(0.32, -0.12, 0);
    }
  }

  return {
    root,
    bodyPivot,
    headGroup,
    leftArm,
    rightArm,
    setFirstPersonMode,
    updatePose,
  };
}
