import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import * as data from '../src/config.js';
import { PhysicsWorld } from '../src/physics_world.js';

const { Body } = Matter;
function rig(cells, config = data.GAME_CONFIG) {
  const world = new PhysicsWorld(0, 0, { config });
  world.blueprint.clear(); world.load(0, false);
  for (const [c, r, id, direction = 0] of cells) assert.ok(world.setGridPart(c, r, id, direction), id);
  return world;
}
const materials = {
  wood: [0.0014, 0.72, 0.12, 48], stone: [0.0046, 0.95, 0.02, 68],
  iron: [0.0032, 0.42, 0.05, 135], rubber: [0.0018, 1.45, 0.55, 85],
};
const tires = {
  wheel_wood: [22, 0.65, 0.42, 0.08, 0.42], wheel_stone: [27, 0.92, 0.50, 0.01, 0.24],
  wheel_rubber: [26, 1.18, 0.16, 0.28, 0.34], wheel_spiked: [23, 1.65, 0.36, 0.04, 0.28],
};

test('GDD four material values reach real bodies instead of cargo RPG tags', () => {
  for (const [id, expected] of Object.entries(materials)) {
    const w = rig([[2, 2, id]]); w.depart();
    const b = w.partBodies[0];
    assert.deepEqual([b.density, b.friction, b.restitution, b.partMeta.weldStrength], expected);
  }
  const w = new PhysicsWorld();
  for (const id of data.BLOCK_ORDER) {
    const b = w.spawnBlock(id, 1000, 100);
    assert.equal(b.parts.length, 5);
    assert.equal(b.cargoMeta.material, undefined);
    assert.ok(Math.abs(b.parts[1].bounds.max.x - b.parts[1].bounds.min.x - 20.8) < 1e-9);
  }
});

test('GDD four tires have different radius grip springs restitution and angular targets', () => {
  for (const [id, expected] of Object.entries(tires)) {
    const w = rig([[2, 2, 'iron'], [2, 3, id]]); w.depart();
    const entry = w.wheelEntries[0];
    assert.deepEqual([entry.wheel.circleRadius, entry.wheel.friction, entry.constraints[0].stiffness,
      entry.wheel.restitution, entry.part.maxOmega], expected);
  }
});

test('six tuning values update existing Matter entities and survive unlocking static bodies', () => {
  const w = new PhysicsWorld();
  assert.equal(typeof w.setVehicleTuning, 'function');
  const body = w.partBodies[0], wheel = w.wheelEntries[0], enginePower = w.engineStats().power;
  w.spawnBlock('O', body.position.x, body.position.y - 70); w.tieTopUntiedCargo();
  const tether = w.tethers[0];
  for (const [key, value] of Object.entries({gripScale:1.6,stiffness:0.42,damping:0.25,restitution:0.3,enginePower:1.8,rocketThrust:1.4})) {
    assert.equal(w.setVehicleTuning(key, value), true, key);
  }
  assert.equal(w.partBodies[0], body);
  assert.equal(w.tethers[0], tether);
  assert.equal(wheel.constraints[0].stiffness, 0.42);
  assert.equal(wheel.constraints[0].damping, 0.25);
  w.depart();
  assert.equal(body.restitution, 0.3);
  assert.equal(wheel.wheel.restitution, 0.3);
  assert.equal(wheel.wheel.friction, wheel.part.grip * 1.6);
  assert.ok(Math.abs(w.engineStats().power - enginePower * 1.8) < 1e-9);
  const before = w.vehicleTuning.snapshot();
  assert.equal(w.setVehicleTuning('gripScale', 1), false, 'Driving cannot edit setup');
  assert.deepEqual(w.vehicleTuning.snapshot(), before);
});

test('tuning rejects out-of-range input and reset restores mixed tire material values', () => {
  const w = rig([[1,2,'wood'],[2,2,'iron'],[1,3,'wheel_wood'],[2,3,'wheel_spiked']]);
  assert.equal(typeof w.setVehicleTuning, 'function');
  const initial = w.vehicleTuning.snapshot();
  for (const [key, value] of [['stiffness',0],['damping',NaN],['restitution',0.76],['enginePower',2.6],['unknown',1]]) {
    assert.equal(w.setVehicleTuning(key, value), false);
  }
  assert.deepEqual(w.vehicleTuning.snapshot(), initial);
  assert.ok(w.setVehicleTuning('stiffness',0.12));
  assert.ok(w.setVehicleTuning('restitution',0));
  assert.ok(w.wheelEntries.every(e=>e.constraints[0].stiffness===0.12));
  w.resetVehicleTuning(); w.depart();
  assert.deepEqual(w.wheelEntries.map(e=>e.constraints[0].stiffness),[0.42,0.36]);
  assert.deepEqual(w.wheelEntries.map(e=>e.wheel.restitution),[0.08,0.04]);
});

