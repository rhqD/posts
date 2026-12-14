import {buildSync} from 'esbuild';
import {strict as assert} from 'node:assert';

const src=buildSync({entryPoints:['src/settlement.ts'],platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0].contents;
const {Settlement,catalogue,resources,dist,home,roles,requiredAge}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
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

for(const [kind,source] of Object.entries(resources)){
 const sim=new Settlement(),team=farmers(sim);
 assert.equal(sim.capacity,8);
 assert.equal(team.length,3);
 assert.equal(sim.units[3].role,'scout');
 if(kind==='fish')continue; // the ship tests cover this water-only resource
 const field=kind==='field';
 if(field)sim.add('mill',24,25,4.8,4.8,true);
 const s=field?foundation(sim,kind):closest(sim,kind);
 assert.equal(sim.collect(sim.units[3],s),false);
 if(field)until(sim,()=>s.progress===1);
 else assert.equal(sim.orders(team,s,s),3);
 const i=source.good,before=sim.stock[i];
 until(sim,()=>team.some(u=>u.job==='store'));
 assert.equal(sim.stock[i],before,'cargo must reach a depot first');
 assert.ok(team.some(u=>u.load===10));
 until(sim,()=>sim.delivered[i]>0);
 assert.equal(sim.stock[i],before+sim.delivered[i]);
 if(kind==='gold'||kind==='rock')assert.equal(source.stock,750);
 until(sim,()=>!s.amount,Math.max(250,source.stock));
 if(field){
   assert.ok(s.ready>sim.time);
   until(sim,()=>!s.ready);
   assert.equal(s.amount,s.max);
   if(field)until(sim,()=>sim.delivered[i]>source.stock);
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
 const needed={field:'mill',stable:'barracks',range:'barracks',market:'mill',workshop:'smith'}[kind];
 if(needed){
   assert.match(sim.placement(kind,-23,33,0).reason,/需先建成/);
   sim.add(needed,26,24,4,4,true)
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
 until(restored,()=>restored.units.length===7);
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

// One drag must behave like one construction order even after saving mid-stroke.
for(const [kind,a,b] of [
 ['palisade',{x:-26,z:17},{x:-17,z:17}],
 ['wall',{x:-27,z:22},{x:-27,z:13}],
 ['wall',{x:-28,z:26},{x:-22,z:32}],
 ['palisade',{x:-29,z:14},{x:-20,z:18}]
]){
 const sim=new Settlement();sim.age=2;
 const before=sim.stock.slice(),rev=sim.paths.rev;
 const plan=sim.wallPlan(kind,a,b,0);
 assert.equal(plan.reason,'');assert.equal(plan.sites.length,4);
 const built=sim.buildWall(kind,a,b,0,farmers(sim));
 assert.equal(built.length,4);
 assert.equal(sim.paths.rev,rev+1);
 assert.deepEqual(sim.stock,before.map((n,i)=>n-4*catalogue[kind].cost[i]));
 for(const u of farmers(sim)){
   assert.equal(u.target,built[0].id);
   assert.deepEqual(u.orders.map(o=>o.site),built.slice(1).map(s=>s.id))
 }
 assert.equal(sim.wallPlan(kind,a,b,0).sites.length,0);
 const loaded=new Settlement(sim.save());
 until(loaded,()=>built.every(s=>loaded.site(s.id).progress===1),65);
 for(const site of built)assert.equal(loaded.site(site.id).rotation,site.rotation);
 for(let i=1;i<built.length;i++)assert(Math.abs(dist(built[i-1],built[i])-3)<1e-6)
}
{
 const sim=new Settlement(),a={x:-26,z:17},b={x:-17,z:17};
 const team=farmers(sim);
 assert.equal(sim.wallPlan('wall',a,b,0).sites.length,0);
 assert.equal(sim.wallPlan('palisade',a,b,0,p=>p.x<-21).sites.length,2);
 sim.stock[1]=17;
 const limited=sim.wallPlan('palisade',a,b,0);
 assert.match(limited.reason,/木材不足/);
 assert.equal(limited.sites.length,2);
 const built=sim.buildWall('palisade',a,b,0,team);
 assert.equal(sim.stock[1],1);assert.equal(built.length,2);
 sim.cancel(built[0]);assert.equal(sim.stock[1],9);
 until(sim,()=>built[1].progress===1);
 sim.stock[1]=100;
 const blocked=sim.wallPlan('palisade',a,b,0);
 assert.match(blocked.reason,/重叠/);assert.equal(blocked.sites.length,1);
 assert.equal(sim.buildWall('palisade',a,b,0,[sim.units[3]]),undefined);
 assert.equal(sim.stock[1],100)
}
{
 const sim=new Settlement(),a={x:-26,z:17},b={x:-20,z:17};
 const crew=farmers(sim),first=sim.build('palisade',-17,17,0,crew);
 const chain=sim.buildWall('palisade',a,b,0,crew,true);
 assert.equal(crew[0].target,first.id);
 assert.equal(crew[0].orders.length,3);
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
