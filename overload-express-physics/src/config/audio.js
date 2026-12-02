export const AUDIO_TUNING = {
  engine: {
    wave: 'sawtooth', filterType: 'lowpass', initialFrequency: 55, initialFilter: 260,
    baseFrequency: 46, rpmFrequency: 135, filterBase: 220, filterRpm: 520,
    baseVolume: 0.045, maxAddedVolume: 0.055, rpmVolume: 0.09,
    frequencySmooth: 0.04, filterSmooth: 0.05, volumeSmooth: 0.05,
  },
  rocket: { noiseSeconds: 1, filterType: 'bandpass', filterFrequency: 420, filterQ: 0.6, volume: 0.14, volumeSmooth: 0.03 },
  tone: { duration: 0.09, wave: 'triangle', volume: 0.12, endScale: 0.6, minFrequency: 25, endVolume: 0.001, stopTail: 0.01 },
  impact: { defaultStrength: 4, intervalMs: 55, maxVolume: 0.16, baseVolume: 0.03, strengthVolume: 0.014, wave: 'triangle', frequency: 135, duration: 0.08, endFrequency: 55 },
  blockImpact: {
    wave: 'triangle', frequency: 440, endFrequency: 220, duration: 0.055, volume: 0.55,
    clickWave: 'sine', clickFrequency: 880, clickEndFrequency: 660, clickDuration: 0.016, clickVolume: 0.12,
  },
  effects: {
    weldSnap: { frequency: 520, duration: 0.13, wave: 'sawtooth', volume: 0.16, endFrequency: 120 },
    crateSmash: { frequency: 210, duration: 0.11, wave: 'square', volume: 0.14, endFrequency: 70 },
    place: { frequency: 420, duration: 0.06, wave: 'sine', volume: 0.09, endFrequency: 580 },
    chime: { frequency: 587, duration: 0.16, wave: 'triangle', volume: 0.13, endFrequency: 880 },
    snap: { frequency: 640, duration: 0.035, wave: 'sine', volume: 0.025, endFrequency: 800 },
  },
};
