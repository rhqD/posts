import {buildSync} from 'esbuild'
import assert from 'node:assert/strict'

async function load(name){
 const f=buildSync({stdin:{contents:"export * from './src/match';export * from './src/scale';export * from './src/plots'",resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false,banner:{js:"const location={search:'?map="+name+"',hash:''};"}}).outputFiles[0]
 return import('data:text/javascript;base64,'+Buffer.from(f.contents).toString('base64'))
}
const seats=Array.from({length:8},(_,i)=>({name:'p'+i,team:i%2+1,bot:false}))
const run=(d,n)=>{for(let i=0;i<n;i++)d.tick(.05)}
for(const map of ['grand','highland','islands','forest']){
 const {Match,RemoteOrders,controls,index,starts}=await load(map)
 const camps=new Set(),banks=new Set()
 for(let i=0;i<128;i++){
   const seed=Math.imul(i+1,2654435761)>>>0
   const points=starts(seats,seed),duel=starts(seats.slice(0,2),seed)
   camps.add(JSON.stringify(duel[0]));banks.add(Math.sign(duel[0].x))
   assert(duel[0].x*duel[1].x<0)
   assert.deepEqual(starts(seats,seed),points)
   points.forEach((p,j)=>{
     assert(p.x*points[j%2].x>0)
     for(const other of points.slice(0,j))assert(Math.hypot(p.x-other.x,p.z-other.z)>=48)
   })
 }
 assert(camps.size>100&&banks.size===2)
 const a=new Match(seats,0,37188984),b=new Match(seats,7,37188984)
 assert.equal(a.checksum(),b.checksum())
 assert.equal(a.players.length,8)
 assert(a.visible(a.players[2].capital))
 assert(!a.visible(a.players[1].capital))
 const ids=new Set(a.blue.sites.map(s=>s.id))
 for(const s of a.players){
   for(const u of s.units){assert(!ids.has(u.id));ids.add(u.id)}
   assert.equal(s.buildings.length,1)
   assert(s.units.every(u=>s.owns(u)))
   assert(s.paths.path(s.units[3],{x:s.capital.x,z:s.capital.z+13}))
 }
 assert.equal(ids.size,a.blue.sites.length+32)
 const cmds=[]
 new RemoteOrders(a,c=>{cmds.push(c);return true})
 controls(a.blue).recruit(a.blue.capital,'worker')
 assert.equal(a.blue.capital.queue,0)
 const old=a.checksum()
 a.apply(7,cmds[0])
 a.apply(4,{op:'orders',ids:[a.blue.units[0].id],key:'move',p:{x:0,z:0}})
 a.apply(0,{op:'resign-wrong'})
 assert.equal(old,a.checksum())
 for(const m of [a,b]){
   m.apply(0,cmds[0])
   for(const [i,s] of m.players.entries()){
     const {x,z}=s.capital
     m.apply(i,{op:'orders',ids:[s.units[3].id],key:'move',p:{x,z:z+13}})
     m.apply(i,{op:'build',ids:[s.units[0].id],key:'house',p:{x,z:z-6}})
   }
   run(m,500)
   for(const [i,s] of m.players.entries()){
     assert.equal(s.units.length,i?4:5)
     assert.equal(s.buildings.length,2)
     assert.equal(s.buildings[1].progress,1)
     assert.equal(s.units[3].z,s.capital.z+13)
   }
 }
 assert.equal(a.checksum(),b.checksum())
 const s=a.blue,{x,z}=s.capital
 const gate=s.add('gate',x,z+11,3,1,true)
 s.paths.buildings(s.structures)
 const k=index(x,z+11)
 assert.equal(s.paths.grid(a.players[2].team)[k],0)
 assert.equal(s.paths.grid(a.players[1].team)[k],1)
 a.apply(2,{op:'toggleGate',target:gate.id})
 assert(!gate.locked)
 a.apply(0,{op:'toggleGate',target:gate.id})
 assert(gate.locked);assert.equal(s.paths.grid(a.players[2].team)[k],1)
 const guard=s.spawn('guard',x,z+10),friend=a.players[2].spawn('guard',x+1,z+10)
 a.apply(0,{op:'attack',ids:[guard.id],target:friend.id})
 assert(!guard.command)
 const foe=a.players[3].spawn('guard',x-1,z+10)
 a.apply(0,{op:'attack',ids:[guard.id],target:foe.id})
 assert.equal(guard.command,foe.id)
 run(a,6);assert(foe.damage>0);assert(!friend.damage)
 for(const i of [1,3,5]){a.apply(i,{op:'resign'});assert(!a.winner)}
 a.apply(7,{op:'resign'});assert.equal(a.winner,'blue')
 console.log(map,'8 seats, owners, independent commands, team fog and gates, combat, victory and replay OK')
}
{
 const {Match}=await load('islands')
 const list=[seats[0],{...seats[1],bot:true}]
 const a=new Match(list,0),b=new Match(list,1)
 for(const m of [a,b]){
   const s=m.players[0],u=s.units[0]
   m.apply(0,{op:'orders',ids:[u.id],key:'move',p:{x:0,z:0}})
   assert.equal(u.job,'idle')
   const bot=m.players[1]
   const crossing=()=>bot.units.find(u=>u.role==='transport'&&u.moving&&bot.garrison(u).length)
   for(let i=0;i<450&&!crossing();i++)run(m,20)
   const ship=crossing()
   assert(bot.buildings.some(b=>b.kind==='dock'&&b.progress===1))
   assert(ship?.moving&&bot.garrison(ship).length>0)
 }
 assert.equal(a.checksum(),b.checksum())
 for(const m of [a,b]){
   const landed=()=>m.players[1].active.some(u=>u.role==='guard'&&u.x<0)
   for(let i=0;i<180&&!landed();i++)run(m,20)
   assert(landed())
 }
 assert.equal(a.checksum(),b.checksum())
 console.log('Bot builds dock, boards troops, sails and lands in lockstep')
}
{
 const {Match}=await load('grand')
 const list=seats.map((p,i)=>({...p,team:i+1,bot:i>=2}))
 const a=new Match(list,0),b=new Match(list,1)
 for(let i=0;i<24;i++){
   run(a,100);run(b,100)
   assert.equal(a.checksum(),b.checksum())
 }
 for(const s of a.players.slice(2)){
   console.log('bot',s.owner,s.units.length,s.stock,s.buildings.map(b=>b.kind))
   assert(s.buildings.some(b=>b.kind==='barracks'&&b.progress===1))
   assert(s.units.length>4)
 }
 console.log('FFA replay with bots OK')
}

// Everyone simulates the same exits, regardless of their local enemy colours.
{
 const {Match,RemoteOrders,controls,footprint,tile,covers}=await load('grand')
 const clients=[0,1,2].map(i=>new Match(seats.slice(0,4),i))
 for(const m of clients){
   const [a,b,c]=m.players,{x,z}=a.capital,p={x:x-1,z:z+7}
   a.stock=[500,500,500,500]
   const guest=b.units[0],team=c.units[0]
   Object.assign(guest,p);Object.assign(team,p)
   assert.match(a.placement('house',p.x,p.z,0).reason,/敌方/)
   m.apply(0,{op:'alliance',target:1,key:'offer'})
   assert.match(a.placement('house',p.x,p.z,0).reason,/敌方/)
   m.apply(1,{op:'alliance',target:0,key:'accept'})
   assert.equal(a.placement('house',p.x,p.z,0).reason,'')
   m.apply(0,{op:'build',key:'house',p,ids:[a.units[0].id]})
   const site=a.buildings.find(s=>s.kind==='house')
   assert(site&&guest.exitRoute?.length&&team.exitRoute?.length)
   run(m,50)
   for(const u of [guest,team])assert(!covers(footprint(site),tile(u.x),tile(u.z)))
 }
 const out=[],a=clients[0].blue
 new RemoteOrders(clients[0],c=>{out.push(c);return true})
 controls(a).recruit(a.capital,'worker',true)
 assert.equal(out.length,1)
 for(const m of clients){
   m.apply(0,out[0])
   assert.equal(m.players[0].capital.queue,4)
   assert.equal(m.checksum(),clients[0].checksum())
 }
 console.log('Allied and team construction, pending pact, single batch command and peer checksums OK')
}
