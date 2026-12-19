import {buildSync} from 'esbuild'
import assert from 'node:assert/strict'
const source=['settlement','duel','wildlife','match','roster'].map(m=>'export * from "./src/'+m+'"').join(';')
const bundle=buildSync({stdin:{contents:source,resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false})
const {Settlement,Duel,dist,health,wolf,alive,clear,allRoles}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
function run(s,n){for(let i=0;i<n;i++)s.tick(.05)}
function until(s,ok){for(let i=0;i<800&&!ok();i++)s.tick(.05);assert(ok(),String(ok))}
function farms(count=1){
 const s=new Settlement(),crew=s.units.slice(0,count)
 const mill=s.add('mill',-30,32,4.8,4.8,true),f=s.add('field',-23,33,5,4,true)
 s.paths.reset(s.sites);s.setAutoReseed(mill,true);f.amount=1
 assert.equal(s.orders(crew,f,f),count)
 return {s,f,mill,crew}
}
for(const repairing of [false,true])for(const d of [24.999,25,25.001]){
 const s=new Settlement(),u=s.units[0]
 const first=s.add('house',u.x-2,u.z+1,3,3,true)
 const next=s.add('house',u.x,u.z-d,3,3,true)
 if(repairing)next.damage=3;else next.progress=.3
 // Isolate the radius from random forest obstacles and building footprints.
 u.job=repairing?'repair':'build'
 const calls=[];s.task=(person,job,site)=>{calls.push([job,site.id]);return true}
 s.finishWork(u,first)
 assert.deepEqual(calls,d<=25?[[repairing?'repair':'build',next.id]]:[])
}
console.log('25-unit boundary is inclusive for builder and repair crews')
{
 const {s,f}=farms(),wood=s.stock[1]
 until(s,()=>f.reseeding)
 assert.equal(s.delivered[0],1);assert.equal(s.stock[1],wood-45)
 until(s,()=>f.progress===1)
 f.amount=1
 until(s,()=>f.reseeding)
 assert.equal(s.delivered[0],2);assert.equal(s.stock[1],wood-90)
 console.log('Single farmer delivers the last load and pays once per harvest')
}
{
 const {s,f}=farms(3),wood=s.stock[1]
 until(s,()=>f.reseeding)
 assert.equal(s.stock[1],wood-45)
 assert.equal(f.amount,0)
 const saved=new Settlement(s.save()),plot=saved.site(f.id)
 assert(saved.canAutoReseed)
 until(saved,()=>plot.progress===1)
 assert.equal(saved.stock[1],wood-45);assert.equal(plot.amount,plot.max)
 assert(saved.units.some(u=>u.target===f.id&&u.job==='collect'))
 s.cancel(f);assert.equal(s.stock[1],wood);assert.equal(f.amount,0);assert.equal(f.progress,1)
 run(s,300);assert.equal(f.amount,0);assert.equal(s.stock[1],wood);assert(!f.reseeding)
 console.log('Shared charge, refund, persistence and harvest resumption OK')
}
for(const why of ['mill','off','wood','queued']){
 const {s,f,mill,crew}=farms()
 if(why==='mill')mill.removed=true
 if(why==='off')s.setAutoReseed(mill,false)
 if(why==='wood')s.stock[1]=44
 if(why==='queued')s.orders(crew,{x:-28,z:35},undefined,'move',true)
 const wood=s.stock[1]
 run(s,620)
 assert.equal(f.amount,0,why);assert.equal(s.stock[1],wood,why);assert.equal(crew[0].job,'idle',why)
 const data=JSON.parse(s.save());data.sites.find(t=>t.id===f.id).ready=s.time+1
 const loaded=new Settlement(JSON.stringify(data));run(loaded,100)
 assert.equal(loaded.site(f.id).amount,0)
}
console.log('No free regrowth, no mill, opt-out, shortage, explicit queue and old saves OK')
function encounter(){
 const s=new Settlement(),d=new Duel(s,undefined,true)
 s.units=[]
 const u=s.spawn('worker',-24,32),w=wolf(9000000,{x:-20,z:32})
 s.paths.enableWildlife(s.structures);d.wolves=[w]
 assert(clear(s,w,u))
 return {s,d,u,w}
}
{
 const {s,d,w}=encounter()
 run(d,220)
 assert.equal(s.units.length,0);assert.equal(health(w),4)
 assert.equal(s.events.lost,1);assert(!s.permits('wolf'));assert(!allRoles.includes('wolf'))
 console.log('Unescorted villager falls, wolf HP',health(w),'/ 25')
}
{
 const {s,d,u,w}=encounter()
 s.learned.add('loom1');u.hpBonus=15
 run(d,230)
 assert(!alive(w)&&health(u)>0)
 console.log('Loom villager survives with',health(u),'HP')
}
{
 const {s,d,u,w}=encounter()
 const guard=s.spawn('guard',-24,31)
 assert(s.link([guard],'guard',[u.id]))
 run(d,240)
 assert(!alive(w)&&health(u)>0)
 console.log('Escort intercepts the wolf')
}
{
 const {s,d,u,w}=encounter()
 const wall=s.add('wall',-22,32,1,8,true)
 s.paths.buildings(s.structures)
 assert(!clear(s,w,u))
 run(d,150);assert(!u.damage)
 wall.removed=true;s.paths.buildings(s.structures)
 assert(d.attack([u],w));run(d,60);assert(w.damage>0)
 console.log('Closed wall blocks aggression and villagers can target exposed wolves')
}
{
 const s=new Settlement(),d=new Duel(s)
 assert(d.wildlife.length>0)
 const a=d.wildlife[0]
 a.damage=7
 run(d,12)
 const data=s.save(d.snapshot()),copy=new Duel(new Settlement(data),data)
 assert.deepEqual(copy.wolves,d.wolves)
 assert(d.wildlife.every(w=>[s.sites[0],d.redHall].every(h=>dist(w.den,h)>=24)))
 console.log('Spawn exclusion, movement and animal damage persisted')
}
{
 const seats=[1,2].map(team=>({team,bot:false,name:String(team)}))
 const {createGame}=await import('../mcp/simulation.mjs')
 const games=seats.map((_,i)=>createGame({map:'grand',seats,seed:12345},i))
 const peers=games.map(g=>g.match)
 for(const m of peers){
   const s=m.players[0],u=s.units[0],a=m.wildlife[0]
   assert(a)
   u.x=a.x;u.z=a.z
   const b=s.add('mill',s.capital.x+6,s.capital.z,4,4,true)
   m.apply(1,{op:'setAutoReseed',target:b.id,key:'on'});assert(!s.autoReseed)
   m.apply(0,{op:'setAutoReseed',target:b.id,key:'on'});assert(s.canAutoReseed)
   run(m,220)
   assert(!s.units.includes(u));assert.equal(health(a),4)
 }
 assert.equal(peers[0].checksum(),peers[1].checksum())
 console.log('Wolf attack and owner-only mill control stay in sync across seats')
}
