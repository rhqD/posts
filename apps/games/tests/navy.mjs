import {buildSync} from 'esbuild'
import assert from 'node:assert/strict'
const modules=['settlement','duel','roster','ratings','match','island-ai','technology','water']
const code=buildSync({stdin:{contents:modules.map(m=>"export * from './src/"+m+"'").join(';'),resolveDir:process.cwd()},
  platform:'node',bundle:true,format:'esm',write:false,banner:{js:"const location={search:'?map=islands',hash:''};"}}).outputFiles[0]
const {Settlement,Duel,Match,water,available,roles,maximum,power,reach,blastRadius,navy,byId}=await import('data:text/javascript;base64,'+Buffer.from(code.contents).toString('base64'))
const steps=(s,n)=>{for(let i=0;i<n;i++)s.tick(.05)}
const port=s=>s.add('dock',-82,191,4.8,4.8,true)
const sea=()=>{
 const s=new Settlement(),d=new Duel(s)
 d.nextPlan=Infinity
 return [s,d.red,d]
}
assert(water(-67,158)&&water(-62,158))
{
 const s=new Settlement(),p=port(s)
 s.stock=[3000,3000,3000,3000]
 for(const age of [1,2,3,4])assert.equal(available('dock',age).length,[0,2,6,6,7][age])
 s.age=1
 for(const k of ['demolition','fireship','cannonship'])assert(!s.recruit(p,k))
 s.age=3;assert(!s.recruit(p,'cannonship'))
 s.age=4
 for(const [role,line,ranks] of [['fireship','flame',2],['demolition','blast',2],['cannonship','ordnance',1]]){
   const old=s.spawn(role,-68,153)
   old.damage=10
   for(let i=1;i<=ranks;i++){
     const id=line+i
     assert(s.startTopic(p,id))
     steps(s,byId.get(id).time*20)
     assert.equal(old.rank,i)
     assert.equal(old.damage,10)
     assert.equal(power(s,role),roles[role].power+i*2)
     assert(!s.startTopic(p,id))
   }
   assert.equal(s.spawn(role,-70,153).rank,ranks)
 }
 assert.equal(blastRadius('demolition',s.rank('demolition')),4.6)
 assert.equal(reach(s,'cannonship'),13)
 const copy=new Settlement(s.save())
 assert.equal(copy.rank('cannonship'),1);assert.equal(copy.rank('demolition'),2);assert.equal(copy.rank('fireship'),2)
}
{
 const [s,r,d]=sea()
 const v=s.spawn('demolition',-67,158),other=s.spawn('fireship',-68,158)
 const trader=r.spawn('trader',-66,158)
 other.hold=true;other.strike=100
 steps(d,6);assert(s.units.includes(v));assert(!trader.damage)
 const close=r.spawn('fireship',-65.5,158),adjacent=r.spawn('galley',-64,158),far=r.spawn('transport',-62,158)
 adjacent.strike=100 // Isolate blast damage from the surviving galley's return fire.
 steps(d,5)
 assert(!s.units.includes(v));assert(!r.units.includes(close));assert(adjacent.damage>0&&adjacent.damage<maximum(adjacent));assert(!far.damage);assert(!other.damage)
}
{
 const [s,r,d]=sea()
 const v=s.spawn('fireship',-67,158),g=r.spawn('galley',-65,158)
 const flames=[]
 d.onSea=(k,p,t)=>flames.push([k,t])
 steps(d,50);assert(g.damage>=44);assert(flames.length>=4);assert(v.damage<g.damage)
}
{
 const [s,r,d]=sea()
 const gun=s.spawn('cannonship',-71,158),boat=r.spawn('transport',-61,158)
 const hit=r.spawn('trader',-60,158),far=r.spawn('trader',-59,158)
 steps(d,1);assert.equal(d.shells.length,1);assert(!boat.damage)
 assert(r.orders([boat],{x:-61,z:171}))
 steps(d,30)
 assert(!boat.damage);assert(hit.damage>0);assert(!far.damage)
 assert.equal(d.shells.length,0);assert(!gun.damage)
}
{
 const [s,r,d]=sea()
 const port=r.add('dock',-82,158,4.8,4.8,true)
 const ship=s.spawn('cannonship',-70,158)
 steps(d,1);assert.equal(d.shells.length,1);assert(!port.damage)
 s.units=s.units.filter(u=>u!==ship)
 const data=s.save(d.snapshot()),copy=new Duel(new Settlement(data),data)
 copy.nextPlan=Infinity
 steps(copy,30);steps(d,30)
 assert.equal(port.damage,154);assert.equal(copy.red.site(port.id).damage,port.damage)
 assert.equal(copy.shells.length,0)
}
{
 const seats=[1,2,3].map(team=>({team,bot:false,name:'p'+team}))
 const matches=[0,1].map(me=>new Match(seats,me,2351))
 for(const m of matches){
   const [a,b,c]=m.players
   a.spawn('cannonship',-70,158)
   const ally=b.spawn('transport',-60,158),enemy=c.spawn('trader',-59,158)
   steps(m,5);assert.equal(m.shells[0].x,ally.x)
   m.apply(0,{op:'alliance',target:1,key:'offer'})
   m.apply(1,{op:'alliance',target:0,key:'accept'})
   steps(m,30);assert(!ally.damage);assert(enemy.damage>0)
   assert.equal(m.shells.length,0)
 }
 assert.equal(matches[0].checksum(),matches[1].checksum())
}
{
 for(const [threat,response] of [['galley','fireship'],['fireship','demolition'],['demolition','galley']]){
   const [s,r,d]=sea(),dock=port(s)
   s.stock=[500,500,500,0];s.age=2
   const enemy=[r.spawn(threat,-67,158),r.spawn(threat,-68,158)]
   navy(s,dock,s.sites[0],d.redHall,enemy,5)
   assert.equal(dock.line[0],response)
 }
}
console.log('Navy: age gates, shared tech, fire cycles, blast falloff, evasive movement, saved shells, pacts, lockstep and counters OK')
