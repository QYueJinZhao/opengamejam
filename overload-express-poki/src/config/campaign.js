// Hand-authored stages. Positions and lengths use px, speeds use px/s.
export const WORLDS = [
  { id: 1, name: 'RUSH HOUR', full: 'CITY RUSH HOUR', color: '#22C55E', range: [0, 6] },
  { id: 2, name: 'SHORTCUT', full: 'CROSS-COUNTRY SHORTCUT', color: '#F97316', range: [6, 12] },
  { id: 3, name: 'ORBITAL', full: 'ORBITAL COMMUTE', color: '#A855F7', range: [12, 18] },
];


export const CHAPTER_GATES = [{ station: 7, required: 3 }, { station: 13, required: 7 }];
export const ROAD_BIOMES = [
  'sun', 'city', 'viaduct', 'city', 'viaduct', 'city',
  'canyon', 'canyon', 'snow', 'canyon', 'canyon', 'lava',
  'cyber', 'cyber', 'snow', 'cyber', 'cyber', 'cyber',
];
export const CAMPAIGN_COIN_LIMITS = [32, 31, 33, 34, 36, 42, 42, 44, 46, 49, 50, 52, 55, 57, 58, 60, 64, 71];
// Per-station ordinary and high-value coin counts.
export const CAMPAIGN_COIN_PROFILES = [
  { count: 16, stars: 2, gems: 1 }, { count: 18, stars: 1, gems: 1 }, { count: 19, stars: 2, gems: 1 },
  { count: 21, stars: 2, gems: 1 }, { count: 23, stars: 2, gems: 1 }, { count: 25, stars: 3, gems: 1 },
  { count: 26, stars: 2, gems: 1 }, { count: 28, stars: 3, gems: 1 }, { count: 29, stars: 3, gems: 1 },
  { count: 30, stars: 3, gems: 1 }, { count: 32, stars: 3, gems: 1 }, { count: 34, stars: 3, gems: 1 },
  { count: 35, stars: 4, gems: 1 }, { count: 36, stars: 4, gems: 1 }, { count: 37, stars: 4, gems: 1 },
  { count: 38, stars: 4, gems: 1 }, { count: 39, stars: 3, gems: 2 }, { count: 42, stars: 4, gems: 2 },
];
// Population and pay belong to the station. Track geometry is authored in campaign.js.

