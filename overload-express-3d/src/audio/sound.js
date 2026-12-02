// WebAudio 合成音效：引擎音调随载重/速度、三套喇叭、尖叫、涡轮、撞击、捡钱、结算音阶。
export class SoundManager {
  constructor(horn = 'classic', muted = false) {
    this.ctx = null;
    this.master = null;
    this.engine = null;
    this.hornType = horn;
    this.muted = muted;
    this.engineActive = false;
    this._noise = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
      this.ctx = new Ctor();
    } catch {
      return;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.6;
    this.master.connect(this.ctx.destination);
    this._buildNoise();
    this._buildEngine();
  }

  _buildNoise() {
    const len = this.ctx.sampleRate * 1.2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    this._noise = buf;
  }

  _buildEngine() {
    const ctx = this.ctx;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'square';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const gain2 = ctx.createGain();
    gain2.gain.value = 0.35;
    osc1.connect(filter);
    osc2.connect(gain2);
    gain2.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc1.frequency.value = 60;
    osc2.frequency.value = 91;
    osc1.start();
    osc2.start();
    this.engine = { osc1, osc2, filter, gain };
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.6;
  }

  setHorn(type) {
    this.hornType = type;
  }

  setEngine(active, speed = 0, load = 0) {
    if (!this.engine) return;
    const t = this.ctx.currentTime;
    const target = active ? 0.035 + Math.min(0.03, speed * 0.0012) : 0;
    this.engine.gain.gain.setTargetAtTime(target, t, 0.15);
    if (active) {
      const rpm = 52 + speed * 3.4 + load * 26;
      this.engine.osc1.frequency.setTargetAtTime(rpm, t, 0.12);
      this.engine.osc2.frequency.setTargetAtTime(rpm * 1.51, t, 0.12);
      this.engine.filter.frequency.setTargetAtTime(320 + speed * 22 + load * 120, t, 0.2);
    }
  }

  _tone(freq, start, dur, { type = 'sine', gain = 0.08, slideTo = null, attack = 0.01 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(gain, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  _noiseBurst(dur, { freq = 800, gain = 0.12, type = 'bandpass', slideTo = null, q = 1 } = {}) {
    if (!this.ctx || !this._noise) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this._noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start();
    src.stop(ctx.currentTime + dur + 0.02);
  }

  horn() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.hornType === 'indian') {
      this._tone(520, now, 0.16, { type: 'square', gain: 0.05 });
      this._tone(660, now + 0.17, 0.16, { type: 'square', gain: 0.05 });
      this._tone(587, now + 0.34, 0.3, { type: 'square', gain: 0.045, slideTo: 523 });
    } else if (this.hornType === 'party') {
      const notes = [523, 659, 784, 659, 880];
      notes.forEach((f, i) => this._tone(f, now + i * 0.09, 0.1, { type: 'triangle', gain: 0.06 }));
    } else {
      this._tone(415, now, 0.34, { type: 'square', gain: 0.04 });
      this._tone(523, now, 0.34, { type: 'square', gain: 0.035 });
    }
  }

  discoHonk() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._tone(330, now, 0.16, { type: 'sawtooth', gain: 0.047, slideTo: 392, attack: 0.018 });
    this._tone(550, now + 0.18, 0.24, { type: 'square', gain: 0.034, slideTo: 466, attack: 0.014 });
    this._tone(98, now, 0.11, { type: 'triangle', gain: 0.072 });
    this._tone(147, now + 0.13, 0.085, { type: 'triangle', gain: 0.05 });
    this._tone(196, now + 0.285, 0.14, { type: 'triangle', gain: 0.065, slideTo: 98 });
  }

