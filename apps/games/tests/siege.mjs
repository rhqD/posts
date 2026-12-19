import {buildSync} from 'esbuild'
import assert from 'node:assert/strict'
const source=['settlement','duel','plots','walls','siege','roster','ratings'].map(n=>"export * from './src/"+n+"'").join(';')
const file=buildSync({stdin:{contents:source,resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0]
const {Settlement,Duel,hitValue,health,canRide,index,roles,wallAxes,oriented}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'))
function scene(){
 const s=new Settlement(),d=new Duel(s,undefined,true),r=d.red
 s.units=[];r.units=[]
 let step=0
 const advance=n=>{for(let i=0;i<n;i++){
   s.tick(.05)
   if(++step%5===0)d.combat(s,r)
 }}
 const panel=(z=34,kind='wall')=>{
   const wall=r.add(kind,-20,z,3,1,true)
   s.paths.buildings(s.structures)
   return wall
 }
 return {s,r,d,advance,panel}
}
{
 const {s,r,d}=scene()
 const gun=s.spawn('ballista',-24,34)
 const near=r.spawn('guard',-23,34)
 assert.match(d.attackBlocker([gun],near),/太近/)
 r.units=[]
 const friends=s.spawn('worker',-21,34)
 const line=Array.from({length:6},(_,i)=>r.spawn('guard',-17+i*-1,34)).reverse()
 const flank=r.spawn('guard',-20,35)
 assert(d.attack([gun],line[0]))
 d.combat(s,r)
 assert(line[0].damage>line[1].damage)
 assert(line.slice(0,5).every(t=>t.damage>0))
 for(const t of [friends,flank,line[5]])assert(!t.damage)
 const before=health(line[0]);d.combat(s,r);assert.equal(health(line[0]),before)
}
{
 const {s,r,d,panel}=scene()
 const gun=s.spawn('ballista',-20,30),a=r.spawn('guard',-20,33),b=r.spawn('guard',-20,36)
 const front=panel(),rear=panel(37)
 assert(d.attack([gun],a));d.combat(s,r)
 assert(a.damage&&!b.damage)
 s.time+=3
 assert(d.attack([gun],rear));d.combat(s,r)
 assert(!rear.damage&&!b.damage)
 s.time+=3
 assert(d.attack([gun],front));d.combat(s,r)
 assert(front.damage&&!b.damage)
}
{
 const {s,r,d,panel,advance}=scene()
 const t=panel(),u=s.spawn('petard',-20,30)
 const friend=s.spawn('worker',-19,33),enemy=r.spawn('guard',-21,33)
 advance(25)
 assert(!t.damage&&s.units.includes(u))
 assert(!d.attack([u],enemy))
 assert(d.attack([u],t))
 advance(5);assert(s.units.includes(u))
 advance(30)
 assert(!s.units.includes(u)&&s.events.lost===1&&t.removed)
 assert(enemy.damage>0&&!friend.damage)
 const after=enemy.damage;advance(20);assert.equal(enemy.damage,after)
}
{
 const {s,r,d,advance,panel}=scene()
 const target=panel(),u=s.spawn('petard',-20,31)
 const killer=r.spawn('knight',-20,30)
 assert(d.attack([u],target))
 u.damage=roles.petard.hp-1;killer.command=u.id
 d.combat(r,s);advance(50)
 assert(!s.units.includes(u)&&!target.damage&&!killer.damage)
}
{
 const {s,r,d,advance,panel}=scene()
 const ram=s.spawn('siege',-20,31),wall=panel()
 const squad=Array.from({length:5},()=>s.spawn('guard',-21,31))
 assert(!canRide('ranger','siege')&&!canRide('knight','siegetower')&&!canRide('siege','siegetower'))
 assert.equal(s.board(squad,ram),4)
 assert.equal(s.board([squad[4]],ram),0)
 advance(18)
 assert.equal(s.garrison(ram).length,4)
 assert.equal(s.speedOf('siege',ram),roles.siege.speed*1.4)
 assert.equal(Math.round(hitValue(s,ram,wall)),154)
 const saved=new Settlement(s.save()),loaded=saved.units.find(u=>u.id===ram.id)
 assert.equal(saved.garrison(loaded).length,4)
 assert(saved.unload(loaded));assert.equal(saved.garrison(loaded).length,0)
 assert.equal(hitValue(saved,loaded,wall),96)
 ram.damage=roles.siege.hp-1
 const killer=r.spawn('guard',ram.x,ram.z);killer.command=ram.id
 d.combat(r,s)
 assert(!s.units.includes(ram)&&squad.every(u=>s.active.includes(u)))
}
for(const blocked of [false,true]){
 const {s,d,advance,panel}=scene()
 const cart=s.spawn('siegetower',-20,29)
 const passengers=Array.from({length:6},(_,i)=>s.spawn(i%2?'ranger':'guard',-20,29))
 const target=panel(34,blocked?'palisade':'wall')
 if(blocked)panel(35.5)
 assert(!d.attack([cart],target))
 assert.equal(s.board(passengers,cart),6);advance(10)
 assert.equal(s.garrison(cart).length,6)
 assert(d.attack([cart],target))
 for(let i=0;i<100&&cart.bridgeAt===undefined;i++)advance(1)
 assert.notEqual(cart.bridgeAt,undefined)
 advance(20);s.groupAction('stop',[cart]);assert.equal(cart.bridgeAt,undefined)
 assert(d.attack([cart],target));advance(40);assert.equal(s.garrison(cart).length,6)
 advance(5)
 assert(!target.damage&&cart.z<34&&!cart.command)
 if(blocked)assert.equal(s.garrison(cart).length,6)
 else assert(passengers.every(u=>!u.shelter&&u.z>34&&!s.paths.base[index(u.x,u.z)]))
}
console.log('Siege tactics: bolt intersections, blast, loading, wrecks, bridge timer, cancellation and double wall OK')

for(const rotation of [0,1,.5,1.25]){
 const {s,d,r,advance}=scene()
 const a=wallAxes(rotation),{w,d:depth}=oriented(3,1,rotation)
 const wall=r.add('wall',-20,34,w,depth,true)
 wall.span=3;wall.rotation=rotation;s.paths.buildings(s.structures)
 const normal=p=>(p.z-wall.z)*a.x-(p.x-wall.x)*a.z
 const cart=rotation===0?s.spawn('siegetower',-24,34):s.spawn('siegetower',-20+4*a.z,34-4*a.x)
 const man=s.spawn('ranger',cart.x,cart.z);man.shelter=cart.id;man.stance='passive'
 assert(d.attack([cart],wall));advance(160)
 assert(!man.shelter&&normal(man)*normal(cart)<0,'no crossing from wall end / rotation '+rotation)
}
{
 const {s,d,panel,advance}=scene()
 const cart=s.spawn('siegetower',-20,33),crew=s.spawn('guard',-20,33)
 crew.shelter=cart.id
 const wall=panel()
 wall.progress=.5;assert(!d.attack([cart],wall));wall.progress=1
 assert(d.attack([cart],wall));advance(15)
 wall.removed=true;advance(40)
 assert(crew.shelter===cart.id&&!cart.command&&cart.bridgeAt===undefined)
 const gate=panel(34,'gate');assert(!d.attack([cart],gate))
}
console.log('Side approach, diagonal walls, gate refusal and vanishing target OK')
