import {buildSync} from 'esbuild'
import assert from 'node:assert/strict'

async function game(map){
 const file=buildSync({
   stdin:{contents:"export * from './src/settlement';export * from './src/duel';export * from './src/island-ai'",resolveDir:process.cwd()},
   platform:'node',bundle:true,format:'esm',write:false,
   banner:{js:'const location='+JSON.stringify({search:'?map='+map,hash:'#duel'})+';'}
 }).outputFiles[0]
 return import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'))
}

// Reproduce the 24-panel town with the actual terrain and both gate masks.
function enclose(s,z){
 const walls=[]
 for(const q of [-1,1])for(let offset=-7.5;offset<9;offset+=3){
   walls.push(s.add('palisade',-202+offset,z+9*q,3,1,true))
   const b=s.add('wall',-202+9*q,z+offset,1,3,true)
   b.rotation=1
   walls.push(b)
 }
 s.paths.buildings(s.structures)
 return walls
}
for(const map of ['highland','islands']){
 const {Settlement,Duel,expedition}=await game(map)
 const sea=map==='islands'
 const s=new Settlement(),d=new Duel(s),h=s.sites[0],red=d.red
 // Isolate the attack order from nearby wolves on the beach.
 d.wolves=[]
 d.nextPlan=Infinity
 const walls=enclose(s,sea?175:174.5)
 const gate=walls.find(w=>w.x===-193&&w.z>171&&w.z<175)
 gate.kind='gate';gate.locked=true
 const from=sea?{x:-84,z:158}:{x:d.redHall.x,z:d.redHall.z+4}
 const attack=()=>s.paths.path({...from,enemy:true},h,h)
 const friendly=()=>s.paths.path(from,h,h)
 assert.equal(attack(),null)
 const stamp=s.paths.generation
 assert(stamp>0,'first search used the large-map grid')
 assert.equal(attack(),null)
 assert.equal(s.paths.generation,stamp,'same blocked destination starts no new search')
 assert.equal(friendly(),null)
 assert(s.toggleGate(gate))
 assert(friendly()?.length)
 assert.equal(attack(),null,'red cannot use a friendly-only door')
 assert(s.toggleGate(gate))
 assert.equal(friendly(),null)
 gate.removed=true;s.paths.buildings(s.structures)
 assert(attack()?.length,'breach reopens a route')
 if(sea){
   const snapshot=s.save(d.snapshot()),open=new Settlement(snapshot),raid=new Duel(open,snapshot)
   raid.nextPlan=Infinity
   for(const role of ['scout','guard','guard'])raid.red.spawn(role,from.x,from.z)
   expedition(raid.red,raid.redHall,open.sites[0],0)
   for(let i=0;i<20*100&&!open.sites[0].damage;i++)raid.tick(.05)
   assert(open.sites[0].damage>0,'landing force follows the existing gap')
   assert(!open.structures.some(b=>b.damage&&walls.some(w=>w.id===b.id)),'no needless wall damage')
 }
 gate.removed=false;s.paths.startWall(gate)
 assert.equal(attack(),null,'closing the breach invalidates the route')

 const force=['scout','guard','guard'].map(role=>red.spawn(role,from.x,from.z))
 if(sea)expedition(red,d.redHall,h,0)
 else for(const u of force)u.command=h.id
 d.tick(.05)
 assert(force.every(u=>u.command===h.id&&u.breach&&u.route.length),'raid keeps objective and finds the outside face')
 const save=s.save(d.snapshot()),town=new Settlement(save),battle=new Duel(town,save)
 battle.nextPlan=Infinity
 const raiders=battle.red.units.filter(u=>force.some(f=>f.id===u.id))
 assert.equal(raiders.filter(u=>u.breach).length,3)
 for(let i=0;i<20*440&&!town.sites[0].damage;i++){
   if(sea&&i%40===0)expedition(battle.red,battle.redHall,town.sites[0],0)
   battle.tick(.05)
 }
 assert(town.structures.some(b=>b.removed&&walls.some(w=>w.id===b.id)),'troops break through')
 assert(town.sites[0].damage>0,'troops resume the attack after breaking through')
 console.log(map,'blocked route reuse, team gates, wall attack and save/load OK')
}