  scream() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._tone(840 + Math.random() * 260, now, 0.5, { type: 'triangle', gain: 0.045, slideTo: 380 });
    this._noiseBurst(0.4, { freq: 1600, gain: 0.03, type: 'bandpass', q: 2 });
  }

  crash(kind = 'rear') {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (kind === 'cow') {
      this._tone(110, now, 0.4, { type: 'sine', gain: 0.2, slideTo: 60 });
      this._tone(330, now + 0.05, 0.5, { type: 'triangle', gain: 0.05, slideTo: 220 });
    } else if (kind === 'height' || kind === 'sweep') {
      this._noiseBurst(0.22, { freq: 2400, gain: 0.1, type: 'highpass', slideTo: 900 });
      this._tone(280, now, 0.16, { type: 'square', gain: 0.055, slideTo: 120 });
    } else if (kind === 'smash') {
      this._noiseBurst(0.24, { freq: 1400, gain: 0.13, type: 'bandpass', slideTo: 420, q: 0.9 });
      this._tone(210, now, 0.14, { type: 'triangle', gain: 0.09, slideTo: 85 });
    } else if (kind === 'bump') {
      this._tone(150, now, 0.14, { type: 'sine', gain: 0.12, slideTo: 65 });
      this._tone(310, now + 0.04, 0.12, { type: 'triangle', gain: 0.04, slideTo: 220 });
    } else if (kind === 'ped') {
      this._tone(640, now, 0.18, { type: 'triangle', gain: 0.05, slideTo: 920 });
      this._tone(120, now, 0.15, { type: 'sine', gain: 0.1, slideTo: 70 });
    } else {
      this._tone(95, now, 0.28, { type: 'sine', gain: 0.18, slideTo: 42 });
      this._noiseBurst(0.22, { freq: 900, gain: 0.1, type: 'lowpass' });
    }
  }

  suspensionCreak(loadRatio = 0.5) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const base = 360 - Math.min(1, Math.max(0, loadRatio)) * 165;
    this._tone(base, now, 0.12, { type: 'sawtooth', gain: 0.028, slideTo: base * 0.72 });
    this._tone(base * 1.32, now + 0.04, 0.08, { type: 'triangle', gain: 0.025, slideTo: base * 0.95 });
  }

  wobbleCreak() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._tone(310, now, 0.13, { type: 'sawtooth', gain: 0.036, slideTo: 470, attack: 0.02 });
    this._tone(455, now + 0.085, 0.16, { type: 'triangle', gain: 0.031, slideTo: 205 });
    this._tone(245, now + 0.19, 0.11, { type: 'sawtooth', gain: 0.018, slideTo: 315 });
    this._tone(145, now + 0.09, 0.27, { type: 'triangle', gain: 0.045, slideTo: 63, attack: 0.05 });
    this._noiseBurst(0.28, { freq: 1000, gain: 0.03, slideTo: 420, q: 1.4 });
  }

  coin() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._tone(1320, now, 0.07, { type: 'triangle', gain: 0.05 });
    this._tone(1760, now + 0.06, 0.1, { type: 'triangle', gain: 0.04 });
  }

  pickup(type) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (type === 'turbo') {
      this._noiseBurst(0.5, { freq: 320, gain: 0.12, type: 'bandpass', slideTo: 2600, q: 1.6 });
      this._tone(180, now, 0.4, { type: 'sawtooth', gain: 0.06, slideTo: 420 });
    } else if (type === 'time') {
      this._tone(1046, now, 0.12, { type: 'triangle', gain: 0.06 });
      this._tone(1568, now + 0.1, 0.18, { type: 'triangle', gain: 0.05 });
    } else {
      this.coin();
    }
  }

  countTick() {
    if (!this.ctx) return;
    this._tone(880, this.ctx.currentTime, 0.06, { type: 'square', gain: 0.04 });
  }

  whoosh() {
    if (!this.ctx) return;
    this._noiseBurst(0.35, { freq: 1800, gain: 0.05, type: 'bandpass', slideTo: 400, q: 1.2 });
  }

  turbo() {
    this.pickup('turbo');
  }

  grade(grade) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const seq = grade === 'SS' ? [523, 659, 784, 1046, 1318] : grade === 'S' ? [523, 659, 784, 1046] : grade === 'A' ? [523, 659, 784] : grade === 'B' ? [440, 554] : [330, 392];
    seq.forEach((f, i) => this._tone(f, now + i * 0.13, 0.24, { type: 'triangle', gain: 0.07 }));
  }

  depart() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.horn();
    this._tone(220, now + 0.3, 0.35, { type: 'sawtooth', gain: 0.05, slideTo: 330 });
  }

  shutter() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._noiseBurst(0.06, { freq: 3200, gain: 0.14, type: 'highpass' });
    this._tone(1600, now, 0.04, { type: 'square', gain: 0.045, slideTo: 420 });
    this._tone(980, now + 0.055, 0.07, { type: 'triangle', gain: 0.05, slideTo: 1480 });
  }

  bungeeSnap() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._tone(280, now, 0.22, { type: 'triangle', gain: 0.11, slideTo: 720 });
    this._tone(520, now + 0.08, 0.18, { type: 'sine', gain: 0.07, slideTo: 180 });
  }

  balloon() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._tone(440, now, 0.14, { type: 'sine', gain: 0.06, slideTo: 880 });
    this._tone(660, now + 0.08, 0.18, { type: 'triangle', gain: 0.05, slideTo: 1180 });
  }

  superHorn() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.horn();
    this._tone(220, now, 0.45, { type: 'sawtooth', gain: 0.08, slideTo: 180 });
    this._tone(330, now, 0.45, { type: 'square', gain: 0.06, slideTo: 290 });
  }

  magnet() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._tone(520, now, 0.2, { type: 'sine', gain: 0.05, slideTo: 1040 });
    this._tone(780, now + 0.1, 0.22, { type: 'triangle', gain: 0.05, slideTo: 1320 });
  }

  slip() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._tone(920, now, 0.24, { type: 'sine', gain: 0.06, slideTo: 320 });
    this._tone(320, now + 0.22, 0.18, { type: 'sine', gain: 0.05, slideTo: 760 });
  }

  poseClick() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._tone(680, now, 0.05, { type: 'triangle', gain: 0.045, slideTo: 960 });
  }

  nearMissChime(combo = 1) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const step = Math.min(5, Math.max(1, combo)) - 1;
    const root = 660 * Math.pow(1.122, step);
    this._tone(root, now, 0.08, { type: 'triangle', gain: 0.055, slideTo: root * 1.25 });
    this._tone(root * 1.5, now + 0.05, 0.11, { type: 'sine', gain: 0.045 });
  }

  closeDuckChime() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._tone(587, now, 0.08, { type: 'triangle', gain: 0.06 });
    this._tone(880, now + 0.06, 0.1, { type: 'triangle', gain: 0.06 });
    this._tone(1174, now + 0.12, 0.14, { type: 'sine', gain: 0.055 });
  }

  cowMoo() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._tone(108, now, 0.68, { gain: 0.13, slideTo: 62, attack: 0.1 });
    this._tone(216, now + 0.035, 0.56, { type: 'triangle', gain: 0.055, slideTo: 124, attack: 0.085 });
  }

  spicyTurbo() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._noiseBurst(0.42, { freq: 3800, gain: 0.11, type: 'highpass', slideTo: 2400 });
    this._tone(175, now + 0.025, 0.44, { type: 'sawtooth', gain: 0.055, slideTo: 720, attack: 0.06 });
    this._tone(350, now + 0.075, 0.36, { type: 'triangle', gain: 0.035, slideTo: 1440, attack: 0.045 });
  }

  stuntFanfare() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const chords = [[392, 494, 587], [523, 659, 784], [659, 784, 1047]];
    chords.forEach((chord, beat) => {
      const start = now + beat * 0.105;
      const duration = beat === chords.length - 1 ? 0.22 : 0.095;
      this._tone(chord[0], start, duration, { type: 'square', gain: 0.029, attack: 0.004 });
      for (const freq of chord.slice(1)) {
        this._tone(freq, start, duration, { type: 'triangle', gain: 0.026, attack: 0.006 });
      }
    });
  }

  dareComplete() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.coin();
    this._tone(2200, now + 0.09, 0.09, { type: 'triangle', gain: 0.03, slideTo: 1300, attack: 0.003 });
    this._tone(392, now + 0.16, 0.33, { type: 'triangle', gain: 0.045 });
    for (const freq of [523, 659, 784, 1047]) {
      this._tone(freq, now + 0.16, 0.36, { type: 'triangle', gain: 0.032, attack: 0.015 });
    }
  }

  comicPop() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._tone(690, now, 0.095, { gain: 0.078, slideTo: 185, attack: 0.003 });
    this._tone(1220, now, 0.05, { type: 'triangle', gain: 0.027, slideTo: 410, attack: 0.002 });
  }
}
