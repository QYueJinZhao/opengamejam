// Procedural Stylized 3D Vehicle Builder for escooter (2 wheels), moto (2 wheels), tuktuk (3 wheels).
// Ultra-low draw calls: chassis (1) + steering fork (1) + instanced wheels (1) + hug spot rings (1) + blob shadow (1) = 5 draw calls!

import * as THREE from 'three';
import { mergeColoredParts } from './geom_utils.js';

function buildEscooterChassis(v) {
  const body = v.bodyColor;
  const acc = v.accentColor;
  const trim = v.trimColor;
  const parts = [
    // Step-through floorboard deck
    { geom: new THREE.BoxGeometry(0.68, 0.12, 1.66), color: trim, pos: [0, 0.34, -0.02] },
    { geom: new THREE.BoxGeometry(0.62, 0.04, 1.56), color: acc, pos: [0, 0.41, -0.02] },
    // Front leg shield apron
    { geom: new THREE.BoxGeometry(0.64, 0.72, 0.28), color: body, pos: [0, 0.74, 0.72], rot: [-0.22, 0, 0] },
    // Front mudguard
    { geom: new THREE.BoxGeometry(0.24, 0.14, 0.44), color: body, pos: [0, 0.46, 0.90], rot: [0.22, 0, 0] },
    // Rear body fairing
    { geom: new THREE.BoxGeometry(0.62, 0.36, 1.02), color: body, pos: [0, 0.54, -0.34] },
    // Plush dark seat cushion
    { geom: new THREE.BoxGeometry(0.50, 0.16, 1.06), color: 0x20242e, pos: [0, 0.74, -0.05] },
    // Side footpegs for side-hugging passengers (full-length solid planks, zero floating)
    { geom: new THREE.BoxGeometry(1.36, 0.06, 1.08), color: trim, pos: [0, 0.34, -0.22] },
    // Rear metal cargo rack / bumper
    { geom: new THREE.BoxGeometry(0.58, 0.06, 0.46), color: 0xd9dee6, pos: [0, 0.74, -0.94] },
    { geom: new THREE.BoxGeometry(0.58, 0.16, 0.05), color: 0xff3b30, pos: [0, 0.64, -1.16] },
    // Tail light
    { geom: new THREE.BoxGeometry(0.24, 0.10, 0.06), color: 0xff2a2a, pos: [0, 0.66, -0.88] },
  ];
  return mergeColoredParts(parts);
}

function buildMotoChassis(v) {
  const body = v.bodyColor;
  const acc = v.accentColor;
  const trim = v.trimColor;
  const chrome = 0xdbe2ec;
  const parts = [
    // Tubular lower frame + engine block
    { geom: new THREE.BoxGeometry(0.42, 0.34, 0.92), color: 0x454c59, pos: [0, 0.46, 0.10] },
    // Chrome twin exhaust pipes
    { geom: new THREE.CylinderGeometry(0.055, 0.065, 1.25, 8), color: chrome, pos: [0.28, 0.34, -0.42], rot: [Math.PI / 2, 0, 0] },
    { geom: new THREE.CylinderGeometry(0.055, 0.065, 1.25, 8), color: chrome, pos: [-0.28, 0.34, -0.42], rot: [Math.PI / 2, 0, 0] },
    // Iconic sculpted red fuel tank with gold racing stripe
    { geom: new THREE.BoxGeometry(0.46, 0.28, 0.64), color: body, pos: [0, 0.86, 0.46] },
    { geom: new THREE.BoxGeometry(0.48, 0.08, 0.56), color: acc, pos: [0, 0.90, 0.46] },
    // Extra-long Indian overload saddle
    { geom: new THREE.BoxGeometry(0.46, 0.15, 1.48), color: 0x1d1f26, pos: [0, 0.80, -0.28] },
    // Wide side passenger planks / crash guards (solid support under every side hugger)
    { geom: new THREE.BoxGeometry(1.48, 0.07, 1.44), color: trim, pos: [0, 0.44, -0.34] },
    { geom: new THREE.BoxGeometry(1.36, 0.05, 0.12), color: chrome, pos: [0, 0.52, 0.32] },
    // Rear mudguard + overload luggage bumper
    { geom: new THREE.BoxGeometry(0.32, 0.14, 0.68), color: body, pos: [0, 0.68, -1.04], rot: [-0.18, 0, 0] },
    { geom: new THREE.BoxGeometry(0.66, 0.07, 0.44), color: chrome, pos: [0, 0.78, -1.30] },
    { geom: new THREE.BoxGeometry(0.22, 0.10, 0.07), color: 0xff2828, pos: [0, 0.72, -1.50] },
  ];
  return mergeColoredParts(parts);
}

