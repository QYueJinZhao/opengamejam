export class RunSession {
  constructor(track, config, rules, events) {
    this.track = track; this.config = config.rules; this.physics = config.physics; this.rules = rules; this.events = events;
    this.phase = 'building'; this.time = 0; this.runTime = 0; this.wreckTime = 0; this.overturnTime = 0;
    this._lastOverturnPose = null; this.flyingFinish = false; this.flips = 0; this.airRotation = 0; this.lastAirborne = false;
    this.maxFlingMeters = 0; this.score = 0; this.loadedAtDepart = 0; this.deliveredCount = 0; this.stars = 0;
  }
  advanceTime(dt) { this.time += dt; if (this.phase === 'running') this.runTime += dt; }
  triggerCrash(vehicle) {
    if (this.phase !== 'running') return;
    this.phase = 'crashed'; this.wreckTime = 0; vehicle.detachWheels();
    const center = vehicle.center();
    this.events.emit({ type: 'crash', x: center.x, y: center.y });
  }
  _updateOverturn(dt, vehicle, engine) {
    if (this.phase !== 'running') return;
    const tuning = this.config.overturn;
    const pose = vehicle.center();
    const previous = this._lastOverturnPose;
    this._lastOverturnPose = pose;
    const stepScale = dt * this.physics.baseFps;
    const turn = previous ? Math.atan2(Math.sin(pose.angle - previous.angle), Math.cos(pose.angle - previous.angle)) : 0;
    const inverted = Math.abs(pose.angle) > tuning.minAngle;
    // Constraint corrections can leave non-zero Body.velocity while the chassis
    // is motionless. Observe its actual pose, not free-spinning wheels or solver jitter.
    const still = previous && stepScale > 0 &&
      Math.hypot(pose.x - previous.x, pose.y - previous.y) / stepScale < tuning.maxSpeed &&
      Math.abs(turn) / stepScale < tuning.maxAngularSpeed;
    const parts = new Set(vehicle.partBodies);
    const surface = b => b.label === 'terrain' || b.label === 'terrain_ice' || b.label === 'bridge';
    const supported = inverted && still && engine.pairs.list.some(pair => {
      if (!pair.isActive) return false;
      const a = pair.bodyA.parent || pair.bodyA;
      const b = pair.bodyB.parent || pair.bodyB;
      return (parts.has(a) && surface(b)) || (parts.has(b) && surface(a));
    });
    this.overturnTime = supported ? this.overturnTime + dt : 0;
    if (this.overturnTime >= tuning.settledSeconds) this.triggerCrash(vehicle);
  }
  updateRunning(fixedDt, vehicle, cargo, contacts, engine) {
    const onGround = contacts.grounded;
    // 6) 360° flip & fling tracking
    const center = vehicle.center();
    if (!onGround && vehicle.partBodies.length) {
      this.airRotation += vehicle.partBodies[0].angularVelocity;
    } else {
      if (this.lastAirborne && Math.abs(this.airRotation) >= this.config.flipAngle) {
        const gained = Math.floor(Math.abs(this.airRotation) / this.config.flipAngle);
        this.flips += gained;
        this.events.emit({ type: 'flip360', count: gained, x: center.x, y: center.y - this.config.flipPopOffsetY });
      }
      this.airRotation = 0;
    }
    this.lastAirborne = !onGround;

    for (const b of cargo.bodies) {
      const distM = Math.round(Math.abs(b.position.x - center.x) / this.config.flingMeterScale);
      if (distM > this.maxFlingMeters && b.position.y > center.y + this.config.flingThresholdY) this.maxFlingMeters = distM;
    }

    const leadPartX = Math.max(...vehicle.partBodies.map(b => b.position.x), -Infinity);
    if (leadPartX >= this.track.finishX) {
      this.phase = 'arrived';
      this.deliveredCount = this.rules.aboard(cargo.bodies, vehicle.center()).length;
      this.stars = this.rules.stars(this.deliveredCount, this.loadedAtDepart);
      this.score = this.rules.score(this.rules.aboard(cargo.bodies, vehicle.center()), vehicle.center(), contacts.cratesSmashed, this.flips);
      this.events.emit({ type: 'arrived', score: this.score, aboard: this.deliveredCount, stars: this.stars });
    }

    this._updateOverturn(fixedDt, vehicle, engine);
    if (vehicle.partBodies.every(b => b.position.y > this.physics.groundBaseY + this.config.crashDepth)) this.triggerCrash(vehicle);
  }
  updateWrecked(dt, cargo) {
    this.wreckTime += dt;
    if (this.wreckTime > this.config.flyingFinishSeconds) return;
    const crossed = cargo.bodies.filter(body => body.position.x >= this.track.finishX && body.position.y < this.physics.groundBaseY + this.config.flyingFinishDepth);
    if (!crossed.length) return;
    this.phase = 'arrived'; this.flyingFinish = true; this.deliveredCount = crossed.length;
    this.stars = this.rules.stars(this.deliveredCount, this.loadedAtDepart);
    this.score = this.rules.flyingScore(crossed);
    this.events.emit({ type: 'flyingFinish', count: crossed.length, score: this.score, stars: this.stars });
  }
}
