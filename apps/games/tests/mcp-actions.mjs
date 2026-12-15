import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createGame} from '../mcp/simulation.mjs'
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

test('multi-segment wall with holes, gate construction and lock',()=>{
  const {g,s,h,tick,run}=game()
  s.age=h.level=2
  const unitIds=s.units.slice(0,3).map(u=>u.id)
  const line={kind:'palisade',x:h.x-14,z:0,x2:h.x+14,z2:0}
  const before=g.match.checksum(),p=g.preview(line)
  assert(p.count>0&&p.skipped>0)
  assert.equal(g.match.checksum(),before)
  const wall=run('wall',{...line,unitIds})
  assert.equal(wall.created.length,p.count)
  assert.equal(-wall.stockDelta.wood,p.cost[1])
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

test('training, research, age advancement, stock changes and land trade',()=>{
  const {g,s,h,tick,run}=game()
  const hall={targetId:h.id},worker={...hall,kind:'worker'}
  s.stock=[2000,2000,2000,2000]
  assert.equal(g.catalog({category:'buildings'}).total,21)
  assert.equal(g.catalog({category:'units'}).total,27)
  assert.equal(g.catalog({category:'units',...hall}).items[0].time,25)
  for(const kind of ['artisan','porter']){
    assert.throws(()=>g.order({action:'recruit',...hall,kind}),/对应兵种/)
    assert.throws(()=>g.order({action:'study',...hall,kind}),/请指定兵种/)
  }
  assert.equal(g.catalog({category:'technology'}).total,48)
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
  assert.equal(sold.stockDelta.wood,-50)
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

test('every advertised action and relay opcode has a mapping',()=>{
  assert.deepEqual(invoked,new Set(Object.keys(actions)))
  const server=readFileSync(new URL('../server/relay.py',import.meta.url),'utf8')
  const ops=server.match(/OPS = set\(([\s\S]*?)\.split\(\)\)/)[1].replaceAll('"','').trim().split(/\s+/)
  // Diplomacy and resignation have dedicated tools exercised in the integration test.
  assert(session().tools.resign)
  assert(session().tools.set_alliance)
  assert.deepEqual(new Set([...sent,'resign','alliance']),new Set(ops))
})
