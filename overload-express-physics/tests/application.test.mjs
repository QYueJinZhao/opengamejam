import test from 'node:test';
import assert from 'node:assert/strict';
import { GameApplication } from '../src/app/game_application.js';

class KeyEvent extends Event {
  constructor(type, code) { super(type, { cancelable: true }); this.code = code; }
}
function application() {
  const environment = new EventTarget(), canvas = new EventTarget();
  canvas.getBoundingClientRect = () => ({left:0,top:0});
  const pending = new Map(); let next = 0;
  environment.performance = { now: () => 0 };
  environment.requestAnimationFrame = callback => { pending.set(++next, callback); return next; };
  environment.cancelAnimationFrame = id => pending.delete(id);
  // Rendering is a port; these tests inspect the real model and native EventTarget.
  const renderer = { addPop() {}, addSparks() {}, updateFx() {}, render() {}, hitboxes:[], screenToWorld:(x,y)=>({x,y}) };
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

test('application category and digit selection expose free construction without selecting hidden tools', () => {
  const { app, environment } = application();
  app.input.start();
  app.handleButton('tab_build');
  assert.equal(app.uiState.tab, 'build');
  app.handleButton('next_track');
  assert.equal(app.world.trackIndex, 1);
  assert.equal(app.world.presetIndex, 1);
  app.handleButton('tab_build');
  environment.dispatchEvent(new KeyEvent('keydown', 'Digit5'));
  assert.equal(app.uiState.selectedPart, 'wood');
  environment.dispatchEvent(new KeyEvent('keydown', 'Digit4'));
  assert.equal(app.uiState.selectedPart, 'rubber');
  app.handleButton('group_utility');
  environment.dispatchEvent(new KeyEvent('keydown', 'Digit3'));
  assert.equal(app.uiState.selectedPart, 'rocket');
  app.stop();
});

test('tuning captures a slider pointer and updates real friction without placing cargo',()=>{
  const {app}=application();app.handleButton('tab_build');app.handleButton('toggle_tuning');
  assert.equal(app.uiState.tuningOpen,true);
  app.renderer.hitboxes=[{id:'tune_gripScale',kind:'slider',key:'gripScale',x:10,y:10,w:220,h:44,trackX:20,trackW:200}];
  app.handlePointer({clientX:120,clientY:30,button:0,pointerId:1});
  assert.equal(app.world.vehicleTuning.value('gripScale'),1.15);
  app.updateHover({clientX:220,clientY:30,pointerId:2});
  assert.equal(app.world.vehicleTuning.value('gripScale'),1.15,'A second touch must not steal the drag');
  app.updateHover({clientX:220,clientY:30,pointerId:1});
  assert.equal(app.world.vehicleTuning.value('gripScale'),2);
  assert.equal(app.world.wheelEntries[0].wheel.friction,app.world.wheelEntries[0].part.grip*2);
  app.releasePointer({pointerId:1});app.updateHover({clientX:20,clientY:30,pointerId:1});
  assert.equal(app.world.vehicleTuning.value('gripScale'),2);
  assert.equal(app.world.queueIndex,0);assert.equal(app.world.cargoBodies.length,0);
  app.stop();
});

test('tuning panel owns keyboard focus and Space until Escape closes it',()=>{
  const {app,environment}=application();
  const c=app.world.vehicleCenter();for(const dx of [-80,0,80])app.world.dropCurrentBlock(c.x+dx,c.y-120);
  app.input.start();app.handleButton('tab_build');app.handleButton('toggle_tuning');
  environment.dispatchEvent(new KeyEvent('keydown','Tab'));
  environment.dispatchEvent(new KeyEvent('keydown','ArrowRight'));
  assert.equal(app.world.vehicleTuning.value('gripScale'),1.01);
  environment.dispatchEvent(new KeyEvent('keydown','Space'));assert.equal(app.world.phase,'building');
  environment.dispatchEvent(new KeyEvent('keydown','Escape'));assert.equal(app.uiState.tuningOpen,false);
  environment.dispatchEvent(new KeyEvent('keydown','Space'));assert.equal(app.world.phase,'running');
  app.stop();
});

test('rocket direction control edits the selected rocket without rebuilding or refunding tethers',()=>{
  const {app}=application();app.handleButton('tab_build');app.handleButton('group_utility');app.handleButton('part_rocket');
  app.world.setGridPart(2,1,'rocket');app.uiState.lastEditedCell={c:2,r:1};
  const rocket=app.world.partBodies.find(b=>b.gridPos.c===2&&b.gridPos.r===1);
  app.handleButton('rotate_rocket');
  assert.equal(rocket.mountAngle,-Math.PI/2);
  assert.equal(app.world.partBodies.find(b=>b.gridPos.c===2&&b.gridPos.r===1),rocket);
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
