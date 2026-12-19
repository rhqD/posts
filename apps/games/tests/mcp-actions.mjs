import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createGame} from '../mcp/simulation.mjs'
import {receipt} from '../mcp/compact.mjs'
import {actions} from '../mcp/orders.mjs'
import {session} from '../mcp/tools.mjs'

const invoked=new Set(),sent=new Set()
const schema=session().tools.issue_order.inputSchema
function game(map='grand',teams=[1,2],civilization){
  const seats=teams.map((team,i)=>({team,name:'p'+i,bot:false,civilization}))
  const g=createGame({map,seats},0)
  const s=g.match.blue,h=s.capital
  const tick=n=>{for(let i=0;i<n;i++)g.match.tick(.05)}
  function run(action,fields={}){
    const params=schema.parse({action,...fields})
    const before=g.match.checksum()
    const command=g.order(params)
    assert.equal(g.match.checksum(),before,'sending changed simulation: '+action)
    invoked.add(action)
    sent.add(command.op)
    return g.applyOwn(command)
  }
  return {g,s,h,tick,run}
}

test('a gather order identifies the delivery detour and the resource to resume',()=>{
  const {s,g,h,run}=game()
  const [u]=s.units
  const tree=s.sites.find(t=>t.kind==='tree'&&!t.removed&&g.match.sees(s,t))
  u.good=2;u.load=4
  const effect=run('gather',{unitIds:[u.id],targetId:tree.id})
  assert.equal(u.job,'store')
  const delivery={id:u.id,carrying:'gold',load:4,dropoffId:h.id,resumeTargetId:tree.id}
  assert.deepEqual(receipt({receivedTurn:1,effect}).deliveries,[delivery])
  const row=g.entities({category:'units',ids:[u.id],fields:Object.keys(delivery)}).items[0]
  assert.deepEqual(row,delivery)
})

test('wild wolves follow fog rules and can be attacked by villagers',()=>{
  const {s,g,run,tick}=game(),u=s.units[0],w=g.match.wildlife[0]
  const read=()=>g.entities({category:'enemies',kind:'wolf'}).items.find(t=>t.id===w.id)
  assert(!read())
  assert.throws(()=>g.order({action:'attack',unitIds:[u.id],targetId:w.id}),/可见/)
  u.x=w.x;u.z=w.z;tick(5)
  assert.equal(read().wild,true);assert.equal(read().seat,null)
  run('attack',{unitIds:[u.id],targetId:w.id})
  assert.equal(u.command,w.id)
  tick(30);assert(w.damage>0)
})

