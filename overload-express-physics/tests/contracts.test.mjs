import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { PhysicsWorld } from '../src/physics_world.js';
import { createGameConfig, GAME_CONFIG, TRACKS } from '../src/config.js';

function loadThree(world) {
  const c = world.vehicleCenter();
  for (const dx of [-80, 0, 80]) assert.ok(world.dropCurrentBlock(c.x + dx, c.y - 120));
}

test('injected engine power changes driving without changing another world', () => {
  const config = createGameConfig({ parts: { engine: { power: 0 } } });
  const powerless = new PhysicsWorld(0, 0, { config });
  const normal = new PhysicsWorld(0, 0);
  const x0 = powerless.vehicleCenter().x, x1 = normal.vehicleCenter().x;
  powerless.depart(); normal.depart();
  for (let i = 0; i < 120; i++) { powerless.step(1 / 60, { drive: 1 }); normal.step(1 / 60, { drive: 1 }); }
  assert.ok(Math.abs(powerless.vehicleCenter().x - x0) < 30, 'A zero-power engine cannot drive the wheels');
  assert.ok(normal.vehicleCenter().x - x1 > 180);
  assert.equal(GAME_CONFIG.parts.engine.power, 1.8);
});

test('injected geometry, ground material and zero tether budget reach the actual physics entities', () => {
  const config = createGameConfig({
    tires: { rubber: { wheelR: 30 } },
    terrain: { slab: { restitution: 0.25 } },
    tracks: [{ ...TRACKS[0], maxTethers: 0 }],
  });
  const w = new PhysicsWorld(0, 0, { config });
  assert.ok(w.wheelEntries[0].wheel.bounds.max.x - w.wheelEntries[0].wheel.bounds.min.x > 58);
  assert.equal(w.terrainBodies[0].restitution, 0.25);
  loadThree(w);
  assert.equal(w.tieTopUntiedCargo(), null);
  assert.equal(w.tethersLeft(), 0);
});

test('loading a new world detaches old engine event handlers', () => {
  const w = new PhysicsWorld(0, 0);
  const engine = w.engine, crate = w.crateBodies[0], part = w.partBodies[0];
  w.load(0, false);
  w.drainEvents();
  Matter.Events.trigger(engine, 'collisionStart', { pairs: [{ bodyA: crate, bodyB: part }] });
  assert.equal(w.cratesSmashed, 0);
  assert.deepEqual(w.drainEvents(), []);
});

test('documented quota tiers and height score survive the model refactor', () => {
  const w = new PhysicsWorld(0, 0);
  loadThree(w);
  assert.equal(w.computeScore(), 90);
  assert.ok(w.depart());
  assert.deepEqual([w.computeStars(2), w.computeStars(3), w.computeStars(4)], [0, 2, 3]);
  const extra = new PhysicsWorld(0, 0);
  loadThree(extra);
  extra.spawnBlock('O', 1000, 100);
  extra.depart();
  assert.equal(extra.computeStars(3), 1);
});

test('crate collision is counted once and contributes the documented eight points', () => {
  const w = new PhysicsWorld(0, 0);
  loadThree(w);
  const collision = { pairs: [{ bodyA: w.crateBodies[0], bodyB: w.partBodies[0] }] };
  Matter.Events.trigger(w.engine, 'collisionStart', collision);
  Matter.Events.trigger(w.engine, 'collisionStart', collision);
  assert.equal(w.cratesSmashed, 1);
  assert.equal(w.computeScore(), 98);
});

test('Hold can return its last block after queue exhaustion without duplicating inventory', () => {
  const w = new PhysicsWorld(0, 0);
  assert.ok(w.holdCurrentBlock());
  for (let i = 0; i < 5; i++) assert.ok(w.dropCurrentBlock(1000 + i * 100, 100));
  assert.equal(w.currentBlockId(), null);
  assert.equal(w.holdBlock, 'L');
  assert.ok(w.holdCurrentBlock());
  assert.equal(w.currentBlockId(), 'L');
  assert.ok(w.dropCurrentBlock(1600, 100));
  assert.equal(w.cargoBodies.length, 6);
  assert.equal(w.currentBlockId(), null);
  assert.equal(w.holdCurrentBlock(), false);
});

test('all four documented tracks keep their presets and characteristic physical mechanisms', () => {
  for (let i = 0; i < 4; i++) {
    const w = new PhysicsWorld(i, TRACKS[i].presetIndex);
    assert.equal(w.track.id, 't' + (i + 1));
    assert.equal(w.currentBlockId(), ['L', 'L', 'T', 'I'][i]);
    assert.equal(w.maxTethers, 2);
    if (i === 1) assert.equal(w.seesawBodies.length, 1);
    if (i === 2) { assert.equal(w.ropeBridgePlanks.length, 9); assert.ok(w.terrainBodies.some(b => b.friction === 0.05)); }
    if (i === 3) assert.equal(w.rocketFuelRatio(), 1);
  }
});

test('ordinary arrival freezes the documented delivery and scoring result', () => {
  const w = new PhysicsWorld(0, 0);
  loadThree(w); w.depart();
  const shift = w.track.finishX - w.vehicleCenter().x + 1;
  for (const body of [...w.partBodies, ...w.wheelEntries.map(e => e.wheel), ...w.cargoBodies]) Matter.Body.translate(body, { x: shift, y: 0 });
  w.step(1 / 60);
  assert.equal(w.phase, 'arrived');
  assert.equal(w.deliveredCount, 3);
  assert.equal(w.score, 90);
  assert.equal(w.stars, 2);
  for (let i = 0; i < 90; i++) w.step(1 / 60);
  assert.equal(w.score, 90);
});

test('wreck cargo may finish within the documented grace window', () => {
  const w = new PhysicsWorld(0, 0);
  for (let i = 0; i < 3; i++) w.spawnBlock('O', w.track.finishX + 50 + i * 100, 100);
  w.depart(); w.triggerCrash(); w.step(1 / 60);
  assert.equal(w.phase, 'arrived');
  assert.equal(w.flyingFinish, true);
  assert.equal(w.deliveredCount, 3);
  assert.equal(w.score, 85);
  assert.equal(w.stars, 2);
});

test('wreck cargo arriving after the grace window does not resurrect the run', () => {
  const w = new PhysicsWorld(0, 0);
  const cargo = w.spawnBlock('O', 1000, 100);
  w.depart(); w.triggerCrash();
  for (let i = 0; i < 171; i++) w.step(1 / 60);
  Matter.Body.setPosition(cargo, { x: w.track.finishX + 20, y: 100 });
  w.step(1 / 60);
  assert.equal(w.phase, 'crashed');
  assert.equal(w.flyingFinish, false);
});
