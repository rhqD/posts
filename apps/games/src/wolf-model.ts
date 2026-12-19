import * as T from 'three'
import {Builder,batch} from './mesh'
import type {Wolf} from './wildlife'

// Shared, vertex-coloured parts. The pack costs four draws regardless of
// population. Local +Z is the nose, and each leg pivots at the shoulder/hip.
export class WolfModels{
 private parts:T.InstancedMesh[]=[]
 private root=new T.Object3D()
 private joint=new T.Object3D()
 constructor(scene:T.Scene,capacity:number){
   const black=0x29231f,fur=0x88796a,ruff=0xc8b8a2,saddle=0x484444,pale=0xe0d1b8
   const body=new Builder(),head=new Builder(),leg=new Builder(),tail=new Builder()
   body.rock(fur,0,0,0,.24,.285,.575,0,1)
   body.rock(ruff,0,-.036,.31,.235,.315,.30,0,1)
   body.rock(saddle,0,.136,-.06,.224,.181,.565,0,1)
   body.rock(fur,0,.15,.44,.244,.321,.256,0,1)
   body.rock(ruff,0,.053,.55,.205,.28,.17)
   for(const d of [-1,1]){
     body.rock(0x71685d,d*.13,.045,-.37,.135,.249,.24)
     body.rock(0x635c56,d*.139,.228,.365,.118,.188,.205)
     head.rock(ruff,d*.143,-.02,.089,.117,.16,.21)
     head.cyl(saddle,d*.135,.185,0,.012,.112,.298,5,-.17,0,-d*.22)
     head.cyl(0xa7806c,d*.141,.178,.045,.004,.075,.207,4,.025,0,-d*.22)
     head.rock(black,d*.12,.028,.246,.06,.05,.047)
     head.rock(0xffb747,d*.127,.03,.264,.032,.029,.03,0,1)
   }
   head.rock(0x756961,0,.03,.102,.207,.179,.212,0,1)
   head.rock(pale,0,-.087,.259,.122,.086,.175)
   head.rock(0x9c9182,0,-.02,.28,.111,.095,.16,0,1)
   head.rock(black,0,-.005,.428,.078,.057,.057)
   leg.rock(fur,0,-.105,0,.098,.19,.112)
   leg.beam(ruff,[0,-.16,.01],[0,-.42,-.06],.068)
   leg.beam(pale,[0,-.415,-.06],[0,-.563,0],.05)
   leg.rock(0x63584c,0,-.58,.045,.072,.058,.125)
   tail.cyl(0x675e55,0,0,-.18,.105,.063,.405,6,-Math.PI/2)
   tail.rock(0x776e60,0,0,-.35,.117,.126,.23)
   tail.rock(saddle,0,0,-.525,.08,.088,.17)
   this.parts=[body,head,leg,tail].map(b=>{
     const part=batch(scene,b.geometry(),b===leg?4*capacity:capacity)
     part.frustumCulled=false;part.count=0;return part
   })
 }
 begin(){for(const p of this.parts)p.count=0}
 draw(w:Wolf,x:number,y:number,z:number,yaw:number,phase:number,time:number){
   const [body,head,leg,tail]=this.parts
   const {root,joint}=this
   const t=w.fallenAt===undefined?0:Math.max(0,time-w.fallenAt)
   if(t>=2.2)return
   const fall=Math.min(1,t*2.6),move=w.moving?1:0
   const lunge=Math.max(0,1-Math.abs(time-(w.strike??-2)-.11)/.18)
   root.rotation.set(-.1*lunge,yaw,fall*1.45,'YXZ')
   root.position.set(x,y+.64-.385*fall-Math.max(0,t-1.26)+.04*Math.sin(phase*2)*move,z)
   root.translateZ(lunge*.16);root.updateMatrix()
   body.setMatrixAt(body.count++,root.matrix)
   function pose(part:T.InstancedMesh,a:number,b:number,c:number,pitch:number,turn=0){
     joint.position.set(a,b,c);joint.rotation.set(pitch,turn,0);joint.updateMatrix()
     joint.matrix.premultiply(root.matrix);part.setMatrixAt(part.count++,joint.matrix)
   }
   pose(head,0,.31,.52,.018+.29*lunge+.071*Math.cos(phase)*move,move?0:Math.sin(time*1.7+w.id)*.17)
   for(const i of [-1,1])for(const j of [-1,1]){
     const gait=Math.sin(phase)*i*j*move
     pose(leg,.144*i,.025*Math.max(0,gait),j*.365,.58*gait-.072*j)
   }
   pose(tail,0,.1,-.46,-.86+.43*move+.11*Math.cos(phase),.24*Math.sin(time*3))
 }
 end(){for(const p of this.parts){p.visible=p.count>0;if(p.visible)p.instanceMatrix.needsUpdate=true}}
}