test('fog, minimap, perception, selection and group tactics',()=>{
  const {g,s,h,run}=game('grand',[1,2,1])
  const opponent=g.match.players[1],friend=g.match.players[2]
  const worker=s.units[0],scout=s.units[3]
  const ids={unitIds:[scout.id]}
  assert.equal(g.entities({category:'enemies'}).total,0)
  assert(g.entities({category:'allies'}).items.some(t=>t.id===friend.capital.id))
  assert(g.map({x:opponent.capital.x,z:opponent.capital.z,size:5}).rows.every(row=>row==='?????'))
  assert.throws(()=>g.setGroup({group:0,unitIds:[friend.units[0].id]}),/己方/)
  assert.throws(()=>g.order({action:'attack',...ids,targetId:opponent.units[0].id}),/可见/)
  assert.throws(()=>g.order({action:'attack',...ids,targetId:friend.units[0].id}),/友方/)
  assert.throws(()=>g.order({action:'recruit',kind:'worker',targetId:friend.capital.id}),/己方/)
  assert.throws(()=>g.preview({kind:'house',x:opponent.capital.x,z:opponent.capital.z}),/视野/)
  assert.throws(()=>g.order({action:'gather',unitIds:[worker.id],targetId:opponent.capital.id}),/己方/)
  const stock=friend.stock[1]
  run('tribute',{kind:'wood',seat:3})
  assert.equal(friend.stock[1],stock+50)
  assert.throws(()=>run('tribute',{kind:'wood',seat:2}),/盟友/)
  const checksum=g.match.checksum()
  g.setGroup({group:0,...ids})
  assert.deepEqual(g.view().groups[0],[scout.id])
  assert.equal(g.match.checksum(),checksum)
  run('formation',{kind:'line'})
  assert.equal(s.formation,'line')
  const p={x:h.x+5,z:10,group:0}
  run('move',p)
  assert(scout.moving)
  run('advance',{...p,z:14,append:true})
  assert.equal(scout.orders[0].mode,'advance')
  run('cancel_next',ids)
  assert.equal(scout.orders.length,0)
  run('stance',{...ids,kind:'defensive'})
  assert.equal(scout.stance,'defensive')
  run('retreat',{...ids,kind:'on'})
  assert(scout.retreat)
  run('retreat',{...ids,kind:'off'})
  assert(!scout.retreat)
  run('formation',{...ids,kind:'box'})
  assert.equal(scout.shape,'box')
  run('defend',{...ids,x:h.x+5,z:h.z+5})
  assert(scout.post)
  run('rally',{targetId:h.id,unitIds:[scout.id]})
  assert.equal(h.rallyUnit,scout.id)
  run('guard',{...ids,targetId:h.id})
  assert.equal(scout.leader,h.id)
  assert.throws(()=>run('guard',{...ids,targetId:opponent.capital.id}),/同队/)
  g.setGroup({group:2,unitIds:[worker.id,s.units[1].id],name:'伐木队'})
  assert.equal(g.groupInfo({group:2}).name,'伐木队')
  run('follow',{...ids,targetGroup:2})
  assert.equal(scout.leader,worker.id)
  assert.equal(g.groupInfo({group:0}).links.follow,1)
  assert.equal(g.entities({category:'units',ids:[scout.id],detail:'full'}).items[0].stance,'defensive')
  assert.equal(g.tactical({detail:'full'}).units.find(u=>u.id===scout.id).link,'follow')
  assert.throws(()=>run('follow',{...ids,targetGroup:0}),/同队/)
  run('stance',{...ids,kind:'aggressive'})
  run('patrol',p)
  assert.equal(scout.march.mode,'patrol')
  run('hold',ids)
  assert(scout.hold)
  run('stop',ids)
  assert(!scout.hold&&!scout.moving)
  const healer=s.spawn('healer',h.x+2,6)
  run('escort',{unitIds:[healer.id],targetId:scout.id})
  assert.equal(healer.escort,scout.id)
  const target=opponent.spawn('guard',h.x+7,h.z+6)
  assert(g.entities({category:'enemies'}).items.some(t=>t.id===target.id))
  run('attack',{...ids,targetId:target.id})
  assert.equal(scout.command,target.id)
  g.setGroup({group:0,unitIds:[]})
  assert.throws(()=>g.order({action:'move',...p}),/编队不存在/)
})

test('resources, farms, repairing, queued construction and garrison',()=>{
  const {g,s,h,tick,run}=game()
  const [a,b]=s.units,one={unitIds:[a.id]}
  const tree=g.entities({category:'resources',kind:'tree',limit:1}).items[0]
  run('gather',{...one,targetId:tree.id})
  assert.equal(a.job,'collect')
  a.good=1;a.load=6
  run('deposit',one)
  assert.equal(a.job,'store')
  run('interact',{...one,targetId:h.id})
  assert.equal(a.target,h.id)
  h.damage=5
  run('repair',{...one,targetId:h.id})
  assert.equal(a.job,'repair')
  h.damage=0
  run('enter',{...one,targetId:h.id})
  tick(90)
  assert.equal(a.shelter,h.id)
  assert.deepEqual(g.view().buildings[0].garrison,[a.id])
  run('release',{targetId:h.id})
  assert(!a.shelter)
  const start=s.stock[1]
  const suggestions=g.findSites({kind:'house',rotation:1})
  assert(suggestions.sites.length>0)
  for(const p of suggestions.sites)assert(g.preview({kind:'house',...p}).valid)
  assert.equal(g.findSites({kind:'house',x:100,z:0}).sites.length,0)
  const site={kind:'house',x:h.x,z:-6,rotation:1}
  assert(g.preview(site).valid)
  const effect=run('build',{...one,...site})
  const id=effect.created[0]
  assert.equal(s.site(id).rotation,1)
  assert.equal(effect.stockDelta.wood,-30)
  run('resume_build',{unitIds:[b.id],targetId:id})
  assert.equal(b.target,id)
  assert(run('cancel',{targetId:id}).removed)
  assert.equal(s.stock[1],start)
  const field=s.add('field',h.x,-6,3,3,true)
  run('gather',{...one,targetId:field.id})
  // The worker still carries wood. Switching to food first deposits that load.
  assert.equal(a.resume,field.id)
  assert.equal(a.job,'store')
  tick(30)
  assert.equal(a.target,field.id)
})

