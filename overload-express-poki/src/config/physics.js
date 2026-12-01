// Simulation units are px, seconds, radians, and relative rider mass.
export const DT = 1 / 120;
export const PLATFORM_FLOOR = 22;
export const DEGREE = Math.PI / 180;
export const GRIP_WARNING = 0.85;
export const GRIP_RESCUE_WINDOW = 0.25;
export const TRAIN_TILT_WARNING = 18 * DEGREE;
export const RIDER_SCALE = 1.3;
export const DRIVE_SPEED = Object.freeze({ brake: 0.18, coast: 0.50, boost: 1.45 });
export const MANUAL_BRAKE_LIMIT = 560;
export const BRAKE_CREEP_DECEL = 0.35;
export const CRAWL_SPEED = 12;
export const MIN_DRIVING_TIME = 0.08;
export const COACH_CENTER_Y = -90;
export const RIDER_SOLVER_ITERATIONS = 12;
export const CROUCH_PRESS_SPEED = 68;
export const CROUCH_RELEASE_SPEED = 45;
export const CROUCH_WAVE_SPEED = 420;
export const CROUCH_REBOUND_DAMPING = 4.6;
export const FALL_MAX_SPEED_X = 180;
export const FALL_REST_TIME = 0.72;
export const SHOULDER_RISE = 18 * RIDER_SCALE;
export const MAX_BOARD_HEIGHT = 550;

// All paint colors share these physical dimensions and attachment points.
export const TRAIN = {
  halfW: 160,
  roofY: -158,
  floorY: -26,
  noseW: 48,
  noseY: -78,
  tailW: 32,
  tailY: -96,
};

export const WHEEL_X = 118;
export const WHEEL_RADIUS = 16;
export const RIDE_HEIGHT = 10;
export const COACH_MASS = 12;
export const LEGACY_SUSPENSION = { spring: 9, damper: 6.7, travel: 28, inertia: 5500, ollieVy: -336, olliePitch: 1.31, rebound: 1 };
export const TRAIN_ROLL_WARNING = 45 * Math.PI / 180;
export const WRECK_ANGLE = 85 * Math.PI / 180;
export const CLEAN_ANGLE = 12 * Math.PI / 180;
export const HARD_ANGLE = 35 * Math.PI / 180;
export const LANDING_AIR_TIME = 0.10;
export const GROUND_THROTTLE_TORQUE = 8;
export const GROUND_BRAKE_TORQUE = 6.5;
export const GROUND_PEDAL_RISE = 0.08;
export const GROUND_ANGULAR_DAMPING = 3;
export const WEIGHT_TRANSFER_START = 28 * Math.PI / 180;
export const WEIGHT_TRANSFER_FULL = 48 * Math.PI / 180;
export const AIR_PEDAL_DAMPING = 2.8;
export const AIR_RELEASE_DAMPING = 7.5;
export const AIR_RELEASE_BRAKE = 40;
export const OLLIE_HELD_TRAVEL = 7;
export const OLLIE_WHEEL_TRAVEL_SPEED = 220;
export const LANDING_RESPONSE_DURATION = 0.25;
export const RIDER_LONGITUDINAL_ACCEL_LIMIT = 900;

export const GRAVITY = { normal: 760, low: 560 };
export const JUMP_INPUT = { buffer: 0.15, coyote: 0.12 };
export const GRIP_IMPACT_WINDOW = 0.35;
export const BEGINNER_RESCUE_TIME = 0.55;
export const SUSPENSION_HZ = 240;
export const RIDER_VERTICAL_ACCEL_LIMIT = 1800;
// air gravity.
export const AIR_GRAVITY_EARLY_RISE_SECONDS = 0.20;
export const AIR_GRAVITY_RISE_SPEED = 65;
export const AIR_GRAVITY_HELD = 0.83;
export const AIR_GRAVITY_RELEASED = 1.45;
export const AIR_GRAVITY_APEX = 0.82;
export const AIR_GRAVITY_FALL_DELTA = 0.38;
export const AIR_GRAVITY_FALL_SPEED = 95;
export const AIR_GRAVITY_RISE_DELTA = 0.18;
export const AIR_GRAVITY_RISE_SPEED_RANGE = 85;
export const BRIDGE_DEPTH = 78;
export const BRIDGE_STEP_UP = 10;
export const BRIDGE_HOP_TIME = 0.18;

export const KING_RADIUS = 130;
export const KING_CLOSE_RANGE = 90;
export const CABLE_REACH = 76;
export const ROAD_CABLE_REACH = 110;
export const SUMO_DOUBLE_GRIP = 1.60;
export const SUMO_SINGLE_GRIP = 0.55;

// drive tuning.
export const DRIVE_BRAKE_RECOVERY = 7;
export const DRIVE_BRAKE_RESPONSE = 4;
export const DRIVE_BRAKE_SMOOTHING = 12;
export const DRIVE_THROTTLE_SMOOTHING = 26;
export const DRIVE_PEAK_MIN = 580;
export const DRIVE_PEAK_MAX = 680;
export const DRIVE_PEAK_BASE = 510;
export const DRIVE_PEAK_BY_ACCEL = 0.65;
export const DRIVE_PEAK_MASS = 12;
export const DRIVE_MOTO_BOOST = 1.12;
export const DRIVE_SPEED_CURVE = 7.5;
export const DRIVE_COAST_MAX_RESPONSE = 1.5;
export const DRIVE_COAST_BY_ACCEL = 140;
export const DRIVE_COAST_MASS = 22;
export const DRIVE_DRAG_BASE = 0.14;
export const DRIVE_DRAG_BY_SPEED = 0.00025;
export const DRIVE_CRATE_DRAG = 4500;
export const DRIVE_CRAWL_RESPONSE = 6;
export const DRIVE_STATION_DECEL = 520;
export const DRIVE_STATION_SMOOTHING = 16;
// landing tuning.
export const LANDING_BRACE_SECONDS = 0.15;
export const LANDING_BRACE_ANGLE_SCALE = 1.5;
export const LANDING_BOOST_SHARE = 0.12;
export const LANDING_MINIMUM_CLEARANCE = 9;
export const LANDING_LOSS_MAX = 0.42;
export const LANDING_LOSS_BASE = 0.16;
export const LANDING_LOSS_BY_ANGLE = 0.30;
export const LANDING_IMPACT_SPEED = 260;
export const LANDING_HARD_IMPACT_SPEED = 295;
export const LANDING_EXTREME_IMPACT_SPEED = 500;
// angular feedback.
export const ANGULAR_SOFT_LIMIT = 8;
export const ANGULAR_BLEND_RANGE = 4;
// pitch tuning.
export const PITCH_AIR_TORQUE = 14;
export const PITCH_INERTIA_POWER = 0.32;
export const PITCH_SCOOTER_AUTHORITY = 1.32;
export const PITCH_DEFAULT_RESCUE = 0.42;
