import type {Person,Site,Point} from './settlement'
import {civilian} from './roster'

export type RouteFailure='NO_PATH'|'PATH_BLOCKED'|'NEEDS_TRANSPORT'|'OUT_OF_RANGE'
export type AlarmKind='formation'|'unreachable'|'ping'|'capital'|'workers'|'building'|'incursion'|'battle'
export type Alarm=Point & {kind:AlarmKind;time:number;start:number;id:number;level:number}
const priority={formation:2,unreachable:2,ping:2,capital:5,workers:4,building:3,incursion:2,battle:1}
// Derived data only. Never use local alerts as simulation input or reveal
// the attacking entity when damage was dealt from outside the player's fog.
export class BattleEvents{
 lastRejection?:string
 confirmedKills=0;confirmedRazed=0
 rejected=0; kills=0;lost=0;razed=0;destroyed=0;sequence=0
 // Optional local listeners. Never persist callbacks or infer kills from fog changes.
 onDefeat?:(target:Person|Site,killerKind:string,killerId?:number)=>void
 onExhausted?:(source:Site)=>void
 onOverride?:(unit:Person)=>void
 onArrival?:(unit:Person)=>void
 onUnreachable?:(u:Person,reason:RouteFailure,targetId?:number)=>void
 onAttack?:(u:Person)=>void
 onBroken?:(u:Person,key:boolean,leader?:number)=>void
 private attacked=new WeakMap<Person,number>()
 unreachable(u:Person,time:number,reason:RouteFailure,targetId?:number){
   this.record(u,'unreachable',time)
   this.onUnreachable?.(u,reason,targetId)
 }
 separated(u:Person,time:number,key:boolean,leader?:number){
   this.record(u,'formation',time)
   this.onBroken?.(u,key,leader)
 }
 onRetreat?:(unit:Person)=>void
 onSiegeReady?:(unit:Person)=>void
 alarms:Alarm[]=[]
 battle(final=false){
   return {kills:final?this.kills:this.confirmedKills,lost:this.lost,
     razed:final?this.razed:this.confirmedRazed,destroyed:this.destroyed}
 }
 stats(){return [this.kills,this.lost,this.razed,this.destroyed,this.confirmedKills,this.confirmedRazed]}
 restore(values?:number[]){
   if(values&&(values.length===4||values.length===6)&&values.every(Number.isSafeInteger))
     [this.kills,this.lost,this.razed,this.destroyed,this.confirmedKills=0,this.confirmedRazed=0]=values
 }
 private record(p:Point,kind:AlarmKind,time:number){
   const old=this.alarms.find(a=>a.kind===kind&&time-a.time<8&&Math.hypot(a.x-p.x,a.z-p.z)<10)
   if(old){old.time=time;return}
   this.alarms.unshift({id:++this.sequence,x:p.x,z:p.z,kind,level:priority[kind],start:time,time})
   if(this.alarms.length>40)this.alarms.pop()
 }
 private warningLevel=0
 private lastHit=-Infinity
 private lastWarning=-Infinity
 private lastLevel=0
 attackWarning(time:number){
   const level=this.warningLevel
   this.warningLevel=0
   if(!level||time-this.lastHit>1)return false
   // A higher priority hit (especially the keep) can interrupt the cooldown.
   if(time-this.lastWarning<(level>this.lastLevel?1.2:level>=3?8:14))return false
   this.lastWarning=time
   this.lastLevel=level
   return true
 }
 hit(t:Person|Site,time:number,down:boolean){
   if('role'in t&&(down||time-(this.attacked.get(t)??-Infinity)>=4)){
     this.attacked.set(t,time)
     this.onAttack?.(t)
   }
   if(down){if('role'in t)this.lost++;else this.destroyed++}
   const kind='kind'in t?t.kind==='hall'?'capital':'building':civilian(t.role)?'workers':'battle'
   this.record(t,kind,time)
   this.warningLevel=Math.max(priority[kind],time-this.lastHit<1?this.warningLevel:0)
   this.lastHit=time
 }
 ping(p:Point,time:number){this.record(p,'ping',time)}
 spot(p:Point,time:number){this.record(p,'incursion',time)}
 recent(time:number,seconds=14){
   return this.alarms.filter(a=>time-a.time<seconds).sort((a,b)=>b.level-a.level||b.time-a.time||b.id-a.id)
 }
 threats(time:number){
   return this.recent(time).filter(a=>a.kind!=='ping'&&a.kind!=='formation'&&a.kind!=='unreachable').slice(0,3).map(a=>({kind:a.kind,x:Math.round(a.x),z:Math.round(a.z),secondsAgo:Math.floor(time-a.time)}))
 }
}
