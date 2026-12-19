import type {Settlement,Person,Site,Point} from './settlement'
import {wallAxes,isWall,panelSize} from './walls'
import {wallDirection} from './wall-fit'
import {gx,gz,index,footprint,covers,tile} from './plots'
import {gridWidth as width} from './scale'
import {boltLimit,boltWidth} from './roster'

export const scaleable=(t:Person|Site):t is Site=>'kind'in t&&isWall(t.kind)&&t.progress===1&&!t.removed&&!t.gateBase
// Even when approaching along the end of a wall, the tower must deploy
// from a broad face. Use the near side and never route through the panel.
export function bridgeApproach(side:Settlement,cart:Person,wall:Site){
 const a=wallAxes(wallDirection(side,wall))
 const across=(cart.z-wall.z)*a.x-(cart.x-wall.x)*a.z
 const along=(cart.x-wall.x)*a.x+(cart.z-wall.z)*a.z
 if(Math.abs(across)>=.48&&Math.abs(along)<=.55)return
 const grid=side.paths.grid(side.team??side.enemy)
 const face=across<0?-1:1
 for(const d of [1,1.2]){
   const k=index(wall.x-face*a.z*d,wall.z+face*a.x*d)
   if(grid[k]===0)return at(k)
 }
 return null
}
const at=(k:number)=>({x:gx(k),z:gz(k)})
const square=(a:Point,b:Point)=>(a.x-b.x)**2+(a.z-b.z)**2

// No nearest-free-cell search across an obstacle. Start on the first cell
// outside this exact wall face, then flood only the local, connected landing.
function landing(side:Settlement,cart:Person,wall?:Site){
 const grid=side.paths.grid(side.team??side.enemy)
 const open=(k:number)=>grid[k]===0&&side.paths.base[k]===0
 let first=index(cart.x,cart.z)
 let allowed=(_p:Point)=>true
 if(wall){
   const axis=wallAxes(wallDirection(side,wall)),plot=footprint(wall)
   const along=(p:Point)=>(p.x-wall.x)*axis.x+(p.z-wall.z)*axis.z
   const across=(p:Point)=>(p.z-wall.z)*axis.x-(p.x-wall.x)*axis.z
   const face=Math.sign(across(cart)),half=(wall.wallMask?wall.w:wall.span??panelSize.w)/2
   if(!face||Math.abs(across(cart))<.48||Math.abs(along(cart))>half+.15)return []
   // Sample the normal at the centre so adjoining corners cannot become a
   // second bridge. Stop on the first obstruction instead of skipping it.
   const normal=(d:number)=>index(wall.x+face*axis.z*d,wall.z-face*axis.x*d)
   const inPanel=(k:number)=>covers(plot,tile(gx(k)),tile(gz(k)))
   first=normal(0)
   for(let i=1;i<=24&&inPanel(first);i++)first=normal(i/16)
   if(inPanel(first))return []
   allowed=p=>face*across(p)<-.49&&Math.abs(along(p))<=half+.15
 }
 if(!open(first)||!allowed(at(first)))return []
 const queue=[first],seen=new Set(queue),center=at(first)
 const places:Point[]=[]
 const occupied=(side.players??[side,side.rival]).flatMap(s=>s?s.active.filter(u=>square(u,center)<16):[])
 for(let i=0;i<queue.length;i++){
   const k=queue[i],p=at(k)
   if(!occupied.some(u=>square(u,p)<.64)&&!places.some(q=>square(q,p)<.64))places.push(p)
   if(places.length>=6)break
   for(const step of [1,-1,width,-width]){
     const n=k+step
     if(seen.has(n)||!open(n))continue
     seen.add(n)
     const q=at(n)
     if(allowed(q)&&square(q,center)<=6.25)queue.push(n)
   }
 }
 return places
}

export function dismount(side:Settlement,cart:Person,wall?:Site,wreck=false){
 const people=side.garrison(cart)
 if(!people.length)return 0
 const spots=landing(side,cart,wall)
 let moved=0
 for(const u of people){
   const p=spots[moved]??(wreck?cart:undefined)
   if(!p)break
   u.x=p.x;u.z=p.z;delete u.shelter
   side.resetOrders(u);moved++
 }
 if(!wreck){
   if(!moved)side.orderFailed(wall?'墙后无法落脚，请换一段墙':'附近没有下车空间')
   else side.tell((wall?'已翻墙 · ':'已下车 · ')+moved+' 人'+(moved<people.length?' · 其余仍在车内':''))
 }
 return moved
}

// A bolt stops at solid terrain. Intersections are sorted along the ray, not
// by seat, array order or what is currently displayed on one machine.
export function boltLine(side:Settlement,from:Person,to:Person|Site,range:number,enemies:Person[]){
 const len=Math.hypot(to.x-from.x,to.z-from.z)
 if(!len)return []
 const x=(to.x-from.x)/len,z=(to.z-from.z)/len
 const grid=side.paths.grid(side.team??side.enemy)
 const hits:{u:Person|Site,d:number}[]=[]
 const plot='kind'in to?footprint(to):undefined
 // Structure range is measured to the perimeter. Stop at the first cell
 // of the intended target, even on a passable farm or a very large keep.
 let end=range
 for(let n=.25;n<=(plot?len+.25:range);n+=.25){
   const k=index(from.x+x*n,from.z+z*n)
   if(plot&&covers(plot,tile(gx(k)),tile(gz(k)))){
     end=Math.min(range,n)
     hits.push({u:to,d:end})
     break
   }
   if(grid[k]){end=Math.min(range,n-.125);break}
 }
 for(const u of enemies){
   const dx=u.x-from.x,dz=u.z-from.z,d=dx*x+dz*z
   if(d>0&&d<=end+1e-7&&Math.abs(dx*z-dz*x)<=boltWidth)hits.push({u,d})
 }
 return hits.sort((a,b)=>a.d-b.d||a.u.id-b.u.id).slice(0,boltLimit)
}
