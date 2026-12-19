import {buildSync} from 'esbuild';
import {strict as assert} from 'node:assert';

const src=buildSync({stdin:{contents:"export * from './src/settlement';export * from './src/plots'",resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0].contents;
const {Settlement,catalogue,resources,dist,home,roles,requiredAge,index,footprint,covers,tile,gx,gz}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const until=(sim,test,seconds=60)=>{
 for(let i=0;i<seconds*20&&!test();i++)sim.tick(.05);
 assert.ok(test(),String(test)+' at '+sim.time);
};
const farmers=sim=>sim.units.filter(u=>u.role==='worker');
const closest=(sim,kind,p=home)=>sim.sites.filter(s=>s.kind===kind&&!s.removed).sort((a,b)=>dist(p,a)-dist(p,b))[0];
function foundation(sim,kind,p={x:-22,z:33},rot=1){
 for(let r=0;r<24;r++)for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
   if(Math.max(Math.abs(i),Math.abs(j))!==r)continue;
   const x=Math.round(p.x)+i,z=Math.round(p.z)+j;
   if(!sim.placement(kind,x,z,rot).reason){
     const site=sim.build(kind,x,z,rot,farmers(sim));
     if(site)return site;
   }
 }
 assert.fail('No site for '+kind);
}

// The AI can reject occupied sites early but must choose the same plots as
// normal placement, except that it never displaces workers to build.
{
 const s=new Settlement();
 s.stock.fill(1000);
 let open=0,blocked=0;
 for(const kind of ['house','field','palisade','dock','gate']){
   for(let x=-31;x<=4;x+=2)for(let z=12;z<=37;z+=2){
     const p=s.placement(kind,x+.23,z-.12,0);
     const free=!p.reason&&!s.units.some(u=>!u.shelter&&covers(p.plot,tile(u.x),tile(u.z)));
     assert.equal(s.vacant(kind,x+.23,z-.12),free,kind+' at '+x+','+z);
     if(free)open++;else blocked++
   }
 }
 assert(open&&blocked);
 s.canSee=()=>false;
 assert.equal(s.vacant('palisade',-23,34),false)
}

for(const [kind,source] of Object.entries(resources)){
 const sim=new Settlement(),team=farmers(sim);
 assert.equal(sim.capacity,8);
 assert.equal(team.length,3);
 assert.equal(sim.units[3].role,'scout');
 if(kind==='fish')continue; // the ship tests cover this water-only resource
 const field=kind==='field';
 const s=field?foundation(sim,kind):closest(sim,kind);
 assert.equal(sim.collect(sim.units[3],s),false);
 if(field)until(sim,()=>s.progress===1);
 else assert.equal(sim.orders(team,s,s),3);
 const i=source.good,before=sim.stock[i];
 until(sim,()=>team.some(u=>u.job==='store'));
 assert.equal(sim.stock[i],before,'cargo must reach a depot first');
 if(field){
   assert(!sim.buildings.some(b=>b.kind==='mill'));
   assert.equal(sim.site(team.find(u=>u.job==='store').target).kind,'hall')
 }
 assert.ok(team.some(u=>u.load===10));
 until(sim,()=>sim.delivered[i]>0);
 assert.equal(sim.stock[i],before+sim.delivered[i]);
 if(kind==='gold'||kind==='rock')assert.equal(source.stock,750);
 until(sim,()=>!s.amount,Math.max(250,source.stock));
 if(field){
   const wood=sim.stock[1]
   until(sim,()=>team.every(u=>u.job==='idle'))
   for(let j=0;j<450;j++)sim.tick(.05)
   assert.equal(s.amount,0);assert.equal(sim.stock[1],wood)
   assert.equal(sim.orders(team,s,s),team.length)
   assert.equal(sim.stock[1],wood-45)
   until(sim,()=>s.progress===1)
   assert.equal(s.amount,s.max)
   until(sim,()=>sim.delivered[i]>source.stock);
 }else{
   assert.ok(s.removed&&s.fallen);
   assert.equal(sim.site(s.id),undefined);
   if(kind==='tree')assert.ok(s.treeIndex>=0);
   if(kind==='sheep'||kind==='deer')assert(s.struck>0);
   if(['sheep','berry','deer'].includes(kind)){const loaded=new Settlement(sim.save());for(let j=0;j<1000;j++)loaded.tick(.05);assert(!loaded.site(s.id))}
 }
 console.log('Gather, deposit and deplete/replenish',kind);
}
for(const [kind,spec] of Object.entries(catalogue)){
 const sim=new Settlement();sim.stock=[500,500,500,500];const start=[...sim.stock];
 if(requiredAge(kind)>1){
   assert.match(sim.placement(kind,-23,33,0).reason,/时代/);
   sim.age=requiredAge(kind);
 }
 if(kind==='hall')sim.age=3;
 const needed={stable:'barracks',range:'barracks',market:'mill',workshop:'smith'}[kind];
 if(needed){
   assert.match(sim.placement(kind,-23,33,0).reason,/需先建成/);
   sim.add(needed,26,24,4,4,true)
 }
 if(kind==='gate'){
   const wall=sim.add('wall',-22,33,1,3,true);wall.rotation=1;
   sim.paths.reset(sim.sites)
 }
 const b=foundation(sim,kind);
 assert.equal(b.w,spec.d);
 assert.equal(b.d,spec.w);
 assert.deepEqual(sim.stock,start.map((n,i)=>n-spec.cost[i]));
 until(sim,()=>b.progress>0);
 assert.equal(sim.capacity,8);
 sim.cancel(b);
 assert.deepEqual(sim.stock,start);
 assert.ok(farmers(sim).every(u=>u.job==='idle'));
 const site=foundation(sim,kind);
 until(sim,()=>site.progress===1);
 assert.equal(sim.capacity,kind==='house'?13:kind==='hall'?20:8);
 sim.cancel(site);
 assert.equal(site.removed,false);
 if(kind==='barracks'){
   assert.ok(sim.recruit(site));until(sim,()=>!site.queue);
   assert.equal(sim.units.at(-1).role,'guard');
   assert.equal(sim.stock[2],start[2]-roles.guard.cost[2]);
 }
 console.log('Place, refund, finish',kind);
}
{
 const sim=new Settlement(),team=farmers(sim);
 const camp=foundation(sim,'lumber');
 const next=closest(sim,'berry');
 assert.equal(sim.orders([team[1]],next,next,'move',true),1);
 until(sim,()=>camp.progress===1);sim.tick(.05);
 assert.equal(sim.site(team[0].target).kind,'tree');
 assert.equal(team[1].target,next.id,'Shift order takes precedence over auto work');
 assert.equal(sim.site(team[2].target).kind,'tree');
 console.log('Queued player order takes precedence after construction')
}
for(const [kind,resource] of [['mill','berry'],['lumber','tree'],['quarry','rock'],['quarry','gold']]){
 const sim=new Settlement(),p={x:24,z:22},s=closest(sim,resource,p);
 const depot=foundation(sim,kind,s);
 until(sim,()=>depot.progress===1);
 const deliveries=[];
 sim.income=(site,i,n)=>deliveries.push([site.id,i,n]);
 if(kind!=='mill'){
   const valid=kind==='lumber'?['tree']:['rock','gold'];
   assert(farmers(sim).every(u=>u.job==='collect'&&valid.includes(sim.site(u.target)?.kind)));
   until(sim,()=>deliveries.length>0);
   assert.equal(deliveries[0][0],depot.id);
   assert(valid.some(r=>resources[r].good===deliveries[0][1]));
   deliveries.length=0;
 }
 const u=sim.units[0];
 for(const v of farmers(sim))sim.resetOrders(v);
 assert.ok(sim.collect(u,s));
 until(sim,()=>deliveries.length>0);
 assert.deepEqual(deliveries[0],[depot.id,resources[resource].good,10]);
 console.log('Cross the river, deliver',resource,'to',kind);
}
{
 const sim=new Settlement(),hall=sim.sites[0],before=[...sim.stock];
 assert.ok(!sim.build('house',home.x,home.z,0,farmers(sim)));
 assert.ok(!sim.build('house',-50,24,0,farmers(sim)));
 assert.deepEqual(sim.stock,before);
 sim.stock[1]=0;
 assert.ok(!sim.build('house',-21,33,0,farmers(sim)));
 assert.equal(sim.stock[1],0);
 for(let i=0;i<4;i++)assert.equal(sim.recruit(hall),true);
 sim.stock[0]+=40;
 assert.equal(sim.recruit(hall),false);
 sim.undoTraining(hall);
 assert.equal(sim.reserved,3);
 assert.equal(sim.stock[0],100);
 hall.rally={x:-21,z:32};
 const berries=closest(sim,'berry');
 sim.orders(farmers(sim),berries,berries);
 until(sim,()=>sim.units.some(u=>u.job==='store'));
 const restored=new Settlement(sim.save());
 assert.equal(restored.reserved,sim.reserved);
 assert.equal(restored.reserved+restored.units.length,7);
 assert.equal(restored.sites[0].training,hall.training);
 until(restored,()=>restored.units.length===7,75);
 assert.ok(restored.delivered[0]>=30);
 until(restored,()=>restored.units.slice(4).every(u=>u.job==='idle'));
 assert.ok(restored.units.slice(4).every(u=>dist(u,hall.rally)<1));
 console.log('Invalid locations, costs, population, refunds, rally, save during delivery and training');
}

{
 const sim=new Settlement();
 const pristine=sim.save();
 assert.deepEqual(new Settlement(pristine).treeLayout,sim.treeLayout);
 const tree=closest(sim,'tree'),worker=sim.units[0];
 assert.ok(sim.collect(worker,tree));
 until(sim,()=>worker.load===3);
 const data=JSON.parse(sim.save());
 const savedTrees=data.sites.filter(s=>s.kind==='tree');
 const [missing,wrong,removed,relocated]=savedTrees.filter(s=>s.id!==tree.id);
 savedTrees.find(s=>s.id===tree.id).treeIndex=999999;
 delete missing.treeIndex;
 wrong.treeIndex=tree.treeIndex;
 removed.treeIndex=-1;removed.removed=true;removed.amount=0;removed.fallen=sim.time-2;
 const oldPos=[relocated.x,relocated.z];
 relocated.x+=.125;relocated.amount=21;
 const restored=new Settlement(JSON.stringify(data));
 const forest=restored.sites.filter(s=>s.kind==='tree');
 assert.equal(new Set(forest.map(s=>s.treeIndex)).size,forest.length);
 assert.equal(restored.treeLayout.length,sim.treeLayout.length);
 assert.ok(!restored.treeLayout.some(([x,z])=>x===oldPos[0]&&z===oldPos[1]));
 for(const s of forest){
   const t=restored.treeLayout[s.treeIndex];
   assert.ok(t&&t[0]===s.x&&t[1]===s.z);
   assert.ok(Math.abs(t[2]*.68-s.w)<1e-8);
 }
 assert.equal(restored.site(removed.id),undefined);
 assert.equal(restored.site(relocated.id).amount,21);
 assert.deepEqual(restored.stock,data.stock);
 assert.equal(restored.units[0].load,3);
 assert.equal(restored.units[0].target,tree.id);
 const reloaded=new Settlement(restored.save());
 assert.deepEqual(reloaded.treeLayout,restored.treeLayout);
 assert.deepEqual(reloaded.sites,restored.sites);
 until(reloaded,()=>!reloaded.site(tree.id),120);
 assert.ok(reloaded.delivered[1]>=30);
 assert.equal(new Settlement().save(),pristine);
 console.log('Restore stale tree indices, retain woodcutting jobs and cleared trees, reload without drift');
}

// Render offsets and scale stay in the save. Ground occupation and work
// positions follow the same signed half-unit cells on either side of zero.
for(const [kind,r] of [['tree',2],['gold',2],['rock',2],['berry',1]]){
 const town=new Settlement(),u=town.units[0];
 town.sites=town.sites.slice(0,1);town.units=[u];
 const s=town.add(kind,-23.24,34.21,.56,.71);
 town.paths.reset(town.sites);
 const plot=footprint(s);
 assert.deepEqual(plot,footprint({...s,x:-22.77,z:33.76,w:2.2,d:2.15}));
 assert.deepEqual([plot.x,plot.z,plot.right-plot.left+1,plot.bottom-plot.top+1],[-46,68,2*r+1,2*r+1]);
 for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++){
   const k=index(-23+i/2,34+j/2),blocked=+(Math.max(Math.abs(i),Math.abs(j))<=r);
   assert.equal(town.paths.blocked[k],blocked);
   assert.equal(town.paths.redGrid[k],blocked)
 }
 assert(town.collect(u,s));
 const k=u.route[0];
 assert.equal(Math.max(Math.abs(tile(gx(k))-plot.x),Math.abs(tile(gz(k))-plot.z)),r+1);
 const saved=new Settlement(town.save()),old=saved.site(s.id);
 assert.deepEqual([old.x,old.z],[s.x,s.z]);assert.deepEqual(footprint(old),plot);
 assert.deepEqual(saved.paths.blocked,town.paths.blocked);
 s.amount=1;until(town,()=>s.removed);
 assert.equal(town.paths.blocked[index(-23,34)],0);
 assert.equal(town.placement('palisade',-23,34,0).reason,'')
}

