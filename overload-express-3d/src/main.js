// 应用编排：菜单/选关 → 起点装车 → 驾驶 → 卸客折返 → 结算，串起核心会话与纯基础图形 3D/音效/HUD/输入。
import * as THREE from 'three';
import { createRenderer, createScene, applyZoneMood, CameraRig } from './render/scene.js';
import { VehicleView } from './render/vehicle_view.js';
import { CrowdRenderer } from './render/passenger_rig.js';
import { StreetPool } from './render/street_pool.js';
import { TrackView } from './render/track_view.js';
import { Effects } from './render/effects.js';
import { SoundManager } from './audio/sound.js';
import { Hud } from './ui/hud.js';
import { Input } from './ui/input.js';
import { StationViewport } from './ui/station_viewport.js';
import { ActionBoarder } from './ui/action_boarder.js';
import { GameSession, STATE } from './core/game_state.js';
import { encodeChallengeQuery, parseChallengeQuery, buildChallengeShareText } from './core/comedy_systems.js';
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
const FALL_LABELS = {
  centrifugal: '🌀 急甩尾甩飞',
  slip: '🍌 打滑甩飞',
  side: '💥 侧面刮飞',
  forward: '💥 追尾甩飞',
  height: '📏 超高撞限高',
  vertical: '🪨 重落地弹飞',
  cow: '🐄 神牛顶飞',
  chain: '🪂 底座掉了带飞',
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _lm = new THREE.Matrix4();
const DRIVER_IDENTITY = { id: 0, outfit: 0, skin: 2, accessory: null, isDriver: true };

class App {
  constructor(profile) {
    this.canvas = document.getElementById('game-canvas');
    this.uiRoot = document.getElementById('ui');
    this.renderer = createRenderer(this.canvas);
    this.ctx = createScene();
    this.scene = this.ctx.scene;
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 460);
    this.rig = new CameraRig(this.camera);
    this.vehicleView = new VehicleView(this.scene);
    this.crowd = new CrowdRenderer(this.scene, this.camera);
    this.street = new StreetPool(this.scene);
    this.trackView = new TrackView(this.scene, this.camera);
    this.effects = new Effects(this.scene);

    this.profile = profile ?? loadProfile(window.localStorage);
    this.selectedVehicle = this._validVehicle(this.profile.lastVehicle ?? 'escooter');
    this.sound = new SoundManager(this.profile.cosmetics.horn ?? 'classic');
    this.input = new Input(this.canvas);
    this.hud = new Hud(this.uiRoot, this._callbacks(), this.input);

    this.input.onSpecial = {
      stationKey: (event) => this.stationEditor.key(event),
      pause: () => this.togglePause(),
      mute: () => this.toggleMute(),
      debug: () => {
        const on = this.vehicleView.toggleDebug();
        this.hud.toast(on ? 'F2 挂点调试：开' : 'F2 挂点调试：关');
      },
      horn: () => {
        if (this.session?.state === STATE.DRIVING && !this.paused) {
          this._triggerManualHorn();
        }
      },
      rotateOrRetry: () => {
        if (this.session?.state === STATE.STATION) this.rotateSelectedYaw();
        else if (this.mode === 'results' && this.level) this.restartCurrent();
      },
      nudge: (dx, dy, dz) => {
        if (this.session?.state === STATE.STATION && this.selectedSlotId) {
          this.nudgeSelectedOffset(dx, dy, dz);
        }
      },
      removeSelected: () => {
        if (this.session?.state === STATE.STATION) this.removeSelectedSlot();
      },
      confirm: () => {
        if (this.session?.state === STATE.STATION) this.departNow();
        else if (this.session?.state === STATE.UNLOADING) this.skipUnloadNow();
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

    // 站台 3D 自由摆位（含放置预设笔刷：位置倾向/姿势/朝向、换位模式与对齐方式）与高光拍照状态
    this.selectedSlotId = null;
    this.moveMode = false;
    this.placeBrush = { pose: 'auto', yaw: 'auto', posBias: 'click' };
    this.slotPop = new Map(); // slotId -> 弹性落位缩放余时(s)
    this.hitstopTimer = 0;
    this.hitstopCooldown = 0;
    this.wobbleAnim = null;
    this.tripPhotos = [];
    this.bestPhoto = null;
    this.pendingPhoto = null;
    this.photoCanvas = document.createElement('canvas');
    this.photoCanvas.width = 420;
    this.photoCanvas.height = 260;
    this.stationEditor = new StationViewport(this);
    this.actionBoarder = new ActionBoarder(this);

    if (window.matchMedia?.('(pointer: coarse)').matches) document.body.classList.add('touch');
    window.addEventListener('resize', () => this.onResize());

    this.previewLevel = getLevel(1);
    this.previewTrack = this._makeTrack(this.previewLevel);
    this.incomingChallenge = parseChallengeQuery(window.location.search);
    this.enterMenu(false);
    if (this.incomingChallenge) this.hud.showChallengeBanner(this.incomingChallenge);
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
      onAcceptChallenge: async (challenge) => {
        if (!challenge) return;
        const level = getLevel(challenge.levelId);
        const vehicle = getVehicle(challenge.vehicleId);
        if (await this._launchSession(level, vehicle, false)) {
          this.hud.showChallengeBanner(null);
          this.hud.toast(`🔥 已接战书！同车飙 S${level.id}，冲线比比谁人多！`);
        }
      },
      onToggleMute: () => this.toggleMute(),
      onStartLevel: (id, vehicleId) => this.startCampaign(id, vehicleId),
      onStartEndless: (vehicleId) => this.startEndless(vehicleId),
      onSelectVehicle: (id) => this.selectVehicle(id),
      onBuy: (cat, id) => this.buy(cat, id),
      onLoadDelta: (d) => this.setLoad((this.session?.sim.count ?? 0) + d),
      onLoadClear: () => this.clearLoad(),
      onLoadSafe: () => this.loadSafePreset(),
      onLoadLast: () => this.applyLastLayout(),
      onLoadMax: () => this.setLoad(Infinity),
      onWobbleTest: () => this._runWobbleTest(),
      onCyclePose: () => this.cycleSelectedPose(),
      onSetPose: (pose) => this.setSelectedPose(pose),
      onRotateYaw: () => this.rotateSelectedYaw(),
      onSetYaw: (yaw) => this.setSelectedYaw(yaw),
      onNudge: (dx, dy, dz) => this.nudgeSelectedOffset(dx, dy, dz),
      onResetOffset: () => this.resetSelectedOffset(),
      onToggleMove: () => this.toggleMoveMode(),
      onSetBrushPose: (pose) => this.setPlaceBrush({ pose }),
      onSetBrushYaw: (yaw) => this.setPlaceBrush({ yaw }),
      onSetBrushPosBias: (posBias) => this.setPlaceBrush({ posBias }),
      onEditorTool: (mode) => this.stationEditor.tool(mode),
      onEditorSnap: () => this.stationEditor.toggleSnap(),
      onEditorUndo: () => this.stationEditor.undo(),
      onEditorRedo: () => this.stationEditor.redo(),
      onEditorHug: () => this.snapSelectedToHug(),
      onToggleActionBoard: () => this.actionBoarder.toggle(),
      onActionJump: () => this.actionBoarder.jump(),
      onActionCommit: () => this.actionBoarder.commitBoard(),
      onActionPose: (pose) => this.actionBoarder.setPose(pose),
      onEditorCamera: (action) => this.stationEditor.cameraAction(action),
      onInspectorResize: () => this.stationEditor.frameInspector(),
      onEditorCompare: () => this.stationEditor.compare(),
      onEditorSelect: (id) => this.selectSlotById(id),
      onSetAlignMode: (mode) => this.setAlignMode(mode),
      onSetPhysicsMode: (mode) => this.setPhysicsMode(mode),
      onRemoveSelected: () => this.removeSelectedSlot(),
      onSkipUnload: () => this.skipUnloadNow(),
      onSavePoster: (photo) => this.hud.downloadPoster(photo),
      onCopyChallenge: () => this._copyChallengeShare(),
      onDepart: () => this.departNow(),
      onManualHorn: () => this._triggerManualHorn(),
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
    this.stationEditor.reset();
    this.session = null;
    this.mode = 'menu';
    this.paused = false;
    this.endless = false;
    this.level = null;
    this.selectedSlotId = null;
    this.wobbleAnim = null;
    this.tripPhotos = [];
    this.bestPhoto = null;
    this.pendingPhoto = null;
    this.input.stationMode = false;
    this.tumble = [];
    this.runners = [];
    this.queue = [];
    this.hud.hidePause();
    this.hud.hideArrivalPhoto();
    this.sound.setEngine(false, 0, 0);
    this.trackView.dispose();
    this.trackView.group.visible = false;
    applyZoneMood(this.ctx, 'market');
    this.street.build(this.previewTrack, 'market');
    this.selectedVehicle = this._validVehicle(this.profile.lastVehicle ?? this.selectedVehicle);
    const def = getVehicle(this.selectedVehicle);
    this.vehicleView.setVehicle(def, resolvePaintColor(this.profile, def));
    this.vehicleView.updateStationMarkers(null, null, false, 0);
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
      return Promise.resolve(false);
    }
    const level = getLevel(id);
    return this._launchSession(level, this._pickVehicle(vehicleId, level), false);
  }

  startEndless(vehicleId) {
    if (!isEndlessUnlocked(this.profile)) {
      this.hud.toast('累计通关 6 关后解锁无尽运送', true);
      return Promise.resolve(false);
    }
    return this._launchSession(ENDLESS, this._pickVehicle(vehicleId, ENDLESS), true);
  }

  _launchSession(level, vehicleDef, endless) {
    this.beginSession(level, vehicleDef, endless);
    return Promise.resolve(true);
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
    this.stationEditor.reset();
    this.actionBoarder?.exit();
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
    this.selectedSlotId = null;
    this.moveMode = false;
    this.wobbleAnim = null;
    this.tripPhotos = [];
    this.bestPhoto = null;
    this.pendingPhoto = null;
    this.input.stationMode = true;
    this.queueSeed = typeof level.id === 'number' ? level.id : 77;
    this.acc = 0;
    this.hudTimer = 0;
    this.hud.hidePause();
    this.hud.hideArrivalPhoto();
    this.trackView.dispose();
    this.trackView.group.visible = false;

    const zone = ZONE_KEYS[level.zone] ?? 'market';
    applyZoneMood(this.ctx, zone);
    this.street.build(this._makeTrack(level), zone);
    this.vehicleView.setVehicle(vehicleDef, resolvePaintColor(this.profile, vehicleDef));
    this.sound.setHorn(this.profile.cosmetics.horn ?? 'classic');
    this.sound.ensure();

    this.session = new GameSession({
      level,
      vehicle: vehicleDef,
      endless,
      physicsMode: this.profile.physicsMode ?? 'physics',
      listeners: this._listeners(),
    });
    this.refreshStation();
    const pose = this.session.getVehiclePose();
    this.vehicleView.setPose({ ...pose, steer: 0 }, 0);
    this.rig.snap(this._cameraPose(pose));
    this.followSun(0, 0);
  }

  _listeners() {
    let lastEquip = '';
    return {
      onLoad: (e) => {
        if (!this.session || this.stationEditor.groupStart) return;
        if (this.session.state === STATE.STATION) {
          if (this.mode === 'run') this.refreshStation();
          const equip = e?.equip ?? e?.quip ?? '';
          if (equip !== lastEquip) {
            lastEquip = equip;
            this.sound.comicPop();
          }
        }
        if (e?.count != null) {
          this.sound.countTick();
          if (e.count > 0) this.sound.suspensionCreak(e.count / Math.max(1, this.session.capacity));
        }
      },
      onDepart: (data) => {
        this.stationEditor.reset();
        this.mode = 'run';
        this.wobbleAnim = null;
        this.selectedSlotId = null;
        this.moveMode = false;
        this.input.stationMode = false;
        this.vehicleView.updateStationMarkers(null, null, false, 0);
        this.trackView.build(data.track);
        this.trackView.group.visible = true;
        this.queue = [];
        this.queueIdentities = null;
        this.hud.hideArrivalPhoto();
        this.hud.showDriving();
        this.sound.depart();
        if (this.session?.physicsMode === 'physics') {
          // 发车瞬间开启物理模拟：触发避震落座吱呀与轻微起步震感
          this.sound.suspensionCreak(this.session.loadRatio);
          this.rig.shake(0.18 + this.session.loadRatio * 0.14);
        }
        this.hudTimer = 0;
      },
      onArrive: (data) => {
        // 冲线先顿帧抓拍英雄特写 + 满屏礼花彩带，再弹出拍立得与爆米花卸客
        this.pendingPhoto = data;
        this.hud.flash();
        this.sound.shutter();
        this.sound.horn();
        if (this.session) {
          const p = this.session.getVehiclePose();
          if (data.survivors > 0) this.effects.confetti(p.x, p.y, p.z);
          this.rig.snap(this._cameraPose(p));
        }
      },
      onUnloadPop: (data) => {
        this.spawnRunners(data);
        const a = data.arrival;
        if (a) {
          this.hud.toast(
            this.endless
              ? `送达 ${a.survivors} 人 · 时间 +${Math.round(8 + a.deliveryCredit * 2.5)}s`
              : `第 ${a.trip} 趟送达 ${a.survivors} 人`,
          );
        }
      },
      onBungeeSave: () => {
        this.sound.bungeeSnap();
        this.hud.flash();
        this.hud.float('🪢 绑绳护盾挡住了！', 'turbo');
        if (this.session) this.effects.burst(this.session.x, 1.0, this.session.z, 'coin');
      },
      onReturn: () => {
        this.stationEditor.reset();
        this.trackView.dispose();
        this.trackView.group.visible = false;
        this.tumble = [];
        this.runners = [];
        this.queue = [];
        this.queueIdentities = null;
        this.selectedSlotId = null;
        this.moveMode = false;
        this.input.stationMode = true;
        this.hud.hideArrivalPhoto();
        this.sound.whoosh();
        if (this.session?.state === STATE.STATION) {
          this.refreshStation();
          this.rig.snap(this._cameraPose(this.session.getVehiclePose()));
        }
      },
      onResults: (result) => this.handleResults(result),
      onDetach: (ev) => this.handleDetach(ev),
      onGripDanger: () => {
        this.passengerScream();
        this.hudTimer = 0;
      },
      onGripRescue: ({ coins }) => {
        this.hudTimer = 0;
        this.sound.closeDuckChime();
        this.hud.showStuntBanner(`🫶 惊险捞回！+${coins}`, 'stunt');
      },
      onChainWarning: () => this.passengerScream(),
      onImpact: (ev) => this.handleImpact(ev),
      onPickup: (ev) => this.handlePickup(ev),
      onNearMiss: (ev) => {
        this.sound.whoosh();
        this.sound.nearMissChime(ev.combo ?? 1);
        this.effects.nearMiss(ev.x, 0.8, ev.z);
        const comboTag = (ev.combo ?? 1) > 1 ? ` ×${ev.combo}` : '';
        this.hud.float(`擦身${comboTag}！+${ev.gain}`, 'close');
      },
      onCloseDuck: (ev) => {
        this.sound.closeDuckChime();
        this.effects.spark(ev.x, 1.4, ev.z);
        this.hud.float(`惊险钻杆！+${ev.bonus}`, 'turbo');
      },
      onStunt: (e) => {
        this.sound.stuntFanfare();
        if (e.kind === 'cow_bullfighter') this.sound.cowMoo();
        if (e.kind === 'spicy_eruption') this.sound.spicyTurbo();
        this.hud.showStuntBanner(`${e.label} +${e.coins}`, e.kind === 'spicy_eruption' ? 'spicy' : 'stunt');
        this.effects.nearMiss(e.x, 0.9, e.z);
        this.rig.shake(0.24);
      },
      onDareComplete: (dare) => {
        this.sound.dareComplete();
        this.hud.showStuntBanner(`🏆 悬赏达成：${dare.title} +${dare.reward}币`, 'dare');
        this.effects.confetti(this.session.x, this.session.y + 0.4, this.session.z);
      },
      onRichTip: (e) => {
        this.sound.coin();
        this.hud.float(`💸 +${e.coins}`, 'small');
        this.effects.spark(e.x, 1.0, e.z);
      },
      onRichDrop: (e) => {
        this.hud.toast('💸 暴发户飞走啦，满地撒币！');
        this.effects.spark(e.x, 1.2, e.z);
      },
      onJump: () => this.sound.whoosh(),
      onLand: (ev) => {
        this.effects.dust(this.session?.x ?? 0, 0.12, (this.session?.z ?? 0) - 0.6);
        this.rig.landingJolt(ev.speed ?? 4);
        this.crowd.land(ev.speed ?? 4);
      },
    };
  }

  refreshStation() {
    const s = this.session;
    if (!s || s.state !== STATE.STATION) return;
    if (this.selectedSlotId && !s.sim.isOccupied(this.selectedSlotId)) {
      this.selectedSlotId = null;
      this.moveMode = false;
    }
    const currentHud = s.getHud();
    const editor = this.stationEditor;
    editor.observe(s, currentHud);
    const shown = editor.comparing ? editor.previous : editor.current;
    const hud = editor.comparing ? shown.hud : currentHud;
    const filledByTier = { 1: 0, 2: 0, 3: 0 };
    const maxByTier = { 1: 0, 2: 0, 3: 0 };
    for (const { slot } of shown.riders) filledByTier[slot.tier] += 1;
    for (const slot of s.vehicle.slots) maxByTier[slot.tier] += 1;
    const selected = shown.riders.find(rider => rider.slot.id === this.selectedSlotId) ?? null;
    editor.updateManipulator(this.vehicleView, s.sim, this.selectedSlotId, !editor.comparing && !this.moveMode);
    this.hud.showStation({
      level: this.level,
      vehicle: s.vehicle,
      hud,
      filledByTier,
      maxByTier,
      selected,
      editor: {
        ...editor.view(),
        actionActive: this.actionBoarder.active,
        actionCue: this.actionBoarder.hudCue(),
        actionPose: this.actionBoarder.pose,
        actionHugLabel: this.actionBoarder.nearHugLabel,
      },
      brush: this.placeBrush,
      moveMode: this.moveMode,
    });
    const outside = Math.min(10, Math.max(0, hud.passengersRemaining - hud.load));
    this._ensureQueue(outside);
  }

  _runWobbleTest() {
    if (this.session?.state !== STATE.STATION) return;
    const preview = this.session.getWobblePreview();
    if (this.session.loadCount > 0) this.sound.wobbleCreak();
    else this.sound.comicPop();
    this.wobbleAnim = { timer: 1.2, duration: 1.2, ...preview };
    this.refreshStation();
    return preview;
  }

  stationClick(target) {
    if (this.stationEditor.comparing) return;
    if (target?.kind === 'driver') {
      this.hud.toast('驾驶位 · 司机已就座');
      return;
    }
    if (!target) {
      this.selectedSlotId = null;
      this.moveMode = false;
      this.refreshStation();
      return;
    }
    if (this.moveMode && this.selectedSlotId) {
      if ((target.kind === 'occupied' || target.kind === 'slot') && target.slotId !== this.selectedSlotId) {
        this.moveSelectedTo(target.slotId);
        return;
      }
      if (target.kind === 'surface') {
        const curSlot = this.session.sim.slotMap.get(this.selectedSlotId);
        if (curSlot) {
          const dx = target.localPos[0] - curSlot.localPos[0];
          const dy = target.localPos[1] - curSlot.localPos[1];
          const dz = target.localPos[2] - curSlot.localPos[2];
          const res = this.session.sim.resolveNonOverlappingOffset(this.selectedSlotId, [dx, dy, dz]);
          if (res.ok) {
            this.session.setSlotConfig(this.selectedSlotId, { offset: res.offset });
            this.moveMode = false;
            this.sound.poseClick();
            this.hud.toast('已移至点击位置');
            this.refreshStation();
          }
        }
        return;
      }
    }
    if (target.kind === 'occupied') {
      this.selectedSlotId = target.slotId;
      this.moveMode = false;
      this.sound.poseClick();
      this.refreshStation();
    } else if (target.kind === 'slot') {
      this.placeSlotById(target.slotId);
    } else if (target.kind === 'surface') {
      this.placeAtLocalPos(target.localPos);
    }
  }

  setPlaceBrush({ pose, yaw, posBias } = {}) {
    if (pose !== undefined) this.placeBrush.pose = pose;
    if (yaw !== undefined) this.placeBrush.yaw = yaw === 'auto' ? 'auto' : Number(yaw);
    if (posBias !== undefined) this.placeBrush.posBias = posBias;
    this.sound.poseClick();
    if (this.session?.state === STATE.STATION) this.refreshStation();
  }

  _brushOffsetForSlot(slot) {
    if (this.placeBrush.posBias === 'left') return [-0.24, 0, 0];
    if (this.placeBrush.posBias === 'right') return [0.24, 0, 0];
    if (this.placeBrush.posBias === 'center' && slot) return [-slot.localPos[0], 0, 0];
    return [0, 0, 0];
  }

  _triggerSlotPop(slotId, withBurst = true) {
    if (!slotId || !this.session) return;
    this.slotPop.set(slotId, 0.22);
    if (!withBurst) return;
    const slot = this.session.sim.slotMap.get(slotId);
    if (slot) {
      const anchor = this.vehicleView.getSlotAnchor(slot);
      const [ox, oy, oz] = this.session.sim.getPlacement(slotId).offset ?? [0, 0, 0];
      this.effects.placePop(
        this.session.x + anchor.localPos[0] + ox,
        this.session.y + anchor.localPos[1] + oy,
        this.session.z + anchor.localPos[2] + oz,
      );
    }
  }

  setAlignMode(mode) {
    const s = this.session;
    if (!s || s.state !== STATE.STATION) return null;
    const res = s.setAlignMode(mode);
    for (const slot of s.sim.occupiedSlots()) this.slotPop.set(slot.id, 0.2);
    this.sound.poseClick();
    const names = { free: '自由防重叠', grid: '网格对齐', center: '中轴对齐', symmetry: '左右对称', compact: '紧凑排列' };
    this.hud.toast(`已切换「${names[mode] ?? mode}」（0 重叠）`);
    this.refreshStation();
    return res;
  }

  placeAtLocalPos(localPos, config = {}) {
    const s = this.session;
    if (!s || s.state !== STATE.STATION) return false;
    const biased = [...localPos];
    if (this.placeBrush.posBias === 'left') biased[0] -= 0.24;
    else if (this.placeBrush.posBias === 'right') biased[0] += 0.24;
    else if (this.placeBrush.posBias === 'center') biased[0] = 0;
    const resolved = {
      ...(this.placeBrush.pose !== 'auto' ? { pose: this.placeBrush.pose } : {}),
      ...(this.placeBrush.yaw !== 'auto' ? { yaw: this.placeBrush.yaw } : {}),
      ...config,
    };
    const res = s.placeAtLocalPos(biased, resolved);
    if (!res.ok) {
      if (res.reason === 'no_passengers') this.hud.toast('站台所有待送乘客已全部上车', true);
      else this.hud.toast('当前载具已无可用空位', true);
      return false;
    }
    this.selectedSlotId = res.slot.id;
    this.moveMode = false;
    this._triggerSlotPop(res.slot.id);
    this.refreshStation();
    return true;
  }

  setPhysicsMode(mode) {
    const next = mode === 'static' ? 'static' : 'physics';
    this.profile.physicsMode = next;
    saveProfile(this.profile, window.localStorage);
    if (this.session) this.session.setPhysicsMode(next);
    this.sound.poseClick();
    this.hud.toast(next === 'physics' ? '物理模拟：发车开车时开启真实动力学' : '非模拟模式：稳态行驶不侧倾甩飞');
    if (this.session?.state === STATE.STATION) this.refreshStation();
  }

  placeSlotById(slotId, config = {}) {
    const s = this.session;
    if (!s || s.state !== STATE.STATION) return false;
    const slotDef = s.sim.slotMap.get(slotId);
    const brushOffset = this.placeBrush.posBias !== 'click' ? this._brushOffsetForSlot(slotDef) : undefined;
    const resolved = {
      ...(this.placeBrush.pose !== 'auto' ? { pose: this.placeBrush.pose } : {}),
      ...(this.placeBrush.yaw !== 'auto' ? { yaw: this.placeBrush.yaw } : {}),
      ...(brushOffset ? { offset: brushOffset } : {}),
      ...config,
    };
    const res = s.placeSlot(slotId, resolved);
    if (!res.ok) {
      if (res.reason === 'need_parent') this.hud.toast('需先放下方支撑位的乘客', true);
      else if (res.reason === 'parent_pose_blocked') this.hud.toast('支撑位处于趴伏/站立，切回坐姿或抱挂才能背人', true);
      else if (res.reason === 'no_passengers') this.hud.toast('站台所有待送乘客已全部上车', true);
      return false;
    }
    this.selectedSlotId = slotId;
    this.moveMode = false;
    this._triggerSlotPop(slotId);
    this.refreshStation();
    return true;
  }

  selectSlotById(slotId) {
    const s = this.session;
    if (!s || s.state !== STATE.STATION || !s.sim.isOccupied(slotId)) return false;
    this.selectedSlotId = slotId;
    this.moveMode = false;
    this._triggerSlotPop(slotId, false);
    this.refreshStation();
    return true;
  }

  setSelectedPose(pose) {
    const s = this.session;
    if (!s || s.state !== STATE.STATION || !this.selectedSlotId) return false;
    const res = s.setSlotConfig(this.selectedSlotId, { pose });
    if (res.ok) {
      this.sound.poseClick();
      this._triggerSlotPop(this.selectedSlotId, false);
      if (res.unloadedChildren.length) {
        this.hud.toast(`姿势切换，上方 ${res.unloadedChildren.length} 位乘客已自动下车`);
      }
      this.refreshStation();
      return true;
    }
    return false;
  }

  setSelectedYaw(yaw) {
    const s = this.session;
    if (!s || s.state !== STATE.STATION || !this.selectedSlotId) return false;
    const res = s.setSlotConfig(this.selectedSlotId, { yaw: Number(yaw) });
    if (res.ok) {
      this.sound.poseClick();
      this.refreshStation();
      return true;
    }
    return false;
  }

  nudgeSelectedOffset(dx = 0, dy = 0, dz = 0) {
    const s = this.session;
    if (!s || s.state !== STATE.STATION || !this.selectedSlotId) return false;
    const res = s.nudgeSlotOffset(this.selectedSlotId, dx, dy, dz);
    if (res.ok) {
      this.sound.poseClick();
      this.refreshStation();
      return true;
    }
    return false;
  }

  resetSelectedOffset() {
    const s = this.session;
    if (!s || s.state !== STATE.STATION || !this.selectedSlotId) return false;
    const res = s.resetSlotOffset(this.selectedSlotId);
    if (res.ok) {
      this.sound.poseClick();
      this.refreshStation();
      return true;
    }
    return false;
  }

  snapSelectedToHug() {
    const s = this.session;
    if (!s || s.state !== STATE.STATION || !this.selectedSlotId) return false;
    const res = s.snapSlotToHug(this.selectedSlotId);
    if (res.ok) {
      this.sound.poseClick();
      this.hud.toast(res.hug?.label ? `${res.hug.label}！零重叠紧抱成功` : '已贴紧邻座（零重叠）');
      this.refreshStation();
      return true;
    }
    this.hud.toast('附近已被挤满，先挪开一点再抱紧', true);
    return false;
  }

  toggleMoveMode() {
    if (!this.selectedSlotId) return false;
    this.moveMode = !this.moveMode;
    this.sound.poseClick();
    if (this.moveMode) this.hud.toast('点击任意高亮挂点移位或互换');
    this.refreshStation();
    return this.moveMode;
  }

  moveSelectedTo(targetSlotId) {
    const s = this.session;
    if (!s || s.state !== STATE.STATION || !this.selectedSlotId) return false;
    const res = s.moveSlot(this.selectedSlotId, targetSlotId);
    this.moveMode = false;
    if (!res.ok) {
      if (res.reason === 'need_parent') this.hud.toast('目标位需先有下方支撑乘客', true);
      else if (res.reason === 'self_parent') this.hud.toast('不能移到依赖自己的上方位置', true);
      else if (res.reason === 'parent_pose_blocked') this.hud.toast('下方支撑位姿势不支持背人', true);
      this.refreshStation();
      return false;
    }
    this.selectedSlotId = targetSlotId;
    this.sound.poseClick();
    this.hud.toast(res.swapped ? '已互换两位乘客位置' : '已移至新位置');
    this.refreshStation();
    return true;
  }

  removeSlotById(slotId) {
    const s = this.session;
    if (!s || s.state !== STATE.STATION) return false;
    const removed = s.removeSlot(slotId);
    if (removed.length) {
      if (removed.includes(this.selectedSlotId)) this.selectedSlotId = null;
      this.sound.poseClick();
      this.refreshStation();
      return true;
    }
    return false;
  }

  cycleSelectedPose() {
    const s = this.session;
    if (!s || s.state !== STATE.STATION || !this.selectedSlotId) return false;
    const res = s.cycleSlotPose(this.selectedSlotId);
    if (res.ok) {
      this.sound.poseClick();
      if (res.unloadedChildren.length) {
        this.hud.toast(`姿势切换，上方 ${res.unloadedChildren.length} 位乘客已自动下车`);
      }
      this.refreshStation();
      return true;
    }
    return false;
  }

  rotateSelectedYaw() {
    const s = this.session;
    if (!s || s.state !== STATE.STATION || !this.selectedSlotId) return false;
    const res = s.rotateSlotYaw(this.selectedSlotId, 1);
    if (res.ok) {
      this.sound.poseClick();
      this.refreshStation();
      return true;
    }
    return false;
  }

  removeSelectedSlot() {
    if (!this.selectedSlotId) return false;
    return this.removeSlotById(this.selectedSlotId);
  }

  clearLoad() {
    const s = this.session;
    if (!s || s.state !== STATE.STATION) return;
    this.selectedSlotId = null;
    s.clearLoad();
    this.refreshStation();
  }

  loadSafePreset() {
    const s = this.session;
    if (!s || s.state !== STATE.STATION) return;
    this.selectedSlotId = null;
    s.loadSafePreset();
    this.refreshStation();
  }

  applyLastLayout() {
    const s = this.session;
    if (!s || s.state !== STATE.STATION) return;
    this.selectedSlotId = null;
    const n = s.applyLastLayout();
    if (n > 0) this.hud.toast(`已沿用上趟阵型（${n} 人）`);
    this.refreshStation();
  }

  skipUnloadNow() {
    const s = this.session;
    if (!s || s.state !== STATE.UNLOADING) return false;
    if (s.skipUnload()) {
      this.hud.hideArrivalPhoto();
      return true;
    }
    return false;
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
    s.adjustLoadCount(clamp(Math.round(Number.isFinite(n) ? n : max), 0, max));
    this.refreshStation();
  }

  departNow() {
    const s = this.session;
    if (!s || s.state !== STATE.STATION) return false;
    if (this.stationEditor.comparing) return false;
    this.actionBoarder?.exit();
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

  _triggerManualHorn() {
    if (this.paused) return;
    const res = this.session?.triggerManualHorn();
    if (!res?.ok) return res;

    this.sound.ensure();
    if (res.discoPulse) this.sound.discoHonk();
    else this.sound.horn();
    if (res.cowsNudged > 0) this.sound.cowMoo();

    this.rig.shake(0.28);
    if (res.discoPulse) this.hud.float('🕺 迪斯科提神！抓握+25%', 'turbo');
    if (res.cowsNudged > 0) this.hud.float('📣 神牛让道！', 'coin');
    if (res.pedsCleared > 0) this.hud.float('📣 行人闪避！', 'turbo');
    return res;
  }

  handleResults(result) {
    this.mode = 'results';
    this.wobbleAnim = null;
    this.input.stationMode = false;
    this.profile = recordResult(this.profile, result);
    saveProfile(this.profile, window.localStorage);
    const nextId =
      result.mode === 'campaign' && result.levelId < 18 && isLevelUnlocked(this.profile, result.levelId + 1)
        ? result.levelId + 1
        : null;
    this.bestPhoto = this.tripPhotos.reduce(
      (best, cur) =>
        !best || cur.survivors > best.survivors || (cur.survivors === best.survivors && cur.styleCoins >= best.styleCoins)
          ? cur
          : best,
      null,
    );
    this.hud.showResults(result, this.profile, nextId, this.bestPhoto);
    this.sound.setEngine(false, 0, 0);
    this.sound.grade(result.grade ?? 'SS');
    this.hud.setMuted(this.sound.muted);
  }

  _buildChallengeShare() {
    const s = this.session;
    const result = s?.results;
    const levelId = result?.levelId ?? this.level?.id ?? 1;
    if (levelId === ENDLESS.id) return null;

    const photo = this.bestPhoto ?? s?.lastArrival;
    const { headline, heatScore, heatLabel } = photo?.tabloid ?? {};
    const vehicleId = result?.vehicleId ?? this.selectedVehicle;
    const grade = result?.grade ?? s?.liveGrade();
    const elapsed = result?.elapsed ?? s?.elapsed ?? 0;
    const delivered = result?.delivered ?? s?.delivered ?? 0;
    const dropped = result?.dropped ?? s?.dropped ?? 0;
    const formation = photo?.formation ?? s?.formation;
    const formationName = typeof formation === 'string' ? formation : formation?.name;
    const synergies = photo?.synergies ?? s?.synergies;
    const query = encodeChallengeQuery({ levelId, vehicleId, grade, elapsed, delivered, dropped, formationName, heatScore });
    const url = `${window.location.origin}${window.location.pathname}${query}`;
    const text = buildChallengeShareText({ headline, grade, elapsed, delivered, dropped, heatScore, heatLabel, formation, synergies }, url);
    return { url, text, query };
  }

  async _copyChallengeShare() {
    const share = this._buildChallengeShare();
    if (!share) {
      this.hud.toast('无尽运送暂不支持战书链接', true);
      return false;
    }

    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(share.text);
        copied = true;
      }
    } catch {
      // 剪贴板接口拒绝后，继续尝试用文本框复制。
    }
    if (!copied) {
      const previousFocus = document.activeElement;
      const textarea = document.createElement('textarea');
      textarea.value = share.text;
      textarea.readOnly = true;
      textarea.style.cssText = 'position: fixed; top: 0; left: 0; opacity: 0;';
      document.body.appendChild(textarea);
      try {
        textarea.focus({ preventScroll: true });
        textarea.select();
        copied = document.execCommand('copy');
      } catch {
        // 浏览器也可能拒绝传统复制命令。
      } finally {
        textarea.remove();
        previousFocus?.focus?.({ preventScroll: true });
      }
    }
    if (!copied) {
      this.hud.toast('复制失败，请检查浏览器剪贴板权限', true);
      return false;
    }

    this.sound.comicPop();
    this.hud.toast('已复制战书链接！发给好友来 PK 吧 🔥');
    return true;
  }

  passengerScream() {
    if (this.t - this.lastScream <= 0.28) return;
    this.sound.scream();
    this.lastScream = this.t;
  }

  handleDetach(ev) {
    this.hudTimer = 0;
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
    this.passengerScream();
    this.hud.float(`${FALL_LABELS[ev.reason] ?? '乘客掉落'} −1`, 'bad');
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
    } else if (ev.kind === 'slip') {
      this.effects.spark(x, 0.25, z);
      this.sound.slip();
      this.hud.float('🍌 打滑甩尾!', 'bad');
    } else {
      this.effects.burst(x, 0.8, z, 'dust');
      this.sound.crash(ev.kind);
    }
    if ((ev.dropped ?? 0) > 0) this.hud.flash();
    // 重撞（神牛 / 大巴追尾 / 限高扫落）触发 45ms 模拟短顿帧，粒子与渲染不停帧，0.6s 冷却防连卡
    const heavy = ev.kind === 'cow' || (ev.kind === 'rear' && (ev.severity ?? 1) >= 2) || (ev.kind === 'height' && (ev.dropped ?? 0) > 0);
    if (heavy && this.hitstopCooldown <= 0) {
      this.hitstopTimer = 0.045;
      this.hitstopCooldown = 0.6;
    }
  }

  handlePickup(ev) {
    if (ev.type === 'coin' || ev.type === 'bill') {
      this.sound.coin();
      this.effects.spark(ev.x, 1, ev.z);
      this.hud.float(`+${ev.value}`, 'coin');
    } else if (ev.type === 'turbo') {
      this.sound.turbo();
      this.hud.float('TURBO!', 'turbo');
    } else if (ev.type === 'boost_pad') {
      this.sound.turbo();
      this.hud.float('⚡ 加速冲刺!', 'turbo');
    } else if (ev.type === 'time') {
      this.sound.pickup('time');
      this.hud.float(this.endless ? `+${ev.value}s` : `-${ev.value}s`, 'time');
    } else if (ev.type === 'hitchhiker') {
      this.sound.pickup('hitch');
      this.hud.toast('顺风客上车 +10');
    } else if (ev.type === 'vip_hitchhiker') {
      this.sound.pickup('time');
      this.effects.spark(ev.x, 1.4, ev.z);
      this.hud.toast('👑 捞到 VIP 大客！1 人顶 2 人 +40');
    } else if (ev.type === 'vip_full') {
      this.hud.toast('满员了！留个空位才能捞 VIP', true);
    } else if (ev.type === 'bungee_strap') {
      this.sound.bungeeSnap();
      this.effects.spark(ev.x, 1.1, ev.z);
      this.hud.float('🪢 绑绳护盾 5s!', 'turbo');
    } else if (ev.type === 'balloon_pack') {
      this.sound.balloon();
      this.effects.burst(ev.x, 1.3, ev.z, 'fruit');
      this.hud.float('🎈 气球减重 + 超级跳!', 'turbo');
    } else if (ev.type === 'super_horn') {
      this.sound.superHorn();
      this.effects.burst(ev.x, 1.1, ev.z, 'coin');
      this.hud.float(`📣 神喇叭清道${ev.cleared ? ` ×${ev.cleared}` : '!'}`, 'coin');
    } else if (ev.type === 'fare_magnet') {
      this.sound.magnet();
      this.effects.spark(ev.x, 1.1, ev.z);
      this.hud.float('🧲 招财磁铁 6s!', 'coin');
    }
  }

  _cameraPose(pose) {
    const s = this.session;
    const env = s?.envelope ?? { halfWidthLeft: 0.6, halfWidthRight: 0.6, height: 2 };
    const laneCount = s?.track?.laneCount ?? s?.level?.laneCount ?? 3;
    const roadHalfWidth = s?.track?.roadHalfWidth ?? (laneCount * 3.2) / 2 + 0.8;
    const mode =
      s?.state === STATE.STATION
        ? 'station'
        : s?.state === STATE.UNLOADING && s?.unloadPhase === 'photo'
          ? 'photo'
          : 'driving';
    const base = {
      x: pose.x,
      y: pose.y,
      z: pose.z,
      speed: pose.speed ?? 0,
      turbo: !!pose.turbo || !!pose.boostPad,
      lean: clamp((pose.roll ?? 0) * 2, -0.8, 0.8),
      halfWidthLeft: env.halfWidthLeft,
      halfWidthRight: env.halfWidthRight,
      height: env.height,
      vehicleLength: s?.vehicle?.length ?? 2.2,
      stationEditor: this.stationEditor,
      roadHalfWidth,
      mode,
    };
    return mode === 'station' && this.actionBoarder?.active ? this.actionBoarder.cameraPose(base) : base;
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

    this.hitstopCooldown = Math.max(0, this.hitstopCooldown - dt);
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    } else if (this.session && !this.paused && this.mode !== 'results') {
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
    if (this.pendingPhoto) {
      this._captureArrivalPhoto(this.pendingPhoto);
      this.pendingPhoto = null;
    }
    if (!this._ready) {
      this._ready = true;
      window.__GAME_READY__ = true;
      performance.mark('oe3d-first-frame');
    }
  }

  _captureArrivalPhoto(summary) {
    let dataUrl = '';
    try {
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      const pw = this.photoCanvas.width;
      const ph = this.photoCanvas.height;
      if (cw > 0 && ch > 0) {
        const ctx = this.photoCanvas.getContext('2d');
        const targetAspect = pw / ph;
        const srcAspect = cw / ch;
        let sx = 0;
        let sy = 0;
        let sw = cw;
        let sh = ch;
        if (srcAspect > targetAspect) {
          sw = ch * targetAspect;
          sx = (cw - sw) * 0.5;
        } else {
          sh = cw / targetAspect;
          sy = (ch - sh) * 0.5;
        }
        ctx.drawImage(this.canvas, sx, sy, sw, sh, 0, 0, pw, ph);
        dataUrl = this.photoCanvas.toDataURL('image/jpeg', 0.82);
      }
    } catch {
      dataUrl = '';
    }
    const photo = { ...summary, dataUrl };
    this.tripPhotos.push(photo);
    this.hud.showArrivalPhoto(photo);
  }

  visual(dt) {
    const s = this.session;
    this.effects.update(dt);

    if (!s) {
      this.menuT += dt;
      const def = getVehicle(this.selectedVehicle);
      const cam = this.camera;
      const a = this.menuT * 0.22;
      const aimHeight = def.baseHeight * 0.8;
      const distance = Math.max(4.6, def.length * 1.35, (def.length + 0.5) / cam.aspect);
      const angle = 2.06 + Math.sin(a) * 0.06;
      cam.position.set(-distance * Math.sin(angle), aimHeight + distance * 0.32, -distance * Math.cos(angle));
      cam.lookAt(0, aimHeight, 0);
      if (Math.abs(cam.fov - 54) > 0.05) {
        cam.fov += (54 - cam.fov) * Math.min(1, dt * 4);
        cam.updateProjectionMatrix();
      }
      this.vehicleView.setPose(
        { ...this._idlePose(), suspension: def.maxCompress * 0.65, roll: Math.sin(this.menuT * 1.4) * 0.04 },
        dt,
      );
      this.crowd.update(this._buildTitleShowcase(def), dt, false);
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
    let vehiclePose = pose;
    const wobble = this.wobbleAnim;
    if (wobble) {
      wobble.timer = s.state === STATE.STATION ? Math.max(0, wobble.timer - dt) : 0;
      if (wobble.timer === 0) {
        this.wobbleAnim = null;
      } else {
        const p = 1 - wobble.timer / wobble.duration;
        const env = Math.sin(p * Math.PI) * Math.exp(-p * 1.4);
        const osc = Math.sin(p * Math.PI * 5.5);
        vehiclePose = {
          ...pose,
          roll: pose.roll + wobble.targetRoll * (0.65 * env + 0.35 * env * osc),
          wheelie: pose.wheelie + wobble.targetWheelie * env,
          suspension: pose.suspension + wobble.targetCompression * env,
        };
      }
    }
    if (s.state === STATE.STATION && this.actionBoarder?.active) {
      this.actionBoarder.update(dt);
      if (this.actionBoarder.joltCompress > 0.001 || Math.abs(this.actionBoarder.joltRoll) > 0.001) {
        vehiclePose = {
          ...vehiclePose,
          suspension: (vehiclePose.suspension ?? 0) + this.actionBoarder.joltCompress,
          roll: (vehiclePose.roll ?? 0) + this.actionBoarder.joltRoll,
        };
      }
    }
    this.vehicleView.setPose(vehiclePose, dt);
    const editable = s.state === STATE.STATION && !this.stationEditor.comparing && !this.actionBoarder?.active;
    if (s.state === STATE.STATION) {
      this.stationEditor.updateManipulator(this.vehicleView, s.sim, this.selectedSlotId, editable && !this.moveMode);
      if (editable) this.stationEditor.fly(dt);
    }
    this.vehicleView.updateStationMarkers(
      s.sim,
      this.selectedSlotId,
      editable,
      this.t,
      this.moveMode,
      !!this.level?.features?.height,
    );
    if (this.pendingPhoto) {
      this.rig.snap(this._cameraPose(pose));
    } else {
      this.rig.update(dt, this._cameraPose(pose));
    }
    this.street.update(pose.z, this.camera);
    if (s.shake > 0.01) this.rig.shake(s.shake * 0.55);
    this.followSun(pose.x, pose.z);

    const track = s.track;
    if (track && this.trackView.group.visible) {
      this.trackView.update(track, pose.z, this.t, dt);
    }

    const items = this._buildCrowd(track, pose, dt);
    this.crowd.update(items, dt, editable);

    // 车尾扬尘与喷焰
    this.dustTimer -= dt;
    if (
      this.mode === 'run' && s.state === STATE.DRIVING && !this.paused &&
      (pose.spicy || s.speed > 7) && this.dustTimer <= 0
    ) {
      const rear = this.vehicleView.getRearWorld(_p, 0.14);
      if (pose.spicy) {
        this.effects.spicyFlame(rear.x, rear.y + 0.1, rear.z);
        this.dustTimer = 0.03;
      } else if (s.turboTimer > 0) {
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

  _poolItem(slotId) {
    const item = this.pool[this.poolIdx] ?? (this.pool[this.poolIdx] = { matrix: new THREE.Matrix4() });
    this.poolIdx += 1;
    item.pose = 'idle';
    item.identity = null;
    if (slotId) item.slotId = slotId;
    else delete item.slotId;
    item.driverHands = null;
    item.driverSteer = 0;
    item.handholdWorld = null;
    item.hug = null;
    item.vehicleRoll = 0;
    item.accel = 0;
    item.latAccel = 0;
    item.yaw = 0;
    item.phase = 0;
    item.scale = 1;
    item.duck = 0;
    item.flag = 0;
    item.riding = false;
    item.gripState = 'normal';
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

  _appendDriver(vehicle, chassis, steer = 0) {
    const item = this._poolItem();
    item.matrix.copy(chassis).multiply(_lm.makeTranslation(...vehicle.driver.seat));
    item.pose = 'driver';
    item.identity = DRIVER_IDENTITY;
    item.scale = vehicle.driver.scale;
    item.driverSteer = steer;
    item.driverHands = this.vehicleView.getDriverHands();
  }

  _buildTitleShowcase(def) {
    this.items.length = 0;
    this.poolIdx = 0;
    const chassis = this.vehicleView.getChassisMatrix();
    if (!chassis) return this.items;
    this._appendDriver(def, chassis);
    for (let i = 0; i < def.slots.length; i += 1) {
      const slot = def.slots[i];
      const id = this._makeIdentity(100 + i, i, 5);
      const anchor = this.vehicleView.getSlotAnchor(slot);
      _lm.compose(
        _p.set(...anchor.localPos),
        _q.setFromEuler(_e.set(0, anchor.faceYaw ?? 0, 0)),
        _s.set(1, 1, 1),
      );
      const item = this._poolItem(slot.id);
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
    if (chassis) this._appendDriver(s.vehicle, chassis, pose.steer);
    const riders = this.stationEditor.comparing ? this.stationEditor.previous.riders : s.getRiders();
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
    for (const [k, rem] of this.slotPop) {
      if (rem - dt <= 0) this.slotPop.delete(k);
      else this.slotPop.set(k, rem - dt);
    }
    const isPhotoPose = s.state === STATE.UNLOADING && s.unloadPhase === 'photo';
    for (const { slot, placement, identity } of riders) {
      if (!chassis) break;
      const id = identity ?? this._makeIdentity(9000, 0);
      const anchor = this.vehicleView.getSlotAnchor(slot);
      const yaw = placement?.yaw ?? anchor.faceYaw ?? 0;
      const [ox, oy, oz] = placement?.offset ?? [0, 0, 0];
      const renderPos = this.stationEditor.comparing
        ? [anchor.localPos[0] + ox, anchor.localPos[1] + oy, anchor.localPos[2] + oz]
        : s.sim.getRenderLocalPos(slot.id);
      _lm.compose(
        _p.set(renderPos[0], renderPos[1], renderPos[2]),
        _q.setFromEuler(_e.set(0, yaw, 0)),
        _s.set(1, 1, 1),
      );
      const item = this._poolItem(slot.id);
      item.matrix.copy(chassis).multiply(_lm);
      const basePose = placement?.pose ?? (slot.basePose === 'anim_sit' ? 'sit' : 'cling');
      item.pose = isPhotoPose && (basePose === 'sit' || basePose === 'cling') ? 'cheer' : basePose;
      item.identity = { ...id, accessory: this._accessoryFor(id) };
      item.phase = (id.id ?? 0) * 0.37;
      const popRem = this.slotPop.get(slot.id) ?? 0;
      const popBoost = popRem > 0 ? Math.sin((1 - popRem / 0.22) * Math.PI) * 0.22 : 0;
      item.scale = (0.94 + ((id.id ?? 0) % 5) * 0.02) * (1 + popBoost);
      item.duck = s.sim.ducking ? 0.9 : 0;
      item.flag = s.sim.flagAmount(slot.id);
      item.riding = s.state === STATE.DRIVING;
      item.vehicleRoll = pose?.roll ?? 0;
      item.accel = s.sim.accel ?? 0;
      item.latAccel = s.sim.latAccel ?? 0;
      item.yaw = yaw;
      const linkInfo = s.sim.linkInfoOf(slot.id);
      if (linkInfo?.hug) {
        const h = linkInfo.hug;
        let leftTargetWorld = null;
        let rightTargetWorld = null;
        if (h.leftTarget) {
          if (!item._hugL) item._hugL = new THREE.Vector3();
          leftTargetWorld = item._hugL.set(...h.leftTarget).applyMatrix4(chassis);
        }
        if (h.rightTarget) {
          if (!item._hugR) item._hugR = new THREE.Vector3();
          rightTargetWorld = item._hugR.set(...h.rightTarget).applyMatrix4(chassis);
        }
        item.hug = { type: h.type, side: h.side ?? 0, leftTargetWorld, rightTargetWorld };
      } else {
        item.hug = null;
      }
      if (linkInfo?.handhold?.toPos && (linkInfo.handhold.kind === 'driver' || linkInfo.handhold.kind === 'rider')) {
        if (!item._handVec) item._handVec = new THREE.Vector3();
        item._handVec.set(...linkInfo.handhold.toPos).applyMatrix4(chassis);
        item.handholdWorld = item._handVec;
      } else {
        item.handholdWorld = null;
      }
      item.gripState = item.riding ? s.sim.stateOf(slot.id) : 'normal';
      item.leanDir = slot.zone === 'left' ? 1 : -1;
      item.reach = slot.zone === 'left' ? reachL : slot.zone === 'right' ? reachR : 0;
      item.lean = slot.zone === 'left' ? -1 : 1;
      item.groundShadow = false;
    }

    if (s.state === STATE.STATION) {
      if (this.actionBoarder?.active && chassis) {
        this.actionBoarder.appendToCrowd(this.items, chassis, () => this._poolItem());
      }
      const halfRoad = s.track?.roadHalfWidth ?? (s.level.laneCount * 3.2) / 2 + 0.8;
      const baseX = halfRoad + 1.15;
      const waitCount = this.queue.length;
      const preview = this.stationEditor.comparing ? this.stationEditor.previous.queue : s.getNextQueuePreview(waitCount);
      for (let i = 0; i < waitCount; i += 1) {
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
        item.identity = { ...id, accessory: this._accessoryFor(id), archetype: preview[i]?.archetype?.id ?? 'normal' };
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
        } else if (e.type === 'hitchhiker' || e.type === 'vip_hitchhiker') {
          const item = this._poolItem();
          const yaw = e.side < 0 ? Math.PI / 2 : -Math.PI / 2;
          this._composeInto(item.matrix, e.x, 0, e.z, 0, yaw, 0);
          item.pose = e.type === 'vip_hitchhiker' ? 'cheer' : 'idle';
          const id = this._makeIdentity(6000 + e.id, e.id, 3);
          item.identity = { ...id, accessory: this._accessoryFor(id), vip: e.type === 'vip_hitchhiker' };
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
    this.stationEditor.frameInspector();
  }

  _testHooks() {
    return {
      app: this,
      startLevel: (id, vehicleId) => this.startCampaign(id, vehicleId ?? this.selectedVehicle),
      startEndless: (vehicleId) => this.startEndless(vehicleId ?? this.selectedVehicle),
      setLoad: (n) => this.setLoad(n),
      placeSlot: (slotId, cfg) => this.placeSlotById(slotId, cfg),
      placeAtLocalPos: (pos, cfg) => this.placeAtLocalPos(pos, cfg),
      setAlignMode: (mode) => this.setAlignMode(mode),
      selectSlot: (slotId) => this.selectSlotById(slotId),
      removeSlot: (slotId) => this.removeSlotById(slotId),
      cyclePose: () => this.cycleSelectedPose(),
      rotateYaw: () => this.rotateSelectedYaw(),
      setBrush: (b) => this.setPlaceBrush(b),
      nudgeSelected: (dx, dy, dz) => this.nudgeSelectedOffset(dx, dy, dz),
      resetOffset: () => this.resetSelectedOffset(),
      moveSelectedTo: (to) => this.moveSelectedTo(to),
      setPhysicsMode: (mode) => this.setPhysicsMode(mode),
      skipUnload: () => this.skipUnloadNow(),
      wobbleTest: () => this._runWobbleTest(),
      manualHorn: () => this._triggerManualHorn(),
      challengeShare: () => this._buildChallengeShare(),
      incomingChallenge: () => this.incomingChallenge ?? null,
      photos: () => this.tripPhotos,
      exportPoster: () => this.hud.renderTabloidPoster(this.tripPhotos[this.tripPhotos.length - 1]),
      loadingStats: () => ({
        mode: 'procedural-primitives',
        glbCount: 0,
        dracoUsed: false,
      }),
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

function setBootProgress(frac, label) {
  const fill = document.getElementById('boot-fill');
  const pct = document.getElementById('boot-pct');
  const lbl = document.getElementById('boot-label');
  const p = Math.max(0.08, Math.min(1, frac));
  if (fill) fill.style.transform = `scaleX(${p})`;
  if (pct) pct.textContent = `${Math.round(p * 100)}%`;
  if (lbl && label) lbl.textContent = label;
}

function dismissBootSplash() {
  const splash = document.getElementById('boot-splash');
  if (!splash) return;
  splash.classList.add('done');
  performance.mark('oe3d-controls-ready');
  setTimeout(() => splash.remove(), 350);
}

async function boot() {
  const profile = loadProfile(window.localStorage);
  setBootProgress(0.45, '正在拼装潮玩街景与座驾…');
  const instance = new App(profile);
  setBootProgress(0.85, '正在热身着色器…');
  try {
    if (typeof instance.renderer.compileAsync === 'function') {
      await instance.renderer.compileAsync(instance.scene, instance.camera);
    } else {
      instance.renderer.compile(instance.scene, instance.camera);
    }
  } catch {
    // 某些无头环境不支持 compileAsync，静默跳过
  }
  setBootProgress(1, '就绪！');
  dismissBootSplash();
  return instance;
}

const app = boot();
export default app;
