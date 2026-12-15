import {fitRows} from './budget.mjs'

export const eventTypes=['spotted','damaged','removed','added','completed','idle','age','learned',
  'research','promotions','eliminated','winner','outOfSight','stock','population_blocked','alliance','chat']
export const alerts=eventTypes.filter(type=>!['stock','outOfSight'].includes(type))

// This history belongs to one observer. Keep values, never live targets: a unit
// may leave sight or be destroyed before the reader asks for the next page.
export function changeFeed({side,match},views){
  const log=[]
  let latest=0,read=0
  const snapshot=()=>({
    blocked:side.units.length+side.reserved>=side.capacity,
    stock:side.stock.slice(),age:side.age,winner:match.winningTeam,lost:new Set(match.lost),
    learned:new Set(side.learned),research:{...side.research},promotions:{...side.promotions},
    enemies:new Map(views.contacts(false).map(t=>[t.id,{
      kind:t.role??t.kind,seat:t.owner+1,x:Math.round(t.x),z:Math.round(t.z)
    }])),
    own:new Map([...side.units,...side.buildings].map(t=>[t.id,{
      kind:t.role??t.kind,done:t.progress===1,damage:t.damage||0,
      idle:t.role==='worker'&&!t.shelter&&t.job==='idle',x:Math.round(t.x),z:Math.round(t.z)
    }]))
  })
  let previous=snapshot()
  function emit(type,fields){
    log.push({id:++latest,seconds:match.frame/20,type,...fields})
    if(log.length>256)log.shift()
  }
  function sample(){
    const before=previous,now=snapshot()
    previous=now
    if(now.blocked&&!before.blocked)emit('population_blocked',{})
    if(now.winner!==before.winner)emit('winner',{team:now.winner})
    for(const seat of now.lost)if(!before.lost.has(seat))emit('eliminated',{seat:seat+1})
    const batches=new Map()
    function count(type,t,seat){
      const key=[type,t.kind,seat].join('/')
      if(!batches.has(key))batches.set(key,{type,kind:t.kind,seat,count:0,x:t.x,z:t.z})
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
    const gone=[...before.enemies.keys()].filter(id=>!now.enemies.has(id)).length
    if(gone)emit('outOfSight',{count:gone})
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
    return !!match.winner||start<latest-log.length||log.some(e=>e.id>start&&selected(e,options.events))
  }
  // Explicit cursors are replayable. Filtered pages advance past skipped
  // records, but never past a matching event that didn't fit.
  function changes(options={},render=page=>page){
    sample()
    const start=position(options)
    const missed=Math.max(0,latest-log.length-start)
    const rows=log.filter(e=>e.id>start&&selected(e,options.events))
    const result=fitRows(rows,events=>{
      const more=events.length<rows.length
      const next=more?(events.at(-1)?.id??start):latest
      return {events,next,more,missed}
    },options.maxTokens??300)
    const response=render(result)
    if(options.after===undefined&&options.cursor===undefined)read=result.next
    return response
  }
  return {emit,sample,changes,pending,position,latest:()=>latest,ack:next=>{read=Math.max(read,next)}}
}
