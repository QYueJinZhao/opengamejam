const WHEEL_X = 118;
export const WHEEL_RADIUS = 16;
const SPRING = 28;
const FREE_TRAVEL = 26;
export const RIDE_HEIGHT = 10;
const COACH_MASS = 12;
const COACH_INERTIA = 11900;
export const TRAIN_ROLL_WARNING = 40 * Math.PI / 180;
const GROUND_THROTTLE_TORQUE = 10;
const GROUND_BRAKE_TORQUE = 8.45;

function limitRiderAngularAccel(accel) {
  const softLimit = 8;
  const magnitude = Math.abs(accel);
  if (magnitude <= softLimit) return accel;
  return Math.sign(accel) * (softLimit + 4 * -Math.expm1((softLimit - magnitude) / 4));
}

export function throttleLeverage(bias) {
  return Math.max(0.45, Math.min(1.55, 1 - bias * 0.55));
}

export class TrainSuspension {
  constructor(track, trainX, train) {
    this.floorY = train.floorY;
    this.roofY = train.roofY;
    this.roofOffsets = [-train.halfW, 0, train.halfW];
    this.underbody = [-train.halfW - train.tailW, -WHEEL_X, 0, WHEEL_X, train.halfW + train.noseW];
    this.wheels = [-WHEEL_X, WHEEL_X].map(offset => ({ offset, compression: 0, contact: true, force: 0 }));
    this.place(track, trainX);
    this.sample(track, trainX, 0, 0, false);
  }

