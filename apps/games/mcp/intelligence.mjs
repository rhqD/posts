import {fitPage,fitRows,tokens} from './budget.mjs'
import {describeRow,economy,pick} from './compact.mjs'
import {changeFeed} from './changes.mjs'

const xy=t=>({x:+t.x.toFixed(2),z:+t.z.toFixed(2)})
const countBy=(items,key)=>items.reduce((out,t)=>{
  const k=key(t)
  out[k]=(out[k]??0)+1
  return out
},{})
const kind=t=>t.role??t.kind
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

export function intelligence(context,views){
  const {match,side,rules:r,groups,point,visible}=context
  const feed=changeFeed(context,views)
  if(!context.watching)match.onAlliance=(from,to,action)=>{
    if(side.owner!==from&&side.owner!==to)return
    const other=side.owner===from?to:from
    feed.emit('alliance',{seat:other+1,action,relation:match.relation(side.owner,other)})
  }
  const camera={...xy(side.capital),width:32,following:null}
  function frame(){
    if(camera.following!==null){
      const u=side.active.find(t=>t.id===camera.following)
      if(u)Object.assign(camera,xy(u))
      else camera.following=null
    }
    return {...camera}
  }
  function moveCamera({x,z}){
    Object.assign(camera,point(x,z),{following:null})
    return frame()
  }
  function zoomCamera({width}){
    camera.width=width
    return frame()
  }
  function follow({unitId}){
    if(unitId!==null&&!side.active.some(t=>t.id===unitId))throw Error('只能跟随己方在场单位')
    frame()
    camera.following=unitId
    return frame()
  }
  function focus({targetId}){
    const site=side.site(targetId)
    const t=[...side.active,...side.buildings,...views.contacts(false),...views.contacts(true)].find(t=>t.id===targetId)
      ??(site&&views.knownResource(site)&&visible(site)?site:null)
    if(!t)throw Error('请指定己方在场目标或当前可见目标')
    return moveCamera(xy(t))
  }
  function groupInfo({group,expand=false,offset=0,limit=30,maxTokens=1000}){
    const ids=groups.get(group)
    if(!ids)throw Error('编队不存在')
    const members=side.active.filter(u=>ids.has(u.id))
    const total=members.length
    const sum=fn=>members.reduce((n,u)=>n+fn(u),0)
    const info={group,total,...(side.groupNames[group]?{name:side.groupNames[group]}:{}),stances:countBy(members.filter(r.military),r.stanceOf),
      formations:countBy(members,u=>u.shape??side.formation),links:countBy(members.filter(u=>u.link),u=>u.link),
      queued:sum(u=>u.orders?.length||0),roles:countBy(members,kind),jobs:countBy(members,u=>u.job),
      center:total?xy({x:sum(u=>u.x)/total,z:sum(u=>u.z)/total}):null,
      healthPercent:total?Math.round(100*sum(r.health)/sum(r.maximum)):null}
    if(tokens(info)>maxTokens)throw Error('编队摘要超出预算，请增大 maxTokens')
    if(!expand)return info
    return fitPage({total,items:members.slice(offset,offset+limit).map(u=>({
      ...views.task(u),role:u.role,...xy(u),hp:r.health(u),maxHp:r.maximum(u)
    }))},offset,maxTokens,info)
  }

  function strategy({maxTokens=500}={}){
    const active=side.active,buildings=side.buildings,enemies=views.contacts(false)
    const home=side.capital
    const nearest=enemies.reduce((a,t)=>!a||distance(t,home)<distance(a,home)?t:a,null)
    const grouped=[...groups].map(([n,ids])=>[n,active.filter(t=>ids.has(t.id))])
    const identity=context.watching?{me:null,watchedSeat:side.owner+1}:{me:side.owner+1}
    const core={seconds:match.frame/20,...identity,team:side.team,
      phase:match.winner?'finished':'playing',winningTeam:match.winningTeam||null,...(match.winner==='draw'?{draw:true}:{}),eliminated:match.lost.has(side.owner),
      age:side.age,ageName:r.ages[side.age],boundary:r.boundary,capital:{id:home.id,...xy(home),hp:home.removed?0:r.health(home)},
      ...views.goods(side.stock),population:side.units.length,reserved:side.reserved,capacity:side.capacity,
      workers:side.units.filter(u=>u.role==='worker').length,idleWorkers:active.filter(u=>u.role==='worker'&&u.job==='idle').length,
      army:active.filter(u=>!r.civilian(u.role)).length,formation:side.formation,autoReseed:side.autoReseed,
      buildings:buildings.length,buildingSites:buildings.filter(b=>b.progress<1).length,learned:side.learned.size,
      visibleEnemies:enemies.length,nearestEnemy:nearest?{id:nearest.id,kind:kind(nearest),...xy(nearest)}:null,
      groups:Object.fromEntries(grouped.map(([n,list])=>[n,list.length]))}
    const extra={
      roles:countBy(side.units,kind),buildingsByKind:countBy(buildings,kind),
      projects:countBy(buildings.filter(b=>b.upgrade),b=>b.upgrade.topic||b.upgrade.role||b.kind),
      enemyTypes:countBy(enemies,kind),groupRoles:Object.fromEntries(grouped.map(([n,list])=>[n,countBy(list,kind)]))
    }
    const data={...core,...extra}
    if(tokens(data)<=maxTokens)return data
    data.omitted=[]
    for(const key of Object.keys(extra).reverse()){
      delete data[key]
      data.omitted.push(key)
      if(tokens(data)<=maxTokens)return data
    }
    if(tokens(core)>maxTokens)throw Error('战报预算不足，请增大 maxTokens')
    return core
  }

  function minimap({maxTokens=500}={}){
    const box=frame(),markers=new Map()
    const step=2*r.boundary/16
    // Bin independently of terrain sampling so a small visible force cannot
    // disappear between two samples. Report one actual position per cluster.
    function add(team,list){
      for(const t of list){
        const key=[team,Math.round(t.x/step),Math.round(t.z/step)].join('/')
        if(!markers.has(key))markers.set(key,{team,x:Math.round(t.x),z:Math.round(t.z),count:0})
        markers.get(key).count++
      }
    }
    add('enemy',views.contacts(false))
    add('own',[...side.active,...side.buildings])
    add('ally',views.contacts(true))
    for(const size of [17,13,9,5]){
      const terrain=views.map({x:0,z:0,size,step:2*r.boundary/(size-1)})
      const wrap=items=>({...terrain,camera:box,markers:items,omitted:markers.size-items.length})
      if(tokens(wrap([]))+50<=maxTokens)return fitRows([...markers.values()],wrap,maxTokens)
    }
    throw Error('小地图预算不足，请增大 maxTokens')
  }

  function viewport({offset=0,maxTokens=1500}={}){
    const box=frame(),inside=t=>views.inside(t,box)
    const layers={enemies:views.contacts(false),units:side.active,buildings:side.buildings,
      resources:side.nearby(box,box.width/2).map(views.knownResource).filter(Boolean),allies:views.contacts(true)}
    const counts={},types={}
    for(const [key,list] of Object.entries(layers)){
      const local=layers[key]=list.filter(inside).sort((a,b)=>distance(a,box)-distance(b,box)||a.id-b.id)
      counts[key]=local.length
      types[key]=countBy(local,kind)
    }
    // Interleave categories so even a dense forest leaves room for actionable IDs.
    const items=[]
    for(let i=0;i<Math.max(...Object.values(counts));i++){
      for(const [category,list] of Object.entries(layers)){
        const t=list[i]
        if(t)items.push({category,t})
      }
    }
    const details=items.slice(offset,offset+80).map(({category,t})=>({
      category,id:t.id,kind:kind(t),...xy(t),
      ...(category==='resources'?{amount:t.amount,visible:visible(t)}:{seat:t.role==='wolf'?null:t.owner+1,hp:r.health(t)}),
      ...(category==='units'?{job:t.job}:{})
    }))
    const header={seconds:match.frame/20,camera:box,counts,types,
      terrain:views.map({...box,size:13,step:box.width/12})}
    if(tokens(header)+120>maxTokens)delete header.terrain
    if(tokens(header)+120>maxTokens)delete header.types
    return fitPage({items:details,total:items.length},offset,maxTokens,header)
  }

  function briefing({after,maxTokens=2800}={}){
    const state=strategy({maxTokens:Math.min(500,Math.floor(maxTokens/4))})
    const map=minimap({maxTokens:Math.min(500,Math.floor(maxTokens/4))})
    return feed.changes({after,maxTokens:Math.min(300,Math.floor(maxTokens/6))},changes=>{
      const report={state,changes,minimap:map}
      report.viewport=viewport({maxTokens:Math.min(1500,maxTokens-tokens(report)-12)})
      if(tokens(report)>maxTokens)throw Error('战报超出预算，请增大 maxTokens')
      return report
    })
  }
  // Opt-in fronts follow the player's own numbered groups. Count each
  // enemy once per group, including a group spread across a long column.
  function fronts(){
    const alarms=side.events.recent(side.time).filter(a=>a.kind!=='ping'&&a.kind!=='incursion'&&a.kind!=='formation'&&a.kind!=='unreachable')
    const hostile=views.contacts(false).filter(t=>t.role&&t.role!=='wolf'&&r.military(t))
    const result=[]
    for(const [group,ids] of groups){
      const members=side.active.filter(u=>ids.has(u.id))
      if(!members.length)continue
      const near=t=>members.some(u=>distance(t,u)<=25)
      const visibleEnemyArmy=hostile.filter(near).length
      const underAttack=alarms.some(near)
      const center=k=>Math.round(members.reduce((sum,t)=>sum+t[k],0)/members.length)
      result.push({group,name:side.groupNames[group],x:center('x'),z:center('z'),
        active:members.length,army:members.filter(r.military).length,visibleEnemyArmy,
        status:underAttack?'under_attack':visibleEnemyArmy?'contact':members.some(u=>u.moving)?'moving':'stationary'})
    }
    return result.sort((a,b)=>Number(b.status==='under_attack')-Number(a.status==='under_attack')||
      b.visibleEnemyArmy-a.visibleEnemyArmy||a.group-b.group)
  }
  // Preserve global totals even for viewport-only lists. Filter visibility
  // before selecting rows, and split a single budget fairly across categories.
  function tactical({inViewport=false,limit=8,maxTokens=900,detail='compact',fields}={}){
    feed.sample()
    const box=inViewport?frame():null
    const inside=t=>!box||views.inside(t,box)
    const near=(a,b)=>distance(a,box??side.capital)-distance(b,box??side.capital)||a.id-b.id
    const idle=t=>t.role==='worker'&&t.job==='idle'&&!t.shelter
    const busy=b=>!!(b.queue||b.upgrade||b.progress<1)
    const layers={
      enemies:views.contacts(false).filter(inside).sort(near),
      units:side.active.filter(inside).sort((a,b)=>Number(idle(b))-Number(idle(a))||near(a,b)),
      buildings:side.buildings.filter(inside).sort((a,b)=>Number(busy(b))-Number(busy(a))||near(a,b))
    }
    if(fields?.includes('marches')){
      const members=new Map()
      for(const u of side.active)if(u.column){
        if(!members.has(u.column))members.set(u.column,[])
        members.get(u.column).push(u)
      }
      layers.marches=[]
      for(const plan of side.marches.plans){
        const group=members.get(plan.id)
        if(!group?.some(inside))continue
        const lagging=group.filter(u=>u.warned)
        layers.marches.push({columnId:plan.id,phase:plan.phase,total:group.length,goal:plan.goal,
          lagging:lagging.length,laggingIds:lagging.slice(0,12).map(u=>u.id)})
      }
    }
    if(fields?.includes('intel'))layers.intel=feed.intel().filter(inside)
    if(fields?.includes('fronts'))layers.fronts=fronts().filter(inside)
    const state=strategy()
    const header={state:detail==='full'?state:economy(state),eventCursor:feed.latest(),
      ...(box&&{camera:box}),totals:Object.fromEntries(Object.entries(layers).map(([k,list])=>[k,list.length]))}
    const threats=side.events.threats(side.time)
    if(threats.length||fields?.includes('threats'))header.threats=threats
    const market=side.buildings.find(b=>b.kind==='market'&&b.progress===1)
    if(market&&(fields?.includes('market')||detail==='full'))header.market=side.market.prices(market.level)
    header.battle=side.events.battle(context.watching||!!match.winner)
    const rows=[]
    for(let i=0;i<limit;i++)for(const [key,list] of Object.entries(layers)){
      const t=list[i]
      if(!t||fields&&!fields.includes(key))continue
      if(key==='intel'||key==='fronts'||key==='marches'){
        rows.push({key,row:key==='intel'?{...t,...xy(t)}:t})
        continue
      }
      const row={id:t.id,type:kind(t),...xy(t),hp:r.health(t)}
      if(key==='enemies')row.seat=t.role==='wolf'?null:t.owner+1
      if(key==='units'){row.job=t.job;if(detail==='full')Object.assign(row,views.task(t))}
      if(key==='buildings'){
        row.queue=t.queue||0
        if(t.waiting?.length||detail==='full'&&side.workload(t))row.production=views.production(t)
        if(t.kind==='mill')row.autoReseed=side.autoReseed
        if(t.kind==='field'){
          row.stock=t.amount
          if(!t.amount&&t.progress===1)row.depleted=true
          if(t.reseeding)row.reseeding=true
        }
        if(t.progress<1)row.progress=+t.progress.toFixed(2)
        if(t.upgrade)row.project=t.upgrade.topic||t.upgrade.role||t.kind
      }
      rows.push({key,row})
    }
    return fitRows(rows,items=>{
      const report={...header}
      for(const key of Object.keys(layers))report[key]=[]
      for(const {key,row} of items)report[key].push(row)
      return pick(report,fields)
    },maxTokens)
  }
  function list(page,p,catalog=false){
    if(p.detail==='compact'||p.fields)page.items=page.items.map(row=>describeRow(row,p,catalog))
    const result=fitPage(page,p.offset??0,p.maxTokens??1500)
    if(p.detail==='compact'&&result.nextOffset===null)delete result.nextOffset
    return result
  }
  return {strategy,briefing,tactical,minimap,viewport,moveCamera,zoomCamera,follow,focus,groupInfo,
    sample(){if(camera.following!==null)frame();feed.sample()},
    submitted:feed.submitted,trackEvents:feed.track,
    chat:(seat,messageId)=>feed.emit('chat',{seat,messageId}),
    changes:feed.changes,pending:feed.pending,eventPosition:feed.position,ackEvents:feed.ack,
    entities:p=>list(views.entities(p,p.inViewport?frame():undefined),p),
    catalog:p=>list(views.catalog(p),p,true)}
}