test('total mass and weighted CoM include actual static wheel and cargo masses', () => {
  const w = new PhysicsWorld();
  assert.equal(typeof w.vehicleMetrics,'function');
  const b=w.spawnBlock('O',700,100);
  const bodies=[...w.partBodies,...w.wheelEntries.map(e=>e.wheel),b];
  const mass=body=>body.isStatic?body._original.mass:body.mass;
  const total=bodies.reduce((s,b)=>s+mass(b),0), mx=bodies.reduce((s,b)=>s+b.position.x*mass(b),0)/total;
  assert.ok(Math.abs(w.vehicleMetrics().mass-total)<1e-9);
  assert.ok(Math.abs(w.computeCoM().x-mx)<1e-9);
  assert.ok(Number.isFinite(w.vehicleMetrics().thrustWeightRatio));
  w.depart(); assert.ok(Math.abs(w.vehicleMetrics().mass-total)<1e-9);
});

test('rear downward and reverse exhaust choices apply real rocket force in the selected direction', () => {
  for (const [angle,axis,sign] of [[0,'x',1],[-Math.PI/2,'y',-1],[Math.PI,'x',-1]]) {
    const w=rig([[2,1,'iron'],[3,1,'rocket',angle]]);
    w.engine.gravity.scale=0; w.depart();
    const before=w.computeCoM();
    for(let i=0;i<20;i++)w.step(1/60,{rocket:true});
    assert.ok((w.computeCoM()[axis]-before[axis])*sign>8);
    assert.ok(w.rocketFuelRatio()<1);
  }
});

test('visible balloon buoyancy reduces falling and several balloons lift a lightweight assembly', () => {
  const falling=rig([[2,1,'wood'],[3,1,'wood']]);
  const lifted=rig([[2,1,'wood'],[3,1,'wood'],[2,0,'balloon'],[3,0,'balloon']]);
  const initial=[falling.computeCoM().y,lifted.computeCoM().y];
  falling.depart();lifted.depart();
  for(let i=0;i<20;i++){falling.step(1/60);lifted.step(1/60);}
  assert.ok(falling.computeCoM().y>initial[0]);
  assert.ok(lifted.computeCoM().y<initial[1]-20);
});

test('retry preserves tuned setup and per-cell rocket orientation together with Hold inventory', () => {
  const w=rig([[2,2,'iron'],[3,2,'rocket',-Math.PI/2],[2,3,'wheel_rubber']]);
  assert.ok(w.setVehicleTuning('enginePower',1.5));
  assert.ok(w.setVehicleTuning('stiffness',0.12));
  w.holdCurrentBlock();w.spawnBlock('O',220,200);w.depart();w.load(0,true);
  assert.equal(w.vehicleTuning.value('enginePower'),1.5);
  assert.equal(w.wheelEntries[0].constraints[0].stiffness,0.12);
  assert.equal(w.partBodies.find(b=>b.partMeta.kind==='rocket').mountAngle,-Math.PI/2);
  assert.equal(w.holdBlock,'L');
});

test('all four routes expose every GDD part for free-form mixed construction', () => {
  for(const track of data.TRACKS){
    assert.equal(track.allowBuild,true);
    for(const id of [...Object.keys(materials),...Object.keys(tires),'hinge','engine','rocket','balloon'])assert.ok(track.unlockedParts.includes(id));
  }
});

test('rocket thrust tuning scales real displacement without creating extra fuel',()=>{
  const distances=[],fuel=[];
  for(const scale of [0.5,2.5]){
    const w=rig([[2,1,'rocket']]);w.engine.gravity.scale=0;
    w.setVehicleTuning('rocketThrust',scale);w.depart();const x=w.vehicleCenter().x;
    for(let i=0;i<10;i++)w.step(1/60,{rocket:true});
    distances.push(w.vehicleCenter().x-x);fuel.push(w.rocketFuelRatio());
  }
  assert.ok(Math.abs(distances[1]/distances[0]-5)<1e-8);
  assert.ok(Math.abs(fuel[1]-fuel[0])<1e-12);
});

test('top-mounted rubber tires support a double-sided vehicle without a false overturned failure',()=>{
  const w=new PhysicsWorld();
  w.setGridPart(1,0,'wheel_rubber');w.setGridPart(4,0,'wheel_rubber');w.depart();
  const center=w.vehicleCenter(),bodies=[...w.partBodies,...w.wheelEntries.map(e=>e.wheel)];
  for(const b of bodies)Body.rotate(b,Math.PI,center);
  const offset=469-Math.max(...bodies.map(b=>b.bounds.max.y));
  for(const b of bodies){Body.translate(b,{x:0,y:offset});Body.setVelocity(b,{x:0,y:0});Body.setAngularVelocity(b,0);}
  for(let i=0;i<240;i++)w.step(1/60);
  assert.equal(w.phase,'running');assert.equal(w.overturnTime,0);assert.ok(w.grounded);
});
