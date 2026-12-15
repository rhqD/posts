import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame} from '../mcp/simulation.mjs'
import {tokens} from '../mcp/budget.mjs'

function scenario(n=2,map='grand'){
  const seats=Array.from({length:n},(_,i)=>({team:1+i%2,name:'玩家'+(i+1),bot:false}))
  const game=createGame({seats,map},0)
  return {game,me:game.match.blue,enemy:game.match.players[1]}
}
function bounded(value,max){
  const size=tokens(value)
  assert(size<=max,`${size} tokens exceeds ${max}`)
  return size
}
function collect(fetch,budget){
  const items=[]
  let offset=0
  do{
    const page=fetch(offset)
    bounded(page,budget)
    items.push(...page.items)
    assert(page.nextOffset===null||page.nextOffset>offset)
    offset=page.nextOffset
    if(offset===null)assert.equal(items.length,page.total)
  }while(offset!==null)
  return items
}

test('local camera never reveals fog, changes control or affects the lockstep checksum',()=>{
  const {game:g,me,enemy}=scenario()
  const scout=me.units[3],opponent=enemy.units[0],id=scout.id
  const before=g.match.checksum()
  assert.equal(g.viewport().camera.x,me.capital.x)
  assert.equal(g.zoomCamera({width:8}).width,8)
  assert.throws(()=>g.moveCamera({x:800,z:0}),/边界/)
  g.moveCamera(enemy.capital)
  assert.equal(g.viewport().total,0)
  const local=g.tactical({inViewport:true})
  assert.equal(local.state.population,4)
  assert.equal(local.units.length+local.enemies.length+local.buildings.length,0)
  assert.equal(g.tactical().units.length,4)
  assert.equal(g.tactical().enemies.length,0)
  assert(g.viewport().terrain.rows.every(row=>/^\?+$/.test(row)))
  assert.equal(g.entities({category:'units',inViewport:true}).total,0)
  assert.equal(g.entities({category:'units'}).total,4)
  assert(!g.minimap().markers.some(m=>m.team==='enemy'))
  assert.throws(()=>g.focus({targetId:opponent.id}),/可见/)
  assert.throws(()=>g.follow({unitId:opponent.id}),/己方/)
  assert.equal(g.match.checksum(),before)
  const u=enemy.spawn('guard',me.capital.x+4,me.capital.z+4)
  assert.equal(g.focus({targetId:u.id}).x,u.x)
  assert.equal(g.tactical({inViewport:true}).enemies[0].id,u.id)
  assert.equal(g.entities({category:'enemies',inViewport:true}).total,1)
  assert(g.minimap().markers.some(m=>m.team==='enemy'))
  g.sample()
  u.x=opponent.x
  u.z=opponent.z
  g.sample()
  assert.throws(()=>g.focus({targetId:u.id}),/可见/)
  assert.equal(g.viewport().counts.enemies,0)
  assert.equal(g.tactical().enemies.length,0)
  assert.deepEqual(g.changes().events.map(e=>e.type),['spotted','outOfSight'])
  assert.equal(g.follow({unitId:id}).following,id)
  scout.x+=3
  const last=g.viewport().camera
  assert.equal(last.x,+scout.x.toFixed(2))
  assert.equal(last.width,8)
  scout.shelter=me.capital.id
  scout.x+=8
  assert.deepEqual(g.minimap().camera,{...last,following:null})
  assert.throws(()=>g.follow({unitId:id}),/己方/)
})