// The preview, snapped construction anchor and both movement grids must
// agree exactly. Rotating a rectangular structure swaps its occupied axes.
for(const rotation of [0,1]){
 const town=new Settlement();
 town.sites=town.sites.slice(0,1);town.paths.reset(town.sites);
 const p=town.placement('lumber',-23.24,33.76,rotation);
 assert.equal(p.reason,'');
 const b=town.build('lumber',-23.24,33.76,rotation,farmers(town));
 assert.deepEqual([b.x,b.z],[-23,34]);assert.deepEqual(footprint(b),p.plot);
 assert.deepEqual([p.plot.right-p.plot.left+1,p.plot.bottom-p.plot.top+1],rotation?[9,11]:[11,9]);
 for(let i=-7;i<=7;i++)for(let j=-7;j<=7;j++){
   const k=index(-23+i/2,34+j/2),expected=+covers(p.plot,-46+i,68+j);
   assert.equal(town.paths.blocked[k],expected);
   assert.equal(town.paths.redGrid[k],expected)
 }
 town.cancel(b);assert.equal(town.placement('lumber',-23,34,rotation).reason,'')
}

// An occupied edge forbids building, a flush edge seals, and moving the
// panel one cell away must leave a usable lane. No inferred tree connectors.
for(const kind of ['tree','gold','rock']){
 const town=new Settlement();
 town.sites=town.sites.slice(0,1);
 const s=town.add(kind,-23.19,34.2,.7,.7);
 town.paths.reset(town.sites);
 assert.match(town.placement('palisade',-22.5,34.5,0).reason,/重叠/);
 for(const [x,open] of [[-21,false],[-19.5,true]]){
   const p=town.placement('palisade',x,34,0);
   assert.equal(p.reason,'');
   const b=town.add('palisade',p.x,p.z,p.w,p.d,true);
   b.wallMask=p.wallMask;
   town.paths.buildings(town.sites);
   for(const enemy of [false,true]){
     const route=town.paths.path({x:-21.5,z:32,enemy},{x:-21.5,z:36});
     assert.equal(route?.length===8,open)
   }
   b.removed=true
 }
 const other=town.add('rock',-21.5,34,1.9,1.9);
 town.paths.reset(town.sites);s.removed=true;town.paths.reset(town.sites,s);
 assert.equal(town.paths.blocked[index(-24,34)],0);
 assert.equal(town.paths.blocked[index(-22.5,34)],1);
 const prior=town.paths.blocked.slice();town.paths.reset(town.sites);
 assert.deepEqual(town.paths.blocked,prior);assert(!other.removed)
}
console.log('Shared construction cells, resource edges, rotation, save, abutment and one-cell lanes OK');

