import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {createGame,resumeGame} from '../mcp/simulation.mjs'
import {ruleset} from '../ruleset.mjs'
const run=(m,steps)=>{for(let i=0;i<steps;i++)m.tick(.05)}
async function snapshot(game,r,upload=true){
 const m=game.match,parts=[],at=m.frame/2,hash=m.checksum(),round=r.round
 let proof
 await game.offerCheckpoint(m,r,ruleset,{at,round,upload},hash,msg=>{
   assert(Buffer.byteLength(JSON.stringify(msg))<=4096)
   if(msg.type==='cpProof')proof=msg
   else parts.push(msg.data)
   return true
 })
 if(!upload)return proof.proof
 const data=parts.join('')
 const plain=gunzipSync(Buffer.from(data,'base64')).toString()
 assert(!/privateName|SECRET|chat|groupNames|alarms|token|ping|enemy":false/.test(plain))
 return {at,hash,round,proof:proof.proof,digest:proof.digest,data}
}
for(const map of ['grand','forest','highland','islands']){
 const seats=Array.from({length:4},(_,i)=>({team:i%2+1,bot:i>1,name:'privateName'+i}))
 const room={map,seed:3486312,round:1,seats,code:'SECRET'}
 const a=createGame(room,0),b=createGame(room,1)
 for(const g of [a,b]){
   const m=g.match,s=m.players[0],h=s.capital
   const market=s.add('market',h.x-6,h.z-6,4,4,true)
   s.stock[2]+=150
   assert(s.trade(market,0,true))
   s.groupNames[1]='SECRET'
   s.events.ping(h,0)
   m.apply(0,{op:'recruit',target:h.id,key:'worker'})
   const tree=s.nearby(h,16).find(x=>x.kind==='tree')
   s.collect(s.units[0],tree)
   run(m,1180)
   const f=s.add('field',h.x+8,h.z+9,5,4,true)
   f.amount=0
   s.orders([s.units[1]],f,f)
   if(map!=='islands')m.apply(0,{op:'orders',key:'move',ids:[s.units[3].id],p:{x:m.players[1].capital.x,z:m.players[1].capital.z+7}})
   const tower=s.spawn('siegetower',h.x,h.z+6),crew=s.spawn('ranger',h.x,h.z+6)
   crew.shelter=tower.id
   s.setStance(s.active,'passive')
   crew.stance='passive'
   const wall=m.players[1].add('wall',h.x,h.z+7.5,3,1,true)
   m.apply(0,{op:'wall',key:'palisade',ids:[s.units[2].id],p:{x:h.x+6,z:h.z-7},q:{x:h.x+10,z:h.z-7}})
   assert(s.structures.some(b=>b.kind==='palisade'&&b.wallMask&&b.w===b.d&&!b.rotation))
   s.paths.buildings(s.structures)
   tower.command=wall.id
   if(map==='grand'){
     const troops=[s.spawn('guard',h.x+6,h.z+2),s.spawn('siege',h.x+7,h.z+2)]
     assert.equal(s.orders(troops,{x:h.x+19,z:h.z+2}),2)
   }
   const tre=s.spawn('trebuchet',h.x+6,h.z+5)
   s.groupAction('hold',[tre])
   run(m,20)
   // Live observations and the post-match report use distinct counters.
   s.events.kills=9;s.events.confirmedKills=2
   s.events.razed=3;s.events.confirmedRazed=1
   const enemy=m.players[1].capital
   m.players[2].scouted=[{seat:1,x:enemy.x,z:enemy.z}]
 }
 // The same fields may have been populated in different orders after a JSON restore.
 const unit=b.match.players[0].units[0],x=unit.x
 delete unit.x
 unit.x=x+1
 assert.notEqual(a.match.checksum(),b.match.checksum())
 unit.x=x
 assert.equal(a.match.checksum(),b.match.checksum())
 const packet=await snapshot(a,room)
 assert.equal(packet.proof,await snapshot(b,room,false),'proof depends on local seat')
 const c=await resumeGame(room,1,false,ruleset,packet,600)
 const d=await resumeGame(room,-1,true,ruleset,packet,600)
 assert.deepEqual(c.match.blue.market.base,[117,100,130])
 assert.equal(c.match.players[0].market,c.match.players[1].market)
 for(const game of [a,b,c,d]){
   assert.equal(game.match.checksum(),packet.hash)
   const events=game.match.players[0].events
   assert.equal(events.battle().kills,2)
   assert.equal(events.battle().razed,1)
   assert.equal(events.battle(true).kills,9)
   assert.equal(events.battle(true).razed,3)
   assert.deepEqual(game.match.players[2].scouted,a.match.players[2].scouted)
   if(map==='grand')assert.equal(game.match.players[0].marches.plans[0].phase,'moving')
   for(const [team,f] of game.match.checkpointState().fog)
     assert.deepEqual(f.map,a.match.checkpointState().fog.get(team).map)
 }
 for(const game of [a,b,c,d]){
   assert.equal(game.match.players[0].units[1].job,'build')
   assert.equal(game.match.players[0].units.at(-1).deployment,20)
   const s=game.match.players[0],tower=s.units.find(u=>u.role==='siegetower'),crew=s.garrison(tower)[0]
   assert(crew&&tower.bridgeAt!==undefined)
   run(game.match,600)
   assert(!crew.shelter&&crew.z>tower.z)
   assert.equal(game.match.checksum(),a.match.checksum())
 }
 assert.equal((await snapshot(c,room,false)),(await snapshot(a,room,false)))
 assert(c.match.players[0].units[0].enemy)
 assert(!c.match.players[1].units[0].enemy)
 if(map==='grand'){
   for(const bad of [{at:300},{hash:'0'},{round:8},{digest:'0'},{proof:'0'},{data:packet.data.slice(0,-8)}])
     await assert.rejects(resumeGame(room,0,false,ruleset,{...packet,...bad},600))
   await assert.rejects(resumeGame(room,0,false,ruleset,packet,599))
   await assert.rejects(resumeGame({...room,seed:32},0,false,ruleset,packet,600))
   await assert.rejects(resumeGame(room,0,false,'old',packet,600))
 }
 console.log(map,'verified two seats and spectator at 60s + 30s, bytes',Buffer.from(packet.data,'base64').length)
}


// The physical state, a team's last observation and a spectator are distinct.
{
 const room={map:'grand',seed:73162,round:2,seats:[1,2,1].map(team=>({team,bot:false,name:'P'+team}))}
 const a=createGame(room,0),m=a.match,s=m.players[0],scout=s.units[3],home={x:scout.x,z:scout.z}
 const mine=s.sites.find(t=>t.kind==='gold'&&!m.known(t)&&!m.sees(m.players[1],t))
 mine.amount-=15
 scout.x=mine.x;scout.z=mine.z
 run(m,5)
 Object.assign(scout,home)
 run(m,5)
 mine.amount=0;mine.removed=true
 s.setRetreat([scout],true)
 run(m,590)
 m.apply(0,{op:'alliance',target:1,key:'offer'})
 m.apply(1,{op:'alliance',target:0,key:'accept'})
 const packet=await snapshot(a,room)
 const b=await resumeGame(room,2,false,ruleset,packet,300)
 const r=await resumeGame(room,1,false,ruleset,packet,300)
 const v=await resumeGame(room,-1,true,ruleset,packet,300)
 const read=g=>g.entities({category:'resources',ids:[mine.id]}).items
 assert.equal(read(b)[0].amount,mine.max-15)
 assert.equal(read(b)[0].visible,false)
 assert(b.match.players[0].units[3].retreat)
 assert.deepEqual(read(r),[])
 assert.deepEqual(read(v),[])
 for(const g of [a,b,r,v]){
   const match=g.match,[ally,opponent,mate]=match.players
   assert(match.sees(ally,opponent.capital)&&!match.sees(mate,opponent.capital))
   match.apply(1,{op:'alliance',target:0,key:'break'})
   assert(!match.sees(ally,opponent.capital)&&ally.explored(opponent.capital))
   run(match,600)
 }
 for(const g of [b,r,v])assert.equal(g.match.checksum(),a.match.checksum())
 console.log('Restored last sighting for teammate, unrelated opponent and spectator independently')
}
