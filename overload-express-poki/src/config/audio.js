// Music frequencies use Hz. Movement gains and time constants belong to their own buses.
export const BGM_BASS_LOAD = [130.81, 196.00, 146.83, 220.00, 174.61, 130.81, 196.00, 146.83];
export const BGM_BASS_RUN = [130.81, 164.81, 196.00, 164.81, 174.61, 220.00, 196.00, 146.83];
export const BGM_CHORDS = [
  [261.63, 329.63, 392.00], // Cmaj
  [220.00, 261.63, 329.63], // Am
  [174.61, 220.00, 261.63], // Fmaj
  [196.00, 246.94, 293.66], // Gmaj
];
export const BGM_LOAD_MEL = [
  523.25, 0, 659.25, 0, 783.99, 659.25, 587.33, 0,
  523.25, 0, 587.33, 659.25, 0, 783.99, 659.25, 0,
  698.46, 0, 659.25, 587.33, 523.25, 0, 440.00, 0,
  587.33, 659.25, 783.99, 0, 659.25, 0, 587.33, 0,
];
export const BGM_RUN_MEL = [
  523.25, 659.25, 783.99, 0, 880.00, 783.99, 659.25, 587.33,
  523.25, 587.33, 659.25, 783.99, 1046.5, 0, 880.00, 783.99,
  698.46, 880.00, 783.99, 659.25, 587.33, 659.25, 523.25, 0,
  783.99, 880.00, 1046.5, 880.00, 783.99, 659.25, 587.33, 659.25,
];

export const AUDIO_MOVEMENT = {
  loopSeconds: 1, seed: 8129, wheelResonance: 0.84, airResonance: 0.48, maxSpeedRatio: 1.65,
  treadHz: { scooter: 740, moto: 475, trike: 390, car: 275 },
  wheelSpeedHz: 500, airBaseHz: 260, airSpeedHz: 185,
  wheelGain: 0.14, airGain: 0.10, wheelResponse: 0.004, airResponse: 0.008, musicResponse: 0.006,
};
export const AUDIO_OUTPUT = { masterGain: 0.9, fallbackSampleRate: 44100, minimumBufferSamples: 64, softLimit: 0.7 };

// Layer order preserves the current PCM mix. Durations are seconds, cooldowns are ms.
export const AUDIO_CUES = {
  undo: {
    cooldownMs: 50, duration: 0.12,
    layers: [
      { kind: 'tone', sound: { type: 'sine', f0: 380, f1: 210, dur: 0.10, vol: 0.18, decayK: 4.8 } },
    ],
  },
  departure: {
    cooldownMs: 250, duration: 0.22,
    layers: [
      { kind: 'tone', sound: { f0: 158, f1: 122, dur: 0.21, vol: 0.082, attack: 0.016, decayK: 3.4 } },
      { kind: 'tone', sound: { f0: 316, f1: 244, dur: 0.17, vol: 0.035, attack: 0.019, decayK: 4.2 } },
    ],
  },
  brake: {
    cooldownMs: 600, duration: 0.40,
    layers: [
      { kind: 'tone', sound: { type: 'saw', f0: 920, f1: 640, dur: 0.38, vol: 0.14, decayK: 4.5 } },
      { kind: 'noise', sound: { delay: 0, dur: 0.24, vol: 0.08, cutoff: 2100, seed: 404 } },
    ],
  },
  snap: {
    cooldownMs: 55, duration: 0.11,
    layers: [
      { kind: 'tone', sound: { type: 'square', f0: 520, f1: 140, dur: 0.09, vol: 0.16, decayK: 5.2 } },
    ],
  },
  tower_tension: {
    cooldownMs: 280, duration: 0.24,
    layers: [
      { kind: 'tone', sound: { type: 'sawtooth', f0: 165, f1: 370, dur: 0.22, vol: 0.09, decayK: 1.4 } },
      { kind: 'noise', sound: { delay: 0.03, dur: 0.16, vol: 0.058, cutoff: 1200, seed: 602 } },
    ],
  },
  duck: {
    cooldownMs: 120, duration: 0.20,
    layers: [
      { kind: 'noise', sound: { dur: 0.16, vol: 0.13, cutoff: 2200, seed: 975 } },
      { kind: 'tone', sound: { type: 'sine', f0: 410, f1: 145, dur: 0.16, vol: 0.08, decayK: 5 } },
    ],
  },
  duckRelease: {
    cooldownMs: 150, duration: 0.27,
    layers: [
      { kind: 'tone', sound: { type: 'triangle', f0: 98, f1: 265, dur: 0.20, vol: 0.16, decayK: 3.8 } },
      { kind: 'tone', sound: { type: 'sine', f0: 325, f1: 148, delay: 0.055, dur: 0.18, vol: 0.08, decayK: 4.9 } },
    ],
  },
  wood: {
    cooldownMs: 90, duration: 0.16,
    layers: [
      { kind: 'noise', sound: { dur: 0.055, vol: 0.28, cutoff: 4100, seed: 333 } },
      { kind: 'noise', sound: { delay: 0.035, dur: 0.085, vol: 0.16, cutoff: 2300, seed: 334 } },
      { kind: 'tone', sound: { type: 'triangle', f0: 230, f1: 75, dur: 0.12, vol: 0.16, decayK: 6 } },
    ],
  },
  tower_snap: {
    cooldownMs: 95, duration: 0.16,
    layers: [
      { kind: 'noise', sound: { delay: 0, dur: 0.085, vol: 0.21, cutoff: 4300, seed: 927 } },
      { kind: 'tone', sound: { type: 'square', f0: 620, f1: 117, dur: 0.13, vol: 0.17, decayK: 7 } },
    ],
  },
  bonk: {
    cooldownMs: 55, duration: 0.20,
    layers: [
      { kind: 'tone', sound: { type: 'saw', f0: 175, f1: 48, dur: 0.18, vol: 0.30, decayK: 5.0 } },
    ],
  },
  shutter: {
    cooldownMs: 220, duration: 0.22,
    layers: [
      { kind: 'noise', sound: { delay: 0, dur: 0.032, vol: 0.24, cutoff: 3800, seed: 701 } },
      { kind: 'noise', sound: { delay: 0.048, dur: 0.038, vol: 0.18, cutoff: 2500, seed: 702 } },
      { kind: 'tone', sound: { type: 'sine', f0: 1174.66, f1: 1760, delay: 0.03, dur: 0.16, vol: 0.14, decayK: 5.0 } },
    ],
  },
  king_fall: {
    cooldownMs: 140, duration: 0.34,
    layers: [
      { kind: 'tone', sound: { type: 'sine', f0: 890, f1: 115, dur: 0.31, vol: 0.22, decayK: 2.2 } },
      { kind: 'tone', sound: { type: 'triangle', f0: 165, f1: 94, delay: 0.17, dur: 0.13, vol: 0.085, decayK: 3.5 } },
    ],
  },
  jump: {
    cooldownMs: 120, duration: 0.15,
    layers: [
      { kind: 'tone', sound: { type: 'triangle', f0: 210, f1: 590, delay: 0, dur: 0.15, vol: 0.24, decayK: 4.2 } },
    ],
  },
  horn: {
    cooldownMs: 180, duration: 0.34,
    layers: [
      { kind: 'tone', sound: { type: 'saw', f0: 349, f1: 355, delay: 0, dur: 0.24, vol: 0.14, decayK: 3.5 } },
      { kind: 'tone', sound: { type: 'triangle', f0: 440, f1: 446, delay: 0.02, dur: 0.28, vol: 0.16, decayK: 3.2 } },
    ],
  },
};