// Endpoints stop at the requested cell. A grazing tree in the middle
// splits the line into two fitted runs, leaving no invalid paid segments.
{
 const sim=new Settlement();sim.age=2;
 assert.deepEqual(sim.wallPlan('wall',{x:-28,z:26},{x:-22,z:32},0).valid,Array(5).fill(true));
 const clipped=sim.wallPlan('palisade',{x:-29,z:14},{x:-20,z:18},0);
 assert(clipped.woods);assert.deepEqual(clipped.valid,Array(7).fill(true))
}

// One drag must behave like one construction order even after saving mid-stroke.
for(const [kind,a,b] of [
 ['palisade',{x:-26,z:17},{x:-17,z:17}],
 ['wall',{x:-27,z:22},{x:-27,z:13}],
 ['wall',{x:-27.5,z:26},{x:-21.5,z:32}],
 ['palisade',{x:-35,z:11},{x:-26,z:15}]
]){
 const sim=new Settlement();sim.age=2;
 const before=sim.stock.slice(),rev=sim.paths.rev;
 const plan=sim.wallPlan(kind,a,b,0);
 const count=1+Math.max(...['x','z'].map(k=>Math.abs(Math.round(b[k]/1.5)-Math.round(a[k]/1.5))));
 assert.equal(plan.reason,'');assert.equal(plan.sites.length,count);
 const built=sim.buildWall(kind,a,b,0,farmers(sim));
 assert.equal(built.length,count);
 assert.equal(sim.paths.rev,rev);
 assert.deepEqual(sim.stock,before.map((n,i)=>n-count*catalogue[kind].cost[i]));
 for(const u of farmers(sim)){
   assert.equal(u.target,built[0].id);
   assert.deepEqual(u.orders.map(o=>o.site),built.slice(1).map(s=>s.id))
 }
 assert.equal(sim.wallPlan(kind,a,b,0).sites.length,0);
 const loaded=new Settlement(sim.save());
 until(loaded,()=>built.every(s=>loaded.site(s.id).progress===1),65);
 for(const site of built)assert.equal(loaded.site(site.id).rotation,site.rotation);
 for(const s of built)assert(s.w===s.d&&s.w===1.5&&s.rotation===0);
 for(let i=1;i<built.length;i++)assert.equal(Math.max(Math.abs(built[i-1].x-built[i].x),Math.abs(built[i-1].z-built[i].z)),1.5)
}
{
 const sim=new Settlement(),a={x:-26,z:17},b={x:-17,z:17};
 const team=farmers(sim);
 assert.equal(sim.wallPlan('wall',a,b,0).sites.length,0);
 assert.equal(sim.wallPlan('palisade',a,b,0,p=>p.x<-21).sites.length,3);
 sim.stock[1]=9;
 const limited=sim.wallPlan('palisade',a,b,0);
 assert.match(limited.reason,/木材不足/);
 assert.equal(limited.sites.length,2);
 const built=sim.buildWall('palisade',a,b,0,team);
 assert.equal(sim.stock[1],1);assert.equal(built.length,2);
 sim.cancel(built[0]);assert.equal(sim.stock[1],5);
 until(sim,()=>built[1].progress===1);
 sim.stock[1]=100;
 const blocked=sim.wallPlan('palisade',a,b,0);
 assert.equal(blocked.reason,'');assert(blocked.fitted);assert.deepEqual(blocked.valid,Array(6).fill(true));
 assert(blocked.sites[0].x<built[1].x&&blocked.sites[1].x>built[1].x);
 assert.equal(sim.buildWall('palisade',a,b,0,[sim.units[3]]),undefined);
 assert.equal(sim.stock[1],100)
}
{
 const sim=new Settlement(),a={x:-26,z:17},b={x:-20,z:17};
 const crew=farmers(sim),first=sim.build('palisade',-17,17,0,crew);
 const chain=sim.buildWall('palisade',a,b,0,crew,true);
 assert.equal(crew[0].target,first.id);
 assert.equal(crew[0].orders.length,5);
 until(sim,()=>chain.every(s=>s.progress===1));
 const snapshot=JSON.parse(sim.save());delete snapshot.mineStock;
 for(const k of ['gold','rock']){
   const deposits=snapshot.sites.filter(s=>s.kind===k);
   for(const s of deposits)s.max=s.amount=250;
   deposits[1].amount=73;
   deposits[2].amount=0;deposits[2].removed=true
 }
 let save=JSON.stringify(snapshot);
 for(let n=0;n<2;n++){
   const restored=new Settlement(save);
   for(const k of ['gold','rock']){
     const [fresh,partial,empty]=restored.sites.filter(s=>s.kind===k);
     assert.equal(fresh.amount,750);assert.equal(partial.amount,573);
     assert.equal(empty.amount,0);assert(empty.removed)
   }
   save=restored.save()
 }
}
console.log('Continuous walls, clipped costs, queued construction, old mineral deposits and reload OK');