test('wall fitted to the hall, skipped sections, gate construction and lock',()=>{
  const {g,s,h,tick,run}=game()
  s.age=h.level=2
  const unitIds=s.units.slice(0,3).map(u=>u.id)
  const line={kind:'palisade',x:h.x-14,z:0,x2:h.x+14,z2:0}
  const before=g.match.checksum(),p=g.preview(line)
  assert(p.count>0&&p.fitted&&p.skipped===0)
  assert(p.width===p.depth&&p.segments.every(b=>b.wallMask&&Math.abs(b.x-h.x)>h.w/2-.75))
  assert.deepEqual(p,g.preview({...line,rotation:3}))
  assert.equal(g.match.checksum(),before)
  const stock=s.stock[1];s.stock[1]=4
  const partial=g.preview(line)
  assert.equal(partial.count,1)
  assert.equal(partial.skipped,p.count-1)
  assert.match(partial.segments[1].reason,/木材不足/)
  s.stock[1]=stock
  const wall=run('wall',{...line,unitIds})
  assert.equal(wall.created.length,p.count)
  assert.equal(-wall.stockDelta.wood,p.cost[1])
  assert.equal(g.preview({...line,x:line.x2,x2:line.x}).count,0)
  for(const targetId of wall.created)run('cancel',{targetId})
  const plot={kind:'palisade',x:h.x,z:-6}
  const segment=run('build',{...plot,unitIds})
  const targetId=segment.created[0],gate={...plot,kind:'gate'}
  assert(!g.preview(gate).valid)
  tick(400)
  assert.equal(s.site(targetId).progress,1)
  assert.equal(g.preview(gate).wallId,targetId)
  assert.equal(g.findSites({kind:'gate'}).sites[0].wallId,targetId)
  const door=run('build',{...gate,unitIds}).created[0]
  tick(400)
  assert.equal(s.site(door).progress,1)
  assert(run('toggle_gate',{targetId:door}).building.locked)
  assert(!run('toggle_gate',{targetId:door}).building.locked)
})

test('MCP taps and turns use the same automatic heading and queued sections as the web client',()=>{
  const {g,s,h,run}=game()
  const unitIds=[s.units[0].id]
  const start={kind:'palisade',x:h.x-6,z:h.z-6}
  const post=run('wall',{...start,rotation:3,unitIds}).created[0]
  assert.equal(s.site(post).wallMask,511)
  assert.equal(s.site(post).w,s.site(post).d)
  const line={...start,x2:h.x+6,z2:start.z}
  const first=run('wall',{...line,append:true,unitIds})
  const turn={...start,x:line.x2,x2:line.x2,z2:h.z+4}
  const plan=g.preview(turn)
  assert(plan.fitted&&plan.count&&plan.rotation===0)
  const second=run('wall',{...turn,unitIds,append:true})
  assert.deepEqual(second.created.map(id=>s.site(id).wallMask),plan.segments.map(p=>p.wallMask))
  assert.equal(s.units[0].target,post)
  assert.deepEqual(s.units[0].orders.map(o=>o.site),[...first.created,...second.created])
  assert.equal(g.preview(turn).count,0)
  assert.throws(()=>run('wall',{kind:'house',x:h.x,z:h.z+9,unitIds}))
})

test('research uses its actual lab and production tickets survive slot changes',()=>{
  const {g,s,h,run,tick}=game()
  const mill=s.add('mill',h.x-7,10,3,3,true),field=s.add('field',h.x-5,15,3,3,true)
  s.age=2;h.level=2;s.stock.fill(2000)
  const hall={targetId:h.id},worker={...hall,kind:'worker'}
  const tech=g.catalog({category:'technology',ids:['field2']}).items[0]
  assert.equal(tech.building,'mill');assert.equal(tech.targetId,mill.id)
  assert.throws(()=>g.order({action:'research',targetId:field.id,kind:'field2'}))
  run('research',{targetId:mill.id,kind:'field2'})
  run('recruit',worker)
  const q=run('research',{...hall,kind:'loom1'}).building.production
  assert.deepEqual(q.map(p=>p.kind),['worker','loom1'])
  const last=run('recruit',worker).building.production.at(-1)
  const cancel=g.order({action:'undo_training',...hall,ticket:q[0].ticket})
  tick(500)
  assert.equal(h.upgrade.topic,'loom1')
  assert.equal(field.level,2)
  g.applyOwn(cancel)
  assert.equal(h.queue,1,'late cancellation must not cancel the next villager')
  run('undo_training',{...hall,ticket:last.ticket})
  run('cancel_upgrade',{...hall,ticket:q[1].ticket})
  assert(!s.workload(h))
})

