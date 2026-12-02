import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { PhysicsWorld } from '../src/physics_world.js';

test('ending one of several contacts cannot mark a still-supported wheel airborne',()=>{
  const w=new PhysicsWorld(),wheel=w.wheelEntries[0].wheel;
  const pairs=w.terrainBodies.slice(0,2).map((body,index)=>({id:'support-'+index,bodyA:wheel,bodyB:body}));
  Matter.Events.trigger(w.engine,'collisionStart',{pairs});
  Matter.Events.trigger(w.engine,'collisionStart',{pairs:[pairs[1]]});
  assert.equal(w.grounded,true);
  Matter.Events.trigger(w.engine,'collisionEnd',{pairs:[pairs[0]]});
  assert.equal(w.grounded,true,'The second physical surface is still supporting this wheel');
  Matter.Events.trigger(w.engine,'collisionEnd',{pairs:[pairs[1]]});
  assert.equal(w.grounded,false,'No surface remains after the final pair ends');
});
