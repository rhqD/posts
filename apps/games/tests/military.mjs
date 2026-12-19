import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
const file=buildSync({stdin:{contents:"export * from './src/settlement';export * from './src/duel'",resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0];
const {Settlement,Duel,health,maximum,trainer,catalogue,dist}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
const run=(d,seconds)=>{for(let i=0;i<seconds*20;i++)d.tick(.05)};
const add=(a,k,x,z)=>a.add(k,x,z,catalogue[k].w,catalogue[k].d,true);
assert.equal(Object.keys(catalogue).length,21);
for(const [role,kind] of Object.entries(trainer)){
 if(!['guard','ranger','scout','healer','elite','siege'].includes(role))continue;
 const a=new Settlement(),d=new Duel(a);
 a.stock=[2000,2000,2000,2000];a.age=4;a.sites[0].level=4;
 const one=add(a,kind,-23,34),two=add(a,kind,-32,34);
 a.paths.reset(a.sites);
 const unit=a.spawn(role,-24,28),hp=health(unit);
 assert.ok(a.recruit(one,role));assert.ok(a.recruit(two));
 assert.ok(a.startUpgrade(one));assert.ok(!a.startUpgrade(two));
 assert.equal(a.recruit(one,'worker'),false);
 assert(!one.upgrade);assert.equal(one.waiting.length,1);
 run(a,a.duration(one,role));
 assert.equal(unit.rank,0);assert.equal(one.upgrade.elapsed,0);
 run(a,one.upgrade.time);
 assert.equal(unit.rank,1);assert.equal(health(unit),hp+12);
 assert.ok(two.training>0||!two.queue);assert.equal(one.training,0);
 run(a,a.duration(one,role));
 assert.ok(!one.queue&&!two.queue);assert.ok(a.units.filter(u=>u.role===role).every(u=>u.rank===1));
 const save=a.save(d.snapshot()),b=new Settlement(save);
 assert.equal(b.spawn(role,-28,28).rank,1);assert.ok(b.units.filter(u=>u.role===role).every(u=>u.rank===1));
 assert.equal(d.red.spawn(role,14,-8).rank,0)
}
console.log('All six military branches, old and new units, concurrent training, faction isolation and reload');
{
 const a=new Settlement(),site=add(a,'barracks',-23,33);
 site.queue=2;site.line=['ranger','scout'];site.training=.75;
 const restored=new Settlement(a.save());run(restored,39);
 assert.deepEqual(restored.units.slice(-2).map(u=>u.role),['ranger','scout']);
}
{
 const a=new Settlement(),hall=a.sites[0],u=a.units[0];
 hall.damage=43;const wood=a.stock[1];
 a.orders([u],hall,hall);run(a,6);assert.equal(hall.damage,0);assert.equal(a.stock[1],wood-4);
 a.orders(a.units,hall,hall,'enter');run(a,8);
 assert.equal(a.active.length,0);
 const b=new Settlement(a.save());assert.equal(b.garrison(b.sites[0]).length,4);
 b.release(b.sites[0]);assert.equal(b.active.length,4);assert.equal(b.units.length,4);
 assert.equal(new Set(b.active.map(u=>[u.x,u.z].join())).size,4);
 const saved=b.save();assert.equal(new Settlement(saved).active.length,4);
}
{
 const a=new Settlement(),d=new Duel(a);
 const gate=add(a,'gate',-23,35);
 add(a,'wall',-26,35);add(a,'palisade',-20,35);a.paths.reset(a.sites);
 const from={...a.units[0],x:-23,z:33},to={x:-23,z:37};
 const direct=a.paths.path(from,to),detour=a.paths.path({...from,enemy:true},to);
 assert.ok(direct&&detour&&direct.length<detour.length);
 gate.level=2;assert.ok(maximum(gate)>catalogue.gate.hp);
 const tower=add(a,'watch',-26,31);
 const scout=a.units[3];a.orders([scout],tower,tower,'enter');run(a,15);
 assert.equal(scout.shelter,tower.id);
 tower.damage=maximum(tower)-1;
 const attacker=d.red.spawn('guard',-24,31);attacker.hold=true;
 run(d,.5);assert.ok(tower.removed);assert.ok(!scout.shelter);
}
{
 const a=new Settlement(),u=a.units[0],p={x:-23,z:33},q={x:-25,z:34};
 a.orders([u],p);a.orders([u],q,undefined,'move',true);
 a.groups[4]=[u.id];a.formation='line';
 const b=new Settlement(a.save()),unit=b.units[0];run(b,10);
 assert.ok(dist(unit,q)<.6);assert.equal(b.formation,'line');assert.deepEqual(b.groups[4],[unit.id]);
 b.orders([unit],p,undefined,'patrol');run(b,1.4);assert.ok(unit.march);
 let atP=false,atQ=false;
 for(let j=0;j<160;j++){b.tick(.05);if(dist(unit,p)<.5)atP=true;if(atP&&dist(unit,q)<.5)atQ=true}
 assert.ok(atQ);b.resetOrders(unit);assert.ok(!unit.march);
 const w=b.units.slice(0,3);
 for(const formation of ['square','line','column']){
   b.formation=formation;b.orders(w,{x:-24,z:37});
   const slots=w.map(t=>t.destination);
   assert.ok(dist(slots[0],slots[1])>1);
   assert.equal(new Set(slots.map(t=>[t.x,t.z].join())).size,3)
 }
}
{
 const a=new Settlement();a.age=2;
 const group=a.units.slice(0,2);
 const panel=add(a,'palisade',-20,34);a.paths.reset(a.sites);
 assert.ok(a.build('wall',-23,34,0,group,true));assert.ok(a.build('gate',panel.x,panel.z,0,group,true));
 run(a,20);assert.ok(a.buildings.every(s=>s.progress===1));
 const monument=add(a,'monument',-34,37),gold=a.stock[2];
 run(a,11);assert.equal(a.stock[2],gold+15);monument.level=4;run(a,10);assert.equal(a.stock[2],gold+50)
}
console.log('Legacy recruitment, walls, gate routing, shelters, repairs, monument, queued construction and patrol');
{
 const a=new Settlement(),d=new Duel(a),red=d.red;
 const u=a.spawn('guard',-24,34),h=a.spawn('healer',-25,34);u.damage=19;
 const enemy=red.spawn('worker',-21,34);d.nextPlan=100;
 u.hold=true;run(d,2);assert.ok(health(u)>56&&h.strike!==undefined);
 assert.equal(u.x,-24);assert.ok(!enemy.damage);
 a.orders([u],{x:-18,z:34},undefined,'advance');run(d,9);
 assert.ok(!red.units.includes(enemy));assert.ok(dist(u,{x:-18,z:34})<1);
}
{
 const raids=[];
 for(let i=0;i<3;i++){
   const a=new Settlement(),d=new Duel(a);d.setDifficulty(i);
   raids.push(d.nextRaid);
   const save=a.save(d.snapshot()),b=new Duel(new Settlement(save),save);
   assert.equal(b.difficulty,i);assert.equal(b.nextRaid,raids[i]);
   run(b,420);
   assert.ok(b.red.age>=2);
   console.log('Difficulty',i,'age',b.red.age,'military',b.red.units.filter(u=>u.role!=='worker').length,'raids',b.raid);
 }
 assert.ok(raids[0]>raids[1]&&raids[1]>raids[2])
}
console.log('Healing, hold, attack-move and combat resumption, three AI difficulties verified');
{
 const a=new Settlement(),p=a.spawn('guard',-23,31);
 a.orders([p],{x:-23,z:38});
 const route=p.route;
 assert.ok(route.length);
 add(a,'house',23,-35);a.paths.reset(a.sites);run(a,.05);
 assert.equal(p.route,route,'Keep the route when unrelated construction starts');
 const wall=add(a,'wall',-23,34);a.paths.reset(a.sites);run(a,.05);
 assert.notEqual(p.route,route,'Replan when a new wall cuts the route');
 for(let i=0;i<120;i++){
   a.tick(.05);assert.ok(Math.abs(p.x-wall.x)>wall.w/2||Math.abs(p.z-wall.z)>wall.d/2)
 }
 assert.ok(dist(p,{x:-23,z:38})<.5)
}
{
 const a=new Settlement(),d=new Duel(a),force=[];
 for(let i=0;i<192;i++)force.push(a.spawn(['guard','elite','ranger','scout'][i%4],-31+i%16,27+Math.floor(i/16)));
 const start=performance.now();
 assert.equal(a.orders(force,{x:16,z:-11},undefined,'advance'),192);
 const orderMs=performance.now()-start,steps=[];
 for(let i=0;i<680&&!d.winner;i++){
   const t=performance.now();d.tick(.05);steps.push(performance.now()-t)
 }
 assert.equal(d.winner,'blue');
 steps.sort((a,b)=>a-b);
 console.log('192-unit attack-move, command',orderMs.toFixed(1),'ms, simulation step p95',steps[Math.floor(steps.length*.95)].toFixed(2),'ms, max',steps.at(-1).toFixed(2),'ms')
}
