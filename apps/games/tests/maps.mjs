import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
const source=['scale','map','settlement','geography','duel'].map(k=>"export * from './src/"+k+"'").join(';');
async function load(map,hash=''){
 const file=buildSync({stdin:{contents:source,resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false,
   banner:{js:'const location='+JSON.stringify({search:'?map='+map,hash})+';'}}).outputFiles[0];
 return import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'))
}
const run=(sim,seconds)=>{for(let i=0;i<seconds*20;i++)sim.tick(.05)};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const keys=new Set();
let previous;
for(const id of ['forest','islands']){
 const {battlefield,Settlement,Duel,bank,worldId,storageKey,passes,spine,west,eastern,bridges,gridWidth:N,boundary,ferries}=await load(id);
 assert.equal(battlefield,id);assert.equal(boundary,368);assert.equal(bridges.length,0);
 for(const mode of [true,false])keys.add(storageKey(id,mode));
 const cell=(x,z)=>Math.round(x*2)+N/2+(Math.round(z*2)+N/2)*N;
 const sim=new Settlement(),p=sim.paths;
 assert.equal(sim.structures.length,1);
 for(const s of sim.objects)assert(s.kind==='fish'?bank(s.x,s.z)<-.5:bank(s.x,s.z)>=.65);
 for(const k of ['gold','rock','deer','berry','tree'])for(const a of [west,eastern])
   assert(sim.nearby(a,20).some(s=>s.kind===k&&distance(s,a)<20));
 if(previous)assert.throws(()=>new Settlement(previous),/incompatible/);
 previous=sim.save();
 assert.equal(JSON.parse(previous).world,worldId);
 assert(previous.length<200000);
 const game=new Settlement(previous);
 assert.deepEqual(game.objects,sim.objects);
 const mine=game.objects.find(s=>s.kind==='gold'),sheep=game.objects.find(s=>s.kind==='sheep'&&s.w>1);
 mine.amount=59;sheep.amount=0;sheep.ready=38;
 const restored=new Settlement(game.save());
 assert.equal(restored.site(mine.id).amount,59);assert.equal(restored.site(sheep.id),undefined);
 const legacy=JSON.parse(game.save());delete legacy.mineStock;
 const migrated=new Settlement(JSON.stringify(legacy));
 assert.equal(migrated.site(mine.id).amount,559);
 assert.equal(new Settlement(migrated.save()).site(mine.id).amount,559);
 const empty=legacy.harvest.find(row=>row[0]===mine.id-(legacy.firstTree-legacy.depositCount));
 empty[1]=0;empty[4]=1;
 assert.equal(new Settlement(JSON.stringify(legacy)).site(mine.id),undefined);
 if(id==='forest'){
   assert(sim.index.trees.length>38000);
   const grid=p.blocked.slice();
   for(const z of passes){
     const x=spine(z),route=p.path({x:x-45,z},{x:x+45,z});
     assert(route&&route.length<190);
     for(let j=-24;j<=24;j++)for(let i=-7;i<=7;i++)grid[cell(spine(z+j*.5)+i*.5,z+j*.5)]=1
   }
   // Block only the three gaps. An orthogonal flood (diagonal corner
   // cutting is forbidden) must no longer reach the other half.
   const queue=new Int32Array(grid.length);
   queue[0]=p.free(west);grid[queue[0]]=2;
   let tail=1;
   for(let i=0;i<tail;i++){
     const k=queue[i];
     for(const a of [k-1,k+1,k-N,k+N])if(!grid[a]){grid[a]=2;queue[tail++]=a}
   }
   assert(tail>500000);assert.equal(grid[p.free(eastern)],0);
   const z=88,x=spine(z),a={x:x-53,z},b={x:x+53,z};
   const before=p.path(a,b);
   for(const s of sim.index.trees)if(Math.abs(s.z-z)<2&&Math.abs(s.x-x)<50){s.removed=true;s.amount=0}
   p.reset(sim.sites);
   assert(before.length>320);assert(p.path(a,b).length<220);
   assert(new Settlement(sim.save()).paths.path(a,b).length<220)
 }else{
   assert.equal(ferries.length,6);
   for(const {left,right,z} of ferries){
     const a=cell(left,z),b=cell(right,z);
     assert(!p.blocked[a]&&!p.blocked[b]);assert(p.base.slice(a+1,b).every(n=>n===1));
     assert(sim.placement('house',left,z,0).reason&&sim.placement('house',right,z,0).reason);
     for(const [from,to] of [[left,right],[right,left]]){
       const u=sim.units[3];u.x=from;u.z=z;
       assert.equal(sim.orders([u],{x:to,z}),1);run(sim,.35);assert.equal(u.voyage.to,to);
       run(sim,16);assert(!u.voyage&&u.x===to&&u.z===z)
     }
   }
   const {left,right,z}=ferries[2],u=sim.units[3];
   u.x=left;u.z=z;
   assert.equal(sim.orders([u],{x:(left+right)/2,z}),0);
   const embark=()=>{assert.equal(sim.orders([u],{x:0,z:0}),1);run(sim,3);assert(u.voyage&&bank(u.x,u.z)<0)};
   embark();
   const resume=new Settlement(sim.save());
   assert.deepEqual(resume.units[3].voyage,u.voyage);run(resume,35);
   assert(distance(resume.units[3],{x:0,z:0})<2);
   assert.equal(sim.orders([u],{x:left,z}),1);run(sim,25);
   assert(!u.voyage&&u.x===left);
   embark();sim.resetOrders(u);run(sim,12);
   assert(!u.voyage&&u.x===right&&u.job==='idle');
 }
 // Restore a whole formation en route. Ensure the shared search corridor
 // still works after a reload, for both passes and multi-leg sea crossings.
 const a=new Settlement();
 const army=Array.from({length:192},(_,i)=>a.spawn('guard',west.x+i%16-8,west.z+12+Math.floor(i/16)));
 const target={x:eastern.x,z:eastern.z+17};
 assert.equal(a.orders(army,target),192);run(a,25);
 const march=new Settlement(a.save());run(march,320);
 assert.equal(march.units.filter(u=>u.role==='guard'&&!u.voyage&&!u.moving&&distance(u,target)<18).length,192);
 const blue=new Settlement(),battle=new Duel(blue);
 assert(!battle.visible(eastern)&&!battle.known(eastern));
 if(ferries.length)assert(ferries.every(f=>battle.known({x:f.left,z:f.z})&&battle.known({x:f.right,z:f.z})));
 run(battle,272);
 const saved=blue.save(battle.snapshot()),loaded=new Duel(new Settlement(saved),saved);
 assert.deepEqual(loaded.sight,battle.sight);
 run(loaded,220);
 assert(loaded.red.age>=2&&loaded.raid>0&&loaded.blue.sites[0].damage>0);
 console.log(id,sim.index.trees.length,'trees, 192/192 arrivals, AI raid, save and restore OK');
}
assert.equal(keys.size,4);
assert.equal((await load('islands','#drill')).battlefield,'valley');
assert.equal((await load('forest','#drill')).battlefield,'valley')
