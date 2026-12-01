import {
  AIR_GRAVITY_EARLY_RISE_SECONDS, AIR_GRAVITY_RISE_SPEED, AIR_GRAVITY_HELD, AIR_GRAVITY_RELEASED,
  AIR_GRAVITY_APEX, AIR_GRAVITY_FALL_DELTA, AIR_GRAVITY_FALL_SPEED, AIR_GRAVITY_RISE_DELTA,
  AIR_GRAVITY_RISE_SPEED_RANGE, PITCH_AIR_TORQUE, PITCH_INERTIA_POWER, PITCH_SCOOTER_AUTHORITY,
  PITCH_DEFAULT_RESCUE, ANGULAR_SOFT_LIMIT, ANGULAR_BLEND_RANGE, LANDING_BRACE_ANGLE_SCALE,
  LANDING_BOOST_SHARE, LANDING_MINIMUM_CLEARANCE, LANDING_LOSS_MAX, LANDING_LOSS_BASE,
  LANDING_LOSS_BY_ANGLE, WHEEL_X, WHEEL_RADIUS, RIDE_HEIGHT, COACH_MASS, LEGACY_SUSPENSION,
  TRAIN_ROLL_WARNING, WRECK_ANGLE, CLEAN_ANGLE, HARD_ANGLE, LANDING_AIR_TIME, GROUND_THROTTLE_TORQUE,
  GROUND_BRAKE_TORQUE, GROUND_PEDAL_RISE, GROUND_ANGULAR_DAMPING, WEIGHT_TRANSFER_START,
  WEIGHT_TRANSFER_FULL, AIR_PEDAL_DAMPING, AIR_RELEASE_DAMPING, AIR_RELEASE_BRAKE, OLLIE_HELD_TRAVEL,
  OLLIE_WHEEL_TRAVEL_SPEED, LANDING_RESPONSE_DURATION, RIDER_LONGITUDINAL_ACCEL_LIMIT, SUSPENSION_HZ,
  RIDER_VERTICAL_ACCEL_LIMIT,
} from '../config/physics.js';

export { WHEEL_RADIUS, RIDE_HEIGHT, TRAIN_ROLL_WARNING, RIDER_LONGITUDINAL_ACCEL_LIMIT } from '../config/physics.js';
function limitRiderAngularAccel(accel) {
  const softLimit = ANGULAR_SOFT_LIMIT;
  const magnitude = Math.abs(accel);
  if (magnitude <= softLimit) return accel;
  return Math.sign(accel) * (softLimit + ANGULAR_BLEND_RANGE * -Math.expm1((softLimit - magnitude) / ANGULAR_BLEND_RANGE));
}

export function throttleLeverage(bias) {
  return Math.max(0.45, Math.min(1.55, 1 - bias * 0.55));
}

