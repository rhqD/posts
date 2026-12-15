// Offline deterministic first-page comparison. Does not call a model or open a socket.
import {tokens} from '../mcp/budget.mjs'
import {createGame} from '../mcp/simulation.mjs'
import {economy} from '../mcp/compact.mjs'
import assert from 'node:assert/strict'

const stats={samples:0,old:0,compact:0,tactical:0,oldRows:0,newRows:0}
for(const [map,n] of [['islands',2],['highland',4]]){
  const seats=Array.from({length:n},(_,i)=>({name:'AI'+i,team:i+1,bot:true}))
  const game=createGame({seats,map},0)
  for(let s=1;s<=1000&&!game.match.winner;s++){
    for(let i=0;i<20;i++)game.match.tick(.05)
    game.sample()
    if(s%5&&!game.match.winner)continue
    stats.samples++
    const state=game.strategy()
    stats.old+=tokens(state)
    stats.compact+=tokens(economy(state))
    for(const category of ['units','enemies','buildings']){
      for(const detail of ['full','compact']){
        const p=game.entities({category,limit:30,detail})
        const key=detail==='full'?'old':'compact'
        stats[key]+=tokens(p)
        stats[detail==='full'?'oldRows':'newRows']+=p.items.length
      }
    }
    const tactical=game.tactical()
    const cost=tokens(tactical)
    assert(cost<=900)
    stats.tactical+=cost
  }
  console.log(map,n,'players, simulated seconds',game.match.frame/20)
}
console.log(stats)
for(const k of ['old','compact','tactical'])console.log(k,Math.round(stats[k]/stats.samples),'tokens per observation')
assert(stats.newRows>=stats.oldRows)
assert(stats.compact<stats.old&&stats.tactical<stats.old)
