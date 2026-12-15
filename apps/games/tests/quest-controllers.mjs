import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';
import {Euler,Quaternion,Scene,Vector3} from 'three';

const file=buildSync({entryPoints:['src/table-controller.ts'],bundle:true,platform:'node',format:'esm',write:false}).outputFiles[0];
const {TrackedController}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
const pose=(position,orientation)=>({transform:{position,orientation}});
const dir=new Quaternion().setFromEuler(new Euler(-.44,.51,.23));
const ray=pose(new Vector3(.14,1.16,-.42),dir);
for(const side of [-1,1]){
 const scene=new Scene(),hand=new TrackedController(scene,side);
 const pad={buttons:Array.from({length:6},()=>({pressed:false,value:0})),axes:[0,0,0,0]};
 const source={gamepad:pad,targetRayMode:'tracked-pointer',gripSpace:{}};
 const frame={getPose:()=>grip};
 const update=()=>hand.track(frame,source,{},ray);
 // The same physical pose must work with or without a Touch grip offset.
 let grip=pose(new Vector3(side*.004,-.016,.050).applyQuaternion(dir).add(ray.transform.position),
   dir.clone().multiply(new Quaternion().setFromEuler(new Euler(Math.PI/4,-side*.122,0,'YXZ'))));
 assert.equal(scene.children.length,0);
 update();
 assert.equal(scene.children.length,1);
 assert(hand.grip.distanceTo(grip.transform.position)<1e-6);
 assert(hand.tip.distanceTo(ray.transform.position)<.002);
 const model=scene.children[0],tip=hand.tip.clone();
 const resting=model.children.map(m=>[m.position.clone(),m.quaternion.clone()]);
 const changed=()=>model.children.filter((m,i)=>!m.position.equals(resting[i][0])||!m.quaternion.equals(resting[i][1]));
 const animated=new Set();
 for(const id of [0,1,3,4,5]){
   const b=pad.buttons[id];b.value=id<2 ? .5 : 1;b.pressed=id>=2;
   update();
   const moving=changed();
   assert.equal(moving.length,1,'one moving part for button '+id);
   assert(moving[0].material.emissive.getHex()>0);
   animated.add(moving[0]);
   b.value=0;b.pressed=false;update();
   assert.equal(changed().length,0);
   assert.equal(moving[0].material.emissive.getHex(),0)
 }
 assert.equal(animated.size,5);
 pad.axes[2]=-.5;pad.axes[3]=.4;update();
 assert.equal(changed().length,1);
 assert(hand.tip.equals(tip));
 grip=null;update();
 assert(!model.visible&&!hand.grip);
 delete source.gripSpace;update();
 assert(model.visible&&hand.tip.distanceTo(tip)<1e-6);
 source.hand={};update();assert(!model.visible);
 delete source.hand;update();assert(model.visible);
 hand.hide();
 assert(!hand.grip&&!model.visible);
 assert.equal(scene.children.length,1,'reconnect reuses meshes')
}
console.log('Both Touch poses, button travel, tilt, tracking loss and reconnect OK');
