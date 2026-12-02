import { GAME_CONFIG, createGameConfig } from '../config.js';
import { PhysicsWorld } from '../physics_world.js';
import { Renderer } from '../renderer.js';
import { SoundFX } from '../audio.js';
import { InputController } from './input_controller.js';
import { FeedbackPresenter } from './feedback_presenter.js';
import { TuningController } from './tuning_controller.js';

export class GameApplication {
  constructor({ canvas, config = GAME_CONFIG, environment = globalThis, world = null, renderer = null, sound = null }) {
    this.canvas = canvas; this.environment = environment;
    this.config = config === GAME_CONFIG ? config : createGameConfig(config);
    this.world = world || new PhysicsWorld(0, 0, { config: this.config });
    this.renderer = renderer || new Renderer(canvas, { config: this.config });
    this.sound = sound || new SoundFX({ config: this.config, environment });
    this.feedback = new FeedbackPresenter(this.renderer, this.sound, this.config);
    this.uiState = { tab: 'cargo', selectedPart: 'wood', partGroup: 'body', blockAngle: 0, hoverWorld: null,
      tuningOpen: false, focusedTuning: null, rocketOrientation: 0, lastEditedCell: null };
    this.tuningEditor = new TuningController(this.world, this.uiState, canvas, this.config.tuning);
    this.lastSnap = null; this.lastSnapAt = -Infinity;
    this.input = new InputController({
      target: environment, canvas, config: this.config.controls,
      onGesture: () => this.sound.unlock(), onCommand: command => this.handleCommand(command),
      onMove: event => this.updateHover(event), onPointer: event => this.handlePointer(event),
      onRelease: event => this.releasePointer(event), onKey: event => this.tuningEditor.key(event),
    });
    this.running = false; this.frame = null; this.last = 0; this.generation = 0;
    this.tick = null;
  }
  start() {
    if (this.running) return;
    this.running = true;
    const generation = ++this.generation;
    this.tick = now => this.loop(now, generation);
    this.input.start(); this.last = this.environment.performance.now();
    this.frame = this.environment.requestAnimationFrame(this.tick);
  }
  stop() {
    this.running = false; this.generation++;
    if (this.frame !== null) this.environment.cancelAnimationFrame(this.frame);
    this.frame = null; this.input.dispose();
    this.releasePointer();
    this.sound.updateContinuous(false, 0, 1, false, false);
  }
  tryDepart() {
    const world = this.world, quota = world.rules.departureQuota();
    if (world.cargoBodies.length < quota) {
      const center = world.vehicleCenter();
      this.feedback.pop('quota', center.x, center.y, '至少先装满 ' + quota + ' 块!');
      return false;
    }
    const departed = world.depart();
    if (departed) this.tuningEditor.close();
    this.sound.chime();
    return departed;
  }
  rotate(direction = 1, audible = true) {
    if (this.uiState.tab === 'build' && this.uiState.selectedPart === 'rocket') { this.rotateRocket(direction); return; }
    this.uiState.blockAngle += direction * this.config.controls.rotationStep;
    if (audible) this.sound.place();
  }
  rotateRocket(direction = 1) {
    const directions = this.config.vehicle.rocketDirections, ui = this.uiState;
    const index = directions.findIndex(item => item.angle === ui.rocketOrientation);
    ui.rocketOrientation = directions[(index + direction + directions.length) % directions.length].angle;
    if (ui.lastEditedCell) this.world.setRocketDirection(ui.lastEditedCell.c, ui.lastEditedCell.r, ui.rocketOrientation);
    this.sound.place();
  }
  availableParts() { return this.config.partGroups.find(group => group.id === this.uiState.partGroup).parts.filter(id => this.world.track.unlockedParts.includes(id)); }
  releasePointer(event) { this.tuningEditor.release(event); }
  handleCommand(command) {
    const world = this.world, ui = this.uiState;
    switch (command.id) {
      case 'rotateOrRetry':
        if (world.phase === 'building' && ui.tab === 'cargo') this.rotate();
        else world.load(world.trackIndex, true);
        break;
      case 'rotateCounter': if (world.phase === 'building') this.rotate(-1); break;
      case 'rotateClockwise': if (world.phase === 'building') this.rotate(); break;
      case 'hold': if (world.phase === 'building' && ui.tab === 'cargo' && world.holdCurrentBlock()) this.sound.place(); break;
      case 'departOrRetry':
        if (world.phase === 'building') this.tryDepart();
        else if (world.phase !== 'running') world.load(world.trackIndex, true);
        break;
      case 'rotateWheel': if (world.phase === 'building' && ui.tab === 'cargo') this.rotate(command.direction, false); break;
      case 'selectPart': {
        const choices = this.availableParts();
        if (world.phase === 'building' && ui.tab === 'build' && world.track.allowBuild && command.index >= 0 && command.index < choices.length) ui.selectedPart = choices[command.index];
        break;
      }
    }
  }
  pointerPosition(event) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  updateHover(event) {
    const point = this.pointerPosition(event);
    if (this.tuningEditor.move(event, point)) return;
    this.uiState.hoverWorld = this.renderer.screenToWorld(point.x, point.y);
    if (this.world.phase === 'building' && this.uiState.tab === 'cargo') {
      const placement = this.world.currentBlockPlacement(this.uiState.hoverWorld.x, this.uiState.hoverWorld.y, this.uiState.blockAngle);
      const key = placement?.valid && placement.assist === 'snap' ? placement.referenceId + ':' + Math.round(placement.x) + ':' + Math.round(placement.y) : null;
      const now = this.environment.performance.now();
      if (key && key !== this.lastSnap && now - this.lastSnapAt >= this.config.cargo.snap.soundIntervalMs) { this.sound.snap(); this.lastSnapAt = now; }
      this.lastSnap = key;
    }
  }
  handlePointer(event) {
    const world = this.world, ui = this.uiState, screen = this.pointerPosition(event);
    for (let i = this.renderer.hitboxes.length - 1; i >= 0; i--) {
      const hit = this.renderer.hitboxes[i];
      if (screen.x >= hit.x && screen.x <= hit.x + hit.w && screen.y >= hit.y && screen.y <= hit.y + hit.h) {
        if (hit.kind === 'slider') { this.tuningEditor.begin(hit, event, screen); return; }
        this.handleButton(hit.id); return;
      }
    }
    if (world.phase !== 'building' || ui.tuningOpen) return;
    const point = this.renderer.screenToWorld(screen.x, screen.y);
    const remove = event.button === this.config.controls.removeButton;
    if (ui.tab === 'build' && world.track.allowBuild) {
      if (!world.track.unlockedParts.includes(ui.selectedPart)) return;
      const cell = world.worldToCell(point.x, point.y);
      if (cell && world.setGridPart(cell.c, cell.r, remove ? null : ui.selectedPart, ui.rocketOrientation)) { ui.lastEditedCell = cell; this.sound.place(); }
    } else if (remove) this.rotate();
    else {
      ui.hoverWorld = point;
      if (world.dropCurrentBlock(point.x, point.y, ui.blockAngle)) this.sound.place();
      else if (world.currentBlockId()) this.feedback.pop('invalidDrop', point.x, Math.min(point.y, world.groundY(point.x) - this.config.cargo.groundClearance), '换个空位');
    }
  }
  handleButton(id) {
    const world = this.world, ui = this.uiState;
    switch (id) {
      case 'noop': return;
      case 'tab_build': if (world.track.allowBuild) ui.tab = 'build'; return;
      case 'tab_cargo': ui.tab = 'cargo'; this.tuningEditor.close(); return;
      case 'toggle_tuning': if (world.phase === 'building' && ui.tab === 'build') { this.releasePointer(); ui.tuningOpen = !ui.tuningOpen; ui.focusedTuning = null; } return;
      case 'close_tuning': this.tuningEditor.close(); return;
      case 'reset_tuning': world.resetVehicleTuning(); return;
      case 'rotate_rocket': if (world.phase === 'building') this.rotateRocket(); return;
      case 'rotate_block': this.rotate(); return;
      case 'hold_block': if (world.holdCurrentBlock()) this.sound.place(); return;
      case 'clear_cargo': world.clearCargo(); this.sound.place(); return;
      case 'depart': this.tryDepart(); return;
      case 'tie_tether': if (world.tieTopUntiedCargo()) this.sound.place(); return;
      case 'retry': this.tuningEditor.close(); world.load(world.trackIndex, true); return;
      case 'next_track': {
        const index = (world.trackIndex + 1) % this.config.tracks.length;
        world.loadPreset(this.config.tracks[index].presetIndex || 0, false);
        world.load(index, false);
        this.tuningEditor.close(); ui.partGroup = 'body'; ui.lastEditedCell = null; ui.rocketOrientation = 0;
        ui.tab = 'cargo'; ui.blockAngle = 0; ui.selectedPart = world.track.unlockedParts[0];
        return;
      }
      case 'next_preset':
        world.loadPreset((world.presetIndex + 1) % this.config.presets.length, true);
        this.sound.place(); return;
    }
    if (id.startsWith('group_') && world.phase === 'building') {
      const group = this.config.partGroups.find(item => item.id === id.slice(6));
      if (group) { ui.partGroup = group.id; ui.selectedPart = this.availableParts()[0]; }
    }
    if (id.startsWith('part_') && world.phase === 'building' && world.track.unlockedParts.includes(id.slice(5))) ui.selectedPart = id.slice(5);
  }
  isActive(generation) { return this.running && generation === this.generation; }
  loop(now, generation = this.generation) {
    if (!this.isActive(generation)) return;
    this.frame = null;
    const dt = Math.min(this.config.timing.maxRenderDelta, (now - this.last) / this.config.physics.millisecondsPerSecond);
    this.last = now;
    const world = this.world;
    world.step(this.config.timing.fixedStep, this.input.readControls());
    if (!this.isActive(generation)) return;
    const engine = world.engineStats();
    const rpm = world.wheelEntries.length ? world.wheelEntries.reduce((sum, entry) => sum + Math.abs(entry.wheel.angularVelocity), 0) / world.wheelEntries.length : 0;
    this.sound.updateContinuous(world.phase === 'running', rpm, engine.pitch, engine.count > 0, world.rocketFiring);
    if (!this.isActive(generation)) return;
    for (const event of world.drainEvents()) {
      this.feedback.present(event, world);
      if (!this.isActive(generation)) return;
    }
    this.renderer.updateFx(dt, world);
    if (!this.isActive(generation)) return;
    this.renderer.render(world, this.uiState);
    if (this.isActive(generation)) this.frame = this.environment.requestAnimationFrame(this.tick);
  }
}
