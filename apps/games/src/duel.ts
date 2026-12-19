import {engine,leash} from './marches'
import {Wolf,populate,alive,isWolf,wildlifeStep,wound,clear as clearBite} from './wildlife'
import {stanceOf} from './tactics'
import {surface} from './map';
import {specializes,textOf} from './civilizations';
import {planned} from './walls';
import {Settlement,Site,Person,Role,Kind,Point,roles,catalogue,home,gap,dist,isSource,Source,barrier,buildingHealth,roster} from './settlement';

import {armor,power,buildingDamage,reach,rangedHit,shoots} from './ratings';
import {researchCost,researchHome} from './progression';
import {topics,grade,subjectId} from './technology';
export type Target=Site|Person;
import {buildPort,trainTransport,expedition,navy} from './island-ai';
import {grand,huge,islands,eastern,visionWidth} from './scale';
export const buildingRange=(kind:string,level:number)=>kind==='castle'?8:kind==='watch'?5+level:kind==='hall'?5:0
export const east=eastern;
export const span=visionWidth;
export const cell=(x:number,z:number)=>Math.floor(x+span/2)+span*Math.floor(z+span/2);
export function maximum(t:Target){
 if('role' in t)return roles[t.role].hp+12*(t.rank||0)+(t.hpBonus||0);
 return buildingHealth(t)
}
export function health(t:Target){
 const base=maximum(t)*('role'in t||t.gateBase||t.reseeding?1:t.progress);
 return Math.max(0,Math.ceil(base-(t.damage||0)))
}
export const difficulties=['简单','普通','困难'];
import {bridgeApproach,boltLine,dismount,scaleable} from './siege'
import {boltMinRange,boltSecondary,vehicle,bridgeSeconds,petardRadius,trebuchetTicks,trebuchetMinRange,available,matchup,vessel,warship,blastRadius,civilian,trainer,wheeled} from './roster';
export function impact(attacker:Role,target:Target){
 const spec=roles[attacker];
 if('kind'in target)return spec.structure;
 return matchup(attacker,target.role)
}
// Only living soldiers of this player count. Re-evaluate on impact so a
// casualty, a new order or boarding a ship breaks the line immediately.
export function shieldLine(side:Settlement,u:Person){
 const rule=side.traits.shieldLine;
 if(!rule||stanceOf(u)!=='stand'||u.shelter||roles[u.role].family!=='foot'||health(u)<=0)return 0;
 let n=1;
 for(const v of side.units){
   if(v===u||stanceOf(v)!=='stand'||v.shelter||roles[v.role].family!=='foot'||health(v)<=0||dist(u,v)>rule.radius)continue;
   if(++n>=rule.minimum)return rule.armor
 }
 return 0
}
// Compare terrain (including bridge decks), never animated meshes or the camera.
export const altitude=(p:Point)=>Math.round(surface(p.x,p.z)*100);
export function downhill(side:Settlement,u:Person,t:Target){
 const rule=side.traits.highGround;
 if(!rule||roles[u.role].family!=='ranged'||!('role'in t)||vessel(t.role))return 0;
 return altitude(u)-altitude(t)>=Math.round(rule.height*100)?rule.power:0
}
export function hitValue(side:Settlement,u:Person,t:Target){
 if('kind'in t)return buildingDamage(side,u.role,u.rank,u.role==='siege'?side.garrison(u).length:0)*(u.role==='petard'&&barrier(t.kind)?2:1);
 const base=power(side,u.role,u.rank)*impact(u.role,t);
 return base+downhill(side,u,t)+(t.moving&&shoots(u.role)&&side.learned.has('aim1')?2:0)
}
const distance=(u:Point,t:Target)=>'kind'in t?gap(u,t):dist(u,t);
export const tooClose=(u:Person,t:Target)=>u.role==='trebuchet'?distance(u,t)<trebuchetMinRange:u.role==='ballista'&&distance(u,t)<boltMinRange;
export function canEngage(side:Settlement,u:Person,t:Target){
 if(u.shelter)return false
 if(u.role==='siegetower')return scaleable(t)&&side.garrison(u).length>0
 if(u.role==='petard')return 'kind'in t&&t.building&&!planned(t)
 return roles[u.role].power>0||u.role==='worker'&&isWolf(t)
}
const hasFallen=(t:Target)=>('kind'in t&&t.removed)||health(t)<=0;

