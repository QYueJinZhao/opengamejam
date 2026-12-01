// Generated-mode rules. Distances use px; speeds use px/s.
export const ENDLESS_UNLOCK_STATION = 6;
export const ENDLESS_START_POP = 6;
export const ENDLESS_WAVE_RECRUITS = 3;
export const ENDLESS_MAX_POP = 18;
// Generated tracks leave a flat approach and a flat deck under every bridge.
export const GENERATION_CLEARANCE = { start: 620, end: 700, obstacle: 150, searchStart: 680, searchStep: 70 };
export const ENDLESS_MODE = {
  biomes: ['sun', 'viaduct', 'city', 'canyon', 'snow', 'sunset'],
  vehicleId: 'scooter', bossInterval: 3,
  distance: { start: 4600, step: 480, max: 8200 },
  speed: { start: 400, step: 14, max: 505 },
  acceleration: { start: 210, step: 9, max: 275 },
  bumps: { start: 34, step: 4, max: 62 },
  brakeDist: 560, stopDistance: 500, stopDecel: { start: 360, step: 20, max: 500 },
};
export const DAILY_MODE = {
  biomes: ['canyon', 'snow', 'sunset', 'lava', 'storm', 'cyber'],
  vehicleId: 'car', distance: 5600, maxPop: 22, maxSpeed: 455, accel: 245, brakeDist: 560, bumpAmp: 46,
  terminalBrake: { dist: 520, decel: 440, noseDive: 0.18, label: '⚠ BRAKE' }, targets: [9, 16, 31, 75],
};
