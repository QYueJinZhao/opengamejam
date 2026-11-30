const { max: _mx, min: _mn, abs: _ab, sin: _sn, cos: _cs, PI: _PI, round: _rd, floor: _fl, exp: _ex } = Math;
// 音效和音乐使用缓存的 PCM。网页支持连续、随速度变化的轮轨和风声。

const PI2 = _PI * 2, _rn = Math.random;
const _W0='sine',_W1='triangle',_W2='square',_W3='sawtooth';

// 轻快大调五声早高峰爵士律动音阶（Hz）— 32 步动态双状态循环
const BGM_BASS_LOAD = [130.81, 196.00, 146.83, 220.00, 174.61, 130.81, 196.00, 146.83];
const BGM_BASS_RUN = [130.81, 164.81, 196.00, 164.81, 174.61, 220.00, 196.00, 146.83];
const BGM_CHORDS = [
  [261.63, 329.63, 392.00], // Cmaj
  [220.00, 261.63, 329.63], // Am
  [174.61, 220.00, 261.63], // Fmaj
  [196.00, 246.94, 293.66], // Gmaj
];
const BGM_LOAD_MEL = [
  523.25, 0, 659.25, 0, 783.99, 659.25, 587.33, 0,
  523.25, 0, 587.33, 659.25, 0, 783.99, 659.25, 0,
  698.46, 0, 659.25, 587.33, 523.25, 0, 440.00, 0,
  587.33, 659.25, 783.99, 0, 659.25, 0, 587.33, 0,
];
const BGM_RUN_MEL = [
  523.25, 659.25, 783.99, 0, 880.00, 783.99, 659.25, 587.33,
  523.25, 587.33, 659.25, 783.99, 1046.5, 0, 880.00, 783.99,
  698.46, 880.00, 783.99, 659.25, 587.33, 659.25, 523.25, 0,
  783.99, 880.00, 1046.5, 880.00, 783.99, 659.25, 587.33, 659.25,
];

function sampleWave(type, phase) {
  if (type === _W0) return _sn(phase);
  if (type === _W1) {
    const p = ((phase / PI2) % 1 + 1) % 1;
    return p < 0.25 ? p * 4 : (p < 0.75 ? 2 - p * 4 : p * 4 - 4);
  }
  if (type === _W2) return _sn(phase) >= 0 ? 0.62 : -0.62;
  // 温暖三谐波锯齿（自带模拟低通听感，避免手机外放刺耳）
  return (_sn(phase) + 0.5 * _sn(phase * 2) + 0.25 * _sn(phase * 3)) * 0.58;
}

/** 向单声道 PCM 缓冲区叠加一段平滑包络音调（无爆音、支持指数/线性滑音） */
function _mt(ch, sr, {
  type = _W0,
  f0 = 440,
  f1 = f0,
  delay = 0,
  dur = 0.12,
  vol = 0.16,
  attack = 0.005,
  sustain = 0,
  linearFreq = false,
  decayK = 4.8,
}) {
  const startIdx = _mx(0, _fl(delay * sr));
  const total = _mx(1, _fl(dur * sr));
  const endIdx = _mn(ch.length, startIdx + total);
  const attN = _mx(1, _fl(attack * sr));
  const susEnd = _fl(sustain * sr);
  const tailFade = _mx(1, _fl(0.004 * sr));
  const ratio = f1 / _mx(1, f0);
  let phase = 0;

  for (let i = startIdx; i < endIdx; i++) {
    const k = i - startIdx;
    const u = k / total;
    const freq = linearFreq ? (f0 + (f1 - f0) * u) : (f0 * Math.pow(ratio, u));
    phase += (PI2 * freq) / sr;
    let env = 1;
    if (k < attN) {
      env = k / attN;
    } else if (k > susEnd) {
      const du = (k - susEnd) / _mx(1, total - susEnd);
      env = _ex(-decayK * du);
    }
    const rem = endIdx - 1 - i;
    if (rem < tailFade) env *= rem / tailFade;
    ch[i] += sampleWave(type, phase) * vol * env;
  }
}