function buildTuktukChassis(v) {
  const body = v.bodyColor; // Iconic green
  const acc = v.accentColor; // Iconic bright yellow top/trim
  const trim = v.trimColor;
  const parts = [
    // Flat floor chassis
    { geom: new THREE.BoxGeometry(1.52, 0.14, 2.65), color: trim, pos: [0, 0.42, -0.05] },
    // Green lower front nose fairing & side skirts
    { geom: new THREE.BoxGeometry(1.44, 0.68, 0.66), color: body, pos: [0, 0.78, 0.96] },
    { geom: new THREE.BoxGeometry(1.48, 0.44, 1.56), color: body, pos: [0, 0.66, -0.46] },
    // Bright yellow racing band & mudguard
    { geom: new THREE.BoxGeometry(1.50, 0.18, 2.38), color: acc, pos: [0, 0.92, -0.05] },
    { geom: new THREE.BoxGeometry(0.32, 0.16, 0.50), color: acc, pos: [0, 0.52, 1.24] },
    // Windshield frame + translucent-tinted blue glass pane
    { geom: new THREE.BoxGeometry(1.34, 0.56, 0.08), color: 0x8be2ff, pos: [0, 1.38, 1.06], rot: [-0.18, 0, 0] },
    { geom: new THREE.BoxGeometry(1.44, 0.09, 0.12), color: acc, pos: [0, 1.68, 1.00] },
    // Four slender corner canopy pillars (leaving open sides so passengers are super readable!)
    { geom: new THREE.CylinderGeometry(0.036, 0.036, 0.96, 6), color: trim, pos: [-0.66, 1.40, 0.98] },
    { geom: new THREE.CylinderGeometry(0.036, 0.036, 0.96, 6), color: trim, pos: [0.66, 1.40, 0.98] },
    { geom: new THREE.CylinderGeometry(0.036, 0.036, 0.96, 6), color: trim, pos: [-0.66, 1.40, -1.16] },
    { geom: new THREE.CylinderGeometry(0.036, 0.036, 0.96, 6), color: trim, pos: [0.66, 1.40, -1.16] },
    // Iconic bright yellow curved canopy roof + roof luggage railing
    { geom: new THREE.BoxGeometry(1.48, 0.14, 2.36), color: acc, pos: [0, 1.84, -0.08] },
    { geom: new THREE.BoxGeometry(1.36, 0.08, 2.18), color: 0xffdf59, pos: [0, 1.92, -0.08] },
    // Roof rack bars
    { geom: new THREE.BoxGeometry(1.32, 0.08, 0.06), color: 0xe3e8ef, pos: [0, 1.98, 0.44] },
    { geom: new THREE.BoxGeometry(1.32, 0.08, 0.06), color: 0xe3e8ef, pos: [0, 1.98, -0.96] },
    // Interior benches
    { geom: new THREE.BoxGeometry(0.50, 0.14, 0.46), color: 0x262932, pos: [0, 0.78, 0.62] },
    { geom: new THREE.BoxGeometry(1.38, 0.14, 0.46), color: 0x262932, pos: [0, 0.78, -0.02] },
    { geom: new THREE.BoxGeometry(1.38, 0.14, 0.46), color: 0x262932, pos: [0, 0.78, -0.64] },
    // Rear bumper + steel side running boards + tail lights (solid support under side/rear huggers)
    { geom: new THREE.BoxGeometry(0.28, 0.08, 1.76), color: 0xdbe2ec, pos: [-0.88, 0.42, -0.22] },
    { geom: new THREE.BoxGeometry(0.28, 0.08, 1.76), color: 0xdbe2ec, pos: [0.88, 0.42, -0.22] },
    { geom: new THREE.BoxGeometry(1.54, 0.12, 0.28), color: 0xdbe2ec, pos: [0, 0.56, -1.36] },
    { geom: new THREE.BoxGeometry(0.24, 0.12, 0.08), color: 0xff2b2b, pos: [-0.52, 0.74, -1.28] },
    { geom: new THREE.BoxGeometry(0.24, 0.12, 0.08), color: 0xff2b2b, pos: [0.52, 0.74, -1.28] },
    // Headlight
    { geom: new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10), color: 0xfff8b5, pos: [0, 0.86, 1.31], rot: [Math.PI / 2, 0, 0] },
  ];
  return mergeColoredParts(parts);
}

