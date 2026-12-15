// The action table is also the in-game reference exposed to MCP clients.
export const actions={
  move:'选人 + x,z，移动（运输船驶向岸边可自动卸载）',
  advance:'选人 + x,z，攻击移动',patrol:'选人 + x,z，往返巡逻',
  stop:'选人，停止并清空指令',hold:'选人，原地驻守',
  attack:'选人 + targetId，攻击可见敌人',escort:'选辅助单位 + targetId，跟随己方单位',
  enter:'选人 + targetId，进驻己方主城、哨站或城堡',release:'targetId，释放建筑驻军',
  board:'选陆地单位 + targetId，登上己方运输船',unload:'选运输船，靠岸卸载',
  formation:'kind 选 square、line、column，设置后续移动的阵型',
  gather:'选人 + targetId，采集自然资源、农田或鱼群',deposit:'选人，自动交回货物',
  interact:'选人 + targetId，模拟右击己方建筑或已探索的资源点',
  repair:'选工人 + targetId，维修己方建筑',resume_build:'选工人 + targetId，加入施工',
  trade_route:'选商队或贸易船 + targetId，指定己方集市、主城或船坞',
  trade:'targetId 指定集市，kind 选 food、wood、stone，buy=true 买入，false 卖出',
  build:'选工人 + kind + x,z，可给 rotation。建 gate 时点己方完工墙段',
  wall:'选工人 + kind 选 palisade 或 wall，从 x,z 拖到 x2,z2，跳过不合法地块',
  relocate:'迁营。targetId 选己方可迁营地，x,z 选新址，按势力规则扣费并拆除旧营',
  cancel:'targetId，撤销未完工建筑或墙段',toggle_gate:'targetId，切换城门锁死或允许友方',
  recruit:'targetId 指定生产建筑，kind 指定兵种或船只',undo_training:'targetId，撤回最后一项训练',
  rally:'targetId 指定生产建筑，x,z 设置集结点',
  advance_age:'targetId 指定主城，推进时代',upgrade:'targetId，研究同类建筑升级或推进时代',
  research:'targetId 指定研究建筑，kind 指定科技 ID',study:'targetId 指定训练建筑，kind 指定进阶兵种',
  cancel_upgrade:'targetId，取消该建筑正在进行的时代、升级、进阶或科技研究'
}

const buildingActions=new Set(['relocate','release','trade','cancel','toggle_gate','recruit','undo_training','rally','advance_age','upgrade','research','study','cancel_upgrade'])
const queueable=new Set(['move','advance','patrol','gather','interact','repair','resume_build','trade_route','enter','build','wall'])
const requireThat=(ok,message)=>{if(!ok)throw Error(message)}
const check=reason=>{if(reason)throw Error(reason)}

