import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame} from '../mcp/simulation.mjs'
import {recentLimit,criticalLimit,alerts} from '../mcp/changes.mjs'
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
  for(let i=0;i<recentLimit+14;i++){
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
  assert.equal(new Set(tech.map(t=>t.kind)).size,72)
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
  assert.equal(viewer.entities({category:'enemies'}).total,20+match.wildlife.length)
  assert.equal(viewer.entities({category:'enemies',kind:'wolf'}).total,match.wildlife.length)
  assert.equal(player.entities({category:'enemies',kind:'wolf'}).total,0)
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
  for(let i=0;i<recentLimit+1;i++){me.stock[0]++;g.sample()}
  assert(g.pending({...opts,cursor:next}))
  const stale=g.changes({...opts,cursor:next})
  assert.equal(stale.missed,1)
  assert(stale.next>next&&!stale.more&&!stale.events.length)
})

test('alerts merge local attacks without revealing enemies beyond fog',()=>{
  const {game:g,me:s,enemy}=scenario()
  const u=s.units[0],b=s.capital
  for(let i=0;i<8;i++)s.events.hit(u,s.time,false)
  s.events.hit(b,s.time,false)
  const {threats,enemies}=g.tactical()
  assert.equal(enemies.length,0)
  assert.deepEqual(threats.map(t=>t.kind),['capital','workers'])
  for(const t of threats)assert.deepEqual(Object.keys(t).sort(),['kind','secondsAgo','x','z'])
  assert.equal(g.changes({events:['threat']}).events.length,2)
  assert(!JSON.stringify(threats).includes(String(enemy.capital.id)))
  s.orderFailed('无法到达目标')
  assert.equal(g.changes({events:['order_failed']}).events[0].count,1)
  assert.equal(g.changes({events:['order_failed']}).events.length,0)
})

test('the killing blow, never a missing contact, identifies each cavalry kill',()=>{
  const seats=[1,2,3].map(team=>({team,name:'p'+team,bot:false}))
  const round=createGame({map:'grand',seats},0)
  const [own,,enemy]=round.match.players
  const {x,z}=own.capital
  const ids=[3000087,3000090]
  const knights=[-1,1].map((k,i)=>{
    const knight=own.spawn('knight',x+7,z+2*k)
    enemy.nextId=ids[i]
    const target=enemy.spawn('courser',x+8,z+2*k)
    target.damage=81
    knight.command=target.id
    return knight
  })
  const retreat=enemy.spawn('scout',x+7,z)
  const cursor=round.tactical().eventCursor
  Object.assign(retreat,{x:enemy.capital.x,z:enemy.capital.z})
  for(let i=0;i<5;i++)round.match.tick(.05)
  assert(round.pending({cursor,events:alerts}))
  const result=round.changes({cursor,maxTokens:700})
  const confirmed=result.events.filter(e=>e.type==='killed')
  assert.deepEqual(confirmed.map(e=>e.targetId),ids)
  assert.deepEqual(confirmed.map(e=>e.killerId),knights.map(t=>t.id))
  assert(confirmed.every(e=>e.kind==='courser'&&e.killerKind==='knight'&&e.seat===3&&e.seconds===.25))
  const lost=result.events.filter(e=>e.type==='outOfSight')
  assert.equal(lost.length,1)
  assert.deepEqual(lost[0].targetIds,[retreat.id])
  assert.deepEqual(round.tactical().battle,{kills:2,lost:0,razed:0,destroyed:0})
  assert.deepEqual(round.tactical({fields:['totals']}).battle,undefined)
  const one=round.changes({cursor,events:['killed'],maxTokens:150})
  bounded(one,150)
  assert(one.next>cursor)
  const two=round.changes({cursor:one.next,events:['killed'],maxTokens:150})
  assert.deepEqual([...one.events,...two.events],confirmed)
  assert(!two.more)
  assert.deepEqual(round.changes({cursor:result.next}).events,[])
})

test('instant destruction is confirmed, hidden targets and allied kills are never attributed to me',()=>{
  const {game:g,me,enemy}=scenario(3)
  const ally=g.match.players[2]
  const {x,z}=me.capital
  const house=enemy.add('house',x+6,z+2,3,3,true)
  const ram=me.spawn('siege',x+5,z+2)
  const enemySoldier=enemy.spawn('guard',x+4,z)
  const friend=ally.spawn('knight',x+4,z-1)
  const hidden=enemy.units[0]
  assert(!g.match.sees(me,hidden))
  const cursor=g.eventPosition()
  // All three hits happen between two samples, without a spotted event.
  g.match.hurt(me,enemy,house,99999,false,ram)
  g.match.hurt(ally,enemy,enemySoldier,99999,false,friend)
  g.match.hurt(me,enemy,hidden,99999,true,{owner:0,land:0})
  const events=g.changes({cursor,maxTokens:1000}).events
  const razes=events.filter(e=>e.type==='building_destroyed')
  assert.equal(razes.length,1)
  assert.equal(razes[0].kind,'house')
  assert.equal(razes[0].targetId,house.id)
  assert.equal(razes[0].killerId,ram.id)
  assert(!events.some(e=>e.type==='killed'||e.targetId===hidden.id))
  assert.equal(g.tactical().battle.razed,1)
  assert.equal(g.tactical().battle.kills,0)
  assert.equal(me.events.kills,1)
  assert.equal(ally.events.kills,1)
})

