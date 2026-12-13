import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
const file=buildSync({stdin:{contents:"export * from './src/settlement';export * from './src/duel';export * from './src/roster'",resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0];
const {Settlement,Duel,health,impact,roles,allRoles,trainer,catalogue,available,tierNames,nextTier,roleTitle,groups}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
const run=(d,seconds)=>{for(let i=0;i<seconds*20;i++)d.tick(.05)};
const add=(a,k,x=-24,z=35)=>a.add(k,x,z,catalogue[k].w,catalogue[k].d,true);
const world=(age=4)=>{
 const a=new Settlement();a.age=age;a.sites[0].level=age;a.stock=[4000,4000,4000,4000];return a
};
assert.equal(allRoles.length,28);
assert.deepEqual(Object.keys(groups).map(f=>allRoles.filter(r=>roles[r].family===f).length),[4,5,4,5,4,2,4]);
for(const age of [1,2,3,4]){
 const pool=Object.keys(catalogue).flatMap(k=>available(k,age));
 assert.equal(pool.length,allRoles.filter(r=>roles[r].age<=age).length);
 assert.equal(new Set(pool).size,pool.length);
 console.log('Age',age,'unlocked',pool.length);
}
let total=0;
for(const r of allRoles.filter(r=>roles[r].family!=='navy')){
 const k=trainer[r],a=world(Math.max(1,roles[r].age-1)),spec=roles[r];
 const first=add(a,k),second=add(a,k,-30,37);
 if(spec.age>1)assert.ok(!a.recruit(first,r));
 a.age=spec.age;a.sites[0].level=a.age;
 const start=[...a.stock];
 assert.ok(a.recruit(first,r));a.undoTraining(first);assert.deepEqual(a.stock,start);
 a.paths.reset(a.sites);
 assert.ok(a.recruit(first,r));run(a,spec.time+1);
 const u=a.units.at(-1);assert.equal(u.role,r);assert.equal(u.rank,0);
 a.resetOrders(u);const base=health(u);
 if(r==='worker'){assert.ok(!a.study(first,r));continue}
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
   assert.equal(a.duration(second,r),spec.time-2*(i+1));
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
 run(copy.blue,53);assert.deepEqual(copy.blue.units.slice(-4).map(u=>u.role),list)
}
{
 const a=world(),b=add(a,'market');a.paths.reset(a.sites);
 const start=a.stock[2];assert.ok(a.recruit(b,'merchant'));run(a,28);
 assert.equal(a.units.at(-1).job,'trade');assert.ok(a.stock[2]>start);
 const w=new Settlement(a.save()),gold=w.stock[2];run(w,12);assert.ok(w.stock[2]>gold);
 w.site(b.id).removed=true;run(w,10);assert.equal(w.units.at(-1).job,'idle');
 }
{
 const a=world(),craftsman=a.spawn('artisan',-22,29),miner=a.spawn('porter',-16,28);
 assert.ok(a.build('house',-23,33,0,[craftsman]));run(a,7);assert.equal(a.buildings.at(-1).progress,1);
 assert.ok(!a.collect(miner,a.sites.find(s=>s.kind==='sheep')));
 assert.ok(a.collect(miner,a.sites.find(s=>s.kind==='gold')));const before=a.delivered[2];run(a,28);
 assert.ok(a.delivered[2]>=before+20);assert.equal(a.capacityOf(miner),20)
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
