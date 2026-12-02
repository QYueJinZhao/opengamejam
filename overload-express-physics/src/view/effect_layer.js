export class EffectLayer {
  constructor(config) { this.tuning = config.view.effects; this.theme = config.view.theme; this.pops = []; this.sparks = []; }
  addPop(x, y, text, color = this.tuning.popColor, size = this.tuning.popSize) {
    this.pops.push({ x, y, text, color, size, life: this.tuning.popLife, max: this.tuning.popLife });
  }
  addSparks(x, y, color = this.tuning.popColor, count = this.tuning.sparkCount) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2, speed = this.tuning.sparkSpeed + Math.random() * this.tuning.sparkRandomSpeed;
      this.sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - this.tuning.sparkLift, color, life: this.tuning.sparkLife });
    }
  }
  update(dt) {
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const pop = this.pops[i]; pop.life -= dt; pop.y -= this.tuning.popRise * dt;
      if (pop.life <= 0) this.pops.splice(i, 1);
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const spark = this.sparks[i]; spark.life -= dt; spark.x += spark.vx * dt; spark.y += spark.vy * dt; spark.vy += this.tuning.sparkGravity * dt;
      if (spark.life <= 0) this.sparks.splice(i, 1);
    }
  }
  draw(ctx) {
    for (const spark of this.sparks) {
      ctx.save(); ctx.globalAlpha = Math.min(1, spark.life / this.tuning.sparkFade);
      ctx.fillStyle = spark.color; ctx.beginPath(); ctx.arc(spark.x, spark.y, this.tuning.sparkRadius, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    for (const pop of this.pops) {
      ctx.save(); ctx.globalAlpha = Math.min(1, pop.life / this.tuning.popFade);
      ctx.font = '900 ' + pop.size + 'px ' + this.theme.font; ctx.textAlign = 'center';
      ctx.lineWidth = this.tuning.popOutline; ctx.strokeStyle = this.theme.ink;
      ctx.strokeText(pop.text, pop.x, pop.y); ctx.fillStyle = pop.color; ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }
  }
}
