import {savedPack} from './civilizations'
import {Settlement,Site,Person,Point,Role,Mode,Kind,Formation,catalogue,roles,dist,isSource,roster} from './settlement'
import {Duel,Target,cell,span} from './duel'
import {byId} from './technology'
import {civilian} from './roster'
import {huge,boundary,islands} from './scale'
import {bank,random,setCamps} from './map'
import {coast} from './geography'
import {isWall} from './walls'
import {buildPort,trainTransport,expedition} from './island-ai'

export type Seat={name:string,team:number,bot:boolean,civilization?:string}
export type Relation='self'|'team'|'enemy'|'offered'|'invited'|'ally'
export type AllianceAction='offer'|'accept'|'decline'|'cancel'|'break'
export type Cmd={op:string,ids?:number[],target?:number,p?:Point,q?:Point,key?:string,n?:number,append?:boolean}
type Fog={sides:Settlement[],map:Uint8Array<ArrayBuffer>,lit:number[]}
export const colors=['#52afff','#fa6658','#60df97','#ffd35a','#b69bff','#ff9d52','#55e7ec','#f68fcf']
const has=(t:object,k:string)=>Object.prototype.hasOwnProperty.call(t,k)
const inside=(p?:Point):p is Point=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&Math.max(Math.abs(p.x),Math.abs(p.z))<=boundary
const coord=(n:number)=>Math.round(n*256)/256
const at=(p:Point)=>({x:coord(p.x),z:coord(p.z)})
const ids=(units:Person[])=>units.map(u=>u.id)

