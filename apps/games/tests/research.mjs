import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';
const file=buildSync({stdin:{contents:['settlement','technology','roster','ratings','duel'].map(m=>"export * from './src/"+m+"'").join(';'),resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0];
const {Settlement,Duel,topics,byId,allRoles,roles,catalogue,armor,power,reach,hitValue,maximum,baseArmor,gathering}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
const run=(s,seconds)=>{for(let i=0;i<Math.round(seconds*20);i++)s.tick(.05)};
const add=(s,k,x=-22,z=33)=>s.add(k,x,z,catalogue[k].w,catalogue[k].d,true);
function world(age=4){
 const s=new Settlement();s.age=age;s.sites[0].level=age;s.stock=[8000,8000,8000,8000];return s
}
{
 const s=world(2),a=s.sites[0],b=add(s,'hall',-29,19)
 assert.equal(s.productionSite('hall',b),b)
 assert(s.recruit(a));run(s,2)
 assert(s.startTopic(a,'loom1'));assert(s.recruit(a))
 assert(s.startTopic(a,'haul1'));assert(s.recruit(a))
 assert.equal(s.workload(a),5);assert.equal(s.reserved,3)
 assert.equal(s.productionSite('hall',a),b)
 assert.equal(s.labFor(byId.get('loom1'),b),a)
 assert.equal(s.labFor(byId.get('sight1'),a),b)
 const stock=s.stock.slice()
 assert(!s.startTopic(a,'sight1'));assert(!s.startTopic(b,'haul1'));assert.deepEqual(s.stock,stock)
 const saved=new Settlement(s.save()),hall=saved.sites[0]
 const q=saved.production(hall)
 assert.deepEqual(q.map(o=>o.project?.topic||o.role),['worker','loom1','worker','haul1','worker'])
 assert.equal(hall.training,a.training)
 assert(saved.undoTraining(hall,q[2].ticket))
 assert(!saved.undoTraining(hall,q[2].ticket))
 assert.equal(hall.training,a.training)
 run(saved,23);assert.equal(hall.upgrade.topic,'loom1')
 run(saved,4);assert(saved.learned.has('loom1'));assert.equal(hall.upgrade.topic,'haul1')
 assert(!saved.cancelUpgrade(hall,q[1].ticket))
 run(saved,8);assert.equal(saved.carry,14);assert.equal(hall.queue,1);assert(!hall.upgrade)
 run(saved,25);assert.equal(saved.workload(hall),0)
}
{
 const s=world(3),wall=add(s,'wall'),academy=add(s,'academy',-31,20)
 assert(!s.startUpgrade(wall))
 const old=JSON.parse(s.save())
 old.research.house=2
 old.sites.find(b=>b.id===wall.id).upgrade={cost:[0,25,5,0],time:8,elapsed:7}
 const next=new Settlement(JSON.stringify(old)),lab=next.site(academy.id)
 assert(next.learned.has('house2'));assert(!next.startTopic(lab,'wall2'))
 const funds=next.stock.slice()
 run(next,1)
 assert.deepEqual(next.stock,funds);assert(next.learned.has('wall2'))
 assert.equal(next.site(wall.id).level,2);assert.equal(add(next,'wall',-20,21).level,2)
 assert(next.startTopic(lab,'wall3'))
}
assert.equal(topics.length,72);
assert.equal(byId.size,topics.length);
const count={};
for(const t of topics){
 count[t.kind]=(count[t.kind]||0)+1;
 const s=world(t.age-1),first=add(s,t.kind),second=add(s,t.kind,-30,24);
 const funds=[...s.stock];
 assert.equal(s.startTopic(first,t.id),false);
 s.age=t.age;
 if(t.requires){
   assert(!s.startTopic(first,t.id));
   for(let id=t.requires;id;id=byId.get(id).requires)s.learned.add(id)
 }
 assert.deepEqual(s.stock,funds);
 assert(!s.startTopic(add(s,'house'),t.id));
 first.progress=.4;assert(!s.startTopic(first,t.id));first.progress=1;
 s.stock=[0,0,0,0];assert(!s.startTopic(first,t.id));
 s.stock=[...funds];assert(s.startTopic(first,t.id),t.id);
 assert(!s.startTopic(second,t.id));
 assert.deepEqual(s.stock,funds.map((n,i)=>n-t.cost[i]));
 run(s,1);
 assert(s.cancelUpgrade(first));assert.deepEqual(s.stock,funds);
 assert(!s.cancelUpgrade(first));assert(s.startTopic(second,t.id));
 run(s,t.time/2);
 const loaded=new Settlement(s.save());
 assert.equal(loaded.workingOn(t.id).upgrade.elapsed.toFixed(2),(t.time/2).toFixed(2));
 assert(!loaded.learned.has(t.id));run(loaded,t.time/2);
 assert(loaded.learned.has(t.id));assert(!loaded.workingOn(t.id));
 for(const b of loaded.buildings)if(b.kind===t.kind)b.removed=true;
 const future=add(loaded,t.kind);
 assert(!loaded.startTopic(future,t.id));
 assert(new Settlement(loaded.save()).learned.has(t.id))
}
console.log('Single charge, prerequisites, cancellation, persistence, rebuild and shared research',count);
{
 const s=world(3),p=add(s,'academy'),q=add(s,'academy',-35,31),h=s.sites[0],other=add(s,'hall',-35,13);
 assert(s.recruit(h));run(s,1);
 const started=h.training;
 assert(s.startTopic(h,'haul1'));assert(!s.advancing);assert(!s.startUpgrade(h));
 assert(!s.startUpgrade(other),'two universities count as one building type');
 add(s,'monastery',-28,11);
 assert(s.startUpgrade(other));assert.equal(s.advancing.id,other.id);
 assert(s.startTopic(p,'masonry1'));assert(s.startTopic(p,'watch1'));assert(!s.startTopic(q,'watch1'));
 assert(s.cancelUpgrade(p,p.waiting[0].ticket));assert(s.startTopic(q,'watch1'));
 run(s,7);assert(h.training>started);run(s,5);
 assert.equal(s.carry,10);assert(s.learned.has('watch1'));
 assert.equal(maximum(h),1540);assert.equal(maximum(add(s,'house')),495);
 assert.equal(maximum(add(s,'gate')),610);
 run(s,20);assert.equal(s.carry,14);assert.equal(h.queue,0);
 run(s,158);assert.equal(s.age,4);
 assert(s.startTopic(p,'masonry2'));run(s,16);assert.equal(maximum(h),1750);
 console.log('Two universities, promotion at a second hall, ordered training and building durability OK')
}
{
 const s=world();add(s,'academy');add(s,'smith');const save=JSON.parse(s.save());
 delete save.learned;save.research={academy:3,smith:2};
 for(const kind of ['smith','academy']){
   const b=save.sites.find(b=>b.kind===kind);b.level=save.research[kind];
   b.upgrade={cost:[0,55,45,15],time:12,elapsed:7}
 }
 const a=new Settlement(JSON.stringify(save));
 assert.equal(a.carry,14);assert.equal(power(a,'guard'),roles.guard.power+1);
 assert(!a.startTopic(a.sites[0],'haul2'));
 assert(!a.startTopic(add(a,'smith'),'footAttack2'));
 run(a,5);
 assert.equal(a.carry,18);
 for(const r of ['guard','scout','ranger','siege'])assert.equal(power(a,r),roles[r].power+2);
 assert.equal(armor(a,'guard',true),1);
 const b=new Settlement(a.save());assert.equal(b.carry,18);assert.equal(power(b,'knight'),roles.knight.power+2);
 console.log('Legacy partial transport and shared smith projects finished once')
}
{
 const s=world(),d=new Duel(s),e=d.red;d.nextPlan=200;
 e.age=4;d.redHall.level=4;e.stock=[3000,3000,3000,3000];
 const a=add(s,'smith'),b=add(e,'smith',16,-26);
 assert(!s.startTopic(b,'footArmor1'));
 assert(s.startTopic(a,'footArmor1'));assert(e.startTopic(b,'footAttack1'));
 run(d,4);
 const save=s.save(d.snapshot()),restored=new Duel(new Settlement(save),save);
 restored.nextPlan=200;run(restored,4);
 const blue=restored.blue,red=restored.red;
 for(const role of allRoles){
   const foot=roles[role].family==='foot';
   assert.equal(armor(blue,role,false),baseArmor[role][0]+Number(foot));
   assert.equal(armor(blue,role,true),baseArmor[role][1]+Number(foot));
   assert.equal(power(red,role),roles[role].power+Number(foot));
   assert.equal(power(blue,role),roles[role].power);
   assert.equal(armor(red,role,true),baseArmor[role][1])
 }
 const u=blue.spawn('guard',-22,37),v=red.spawn('guard',-21,37);u.hold=v.hold=true;
 run(restored,.26);
 assert.equal(u.damage,11-2);assert.equal(v.damage,10-1);
 console.log(allRoles.length,'units, faction separation, attack and melee defense in combat OK')
}
{
 const ranged=(rank)=>{
   const s=world(),d=new Duel(s);d.nextPlan=400;
   for(let i=1;i<=rank;i++)s.learned.add('footArmor'+i);
   const target=s.spawn('bulwark',-21,34),enemy=d.red.spawn('tower',-17,34);
   target.hold=enemy.hold=true;
   run(d,.25);return target.damage
 };
 assert.equal(ranged(0),4);assert.equal(ranged(3),1);
 const s=world(),u=s.spawn('ranger',-12,32),e=s.spawn('healer',-11,34),v=s.spawn('siege',-30,34);
 const before=hitValue(s,u,e);
 for(const t of topics)s.learned.add(t.id);
 assert.equal(reach(s,'outrider'),roles.outrider.reach+1);
 assert.equal(reach(s,'knight'),roles.knight.reach);
 assert.equal(hitValue(s,u,e),before+3);e.moving=true;assert.equal(hitValue(s,u,e),before+5);
 assert.equal(hitValue(s,v,s.sites[0]),(roles.siege.power+2)*roles.siege.structure*1.2);
 assert.equal(s.reseedSeconds,4);
 for(const k of ['gold','rock','tree'])assert.equal(gathering(s.learned,k),1.4);
 assert.equal(gathering(s.learned,'field'),1.2);assert.equal(gathering(s.learned,'berry'),1);
 console.log('Ranged defense, minimum damage, moving target, range, construction damage and gathering OK')
}
{
 const work=(known)=>{
   const s=world(),u=s.units[0],site=add(s,'house',-23,30);site.progress=0;
   if(known)for(const id of ['works1','works2'])s.learned.add(id);
   Object.assign(u,{job:'build',target:site.id,rev:s.paths.rev,route:[]});run(s,1);
   const part=site.progress;site.progress=1;site.damage=80;u.job='repair';run(s,.55);
   return [part,80-site.damage]
 };
 const a=work(false),b=work(true);
 assert(Math.abs(b[0]/a[0]-1.25)<.001);assert.equal(a[1],12);assert.equal(b[1],18);
 const watch=(known)=>{
   const s=world(),d=new Duel(s);d.nextPlan=500;
   if(known){s.learned.add('watch1');s.learned.add('watch2')}
   const site=add(s,'watch',-18,-15);
   const ally=s.spawn('guard',-18,-15);ally.shelter=site.id;
   const enemy=d.red.spawn('guard',-16,-15);enemy.hold=true;
   run(d,.25);assert(d.visible({x:-3,z:-15}));return [enemy.damage,d.visible({x:2,z:-15})]
 };
 const [base,visible]=watch(false),[buff,extended]=watch(true);
 assert.equal(buff,base+2);assert(!visible&&extended);
 console.log('Build rate, repairs, garrison bonus and map vision verified')
}