// The opening plan trains four villagers before advancing. Leave time
// for the range and its archers before the first normal-difficulty raid.
const openingTime=4*roles.worker.time+researchCost('hall',1).time;
const firstRaid=(difficulty:number)=>openingTime+[305,190,115][difficulty];
// Only the cannon has a delayed hit. Store data, never object references or
// camera-dependent positions. The projectile remains live after its ship sinks.
export type Shell=Point&{owner:number,land:number,radius:number,damage:number};
export type SeaFX='flame'|'blast'|'impact';
// Natural deposits never move or regrow. A missing entry on an explored
// tile means untouched stock. Store only departures from that baseline.
export class Survey{
 readonly stock=new Map<number,number>()
 private frozen=new WeakMap<Site,Site>()
 record(s:Site){
   const amount=s.removed?0:s.amount
   if(amount!==s.max)this.stock.set(s.id,amount)
   else this.stock.delete(s.id)
   this.frozen.delete(s)
 }
 recall(s:Site){
   const amount=this.stock.get(s.id)??s.max
   if(!amount)return undefined
   let copy=this.frozen.get(s)
   if(!copy){
     // Whitelist static geometry. Never copy live harvest/animation fields.
     const {id,kind,x,z,w,d,treeIndex,max}=s
     copy={id,kind,x,z,w,d,treeIndex,max,amount,building:false,level:1,progress:1,rotation:0,
       removed:false,queue:0,training:0,ready:0,fallen:0,
       struck:(kind==='sheep'||kind==='deer')&&amount<max?-2:undefined}
     this.frozen.set(s,copy)
   }
   return copy
 }
}
type Hit={side:Settlement,opponent:Settlement,t:Target,amount:number,source?:Target|Shell}
export class Duel{
 shells:Shell[]=[];
 // Attribution is local telemetry, outside the lockstep shell/checkpoint state.
 private guns?:WeakMap<Shell,number>;
 onSea?:(kind:SeaFX,p:Point,time:number,radius:number,target?:Point)=>void;
 onShot?:(a:Target,b:Target,time:number,flight?:number)=>void;
 difficulty=1;
 setDifficulty(n:number){
   if(![0,1,2].includes(n))return;
   this.difficulty=n;
   if(!this.raid)this.nextRaid=firstRaid(n)
 }
 red:Settlement;winner:''|'blue'|'red'|'draw'='';
 nextRaid=firstRaid(this.difficulty);raid=0;nextPlan=0;nextFight=0;
 onSight?:()=>void
 sight=new Uint8Array(span*span);revision=0;
 private lit:number[]=[];
 protected survey=new Survey()
 // Shared by all teams. Index stationary sites once, then sample only the
 // cells that have just gone dark, without scanning forests each tick.
 private deposits=new Map<number,Site[]>()
 private indexed=0
 private previous:number[]=[]
 observed(s:Site,map=this.sight,survey=this.survey){
   if(s.deferred&&this.blue.owns(s))return s
   const light=map[cell(s.x,s.z)]
   if(light===2)return s
   if(!light||s.building)return undefined
   return survey.recall(s)
 }
 private remember(map:Uint8Array,survey:Survey){
   const sites=this.blue.sites
   while(this.indexed<sites.length){
     const s=sites[this.indexed++]
     if(s.building)continue
     const k=cell(s.x,s.z),list=this.deposits.get(k)
     if(list)list.push(s)
     else this.deposits.set(k,[s])
   }
   for(const k of this.previous)if(map[k]===1){
     const list=this.deposits.get(k)
     if(list)for(const s of list)survey.record(s)
   }
 }
 wolves:Wolf[]=[]
 get wildlife(){return this.wolves.filter(alive)}
 get otherUnits(){return [...this.red.units,...this.wildlife]}
 get otherBuildings(){return this.red.buildings}
 sideFor(t:Target){return t.owner!==undefined?this.blue.players![t.owner]:t.enemy?this.red:this.blue}
 ally(t:Target,side=this.blue){return t.team!==undefined&&t.team===side.team&&t.owner!==side.owner}
 constructor(public blue:Settlement,saved?:string,readonly practice=false,network=false){
   if(network){this.red=blue;return}
   const red=this.red=new Settlement(saved,blue);
   if(practice){
     this.sight.fill(2);this.nextPlan=Infinity;
     return
   }
   if(saved){
     const d=JSON.parse(saved).duel;
     blue.paths.enableWildlife(blue.structures)
     this.wolves=d.wolves??populate(blue,[home,east])
     this.shells=d.shells??[];
     this.difficulty=d.difficulty??1;this.nextRaid=d.nextRaid;this.raid=d.raid;this.winner=d.winner;
     if(!this.raid&&this.nextRaid===[355,240,165][this.difficulty])this.nextRaid=firstRaid(this.difficulty);
     if(huge){
       for(let i=0;i<d.explored.length;i+=2)this.sight.fill(1,d.explored[i],d.explored[i+1])
     }else for(const i of d.explored)this.sight[i]=1;
     if(d.survey)for(const [id,n] of d.survey)this.survey.stock.set(id,n)
     // Legacy saves had no historical record. Freeze the map they showed.
     else for(const s of blue.sites)if(!s.building&&this.known(s))this.survey.record(s)
   }else{
     red.add('hall',east.x,east.z,7.7,6.4,true);
     for(let i=0;i<3;i++)red.spawn('worker',east.x-2+1.6*i,east.z+3.9);
     red.spawn('scout',east.x+4.8,east.z+2);
     for(const x of [-3,-1.7,-.4,1,2.45])red.add('sheep',east.x+x,east.z-5,1,.9);
     red.paths.buildings(red.structures)
     this.wolves=populate(blue,[home,east])
   }
   this.reveal()
   blue.observe=s=>this.observed(s)
   blue.canSee=p=>this.visible(p)
   blue.explored=p=>this.known(p)
 }
 snapshot(){
   const {age,stock,delivered,nextId,research,promotions}=this.red;
   const units=this.red.snapshotUnits();
   const explored:number[]=[];
   if(huge){
     for(let i=0;i<this.sight.length;i++){
       if(!this.sight[i])continue;
       const start=i;while(this.sight[i])i++;
       explored.push(start,i)
     }
   }else this.sight.forEach((x,i)=>{if(x)explored.push(i)});
   return {survey:[...this.survey.stock],difficulty:this.difficulty,wolves:this.wolves,shells:this.shells,red:{trebuchetTicks,autoReseed:this.red.autoReseed,stats:this.red.events.stats(),marches:this.red.marches,civilization:this.red.civilization,age,units,stock,delivered,nextId,research,promotions,learned:[...this.red.learned]},explored,winner:this.winner,nextRaid:this.nextRaid,raid:this.raid}
 }
 visible(p:Point){return this.sight[cell(p.x,p.z)]===2}
 known(p:Point){return !!this.sight[cell(p.x,p.z)]}
 protected reveal(sides=[this.blue],map=this.sight,lit=this.lit,survey=this.survey,shared?:number[]){
   this.previous.length=0
   for(const i of lit){map[i]=1;this.previous.push(i)}
   lit.length=0;
   if(shared){
     for(const i of shared){map[i]=2;lit.push(i)}
   }else for(const side of sides)for(const p of [...side.active,...side.buildings]){
     if('kind'in p&&planned(p))continue;
     const extra='kind'in p&&p.progress===1&&(p.kind==='watch'||p.kind==='castle')&&side.learned.has('watch1')?3:0;
     const r=extra+('kind'in p?grade(side.learned,'sight')*3:0)+('kind'in p?p.kind==='hall'?17:p.kind==='watch'&&p.progress===1?16+2*p.level:p.kind==='castle'?14:8:p.role==='trebuchet'?20:p.role==='cannonship'?15:p.role==='scout'?15:p.role==='tower'?17:p.role==='colossus'?8:9);
     for(let z=Math.max(-span/2,Math.floor(p.z-r));z<=Math.min(span/2-1,p.z+r);z++)
      for(let x=Math.max(-span/2,Math.floor(p.x-r));x<=Math.min(span/2-1,p.x+r);x++)
       if((x+.5-p.x)**2+(z+.5-p.z)**2<=r*r){
         const idx=cell(x,z);
         if(map[idx]!==2){map[idx]=2;lit.push(idx)}
       }
   }
   this.remember(map,survey)
   this.revision++
   if(map===this.sight)this.onSight?.()
 }
 attackBlocker(group:Person[],target:Target){
   if(this.ally(target))return '友方不可攻击';
   if(!target.enemy||!this.visible(target)||hasFallen(target))return '目标不可攻击';
   if(group.length&&group.every(u=>u.role==='siegetower')){
     if(!scaleable(target))return '请指定敌方已完工的木墙或石墙'
     if(!group.some(u=>this.blue.garrison(u).length))return '请先让步兵或步射手登上攻城塔'
   }
   if(group.length&&group.every(u=>u.role==='petard')&&'role'in target)return '爆破兵只能指定敌方建筑'
   if(!group.some(u=>!u.enemy&&canEngage(this.blue,u,target)))return '请选择可作战的部队';
   return group.some(u=>!u.enemy&&canEngage(this.blue,u,target)&&!tooClose(u,target))?'':group.some(u=>u.role==='ballista')?'目标太近，请先把弩炮后撤':'目标太近，请先把巨型投石机后撤'
 }
 attack(group:Person[],target:Target){
   const reason=this.attackBlocker(group,target);
   if(reason){this.blue.tell(reason);return false}
   const force=group.filter(u=>!u.enemy&&canEngage(this.blue,u,target)&&!tooClose(u,target));
   for(const u of force){this.blue.resetOrders(u);u.command=target.id}
   this.blue.escort(group,force[0])
   return true
 }
 private construct(k:Kind,worker:Person){
   const a=this.red;
   if(a.short(catalogue[k].cost))return;
   for(let r=5;r<=18;r++){
     for(let j=-r;j<=r;j++)for(const [dx,dz] of [[r,j],[j,-r],[-r,j],[j,r]]){
       const x=east.x+dx,z=east.z+dz;
       if(x<7||!a.vacant(k,x,z))continue;
       if(a.build(k,x,z,0,[worker]))return;
     }
   }
 }
 // Respond to observed local pressure and diversify the standing force.
 private enlist(camps:Site[],soldiers:Person[],threat:Person[],preferred:Kind){
   const a=this.red;
   const options=camps.flatMap(b=>available(b.kind,a.age,a.civilization).filter(r=>r!=='siegetower'&&r!=='petard'&&!civilian(r)&&!a.short(a.fee(r))).map(r=>{
     const spec=roles[r];
     const matches=threat.reduce((v,t)=>v+impact(r,t)-1,0);
     const count=soldiers.filter(u=>u.role===r).length;
     const aid=spec.family==='support';
     const value=aid?(count||soldiers.length<5?-12:r==='healer'?3:1.65):
      (spec.civilization?2:specializes(a.pack,spec.family) ? .8 : 0)+(preferred===b.kind?1.4:0)+Math.min(7,2*matches)+.5*a.rank(r)
       +.25*(spec.age-1)-1.2*count+(spec.family==='engine'&&threat.length?-1.8:0);
     return {b,r,value}
   }));
   options.sort((p,q)=>q.value-p.value);
   if(options.length)a.recruit(options[0].b,options[0].r)
 }
 private govern(){
   const a=this.red,town=a.buildings,hall=town.find(s=>s.kind==='hall');
   if(!hall)return;
   const workers=a.active.filter(u=>u.role==='worker'),soldiers=a.active.filter(u=>!civilian(u.role)&&!vessel(u.role));
   const threat=this.blue.active.filter(u=>!civilian(u.role)&&dist(u,east)<18);
   const counts=(family:string)=>threat.filter(u=>roles[u.role].family===family).length;
   const counter=counts('horse')>counts('foot')?'barracks':counts('ranged')+counts('engine')>counts('foot')?'stable':'range';
   const damaged=town.find(s=>s.damage&&s.progress===1);
   const has=(k:Kind)=>town.some(b=>b.kind===k);
   const fortify=threat.length>=2&&this.difficulty>0;
   // Open with a pair of archers. A threat at home overrides this plan.
   const archery=a.age===2&&!this.raid&&!threat.length&&soldiers.filter(u=>u.role==='ranger').length<2;
   a.autoReseed=true
   const barracks=town.find(s=>s.kind==='barracks'),farm=town.find(s=>s.kind==='field');
   const house=town.find(s=>s.kind==='house'),unfinished=town.find(s=>s.progress<1);
   const builder=workers.find(u=>u.job==='idle')||workers.find(u=>u.job!=='build'&&u.job!=='store'&&u.job!=='repair');
   if(builder){
     if(unfinished){
       if(!workers.some(u=>u.target===unfinished.id))a.orders([builder],unfinished,unfinished);
     }else if(damaged&&a.stock[1]&&this.difficulty===2&&!workers.some(u=>u.target===damaged.id))a.orders([builder],damaged,damaged);
     else if(!house||a.units.length+a.reserved>=a.capacity-1&&a.capacity<27)this.construct('house',builder);
     else if(!barracks)this.construct('barracks',builder);
     else if(!has('mill'))this.construct('mill',builder);
     else if(!farm)this.construct('field',builder);
     else if(islands&&!has('dock'))buildPort(a,hall,builder);
     else if(fortify&&!has('watch'))this.construct('watch',builder);
     else if(archery&&!has('range'))this.construct('range',builder);
     else if(a.age>=2&&!has('market')&&(!archery||a.stock[1]>=155))this.construct('market',builder);
     else if(a.age>=2&&!has(counter))this.construct(counter,builder);
     else if(a.age>=3&&!has('academy'))this.construct('academy',builder);
     else if(a.age>=2&&!archery&&this.difficulty>0&&!has('stable'))this.construct('stable',builder);
     else if(a.age>=3&&!has('smith'))this.construct('smith',builder);
     else if(a.age>=3&&!has('workshop'))this.construct('workshop',builder);
     else if(a.age>=2&&!archery&&this.difficulty>0&&!has('smith'))this.construct('smith',builder);
     else if(a.age>=3&&this.difficulty>0&&!has('monastery')&&a.stock[2]>=100)this.construct('monastery',builder);
     else if(a.age>=3&&a.stock[3]>=260&&!has('castle'))this.construct('castle',builder);
   }
   const port=town.find(s=>s.kind==='dock'&&s.progress===1);
   const needTransport=islands&&port&&trainTransport(a,port);
   if(port){
     if(!needTransport&&!port.queue&&!port.upgrade&&a.stock[1]>120&&!a.units.some(u=>u.role==='fishing'))a.recruit(port,'fishing');
     const scouts=[port,...a.active.filter(u=>vessel(u.role))];
     const contacts=this.blue.active.filter(u=>vessel(u.role)&&scouts.some(s=>dist(s,u)<9));
     navy(a,port,hall,this.blue.sites[0],contacts,[2,4,6][this.difficulty]+a.age-2)
   }
   if(!hall.queue&&!hall.upgrade&&workers.length<[7,9,12][this.difficulty])a.recruit(hall);
   if(a.age<4&&!hall.upgrade&&workers.length>=7)a.startUpgrade(hall);
   for(const s of [house,barracks,farm,...town.filter(b=>['range','stable','workshop','castle'].includes(b.kind)&&a.stock[1]>155)]){
     if(!s||s.upgrade||s.progress<1||s.level>=a.age||fortify&&s.kind===counter)continue;
     const home=researchHome(s.kind);
     if(!home)a.startUpgrade(s);
     else{
       const lab=town.find(b=>b.kind===home&&b.progress===1&&!a.workload(b));
       if(lab)a.startTopic(lab,subjectId(s.kind as Kind,s.level+1))
     }
   }
   const preferred=fortify?counter:a.age>=3&&soldiers.length%5===3?'workshop':soldiers.length%4===2?'stable':soldiers.length%3===0?'range':'barracks';
   const camps=town.filter(b=>b.progress===1&&b.kind!=='hall'&&b.kind!=='market'&&b.kind!=='dock'&&roster(b.kind)&&!b.upgrade&&!b.queue);
   // Keep enough food for the first age once a small guard is in place.
   const reserveFood=a.age===1&&!fortify&&soldiers.length>=5;
   if(archery){
     const range=camps.find(b=>b.kind==='range');
     if(range)a.recruit(range,'ranger')
   }else if(!reserveFood&&soldiers.length<[2,4,7][this.difficulty]+a.age*2)this.enlist(camps,soldiers,threat,preferred);
   if(a.age>=3&&a.stock[1]>135&&a.stock[2]>120){
     for(const u of soldiers){
       const lab=camps.find(b=>b.kind===trainer[u.role]&&!b.queue);
       if(lab&&!a.studyBlocker(lab,u.role)){a.study(lab,u.role);break}
     }
   }
   if(this.difficulty>0&&a.age>=2&&a.stock[1]>130){
     for(const b of town){
       if(b.upgrade||b.queue||b.progress<1||b.kind==='hall'&&a.age<3)continue;
       const plan=topics.find(t=>t.kind===b.kind&&
         (t.kind!=='smith'||soldiers.some(u=>t.id.startsWith(roles[u.role].family)))&&
         a.stock.every((n,i)=>!t.cost[i]||n>=t.cost[i]+[80,75,35,0][i])&&!a.topicBlocker(t,b));
       if(plan){a.startTopic(b,plan.id);break}
     }
   }
   // Reassign at the depot, so that a change of job never discards a load.
   const targets:Source[]=['sheep','tree','sheep','gold','tree','field','rock','gold','field'];
   for(const [i,u] of workers.entries()){
     if(u.job==='idle'&&u.load)a.deposit(u);
     if(u.job==='build'||u.job==='store'||u.job==='repair'||u.load)continue;
     let kind=targets[i%targets.length];
     if(kind==='rock'&&a.stock[3]>(a.age>=3&&!has('castle')?360:240)||kind==='gold'&&a.stock[2]>360||kind==='tree'&&a.stock[1]>450)kind='field';
     if(u.job==='collect'&&a.site(u.target)?.kind===kind)continue;
     const choices:Source[]=kind==='sheep'||kind==='field'?[kind,'sheep','field','deer','berry']:[kind,'field','sheep'];
     for(const type of choices){
       const node=a.nearby(east,65).filter(s=>s.kind===type&&isSource(s)&&(!s.building||s.enemy)&&s.x>0&&(!grand||dist(east,s)<65))
         .sort((b,c)=>dist(b,east)-dist(c,east))[0];
       if(node&&a.collect(u,node))break;
       // The AI can come back to a spent plot after a wood shortage.
       if(type==='field'&&farm?.progress===1&&!farm.amount&&a.canAutoReseed&&
          !a.short(catalogue.field.cost)&&a.orders([u],farm,farm))break
     }
   }
   const ready=a.time>=this.nextRaid&&soldiers.length>=3&&(!archery||a.time>=this.nextRaid+24);
   if(islands){
     const size=ready?Math.min(this.difficulty+this.raid+2,soldiers.length-(fortify?2:1)):0;
     if(expedition(a,hall,this.blue.sites[0],size)){
       this.raid++;this.nextRaid=a.time+Math.max(60,[165,127,96][this.difficulty]-10*this.raid);
       this.blue.tell(this.red.pack?textOf(this.red.pack).name+' · 敌军出发了，注意防守城镇中心':'东境军队出发了 · 注意防守城镇中心')
     }
     return
   }
   if(ready){
     const goal=this.blue.sites[0];
     this.raid++;this.nextRaid=a.time+Math.max(60,[165,127,96][this.difficulty]-10*this.raid);
     const pool=soldiers.filter(u=>!u.command&&roles[u.role].power);
     if(this.raid===1)pool.sort((a,b)=>Number(b.role==='ranger')-Number(a.role==='ranger'));
     const force=pool.slice(0,Math.min(this.difficulty+this.raid,soldiers.length-(fortify?2:1)));
     for(const u of force){a.resetOrders(u);u.command=goal.id}
     if(force.length>=3)a.escort(soldiers.filter(u=>!u.escort),force[0])
     this.blue.tell(this.red.pack?textOf(this.red.pack).name+' · 敌军出发了，注意防守城镇中心':'东境军队出发了 · 注意防守城镇中心')
   }
 }
 // Gather every team's decisions against the same living targets before
 // applying damage. No queued work survives a combat step or checkpoint.
 private hits?:Map<Target,Hit[]>
 private blasts:Person[]=[]
 protected beginCombat(){this.hits=new Map()}
 private detonate(side:Settlement,u:Person){
   side.events.lost++
   if(this.hits)this.blasts.push(u)
   else u.damage=maximum(u)
 }
 protected resolveCombat(sides:Settlement[]){
   const hits=this.hits!
   this.hits=undefined
   for(const u of this.blasts)u.damage=maximum(u)
   this.blasts.length=0
   for(const [target,group] of hits){
     // One casualty and one credit per target. Break equal contributions
     // deterministically, rotating priority instead of favouring seat one.
     let damage=0,best=group[0],ties=0
     for(const hit of group){
       damage+=hit.amount
       if(hit.amount>best.amount){best=hit;ties=1}
       else if(hit.amount===best.amount&&
         (target.id+Math.round(hit.side.time*4))%++ties===0)best=hit
     }
     this.impact(best,damage)
   }
   for(const s of sides)s.units=s.units.filter(u=>!hasFallen(u))
 }
 private hurt(side:Settlement,opponent:Settlement,t:Target,amount:number,ranged=true,source?:Target|Shell){
   if(!isWolf(t)&&side.players){
     if(side.owns(t)||this.ally(t,side))return;
     opponent=this.sideFor(t)
   }
   if(!isWolf(t)&&'role'in t){
     let protection=0;
     for(const v of opponent.units)if(v.role==='cantor'&&!v.shelter&&!hasFallen(v)&&dist(v,t)<=roles.cantor.reach)
       protection=Math.max(protection,.15+.05*(v.rank||0));
     amount=(amount-armor(opponent,t.role,ranged)-(ranged?shieldLine(opponent,t):0))*(1-protection)
   }
   const hit={side,opponent,t,source,amount:isWolf(t)?amount:Math.max(1,Math.round(amount))}
   if(!this.hits)return this.impact(hit,hit.amount)
   const group=this.hits.get(t)
   if(group)group.push(hit)
   else this.hits.set(t,[hit])
 }
 private impact({side,opponent,t,source}:Hit,damage:number){
   if(hasFallen(t))return
   if(isWolf(t)){wound(t,damage,side.time);return}
   t.damage=(t.damage||0)+damage;t.flash=side.time;
   const down=hasFallen(t)
   opponent.events.hit(t,side.time,down)
   if(down){
     const confirmed=(!side.canSee||side.canSee(t))&&('role'in t?!t.shelter:!planned(t))
     if('role'in t){
       side.events.kills++
       if(confirmed)side.events.confirmedKills++
       if(vehicle(t.role))dismount(opponent,t,undefined,true)
       if(t.role==='transport')for(const passenger of opponent.garrison(t)){
         // Hidden cargo counts only in the final report.
         passenger.damage=maximum(passenger);opponent.events.lost++;side.events.kills++
       }
     }else{
       side.events.razed++
       if(confirmed)side.events.confirmedRazed++
     }
     if(confirmed&&source&&side.events.onDefeat){
       if('land'in source)side.events.onDefeat(t,'cannonship',this.guns?.get(source))
       else side.events.onDefeat(t,'role'in source?source.role:source.kind,source.id)
     }
   }
   if('kind'in t&&hasFallen(t)){
     t.removed=true;t.queue=0;delete t.upgrade;delete t.waiting;delete t.tickets;delete t.line;delete t.paid;
     side.paths.buildings(side.structures);opponent.release(t);
     if(!side.players&&(t===opponent.sites[0]||t===this.redHall))this.winner=this.winner?'draw':side.enemy?'red':'blue'
   }
 }
 protected combat(side:Settlement,opponent:Settlement,foes=[opponent],seen=(t:Target)=>side.enemy||this.visible(t)){
   const allies=side.active,enemies=[...foes.flatMap(p=>p.active),...this.wildlife];
   const buildings=foes.flatMap(p=>p.buildings.filter(b=>!planned(b)));
   const targets:Target[]=[...enemies,...buildings];
   const home=side.capital??side.sites[0]
   if(home&&!side.enemy)for(const e of enemies){
     if(!isWolf(e)&&!civilian(e.role)&&Math.abs(e.x-home.x)<14&&dist(e,home)<14&&seen(e)){
       side.events.spot(e,side.time);break
     }
   }
   const byId=new Map(targets.map(t=>[t.id,t]));
   // Resolve against the current enemy set. A new ally, a dead unit or a
   // passenger can no longer be hit. A ship sailing out of the radius evades.
   const owner=side.owner??Number(side.enemy);
   if(this.shells.length){
     const flying:Shell[]=[];
     for(const shell of this.shells){
       if(shell.owner!==owner||shell.land>side.time+1e-7){flying.push(shell);continue}
       this.onSea?.('impact',shell,side.time,shell.radius);
       for(const t of targets){
         if(hasFallen(t))continue;
         const d=distance(shell,t);
         if(d>shell.radius)continue;
         const scale='kind'in t?roles.cannonship.structure:1;
         this.hurt(side,opponent,t,shell.damage*scale*(1-.55*d/shell.radius),true,shell);
         if(this.winner)break
       }
     }
     this.shells=flying;
     if(this.winner)return
   }
   // Preserve unit order for equal distances. Large buildings can straddle bins.
   const bins=new Map<number,number[]>();
   for(let i=0;i<enemies.length;i++){
     const u=enemies[i],key=Math.floor(u.x/8)+4096*Math.floor(u.z/8);
     if(!bins.has(key))bins.set(key,[]);
     bins.get(key)!.push(i)
   }
   const nearby=(u:Person,r:number)=>{
     if(enemies.length<36)return targets;
     const hits:number[]=[];
     for(let i=Math.floor((u.x-r)/8);i<=Math.floor((u.x+r)/8);i++)
       for(let j=Math.floor((u.z-r)/8);j<=Math.floor((u.z+r)/8);j++){
         const bucket=bins.get(i+4096*j);
         if(bucket)hits.push(...bucket)
       }
     if(!hits.length)return buildings;
     return [...hits.sort((a,b)=>a-b).map(i=>enemies[i]),...buildings]
   };
   for(const s of side.buildings){
     if(s.progress<1||!['watch','castle','hall'].includes(s.kind))continue;
     const n=side.garrison(s).length;
     if(s.kind==='hall'&&!n||side.time-(s.pulse??-2)<1.45)continue;
     let nearest=buildingRange(s.kind,s.level),foe:Person|undefined;
     for(const u of enemies){
       const d=gap(u,s);
       if(!hasFallen(u)&&d<nearest&&(!side.players||seen(u))){nearest=d;foe=u}
     }
     if(foe){s.pulse=side.time;this.onShot?.(s,foe,side.time);this.hurt(side,opponent,foe,(s.kind==='castle'?15:5)+(side.learned.has('watch2')?4:2)*n+2*(s.level-1),true,s)}
   }
   let detonated=false;
   for(const u of allies){
     const spec=roles[u.role];
     // Villagers can be told to hunt a wolf, never a player.
     const hunting=u.role==='worker'&&!!u.command
     if(hunting){
       const animal=byId.get(u.command!)
       if(!isWolf(animal)||!alive(animal)||!seen(animal)){
         delete u.command;delete u.chasing;side.stop(u);continue
       }
     }
     if(u.exitRoute?.length||civilian(u.role)&&!hunting||u.role==='cantor'||hasFallen(u)||u.job==='enter'||u.boarding)continue;
     // One-shot, opt-in order. An explicit order after it fires takes
     // precedence, even while the unit is still below the threshold.
     if(u.retreat&&health(u)*4<=maximum(u)){
       delete u.retreat
       const hall=side.capital??side.buildings.find(b=>b.kind==='hall'&&b.progress===1)
       if(hall&&!hall.removed){
         if(side.task(u,'move',hall)){
           side.clearDirectives(u)
           side.events.onRetreat?.(u)
           continue
         }
       }
       side.orderFailed('撤退路线受阻，保留原指令')
     }
     // Do not abandon incoming infantry to pursue an automatically acquired target.
     if(u.role==='siege'&&!u.command&&side.units.some(p=>p.boarding===u.id))continue
     if(u.role==='healer'){
       if(side.time-(u.strike??-1)<1)continue;
       const patient=allies.filter(v=>v!==u&&!wheeled(v.role)&&!vessel(v.role)&&v.damage&&!hasFallen(v)&&dist(u,v)<=spec.reach)
         .sort((a,b)=>b.damage!-a.damage!)[0];
       if(patient){
         u.strike=side.time;patient.damage=Math.max(0,patient.damage!-8-4*(u.rank||0));
         if(!u.moving)u.angle=Math.atan2(patient.x-u.x,patient.z-u.z)
       }
       continue
     }
     let target=u.command?byId.get(u.command):undefined;
     if(target&&hasFallen(target))target=undefined;
     const manual=u.role==='siegetower'||u.role==='petard'
     if(u.command&&(!target||!seen(target)||manual&&!canEngage(side,u,target))){delete u.command;target=undefined}
     // The original raid order survives the breach, including save/load.
     const raid=!side.players&&u.enemy&&u.command===opponent.sites[0].id
     if(u.breach){
       const wall=raid?byId.get(u.breach):undefined
       if(wall&&!hasFallen(wall)&&'kind'in wall&&barrier(wall.kind))target=wall
       else delete u.breach
     }
     if(manual&&!target){
       if(u.chasing||u.bridgeAt!==undefined){delete u.chasing;side.stop(u)}
       continue
     }
     // An enemy can run inside the blind spot during setup or reload.
     if(target&&tooClose(u,target)){
       if(u.command)side.events.unreachable(u,side.time,'OUT_OF_RANGE',u.command)
       delete u.command;delete u.chasing;side.stop(u);target=undefined
     }
     const stance=stanceOf(u)
     const guard=u.link==='guard'?side.linkTarget(u.leader!):undefined
     const screen=guard&&'role'in guard&&engine(guard)?leash(u,guard):0
     if(guard&&screen&&dist(u,guard)>screen)continue
     if(!target&&(stance==='passive'||u.link==='follow'||u.link==='guard'&&!guard||u.returning)){
       if(u.chasing){delete u.chasing;side.stop(u)}
       continue
     }
     if(!u.command&&!u.march&&!u.chasing&&u.job==='move'&&!guard)continue;
     const range=hunting?1.3:reach(side,u.role);
     const siegePriority=u.role==='trebuchet'||u.role==='siege';
     const search=Math.max(7.4,range+1.1);
     let nearest=search;
     if(!target||!manual&&!hunting&&!side.players&&u.enemy&&!vessel(u.role)&&!u.link&&!u.breach){
       for(const t of nearby(u,nearest)){
         if(hasFallen(t)||!seen(t))continue;
         if(raid&&'kind'in t&&barrier(t.kind))continue;
         const d=distance(u,t);
         if(tooClose(u,t))continue;
         if(!u.command){
           if(stance==='stand'&&d>range)continue
           if(guard&&distance(t,guard)>(screen||(stance==='defensive'?4:7)))continue
           if(u.post&&dist(u.post,t)>Math.max(7,range))continue
           if(!guard&&stance==='defensive'&&dist(u.post??u.anchor??u,t)>range+3)continue
         }
         // A demolition ship will not waste itself on a fishing boat or a
         // shoreline building. Direct attack orders can still target either.
         if(u.role==='demolition'&&(!('role'in t)||!warship(t.role)))continue;
         // A nearby soldier must not lure siege away from a breach. Bound
         // the preference so a ram never chases a building across the map.
         const preference=siegePriority&&'kind'in t&&d<=search?-search-2:
           u.role==='cannonship'&&'kind'in t?-range:
           warship(u.role)&&'role'in t&&matchup(u.role,t.role)>1&&d<=range?-1:0;
         if(d>range&&u.role==='cannonship'&&d>range+1)continue;
         const score=d+('kind'in t?1:t.role==='worker'?.5:0)+preference;
         if(score<nearest){nearest=score;target=t}
       }
     }
     if(!target){
       if(u.chasing){
         delete u.chasing;side.stop(u);
         if(u.march&&!side.task(u,'move',u.march)){
           side.events.unreachable(u,side.time,'PATH_BLOCKED')
           delete u.march
         }
         const post=u.post??u.anchor
         if(post&&!guard&&!u.march&&dist(u,post)>1&&side.task(u,'move',post))u.returning=true
         if(!u.returning)delete u.anchor
       }
       continue
     }
     const d=distance(u,target);
     if(d>range){
       if(!u.command&&stance==='stand')continue;
       if(!u.command&&!guard&&!u.post&&stance==='defensive'&&!u.anchor)u.anchor={x:u.x,z:u.z};
       if((!u.moving&&!(u.role==='trebuchet'&&u.deployment&&u.route.length))||!u.destination||dist(u.destination,target)>1.25){
         const goal='kind'in target?target:{x:target.x,z:target.z};
         if(!side.task(u,'move',goal)){
           // An enclosed objective can be unreachable until the boundary falls.
           if(!side.players&&u.enemy&&!vessel(u.role)){
             // Prefer a reachable section on the way to the objective. A
             // closer inner wall or a wall on another island is no route.
             const objective=raid?opponent.sites[0]:target
             const cost=(b:Site)=>gap(u,b)+gap(objective,b)
             const walls=buildings.filter(b=>barrier(b.kind)&&b!==target&&!side.paths.across(u,b))
             walls.sort((a,b)=>cost(a)-cost(b)||a.id-b.id)
             const wall=walls.find(b=>gap(u,b)<=range||side.task(u,'move',b))
             if(wall){
               if(raid)u.breach=wall.id
               else u.command=wall.id
               u.chasing=true
             }else delete u.breach
           }else if(u.command){
             delete u.chasing;side.stop(u)
             side.events.unreachable(u,side.time,'NO_PATH',u.command)
             delete u.command;side.orderFailed('无法到达目标')
           }
           continue
         }
       }
       u.chasing=side.players?target.id:true;continue
     }
     if(u.role==='siegetower'&&scaleable(target)){
       if(u.bridgeAt===undefined){
         const face=bridgeApproach(side,u,target)
         if(face!==undefined){
           if(face&&u.moving&&u.destination&&dist(u.destination,face)<.01)continue
           if(face&&side.task(u,'move',face)){u.chasing=target.id;continue}
           side.events.unreachable(u,side.time,'NO_PATH',u.command)
           side.resetOrders(u);side.orderFailed('无法到达目标');continue
         }
         side.stop(u);u.chasing=target.id;u.bridgeAt=side.time
         u.angle=Math.atan2(target.x-u.x,target.z-u.z)
       }else if(side.time-u.bridgeAt>=bridgeSeconds-1e-7){
         dismount(side,u,target);side.resetOrders(u)
       }
       continue
     }
     if(isWolf(target)&&range<2&&!clearBite(side,u,target))continue
     side.stop(u);u.chasing=side.players?target.id:true;
     u.angle=Math.atan2(target.x-u.x,target.z-u.z);
     if(u.role==='trebuchet'&&u.deployment!==trebuchetTicks)continue;
     if(u.strike!==undefined&&side.time-u.strike<spec.interval-(u.role==='fireship'||siegePriority?1e-7:0))continue;
     u.strike=side.time;
     if(u.role==='petard'){
       this.onSea?.('blast',u,side.time,petardRadius)
       detonated=true;this.detonate(side,u)
       for(const t of targets){
         if(hasFallen(t)||distance(u,t)>petardRadius)continue
         const amount=t===target?hitValue(side,u,t):'kind'in t?hitValue(side,u,t)*.3:power(side,u.role,u.rank)
         this.hurt(side,opponent,t,amount,false,u)
       }
       if(this.winner)return
       continue
     }
     if(u.role==='ballista'){
       const hits=boltLine(side,u,target,range,nearby(u,range+1).filter((t):t is Person=>'role'in t&&!hasFallen(t)))
       if(hits.length)this.onShot?.(u,hits[hits.length-1].u,side.time)
       for(const [i,h] of hits.entries())this.hurt(side,opponent,h.u,hitValue(side,u,h.u)*(i?boltSecondary:1),true,u)
       continue
     }
     if(u.role==='demolition'){
       const radius=blastRadius(u.role,u.rank);
       this.onSea?.('blast',u,side.time,radius);
       detonated=true;this.detonate(side,u)
       for(const t of targets){
         if(hasFallen(t))continue;
         const d=distance(u,t);
         if(d>radius)continue;
         const falloff=1-.58*Math.max(0,d-range)/(radius-range);
         this.hurt(side,opponent,t,hitValue(side,u,t)*falloff,false,u);
         if(this.winner)return
       }
       continue
     }
     if(u.role==='cannonship'){
       // Round the flight time up to an integer number of combat intervals.
       const flight=Math.ceil((.25+dist(u,target)/12)*4)/4;
       const shell={owner,x:target.x,z:target.z,land:side.time+flight,
         radius:blastRadius(u.role,u.rank),damage:power(side,u.role,u.rank)};
       this.shells.push(shell)
       if(side.events.onDefeat)(this.guns??=new WeakMap()).set(shell,u.id)
       this.onShot?.(u,target,side.time,flight);
       continue
     }
     if(u.role==='fireship')this.onSea?.('flame',u,side.time,0,target);
     if(rangedHit(u.role))this.onShot?.(u,target,side.time);
     this.hurt(side,opponent,target,hunting?3:hitValue(side,u,target),rangedHit(u.role),u);
     if(u.role==='breaker'&&'role'in target){
       let n=0;
       for(const t of enemies)if(t!==target&&!hasFallen(t)&&dist(target,t)<2.2){
         this.hurt(side,opponent,t,power(side,u.role,u.rank)*.48,true,u);
         if(++n===3)break
       }
     }
     if(this.winner)return
   }
   if(!this.hits){
     if(detonated)side.units=side.units.filter(u=>!hasFallen(u))
     for(const foe of foes)foe.units=foe.units.filter(u=>!hasFallen(u))
   }
 }
 get redHall(){return this.blue.structures.find(s=>s.enemy&&s.kind==='hall')!}
 tick(dt:number){
   if(this.winner)return;
   this.blue.tick(dt);this.red.tick(dt);
   wildlifeStep(this.wolves,[this.blue,this.red],dt)
   if(this.blue.time>=this.nextPlan){
     this.nextPlan=this.blue.time+2;this.govern()
   }
   if(this.blue.time>=this.nextFight){
     this.nextFight=this.blue.time+.24;
     if(!this.practice)this.reveal();
     this.beginCombat()
     this.combat(this.blue,this.red)
     this.combat(this.red,this.blue)
     this.resolveCombat([this.blue,this.red])
   }
 }
}
