// Three.js Scene Manager: Lighting, Vehicle + NPC + Hero Sync, Passenger POV Cameras (TPV & FPV), Draw Call Budget.

import * as THREE from 'three';
import { createCharacterMaterial, createHeroRig, createNpcMesh } from './character_mesh.js';
import { createVehicleRig } from './vehicle_mesh.js';
import { createWorldView } from './world_mesh.js';

export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x6bb8ff);
    this.scene.fog = new THREE.Fog(0xffe4be, 46, 155);

    this.camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.1, 220);
    this.camPos = new THREE.Vector3(0, 3, -6);
    this.camLook = new THREE.Vector3(0, 1.2, 2);

    // Crisp sunny rush-hour lighting (zero heavy shadow maps -> rock-solid 60 FPS + low draw calls!)
    this.hemiLight = new THREE.HemisphereLight(0xd9f2ff, 0xe8b474, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 1.65);
    this.sunLight.position.set(18, 32, -14);
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x88d4ff, 0.55);
    this.rimLight.position.set(-16, 14, 18);
    this.scene.add(this.rimLight);

    this.worldView = createWorldView();
    this.scene.add(this.worldView.root);

    this.charMat = createCharacterMaterial();
    this.heroRig = createHeroRig(this.charMat);
    this.scene.add(this.heroRig.root);

    this.vehicleRig = null;
    this.loadedVehicleId = null;
    this.npcMeshes = new Map();
    this.lastDrawCalls = 0;

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
  }

  resize() {
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    const isPortrait = h > w;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isPortrait ? 1.75 : 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _rebuildVehicleAndNpcs(sim) {
    // Clean old vehicle & NPCs
    if (this.vehicleRig) {
      this.scene.remove(this.vehicleRig.root);
      this.vehicleRig.dispose();
    }
    for (const mesh of this.npcMeshes.values()) {
      mesh.parent?.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.npcMeshes.clear();

    // Create new vehicle rig
    this.vehicleRig = createVehicleRig(sim.vehicleDef);
    this.scene.add(this.vehicleRig.root);
    this.loadedVehicleId = sim.vehicleDef.id;

    // Create NPC meshes inside chassisPivot so they tilt & bounce seamlessly with vehicle suspension!
    for (const npc of sim.npcs) {
      const mesh = createNpcMesh(npc.type, this.charMat);
      mesh.position.set(npc.localPos.x, npc.localPos.y, npc.localPos.z);
      mesh.rotation.y = npc.facing || 0;
      this.vehicleRig.chassisPivot.add(mesh);
      this.npcMeshes.set(npc.id, mesh);
    }

    // Apply stage sky/fog palette
    const st = sim.stageDef;
    this.scene.background.setHex(st.skyTop || 0x3b9eff);
    this.scene.fog.color.setHex(st.fogColor || 0xffe4be);
    this.sunLight.color.setHex(st.sunColor || 0xfff3d4);
  }

  syncAndRender(sim, dt) {
    if (this.loadedVehicleId !== sim.vehicleDef.id || this.npcMeshes.size !== sim.npcs.length) {
      this._rebuildVehicleAndNpcs(sim);
    }

    const animTime = sim.elapsed;

    // Update sky palette if stage changed with same vehicle
    this.scene.background.setHex(sim.stageDef.skyTop || 0x3b9eff);
    this.scene.fog.color.setHex(sim.stageDef.fogColor || 0xffe4be);

    // 1. Update world & vehicle transforms
    this.worldView.update(sim, animTime);
    this.vehicleRig.update(sim, animTime);
    this.vehicleRig.root.updateMatrixWorld(true);

    // 2. Sync NPC positions, idle bob, danger red-flash warning, and detached fly-off trajectories
    for (const npc of sim.npcs) {
      const mesh = this.npcMeshes.get(npc.id);
      if (!mesh) continue;

      if (npc.detached) {
        if (mesh.parent !== this.scene) {
          this.scene.add(mesh);
        }
        mesh.position.set(npc.flyPos.x, npc.flyPos.y, npc.flyPos.z);
        mesh.rotation.set(npc.flyRot.x, npc.facing || 0, npc.flyRot.z);
        mesh.material.emissive.setHex(0x000000);
      } else {
        if (mesh.parent !== this.vehicleRig.chassisPivot) {
          this.vehicleRig.chassisPivot.add(mesh);
        }
        const bob = sim.phase === 'riding' ? Math.sin(animTime * 11 + npc.localPos.z * 3) * 0.025 : Math.sin(animTime * 3 + npc.localPos.x) * 0.01;
        mesh.position.set(npc.localPos.x, npc.localPos.y + bob, npc.localPos.z);
        mesh.rotation.set(0, npc.facing || 0, -sim.vehicle.chassisRoll * 0.25);

        // Danger red-flash pulse when NPC is about to fly off!
        if (sim.driverAI.dangerNpcId === npc.id && npc.dangerTimer > 0) {
          const flash = 0.5 + 0.5 * Math.sin(animTime * 22);
          mesh.material.emissive.setRGB(flash * 0.95, flash * 0.08, flash * 0.08);
          mesh.rotation.z += Math.sin(animTime * 26) * 0.22;
        } else {
          mesh.material.emissive.setHex(0x000000);
        }
      }
    }

    // 3. Sync Hero Passenger (parented to chassisPivot when latched, or world scene when walking/wiped out)
    const isFpv = sim.cameraMode === 'fpv' && (sim.phase === 'riding' || sim.phase === 'boarding');
    if (sim.phase === 'results' && sim.outcome === 'wipeout') {
      if (this.heroRig.root.parent !== this.scene) this.scene.add(this.heroRig.root);
      this.heroRig.root.position.set(
        sim.hero.wipeoutWorldPos.x,
        sim.hero.wipeoutWorldPos.y,
        sim.hero.wipeoutWorldPos.z,
      );
      this.heroRig.root.rotation.set(sim.hero.wipeoutRot.x, sim.hero.facing, sim.hero.wipeoutRot.z);
      this.heroRig.updatePose(sim, animTime, false);
    } else if (sim.hero.attachedSpotId) {
      if (this.heroRig.root.parent !== this.vehicleRig.chassisPivot) {
        this.vehicleRig.chassisPivot.add(this.heroRig.root);
      }
      this.heroRig.root.position.set(sim.hero.localPos.x, sim.hero.localPos.y, sim.hero.localPos.z);
      this.heroRig.root.rotation.set(0, sim.hero.facing, 0);
      this.heroRig.updatePose(sim, animTime, isFpv);
    } else {
      if (this.heroRig.root.parent !== this.scene) this.scene.add(this.heroRig.root);
      this.heroRig.root.position.set(
        sim.vehicle.x + sim.hero.localPos.x,
        sim.hero.localPos.y,
        sim.vehicle.z + sim.hero.localPos.z,
      );
      this.heroRig.root.rotation.set(0, sim.hero.facing, 0);
      this.heroRig.updatePose(sim, animTime, isFpv);
    }

    // 4. Update Camera according to Phase & POV Mode (TPV vs FPV)
    this._updateCamera(sim, dt, animTime);

    // 5. Render & record real draw call count
    this.renderer.render(this.scene, this.camera);
    this.lastDrawCalls = this.renderer.info.render.calls;
  }

  _updateCamera(sim, dt, animTime) {
    const isPortrait = this.camera.aspect < 0.85;
    const vx = sim.vehicle.x;
    const vz = sim.vehicle.z;

    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();
    let desiredFov = isPortrait ? 72 : 64;
    let camRoll = 0;

    if (sim.phase === 'title') {
      // Showcase 3/4 view framing the entire crowded vehicle & hero cleanly above the bottom dock!
      const orbit = Math.sin(animTime * 0.42) * 0.32 + 0.82;
      const dist = isPortrait ? 6.8 : 5.45;
      desiredPos.set(
        vx - Math.sin(orbit) * dist,
        isPortrait ? 2.65 : 2.3,
        vz - Math.cos(orbit) * dist - 0.35,
      );
      desiredLook.set(vx - 0.25, 0.92, vz - 0.35);
      desiredFov = isPortrait ? 60 : 50;
    } else if (sim.phase === 'boarding') {
      // Close 3rd-person over-the-shoulder behind hero passenger (or FPV if toggled!)
      const hx = vx + sim.hero.localPos.x;
      const hy = sim.hero.localPos.y;
      const hz = vz + sim.hero.localPos.z;

      if (sim.cameraMode === 'fpv') {
        const eyeY = hy + (sim.hero.attachedSpotId ? 0.82 : 1.24);
        desiredPos.set(hx, eyeY, hz + 0.12);
        desiredLook.set(vx, 1.05, vz + 4.5);
        desiredFov = isPortrait ? 82 : 76;
      } else {
        const backDist = isPortrait ? 4.4 : 3.4;
        const heightAdd = isPortrait ? 2.1 : 1.75;
        desiredPos.set(hx * 0.72 - 0.35, hy + heightAdd, hz - backDist);
        desiredLook.set(vx * 0.7 + hx * 0.3, hy + 0.92, vz + 0.4);
        desiredFov = isPortrait ? 68 : 60;
      }
    } else if (sim.phase === 'riding') {
      const heroWorld = new THREE.Vector3(sim.hero.localPos.x, sim.hero.localPos.y, sim.hero.localPos.z);
      this.vehicleRig.chassisPivot.localToWorld(heroWorld);

      const speedRatio = Math.min(1, sim.vehicle.speed / 34);
      const duckOffset = sim.hero.ducked ? -0.44 : sim.hero.standing ? 0.42 : 0;

      if (sim.cameraMode === 'fpv') {
        // True 1st-Person Passenger POV! Eye-line looking past grabbing arms & hugged partner into traffic!
        const eyeY = heroWorld.y + 0.80 + duckOffset;
        desiredPos.set(heroWorld.x + sim.hero.lean * 0.14, eyeY, heroWorld.z - 0.18);
        desiredLook.set(
          vx + sim.hero.lean * 0.95,
          Math.max(0.75, eyeY - 0.30),
          vz + 16.0,
        );
        desiredFov = (isPortrait ? 86 : 80) + speedRatio * 8;
        camRoll = -sim.vehicle.chassisRoll * 0.55 - sim.hero.lean * 0.08;
      } else {
        // Close visceral 3rd-person Over-The-Shoulder Passenger POV!
        const backDist = isPortrait ? 3.55 : 2.75;
        const camH = (isPortrait ? 1.55 : 1.28) + duckOffset * 0.55;
        desiredPos.set(
          heroWorld.x * 0.72 + vx * 0.28 + sim.hero.lean * 0.25,
          heroWorld.y + camH,
          heroWorld.z - backDist,
        );
        desiredLook.set(
          vx + sim.hero.lean * 0.65,
          heroWorld.y + 0.88 + duckOffset * 0.35,
          vz + 14.0,
        );
        desiredFov = (isPortrait ? 72 : 64) + speedRatio * 10;
        camRoll = -sim.vehicle.chassisRoll * 0.32 - sim.hero.lean * 0.05;
      }
    } else if (sim.phase === 'results') {
      if (sim.outcome === 'wipeout') {
        const hw = sim.hero.wipeoutWorldPos;
        desiredPos.set(hw.x + 2.8, hw.y + 2.2, hw.z - 4.2);
        desiredLook.set(hw.x, hw.y + 0.4, hw.z);
      } else {
        desiredPos.set(vx + 3.0, 2.3, vz + 4.4);
        desiredLook.set(vx, 1.1, vz - 0.3);
      }
      desiredFov = isPortrait ? 64 : 56;
    }

    // Smooth camera follow (instant snap on FPV to avoid lagging through head!)
    const lerpSpeed = sim.cameraMode === 'fpv' && sim.phase === 'riding' ? 28 : 9.5;
    const t = Math.min(1, dt * lerpSpeed);
    this.camPos.lerp(desiredPos, t);
    this.camLook.lerp(desiredLook, t);

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    if (Math.abs(camRoll) > 0.001) {
      this.camera.rotation.z += camRoll;
    }

    if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
      this.camera.fov += (desiredFov - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.updateProjectionMatrix();
    }
  }
}
