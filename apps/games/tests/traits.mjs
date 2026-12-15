import {buildSync} from 'esbuild'
import assert from 'node:assert/strict'
import {createGame} from '../mcp/simulation.mjs'
const src=['settlement','duel','civilizations','ratings','plots'].map(n=>"export * from './src/"+n+"'").join(';')
const file=buildSync({stdin:{contents:src,resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0]
const {Settlement,Duel,realms,roles,armor,shieldLine,downhill,hitValue,altitude,index}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'))
const tick=(s,n)=>{for(let i=0;i<n;i++)s.tick(.05)}
{
 const s=new Settlement(),m=new Duel(s,undefined,true)
 s.pack=realms.crag
 const line=['guard','oathguard','warden','guard'].map((r,i)=>s.spawn(r,-18,-7+i))
 const target=line[0]
 s.groupAction('hold',line.slice(0,2));assert.equal(shieldLine(s,target),0)
 s.groupAction('hold',line);assert.equal(shieldLine(s,target),1)
 const hit=ranged=>{target.damage=0;m.hurt(m.red,s,target,12,ranged);return target.damage}
 assert.equal(hit(false),12-armor(s,'guard',false))
 assert.equal(hit(true),11-armor(s,'guard',true))
 line[1].shelter=s.sites[0].id
 line[2].damage=999
 assert.equal(hit(true),12-armor(s,'guard',true))
 delete line[1].shelter
 assert.equal(shieldLine(s,target),1)
 line[3].z+=.01;assert.equal(shieldLine(s,target),0)
 line[3].z-=.01
 s.orders([target],{x:-17,z:-7});assert.equal(shieldLine(s,target),0)
}
{
 const s=new Settlement(),m=new Duel(s,undefined,true)
 const bow=s.spawn('ranger',-28,-13),foe=m.red.spawn('guard',-22,-13)
 const base=hitValue(s,bow,foe)
 s.pack=realms.grove
 assert(altitude(bow)-altitude(foe)>=45)
 assert.equal(hitValue(s,bow,foe),base+1)
 assert.equal(downhill(s,bow,s.sites[0]),0)
 assert.equal(downhill(s,bow,{...foe,role:'galley'}),0)
 assert.equal(downhill(s,{...bow,role:'outrider'},foe),0)
 assert.equal(downhill(s,{...bow,x:foe.x},foe),0)
 assert.equal(downhill(s,{...bow,x:foe.x},{...foe,x:bow.x}),0)
}
{
 const s=new Settlement(),source=s.add('lumber',-22,31,4.8,3.9,true)
 s.paths.buildings(s.structures);s.stock[1]=20
 const move=()=>s.relocate(source,-22,36,0)
 assert(!move());s.pack=realms.gale
 assert(!s.relocate(s.sites[0],-22,36,0))
 assert(!s.relocate(source,-21,23,0))
 source.damage=1;assert(!move());delete source.damage
 source.upgrade={};assert(!move());delete source.upgrade
 for(const u of s.units)u.shelter=1
 assert(!move())
 for(const u of s.units)delete u.shelter
 const path=s.paths.path
 s.paths.path=(u,p,b)=>b===source?[]:null
 assert(!move());s.paths.path=path
 assert.equal(s.site(source.id),source);assert.equal(s.stock[1],20)
 assert(s.paths.grid(false)[index(source.x,source.z)])
 const hauler=s.units[0];hauler.load=7;hauler.good=1
 assert(s.task(hauler,'store',source))
 const b=move()
 assert.equal(hauler.load,7);assert.equal(hauler.target,s.sites[0].id)
 assert(b?.migrated);assert(!move());assert.equal(s.stock[1],0)
 assert(!s.paths.grid(false)[index(source.x,source.z)])
 assert(s.paths.grid(false)[index(b.x,b.z)])
 const restored=new Settlement(s.save())
 const active=restored.site(b.id)
 assert(active.migrated)
 restored.cancel(active);restored.cancel(active)
 assert.equal(restored.stock[1],20)
 assert(!restored.site(source.id))
 tick(s,120);assert(b.progress>0&&b.progress<1)
 const done=new Settlement(s.save());tick(done,180)
 assert.equal(done.site(b.id).progress,1);assert(!done.site(b.id).migrated)
}
{
 const s=new Settlement()
 s.pack=realms.tide
 s.stock=[500,1000,500,500]
 const dock=s.add('dock',-6,19,4.8,4.8,true)
 const start=s.stock[1]
 assert(s.recruit(dock,'fishing'))
 assert.equal(s.nextDuration(dock,'fishing'),34)
 assert(s.recruit(dock,'fishing'))
 assert(s.recruit(dock,'transport'))
 tick(s,799);assert.equal(dock.queue,3);assert(!dock.serial)
 tick(s,1);assert.equal(dock.queue,2);assert(dock.serial)
 const legacy=JSON.parse(s.save())
 legacy.sites.find(b=>b.id===dock.id).paid.unshift([0,999,0,0])
 const restored=new Settlement(JSON.stringify(legacy)),copy=restored.site(dock.id)
 assert.equal(copy.paid.length,2)
 assert.equal(restored.duration(copy),34)
 tick(restored,679);assert.equal(copy.queue,2)
 tick(restored,1);assert.equal(copy.queue,1)
 assert(!copy.serial);assert.equal(restored.duration(copy),46)
 s.undoTraining(dock);s.undoTraining(dock)
 assert.equal(s.stock[1],start-s.fee('fishing')[1])
 assert(!dock.serial)
 assert(s.recruit(dock,'fishing'));assert.equal(s.duration(dock),40)
 s.learned.add('shipwright1');assert.equal(s.nextDuration(dock,'fishing'),22.7)
 const h=s.sites[0]
 assert(s.recruit(h,'worker'));assert.equal(s.nextDuration(h,'worker'),roles.worker.time)
}
{
 const s=new Settlement();s.pack=realms.tide;s.age=3;s.stock=[500,1200,800,500]
 const shop=s.add('workshop',-22,32,5.7,4.8,true)
 s.paths.buildings(s.structures)
 for(const kind of ['siege','breaker','breaker'])assert(s.recruit(shop,kind))
 tick(s,720);assert.equal(shop.queue,2);assert(!shop.serial)
 tick(s,920);assert.equal(shop.queue,1);assert(shop.serial)
 assert.equal(s.duration(shop),39.1)
 s.undoTraining(shop)
 assert.deepEqual(s.stock.map((n,i)=>n+s.fee('siege')[i]+s.fee('breaker')[i]),[500,1200,800,500])
}
{
 const seats=['gale','tide','grove','crag'].map((civilization,i)=>({name:civilization,civilization,team:i+1,bot:false}))
 const games=[0,2].map(i=>createGame({map:'grand',seats},i))
 for(const g of games){
   const [s,t,x,j]=g.match.players,h=s.capital
   const a=s.add('lumber',h.x-3,h.z+9,4.8,3.9,true)
   s.paths.buildings(s.structures);s.stock[1]=20
   const shop=t.add('workshop',t.capital.x,t.capital.z-7,5.7,4.8,true)
   t.age=3;t.stock=[0,500,500,0]
   for(let i=0;i<2;i++)g.match.apply(1,{op:'recruit',target:shop.id,key:'siege'})
   const cmd={op:'build',target:a.id,key:'lumber',p:{x:h.x,z:h.z-7},n:0}
   g.match.apply(2,cmd);g.match.apply(0,{...cmd,key:'house'})
   assert(!a.removed)
   g.match.apply(0,cmd);assert(a.removed)
   s.stock[1]=100;g.match.apply(0,{...cmd,ids:[s.units[0].id]});assert.equal(s.stock[1],100)
   const line=[-1,0,1].map(k=>j.spawn('guard',j.capital.x+k,j.capital.z-7))
   g.match.apply(3,{op:'hold',ids:line.map(u=>u.id)})
   x.spawn('ranger',j.capital.x,j.capital.z-12)
   tick(g.match,725)
   assert(shop.serial)
 }
 assert.equal(games[0].match.checksum(),games[1].match.checksum())
}
console.log('Shield cohesion, real terrain, relocation rollback & save, naval and land queues, exact refunds and four-faction replay OK')