function buildHandlebarFork(v) {
  const isTuk = v.id === 'tuktuk';
  const yTop = isTuk ? 1.18 : v.id === 'moto' ? 1.16 : 1.08;
  const zStem = isTuk ? 0.94 : v.id === 'moto' ? 0.86 : 0.72;
  const parts = [
    { geom: new THREE.CylinderGeometry(0.036, 0.042, 0.62, 7), color: 0xd0d7e2, pos: [0, yTop - 0.30, zStem], rot: [-0.18, 0, 0] },
    { geom: new THREE.CylinderGeometry(0.024, 0.024, 0.74, 7), color: 0x222630, pos: [0, yTop, zStem - 0.05], rot: [0, 0, Math.PI / 2] },
    // Grips
    { geom: new THREE.CylinderGeometry(0.034, 0.034, 0.15, 7), color: 0xff6338, pos: [-0.34, yTop, zStem - 0.05], rot: [0, 0, Math.PI / 2] },
    { geom: new THREE.CylinderGeometry(0.034, 0.034, 0.15, 7), color: 0xff6338, pos: [0.34, yTop, zStem - 0.05], rot: [0, 0, Math.PI / 2] },
  ];
  if (!isTuk) {
    // Round retro headlight mounted on fork
    parts.push(
      { geom: new THREE.CylinderGeometry(0.11, 0.10, 0.14, 10), color: 0x222733, pos: [0, yTop - 0.16, zStem + 0.08], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.095, 0.095, 0.03, 10), color: 0xfff8b0, pos: [0, yTop - 0.16, zStem + 0.15], rot: [Math.PI / 2, 0, 0] },
    );
  }
  return mergeColoredParts(parts);
}

function buildWheelGeometry(radius, width) {
  return mergeColoredParts([
    // Tire
    { geom: new THREE.CylinderGeometry(radius, radius, width, 14), color: 0x1e2026, rot: [0, 0, Math.PI / 2] },
    // Bright rim
    { geom: new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.015, 10), color: 0xe6ecf5, rot: [0, 0, Math.PI / 2] },
    // Cross spokes so wheel spin reads vividly!
    { geom: new THREE.BoxGeometry(width + 0.025, radius * 1.05, 0.045), color: 0x384152 },
    { geom: new THREE.BoxGeometry(width + 0.025, 0.045, radius * 1.05), color: 0x384152 },
  ]);
}

