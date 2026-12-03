import test from 'node:test';
import assert from 'node:assert/strict';

import { generateTrackSegment, getStageDef, STAGES } from '../src/core/stages.js';

test('6 rush-hour stages + Endless have valid vehicles, lengths, and deterministic track generation', () => {
  assert.equal(STAGES.length, 7);

  const vehicleSet = new Set(STAGES.map((s) => s.vehicleId));
  assert.ok(vehicleSet.has('escooter'));
  assert.ok(vehicleSet.has('moto'));
  assert.ok(vehicleSet.has('tuktuk'));

  const endless = STAGES.find((s) => s.endless);
  assert.ok(endless, 'Endless mode must exist');
  assert.equal(endless.length, Infinity);

  for (const st of STAGES) {
    const endZ = st.endless ? 600 : st.length;
    const segA = generateTrackSegment(st, 0, endZ, 0);
    const segB = generateTrackSegment(st, 0, endZ, 0);
    assert.deepEqual(segA, segB, `Stage ${st.id} track generation must be deterministic`);

    const types = new Set(segA.events.map((e) => e.type));
    assert.ok(types.has('height_bar'), `Stage ${st.id} must include height_bar`);
    assert.ok(types.has('cow'), `Stage ${st.id} must include sacred cow`);
    assert.ok(segA.coins.length >= 10, `Stage ${st.id} must generate coin arcs`);
  }

  assert.equal(getStageDef('endless').id, 7);
});
