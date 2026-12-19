import type {Duel,Target} from './duel'
import {armor,power,reach} from './ratings'
import {type Point,label} from './settlement'
import {roleTitle,roles} from './roster'
import {isWolf} from './wildlife'
import {planned} from './walls'
import {military} from './tactics'
import type {Person} from './settlement'

type Mark=Point & {building:boolean,name:string,owner?:number,time:number}

export function combatInfo(d:Duel,t:Target){
 if(!('role'in t))return ''
 if(isWolf(t))return ' · 攻 '+roles.wolf.power+' 射程 '+roles.wolf.reach
 const side=d.sideFor(t)
 return ' · 攻 '+power(side,t.role,t.rank)+' 射程 '+reach(side,t.role)+
   ' · 近防 '+armor(side,t.role,false)+' 远防 '+armor(side,t.role,true)
}

// Local presentation only. Never keep a reference to a hidden entity.
export class Recon{
 enabled=true
 private contacts=new Map<number,Mark>()
 private seen=new Set<number>()
 private now=0
 private enemies:Point[]=[]
 forget(id:number){this.contacts.delete(id)}
 sample(d:Duel){
   this.now=d.blue.time
   this.seen.clear()
   this.enemies=[]
   const note=(t:Target)=>{
     if(!d.visible(t)||d.ally(t))return
     if('role'in t){
       if(t.shelter||isWolf(t))return
       if(military(t))this.enemies.push({x:t.x,z:t.z})
     }else if(planned(t))return
     this.seen.add(t.id)
     this.contacts.set(t.id,{x:t.x,z:t.z,owner:t.owner,time:this.now,
       building:'kind'in t,name:'kind'in t?label(t):roleTitle(t.role,t.rank||0)})
   }
   for(const t of d.otherBuildings)note(t)
   for(const t of d.otherUnits)note(t)
   for(const [id,t] of this.contacts){
     if(this.seen.has(id))continue
     const player=t.owner===undefined?undefined:d.blue.players?.[t.owner]
     if(player&&(player.capital?.removed||d.blue.friendlyTo?.(player))||
       (t.building?d.visible(t):this.now-t.time>=90))this.contacts.delete(id)
   }
 }
 nearby(group:Person[]){
   let n=0
   for(const t of this.enemies)if(group.some(u=>(u.x-t.x)**2+(u.z-t.z)**2<=625))n++
   return n
 }
 hint(p:Point,radius:number){
   if(!this.enabled)return ''
   let best:Mark|undefined
   for(const [id,t] of this.contacts)if(!this.seen.has(id)){
     const dist=Math.hypot(p.x-t.x,p.z-t.z)
     if(dist<radius){best=t;radius=dist}
   }
   return best?'上次目击 · '+best.name+' · '+Math.floor(this.now-best.time)+' 秒前':''
 }
 draw(c:CanvasRenderingContext2D,px:(x:number)=>number,colors:string[]){
   if(!this.enabled)return
   c.save()
   c.lineWidth=2.4
   for(const [id,t] of this.contacts){
     if(this.seen.has(id))continue
     c.globalAlpha=t.building?.67:.65-.38*(this.now-t.time)/90
     c.strokeStyle=t.owner===undefined?'#ff7960':colors[t.owner]
     const x=px(t.x),z=px(t.z)
     if(t.building)c.strokeRect(x-5,z-5,10,10)
     else{c.beginPath();c.arc(x,z,4,0,Math.PI*2);c.stroke()}
   }
   c.restore()
 }
}
