import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';

const source=['scale','map','settlement','duel','water','ratings','progression'].map(k=>"export * from './src/"+k+"'").join(';');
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
 until(sim,()=>sim.units.some(u=>u.role==='fishing'));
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

const {Settlement,Duel,bank,channels,gridWidth,water,maximum,roles,reach,power,armor,dist}=await load('islands');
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
 assert(sim.recruit(a,'trader'));until(sim,()=>sim.delivered[2]>0);
 const first=sim.delivered[2];run(sim,20);assert(sim.delivered[2]>first);
 const trader=sim.units.at(-1);assert.equal(trader.role,'trader');
 assert(sim.orders([trader],b,b));assert.equal(trader.job,'trade');
 assert(sim.recruit(a,'transport'));assert(sim.recruit(a,'galley'));
 until(sim,()=>!a.queue);const [f,g]=sim.units.slice(-2);
 assert(dist(f,g)>2.5);assert(water(g.x,g.z)&&water(f.x,f.z));
 for(const name of ['fleet1','fleet2','hull1','hull2']){
   assert(sim.startTopic(b,name));assert(!sim.startTopic(a,name));until(sim,()=>!b.upgrade)
 }
 assert.equal(g.rank,2);assert.equal(sim.spawn('galley',-72,191).rank,2);
 assert.equal(maximum(g),roles.galley.hp+24);assert.equal(reach(sim,'galley'),roles.galley.reach+2);
 assert.equal(power(sim,'galley'),roles.galley.power+4);assert.equal(armor(sim,'transport',true),5);
 const wood=sim.stock[1];assert(sim.recruit(a,'transport'));assert(sim.startTopic(b,'shipwright1'));
 until(sim,()=>!b.upgrade);sim.undoTraining(a);assert.equal(sim.stock[1],wood);
 assert(sim.recruit(a,'transport'));assert.equal(wood-sim.stock[1],76);sim.undoTraining(a);
 assert.equal(wood,sim.stock[1]);assert(sim.duration(a,'transport')<13);
 const old=sim.units[0];assert(sim.startTopic(sim.sites[0],'loom1'));run(sim,6);
 for(const u of [old,sim.spawn('worker',-84,158)])assert.equal(maximum(u),roles.worker.hp+15);
 const copy=new Settlement(sim.save());assert.equal(copy.rank('galley'),2);assert.equal(copy.fee('transport')[1],76);
 console.log('Sea trade, berths, shared ship research, refunds and worker protection passed')
}
{
 const sim=new Settlement(),duel=new Duel(sim);
 const ship=sim.spawn('galley',-67,158),target=duel.red.spawn('transport',-62,158);
 const rider=duel.red.spawn('guard',-85,158);rider.shelter=target.id;
 run(duel,.5);assert(target.damage>0);
 until(duel,()=>!duel.red.units.includes(target),35);
 assert(!duel.red.units.includes(rider));assert(sim.units.includes(ship));
 console.log('Naval combat and passenger cleanup passed')
}