  place(track, trainX) {
    this.trainX = trainX;
    this.y = track.yAt(trainX) - RIDE_HEIGHT;
    this.vy = 0;
    this.crashed = false;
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

  sample(track, trainX, tilt, tiltV, braking, speed = 0) {
    const c = Math.cos(tilt), s = Math.sin(tilt);
    for (const wheel of this.wheels) {
      const armX = wheel.offset * c - WHEEL_RADIUS * s;
      const armY = wheel.offset * s + WHEEL_RADIUS * c;
      wheel.x = trainX + armX;
      const extendedY = this.y + wheel.offset * s + FREE_TRAVEL * c;
      const railY = track.railAt(wheel.x);
      const compression = railY === null ? 0 : Math.max(0, extendedY - railY);
      wheel.compression = compression;
      wheel.y = Math.min(extendedY, railY ?? extendedY) - WHEEL_RADIUS;
      wheel.grade = railY === null ? 0 : track.contactGradeAt(wheel.x);
      const compressionSpeed = this.vy + armX * tiltV + (speed - armY * tiltV) * wheel.grade - track.velocityAt(wheel.x);
      wheel.normalArm = armX - armY * wheel.grade;
      wheel.closingSpeed = compressionSpeed;
      const overtravel = Math.max(0, compression - 28);
      const damper = (braking ? 8.1 : 6.7) + overtravel * 0.20;
      const spring = SPRING * compression + 0.65 * overtravel * overtravel;
      wheel.force = railY !== null && compression > 0 && c > 0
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
      const armY = offset * s + this.floorY * c;
      const x = trainX + arm;
      const railY = track.railAt(x);
      if (railY === null) continue;
      const depth = this.y + armY - railY + 2;
      if (depth <= 0) continue;
      this.bottomedOut = true;
      const grade = track.contactGradeAt(x);
      const closingSpeed = this.vy + arm * tiltV + (speed - armY * tiltV) * grade - track.velocityAt(x);
      const contact = Math.max(0, 480 * depth + 28 * closingSpeed) / (1 + grade * grade);
      force += contact;
      moment -= contact * (arm - armY * grade);
      forceX -= contact * grade;
    }
    return { force, moment, forceX };
  }

  roofPenetration(track, x, tilt) {
    if (Math.abs(tilt) < TRAIN_ROLL_WARNING) return 0;
    const c = Math.cos(tilt), s = Math.sin(tilt);
    let depth = 0;
    for (const offset of this.roofOffsets) {
      const sampleX = x + offset * c - this.roofY * s;
      const rail = track.railAt(sampleX) ?? track.yAt(sampleX) + 145;
      depth = Math.max(depth, this.y + offset * s + this.roofY * c - rail);
    }
    return depth;
  }

  advance(track, dt, trainX, tilt, tiltV, { gravity, mass, drive, accelX = 0, terminalBrake, speed = 0, motor, crawlSpeed = 0 }) {
    if (Math.abs(this.trainX - trainX) > 180) this.place(track, trainX);
    const moving = motor !== undefined;
    const braking = drive < 0 || terminalBrake;
    const weight = 1 + mass.totalMass / COACH_MASS;
    const gravityMoment = 1.75 * gravity * mass.totalMass * mass.comX / COACH_MASS;
    const beforeV = this.vy;
    const beforeAngularV = tiltV;
    const steps = Math.max(1, Math.ceil(dt * 240));
    const h = dt / steps;
    const startX = this.trainX;
    let x = moving ? trainX : startX;
    const beforeSpeed = speed;
    this.landingSpeed = 0;
    this.landed = false;
    this.tookOff = false;
    this.contactImpactSpeed = 0;
    this.crashed = false;
    for (let i = 0; i < steps; i++) {
      const wasAirborne = this.airborne;
      if (!moving) x = startX + (trainX - startX) * (i + 1) / steps;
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
      const wheelForce = rear.force + front.force;
      const slope = wheelForce ? (rear.force * rear.grade + front.force * front.grade) / wheelForce : 0;
      const tireAccel = moving && wheelForce > 0 ? motor / Math.hypot(1, slope) : 0;
      const springMoment = -rear.force * rear.normalArm - front.force * front.normalArm;
      const traction = Math.max(0, Math.min(1, (moving ? motor : accelX) / 400));
      const noseLift = 3.4 + (GROUND_THROTTLE_TORQUE - 3.4) * traction;
      const torque = drive > 0 ? -(supported ? noseLift : 19) * throttleLeverage(mass.norm)
        : drive < 0 ? (supported ? GROUND_BRAKE_TORQUE : 20)
        : supported ? -0.013 * accelX + (terminalBrake ? 2.6 : 0) : 0;
      const pitchAcc = (springMoment + body.moment + (supported ? gravityMoment * Math.cos(tilt) : 0)) /
        (COACH_INERTIA * weight) + torque / Math.sqrt(weight);
      tiltV = (tiltV + pitchAcc * h) * Math.exp(-(supported ? 3.5 : 0.55) * h);
      tilt += tiltV * h;
      if (Math.abs(tilt) > Math.PI) tilt = Math.atan2(Math.sin(tilt), Math.cos(tilt));
      const impactSpeed = this.vy;
      this.groundAccelX = (body.forceX - wheelForce * slope) / weight;
      if (moving) {
        const next = speed + (tireAccel + this.groundAccelX) * h;
        speed = crawlSpeed && wheelForce && Math.abs(slope) < 0.08 && speed >= 0 ? Math.max(Math.min(speed, crawlSpeed), next) : next;
        x += speed * h;
        if (x < 0 && speed < 0) { x = 0; speed = 0; }
      }
      this.vy += (gravity - (wheelForce + body.force) / weight - tireAccel * slope) * h;
      this.y += this.vy * h;
      this.sample(track, x, tilt, tiltV, braking, speed);
      if (moving) {
        const roofDepth = this.roofPenetration(track, x, tilt);
        const voidDepth = track.railAt(x) === null ? this.y - track.yAt(x) - 145 : 0;
        if (roofDepth > 0 || voidDepth > 0 || (Math.cos(tilt) < 0 && body.force > 0)) {
          this.y -= Math.max(roofDepth, voidDepth);
          this.crashed = true;
          break;
        }
      }
      if (!wasAirborne && this.airborne) this.tookOff = true;
      if (wasAirborne && !this.airborne) {
        this.landed = true;
        const grade = (rear.contact ? rear.grade : front.grade);
        this.landingSpeed = Math.max(this.landingSpeed, impactSpeed + speed * grade);
      }
    }
    this.trainX = x;
    // Limit the whole-step signal for the riders, leaving suspension and landing velocities intact.
    this.accelY = Math.max(-1800, Math.min(1800, (this.vy - beforeV) / dt));
    this.angularAccel = limitRiderAngularAccel((tiltV - beforeAngularV) / dt);
    return { tilt, tiltV, x, speed, accelX: (speed - beforeSpeed) / dt };
  }
}