export const CAMPAIGN_STATIONS = [
  { id: 's1', index: 1, title: 'SUNNY MEADOW', biome: 'sun', maxPop: 5,
    maxSpeed: 355, accel: 185, bumpAmp: 18,
    terminalBrake: { dist: 440, decel: 325, noseDive: 0.11 }, targets: [35, 51, 68, 99], referenceScore: 109,
    sGold: 68, masteryGold: 44 },
  { id: 's2', index: 2, title: 'SUNSHINE SKYWALK', biome: 'viaduct', maxPop: 6,
    maxSpeed: 390, accel: 195, bumpAmp: 26,
    terminalBrake: { dist: 450, decel: 345, noseDive: 0.14 }, targets: [38, 63, 68, 95], referenceScore: 105,
    sGold: 72, masteryGold: 46 },
  { id: 's3', index: 3, title: 'COASTER VIADUCT', biome: 'city', maxPop: 6,
    maxSpeed: 410, accel: 215, bumpAmp: 39,
    terminalBrake: { dist: 520, decel: 490, noseDive: 0.22 }, targets: [49, 82, 101, 113], referenceScore: 123,
    sGold: 73, masteryGold: 48 },
  { id: 's4', index: 4, title: 'SNOWY CLIMB', biome: 'snow', icyRoof: true, maxPop: 7,
    maxSpeed: 420, accel: 215, bumpAmp: 36,
    terminalBrake: { dist: 520, decel: 385, noseDive: 0.15 }, targets: [47, 72, 82, 124], referenceScore: 134,
    sGold: 74, masteryGold: 50 },
  { id: 's5', index: 5, title: 'RAIL MARKET', biome: 'city', maxPop: 8,
    maxSpeed: 435, accel: 230, bumpAmp: 33,
    terminalBrake: { dist: 500, decel: 410, noseDive: 0.15 }, targets: [44, 65, 91, 111], referenceScore: 121,
    sGold: 75, masteryGold: 52 },
  { id: 's6', index: 6, title: 'RUSH HOUR TERMINUS', biome: 'viaduct', maxPop: 8,
    maxSpeed: 450, accel: 240, bumpAmp: 43,
    terminalBrake: { dist: 520, decel: 455, noseDive: 0.15 }, targets: [51, 65, 116, 137], referenceScore: 147,
    sGold: 76, masteryGold: 54 },
  { id: 's7', index: 7, title: 'LAVA VIADUCT', biome: 'lava', maxPop: 9,
    maxSpeed: 455, accel: 245, bumpAmp: 34,
    terminalBrake: { dist: 520, decel: 400, noseDive: 0.14 }, targets: [46, 77, 123, 136], referenceScore: 146,
    sGold: 77, masteryGold: 56 },
  { id: 's8', index: 8, title: 'DEEP MINE', biome: 'canyon', maxPop: 9,
    maxSpeed: 462, accel: 248, bumpAmp: 42,
    terminalBrake: { dist: 520, decel: 425, noseDive: 0.15 }, targets: [55, 74, 122, 144], referenceScore: 154,
    sGold: 78, masteryGold: 58 },
  { id: 's9', index: 9, title: 'GLACIER LEAP', biome: 'snow', icyRoof: true, maxPop: 10,
    maxSpeed: 468, accel: 252, bumpAmp: 43,
    terminalBrake: { dist: 540, decel: 435, noseDive: 0.15 }, targets: [54, 92, 120, 138], referenceScore: 148,
    sGold: 79, masteryGold: 60 },
  { id: 's10', index: 10, title: 'ROYAL CANYON', biome: 'lava', royalBonus: true, maxPop: 10,
    maxSpeed: 472, accel: 255, bumpAmp: 39,
    terminalBrake: { dist: 540, decel: 445, noseDive: 0.17 }, targets: [43, 73, 148, 167], referenceScore: 177,
    sGold: 80, masteryGold: 60 },
  { id: 's11', index: 11, title: 'SWITCHBACK BRIDGES', biome: 'canyon', maxPop: 11,
    maxSpeed: 480, accel: 260, bumpAmp: 38,
    terminalBrake: { dist: 540, decel: 415, noseDive: 0.14 }, targets: [46, 78, 133, 153], referenceScore: 163,
    sGold: 81, masteryGold: 62 },
  { id: 's12', index: 12, title: 'VOLCANO SUMMIT', biome: 'lava', royalBonus: true, maxPop: 11,
    maxSpeed: 488, accel: 265, bumpAmp: 40,
    terminalBrake: { dist: 580, decel: 450, noseDive: 0.15 }, targets: [57, 80, 151, 175], referenceScore: 185,
    sGold: 82, masteryGold: 62 },
  { id: 's13', index: 13, title: 'NEON EXPRESS', biome: 'cyber', maxPop: 11,
    maxSpeed: 495, accel: 270, bumpAmp: 27,
    terminalBrake: { dist: 550, decel: 435, noseDive: 0.14 }, targets: [59, 89, 144, 166], referenceScore: 176,
    sGold: 83, masteryGold: 63 },
  { id: 's14', index: 14, title: 'ROYAL DOME', biome: 'cyber', royalBonus: true, lowGravity: true, maxPop: 12,
    maxSpeed: 498, accel: 272, bumpAmp: 33,
    terminalBrake: { dist: 550, decel: 420, noseDive: 0.14 }, targets: [51, 86, 157, 189], referenceScore: 199,
    sGold: 84, masteryGold: 64 },
  { id: 's15', index: 15, title: 'MAGNETIC ICE', biome: 'snow', icyRoof: true, royalBonus: true, maxPop: 12,
    maxSpeed: 504, accel: 276, bumpAmp: 39,
    terminalBrake: { dist: 560, decel: 470, noseDive: 0.17 }, targets: [47, 80, 142, 204], referenceScore: 214,
    sGold: 85, masteryGold: 65 },
  { id: 's16', index: 16, title: 'ZERO-G MAZE', biome: 'cyber', lowGravity: true, maxPop: 13,
    maxSpeed: 512, accel: 282, bumpAmp: 35,
    terminalBrake: { dist: 540, decel: 400, noseDive: 0.13 }, targets: [49, 83, 144, 184], referenceScore: 194,
    sGold: 86, masteryGold: 66 },
  { id: 's17', index: 17, title: 'SUPERSONIC GAP', biome: 'cyber', maxPop: 13,
    maxSpeed: 520, accel: 288, bumpAmp: 38,
    terminalBrake: { dist: 570, decel: 470, noseDive: 0.16 }, targets: [53, 90, 164, 193], referenceScore: 203,
    sGold: 93, masteryGold: 68 },
  { id: 's18', index: 18, title: 'STARLIGHT FINALE', biome: 'sunset', lowGravity: true, royalBonus: true, maxPop: 14,
    maxSpeed: 528, accel: 292, bumpAmp: 44,
    terminalBrake: { dist: 600, decel: 500, noseDive: 0.16 }, targets: [56, 90, 137, 185], referenceScore: 197,
    sGold: 104, masteryGold: 72 },
];