test('important history survives a gap, paginates without duplicating misses and stays bounded',()=>{
  const {game:g,me,enemy}=scenario()
  const target={...enemy.units[3],x:me.capital.x+3,z:me.capital.z}
  const push=()=>me.events.onDefeat(target,'knight',me.units[3].id)
  push()
  for(let i=0;i<recentLimit+18;i++)g.chat(2,i)
  push();push();push()
  const page=g.changes({events:['killed'],cursor:0,maxTokens:150})
  assert(page.more&&page.events[0].id===1)
  let tail=page,missed=page.missed,ids=page.events.map(e=>e.id)
  while(tail.more){
    const previous=tail.next
    tail=g.changes({events:['killed'],cursor:previous,maxTokens:150})
    assert(tail.next>previous)
    missed+=tail.missed
    ids.push(...tail.events.map(e=>e.id))
  }
  assert.deepEqual(ids,[1,recentLimit+20,recentLimit+21,recentLimit+22])
  assert.equal(missed,21)
  assert(!g.pending({cursor:tail.next}))
  for(let i=0;i<criticalLimit+recentLimit+2;i++)push()
  const stale=g.changes({events:['killed'],cursor:tail.next,maxTokens:150})
  assert.equal(stale.missed,2)
  assert.equal(stale.events[0].id,tail.next+3)
})

test('siege readiness, resource depletion and observer changes use only the selected seat',()=>{
  const {game:g,me}=scenario()
  const treb=me.spawn('trebuchet',me.capital.x+6,me.capital.z)
  treb.hold=true
  const villager=me.units[0]
  const sheep=me.sites.find(s=>s.kind==='sheep'&&Math.hypot(s.x-me.capital.x,s.z-me.capital.z)<15)
  sheep.amount=1
  assert(me.collect(villager,sheep))
  for(let i=0;i<300;i++)g.match.tick(.05)
  const events=g.changes({events:['siege_ready','resource_exhausted'],cursor:0}).events
  assert.deepEqual(events.map(e=>e.unitId??e.targetId).sort(),[treb.id,sheep.id].sort())
  const view=createGame({map:'grand',seats:[1,2].map(team=>({team,name:'p'+team,bot:false}))},-1,{watching:true})
  const [a,b]=view.match.players
  const watch=view.observe(2)
  assert.equal(a.events.onDefeat,undefined)
  b.events.onDefeat(a.units[0],'knight',b.units[3].id)
  assert.equal(watch.changes({events:['killed']}).events[0].seat,1)
  assert(!view.changes({events:['killed']}).events.length)
})

test('unseen, currently visible and remembered deposits use only each team’s scouting',()=>{
  const {game:g,me,enemy}=scenario(3)
  const m=g.match,friend=m.players[2],scout=friend.units[3],home={x:scout.x,z:scout.z}
  const mine=me.sites.find(s=>s.kind==='gold'&&!m.known(s)&&!m.sees(enemy,s)&&Math.hypot(s.x-me.capital.x,s.z-me.capital.z)<100)
  const ids=[mine.id],read=()=>g.entities({category:'resources',ids}).items[0]
  const move=p=>{scout.x=p.x;scout.z=p.z;for(let i=0;i<5;i++)m.tick(.05)}
  assert.equal(read(),undefined)
  assert.equal(g.map({...mine,size:1}).rows[0],'?')
  move(mine)
  assert.equal(read().visible,true)
  assert.equal(enemy.observe(mine),undefined)
  mine.amount-=8
  const observed=mine.amount
  move(home)
  assert.equal(read().visible,false)
  assert.equal(read().amount,observed)
  assert.match(g.map({...mine,size:1}).rows[0],/^[lwx]$/)
  g.moveCamera(mine);g.zoomCamera({width:8})
  mine.amount-=10
  assert.equal(read().amount,observed)
  mine.amount=0;mine.removed=true
  assert.equal(read().amount,observed)
  assert.equal(g.viewport({maxTokens:4000}).items.find(x=>x.id===mine.id).amount,observed)
  const worker=me.units[0]
  const c=g.order({action:'gather',unitIds:[worker.id],targetId:mine.id})
  assert.deepEqual(g.applyOwn(c).messages,[])
  assert.equal(worker.scouting,mine.id)
  move(mine)
  assert.equal(read(),undefined)
  m.tick(.05)
  assert.equal(worker.scouting,undefined)
  assert.equal(worker.job,'idle')
  move(home)
  assert.equal(read(),undefined)
  assert.equal(enemy.observe(mine),undefined)
})

