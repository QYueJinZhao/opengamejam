// HUD Controller + Keyboard & Mobile Touch Input Handler.

import { STAGES } from '../core/stages.js';
import { getVehicleDef } from '../core/vehicles.js';

export class HUDController {
  constructor(sim, sfx) {
    this.sim = sim;
    this.sfx = sfx;

    this.keys = new Set();
    this.edge = {
      jumpPressed: false,
      hugPressed: false,
      departPressed: false,
    };
    this.touch = {
      left: false,
      right: false,
      up: false,
      down: false,
      duck: false,
      surf: false,
    };

    this.selectedStageId = 1;
    this._bindDom();
    this._buildStageStrip();
    this._bindKeyboard();
    this._bindTouchButtons();
    this.sync(true);
  }

  _bindDom() {
    const q = (id) => document.getElementById(id);
    this.el = {
      titleScreen: q('title-screen'),
      stageStrip: q('stage-strip'),
      vehicleMeta: q('title-vehicle-meta'),
      btnStart: q('btn-start'),

      hud: q('game-hud'),
      stagePill: q('hud-stage'),
      gripWrap: q('hud-grip-wrap'),
      gripVal: q('hud-grip-val'),
      gripFill: q('hud-grip-fill'),
      graceAlert: q('hud-grace-alert'),
      boardingTimer: q('hud-boarding-timer'),
      timerNum: q('hud-timer-num'),

      progressWrap: q('hud-progress-wrap'),
      progressText: q('hud-progress-text'),
      progressFill: q('hud-progress-fill'),
      callout: q('hud-callout'),

      score: q('hud-score'),
      coins: q('hud-coins'),
      heat: q('hud-heat'),
      btnCam: q('btn-cam'),
      btnMute: q('btn-mute'),
      btnPause: q('btn-pause'),

      teleLeft: q('telegraph-left'),
      teleRight: q('telegraph-right'),
      teleCenter: q('telegraph-center'),

      partnerName: q('hud-partner-name'),
      partnerTrait: q('hud-partner-trait'),
      poseBtns: Array.from(document.querySelectorAll('.pose-btn')),
      boardingActions: q('hud-boarding-actions'),
      ridingActions: q('hud-riding-actions'),
      btnHug: q('btn-hug'),
      btnDepart: q('btn-depart'),
      btnRegrab: q('btn-regrab'),

      pauseOverlay: q('pause-overlay'),
      btnResume: q('btn-resume'),
      btnRestartPause: q('btn-restart-pause'),
      btnHomePause: q('btn-home-pause'),

      resultsOverlay: q('results-overlay'),
      resStamp: q('res-stamp'),
      resHeadline: q('res-headline'),
      resSub: q('res-sub'),
      resScore: q('res-score'),
      resCoins: q('res-coins'),
      resDist: q('res-dist'),
      resDucks: q('res-ducks'),
      resRegrabs: q('res-regrabs'),
      resHeat: q('res-heat'),
      btnNextStage: q('btn-next-stage'),
      btnRetry: q('btn-retry'),
      btnHome: q('btn-home'),
    };

    this.el.btnStart.addEventListener('click', () => {
      this.sfx.unlock();
      this.sim.startBoarding(this.selectedStageId);
      this.sfx.playHug();
      this.sync(true);
    });

    this.el.btnHug.addEventListener('click', () => {
      this.sfx.unlock();
      this.edge.hugPressed = true;
    });

    this.el.btnRegrab.addEventListener('click', () => {
      this.sfx.unlock();
      this.edge.hugPressed = true;
    });

    this.el.btnDepart.addEventListener('click', () => {
      this.sfx.unlock();
      this.edge.departPressed = true;
    });

    this.el.btnCam.addEventListener('click', () => {
      this.sfx.unlock();
      this.sim.toggleCameraMode();
      this.sync(true);
    });

    this.el.btnMute.addEventListener('click', () => {
      const muted = this.sfx.toggleMute();
      this.el.btnMute.textContent = muted ? '🔇' : '🔊';
    });

    this.el.btnPause.addEventListener('click', () => {
      this.sim.paused = !this.sim.paused;
      this.sync(true);
    });

    this.el.btnResume.addEventListener('click', () => {
      this.sim.paused = false;
      this.sync(true);
    });

    this.el.btnRestartPause.addEventListener('click', () => {
      this.sim.paused = false;
      this.sim.startBoarding(this.sim.stageId);
      this.sync(true);
    });

    this.el.btnHomePause.addEventListener('click', () => {
      this.sim.paused = false;
      this.sim.loadStage(this.selectedStageId, { stayOnTitle: true });
      this.sync(true);
    });

    this.el.btnNextStage.addEventListener('click', () => {
      this.sfx.unlock();
      this.sim.nextStage();
      this.selectedStageId = this.sim.stageId;
      this._refreshStageStrip();
      this.sync(true);
    });

    this.el.btnRetry.addEventListener('click', () => {
      this.sfx.unlock();
      this.sim.startBoarding(this.sim.stageId);
      this.sync(true);
    });

    this.el.btnHome.addEventListener('click', () => {
      this.sim.loadStage(this.selectedStageId, { stayOnTitle: true });
      this._refreshStageStrip();
      this.sync(true);
    });

    for (const btn of this.el.poseBtns) {
      btn.addEventListener('click', () => {
        this.sfx.unlock();
        this.sim.setPose(Number(btn.dataset.pose));
        this.sync(true);
      });
    }
  }

