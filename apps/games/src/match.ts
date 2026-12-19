import {comparisonValue} from './checkpoint-codec'
import {populate,isWolf,wildlifeStep} from './wildlife'
import {formations,stances,Stance,Link} from './tactics'
import {savedPack} from './civilizations'
import {Settlement,Site,Person,Point,Role,Mode,Kind,Formation,catalogue,products,names,roles,dist,isSource,roster} from './settlement'
import {Duel,Survey,Target,cell,span,tooClose,canEngage} from './duel'
import {byId} from './technology'
import {civilian,vessel} from './roster'
import {huge,boundary,islands} from './scale'
import {bank,random,setCamps} from './map'
import {isWall} from './walls'
import {buildPort,trainTransport,expedition,navy} from './island-ai'

export type Seat={name:string,team:number,bot:boolean,civilization?:string}
export type Relation='self'|'team'|'enemy'|'offered'|'invited'|'ally'
export type AllianceAction='offer'|'accept'|'decline'|'cancel'|'break'
export type Cmd={op:string,ids?:number[],targets?:number[],target?:number,p?:Point,q?:Point,key?:string,n?:number,append?:boolean}
type Fog={survey:Survey,map:Uint8Array<ArrayBuffer>,lit:number[]}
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
 // Bilateral pacts never mutate the starting teams (gates and victory).
 private relations:Relation[][]
 onAlliance?:(from:number,to:number,action:AllianceAction)=>void
 private fog=new Map<number,Fog>()
 // Restore into a fresh match only, before binding UI, orders or observers.
 checkpointState(){return {relations:this.relations,fog:this.fog}}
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
     // Exploration history belongs to the viewer. A teammate may sign a
     // separate pact and must not pass that sight on to the rest of the team.
     const f:Fog={map:new Uint8Array(span*span),lit:[],survey:new Survey()}
     this.fog.set(i,f)
     p.canSee=q=>this.sees(p,q)
     p.explored=q=>!!f.map[cell(q.x,q.z)]
     p.observe=s=>this.observed(s,f.map,f.survey)
   }
   root.paths.reset(root.sites)
   this.wolves=populate(root,points,seed)
   this.survey=this.fog.get(me)!.survey
   this.sight=this.fog.get(me)!.map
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
 get otherUnits(){return [...this.players.flatMap(p=>p===this.blue?[]:p.units),...this.wildlife]}
 get otherBuildings(){return this.players.flatMap(p=>p===this.blue?[]:p.buildings)}
 private refreshSight(viewers?:number[]){
   // Reuse the live cell list for identical coalitions without copying history.
   const litBySources=new Map<number,number[]>()
   for(const [i,f] of this.fog){
     if(viewers&&!viewers.includes(i))continue
     const s=this.players[i]
     let mask=0
     const sources=this.players.filter((p,j)=>{
       if(!this.friendly(i,j)||p.capital!.removed)return false
       mask|=1<<j
       return true
     })
     this.reveal(sources,f.map,f.lit,f.survey,litBySources.get(mask))
     litBySources.set(mask,f.lit)
     if(this.seats[i].bot){
       for(const [seat,p] of this.players.entries()){
         if(this.friendly(s.owner!,seat)||this.lost.has(seat)||s.scouted.some(t=>t.seat===seat))continue
         const h=p.capital!
         if(!h.removed&&this.sees(s,h))s.scouted.push({seat,x:h.x,z:h.z})
       }
     }
   }
 }
 // Search public lanes, never the match's shuffled starts. Only change course
 // once a lane has been explored, or after a long stall.
 private explore(s:Settlement){
   const h=s.capital!,step=huge?110:76,mask=this.fog.get(s.owner!)!.map
   const lanes=[0,-.5,.5,-1.5,1.5].map(n=>n*step).sort((a,b)=>Math.abs(a-h.z)-Math.abs(b-h.z))
   const points=[-1,1].flatMap(k=>lanes.flatMap(z=>[0,-18,18].map(offset=>({
     x:k*Math.sign(h.x)*(Math.abs(h.x)+offset),z
   }))))
   const start=Math.floor(s.time/150)%points.length
   for(let i=0;i<points.length;i++){
     const p=points[(start+i)%points.length]
     if(inside(p)&&!mask[cell(p.x,p.z)]&&bank(p.x,p.z)>2)return p
   }
   return points[start]
 }
 sees(side:Settlement,p:Point){return this.fog.get(side.owner!)!.map[cell(p.x,p.z)]===2}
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
   if(action==='accept'||action==='break')this.refreshSight([i,j])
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
   const before=this.lost.size
   for(const [i,s] of this.players.entries())if(s.capital!.removed&&!this.lost.has(i)){
     this.lost.add(i);s.units=[];this.shells=this.shells.filter(b=>b.owner!==i)
     for(let j=0;j<this.players.length;j++)if(this.seats[i].team!==this.seats[j].team)
       this.relations[i][j]=this.relations[j][i]='enemy'
     for(const b of s.buildings)b.removed=true
     s.paths.buildings(s.structures)
     this.blue.tell(this.seats[i].name+' 已出局')
   }
   if(before!==this.lost.size)this.refreshSight()
   const left=this.players.filter(p=>!p.capital!.removed)
   if(!left.length)this.winner='draw'
   else if(left.every(p=>p.team===left[0].team)){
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
   wildlifeStep(this.wolves,this.players,dt)
   if(++this.frame%5===0){
     this.refreshSight()
     this.beginCombat()
     for(const s of this.players){
       if(s.capital!.removed)continue
       const foes=this.players.filter(f=>!this.friendly(s.owner!,f.owner!)&&!f.capital!.removed)
       if(foes.length)this.combat(s,foes[0],foes,t=>this.sees(s,t))
       else if(this.shells.length)this.shells=this.shells.filter(b=>b.owner!==s.owner||b.land>s.time+1e-7)
     }
     this.resolveCombat(this.players)
     this.eliminate()
   }
 }
 private bot(s:Settlement){
   s.autoReseed=true
   const h=s.capital!,workers=s.active.filter(u=>u.role==='worker')
   const idle=workers.filter(u=>u.job==='idle'),force=s.active.filter(u=>!civilian(u.role)&&!vessel(u.role))
   const camp=s.buildings.find(b=>b.kind==='barracks'),house=s.buildings.find(b=>b.kind==='house')
   const project=s.buildings.find(b=>b.progress<1)
   const known=s.scouted.filter(t=>!this.lost.has(t.seat)).sort((a,b)=>dist(a,h)-dist(b,h))[0]
   const victim=known??this.explore(s)
   const overseas=islands&&s.paths.across(h,victim)
   // Build the two age prerequisites only after the first landing force
   // has a transport. Allow the island bot to field more than a single tier.
   const navyReady=overseas&&s.units.some(u=>u.role==='transport')&&workers.length>=7
   const school=navyReady&&s.stock[1]>185?(
     s.age===2?['range','smith'] as const:s.age===3?['academy','workshop'] as const:[]
   ).find(k=>!s.buildings.some(b=>b.kind===k)):undefined
   const kind=!camp?'barracks':!house||s.units.length+2>=s.capacity&&s.capacity<100?'house':school
   const builder=idle[0]||workers.find(u=>u.job!=='build')
   if(project&&idle.length&&!workers.some(u=>u.target===project.id))s.orders([idle.shift()!],project,project)
   if(!project&&kind&&builder&&!s.short(catalogue[kind].cost)){
     outer:for(let i=-12;i<=12;i+=2)for(let j=11;j>=-10;j-=2)
       if(s.vacant(kind,h.x+i,h.z+j)&&s.build(kind,h.x+i,h.z+j,0,[builder]))break outer
   }
   if(overseas){
     const port=s.buildings.find(b=>b.kind==='dock')
     if(!port&&!project&&!kind&&builder)buildPort(s,h,builder)
     if(port?.progress===1){
       trainTransport(s,port)
       const contacts=this.players.filter(p=>!this.friendly(s.owner!,p.owner!))
         .flatMap(p=>p.active.filter(u=>vessel(u.role)&&this.sees(s,u)))
       navy(s,port,h,victim,contacts,s.age===4?6:s.age===3?5:3)
     }
     if(navyReady&&s.age<4&&!h.upgrade&&!h.queue)s.startUpgrade(h)
   }
   if(!h.queue&&workers.length<10)s.recruit(h,'worker')
   // Avoid spending the food for the next age on replacement landing parties.
   const reserve=overseas&&navyReady&&s.age<4&&!h.upgrade&&s.time>315
   if(camp?.progress===1&&!camp.queue&&force.length<(overseas?8:30)&&workers.length>=5&&
      (!reserve||s.stock[0]>[0,260,420,660][s.age]))s.recruit(camp,'guard')
   // Switch the stone miner after the imperial reserve is full. Never
   // interrupt carrying, construction or an active delivery.
   const miner=workers[5]
   if(overseas&&miner&&miner.job==='collect'&&!miner.load&&s.stock[3]>=180&&s.site(miner.target)?.kind==='rock'){
     s.stop(miner);idle.push(miner)
   }
   for(const u of idle)if(u.job==='idle'){
     const resource=s.nearby(u,48).filter(b=>isSource(b)&&!b.building&&b.kind!=='fish'&&this.sees(s,b))
     const index=workers.indexOf(u),preferred=index%5
     const want=(b:Site)=>overseas&&index===5&&s.stock[3]<150?'rock'===b.kind:
       preferred===0?'gold'===b.kind:preferred===1||overseas&&preferred===2?'tree'===b.kind:['sheep','berry','deer'].includes(b.kind)
     const targets=resource.filter(want).sort((a,b)=>dist(u,a)-dist(u,b))
     if(targets.length)s.collect(u,targets[0])
     else if(overseas&&resource.length)s.collect(u,resource.sort((a,b)=>dist(u,a)-dist(u,b))[0])
   }
   if(overseas)expedition(s,h,victim,force.length>=4?force.length:0)
   else if(force.length>=4&&this.frame%600<60)s.orders(force,victim,undefined,'advance')
   else if(!known&&!overseas){
     const scout=force.find(u=>u.role==='scout'&&u.job==='idle'&&!u.command&&!u.chasing)
     if(scout)s.orders([scout],victim,undefined,'move')
   }
 }
 // Recheck every order in the sender's simulation context, never the viewer's.
 apply(i:number,c:Cmd){
   const s=this.players[i]
   if(!s||s.capital!.removed||this.winner||!c||typeof c.op!=='string')return
   if(c.op==='tribute'){
     const j=c.target!,to=this.players[j],k=products.indexOf(c.key??'')
     if(!Number.isSafeInteger(j)||!to||to===s||to.capital!.removed||!this.friendly(i,j)||k<0||s.stock[k]<50){
       s.tell('赠送失败，请检查盟约和库存');return
     }
     s.stock[k]-=50;to.stock[k]+=50
     s.tell('已赠送 50 '+names[k]);to.tell('收到援助 50 '+names[k]);return
   }
   if(c.op==='alliance'){
     if(c.target!==undefined)this.alliance(i,c.target,c.key||'')
     return
   }
   const picked=new Set(Array.isArray(c.ids)?c.ids.slice(0,200):[])
   const group=s.active.filter(u=>picked.has(u.id)),key=c.key||''
   const target=Number.isSafeInteger(c.target)?c.target!:0,b=c.op==='orders'?s.orderTarget(target):s.site(target)
   const visible=(p:Point)=>this.sees(s,p)
   const rot=c.n??0,append=c.append===true
   if(c.op==='resign'){s.capital!.removed=true;this.eliminate();return}
   if(c.op==='formation'&&has(formations,key)){s.setFormation(key as Formation,group);return}
   if(group.length&&c.op==='retreat'&&(key==='on'||key==='off')){s.setRetreat(group,key==='on');return}
   if(group.length&&c.op==='stance'&&has(stances,key)){s.setStance(group,key as Stance);return}
   if(group.length&&(c.op==='guard'||c.op==='follow')){
     if(Array.isArray(c.targets)&&c.targets.length<=200&&c.targets.every(Number.isSafeInteger))s.link(group,c.op,c.targets)
     return
   }
   if(c.op==='cancelNext'){s.cancelNext(group);return}
   // A targeted build reuses an existing camp. A stale target must never
   // fall back to buying a new structure at full cost.
   if(c.op==='build'&&target){
     if(b&&b.kind===key&&s.camp(b)&&inside(c.p)&&visible(c.p)&&Number.isInteger(rot)&&rot>=0&&rot<4)
       s.relocate(b,c.p.x,c.p.z,rot)
     return
   }
   if(group.length){
     if(c.op==='attack'){
       const t=b||this.players.flatMap(p=>p.active).find(u=>u.id===target)||this.wildlife.find(w=>w.id===target)
       if(!t||!isWolf(t)&&(t.owner===undefined||this.friendly(i,t.owner))||!visible(t)||('kind'in t&&!t.building)){s.orderFailed('目标不可攻击');return}
       const force=group.filter(u=>!tooClose(u,t)&&canEngage(s,u,t))
       if(!force.length){
         const near=group.filter(u=>canEngage(s,u,t)&&tooClose(u,t))
         for(const u of near)s.events.unreachable(u,s.time,'OUT_OF_RANGE',t.id)
         s.orderFailed(near.length?'目标太近，请先后撤':'目标不可攻击')
         return
       }
       for(const u of force){s.resetOrders(u);u.command=t.id}
       if(force.length)s.escort(group,force[0])
       return
     }
     if(c.op==='orders'&&inside(c.p)&&['move','advance','patrol','enter','defend'].includes(key)){
       if(target&&(!b||b.building&&!s.owns(b)||!this.fog.get(s.owner!)!.map[cell(b.x,b.z)])){s.orderFailed('排队指令无法执行');return}
       s.orders(group,c.p,b,key as Mode,append);return
     }
     if(c.op==='build'&&inside(c.p)&&s.explored!(c.p)&&has(catalogue,key)&&Number.isFinite(rot)&&Math.abs(rot)<=4){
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
     if(friend&&c.op==='board')s.board(group,friend)
     if(friend&&c.op==='escort')s.escort(group,friend)
   }
   if(!b?.building||!s.owns(b))return
   switch(c.op){
     case 'rally':{
       if(!inside(c.p)||!roster(b.kind)||b.progress!==1)break
       const unit=group[0]
       s.setRally(b,unit??c.p,unit);break
     }
     case 'cancel':s.cancel(b);break
     case 'release':s.release(b);break
     case 'setAutoReseed':if(key==='on'||key==='off')s.setAutoReseed(b,key==='on');break
     case 'toggleGate':s.toggleGate(b);break
     case 'startUpgrade':s.startUpgrade(b);break
     case 'cancelUpgrade':s.cancelUpgrade(b,key?Number(key):undefined);break
     case 'startTopic':if(byId.has(key))s.startTopic(b,key);break
     case 'study':if(has(roles,key))s.study(b,key as Role);break
     case 'recruit':if(has(roles,key))s.recruit(b,key as Role,append?5:rot+1);break
     case 'undoTraining':s.undoTraining(b,key?Number(key):undefined);break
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
       return comparisonValue(n)
     })
     for(let i=0;i<v.length;i++)mix(v.charCodeAt(i))
   }
   add([this.frame,this.winningTeam,this.blue.sites.length,this.blue.market.base,this.relations,this.shells,this.wolves])
   for(const s of this.players)add([s.scouted,s.civilization,s.age,s.stock,s.marches,s.nextId,s.autoReseed,s.formation,s.research,s.promotions,[...s.learned],s.units])
   for(const s of this.blue.sites)if(s.building||s.removed||s.amount!==s.max||s.struck)add(s)
   for(const f of this.fog.values()){
     for(const k of f.lit)mix(k)
     for(const [id,amount] of f.survey.stock){mix(id);mix(amount)}
   }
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
 buildWall(key:Kind,p:Point,q:Point,_n:number,g:Person[],append=false,_visible?:(p:Point)=>boolean){
   return this.send({op:'wall',key,p:at(p),q:at(q),n:0,ids:ids(g),append})
 }
 groupAction(op:'stop'|'hold'|'deposit'|'unload',g:Person[]){this.send({op,ids:ids(g)})}
 setRally(b:Site,p:Point,u?:Person){this.send({op:'rally',target:b.id,p:at(p),ids:u?[u.id]:undefined})}
 setFormation(key:Formation,g:Person[]=[]){this.send({op:'formation',key,ids:ids(g)})}
 tribute(target:number,key:string){return this.send({op:'tribute',target,key})}
 setRetreat(g:Person[],on:boolean){this.send({op:'retreat',key:on?'on':'off',ids:ids(g)})}
 setStance(g:Person[],key:Stance){this.send({op:'stance',key,ids:ids(g)})}
 link(g:Person[],op:Link,targets:number[]){return this.send({op,targets,ids:ids(g)})}
 cancelNext(g:Person[]){return this.send({op:'cancelNext',ids:ids(g)})}
 setAutoReseed(b:Site,on:boolean){return this.send({op:'setAutoReseed',target:b.id,key:on?'on':'off'})}
 toggleGate(b:Site){return this.send({op:'toggleGate',target:b.id})}
 startUpgrade(b:Site){return this.send({op:'startUpgrade',target:b.id})}
 cancelUpgrade(b:Site,ticket?:number){return this.send({op:'cancelUpgrade',target:b.id,...(ticket!==undefined&&{key:String(ticket)})})}
 cancel(b:Site){return this.send({op:'cancel',target:b.id})}
 release(b:Site){return this.send({op:'release',target:b.id})}
 undoTraining(b:Site,ticket?:number){return this.send({op:'undoTraining',target:b.id,...(ticket!==undefined&&{key:String(ticket)})})}
 recruit(b:Site,key:Role,batch:boolean|number=false){
   const count=typeof batch==='boolean'?(batch?5:1):batch
   if(!Number.isInteger(count)||count<1||count>5)return false
   // Keep Shift's existing encoding. n counts extra recruits within the wire limit.
   return this.send({op:'recruit',key,target:b.id,append:count===5,...(count>1&&count<5?{n:count-1}:{})})
 }
 study(b:Site,key:Role){return this.send({op:'study',key,target:b.id})}
 startTopic(b:Site,key:string){return this.send({op:'startTopic',key,target:b.id})}
 trade(b:Site,n:number,append:boolean){return this.send({op:'trade',target:b.id,n,append})}
}
export function attack(d:Duel,g:Person[],t:Target){
 return (ports.get(d.blue)??d).attack(g,t)
}
