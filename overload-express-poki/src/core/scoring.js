import { LAYER_POINTS, STATION_REWARDS } from '../config/scoring.js';
export { LAYER_POINTS, MAIL_SCORE, CRATE_SCORE, ON_TIME_POINTS } from '../config/scoring.js';

export function layerPoints(layer) {
  return LAYER_POINTS[Math.min(layer, LAYER_POINTS.length) - 1];
}

export function kingLayerBonus(points, royal) {
  return Math.round(points * (royal ? 1 : 0.5));
}

// Settling a station pays on the saved high-water mark of this reward.
export function stationReward(level, score) {
  const points = Math.max(0, Math.floor(score));
  if (!Number.isFinite(points) || points < level.targets[0]) return 0;
  if (level.isDaily || level.isEndless) return points + (level.isDaily ? STATION_REWARDS.dailyBonus : STATION_REWARDS.endlessBonus);
  const targets = level.targets;
  const sGold = level.sGold;
  const rewards = [Math.floor(sGold * STATION_REWARDS.bShare), Math.floor(sGold * STATION_REWARDS.aShare), sGold, sGold + level.masteryGold];
  const next = targets.findIndex(target => points < target);
  if (next === -1) return rewards.at(-1);
  const current = next - 1;
  const rewardDelta = rewards[next] - rewards[current];
  const scoreDelta = targets[next] - targets[current];
  return rewards[current] + Math.floor((points - targets[current]) * rewardDelta / scoreDelta);
}