// A trunk in the middle invalidates just its own panel. A waiting footprint
// is walkable, then the worker's first stroke closes only that panel.
{
 const sim=new Settlement(),a={x:-26,z:17},b={x:-17,z:17};
 // Keep both ends of the test crossing clear of the natural grove to the north.
 sim.sites=sim.sites.filter(t=>t.kind!=='tree'||dist(t,{x:-23,z:15})>5);
 const trunk=sim.add('tree',-23,17,.68,.68);
 sim.paths.reset(sim.sites);
 const team=farmers(sim),worker=team[0];
 const path=(x,enemy=false)=>sim.paths.path({x,z:15,enemy},{x,z:19});
 const before=path(-26),stock=sim.stock[1];
 assert.deepEqual(sim.wallPlan('palisade',a,b,0).valid,Array(6).fill(true));
 const batch=sim.buildWall('palisade',a,b,0,[worker]);
 assert(batch[1].x<trunk.x&&batch[2].x>trunk.x&&batch[3].x>batch[2].x);
 assert.equal(sim.stock[1],stock-24);
 assert.deepEqual(path(-26),before);assert.deepEqual(path(-26,true),before);
 const other=team[1];other.x=-26;other.z=17;
 until(sim,()=>batch[0].progress>0);
 assert(batch[0].progress<1);assert.equal(batch[1].progress,0);
 assert(!covers(footprint(batch[0]),tile(other.x),tile(other.z)));
 assert.notDeepEqual(path(-26),before);assert.equal(path(-20).length,8);
 until(sim,()=>batch.every(s=>s.progress===1));
 for(const enemy of [true,false]){
   for(const x of [-24,-22]){
     const route=path(x,enemy);
     assert(!route||route.length>8,'no shortcut through either tree seam')
   }
 }
 trunk.removed=true;sim.paths.reset(sim.sites);
 assert.equal(path(-23).length,8);assert.equal(path(-23,true).length,8)
}

