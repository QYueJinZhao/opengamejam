// Terrain lengths use px, grades are rise/run, angles are radians.
export const TERRAIN_PROFILE = {
  slopeEdge: 128,
  lip: { defaultHeight: 23, heightScale: 2.5, approachMin: 360, approachGrade: 0.28, approachScale: 5, exitMin: 290, exitScale: 13, dropScale: 0.48 },
  seesaw: { inertia: 13500, spring: 19, damping: 4, maxAngle: 0.21 },
};
