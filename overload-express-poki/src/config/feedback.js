// Durations use seconds; shutter freeze counts use frames.
export const SKILL_FAIL_LINES = {
  thin_fall: ['FELL OFF!', 'WHOA!'],
  fat_fall: ['HEAVY FALL!', 'BONK!'],
  acrobat_bonk: ['LOW BRIDGE!', 'BONK!'],
  vip_fail: ['KING FELL!', 'GUARD KING!'],
};

export const RUN_MOMENTS = [
  { id: 'royal_rivals', name: ['ROYAL REFEREE', '劝架大师'], color: '#be7835' },
  { id: 'needle_tower', name: ['SKYLINE OUTLAW', '违章建筑师'], color: '#3086a2' },
  { id: 'royal_circus', name: ['ROYAL CIRCUS', '皇家马戏团'], color: '#35826b' },
  { id: 'sumo_mountain', name: ['SUMO MOUNTAIN', '肉山大魔王'], color: '#b9623b' },
  { id: 'steady_recovery', name: ['LAST-SECOND SAVE', '悬崖勒马'], color: '#bb6455' },
  { id: 'fallen_king', name: ['FAREWELL, MAJESTY', '陛下走好！'], color: '#765686' },
  { id: 'hairline_triple', name: ['HAIRLINE HAT TRICK', '贴脸死神'], color: '#76514c' },
  { id: 'double_skywalk', name: ['SKYWALK REGULAR', '无桥不欢'], color: '#2b7d9a' },
  { id: 'perfect_express', name: ['PERFECT EXPRESS', '零损特快'], color: '#3e8060' },
];

export const WRECK_PHOTO_AT = 0.25;
export const WRECK_RESULT_DELAY = 0.42;
export const ARRIVAL_RESULT_DELAY = 0.08;
export const RESULT_TIMING = { grade: 0.55, award: 0.80, awardDuration: 0.30, ready: 1.10 };
export const IMPACT_TIMING = {
  towerHold: 0.055, towerSlow: 0.12, towerCooldown: 1.2, crateHold: 0.025, crateCooldown: 0.16,
  wreckHold: 0.033, wreckSlow: 0.25, slowFactor: 0.65,
};
export const SHUTTER = { duration: 0.15, factor: 0.28, frames: 2, budget: 2, cooldown: 3.5, recovery: 0.08, flash: 0.17 };