// Cluster allies on one bank. Each start gets the same clear area, sheep,
// berry patches, mineral deposits and wood. Opponents alternate banks.
export function starts(seats:Seat[],seed?:number){
 const roll=seed===undefined?undefined:random(seed)
 function shuffle<T>(items:T[]){
   if(roll)for(let i=items.length-1;i>0;i--){
     const j=Math.floor(roll()*(i+1))
     ;[items[i],items[j]]=[items[j],items[i]]
   }
   return items
 }
 const groups=shuffle([...new Set(seats.map(p=>p.team))]).map(t=>shuffle(seats.map((s,i)=>s.team===t?i:-1).filter(i=>i>=0)))
   .sort((a,b)=>b.length-a.length)
 const banks:number[][]=[[],[]]
 for(const group of groups)for(const id of group){
   const first=banks[0].length<=banks[1].length?0:1
   const ally=banks.find(b=>b.length<4&&b.some(p=>group.includes(p)))
   ;(ally||banks[first]).push(id)
 }
 const points:Point[]=[]
 // Draw from four lanes even for a duel. Opposing teams share a depth
 // band but have independently shuffled lanes and land offsets.
 const depth=(huge?205:105)+(roll?Math.round((roll()-.5)*(huge?64:34)):0)
 for(const [k,bankIds] of shuffle(banks).entries()){
  const lanes=shuffle([-1.5,-.5,.5,1.5])
  bankIds.forEach((id,i)=>{
   const sign=k?1:-1
   const x=sign*(depth+(roll?Math.round((roll()-.5)*(huge?32:18)):0))
   const z=sign*(roll?lanes[i]*(huge?110:76)+Math.round((roll()-.5)*(huge?36:20)):(i-(bankIds.length-1)/2)*(huge?110:76))
   // Avoid water, cliffs and steep building plots near the hall.
   for(let r=0;r<=60;r+=4)for(let a=-r;a<=r;a+=4)for(let b=-r;b<=r;b+=4){
     if(Math.max(Math.abs(a),Math.abs(b))!==r)continue
     const p={x:x+a,z:z+b}
     if(points.some(q=>dist(p,q)<48)||Math.max(Math.abs(p.x),Math.abs(p.z))>boundary-23)continue
     let ok=true
     for(let j=-16;j<=16&&ok;j+=2)for(let l=-16;l<=16;l+=2)
       if(bank(p.x+j,p.z+l)<2){ok=false;break}
     if(ok){points[id]=p;return}
   }
   throw Error('此地图没有足够的出生点')
  })
 }
 return points
}
function spawnTown(side:Settlement,p:Point){
 const {x,z}=p
 side.capital=side.add('hall',x,z,7.7,6.4,true)
 for(const offset of [-1.5,0,1.5])side.spawn('worker',x+offset,z+5)
 side.spawn('scout',x+5,z+4)
 for(let i=0;i<5;i++)side.add('sheep',x+3+i,z+8,1,.9)
 for(let i=0;i<3;i++){
   side.add('berry',x-8+i*2,z+7,1.4,1.35)
   side.add('gold',x-8,z-4+i*2,1.86,1.77)
   side.add('rock',x+8,z-4+i*2,2,1.91)
 }
 for(let i=0;i<24;i++){
   const a=x-11+i%12*2,b=z-11-Math.floor(i/12)*2
   const tree=side.add('tree',a,b,.7,.7)
   tree.treeIndex=side.treeLayout.push([a,b,1,i%2,i*.35])-1
 }
}
export class Match extends Duel{
 readonly players:Settlement[]
 readonly lost=new Set<number>()
 // Bilateral pacts never mutate the starting teams (vision, gates and victory).
 private relations:Relation[][]
 onAlliance?:(from:number,to:number,action:AllianceAction)=>void
 private fog=new Map<number,Fog>()
 frame=0
 winningTeam=0
 constructor(readonly seats:Seat[],readonly me:number,seed?:number){
   const points=starts(seats,seed)
   setCamps(points)
   const root=new Settlement()
   root.resetStarts(points)
   const sides=seats.map((_,i)=>i?new Settlement(undefined,root):root)
   super(sides[me],undefined,false,true)
   this.players=sides
   this.relations=seats.map((a,i)=>seats.map((b,j)=>i===j?'self':a.team===b.team?'team':'enemy'))
   root.paths.configure(seats.map(s=>s.team))
   for(const [i,p] of sides.entries()){
     p.friendlyTo=other=>this.friendly(i,other.owner!)
     p.pack=savedPack(seats[i].civilization);p.players=sides;p.owner=i;p.team=seats[i].team;p.enemy=i!==me
     p.rival=undefined;p.nextId=(i+1)*1000000;p.treeLayout=root.treeLayout
     spawnTown(p,points[i])
     if(!this.fog.has(p.team)){
       const map=new Uint8Array(span*span)
       if(islands)for(let j=0;j<map.length;j++)if(coast(j%span-span/2+.5,Math.floor(j/span)-span/2+.5)<2.5)map[j]=1
       this.fog.set(p.team,{map,lit:[],sides:[]})
     }
     this.fog.get(p.team)!.sides.push(p)
   }
   root.paths.reset(root.sites)
   this.sight=this.fog.get(this.blue.team!)!.map
   this.refreshSight()
 }
 // Spectators render a separate mask. Never fill a team's fog buffer:
 // combat, order validation and lockstep checksums still use the real fog.
 spectating=false
 revealForSpectator(){
   this.spectating=true
   this.sight=new Uint8Array(this.sight.length).fill(2)
   this.revision++
 }
 get otherUnits(){return this.players.flatMap(p=>p===this.blue?[]:p.units)}
 get otherBuildings(){return this.players.flatMap(p=>p===this.blue?[]:p.buildings)}
 private refreshSight(){for(const f of this.fog.values())this.reveal(f.sides,f.map,f.lit)}
 sees(side:Settlement,p:Point){return this.fog.get(side.team!)!.map[cell(p.x,p.z)]===2}
 relation(i:number,j:number){return this.relations[i][j]}
 friendly(i:number,j:number){
   const r=this.relation(i,j)
   return r==='ally'||r==='team'||r==='self'
 }
 override ally(t:Target,side=this.blue){
   return t.owner!==undefined&&t.owner!==side.owner&&this.friendly(side.owner!,t.owner)
 }
 canAlly(i:number,j:number,action:string):action is AllianceAction{
   if(this.winner||!Number.isInteger(j)||!this.players[j]||i===j||
      this.seats[i].bot||this.seats[j].bot||this.players[i].capital!.removed||this.players[j].capital!.removed)return false
   const r=this.relation(i,j)
   return action==='offer'?r==='enemy':action==='accept'||action==='decline'?r==='invited':
     action==='cancel'?r==='offered':action==='break'&&r==='ally'
 }
 private alliance(i:number,j:number,action:string){
   if(!this.canAlly(i,j,action))return
   this.relations[i][j]=action==='offer'?'offered':action==='accept'?'ally':'enemy'
   this.relations[j][i]=action==='offer'?'invited':this.relations[i][j]
   if(action==='accept'){
     this.ceaseFire(this.players[i],this.players[j])
     this.ceaseFire(this.players[j],this.players[i])
   }
   this.onAlliance?.(i,j,action)
 }
 private ceaseFire(side:Settlement,friend:Settlement){
   // Remember the actual pursuit target, including autonomous chases, so
   // other fights, waypoints, holds and queued orders remain untouched.
   const targets=new Set([...friend.units,...friend.buildings].map(t=>t.id))
   for(const u of side.units){
     if(u.command&&targets.has(u.command))delete u.command
     if(typeof u.chasing==='number'&&targets.has(u.chasing)){
       delete u.chasing
       side.stop(u)
       if(u.march&&!side.task(u,'move',u.march))delete u.march
     }
   }
 }
 private eliminate(){
   for(const [i,s] of this.players.entries())if(s.capital!.removed&&!this.lost.has(i)){
     this.lost.add(i);s.units=[]
     for(let j=0;j<this.players.length;j++)if(this.seats[i].team!==this.seats[j].team)
       this.relations[i][j]=this.relations[j][i]='enemy'
     for(const b of s.buildings)b.removed=true
     s.paths.buildings(s.structures)
     this.blue.tell(this.seats[i].name+' 已出局')
   }
   const left=this.players.filter(p=>!p.capital!.removed)
   if(left.length&&left.every(p=>p.team===left[0].team)){
     this.winningTeam=left[0].team!
     this.winner=this.winningTeam===this.blue.team?'blue':'red'
   }
 }
 tick(dt:number){
   if(this.winner)return
   for(const s of this.players)if(!s.capital!.removed){
     s.tick(dt)
     if(this.seats[s.owner!].bot&&this.frame%60===s.owner!*5)this.bot(s)
   }
   else s.time+=dt // Spectators keep the shared clock after losing their capital.
   if(++this.frame%5===0){
     this.refreshSight()
     for(const s of this.players){
       if(s.capital!.removed)continue
       const foes=this.players.filter(f=>!this.friendly(s.owner!,f.owner!)&&!f.capital!.removed)
       if(foes.length)this.combat(s,foes[0],foes,t=>this.sees(s,t))
     }
     this.eliminate()
   }
 }
 private bot(s:Settlement){
   const h=s.capital!,workers=s.active.filter(u=>u.role==='worker')
   const idle=workers.filter(u=>u.job==='idle'),force=s.active.filter(u=>!civilian(u.role))
   const camp=s.buildings.find(b=>b.kind==='barracks'),house=s.buildings.find(b=>b.kind==='house')
   const project=s.buildings.find(b=>b.progress<1)
   const victim=islands||force.length>=4&&this.frame%600<60?
     this.players.filter(f=>!this.friendly(s.owner!,f.owner!)&&!f.capital!.removed).sort((a,b)=>dist(a.capital!,h)-dist(b.capital!,h))[0]:undefined
   const overseas=islands&&victim&&s.paths.across(h,victim.capital!)
   const kind=!camp?'barracks':!house||s.units.length+2>=s.capacity&&s.capacity<100?'house':undefined
   const builder=idle[0]||workers.find(u=>u.job!=='build')
   if(project&&idle.length&&!workers.some(u=>u.target===project.id))s.orders([idle.shift()!],project,project)
   if(!project&&kind&&builder&&!s.short(catalogue[kind].cost)){
     outer:for(let i=-12;i<=12;i+=2)for(let j=11;j>=-10;j-=2)
       if(s.vacant(kind,h.x+i,h.z+j)&&s.build(kind,h.x+i,h.z+j,0,[builder]))break outer
   }
   if(overseas){
     const port=s.buildings.find(b=>b.kind==='dock')
     if(!port&&!project&&!kind&&builder)buildPort(s,h,builder)
     if(port?.progress===1)trainTransport(s,port)
   }
   if(!h.queue&&workers.length<10)s.recruit(h,'worker')
   if(camp?.progress===1&&!camp.queue&&force.length<30&&workers.length>=5)s.recruit(camp,'guard')
   for(const u of idle)if(u.job==='idle'){
     const resource=s.nearby(u,48).filter(b=>isSource(b)&&!b.building&&b.kind!=='fish')
     const preferred=workers.indexOf(u)%5
     const want=(b:Site)=>preferred===0?'gold'===b.kind:preferred===1?'tree'===b.kind:['sheep','berry','deer'].includes(b.kind)
     const targets=resource.filter(want).sort((a,b)=>dist(u,a)-dist(u,b))
     if(targets.length)s.collect(u,targets[0])
   }
   if(overseas)expedition(s,h,victim.capital!,force.length>=4?force.length:0)
   else if(victim&&force.length>=4&&this.frame%600<60)s.orders(force,victim.capital!,undefined,'advance')
 }
 // Recheck every order in the sender's simulation context, never the viewer's.
 apply(i:number,c:Cmd){
   const s=this.players[i]
   if(!s||s.capital!.removed||this.winner||!c||typeof c.op!=='string')return
   if(c.op==='alliance'){
     if(c.target!==undefined)this.alliance(i,c.target,c.key||'')
     return
   }
   const picked=new Set(Array.isArray(c.ids)?c.ids.slice(0,200):[])
   const group=s.active.filter(u=>picked.has(u.id)),key=c.key||''
   const target=Number.isSafeInteger(c.target)?c.target!:0,b=s.site(target)
   const visible=(p:Point)=>this.sees(s,p)
   const rot=c.n??0,append=c.append===true
   if(c.op==='resign'){s.capital!.removed=true;this.eliminate();return}
   if(c.op==='formation'&&['square','line','column'].includes(key)){s.formation=key as Formation;return}
   // A targeted build reuses an existing camp. A stale target must never
   // fall back to buying a new structure at full cost.
   if(c.op==='build'&&target){
     if(b&&b.kind===key&&s.camp(b)&&inside(c.p)&&visible(c.p)&&Number.isInteger(rot)&&rot>=0&&rot<4)
       s.relocate(b,c.p.x,c.p.z,rot)
     return
   }
   if(group.length){
     if(c.op==='attack'){
       const t=b||this.players.flatMap(p=>p.active).find(u=>u.id===target)
       if(!t||t.owner===undefined||this.friendly(i,t.owner)||!visible(t)||('kind'in t&&!t.building))return
       const force=group.filter(u=>roles[u.role].power>0)
       for(const u of force){s.resetOrders(u);u.command=t.id}
       if(force.length)s.escort(group,force[0])
       return
     }
     if(c.op==='orders'&&inside(c.p)&&['move','advance','patrol','enter'].includes(key)){
       if(target&&(!b||b.building&&!s.owns(b)||!this.fog.get(s.team!)!.map[cell(b.x,b.z)]))return
       s.orders(group,c.p,b,key as Mode,append);return
     }
     if(c.op==='build'&&inside(c.p)&&visible(c.p)&&has(catalogue,key)&&Number.isFinite(rot)&&Math.abs(rot)<=4){
       if(key==='gate'||Number.isInteger(rot))s.build(key as Kind,c.p.x,c.p.z,rot,group,append)
       return
     }
     if(c.op==='wall'&&isWall(key)&&inside(c.p)&&inside(c.q)&&Number.isInteger(rot)&&rot>=0&&rot<4){
       s.buildWall(key,c.p,c.q,rot,group,append,visible);return
     }
     if(c.op==='stop'||c.op==='hold'||c.op==='deposit'||c.op==='unload'){
       s.groupAction(c.op,group)
       return
     }
     const friend=s.active.find(u=>u.id===target)
     if(friend&&c.op==='board'&&friend.role==='transport')s.board(group,friend)
     if(friend&&c.op==='escort')s.escort(group,friend)
   }
   if(!b?.building||!s.owns(b))return
   switch(c.op){
     case 'rally':if(inside(c.p)&&roster(b.kind)&&b.progress===1)b.rally=c.p;break
     case 'cancel':s.cancel(b);break
     case 'release':s.release(b);break
     case 'toggleGate':s.toggleGate(b);break
     case 'startUpgrade':s.startUpgrade(b);break
     case 'cancelUpgrade':s.cancelUpgrade(b);break
     case 'startTopic':if(byId.has(key))s.startTopic(b,key);break
     case 'study':if(has(roles,key))s.study(b,key as Role);break
     case 'recruit':if(has(roles,key))s.recruit(b,key as Role,append);break
     case 'undoTraining':s.undoTraining(b);break
     case 'trade':s.trade(b,rot,append);break
   }
 }
 // Exclude the local colour flag, camera, selection and control groups.
 checksum(){
   let h=2166136261
   const mix=(n:number)=>{h=Math.imul(h^n,16777619)}
   const add=(x:unknown)=>{
     const v=JSON.stringify(x,(k,n)=>{
       if(k==='enemy')return undefined
       // Long unit paths already contain integer cells. Avoid allocating
       // a second, decimal-string copy of every path on each checkpoint.
       if(k==='route'&&Array.isArray(n)){
         mix(n.length)
         for(const cell of n)mix(cell)
         return undefined
       }
       return typeof n==='number'?Math.round(n*1e6)/1e6:n
     })
     for(let i=0;i<v.length;i++)mix(v.charCodeAt(i))
   }
   add([this.frame,this.winningTeam,this.blue.sites.length,this.relations])
   for(const s of this.players)add([s.civilization,s.age,s.stock,s.nextId,s.formation,s.research,s.promotions,[...s.learned],s.units])
   for(const s of this.blue.sites)if(s.building||s.removed||s.amount!==s.max||s.struck)add(s)
   for(const f of this.fog.values())for(const k of f.lit)mix(k)
   return (h>>>0).toString(16)
 }
}

