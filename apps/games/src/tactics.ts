import type {Person,Point} from './settlement'
import {roles,vessel,civilian} from './roster'

export const formations={square:'方阵',line:'横队',column:'纵队',box:'护心阵',stagger:'疏散阵',flank:'两翼阵'}
export const stances={aggressive:'主动进攻',defensive:'防御',stand:'坚守',passive:'禁止攻击'}
export type Formation=keyof typeof formations
export type Stance=keyof typeof stances
export type Link='guard'|'follow'
export type Tactics={
 column?:number;strayedAt?:number;warned?:true
 retreat?:true; stance?:Stance; post?:Point; anchor?:Point; returning?:boolean
 link?:Link; protect?:number[]; leader?:number
 shape?:Formation; pace?:number; patrol?:Point[]; waypoint?:number
}
export const stanceOf=(u:Person)=>u.hold?'stand':u.stance??'aggressive'
export const military=(u:Person)=>!civilian(u.role)
export const canRetreat=(u:Person)=>military(u)&&!vessel(u.role)&&roles[u.role].family!=='support'
const vulnerable=(u:Person)=>civilian(u.role)||['support','engine'].includes(roles[u.role].family)?2:
  roles[u.role].family==='ranged'||u.role==='cannonship'?1:0

// Slot layout in local coordinates. Forward is +z. Rotate once per order,
// never every tick. Keep cohorts on their own side of the land/water boundary.
export function slotsFor(group:Person[],shape:Formation,p:Point){
 const n=group.length
 const slots=new Map<Person,Point>()
 if(!n)return slots
 const dx=p.x-group.reduce((s,u)=>s+u.x,0)/n,dz=p.z-group.reduce((s,u)=>s+u.z,0)/n
 const angle=Math.atan2(dx,dz),sin=Math.sin(angle),cos=Math.cos(angle)
 const cross=(a:Person,b:Person)=>(a.x-b.x)*cos-(a.z-b.z)*sin||a.id-b.id
 const boat=vessel(group[0].role),step=(boat?3.5:1.25)*(shape==='stagger'?1.85:1)
 const rows:Point[]=[]
 if(shape==='box'&&n>1){
   // A centre and concentric rings leave the most exposed slots to fighters.
   rows.push({x:0,z:0})
   for(let ring=1;rows.length<n;ring++){
     const count=Math.min(n-rows.length,ring*8)
     for(let i=0;i<count;i++){
       const a=i*Math.PI*2/count,scale=ring/Math.max(Math.abs(Math.sin(a)),Math.abs(Math.cos(a)))
       rows.push({x:Math.sin(a)*scale,z:Math.cos(a)*scale})
     }
   }
   group.sort((a,b)=>vulnerable(b)-vulnerable(a)||cross(a,b))
 }else{
   const cols=shape==='column'?1:shape==='line'?Math.min(12,n):Math.ceil(Math.sqrt(n))
   for(let i=0;i<n;i++){
     const row=Math.floor(i/cols),width=Math.min(n-row*cols,cols)
     let x=i%cols-(width-1)/2
     if(shape==='stagger'&&row%2)x+=.5
     if(shape==='flank'&&n>1)x+=x<0?-1.5:x>0?1.5:(row%2?-1.5:1.5)
     rows.push({x,z:(Math.ceil(n/cols)-1)/2-row})
   }
   group.sort((a,b)=>vulnerable(a)-vulnerable(b)||cross(a,b))
 }
 group.forEach((u,i)=>{
   const {x,z}=rows[i]
   slots.set(u,{x:p.x+step*(x*cos+z*sin),z:p.z+step*(z*cos-x*sin)})
 })
 return slots
}
