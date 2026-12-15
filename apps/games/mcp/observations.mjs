const round=v=>+v.toFixed(3)
const pos=t=>({id:t.id,x:round(t.x),z:round(t.z)})
const xy=p=>p?{x:round(p.x),z:round(p.z)}:undefined
const page=(list,offset,limit)=>({total:list.length,items:list.slice(offset,offset+limit),
  nextOffset:offset+limit<list.length?offset+limit:null})

export function observations({rules:r,match,side,point,visible,owned,groups,groupIds,messages}){
  const goods=values=>Object.fromEntries(r.products.map((key,i)=>[key,values[i]]))
  const hp=t=>({hp:r.health(t),maxHp:r.maximum(t)})
  const occupants=t=>side.garrison(t).map(u=>u.id)
  const stats=(s,u)=>({attack:r.power(s,u.role,u.rank),range:r.reach(s,u.role),
    meleeArmor:r.armor(s,u.role,false),rangedArmor:r.armor(s,u.role,true)+(s===side&&u.id?r.shieldLine(side,u):0),
    ...(u.id&&side.traits.highGround?{height:r.altitude(u)/100}:{})})
  function task(u){
    return {id:u.id,job:u.job,deployment:u.deployment===undefined?undefined:round(u.deployment/60),hold:u.hold,targetId:u.command||u.boarding||u.escort||u.target||undefined,
      destination:xy(u.destination),march:u.march?.mode,queued:u.orders?.length||0,shelter:u.shelter}
  }
  function unit(u){
    return {...pos(u),...hp(u),...task(u),shieldLine:r.shieldLine(side,u)||undefined,role:u.role,rank:u.rank??0,
      load:u.load||0,carrying:u.load?r.products[u.good]:undefined,
      tradeFrom:u.originMarket,tradeTo:u.tradeHub,boarding:u.boarding,
      passengers:u.role==='transport'?occupants(u):undefined}
  }
  function building(b){
    const project=b.upgrade
    return {...pos(b),...hp(b),kind:b.kind,level:b.level,progress:round(b.progress),rotation:b.rotation,
      planned:r.planned(b)||undefined,locked:b.kind==='gate'?!!b.locked:undefined,
      relocating:b.migrated,relocation:side.camp(b)?{wood:side.campCost[1],blocker:side.campBlocker(b)||null}:undefined,
      serial:b.serial,seconds:b.queue?side.duration(b):undefined,rally:xy(b.rally),queue:b.queue,training:b.queue?round(b.training):undefined,line:b.line?.slice(),
      slots:r.slots(b)||undefined,garrison:r.slots(b)?occupants(b):undefined,
      stock:b.kind==='field'?b.amount:undefined,readyAt:b.ready||undefined,
      marketYield:b.kind==='market'?r.exchangeRate(b.level):undefined,
      project:project?{kind:project.topic||project.role||b.kind,elapsed:round(project.elapsed),time:project.time}:undefined}
  }
  const resource=t=>({...pos(t),kind:t.kind,amount:t.amount,visible:visible(t)})
  // Never return raw game objects. Other seats expose only public battlefield data.
  function contacts(allied){
    return match.players.filter(s=>s!==side&&match.friendly(side.owner,s.owner)===allied)
      .flatMap(s=>[...s.active,...s.buildings.filter(b=>!r.planned(b))].filter(visible))
  }
  function other(t){
    const s=match.players[t.owner]
    return {...pos(t),...hp(t),seat:s.owner+1,type:t.role??t.kind,
      ...(t.role?stats(s,t):{progress:round(t.progress)})}
  }
  const knownResource=t=>!t.building&&r.isSource(t)&&match.known(t)
  const inside=(t,box)=>Math.max(Math.abs(t.x-box.x),Math.abs(t.z-box.z))<=box.width/2
  function entities({category,kind,ids,job,centerX,centerZ,radius,offset=0,limit=40},box){
    const center=centerX===undefined&&centerZ===undefined?box??side.capital:point(centerX,centerZ)
    const distance=t=>Math.hypot(t.x-center.x,t.z-center.z)
    if(job&&category!=='units')throw Error('job 只能筛选己方在场单位')
    let list,describe
    if(category==='enemies'||category==='allies'){
      list=contacts(category==='allies')
      describe=other
    }else if(category==='units'){
      list=job?side.active.filter(u=>u.job===job):side.units
      describe=u=>({...unit(u),...stats(side,u),orders:u.orders?.map(o=>({...o}))})
    }else if(category==='buildings'){
      list=side.buildings
      describe=building
    }else{
      list=(box?side.nearby(box,box.width/2):side.sites).filter(knownResource)
      describe=resource
    }
    list=list.filter(t=>(!ids||ids.includes(t.id))&&(!box||inside(t,box))&&(!kind||kind===(t.role??t.kind))&&(radius===undefined||distance(t)<=radius))
    list.sort((a,b)=>distance(a)-distance(b)||a.id-b.id)
    const result=page(list,offset,limit)
    result.items=result.items.map(describe)
    return result
  }

  function view({summary=false}={}){
    const active=side.active
    const data={seconds:match.frame/20,boundary:r.boundary,civilization:side.civilization,age:side.age,ageName:r.ages[side.age],
      capital:pos(side.capital),...goods(side.stock),delivered:goods(side.delivered),
      population:side.units.length,reserved:side.reserved,capacity:side.capacity,
      formation:side.formation,groups:Object.fromEntries([...groups.keys()].map(g=>[g,groupIds(g)])),
      idleWorkers:active.filter(u=>u.role==='worker'&&u.job==='idle').map(u=>u.id),
      army:active.filter(u=>!r.civilian(u.role)).map(u=>u.id),
      learned:[...side.learned],upgrades:{...side.research},promotions:{...side.promotions},
      events:messages.slice(-12)}
    if(summary)return data
    const enemies=contacts(false)
    const distance=t=>Math.hypot(t.x-side.capital.x,t.z-side.capital.z)
    const resources=side.sites.filter(t=>!t.building&&r.isSource(t)&&visible(t)).sort((a,b)=>distance(a)-distance(b))
    return {...data,units:active.map(unit),buildings:side.buildings.map(building),
      nearbyResources:resources.slice(0,48).map(resource),visibleEnemies:enemies.slice(0,60).map(other),visibleAllies:contacts(true).slice(0,60).map(other),
      visibleEnemyCount:enemies.length,visibleResourceCount:resources.length}
  }

  // Sample static terrain in explored fog, never transient obstacles or units there.
  function map({x,z,size=21,step=1,elevation=false}){
    const center=x===undefined&&z===undefined?side.capital:point(x,z)
    const originX=center.x-(size-1)*step/2,originZ=center.z-(size-1)*step/2
    const grid=side.paths.grid(side.team)
    function sample(x,z){
      if(Math.max(Math.abs(x),Math.abs(z))>r.boundary)return ' '
      const p={x,z}
      if(!match.known(p))return '?'
      const t=r.index(x,z)
      const terrain=r.water(x,z)?'W':side.paths.base[t]?'X':'L'
      if(!visible(p))return terrain.toLowerCase()
      return terrain==='L'&&grid[t]?'#':terrain
    }
    const rows=Array.from({length:size},(_,j)=>Array.from({length:size},(_,i)=>sample(originX+i*step,originZ+j*step)).join(''))
    const heights=elevation?rows.map((row,j)=>Array.from(row,(t,i)=>t===' '||t==='?'?null:
      r.altitude({x:originX+i*step,z:originZ+j*step})/100)):undefined
    return {originX,originZ,step,rows,...(heights?{heights}:{}),boundary:r.boundary,
      legend:'列向右 +x，行向下 +z。? 未探索，空格界外。L 陆地，W 水面，X 不可走地形，# 当前阻挡。小写表示探索过但当前不可见。'}
  }

  function catalog({category,targetId,kind,kinds,ids,offset=0,limit=30}){
    const b=targetId===undefined?undefined:owned(targetId)
    const at=type=>b?b.kind===type:true
    const rows=[]
    if(category==='buildings'){
      for(const [key,s] of Object.entries(r.catalogue)){
        if(!at(key))continue
        const reason=side.buildingBlocker(key)||side.short(s.cost)
        rows.push({kind:key,title:s.title,description:s.desc,cost:goods(s.cost),width:s.w,depth:s.d,time:s.time,
          age:key==='hall'?3:r.requiredAge(key),requires:r.prerequisites[key],blocker:reason||null})
      }
    }else if(category==='units'){
      for(const [key,t] of Object.entries(r.roles)){
        if(!at(t.kind)||!side.permits(key))continue
        const trainer=b??side.buildings.find(s=>s.kind===t.kind&&s.progress===1&&s.queue<5)
        const rank=side.rank(key),next=r.nextTier(key,rank)
        const blocker=side.age<t.age?'需进入'+r.ages[t.age]:!trainer||trainer.progress<1?'需要对应的空闲生产建筑':
          trainer.queue>=5?'队列已满':side.units.length+side.reserved>=side.capacity?'人口已满':side.short(side.fee(key))
        rows.push({kind:key,title:r.roleTitle(key,rank),rank,age:t.age,building:t.kind,targetId:trainer?.id,
          description:t.description,civilization:t.civilization,speed:side.speedOf(key),cost:goods(side.fee(key)),time:side.nextDuration(trainer,key),
          ...stats(side,{role:key,rank}),blocker:blocker||null,
          study:next?{...next,cost:goods(next.cost),blocker:trainer?side.studyBlocker(trainer,key)||null:'需要对应建筑'}:undefined})
      }
    }else if(category==='technology'){
      for(const t of r.topics){
        if(!at(t.kind))continue
        const lab=b??side.labFor(t)
        rows.push({kind:t.id,title:t.title,effect:t.effect,building:t.kind,age:t.age,requires:t.requires,
          targetId:lab?.id,cost:goods(t.cost),time:t.time,blocker:side.topicBlocker(t,lab)||null})
      }
    }else{
      const seen=new Set()
      for(const site of b?[b]:side.buildings){
        const key=site.kind,plan=r.upgradePlan(site)
        if(!plan||seen.has(key))continue
        seen.add(key)
        const lab=b??side.researchAt(key)??side.buildings.find(s=>s.kind===key&&s.progress===1&&!s.upgrade)??site
        rows.push({kind:key,title:r.discovery(key,site.level+1),targetId:lab.id,time:plan.time,cost:goods(plan.cost),
          requires:key==='hall'?r.ageNeeds[side.age]:undefined,blocker:side.upgradeBlocker(lab)||null})
      }
    }
    return page(rows.filter(t=>(!kind||t.kind===kind)&&(!kinds||kinds.includes(t.kind))&&
      (!ids||ids.includes(t.kind))),offset,limit)
  }
  return {view,entities,map,catalog,goods,task,building,contacts,inside,knownResource}
}
