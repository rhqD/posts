// Reproducible tactical probes, not a ladder win-rate estimate. Each trial
// swaps seats and spawn direction to cancel terrain and first-strike bias.
import {buildSync} from 'esbuild'
import assert from 'node:assert/strict'
const original=new Set(['crag','gale','grove','tide'])
const file=buildSync({stdin:{contents:['settlement','duel','civilizations'].map(n=>"export * from './src/"+n+"'").join(';'),resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0]
const {Settlement,Duel,packs,roles,health}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'))
const blue=new Settlement(),d=new Duel(blue,undefined,true)
const red=d.red
const add=(a,b)=>a+b
const scenarios=[
 {ground:[[-18,-7],[-25,-13],[24,32]],budgets:[900,1050,1200],armies:[
  ['guard','guard','guard','ranger','ranger','knight','breaker'],
  ['guard','warden','guard','skirm','knight','knight','ranger'],
  ['warden','guard','guard','ranger','marksman','tower','skirm']
]},
 {ground:[[-18,-8],[-26,-13],[-20,-34]],budgets:[960,1140,1270],armies:[
  ['guard','guard','runner','ranger','ranger','knight','breaker'],
  ['warden','warden','guard','skirm','knight','scout','ranger'],
  ['warden','runner','guard','ranger','marksman','tower','marksman']
]}
]
function army(side,pack,dir,x,z,opening,budget,defend){
  side.units=[];side.time=0;side.pack=pack;side.age=3
  const train=r=>{
    const fee=side.fee(r).reduce(add,0)
    if(budget<fee||side.units.length>=200)return false
    budget-=fee
    const i=side.units.length
    side.spawn(r,x+dir*(4.5+Math.floor(i/5)),z+((i%5+2)%5-2)*1.3)
    return true
  }
  for(const r of opening)assert(train(r))
  while(train(pack.unique.id)){}
  for(const r of ['guard','ranger'])while(train(r)){}
  // One side holds its front line. Swap the defenders on the next trial.
  for(const u of side.units){
    if(defend&&dir===1&&roles[u.role].family==='foot')side.groupAction('hold',[u])
    else side.orders([u],{x:x-dir*5,z:u.z},undefined,'advance')
  }
  return side.units.map(health).reduce(add,0)
}
function trial(a,b,dir,[x,z],opening,budget,defend){
  d.nextFight=0
  const hp1=army(blue,a,dir,x,z,opening,budget,defend)
  const hp2=army(red,b,-dir,x,z,opening,budget,defend)
  for(let i=0;i<500&&blue.units.length&&red.units.length;i++)d.tick(.05)
  assert(blue.units.length===0||red.units.length===0||blue.units.map(health).reduce(add,0)<hp1)
  return blue.units.map(health).reduce(add,0)/hp1-red.units.map(health).reduce(add,0)/hp2
}
const selected=process.argv[2]
if(selected&&!packs.some(p=>p.id===selected))throw Error('Unknown faction: '+selected)
const score=packs.map(()=>[]),pairs=[]
for(const [i,a] of packs.entries())for(const [j,b] of packs.entries()){
  if(i>=j||selected&&selected!==a.id&&selected!==b.id)continue
  const margins=[]
  for(const {ground,budgets,armies} of scenarios)for(const p of ground)for(const group of armies)for(const budget of budgets){
    for(const defend of [false,true])for(const dir of [-1,1]){
      // Sum food, wood, gold and stone at equal weight. No production, bases or naval objectives.
      margins.push(trial(a,b,dir,p,group,budget,defend),-trial(b,a,dir,p,group,budget,defend))
    }
  }
  score[i].push(...margins);score[j].push(...margins.map(n=>-n))
  pairs.push({first:a.id,second:b.id,trials:margins.length,margin:mean(margins)})
}
function mean(list){return Math.round(list.reduce(add,0)*1000/list.length)/10}
console.table(pairs)
console.table(packs.map((p,i)=>({faction:p.id,trials:score[i].length,meanRemainingHpDifference:mean(score[i])})))
for(const pack of packs.filter(p=>original.has(p.id))){
 const s=blue;s.pack=pack
 for(const [r,t] of Object.entries(roles)){
   if(!s.permits(r))continue
   const cost=t.cost.reduce(add,0),paid=s.fee(r).reduce(add,0)
   assert(paid<=cost&&paid>=cost*.87,'discount out of bounds for '+r)
   assert(s.nextDuration({queue:1,line:[r]},r)>=s.duration({},r)*.84)
 }
}
