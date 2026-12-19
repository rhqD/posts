import type {Match,Seat} from './match'
import {SiteIndex,catalogue,roles,Site,Person,Point} from './settlement'
import {gridWidth,battlefield} from './scale'
import {barrier,fullWall,wallSize} from './walls'

import {requireValid,limit,compressedLimit,prepare,stream,sha,witness} from './checkpoint-codec'
type Identity={round?:number,seed?:number,map:string,seats:Seat[]}
type Request={at:number,round:number,upload:boolean}
export type Packet={at:number,round:number,hash:string,digest:string,proof:string,data:string}

function identity(state:Identity,version:string){
 return [1,version,state.map,state.seed,state.round,state.seats.map(s=>[s.team,s.bot,s.civilization])]
}
// Exact integer cells. Never requantize a position or calculate a new path.
function line(path:number[]){
 if(!path.length)return []
 const a=[path[0]]
 for(let i=1;i<path.length;i++){
   const step=path[i]-path[i-1]
   if(a.length>1&&step===a[a.length-2])a[a.length-1]++
   else a.push(step,1)
 }
 return a
}
function sight(map:Uint8Array,lit:number[]){
 // Runs of explored cells plus the exact ordered frontier used by reveal().
 const runs:number[]=[]
 let end=0
 for(let i=0;i<map.length;i++)if(map[i]){
   const start=i
   while(map[i+1])i++
   runs.push(start-end,i-start+1);end=i+1
 }
 return {runs,lit:line(lit)}
}
function encode(m:Match,state:Identity,version:string,hash:string){
 const {relations,fog}=m.checkpointState(),root=m.players[0]
 const sites:[number,Site][]=[]
 const resources:number[][]=[]
 for(let i=0;i<root.sites.length;i++){
   const s=root.sites[i]
   if(s.building)sites.push([i,{...s,enemy:undefined}])
   else if(s.removed||s.amount!==s.max||s.struck||s.ready||s.fallen)
     resources.push([i,s.id,s.amount,+s.removed,s.fallen,s.ready,s.struck??0])
 }
 // Exclude credentials, nicknames, UI, private pings, chat and local groups.
 const players=m.players.map(s=>({
   marches:s.marches,stock:s.stock,delivered:s.delivered,age:s.age,autoReseed:s.autoReseed,formation:s.formation,
   time:s.time,nextId:s.nextId,research:s.research,promotions:s.promotions,learned:[...s.learned],
   stats:s.events.stats(),scouted:s.scouted,capital:s.capital!.id,
   units:s.units.map(u=>({...u,enemy:undefined,route:line(u.route)}))
 }))
 const routes=root.paths.checkpointRoutes().map(c=>({...c,segment:line(c.segment)}))
 return {identity:identity(state,version),frame:m.frame,hash,market:[...root.market.base],relations,lost:[...m.lost],
   shells:m.shells,wolves:m.wolves,sites,resources,players,rev:root.paths.rev,routes,
   fog:[...fog].map(([seat,f])=>({seat,survey:[...f.survey.stock],...sight(f.map,f.lit)}))}
}
type Snapshot=ReturnType<typeof encode>
const cell=(k:number,n:number)=>Number.isSafeInteger(k)&&k>=0&&k<n
const size=gridWidth*gridWidth
function position(p:{x:number,z:number}){
 return Number.isFinite(p.x)&&Number.isFinite(p.z)&&Math.max(Math.abs(p.x),Math.abs(p.z))<gridWidth
}
function restore(m:Match,d:Snapshot){
 const root=m.players[0],sites=root.sites,idx=new SiteIndex(),{relations,fog}=m.checkpointState()
 let remaining=5_000_000
 function expand(a:number[],n=size){
   requireValid(Array.isArray(a))
   if(!a.length)return []
   requireValid(a.length%2&&cell(a[0],n))
   const line=[a[0]]
   for(let i=1;i<a.length;i+=2){
     const step=a[i],count=a[i+1]
     requireValid(Number.isInteger(step)&&Number.isSafeInteger(count)&&count>=1&&
       (remaining-=count)>=0&&line.length+count<=n)
     for(let j=0;j<count;j++){
       const k=line[line.length-1]+step
       requireValid(cell(k,n));line.push(k)
     }
   }
   return line
 }
 const owns=(t:Site|Person)=>cell(t.owner!,m.players.length)&&t.team===m.players[t.owner!].team
 requireValid(d.players.length===m.players.length&&d.relations.length===relations.length&&
  d.fog.length===fog.size&&d.routes.length<=12&&d.wolves.length===m.wolves.length&&d.sites.length<=60000)
 for(const [i,id,amount,removed,fallen,ready,struck] of d.resources){
   const s=sites[i]
   requireValid(s&&!s.building&&s.id===id&&amount>=0&&amount<=s.max)
   s.amount=amount;s.removed=!!removed;s.fallen=fallen;s.ready=ready
   if(struck)s.struck=struck
 }
 for(const [i,b] of d.sites){
   requireValid(cell(i,sites.length+1)&&(i===sites.length||sites[i].id===b.id&&sites[i].building)
      &&b.building&&owns(b)&&Object.hasOwn(catalogue,b.kind)&&position(b)&&b.w>0&&b.d>0&&b.w<=128&&b.d<=128)
   if(b.wallMask!==undefined)requireValid(barrier(b.kind)&&Number.isInteger(b.wallMask)&&
     b.wallMask>0&&b.wallMask<=fullWall&&b.w===wallSize&&b.d===wallSize)
   b.enemy=b.owner!==m.me;sites[i]=b
 }
 for(const s of sites)idx.add(s)
 for(const [i,s] of m.players.entries()){
   const p=d.players[i],h=idx.byId.get(p.capital)
   requireValid(h?.kind==='hall'&&h.owner===i&&p.capital===s.capital!.id&&p.units.length<=200&&
     d.relations[i].length===relations.length&&p.age>=1&&p.age<=4)
   relations[i]=d.relations[i]
   s.index=idx;s.capital=h;s.learned=new Set(p.learned);s.events.restore(p.stats)
   requireValid(Array.isArray(p.scouted)&&p.scouted.length<=m.players.length&&
     p.scouted.every((q:Point & {seat:number})=>position(q)&&cell(q.seat,m.players.length)))
   s.scouted=p.scouted
   const {sequence,plans}=p.marches
   requireValid(Number.isSafeInteger(sequence)&&sequence>=0&&Array.isArray(plans)&&plans.length<=400)
   for(const plan of plans){
     requireValid(Number.isSafeInteger(plan.id)&&plan.id>0&&plan.id<=sequence&&position(plan.goal)&&
       (plan.phase==='moving'||plan.phase==='advancing'))
   }
   s.marches=p.marches
   s.age=p.age;s.time=p.time;s.autoReseed=p.autoReseed;s.formation=p.formation
   s.nextId=p.nextId;s.research=p.research;s.promotions=p.promotions
   s.stock=p.stock;s.delivered=p.delivered;s.units=p.units
   for(const u of s.units){
     requireValid(owns(u)&&u.owner===i&&position(u)&&Object.hasOwn(roles,u.role)&&u.role!=='wolf')
     u.enemy=i!==m.me;u.route=expand(u.route)
   }
 }
 for(const wolf of d.wolves)requireValid(wolf.role==='wolf'&&position(wolf)&&position(wolf.den))
 m.wolves=d.wolves;m.shells=d.shells;m.frame=d.frame
 for(const i of d.lost){requireValid(cell(i,m.players.length));m.lost.add(i)}
 root.paths.reset(sites)
 for(const c of d.routes){
   requireValid(m.players.some(p=>p.team===c.team)&&cell(c.start,size)&&cell(c.goal,size))
   c.segment=expand(c.segment)
 }
 root.paths.restoreRoutes(d.rev,d.routes)
 root.market.restore(d.market)
 const restored=new Set<number>()
 for(const {seat,runs,lit,survey} of d.fog){
   requireValid(fog.has(seat)&&!restored.has(seat))
   restored.add(seat)
   const f=fog.get(seat)!
   let end=0
   f.map.fill(0)
   for(let j=0;j<runs.length;j+=2){
     const start=end+runs[j];end=start+runs[j+1]
     requireValid(cell(start,f.map.length)&&Number.isInteger(end)&&start<end&&end<=f.map.length)
     f.map.fill(1,start,end)
   }
   requireValid(survey.length<=sites.length)
   f.survey.stock.clear()
   for(const [id,n] of survey){
     const s=idx.byId.get(id)
     requireValid(s&&!s.building&&Number.isSafeInteger(n)&&n>=0&&n<s.max)
     f.survey.stock.set(id,n)
   }
   f.lit=expand(lit,f.map.length)
   for(const k of f.lit)f.map[k]=2
 }
 requireValid(m.checksum()===d.hash)
}
declare const CHECKPOINT_WORKER:string
function prepareUpload(text:string,upload:boolean){
 requireValid(text.length<=limit)
 if(typeof CHECKPOINT_WORKER!=='string'||!CHECKPOINT_WORKER||typeof Worker==='undefined')
   return prepare(text,upload)
 return new Promise<Awaited<ReturnType<typeof prepare>>>((resolve,reject)=>{
   const url=URL.createObjectURL(new Blob([CHECKPOINT_WORKER],{type:'text/javascript'}))
   let worker:Worker
   try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
   const timeout=setTimeout(()=>finish(null),12000)
   function finish(result:Awaited<ReturnType<typeof prepare>>|null){
     clearTimeout(timeout);worker.terminate()
     if(result)resolve(result)
     else reject(Error('Checkpoint unavailable'))
   }
   worker.onmessage=e=>finish(e.data)
   worker.onerror=()=>finish(null)
   worker.postMessage({text,upload})
 })
}
export async function offerCheckpoint(m:Match,state:Identity,version:string,req:Request,hash:string,
 send:(msg:{type:string,[key:string]:unknown})=>boolean){
 // Capture everything synchronously before yielding to the next lockstep turn.
 const {round,at}=req
 requireValid(round===state.round&&at*2===m.frame&&at%300===0&&!m.winner)
 const world=encode(m,state,version,hash)
 const {proof,digest,bytes}=await prepareUpload(JSON.stringify(world),req.upload)
 if(!send({type:'cpProof',round,at,digest,proof,hash})||!bytes)return
 // 2880 bytes -> 3840 ASCII characters; the relay's 4 KiB frame cap stays intact.
 for(let i=0;i<bytes.length;i+=2880){
   const data=btoa(String.fromCharCode(...bytes.subarray(i,i+2880)))
   if(!send({type:'cpPart',round,at,offset:i,bytes:bytes.length,data}))return
   if(i%46080===43200)await new Promise(resolve=>setTimeout(resolve,0))
 }
}
export async function restoreCheckpoint(m:Match,state:Identity,version:string,cp:Packet,through:number){
 requireValid(m.frame===0&&cp.round===state.round&&state.map===battlefield&&
   Number.isSafeInteger(cp.at)&&cp.at>0&&cp.at%300===0&&cp.at<=through&&
   typeof cp.data==='string'&&cp.data.length<=compressedLimit*4/3)
 const raw=await stream(Uint8Array.from(atob(cp.data),c=>c.charCodeAt(0)),false)
 requireValid(await sha(raw)===cp.digest)
 const d:Snapshot=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw),(k,v)=>{
   requireValid(k!=='__proto__'&&k!=='constructor'&&k!=='prototype'&&/^[\w-]*$/.test(k))
   if(typeof v==='string')requireValid(/^[\w-]{0,96}$/.test(v))
   if(typeof v==='number')requireValid(Number.isFinite(v))
   return v
 })
 requireValid(JSON.stringify(d.identity)===JSON.stringify(identity(state,version))&&d.frame===cp.at*2&&d.hash===cp.hash)
 requireValid(await witness(d)===cp.proof)
 restore(m,d)
}