  _buildStageStrip() {
    this.el.stageStrip.innerHTML = '';
    for (const st of STAGES) {
      const v = getVehicleDef(st.vehicleId);
      const btn = document.createElement('button');
      btn.className = `stage-chip${st.id === this.selectedStageId ? ' active' : ''}`;
      btn.dataset.stageId = String(st.id);
      const prefix = st.endless ? '∞ 无尽' : `第${st.id}关`;
      btn.innerHTML = `${prefix} ${st.name}<small>${v.name} · ${v.npcCount}人+你</small>`;
      btn.addEventListener('click', () => {
        this.sfx.unlock();
        this.selectedStageId = st.id;
        this.sim.loadStage(st.id, { stayOnTitle: true });
        this._refreshStageStrip();
      });
      this.el.stageStrip.appendChild(btn);
    }
    this._refreshStageStrip();
  }

  _refreshStageStrip() {
    for (const btn of this.el.stageStrip.children) {
      btn.classList.toggle('active', Number(btn.dataset.stageId) === this.selectedStageId);
    }
    const st = STAGES.find((s) => s.id === this.selectedStageId) || STAGES[0];
    const v = getVehicleDef(st.vehicleId);
    const distText = st.endless ? '无尽距离' : `${st.length}m 冲关`;
    this.el.vehicleMeta.textContent = `🛵 ${v.name}（${v.wheelCount}轮 · ${v.npcCount} NPC + 你）· ${distText}`;
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      this.sfx.unlock();

      if (!e.repeat) {
        if (code === 'Space') this.edge.jumpPressed = true;
        if (code === 'KeyE') this.edge.hugPressed = true;
        if (code === 'Enter') {
          if (this.sim.phase === 'title') {
            this.sim.startBoarding(this.selectedStageId);
            this.sync(true);
          } else if (this.sim.phase === 'boarding') {
            this.edge.departPressed = true;
          }
        }
        if (code === 'KeyV') {
          this.sim.toggleCameraMode();
          this.sync(true);
        }
        if (code === 'Escape' || code === 'KeyP') {
          if (this.sim.phase === 'boarding' || this.sim.phase === 'riding') {
            this.sim.paused = !this.sim.paused;
            this.sync(true);
          }
        }
        if (code === 'Digit1') this.sim.setPose(1);
        if (code === 'Digit2') this.sim.setPose(2);
        if (code === 'Digit3') this.sim.setPose(3);
        if (code === 'Digit4') this.sim.setPose(4);
      }

      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
    });
  }

  _bindTouchButtons() {
    const holdBind = (id, key) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      const onDown = (e) => {
        e.preventDefault();
        this.sfx.unlock();
        this.touch[key] = true;
      };
      const onUp = (e) => {
        e.preventDefault();
        this.touch[key] = false;
      };
      btn.addEventListener('pointerdown', onDown);
      btn.addEventListener('pointerup', onUp);
      btn.addEventListener('pointercancel', onUp);
      btn.addEventListener('pointerleave', onUp);
    };

    holdBind('t-left', 'left');
    holdBind('t-right', 'right');
    holdBind('t-up', 'up');
    holdBind('t-down', 'down');
    holdBind('t-duck', 'duck');
    holdBind('t-surf', 'surf');

    const jumpBtn = document.getElementById('t-jump');
    if (jumpBtn) {
      jumpBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.sfx.unlock();
        this.edge.jumpPressed = true;
      });
    }
  }

  sampleInput() {
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touch.left;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touch.right;
    const up = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.up;
    const down = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touch.down;

    const moveX = (right ? 1 : 0) - (left ? 1 : 0);
    const moveZ = (up ? 1 : 0) - (down ? 1 : 0);

    const input = {
      moveX,
      moveZ,
      leanInput: moveX,
      duckHeld: down || this.touch.duck,
      surfHeld: up || this.touch.surf,
      jumpPressed: this.edge.jumpPressed,
      hugPressed: this.edge.hugPressed,
      departPressed: this.edge.departPressed,
    };

    this.edge.jumpPressed = false;
    this.edge.hugPressed = false;
    this.edge.departPressed = false;
    return input;
  }

  sync(force = false) {
    const sim = this.sim;
    const phase = sim.phase;

    this.el.titleScreen.classList.toggle('hidden', phase !== 'title');
    this.el.hud.classList.toggle('hidden', phase !== 'boarding' && phase !== 'riding');
    this.el.pauseOverlay.classList.toggle('hidden', !sim.paused || (phase !== 'boarding' && phase !== 'riding'));
    this.el.resultsOverlay.classList.toggle('hidden', phase !== 'results');

    if (phase === 'boarding' || phase === 'riding') {
      const stagePrefix = sim.stageDef.endless ? '∞ 无尽' : `第${sim.stageId}关`;
      this.el.stagePill.textContent = `${stagePrefix} · ${sim.stageDef.name}`;
      this.el.btnCam.textContent = sim.cameraMode === 'fpv' ? '👁 1P' : '👁 3P';

      this.el.boardingTimer.classList.toggle('hidden', phase !== 'boarding');
      this.el.gripWrap.classList.toggle('hidden', phase !== 'riding');
      this.el.progressWrap.classList.toggle('hidden', phase !== 'riding');
      this.el.boardingActions.classList.toggle('hidden', phase !== 'boarding');
      this.el.ridingActions.classList.toggle('hidden', phase !== 'riding');

      if (phase === 'boarding') {
        this.el.timerNum.textContent = `${sim.boardingTimer.toFixed(1)}s`;
        this.el.btnDepart.classList.toggle('disabled', !sim.hero.attachedSpotId);
      } else {
        const gripPct = Math.round(sim.hero.grip);
        this.el.gripVal.textContent = `${gripPct}%`;
        this.el.gripFill.style.width = `${gripPct}%`;
        this.el.gripFill.classList.toggle('warn', gripPct <= 55 && gripPct > 25);
        this.el.gripFill.classList.toggle('danger', gripPct <= 25);
        this.el.graceAlert.classList.toggle('hidden', sim.hero.graceTimer <= 0.02);

        if (sim.stageDef.endless) {
          this.el.progressText.textContent = `已狂飙 ${Math.round(sim.vehicle.z)}m (∞)`;
          this.el.progressFill.style.width = `${(sim.vehicle.z % 200) / 2}%`;
        } else {
          this.el.progressText.textContent = `${Math.round(sim.vehicle.z)}m / ${sim.stageDef.length}m`;
          this.el.progressFill.style.width = `${Math.round(sim.getProgressRatio() * 100)}%`;
        }
      }

      // Callout bubble
      const showCallout = sim.callout.timer > 0 && Boolean(sim.callout.text);
      this.el.callout.classList.toggle('hidden', !showCallout);
      if (showCallout) {
        this.el.callout.textContent = sim.callout.text;
        this.el.callout.className = `callout-bubble ${sim.callout.tone || 'info'}`;
      }

      // Score / Coins / Heat
      this.el.score.textContent = String(Math.round(sim.score));
      this.el.coins.textContent = String(sim.coinCount);
      this.el.heat.textContent = `x${(sim.hero.standing ? 2.5 : sim.heat).toFixed(1)}`;

      // Active Partner Trait card
      const spot = sim.hero.attachedSpot;
      if (spot) {
        this.el.partnerName.textContent = `🫶 ${spot.styleLabel} · ${spot.partnerLabel}`;
        this.el.partnerTrait.textContent = `${spot.trait.title}：${spot.trait.desc}`;
      } else {
        this.el.partnerName.textContent = '🚶 自由登车中 · 靠近按 E 抱紧大腿';
        this.el.partnerTrait.textContent = 'WASD 移动 · Space 跳跃上车 · E 抱紧 · 1-4 切姿势';
      }

      // Pose buttons active highlight
      for (const btn of this.el.poseBtns) {
        const pid = Number(btn.dataset.pose);
        const active =
          (pid === 2 && sim.hero.ducked) ||
          (pid === 4 && sim.hero.standing) ||
          (!sim.hero.ducked && !sim.hero.standing && sim.hero.poseId === pid);
        btn.classList.toggle('active', active);
      }

      // Telegraph banners during riding
      const showLeft = phase === 'riding' && sim.driverAI.recommendedLean < 0 && sim.driverAI.swerveIntensity > 0.65;
      const showRight = phase === 'riding' && sim.driverAI.recommendedLean > 0 && sim.driverAI.swerveIntensity > 0.65;
      const showDangerSwap =
        phase === 'riding' &&
        Boolean(sim.driverAI.dangerNpcId) &&
        sim.hero.attachedSpot?.partnerId === sim.driverAI.dangerNpcId;

      this.el.teleLeft.classList.toggle('hidden', !showLeft);
      this.el.teleRight.classList.toggle('hidden', !showRight);
      this.el.teleCenter.classList.toggle('hidden', !showDangerSwap);
    } else {
      this.el.teleLeft.classList.add('hidden');
      this.el.teleRight.classList.add('hidden');
      this.el.teleCenter.classList.add('hidden');
    }

    // Tabloid Results Card
    if (phase === 'results' && (force || this._lastSyncedPhase !== 'results')) {
      const s = sim.getSummary();
      this.el.resStamp.textContent = s.outcome === 'win' ? '安全到站!' : '空中飞人!';
      this.el.resStamp.className = `res-stamp ${s.outcome}`;
      this.el.resHeadline.textContent = s.headline;
      this.el.resSub.textContent = `第${s.stageId}关 ${s.stageName} · ${s.vehicleName} · ${s.hugStyle}【${s.partnerLabel}】`;
      this.el.resScore.textContent = String(s.score);
      this.el.resCoins.textContent = String(s.coins);
      this.el.resDist.textContent = s.targetDistance ? `${s.distance}/${s.targetDistance}m` : `${s.distance}m`;
      this.el.resDucks.textContent = String(s.duckDodges);
      this.el.resRegrabs.textContent = String(s.regrabSaves);
      this.el.resHeat.textContent = `x${s.maxHeat}`;
      this.el.btnNextStage.classList.toggle('hidden', !s.hasNextStage);
    }

    this._lastSyncedPhase = phase;
  }
}