test('incremental pages preserve same-count replacements, replay, expiry and fog',()=>{
  const {game:g,me,enemy}=scenario()
  assert.deepEqual(g.changes().events,[])
  me.units.shift()
  const unit=me.spawn('worker',me.capital.x+2,me.capital.z)
  const b=me.add('house',me.capital.x+6,me.capital.z,3,3,true)
  b.progress=.5
  g.sample()
  b.progress=1
  unit.damage=3
  me.stock[2]+=13
  me.age=2
  me.research.barracks=2
  me.promotions.guard=1
  me.learned.add('loom1')
  enemy.stock[1]+=999
  enemy.learned.add('sight1')
  const checksum=g.match.checksum()
  const all=g.changes({after:0,maxTokens:1500})
  const kinds=all.events.map(e=>e.type)
  for(const k of ['added','removed','damaged','completed','age','research','promotions','learned','stock'])assert(kinds.includes(k))
  assert.equal(all.events.find(e=>e.type==='stock').gold,13)
  assert(!JSON.stringify(all).includes('sight1'))
  const read=[]
  let page
  do{
    page=g.changes({maxTokens:150})
    bounded(page,150)
    read.push(...page.events)
  }while(page.more)
  assert.deepEqual(read,all.events)
  assert.deepEqual(g.changes().events,[])
  assert.deepEqual(g.changes({after:0,maxTokens:1500}),all)
  assert.throws(()=>g.changes({after:9999}),/游标/)
  assert.equal(g.match.checksum(),checksum)
  for(let i=0;i<270;i++){
    me.stock[1]++
    g.sample()
  }
  const stale=g.changes({after:all.next})
  assert.equal(stale.missed,14)
  assert(stale.more)
  assert.equal(stale.events[0].id,all.next+15)
  const next=g.briefing().changes
  assert.deepEqual(next,stale)
  assert.equal(g.changes().events[0].id,next.next+1)
})

test('eight seats, 1,600 units, 480 buildings, ten groups and a visible battle stay within budget',t=>{
  const {game:g,me,enemy}=scenario(8)
  for(const side of g.match.players){
    const h=side.capital
    side.age=h.level=4
    for(let i=1;i<60;i++){
      const kind=i<=40?'house':i<=50?'barracks':'wall'
      side.add(kind,h.x+(i%10-4)*5,h.z+(Math.floor(i/10)-4)*5,4.1,3.6,true)
    }
    for(let i=4;i<200;i++){
      const u=side.spawn(i%3===0?'worker':'guard',h.x+(i%20-10)*.95,h.z+(Math.floor(i/20)-4)*1.12)
      if(i%3===0)Object.assign(u,{job:'collect',target:h.id+4,load:5,good:0})
    }
  }
  for(const side of [me,enemy]){
    for(const [i,u] of side.units.entries())if(u.role==='guard'){
      u.x=me.capital.x+(side===me?10:16)+i%10*.6
      u.z=me.capital.z+i%20*.6
    }
  }
  for(let i=0;i<6;i++)g.match.tick(.05)
  const before=g.match.checksum()
  for(let group=0;group<10;group++)
    g.setGroup({group,unitIds:me.units.slice(group*20,group*20+20).map(u=>u.id)})
  const state=g.strategy()
  const tactical=g.tactical()
  assert.equal(tactical.totals.units,200)
  assert.equal(tactical.totals.buildings,60)
  assert(tactical.enemies.length&&tactical.units.length&&tactical.buildings.length)
  bounded(tactical,900)
  bounded(g.tactical({inViewport:true,maxTokens:650,detail:'full'}),650)
  assert.equal(state.population,200)
  assert.equal(state.groups[0],20)
  assert(state.visibleEnemies>60)
  assert(!('units' in state||'seats' in state))
  const report=g.briefing({after:0})
  t.diagnostic(JSON.stringify({
    strategy:bounded(report.state,500),changes:bounded(report.changes,300),
    minimap:bounded(report.minimap,500),viewport:bounded(report.viewport,1500),
    total:bounded(report,2800)
  }))
  for(const maxTokens of [1500,1750,2000,2500,2800])bounded(g.briefing({maxTokens,after:0}),maxTokens)
  bounded(g.strategy({maxTokens:350}),350)
  bounded(g.minimap({maxTokens:350}),350)
  assert.equal(g.groupInfo({group:0}).total,20)
  assert(!('items' in g.groupInfo({group:0})))
  const members=collect(offset=>g.groupInfo({group:0,expand:true,offset,maxTokens:500}),500)
  assert.deepEqual(members.map(u=>u.id),me.units.slice(0,20).map(u=>u.id))
  const units=collect(offset=>g.entities({category:'units',offset,maxTokens:1000}),1000)
  assert.equal(new Set(units.map(u=>u.id)).size,200)
  const tech=collect(offset=>g.catalog({category:'technology',offset,maxTokens:500}),500)
  assert.equal(new Set(tech.map(t=>t.kind)).size,48)
  const local=collect(offset=>g.viewport({offset,maxTokens:1000}),1000)
  assert.equal(new Set(local.map(t=>t.id)).size,local.length)
  assert.equal(g.match.checksum(),before)
})

