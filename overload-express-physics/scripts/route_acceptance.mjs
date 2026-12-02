// Reproducible legal reference build; this is one solution, not a claim about all presets or players.

import fs from 'node:fs';
import assert from 'node:assert/strict';
import { PhysicsWorld } from '../src/physics_world.js';
import { TRACKS, BLOCKS } from '../src/config.js';
const outIndex=process.argv.indexOf('--out');
const output=outIndex>=0?process.argv[outIndex+1]:null;
if(output&&fs.existsSync(output))throw Error('Use a new output path; do not overwrite acceptance evidence');
function pack(ids){
 const width=9,height=3,plans=[];
 function solve(i,occupied){
  if(i===ids.length)return true;
  for(let turn=0;turn<4;turn++){
   const angle=turn*Math.PI/2,c=Math.round(Math.cos(angle)),s=Math.round(Math.sin(angle));
   const raw=BLOCKS[ids[i]].cells.map(([x,y])=>[x*c-y*s,-(x*s+y*c)]);
   const mx=Math.min(...raw.map(p=>p[0])),my=Math.min(...raw.map(p=>p[1]));
   const cells=raw.map(([x,y])=>[x-mx,y-my]),cw=Math.max(...cells.map(p=>p[0]))+1,ch=Math.max(...cells.map(p=>p[1]))+1;
   for(let y=0;y<=height-ch;y++)for(let x=0;x<=width-cw;x++){
    const positions=cells.map(([dx,dy])=>[x+dx,y+dy]),keys=positions.map(([a,b])=>a+','+b);
    if(keys.some(k=>occupied.has(k)))continue;
    if(!positions.some(([a,b])=>b===0||occupied.has(a+','+(b-1))))continue;
    plans.push({id:ids[i],angle,x:125+(x+cells.reduce((s,p)=>s+p[0],0)/4)*22,y:334.4-(y+cells.reduce((s,p)=>s+p[1],0)/4)*22});
    if(solve(i+1,new Set([...occupied,...keys])))return true;plans.pop();
   }
  }return false;
 }
 return solve(0,new Set())?plans:null;
}
const rows=[];
for(let index=0;index<4;index++){
 const w=new PhysicsWorld(index,TRACKS[index].presetIndex);
 w.blueprint.clear();w.partOrientations.clear();

 for(let c=0;c<7;c++)w.blueprint.set(c+',2',(c===0||c===6)?'engine':'iron');
 w.blueprint.set('0,1',index===3?'rocket':'iron');w.blueprint.set('6,1','iron');
 w.blueprint.set('0,0','balloon');w.blueprint.set('6,0','balloon');
 for(const c of [1,5])w.blueprint.set(c+',3','wheel_rubber');
 for(const [key,id] of w.blueprint){
  const [c,r]=key.split(',').map(Number);
  assert.ok(Number.isInteger(c)&&c>=0&&c<7&&Number.isInteger(r)&&r>=0&&r<4&&w.track.unlockedParts.includes(id),'Legal editable grid');
 }
 w.load(index,false);w.setVehicleTuning('stiffness',.38);w.setVehicleTuning('damping',.30);w.setVehicleTuning('enginePower',2);
 const plans=pack(w.queue.slice(0,w.track.minQuota+(index===3?1:0)));
 let placed=0;for(const p of plans||[])if(w.dropCurrentBlock(p.x,p.y,p.angle))placed++;
 assert.equal(placed,w.track.minQuota+(index===3?1:0),'The reference packing must place its entire load');
 assert.ok(w.tieTopUntiedCargo());assert.ok(w.tieTopUntiedCargo());for(let i=0;i<90;i++)w.step(1/60);
 assert.ok(w.depart());let frames=0,maxX=0,windowX=w.vehicleCenter().x,stuck=false;
 for(;frames<6000&&w.phase==='running';frames++){
  const c=w.vehicleCenter(),gap=(w.track.gaps||[]).find(g=>c.x<g.to+160);
  const drive=w.grounded?1:(c.angle>.06?1:c.angle<-.06?-1:0);
  if(frames%90===0){stuck=c.x-windowX<12;windowX=c.x;}
  const jumpGap=index===3&&gap&&c.x>gap.from-280&&c.x<gap.from-130;
  const charge=jumpGap||(stuck&&frames%60<22);
  const rocket=gap&&c.x>gap.from-150&&c.x<gap.to+120;
  w.step(1/60,{drive,charge,rocket});maxX=Math.max(maxX,c.x);
 }
 rows.push({track:w.track.id,placed,frames,phase:w.phase,x:Math.round(w.vehicleCenter().x),stars:w.stars,delivered:w.deliveredCount,maxX:Math.round(maxX),broken:w.weldsBroken,power:w.engineStats().power,aboard:w.aboardBlocks().length,plans});
}
const result={passed:rows.every(row=>row.phase==='arrived'&&row.stars>=1&&row.delivered>=TRACKS.find(track=>track.id===row.track).minQuota),
 stepSeconds:1/60,scope:'Legal reference construction and inputs; no post-departure teleports or body-force injection',routes:rows};
if(output)fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({...result,routes:rows.map(({plans,...row})=>row)}));
assert.ok(result.passed,'Every track must naturally deliver at least its quota');
