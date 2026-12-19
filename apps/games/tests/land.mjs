import {buildSync} from 'esbuild';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const file=buildSync({stdin:{contents:"export * from './src/settlement';export * from './src/duel';export * from './src/roster';export * from './src/civilizations'",resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0];
const {packs,civilization,Settlement,Duel,health,impact,roles,allRoles,trainer,catalogue,available,tierNames,nextTier,roleTitle,groups}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
const run=(d,seconds)=>{for(let i=0;i<seconds*20;i++)d.tick(.05)};
const add=(a,k,x=-24,z=35)=>a.add(k,x,z,catalogue[k].w,catalogue[k].d,true);
const world=(age=4)=>{
 const a=new Settlement();a.age=age;a.sites[0].level=age;a.stock=[4000,4000,4000,4000];return a
};
const timings={
 worker:25,merchant:51,fishing:40,transport:46,trader:36,galley:[45,27,27],fireship:[38,34,32],demolition:[31,29,27],cannonship:[54,48],
 guard:21,warden:22,runner:[46,35,20],bulwark:13,elite:12,
 ranger:[35,35,27,27],skirm:[26,22,22],marksman:14,longwatch:18,
 scout:30,courser:30,knight:30,outrider:[37,30],royal:22,
 ballista:32,siegetower:38,petard:24,trebuchet:50,oathguard:22,windrider:26,miststalker:27,tidecart:37,siege:36,tower:36,breaker:46,colossus:50,healer:51,cantor:51
};
for(const {unique} of packs)timings[unique.id]??=unique.time;
assert.deepEqual([...allRoles].sort(),Object.keys(timings).sort());
const seconds=(r,n=0)=>Array.isArray(timings[r])?timings[r][n]:timings[r];
for(const r of allRoles)assert.equal(roles[r].time,seconds(r),r);
assert.deepEqual(Object.keys(groups).map(f=>allRoles.filter(r=>!roles[r].civilization&&roles[r].family===f).length),[2,6,4,5,7,2,7]);
const guide=readFileSync(new URL('../玩法说明.md',import.meta.url),'utf8');
const totals=guide.match(/\| 单个势力累计可训练 .+/)[0].match(/\d+/g).map(Number);
for(const age of [1,2,3,4]){
 for(const pack of packs){
   const units=Object.keys(catalogue).flatMap(k=>available(k,age,pack.id));
   assert.equal(units.length,totals[age-1],pack.id+' age '+age);
   assert.equal(new Set(units).size,units.length)
 }
 assert.deepEqual(available('hall',age),['worker']);
 const pool=Object.keys(catalogue).flatMap(k=>available(k,age));
 assert.equal(pool.length,allRoles.filter(r=>!roles[r].civilization&&roles[r].age<=age).length);
 assert.equal(new Set(pool).size,pool.length);
 console.log('Age',age,'unlocked',pool.length);
}
let total=0;
for(const r of allRoles.filter(r=>roles[r].family!=='navy')){
 const k=trainer[r],a=world(Math.max(1,roles[r].age-1)),spec=roles[r];
 a.pack=civilization(spec.civilization);
 const first=add(a,k),second=add(a,k,-30,37);
 if(spec.age>1)assert.ok(!a.recruit(first,r));
 a.age=spec.age;a.sites[0].level=a.age;
 const start=[...a.stock];
 assert.ok(a.recruit(first,r));a.undoTraining(first);assert.deepEqual(a.stock,start);
 a.paths.reset(a.sites);
 assert.ok(a.recruit(first,r));run(a,seconds(r)-.05);assert.equal(first.queue,1,r);
 run(a,.05);assert.equal(first.queue,0,r);
 const u=a.units.at(-1);assert.equal(u.role,r);assert.equal(u.rank,0);
 a.resetOrders(u);const base=health(u);
 if(r==='worker'||r==='trebuchet'||r==='petard'||r==='siegetower'||spec.civilization){assert.ok(!a.study(first,r));continue}
 const tiers=tierNames(r);assert.ok(tiers.length);
 for(let i=0;i<tiers.length;i++){
   const plan=nextTier(r,i);assert.equal(plan.title,tiers[i]);
   a.age=plan.age-1;assert.ok(!a.study(first,r));
   a.age=plan.age;a.sites[0].level=a.age;
   const stock=[...a.stock];
   assert.ok(a.study(first,r),r);
   const paid=[...a.stock];
   assert.ok(!a.study(second,r));assert.deepEqual(a.stock,paid);
   run(a,2);const mid=new Settlement(a.save());
   assert.equal(mid.studying(r).id,first.id);assert.equal(mid.rank(r),i);
   assert.ok(mid.cancelUpgrade(mid.site(first.id)));assert.deepEqual(mid.stock,stock);
   run(a,plan.time-2);assert.equal(a.rank(r),i+1);assert.equal(u.rank,i+1);
   assert.equal(health(u),base+12*(i+1));
   assert.equal(a.duration(second,r),seconds(r,i+1),r);
   total++
 }
 assert.ok(!a.study(first,r));
 first.removed=true;second.removed=true;
 const restored=new Settlement(a.save());
 assert.equal(restored.spawn(r,-20,28).rank,tiers.length);
 assert.equal(roleTitle(r,tiers.length),tiers.at(-1));
}
console.log(allRoles.length,'distinct units and',total,'promotion steps gated, refunded, completed, and persisted');
{
 const a=world(),d=new Duel(a);
 d.red.age=4;d.red.stock=[4000,4000,4000,4000];d.redHall.level=4;
 const redCamp=add(d.red,'barracks',21,-25);
 const one=add(a,'barracks'),two=add(a,'barracks',-33,32),third=add(a,'barracks',-16,37);
 assert.ok(a.study(one,'guard'));assert.ok(a.study(two,'warden'));assert.ok(a.study(third,'runner'));
 assert.ok(d.red.study(redCamp,'warden'));run(a,3);run(d.red,3);
 const s=a.save(d.snapshot()),copy=new Duel(new Settlement(s),s);
 run(copy.blue,10);run(copy.red,10);
 assert.equal(copy.blue.rank('guard'),1);assert.equal(copy.blue.rank('runner'),1);assert.equal(copy.blue.rank('warden'),1);
 assert.equal(copy.red.rank('runner'),0);assert.equal(copy.red.rank('warden'),1);assert.equal(copy.red.rank('guard'),0);
 assert.equal(copy.blue.rank('bulwark'),0);
 const b=copy.blue.site(two.id);
 const list=['warden','guard','runner','bulwark','guard'];for(const role of list)assert.ok(copy.blue.recruit(b,role));
 assert.ok(!copy.blue.recruit(b,'runner'));copy.blue.undoTraining(b);list.pop();
 run(copy.blue,92);assert.deepEqual(copy.blue.units.slice(-4).map(u=>u.role),list)
}
{
 const a=world(),b=add(a,'market');a.paths.reset(a.sites);
 const start=a.stock[2];assert.ok(a.recruit(b,'merchant'));run(a,65);
 assert.equal(a.units.at(-1).job,'trade');assert.ok(a.stock[2]>start);
 const w=new Settlement(a.save()),gold=w.stock[2];run(w,12);assert.ok(w.stock[2]>gold);
 w.site(b.id).removed=true;run(w,10);assert.equal(w.units.at(-1).job,'idle');
 }
{
 // Adjacent buildings have a shared drop-off tile. A stationary merchant
 // used to generate 300 deliveries in 30 seconds from that one spot.
 const a=world(),h=a.sites[0];
 a.units=[];a.sites=[h];add(a,'mill',-32,25);a.paths.reset(a.sites);
 const x=h.x,z=h.z+6;
 assert(!a.placement('market',x,z,0).reason);
 const market=add(a,'market',x,z);a.paths.reset(a.sites);
 const u=a.spawn('merchant',x,z-2.5),start=a.stock[2],visits=new Set();
 assert(a.orders([u],market,market));
 for(let i=0;i<600;i++){a.tick(.05);visits.add(u.x+','+u.z)}
 assert(visits.size>2);
 assert(a.stock[2]>start&&a.stock[2]-start<=32);
 assert.equal(a.delivered[2],a.stock[2]-start);
}
{
 // One villager can switch jobs without a change of unit or a new fee.
 const a=world(),u=a.units[0],hall=a.sites[0];
 for(const r of ['artisan','porter']){
   assert.ok(!a.recruit(hall,r));assert.ok(!a.study(hall,r))
 }
 assert.ok(a.build('house',-23,33,0,[u]));run(a,16);
 const house=a.buildings.at(-1);assert.equal(house.progress,1);
 house.damage=12;assert.equal(a.orders([u],house,house),1);run(a,2);assert.equal(house.damage,0);
 for(const kind of ['tree','gold','rock','sheep','berry','deer']){
   const site=a.sites.find(s=>s.kind===kind);
   assert.equal(a.orders([u],site,site),1,kind);assert.equal(u.job,'collect');assert.equal(u.role,'worker')
 }
 assert.equal(a.capacityOf(u),10);a.learned.add('haul1');assert.equal(a.capacityOf(u),14);
 a.learned.add('haul2');assert.equal(a.capacityOf(u),18);
}
{
 // Reconstruct a format-2 save from before the specialist roles were retired.
 const a=world(),d=new Duel(a),hall=a.sites[0],red=d.red;
 const [builder,miner]=a.units;
 assert.ok(a.build('house',-23,33,0,[builder]));
 assert.ok(a.collect(miner,a.sites.find(s=>s.kind==='gold')));
 const houseId=builder.target,oreId=miner.target;
 Object.assign(builder,{role:'artisan',rank:1,damage:63});
 Object.assign(miner,{role:'porter',rank:2,load:21,good:2});
 a.learned.add('loom1');a.promotions={artisan:1,porter:2,knight:1};
 Object.assign(hall,{queue:3,line:['artisan','worker','porter'],training:.6,
   upgrade:{role:'artisan',cost:[0,70,55,0],time:16,elapsed:7}});
 red.age=3;red.promotions={porter:1};
 Object.assign(red.units[0],{role:'porter',rank:1,shelter:d.redHall.id});
 Object.assign(d.redHall,{queue:1,line:['porter'],training:.3});
 const load=(game)=>{const raw=game.blue.save(game.snapshot());return new Duel(new Settlement(raw),raw)};
 const first=load(d),blue=first.blue,other=first.red;
 assert.deepEqual(blue.stock,a.stock.map((n,i)=>n+[20,300,170,0][i]));
 assert.deepEqual(other.stock,red.stock.map((n,i)=>n+[10,75,30,0][i]));
 assert.deepEqual(blue.promotions,{knight:1});assert.deepEqual(other.promotions,{});
 assert.equal(blue.sites[0].upgrade,undefined);
 assert.deepEqual(blue.sites[0].line,['worker','worker','worker']);
 assert.equal(blue.sites[0].training,.6);assert.equal(blue.reserved,3);
 assert.deepEqual(first.redHall.line,['worker']);assert.equal(first.redHall.training,.3);
 assert.equal(other.units[0].role,'worker');assert.equal(other.units[0].shelter,first.redHall.id);
 const [u,m]=blue.units;
 assert.equal(u.id,builder.id);assert.equal(u.role,'worker');assert.equal(u.rank,0);assert.equal(u.hpBonus,15);
 assert.equal(health(u),1);assert.equal(u.target,houseId);assert.equal(u.job,'build');
 assert.equal(m.role,'worker');assert.equal(m.target,oreId);assert.equal(m.load,21);
 const again=load(first),side=again.blue;
 assert.deepEqual(side.stock,blue.stock);assert.deepEqual(again.red.stock,other.stock);
 assert.doesNotMatch(side.save(again.snapshot()),/artisan|porter/);
 side.undoTraining(side.sites[0]);assert.equal(side.stock[0],blue.stock[0]+40);
 for(let i=0;i<1200&&!side.delivered[2];i++)side.tick(.05);
 assert.equal(side.delivered[2],21);
 run(side,35);assert.equal(side.site(houseId).progress,1);
 assert.equal(side.reserved,0);assert.deepEqual(side.units.slice(-2).map(u=>u.role),['worker','worker']);
}
{
 const a=world(),d=new Duel(a);d.nextPlan=100;
 const vehicle=a.spawn('breaker',-21,33);
 const enemies=Array.from({length:5},(_,i)=>d.red.spawn('guard',-18,33+i*.33));
 for(const u of enemies)u.hold=true;
 vehicle.hold=true;run(d,.3);
 assert.equal(enemies.filter(t=>t.damage).length,4);
 assert.ok(impact('warden',a.units[3])>impact('runner',a.units[3]));
 const attack=(count)=>{
   const side=world(),duel=new Duel(side);duel.nextPlan=100;
   const u=side.spawn('guard',-21,35);u.hold=true;
   for(let i=0;i<count;i++)side.spawn('cantor',-24-i,35);
   const foe=duel.red.spawn('guard',-20,35);foe.hold=true;
   run(duel,.25);return u.damage
 };
 assert.ok(attack(1)<attack(0));assert.equal(attack(2),attack(1))
}
{
 const decide=(r)=>{
   const a=world(),d=new Duel(a),red=d.red;red.age=4;red.stock=[3000,3000,3000,3000];
   red.sites.find(s=>s.enemy&&s.kind==='hall').level=4;
   for(const [i,k] of ['barracks','range','stable','house','field','market','watch'].entries())add(red,k,25+i,-22);
   for(let i=0;i<4;i++)a.spawn(r,12+i,-10);
   run(d,.1);
   return red.buildings.flatMap(b=>b.line||[]).filter(r=>r!=='worker')[0];
 };
 // In the opening decision the AI can also commit a building to research.
 const cavalry=decide('knight'),infantry=decide('guard');
 console.log('AI choices against horse and foot',cavalry,infantry);
 assert.notEqual(cavalry,infantry)
}
console.log('Branches, simultaneous research, economy, faction saves, combat effects and AI response passed');
{
 const a=world(),leader=a.spawn('knight',-22,34),helper=a.spawn('cantor',-22,28);
 assert.ok(a.escort([helper],leader));
 run(a,3);
 assert.ok(Math.hypot(helper.x-leader.x,helper.z-leader.z)<3.4);
 const copy=new Settlement(a.save());assert.equal(copy.units.at(-1).escort,leader.id);
 a.orders([helper],{x:-24,z:29});assert.ok(!helper.escort);
 console.log('Support escort follows, saves and accepts new orders')
}
