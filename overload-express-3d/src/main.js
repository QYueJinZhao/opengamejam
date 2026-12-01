// 应用编排：菜单/选关 → 起点装车 → 驾驶 → 卸客折返 → 结算，串起核心会话与 3D/音效/HUD/输入。
import * as THREE from 'three';
import { createRenderer, createScene, applyZoneMood, CameraRig } from './render/scene.js';
import { loadGLBAssets } from './render/model_assets.js';
import { VehicleView } from './render/vehicle_view.js';
import { CrowdRenderer } from './render/passenger_rig.js';
import { StreetPool } from './render/street_pool.js';
import { TrackView } from './render/track_view.js';
import { Effects } from './render/effects.js';
import { SoundManager } from './audio/sound.js';
import { Hud } from './ui/hud.js';
import { Input } from './ui/input.js';
import { GameSession, STATE } from './core/game_state.js';
import { getLevel, ENDLESS } from './core/levels.js';
import { getVehicle } from './core/vehicles.js';
import { generateTrack } from './core/track_gen.js';
import {
  loadProfile,
  saveProfile,
  recordResult,
  purchaseCosmetic,
  resolvePaintColor,
  isEndlessUnlocked,
  isLevelUnlocked,
  isVehicleUnlocked,
  COSMETICS,
} from './core/profile.js';

const STEP = 1 / 60;
const ZONE_KEYS = { 1: 'market', 2: 'spice', 3: 'coast' };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _lm = new THREE.Matrix4();

const ACC_GEOMS = {};

class App {
  constructor(assets) {
    this.canvas = document.getElementById('game-canvas');
    this.uiRoot = document.getElementById('ui');
    this.renderer = createRenderer(this.canvas);
    this.ctx = createScene();
    this.scene = this.ctx.scene;
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 460);
    this.rig = new CameraRig(this.camera);
    this.vehicleView = new VehicleView(this.scene, assets.vehicles);
    this.crowd = new CrowdRenderer(this.scene, assets.track, assets.commuter);
    this.street = new StreetPool(this.scene, assets.street);
    this.trackView = new TrackView(this.scene, { ...assets.street, ...assets.track });
    this.effects = new Effects(this.scene, assets.track);

    this.profile = loadProfile(window.localStorage);
    this.selectedVehicle = this._validVehicle(this.profile.lastVehicle ?? 'escooter');
    this.sound = new SoundManager(this.profile.cosmetics.horn ?? 'classic');
    this.input = new Input(this.canvas);
    this.hud = new Hud(this.uiRoot, this._callbacks(), this.input);

    this.input.onSpecial = {
      pause: () => this.togglePause(),
      mute: () => this.toggleMute(),
      debug: () => {
        const on = this.vehicleView.toggleDebug();
        this.hud.toast(on ? 'F2 挂点调试：开' : 'F2 挂点调试：关');
      },
      horn: () => {
        if (this.session?.state === STATE.DRIVING && !this.paused) {
          this.sound.ensure();
          this.sound.horn();
        }
      },
      retry: () => {
        if (this.mode === 'results' && this.level) this.restartCurrent();
      },
      confirm: () => {
        if (this.session?.state === STATE.STATION) this.departNow();
      },
      loadDelta: (d) => {
        if (this.session?.state === STATE.STATION) this.setLoad(this.session.sim.count + d);
      },
      gesture: () => this.sound.ensure(),
    };

    this.session = null;
    this.mode = 'menu';
    this.level = null;
    this.vehicleDef = null;
    this.endless = false;
    this.paused = false;
    this.t = 0;
    this.menuT = 0;
    this.acc = 0;
    this.last = performance.now();
    this.lastInput = { steer: 0, jump: false, duck: false };
    this.hudTimer = 0;
    this.audioTimer = 0;
    this.dustTimer = 0;
    this.lastScream = -10;
    this.tumble = [];
    this.runners = [];
    this.queue = [];
    this.queueSeed = 1;
    this.items = [];
    this.pool = [];
    this.poolIdx = 0;

    if (window.matchMedia?.('(pointer: coarse)').matches) document.body.classList.add('touch');
    window.addEventListener('resize', () => this.onResize());