/** 向单声道 PCM 缓冲区叠加一段短促带通滤波噪声（用于相机快门咔嚓声） */
function _mn2(ch, sr, { delay = 0, dur = 0.036, vol = 0.18, cutoff = 3200, seed = 1337 }) {
  const startIdx = _mx(0, _fl(delay * sr));
  const total = _mx(1, _fl(dur * sr));
  const endIdx = _mn(ch.length, startIdx + total);
  const attN = _mx(1, _fl(0.004 * sr));
  const alpha = _mn(0.95, _mx(0.05, (PI2 * cutoff) / (sr + PI2 * cutoff)));
  let s = seed | 0;
  let lp = 0;
  let prev = 0;

  for (let i = startIdx; i < endIdx; i++) {
    s = (s * 1664525 + 1013904223) | 0;
    const raw = ((s >>> 0) / 0xffffffff) * 2 - 1;
    lp += alpha * (raw - lp);
    const hp = lp - prev * 0.65;
    prev = lp;
    const k = i - startIdx;
    const u = k / total;
    const env = (k < attN ? k / attN : _ex(-5.5 * u));
    ch[i] += hp * vol * env;
  }
}

/** 软限幅，防止多声部和弦在手机外放破音 */
function softLimit(ch) {
  for (let i = 0; i < ch.length; i++) {
    const x = ch[i];
    if (x > 0.7 || x < -0.7) ch[i] = Math.tanh(x);
  }
}

export class AudioEngine {
  constructor(platform) {
    this.platform = platform;
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.bgmMuted = false;
    this.paused = false;
    this.cache = new Map();
    this.lastPlayed = new Map();
    this.movement = null;
    this.musicBus = null;
  }

  /** 真机上 AudioContext 若支持 resume 且处于 suspended，在发声前自动恢复 */
  ensureRunning() {
    try {
      if (this.ctx && this.ctx.state === 'suspended' && !this.paused && typeof this.ctx.resume === 'function') {
        this.ctx.resume();
      }
    } catch { /* ignore */ }
  }

  init() {
    if (this.ctx) {
      this.ensureRunning();
      return;
    }
    const ctx = this.platform.createAudioContext();
    if (!ctx) return;
    if (typeof ctx.createBuffer !== 'function' || typeof ctx.createBufferSource !== 'function') return;
    this.ctx = ctx;
    this.ensureRunning();

    // 优先挂一个总音量 GainNode；若真机 createGain 异常则直接连 destination，绝不导致全静音
    try {
      if (typeof ctx.createGain === 'function') {
        const master = ctx.createGain();
        if (master && master.gain && 'value' in master.gain) {
          master.gain.value = this.muted ? 0 : 0.9;
        }
        master.connect(ctx.destination);
        this.master = master;
      }
    } catch {
      this.master = null;
    }
    if (this.master) {
      this.musicBus = ctx.createGain();
      this.musicBus.connect(this.master);
    }
  }

