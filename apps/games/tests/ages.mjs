import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
const file=buildSync({entryPoints:['src/settlement.ts'],platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0];
const {Settlement,catalogue,requiredAge}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
const run=(sim,seconds)=>{for(let i=0;i<seconds*20;i++)sim.tick(.05)};
// Old saves stored elapsed seconds for an age but a fraction for the paused queue.
for(const [age,before,after] of [[1,20,130],[2,32,160],[3,45,190]]){
 const data=JSON.parse(new Settlement().save()),h=data.sites[0];
 data.age=h.level=age;
 h.upgrade={cost:[200,0,0,0],time:before,elapsed:before/2};
 h.queue=1;h.line=['worker'];h.training=.4;
 const loaded=new Settlement(JSON.stringify(data));
 for(const s of [loaded,new Settlement(loaded.save())]){
   const hall=s.sites[0];
   assert.deepEqual(hall.upgrade,{...h.upgrade,time:after,elapsed:after/2});
   assert.equal(hall.training,.4);assert.equal(s.duration(hall),25);
 }
}
const legacy=JSON.parse(new Settlement().save());
delete legacy.age;delete legacy.research;for(const s of legacy.sites)delete s.level;
let sim=new Settlement(JSON.stringify(legacy));
assert.equal(sim.age,1);
assert.equal(sim.sites[0].level,1);
const hall=()=>sim.sites[0], find=k=>sim.buildings.find(s=>s.kind===k);
function create(kind,x,z){
 const {w,d}=catalogue[kind];return sim.add(kind,x,z,w,d,true)
}
assert.ok(!sim.startUpgrade(hall()));
create('house',-23,34);
assert.ok(!sim.startUpgrade(hall()));
assert.ok(!sim.startUpgrade(find('house')));
sim.stock=[5000,5000,5000,5000];
create('lumber',25,36);create('lumber',30,37);
assert(!sim.startUpgrade(hall()));
create('quarry',30,12);
create('hall',25,22);
const other=()=>sim.buildings.filter(s=>s.kind==='hall')[1];
assert.ok(sim.recruit(hall()));run(sim,2);
const before=[...sim.stock],trained=hall().training;
assert.ok(sim.startUpgrade(hall()));
assert.ok(!sim.startUpgrade(hall()));
assert.ok(!sim.startUpgrade(other()));
run(sim,10);assert(hall().training>trained);
assert(!hall().upgrade);assert.equal(hall().waiting.length,1);
sim=new Settlement(sim.save());
assert.equal(sim.advancing.id,hall().id);
run(sim,13);assert.equal(hall().queue,0);
run(sim,10);
sim=new Settlement(sim.save());
assert.equal(hall().upgrade.elapsed.toFixed(1),'10.0');
assert.ok(sim.cancelUpgrade(hall()));
assert.ok(!sim.cancelUpgrade(hall()));
assert.deepEqual(sim.stock,before);
assert.ok(sim.startUpgrade(hall()));
assert.equal(hall().upgrade.time,130);
run(sim,129.95);assert.equal(sim.age,1);run(sim,.05);
assert.equal(sim.age,2);assert.equal(other().level,2);
assert.equal(sim.capacity,25);
assert.ok(!sim.startUpgrade(hall()));
for(const [i,k] of ['field','mill','barracks'].entries())create(k,-38+i*7,-30);
sim.paths.reset(sim.sites);
assert.ok(!sim.startUpgrade(hall()));
for(const kind of new Set(sim.buildings.map(b=>b.kind)))if(!['hall','house','field'].includes(kind))assert.ok(sim.startUpgrade(find(kind)));
assert.ok(sim.startTopic(hall(),'house2'));
assert.ok(sim.startTopic(find('mill'),'field2'));
run(sim,4);sim=new Settlement(sim.save());run(sim,12);
assert.ok(sim.buildings.every(s=>s.level===2));
assert.equal(sim.units.length,5);run(sim,15);
assert.equal(sim.units.length,5);
assert.equal(sim.capacity,27);
assert.equal(find('field').max,200);
assert.ok(!sim.startUpgrade(find('house')));
const market=create('market',-10,-37);
assert.ok(sim.trade(market,1,false));
assert.ok(!sim.trade(market,2,false));
assert.equal(sim.carry,10);
assert.ok(!sim.recruit(find('barracks'),'scout'));
assert.ok(!sim.recruit(find('barracks'),'ranger'));
const range=create('range',-1,-37);assert.ok(sim.recruit(range,'ranger'));
sim.undoTraining(range);
assert.ok(sim.startUpgrade(other()));
assert.equal(other().upgrade.time,160);
run(sim,13);sim=new Settlement(sim.save());run(sim,146.95);
assert.equal(sim.age,2);run(sim,.05);
assert.equal(sim.age,3);assert.equal(hall().level,3);
assert.ok(!sim.startUpgrade(hall()));
assert.ok(sim.startTopic(hall(),'house3'));run(sim,12);
assert.ok(!sim.startUpgrade(hall()));
assert.ok(sim.startTopic(find('mill'),'field3'));run(sim,12);
assert.ok(!sim.startUpgrade(hall()));
const school=create('academy',-15,-37);
assert.ok(!sim.startUpgrade(hall()));create('monastery',-26,-37);
assert.ok(!sim.startUpgrade(school));assert.ok(sim.startTopic(school,'works1'));
assert.ok(sim.startTopic(hall(),'haul1'));run(sim,12);
assert.ok(sim.learned.has('works1'));assert.equal(sim.carry,14);
assert.ok(sim.startUpgrade(hall()));assert.equal(hall().upgrade.time,190);
run(sim,189.95);assert.equal(sim.age,3);run(sim,.05);
assert.equal(sim.age,4);
assert.equal(sim.capacity,37);
assert.ok(!sim.startUpgrade(hall()));
assert.ok(sim.startTopic(hall(),'house4'));run(sim,16);
assert.ok(!sim.startUpgrade(find('house')));
assert.equal(sim.capacity,39);
assert.equal(create('hall',32,38).level,4);
assert.equal(create('house',16,32).level,4);
const trainedAt=sim.units.length;
assert.ok(sim.recruit(hall()));run(sim,24.95);assert.equal(sim.units.length,trainedAt);run(sim,.05);
assert.equal(sim.units.length,trainedAt+1);
for(const [kind,good] of [['mill',0],['lumber',1],['quarry',2],['quarry',3]]){
 const site=find(kind),u=sim.units[0],start=sim.stock[good];
 for(const n of [3,7]){
   Object.assign(u,{job:'store',load:n,good,target:site.id,rev:sim.paths.rev,route:[]});
   sim.tick(.05)
 }
 assert.equal(sim.stock[good],start+11)
}
console.log('Four ages, technology, cancellation, deposit bonuses, training, legacy and mid-research saves passed');
{
 const first=create('field',-30,5),second=create('field',-36,8);
 assert.equal(first.max,250);
 second.amount=73;
 const bill=[...sim.stock];
 assert(!sim.startUpgrade(first));assert.ok(sim.startTopic(find('mill'),'field4'));
 const paid=[...sim.stock];
 assert.ok(!sim.startUpgrade(second));
 assert.deepEqual(sim.stock,paid);
 const third=create('field',-14,34);
 run(sim,4);sim=new Settlement(sim.save());
 assert.ok(!sim.startUpgrade(sim.site(second.id)));
 assert.ok(sim.cancelUpgrade(find('mill')));assert.deepEqual(sim.stock,bill);
 assert.ok(sim.startTopic(find('mill'),'field4'));
 run(sim,16);
 assert.deepEqual(sim.stock,paid);
 for(const s of [first,second,third])assert.equal(sim.site(s.id).max,300);
 assert.equal(sim.site(second.id).amount,123);
 for(const s of sim.buildings.filter(s=>s.kind==='field'))s.removed=true;
 sim=new Settlement(sim.save());
 assert.equal(create('field',-30,4).amount,300);
 const prior=JSON.parse(sim.save());delete prior.research;delete prior.learned;
 const houses=prior.sites.filter(s=>s.kind==='house');
 houses[0].level=1;houses[1].level=3;
 sim=new Settlement(JSON.stringify(prior));
 assert.equal(sim.level('house'),3);
 assert.equal(find('house').level,3);
 assert.equal(create('house',12,29).level,3);
 console.log('One cost per technology, current, pending and future sites, migration and rebuilding verified');
}

{
 // Exercise every named research on two existing buildings and a newly finished one.
 const world=new Settlement();
 const first=kind=>world.buildings.find(b=>b.kind===kind);
 world.stock=[20000,20000,20000,20000];
 let count=0;
 for(let age=1;age<=4;age++){
   for(const kind of Object.keys(catalogue)){
     if(kind==='hall'||age<requiredAge(kind))continue;
     const {w,d}=catalogue[kind];
     if(!first(kind))world.add(kind,20,-25,w,d,true);
     const second=world.add(kind,20,-18,w,d,true);
     const lab=first(kind);
     if(age===1||['academy','smith','dock','house','field','wall','palisade','watch','gate','monument'].includes(kind)){assert.ok(!world.startUpgrade(lab));continue}
     assert.ok(world.startUpgrade(lab));
     const after=[...world.stock];
     assert.ok(!world.startUpgrade(second));assert.deepEqual(world.stock,after);
     run(world,lab.upgrade.time);
     assert.equal(lab.level,age);assert.equal(second.level,age);
     assert.equal(world.add(kind,19,27,w,d,true).level,age);
     assert.ok(!world.startUpgrade(second));count++
   }
   if(age<4){
     const tc=first('hall');
     assert.ok(world.startUpgrade(tc));run(world,tc.upgrade.time);
     assert.equal(world.age,age+1)
   }
 }
 assert.equal(count,27);assert.equal(world.carry,10);
 console.log('All 27 local research levels completed once across the four ages');
}