test('shared market, per-resource quotes, own fees and authoritative trade receipts',()=>{
  const {game:g,me,enemy}=scenario()
  const b=me.add('market',me.capital.x+4,me.capital.z,4,4,true)
  const other=enemy.add('market',enemy.capital.x+4,enemy.capital.z,4,4,true)
  const prices=()=>g.tactical({fields:['market']}).market
  const op=buy=>g.order({action:'trade',kind:'wood',targetId:b.id,buy})
  assert.equal(g.tactical().market,undefined)
  assert.deepEqual(prices(),{lot:100,feePercent:30,food:{buy:150,sell:81},wood:{buy:130,sell:70},stone:{buy:169,sell:91}})
  assert.deepEqual(g.entities({category:'buildings',fields:['market'],ids:[b.id]}).items[0].market,prices())
  me.stock[2]=130
  const order=op(true)
  assert.equal(g.applyOwn(order).stockDelta.gold,-130)
  assert.equal(prices().wood.buy,133)
  assert.equal(prices().food.buy,150)
  assert.throws(()=>op(true),/不足/)
  assert.equal(g.applyOwn(order).stockDelta,undefined)
  assert.equal(prices().wood.buy,133)
  assert.equal(g.applyOwn(op(false)).stockDelta.gold,71)
  other.level=4
  assert.equal(enemy.market.quote(1,other.level).buy,115)
  enemy.stock[2]=200
  assert(enemy.trade(other,1,true))
  assert.equal(prices().wood.buy,133)
  assert.equal(scenario().me.market.quote(1,1).buy,130)
  me.stock[1]=5000
  for(let i=0;i<50;i++)assert(me.trade(b,1,false))
  assert.deepEqual(prices().wood,{buy:26,sell:14})
  me.stock[2]=1e8
  for(let i=0;i<5000;i++)assert(me.trade(b,1,true))
  assert.equal(me.market.base[1],9999)
  assert.equal(prices().stone.buy,169)
})

test('fronts and dated contacts are opt-in, bounded and never follow a hidden force',()=>{
  const {game:g,me,enemy}=scenario()
  const scout=me.units[3],foe=enemy.units[3],base={x:foe.x,z:foe.z}
  const read=()=>g.tactical({fields:['fronts','intel','totals'],maxTokens:400})
  g.setGroup({group:1,unitIds:[scout.id],name:'north'})
  foe.x=scout.x+1;foe.z=scout.z
  assert.equal(read().fronts[0].visibleEnemyArmy,1)
  assert.equal(g.tactical().fronts,undefined)
  const seen=foe.x
  Object.assign(foe,base)
  const hidden=read()
  assert.equal(hidden.fronts[0].visibleEnemyArmy,0)
  assert.equal(hidden.intel[0].x,+seen.toFixed(2))
  assert.equal(hidden.intel[0].id,foe.id)
  foe.x+=3;g.match.frame+=100
  assert.equal(read().intel[0].x,hidden.intel[0].x)
  assert.equal(read().intel[0].secondsAgo,5)
  me.events.hit(scout,me.time,false)
  assert.equal(read().fronts[0].status,'under_attack')
  g.match.frame+=1800
  assert.deepEqual(read().intel,[])
})

test('direct movement completes on arrival, conditional retreat fires once and supersedes an attack',()=>{
  const {game:g,me,enemy}=scenario()
  const scout=me.units[3],unitIds=[scout.id]
  const send=o=>g.applyOwn(g.order({...o,unitIds}))
  const tick=n=>{for(let i=0;i<n;i++)g.match.tick(.05);g.sample()}
  const receipt=send({action:'move',x:scout.x+1,z:scout.z})
  assert.equal(receipt.status,'executing')
  tick(40)
  const arrival=g.changes({events:['order_result']}).events[0]
  assert.equal(arrival.orderId,receipt.orderId)
  assert.deepEqual(arrival.outcomes,{ARRIVED:1})
  const foe=enemy.spawn('guard',scout.x+3,scout.z)
  foe.stance='passive'
  const attack=send({action:'attack',targetId:foe.id})
  send({action:'retreat',kind:'on'})
  scout.damage=g.entities({category:'units',ids:unitIds,detail:'full'}).items[0].maxHp-2
  tick(5)
  assert(!scout.retreat)
  assert.equal(scout.target,me.capital.id)
  const events=g.changes({events:['retreat','order_result']}).events
  assert.equal(events.find(e=>e.type==='retreat').unitId,scout.id)
  assert.equal(events.find(e=>e.orderId===attack.orderId).outcomes.RETREAT,1)
  send({action:'stop'});tick(10)
  assert.equal(scout.job,'idle')
  assert.equal(g.changes({events:['retreat']}).events.length,0)
})

