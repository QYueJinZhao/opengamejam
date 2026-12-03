// Vibrant Stylized Rush-Hour Street World, Roadside Bazaar, Pooled Obstacles & Spinning Coins.
// Everything is instanced or vertex-color-merged -> ~12 draw calls total!

import * as THREE from 'three';
import { ROAD_HALF_WIDTH } from '../core/stages.js';
import { createRoadTexture, mergeColoredParts } from './geom_utils.js';

function buildShopGeometry() {
  return mergeColoredParts([
    // Main shop block
    { geom: new THREE.BoxGeometry(3.8, 4.8, 5.2), color: 0xf7e7ce, pos: [0, 2.4, 0] },
    // Colorful top parapet trim
    { geom: new THREE.BoxGeometry(4.0, 0.55, 5.4), color: 0xff7b3b, pos: [0, 4.95, 0] },
    // Striped bazaar awning projecting toward road (+X or -X rotated by instance)
    { geom: new THREE.BoxGeometry(1.5, 0.16, 4.6), color: 0xe63946, pos: [2.4, 2.55, 0], rot: [0, 0, -0.32] },
    // Shopfront dark interior + bright yellow signboard
    { geom: new THREE.BoxGeometry(0.18, 2.0, 3.6), color: 0x262c3a, pos: [1.92, 1.0, 0] },
    { geom: new THREE.BoxGeometry(0.24, 0.65, 3.8), color: 0xffd13b, pos: [1.94, 3.35, 0] },
    // Upper windows
    { geom: new THREE.BoxGeometry(0.18, 0.85, 0.9), color: 0x3b6ea5, pos: [1.92, 4.1, -1.1] },
    { geom: new THREE.BoxGeometry(0.18, 0.85, 0.9), color: 0x3b6ea5, pos: [1.92, 4.1, 1.1] },
  ]);
}

function buildPalmGeometry() {
  return mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.14, 0.24, 4.8, 7), color: 0x8d5b34, pos: [0, 2.4, 0] },
    // Stylized splayed fronds
    { geom: new THREE.ConeGeometry(0.85, 2.4, 5), color: 0x2da84e, pos: [0.9, 4.8, 0], rot: [0, 0, -1.18] },
    { geom: new THREE.ConeGeometry(0.85, 2.4, 5), color: 0x37bf5a, pos: [-0.9, 4.8, 0], rot: [0, 0, 1.18] },
    { geom: new THREE.ConeGeometry(0.85, 2.4, 5), color: 0x2da84e, pos: [0, 4.8, 0.9], rot: [1.18, 0, 0] },
    { geom: new THREE.ConeGeometry(0.85, 2.4, 5), color: 0x37bf5a, pos: [0, 4.8, -0.9], rot: [-1.18, 0, 0] },
    { geom: new THREE.SphereGeometry(0.42, 7, 6), color: 0x228b3e, pos: [0, 4.95, 0] },
  ]);
}

function buildBusGeometry() {
  return mergeColoredParts([
    // Iconic brightly painted Indian bus body
    { geom: new THREE.BoxGeometry(2.3, 2.45, 6.2), color: 0xe63946, pos: [0, 1.65, 0] },
    // Golden-yellow decorative stripe & roof carrier
    { geom: new THREE.BoxGeometry(2.36, 0.45, 6.26), color: 0xffc824, pos: [0, 1.25, 0] },
    { geom: new THREE.BoxGeometry(2.1, 0.25, 5.8), color: 0x26b7c9, pos: [0, 2.98, 0] },
    // Front & rear windshields (facing -Z toward approaching player!)
    { geom: new THREE.BoxGeometry(1.98, 0.85, 0.12), color: 0x7be0ff, pos: [0, 2.1, -3.11] },
    { geom: new THREE.BoxGeometry(1.98, 0.85, 0.12), color: 0x7be0ff, pos: [0, 2.1, 3.11] },
    // Side windows band
    { geom: new THREE.BoxGeometry(2.34, 0.72, 4.9), color: 0x2a3b52, pos: [0, 2.12, 0] },
    // Big bright headlights on front (-Z)
    { geom: new THREE.BoxGeometry(0.42, 0.28, 0.12), color: 0xfff8a6, pos: [-0.72, 0.88, -3.11] },
    { geom: new THREE.BoxGeometry(0.42, 0.28, 0.12), color: 0xfff8a6, pos: [0.72, 0.88, -3.11] },
    // Grille + bumper
    { geom: new THREE.BoxGeometry(0.86, 0.34, 0.14), color: 0xdbe2ec, pos: [0, 0.85, -3.12] },
    // 4 wheels
    { geom: new THREE.CylinderGeometry(0.48, 0.48, 0.28, 10), color: 0x1b1d24, pos: [-1.05, 0.48, -1.9], rot: [0, 0, Math.PI / 2] },
    { geom: new THREE.CylinderGeometry(0.48, 0.48, 0.28, 10), color: 0x1b1d24, pos: [1.05, 0.48, -1.9], rot: [0, 0, Math.PI / 2] },
    { geom: new THREE.CylinderGeometry(0.48, 0.48, 0.28, 10), color: 0x1b1d24, pos: [-1.05, 0.48, 1.9], rot: [0, 0, Math.PI / 2] },
    { geom: new THREE.CylinderGeometry(0.48, 0.48, 0.28, 10), color: 0x1b1d24, pos: [1.05, 0.48, 1.9], rot: [0, 0, Math.PI / 2] },
  ]);
}

