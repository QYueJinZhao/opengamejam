import { FORMATION_GUIDES } from '../src/core/formations.js';

function withoutRole(recipe, role) {
  return {
    ...recipe,
    ties: role === 'acrobat' ? [] : recipe.ties.map(([x, layer, royal]) => [x, layer, role !== 'vip' && royal]),
    first: recipe.first.map(([x, height, base, cap, halfWidth]) => [x, height, base === role ? 'thin' : base,
      cap === role ? undefined : cap, base === role ? undefined : halfWidth]),
  };
}

const signatureRoles = [null, null, 'fat', 'fat', 'fat', 'acrobat', 'acrobat', 'acrobat', 'acrobat',
  'vip', 'acrobat', 'vip', 'fat', 'vip', 'fat', 'acrobat', 'acrobat', 'vip'];
export const STATION_TRIALS = Object.values(FORMATION_GUIDES).map(({ recipe }, index) => ({
  fit: recipe,
  mismatch: signatureRoles[index] ? withoutRole(recipe, signatureRoles[index]) : recipe,
}));