export function createVehicleRig(vehicleDef) {
  const root = new THREE.Group();
  // Chassis pivot holds chassis + fork + seated NPCs + latched Hero so suspension drop & CoM roll tilt everything together!
  const chassisPivot = new THREE.Group();
  root.add(chassisPivot);

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.45,
    metalness: 0.14,
  });

  const chassisGeom =
    vehicleDef.id === 'tuktuk'
      ? buildTuktukChassis(vehicleDef)
      : vehicleDef.id === 'moto'
        ? buildMotoChassis(vehicleDef)
        : buildEscooterChassis(vehicleDef);
  const chassisMesh = new THREE.Mesh(chassisGeom, mat);
  chassisPivot.add(chassisMesh);

  const forkGeom = buildHandlebarFork(vehicleDef);
  const forkMesh = new THREE.Mesh(forkGeom, mat);
  chassisPivot.add(forkMesh);

  // Instanced Wheels (1 draw call for 2 or 3 wheels!)
  const w0 = vehicleDef.wheels[0];
  const wheelGeom = buildWheelGeometry(w0.radius, w0.width);
  const wheelInst = new THREE.InstancedMesh(wheelGeom, mat, vehicleDef.wheels.length);
  root.add(wheelInst);

  // Ground blob shadow under vehicle (1 draw call, crisp grounding at 60 FPS)
  const shadowGeom = new THREE.CircleGeometry(Math.max(vehicleDef.length, vehicleDef.width) * 0.62, 16);
  shadowGeom.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x0b0f18,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeom, shadowMat);
  shadowMesh.position.y = 0.015;
  shadowMesh.scale.set(vehicleDef.width / vehicleDef.length + 0.25, 1, 1.15);
  root.add(shadowMesh);

  // Instanced glowing hug-spot rings (1 draw call for ALL valid hug spots!)
  const MAX_RINGS = 32;
  const ringGeom = new THREE.TorusGeometry(0.24, 0.032, 6, 16);
  ringGeom.rotateX(Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.82,
  });
  const hugRings = new THREE.InstancedMesh(ringGeom, ringMat, MAX_RINGS);
  hugRings.count = 0;
  chassisPivot.add(hugRings);

  const dummy = new THREE.Object3D();
  const cGold = new THREE.Color(0xffd43b);
  const cCyan = new THREE.Color(0x2ef2ff);
  const cLime = new THREE.Color(0x52ff7a);
  const cRed = new THREE.Color(0xff3848);

  function update(sim, animTime) {
    const vState = sim.vehicle;
    root.position.set(vState.x, 0, vState.z);

    // Visible suspension compression + CoM roll & pitch!
    chassisPivot.position.y = -vState.suspensionCompression + vState.bumpBounce * 0.35;
    chassisPivot.rotation.z = -vState.chassisRoll;
    chassisPivot.rotation.x = vState.chassisPitch;

    // Slight steering rotation on handlebars
    forkMesh.rotation.y = -vState.steerAngle * 0.4;

    // Spin & steer wheels
    for (let i = 0; i < vehicleDef.wheels.length; i++) {
      const w = vehicleDef.wheels[i];
      dummy.position.set(w.x, w.y, w.z);
      dummy.rotation.order = 'YXZ';
      dummy.rotation.set(vState.wheelSpin, w.steerable ? -vState.steerAngle : 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wheelInst.setMatrixAt(i, dummy.matrix);
    }
    wheelInst.instanceMatrix.needsUpdate = true;

    // Update hug spot rings (show clean non-cluttered targets: nearest gold, current lime, nearby spots compact)
    const showRings = sim.phase === 'boarding' || (sim.phase === 'riding' && Boolean(sim.driverAI.dangerNpcId));
    if (!showRings) {
      hugRings.visible = false;
    } else {
      hugRings.visible = true;
      const nearest = sim.getNearestAvailableSpot(2.35);
      const pulse = 1 + Math.sin(animTime * 6.5) * 0.12;
      let visibleCount = 0;

      for (let i = 0; i < sim.hugSpots.length && visibleCount < MAX_RINGS; i++) {
        const s = sim.hugSpots[i];
        const isCurrent = s.id === sim.hero.attachedSpotId;
        const isNearest = nearest && s.id === nearest.id;
        const isDangerPartner = sim.driverAI.dangerNpcId && s.partnerId === sim.driverAI.dangerNpcId;

        // Keep boarding visual clean: hide high piggyback halos unless they are the nearest/current spot!
        if (s.style === 'piggyback_hug' && !isNearest && !isCurrent) continue;

        dummy.position.set(s.localPos.x, s.localPos.y + 0.04, s.localPos.z);
        dummy.rotation.set(0, animTime * 1.4, 0);
        const sc = isNearest ? 1.15 * pulse : isCurrent ? 1.0 : 0.62;
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        hugRings.setMatrixAt(visibleCount, dummy.matrix);

        if (isDangerPartner) hugRings.setColorAt(visibleCount, cRed);
        else if (isCurrent) hugRings.setColorAt(visibleCount, cLime);
        else if (isNearest) hugRings.setColorAt(visibleCount, cGold);
        else hugRings.setColorAt(visibleCount, cCyan);
        visibleCount++;
      }
      hugRings.count = visibleCount;
      hugRings.instanceMatrix.needsUpdate = true;
      if (hugRings.instanceColor) hugRings.instanceColor.needsUpdate = true;
    }
  }

  function dispose() {
    chassisGeom.dispose();
    forkGeom.dispose();
    wheelGeom.dispose();
    shadowGeom.dispose();
    shadowMat.dispose();
    ringGeom.dispose();
    ringMat.dispose();
    mat.dispose();
  }

  return {
    root,
    chassisPivot,
    update,
    dispose,
  };
}