function buildCowGeometry() {
  // Cute stylized blocky sacred cow standing sideways across lane!
  return mergeColoredParts([
    // Cream-white torso + hump
    { geom: new THREE.BoxGeometry(1.48, 0.72, 0.66), color: 0xfff6e5, pos: [0, 0.96, 0] },
    { geom: new THREE.SphereGeometry(0.28, 8, 7), color: 0xf7ead2, pos: [0.32, 1.38, 0] },
    // Marigold orange flower garland around neck
    { geom: new THREE.TorusGeometry(0.28, 0.06, 6, 10), color: 0xff8c1a, pos: [0.64, 1.06, 0], rot: [0, Math.PI / 2, 0] },
    // Head + snout + ears + horns
    { geom: new THREE.BoxGeometry(0.48, 0.42, 0.38), color: 0xfff6e5, pos: [0.92, 1.24, 0] },
    { geom: new THREE.BoxGeometry(0.22, 0.24, 0.32), color: 0xe6a89c, pos: [1.18, 1.16, 0] },
    { geom: new THREE.ConeGeometry(0.055, 0.26, 6), color: 0xd4a359, pos: [0.88, 1.54, -0.14], rot: [-0.35, 0, 0.2] },
    { geom: new THREE.ConeGeometry(0.055, 0.26, 6), color: 0xd4a359, pos: [0.88, 1.54, 0.14], rot: [0.35, 0, 0.2] },
    // Cute brown patches
    { geom: new THREE.BoxGeometry(0.46, 0.36, 0.68), color: 0xb06d3b, pos: [-0.22, 1.04, 0] },
    // 4 legs
    { geom: new THREE.BoxGeometry(0.16, 0.68, 0.16), color: 0xf2e4cc, pos: [0.46, 0.34, -0.22] },
    { geom: new THREE.BoxGeometry(0.16, 0.68, 0.16), color: 0xf2e4cc, pos: [0.46, 0.34, 0.22] },
    { geom: new THREE.BoxGeometry(0.16, 0.68, 0.16), color: 0xf2e4cc, pos: [-0.46, 0.34, -0.22] },
    { geom: new THREE.BoxGeometry(0.16, 0.68, 0.16), color: 0xf2e4cc, pos: [-0.46, 0.34, 0.22] },
  ]);
}

function buildHeightBarGeometry() {
  // Bold red-and-white striped overhead height bar gantry right at y = 1.65..2.05m so DUCKING is unmistakable!
  const w = ROAD_HALF_WIDTH * 2 + 1.0;
  const parts = [
    // Left & right yellow-black support posts
    { geom: new THREE.BoxGeometry(0.32, 3.2, 0.32), color: 0xffc824, pos: [-w * 0.5, 1.6, 0] },
    { geom: new THREE.BoxGeometry(0.32, 3.2, 0.32), color: 0xffc824, pos: [w * 0.5, 1.6, 0] },
    // Crossbar beam sitting cleanly above clearanceY (~1.72m bottom edge)
    { geom: new THREE.BoxGeometry(w + 0.3, 0.38, 0.26), color: 0xffffff, pos: [0, 1.92, 0] },
    // Upper festive laundry/sign bar
    { geom: new THREE.BoxGeometry(w + 0.3, 0.12, 0.12), color: 0x263142, pos: [0, 3.05, 0] },
  ];
  // Red warning stripes across crossbar
  for (let x = -w * 0.44; x <= w * 0.44; x += 1.2) {
    parts.push({
      geom: new THREE.BoxGeometry(0.55, 0.40, 0.29),
      color: 0xff2b38,
      pos: [x, 1.92, 0],
    });
  }
  // Hanging colorful clothes / warning flags on top line
  const flagCols = [0xff6338, 0x2ef2ff, 0xffd13b, 0xc23bff, 0x37bf5a];
  for (let i = 0; i < 7; i++) {
    const x = -3.6 + i * 1.2;
    parts.push({
      geom: new THREE.BoxGeometry(0.55, 0.52, 0.06),
      color: flagCols[i % flagCols.length],
      pos: [x, 2.74, 0],
    });
  }
  return mergeColoredParts(parts);
}

