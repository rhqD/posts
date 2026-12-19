import * as T from 'three'
import type {Duel,SeaFX} from './duel'
import type {Point} from './settlement'
import {batch,stamp} from './mesh'
import {surface} from './map'

type Burst=Point&{y:number,dx:number,dz:number,kind:SeaFX|'muzzle',radius:number,start:number}
type Area={contains:(x:number,z:number)=>boolean}
const limit=128,capacity=1280

// Instances are shared between all ships, including both eyes of an XR view.
// Each particle's pose is sampled from game time and never feeds back into combat.
export class SeaEffects{
 private fires:T.InstancedMesh
 private smoke:T.InstancedMesh
 private wakes:T.InstancedMesh
 private events:Burst[]=[]
 private cursor=0
 private tint=new T.Color()
 constructor(scene:T.Scene,private duel:Duel){
   const ember=new T.IcosahedronGeometry(1,0)
   this.fires=batch(scene,ember,capacity,new T.MeshBasicMaterial({transparent:true,opacity:.87,depthWrite:false}),false)
   this.smoke=batch(scene,ember,capacity/2,new T.MeshBasicMaterial({transparent:true,opacity:.36,color:0x4b4742,depthWrite:false}),false)
   this.wakes=batch(scene,new T.RingGeometry(.924,1,40).rotateX(-Math.PI/2),limit,
     new T.MeshBasicMaterial({color:0xcfedeb,transparent:true,opacity:.6,depthWrite:false}),false)
   for(const m of [this.fires,this.smoke,this.wakes]){
     m.frustumCulled=false;m.receiveShadow=false;m.count=0;m.instanceMatrix.setUsage(T.DynamicDrawUsage)
   }
   duel.onSea=(kind,p,time,radius,target)=>this.emit(kind,p,time,radius,target)
 }
 emit(kind:Burst['kind'],p:Point,start:number,radius:number,end?:Point){
   if(!this.duel.visible(p)||end&&!this.duel.visible(end))return
   const dx=end?end.x-p.x:0,dz=end?end.z-p.z:0
   this.events[this.cursor++%limit]={kind,x:p.x,z:p.z,y:Math.max(0,surface(p.x,p.z)),dx,dz,start,radius}
 }
 begin(){this.fires.count=this.smoke.count=this.wakes.count=0}
 private ember(x:number,y:number,z:number,r:number,h:number,color:number){
   const m=this.fires
   if(m.count>=capacity)return
   m.setColorAt(m.count,this.tint.setHex(color))
   stamp(m,m.count++,x,y,z,0,r,h,r)
 }
 private puff(x:number,y:number,z:number,r:number){
   const m=this.smoke
   if(m.count<capacity/2)stamp(m,m.count++,x,y,z,0,r,r*1.23,r)
 }
 burn(x:number,z:number,time:number,id:number){
   for(let i=0;i<4;i++){
     const f=(time*1.74+id*.13+i*.25)%1
     const a=x+.37*Math.cos(id+i)+f*.29,b=z+.48*Math.sin(id+i)
     this.ember(a,.95+1.52*f,b,.3*(1-f),.53*(1-f),f>.45?0xff5413:0xffc443)
     this.puff(a+.52*f,1.94+2.4*f,b,.46*Math.sin(Math.PI*f))
   }
 }
 draw(time:number,area?:Area){
   for(const e of this.events){
     const t=time-e.start
     if(t<0||t>1.35||area&&!area.contains(e.x,e.z)||!this.duel.visible(e))continue
     if(e.kind==='flame'){
       if(t>.55||!this.duel.visible({x:e.x+e.dx,z:e.z+e.dz}))continue
       // A stream of hot gas widens and cools as it clears the bronze nozzles.
       const length=Math.hypot(e.dx,e.dz)||1
       const start=Math.min(.64,1.86/length)
       for(let i=0;i<13;i++){
         const f=(i/13+t*3)%1,p=start+(1-start)*f
         if(f>t*6||t>.38+f*.17)continue
         const w=.21*Math.sin(i*7.4+t*32),r=.16+.23*f
         this.ember(e.x+e.dx*p-e.dz*w/length,1.14+.27*f+.18*Math.sin(i+t*25),e.z+e.dz*p+e.dx*w/length,r,r*(1+f),i%3===0?0xffe581:f>.57?0xff4e0c:0xff9d16)
       }
       continue
     }
     const muzzle=e.kind==='muzzle',size=muzzle?.45:e.kind==='blast'?1.4:.84
     const y=e.y+(muzzle?1.96:.48)
     if(!muzzle&&e.y<=0&&t<.76&&this.wakes.count<limit){
       const r=e.radius*Math.sqrt(t/.76)
       stamp(this.wakes,this.wakes.count++,e.x,e.y+.135,e.z,0,r,1,r)
     }
     if(t<.28)this.ember(e.x,y+t*2,e.z,size*(1-t/.28),size*(1.35-t/.28),0xffed9c)
     for(let i=0;i<12;i++){
       const angle=2.4*i,v=(.76+i%4*.18)*size,a=Math.cos(angle)*v,b=Math.sin(angle)*v
       const h=y+(6+i%5)*t*size-10*t*t
       if(h>e.y&&t<.7){
         const r=(.32-.39*t)*size
         this.ember(e.x+a*t*3,h,e.z+b*t*3,r,r*1.46,i%3?0xfe641b:0xffce63)
       }
       if(i<6)this.puff(e.x+a*t+1.15*t,y+size*(.6+2.15*t),e.z+b*t,.82*v*Math.sin(Math.PI*t/1.35))
     }
   }
   for(const m of [this.fires,this.smoke,this.wakes]){
     m.visible=m.count>0
     if(!m.visible)continue
     for(const a of [m.instanceMatrix,m.instanceColor])if(a){
       a.clearUpdateRanges();a.addUpdateRange(0,m.count*a.itemSize);a.needsUpdate=true
     }
   }
 }
}
