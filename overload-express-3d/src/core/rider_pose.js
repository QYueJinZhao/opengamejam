// 骑乘骨架的姿态同时定义碰撞净空和画面里的头顶位置。
export const RIDER_SCALE = 0.96;
export const RIDER_NECK_Y = 0.56;

const SIT = { hipsY: 0.04, torsoPitch: 0.06, legBase: -1.28, armBase: -0.88, headPitch: 0.02, armUp: 0 };
const CLING = { hipsY: 0.32, torsoPitch: 0.18, legBase: -0.45, armBase: -2.35, headPitch: 0, armUp: 0.12 };
const PRONE = { hipsY: 0.04, torsoPitch: 1.5, legBase: 1.38, armBase: -2.85, headPitch: -0.8, armUp: 0 };
const STAND = { hipsY: 0.64, torsoPitch: 0.06, legBase: 0.06, armBase: -0.35, headPitch: -0.06, armUp: 1.18 };
const DRIVER = { ...SIT, hipsY: 0.02, torsoPitch: 0.22, legBase: -0.87 };
const ROOF_HOLD = { ...PRONE, torsoPitch: 1.28, legBase: 0.84, armBase: -2.45, armUp: 0.08 };
const DUCK = { ...PRONE, hipsY: 0.02, legBase: -0.72, armBase: -2.3, headPitch: -0.7 };
const SHOULDER_LOW = { ...PRONE, hipsY: -0.245, legBase: 0.54 };
const STANCES = { sit: SIT, cling: CLING, prone: PRONE, stand: STAND, driver: DRIVER };

export function riderStance(pose, zone, ducking = false) {
  const stance = STANCES[pose];
  if (!stance) return null;
  if (pose === 'driver') return DRIVER;
  if (zone === 'shoulder' && (ducking || pose === 'prone')) return SHOULDER_LOW;
  if (pose === 'prone') return PRONE;
  if (ducking) return DUCK;
  if (zone === 'roof' && pose === 'cling') return ROOF_HOLD;
  return stance;
}

export function riderHeadClearance(stance, scale = RIDER_SCALE) {
  const { hipsY, torsoPitch, headPitch } = stance;
  const headAngle = torsoPitch + headPitch;
  return scale * (hipsY + RIDER_NECK_Y * Math.cos(torsoPitch) - 0.01 * Math.sin(torsoPitch)
    + 0.12 * Math.cos(headAngle) - 0.02 * Math.sin(headAngle) + 0.205);
}

export function riderHeadForward(stance) {
  const { torsoPitch, headPitch } = stance;
  const headAngle = torsoPitch + headPitch;
  return RIDER_SCALE * (RIDER_NECK_Y * Math.sin(torsoPitch) + 0.01 * Math.cos(torsoPitch)
    + 0.12 * Math.sin(headAngle) + 0.02 * Math.cos(headAngle));
}