test('a stopped attack cannot be credited with a subsequent kill',()=>{
  const {game:g,me,enemy}=scenario()
  const u=me.units[3],foe=enemy.spawn('guard',u.x+1,u.z)
  const unitIds=[u.id],send=o=>g.applyOwn(g.order({unitIds,...o}))
  const first=send({action:'attack',targetId:foe.id})
  send({action:'stop'})
  const second=send({action:'attack',targetId:foe.id})
  me.events.onDefeat(foe,u.role,u.id)
  const results=g.changes({cursor:0,events:['order_result']}).events
  assert.deepEqual(results.map(e=>[e.orderId,e.outcomes]),[
    [first.orderId,{ORDER_OVERRIDDEN:1}],[second.orderId,{TARGET_DEAD:1}]])
})

test('a worker returns to a remembered mine and starts gathering only upon rediscovery',()=>{
  const {game:g,me}=scenario()
  const m=g.match,scout=me.units[3],worker=me.units[0],home={x:scout.x,z:scout.z}
  const mine=me.sites.find(t=>t.kind==='gold'&&!m.known(t)&&Math.hypot(t.x-me.capital.x,t.z-me.capital.z)<100)
  const move=p=>{scout.x=p.x;scout.z=p.z;for(let i=0;i<5;i++)m.tick(.05)}
  move(mine);move(home)
  g.applyOwn(g.order({action:'gather',unitIds:[worker.id],targetId:mine.id}))
  assert.equal(worker.scouting,mine.id)
  assert.equal(worker.job,'move')
  move(mine);m.tick(.05)
  assert.equal(worker.scouting,undefined)
  assert.equal(worker.target,mine.id)
  assert.equal(worker.job,'collect')
})

test('unit damage identifies only the victim and rate limits repeated hits',()=>{
  const {game:g,me:s}=scenario(),u=s.units[0]
  s.events.hit(u,0,false);s.events.hit(u,1,false);s.events.hit(u,4,false)
  const hits=g.changes({cursor:0,events:['unit_under_attack']}).events
  assert.equal(hits.length,2)
  for(const event of hits){
    assert.equal(event.unitId,u.id)
    assert.equal(event.kind,u.role)
    assert(Number.isFinite(event.hp))
    assert(!('targetId' in event||'attackerId' in event||'seat' in event))
  }
})
test('failed initial route and broken active route have distinct reasons and are not threats',()=>{
  const {game:g,me:s}=scenario(),u=s.units[0]
  const send=()=>g.applyOwn(g.order({action:'move',unitIds:[u.id],x:u.x+14,z:u.z}))
  const effect=send()
  assert(effect.orderId)
  s.paths.path=()=>null
  s.paths.clearRoute=()=>false
  s.paths.rev++
  g.match.tick(.05)
  const failed=send()
  assert.equal(failed.status,'failed')
  const events=g.changes({cursor:0,events:['target_unreachable','order_result','threat']}).events
  assert.deepEqual(events.filter(e=>e.unitId===u.id).map(e=>e.reason),['PATH_BLOCKED','NO_PATH'])
  assert.equal(events.find(e=>e.orderId===effect.orderId).outcomes.PATH_BLOCKED,1)
  assert(!events.some(e=>e.type==='threat'))
  assert.deepEqual(s.events.threats(s.time),[])
})

test('an attack that loses its route resolves NO_PATH, not a guessed kill or a lost contact',()=>{
  const {game:g,me:s,enemy}=scenario(),h=s.capital
  const u=s.spawn('guard',h.x,h.z+6),t=enemy.spawn('guard',h.x+5,h.z+6)
  t.stance='passive'
  for(let i=0;i<6;i++)g.match.tick(.05)
  const attack=g.applyOwn(g.order({action:'attack',unitIds:[u.id],targetId:t.id}))
  s.paths.path=()=>null
  for(let i=0;i<6;i++)g.match.tick(.05)
  g.sample()
  const log=g.changes({cursor:0,events:['order_result','target_unreachable','killed']}).events
  assert.deepEqual(log.find(e=>e.orderId===attack.orderId).outcomes,{NO_PATH:1})
  assert.equal(log.find(e=>e.type==='target_unreachable').targetId,t.id)
  assert(!log.some(e=>e.type==='killed'))
})
