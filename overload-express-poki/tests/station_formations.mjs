import { FORMATION_GUIDES } from '../src/core/formations.js';

function withNoRoyalSeat(recipe) {
  return { ...recipe, first: recipe.first.map(([x, height, base]) => [x, height, base]) };
}

function misplacedSumo(recipe) {
  return { ...recipe, extras: recipe.extras.map(([role, x, y]) => [role, role === 'fat' ? -x : x, y]) };
}

export const FOCUS_STATIONS = [12, 13, 14, 18];
export const STATION_TRIALS = Object.values(FORMATION_GUIDES).map(({ recipe }, index) => ({
  fit: recipe,
  mismatch: index === 11 || index === 12 ? misplacedSumo(recipe) : withNoRoyalSeat(recipe),
}));
