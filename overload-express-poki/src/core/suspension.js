const WHEEL_X = 118;
export const WHEEL_RADIUS = 16;
const SPRING = 28;
const FREE_TRAVEL = 26;
export const RIDE_HEIGHT = 10;
const COACH_MASS = 12;
const COACH_INERTIA = 11900;
export const TRAIN_TILT_LIMIT = 30 * Math.PI / 180;
const GROUND_THROTTLE_TORQUE = 8.8;
const GROUND_BRAKE_TORQUE = 8.2;

function limitRiderAngularAccel(accel) {
  const softLimit = 8;
  const magnitude = Math.abs(accel);
  if (magnitude <= softLimit) return accel;
  return Math.sign(accel) * (softLimit + 4 * -Math.expm1((softLimit - magnitude) / 4));
}

export function throttleLeverage(bias) {
  return Math.max(0.45, Math.min(1.55, 1 - bias * 0.55));
}

export function landingAssistTorque(tilt, tiltV, slopePitch, clearance, closingSpeed) {
  const error = slopePitch - tilt;
  if (clearance < 0 || clearance >= 35 || closingSpeed <= 0 || Math.abs(error) >= 12 * Math.PI / 180) return 0;
  return Math.max(-1.25, Math.min(1.25, error * 6 - tiltV * 0.5));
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
    this.angularAccel = 0;
    this.groundAccelX = 0;
    this.landed = false;
    this.contactImpactSpeed = 0;
    this.contactImpactX = trainX;
  }

  baseY(track, trainX) {
    return Math.abs(this.trainX - trainX) > 180 ? track.yAt(trainX) - RIDE_HEIGHT : this.y;
  }

  get airborne() {
    return !this.bottomedOut && !this.wheels[0].contact && !this.wheels[1].contact;
  }

  jump(cargoMass, gravity) {
    this.vy = Math.min(this.vy, -Math.sqrt(2 * gravity * 80) / Math.sqrt(1 + cargoMass / 24));
  }

  sample(track, trainX, tilt, tiltV, braking, speed = 0) {
    const c = Math.cos(tilt), s = Math.sin(tilt);
    for (const wheel of this.wheels) {
      wheel.x = trainX + wheel.offset * c + WHEEL_RADIUS * s;
      const extendedY = this.y + wheel.offset * s + FREE_TRAVEL;
      const railY = track.railAt(wheel.x);
      const compression = railY === null ? 0 : Math.max(0, extendedY - railY);
      wheel.compression = compression;
      wheel.y = Math.min(extendedY, railY ?? extendedY) - WHEEL_RADIUS;
      wheel.grade = railY === null ? 0 : track.contactGradeAt(wheel.x);
      const railSpeed = track.velocityAt(wheel.x) - speed * wheel.grade;
      const compressionSpeed = this.vy + wheel.offset * c * tiltV - railSpeed;
      wheel.closingSpeed = compressionSpeed;
      const overtravel = Math.max(0, compression - 28);
      const damper = (braking ? 8.5 : 7.0) + overtravel * 0.20;
      const spring = SPRING * compression + 0.65 * overtravel * overtravel;
      wheel.force = railY !== null && compression > 0
        ? Math.max(0, spring + damper * compressionSpeed) / (1 + wheel.grade * wheel.grade) : 0;
      wheel.contact = wheel.force > 0;
    }
  }

  bodyForces(track, trainX, tilt, tiltV, speed) {
    this.bottomedOut = false;
    let force = 0, moment = 0, forceX = 0;
    const c = Math.cos(tilt), s = Math.sin(tilt);
    for (const offset of this.underbody) {
      const arm = offset * c - this.floorY * s;
      const x = trainX + arm;
      const railY = track.railAt(x);
      if (railY === null) continue;
      const depth = this.y + offset * s + this.floorY * c - railY + 2;
      if (depth <= 0) continue;
      this.bottomedOut = true;
      const grade = track.contactGradeAt(x);
      const closingSpeed = this.vy + arm * tiltV + speed * grade - track.velocityAt(x);
      const contact = Math.max(0, 480 * depth + 28 * closingSpeed) / (1 + grade * grade);
      force += contact;
      moment -= contact * arm;
      forceX -= contact * grade;
    }
    return { force, moment, forceX };
  }

  advance(track, dt, trainX, tilt, tiltV, { gravity, mass, drive, accelX, terminalBrake, speed = 0 }) {
    if (Math.abs(this.trainX - trainX) > 180) this.place(track, trainX);
    const braking = drive < 0 || terminalBrake;
    const weight = 1 + mass.totalMass / COACH_MASS;
    const gravityMoment = 1.75 * gravity * mass.totalMass * mass.comX / COACH_MASS;
    const beforeV = this.vy;
    const beforeAngularV = tiltV;
    const steps = Math.max(1, Math.ceil(dt * 240));
    const h = dt / steps;
    const startX = this.trainX;
    this.landingSpeed = 0;
    this.landed = false;
    this.tookOff = false;
    this.contactImpactSpeed = 0;
    for (let i = 0; i < steps; i++) {
      const wasAirborne = this.airborne;
      const x = startX + (trainX - startX) * (i + 1) / steps;
      this.sample(track, x, tilt, tiltV, braking, speed);
      const [rear, front] = this.wheels;
      for (const wheel of this.wheels) {
        if (wheel.contact && wheel.closingSpeed > this.contactImpactSpeed) {
          this.contactImpactSpeed = wheel.closingSpeed;
          this.contactImpactX = wheel.x;
        }
      }
      const body = this.bodyForces(track, x, tilt, tiltV, speed);
      const supported = !this.airborne;
      const springMoment = (rear.force - front.force) * WHEEL_X * Math.cos(tilt);
      const traction = Math.max(0, Math.min(1, accelX / 400));
      const noseLift = 3.4 + (GROUND_THROTTLE_TORQUE - 3.4) * traction;
      const torque = drive > 0 ? -(supported ? noseLift : 6.8) * throttleLeverage(mass.norm)
        : drive < 0 ? (supported ? GROUND_BRAKE_TORQUE : 7.2)
        : supported ? -0.013 * accelX + (terminalBrake ? 2.6 : 0) : 0;
      const rearRail = track.railAt(rear.x), frontRail = track.railAt(front.x);
      const assist = !supported && rearRail !== null && frontRail !== null
        ? landingAssistTorque(tilt, tiltV, Math.atan2(frontRail - rearRail, front.x - rear.x),
          Math.min(rearRail - rear.y - WHEEL_RADIUS, frontRail - front.y - WHEEL_RADIUS),
          this.vy + speed * (rear.grade + front.grade) / 2) : 0;
      const pitchAcc = (springMoment + body.moment + gravityMoment) / (COACH_INERTIA * weight) + torque / Math.sqrt(weight) + assist;
      tiltV = (tiltV + pitchAcc * h) * Math.exp(-(supported ? 3.5 : 1.2) * h);
      tilt = Math.max(-TRAIN_TILT_LIMIT, Math.min(TRAIN_TILT_LIMIT, tilt + tiltV * h));
      if (Math.abs(tilt) === TRAIN_TILT_LIMIT && tilt * tiltV > 0) tiltV = 0;
      const impactSpeed = this.vy;
      this.vy += (gravity - (rear.force + front.force + body.force) / weight) * h;
      this.y += this.vy * h;
      this.sample(track, x, tilt, tiltV, braking, speed);
      this.groundAccelX = (body.forceX - rear.force * rear.grade - front.force * front.grade) / weight;
      if (!wasAirborne && this.airborne) this.tookOff = true;
      if (wasAirborne && !this.airborne) {
        this.landed = true;
        const grade = (rear.contact ? rear.grade : front.grade);
        this.landingSpeed = Math.max(this.landingSpeed, impactSpeed + speed * grade);
      }
    }
    this.trainX = trainX;
    // Limit the whole-step signal for the riders, leaving suspension and landing velocities intact.
    this.accelY = Math.max(-1800, Math.min(1800, (this.vy - beforeV) / dt));
    this.angularAccel = limitRiderAngularAccel((tiltV - beforeAngularV) / dt);
    return { tilt, tiltV };
  }
}