// The worker places a separate gate site on a finished friendly panel.
{
 const sim=new Settlement(),crew=farmers(sim);
 const wall=(x)=>sim.add('wall',x,35,3,1,true);
 const left=wall(-26),center=wall(-23),right=wall(-20);
 sim.paths.reset(sim.sites);
 const route=(game,enemy=false)=>game.paths.path({x:-23,z:33,enemy},{x:-23,z:37});
 const detour=route(sim);assert(detour.length>8);
 const before=sim.stock.slice();
 assert(!sim.build('gate',-23,35,0,crew));sim.age=2;
 assert(!sim.build('gate',-23,30,0,crew));
 assert(!sim.buildWall('gate',{x:-23,z:30},{x:-20,z:30},0,crew));
 assert(!sim.build('gate',-23,35,0,[]));
 left.progress=0;assert(!sim.build('gate',-26,35,0,crew));
 left.progress=.7;assert(!sim.build('gate',-26,35,0,crew));left.progress=1;
 assert(!sim.startUpgrade(left)); // Walls are fortified at a university.
 left.upgrade={cost:[0,0,0,0],elapsed:0,time:8}; // pre-migration save
 assert(!sim.build('gate',-26,35,0,crew));sim.cancelUpgrade(left);
 assert.deepEqual(sim.stock,before);
 const base=sim.build('gate',-26,35,1,crew);assert(base&&base.id!==left.id);
 assert(left.removed&&base.kind==='gate'&&!base.upgrade&&base.gateBase.id===left.id);
 assert(!sim.build('gate',-26,35,0,crew));
 until(sim,()=>base.progress>0);
 const resumed=new Settlement(sim.save()),paused=resumed.site(base.id);
 assert.equal(paused.gateBase.id,left.id);paused.damage=50;resumed.cancel(paused);
 assert.equal(resumed.site(left.id).damage,50);
 assert.equal(resumed.site(left.id).kind,'wall');assert.deepEqual(resumed.stock,before);
 sim.cancel(base);assert.deepEqual(sim.stock,before);
 center.damage=catalogue.wall.hp/2;
 const one=sim.build('gate',-22.5,35,1,[crew[0]]),two=sim.build('gate',-20,35,0,[crew[1]]);
 assert.equal(one.rotation,0);assert.equal(one.x,-23);
 assert.equal(sim.researchAt('wall'),undefined);
 assert.equal(sim.researchAt('gate'),undefined);
 assert(!sim.toggleGate(one)&&!sim.startUpgrade(one));
 assert.deepEqual(route(sim),detour);assert.deepEqual(route(sim,true),detour);
 until(sim,()=>one.progress>0&&two.progress>0);
 const restored=new Settlement(sim.save()),gate=restored.site(one.id);
 assert.deepEqual(restored.stock,before.map((n,i)=>n-2*catalogue.gate.cost[i]));
 assert(!restored.site(center.id));assert.deepEqual(route(restored),detour);
 until(restored,()=>gate.progress===1&&restored.site(two.id).progress===1);
 assert.equal(gate.kind,'gate');assert(!gate.gateBase);
 assert.equal(gate.damage,catalogue.gate.hp/2);
 assert.equal(route(restored).length,8);assert.deepEqual(route(restored,true),detour);
 const visitor=restored.units[0];visitor.x=-23;visitor.z=33;
 assert(restored.task(visitor,'move',{x:-23,z:37}));
 assert(restored.toggleGate(gate));assert(!restored.paths.clearRoute(visitor));
 assert(route(restored).length>8&&route(restored).length<detour.length,'friendly unit takes other open gate');
 assert(restored.toggleGate(restored.site(two.id)));
 assert.deepEqual(route(restored),detour);assert.deepEqual(route(restored,true),detour);
 const locked=new Settlement(restored.save()),saved=locked.site(one.id);
 assert(saved.locked);assert.deepEqual(route(locked),detour);
 assert(locked.toggleGate(saved));assert.equal(route(locked).length,8);
 const red=new Settlement(undefined,locked);
 red.age=2;red.spawn('worker',-26,32);
 assert(!red.toggleGate(saved));assert(!red.build('gate',left.x,left.z,0,red.units));
 saved.enemy=true;locked.paths.reset(locked.sites);
 assert.equal(route(locked,true).length,8);assert.deepEqual(route(locked),detour);
 assert(red.toggleGate(saved));assert.deepEqual(route(locked,true),detour)
}
// Previously paid wall upgrade jobs retain their elapsed time and cost.
{
 const sim=new Settlement();sim.age=2;
 const old=sim.add('palisade',-23,35,3,1,true);
 old.upgrade={cost:[...catalogue.gate.cost],time:10,elapsed:9,toGate:true};
 const copy=new Settlement(sim.save()),stock=copy.stock.slice();
 until(copy,()=>copy.site(old.id).kind==='gate',2);assert.deepEqual(copy.stock,stock)
}
console.log('Independent worker-built gates, cancellation, construction, legacy saves, locks and routing OK');

