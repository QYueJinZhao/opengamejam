import { PhysicsWorld } from './physics_world.js';
import { Renderer } from './renderer.js';
import { SoundFX } from './audio.js';
import { PRESETS, TRACKS } from './config.js';

const canvas = document.getElementById('stage');
const world = new PhysicsWorld(0, 0);
const renderer = new Renderer(canvas);
const sfx = new SoundFX();

const uiState = {
  tab: 'cargo',        // Default directly to clean Cargo view (no grid clutter on first screen!)
  selectedPart: 'frame',
  selectedBlock: 'cube',
  blockAngle: 0,
  hoverWorld: null,
};

const keys = new Set();
let jumpQueued = false;

window.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  sfx.unlock();
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === 'KeyR') { world.load(world.trackIndex, true); return; }
  if (e.code === 'KeyQ') uiState.blockAngle -= Math.PI / 6;
  if (e.code === 'KeyE') uiState.blockAngle += Math.PI / 6;
  if (e.code === 'Space') {
    if (world.phase === 'building') world.depart();
    else if (world.phase === 'running') jumpQueued = true;
    else world.load(world.trackIndex, true);
  }
  if ((e.code === 'KeyW' || e.code === 'ArrowUp') && world.phase === 'running') jumpQueued = true;
  if (world.phase === 'building' && e.code.startsWith('Digit')) {
    const idx = parseInt(e.code.slice(5), 10) - 1;
    const inBuild = uiState.tab === 'build' && world.track.allowBuild;
    const choices = inBuild ? world.track.unlockedParts : world.track.unlockedBlocks;
    if (idx >= 0 && idx < choices.length) {
      if (inBuild) uiState.selectedPart = choices[idx];
      else uiState.selectedBlock = choices[idx];
    }
  }
});

window.addEventListener('keyup', (e) => keys.delete(e.code));

canvas.addEventListener('wheel', (e) => {
  if (world.phase === 'building' && uiState.tab === 'cargo') {
    uiState.blockAngle += (e.deltaY > 0 ? 1 : -1) * (Math.PI / 12);
  }
});

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  uiState.hoverWorld = renderer.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
});

canvas.addEventListener('pointerdown', (e) => {
  sfx.unlock();
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;

  for (let i = renderer.hitboxes.length - 1; i >= 0; i--) {
    const b = renderer.hitboxes[i];
    if (sx >= b.x && sx <= b.x + b.w && sy >= b.y && sy <= b.y + b.h) {
      handleButton(b.id);
      return;
    }
  }

  if (world.phase !== 'building') return;
  const pt = renderer.screenToWorld(sx, sy);

  if (uiState.tab === 'build' && world.track.allowBuild) {
    if (!world.track.unlockedParts.includes(uiState.selectedPart)) return;
    const cell = world.worldToCell(pt.x, pt.y);
    if (!cell) return;
    if (e.button === 2) {
      if (world.setGridPart(cell.c, cell.r, null)) sfx.place();
    } else {
      if (world.setGridPart(cell.c, cell.r, uiState.selectedPart)) sfx.place();
    }
  } else {
    if (!world.track.unlockedBlocks.includes(uiState.selectedBlock)) return;
    const maxY = world.groundY(pt.x) - 26;
    if (world.spawnBlock(uiState.selectedBlock, pt.x, Math.min(pt.y, maxY), uiState.blockAngle)) sfx.place();
  }
});

function handleButton(id) {
  if (id === 'noop') return;
  if (id === 'tab_build') { if (world.track.allowBuild) uiState.tab = 'build'; return; }
  if (id === 'tab_cargo') { uiState.tab = 'cargo'; return; }
  if (id === 'depart') { world.depart(); sfx.chime(); return; }
  if (id === 'retry') { world.load(world.trackIndex, true); return; }
  if (id === 'next_track') {
    const nextIdx = (world.trackIndex + 1) % TRACKS.length;
    world.savedCargo = [];
    world.loadPreset(TRACKS[nextIdx].presetIndex || 0, false);
    world.load(nextIdx, false);
    uiState.tab = 'cargo';
    uiState.selectedPart = world.track.unlockedParts[0];
    uiState.selectedBlock = world.track.unlockedBlocks[0];
    return;
  }
  if (id === 'next_preset') {
    world.savedCargo = [];
    world.loadPreset((world.presetIndex + 1) % PRESETS.length, true);
    sfx.place();
    return;
  }
  if (id.startsWith('part_')) { uiState.selectedPart = id.slice(5); return; }
  if (id.startsWith('pick_')) { uiState.selectedBlock = id.slice(5); return; }
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  const gas = keys.has('KeyD') || keys.has('ArrowRight');
  const brake = keys.has('KeyA') || keys.has('ArrowLeft');
  const rocket = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const drive = brake ? -1 : gas ? 1 : 0;

  world.step(1 / 60, { drive, jump: jumpQueued, rocket });
  jumpQueued = false;

  const eng = world.engineStats();
  const avgRpm = world.wheelEntries.length
    ? world.wheelEntries.reduce((s, w) => s + Math.abs(w.wheel.angularVelocity), 0) / world.wheelEntries.length
    : 0;
  sfx.updateContinuous(world.phase === 'running', avgRpm, eng.pitch, eng.count > 0, world.rocketFiring);

  for (const ev of world.drainEvents()) {
    if (ev.type === 'crateSmash') { sfx.crateSmash(); renderer.addPop(ev.x, ev.y - 24, '撞碎! +8', '#FACC15', 22); }
    if (ev.type === 'flip360') { sfx.chime(); renderer.addPop(ev.x, ev.y - 40, '360° 空翻! +20', '#FACC15', 28); }
    if (ev.type === 'cakeSplat') {
      sfx.impact(8, 'cake');
      renderer.addCreamSplat();
      renderer.addPop(ev.x, ev.y - 28, '蛋糕糊屏!!', '#F472B6', 28);
    }
    if (ev.type === 'bridgeBonk') { sfx.impact(6, 'frame'); renderer.addPop(ev.x, ev.y - 24, '刮限高杆!', '#FB7185', 22); }
    if (ev.type === 'weldSnap') {
      sfx.weldSnap();
      renderer.addSparks(ev.x, ev.y, '#FACC15', 14);
      renderer.addPop(ev.x, ev.y - 20, '焊点崩断!', '#EF4444', 22);
    }
    if (ev.type === 'noEngine') renderer.addPop(ev.x, ev.y, '没装引擎动不了!', '#EF4444', 22);
    if (ev.type === 'flyingFinish') { sfx.chime(); renderer.addPop(world.track.finishX, world.groundY(world.track.finishX) - 120, '飞人绝杀冲线!!', '#FACC15', 32); }
    if (ev.type === 'impact') sfx.impact(ev.strength, ev.kind);
    if (ev.type === 'arrived') sfx.chime();
  }

  renderer.updateFx(dt, world);
  renderer.render(world, uiState);
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
