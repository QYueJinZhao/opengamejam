export class VehicleTuning {
  constructor(config) { this.config = config; this.overrides = {}; }
  set(key, value) {
    const parameter = this.config.parameters[key];
    if (!parameter || !Number.isFinite(value) || value < parameter.min || value > parameter.max) return false;
    this.overrides[key] = value;
    return true;
  }
  value(key) { return this.overrides[key] ?? this.config.parameters[key]?.default; }
  effective(key, materialValue) { return this.overrides[key] ?? materialValue; }
  isOverridden(key) { return Object.hasOwn(this.overrides, key); }
  controlValue(key, materials = []) {
    if (this.config.parameters[key]?.material && !this.isOverridden(key) && materials.length && materials.every(value => Math.abs(value - materials[0]) < 1e-9)) return materials[0];
    return this.value(key);
  }
  reset() { this.overrides = {}; }
  snapshot() { return { ...this.overrides }; }
}