// The two actual groves northwest of the starting hall form a diagonal pass.
{
 const town=new Settlement(),a={x:-29.5,z:23.5},b={x:-23.5,z:15};
 const across=(t,enemy=false)=>t.paths.path({x:-25,z:20,enemy},{x:-30,z:16});
 assert(across(town)&&across(town,true));
 const line=town.buildWall('palisade',a,b,0,farmers(town));
 assert.equal(line.length,5);assert(across(town));
 until(town,()=>line.every(s=>s.progress===1));
 for(const t of [town,new Settlement(town.save())]){
   assert.equal(across(t),null);assert.equal(across(t,true),null);
   assert.equal(t.wallPlan('palisade',b,a,0).sites.length,0)
 }
}
// Close a U-shaped grove by *dragging*, then ask both sides to cross.
// Manually placing a panel on each edge hides the fixed-length rounding bug.
function clearing(width,degrees=0){
 const t=new Settlement(),angle=degrees*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
 const at=(x,z)=>({x:-23+x*c-z*s,z:30+x*s+z*c});
 t.sites=[];t.units=t.units.slice(0,1);
 const inside=at(0,-3),outside=at(0,3),a=at(-width/2,0),b=at(width/2,0);
 Object.assign(t.units[0],inside);
 const plant=p=>t.add('tree',p.x,p.z,.72,.72);
 for(const j of [-width/2,width/2])for(let k=0;k<=6;k+=2)plant(at(j,-k));
 for(let j=2;j<width;j+=2)plant(at(j-width/2,-6));
 t.paths.reset(t.sites);
 const open=(game,enemy=false)=>game.paths.path(enemy?{...outside,enemy}:inside,enemy?inside:outside);
 assert(open(t));assert(open(t,true));
 return {t,a,b,inside,outside,open}
}
// Short, diagonal sections must not shift or widen when building a gate.
{
 const {t,a,b,open}=clearing(10,33);t.age=2;
 const parts=t.buildWall('palisade',a,b,0,t.units);
 until(t,()=>parts.every(s=>s.progress===1));
 const wall=parts[1],gate=t.build('gate',wall.x,wall.z,0,t.units);
 assert(gate&&gate.wallMask===wall.wallMask&&wall.rotation===0);
 assert.deepEqual(footprint(gate),footprint(wall));
 assert(!open(t)&&!open(t,true));
 until(t,()=>gate.progress===1);
 assert(open(t)&&!open(t,true));
 t.toggleGate(gate);assert(!open(t)&&!open(t,true))
}
for(const angle of [0,17,45,71,90,123,180,233,269,317]){
 for(const width of [8,8.5,9.5,10,11,12,13.5]){
   const {t,a,b,open}=clearing(width,angle);
   const team=farmers(t),kind=angle%2?'palisade':'wall';t.age=2;
   const plan=t.wallPlan(kind,a,b,0);
   assert(plan.fitted&&!plan.reason&&plan.sites.length);
   const stock=t.stock.slice();
   const built=t.buildWall(kind,a,b,0,team);
   assert.equal(built.length,plan.sites.length);
   assert.deepEqual(t.stock,stock.map((n,i)=>n-plan.cost[i]));
   assert.deepEqual(built.map(footprint),plan.plots);
   assert(open(t)&&open(t,true),'plans remain passable');
   until(t,()=>built.every(s=>s.progress===1));
   assert.equal(open(t),null);assert.equal(open(t,true),null);
   assert.equal(t.wallPlan(kind,b,a,0).sites.length,0,'no charge on reverse retrace')
 }
}
{
 const {t,a,b,open}=clearing(10);
 // The former drag from x=-28 to -18 put two full panels on the left
 // and omitted the rightmost two free cells.
 // The next trunk sits one cell back so it cannot seal the end by
 // diagonal corner contact after the first one is chopped.
 t.sites.find(s=>s.x===b.x&&s.z===28).z=27.5;
 for(const x of [-25,-22])t.add('palisade',x,30,3,1,true);
 t.paths.reset(t.sites);
 const legacy=new Settlement(t.save());assert(open(legacy));
 const stock=legacy.stock[1],patch=legacy.buildWall('palisade',b,a,0,farmers(legacy));
 assert.equal(patch.length,1);assert(patch[0].wallMask<511);
 assert.equal(legacy.stock[1],stock-4);
 const copy=new Settlement(legacy.save()),wall=copy.site(patch[0].id);
 assert.equal(wall.wallMask,patch[0].wallMask);assert(open(copy));
 until(copy,()=>wall.progress===1);
 const restored=new Settlement(copy.save());
 assert.equal(open(restored),null);assert.equal(open(restored,true),null);
 assert(!restored.wallPlan('palisade',a,b,0).sites.length);
 const tree=restored.sites.find(s=>s.kind==='tree'&&s.x===b.x&&s.z===b.z);
 tree.removed=true;restored.paths.reset(restored.sites,tree);
 assert(open(restored)&&open(restored,true),'cutting the end tree reopens the line')
}
{
 const {t,a,b,open}=clearing(3);
 const plan=t.wallPlan('palisade',a,b,0);assert.equal(plan.sites.length,1);
 assert(plan.sites[0].wallMask<511);
 const stock=t.stock[1];
 const first=t.buildWall('palisade',a,b,0,t.units)[0];
 t.cancel(first);assert.equal(t.stock[1],stock);assert(open(t));
 const sole=t.buildWall('palisade',a,b,0,t.units)[0];
 until(t,()=>sole.progress===1);
 assert.equal(open(t),null);assert.equal(open(t,true),null)
}
{
 const {t,a,b,open}=clearing(11);
 t.stock[1]=8;
 const plan=t.wallPlan('palisade',a,b,0);
 assert.equal(plan.sites.length,2);assert.match(plan.reason,/木材不足/);
 const built=t.buildWall('palisade',a,b,0,t.units);
 until(t,()=>built.every(s=>s.progress===1));
 assert(open(t)&&open(t,true),'unpaid sections must stay open');
 t.stock[1]=100;
 const last=t.buildWall('palisade',a,b,0,t.units);
 assert.equal(last.length,plan.points.length-built.length);
 until(t,()=>last.every(s=>s.progress===1));assert.equal(open(t),null)
}
console.log('Forest-to-forest drags, one-cell plugs, budgets, repair, reopening and reload OK');

// A fully enclosed courtyard catches even a one-cell diagonal shortcut.
// Only the owner's open gate or removal of the trunk should break the seal.
for(const rot of [0,.25,.5,1,2.75]){
 const town=new Settlement(),angle=rot*Math.PI/2,c=Math.cos(angle),s=Math.sin(angle);
 town.sites=[];
 const at=(a,b)=>({x:-23+a*c+b*s,z:34-a*s+b*c});
 const add=(k,a,b,r)=>{
   const {x,z}=at(a,b),q=r*Math.PI/2,w=Math.abs(Math.cos(q)),d=Math.abs(Math.sin(q));
   const panel=town.add(k,x,z,3*w+d,3*d+w,true);panel.rotation=r;return panel
 };
 for(const u of [-3,0,3]){
   if(u)add('wall',u,-4.5,rot);
   add('wall',u,4.5,rot);
   add('palisade',-4.5,u,rot+1);
   if(u)add('palisade',4.5,u,rot+1)
 }
 const gate=add('gate',4.5,0,rot+1),p=at(0,-4.5);
 const tree=town.add('tree',p.x,p.z,.68,.68);
 town.paths.reset(town.sites);
 const exit=enemy=>town.paths.path({...at(0,0),enemy},at(6,0));
 assert(exit(false));assert.equal(exit(true),null);
 town.toggleGate(gate);
 assert.equal(exit(false),null);assert.equal(exit(true),null);
 tree.removed=true;town.paths.reset(town.sites);
 assert(exit(true));assert(exit(false))
}
console.log('Enclosed straight and diagonal courtyards, gates and felled trees OK');

