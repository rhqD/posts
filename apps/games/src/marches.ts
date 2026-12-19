import type {Person,Point,Settlement} from './settlement'
import {roles,vessel} from './roster'
import {stanceOf} from './tactics'

type March={id:number;phase:'moving'|'advancing';goal:Point}
export type Columns={sequence:number;plans:March[]}
export const emptyColumns=():Columns=>({sequence:0,plans:[]})
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z)
export const engine=(u:Person)=>roles[u.role].family==='engine'
export const leash=(u:Person,leader:Person)=>engine(leader)?(stanceOf(u)==='defensive'?3.5:5):7
// A march only identifies troops given the same destination, for lag alerts.
// It must never issue or hold an order.
export function trackMarch(side:Settlement,members:Person[],{x,z}:Point,advance:boolean){
 if(members.length<2)return
 const id=++side.marches.sequence
 side.marches.plans.push({id,phase:advance?'advancing':'moving',goal:{x,z}})
 for(const u of members)u.column=id
}

// Ignore retired multi-leg plans in local saves. Keep the current move only.
export function restoreColumns(saved:Columns|undefined,units:(Person&{assembling?:boolean})[]){
 const state=emptyColumns()
 if(saved){
   state.sequence=saved.sequence
   for(const {id,phase,goal} of saved.plans)if(phase==='moving'||phase==='advancing')
     state.plans.push({id,phase,goal})
 }
 for(const u of units)if(u.assembling){
   delete u.assembling;delete u.column;delete u.strayedAt;delete u.warned
 }
 return state
}

// A single alert per separation, reset only after the unit has caught up.
// Observe actual progress, not formation width (a long column is intentional).
export function separated(side:Settlement,u:Person,behind:boolean,leader?:number,key=false){
 if(!behind){delete u.strayedAt;delete u.warned;return}
 if(u.strayedAt===undefined)u.strayedAt=side.time
 if(u.warned||side.time-u.strayedAt<4-1e-6)return
 u.warned=true
 side.events.separated(u,side.time,key,leader)
}
function gaps(side:Settlement,plan:March,group:Person[]){
 if(group.length<2){for(const u of group)separated(side,u,false);return}
 const point=plan.goal
 const distances=group.map(u=>distance(u,point))
 const median=distances.slice().sort((a,b)=>a-b)[Math.floor((group.length-1)/2)]
 const radius=Math.max(4,Math.ceil(Math.sqrt(group.length)))*(vessel(group[0].role)?3:1)
 for(const [i,u] of group.entries()){
   const key=engine(u)
   const offset=u.destination&&!u.chasing?distance(u.destination,point):0
   const gap=Math.max(key?8:12,radius+2,offset+5)
   separated(side,u,distances[i]-median>gap,undefined,key)
 }
}
export function updateMarches(side:Settlement){
 const state=side.marches
 if(!state.plans.length)return
 const byId=new Map<number,Person[]>()
 for(const u of side.units)if(u.column&&!u.shelter){
   if(!byId.has(u.column))byId.set(u.column,[])
   byId.get(u.column)!.push(u)
 }
 const keep:March[]=[]
 for(const plan of state.plans){
   const group=byId.get(plan.id)??[]
   if(!group.length)continue
   if(!group.some(u=>u.job==='move'||u.march||u.chasing)){
     for(const u of group){delete u.column;delete u.strayedAt;delete u.warned}
     continue
   }
   gaps(side,plan,group)
   keep.push(plan)
 }
 state.plans=keep
}