export class TrainSuspension {
  constructor(track, trainX, train) {
    const wheelX = train.wheelX ?? WHEEL_X;
    const profile = this.profile = train.suspension ?? LEGACY_SUSPENSION;
    // Set preload at the nominal unloaded position so stiffness changes handling
    // without moving the roof and its loading targets to a new ride height.
    const sag = Math.min(profile.travel * 0.42, 380 / profile.spring);
    this.wheelReach = train.suspension ? 17 + sag : 26;
    this.preload = train.suspension ? 380 - profile.spring * sag : 304;
    this.airAuthority = (LEGACY_SUSPENSION.inertia / profile.inertia) ** PITCH_INERTIA_POWER * (train.id === 'scooter' ? PITCH_SCOOTER_AUTHORITY : 1);
    this.baseRollAngle = train.rollAngle ? train.rollAngle * Math.PI / 180 : WEIGHT_TRANSFER_FULL;
    this.rescueTime = train.rescueTime ?? PITCH_DEFAULT_RESCUE;
    this.floorY = train.floorY;
    this.roofY = train.roofY;
    this.roofOffsets = [-train.halfW, 0, train.halfW];
    this.underbody = [-train.halfW - train.tailW, -wheelX, 0, wheelX, train.halfW + train.noseW];
    this.wreckCenterY = (train.roofY + train.floorY) / 2;
    this.wreckInertia = ((train.halfW * 2) ** 2 + (train.floorY - train.roofY) ** 2) /
      (12 * this.airAuthority);
    this.wreckHull = [
      ...this.roofOffsets.map(x => [x, train.roofY]),
      [-train.halfW - train.tailW, train.tailY], [train.halfW + train.noseW, train.noseY],
      [-train.halfW, train.floorY], [train.halfW, train.floorY],
      [-wheelX, this.wheelReach], [wheelX, this.wheelReach],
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
    this.groundDrive = 0;
    this.landed = false;
    this.landingKind = null;
    this.airTime = 0;
    this.airRotation = 0;
    this.landingFlip = false;
    this.rollAngle = this.baseRollAngle;
    this.rollTime = 0;
    this.airClearance = 0;
    this.airSteered = false;
    this.ollieTime = null;
    this.ollieTuck = 0;
    this.ollieTuckLimit = 0;
    this.contactImpactSpeed = 0;
    this.contactImpactX = trainX;
    this.wreck = null;
    this.wreckContact = null;
    this.landingResponse = null;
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

  ollie(tiltV = 0) {
    this.vy = Math.min(this.vy, this.profile.ollieVy);
    this.ollieTime = 0;
    const [rear, front] = this.wheels;
    // A loaded coach starts lower. Retract its wheels further to keep a tap useful under ballast.
    const squat = Math.max(rear.compression, front.compression);
    this.ollieTuck = Math.max(18, Math.min(43, squat + 2));
    this.ollieTuckLimit = this.ollieTuck + OLLIE_HELD_TRAVEL +
      (this.profile === LEGACY_SUSPENSION ? 0 : Math.max(0, this.profile.travel - 26) * 1.1);
    this.airTime = 0;
    this.airRotation = 0;
    this.airClearance = 0;
    this.bottomedOut = false;
    for (const wheel of this.wheels) {
      wheel.contact = false;
      wheel.force = 0;
    }
    return Math.min(tiltV, -this.profile.olliePitch);
  }

  sample(track, trainX, tilt, tiltV, braking, speed = 0) {
    const c = Math.cos(tilt), s = Math.sin(tilt);
    const { spring: rate, damper: damping, travel, rebound } = this.profile;
    const reach = this.wheelReach - this.ollieTuck;
    for (const wheel of this.wheels) {
      const armX = wheel.offset * c - WHEEL_RADIUS * s;
      const armY = wheel.offset * s + WHEEL_RADIUS * c;
      wheel.x = trainX + armX;
      const extendedY = this.y + wheel.offset * s + reach * c;
      const railY = track.railAt(wheel.x);
      const compression = railY === null ? 0 : Math.max(0, extendedY - railY);
      wheel.compression = compression;
      wheel.clearance = railY === null ? Infinity : railY - extendedY;
      wheel.y = Math.min(extendedY, railY ?? extendedY) - WHEEL_RADIUS;
      wheel.grade = railY === null ? 0 : track.contactGradeAt(wheel.x);
      const compressionSpeed = this.vy + armX * tiltV + (speed - armY * tiltV) * wheel.grade - track.velocityAt(wheel.x);
      wheel.normalArm = armX - armY * wheel.grade;
      wheel.closingSpeed = compressionSpeed;
      const overtravel = Math.max(0, compression - travel);
      // Preload supports the cabin near ride height; extra travel stiffens for hard catches.
      const spring = rate * compression + this.preload * Math.min(1, compression / Math.min(7, travel * 0.42)) +
        0.70 * Math.max(0, compression - travel * 0.75) ** 2 + 0.65 * overtravel * overtravel;
      // Let the chassis pitch without treating its whole angular speed as vertical damper travel.
      const damperVelocity = compressionSpeed - 0.90 * wheel.normalArm * tiltV;
      const damper = (damping + (braking ? 1.4 : 0) + overtravel * 0.20) * (damperVelocity < 0 ? rebound : 1);
      const releasing = this.ollieTime !== null && this.ollieTime < 0.045 && compressionSpeed < 0;
      wheel.force = railY !== null && compression > 0 && c > 0 && !releasing
        ? Math.max(0, spring + damper * damperVelocity) / (1 + wheel.grade * wheel.grade) : 0;
      wheel.contact = wheel.force > 0;
    }
  }

  bodyForces(track, trainX, tilt, tiltV, speed) {
    this.bottomedOut = false;
    let force = 0, moment = 0, forceX = 0, supportBias = 0;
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
      supportBias += Math.sign(offset) * contact;
    }
    return { force, moment, forceX, supportBias };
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
    const steps = Math.max(1, Math.ceil(dt * SUSPENSION_HZ));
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

  stepLandingResponse(dt, onRail, braking) {
    const response = this.landingResponse;
    if (!response) return 0;
    // Integrate a smoothstep velocity ramp so the delivered impulse is independent of the substep size.
    const before = response.age / LANDING_RESPONSE_DURATION;
    response.age = Math.min(LANDING_RESPONSE_DURATION, response.age + dt);
    const after = response.age / LANDING_RESPONSE_DURATION;
    if (after >= 1) this.landingResponse = null;
    return onRail && (!braking || response.hard)
      ? response.deltaV * (after * after * (3 - 2 * after) - before * before * (3 - 2 * before)) : 0;
  }

  advance(track, dt, trainX, tilt, tiltV, { gravity, mass, drive, accelX = 0, terminalBrake, speed = 0, motor, crawlSpeed = 0, brakeMinDecel = 0, jumpHeld = false, landingBrace = false, rescueTime = this.rescueTime }) {
    if (Math.abs(this.trainX - trainX) > 180) this.place(track, trainX);
    const moving = motor !== undefined;
    const braking = drive < 0 || terminalBrake;
    const riderWeight = mass.totalMass / COACH_MASS;
    const weight = 1 + riderWeight;
    const lateralCenter = 1.75 * riderWeight * mass.comX;
    const centerHeight = -this.wreckCenterY - riderWeight * (mass.comY ?? 0);
    const tower = mass.totalMass > 0 ? Math.max(0, this.roofY - (mass.comY ?? this.roofY)) : 0;
    this.rollAngle = this.baseRollAngle - Math.min(8, tower / 15) * Math.PI / 180;
    const beforeV = this.vy;
    const beforeAngularV = tiltV;
    const steps = Math.max(1, Math.ceil(dt * SUSPENSION_HZ));
    const h = dt / steps;
    const startX = this.trainX;
    let x = moving ? trainX : startX;
    const beforeSpeed = speed;
    this.landingSpeed = 0;
    this.landingKind = null;
    this.landingFlip = false;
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
      const groundPitch = rear.contact || (this.profile === LEGACY_SUSPENSION && supported);
      // The moving rail can make and lose contact within the same outer physics tick.
      if (wasAirborne && supported) this.landed = true;
      const wheelForce = rear.force + front.force;
      const slope = wheelForce ? (rear.force * rear.grade + front.force * front.grade) / wheelForce : 0;
      const supportForce = wheelForce + body.force;
      const supportGrade = supportForce > 0 ? (wheelForce * slope - body.forceX) / supportForce : 0;
      const tireAccel = moving && wheelForce > 0 ? motor / Math.hypot(1, slope) : 0;
      const springMoment = -rear.force * rear.normalArm - front.force * front.normalArm;
      const pitch = tilt + Math.atan(supportGrade);
      const traction = Math.max(0, Math.min(1, (moving ? motor : accelX) / 400));
      const noseLift = 7.25 + (GROUND_THROTTLE_TORQUE - 7.25) * traction;
      // Keep pressure through short breaks in ground contact at a crest.
      if (drive * this.groundDrive < 0) this.groundDrive = 0;
      const maxChange = h / GROUND_PEDAL_RISE;
      this.groundDrive += Math.max(-maxChange, Math.min(maxChange, drive - this.groundDrive));
      const coastTorque = drive ? 0 : -0.013 * accelX + (terminalBrake ? 2.6 : 0);
      const pedalLeverage = Math.max(0, Math.cos(pitch)) ** 2;
      // Lose leverage when pitching farther off the rail, with full authority to countersteer.
      const throttleTorque = -noseLift * throttleLeverage(mass.norm) * Math.max(0, this.groundDrive) *
        (pitch < 0 ? pedalLeverage : 1);
      const brakeTorque = GROUND_BRAKE_TORQUE * Math.max(0, -this.groundDrive) * (pitch > 0 ? pedalLeverage : 1);
      const groundTorque = throttleTorque + brakeTorque + coastTorque * (1 - Math.abs(this.groundDrive));
      // Rail forces supply the restoring arm. Include the underbody when it
      // takes over from a wheel so the height moment continues through a skid.
      const supportBias = front.force - rear.force + body.supportBias;
      const loadTransfer = supportForce > 0 ? Math.max(0, Math.sign(pitch) * supportBias / supportForce) : 0;
      const lean = Math.abs(pitch);
      this.rollTime = supported && lean > this.rollAngle ? this.rollTime + h : 0;
      const tip = this.rollTime > rescueTime ? 1 + 0.65 * Math.min(1, (lean - this.rollAngle) / 0.42) : 1;
      const transfer = Math.max(0, Math.min(1, (lean - WEIGHT_TRANSFER_START) /
        Math.max(Math.PI / 180, this.rollAngle - WEIGHT_TRANSFER_START)));
      const heightWeight = loadTransfer * loadTransfer * transfer * transfer * (3 - 2 * transfer);
      const gravityMoment = supported ? gravity * (lateralCenter * Math.cos(tilt) +
        centerHeight * Math.sin(tilt) * heightWeight * tip) : 0;
      const torque = groundPitch ? groundTorque : -PITCH_AIR_TORQUE * drive * this.airAuthority;
      const pitchAcc = (springMoment + body.moment + gravityMoment) /
        (this.profile.inertia * weight) + torque / (groundPitch ? Math.sqrt(weight) : 1);
      const decay = Math.exp(-(groundPitch ? GROUND_ANGULAR_DAMPING : drive ? AIR_PEDAL_DAMPING : AIR_RELEASE_DAMPING) * h);
      tiltV = (tiltV + pitchAcc * h) * decay;
      if (groundPitch) this.airSteered = false;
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
      const rotation = tiltV * h;
      tilt += rotation;
      if (!supported) this.airRotation += rotation;
      if (Math.abs(tilt) > Math.PI) tilt = Math.atan2(Math.sin(tilt), Math.cos(tilt));
      const impactSpeed = this.vy;
      const entrySpeed = speed;
      this.groundAccelX = (body.forceX - wheelForce * slope) / weight;
      if (moving) {
        const landingDelta = this.stepLandingResponse(h, wheelForce > 0, braking);
        const next = speed + (tireAccel + this.groundAccelX) * h + landingDelta;
        if (drive < 0 && !terminalBrake && wheelForce > 0) {
          // A change in wheel load can outpace the motor's grade compensation.
          // Keep braking symmetric and don't let the pedal drive through zero.
          const limit = Math.max(0, Math.abs(speed) - brakeMinDecel * h);
          speed = speed >= 0 ? Math.max(0, Math.min(limit, next)) : -Math.max(0, Math.min(limit, -next));
        } else if (terminalBrake && wheelForce > 0) {
          speed = Math.max(0, next);
        } else {
          speed = crawlSpeed && wheelForce && Math.abs(slope) < 0.08 && speed >= 0 ? Math.max(Math.min(speed, crawlSpeed), next) : next;
        }
        x += speed * h;
        if (x < 0 && speed < 0) { x = 0; speed = 0; }
      }
      const apex = AIR_GRAVITY_APEX + AIR_GRAVITY_FALL_DELTA * Math.min(1, Math.max(0, this.vy) / AIR_GRAVITY_FALL_SPEED);
      const rising = this.ollieTime !== null && this.vy < -AIR_GRAVITY_RISE_SPEED && this.ollieTime < AIR_GRAVITY_EARLY_RISE_SECONDS;
      const gravityScale = !moving || supported ? 1 : rising ? (jumpHeld ? AIR_GRAVITY_HELD : AIR_GRAVITY_RELEASED)
        : this.vy < -AIR_GRAVITY_RISE_SPEED ? AIR_GRAVITY_APEX + AIR_GRAVITY_RISE_DELTA * Math.min(1, (-this.vy - AIR_GRAVITY_RISE_SPEED) / AIR_GRAVITY_RISE_SPEED_RANGE) : apex;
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
          if (wasAirborne && this.airTime >= LANDING_AIR_TIME && this.airClearance >= LANDING_MINIMUM_CLEARANCE) {
            this.landed = true;
            const impact = Math.max(0, impactSpeed + speed * (contact.contact ? contact.grade : 0));
            this.landingSpeed = impact;
            const clean = angle < CLEAN_ANGLE * (landingBrace ? LANDING_BRACE_ANGLE_SCALE : 1) && contact.contact && speed > 0 && !terminalBrake;
            this.landingKind = angle > HARD_ANGLE ? 'hard' : clean ? 'clean' : 'normal';
            this.landingFlip = clean && Math.abs(this.airRotation) >= Math.PI * 2;
            if (this.landingKind === 'hard') {
              const loss = Math.min(LANDING_LOSS_MAX, LANDING_LOSS_BASE + (angle - HARD_ANGLE) * LANDING_LOSS_BY_ANGLE);
              this.landingResponse = { age: 0, deltaV: -loss * speed, hard: true };
            } else if (clean) this.landingResponse = { age: 0, deltaV: LANDING_BOOST_SHARE * Math.max(entrySpeed, speed) };
          }
          this.airTime = 0;
          this.airRotation = 0;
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
    this.accelY = Math.max(-RIDER_VERTICAL_ACCEL_LIMIT, Math.min(RIDER_VERTICAL_ACCEL_LIMIT, (this.vy - beforeV) / dt));
    this.angularAccel = limitRiderAngularAccel((tiltV - beforeAngularV) / dt);
    return { tilt, tiltV, x, speed, accelX: (speed - beforeSpeed) / dt };
  }
}