// Real opening woodline west of the town. The old 24-step route ran down
// its centre even with all trunks alive. Exercise movement as well as A*.
{
 const a={x:-27.5,z:25},b={x:-38.5,z:25};
 let town=new Settlement(),u=town.units[0];
 Object.assign(u,a);
 const trees=town.sites.filter(t=>t.kind==='tree'&&dist(t,{x:-33,z:24})<8);
 const outside=q=>trees.every(t=>Math.abs(q.x-t.x)>1||Math.abs(q.z-t.z)>1);
 assert(town.orders([u],b));
 let around=false;
 for(let i=0;i<250&&u.job!=='idle';i++){
   town.tick(.05);assert(outside(u),'no physical step inside a standing tree');
   around||=u.z<=20.5||u.z>=28;
   if(i===20){town=new Settlement(town.save());u=town.units[0]}
 }
 assert(around&&dist(u,b)<1&&u.job==='idle');
 const legacy=JSON.parse(town.save());
 Object.assign(legacy.units[0],{x:-33,z:24,job:'move',destination:a,route:[0,1,2]});
 const loaded=new Settlement(JSON.stringify(legacy)),old=loaded.units[0];
 assert(outside(old));assert.deepEqual(old.route,[]);
 until(loaded,()=>old.job==='idle');
 assert(dist(old,a)<1)
}

// A continuous row must block even at corner contact, for both factions.
// A gap made by chopping the middle tree must be usable immediately.
for(const diagonal of [false,true]){
 const town=new Settlement(),u=town.units[0];
 town.sites=town.sites.slice(0,1);town.units=[u];
 const trees=[];
 for(let i=-2;i<=2;i++)trees.push(town.add('tree',-23+i*2.5,34+(diagonal?i*2.5:0),.5,.5));
 town.paths.reset(town.sites);
 const a={x:-23,z:30},b={x:-23,z:38};
 const route=enemy=>town.paths.path({...a,enemy},b);
 for(const enemy of [true,false])assert(route(enemy).length>16);
 Object.assign(u,a);
 const tree=trees[2];tree.amount=1;
 assert(town.collect(u,tree));until(town,()=>tree.removed);
 for(const enemy of [true,false])assert.equal(route(enemy).length,16);
 const incremental=town.paths.blocked.slice();
 town.paths.reset(town.sites);
 assert.deepEqual(incremental,town.paths.blocked)
}

// A click inside a dense grove must not make the worker enter the interior
// or harvest a hidden tree through an outer one.
{
 const town=new Settlement(),u=town.units[0];
 town.sites=town.sites.slice(0,1);town.units=[u];
 u.x=-23;u.z=29;
 const trees=[];
 for(let z=-1;z<=1;z++)for(let x=-1;x<=1;x++)trees.push(town.add('tree',-23+2*x,34+2*z,.8,.8));
 town.paths.reset(town.sites);
 assert(town.orders([u],trees[4],trees[4]));
 assert.equal(u.target,trees[1].id);
 until(town,()=>u.load>0);
 assert(u.z<=30.5);assert.equal(trees[4].amount,trees[4].max);
 until(town,()=>town.delivered[1]>0);
 const reloaded=new Settlement(town.save());
 assert.deepEqual(reloaded.paths.blocked,town.paths.blocked)
}
console.log('Natural woodline detour, old routes, diagonal tree seals, felling, edge logging and delivery OK');

// Builders may stand on the plan. Nobody moves on hover or rejected payment.
// Follow an actual route even after a save in the middle of stepping aside.
for(const kind of ['house','field']){
 const a=new Settlement(),[worker,idle,traveller]=a.units;
 const point={x:-23,z:33};
 for(const u of [worker,idle,traveller])Object.assign(u,point);
 idle.good=1;idle.load=5;
 assert(a.task(traveller,'move',{x:-22,z:28}));
 const before=JSON.stringify(a.units);
 const plan=a.placement(kind,point.x,point.z,1);
 assert.equal(plan.reason,'');
 assert.equal(JSON.stringify(a.units),before);
 const wood=a.stock[1];a.stock[1]=0;
 assert(!a.build(kind,point.x,point.z,1,[worker]));
 assert.equal(JSON.stringify(a.units),before);
 a.stock[1]=wood;
 const site=a.build(kind,point.x,point.z,1,[worker]);
 assert(site);
 assert.equal(a.stock[1],wood-catalogue[kind].cost[1]);
 assert(worker.exitRoute?.length&&idle.exitRoute?.length&&traveller.exitRoute?.length);
 assert.equal(worker.job,'build');
 a.tick(.05);
 assert(dist(idle,point)>0&&dist(idle,point)<.3);
 const restored=new Settlement(a.save());
 const u=restored.units[1],job=restored.units[2];
 until(restored,()=>!u.exitRoute&&!job.exitRoute,4);
 assert(!covers(plan.plot,tile(u.x),tile(u.z)));
 assert.equal(u.load,5);assert.equal(u.good,1);
 assert.equal(job.job,'move');
 until(restored,()=>restored.site(site.id).progress===1);
 assert.equal(u.job,'idle');
 assert(dist(job,{x:-22,z:28})<.6);
 if(kind==='field')assert.equal(restored.units[0].job,'collect')
}
{
 const a=new Settlement(),b=a.sites[0],fee=a.fee('worker')[0];
 a.stock[0]=fee*7;
 assert(a.recruit(b,'worker',true));assert.equal(b.queue,4,'population cap');
 a.add('house',-23,33,4.1,3.6,true);
 assert(a.recruit(b,'worker',true));assert.equal(b.queue,5,'slot cap');
 assert(!a.recruit(b,'worker',true));assert.equal(a.stock[0],fee*2);
 for(let i=0;i<5;i++)a.undoTraining(b);
 assert.equal(a.stock[0],fee*7);
 a.stock[0]=fee*2+1;assert(a.recruit(b,'worker',true));
 assert.equal(b.queue,2);assert.equal(a.stock[0],1);
 a.undoTraining(b);assert.equal(b.queue,1);assert.equal(a.stock[0],fee+1)
}
console.log('Footprint evacuation, field work, saved orders and capped training batches OK');

