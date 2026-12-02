export class TuningController {
  constructor(world, ui, canvas, config) {
    this.world = world; this.ui = ui; this.canvas = canvas; this.config = config; this.active = null;
  }
  close() { this.release(); this.ui.tuningOpen = false; }
  release(event) {
    if (!this.active || (event?.pointerId !== undefined && event.pointerId !== this.active.pointerId)) return;
    const id = this.active.pointerId;
    this.active = null;
    if (this.canvas.hasPointerCapture?.(id)) this.canvas.releasePointerCapture(id);
  }
  setFromPoint(point) {
    const hit = this.active.hit, parameter = this.config.parameters[hit.key];
    const blend = Math.max(0, Math.min(1, (point.x - hit.trackX) / hit.trackW));
    const value = Number((Math.round((parameter.min + blend * (parameter.max - parameter.min)) / parameter.step) * parameter.step).toFixed(parameter.digits));
    this.world.setVehicleTuning(hit.key, value);
  }
  begin(hit, event, point) {
    if (this.active || !this.ui.tuningOpen || this.world.phase !== 'building') return;
    this.active = { hit, pointerId: event.pointerId };
    this.ui.focusedTuning = hit.key;
    this.canvas.setPointerCapture?.(event.pointerId);
    this.setFromPoint(point);
  }
  move(event, point) {
    if (!this.ui.tuningOpen || this.world.phase !== 'building') { this.release(); return false; }
    if (this.active && event.pointerId === this.active.pointerId) this.setFromPoint(point);
    return true;
  }
  key(event) {
    if (!this.ui.tuningOpen || this.world.phase !== 'building') return false;
    const { order, parameters } = this.config;
    if (event.code === 'Escape') this.close();
    else if (event.code === 'Tab') {
      const index = order.indexOf(this.ui.focusedTuning), direction = event.shiftKey ? -1 : 1;
      this.ui.focusedTuning = index < 0 ? order[direction > 0 ? 0 : order.length - 1] : order[(index + direction + order.length) % order.length];
    } else if (['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'Home', 'End'].includes(event.code)) {
      const key = this.ui.focusedTuning || order[0], parameter = parameters[key];
      this.ui.focusedTuning = key;
      const direction = ['ArrowLeft', 'ArrowDown'].includes(event.code) ? -1 : 1;
      const current = this.world.vehicleTuning.controlValue(key, this.world.tuningValues(key));
      const next = event.code === 'Home' ? parameter.min : event.code === 'End' ? parameter.max : current + direction * parameter.step;
      this.world.setVehicleTuning(key, Number(Math.max(parameter.min, Math.min(parameter.max, next)).toFixed(parameter.digits)));
    }
    // This is a modal editor: Space, Hold and driving keys cannot leak through.
    return true;
  }
}
