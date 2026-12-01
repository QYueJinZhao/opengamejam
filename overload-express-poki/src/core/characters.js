import { PASSENGER_META, RIDER_SPECS } from '../config/characters.js';
import { RIDER_SCALE } from '../config/physics.js';

export const BODY_TYPES = RIDER_SPECS.map(spec => ({
  ...spec,
  name: PASSENGER_META[spec.id].name,
  feature: PASSENGER_META[spec.id][spec.id === 'thin' || spec.id === 'vip' ? 'feature' : 'role'],
  r0: spec.r0 * RIDER_SCALE,
  r1: spec.r1 * RIDER_SCALE,
  bone: spec.bone * RIDER_SCALE,
  gripRange: spec.gripRange * RIDER_SCALE,
}));

export const TYPE_MAP = Object.fromEntries(BODY_TYPES.map((t) => [t.id, t]));

export function legLength(spec) {
  return spec.id === 'fat' ? 11 * RIDER_SCALE : Math.max(10 * RIDER_SCALE, spec.r0 * 0.78);
}