// A large manual crew must not all cascade onto the next staffed foundation.
{
 const t=new Settlement();
 for(let i=0;i<5;i++)t.spawn('worker',-25+i,20);
 const [leader,...crew]=farmers(t);
 const first=t.build('palisade',-26,17,0,crew);
 const second=t.build('palisade',-23,17,0,[leader]);
 assert(first&&second&&crew.length>=5);
 assert(crew.every(u=>u.target===first.id));
 until(t,()=>first.progress>0);
 first.progress=.999;
 until(t,()=>first.progress===1);
 assert.equal(farmers(t).filter(u=>u.target===second.id).length,2);
 assert(t.orders(crew,second,second));
 assert(crew.every(u=>u.target===second.id))
}
// Use paid foundations and a separate crew. Completion can join a staffed
// site, including after reload, without ever picking up a manually stopped unit.
{
 const town=new Settlement(),[a,b,c]=farmers(town);
 const first=town.build('palisade',-26,17,0,[a,c]);
 const second=town.build('palisade',-23,17,0,[b]);
 const last=town.build('palisade',-17,17,0,[b],true);
 assert(first&&second&&last);
 town.groupAction('stop',[c]);
 const away={x:-21,z:32};
 assert(town.orders([b],away,undefined,'move',true));
 until(town,()=>first.progress>0);
 first.progress=.996;
 const loaded=new Settlement(town.save()),[builder,foreman,stopped]=farmers(loaded);
 until(loaded,()=>loaded.site(first.id).progress===1);
 assert.equal(builder.job,'build');
 assert.equal(builder.target,second.id);
 assert.equal(foreman.target,second.id);
 assert.equal(stopped.job,'idle');
 until(loaded,()=>loaded.site(last.id).progress===1);
 until(loaded,()=>dist(foreman,away)<.55);
 assert.equal(stopped.job,'idle');
 assert.equal(loaded.stock[1],240-12)
}
{
 const t=new Settlement(),[u]=farmers(t);
 const repair=t.sites[0],other=t.add('house',-24,32,3,3,true);
 const unfinished=t.add('house',-15,34,3,3,true);
 repair.damage=other.damage=8;unfinished.progress=.3;
 const enemy=t.add('palisade',-23,29,3,1,true);enemy.progress=.2;enemy.enemy=true;
 t.paths.reset(t.sites);
 const wood=t.stock[1];
 assert(t.orders([u],repair,repair));
 until(t,()=>!repair.damage);assert.equal(u.target,other.id);assert.equal(u.job,'repair');
 until(t,()=>!other.damage);assert.equal(u.job,'build');assert.equal(u.target,unfinished.id);
 until(t,()=>unfinished.progress===1);assert.equal(u.job,'idle');
 assert.equal(enemy.progress,.2);assert.equal(t.stock[1],wood-2)
}
{
 // A closer site surrounded by a sealed wall must not stall all the helpers.
 const t=new Settlement(),[u]=farmers(t);
 for(const s of t.sites)if(!s.building&&s.x<-10&&s.z>26)s.removed=true;
 const done=t.add('house',-23,29,3,3,true);done.progress=.999;
 const sealed=t.add('house',-23,36,2,2,true);sealed.progress=.4;
 for(const [x,z,w,d] of [[-23,33,7,1],[-23,39,7,1],[-26,36,1,7],[-20,36,1,7]])t.add('wall',x,z,w,d,true);
 const open=t.add('house',-35,32,3,3,true);open.progress=.4;
 t.paths.reset(t.sites);
 assert(t.orders([u],done,done));
 until(t,()=>done.progress===1);assert.equal(u.target,open.id);
 until(t,()=>open.progress===1);assert.equal(u.job,'idle');assert.equal(sealed.progress,.4)
}
for(const kind of ['berry','gold','rock','deer','sheep','tree']){
 const t=new Settlement(),[a,b]=farmers(t);
 const s=closest(t,kind);s.amount=1;
 const goal={x:-21,z:32};
 assert.equal(t.orders([a,b],s,s),2);
 assert(t.orders([b],goal,undefined,'move',true));
 until(t,()=>s.removed);
 until(t,()=>a.job==='collect'&&a.target!==s.id);
 assert.equal(t.site(a.target).kind,kind);
 until(t,()=>dist(b,goal)<.6&&b.job==='idle');
 assert.equal(b.load,0)
}
{
 const t=new Settlement(),[u,v]=farmers(t);
 const first=t.add('field',-23,33,5,4,true),next=t.add('field',-17,33,5,4,true);
 first.amount=1;
 assert.equal(t.orders([u,v],first,first),2);
 until(t,()=>first.amount===0);
 until(t,()=>[u,v].every(w=>w.job==='collect'&&w.target===next.id));
 assert(t.delivered[0]>0);
 assert.equal(first.amount,0);assert(!first.reseeding)
}
{
 // Saved before the optional construction marker was introduced.
 const t=new Settlement(),[u]=farmers(t);
 const batch=t.buildWall('palisade',{x:-26,z:17},{x:-20,z:17},0,[u]);
 const data=JSON.parse(t.save());
 for(const o of data.units[0].orders)delete o.construction;
 const loaded=new Settlement(JSON.stringify(data));
 until(loaded,()=>batch.every(w=>loaded.site(w.id).progress===1))
}
console.log('Nearest reachable jobs, repair chains, manual priority, same-resource continuation and saves OK');
