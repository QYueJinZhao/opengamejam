// Lightweight procedural WebAudio synth: real wheel-RPM engine hum, rocket roar & material impacts.
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engOsc = null;
    this.engGain = null;
    this.rocketNoise = null;
    this.rocketGain = null;
    this.lastImpactAt = 0;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();

    // Continuous engine sawtooth -> lowpass -> gain
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 55;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    osc.connect(lp); lp.connect(gain); gain.connect(this.ctx.destination);
    osc.start();
    this.engOsc = osc; this.engFilter = lp; this.engGain = gain;

    // Continuous rocket noise -> bandpass -> gain
    const buf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf; noise.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.6;
    const rGain = this.ctx.createGain();
    rGain.gain.value = 0;
    noise.connect(bp); bp.connect(rGain); rGain.connect(this.ctx.destination);
    noise.start();
    this.rocketGain = rGain;
  }

  updateContinuous(running, wheelRpm, enginePitch, hasEngine, rocketFiring) {
    if (!this.ctx || !this.engGain) return;
    const now = this.ctx.currentTime;
    const engVol = !this.muted && running && hasEngine ? 0.045 + Math.min(0.055, wheelRpm * 0.09) : 0;
    const freq = (46 + wheelRpm * 135) * enginePitch;
    this.engOsc.frequency.setTargetAtTime(freq, now, 0.04);
    this.engFilter.frequency.setTargetAtTime(220 + wheelRpm * 520, now, 0.05);
    this.engGain.gain.setTargetAtTime(engVol, now, 0.05);
    this.rocketGain.gain.setTargetAtTime(!this.muted && running && rocketFiring ? 0.14 : 0, now, 0.03);
  }

  tone(freq, dur = 0.09, type = 'triangle', vol = 0.12, endFreq = freq * 0.6) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, now);
    o.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + dur);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(now); o.stop(now + dur + 0.01);
  }

  impact(strength = 4, kind = 'frame') {
    if (this.muted || !this.ctx) return;
    const now = performance.now();
    if (now - this.lastImpactAt < 55) return;
    this.lastImpactAt = now;
    const vol = Math.min(0.16, 0.03 + strength * 0.014);
    if (kind === 'fridge') this.tone(240, 0.12, 'square', vol, 95);
    else if (kind === 'ball') this.tone(180, 0.11, 'sine', vol, 260);
    else if (kind === 'cake') this.tone(320, 0.14, 'sawtooth', vol, 85);
    else this.tone(135, 0.08, 'triangle', vol, 55);
  }

  weldSnap() { this.tone(520, 0.13, 'sawtooth', 0.16, 120); }
  crateSmash() { this.tone(210, 0.11, 'square', 0.14, 70); }
  place() { this.tone(420, 0.06, 'sine', 0.09, 580); }
  chime() { this.tone(587, 0.16, 'triangle', 0.13, 880); }
}
