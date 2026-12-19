import {random} from './map'
import {boundary,grand,huge} from './scale'
import {index,snap} from './plots'
import {dist,Person,Point,Settlement} from './settlement'
import {roles,vessel} from './roster'
import {armor} from './ratings'

// IDs 9xxxxxx never overlap a player (1..8) or a resource. No ninth player,
// economy or shared vision. The den bounds both wandering and pursuit.
export type Wolf=Person & {role:'wolf';den:Point;prey?:number;fallenAt?:number}
export const isWolf=(t:unknown):t is Wolf=>(t as Person)?.role==='wolf'
const spec=roles.wolf
export const alive=(w:Wolf)=>(w.damage||0)<spec.hp
export function wolf(id:number,p:Point):Wolf{
 return {id,role:'wolf',den:{x:p.x,z:p.z},x:p.x,z:p.z,enemy:true,angle:id%6,job:'idle',target:0,resume:0,
   good:-1,load:0,work:0,route:[],destination:null,moving:false,stride:0,rev:0}
}
function open(s:Settlement,x:number,z:number){
 const k=index(x,z)
 return Math.abs(x)<boundary-1&&Math.abs(z)<boundary-1&&!s.paths.base[k]&&!s.paths.wild![k]
}
// Supercover the diagonal as well. Neither a bite nor movement can slip
// between the corners of two trees or through a closing gate.
export function clear(s:Settlement,p:Point,q:Point){
 const n=Math.ceil(dist(p,q)*5)
 let x=p.x,z=p.z
 for(let i=1;i<=n;i++){
   const a=p.x+(q.x-p.x)*i/n,b=p.z+(q.z-p.z)*i/n
   if(!open(s,a,b)||!open(s,a,z)||!open(s,x,b))return false
   x=a;z=b
 }
 return true
}
export function populate(s:Settlement,halls:Point[],seed=0):Wolf[]{
 s.paths.enableWildlife(s.structures)
 const rand=random((seed^0x4bb37)>>>0),out:Wolf[]=[]
 function place(p:Point){
   const v=snap(p)
   if(halls.some(h=>dist(v,h)<24)||out.some(w=>dist(v,w.den)<17))return false
   for(const i of [-1,0,1])for(const j of [-1,0,1])if(!open(s,v.x+i,v.z+j))return false
   out.push(wolf(9000000+out.length,v))
   return true
 }
 for(const h of halls)for(let n=0;n<(grand?3:1);n++){
   for(let i=0;i<120;i++){
     const a=rand()*Math.PI*2,r=26+rand()*(grand?19:9)
     if(place({x:h.x+Math.sin(a)*r,z:h.z+Math.cos(a)*r}))break
   }
 }
 const count=huge?80:grand?32:5
 for(let tries=0;out.length<count&&tries<2400;tries++){
   place({x:(rand()*2-1)*(boundary-3),z:(rand()*2-1)*(boundary-3)})
 }
 return out
}
export function wound(w:Wolf,amount:number,time:number){
 w.damage=(w.damage||0)+Math.max(1,Math.round(amount));w.flash=time
 if(!alive(w)){w.fallenAt=time;w.moving=false;delete w.prey}
}
// Players are always in seat order, independent of local camera or seat.
export function wildlifeStep(wolves:Wolf[],sides:Settlement[],dt:number){
 if(!wolves.length)return
 const world=sides[0],now=world.time,scan=Math.round(now*20)%5===1
 const people=new Map<number,{u:Person;s:Settlement}>()
 if(scan||wolves.some(w=>w.prey!==undefined))for(const s of sides)for(const u of s.units){
   if(!u.shelter&&!u.exitRoute?.length&&!vessel(u.role))people.set(u.id,{u,s})
 }
 const dead=new Set<number>()
 for(const w of wolves){
   if(!alive(w))continue
   let victim=w.prey!==undefined?people.get(w.prey):undefined
   if(victim&&(dist(w.den,victim.u)>13||dist(w,victim.u)>9||!clear(world,w,victim.u)))victim=undefined
   if(!victim&&scan){
     let best=5.8
     for(const person of people.values()){
       const u=person.u
       if(Math.abs(u.x-w.x)>best||Math.abs(u.z-w.z)>best)continue
       const d=dist(w,u)
       if(d<best&&dist(w.den,u)<=13&&clear(world,w,u)){best=d;victim=person}
     }
   }
   w.moving=false
   if(victim){
     const {u,s}=victim
     w.prey=u.id
     w.angle=Math.atan2(u.x-w.x,u.z-w.z)
     if(dist(w,u)<=spec.reach){
       if(now-(w.strike??-2)<spec.interval-1e-6)continue
       w.strike=now
       u.damage=(u.damage||0)+Math.max(1,Math.round(spec.power-armor(s,u.role,false)));u.flash=now
       const down=u.damage>=roles[u.role].hp+12*(u.rank||0)+(u.hpBonus||0)
       s.events.hit(u,now,down)
       if(down){people.delete(u.id);dead.add(u.id);delete w.prey}
       else if(u.role==='worker'&&now-(u.strike??-2)>=1-1e-6){
         // A villager fights back without losing a work order. Explicit
         // attacks use this same cooldown, so there is no double hit.
         u.strike=now;u.angle=Math.atan2(w.x-u.x,w.z-u.z);wound(w,3,now)
       }
       continue
     }
   }else{
     if(w.prey!==undefined){delete w.prey;w.destination=w.den}
     if(!w.destination&&now>=w.work){
       const a=w.id*2.4+Math.floor(now/6)*2.1
       w.work=now+5+w.id%4
       const v={x:w.den.x+Math.sin(a)*2.2,z:w.den.z+Math.cos(a)*2.2}
       if(clear(world,w,v))w.destination=v
     }
   }
   const goal=victim?.u??w.destination
   if(!goal)continue
   const d=dist(w,goal)
   if(d<.1){w.destination=null;continue}
   const step=Math.min(d,(victim?spec.speed:1.05)*dt)
   const p={x:w.x+(goal.x-w.x)*step/d,z:w.z+(goal.z-w.z)*step/d}
   if(!clear(world,w,p)){w.destination=null;continue}
   w.angle=Math.atan2(goal.x-w.x,goal.z-w.z)
   w.x=p.x;w.z=p.z;w.moving=true;w.stride+=step*5
 }
 if(dead.size)for(const s of sides)s.units=s.units.filter(u=>!dead.has(u.id))
}
