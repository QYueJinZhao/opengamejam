import { GAME_CONFIG } from './config.js';

export class SoundFX {
  constructor({ config = GAME_CONFIG, environment = globalThis } = {}) {
    this.tuning = config.audio; this.blocks = config.blocks; this.environment = environment;
    this.ctx = null; this.muted = false; this.engOsc = null; this.engGain = null;
    this.rocketNoise = null; this.rocketGain = null; this.lastImpactAt = 0;
  }
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AudioContext = this.environment.AudioContext || this.environment.webkitAudioContext;
    if (!AudioContext) return;
    this.ctx = new AudioContext();
    const engine = this.tuning.engine, rocket = this.tuning.rocket;
    const oscillator = this.ctx.createOscillator();
    oscillator.type = engine.wave; oscillator.frequency.value = engine.initialFrequency;
    const filter = this.ctx.createBiquadFilter();
    filter.type = engine.filterType; filter.frequency.value = engine.initialFilter;
    const gain = this.ctx.createGain(); gain.gain.value = 0;
    oscillator.connect(filter); filter.connect(gain); gain.connect(this.ctx.destination); oscillator.start();
    this.engOsc = oscillator; this.engFilter = filter; this.engGain = gain;

    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * rocket.noiseSeconds, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true;
    const band = this.ctx.createBiquadFilter();
    band.type = rocket.filterType; band.frequency.value = rocket.filterFrequency; band.Q.value = rocket.filterQ;
    const rocketGain = this.ctx.createGain(); rocketGain.gain.value = 0;
    noise.connect(band); band.connect(rocketGain); rocketGain.connect(this.ctx.destination); noise.start();
    this.rocketNoise = noise; this.rocketGain = rocketGain;
  }
  updateContinuous(running, wheelRpm, enginePitch, hasEngine, rocketFiring) {
    if (!this.ctx || !this.engGain) return;
    const now = this.ctx.currentTime, engine = this.tuning.engine, rocket = this.tuning.rocket;
    const volume = !this.muted && running && hasEngine ? engine.baseVolume + Math.min(engine.maxAddedVolume, wheelRpm * engine.rpmVolume) : 0;
    this.engOsc.frequency.setTargetAtTime((engine.baseFrequency + wheelRpm * engine.rpmFrequency) * enginePitch, now, engine.frequencySmooth);
    this.engFilter.frequency.setTargetAtTime(engine.filterBase + wheelRpm * engine.filterRpm, now, engine.filterSmooth);
    this.engGain.gain.setTargetAtTime(volume, now, engine.volumeSmooth);
    this.rocketGain.gain.setTargetAtTime(!this.muted && running && rocketFiring ? rocket.volume : 0, now, rocket.volumeSmooth);
  }
  tone(frequency, duration = this.tuning.tone.duration, wave = this.tuning.tone.wave, volume = this.tuning.tone.volume, endFrequency = frequency * this.tuning.tone.endScale) {
    if (this.muted || !this.ctx || volume <= 0) return;
    const now = this.ctx.currentTime, tuning = this.tuning.tone;
    const oscillator = this.ctx.createOscillator(), gain = this.ctx.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(tuning.minFrequency, endFrequency), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(tuning.endVolume, now + duration);
    oscillator.connect(gain); gain.connect(this.ctx.destination);
    oscillator.start(now); oscillator.stop(now + duration + tuning.stopTail);
  }
  impact(strength = this.tuning.impact.defaultStrength, kind = 'frame') {
    if (this.muted || !this.ctx) return;
    const now = this.environment.performance.now(), tuning = this.tuning.impact;
    if (now - this.lastImpactAt < tuning.intervalMs) return;
    this.lastImpactAt = now;
    const volume = Math.min(tuning.maxVolume, tuning.baseVolume + strength * tuning.strengthVolume);
    if (Object.prototype.hasOwnProperty.call(this.blocks, kind)) {
      const sound = this.tuning.blockImpact;
      this.tone(sound.frequency, sound.duration, sound.wave, volume * sound.volume, sound.endFrequency);
      this.tone(sound.clickFrequency, sound.clickDuration, sound.clickWave, volume * sound.clickVolume, sound.clickEndFrequency);
    } else this.tone(tuning.frequency, tuning.duration, tuning.wave, volume, tuning.endFrequency);
  }
  playEffect(name) {
    const sound = this.tuning.effects[name];
    this.tone(sound.frequency, sound.duration, sound.wave, sound.volume, sound.endFrequency);
  }
  weldSnap() { this.playEffect('weldSnap'); }
  crateSmash() { this.playEffect('crateSmash'); }
  place() { this.playEffect('place'); }
  chime() { this.playEffect('chime'); }
  snap() { this.playEffect('snap'); }
}
