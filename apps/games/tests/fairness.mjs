import assert from 'node:assert/strict'
import {createGame} from '../mcp/simulation.mjs'
function probe({seed=394,map='grand',bot=false,me=0}={}){
const seats=[0,1].map(i=>({name:'test'+i,team:1+i,bot:bot&&i===1}))
const g=createGame({map,seed,seats},me),m=g.match,[a,b]=m.players
const step=n=>{for(let i=0;i<n;i++)m.tick(.05)}
return {g,m,a,b,step}
}

for(const map of ['grand','forest','highland']){
 const march=dx=>{
   const {m,a,b,step}=probe({map,bot:true})
   for(let j=0;j<4;j++)b.spawn('guard',b.capital.x+j,b.capital.z+6)
   a.capital.x+=dx
   assert(!m.sees(b,a.capital))
   const orders=[],save=b.orders.bind(b)
   b.orders=(units,p,s,mode,...args)=>{
     if(mode==='advance'||mode==='move')orders.push([p.x,p.z])
     return save(units,p,s,mode,...args)
   }
   step(6)
   assert(orders.length)
   return orders
 }
 assert.deepEqual(march(0),march(10),map)
}
for(const me of [0,1])for(const flip of [-1,1]){
 const {a,b,step}=probe({me})
 a.units=[];b.units=[]
 const u=a.spawn('guard',-22,32),v=b.spawn('guard',-22+flip,32)
 u.damage=v.damage=74
 u.command=v.id;v.command=u.id
 step(5)
 assert.deepEqual([a.units.length,b.units.length,a.events.kills,b.events.kills],[0,0,1,1])
}
for (let map of ['grand','forest','islands']){
 const {g,m,a,b,step}=probe({map})
 let ok
 const h=a.capital
 outer:for(let r=14;r<35;r+=.5)for(let i=0;i<64;i++){
  const x=Math.round((h.x+r*Math.sin(i*Math.PI/32))*2)/2,z=Math.round((h.z+r*Math.cos(i*Math.PI/32))*2)/2
  if(!m.sees(a,{x,z}))continue
  const p=g.preview({kind:'house',x,z})
  if(!p.valid&&!p.reason?.includes('视野'))continue
  for(let offX=-1;offX<=1;offX+=.5)for(let offZ=-1;offZ<=1;offZ+=.5){
   const edge={x:x+offX,z:z+offZ}
   if(m.sees(a,edge)||m.known(edge))continue
   const before=g.entities({category:'enemies'}).total
   const query={kind:'house',x,z,radius:3}
   const sites=g.findSites(query)
   const foreign=b.spawn('guard',edge.x,edge.z)
   const current=g.preview({kind:'house',x,z})
   const byId=g.entities({category:'enemies',ids:[foreign.id]}).total
   const visible=m.sees(a,foreign)
   assert.deepEqual(g.findSites(query),sites)
   b.units.pop()
   assert.equal(byId,0)
   assert(!visible&&!before)
   assert.deepEqual(current,p)
   assert(!current.valid&&current.reason.includes('视野'))
   const mask=m.checkpointState().fog.get(a.owner).map
   const original=mask.slice()
   mask.fill(2)
   if(!g.preview(query).valid){mask.set(original);continue}
   b.units.push(foreign)
   assert.match(g.preview(query).reason,/敌方/)
   ok=true;break outer
  }
 }
 assert(ok,map)
}
{
const {g,m,a,b,step}=probe({map:'islands'})
a.units=[];b.units=[]
const ship=a.spawn('cannonship',-78,164), foe=b.spawn('galley',-69,164)
foe.stance='passive'
step(5)
assert(m.shells.length&&m.sees(a,foe))
g.sample();const cursor=g.eventPosition()
a.units=[];foe.damage=100
step(36)
g.sample();assert(!m.sees(a,foe))
assert.equal(a.events.kills,1)
assert.equal(g.tactical({fields:['battle']}).battle.kills,0)
assert.equal(g.changes({cursor,events:['killed']}).events.length,0)
}
for(const count of [0,3,7]){
const {g,m,a,b,step}=probe({map:'islands'})
a.units=[];b.units=[]
const ship=a.spawn('galley',-78,164), boat=b.spawn('transport',-76,164)
for(let i=0;i<count;i++){const troop=b.spawn('guard',-76,164);troop.shelter=boat.id}
boat.damage=117
step(5)
assert.equal(a.events.kills,1+count)
assert.equal(g.tactical().battle.kills,1)
assert.equal(g.changes({cursor:0,events:['killed']}).events.length,1)
}
{
 const checksums=[]
 for(const me of [0,1]){
   const {m,a,b,g,step}=probe({me})
   a.units=[];b.units=[]
   const hp=g.tactical({fields:['state']}).state.capital.hp
   for(const [s,e] of [[a,b],[b,a]]){
     const h=e.capital
     const u=s.spawn('siege',h.x+4.1,h.z)
     u.command=h.id
     h.damage=hp-1
   }
   step(5)
   assert.equal(m.winner,'draw')
   assert.equal(m.lost.size,2)
   assert.equal(g.tactical({fields:['state']}).state.draw,true)
   checksums.push(m.checksum())
 }
 assert.equal(checksums[0],checksums[1])
}
{
 const {m,a,b,step}=probe({bot:true})
 const h=a.capital
 const scout=b.spawn('scout',h.x+7,h.z)
 step(5)
 assert.deepEqual(b.scouted,[{x:h.x,z:h.z,seat:0}])
 scout.x=b.capital.x;scout.z=b.capital.z
 step(5)
 assert(!m.sees(b,h))
 assert.equal(b.scouted[0].x,h.x)
}
console.log('Fairness checks passed')