function buildSpeedBumpGeometry() {
  const w = ROAD_HALF_WIDTH * 2;
  const parts = [{ geom: new THREE.BoxGeometry(w, 0.16, 0.72), color: 0x1d2028, pos: [0, 0.08, 0] }];
  for (let x = -w * 0.42; x <= w * 0.42; x += 1.3) {
    parts.push({ geom: new THREE.BoxGeometry(0.62, 0.18, 0.74), color: 0xffd126, pos: [x, 0.085, 0] });
  }
  return mergeColoredParts(parts);
}

function buildBananaGeometry() {
  return mergeColoredParts([
    { geom: new THREE.ConeGeometry(0.42, 0.36, 5), color: 0xffe033, pos: [0, 0.18, 0] },
    { geom: new THREE.BoxGeometry(0.68, 0.08, 0.22), color: 0xffcf1a, pos: [0, 0.06, 0], rot: [0, 0.4, 0] },
    { geom: new THREE.BoxGeometry(0.68, 0.08, 0.22), color: 0xffcf1a, pos: [0, 0.06, 0], rot: [0, -0.8, 0] },
    { geom: new THREE.BoxGeometry(0.12, 0.14, 0.12), color: 0x5c3a1a, pos: [0, 0.36, 0] },
  ]);
}

function buildFinishArchGeometry() {
  const w = ROAD_HALF_WIDTH * 2 + 1.2;
  const parts = [
    { geom: new THREE.BoxGeometry(0.45, 5.2, 0.45), color: 0xff6338, pos: [-w * 0.5, 2.6, 0] },
    { geom: new THREE.BoxGeometry(0.45, 5.2, 0.45), color: 0xff6338, pos: [w * 0.5, 2.6, 0] },
    { geom: new THREE.BoxGeometry(w + 0.5, 1.1, 0.36), color: 0x1a2234, pos: [0, 4.75, 0] },
  ];
  for (let i = 0; i < 10; i++) {
    const x = -w * 0.45 + i * (w * 0.1);
    parts.push({
      geom: new THREE.BoxGeometry(0.75, 0.48, 0.40),
      color: i % 2 === 0 ? 0xffffff : 0xffd13b,
      pos: [x, 4.75, 0],
    });
  }
  return mergeColoredParts(parts);
}

