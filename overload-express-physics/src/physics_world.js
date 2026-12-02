import Matter from 'matter-js';
import { GAME_CONFIG, createGameConfig } from './config.js';
import { EventQueue } from './core/event_queue.js';
import { BodyFactory } from './physics/body_factory.js';
import { Terrain } from './physics/terrain.js';
import { VehicleAssembly } from './physics/vehicle.js';
import { CargoHold } from './physics/cargo_hold.js';
import { ContactTracker } from './physics/contact_tracker.js';
import { DeliveryRules } from './game/delivery_rules.js';
import { RunSession } from './game/run_session.js';
const { Engine } = Matter;
export const GROUND_BASE_Y = GAME_CONFIG.physics.groundBaseY;

// Stable facade: application and renderer observe the same model contract.
export class PhysicsWorld {
  constructor(trackIndex = 0, presetIndex = 0, options = {}) {
    this.config = options.config ? createGameConfig(options.config) : GAME_CONFIG;
    this.rulesFactory = options.rulesFactory || ((rules, track) => new DeliveryRules(rules, track));
    this.trackIndex = trackIndex; this.presetIndex = presetIndex; this.blueprint = new Map();
    this.savedCargo = []; this.savedQueueState = null; this.eventQueue = new EventQueue();
    this.factory = new BodyFactory(this.config);
    this.loadPreset(presetIndex, false); this.load(trackIndex, false);
  }
  get phase() { return this.session.phase; }
  get time() { return this.session.time; }
  get runTime() { return this.session.runTime; }
  get wreckTime() { return this.session.wreckTime; }
  get overturnTime() { return this.session.overturnTime; }
  get flyingFinish() { return this.session.flyingFinish; }
  get flips() { return this.session.flips; }
  get airRotation() { return this.session.airRotation; }
  get lastAirborne() { return this.session.lastAirborne; }
  get maxFlingMeters() { return this.session.maxFlingMeters; }
  get score() { return this.session.score; }
  get loadedAtDepart() { return this.session.loadedAtDepart; }
  get deliveredCount() { return this.session.deliveredCount; }
  get stars() { return this.session.stars; }
  get partBodies() { return this.vehicle.partBodies; }
  get wheelEntries() { return this.vehicle.wheelEntries; }
  get weldLinks() { return this.vehicle.weldLinks; }
  get springCharge() { return this.vehicle.springCharge; }
  get springRebound() { return this.vehicle.springRebound; }
  get rocketFiring() { return this.vehicle.rocketFiring; }
  get weldsBroken() { return this.vehicle.weldsBroken; }
  get terrainBodies() { return this.terrain.terrainBodies; }
  get seesawBodies() { return this.terrain.seesawBodies; }
  get ropeBridgePlanks() { return this.terrain.ropeBridgePlanks; }
  get bridgeBodies() { return this.terrain.bridgeBodies; }
  get crateBodies() { return this.terrain.crateBodies; }
  get queue() { return this.cargo.inventory.queue; }
  get queueIndex() { return this.cargo.inventory.queueIndex; }
  get holdBlock() { return this.cargo.inventory.holdBlock; }
  get tethers() { return this.cargo.tethers; }
  get tethersUsed() { return this.cargo.tethersUsed; }
  get maxTethers() { return this.cargo.maxTethers; }
  get cargoBodies() { return this.cargo.bodies; }
  get cratesSmashed() { return this.contacts.cratesSmashed; }
  get wheelGroundContacts() { return this.contacts.wheelGroundContacts; }
  get grounded() { return this.contacts.grounded; }
  get events() { return this.eventQueue.items; }