test('training, research, age advancement, stock changes and land trade',()=>{
  const {g,s,h,tick,run}=game()
  const hall={targetId:h.id},worker={...hall,kind:'worker'}
  s.stock=[2000,2000,2000,2000]
  assert.equal(g.catalog({category:'buildings'}).total,21)
  assert.equal(g.catalog({category:'units'}).total,33)
  assert.equal(g.catalog({category:'units',...hall}).items[0].time,25)
  for(const kind of ['artisan','porter']){
    assert.throws(()=>g.order({action:'recruit',...hall,kind}),/对应兵种/)
    assert.throws(()=>g.order({action:'study',...hall,kind}),/请指定兵种/)
  }
  assert.equal(g.catalog({category:'technology'}).total,72)
  assert(g.catalog({category:'upgrades',...hall}).items[0].blocker)
  run('rally',{...hall,x:h.x+3,z:11})
  assert.equal(h.rally.z,11)
  const paid=run('recruit',worker)
  assert.equal(paid.building.queue,1)
  assert.equal(run('undo_training',hall).stockDelta.food,-paid.stockDelta.food)
  run('research',{...hall,kind:'loom1'})
  assert.equal(h.upgrade.topic,'loom1')
  run('cancel_upgrade',hall)
  assert(!h.upgrade)
  run('research',{...hall,kind:'loom1'})
  tick(90)
  assert(s.learned.has('loom1'))
  assert.throws(()=>g.order({action:'research',...hall,kind:'loom1'}),/已研究/)
  const barracks=s.add('barracks',h.x,-7,4,4,true)
  s.add('mill',h.x-6,10,3,3,true)
  run('advance_age',hall)
  assert.equal(h.upgrade.time,130)
  tick(2599)
  assert.equal(s.age,1)
  tick(1)
  assert.equal(s.age,2)
  run('upgrade',{targetId:barracks.id})
  tick(180)
  assert.equal(barracks.level,2)
  const market=s.add('market',h.x+5,-6,4,4,true)
  const sold=run('trade',{targetId:market.id,kind:'wood',buy:false})
  assert.equal(sold.stockDelta.wood,-100)
  assert(sold.stockDelta.gold>0)
  const trader=s.spawn('merchant',h.x+4,6)
  run('trade_route',{unitIds:[trader.id],targetId:market.id})
  assert.equal(trader.job,'trade')
  s.age=h.level=3
  run('study',{targetId:barracks.id,kind:'warden'})
  tick(270)
  assert.equal(s.rank('warden'),1)
})

test('islands, fishing, boarding, transport, unload and sea trade',()=>{
  const {g,s,tick,run}=game('islands')
  const a=s.spawn('worker',-89,158)
  tick(5)
  run('move',{unitIds:[a.id],x:0,z:158})
  tick(25)
  assert.equal(a.x,-89)
  assert.equal(a.job,'idle')
  const boat=s.spawn('transport',-82,158)
  tick(5)
  run('board',{unitIds:[a.id],targetId:boat.id})
  tick(320)
  assert.equal(a.shelter,boat.id)
  run('unload',{unitIds:[boat.id]})
  assert(!a.shelter)
  const sites=g.findSites({kind:'dock',x:-82,z:158})
  assert(sites.sites.length>0)
  assert(g.preview({kind:'dock',...sites.sites[0]}).valid)
  const start=s.add('dock',-82,191,4.8,4.8,true)
  const end=s.add('dock',-54,191,4.8,4.8,true)
  const trader=s.spawn('trader',-74,191)
  tick(5)
  run('trade_route',{unitIds:[trader.id],targetId:end.id})
  assert.equal(trader.originMarket,start.id)
  assert.equal(trader.tradeHub,end.id)
  run('recruit',{targetId:start.id,kind:'fishing'})
  tick(800)
  assert(s.units.some(u=>u.role==='fishing'&&u.job==='collect'))
})