  setPaused(p) {
    this.paused = p;
    if (!this.ctx) return;
    try {
      if (p && typeof this.ctx.suspend === 'function') this.ctx.suspend();
      else if (!p && typeof this.ctx.resume === 'function') this.ctx.resume();
    } catch { /* ignore */ }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.master.gain && 'value' in this.master.gain) {
      try { this.master.gain.value = this.muted ? 0 : 0.9; } catch { /* ignore */ }
    }
    return this.muted;
  }

  toggleBgm() {
    this.bgmMuted = !this.bgmMuted;
    return this.bgmMuted;
  }

  allow(key, minGapMs = 45) {
    if (!this.ctx || this.muted || this.paused) return false;
    this.ensureRunning();
    const now = this.platform.now();
    const prev = this.lastPlayed.get(key);
    if (prev !== undefined && now - prev < minGapMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  /** 获取或预合成单个音效的 PCM AudioBuffer，并用最通用的 src.start() 零参数直接播放 */
  playBuf(key, dur, renderFn, bus = this.master) {
    if (!this.ctx || this.muted || this.paused) return;
    this.ensureRunning();
    try {
      let buf = key ? this.cache.get(key) : null;
      if (!buf) {
        const sr = Number(this.ctx.sampleRate) > 0 ? this.ctx.sampleRate : 44100;
        const len = _mx(64, _fl(sr * dur));
        buf = this.ctx.createBuffer(1, len, sr);
        const ch = buf.getChannelData(0);
        renderFn(ch, sr);
        softLimit(ch);
        if (key) this.cache.set(key, buf);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(bus || this.ctx.destination);
      src.start();
    } catch { /* ignore */ }
  }

  railBeat(tick, running, braking = false) {
    if (!this.ctx || this.muted || this.bgmMuted || this.paused) return;
    const step = ((tick % 32) + 32) % 32;
    const mode = braking ? 2 : (running ? 1 : 0);
    const key = `bgm_${mode}_${step}`;
    this.playBuf(key, 0.24, (ch, sr) => {
      const strong = step % 4 === 0;
      const offbeat = step % 4 === 2;
      const bar = _fl(step / 8) % 4;

      // 1) Warm punchy kick & brushed train shuffle groove
      if (strong) {
        _mt(ch, sr, { type: _W0, f0: running ? 132 : 104, f1: 48, dur: 0.11, vol: running ? 0.20 : 0.09, decayK: 5.2 });
      }
      if (running) {
        if (offbeat || braking) {
          _mn2(ch, sr, { delay: 0, dur: braking ? 0.045 : 0.036, vol: offbeat ? 0.09 : 0.055, cutoff: offbeat ? 4200 : 5800, seed: 211 + step * 17 });
        } else if (step % 2 === 1) {
          _mn2(ch, sr, { delay: 0.01, dur: 0.022, vol: 0.04, cutoff: 6400, seed: 97 + step });
        }
      } else if (offbeat) {
        _mn2(ch, sr, { delay: 0, dur: 0.026, vol: 0.032, cutoff: 4800, seed: 313 + step });
      }

      // 2) Bouncy upright walking bass
      if (step % 2 === 0) {
        const bassArr = running ? BGM_BASS_RUN : BGM_BASS_LOAD;
        const bassF = bassArr[_fl(step / 4) % bassArr.length] * (strong ? 1 : 1.25);
        _mt(ch, sr, { type: _W1, f0: bassF, f1: bassF * 0.99, dur: 0.17, vol: running ? 0.11 : 0.075, decayK: 4.4 });
      }

      // 3) Warm jazz marimba chord stab on downbeats
      if (strong || (running && offbeat && step % 8 === 6)) {
        const chord = BGM_CHORDS[bar];
        const cVol = running ? 0.036 : 0.028;
        for (let ci = 0; ci < chord.length; ci++) {
          _mt(ch, sr, { type: _W0, f0: chord[ci], f1: chord[ci], delay: ci * 0.008, dur: 0.18, vol: cVol, decayK: 4.8 });
        }
      }

      // 4) Playful lead marimba / brass hook melody
      const melArr = running ? BGM_RUN_MEL : BGM_LOAD_MEL;
      const note = melArr[step];
      if (note > 0) {
        const leadF = braking ? note * 1.12246 : note;
        _mt(ch, sr, {
          type: running ? _W1 : _W0,
          f0: leadF,
          f1: leadF,
          dur: running ? 0.14 : 0.19,
          vol: running ? 0.078 : 0.052,
          decayK: 4.6,
        });
        _mt(ch, sr, {
          type: _W0,
          f0: leadF * 2,
          f1: leadF * 2,
          dur: 0.06,
          vol: running ? 0.024 : 0.015,
          decayK: 7.2,
        });
      }
    }, this.musicBus || this.master);
  }

  launch(count = 1, perfect = false) {
    if (!this.allow('launch', 45)) return;
    const n = _mx(1, _mn(3, count));
    const key = `launch_${n}_${perfect ? 1 : 0}`;
    this.playBuf(key, 0.12 + (n - 1) * 0.03 + 0.03, (ch, sr) => {
      for (let i = 0; i < n; i++) {
        const f0 = (perfect ? 320 : 240) + i * 75;
        _mt(ch, sr, {
          type: perfect ? _W1 : _W0,
          f0,
          f1: f0 * 1.85,
          delay: i * 0.03,
          dur: 0.11,
          vol: 0.18,
          decayK: 4.8,
        });
      }
    });
  }

  grab(hasGrip = true, heavy = false) {
    if (heavy) this.platform.vibrate('light');
    if (!this.allow('grab', 42)) return;
    const key = `grab_${heavy ? 2 : (hasGrip ? 1 : 0)}`;
    this.playBuf(key, 0.10, (ch, sr) => {
      const f = heavy ? 130 : hasGrip ? 290 : 180;
      _mt(ch, sr, {
        type: _W1,
        f0: f,
        f1: f * 0.45,
        dur: 0.085,
        vol: heavy ? 0.28 : 0.17,
        decayK: 5.5,
      });
    });
  }

  undo() {
    if (!this.allow('undo', 50)) return;
    this.playBuf('undo', 0.12, (ch, sr) => {
      _mt(ch, sr, { type: _W0, f0: 380, f1: 210, dur: 0.10, vol: 0.18, decayK: 4.8 });
    });
  }

  whistle() {
    this.platform.vibrate('heavy');
    if (!this.allow('whistle', 250)) return;
    this.playBuf('whistle', 0.82, (ch, sr) => {
      for (const f of [311.13, 392.0, 466.16]) {
        // 起音微升 -> 稳鸣 -> 尾音微降的真实列车汽笛三和弦
        _mt(ch, sr, { type: 'saw', f0: f * 0.96, f1: f, delay: 0, dur: 0.10, vol: 0.13, attack: 0.06, sustain: 0.10, linearFreq: true, decayK: 1 });
        _mt(ch, sr, { type: 'saw', f0: f, f1: f, delay: 0.08, dur: 0.46, vol: 0.13, attack: 0.02, sustain: 0.42, decayK: 2.5 });
        _mt(ch, sr, { type: 'saw', f0: f, f1: f * 0.91, delay: 0.50, dur: 0.30, vol: 0.12, attack: 0.015, linearFreq: true, decayK: 5.2 });
      }
    });
  }

  brakeScreech() {
    this.platform.vibrate('heavy');
    if (!this.allow('brake', 600)) return;
    this.playBuf('brake', 0.40, (ch, sr) => {
      _mt(ch, sr, { type: 'saw', f0: 920, f1: 640, dur: 0.38, vol: 0.14, decayK: 4.5 });
      _mn2(ch, sr, { delay: 0, dur: 0.24, vol: 0.08, cutoff: 2100, seed: 404 });
    });
  }

  throttle(speedRatio, powered) {
    if (!this.allow('throttle', 240)) return;
    const moving = speedRatio > 0.45;
    const base = (powered ? 84 : 148) * (moving ? 1.4 : 1);
    this.playBuf(`drive_${Number(powered)}_${Number(moving)}`, 0.39, (ch, sr) => {
      _mt(ch, sr, { type: powered ? _W3 : _W0, f0: base, f1: base * 1.7, dur: 0.38,
        vol: powered ? 0.20 : 0.12, attack: 0.018, sustain: 0.075, decayK: 3.4 });
      _mt(ch, sr, { f0: base * 2, f1: base * 3.4, delay: 0.016, dur: 0.33, vol: 0.07,
        attack: 0.025, sustain: 0.06, decayK: 4.2 });
      _mn2(ch, sr, { dur: 0.23, vol: 0.18, cutoff: powered ? 850 : 1550, seed: 610 });
    });
  }

  updateMovement(speedRatio, onRail, running) {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    this.musicBus?.gain.setTargetAtTime(running && !onRail ? 0 : 1, ctx.currentTime, 0.006);
    if (!this.movement) {
      if (!running || this.muted || this.paused || !ctx.createBiquadFilter) return;
      const noise = ctx.createBufferSource();
      noise.buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = noise.buffer.getChannelData(0);
      let seed = 8129;
      for (let i = 0; i < samples.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        samples[i] = seed / 0x80000000 - 1;
      }
      noise.loop = true;
      const movementVoice = (resonance) => {
        const band = ctx.createBiquadFilter();
        band.type = 'bandpass';
        band.Q.value = resonance;
        const volume = ctx.createGain();
        volume.gain.value = 0;
        noise.connect(band);
        band.connect(volume);
        volume.connect(this.master);
        return { band, volume };
      };
      this.movement = { wheels: movementVoice(0.72), air: movementVoice(0.48) };
      noise.start();
    }
    const ratio = _mn(1.65, _ab(speedRatio));
    const { wheels, air } = this.movement;
    const level = running && !this.paused ? ratio : 0;
    wheels.band.frequency.setTargetAtTime(490 + ratio * 1040, ctx.currentTime, 0.008);
    air.band.frequency.setTargetAtTime(260 + ratio * 185, ctx.currentTime, 0.008);
    wheels.volume.gain.setTargetAtTime(onRail ? level * 0.20 : 0, ctx.currentTime, 0.004);
    air.volume.gain.setTargetAtTime(onRail ? 0 : level * 0.10, ctx.currentTime, 0.008);
  }

  landing(strength, kind) {
    if (!this.allow('landing', 180)) return;
    const clean = kind === 'clean';
    const heavy = kind === 'hard' || (!clean && strength > 200);
    const volume = heavy ? 0.24 : clean ? 0.105 : 0.14;
    this.playBuf(clean ? 'landing_clean' : heavy ? 'landing_heavy' : 'landing', 0.22, (ch, sr) => {
      _mt(ch, sr, { type: _W1, f0: 105, f1: 38, dur: 0.20, vol: volume, decayK: 5 });
      _mn2(ch, sr, { dur: 0.038, vol: 0.16, cutoff: 4500, seed: 741 });
      if (clean) _mn2(ch, sr, { delay: 0.014, dur: 0.18, vol: 0.20, cutoff: 3100, seed: 748 });
      _mn2(ch, sr, { delay: 0, dur: 0.10, vol: volume * 0.4, cutoff: 750, seed: 742 });
      if (heavy) _mn2(ch, sr, { delay: 0.02, dur: 0.14, vol: 0.09, cutoff: 1450, seed: 743 });
    });
  }

  snap() {
    if (!this.allow('snap', 55)) return;
    this.playBuf('snap', 0.11, (ch, sr) => {
      _mt(ch, sr, { type: _W2, f0: 520, f1: 140, dur: 0.09, vol: 0.16, decayK: 5.2 });
    });
  }

  towerTension() {
    if (!this.allow('tower_tension', 280)) return;
    this.playBuf('tower_tension', 0.24, (ch, sr) => {
      _mt(ch, sr, { type: _W3, f0: 165, f1: 370, dur: 0.22, vol: 0.09, decayK: 1.4 });
      _mn2(ch, sr, { delay: 0.03, dur: 0.16, vol: 0.058, cutoff: 1200, seed: 602 });
    });
  }

  duck() {
    if (!this.allow('duck', 120)) return;
    this.playBuf('duck', 0.20, (ch, sr) => {
      _mn2(ch, sr, { dur: 0.16, vol: 0.13, cutoff: 2200, seed: 975 });
      _mt(ch, sr, { type: _W0, f0: 410, f1: 145, dur: 0.16, vol: 0.08, decayK: 5 });
    });
  }

  duckRelease() {
    if (!this.allow('duckRelease', 150)) return;
    this.playBuf('duckRelease', 0.27, (ch, sr) => {
      _mt(ch, sr, { type: _W1, f0: 98, f1: 265, dur: 0.20, vol: 0.16, decayK: 3.8 });
      _mt(ch, sr, { type: _W0, f0: 325, f1: 148, delay: 0.055, dur: 0.18, vol: 0.08, decayK: 4.9 });
    });
  }

  crateCrack() {
    if (!this.allow('wood', 90)) return;
    this.playBuf('wood', 0.16, (ch, sr) => {
      _mn2(ch, sr, { dur: 0.055, vol: 0.28, cutoff: 4100, seed: 333 });
      _mn2(ch, sr, { delay: 0.035, dur: 0.085, vol: 0.16, cutoff: 2300, seed: 334 });
      _mt(ch, sr, { type: _W1, f0: 230, f1: 75, dur: 0.12, vol: 0.16, decayK: 6 });
    });
  }

  towerSnap() {
    if (!this.allow('tower_snap', 95)) return;
    this.playBuf('tower_snap', 0.16, (ch, sr) => {
      _mn2(ch, sr, { delay: 0, dur: 0.085, vol: 0.21, cutoff: 4300, seed: 927 });
      _mt(ch, sr, { type: _W2, f0: 620, f1: 117, dur: 0.13, vol: 0.17, decayK: 7 });
    });
  }

  bonk() {
    this.platform.vibrate('medium');
    if (!this.allow('bonk', 55)) return;
    this.playBuf('bonk', 0.20, (ch, sr) => {
      _mt(ch, sr, { type: 'saw', f0: 175, f1: 48, dur: 0.18, vol: 0.30, decayK: 5.0 });
    });
  }

  fall() {
    if (!this.allow('fall', 65)) return;
    const slot = _fl(_rn() * 4);
    const start = 560 + slot * 70;
    this.playBuf(`fall_${slot}`, 0.36, (ch, sr) => {
      _mt(ch, sr, { type: _W0, f0: start, f1: 160, dur: 0.34, vol: 0.16, decayK: 4.5 });
    });
  }

  /** 行车期零干扰高光快门音（清脆咔嚓 + 轻灵闪星） */
  shutterSnap() {
    this.platform.vibrate('light');
    if (!this.allow('shutter', 220)) return;
    this.playBuf('shutter', 0.22, (ch, sr) => {
      _mn2(ch, sr, { delay: 0, dur: 0.032, vol: 0.24, cutoff: 3800, seed: 701 });
      _mn2(ch, sr, { delay: 0.048, dur: 0.038, vol: 0.18, cutoff: 2500, seed: 702 });
      _mt(ch, sr, { type: _W0, f0: 1174.66, f1: 1760, delay: 0.03, dur: 0.16, vol: 0.14, decayK: 5.0 });
    });
  }

  /** 到站 MVP 大称号解锁专属音效：相机快门「咔嚓！」+ 闪亮街机金色号角大琶音 + 重震动 */
  achievementUnlock() {
    this.platform.vibrate('heavy');
    if (!this.ctx || this.muted || this.paused) return;
    this.playBuf('ach_unlock', 0.88, (ch, sr) => {
      _mn2(ch, sr, { delay: 0, dur: 0.035, vol: 0.25, cutoff: 3600, seed: 901 });
      _mn2(ch, sr, { delay: 0.055, dur: 0.045, vol: 0.20, cutoff: 2400, seed: 902 });
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        _mt(ch, sr, {
          type: i >= 3 ? _W1 : 'saw',
          f0: f,
          f1: f,
          delay: 0.04 + i * 0.065,
          dur: i === 4 ? 0.54 : 0.25,
          vol: i === 4 ? 0.22 : 0.16,
          attack: 0.012,
          decayK: 4.5,
        });
      });
    });
  }

  skyRing(tier = 1) {
    if (!this.allow('skyRing', 45)) return;
    const step = _mx(0, _mn(5, tier - 1));
    const notes = [880, 987.77, 1108.73, 1318.5, 1479.98, 1760];
    const f = notes[step];
    this.playBuf(`ring_${step}`, 0.22, (ch, sr) => {
      _mt(ch, sr, { type: _W1, f0: f, f1: f * 1.25, dur: 0.14, vol: 0.20, decayK: 5.0 });
      _mt(ch, sr, { type: _W0, f0: f * 1.5, f1: f * 1.5, delay: 0.045, dur: 0.16, vol: 0.15, decayK: 4.8 });
    });
  }

  toyPop(kind, streak) {
    if (!this.allow('toy', 32)) return;
    const step = _mx(0, _mn(5, streak - 1));
    const pitch = [523.25, 587.33, 659.25, 783.99, 880, 1046.50][step];
    const bell = kind === 'bell', gem = kind === 'gem';
    this.playBuf(`toy_${kind}_${step}`, 0.22, (ch, sr) => {
      if (!bell) _mn2(ch, sr, { delay: 0, dur: 0.042, vol: 0.28, cutoff: 3600, seed: 771 });
      _mt(ch, sr, { type: bell ? _W0 : _W1, f0: pitch, f1: pitch * 1.06, dur: 0.17, vol: 0.23, decayK: 4.8 });
      if (bell || gem) _mt(ch, sr, { type: _W0, f0: pitch * 2, f1: pitch * 2, delay: 0.028, dur: 0.16, vol: 0.12, decayK: 5.5 });
    });
  }

  kingFall() {
    if (!this.allow('king_fall', 140)) return;
    this.playBuf('king_fall', 0.34, (ch, sr) => {
      _mt(ch, sr, { type: _W0, f0: 890, f1: 115, dur: 0.31, vol: 0.22, decayK: 2.2 });
      _mt(ch, sr, { type: _W1, f0: 165, f1: 94, delay: 0.17, dur: 0.13, vol: 0.085, decayK: 3.5 });
    });
  }

  fanfare() {
    this.platform.vibrate('medium');
    if (!this.ctx || this.muted || this.paused) return;
    this.playBuf('fanfare', 0.65, (ch, sr) => {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        _mt(ch, sr, {
          type: _W1,
          f0: f,
          f1: f,
          delay: i * 0.09,
          dur: 0.34,
          vol: 0.20,
          decayK: 4.6,
        });
      });
    });
  }

  /** 乐高积木卡扣咬合音效：清脆双响「咔-哒！」+ 轻触觉震动 */
  legoSnap(isSpecial = false) {
    this.platform.vibrate('light');
    if (!this.allow('lego_snap', 38)) return;
    const key = isSpecial ? 'lego_snap_sp' : 'lego_snap_base';
    this.playBuf(key, 0.14, (ch, sr) => {
      _mn2(ch, sr, { delay: 0, dur: 0.018, vol: 0.22, cutoff: 4200, seed: 303 });
      _mt(ch, sr, { type: _W1, f0: isSpecial ? 587.33 : 493.88, f1: isSpecial ? 880 : 698.46, delay: 0.005, dur: 0.045, vol: 0.20, decayK: 6.2 });
      _mn2(ch, sr, { delay: 0.036, dur: 0.022, vol: 0.24, cutoff: 4800, seed: 505 });
      _mt(ch, sr, { type: _W0, f0: isSpecial ? 1174.66 : 987.77, f1: isSpecial ? 1567.98 : 1318.5, delay: 0.038, dur: 0.08, vol: 0.22, decayK: 5.5 });
    });
  }

  /** 跑酷仔短跳的轻音效 */
  jump() {
    this.platform.vibrate('light');
    if (!this.allow('jump', 120)) return;
    this.playBuf('jump', 0.15, (ch, sr) => {
      _mt(ch, sr, { type: _W1, f0: 210, f1: 590, delay: 0, dur: 0.15, vol: 0.24, decayK: 4.2 });
    });
  }

  /** 阵型羁绊点亮：温暖五声音阶琶音 */
  skillChime() {
    this.platform.vibrate('medium');
    if (!this.allow('skillChime', 200)) return;
    this.playBuf('skillChime', 0.42, (ch, sr) => {
      [523.25, 659.25, 783.99, 987.77, 1174.66].forEach((f, i) => {
        _mt(ch, sr, { type: _W1, f0: f, f1: f * 1.01, delay: i * 0.05, dur: 0.2, vol: 0.17, decayK: 4.6 });
      });
    });
  }

  /** 切换角色卡片时的性格音调反馈 */
  characterSwitch(typeId = 'thin') {
    if (!this.allow('char_sw', 45)) return;
    const key = `char_sw_${typeId}`;
    this.playBuf(key, 0.16, (ch, sr) => {
      const pitchMap = {
        fat: [164.81, 196.00],
        acrobat: [587.33, 880.00],

        vip: [659.25, 1046.50],
        thin: [523.25, 659.25],
      };
      const [f0, f1] = pitchMap[typeId] || pitchMap.thin;
      _mt(ch, sr, { type: typeId === 'fat' ? 'saw' : _W1, f0, f1, delay: 0, dur: 0.07, vol: 0.16, decayK: 5.0 });
      _mt(ch, sr, { type: _W0, f0: f1, f1: f1 * 1.12, delay: 0.055, dur: 0.09, vol: 0.18, decayK: 5.2 });
    });
  }

  /** 滚动手牌发牌 / 洗牌换牌音效 */
  cardDeal(isRare = false) {
    if (!this.allow('card_deal', 45)) return;
    const key = isRare ? 'card_deal_rare' : 'card_deal_norm';
    this.playBuf(key, 0.13, (ch, sr) => {
      _mn2(ch, sr, { delay: 0, dur: 0.026, vol: 0.16, cutoff: 3600, seed: 411 });
      _mt(ch, sr, {
        type: _W1,
        f0: isRare ? 783.99 : 587.33,
        f1: isRare ? 1174.66 : 880,
        delay: 0.014,
        dur: 0.09,
        vol: 0.17,
        decayK: 6.0,
      });
    });
  }

  /** 自走棋商店升本清脆叮当上行和弦音效 */
  shopLevelUp() {
    this.platform.vibrate('medium');
    if (!this.allow('shop_lv_up', 120)) return;
    this.playBuf('shop_lv_up', 0.36, (ch, sr) => {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        _mt(ch, sr, { type: _W1, f0: f, f1: f * 1.015, delay: i * 0.045, dur: 0.22, vol: 0.18, decayK: 5.0 });
      });
    });
  }

  /** 结算页分数滚动老虎机跳字滴答音效（随分值升高音调上扬） */
  scoreTick(stepIdx = 0) {
    if (!this.allow('score_tick', 36)) return;
    const slot = _mx(0, _mn(12, stepIdx | 0));
    const key = `score_tick_${slot}`;
    this.playBuf(key, 0.055, (ch, sr) => {
      const f = 440 + slot * 52;
      _mt(ch, sr, { type: _W1, f0: f, f1: f * 1.15, dur: 0.045, vol: 0.14, decayK: 6.8 });
    });
  }

  /** 结算页段位大章重锤盖下音效（按 C/B/A/S/SS 逐级增强气势） */
  rankStamp(rankIdx = 1) {
    this.platform.vibrate(rankIdx >= 3 ? 'heavy' : 'medium');
    if (!this.allow('rank_stamp', 160)) return;
    const key = `rank_stamp_${rankIdx}`;
    this.playBuf(key, 0.38, (ch, sr) => {
      // 重锤低频冲击
      _mt(ch, sr, { type: 'saw', f0: 150, f1: 46, delay: 0, dur: 0.14, vol: 0.28, decayK: 5.2 });
      _mn2(ch, sr, { delay: 0, dur: 0.045, vol: 0.22, cutoff: 2200, seed: 808 });
      if (rankIdx >= 3) {
        // S / SS 级追加金光大三和弦
        const notes = rankIdx >= 4 ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((f, i) => {
          _mt(ch, sr, { type: _W1, f0: f, f1: f, delay: 0.03 + i * 0.035, dur: 0.24, vol: 0.16, decayK: 4.5 });
        });
      }
    });
  }

  /** 玩具汽笛：备战期点击车头触发双音小火车鸣笛 */
  trainHorn() {
    this.platform.vibrate('light');
    if (!this.allow('horn', 180)) return;
    this.playBuf('horn', 0.34, (ch, sr) => {
      _mt(ch, sr, { type: 'saw', f0: 349, f1: 355, delay: 0, dur: 0.24, vol: 0.14, decayK: 3.5 });
      _mt(ch, sr, { type: _W1, f0: 440, f1: 446, delay: 0.02, dur: 0.28, vol: 0.16, decayK: 3.2 });
    });
  }

  /** 保龄球全倒慢镜喜剧音效 */
  bowlingStrike() {
    this.platform.vibrate('heavy');
    if (!this.allow('strike', 350)) return;
    this.playBuf('strike', 0.42, (ch, sr) => {
      _mn2(ch, sr, { delay: 0, dur: 0.14, vol: 0.24, cutoff: 3200, seed: 77 });
      [880, 1120, 740, 1340].forEach((f, i) => _mt(ch, sr, { type: _W1, f0: f, f1: f * 0.72, delay: i * 0.04, dur: 0.12, vol: 0.14, decayK: 7 }));
    });
  }

}
