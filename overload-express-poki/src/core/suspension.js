const WHEEL_X = 118;
export const WHEEL_RADIUS = 16;
const SPRING = 28;
const FREE_TRAVEL = 26;
export const RIDE_HEIGHT = 10;
const MAX_COMPRESSION = 40;
const COACH_MASS = 12;
const COACH_INERTIA = 11900;
export const TRAIN_TILT_LIMIT = 28 * Math.PI / 180;

export function throttleLeverage(bias) {
  return Math.max(0.45, Math.min(1.55, 1 - bias * 0.55));
}

export class TrainSuspension {
  constructor(track, trainX, train) {
    this.floorY = train.floorY;
    this.underbody = [-train.halfW - train.tailW, -WHEEL_X, 0, WHEEL_X, train.halfW + train.noseW];
    this.wheels = [-WHEEL_X, WHEEL_X].map(offset => ({ offset, compression: 0, contact: true, force: 0 }));
    this.place(track, trainX);
    this.sample(track, trainX, 0, 0, false);
  }

  place(track, trainX) {
    this.trainX = trainX;
    this.y = track.yAt(trainX) - RIDE_HEIGHT;
    this.vy = 0;
    this.accelY = 0;
    this.landingSpeed = 0;
    this.bottomedOut = false;
  }

  baseY(track, trainX) {
    return Math.abs(this.trainX - trainX) > 180 ? track.yAt(trainX) - RIDE_HEIGHT : this.y;
  }

  get airborne() {
    return !this.bottomedOut && !this.wheels[0].contact && !this.wheels[1].contact;
  }

  launch(strength, cargoMass) {
    const loadedLift = (245 + 95 * strength) / Math.sqrt(1 + cargoMass / 10);
    this.vy = Math.min(this.vy, -loadedLift);
  }

  sample(track, trainX, tilt, tiltV, braking) {
    const c = Math.cos(tilt), s = Math.sin(tilt);
    for (const wheel of this.wheels) {
      wheel.x = trainX + wheel.offset * c + WHEEL_RADIUS * s;
      const extendedY = this.y + wheel.offset * s + FREE_TRAVEL;
      const railY = track.railAt(wheel.x);
      const compression = railY === null ? 0 : Math.max(0, extendedY - railY);
      wheel.contact = railY !== null && compression > 0;
      wheel.compression = compression;
      wheel.y = Math.min(extendedY, railY ?? extendedY) - WHEEL_RADIUS;
      const verticalSpeed = this.vy + wheel.offset * c * tiltV;
      const damper = braking ? 10.5 : 6.3;
      const bumpStop = 100 * Math.max(0, compression - 30);
      wheel.force = wheel.contact ? Math.max(0, SPRING * compression + damper * verticalSpeed + bumpStop) : 0;
    }
  }

  clearUnderbody(track, trainX, tilt, tiltV) {
    this.bottomedOut = false;
    for (const offset of this.underbody) {
      const c = Math.cos(tilt), s = Math.sin(tilt);
      const arm = offset * c - this.floorY * s;
      const railY = track.railAt(trainX + arm);
      if (railY === null) continue;
      const depth = this.y + offset * s + this.floorY * c - railY + 2;
      if (depth <= 0) continue;
      this.bottomedOut = true;
      const angularResponse = arm / COACH_INERTIA;
      const inverseMass = 1 + arm * angularResponse;
      const correction = depth / inverseMass;
      this.y -= correction;
      tilt -= correction * angularResponse;
      const impulse = Math.max(0, this.vy + arm * tiltV) / inverseMass;
      this.vy -= impulse;
      tiltV -= impulse * angularResponse;
    }
    return { tilt, tiltV };
  }

  advance(track, dt, trainX, tilt, tiltV, { gravity, mass, drive, accelX, terminalBrake }) {
    if (Math.abs(this.trainX - trainX) > 180) this.place(track, trainX);
    this.trainX = trainX;
    const wasAirborne = this.airborne;
    const braking = drive < 0 || terminalBrake;
    this.sample(track, trainX, tilt, tiltV, braking);
    const [rear, front] = this.wheels;
    const supported = !this.airborne;
    const weight = 1 + mass.totalMass / COACH_MASS;
    const gravityMoment = 1.75 * gravity * mass.totalMass * mass.comX / COACH_MASS;
    const springMoment = (rear.force - front.force) * WHEEL_X * Math.cos(tilt);
    // Wheel travel consumes the pedal's leverage once the chassis leans against the loaded end.
    const lean = drive && supported ? -drive * (tilt + Math.atan(track.gradeAt(trainX))) : 0;
    const travel = Math.max(0, Math.min(1, (0.30 - lean) / 0.10));
    const torque = drive > 0 ? -(supported ? (9.5 + 0.006 * Math.max(0, accelX)) * travel : 9.2) * throttleLeverage(mass.norm)
      : drive < 0 ? (supported ? (8.5 + 0.009 * Math.max(0, -accelX)) * travel : 9.8)
      : supported ? -0.013 * accelX + (terminalBrake ? 2.6 : 0) : 0;
    const pitchAcc = (springMoment + gravityMoment) / (COACH_INERTIA * weight) + torque;
    tiltV += (pitchAcc - tiltV * (supported ? 3.5 : 2.8)) * dt;
    tilt = Math.max(-TRAIN_TILT_LIMIT, Math.min(TRAIN_TILT_LIMIT, tilt + tiltV * dt));
    if (Math.abs(tilt) === TRAIN_TILT_LIMIT && tilt * tiltV > 0) tiltV = 0;

    const beforeV = this.vy;
    this.accelY = gravity - (rear.force + front.force) / weight;
    this.vy += this.accelY * dt;
    this.y += this.vy * dt;
    ({ tilt, tiltV } = this.clearUnderbody(track, trainX, tilt, tiltV));
    tilt = Math.max(-TRAIN_TILT_LIMIT, Math.min(TRAIN_TILT_LIMIT, tilt));
    if (Math.abs(tilt) === TRAIN_TILT_LIMIT && tilt * tiltV > 0) tiltV = 0;
    this.sample(track, trainX, tilt, tiltV, braking);
    const stop = Math.max(0, rear.compression - MAX_COMPRESSION, front.compression - MAX_COMPRESSION);
    if (stop) {
      this.y -= stop;
      this.vy = Math.min(this.vy, 0);
      this.sample(track, trainX, tilt, tiltV, braking);
    }
    this.landingSpeed = wasAirborne && !this.airborne ? Math.max(0, beforeV) : 0;
    return { tilt, tiltV };
  }
}
