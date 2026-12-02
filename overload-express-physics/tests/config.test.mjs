import test from 'node:test';
import assert from 'node:assert/strict';
import * as config from '../src/config.js';

function configAPI() {
  assert.equal(typeof config.createGameConfig, 'function', 'Configuration overrides must use an isolated factory');
  return config;
}

test('default catalog and tuning are deeply read-only', () => {
  const { GAME_CONFIG, createGameConfig } = configAPI();
  assert.ok(GAME_CONFIG);
  assert.throws(() => { GAME_CONFIG.physics.engine.gravity.y = 0; }, TypeError);
  assert.throws(() => { GAME_CONFIG.tracks[0].queue.push('I'); }, TypeError);
  const next = createGameConfig();
  assert.equal(next.physics.engine.gravity.y, 1.32);
  assert.deepEqual(next.tracks[0].queue, ['L', 'T', 'I', 'O', 'Z', 'J']);
});

test('configuration overrides are isolated and preserve unrelated catalog fields', () => {
  const { GAME_CONFIG, createGameConfig } = configAPI();
  const overrides = { vehicle: { drive: { maxShare: 0.5 } }, tracks: [{ ...config.TRACKS[0], queue: ['L', 'T', 'I'] }] };
  const custom = createGameConfig(overrides);
  overrides.tracks[0].queue[0] = 'Z';
  assert.equal(custom.vehicle.drive.maxShare, 0.5);
  assert.equal(custom.vehicle.drive.distanceFalloff, 115);
  assert.deepEqual(custom.tracks[0].queue, ['L', 'T', 'I']);
  assert.equal(GAME_CONFIG.vehicle.drive.maxShare, 1.6);
  assert.equal(custom.tracks[0].profile, config.TRACKS[0].profile);
  assert.notEqual(custom.tracks, GAME_CONFIG.tracks);
});

test('configuration rejects unknown cargo, preset, and unlocked part references', () => {
  const { createGameConfig } = configAPI();
  assert.throws(() => createGameConfig({ tracks: [{ ...config.TRACKS[0], queue: ['UNKNOWN', 'T', 'I'] }] }), /queue/i);
  assert.throws(() => createGameConfig({ tracks: [{ ...config.TRACKS[0], presetIndex: 99 }] }), /presetIndex/i);
  assert.throws(() => createGameConfig({ tracks: [{ ...config.TRACKS[0], unlockedParts: ['unknown'] }] }), /unlockedParts/i);
});

test('configuration rejects malformed numeric tuning and misspelled sections', () => {
  const { createGameConfig } = configAPI();
  assert.throws(() => createGameConfig({ physics: { engine: { gravity: { y: NaN } } } }), /finite/i);
  assert.throws(() => createGameConfig({ vehicle: { drive: { distanceFalloff: 0 } } }), /distanceFalloff/i);
  assert.throws(() => createGameConfig({ physics: { engine: { constraintIterations: -1 } } }), /constraintIterations/i);
  assert.throws(() => createGameConfig({ vehicel: {} }), /vehicel/i);
});

test('configuration accepts zero tethers and zero engine power without losing other defaults', () => {
  const { createGameConfig } = configAPI();
  const custom = createGameConfig({ parts: { engine: { power: 0 } }, tracks: [{ ...config.TRACKS[0], maxTethers: 0 }] });
  assert.equal(custom.parts.engine.power, 0);
  assert.equal(custom.parts.engine.pitch, 0.92);
  assert.equal(custom.tracks[0].maxTethers, 0);
  assert.equal(custom.tracks[0].minQuota, 3);
});

test('configuration rejects wrong branch types and invalid timing or audio before startup', () => {
  const { createGameConfig } = configAPI();
  assert.throws(() => createGameConfig({ physics: { engine: 0 } }), /engine/);
  assert.throws(() => createGameConfig({ timing: { fixedStep: 0 } }), /fixedStep/);
  assert.throws(() => createGameConfig({ audio: { tone: { endVolume: 0 } } }), /endVolume/);
  assert.throws(() => createGameConfig({ controls: { commands: { KeyF: 'unknown' } } }), /commands/);
});

test('configuration rejects sparse arrays including cargo coordinates before model creation', () => {
  const { createGameConfig } = configAPI();
  assert.throws(() => createGameConfig({ tracks: Array(1) }), /sparse|dense|hole/i);
  assert.throws(() => createGameConfig({ presets: Array(1) }), /sparse|dense|hole/i);
  assert.throws(() => createGameConfig({ tracks: [{ ...config.TRACKS[0], queue: Array(3) }] }), /sparse|dense|hole/i);
  const cell = [0]; cell.length = 2;
  assert.throws(() => createGameConfig({ blocks: { I: { cells: [cell, [1, 0], [2, 0], [3, 0]] } } }), /sparse|dense|hole/i);
});

test('configuration rejects class instances without freezing caller-owned state', () => {
  const { createGameConfig } = configAPI();
  class Track {
    constructor() { Object.assign(this, config.TRACKS[0]); this.queue = [...config.TRACKS[0].queue]; }
  }
  const input = new Track();
  assert.throws(() => createGameConfig({ tracks: [input] }), /plain|object/i);
  assert.equal(Object.isFrozen(input), false);
  assert.equal(Object.isFrozen(input.queue), false);
  const shallow = Object.freeze(new Track());
  assert.throws(() => createGameConfig({ tracks: [shallow] }), /plain|object/i);
  assert.equal(Object.isFrozen(shallow.queue), false);
});
