const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const plain = value => value !== null && typeof value === 'object' &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
function requireValue(ok, path, reason) {
  if (!ok) throw new TypeError('Invalid configuration at ' + path + ': ' + reason);
}
function denseArray(value, path) {
  for (let index = 0; index < value.length; index++) {
    requireValue(own(value, index), path + '[' + index + ']', 'expected a dense array without sparse holes');
  }
}
export function cloneConfig(value, path = 'config') {
  if (Array.isArray(value)) {
    denseArray(value, path);
    return value.map((item, index) => cloneConfig(item, path + '[' + index + ']'));
  }
  if (!value || typeof value !== 'object') return value;
  requireValue(plain(value), path, 'expected plain configuration data');
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneConfig(item, path + '.' + key)]));
}
export function mergeConfig(defaults, override, path = 'config') {
  requireValue(plain(override), path, 'expected an object');
  if (path === 'config.controls.commands') {
    return { ...cloneConfig(defaults), ...cloneConfig(override) };
  }
  const result = cloneConfig(defaults);
  for (const [key, value] of Object.entries(override)) {
    requireValue(own(defaults, key) && key !== '__proto__' && key !== 'constructor' && key !== 'prototype', path + '.' + key, 'unknown field');
    const field = path + '.' + key;
    if (plain(defaults[key])) {
      requireValue(plain(value), field, 'expected an object');
      result[key] = mergeConfig(defaults[key], value, field);
    } else {
      requireValue(Array.isArray(defaults[key]) ? Array.isArray(value) : typeof value === typeof defaults[key], field, 'type does not match the default configuration');
      result[key] = cloneConfig(value);
    }
  }
  return result;
}
export function freezeConfig(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freezeConfig);
    Object.freeze(value);
  }
  return value;
}
function finiteTree(value, path) {
  if (typeof value === 'number') requireValue(Number.isFinite(value), path, 'expected a finite number');
  else if (value && typeof value === 'object') {
    if (Array.isArray(value)) denseArray(value, path);
    else requireValue(plain(value), path, 'expected plain configuration data');
    for (const [key, item] of Object.entries(value)) finiteTree(item, path + '.' + key);
  }
}
export function validateGameConfig(config) {
  finiteTree(config, 'config');
  const positive = (value, path) => requireValue(typeof value === 'number' && value > 0, path, 'expected a positive number');
  const integer = (value, path, min = 1) => requireValue(Number.isInteger(value) && value >= min, path, 'expected an integer >= ' + min);
  const nonnegative = (value, path) => requireValue(typeof value === 'number' && value >= 0, path, 'expected a non-negative number');
  const array = (value, path) => requireValue(Array.isArray(value), path, 'expected an array');
  positive(config.grid.cell, 'grid.cell'); integer(config.grid.cols, 'grid.cols'); integer(config.grid.rows, 'grid.rows');
  positive(config.tetroCell, 'tetroCell'); positive(config.physics.maxStep, 'physics.maxStep'); positive(config.physics.baseFps, 'physics.baseFps');
  for (const name of ['positionIterations', 'velocityIterations', 'constraintIterations']) integer(config.physics.engine[name], 'physics.engine.' + name);
  positive(config.vehicle.drive.distanceFalloff, 'vehicle.drive.distanceFalloff');
  positive(config.rules.heightScore.step, 'rules.heightScore.step'); positive(config.rules.flingMeterScale, 'rules.flingMeterScale');
  positive(config.terrain.sampleStep, 'terrain.sampleStep');
  positive(config.cargo.snap.radius, 'cargo.snap.radius'); integer(config.cargo.snap.directions, 'cargo.snap.directions');
  array(config.cargo.snap.nudgeRadii, 'cargo.snap.nudgeRadii');
  requireValue(config.cargo.snap.nudgeRadii.length > 0 && config.cargo.snap.nudgeRadii.every(value => value > 0), 'cargo.snap.nudgeRadii', 'expected positive search radii');
  const valueAt = path => path.split('.').reduce((value, key) => value[key], config);
  for (const path of [
    'timing.fixedStep', 'timing.maxRenderDelta', 'physics.millisecondsPerSecond',
    'vehicle.wheel.minRestLength', 'vehicle.wheel.freeRestLength',
    'vehicle.suspension.chargeRate', 'vehicle.suspension.decayRate', 'vehicle.suspension.reboundScale', 'vehicle.suspension.stressRatio',
    'cargo.tether.maxDistance', 'cargo.tether.minLength', 'cargo.tether.restScale', 'cargo.tether.breakOverRatio',
    'rules.flipAngle', 'rules.overturn.settledSeconds',
    'view.canvas.maxDpr', 'view.canvas.fallbackWidth', 'view.canvas.fallbackHeight',
    'view.camera.initialZoom', 'view.camera.buildZoom', 'view.camera.minZoom', 'view.camera.maxZoom',
    'view.scene.charge.width', 'view.scene.charge.height',
    'audio.engine.frequencySmooth', 'audio.engine.filterSmooth', 'audio.engine.volumeSmooth',
    'audio.rocket.volumeSmooth', 'audio.rocket.noiseSeconds',
    'audio.tone.duration', 'audio.tone.minFrequency', 'audio.tone.endVolume',
    'audio.impact.duration', 'audio.blockImpact.duration', 'audio.blockImpact.clickDuration',
  ]) positive(valueAt(path), path);
  for (const path of ['cargo.tether.k', 'audio.blockImpact.volume', 'audio.blockImpact.clickVolume', 'audio.engine.baseVolume', 'audio.rocket.volume']) nonnegative(valueAt(path), path);
  requireValue(config.vehicle.suspension.compression >= 0 && config.vehicle.suspension.compression < 1, 'vehicle.suspension.compression', 'expected 0..1 exclusive');
  requireValue(config.view.camera.minZoom <= config.view.camera.maxZoom, 'view.camera', 'minZoom must not exceed maxZoom');
  const waves = ['sine', 'triangle', 'square', 'sawtooth'];
  requireValue(waves.includes(config.audio.engine.wave) && waves.includes(config.audio.tone.wave), 'audio.wave', 'unsupported oscillator');
  requireValue(waves.includes(config.audio.impact.wave) && waves.includes(config.audio.blockImpact.wave) && waves.includes(config.audio.blockImpact.clickWave), 'audio.impact.wave', 'unsupported oscillator');
  const filters = ['lowpass', 'highpass', 'bandpass', 'lowshelf', 'highshelf', 'peaking', 'notch', 'allpass'];
  requireValue(filters.includes(config.audio.engine.filterType) && filters.includes(config.audio.rocket.filterType), 'audio.filterType', 'unsupported filter');
  for (const [name, effect] of Object.entries(config.audio.effects)) {
    positive(effect.duration, 'audio.effects.' + name + '.duration');
    nonnegative(effect.volume, 'audio.effects.' + name + '.volume');
    requireValue(waves.includes(effect.wave), 'audio.effects.' + name + '.wave', 'unsupported oscillator');
  }
  for (const name of ['drive', 'brake', 'charge', 'rocket', 'preventDefault']) {
    requireValue(Array.isArray(config.controls[name]) && config.controls[name].every(code => typeof code === 'string' && code.length > 0), 'controls.' + name, 'expected key codes');
  }
  const commands = ['rotateOrRetry', 'rotateCounter', 'rotateClockwise', 'hold', 'departOrRetry'];
  for (const [code, command] of Object.entries(config.controls.commands)) {
    requireValue(code.length > 0 && (command === null || commands.includes(command)), 'controls.commands.' + code, 'unsupported command');
  }
  for (const [id, part] of Object.entries(config.parts)) {
    const path = 'parts.' + id;
    if (part.materialId) requireValue(own(config.materials, part.materialId), path + '.materialId', 'unknown material');
    if (part.tireId) requireValue(own(config.tires, part.tireId), path + '.tireId', 'unknown tire');
    const resolved = { ...config.materials[part.materialId], ...config.tires[part.tireId], ...part };
    requireValue(part.id === id, path + '.id', 'must match catalog key');
    requireValue(['frame', 'hinge', 'wheel', 'engine', 'rocket', 'balloon'].includes(part.kind), path + '.kind', 'unsupported part kind');
    positive(resolved.density, path + '.density'); positive(resolved.weldStrength ?? resolved.strength, path + '.weldStrength');
    if (part.kind === 'engine') { nonnegative(part.power, path + '.power'); positive(part.pitch, path + '.pitch'); }
    if (part.kind === 'rocket') { nonnegative(part.fuel, path + '.fuel'); nonnegative(part.thrust, path + '.thrust'); }
    if (part.kind === 'wheel') {
      positive(resolved.wheelR, path + '.wheelR');
      nonnegative(resolved.grip, path + '.grip'); positive(resolved.maxOmega, path + '.maxOmega');
      requireValue(resolved.stiffness >= 0 && resolved.stiffness <= 1, path + '.stiffness', 'expected 0..1');
      requireValue(resolved.damping >= 0 && resolved.damping <= 1, path + '.damping', 'expected 0..1');
    }
    if (part.kind === 'balloon') { positive(part.radius, path + '.radius'); nonnegative(part.lift, path + '.lift'); }
  }
  for (const [id, material] of Object.entries(config.materials)) {
    positive(material.density, 'materials.' + id + '.density'); positive(material.strength, 'materials.' + id + '.strength');
    nonnegative(material.friction, 'materials.' + id + '.friction');
    requireValue(material.restitution >= 0 && material.restitution <= 1, 'materials.' + id + '.restitution', 'expected 0..1');
  }
  for (const key of config.tuning.order) {
    const parameter = config.tuning.parameters[key];
    requireValue(parameter && parameter.min <= parameter.default && parameter.default <= parameter.max, 'tuning.' + key, 'invalid range or default');
    positive(parameter.step, 'tuning.' + key + '.step');
  }
  for (const group of config.partGroups) requireValue(group.parts.every(id => own(config.parts, id)), 'partGroups', 'unknown part');
  for (const [id, block] of Object.entries(config.blocks)) {
    const path = 'blocks.' + id;
    requireValue(block.id === id, path + '.id', 'must match catalog key');
    requireValue(Array.isArray(block.cells) && block.cells.length === 4, path + '.cells', 'expected four cells');
    requireValue(block.cells.every(cell => Array.isArray(cell) && cell.length === 2 && cell.every(Number.isFinite)), path + '.cells', 'expected finite coordinate pairs');
    requireValue(new Set(block.cells.map(cell => cell.join(','))).size === 4, path + '.cells', 'cells must be distinct');
    positive(block.density, path + '.density'); nonnegative(block.score, path + '.score');
  }
  array(config.presets, 'presets'); requireValue(config.presets.length > 0, 'presets', 'must not be empty');
  config.presets.forEach((preset, index) => {
    array(preset.cells, 'presets.' + index + '.cells');
    const occupied = new Set();
    for (const cell of preset.cells) {
      const path = 'presets.' + index + '.cells';
      integer(cell.c, path + '.c', 0); integer(cell.r, path + '.r', 0);
      requireValue(cell.c < config.grid.cols && cell.r < config.grid.rows, path, 'outside grid');
      requireValue(own(config.parts, cell.partId), path + '.partId', 'unknown part');
      const key = cell.c + ',' + cell.r;
      requireValue(!occupied.has(key), path, 'duplicate grid cell'); occupied.add(key);
    }
  });
  array(config.tracks, 'tracks'); requireValue(config.tracks.length > 0, 'tracks', 'must not be empty');
  const ids = new Set();
  config.tracks.forEach((track, index) => {
    const path = 'tracks.' + index;
    requireValue(typeof track.id === 'string' && !ids.has(track.id), path + '.id', 'expected a unique id'); ids.add(track.id);
    positive(track.finishX, path + '.finishX');
    requireValue(typeof track.allowBuild === 'boolean', path + '.allowBuild', 'expected a boolean');
    requireValue(typeof track.profile === 'function', path + '.profile', 'expected a height function');
    requireValue([0, config.grid.originX, track.finishX].every(x => Number.isFinite(track.profile(x))), path + '.profile', 'must return finite heights');
    integer(track.presetIndex, path + '.presetIndex', 0);
    requireValue(track.presetIndex < config.presets.length, path + '.presetIndex', 'unknown preset');
    integer(track.minQuota, path + '.minQuota');
    array(track.queue, path + '.queue');
    requireValue(track.queue.length >= track.minQuota && track.queue.every(id => own(config.blocks, id)), path + '.queue', 'unknown cargo or insufficient quota');
    integer(track.maxTethers, path + '.maxTethers', 0);
    requireValue(Array.isArray(track.unlockedParts) && track.unlockedParts.length > 0 && track.unlockedParts.every(id => own(config.parts, id)), path + '.unlockedParts', 'unknown or empty part catalog');
    requireValue(Array.isArray(track.sky) && track.sky.length === 2 && track.sky.every(c => typeof c === 'string'), path + '.sky', 'expected two colors');
  });
  return config;
}
