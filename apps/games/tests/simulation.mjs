import {buildSync} from 'esbuild';
import {strict as assert} from 'node:assert';
const src=buildSync({entryPoints:['src/sim.ts'],platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0].contents;
const {Simulation,open,STRIDE}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
for(const count of [100,400,800,1000]){
 const sim=new Simulation(count,'patrol');
 for(let side=0;side<4;side++)assert.equal(sim.units.filter(u=>u.side===side).length,count/4);
 for(let i=0;i<140;i++)sim.step();
 assert.ok(sim.units.every(u=>open(u.x,u.z)));
 sim.reset(count,'march');
 for(let i=0;i<459;i++){
   sim.step();
   assert.ok(sim.units.every(u=>open(u.x,u.z)));
 }
 let crossed=sim.units.filter(u=>Math.sign(u.x)!==Math.sign(u.ox)).length;
 console.log('March',count,'crossed',crossed);
 assert.equal(crossed,count);
 sim.reset(count,'battle');
 for(let i=0;i<180;i++)sim.step();
 assert.equal(sim.data.length,count*STRIDE);assert.ok(sim.data.every(Number.isFinite));
 assert.ok(sim.points.every(p=>p>0));console.log('Battle',count,sim.points);
}
const sim=new Simulation(800);
const ids=sim.units.slice(0,100).filter(u=>u.side===0).map(o=>o.id);
sim.command({type:'move',ids,x:15,z:4});
for(let i=0;i<500;i++)sim.step();
assert.ok(ids.every(i=>sim.units[i].x>0));
assert.ok(sim.units.filter(u=>u.order).length===ids.length);
console.log('Selected squad crossed, other units continued patrol');