export function commandPort({rules:r,match,side,point,visible,owned,groupIds}){
  // Use the desktop/XR sender so ownership, rounding and wire fields stay identical.
  let pending
  const port=new r.RemoteOrders(match,c=>{pending=c;return true})
  function preview({kind,x,z,x2,z2,rotation=0,fromId}){
    requireThat(Object.hasOwn(r.catalogue,kind),'请指定建筑种类')
    const p=r.snap(point(x,z))
    const from=fromId===undefined?undefined:owned(fromId)
    if(from)requireThat(side.camp(from)&&from.kind===kind,'请选择同类且可迁移的营地')
    const cost=from?side.campCost:r.catalogue[kind].cost
    if(x2!==undefined||z2!==undefined){
      requireThat(r.isWall(kind),'只有木墙和石墙能拖线')
      const q=r.snap(point(x2,z2))
      const line=side.wallPlan(kind,p,q,rotation,visible)
      return {kind,start:p,end:q,rotation,valid:!!line.sites.length,reason:line.reason||undefined,
        count:line.sites.length,skipped:line.points.length-line.sites.length,
        cost:line.cost,segments:line.points.map((t,i)=>({x:t.x,z:t.z,valid:line.valid[i]}))}
    }
    requireThat(visible(p),'请指定己方视野内的地块')
    const plan=side.placement(kind,p.x,p.z,rotation,from)
    requireThat(visible(plan),'请指定己方视野内的地块')
    return {kind,valid:!plan.reason,reason:plan.reason||undefined,cost,x:plan.x,z:plan.z,
      width:plan.w,depth:plan.d,rotation:plan.rotation,wallId:plan.wall?.id}
  }

  // Check only visible grid centres. Advise using the same placement rules as
  // a mouse hover. These independent suggestions never reserve a foundation.
  function findSites({kind,x,z,rotation=0,radius=10,limit=5,fromId}){
    requireThat(Object.hasOwn(r.catalogue,kind),'请指定建筑种类')
    const center=r.snap(x===undefined&&z===undefined?side.capital:point(x,z))
    const from=fromId===undefined?undefined:owned(fromId)
    if(from)requireThat(side.camp(from)&&from.kind===kind,'请选择同类且可迁移的营地')
    const blocker=from?side.campBlocker(from):side.buildingBlocker(kind)||side.short(r.catalogue[kind].cost)
    if(blocker)return {sites:[],blocker}
    const candidates=[]
    for(let dx=-radius;dx<=radius;dx+=.5)for(let dz=-radius;dz<=radius;dz+=.5){
      const d=dx*dx+dz*dz
      if(d>radius*radius)continue
      const p={x:center.x+dx,z:center.z+dz,d}
      if(Math.max(Math.abs(p.x),Math.abs(p.z))<=r.boundary&&visible(p))candidates.push(p)
    }
    candidates.sort((a,b)=>a.d-b.d)
    const sites=[]
    for(const candidate of candidates){
      const plan=side.placement(kind,candidate.x,candidate.z,rotation,from)
      if(plan.reason||!visible(plan))continue
      if(sites.some(t=>Math.hypot(t.x-plan.x,t.z-plan.z)<1.5))continue
      sites.push({x:plan.x,z:plan.z,rotation:plan.rotation,wallId:plan.wall?.id})
      if(sites.length>=limit)break
    }
    return {sites,blocker:sites.length?null:'搜索范围内没有可见的合法位置'}
  }

  function buildingOrder({action,targetId,kind,x,z,buy,rotation=0}){
    const b=owned(targetId)
    if(action==='cancel'){
      requireThat(b.progress<1,'只能撤销未完工建筑')
      return port.cancel(b)
    }
    requireThat(b.progress===1,'需要已完工建筑')
    switch(action){
      case 'relocate':{
        const plan=preview({kind:b.kind,x,z,rotation,fromId:b.id})
        check(plan.reason)
        return port.relocate(b,plan.x,plan.z,rotation)
      }
      case 'recruit':
        requireThat(Object.hasOwn(r.roles,kind)&&side.permits(kind)&&r.roles[kind].kind===b.kind,'请指定自己的生产建筑和对应兵种')
        requireThat(r.roles[kind].age<=side.age,'时代尚未解锁该兵种')
        requireThat(side.units.length+side.reserved<side.capacity&&b.queue<5,'人口或训练队列已满')
        check(side.short(side.fee(kind)))
        return port.recruit(b,kind)
      case 'undo_training':
        requireThat(b.queue,'训练队列为空')
        return port.undoTraining(b)
      case 'rally':
        requireThat(r.roster(b.kind),'请选择生产建筑')
        return port.setRally(b,point(x,z))
      case 'release':
        requireThat(r.slots(b)&&side.garrison(b).length,'建筑内没有驻军')
        return port.release(b)
      case 'toggle_gate':
        requireThat(b.kind==='gate','请选择城门')
        return port.toggleGate(b)
      case 'advance_age':case 'upgrade':
        requireThat(action!=='advance_age'||b.kind==='hall','请指定城镇中心')
        check(side.upgradeBlocker(b))
        return port.startUpgrade(b)
      case 'research':{
        const topic=r.byId.get(kind)
        requireThat(topic,'未知科技，请用 get_catalog 查询')
        check(side.topicBlocker(topic,b))
        return port.startTopic(b,kind)
      }
      case 'study':
        requireThat(Object.hasOwn(r.roles,kind),'请指定兵种')
        check(side.studyBlocker(b,kind))
        return port.study(b,kind)
      case 'cancel_upgrade':
        requireThat(b.upgrade,'该建筑当前没有研究项目')
        return port.cancelUpgrade(b)
      case 'trade':{
        const i=r.products.indexOf(kind)
        requireThat(b.kind==='market'&&[0,1,3].includes(i)&&typeof buy==='boolean','请选择集市、买卖方向和食物、木材或石材')
        requireThat(side.stock[buy?2:i]>=50,'交易需要 50 份支付资源')
        return port.trade(b,i,buy)
      }
    }
  }

  function dispatch(o){
    const {action,kind,targetId,group,unitIds,x,z,append=false}=o
    requireThat(Object.hasOwn(actions,action),'未知操作')
    requireThat(!append||queueable.has(action),'该操作不支持追加指令')
    if(action==='formation'){
      requireThat(['square','line','column'].includes(kind),'请选择 square、line 或 column')
      return port.setFormation(kind)
    }
    if(buildingActions.has(action))return buildingOrder(o)
    requireThat(group===undefined||unitIds===undefined,'请在编队和单位列表中任选一种')
    const ids=new Set(group===undefined?unitIds:groupIds(group))
    const units=side.active.filter(u=>ids.has(u.id))
    requireThat(units.length===ids.size,'只能指挥己方在场单位')
    requireThat(units.length,'请选择己方单位或编队')
    const workers=units.filter(u=>r.builder(u.role))
    switch(action){
      case 'stop':case 'hold':case 'deposit':case 'unload':
        if(action==='deposit')requireThat(units.some(u=>u.load),'没有携带物资的单位')
        if(action==='unload')requireThat(units.some(u=>u.role==='transport'&&side.garrison(u).length),'请选择载有乘客的运输船')
        return port.groupAction(action,units)
      case 'move':case 'advance':case 'patrol':
        return port.orders(units,point(x,z),undefined,action,append)
      case 'build':case 'wall':{
        requireThat(workers.length,'请选择能够建造的单位')
        const plan=preview(o)
        requireThat(plan.valid,plan.reason||'此处不可建造')
        if(action==='wall'){
          requireThat(plan.end,'请指定墙线终点 x2,z2')
          return port.buildWall(kind,plan.start,plan.end,plan.rotation,workers,append)
        }
        requireThat(!plan.end,'拖线请用 wall')
        return port.build(kind,plan.x,plan.z,plan.rotation,workers,append)
      }
      case 'board':case 'escort':{
        const friend=side.active.find(u=>u.id===targetId)
        requireThat(friend,'请指定己方在场单位')
        if(action==='board'){
          requireThat(friend.role==='transport'&&!friend.moving&&side.garrison(friend).length<10,'请选择已停靠且有空位的运输船')
          requireThat(units.some(u=>!r.vessel(u.role)),'请指定陆地乘客')
          return port.board(units,friend)
        }
        const support=u=>r.roles[u.role].family==='support'
        requireThat(units.some(support)&&!support(friend),'请用辅助单位跟随非辅助单位')
        return port.escort(units,friend)
      }
      case 'attack':{
        const enemy=side.site(targetId)??match.otherUnits.find(u=>u.id===targetId&&!u.shelter)
        requireThat(enemy&&enemy.team!==undefined&&visible(enemy)&&!(enemy.building&&r.planned(enemy)),'请指定可见的敌对目标')
        check(match.attackBlocker(units,enemy))
        return port.attack(units,enemy)
      }
    }
    // Right clicks on buildings may repair, resume, trade, deposit or farm.
    const t=side.site(targetId)
    requireThat(t&&(t.building?side.owns(t):match.known(t)),'请指定己方建筑或已探索的资源点')
    if(action==='enter'){
      requireThat(r.slots(t)>side.garrison(t).length,'请选择有空位的己方主城、哨站或城堡')
      requireThat(units.some(u=>!r.vessel(u.role)&&!r.wheeled(u.role)),'请选择可驻军的单位')
    }
    if(action==='repair')requireThat(workers.length&&t.building&&t.progress===1&&t.damage,'请用工人维修受损建筑')
    if(action==='resume_build')requireThat(workers.length&&t.building&&t.progress<1,'请用工人继续施工')
    if(action==='trade_route')requireThat(t.progress===1&&units.some(u=>u.role==='merchant'&&['hall','market'].includes(t.kind)||
      u.role==='trader'&&t.kind==='dock'),'请给商队指定集市或主城，或给贸易船指定船坞')
    if(action==='gather'){
      requireThat(r.isSource(t),'请选择尚未耗尽的资源')
      requireThat(units.some(u=>r.canGather(u,t)),'没有能采集该资源的单位')
    }
    return port.orders(units,t,t,action==='enter'?'enter':'move',append)
  }

  return {preview,findSites,order(o){
    if(match.winner||match.lost.has(match.me))throw Error('已出局或对战已结束')
    pending=undefined
    dispatch(o)
    if(!pending)throw Error('未生成有效指令')
    // Compare the same JSON representation the relay echoes (drops undefined keys).
    return JSON.parse(JSON.stringify(pending))
  }}
}
