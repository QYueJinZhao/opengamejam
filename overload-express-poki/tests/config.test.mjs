import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUNDLE_OPTIONS } from '../build.config.mjs';
import { CAMPAIGN_STATIONS, CAMPAIGN_COIN_PROFILES } from '../src/config/campaign.js';
import { ROLE_DEFINITIONS, RIDER_SPECS } from '../src/config/characters.js';
import { VEHICLES } from '../src/config/vehicles.js';
import { DAILY_MODE } from '../src/config/modes.js';
import { RIDER_SCALE, DRIVE_SPEED } from '../src/config/physics.js';
import { COIN_TYPES } from '../src/config/scoring.js';
import { World, DT, BODY_TYPES } from '../src/core/physics.js';
import * as levels from '../src/core/levels.js';
import * as chassis from '../src/core/vehicles.js';
import * as coins from '../src/core/coins.js';

const configDirectory = new URL('../src/config/', import.meta.url);
const configFiles = (await fs.readdir(configDirectory)).filter(name => name.endsWith('.js'));
const configurations = await Promise.all(configFiles.map(name => import(new URL(name, configDirectory))));

test('configuration exports are finite data and dependencies stay within config', async () => {
  const inspect = (value, name) => {
    assert.notEqual(typeof value, 'function', name + ' exports executable behavior');
    if (typeof value === 'number') assert.ok(Number.isFinite(value), name);
    if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) inspect(child, name + '.' + key);
    }
  };
  for (const [index, file] of configFiles.entries()) {
    const source = await fs.readFile(new URL(file, configDirectory), 'utf8');
    assert.doesNotMatch(source, /\b(?:window|document|localStorage|fetch|process)\b/, file);
    for (const match of source.matchAll(/(?:from\s*|import\s*\()(['"])([^'"]+)\1/g)) {
      const resolved = new URL(match[2], new URL(file, configDirectory));
      assert.equal(path.dirname(fileURLToPath(resolved)), fileURLToPath(configDirectory).replace(/[\\/]$/, ''), file);
    }
    inspect(configurations[index], file);
  }
});

test('existing entry points use the configured catalogs and balance values', () => {
  assert.equal(chassis.VEHICLES, VEHICLES);
  assert.equal(coins.COIN_TYPES, COIN_TYPES);
  assert.equal(levels.LEVELS.length, CAMPAIGN_STATIONS.length);
  assert.equal(CAMPAIGN_COIN_PROFILES.length, CAMPAIGN_STATIONS.length);
  assert.equal(new Set(VEHICLES.map(vehicle => vehicle.id)).size, VEHICLES.length);
  assert.equal(new Set(ROLE_DEFINITIONS.map(role => role.id)).size, ROLE_DEFINITIONS.length);
  for (const [index, station] of CAMPAIGN_STATIONS.entries()) {
    assert.equal(station.index, index + 1);
    assert.deepEqual(levels.LEVELS[index].targets, station.targets);
    assert.equal(levels.LEVELS[index].maxPop, station.maxPop);
    assert.ok(VEHICLES.some(vehicle => vehicle.id === levels.LEVELS[index].vehicleId));
  }
  for (const spec of RIDER_SPECS) {
    const body = BODY_TYPES.find(item => item.id === spec.id);
    assert.equal(body.bone, spec.bone * RIDER_SCALE);
    assert.equal(body.mass, spec.mass);
  }
  assert.ok(DRIVE_SPEED.brake < DRIVE_SPEED.coast && DRIVE_SPEED.coast < DRIVE_SPEED.boost);
});

test('simulation and generated daily levels keep configuration templates intact', () => {
  const before = JSON.stringify(configurations);
  const first = levels.buildDailyLevel('20261201');
  first.targets[0]++;
  first.terminalBrake.decel++;
  const second = levels.buildDailyLevel('20261201');
  assert.deepEqual(second.targets, DAILY_MODE.targets);
  assert.deepEqual(second.terminalBrake, DAILY_MODE.terminalBrake);

  const world = new World('s3', 123);
  assert.equal(world.launchAt(0, world.vehicle.roofY - 12), 1);
  for (let tick = 0; tick < 40; tick++) world.step(DT);
  assert.ok(world.depart());
  for (let tick = 0; tick < 120; tick++) {
    world.setDriveInput(tick < 60 ? 1 : -1);
    world.step(DT);
  }
  assert.equal(JSON.stringify(configurations), before);
});

test('release minification preserves saved fields and browser API properties', () => {
  for (const key of [
    'scoreVersion', 'bestByLevel', 'bestRewardByLevel', 'rankByLevel', 'unlockedIdx',
    'equippedRiderSkins', 'currentTime', 'duration', 'frequency', 'gain', 'buffer',
    'getContext', 'drawImage', 'id', 'type',
  ]) {
    const mangled = BUNDLE_OPTIONS.mangleProps.test(key) && !BUNDLE_OPTIONS.reserveProps?.test(key);
    assert.equal(mangled, false, key);
  }
});
