import { FORMATION_GUIDES } from '../src/core/formations.js';

function withoutRole(recipe, role) {
  return {
    ...recipe,
    extras: recipe.extras.filter(([rider]) => rider !== role),
    first: recipe.first.map(([x, height, base, cap]) => [x, height, base === role ? 'thin' : base, cap === role ? undefined : cap]),
  };
}

export const FOCUS_STATIONS = [12, 13, 14, 18];
const signatureRoles = [null, null, 'fat', 'fat', 'acrobat', 'acrobat', 'tall', 'tall', 'tall',
  'vip', 'tall', 'fat', 'fat', 'vip', 'fat', 'acrobat', 'tall', 'vip'];
export const STATION_TRIALS = Object.values(FORMATION_GUIDES).map(({ recipe }, index) => ({
  fit: recipe,
  mismatch: signatureRoles[index] ? withoutRole(recipe, signatureRoles[index]) : recipe,
}));
