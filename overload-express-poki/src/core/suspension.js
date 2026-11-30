const WHEEL_X = 118;
export const WHEEL_RADIUS = 16;
const SPRING = 9;
const SPRING_PRELOAD = 304;
const FREE_TRAVEL = 26;
export const RIDE_HEIGHT = 10;
const COACH_MASS = 12;
const COACH_INERTIA = 5500;
export const TRAIN_ROLL_WARNING = 45 * Math.PI / 180;
const WRECK_ANGLE = 85 * Math.PI / 180;
const CLEAN_ANGLE = 12 * Math.PI / 180;
const HARD_ANGLE = 35 * Math.PI / 180;
const LANDING_AIR_TIME = 0.10;
const GROUND_THROTTLE_TORQUE = 8;
const GROUND_BRAKE_TORQUE = 6.5;
const AIR_PEDAL_DAMPING = 2.8;
const AIR_RELEASE_DAMPING = 7.5;
const AIR_RELEASE_BRAKE = 40;
const OLLIE_HELD_TRAVEL = 7;
const OLLIE_WHEEL_TRAVEL_SPEED = 220;
const LANDING_BOOST_DURATION = 0.25;
export const RIDER_LONGITUDINAL_ACCEL_LIMIT = 900;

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
  constructor(track, trainX, train, seatGap = null) {
    const wheelX = train.wheelX ?? WHEEL_X;
    this.floorY = train.floorY;
    this.roofY = train.roofY;
    this.roofOffsets = seatGap
      ? [-train.halfW, seatGap.minX, seatGap.maxX, train.halfW]
      : [-train.halfW, 0, train.halfW];
    this.underbody = [-train.halfW - train.tailW, -wheelX, 0, wheelX, train.halfW + train.noseW];
    this.wreckCenterY = (train.roofY + train.floorY) / 2;
    this.wreckInertia = ((train.halfW * 2) ** 2 + (train.floorY - train.roofY) ** 2) / 12;
    this.wreckHull = [
      ...this.roofOffsets.map(x => [x, train.roofY]),
      [-train.halfW - train.tailW, train.tailY], [train.halfW + train.noseW, train.noseY],
      [-train.halfW, train.floorY], [train.halfW, train.floorY],
      [-wheelX, FREE_TRAVEL], [wheelX, FREE_TRAVEL],
    ].map(([x, y]) => [x, y - this.wreckCenterY]);
    this.wheels = [-wheelX, wheelX].map(offset => ({ offset, compression: 0, contact: true, force: 0 }));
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
    this.landingKind = null;
    this.airTime = 0;
    this.airClearance = 0;
    this.airSteered = false;
    this.ollieTime = null;
    this.ollieTuck = 0;
    this.ollieTuckLimit = 0;
    this.contactImpactSpeed = 0;
    this.contactImpactX = trainX;
    this.wreck = null;
    this.wreckContact = null;
    this.landingBoost = null;
  }

  baseY(track, trainX) {
    return Math.abs(this.trainX - trainX) > 180 ? track.yAt(trainX) - RIDE_HEIGHT : this.y;
  }

  get airborne() {
    return !this.bottomedOut && !this.wheels[0].contact && !this.wheels[1].contact;
  }

  get wreckAtRest() {
    return Boolean(this.wreckContact && Math.hypot(this.wreck.vx, this.wreck.vy) < 18 && Math.abs(this.wreck.tiltV) < 0.20);
  }

  ollie() {
    this.vy = Math.min(this.vy, -336);
    this.ollieTime = 0;
    const [rear, front] = this.wheels;
    // A loaded coach starts lower. Retract its wheels further to keep a tap useful under ballast.
    const squat = Math.max(rear.compression, front.compression);
    this.ollieTuck = Math.max(18, Math.min(43, squat + 2));
    this.ollieTuckLimit = this.ollieTuck + OLLIE_HELD_TRAVEL;
    this.airTime = 0;
    this.airClearance = 0;
    this.bottomedOut = false;
    for (const wheel of this.wheels) {
      wheel.contact = false;
      wheel.force = 0;
    }
  }

  sample(track, trainX, tilt, tiltV, braking, speed = 0) {
    const c = Math.cos(tilt), s = Math.sin(tilt);
    const tuck = this.ollieTuck;
    for (const wheel of this.wheels) {
      const armX = wheel.offset * c - WHEEL_RADIUS * s;
      const armY = wheel.offset * s + WHEEL_RADIUS * c;
      wheel.x = trainX + armX;
      const extendedY = this.y + wheel.offset * s + (FREE_TRAVEL - tuck) * c;
      const railY = track.railAt(wheel.x);
      const compression = railY === null ? 0 : Math.max(0, extendedY - railY);
      wheel.compression = compression;
      wheel.clearance = railY === null ? Infinity : railY - extendedY;
      wheel.y = Math.min(extendedY, railY ?? extendedY) - WHEEL_RADIUS;
      wheel.grade = railY === null ? 0 : track.contactGradeAt(wheel.x);
      const compressionSpeed = this.vy + armX * tiltV + (speed - armY * tiltV) * wheel.grade - track.velocityAt(wheel.x);
      wheel.normalArm = armX - armY * wheel.grade;
      wheel.closingSpeed = compressionSpeed;
      const overtravel = Math.max(0, compression - 28);
      const damper = (braking ? 8.1 : 6.7) + overtravel * 0.20;
      // Preload supports the cabin near ride height; extra travel stiffens for hard catches.
      const spring = SPRING * compression + SPRING_PRELOAD * Math.min(1, compression / 7) +
        0.70 * Math.max(0, compression - 21) ** 2 + 0.65 * overtravel * overtravel;
      // Let the chassis pitch without treating its whole angular speed as vertical damper travel.
      const damperVelocity = compressionSpeed - 0.90 * wheel.normalArm * tiltV;
      const releasing = this.ollieTime !== null && this.ollieTime < 0.045 && compressionSpeed < 0;
      wheel.force = railY !== null && compression > 0 && c > 0 && !releasing
        ? Math.max(0, spring + damper * damperVelocity) / (1 + wheel.grade * wheel.grade) : 0;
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

  startWreck(tilt, tiltV, speed) {
    const center = this.wreckCenterY;
    this.wreck = {
      x: this.trainX - center * Math.sin(tilt), y: this.y + center * Math.cos(tilt),
      vx: speed / (1 + Math.abs(speed) / 900), vy: Math.max(-95, this.vy), tilt, tiltV,
    };
  }

  advanceWreck(track, dt, gravity) {
    const center = this.wreckCenterY;
    const inverseInertia = 1 / this.wreckInertia;
    let { x, y, vx, vy, tilt, tiltV } = this.wreck;
    let c, s;
    const steps = Math.max(1, Math.ceil(dt * 240));
    const h = dt / steps;
    this.wreckContact = null;
    for (let step = 0; step < steps; step++) {
      vy += gravity * h;
      tiltV *= Math.exp(-0.8 * h);
      x += vx * h;
      y += vy * h;
      tilt += tiltV * h;
      c = Math.cos(tilt); s = Math.sin(tilt);
      let penetration = 0;
      for (const [localX, localY] of this.wreckHull) {
        const armX = localX * c - localY * s, armY = localX * s + localY * c;
        const contactX = x + armX;
        const rail = track.railAt(contactX);
        const groundY = rail ?? track.yAt(contactX) + 145;
        const depth = y + armY - groundY;
        if (depth < 0) continue;
        penetration = Math.max(penetration, depth);
        const grade = rail === null ? track.gradeAt(contactX) : track.contactGradeAt(contactX);
        const invLength = 1 / Math.hypot(1, grade);
        const nx = -grade * invLength, ny = -invLength;
        const tx = invLength, ty = nx;
        const normalArm = armX * ny - armY * nx;
        const surfaceVy = rail === null ? 0 : track.velocityAt(contactX);
        const impact = -(vx * nx + (vy - surfaceVy) * ny + tiltV * normalArm);
        if (impact <= 0) continue;
        // A corner hit produces a torque. Resting contacts absorb low-speed impacts without jittery bounces.
        const restitution = impact > 95 ? 0.10 : 0;
        const normalImpulse = (1 + restitution) * impact / (1 + normalArm ** 2 * inverseInertia);
        vx += nx * normalImpulse;
        vy += ny * normalImpulse;
        tiltV += normalArm * normalImpulse * inverseInertia;
        const tangentArm = armX * ty - armY * tx;
        const slide = vx * tx + (vy - surfaceVy) * ty + tiltV * tangentArm;
        const limit = normalImpulse * (rail === null ? 0.94 : 0.82);
        const friction = Math.max(-limit, Math.min(limit, -slide / (1 + tangentArm ** 2 * inverseInertia)));
        vx += tx * friction;
        vy += ty * friction;
        tiltV += tangentArm * friction * inverseInertia;
        if (!this.wreckContact || impact > this.wreckContact.impact) {
          this.wreckContact = { x: contactX, y: groundY, impact, slide, onRail: rail !== null };
        }
      }
      y -= penetration;
      if (penetration > 0) vy = Math.max(-112, vy);
    }
    this.trainX = x + center * s;
    if (this.trainX < 0) {
      x -= this.trainX;
      this.trainX = 0;
      vx = Math.max(0, vx);
    }
    tilt = Math.atan2(s, c);
    Object.assign(this.wreck, { x, y, vx, vy, tilt, tiltV });
    this.y = y - center * c;
    this.vy = vy + center * s * tiltV;
    this.bottomedOut = Boolean(this.wreckContact);
    const wreckSpeed = vx + center * c * tiltV;
    this.sample(track, this.trainX, tilt, tiltV, false, wreckSpeed);
    return { x: this.trainX, speed: wreckSpeed, tilt, tiltV };
  }

  stepLandingBoost(dt, onRail, braking) {
    const boost = this.landingBoost;
    if (!boost) return 0;
    // Integrate a smoothstep velocity ramp so the delivered impulse is independent of the substep size.
    const before = boost.age / LANDING_BOOST_DURATION;
    boost.age = Math.min(LANDING_BOOST_DURATION, boost.age + dt);
    const after = boost.age / LANDING_BOOST_DURATION;
    if (after >= 1) this.landingBoost = null;
    return onRail && !braking
      ? boost.deltaV * (after * after * (3 - 2 * after) - before * before * (3 - 2 * before)) : 0;
  }

  advance(track, dt, trainX, tilt, tiltV, { gravity, mass, drive, accelX = 0, terminalBrake, speed = 0, motor, crawlSpeed = 0, brakeStopSpeed = 0, jumpHeld = false }) {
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
    this.landingKind = null;
    this.landed = false;
    this.tookOff = false;
    this.contactImpactSpeed = 0;
    this.crashed = false;
    for (let i = 0; i < steps; i++) {
      const wasAirborne = this.airborne;
      if (this.ollieTime !== null) {
        const travel = OLLIE_WHEEL_TRAVEL_SPEED * h;
        if (this.ollieTime >= (jumpHeld ? 0.44 : 0.22)) this.ollieTuck = Math.max(0, this.ollieTuck - travel);
        else if (jumpHeld) this.ollieTuck = Math.min(this.ollieTuckLimit, this.ollieTuck + travel);
      }
      if (!moving) x = startX + (trainX - startX) * (i + 1) / steps;
      this.sample(track, x, tilt, tiltV, braking, speed);
      const [rear, front] = this.wheels;
      if (rear.contact && rear.closingSpeed > this.contactImpactSpeed) {
        this.contactImpactSpeed = rear.closingSpeed;
        this.contactImpactX = rear.x;
      }
      const body = this.bodyForces(track, x, tilt, tiltV, speed);
      const supported = !this.airborne;
      // The moving rail can make and lose contact within the same outer physics tick.
      if (wasAirborne && supported) this.landed = true;
      const wheelForce = rear.force + front.force;
      const slope = wheelForce ? (rear.force * rear.grade + front.force * front.grade) / wheelForce : 0;
      const tireAccel = moving && wheelForce > 0 ? motor / Math.hypot(1, slope) : 0;
      const springMoment = -rear.force * rear.normalArm - front.force * front.normalArm;
      const traction = Math.max(0, Math.min(1, (moving ? motor : accelX) / 400));
      const noseLift = 7.25 + (GROUND_THROTTLE_TORQUE - 7.25) * traction;
      const groundTorque = drive > 0 ? -noseLift * throttleLeverage(mass.norm)
        : drive < 0 ? GROUND_BRAKE_TORQUE : -0.013 * accelX + (terminalBrake ? 2.6 : 0);
      const torque = supported ? groundTorque : -14 * drive;
      const pitchAcc = (springMoment + body.moment + (supported ? gravityMoment * Math.cos(tilt) : 0)) /
        (COACH_INERTIA * weight) + torque / (supported ? Math.sqrt(weight) : 1);
      const decay = Math.exp(-(supported ? 3 : drive ? AIR_PEDAL_DAMPING : AIR_RELEASE_DAMPING) * h);
      tiltV = (tiltV + pitchAcc * h) * decay;
      if (supported) this.airSteered = false;
      else if (drive) this.airSteered = true;
      else if (this.airSteered) {
        // Arrest pedal-driven spin without reversing it or cancelling the initial ollie kick.
        const brake = AIR_RELEASE_BRAKE / AIR_RELEASE_DAMPING * (1 - decay);
        if (Math.abs(tiltV) <= brake) {
          tiltV = 0;
          this.airSteered = false;
        } else {
          tiltV -= Math.sign(tiltV) * brake;
        }
      }
      tilt += tiltV * h;
      if (Math.abs(tilt) > Math.PI) tilt = Math.atan2(Math.sin(tilt), Math.cos(tilt));
      const impactSpeed = this.vy;
      const entrySpeed = speed;
      this.groundAccelX = (body.forceX - wheelForce * slope) / weight;
      if (moving) {
        const boost = this.stepLandingBoost(h, wheelForce > 0, braking);
        const next = speed + (tireAccel + this.groundAccelX) * h + boost;
        if (drive < 0 && !terminalBrake && wheelForce > 0 && Math.abs(speed) <= brakeStopSpeed) {
          // Braking can stop the vehicle without turning the brake pedal into reverse drive.
          speed = speed >= 0 ? Math.max(0, Math.min(speed, next)) : Math.min(0, Math.max(speed, next));
        } else {
          speed = crawlSpeed && wheelForce && Math.abs(slope) < 0.08 && speed >= 0 ? Math.max(Math.min(speed, crawlSpeed), next) : next;
        }
        x += speed * h;
        if (x < 0 && speed < 0) { x = 0; speed = 0; }
      }
      const apex = 0.82 + 0.38 * Math.min(1, Math.max(0, this.vy) / 95);
      const rising = this.ollieTime !== null && this.vy < -65 && this.ollieTime < 0.20;
      const gravityScale = !moving || supported ? 1 : rising ? (jumpHeld ? 0.83 : 1.45)
        : this.vy < -65 ? 0.82 + 0.18 * Math.min(1, (-this.vy - 65) / 85) : apex;
      this.vy += (gravity * gravityScale - (wheelForce + body.force) / weight - tireAccel * slope) * h;
      this.y += this.vy * h;
      this.sample(track, x, tilt, tiltV, braking, speed);
      if (moving) {
        this.bodyForces(track, x, tilt, tiltV, speed);
        const roofDepth = this.roofPenetration(track, x, tilt);
        const voidDepth = track.railAt(x) === null ? this.y - track.yAt(x) - 145 : 0;
        const contact = rear.contact ? rear : front;
        const pitchError = tilt + Math.atan(contact.contact ? contact.grade : track.gradeAt(x));
        const angle = Math.abs(Math.atan2(Math.sin(pitchError), Math.cos(pitchError)));
        const touching = !this.airborne || body.force > 0;
        const inverted = Math.abs(tilt) > WRECK_ANGLE;
        if (roofDepth > 0 || voidDepth > 0 || (touching && (inverted || (wasAirborne && this.airTime >= LANDING_AIR_TIME && angle > WRECK_ANGLE)))) {
          this.y -= Math.max(roofDepth, voidDepth);
          this.crashed = true;
          break;
        }
        if (this.airborne) {
          this.airTime += h;
          this.airClearance = Math.max(this.airClearance, Math.min(rear.clearance, front.clearance));
          if (this.ollieTime !== null) this.ollieTime += h;
        } else {
          if (wasAirborne && this.airTime >= LANDING_AIR_TIME && this.airClearance >= 9) {
            this.landed = true;
            const impact = Math.max(0, impactSpeed + speed * (contact.contact ? contact.grade : 0));
            this.landingSpeed = impact;
            const clean = angle < CLEAN_ANGLE && contact.contact && speed > 0 && !terminalBrake;
            this.landingKind = angle > HARD_ANGLE ? 'hard' : clean ? 'clean' : 'normal';
            if (this.landingKind === 'hard') {
              this.landingBoost = null;
              speed *= 1 - Math.min(0.42, 0.16 + (angle - HARD_ANGLE) * 0.30);
            }
            if (clean) this.landingBoost = { age: 0, deltaV: 0.12 * Math.max(entrySpeed, speed) };
          }
          this.airTime = 0;
          this.airClearance = 0;
          this.ollieTime = null;
          this.ollieTuck = 0;
        }
      }
      if (!wasAirborne && this.airborne) this.tookOff = true;
      if (wasAirborne && !this.airborne) {
        this.landed = true;
        if (!this.landingKind) {
          const grade = rear.contact ? rear.grade : front.grade;
          this.landingSpeed = Math.max(this.landingSpeed, impactSpeed + speed * grade);
        }
      }
    }
    this.trainX = x;
    // Limit the whole-step signal for the riders, leaving suspension and landing velocities intact.
    this.accelY = Math.max(-1800, Math.min(1800, (this.vy - beforeV) / dt));
    this.angularAccel = limitRiderAngularAccel((tiltV - beforeAngularV) / dt);
    return { tilt, tiltV, x, speed, accelX: (speed - beforeSpeed) / dt };
  }
}
