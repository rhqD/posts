import {fitRows} from './budget.mjs'

export const eventTypes=['unit_under_attack','target_unreachable','formation_broken','spotted','killed','building_destroyed','siege_ready','resource_exhausted','order_result','retreat',
  'damaged','removed','added','completed','idle','age','learned',
  'research','promotions','eliminated','winner','outOfSight','stock','population_blocked','order_failed','passengers','threat','alliance','chat']
export const alerts=eventTypes.filter(type=>!['stock','outOfSight'].includes(type))

// Keep one sequence for all tools. High-rate economic events cannot evict
// combat records from the extended history. The response budget stays fixed.
export const recentLimit=1024,criticalLimit=2048
const important=new Set(['killed','building_destroyed','eliminated','winner','alliance'])
const preserve=e=>important.has(e.type)||e.type==='threat'&&e.kind==='capital'

// This history belongs to one observer. Keep values, never live targets: a unit
// may leave sight or be destroyed before the reader asks for the next page.
export function changeFeed({side,match,rules,visible},views){
  // One event per carrier and boarding party. No passenger IDs in the feed.
  function carriers(){
    const state=new Map()
    for(const u of side.units)if(rules.seatsIn(u.role))state.set(u.id,{kind:u.role,count:0,pending:0})
    if(state.size)for(const u of side.units){
      if(state.has(u.shelter))state.get(u.shelter).count++
      if(state.has(u.boarding))state.get(u.boarding).pending++
    }
    return state
  }
  const log=new Map(),archive=new Set()
  // Seat-local history contains public observations only. Never consult
  // entities outside sight to update the historical position or type.
  const lastSeen=new Map()
  function intel(){
    return [...lastSeen.values()].reverse().map(({frame,...t})=>({...t,secondsAgo:Math.floor((match.frame-frame)/20)}))
  }
  let latest=0,read=0,lastExpired=0
  const snapshot=()=>({
    frame:match.frame,carriers:carriers(),rejected:side.events.rejected,blocked:side.units.length+side.reserved>=side.capacity,
    stock:side.stock.slice(),age:side.age,winner:match.winner==='draw'?-1:match.winningTeam,lost:new Set(match.lost),
    learned:new Set(side.learned),research:{...side.research},promotions:{...side.promotions},
    enemies:new Map(views.contacts(false).map(t=>[t.id,{
      kind:t.role??t.kind,seat:t.role==='wolf'?null:t.owner+1,x:t.x,z:t.z,building:!!t.building
    }])),
    own:new Map([...side.units,...side.buildings].map(t=>[t.id,{
      kind:t.role??t.kind,done:t.progress===1,damage:t.damage||0,
      idle:t.role==='worker'&&!t.shelter&&t.job==='idle',x:Math.round(t.x),z:Math.round(t.z)
    }]))
  })
  let previous=snapshot(),alarm=side.events.sequence
  function emit(type,fields){
    const id=++latest
    log.set(id,{id,seconds:match.frame/20,type,...fields})
    let expire=id-recentLimit
    if(expire<=0)return
    if(preserve(log.get(expire))){
      archive.add(expire)
      if(archive.size<=criticalLimit)return
      expire=archive.values().next().value
      archive.delete(expire)
    }
    log.delete(expire)
    lastExpired=Math.max(lastExpired,expire)
  }
  // Local correlation only. The wire command and lockstep state never
  // carry a client's tracking ID. Coalesce a whole formation into one result.
  const pendingOrders=new Map()
  let serial=0
  function finish(id,reason){
    const order=pendingOrders.get(id)
    if(!order)return
    pendingOrders.delete(id)
    order.outcomes[reason]=(order.outcomes[reason]??0)+1
    if(!--order.left)emit('order_result',{orderId:order.id,action:order.action,
      ...(order.target&&{targetId:order.target}),outcomes:order.outcomes})
  }
  function submitted(cmd,result){
    if(result.status==='failed')return
    if(cmd.op==='trade'){
      result.status=result.stockDelta?'completed':'failed'
      return
    }
    const attack=cmd.op==='attack'
    const move=cmd.op==='orders'&&cmd.key==='move'&&!cmd.target&&!cmd.append
    if(!attack&&!move)return
    const selected=new Set(cmd.ids)
    const active=side.active.filter(u=>selected.has(u.id)&&(attack?u.command===cmd.target:u.job==='move'&&u.destination))
    if(!active.length){result.status='failed';return}
    const order={id:++serial,action:attack?'attack':'move',target:cmd.target,left:active.length,outcomes:{}}
    for(const u of active){
      finish(u.id,'ORDER_OVERRIDDEN')
      pendingOrders.set(u.id,order)
    }
    result.status='executing'
    result.orderId=order.id
    result.tracked=active.length
  }
  function reconcile(){
    if(!pendingOrders.size)return
    const units=new Map(side.units.map(u=>[u.id,u]))
    for(const [id,o] of pendingOrders){
      const u=units.get(id)
      if(!u){finish(id,'UNIT_DEAD');continue}
      if(o.action==='attack'){
        if(u.command!==o.target)finish(id,u.job==='idle'&&!u.command?'TARGET_LOST':'ORDER_OVERRIDDEN')
      }else if(u.job!=='move'||u.command||u.chasing||u.link||u.march||u.boarding||u.target||u.scouting)finish(id,'ORDER_OVERRIDDEN')
    }
  }
  const coords=t=>({x:Math.round(t.x),z:Math.round(t.z)})
  // Capture the lethal hit before the simulation removes the entity. A
  // disappearing contact alone never proves a kill, even if our score rose.
  function defeated(t,killerKind,killerId){
    if(!visible(t))return
    for(const [id,o] of pendingOrders)if(o.target===t.id)finish(id,'TARGET_DEAD')
    previous.enemies.delete(t.id)
    lastSeen.delete(t.id)
    emit(t.role?'killed':'building_destroyed',{
      targetId:t.id,kind:t.role??t.kind,seat:t.owner+1,...coords(t),
      killerKind,...(killerId!==undefined&&{killerId})
    })
  }
  function track(enabled){
    side.events.onOverride=enabled?u=>finish(u.id,'ORDER_OVERRIDDEN'):undefined
    side.events.onArrival=enabled?u=>{
      if(pendingOrders.get(u.id)?.action==='move')finish(u.id,'ARRIVED')
    }:undefined
    side.events.onUnreachable=enabled?(u,reason,targetId)=>{
      if(reason!=='NEEDS_TRANSPORT')finish(u.id,reason)
      emit('target_unreachable',{unitId:u.id,reason,...(targetId&&{targetId}),...coords(u)})
    }:undefined
    side.events.onAttack=enabled?u=>emit('unit_under_attack',{
      unitId:u.id,kind:u.role,hp:Math.max(0,rules.health(u)),...coords(u)
    }):undefined
    side.events.onBroken=enabled?(u,key,leaderId)=>emit('formation_broken',{
      unitId:u.id,kind:u.role,key,...(u.column&&{columnId:u.column}),...(leaderId&&{leaderId}),...coords(u)
    }):undefined
    side.events.onRetreat=enabled?u=>{
      finish(u.id,'RETREAT')
      emit('retreat',{unitId:u.id,kind:u.role,...coords(u)})
    }:undefined
    side.events.onDefeat=enabled?defeated:undefined
    side.events.onExhausted=enabled?t=>emit('resource_exhausted',{targetId:t.id,kind:t.kind,...coords(t)}):undefined
    side.events.onSiegeReady=enabled?u=>emit('siege_ready',{unitId:u.id,kind:u.role,...coords(u)}):undefined
  }
  track(true)
  function sample(){
    reconcile()
    const before=previous,now=snapshot()
    previous=now
    if(side.events.sequence>alarm){
      for(const a of side.events.alarms.filter(a=>a.id>alarm&&a.kind!=='formation'&&a.kind!=='unreachable').reverse())
        emit('threat',{kind:a.kind,x:Math.round(a.x),z:Math.round(a.z)})
      alarm=side.events.sequence
    }
    if(now.rejected>before.rejected)emit('order_failed',{count:now.rejected-before.rejected,lastReason:side.events.lastRejection})
    if(now.blocked&&!before.blocked)emit('population_blocked',{})
    if(now.winner!==before.winner)emit('winner',now.winner===-1?{team:null,draw:true}:{team:now.winner})
    for(const seat of now.lost)if(!before.lost.has(seat))emit('eliminated',{seat:seat+1})
    for(const [carrierId,{kind,count,pending}] of now.carriers){
      const old=before.carriers.get(carrierId)
      if(!pending&&(old?.pending||count!==(old?.count??0)))emit('passengers',{carrierId,kind,count})
    }
    const batches=new Map()
    function count(type,t,seat){
      const key=[type,t.kind,seat,Math.floor(t.x/12),Math.floor(t.z/12)].join('/')
      if(!batches.has(key))batches.set(key,{type,kind:t.kind,seat,count:0,...coords(t)})
      batches.get(key).count++
    }
    for(const [id,t] of before.own)if(!now.own.has(id))count('removed',t)
    for(const [id,t] of now.own){
      const old=before.own.get(id)
      if(!old)count('added',t)
      else{
        if(t.damage>old.damage)count('damaged',t)
        if(t.done&&!old.done)count('completed',t)
        if(t.idle&&!old.idle)count('idle',t)
      }
    }
    for(const [id,t] of now.enemies)if(!before.enemies.has(id))count('spotted',t,t.seat)
    for(const {type,...entry} of batches.values())emit(type,entry)
    const gone=[...before.enemies.keys()].filter(id=>!now.enemies.has(id))
    for(const id of gone){
      const t=before.enemies.get(id)
      if(t.seat!==null)lastSeen.set(id,{id,...t,frame:before.frame})
    }
    for(const [id,t] of lastSeen){
      if(now.enemies.has(id)||match.friendly(side.owner,t.seat-1)||now.lost.has(t.seat-1)||
        (t.building?visible(t):match.frame-t.frame>=90*20))lastSeen.delete(id)
    }
    while(lastSeen.size>2048)lastSeen.delete(lastSeen.keys().next().value)
    for(let i=0;i<gone.length;i+=12){
      const targetIds=gone.slice(i,i+12)
      emit('outOfSight',{count:targetIds.length,targetIds})
    }
    if(now.age!==before.age)emit('age',{age:now.age})
    for(const kind of now.learned)if(!before.learned.has(kind))emit('learned',{kind})
    for(const type of ['research','promotions']){
      for(const [kind,level] of Object.entries(now[type]))if(level!==before[type][kind])emit(type,{kind,level})
    }
    const delta=now.stock.map((v,i)=>v-before.stock[i])
    if(delta.some(Boolean))emit('stock',views.goods(delta))
  }

  // Waking a waiter must never consume the cursor or re-encode the log.
  function position({after,cursor}={}){
    if(after!==undefined&&cursor!==undefined)throw Error('after 和 cursor 只能选一个')
    const start=cursor??after??read
    if(start>latest)throw Error('游标超出本局记录，请从 after=0 重新读取')
    return start
  }
  const selected=(e,events)=>!events||e.type==='winner'||events.includes(e.type)
  function pending(options){
    const start=position(options)
    if(match.winner||start<lastExpired)return true
    if(start===latest)return false
    for(let id=start+1;id<=latest;id++)if(selected(log.get(id),options.events))return true
    return false
  }
  // Explicit cursors are replayable. Filtered pages advance past skipped
  // records, but never past a matching event that didn't fit.
  function changes(options={},render=page=>page){
    sample()
    const start=position(options)
    const rows=[]
    for(const e of log.values())if(e.id>start&&selected(e,options.events))rows.push(e)
    const result=fitRows(rows,events=>{
      const more=events.length<rows.length
      const next=more?(events.at(-1)?.id??start):latest
      // Only report gaps traversed by this page. Records skipped by an
      // explicit filter and retained important records are not misses.
      let missed=Math.max(0,Math.min(next,latest-recentLimit)-start)
      if(missed)for(const id of archive)if(id>start&&id<=next)missed--
      return {events,next,more,missed}
    },options.maxTokens??300)
    const response=render(result)
    if(options.after===undefined&&options.cursor===undefined)read=result.next
    return response
  }
  return {emit,track,sample,submitted,intel,changes,pending,position,latest:()=>latest,ack:next=>{read=Math.max(read,next)}}
}
