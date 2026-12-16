import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';

const source=['scale','map','civilizations','settlement','duel','water','ratings','progression'].map(k=>"export * from './src/"+k+"'").join(';');
async function load(map){
 const file=buildSync({stdin:{contents:source,resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false,
   banner:{js:'const location='+JSON.stringify({search:'?map='+map,hash:''})+';'}}).outputFiles[0];
 return import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'))
}
function run(sim,seconds){
 for(let i=0;i<seconds*20;i++)sim.tick(.05)
}
function until(sim,goal,timeout=60){
 for(let i=0;i<timeout*20&&!goal();i++)sim.tick(.05);
 assert(goal(),String(goal)+' at '+sim.time)
}
const positions={valley:[-6,19],grand:[-76,129],highland:[-126,106],forest:[-147,63],islands:[-308,181]};
for(const [map,[x,z]] of Object.entries(positions)){
 const {Settlement,west,bank,water,channels,requirement}=await load(map);
 const sim=new Settlement(),team=sim.units.slice(0,3);
 assert.match(sim.placement('dock',west.x,west.z,0).reason,/岸线/);
 const fish=sim.objects.filter(s=>s.kind==='fish');
 assert(fish.length&&fish.every(f=>water(f.x,f.z)));
 assert(!sim.collect(team[0],fish[0]));
 const port=sim.build('dock',x,z,0,team);
 assert(port,map);until(sim,()=>port.progress===1,110);
 assert.equal(requirement(1,sim.buildings).includes('1/2'),true);
 assert(!sim.recruit(port,'galley'));assert(!sim.recruit(port,'worker'));
 assert(sim.recruit(port,'fishing'));
 run(sim,39.95);assert.equal(port.queue,1);run(sim,.05);assert.equal(port.queue,0);
 const id=sim.units.at(-1).id;
 const loaded=new Settlement(sim.save()),boat=loaded.units.find(u=>u.id===id);
 assert.equal(boat.job,'collect');
 const food=loaded.stock[0];until(loaded,()=>loaded.delivered[0]>0,120);
 assert(loaded.stock[0]>food);assert(bank(boat.x,boat.z)<0);
 if(map==='valley'){
   assert(!channels().path({x:-1,z:12},{x:-2,z:-9}),'a low bridge separates the two channels');
   const data=JSON.parse(sim.save());
   data.sites=data.sites.filter(s=>s.kind!=='fish');data.units=data.units.filter(s=>s.id!==id);
   const migrated=new Settlement(JSON.stringify(data));
   assert.equal(migrated.objects.filter(s=>s.kind==='fish').length,fish.length);
   assert.equal(migrated.site(port.id).kind,'dock');
   const site=loaded.site(boat.target);site.amount=1;
   until(loaded,()=>site.removed);until(loaded,()=>loaded.stock[0]>food+15);
   assert(!new Settlement(loaded.save()).site(site.id))
 }
 assert(!loaded.orders([boat],west));
 console.log(map,fish.length,'shoals, shoreline build, automatic fishing, reload and return to dock passed')
}

const {Settlement,Duel,bank,channels,gridWidth,water,maximum,roles,reach,power,armor,dist,realms}=await load('islands');
{
 const find=(s,x,z)=>{
   for(let i=-8;i<=8;i++)for(let j=-8;j<=8;j++){
     const plan=s.placement('lumber',x+i,z+j,0)
     if(!plan.reason)return plan
   }
   throw Error('Missing island test plot')
 }
 const s=new Settlement();s.pack=realms.gale
 const home=find(s,-102,158),island=find(s,0,158)
 const camp=s.add('lumber',home.x,home.z,home.w,home.d,true)
 s.paths.buildings(s.structures)
 const worker=s.spawn('worker',home.x,home.z+3)
 assert(s.paths.across(worker,island))
 assert(!s.campBlocker(camp))
 const before=s.stock.slice()
 assert(!s.relocate(camp,island.x,island.z,0))
 assert.equal(s.site(camp.id),camp);assert.deepEqual(s.stock,before)
 console.log('Relocation cannot bypass an ocean or consume an unreachable camp')
}
{
 for(const pack of [realms.tide,realms.crag]){
   const s=new Settlement();s.pack=pack;s.age=2;s.stock=[0,300,90,0]
   const dock=s.add('dock',-82,191,4.8,4.8,true)
   for(let i=0;i<3;i++)assert(s.recruit(dock,'galley'))
   until(s,()=>!dock.queue,140)
   assert.equal(s.units.filter(u=>u.role==='galley').length,3)
   const time=+s.time.toFixed(2)
   assert.equal(time,pack===realms.tide?121.6:135)
   assert.equal(300-s.stock[1],pack===realms.tide?237:270)
   console.log(pack.id,'three galleys',time,'seconds',300-s.stock[1],'wood')
 }
}
{
 const fleet=new Settlement(),to={x:78,z:-191};
 const ships=Array.from({length:25},(_,i)=>fleet.spawn('galley',-78+i%5,186+Math.floor(i/5)));
 const before=performance.now();
 assert.equal(fleet.orders(ships,to),ships.length);
 const elapsed=performance.now()-before;
 for(const u of ships){
   let x=u.x,z=u.z;
   for(const k of [...u.route].reverse()){
     const a=(k%gridWidth-gridWidth/2)/2,b=(Math.floor(k/gridWidth)-gridWidth/2)/2;
     assert(water(a,b)&&Math.hypot(x-a,z-b)<1.42);
     x=a;z=b
   }
   assert.deepEqual({x,z},to)
 }
 console.log('25 ships share one crossing, route order',elapsed.toFixed(1),'ms')
}
{
 // From the starting economy, build and pay for an actual crossing.
 const sim=new Settlement(),workers=sim.units.slice(0,3),passenger=sim.units[3]
 const landing={x:-37,z:158}
 assert.equal(sim.orders([passenger],landing),0)
 assert.equal(sim.placement('dock',-84,158,0).reason,'')
 const wood=sim.stock[1],port=sim.build('dock',-82,191,0,workers)
 assert(port)
 assert.equal(sim.stock[1],wood-105)
 assert(!sim.recruit(port,'transport'))
 until(sim,()=>port.progress===1,110)
 assert.equal(sim.orders([passenger],landing),0)
 assert(sim.recruit(port,'transport'))
 assert.equal(sim.stock[1],wood-200)
 until(sim,()=>sim.units.some(u=>u.role==='transport'))
 const ship=sim.units.find(u=>u.role==='transport')
 assert.equal(sim.orders([passenger],landing),0)
 assert.equal(sim.orders([ship],{x:-84,z:158}),1)
 until(sim,()=>ship.job==='idle')
 assert.equal(sim.board([passenger],ship),1)
 until(sim,()=>passenger.shelter===ship.id,95)
 assert.equal(sim.orders([ship],landing),1)
 until(sim,()=>!passenger.shelter)
 assert(passenger.x>-42&&bank(passenger.x,passenger.z)>0)
 assert.equal(sim.orders([passenger],{x:0,z:158}),1)
 assert.equal(sim.orders([passenger],{x:-90,z:158}),0)
 console.log('A dock alone provides no crossing. Paid transport, boarding and landing OK')
}
{
 const sim=new Settlement(),boat=sim.spawn('transport',-82,158);
 const team=Array.from({length:11},(_,i)=>sim.spawn(i%2?'guard':'worker',-89,158+i*.15));
 assert.equal(sim.board(team,boat),10);
 until(sim,()=>sim.garrison(boat).length===10);
 assert.equal(sim.active.includes(team[10]),true);
 assert.equal(sim.orders([boat],{x:-37,z:158}),1);
 run(sim,4);assert(bank(boat.x,boat.z)<-10);assert(!sim.unload(boat));
 const restored=new Settlement(sim.save()),ship=restored.units.find(u=>u.id===boat.id);
 assert.equal(restored.garrison(ship).length,10);
 until(restored,()=>ship.job==='idle');
 assert.equal(restored.garrison(ship).length,0);
 for(const original of team.slice(0,10)){
   const passenger=restored.units.find(u=>u.id===original.id);
   assert(passenger.x>-42&&bank(passenger.x,passenger.z)>0&&!passenger.voyage)
 }
 console.log('Private ship capacity, deep water, landing and mid-crossing save passed')
}
{
 const sim=new Settlement();sim.age=4;sim.sites[0].level=4;sim.stock=[2000,2000,2000,2000];
 const port=x=>{assert(!sim.placement('dock',x,191,0).reason);return sim.add('dock',x,191,4.8,4.8,true)};
 const a=port(-82),b=port(-54);
 assert(sim.recruit(a,'trader'));run(sim,35.95);assert.equal(a.queue,1);run(sim,.05);assert.equal(a.queue,0);
 until(sim,()=>sim.delivered[2]>0);
 const first=sim.delivered[2];run(sim,20);assert(sim.delivered[2]>first);
 const trader=sim.units.at(-1);assert.equal(trader.role,'trader');
 assert(sim.orders([trader],b,b));assert.equal(trader.job,'trade');
 assert(sim.recruit(a,'transport'));assert(sim.recruit(a,'galley'));
 run(sim,45.95);assert.equal(a.queue,2);run(sim,.05);assert.equal(a.queue,1);
 run(sim,44.95);assert.equal(a.queue,1);run(sim,.05);assert.equal(a.queue,0);
 const [f,g]=sim.units.slice(-2);
 assert(dist(f,g)>2.5);assert(water(g.x,g.z)&&water(f.x,f.z));
 for(const name of ['fleet1','fleet2','hull1','hull2']){
   assert(sim.startTopic(b,name));assert(!sim.startTopic(a,name));until(sim,()=>!b.upgrade);
   assert.equal(sim.duration(a,'galley'),27)
 }
 assert.equal(g.rank,2);assert.equal(sim.spawn('galley',-72,191).rank,2);
 assert.equal(maximum(g),roles.galley.hp+24);assert.equal(reach(sim,'galley'),roles.galley.reach+2);
 assert.equal(power(sim,'galley'),roles.galley.power+4);assert.equal(armor(sim,'transport',true),5);
 const wood=sim.stock[1];assert(sim.recruit(a,'transport'));assert(sim.startTopic(b,'shipwright1'));
 until(sim,()=>!b.upgrade);sim.undoTraining(a);assert.equal(sim.stock[1],wood);
 assert(sim.recruit(a,'transport'));assert.equal(wood-sim.stock[1],76);sim.undoTraining(a);
 assert.equal(wood,sim.stock[1]);assert.equal(sim.duration(a,'transport'),30.7);assert.equal(sim.duration(a,'galley'),18);
 const old=sim.units[0];assert(sim.startTopic(sim.sites[0],'loom1'));run(sim,6);
 for(const u of [old,sim.spawn('worker',-84,158)])assert.equal(maximum(u),roles.worker.hp+15);
 const copy=new Settlement(sim.save());assert.equal(copy.rank('galley'),2);assert.equal(copy.fee('transport')[1],76);
 console.log('Sea trade, berths, shared ship research, refunds and worker protection passed')
}
{
 const sim=new Settlement(),duel=new Duel(sim);
 // Keep this target at anchor. Amphibious AI is exercised in maps and match.
 duel.nextPlan=Infinity;
 const ship=sim.spawn('galley',-67,158),target=duel.red.spawn('transport',-62,158);
 const rider=duel.red.spawn('guard',-85,158);rider.shelter=target.id;
 run(duel,.5);assert(target.damage>0);
 until(duel,()=>!duel.red.units.includes(target),35);
 assert(!duel.red.units.includes(rider));assert(sim.units.includes(ship));
 console.log('Naval combat and passenger cleanup passed')
}
{
 const sim=new Settlement(),workers=sim.units.slice(0,3);
 const x=-82,z=191,ship=sim.spawn('transport',x+2,z);
 assert(water(ship.x,ship.z));
 const passenger=sim.units[3];passenger.shelter=ship.id;
 const p=sim.placement('dock',x,z,0);
 assert.equal(p.reason,'');
 const dock=sim.build('dock',x,z,0,workers);
 assert(dock&&ship.exitRoute?.length);
 for(let i=0;i<100&&ship.exitRoute;i++){sim.tick(.05);assert(water(ship.x,ship.z))}
 assert(!ship.exitRoute);
 assert(Math.abs(ship.x-x)>dock.w/2||Math.abs(ship.z-z)>dock.d/2);
 assert.equal(passenger.shelter,ship.id);
 console.log('Dock placement clears a friendly transport by water and keeps passengers aboard')
}