// A direct observation is required before a reservation can displace units,
// grant vision or reveal a new obstruction. All clients use the same order.
for(const [kind,blocked] of [['house',false],['house',true],['field',false],['palisade',false]]){
 const {g,m,a,b,step}=probe(),h=a.capital,u=a.units[0]
 const wall=kind==='palisade'
 const p={kind,x:h.x+26,z:h.z+2,...(wall?{x2:h.x+29,z2:h.z+2}:{})}
 if(!wall)assert.throws(()=>g.preview(p),/视野/)
 const scout=a.spawn('scout',p.x,p.z-2)
 step(5)
 assert(g.preview(p).valid&&!g.preview(p).deferred)
 scout.x=h.x;scout.z=h.z
 step(5)
 const before=g.preview(p),wood=a.stock[1]
 assert(before.valid&&before.deferred)
 if(blocked){
   b.add('house',p.x,p.z,4,4,true)
   a.paths.buildings(a.structures)
   assert.deepEqual(g.preview(p),before)
 }
 const order=g.order({action:wall?'wall':'build',...p,unitIds:[u.id]})
 m.apply(0,order)
 const plan=a.site(u.target)
 assert(plan.deferred)
 assert.equal(a.stock[1],wood-before.cost[1])
 step(10)
 assert(!m.sees(a,plan)&&!plan.removed&&!plan.progress)
 step(510)
 assert.equal(plan.removed,blocked)
 assert.equal(a.stock[1],blocked?wood:wood-before.cost[1])
 if(!blocked){
   assert.equal(plan.progress,1)
   assert(!plan.deferred)
   if(wall)assert.equal(a.buildings.filter(s=>s.kind===kind&&s.progress===1).length,3)
 }else{
   a.cancel(plan)
   assert.equal(a.stock[1],wood)
 }
}
console.log('Unexplored sites blocked, fog reservations private, refunds once, fields and walls built after arrival')
{
 const {a}=probe()
 const e=a.events,soldier=a.units[3]
 e.hit(soldier,1,false)
 assert(e.attackWarning(1))
 assert(!e.attackWarning(1.1))
 e.hit(soldier,3,false)
 assert(!e.attackWarning(3))
 e.hit(a.capital,3.1,false)
 assert(e.attackWarning(3.1))
 e.hit(a.capital,5,false)
 assert(!e.attackWarning(5))
 e.hit(a.capital,12,false)
 assert(e.attackWarning(12))
 e.hit(a.capital,22,false)
 assert(!e.attackWarning(40))
}
