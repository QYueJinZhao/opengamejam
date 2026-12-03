// Pure WebAudio procedural synth SFX (zero external assets, unlocks on first user gesture).

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freqStart, freqEnd, duration, type = 'triangle', gainPeak = 0.14, delay = 0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {}
  }

  playJump() {
    this._tone(240, 520, 0.14, 'sine', 0.13);
  }

  playHug() {
    this._tone(320, 480, 0.09, 'triangle', 0.15);
    this._tone(480, 660, 0.11, 'sine', 0.12, 0.06);
  }

  playDepart() {
    this._tone(160, 320, 0.18, 'sawtooth', 0.10);
    this._tone(440, 660, 0.16, 'triangle', 0.13, 0.12);
  }

  playCoin() {
    this._tone(880, 1320, 0.09, 'sine', 0.11);
  }

  playDodgeBonus() {
    this._tone(523, 784, 0.10, 'triangle', 0.14);
    this._tone(784, 1046, 0.15, 'sine', 0.14, 0.08);
  }

  playRegrabSave() {
    this._tone(523, 659, 0.08, 'triangle', 0.15);
    this._tone(659, 784, 0.08, 'triangle', 0.15, 0.07);
    this._tone(784, 1175, 0.18, 'sine', 0.16, 0.14);
  }

  playBonk() {
    this._tone(220, 72, 0.24, 'sawtooth', 0.18);
  }

  playDangerBeep() {
    this._tone(740, 620, 0.10, 'square', 0.09);
  }

  playHorn() {
    this._tone(392, 385, 0.14, 'sawtooth', 0.09);
    this._tone(493, 488, 0.14, 'sawtooth', 0.08);
  }

  playWin() {
    this._tone(523, 523, 0.12, 'triangle', 0.15, 0);
    this._tone(659, 659, 0.12, 'triangle', 0.15, 0.11);
    this._tone(784, 784, 0.14, 'triangle', 0.15, 0.22);
    this._tone(1046, 1046, 0.30, 'sine', 0.18, 0.34);
  }

  playWipeout() {
    this._tone(380, 140, 0.28, 'sawtooth', 0.14, 0);
    this._tone(220, 75, 0.36, 'triangle', 0.16, 0.18);
  }
}
