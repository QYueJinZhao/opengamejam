import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { TRACKS } from '../src/config.js';
import { PhysicsWorld } from '../src/physics_world.js';

test('physical road reaches exact gap lips without hidden missing slabs or solid road inside the gap',()=>{
  for(let index=0;index<TRACKS.length;index++){
    const w=new PhysicsWorld(index,TRACKS[index].presetIndex);
    for(const gap of w.track.gaps){
      for(const x of [gap.from-2,gap.to+2]){
        assert.ok(Matter.Query.point(w.terrainBodies,{x,y:w.groundY(x)+2}).length>0,w.track.id+' road lip '+x);
      }
      for(const x of [gap.from+10,gap.to-10]){
        assert.equal(Matter.Query.point(w.terrainBodies,{x,y:w.groundY(x)+2}).length,0,w.track.id+' actual gap '+x);
      }
    }
  }
});

test('wave entry exit and bridge shoulders contain no abrupt one-pixel height cliffs',()=>{
  for(const track of TRACKS)for(let x=0;x<track.finishX;x++){
    assert.ok(Math.abs(track.profile(x+1)-track.profile(x))<2,track.id+' abrupt step at '+x);
  }
});