test('MCP dock catalogue, ship production, shared research and attack',()=>{
  const {g,s,tick,run}=game('islands')
  s.stock=[4000,4000,4000,4000];s.age=s.capital.level=4
  const dock=s.add('dock',-82,191,4.8,4.8,true),targetId=dock.id
  const ships=g.catalog({category:'units',targetId}).items
  assert.equal(ships.length,7)
  for(const [kind,tech] of [['fireship','flame1'],['demolition','blast1'],['cannonship','ordnance1']]){
    const row=ships.find(v=>v.kind===kind)
    assert.equal(row.nextResearch,tech)
    run('recruit',{targetId,kind})
    tick(row.time*20+2)
    run('research',{targetId,kind:tech})
    tick(325)
    assert.equal(s.units.find(u=>u.role===kind).rank,1)
  }
  const gun=s.units.find(u=>u.role==='cannonship')
  const other=g.match.players[1].spawn('transport',gun.x+6,gun.z)
  tick(5)
  run('attack',{unitIds:[gun.id],targetId:other.id})
  assert.equal(gun.command,other.id)
  tick(30);assert(other.damage>0)
})

test('Mongol relocation uses a local worker, a discounted plot and a targeted build',()=>{
  const {g,s,h,run,tick}=game('grand',[1,2],'gale')
  const a=s.add('lumber',h.x-3,h.z+9,4.8,3.9,true)
  s.paths.buildings(s.structures)
  s.stock[1]=20
  const kind='lumber',fromId=a.id
  const [p]=g.findSites({kind,fromId}).sites
  assert(p)
  assert(!g.preview({...p,kind}).valid)
  assert.deepEqual(Array.from(g.preview({...p,kind,fromId}).cost),[0,20,0,0])
  assert.throws(()=>g.order({action:'relocate',targetId:h.id,...p}),/可迁移的营地/)
  const hidden=g.match.players[1].capital
  assert.throws(()=>g.order({action:'relocate',targetId:fromId,x:hidden.x,z:hidden.z}),/视野/)
  const profile=g.map({x:hidden.x,z:hidden.z,size:3,elevation:true})
  assert(profile.heights.flat().every(n=>n===null))
  const {created}=run('relocate',{targetId:fromId,x:p.x,z:p.z,rotation:p.rotation})
  assert.equal(created.length,1)
  assert.equal(s.stock[1],0)
  assert(!s.site(fromId))
  assert(s.site(created[0]).migrated)
  tick(500)
  assert.equal(s.site(created[0]).progress,1)
})

