// Balance values for points, coins, stunts, and station rewards.
export const ON_TIME_POINTS = 20;
export const ON_TIME_FULL_MARGIN = 6;

export const LAYER_POINTS = Object.freeze([2, 5, 8, 12, 16]);
export const MAIL_SCORE = 10;
export const CRATE_SCORE = 8;


export const COIN_TYPES = Object.freeze({
  regular: { points: 1, en: 'Gold', zh: '普通币' },
  star: { points: 4, en: 'Star', zh: '星币' },
  gem: { points: 8, en: 'Gem', zh: '宝石币' },
});

export const SCENE_COIN_SHARE = 0.4;
export const FALLBACK_SS_TARGET = 80;
export const STATION_REWARDS = { bShare: 0.18, aShare: 0.55, dailyBonus: 60, endlessBonus: 25 };
export const STUNT_REWARDS = { minimumDistance: 84, cleanPoints: 3, cleanTime: 0.5, flipPoints: 10, flipTime: 1 };
export const SKY_RING_REWARD = 3;
