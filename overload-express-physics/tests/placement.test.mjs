import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { PhysicsWorld } from '../src/physics_world.js';
import { GAME_CONFIG, TRACKS, createGameConfig } from '../src/config.js';
const { Bodies, World, Query, Composite } = Matter;
function packing() {
  return new PhysicsWorld(0,0,{config:createGameConfig({tracks:[{...TRACKS[0],queue:['O','O','L'],minQuota:1}]})});
}
function clear(body,world) { return body.parts.slice(1).every(part=>Query.collides(part,Composite.allBodies(world)).length===0); }

test('soft snap removes a four pixel alignment error with a true 1.2px breathing seam',()=>{
  const w=packing();w.spawnBlock('O',1000,100);
  const result=w.currentBlockPlacement(1048,103);
  assert.equal(result.assist,'snap');
  assert.ok(Math.abs(result.x-1044)<1e-9);assert.ok(Math.abs(result.y-100)<1e-9);
  assert.ok(result.offset<18);assert.ok(clear(result.body,w.world));
  const b=w.dropCurrentBlock(1048,103);
  assert.ok(Math.abs(b.bounds.min.x-w.cargoBodies[0].bounds.max.x-1.2)<1e-9);
});

test('soft snap uses the rotated reference body coordinate frame',()=>{
  const w=packing(),angle=Math.PI/6;
  w.spawnBlock('O',1000,100,angle);
  const local={x:47,y:4},c=Math.cos(angle),s=Math.sin(angle);
  const result=w.currentBlockPlacement(1000+local.x*c-local.y*s,100+local.x*s+local.y*c,0);
  assert.equal(result.assist,'snap');assert.ok(Math.abs(result.angle-angle)<1e-9);
  assert.ok(Math.abs(result.x-(1000+44*c))<1e-9);assert.ok(Math.abs(result.y-(100+44*s))<1e-9);
  assert.ok(clear(result.body,w.world));
});

test('automatic nudge uses the first collision-free ring from 4 8 14 22 pixels',()=>{
  for(const [required,expected] of [[0.5,4],[4.5,8],[8.5,14],[14.5,22]]){
    const w=packing();
    const edge=1000-22+GAME_CONFIG.cargo.seam/2+required;
    World.add(w.world,Bodies.rectangle(edge-3,100,6,200,{isStatic:true}));
    const result=w.currentBlockPlacement(1000,100);
    assert.equal(result.assist,'nudge');
    assert.ok(Math.abs(result.offset-expected)<1e-9,expected+'px ring');
    assert.ok(result.offset<=22);assert.ok(clear(result.body,w.world));
  }
});

test('a fully blocked search is red and preserves the queue world and event buffer',()=>{
  const w=packing();World.add(w.world,Bodies.rectangle(1000,100,300,300,{isStatic:true}));
  const count=Composite.allBodies(w.world).length;w.drainEvents();
  const result=w.currentBlockPlacement(1000,100);
  assert.equal(result.valid,false);assert.equal(result.assist,'blocked');
  assert.equal(w.dropCurrentBlock(1000,100),null);
  assert.equal(w.queueIndex,0);assert.equal(w.cargoBodies.length,0);
  assert.equal(Composite.allBodies(w.world).length,count);assert.deepEqual(w.drainEvents(),[]);
});

test('assisted preview and accepted compound agree and helpers stop at departure',()=>{
  const w=packing();w.spawnBlock('O',1000,100);
  const count=Composite.allBodies(w.world).length;
  for(let i=0;i<5;i++)w.currentBlockPlacement(1048,103);
  assert.equal(Composite.allBodies(w.world).length,count);assert.equal(w.queueIndex,0);
  const preview=w.currentBlockPlacement(1048,103), expected=preview.body.parts.slice(1).map(p=>p.vertices.map(v=>[v.x,v.y]));
  const body=w.dropCurrentBlock(1048,103);
  const actual=body.parts.slice(1).map(p=>p.vertices.map(v=>[v.x,v.y]));
  for(let p=0;p<expected.length;p++)for(let v=0;v<expected[p].length;v++)for(let axis=0;axis<2;axis++){
    assert.ok(Math.abs(actual[p][v][axis]-expected[p][v][axis])<1e-9);
  }
  w.depart();assert.equal(w.currentBlockPlacement(1048,103),null);assert.equal(w.dropCurrentBlock(1048,103),null);
  assert.equal(Composite.allConstraints(w.world).length,w.weldLinks.flatMap(l=>l.constraints).length+w.wheelEntries.flatMap(e=>e.constraints).length);
});
