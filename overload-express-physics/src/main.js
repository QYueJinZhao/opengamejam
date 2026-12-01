import { PhysicsWorld } from './physics_world.js';
import { Renderer } from './renderer.js';
import { VEHICLE_ORDER, BLOCK_ORDER, TRACKS } from './config.js';

const canvas = document.getElementById('stage');
const world = new PhysicsWorld(0, 'scooter');
const renderer = new Renderer(canvas);

// Spawn a starter 3-block sample stack so players see real weight & suspension immediately!
world.spawnBlock('cube', world.chassis.position.x - 24, world.chassis.position.y - 44);
world.spawnBlock('cube', world.chassis.position.x + 22, world.chassis.position.y - 44);
world.spawnBlock('beam', world.chassis.position.x, world.chassis.position.y - 82);

const uiState = {
  selectedBlock: 'cube',
  hoverWorld: null,
};

const keys = new Set();
let jumpQueued = false;

window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === 'KeyR') {
    world.load(world.trackIndex, world.vehicleId, true);
    return;
  }
  if (e.code === 'Space') {
    if (world.phase === 'building') {
      world.depart();
    } else if (world.phase === 'running') {
      jumpQueued = true;
    } else if (world.phase === 'crashed' || world.phase === 'arrived') {
      world.load(world.trackIndex, world.vehicleId, true);
    }
  }
  if (e.code === 'KeyW' || e.code === 'ArrowUp') {
    if (world.phase === 'running') jumpQueued = true;
  }
  if (world.phase === 'building' && e.code.startsWith('Digit')) {
    const idx = parseInt(e.code.slice(5), 10) - 1;
    if (idx >= 0 && idx < BLOCK_ORDER.length) uiState.selectedBlock = BLOCK_ORDER[idx];
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  uiState.hoverWorld = renderer.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
});

canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;

  // Check HUD buttons first
  for (let i = renderer.hitboxes.length - 1; i >= 0; i--) {
    const b = renderer.hitboxes[i];
    if (sx >= b.x && sx <= b.x + b.w && sy >= b.y && sy <= b.y + b.h) {
      handleButton(b.id);
      return;
    }
  }

  // Click in world while building -> drop selected real rigid-body block!
  if (world.phase === 'building') {
    const pt = renderer.screenToWorld(sx, sy);
    const maxY = world.groundY(pt.x) - 26;
    world.spawnBlock(uiState.selectedBlock, pt.x, Math.min(pt.y, maxY));
  }
});

function handleButton(id) {
  if (id === 'noop') return;
  if (id === 'depart') { world.depart(); return; }
  if (id === 'undo') { world.undoLastBlock(); return; }
  if (id === 'retry') { world.load(world.trackIndex, world.vehicleId, true); return; }
  if (id === 'clear_retry') { world.savedLayout = null; world.load(world.trackIndex, world.vehicleId, false); return; }
  if (id === 'next_track') {
    world.savedLayout = null;
    world.load((world.trackIndex + 1) % TRACKS.length, world.vehicleId, false);
    return;
  }
  if (id === 'next_vehicle') {
    const idx = VEHICLE_ORDER.indexOf(world.vehicleId);
    const nextVeh = VEHICLE_ORDER[(idx + 1) % VEHICLE_ORDER.length];
    world.load(world.trackIndex, nextVeh, false);
    return;
  }
  if (id.startsWith('pick_')) {
    uiState.selectedBlock = id.slice(5);
  }
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  const gas = keys.has('KeyD') || keys.has('ArrowRight');
  const brake = keys.has('KeyA') || keys.has('ArrowLeft');
  const drive = brake ? -1 : gas ? 1 : 0;

  world.step(1 / 60, { drive, jump: jumpQueued });
  jumpQueued = false;

  for (const ev of world.drainEvents()) {
    if (ev.type === 'crateSmash') renderer.addPop(ev.x, ev.y - 24, '撞碎! +8', '#FACC15', 22);
    if (ev.type === 'flip360') renderer.addPop(ev.x, ev.y - 40, '360° 空翻! +20', '#FACC15', 28);
    if (ev.type === 'cakeSplat') {
      renderer.addCreamSplat();
      renderer.addPop(ev.x, ev.y - 28, '蛋糕糊屏!!', '#F472B6', 28);
    }
    if (ev.type === 'bridgeBonk') renderer.addPop(ev.x, ev.y - 24, '刮限高杆!', '#FB7185', 22);
    if (ev.type === 'flyingFinish') renderer.addPop(world.track.finishX, world.groundY(world.track.finishX) - 120, '飞人绝杀冲线!!', '#FACC15', 32);
    if (ev.type === 'crash') renderer.addPop(ev.x, ev.y - 60, '翻车散架!', '#EF4444', 30);
  }

  renderer.updateFx(dt, world);
  renderer.render(world, uiState);
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
