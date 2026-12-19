import * as T from 'three'
import type {Duel,Target} from './duel'
import {SeaEffects} from './sea-effects'
import {Builder,batch} from './mesh'
import {surface} from './map'
import {mounted,vessel,roles} from './roster'

const limit=384
type Trail={start:number,seconds:number,x:number,y:number,z:number,dx:number,dy:number,dz:number,rise:number,size:number,rock:boolean}
function height(t:Target){
 const base=Math.max(0,surface(t.x,t.z))
 if('kind' in t)return base+(t.kind==='castle'?6.8:t.kind==='hall'?5.6:t.kind==='watch'?4.7:1.7)
 return base+(t.role==='ballista'?2.06:t.role==='trebuchet'?4.25:vessel(t.role)?1.6:mounted(t.role)?2.1:1.36)
}
// Visual only. Capture positions once, even when the hit removes the target.
// Cannon landing times come from the simulation. Everything drawn here is disposable.
export class Flights{
 readonly sea:SeaEffects
 private records:Trail[]=[]
 private arrows:T.InstancedMesh
 private stones:T.InstancedMesh
 private cursor=0
 private node=new T.Object3D()
 constructor(scene:T.Scene,private duel:Duel){
   const b=new Builder()
   b.cyl(0x492817,0,0,0,.033,.033,.88,6)
   b.cyl(0xffda88,0,.48,0,.003,.077,.18,5)
   b.cyl(0xffecba,0,-.38,0,.042,.077,.22,5)
   this.arrows=batch(scene,b.geometry(),limit,new T.MeshBasicMaterial({vertexColors:true}),false)
   this.stones=batch(scene,new T.DodecahedronGeometry(1),limit,new T.MeshStandardMaterial({color:0x645548,flatShading:true}),false)
   for(const m of [this.arrows,this.stones]){
     m.frustumCulled=false;m.count=0;m.instanceMatrix.setUsage(T.DynamicDrawUsage)
   }
   this.sea=new SeaEffects(scene,duel)
   duel.onShot=(a,b,t,flight)=>this.emit(a,b,t,flight)
 }
 private emit(a:Target,b:Target,t:number,flight?:number){
   if(!this.duel.visible(a)||!this.duel.visible(b))return
   const role='role' in a?a.role:'',heavy=role==='trebuchet'
   const rock=heavy||role==='breaker'||role==='colossus'||!!role&&roles[role].family==='engine'&&!!roles[role].civilization
   const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz),y=height(a)
   const slot=this.cursor++%limit
   if(flight){
     const f=d>0?Math.min(.65,3.42/d):0,x=a.x+f*dx,z=a.z+f*dz
     this.sea.emit('muzzle',{x,z},t,0)
     this.records[slot]={start:t,seconds:flight,x,y:1.95,z,dx:dx*(1-f),dz:dz*(1-f),
       dy:Math.max(0,surface(b.x,b.z))-1.47,rise:Math.max(.65,flight*flight*2.7),size:.31,rock:true}
     return
   }
   this.records[slot]={start:t+(heavy?.27:.12),seconds:Math.min(1.42,(rock?.33:.17)+d/(rock?14:26)),
     x:a.x,y,z:a.z,dx,dz,dy:(height(b)-y)*.8-.35,rise:role==='ballista'?.12:Math.max(.28,d*(heavy?.38:rock?.26:.106)),
     size:role==='ballista'?1.66:heavy?.34:rock?.23:1,rock}
 }
 draw(t:number,table?:{contains:(x:number,z:number)=>boolean}){
   this.sea.draw(t,table)
   const n=this.node
   this.arrows.count=this.stones.count=0
   for(const f of this.records){
     const p=(t-f.start)/f.seconds
     if(p<0||p>1)continue
     const x=f.x+f.dx*p,z=f.z+f.dz*p
     if(table&&!table.contains(x,z)||!this.duel.visible({x,z}))continue
     n.position.set(x,f.y+f.dy*p+4*f.rise*p*(1-p),z)
     n.scale.setScalar(f.size)
     if(f.rock)n.rotation.set(p*5,p*6,0)
     else n.rotation.set(Math.atan2(Math.hypot(f.dx,f.dz),f.dy+4*f.rise*(1-2*p)),Math.atan2(f.dx,f.dz),0,'YXZ')
     n.updateMatrix()
     const m=f.rock?this.stones:this.arrows
     m.setMatrixAt(m.count++,n.matrix)
   }
   for(const m of [this.arrows,this.stones]){
     m.visible=m.count>0
     if(m.visible){m.instanceMatrix.clearUpdateRanges();m.instanceMatrix.addUpdateRange(0,m.count*16);m.instanceMatrix.needsUpdate=true}
   }
 }
}