  loadPreset(index, rebuild = true) {
    const presets = this.config.presets;
    this.presetIndex = ((index % presets.length) + presets.length) % presets.length;
    this.blueprint.clear();
    for (const { c, r, partId } of presets[this.presetIndex].cells) this.blueprint.set(c + ',' + r, partId);
    if (rebuild) this.load(this.trackIndex, false);
  }
  load(index = this.trackIndex, restoreCargo = false) {
    this.contacts?.dispose();
    if (!restoreCargo) { this.savedCargo = []; this.savedQueueState = null; }
    const tracks = this.config.tracks;
    this.trackIndex = ((index % tracks.length) + tracks.length) % tracks.length;
    this.track = tracks[this.trackIndex]; this.eventQueue.clear();
    const settings = this.config.physics.engine;
    this.engine = Engine.create({ ...settings, gravity: { ...settings.gravity } });
    this.world = this.engine.world;
    this.terrain = new Terrain(this.world, this.track, this.config);
    this.vehicle = new VehicleAssembly(this.world, this.blueprint, this.terrain, this.factory, this.config, this.eventQueue);
    this.cargo = new CargoHold(this.world, this.terrain, this.factory, this.config, this.eventQueue, this.track);
    this.rules = this.rulesFactory(this.config.rules, this.track);
    this.session = new RunSession(this.track, this.config, this.rules, this.eventQueue);
    this.contacts = new ContactTracker(this.engine, this.vehicle, this.eventQueue, this.config);
    if (restoreCargo) this.cargo.restore(this.savedCargo, this.savedQueueState, this.vehicleCenter());
  }
  cellWorldPos(c, r) { return this.vehicle.cellWorldPos(c, r); }
  worldToCell(x, y) { return this.vehicle.worldToCell(x, y); }
  setGridPart(c, r, id) {
    const grid = this.config.grid;
    if (this.phase !== 'building' || c < 0 || c >= grid.cols || r < 0 || r >= grid.rows) return false;
    const key = c + ',' + r;
    if (!id) { if (!this.blueprint.has(key)) return false; this.blueprint.delete(key); }
    else { if (!this.config.parts[id]) return false; this.blueprint.set(key, id); }
    this.vehicle.dispose(); this.cargo.resetTethers();
    this.vehicle = new VehicleAssembly(this.world, this.blueprint, this.terrain, this.factory, this.config, this.eventQueue);
    this.contacts.setVehicle(this.vehicle);
    return true;
  }
  groundY(x) { return this.terrain.groundY(x); }
  inGap(x) { return this.terrain.inGap(x); }
  onIce(x) { return this.terrain.onIce(x); }
  vehicleCenter() { return this.vehicle.center(); }
  engineStats() { return this.vehicle.engineStats(this.phase); }
  rocketFuelRatio() { return this.vehicle.rocketFuelRatio(); }
  currentBlockId() { return this.cargo.inventory.current(); }
  nextBlockIds(count = 2) { return this.cargo.inventory.next(count); }
  tethersLeft() { return this.cargo.tethersLeft(); }
  holdCurrentBlock() { return this.phase === 'building' ? this.cargo.inventory.hold() : false; }
  currentBlockPlacement(x, y, angle = 0) { return this.phase === 'building' ? this.cargo.preview(x, y, angle) : null; }
  dropCurrentBlock(x, y, angle = 0) { return this.phase === 'building' ? this.cargo.drop(x, y, angle) : null; }
  spawnBlock(id, x, y, angle = 0) { return this.cargo.spawn(id, x, y, angle); }
  tieCargoToNearestFrame(body) { return this.cargo.tie(body, this.partBodies); }
  tieTopUntiedCargo() { return this.cargo.tieHighest(this.partBodies); }
  clearCargo() {
    if (this.phase !== 'building') return;
    this.cargo.clear(); this.savedCargo = []; this.savedQueueState = null;
  }
  depart() {
    if (this.phase !== 'building' || !this.partBodies.length) return false;
    this.session.loadedAtDepart = this.cargoBodies.length;
    this.savedQueueState = this.cargo.inventory.snapshot(); this.savedCargo = this.cargo.snapshot(this.vehicleCenter());
    this.vehicle.depart(); this.session.phase = 'running';
    this.eventQueue.emit({ type: 'depart', parts: this.partBodies.length, cargo: this.cargoBodies.length });
    return true;
  }
  computeStars(delivered) { return this.rules.stars(delivered, this.loadedAtDepart); }
  aboardBlocks() { return this.rules.aboard(this.cargoBodies, this.vehicleCenter()); }
  computeScore() { return this.rules.score(this.aboardBlocks(), this.vehicleCenter(), this.cratesSmashed, this.flips); }
  triggerCrash() { this.session.triggerCrash(this.vehicle); }
  computeCoM() {
    let mx = 0, my = 0, total = 0;
    for (const b of this.partBodies) {
      const m = b.partMeta.density * this.config.grid.cell * this.config.grid.cell;
      mx += b.position.x * m; my += b.position.y * m; total += m;
    }
    for (const c of this.cargoBodies) {
      mx += c.position.x * c.mass; my += c.position.y * c.mass; total += c.mass;
    }
    if (!total) return { x: this.config.grid.originX, y: this.config.physics.groundBaseY - this.config.vehicle.fallbackCenterOffsetY, totalMass: 0 };
    return { x: mx / total, y: my / total, totalMass: total };
  }

  step(dt = this.config.timing.fixedStep, controls = {}) {
    const fixedDt = Math.min(dt, this.config.physics.maxStep);
    this.session.advanceTime(fixedDt); this.vehicle.rocketFiring = false;
    if (this.phase === 'running') {
      this.vehicle.update(fixedDt, controls, this.grounded, this.runTime);
      this.cargo.updateTethers();
      this.session.updateRunning(fixedDt, this.vehicle, this.cargo, this.contacts, this.engine);
    } else if (this.phase === 'crashed') this.session.updateWrecked(fixedDt, this.cargo);
    else if (this.phase === 'arrived') this.vehicle.brakeAtArrival();
    this.terrain.update();
    Engine.update(this.engine, fixedDt * this.config.physics.millisecondsPerSecond);
  }
  drainEvents() { return this.eventQueue.drain(); }
}
