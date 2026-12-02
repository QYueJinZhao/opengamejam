import test from 'node:test';
import assert from 'node:assert/strict';
import { GameApplication } from '../src/app/game_application.js';

class KeyEvent extends Event {
  constructor(type, code) { super(type, { cancelable: true }); this.code = code; }
}
function application() {
  const environment = new EventTarget(), canvas = new EventTarget();
  const pending = new Map(); let next = 0;
  environment.performance = { now: () => 0 };
  environment.requestAnimationFrame = callback => { pending.set(++next, callback); return next; };
  environment.cancelAnimationFrame = id => pending.delete(id);
  // Rendering is a port; these tests inspect the real model and native EventTarget.
  const renderer = { addPop() {}, addSparks() {}, updateFx() {}, render() {} };
  const app = new GameApplication({ canvas, environment, renderer });
  return { app, environment, pending };
}

test('application quantity gate and configured keyboard command reach the real model', () => {
  const { app, environment } = application();
  app.input.start();
  environment.dispatchEvent(new KeyEvent('keydown', 'Space'));
  assert.equal(app.world.phase, 'building');
  const center = app.world.vehicleCenter();
  for (const dx of [-80, 0, 80]) assert.ok(app.world.dropCurrentBlock(center.x + dx, center.y - 120));
  environment.dispatchEvent(new KeyEvent('keydown', 'Space'));
  assert.equal(app.world.phase, 'running');
  environment.dispatchEvent(new KeyEvent('keydown', 'KeyR'));
  assert.equal(app.world.phase, 'building');
  assert.equal(app.world.cargoBodies.length, 3);
  app.stop();
});

test('application start and stop own frame scheduling and input lifetime', () => {
  const { app, environment, pending } = application();
  app.start(); app.start();
  assert.equal(pending.size, 1);
  environment.dispatchEvent(new KeyEvent('keydown', 'KeyD'));
  const [id, callback] = pending.entries().next().value;
  pending.delete(id); callback(16);
  assert.equal(app.world.time, 1 / 60);
  app.stop();
  assert.equal(pending.size, 0);
  const time = app.world.time;
  app.loop(32);
  assert.equal(app.world.time, time);
  assert.equal(app.input.readControls().drive, 0);
  environment.dispatchEvent(new KeyEvent('keydown', 'KeyC'));
  assert.equal(app.world.holdBlock, null);
});

test('application track progression respects each documented tool catalog', () => {
  const { app, environment } = application();
  app.input.start();
  app.handleButton('tab_build');
  assert.equal(app.uiState.tab, 'cargo');
  app.handleButton('next_track');
  assert.equal(app.world.trackIndex, 1);
  assert.equal(app.world.presetIndex, 1);
  app.handleButton('tab_build');
  environment.dispatchEvent(new KeyEvent('keydown', 'Digit5'));
  assert.equal(app.uiState.selectedPart, 'frame');
  environment.dispatchEvent(new KeyEvent('keydown', 'Digit4'));
  assert.equal(app.uiState.selectedPart, 'engine');
  app.stop();
});

test('stopping during a rendered frame cannot schedule another frame', () => {
  const { app, pending } = application();
  app.renderer.render = () => app.stop();
  app.start();
  const [id, callback] = pending.entries().next().value;
  pending.delete(id); callback(16);
  assert.equal(pending.size, 0);
  assert.equal(app.running, false);
});

test('a stop during the model step cannot reactivate sound later in that frame', () => {
  const { app, pending } = application(), signals = [];
  const update = app.sound.updateContinuous.bind(app.sound);
  app.sound.updateContinuous = (...args) => { signals.push(args[0]); update(...args); };
  const step = app.world.step.bind(app.world);
  app.world.step = (...args) => { step(...args); app.stop(); };
  app.world.depart(); app.start();
  const [id, callback] = pending.entries().next().value;
  pending.delete(id); callback(16);
  assert.equal(app.running, false);
  assert.equal(pending.size, 0);
  assert.deepEqual(signals, [false], 'Stopping must be the final continuous-sound signal');
});

test('restart inside a rendered frame creates only one new frame chain', () => {
  const { app, pending } = application();
  let restarted = false;
  app.renderer.render = () => {
    if (!restarted) { restarted = true; app.stop(); app.start(); }
  };
  app.start();
  const [id, callback] = pending.entries().next().value;
  pending.delete(id); callback(16);
  assert.equal(pending.size, 1);
  app.stop();
  assert.equal(pending.size, 0);
});
