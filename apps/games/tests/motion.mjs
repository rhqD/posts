import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';
const bundle=buildSync({stdin:{contents:"export * from './src/pose';export * from './src/figures';export * from './src/roster'",resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false});
const {figure,pose,bones,Bone,allRoles,vessel,wheeled,tierNames}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const palette=new Float32Array(12*bones);
let count=0;
for(const r of allRoles.filter(r=>!vessel(r))){
  for(let rank=0;rank<=tierNames(r).length;rank++){
    let previous=0;
    for(const tier of wheeled(r)?[1]:[0,1,2]){
      const geo=figure(r,rank,tier,tier);
      const {position,joint,normal}=geo.attributes;
      assert.equal(position.count,joint.count);
      assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite));
      assert(geo.index.count>previous,r+' tier '+tier);
      previous=geo.index.count;
      const used=new Set();
      for(let i=0;i<joint.count;i++)used.add(joint.getX(i));
      for(const move of [0,.4,1]){
        palette.fill(NaN);
        pose(palette,0,r,4,1,move*5,move,{strike:.73,load:2,good:1,job:'collect',moving:!!move},{kind:'tree'},tier===2,12,28,.48);
        for(const n of used)assert(n<bones&&palette.subarray(n*12,n*12+12).every(Number.isFinite),r+' joint '+n);
      }
      geo.dispose();count++;
    }
  }
}
// Job changes on the same villager must also hide the previous tool.
const heads=[Bone.Hammer,Bone.Axe,Bone.Pick];
for(const [job,kind,head] of [
 ['build','house',Bone.Hammer],['collect','tree',Bone.Axe],['collect','gold',Bone.Pick],
 ['collect','rock',Bone.Pick],['repair','hall',Bone.Hammer],['collect','berry'],['idle']
]){
 pose(palette,0,'worker',1,1,0,0,{job,moving:false},{kind});
 const visible=n=>palette.subarray(n*12,n*12+12).some(x=>x!==0);
 assert.deepEqual(heads.filter(visible),head===undefined?[]:[head]);
 assert.equal(visible(Bone.Tool),head!==undefined)
}
// The world-space location of a planted foot should stay almost fixed.
for(const [role,joint,rate,local,span] of [['worker',Bone.OtherFoot,4.51,[.112,.022,.014],.48],['knight',Bone.Front+1,2.71,[-.188,.025,.553],.3]]){
 const positions=[],heights=[];
 for(let i=0;i<=12;i++){
    const stride=Math.PI*2*(.005+span*i/12);
    pose(palette,0,role,0,2,stride,1);
    const vertex=row=>local.reduce((sum,x,k)=>sum+x*palette[joint*12+row*4+k],palette[joint*12+row*4+3]);
    positions.push(stride/rate+vertex(2));heights.push(vertex(1));
 }
 const slide=Math.max(...positions)-Math.min(...positions);
 const drift=Math.max(...heights)-Math.min(...heights);
 console.log(role,'contact drift (cm)',Math.round(slide*100),Math.round(drift*100));
 assert(slide<.065&&drift<.065);
}
console.log(count,'model/rank/detail combinations passed');
