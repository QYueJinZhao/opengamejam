export class DeliveryRules {
  constructor(config, track) { this.config = config; this.track = track; }
  quota() { return this.track.minQuota || this.config.quotaFallback; }
  departureQuota() { return this.track.minQuota || this.config.departureQuotaFallback; }
  stars(delivered, loaded) {
    const quota = this.quota();
    if (delivered < quota) return 0;
    if (delivered > quota) return 3;
    if (loaded > 0 && delivered >= loaded) return 2;
    return 1;
  }
  aboard(bodies, center) {
    const range = this.config.aboard;
    return bodies.filter(body => Math.abs(body.position.x - center.x) < range.rangeX &&
      body.position.y < center.y + range.below && body.position.y > center.y - range.above);
  }
  score(bodies, center, crates, flips) {
    const height = this.config.heightScore;
    let points = 0;
    for (const body of bodies) {
      const multiplier = Math.max(height.min, Math.min(height.max, Math.floor((center.y - body.position.y) / height.step) + 1));
      points += body.cargoMeta.score * multiplier;
    }
    return points + crates * this.config.cratePoints + flips * this.config.flipPoints;
  }
  flyingScore(bodies) {
    return bodies.reduce((sum, body) => sum + body.cargoMeta.score * this.config.flyingFinishMultiplier, this.config.flyingFinishBase);
  }
}