// Desktop and XR submit the same intents. The simulation only changes when
// the corresponding server turn arrives, including on the sender's machine.
const ports=new WeakMap<Settlement,RemoteOrders>()
export function controls(s:Settlement){return ports.get(s)??s}
export class RemoteOrders{
 constructor(readonly match:Match,readonly send:(c:Cmd)=>boolean){ports.set(match.blue,this)}
 orders(g:Person[],p:Point,t?:Site,mode:Mode='move',append=false){
   return this.send({op:'orders',ids:ids(g),target:t?.id,p:at(p),key:mode,append})?g.length:0
 }
 attack(g:Person[],t:Target){
   const reason=this.match.attackBlocker(g,t)
   if(reason){this.match.blue.tell(reason);return false}
   return this.send({op:'attack',ids:ids(g),target:t.id})
 }
 board(g:Person[],t:Person){return this.send({op:'board',ids:ids(g),target:t.id})}
 escort(g:Person[],t:Person){return this.send({op:'escort',ids:ids(g),target:t.id})}
 relocate(b:Site,x:number,z:number,n:number){
   return this.send({op:'build',key:b.kind,target:b.id,p:{x,z},n})
 }
 build(key:Kind,x:number,z:number,n:number,g:Person[],append=false){
   return this.send({op:'build',key,p:{x,z},n,ids:ids(g),append})
 }
 buildWall(key:Kind,p:Point,q:Point,n:number,g:Person[],append=false,_visible?:(p:Point)=>boolean){
   return this.send({op:'wall',key,p:at(p),q:at(q),n,ids:ids(g),append})
 }
 groupAction(op:'stop'|'hold'|'deposit'|'unload',g:Person[]){this.send({op,ids:ids(g)})}
 setRally(b:Site,p:Point){this.send({op:'rally',target:b.id,p:at(p)})}
 setFormation(key:Formation){this.send({op:'formation',key})}
 toggleGate(b:Site){return this.send({op:'toggleGate',target:b.id})}
 startUpgrade(b:Site){return this.send({op:'startUpgrade',target:b.id})}
 cancelUpgrade(b:Site){return this.send({op:'cancelUpgrade',target:b.id})}
 cancel(b:Site){return this.send({op:'cancel',target:b.id})}
 release(b:Site){return this.send({op:'release',target:b.id})}
 undoTraining(b:Site){return this.send({op:'undoTraining',target:b.id})}
 recruit(b:Site,key:Role,batch=false){return this.send({op:'recruit',key,target:b.id,append:batch})}
 study(b:Site,key:Role){return this.send({op:'study',key,target:b.id})}
 startTopic(b:Site,key:string){return this.send({op:'startTopic',key,target:b.id})}
 trade(b:Site,n:number,append:boolean){return this.send({op:'trade',target:b.id,n,append})}
}
export function attack(d:Duel,g:Person[],t:Target){
 return (ports.get(d.blue)??d).attack(g,t)
}