test('largest maps support small budgets even at the edges',()=>{
  const {game:g}=scenario(2,'forest')
  const edge=g.strategy().boundary
  assert.equal(edge,368)
  g.zoomCamera({width:256})
  for(const x of [-edge,0,edge]){
    g.moveCamera({x,z:-x})
    const report=g.briefing({maxTokens:1500})
    bounded(report,1500)
    bounded(g.viewport({maxTokens:500}),500)
    const map=g.minimap({maxTokens:350})
    bounded(map,350)
    assert.equal(map.originX,-edge)
    assert.equal(map.originZ+(map.rows.length-1)*map.step,edge)
  }
})

test('omniscient view and switching subjects never alter team fog or the simulated battle',()=>{
  const seats=Array.from({length:8},(_,i)=>({team:1+i%2,name:'领主'+i,bot:i>1}))
  const room={map:'grand',seats}
  const player=createGame(room,0)
  let viewer=createGame(room,-1,{watching:true})
  const {match}=viewer
  assert.equal(viewer.order,undefined)
  assert.equal(viewer.applyOwn,undefined)
  assert.equal(viewer.scoreboard().players.length,8)
  const other=match.players[1].capital
  assert(!match.sees(match.blue,other))
  assert(match.visible(other))
  assert.equal(player.entities({category:'enemies'}).total,0)
  assert.equal(viewer.entities({category:'enemies'}).total,20)
  assert.equal(match.checksum(),player.match.checksum())
  for(let i=0;i<8;i++){
    viewer=viewer.observe(i+1)
    assert.equal(viewer.match,match)
    const report=viewer.briefing()
    assert.equal(report.state.me,null)
    assert.equal(report.state.watchedSeat,i+1)
    assert.equal(report.state.capital.id,match.players[i].capital.id)
    assert.equal(report.viewport.camera.x,match.players[i].capital.x)
    assert(!report.minimap.rows.join('').includes('?'))
    const cmd={op:'recruit',target:match.players[i].capital.id,key:'worker'}
    for(const game of [viewer,player]){
      game.match.apply(i,cmd)
      for(let j=0;j<20;j++)game.match.tick(.05)
      game.sample()
    }
    assert.equal(match.checksum(),player.match.checksum())
  }
  assert(!match.sees(match.blue,other))
})

test('filtered waits skip routine stock, page exactly once and expose replay gaps',()=>{
  const {game:g,me}=scenario()
  const opts={events:['damaged'],cursor:0,maxTokens:150}
  me.stock[0]++
  g.sample()
  assert(!g.pending(opts))
  assert.equal(g.changes(opts).next,1)
  for(let i=0;i<16;i++){
    me.units[0].damage=i+1
    me.stock[0]++
    g.sample()
  }
  assert(g.pending(opts))
  let next=0,ids=[]
  for(let i=0;i<16;i++){
    const page=g.changes({...opts,cursor:next})
    ids.push(...page.events.map(e=>e.id))
    assert(page.next>next)
    next=page.next
    if(!page.more)break
  }
  assert.equal(ids.length,16)
  assert.equal(new Set(ids).size,16)
  assert(!g.pending({...opts,cursor:next}))
  assert.equal(g.changes().events[0].type,'stock')
  for(let i=0;i<257;i++){me.stock[0]++;g.sample()}
  assert(g.pending({...opts,cursor:next}))
  const stale=g.changes({...opts,cursor:next})
  assert.equal(stale.missed,1)
  assert(stale.next>next&&!stale.more&&!stale.events.length)
})
