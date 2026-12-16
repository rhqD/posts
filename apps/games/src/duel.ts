import {surface} from './map';
import {specializes,textOf} from './civilizations';
import {planned} from './walls';
import {Settlement,Site,Person,Role,Kind,Point,roles,catalogue,home,gap,dist,isSource,Source,barrier,buildingHealth,roster} from './settlement';

import {armor,power,reach,rangedHit,shoots} from './ratings';
import {researchCost} from './progression';
import {topics,grade} from './technology';
export type Target=Site|Person;
import {coast} from './geography';
import {buildPort,trainTransport,expedition} from './island-ai';
import {grand,huge,islands,eastern,visionWidth} from './scale';
export const east=eastern;
export const span=visionWidth;
export const cell=(x:number,z:number)=>Math.floor(x+span/2)+span*Math.floor(z+span/2);
export function maximum(t:Target){
 if('role' in t)return roles[t.role].hp+12*(t.rank||0)+(t.hpBonus||0);
 return buildingHealth(t)
}
export function health(t:Target){
 const base=maximum(t)*('role'in t||t.gateBase?1:t.progress);
 return Math.max(0,Math.ceil(base-(t.damage||0)))
}
export const difficulties=['简单','普通','困难'];
import {available,bonusAgainst,vessel,civilian,trainer,wheeled} from './roster';
export function impact(attacker:Role,target:Target){
 const spec=roles[attacker];
 if('kind'in target)return spec.structure;
 return bonusAgainst(attacker,roles[target.role].family)
}
// Only living soldiers of this player count. Re-evaluate on impact so a
// casualty, a new order or boarding a ship breaks the line immediately.
export function shieldLine(side:Settlement,u:Person){
 const rule=side.traits.shieldLine;
 if(!rule||!u.hold||u.shelter||roles[u.role].family!=='foot'||health(u)<=0)return 0;
 let n=1;
 for(const v of side.units){
   if(v===u||!v.hold||v.shelter||roles[v.role].family!=='foot'||health(v)<=0||dist(u,v)>rule.radius)continue;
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
 const base=power(side,u.role,u.rank)*impact(u.role,t);
 if('kind'in t)return base*(roles[u.role].family==='engine'&&side.learned.has('siege2')?1.2:1);
 return base+downhill(side,u,t)+(t.moving&&shoots(u.role)&&side.learned.has('aim1')?2:0)
}
const distance=(u:Point,t:Target)=>'kind'in t?gap(u,t):dist(u,t);
const canAttack=(u:Person)=>roles[u.role].power>0&&!u.shelter&&!u.enemy;
const hasFallen=(t:Target)=>('kind'in t&&t.removed)||health(t)<=0;

// The opening plan trains four villagers before advancing. Leave time
// for the range and its archers before the first normal-difficulty raid.
const openingTime=4*roles.worker.time+researchCost('hall',1).time;
const firstRaid=(difficulty:number)=>openingTime+[305,190,115][difficulty];
export class Duel{
 onShot?:(a:Target,b:Target,time:number)=>void;
 difficulty=1;
 setDifficulty(n:number){
   if(![0,1,2].includes(n))return;
   this.difficulty=n;
   if(!this.raid)this.nextRaid=firstRaid(n)
 }
 red:Settlement;winner:''|'blue'|'red'='';
 nextRaid=firstRaid(this.difficulty);raid=0;nextPlan=0;nextFight=0;lastWarning=-30;
 sight=new Uint8Array(span*span);revision=0;
 private lit:number[]=[];
 get otherUnits(){return this.red.units}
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
     this.difficulty=d.difficulty??1;this.nextRaid=d.nextRaid;this.raid=d.raid;this.winner=d.winner;
     if(!this.raid&&this.nextRaid===[355,240,165][this.difficulty])this.nextRaid=firstRaid(this.difficulty);
     if(huge){
       for(let i=0;i<d.explored.length;i+=2)this.sight.fill(1,d.explored[i],d.explored[i+1])
     }else for(const i of d.explored)this.sight[i]=1;
   }else{
     // A public chart shows water and beach outlines. Inland resources
     // and enemy positions still require scouting, including at the docks.
     if(islands)for(let i=0;i<this.sight.length;i++){
       if(coast(i%span-span/2+.5,Math.floor(i/span)-span/2+.5)<2.5)this.sight[i]=1
     }
     red.add('hall',east.x,east.z,7.7,6.4,true);
     for(let i=0;i<3;i++)red.spawn('worker',east.x-2+1.6*i,east.z+3.9);
     red.spawn('scout',east.x+4.8,east.z+2);
     for(const x of [-3,-1.7,-.4,1,2.45])red.add('sheep',east.x+x,east.z-5,1,.9);
     red.paths.buildings(red.structures)
   }
   this.reveal()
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
   return {difficulty:this.difficulty,red:{civilization:this.red.civilization,age,units,stock,delivered,nextId,research,promotions,learned:[...this.red.learned]},explored,winner:this.winner,nextRaid:this.nextRaid,raid:this.raid}
 }
 visible(p:Point){return this.sight[cell(p.x,p.z)]===2}
 known(p:Point){return !!this.sight[cell(p.x,p.z)]}
 protected reveal(sides=[this.blue],map=this.sight,lit=this.lit){
   for(const i of lit)map[i]=1;
   lit.length=0;
   for(const side of sides)for(const p of [...side.active,...side.buildings]){
     if('kind'in p&&planned(p))continue;
     const extra='kind'in p&&p.progress===1&&(p.kind==='watch'||p.kind==='castle')&&side.learned.has('watch1')?3:0;
     const r=extra+('kind'in p?grade(side.learned,'sight')*3:0)+('kind'in p?p.kind==='hall'?17:p.kind==='watch'&&p.progress===1?13+2*p.level:p.kind==='castle'?14:8:p.role==='scout'?15:p.role==='tower'?17:p.role==='colossus'?8:9);
     for(let z=Math.max(-span/2,Math.floor(p.z-r));z<=Math.min(span/2-1,p.z+r);z++)
      for(let x=Math.max(-span/2,Math.floor(p.x-r));x<=Math.min(span/2-1,p.x+r);x++)
       if((x+.5-p.x)**2+(z+.5-p.z)**2<=r*r){
         const idx=cell(x,z);
         if(map[idx]!==2){map[idx]=2;lit.push(idx)}
       }
   }
   this.revision++
 }
 attackBlocker(group:Person[],target:Target){
   if(this.ally(target))return '友方不可攻击';
   if(!target.enemy||!this.visible(target)||hasFallen(target))return '目标不可攻击';
   return group.some(canAttack)?'':'请选择可作战的部队'
 }
 attack(group:Person[],target:Target){
   const reason=this.attackBlocker(group,target);
   if(reason){this.blue.tell(reason);return false}
   const force=group.filter(canAttack);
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
   const options=camps.flatMap(b=>available(b.kind,a.age,a.civilization).filter(r=>!civilian(r)&&!a.short(a.fee(r))).map(r=>{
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
   if(port&&!needTransport&&!port.queue&&!port.upgrade&&a.stock[1]>120){
     if(!a.units.some(u=>u.role==='fishing'))a.recruit(port,'fishing');
     else if(!a.units.some(u=>u.role==='galley'))a.recruit(port,'galley')
   }
   if(!hall.queue&&!hall.upgrade&&workers.length<[7,9,12][this.difficulty])a.recruit(hall);
   if(a.age<4&&!hall.upgrade&&workers.length>=7)a.startUpgrade(hall);
   for(const s of [house,barracks,farm,...town.filter(b=>['range','stable','workshop','castle'].includes(b.kind)&&a.stock[1]>155)]){
     if(s&&!s.upgrade&&s.progress===1&&s.level<a.age&&!(fortify&&s.kind===counter))a.startUpgrade(s)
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
 private hurt(side:Settlement,opponent:Settlement,t:Target,amount:number,ranged=true){
   if(side.players){
     if(side.owns(t)||this.ally(t,side))return;
     opponent=this.sideFor(t)
   }
   if('role'in t){
     let protection=0;
     for(const v of opponent.units)if(v.role==='cantor'&&!v.shelter&&!hasFallen(v)&&dist(v,t)<=roles.cantor.reach)
       protection=Math.max(protection,.15+.05*(v.rank||0));
     amount=(amount-armor(opponent,t.role,ranged)-(ranged?shieldLine(opponent,t):0))*(1-protection)
   }
   t.damage=(t.damage||0)+Math.max(1,Math.round(amount));t.flash=side.time;
   if(!t.enemy&&side.time-this.lastWarning>17){
     this.lastWarning=side.time;this.blue.tell('我方遭到攻击 · 按 G 集结军队')
   }
   if('kind'in t&&hasFallen(t)){
     t.removed=true;t.queue=0;delete t.upgrade;
     side.paths.buildings(side.structures);opponent.release(t);
     if(!side.players&&(t===opponent.sites[0]||t===this.redHall))this.winner=side.enemy?'red':'blue'
   }
 }
 protected combat(side:Settlement,opponent:Settlement,foes=[opponent],seen=(t:Target)=>side.enemy||this.visible(t)){
   const allies=side.active,enemies=foes.flatMap(p=>p.active);
   const buildings=foes.flatMap(p=>p.buildings.filter(b=>!planned(b)));
   const targets:Target[]=[...enemies,...buildings];
   const byId=new Map(targets.map(t=>[t.id,t]));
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
     let nearest=s.kind==='castle'?8:s.kind==='watch'?5+s.level:5,foe:Person|undefined;
     for(const u of enemies){
       const d=gap(u,s);
       if(!hasFallen(u)&&d<nearest&&(!side.players||seen(u))){nearest=d;foe=u}
     }
     if(foe){s.pulse=side.time;this.onShot?.(s,foe,side.time);this.hurt(side,opponent,foe,(s.kind==='castle'?15:5)+(side.learned.has('watch2')?4:2)*n+2*(s.level-1))}
   }
   for(const u of allies){
     const spec=roles[u.role];
     if(u.exitRoute?.length||civilian(u.role)||u.role==='cantor'||hasFallen(u)||u.job==='enter'||u.boarding)continue;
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
     if(u.command&&(!target||!seen(target))){delete u.command;target=undefined}
     if(!u.command&&!u.march&&!u.chasing&&u.job==='move')continue;
     const range=reach(side,u.role);
     let nearest=Math.max(7.4,range+1.1);
     if(!target||!side.players&&u.enemy){
       for(const t of nearby(u,nearest)){
         if(hasFallen(t)||!seen(t))continue;
         const d=distance(u,t);
         if(u.hold&&d>range)continue;
         const score=d+('kind'in t?1:t.role==='worker'?.5:0);
         if(score<nearest){nearest=score;target=t}
       }
     }
     if(!target){
       if(u.chasing){
         delete u.chasing;side.stop(u);
         if(u.march&&!side.task(u,'move',u.march))delete u.march
       }
       continue
     }
     const d=distance(u,target);
     if(d>range){
       if(u.hold)continue;
       if(!u.moving||!u.destination||dist(u.destination,target)>1.25){
         const goal='kind'in target?target:{x:target.x,z:target.z};
         if(!side.task(u,'move',goal)){
           // An enclosed objective can be unreachable until the boundary falls.
           if(!side.players&&u.enemy){
             const wall=opponent.buildings.filter(b=>barrier(b.kind)&&!planned(b)).sort((a,b)=>gap(u,a)-gap(u,b))[0];
             if(wall)u.command=wall.id
           }else delete u.command;
           continue
         }
       }
       u.chasing=side.players?target.id:true;continue
     }
     side.stop(u);u.chasing=side.players?target.id:true;
     u.angle=Math.atan2(target.x-u.x,target.z-u.z);
     if(u.role==='trebuchet'&&u.deployment!==60)continue;
     if(u.strike!==undefined&&side.time-u.strike<spec.interval)continue;
     u.strike=side.time;
     if(rangedHit(u.role))this.onShot?.(u,target,side.time);
     this.hurt(side,opponent,target,hitValue(side,u,target),rangedHit(u.role));
     if(u.role==='breaker'&&'role'in target){
       let n=0;
       for(const t of enemies)if(t!==target&&!hasFallen(t)&&dist(target,t)<2.2){
         this.hurt(side,opponent,t,power(side,u.role,u.rank)*.48,true);
         if(++n===3)break
       }
     }
     if(this.winner)return
   }
   for(const opponent of foes){
    for(const boat of opponent.units)if(boat.role==='transport'&&hasFallen(boat))
     for(const passenger of opponent.garrison(boat))passenger.damage=maximum(passenger);
    opponent.units=opponent.units.filter(u=>!hasFallen(u))
   }
 }
 get redHall(){return this.blue.structures.find(s=>s.enemy&&s.kind==='hall')!}
 tick(dt:number){
   if(this.winner)return;
   this.blue.tick(dt);this.red.tick(dt);
   if(this.blue.time>=this.nextPlan){
     this.nextPlan=this.blue.time+2;this.govern()
   }
   if(this.blue.time>=this.nextFight){
     this.nextFight=this.blue.time+.24;
     if(!this.practice)this.reveal();
     this.combat(this.blue,this.red);
     if(!this.winner)this.combat(this.red,this.blue)
   }
 }
}
