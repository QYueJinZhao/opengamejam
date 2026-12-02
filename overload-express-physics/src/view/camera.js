export class CameraRig {
  constructor(config) {
    this.tuning = config.view.camera; this.grid = config.grid; this.groundBaseY = config.physics.groundBaseY;
    this.x = config.grid.originX; this.y = this.groundBaseY - this.tuning.initialOffsetY; this.zoom = this.tuning.initialZoom;
    this.anchorY = this.tuning.screenAnchorY;
  }
  update(dt, world) {
    const center = world.vehicleCenter(), tuning = this.tuning;
    const targetX = world.phase === 'building' ? this.grid.originX + tuning.buildOffsetX
      : center.x + Math.min(tuning.maxLookahead, Math.max(tuning.minLookahead, center.vx * tuning.speedLookahead));
    const targetY = Math.min(this.groundBaseY - tuning.groundOffsetY, center.y - tuning.bodyOffsetY);
    this.x += (targetX - this.x) * Math.min(1, dt * tuning.followX);
    this.y += (targetY - this.y) * Math.min(1, dt * tuning.followY);
    const speed = Math.abs(center.vx);
    const targetZoom = world.phase === 'building' ? tuning.buildZoom : Math.max(tuning.minZoom, Math.min(tuning.maxZoom, 1.0 - speed * tuning.speedZoom));
    this.zoom += (targetZoom - this.zoom) * Math.min(1, dt * tuning.followZoom);
  }
  screenToWorld(x, y, width, height) {
    return { x: (x - width * this.tuning.screenAnchorX) / this.zoom + this.x,
      y: (y - height * this.anchorY) / this.zoom + this.y };
  }
}
