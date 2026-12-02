import Matter from 'matter-js';
const { Body, Vector } = Matter;
export class ElasticTether {
  constructor(a, b, distance, tuning) {
    this.a = a; this.b = b; this.tuning = tuning;
    this.restLen = Math.max(tuning.minLength, distance * tuning.restScale);
    this.k = tuning.k; this.stress = 0; this.broken = false;
  }
  update(events) {
    if (this.broken) return;
    const delta = Vector.sub(this.b.position, this.a.position);
    const distance = Vector.magnitude(delta);
    if (distance <= this.restLen) { this.stress = 0; return; }
    const over = distance - this.restLen, maxOver = this.restLen * this.tuning.breakOverRatio;
    this.stress = Math.min(1, over / maxOver);
    if (over > maxOver) {
      this.broken = true;
      events.emit({ type: 'tetherSnap', x: (this.a.position.x + this.b.position.x) * 0.5, y: (this.a.position.y + this.b.position.y) * 0.5 });
      return;
    }
    const direction = Vector.mult(delta, 1 / (distance || 1));
    const force = Vector.mult(direction, over * this.k);
    Body.applyForce(this.a, this.a.position, force);
    Body.applyForce(this.b, this.b.position, Vector.neg(force));
  }
}