test('mill reseeding orders share state across all owned mills',()=>{
  const {s,h,g,run}=game()
  const b=s.add('mill',h.x+8,h.z,4.8,4.8,true)
  const second=s.add('mill',h.x-8,h.z,4.8,4.8,true)
  const plot=s.add('field',h.x,h.z+7,5,4,true)
  const status=id=>g.entities({category:'buildings',ids:[id]}).items[0]
  plot.amount=0
  assert(status(plot.id).depleted)
  run('auto_reseed',{kind:'on',targetId:b.id})
  assert(s.canAutoReseed)
  assert(status(second.id).autoReseed)
  run('auto_reseed',{kind:'off',targetId:second.id})
  assert(!s.canAutoReseed)
  const wood=s.stock[1]
  run('gather',{unitIds:[s.units[0].id],targetId:plot.id})
  assert(status(plot.id).reseeding)
  assert.equal(s.stock[1],wood-45)
  run('cancel',{targetId:plot.id})
  assert(status(plot.id).depleted)
  assert.equal(s.stock[1],wood)
})
test('siege actions use the same commands as the browser',()=>{
  const {g,s,h,tick,run}=game()
  const tower=s.spawn('siegetower',h.x,h.z+6),man=s.spawn('ranger',h.x,h.z+6)
  s.setStance(s.active,'passive')
  const wall=g.match.players[1].add('wall',h.x,h.z+8,3,1,true)
  s.paths.buildings(s.structures);tick(5)
  const detail=()=>g.entities({category:'units',ids:[tower.id],detail:'full'}).items[0]
  const cross={unitIds:[tower.id],targetId:wall.id}
  assert.throws(()=>run('scale_wall',cross),/步兵/)
  const cursor=g.changes().next
  run('board',{unitIds:[man.id],targetId:tower.id});g.sample()
  assert.equal(detail().boardingCount,1)
  assert(!g.pending({cursor,events:['passengers']}))
  tick(12);g.sample()
  assert(g.pending({cursor,events:['passengers']}))
  assert.deepEqual(g.changes({cursor,events:['passengers']}).events.map(e=>[e.carrierId,e.count]),[[tower.id,1]])
  assert.deepEqual(detail().passengers,[man.id]);assert.equal(detail().capacity,6)
  run('scale_wall',cross);tick(20)
  assert(detail().bridgeRemaining>0)
  tick(60)
  assert(man.z>wall.z&&!man.shelter)
  assert.deepEqual(g.changes({cursor,events:['passengers']}).events.map(e=>[e.carrierId,e.count]),[[tower.id,1],[tower.id,0]])
  assert(!wall.damage)
  const ram=s.spawn('siege',h.x+2,h.z+6),guard=s.spawn('guard',ram.x,ram.z)
  run('board',{unitIds:[guard.id],targetId:ram.id});tick(12)
  const stats=g.entities({category:'units',ids:[ram.id],detail:'full'}).items[0]
  assert.equal(stats.buildingDamage,110)
  run('unload',{unitIds:[ram.id]})
  assert(!guard.shelter)
  const items=g.catalog({category:'units',detail:'full',kinds:['ballista','petard']}).items
  assert.equal(items.find(x=>x.kind==='ballista').pierceLimit,5)
  assert.equal(items.find(x=>x.kind==='petard').wallMultiplier,2)
})
test('an attack-move starts immediately and a lagging engine triggers only an alert',()=>{
  const {s,g,h,run,tick}=game()
  const x=h.x,z=h.z+7
  const foot=[-2,-1,0,1].map(i=>s.spawn('guard',x+i,z))
  const ram=s.spawn('siege',x+33,z)
  const group=[...foot,ram],unitIds=group.map(u=>u.id)
  assert(!Object.hasOwn(actions,'muster_attack'))
  assert.throws(()=>schema.parse({action:'advance',unitIds,x,z,requiredIds:[ram.id]}))
  run('advance',{x:x-18,z,unitIds})
  assert(group.every(u=>u.march?.mode==='advance'))
  assert.equal(g.tactical().marches,undefined)
  tick(110)
  const march=g.tactical({fields:['marches']}).marches[0]
  assert.equal(march.phase,'advancing')
  assert.deepEqual(march.laggingIds,[ram.id])
  assert(!('waitingFor' in march||'stage' in march))
  const log=g.changes({cursor:0,events:['formation_broken']}).events
  assert.deepEqual(log.map(e=>[e.unitId,e.key]),[[ram.id,true]])
  assert.equal(ram.march.mode,'advance')
  run('stop',{unitIds})
  tick(5)
  assert.deepEqual(g.tactical({fields:['marches']}).marches,[])
})

test('every advertised action and relay opcode has a mapping',()=>{
  assert.deepEqual(invoked,new Set(Object.keys(actions)))
  const server=readFileSync(new URL('../server/relay.py',import.meta.url),'utf8')
  const ops=server.match(/OPS = set\(([\s\S]*?)\.split\(\)\)/)[1].replaceAll('"','').trim().split(/\s+/)
  // Diplomacy and resignation have dedicated tools exercised in the integration test.
  assert(session().tools.resign)
  assert(session().tools.set_alliance)
  assert.deepEqual(new Set([...sent,'resign','alliance']),new Set(ops))
})

test('recruit count shares Shift limits, including partial queues and per-unit payment',()=>{
  const {s,h,run,g}=game()
  const soldier={targetId:h.id,kind:'worker'}
  s.stock[0]=1000
  for(let i=0;i<2;i++)s.add('house',h.x+8,h.z+i*5,3,3,true)
  for(const count of [-1,0,6,1.5])assert.throws(()=>run('recruit',{...soldier,count}))
  assert.throws(()=>g.order({action:'move',unitIds:[s.units[0].id],x:0,z:0,count:2}))
  const price=s.fee('worker')[0]
  run('recruit',{...soldier,count:3})
  assert.equal(h.queue,3)
  run('recruit',{...soldier,count:5})
  assert.equal(h.queue,5)
  assert.equal(s.stock[0],1000-5*price)
  run('undo_training',{targetId:h.id})
  assert.equal(s.stock[0],1000-4*price)
})
