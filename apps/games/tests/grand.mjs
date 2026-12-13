import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
const huge=process.argv.includes('--huge');
const file=buildSync({stdin:{contents:['settlement','map','duel','scale'].map(k=>"export * from './src/"+k+"'").join(';'),resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',define:{GRAND_MAP:'true',HUGE_MAP:String(huge)},write:false}).outputFiles[0];
const {grand,Settlement,Duel,west,eastern,river,bank,bridges,lakes,boundary,gridWidth}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
const point=k=>({x:(k%gridWidth-gridWidth/2)*.5,z:(Math.floor(k/gridWidth)-gridWidth/2)*.5});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const run=(sim,seconds)=>{for(let i=0;i<seconds*20;i++)sim.tick(.05)};
assert(grand);assert.equal((boundary/46)**2,huge?64:16);
const a=new Settlement(),p=a.paths;
assert.equal(bridges.length,huge?16:8);
for(const z of bridges){
 const x=river(z),route=p.path({x:x-8,z},{x:x+8,z});
 assert(route.length>24&&route.length<50);
 assert(route.map(point).some(q=>Math.abs(q.x-x)<.3&&Math.abs(z-q.z)<1.6))
}
for(const [x,z] of lakes){
 assert(a.placement('house',x,z,0).reason);
 assert(bank(point(p.free({x,z})).x,point(p.free({x,z})).z)>.5)
}
for(const x of [10-boundary,boundary-10])for(const z of [10-boundary,boundary-10]){
 const path=p.path(a.units[3],{x,z});assert(path.length>100);
 assert(distance(point(path[0]),{x,z})<10)
}
// An actual work order sent to an area beyond the old map should finish there.
let remote;
for(let x=huge?205:105;x<eastern.x+30&&!remote;x+=2)for(let z=-38;z<-16&&!remote;z+=2){
 if(!a.placement('house',x,z,0).reason)remote=a.build('house',x,z,0,a.units.slice(0,3))
}
assert(remote);run(a,huge?330:190);assert.equal(remote.progress,1);
assert(a.units.slice(0,3).every(u=>distance(u,remote)<7));
const b=new Settlement();
const trees=b.sites.filter(s=>s.kind==='tree');
assert(trees.length>6000);trees[0].removed=true;trees[0].amount=0;trees[1].amount=7;
b.paths.reset(b.sites);
const army=Array.from({length:192},(_,i)=>b.spawn('guard',west.x+i%16-8,west.z+15+Math.floor(i/16)));
const target=huge?{x:210,z:-149}:{x:100,z:-70};
const start=performance.now();
assert.equal(b.orders(army,target),army.length);
const took=performance.now()-start;
for(const u of army){
 let bridge=false;
 assert(u.route.length>300);
 for(const k of u.route){
   const {x,z}=point(k);assert.equal(p.base[k],0);
   if(bank(x,z)<0){
     assert(bridges.some(m=>Math.abs(z-m)<1.57&&Math.abs(x-river(m))<6.26));
     bridge=true
   }
 }
 assert(bridge);
}
run(b,20);
const save=b.save();
assert(save.length<(huge?900000:2000000));
const c=new Settlement(save);
assert(c.sites.find(s=>s.id===trees[0].id).removed);
assert.equal(c.site(trees[1].id).amount,7);
assert.throws(()=>new Settlement(JSON.stringify({format:2})),/incompatible/);
run(c,huge?335:185);
assert.equal(c.units.filter(u=>u.role==='guard'&&!u.route.length&&distance(u,target)<18).length,192);
const blue=new Settlement(),duel=new Duel(blue);
assert(duel.visible(west)&&!duel.visible(eastern));
run(duel,270);
assert(duel.red.age>=2&&duel.red.buildings.length>=4&&duel.raid>0);
const snapshot=blue.save(duel.snapshot());
const loaded=new Duel(new Settlement(snapshot),snapshot);
assert.equal(loaded.red.units.length,duel.red.units.length);
assert.equal(loaded.raid,duel.raid);
assert(loaded.visible(west)&&!loaded.visible(eastern));
if(huge){
 assert.equal(loaded.red.paths,loaded.blue.paths);
 assert.equal(c.index.trees.length,trees.length);
 assert.equal(c.site(trees[1].id).treeIndex,trees[1].treeIndex);
 assert.deepEqual(duel.sight,loaded.sight);
 assert.throws(()=>new Settlement(JSON.stringify({format:2,world:'long-river-1'})),/incompatible/)
}
console.log('Map',boundary*2,'per side,',trees.length,'trees,',bridges.length,'bridges, remote construction, AI, restored 192/192 arrivals, order',took.toFixed(1),'ms');