export function createWorldView() {
  const root = new THREE.Group();

  // 1. Road Plane with scrolling procedural asphalt texture (1 draw call)
  const roadTex = createRoadTexture();
  const roadGeom = new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2 + 0.6, 260);
  roadGeom.rotateX(-Math.PI / 2);
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.88,
    metalness: 0.04,
  });
  const roadMesh = new THREE.Mesh(roadGeom, roadMat);
  roadMesh.position.set(0, 0, 80);
  root.add(roadMesh);

  // 2. Ground & Sidewalk curbs merged (1 draw call)
  const sideGeom = mergeColoredParts([
    // Left & right raised warm curbs
    { geom: new THREE.BoxGeometry(2.6, 0.22, 260), color: 0xd9c2a3, pos: [-(ROAD_HALF_WIDTH + 1.6), 0.11, 80] },
    { geom: new THREE.BoxGeometry(2.6, 0.22, 260), color: 0xd9c2a3, pos: [ROAD_HALF_WIDTH + 1.6, 0.11, 80] },
    // Extended warm sand / plaza ground plane
    { geom: new THREE.BoxGeometry(80, 0.1, 260), color: 0xe6c89a, pos: [-(ROAD_HALF_WIDTH + 42.5), -0.05, 80] },
    { geom: new THREE.BoxGeometry(80, 0.1, 260), color: 0xe6c89a, pos: [ROAD_HALF_WIDTH + 42.5, -0.05, 80] },
  ]);
  const sharedVMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.06,
  });
  const sideMesh = new THREE.Mesh(sideGeom, sharedVMat);
  root.add(sideMesh);

  // 3. Instanced Roadside Bazaar Shops (1 draw call)
  const SHOP_COUNT = 26;
  const shopGeom = buildShopGeometry();
  const shopInst = new THREE.InstancedMesh(shopGeom, sharedVMat, SHOP_COUNT);
  const shopPalette = [
    new THREE.Color(0xffffff),
    new THREE.Color(0xffe1c6),
    new THREE.Color(0xdcf5ff),
    new THREE.Color(0xffe6f2),
    new THREE.Color(0xe6ffd9),
  ];
  for (let i = 0; i < SHOP_COUNT; i++) {
    shopInst.setColorAt(i, shopPalette[i % shopPalette.length]);
  }
  if (shopInst.instanceColor) shopInst.instanceColor.needsUpdate = true;
  root.add(shopInst);

  // 4. Instanced Palm Trees (1 draw call)
  const PALM_COUNT = 24;
  const palmGeom = buildPalmGeometry();
  const palmInst = new THREE.InstancedMesh(palmGeom, sharedVMat, PALM_COUNT);
  root.add(palmInst);

  // 5. Instanced Obstacles (1 draw call per type!)
  const busGeom = buildBusGeometry();
  const busInst = new THREE.InstancedMesh(busGeom, sharedVMat, 6);
  busInst.count = 0;
  root.add(busInst);

  const cowGeom = buildCowGeometry();
  const cowInst = new THREE.InstancedMesh(cowGeom, sharedVMat, 6);
  cowInst.count = 0;
  root.add(cowInst);

  const barGeom = buildHeightBarGeometry();
  const barInst = new THREE.InstancedMesh(barGeom, sharedVMat, 5);
  barInst.count = 0;
  root.add(barInst);

  const bumpGeom = buildSpeedBumpGeometry();
  const bumpInst = new THREE.InstancedMesh(bumpGeom, sharedVMat, 6);
  bumpInst.count = 0;
  root.add(bumpInst);

  const bananaGeom = buildBananaGeometry();
  const bananaInst = new THREE.InstancedMesh(bananaGeom, sharedVMat, 8);
  bananaInst.count = 0;
  root.add(bananaInst);

  // 6. Instanced Spinning Golden Rupee Coins (1 draw call)
  const MAX_COINS = 48;
  const coinGeom = new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12);
  coinGeom.rotateX(Math.PI / 2);
  const coinMat = new THREE.MeshStandardMaterial({
    color: 0xffd426,
    emissive: 0x664400,
    emissiveIntensity: 0.35,
    roughness: 0.28,
    metalness: 0.65,
  });
  const coinInst = new THREE.InstancedMesh(coinGeom, coinMat, MAX_COINS);
  coinInst.count = 0;
  root.add(coinInst);

  // 7. Finish Arch (1 draw call)
  const finishGeom = buildFinishArchGeometry();
  const finishMesh = new THREE.Mesh(finishGeom, sharedVMat);
  root.add(finishMesh);

  const dummy = new THREE.Object3D();

  function update(sim, animTime) {
    const vz = sim.vehicle.z;

    // Move road & curbs cleanly with vehicle Z while scrolling UV!
    roadMesh.position.z = vz + 80;
    sideMesh.position.z = vz;
    roadTex.offset.y = -vz * 0.085;

    // Recycle roadside bazaar shops along Z every 13m on left & right
    const baseBlock = Math.floor((vz - 26) / 13);
    for (let i = 0; i < SHOP_COUNT; i++) {
      const pairIdx = Math.floor(i / 2);
      const isRight = i % 2 === 1;
      const zPos = (baseBlock + pairIdx) * 13;
      const sideX = isRight ? ROAD_HALF_WIDTH + 4.4 : -(ROAD_HALF_WIDTH + 4.4);
      const hScale = 0.88 + ((Math.abs(baseBlock + pairIdx) * 7 + (isRight ? 3 : 0)) % 5) * 0.14;
      dummy.position.set(sideX, 0, zPos);
      dummy.rotation.set(0, isRight ? Math.PI : 0, 0);
      dummy.scale.set(1, hScale, 1);
      dummy.updateMatrix();
      shopInst.setMatrixAt(i, dummy.matrix);
    }
    shopInst.instanceMatrix.needsUpdate = true;

    // Recycle palm trees every 14m between shops
    const palmBlock = Math.floor((vz - 20) / 14);
    for (let i = 0; i < PALM_COUNT; i++) {
      const pairIdx = Math.floor(i / 2);
      const isRight = i % 2 === 1;
      const zPos = (palmBlock + pairIdx) * 14 + 6.5;
      const sideX = isRight ? ROAD_HALF_WIDTH + 1.9 : -(ROAD_HALF_WIDTH + 1.9);
      dummy.position.set(sideX, 0.15, zPos);
      dummy.rotation.set(0, (pairIdx * 1.1) % (Math.PI * 2), Math.sin(animTime * 1.8 + i) * 0.03);
      dummy.scale.set(0.95, 0.9 + (pairIdx % 3) * 0.15, 0.95);
      dummy.updateMatrix();
      palmInst.setMatrixAt(i, dummy.matrix);
    }
    palmInst.instanceMatrix.needsUpdate = true;

    // Update visible pooled track obstacles (window: vz - 12 to vz + 145)
    let busN = 0;
    let cowN = 0;
    let barN = 0;
    let bumpN = 0;
    let banN = 0;

    for (const ev of sim.trackEvents) {
      if (ev.z < vz - 12 || ev.z > vz + 145) continue;

      if (ev.type === 'bus' && busN < 6) {
        dummy.position.set(ev.x, 0, ev.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        busInst.setMatrixAt(busN++, dummy.matrix);
      } else if (ev.type === 'cow' && cowN < 6) {
        // Gentle cow walk bob across lane
        const bob = Math.sin(animTime * 4 + ev.z) * 0.05;
        dummy.position.set(ev.x, bob, ev.z);
        dummy.rotation.set(0, ev.swerveDir > 0 ? 0.15 : Math.PI - 0.15, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        cowInst.setMatrixAt(cowN++, dummy.matrix);
      } else if (ev.type === 'height_bar' && barN < 5) {
        dummy.position.set(0, 0, ev.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        barInst.setMatrixAt(barN++, dummy.matrix);
      } else if (ev.type === 'speed_bump' && bumpN < 6) {
        dummy.position.set(0, 0, ev.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bumpInst.setMatrixAt(bumpN++, dummy.matrix);
      } else if (ev.type === 'banana' && banN < 8) {
        dummy.position.set(ev.x, 0, ev.z);
        dummy.rotation.set(0, animTime * 1.2 + ev.z, 0);
        dummy.scale.set(1.25, 1.25, 1.25);
        dummy.updateMatrix();
        bananaInst.setMatrixAt(banN++, dummy.matrix);
      }
    }

    busInst.count = busN;
    busInst.instanceMatrix.needsUpdate = true;
    cowInst.count = cowN;
    cowInst.instanceMatrix.needsUpdate = true;
    barInst.count = barN;
    barInst.instanceMatrix.needsUpdate = true;
    bumpInst.count = bumpN;
    bumpInst.instanceMatrix.needsUpdate = true;
    bananaInst.count = banN;
    bananaInst.instanceMatrix.needsUpdate = true;

    // Update visible spinning coins
    let coinN = 0;
    for (const c of sim.coins) {
      if (c.collected) continue;
      if (c.z < vz - 6 || c.z > vz + 125) continue;
      if (coinN >= MAX_COINS) break;
      dummy.position.set(c.x, c.y + Math.sin(animTime * 5 + c.z * 0.4) * 0.12, c.z);
      dummy.rotation.set(0, animTime * 3.4 + c.z * 0.3, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      coinInst.setMatrixAt(coinN++, dummy.matrix);
    }
    coinInst.count = coinN;
    coinInst.instanceMatrix.needsUpdate = true;

    // Finish arch visibility
    if (sim.stageDef.endless) {
      finishMesh.visible = false;
    } else {
      finishMesh.visible = sim.stageDef.length - vz < 180;
      finishMesh.position.set(0, 0, sim.stageDef.length);
    }
  }

  return { root, update };
}
