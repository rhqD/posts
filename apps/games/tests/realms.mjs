import {buildSync} from 'esbuild'
import assert from 'node:assert/strict'
import {createGame} from '../mcp/simulation.mjs'
const source=['civilizations','settlement','ratings','roster','duel','flights','match'].map(n=>"export * from './src/"+n+"'").join(';')+";export {Scene} from 'three'"
const file=buildSync({stdin:{contents:source,resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0]
const {Settlement,Duel,available,packs,roles,armor,reach,Flights,Scene,catalogue,gap,hitValue,health}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'))
const frames=(s,n)=>{for(let i=0;i<n;i++)s.tick(.05)}
// Fixed-step siege trial, with a static castle and no defenses or repairs.
function trial(role,distance){
 const s=new Settlement(),d=new Duel(s)
 s.units=[];d.red.units=[];d.wolves=[]
 const {w,d:depth}=catalogue.castle
 const t=d.red.add('castle',-12,34,w,depth,true),u=s.spawn(role,t.x-w/2-distance,t.z)
 s.paths.buildings(s.structures);d.reveal()
 const shots=[]
 d.onShot=(a,target,time)=>shots.push([a.id,target.id,time])
 const hits=[]
 let step=0
 function advance(n){
   for(let i=0;i<n;i++){
     s.tick(.05);if(++step%5)continue
     const before=health(t)
     d.combat(s,d.red)
     if(before!==health(t))hits.push([step/20,gap(u,t)])
   }
 }
 return {s,d,t,u,shots,hits,advance}
}
{
 const {s,d,t,u,hits,shots,advance}=trial('siege',3)
 assert(d.attack([u],t))
 assert.equal(hitValue(s,u,t),96)
 assert.equal(armor(s,'siege',true),14)
 advance(5);assert(!t.damage)
 advance(100);assert(hits.length>0&&hits.every(([,gap])=>gap<=.95))
 assert.equal(shots.length,0)
 assert.equal(hitValue(s,u,d.red.spawn('guard',u.x,u.z)),4)
 assert.equal(roles.siege.title,'破阵车')
 assert.equal(roles.breaker.title,'轻型投石车')
 console.log('Ram walked to castle, first contact at',hits[0])
}
{
 const {s,d,t,u,hits,shots,advance}=trial('trebuchet',16)
 assert(d.attack([u],t))
 advance(219);assert.equal(shots.length,0)
 advance(1);assert.equal(t.damage,200)
 advance(2199);assert.equal(hits.length,11);assert.equal(health(t),100)
 advance(1);assert.equal(shots.length,12);assert(t.removed)
 assert.deepEqual(hits.map(x=>x[0]),Array.from({length:12},(_,i)=>11+10*i))
 console.log('Trebuchet hit times',hits.map(x=>x[0]))
 const old=JSON.parse(s.save());delete old.trebuchetTicks
 old.units[0].deployment=30
 assert.equal(new Settlement(JSON.stringify(old)).units[0].deployment,110)
}
{
 const {s,d,t,u,hits,advance}=trial('trebuchet',3.9)
 assert.match(d.attackBlocker([u],t),/太近/)
 assert(!d.attack([u],t))
 s.groupAction('hold',[u]);advance(240)
 assert(!hits.length)
 u.x=t.x-t.w/2-4
 advance(5);assert.equal(hits.length,1)
 assert(s.orders([u],{x:-26,z:34}))
 const x=u.x
 advance(100);assert.equal(u.deployment,120)
 const copy=new Settlement(s.save(d.snapshot()))
 assert.equal(copy.units[0].deployment,120)
 advance(120);assert.equal(u.x,x);assert.equal(u.deployment,0)
 advance(2);assert.notEqual(u.x,x)
 assert.equal(hits.length,1)
}
const originals=['crag','gale','grove','tide'].map(id=>packs.find(p=>p.id===id))
assert.deepEqual(originals.map(p=>[p.zh.name,p.zh.unit,p.unique.id]),[
 ['金朝','中都甲士','oathguard'],['蒙古','怯薛骑兵','windrider'],
 ['西夏','贺兰弓手','miststalker'],['南宋','江防战车','tidecart']
])
for(const pack of packs){
 const a=new Settlement(),d=new Duel(a)
 a.pack=pack;d.red.pack=packs[(packs.indexOf(pack)+1)%packs.length]
 const k=pack.unique.id
 assert.equal(roles[k].civilization,pack.id)
 assert.equal(roles[k].title,pack.zh.unit)
 assert.equal(pack.unique.armor.length,2)
 const b=a.add('castle',-24,35,7,6.6,true)
 a.stock=[900,900,900,900];a.age=3
 assert.deepEqual(available('castle',3,a.civilization),['elite','petard',k])
 assert.deepEqual(available('castle',4,a.civilization).sort(),['elite',k,'petard','royal','trebuchet'].sort())
 assert(!a.recruit(b,'trebuchet'))
 for(const other of packs)if(other!==pack)assert(!a.recruit(b,other.unique.id))
 assert(a.recruit(b,k))
 const save=a.save(d.snapshot()),copy=new Settlement(save),opponent=new Duel(copy,save).red
 assert.equal(copy.civilization,pack.id)
 assert.equal(opponent.civilization,d.red.civilization)
 copy.undoTraining(copy.site(b.id));assert.deepEqual(copy.stock,[900,900,900,900])
 if(pack.id==='crag'){assert.equal(armor(a,'guard',false),2);assert.equal(a.fee('guard')[0],43)}
 if(pack.id==='gale'){assert.equal(a.fee('knight')[2],50);assert.equal(a.speedOf('scout'),roles.scout.speed*1.10)}
 if(pack.id==='grove'){assert.equal(reach(a,'ranger'),6.3);assert.equal(a.fee('ranger')[1],32)}
 if(pack.id==='tide'){
   assert.equal(armor(a,'trebuchet',true),7);assert.equal(a.fee('trebuchet')[1],176)
   assert.equal(a.fee('galley')[1],79);a.learned.add('shipwright1');assert.equal(a.fee('galley')[1],63)
 }
}
{
 const side=new Settlement(),copy=new Settlement(side.save())
 assert.equal(copy.civilization,undefined)
 assert.deepEqual(available('castle',4),['elite','royal','petard','trebuchet'])
 const d=new Duel(side),at=side.spawn('trebuchet',-22,34),target=d.red.add('house',-12,34,4.1,3.6,true)
 d.red.units=[];d.reveal()
 assert(d.attack([at],target))
 const scene=new Scene(),fx=new Flights(scene,d)
 frames(side,219);d.combat(side,d.red)
 assert(!target.damage);assert.equal(at.deployment,219)
 const save=side.save(d.snapshot()),restored=new Settlement(save)
 assert.equal(restored.units.at(-1).deployment,219)
 frames(side,1);d.combat(side,d.red)
 assert.equal(at.deployment,220);assert(target.damage>100)
 const stable=side.save()
 fx.draw(side.time+.55);assert.equal(scene.children[1].count,1)
 fx.draw(side.time+2);assert.equal(scene.children[1].count,0)
 assert.equal(side.save(),stable)
 assert(side.orders([at],{x:-26,z:34}))
 const x=at.x,z=at.z
 frames(side,220);assert.equal(at.deployment,0);assert.equal(at.x,x);assert.equal(at.z,z)
 frames(side,4);assert(at.x!==x||at.z!==z)
}
{
 const side=new Settlement(),d=new Duel(side),scene=new Scene(),visual=new Flights(scene,d)
 const archer=side.spawn('ranger',-24,34),foe=d.red.spawn('guard',-20,34)
 d.reveal();d.attack([archer],foe);d.combat(side,d.red)
 assert(foe.damage>0)
 visual.draw(side.time+.2);assert.equal(scene.children[0].count,1)
 d.sight.fill(0);visual.draw(side.time+.21);assert.equal(scene.children[0].count,0)
 d.onShot(archer,foe,side.time+3);d.reveal();visual.draw(side.time+3.2);assert.equal(scene.children[0].count,0)
}
{
 const seats=originals.map(({id},i)=>({team:i+1,name:id,civilization:id,bot:false}))
 const a=createGame({map:'grand',seats},0),b=createGame({map:'grand',seats},3)
 const observer=createGame({map:'grand',seats},1,{watching:true})
 for(const g of [a,b,observer]){
   const p=g.match.players[0]
   p.stock=[1000,1000,1000,1000];p.age=4
   const fort=p.add('castle',p.capital.x+12,p.capital.z,7,6.6,true)
   const cmd={op:'recruit',target:fort.id,key:'windrider'}
   g.match.apply(0,cmd);assert.equal(fort.queue,0)
   g.match.apply(0,{...cmd,key:'oathguard'});assert.equal(fort.queue,1)
   g.match.apply(0,{...cmd,key:'trebuchet'});assert.equal(fort.queue,2)
   if(g===a){
     const trebuchet=g.catalog({category:'units',targetId:fort.id}).items.find(x=>x.kind==='trebuchet')
     assert.deepEqual([trebuchet.minRange,trebuchet.range,trebuchet.interval,trebuchet.packSeconds,trebuchet.deploySeconds,trebuchet.buildingDamage],[4,16,10,11,11,200])
     assert.deepEqual(g.catalog({category:'units',targetId:fort.id}).items.map(t=>t.kind).sort(),['elite','oathguard','petard','royal','trebuchet'])
     assert.throws(()=>g.order({action:'recruit',targetId:fort.id,kind:'windrider'}))
   }
   frames(g.match,64)
 }
 assert.equal(a.match.checksum(),b.match.checksum());assert.equal(a.match.checksum(),observer.match.checksum())
}
console.log('Registered packs, unique units, permissions, costs, refunds, saves, automatic deployment, visual-only flights, fog and shared simulation OK')
