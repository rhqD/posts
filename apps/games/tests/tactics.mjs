import {buildSync} from 'esbuild'
import assert from 'node:assert/strict'
const {outputFiles:[f]}=buildSync({stdin:{contents:['settlement','duel','match','tactics','battle-events','table-orders','recon'].map(m=>'export * from "./src/'+m+'"').join(';'),resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false})
const {Settlement,Duel,Match,TableOrders,Recon,slotsFor,BattleEvents,dist,stanceOf}=await import('data:text/javascript;base64,'+Buffer.from(f.contents).toString('base64'))
const step=(d,n)=>{for(let i=0;i<n;i++)d.tick(.05)}
function field(){
 const s=new Settlement(),d=new Duel(s,undefined,true)
 s.units=[]
 return {s,d,enemy:d.red}
}
{
 const {s,d,enemy}=field()
 const cart=s.spawn('siege',-22,32),a=s.spawn('warden',-23,31),b=s.spawn('guard',-24,32)
 const rider=enemy.spawn('scout',-20,32)
 cart.stance='passive';rider.hold=true
 assert(s.link([a,b],'guard',[cart.id]))
 step(d,40)
 assert(rider.damage>0)
 assert.equal(a.leader,cart.id)
 assert.equal(s.link([a],'guard',[rider.id]),false)
 assert.equal(a.leader,cart.id)
 enemy.units=[]
 s.orders([cart],{x:-34,z:33})
 step(d,220)
 assert(dist(a,cart)<4.5)
 assert(s.link([a],'follow',[cart.id,b.id]))
 enemy.spawn('worker',a.x+1,a.z)
 step(d,15)
 assert(!a.chasing)
 s.units=s.units.filter(u=>u!==cart)
 step(d,7)
 assert.equal(a.leader,b.id)
 s.units=s.units.filter(u=>u!==b)
 step(d,7)
 assert(!a.link&&!a.leader&&!a.chasing)
 assert(s.link([a],'guard',[s.sites[0].id]))
 assert(!s.link([a],'follow',[s.sites[0].id]))
 s.groupAction('stop',[a]);assert(!a.link)
 console.log('Guard intercept, follow, replacement, target loss and building protection OK')
}
{
 const {s,d,enemy}=field()
 const a=s.spawn('guard',-24,32),foe=enemy.spawn('guard',-20,32)
 foe.stance='passive'
 s.setStance([a],'stand');step(d,20)
 assert.equal(a.x,-24);assert(!a.chasing)
 foe.x=-23;step(d,15);assert(foe.damage)
 const before=foe.damage
 s.setStance([a],'passive');step(d,30);assert.equal(foe.damage,before)
 assert(d.attack([a],foe));step(d,15);assert(foe.damage>before)
 s.groupAction('stop',[a]);assert.equal(stanceOf(a),'passive')
 s.setStance([a],'defensive');foe.x=-20;step(d,20)
 assert(a.x>-24);foe.x=-14;step(d,65)
 assert(Math.abs(a.x+24)<1&&!a.chasing)
 assert.equal(stanceOf(new Settlement(s.save()).units[0]),'defensive')
 console.log('Stand ground, passive override, defensive leash, return and save OK')
}
{
 const {s}=field()
 const slow=s.spawn('siege',-28,30),fast=s.spawn('scout',-27,30)
 const group=[fast,slow,...Array.from({length:7},(_,i)=>s.spawn('guard',-24+i,33))]
 const p={x:-23,z:39}
 const slots=slotsFor(group.slice(),'box',p)
 assert.deepEqual(slots.get(slow),p)
 for(const shape of ['square','column','line','box','stagger','flank']){
   const points=[...slotsFor(group.slice(),shape,p).values()]
   assert.equal(new Set(points.map(v=>JSON.stringify(v))).size,group.length)
 }
 s.setFormation('box',group);s.orders(group,p)
 assert.equal(slow.pace,fast.pace)
 assert.equal(fast.pace,s.speedOf(slow.role))
 s.orders([fast],p);assert(!fast.pace)
 const a=group[2]
 s.orders([a],{x:-24,z:37},undefined,'patrol')
 s.orders([a],{x:-28,z:36},undefined,'patrol',true)
 assert.equal(a.patrol.length,3)
 step(s,200)
 assert(a.patrol&&a.march)
 const copy=new Settlement(s.save()).units.find(u=>u.id===a.id)
 assert.deepEqual(copy.patrol,a.patrol)
 console.log('Six formations, shielded core, common pace, multi-leg patrol and save OK')
}
{
 const {s,d,enemy}=field()
 const a=s.spawn('guard',-24,32),post={x:-25,z:32}
 assert.equal(s.orders([a],post,undefined,'defend'),1)
 step(d,30)
 assert(dist(a,post)<1&&a.post)
 const foe=enemy.spawn('guard',-20,32)
 foe.stance='passive'
 step(d,24);assert(a.x>-24&&a.chasing)
 foe.x=-14
 step(d,70)
 assert(dist(a,post)<1&&!a.chasing)
 s.orders([a],{x:-29,z:33})
 assert(!a.post)
 const hall=s.sites[0]
 s.setRally(hall,a,a)
 step(d,60)
 assert(dist(hall.rally,a)<.5)
 const last={...hall.rally}
 s.units=[]
 step(d,10)
 assert(!hall.rallyUnit)
 assert.deepEqual(hall.rally,last)
 console.log('Area defenders return to post and mobile rallies retain their last point on loss OK')
}
{
 const feed=new BattleEvents()
 for(let i=0;i<10;i++)feed.hit({x:0,z:0,role:'guard'},i/10,false)
 feed.hit({x:80,z:-40,kind:'hall'},1,false)
 feed.hit({x:83,z:-44,role:'worker'},1,true)
 assert.equal(feed.sequence,3)
 assert.equal(feed.threats(2)[0].kind,'capital')
 assert.equal(feed.lost,1)
 assert.equal(feed.threats(18).length,0)
 console.log('Local warning coalescing, priority, loss totals and expiry OK')
}
{
 const seats=[1,2,1].map((team,i)=>({name:String(i),team,bot:false}))
 const {createGame}=await import('../mcp/simulation.mjs')
 const peers=[0,1,2].map(me=>createGame({map:'grand',seats,seed:394},me).match)
 const s=peers[0].players[0],g=s.units[3].id,ids=[g]
 const ally=peers[0].players[2].units[0].id,enemy=peers[0].players[1].units[0].id
 for(const d of peers){
   const a=d.players[0].units[3]
   d.apply(0,{op:'guard',ids,targets:[enemy]});assert(!a.link)
   d.apply(0,{op:'guard',ids,targets:[ally]});assert.equal(a.leader,ally)
   d.apply(0,{op:'formation',ids,key:'stagger'})
   d.apply(0,{op:'stance',ids,key:'defensive'})
   step(d,70)
 }
 assert.equal(new Set(peers.map(m=>m.checksum())).size,1)
 console.log('Guard orders, locked team vision and checksums across three perspectives OK')
 for(const d of peers){
   const me=d.players[0],home=me.capital
   const x=home.x,z=home.z+6
   const ram=me.spawn('siege',x,z),foot=me.spawn('guard',x+1,z)
   d.apply(0,{op:'orders',ids:[foot.id,ram.id],key:'advance',p:{x:x+14,z}})
   assert.equal(foot.march.mode,'advance')
   assert.equal(ram.column,foot.column)
   step(d,110)
 }
 assert.equal(new Set(peers.map(m=>m.checksum())).size,1)
 console.log('Immediate attack-move stays deterministic across seats')
}

{
 const {s,d,enemy}=field()
 const ram=s.spawn('siege',-22,32),escort=s.spawn('guard',-20,32),bait=enemy.spawn('worker',-16,32)
 bait.stance='passive';ram.stance='passive'
 assert(s.link([escort],'guard',[ram.id]))
 step(d,50)
 assert(!escort.chasing&&!bait.damage)
 bait.x=ram.x+4
 step(d,35)
 assert(escort.chasing||bait.damage)
 bait.x=ram.x+7
 step(d,40)
 assert(!escort.chasing&&dist(escort,ram)<4)
 console.log('Siege guards intercept near the engine and break pursuit at their leash')
}

{
 const {s}=field()
 const a=s.spawn('siege',-28,33),b=s.spawn('guard',-27,33)
 s.orders([a,b],{x:-21,z:33})
 const data=JSON.parse(s.save())
 // A local save made just before the old automatic advance would have fired.
 Object.assign(data.marches.plans[0],{phase:'gathering',stage:{x:-21,z:33},goal:{x:10,z:32},keys:[a.id],radius:4})
 for(const u of data.units)u.assembling=true
 const restored=new Settlement(JSON.stringify(data))
 assert.equal(restored.marches.plans.length,0)
 assert(restored.units.every(u=>!u.assembling&&!u.column&&u.job==='move'))
 step(restored,230)
 assert(restored.units.every(u=>!u.march&&u.job==='idle'&&Math.abs(u.x+21)<3))
 console.log('Restoring an old staging order keeps only the current move')
}

{
 const {s}=field()
 const ram=s.spawn('siege',-28,32),guard=s.spawn('guard',-27,31)
 const noop=()=>{}
 const xr=new TableOrders({sim:s,ghost:{},selected:new Set([ram.id,guard.id])},noop,noop,noop,noop)
 const choose=name=>{
   for(let n=0;n<4;n++){
     const menu=xr.menu().choices
     const button=menu.find(b=>b.title===name)
     if(button){button.run();return}
     menu.find(b=>b.title==='下一页')?.run()
   }
   assert.fail(name)
 }
 choose('战术与阵型')
 for(let page=0;page<4;page++){
   const buttons=xr.menu().choices
   assert(!buttons.some(b=>b.title==='集结进攻'))
   buttons.find(b=>b.title==='下一页')?.run()
 }
 xr.cancel()
 choose('攻击移动')
 xr.direct({point:{x:-13,z:34}})
 assert(!xr.aiming)
 assert([ram,guard].every(u=>u.march?.mode==='advance'))
 console.log('XR attack-move takes one destination with no extra command')
}

{
 const {createGame}=await import('../mcp/simulation.mjs')
 const seats=[1,2,3].map((team,i)=>({team,name:String(i),bot:false}))
 const m=createGame({map:'grand',seats,seed:394},0).match
 const [s,b,c]=m.players, r=new Recon(),{x,z}=s.capital
 const enemy=b.spawn('guard',x+5,z),ally=c.spawn('guard',x+6,z)
 const house=b.add('house',x+7,z+4,3,3,true)
 m.apply(0,{op:'alliance',target:2,key:'offer'})
 m.apply(2,{op:'alliance',target:0,key:'accept'})
 r.sample(m)
 assert.equal(r.nearby(s.units),1,'one enemy, even if many members see it')
 assert(!r.hint(enemy,1))
 const spot={x:enemy.x,z:enemy.z}
 enemy.x=100;enemy.z=90
 m.sight.fill(0);s.time+=1;r.sample(m)
 assert.equal(r.nearby(s.units),0)
 assert(r.hint(spot,.4).includes('1 秒前'))
 assert(!r.hint(ally,.4)&&!r.hint(enemy,.4))
 s.time+=89;r.sample(m)
 assert(!r.hint(spot,.4)&&r.hint(house,.4))
 m.sight.fill(2);r.sample(m)
 assert(!r.hint(house,.4))
 console.log('Last sighting age, alliance, visibility and front count OK')
}
{
 const s=new Settlement(),noop=()=>{},h=s.sites[0]
 s.stock[0]=1000
 s.add('house',h.x+9,h.z,3,3,true)
 const xr=new TableOrders({sim:s,focus:h,ghost:{},selected:new Set()},noop,noop,noop,noop)
 const recruit=xr.menu().choices.find(c=>c.batch)
 recruit.run();assert.equal(h.queue,1)
 recruit.batch();assert.equal(h.queue,5)
 console.log('XR short and long train actions use the same queue')
}