    this.previewLevel = getLevel(1);
    this.previewTrack = this._makeTrack(this.previewLevel);
    this.enterMenu(false);
    this.hud.setMuted(this.sound.muted);

    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
    window.__OE3D__ = this._testHooks();
  }

  _callbacks() {
    return {
      gesture: () => this.sound.ensure(),
      onPlay: () => {
        this.hud.showLevels(this.profile, this.selectedVehicle);
      },
      onToggleMute: () => this.toggleMute(),
      onStartLevel: (id, vehicleId) => this.startCampaign(id, vehicleId),
      onStartEndless: (vehicleId) => this.startEndless(vehicleId),
      onSelectVehicle: (id) => this.selectVehicle(id),
      onBuy: (cat, id) => this.buy(cat, id),
      onLoadDelta: (d) => this.setLoad((this.session?.sim.count ?? 0) + d),
      onLoadMax: () => this.setLoad(Infinity),
      onDepart: () => this.departNow(),
      onPause: () => this.togglePause(true),
      onResume: () => this.togglePause(false),
      onRestart: () => this.restartCurrent(),
      onQuit: () => this.enterMenu(true),
      onRetry: () => this.restartCurrent(),
      onNext: () => {
        const next = (this.session?.results?.levelId ?? 0) + 1;
        if (isLevelUnlocked(this.profile, next)) this.startCampaign(next, this.selectedVehicle);
      },
      onLevels: () => this.enterMenu(true),
    };
  }

  _makeTrack(level) {
    return generateTrack({
      seed: level.seed,
      length: level.length,
      laneCount: level.laneCount,
      difficulty: level.difficulty,
      features: level.features,
    });
  }

  _validVehicle(id) {
    const def = getVehicle(id);
    if (!isVehicleUnlocked(this.profile, def)) return 'escooter';
    return def.id;
  }

  selectVehicle(id) {
    const def = getVehicle(id);
    if (!isVehicleUnlocked(this.profile, def)) {
      this.hud.toast(`通关 S${def.unlockLevel - 1} 解锁 ${def.name}`, true);
      return;
    }
    this.selectedVehicle = id;
    this.profile.lastVehicle = id;
    saveProfile(this.profile, window.localStorage);
    this.hud.showLevels(this.profile, this.selectedVehicle);
    if (this.mode === 'menu') {
      this.vehicleView.setVehicle(def, resolvePaintColor(this.profile, def));
    }
  }

  buy(cat, id) {
    const res = purchaseCosmetic(this.profile, cat, id);
    if (!res.ok) {
      this.hud.toast(res.reason === 'coins' ? '金币不够，多跑几单吧' : '无法购买', true);
      return;
    }
    this.profile = res.profile;
    saveProfile(this.profile, window.localStorage);
    if (cat === 'horns') this.sound.setHorn(id);
    const item = COSMETICS[cat]?.find((i) => i.id === id);
    this.hud.toast(`已装备：${item?.name ?? id}`);
    this.hud.showLevels(this.profile, this.selectedVehicle);
    if (this.mode === 'menu') {
      const def = getVehicle(this.selectedVehicle);
      this.vehicleView.setVehicle(def, resolvePaintColor(this.profile, def));
    }
  }

  toggleMute() {
    this.sound.setMuted(!this.sound.muted);
    this.hud.setMuted(this.sound.muted);
  }

  enterMenu(showLevels = false) {
    this.session = null;
    this.mode = 'menu';
    this.paused = false;
    this.endless = false;
    this.level = null;
    this.tumble = [];
    this.runners = [];
    this.queue = [];
    this.hud.hidePause();
    this.sound.setEngine(false, 0, 0);
    this.trackView.dispose();
    this.trackView.group.visible = false;
    applyZoneMood(this.ctx, 'market');
    this.street.build(this.previewTrack, 'market');
    this.selectedVehicle = this._validVehicle(this.profile.lastVehicle ?? this.selectedVehicle);
    const def = getVehicle(this.selectedVehicle);
    this.vehicleView.setVehicle(def, resolvePaintColor(this.profile, def));
    this.vehicleView.setPose(this._idlePose(), 0);
    this.followSun(0, 0);
    this.menuT = 0;
    this.crowd.update([], 0);
    if (showLevels) this.hud.showLevels(this.profile, this.selectedVehicle);
    else this.hud.showTitle(this.profile);
  }

  _idlePose() {
    return { x: 0, y: 0, z: 0, speed: 0, steer: 0, suspension: 0, roll: 0, wheelie: 0, turbo: false };
  }

  startCampaign(id, vehicleId) {
    if (!isLevelUnlocked(this.profile, id)) {
      this.hud.toast('先通关前面的关卡', true);
      return;
    }
    const level = getLevel(id);
    this.beginSession(level, this._pickVehicle(vehicleId, level), false);
  }

  startEndless(vehicleId) {
    if (!isEndlessUnlocked(this.profile)) {
      this.hud.toast('累计通关 6 关后解锁无尽运送', true);
      return;
    }
    this.beginSession(ENDLESS, this._pickVehicle(vehicleId, ENDLESS), true);
  }

  _pickVehicle(vehicleId, level) {
    const tryDef = (id) => {
      const def = getVehicle(id);
      return isVehicleUnlocked(this.profile, def) ? def : null;
    };
    return (
      tryDef(vehicleId) ??
      tryDef(level?.recommendedVehicle) ??
      getVehicle('escooter')
    );
  }

  beginSession(level, vehicleDef, endless) {
    this.mode = 'run';
    this.paused = false;
    this.endless = endless;
    this.level = level;
    this.vehicleDef = vehicleDef;
    this.selectedVehicle = vehicleDef.id;
    this.tumble = [];
    this.runners = [];
    this.queue = [];
    this.queueIdentities = null;
    this.queueSeed = typeof level.id === 'number' ? level.id : 77;
    this.acc = 0;
    this.hudTimer = 0;
    this.hud.hidePause();
    this.trackView.dispose();
    this.trackView.group.visible = false;

    const zone = ZONE_KEYS[level.zone] ?? 'market';
    applyZoneMood(this.ctx, zone);
    this.street.build(this._makeTrack(level), zone);
    this.vehicleView.setVehicle(vehicleDef, resolvePaintColor(this.profile, vehicleDef));
    this.sound.setHorn(this.profile.cosmetics.horn ?? 'classic');
    this.sound.ensure();

    this.session = new GameSession({ level, vehicle: vehicleDef, endless, listeners: this._listeners() });
    this.refreshStation();
    const pose = this.session.getVehiclePose();
    this.vehicleView.setPose({ ...pose, steer: 0 }, 0);
    this.rig.snap(this._cameraPose(pose));
    this.followSun(0, 0);
  }

  _listeners() {
    return {
      onLoad: (d) => {
        if (!this.session) return;
        if (this.mode === 'run' && this.session.state === STATE.STATION) this.refreshStation();
        if (d?.count != null) {
          this.sound.countTick();
          if (d.count > 0) this.sound.suspensionCreak(d.count / Math.max(1, this.session.capacity));
        }
      },
      onDepart: (data) => {
        this.mode = 'run';
        this.trackView.build(data.track);
        this.trackView.group.visible = true;
        this.queue = [];
        this.queueIdentities = null;
        this.hud.showDriving();
        this.sound.depart();
        this.hudTimer = 0;
      },
      onArrive: (data) => {
        this.spawnRunners(data);
        this.hud.flash();
        this.hud.toast(
          data.endless
            ? `送达 ${data.survivors} 人 · 时间 +${Math.round(data.timeBonus)}s`
            : `第 ${data.trip} 趟送达 ${data.survivors} 人`,
        );
        this.sound.horn();
      },
      onReturn: () => {
        this.trackView.dispose();
        this.trackView.group.visible = false;
        this.tumble = [];
        this.runners = [];
        this.queue = [];
        this.queueIdentities = null;
        this.sound.whoosh();
        if (this.session?.state === STATE.STATION) {
          this.refreshStation();
          this.rig.snap(this._cameraPose(this.session.getVehiclePose()));
        }
      },
      onResults: (result) => this.handleResults(result),
      onDetach: (ev) => this.handleDetach(ev),
      onImpact: (ev) => this.handleImpact(ev),
      onPickup: (ev) => this.handlePickup(ev),
      onNearMiss: (ev) => {
        this.sound.whoosh();
        this.effects.nearMiss(ev.x, 0.8, ev.z);
        this.hud.float(`擦身！+${ev.gain}`, 'close');
      },
      onJump: () => this.sound.whoosh(),
      onLand: (ev) => {
        this.effects.dust(this.session?.x ?? 0, 0.12, (this.session?.z ?? 0) - 0.6);
        if ((ev.dropped ?? 0) > 0) this.hud.float(`落地 -${ev.dropped}`, 'bad');
      },
    };
  }

  refreshStation() {
    const s = this.session;
    if (!s || s.state !== STATE.STATION) return;
    const hud = s.getHud();
    const filledByTier = { 1: 0, 2: 0, 3: 0 };
    const maxByTier = { 1: 0, 2: 0, 3: 0 };
    for (const slot of s.sim.occupiedSlots()) filledByTier[slot.tier] += 1;
    for (const slot of s.vehicle.slots) maxByTier[slot.tier] += 1;
    this.hud.showStation({ level: this.level, vehicle: s.vehicle, hud, filledByTier, maxByTier });
    const outside = Math.min(10, Math.max(0, hud.passengersRemaining - hud.load));
    this._ensureQueue(outside);
  }

  _ensureQueue(n) {
    if (!this.queueIdentities) this.queueIdentities = [];
    while (this.queueIdentities.length < n) {
      const i = this.queueIdentities.length;
      this.queueIdentities.push(this._makeIdentity(4000 + i, i));
    }
    this.queue = this.queueIdentities.slice(0, n);
  }

  _makeIdentity(id, i, seed = this.queueSeed) {
    const accessories = ['helmet', 'cap', 'strawhat', 'backpack', 'briefcase', null];
    return {
      id,
      outfit: (seed * 3 + i * 5) % 6,
      accessory: accessories[(i + seed) % accessories.length],
      skin: (i + seed) % 4,
    };
  }

  setLoad(n) {
    const s = this.session;
    if (!s || s.state !== STATE.STATION) return;
    const max = Math.min(s.capacity, s.passengersRemaining);
    s.setLoadCount(clamp(Math.round(Number.isFinite(n) ? n : max), 0, max));
    this.refreshStation();
  }

  departNow() {
    const s = this.session;
    if (!s || s.state !== STATE.STATION) return false;
    if (s.sim.count === 0) {
      this.hud.toast('至少载一位乘客再发车', true);
      return false;
    }
    this.sound.ensure();
    const ok = s.depart();
    if (ok) {
      this.acc = 0;
      this.rig.snap(this._cameraPose(s.getVehiclePose()));
    }
    return ok;
  }

  restartCurrent() {
    if (!this.level) return;
    this.beginSession(this.level, this.vehicleDef, this.endless);
  }

  togglePause(force) {
    const s = this.session;
    if (!s || s.state !== STATE.DRIVING) return;
    const next = typeof force === 'boolean' ? force : !this.paused;
    if (next === this.paused) return;
    this.paused = next;
    if (next) {
      this.hud.showPause();
      this.sound.setEngine(false, 0, 0);
    } else {
      this.hud.hidePause();
      this.last = performance.now();
      this.acc = 0;
    }
  }

  handleResults(result) {
    this.mode = 'results';
    this.profile = recordResult(this.profile, result);
    saveProfile(this.profile, window.localStorage);
    const nextId =
      result.mode === 'campaign' && result.levelId < 18 && isLevelUnlocked(this.profile, result.levelId + 1)
        ? result.levelId + 1
        : null;
    this.hud.showResults(result, this.profile, nextId);
    this.sound.setEngine(false, 0, 0);
    this.sound.grade(result.grade ?? 'SS');
    this.hud.setMuted(this.sound.muted);
  }

  handleDetach(ev) {
    const p = ev.vehicle ?? { x: 0, y: 0, z: 0 };
    const lp = ev.localPos ?? [0, 1, 0];
    const identity = ev.identity ?? this._makeIdentity(7000 + this.tumble.length, this.tumble.length);
    const x = p.x + lp[0];
    const y = p.y + Math.max(0.35, lp[1]);
    const z = p.z + lp[2];
    const imp = ev.impulse ?? { x: 0, y: 2, z: 0 };
    this.tumble.push({
      identity,
      x,
      y,
      z,
      vx: imp.x + (Math.random() - 0.5) * 0.8,
      vy: imp.y,
      vz: imp.z + (ev.speed ?? 0) * 0.32,
      rx: 0,
      ry: 0,
      rz: 0,
      sx: (Math.random() - 0.5) * 9,
      sy: (Math.random() - 0.5) * 6,
      sz: (Math.random() - 0.5) * 9,
      life: 1.6,
      ground: y < 0.9,
    });
    if (this.tumble.length > 14) this.tumble.shift();
    const accessory = this._accessoryFor(identity);
    if (accessory) {
      this.effects.flyingAccessory(accessory, x, y + 1.1, z, imp.x * 0.8, imp.y + 0.8, imp.z + 1);
    }
    if (this.t - this.lastScream > 0.28) {
      this.sound.scream();
      this.lastScream = this.t;
    }
    this.hud.float(`甩飞 -1`, 'bad');
  }

  spawnRunners(data) {
    const z0 = this.session?.track?.length ?? this.session?.z ?? 0;
    const slots = data.slots ?? [];
    const count = Math.min(10, slots.length);
    for (let i = 0; i < count; i += 1) {
      const slot = slots[i];
      this.runners.push({
        identity: this._makeIdentity(8000 + i, i, (this.level?.id ?? 1) + i),
        x0: slot.localPos[0] * 0.7,
        z0: z0 + slot.localPos[2] - 1.2,
        x1: (Math.random() - 0.5) * 3.4,
        z1: z0 + 5 + i * 0.5,
        t: -i * 0.05,
      });
    }
  }

  handleImpact(ev) {
    const x = ev.x ?? this.session?.x ?? 0;
    const z = ev.z ?? this.session?.z ?? 0;
    if (ev.kind === 'smash') {
      this.effects.burst(x, 0.9, z, ev.type === 'cardboard' ? 'cardboard' : 'fruit');
      this.sound.crash('smash');
    } else if (ev.kind === 'cow') {
      this.effects.burst(x, 1.1, z, 'dust');
      this.sound.crash('cow');
    } else if (ev.kind === 'pedestrian') {
      this.sound.crash('ped');
      this.hud.toast('小心行人！', true);
    } else if (ev.kind === 'height') {
      this.sound.crash('sweep');
      this.hud.toast(`限高扫落 ${ev.dropped} 人`, true);
    } else if (ev.kind === 'bump') {
      this.effects.dust(x, 0.12, z);
      this.sound.crash('bump');
    } else {
      this.effects.burst(x, 0.8, z, 'dust');
      this.sound.crash(ev.kind);
    }
    if ((ev.dropped ?? 0) > 0) this.hud.flash();
  }

  handlePickup(ev) {
    if (ev.type === 'coin' || ev.type === 'bill') {
      this.sound.coin();
      this.effects.spark(ev.x, 1, ev.z);
      this.hud.float(`+${ev.value}`, 'coin');
    } else if (ev.type === 'turbo') {
      this.sound.turbo();
      this.hud.float('TURBO!', 'turbo');
    } else if (ev.type === 'time') {
      this.sound.pickup('time');
      this.hud.float(this.endless ? `+${ev.value}s` : `-${ev.value}s`, 'time');
    } else if (ev.type === 'hitchhiker') {
      this.sound.pickup('hitch');
      this.hud.toast('顺风客上车 +10');
    }
  }

  _cameraPose(pose) {
    const s = this.session;
    const env = s?.envelope ?? { halfWidthLeft: 0.6, halfWidthRight: 0.6, height: 2 };
    const laneCount = s?.track?.laneCount ?? s?.level?.laneCount ?? 3;
    const roadHalfWidth = s?.track?.roadHalfWidth ?? (laneCount * 3.2) / 2 + 0.8;
    return {
      x: pose.x,
      y: pose.y,
      z: pose.z,
      speed: pose.speed ?? 0,
      turbo: !!pose.turbo,
      lean: clamp((pose.roll ?? 0) * 2, -0.8, 0.8),
      halfWidthLeft: env.halfWidthLeft,
      halfWidthRight: env.halfWidthRight,
      height: env.height,
      roadHalfWidth,
      mode: s?.state === STATE.STATION ? 'station' : 'driving',
    };
  }

  followSun(x, z) {
    this.ctx.sun.position.set(x + 26, 38, z - 18);
    this.ctx.sun.target.position.set(x, 0, z);
    this.ctx.sun.target.updateMatrixWorld();
  }

  _loop(now) {
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.t += dt;

    if (this.session && !this.paused && this.mode !== 'results') {
      this.lastInput = this.session.state === STATE.DRIVING ? this.input.state() : { steer: 0, jump: false, duck: false };
      this.acc += dt;
      let steps = 0;
      while (this.acc >= STEP && steps < 5) {
        this.session.update(STEP, this.lastInput);
        this.acc -= STEP;
        steps += 1;
        if (this.session.state === STATE.RESULTS) break;
      }
    } else if (this.session) {
      this.lastInput = { steer: 0, jump: false, duck: false };
    }

    this.visual(dt);
    this.renderer.render(this.scene, this.camera);
    if (!this._ready) {
      this._ready = true;
      window.__GAME_READY__ = true;
    }
  }

  visual(dt) {
    const s = this.session;
    this.effects.update(dt);

    if (!s) {
      this.menuT += dt;
      const def = getVehicle(this.selectedVehicle);
      const cam = this.camera;
      const a = this.menuT * 0.22;
      cam.position.set(Math.sin(a) * 1.1 - 3.1, 2.35 + Math.sin(a * 0.7) * 0.14, -4.3 + Math.cos(a) * 0.65);
      cam.lookAt(0.55, 1.05, 3.0);
      if (Math.abs(cam.fov - 54) > 0.05) {
        cam.fov += (54 - cam.fov) * Math.min(1, dt * 4);
        cam.updateProjectionMatrix();
      }
      this.vehicleView.setPose(
        { ...this._idlePose(), suspension: def.maxCompress * 0.65, roll: Math.sin(this.menuT * 1.4) * 0.04 },
        dt,
      );
      this.crowd.update(this._buildTitleShowcase(def), dt);
      this.followSun(0, 0);
      return;
    }

    const pose = s.getVehiclePose();
    pose.steer = this.lastInput.steer;
    if (s.state === STATE.RETURN && s.track) {
      const k = pose.returnProgress;
      const ease = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      pose.z = lerp(s.track.length, 0, ease);
      pose.speed = 34;
    }
    this.vehicleView.setPose(pose, dt);
    this.rig.update(dt, this._cameraPose(pose));
    this.street.update(pose.z);
    if (s.shake > 0.01) this.rig.shake(s.shake * 0.55);
    this.followSun(pose.x, pose.z);

    const track = s.track;
    if (track && this.trackView.group.visible) {
      this.trackView.update(track, pose.z, this.t, dt);
    }

    const items = this._buildCrowd(track, pose, dt);
    this.crowd.update(items, dt);

    // 车尾扬尘与涡轮喷焰
    this.dustTimer -= dt;
    if (this.mode === 'run' && s.state === STATE.DRIVING && !this.paused && s.speed > 7 && this.dustTimer <= 0) {
      const rear = this.vehicleView.getRearWorld(new THREE.Vector3(), 0.14);
      if (s.turboTimer > 0) {
        this.effects.turboFlame(rear.x, 0.36, rear.z);
        this.dustTimer = 0.045;
      } else {
        this.effects.dust(rear.x, 0.1, rear.z);
        this.dustTimer = 0.1;
      }
    }

    this.audioTimer -= dt;
    if (this.audioTimer <= 0) {
      const active = !this.paused && (s.state === STATE.DRIVING || s.state === STATE.UNLOADING);
      this.sound.setEngine(active, s.speed, s.loadRatio);
      this.audioTimer = 0.14;
    }

    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      if (s.state === STATE.DRIVING || s.state === STATE.UNLOADING || s.state === STATE.RETURN) {
        this.hud.updateDriving(s.getHud());
      }
      this.hudTimer = 0.1;
    }
  }

  _poolItem() {
    const item = this.pool[this.poolIdx] ?? (this.pool[this.poolIdx] = { matrix: new THREE.Matrix4() });
    this.poolIdx += 1;
    item.pose = 'idle';
    item.identity = null;
    item.phase = 0;
    item.scale = 1;
    item.duck = 0;
    item.flag = 0;
    item.leanDir = 1;
    item.reach = 0;
    item.lean = 1;
    item.tumble = 0;
    item.groundShadow = false;
    this.items.push(item);
    return item;
  }

  _composeInto(m, x, y, z, rx, ry, rz, scale = 1) {
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _p.set(x, y, z);
    _s.set(scale, scale, scale);
    m.compose(_p, _q, _s);
  }

  _accessoryFor(identity) {
    const mode = this.profile.cosmetics.hat;
    if (mode === 'helmets') return 'helmet';
    if (mode === 'funny') return identity.id % 2 ? 'cap' : 'strawhat';
    return identity.accessory;
  }

  _buildTitleShowcase(def) {
    this.items.length = 0;
    this.poolIdx = 0;
    const chassis = this.vehicleView.getChassisMatrix();
    if (!chassis) return this.items;
    for (let i = 0; i < def.slots.length; i += 1) {
      const slot = def.slots[i];
      const id = this._makeIdentity(100 + i, i, 5);
      const anchor = this.vehicleView.getSlotAnchor(slot);
      _lm.compose(
        _p.set(...anchor.localPos),
        _q.setFromEuler(_e.set(0, anchor.faceYaw ?? 0, 0)),
        _s.set(1, 1, 1),
      );
      const item = this._poolItem();
      item.matrix.copy(chassis).multiply(_lm);
      item.pose = slot.basePose === 'anim_sit' ? 'sit' : slot.zone === 'roof' ? 'roof' : 'cling';
      item.identity = { ...id, accessory: this._accessoryFor(id) };
      item.phase = i * 0.45;
      item.scale = 0.94 + (i % 5) * 0.02;
      item.flag = slot.tier === 3 ? 0.18 + Math.sin(this.menuT * 2 + i) * 0.08 : 0;
      item.leanDir = slot.zone === 'left' ? 1 : -1;
      item.groundShadow = false;
    }
    return this.items;
  }

  _buildCrowd(track, pose, dt) {
    this.items.length = 0;
    this.poolIdx = 0;
    const s = this.session;
    if (!s) return this.items;

    // 骑乘乘客
    const chassis = this.vehicleView.getChassisMatrix();
    const riders = s.getRiders();
    let reachL = 0;
    let reachR = 0;
    if (track && s.state === STATE.DRIVING) {
      for (const e of track.entities) {
        if (e.kind !== 'pickup' || e.active === false) continue;
        const dz = e.z - s.z;
        if (dz < 0 || dz > 9) continue;
        const amount = 1 - dz / 9;
        if (e.x < s.x) reachL = Math.max(reachL, amount);
        else reachR = Math.max(reachR, amount);
      }
    }
    for (const { slot, identity } of riders) {
      if (!chassis) break;
      const id = identity ?? this._makeIdentity(9000, 0);
      const anchor = this.vehicleView.getSlotAnchor(slot);
      _lm.compose(
        _p.set(...anchor.localPos),
        _q.setFromEuler(_e.set(0, anchor.faceYaw ?? 0, 0)),
        _s.set(1, 1, 1),
      );
      const item = this._poolItem();
      item.matrix.copy(chassis).multiply(_lm);
      item.pose = slot.basePose === 'anim_sit' ? 'sit' : slot.zone === 'roof' ? 'roof' : 'cling';
      item.identity = { ...id, accessory: this._accessoryFor(id) };
      item.phase = (id.id ?? 0) * 0.37;
      item.scale = 0.94 + ((id.id ?? 0) % 5) * 0.02;
      item.duck = s.sim.ducking ? 0.9 : 0;
      item.flag = s.sim.flagAmount(slot.id);
      item.leanDir = slot.zone === 'left' ? 1 : -1;
      item.reach = slot.zone === 'left' ? reachL : slot.zone === 'right' ? reachR : 0;
      item.lean = slot.zone === 'left' ? -1 : 1;
      item.groundShadow = false;
    }

    if (s.state === STATE.STATION) {
      const halfRoad = s.track?.roadHalfWidth ?? (s.level.laneCount * 3.2) / 2 + 0.8;
      const baseX = halfRoad + 1.15;
      for (let i = 0; i < this.queue.length; i += 1) {
        const id = this.queue[i];
        const item = this._poolItem();
        const lane = i % 2;
        this._composeInto(
          item.matrix,
          baseX + lane * 0.65,
          0.12,
          -0.9 - (i >> 1) * 0.72,
          0,
          -Math.PI / 2,
          0,
          0.96 + (i % 3) * 0.02,
        );
        item.pose = 'idle';
        item.identity = { ...id, accessory: this._accessoryFor(id) };
        item.phase = i * 0.9;
        item.groundShadow = true;
      }
    }

    // 行人 / 搭车客
    if (track && (s.state === STATE.DRIVING || s.state === STATE.UNLOADING)) {
      for (const e of track.entities) {
        if (e.active === false) continue;
        const dz = Math.abs(e.z - s.z);
        if (dz > 120) continue;
        if (e.type === 'pedestrian') {
          const crossing = e.state === 'crossing' || e.state === 'flee';
          const item = this._poolItem();
          const yaw = crossing ? (e.crossDir > 0 ? Math.PI / 2 : -Math.PI / 2) : e.x < 0 ? Math.PI / 2 : -Math.PI / 2;
          this._composeInto(item.matrix, e.x, 0, e.z, 0, yaw, 0);
          item.pose = crossing ? 'run' : 'idle';
          item.identity = {
            id: 3000 + e.id,
            outfit: e.id % 6,
            skin: e.id % 4,
            accessory: null,
          };
          item.phase = e.id * 0.51;
          item.groundShadow = true;
        } else if (e.type === 'hitchhiker') {
          const item = this._poolItem();
          const yaw = e.side < 0 ? Math.PI / 2 : -Math.PI / 2;
          this._composeInto(item.matrix, e.x, 0, e.z, 0, yaw, 0);
          item.pose = 'idle';
          const id = this._makeIdentity(6000 + e.id, e.id, 3);
          item.identity = { ...id, accessory: this._accessoryFor(id) };
          item.phase = e.id * 0.7;
          item.groundShadow = true;
        }
      }
    }

    // 甩飞乘客翻滚
    for (let i = this.tumble.length - 1; i >= 0; i -= 1) {
      const t = this.tumble[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.tumble.splice(i, 1);
        continue;
      }
      t.vy -= 17 * dt;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.z += t.vz * dt;
      t.rx += t.sx * dt;
      t.ry += t.sy * dt;
      t.rz += t.sz * dt;
      if (t.y < 0.1) {
        t.y = 0.1;
        t.vy = Math.abs(t.vy) * 0.28;
        t.vx *= 0.82;
        t.vz *= 0.82;
        t.sx *= 0.7;
        t.sz *= 0.7;
        t.ground = true;
      } else if (t.y > 0.6) {
        t.ground = false;
      }
      const item = this._poolItem();
      this._composeInto(item.matrix, t.x, t.y, t.z, t.rx, t.ry, t.rz);
      item.pose = 'tumble';
      item.identity = { ...t.identity, accessory: null };
      item.phase = (t.identity?.id ?? 0) * 0.3;
      item.tumble = clamp(1 - t.life / 1.6, 0.1, 1);
      item.groundShadow = t.ground;
    }

    // 到站后冲向终点的人群
    for (let i = this.runners.length - 1; i >= 0; i -= 1) {
      const r = this.runners[i];
      r.t += dt;
      if (r.t < 0) continue;
      if (r.t > 1.5) {
        this.runners.splice(i, 1);
        continue;
      }
      const k = clamp(r.t / 1.1, 0, 1);
      const x = lerp(r.x0, r.x1, k);
      const z = lerp(r.z0, r.z1, k);
      const item = this._poolItem();
      this._composeInto(item.matrix, x, 0, z, 0, 0, 0);
      item.pose = 'run';
      item.identity = { ...r.identity, accessory: this._accessoryFor(r.identity) };
      item.phase = i * 0.63;
      item.groundShadow = true;
    }

    return this.items;
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _testHooks() {
    return {
      app: this,
      startLevel: (id, vehicleId) => this.startCampaign(id, vehicleId ?? this.selectedVehicle),
      startEndless: (vehicleId) => this.startEndless(vehicleId ?? this.selectedVehicle),
      setLoad: (n) => this.setLoad(n),
      depart: () => this.departNow(),
      arriveNow: () => {
        if (this.session?.state === STATE.DRIVING) this.session._arrive();
      },
      finishNow: () => {
        if (this.session && this.session.state !== STATE.RESULTS) this.session._finish();
      },
      state: () => ({
        mode: this.mode,
        paused: this.paused,
        ready: !!this._ready,
        session: this.session
          ? {
              state: this.session.state,
              z: this.session.z,
              x: this.session.x,
              speed: this.session.speed,
              load: this.session.sim.count,
              remaining: this.session.passengersRemaining,
              delivered: this.session.delivered,
              dropped: this.session.dropped,
              coins: this.session.coins,
              elapsed: this.session.elapsed,
            }
          : null,
        profile: { coins: this.profile.coins, maxCompleted: this.profile.maxCompleted, levels: this.profile.levels },
      }),
      info: () => ({
        calls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        geometries: this.renderer.info.memory.geometries,
        textures: this.renderer.info.memory.textures,
      }),
      breakdown: () => {
        this.renderer.render(this.scene, this.camera);
        const base = this.renderer.info.render.calls;
        const out = [];
        for (const child of this.scene.children) {
          if (!child.visible) continue;
          child.visible = false;
          this.renderer.render(this.scene, this.camera);
          const calls = this.renderer.info.render.calls;
          child.visible = true;
          out.push({ name: child.name || child.type, calls: base - calls });
        }
        this.renderer.render(this.scene, this.camera);
        return { base, out };
      },
      setVirtual: (key, on) => this.input.setVirtual(key, !!on),
      steerButton: (dir, on) => this.input.setSteerButton(dir, !!on),
      pulseJump: () => this.input.pulseJump(),
    };
  }
}

const app = loadGLBAssets().then((assets) => new App(assets));
export default app;