export const TRACKS = [
  'rudburdu', 'rgurbydu', 'rudwdkud', 'ruwdfudu', 'rbuyhdrw', 'ryudbkdb',
  'rwudjrdu', 'rbudkbdu', 'ruwddldu', 'rudwrrdu', 'ryusydrw', 'rdurdurH',
  'rdyfwyrb', 'rwuldrwu', 'rudwskdu', 'ryusdyrw', 'rujryjdu', 'rgyfkhsL',
];

export const CRATE_BEATS = {
  1: [1.63, 4.58, 6.55], 4: [1.74, 3.52, 6.52], 6: [2.7, 3.55, 5.7, 6.55],
  7: [1.73, 2.62, 5.62, 6.5], 8: [2.24, 2.65, 3.14, 3.53, 6.65],
  12: [2.6, 3.6, 4.65, 5.65], 13: [1.63, 2.65, 3.42, 6.57],
  17: [1.52, 2.58, 3.48, 6.57], 18: [2.58, 3.55, 4.57, 5.65, 6.5],
};

// Leave wheel-contact recovery time between a crest or impact and a low overhead gate.
export const LOW_GATE_OFFSETS = {
  2: { 1: 276, 4: 300 },
  5: { 1: 421 },
  8: { 1: 398, 5: 469 },
  12: { 7: 540 },
  13: { 7: 420 },
  18: { 1: 432, 5: 470 },
};

export const BEAT_OFFSETS = {
  2: { 0: -90, 3: -90 },
  5: { 0: -95 },
  // Limit the grade at the relocated bridge's exit.
  8: { 0: -115, 4: -100, 6: 32 },
  18: { 0: -125, 4: -155 },
};

export const BACKGROUND_TRAINS = {
  13: { slot: 4, duration: 0.83 },
  15: { slot: 4, duration: 0.80 },
  18: { slot: 3, duration: 0.78 },
};

// These stations used to spend the last seconds braking. Keep the timed exit rideable.
export const FINISH_RUNOUT = { 1: 850, 2: 930, 3: 285, 4: 1740, 5: 620, 6: 1080, 7: 320, 8: 190, 10: 1020, 11: 280 };

export const CAMPAIGN_PACING = {
  onTimeSeconds: [15, 18, 22], spacingSeconds: [1.62, 1.87, 2.09],
  openingSeconds: 1.28, finishSeconds: 2.1, onTimeGrace: 5, bridgeGrace: 0.65,
};
