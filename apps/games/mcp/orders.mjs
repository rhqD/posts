// The action table is also the in-game reference exposed to MCP clients.
export const actions={
  move:'选人 + x,z，移动（运输船驶向岸边可自动卸载）',
  advance:'选人 + x,z，攻击移动',patrol:'选人 + x,z，往返巡逻',
  stop:'选人，停止并清空指令',hold:'选人，原地驻守',
  attack:'选人 + targetId，攻击可见敌人',escort:'选辅助单位 + targetId，跟随己方单位',
  enter:'选人 + targetId，进驻己方主城、哨站或城堡',release:'targetId，释放建筑驻军',
  board:'选乘员 + targetId，登上己方运输船、破阵车或攻城塔',unload:'选载具，附近下车或靠岸卸载',
  scale_wall:'选载兵攻城塔 + targetId，翻越可见敌方已完工木墙或石墙',
  defend:'选人 + x,z，前往指定区域防守，战后返回',
  guard:'选人 + targetId 或 targetGroup，保护己方或同队单位、建筑、编队',
  follow:'选人 + targetId 或 targetGroup，跟随同队单位或编队，不主动攻击',
  retreat:'陆军 kind=on，生命降至 25% 时撤回主城一次。off 关闭',
  stance:'选人 + kind 选 aggressive、defensive、stand、passive，设置交战姿态',
  cancel_next:'选人，移除下一条排队指令',
  formation:'kind 选 square、line、column、box、stagger、flank。可选人设置行军阵型',
  gather:'选人 + targetId，采集自然资源、农田或鱼群',deposit:'选人，自动交回货物',
  interact:'选人 + targetId，模拟右击己方建筑或已探索的资源点',
  repair:'选工人 + targetId，维修己方建筑',resume_build:'选工人 + targetId，加入施工',
  trade_route:'选商队或贸易船 + targetId，指定己方集市、主城或船坞',
  tribute:'seat 选同队或盟友席位，kind 选 food、wood、gold、stone，赠送 50',
  trade:'集市 targetId，每笔 100，kind 选 food、wood、stone，buy 指买入。查 get_tactical 的 market',
  build:'选工人 + kind + x,z，可给 rotation。建 gate 时点己方完工墙段',
  wall:'选工人 + kind 为 palisade 或 wall。x,z 补一格，加 x2,z2 连建，自动接合，跳过无效段',
  relocate:'迁营。targetId 选己方可迁营地，x,z 选新址，按势力规则扣费并拆除旧营',
  auto_reseed:'targetId 指定磨坊，kind 选 on 或 off，每次补种消耗 45 木材',
  cancel:'targetId，撤销未完工建筑或墙段',toggle_gate:'targetId，切换城门锁死或允许友方',
  recruit:'targetId 指定生产建筑，kind 指定兵种或船只，count 为 1–5，按资源、人口和队列余量训练',undo_training:'targetId，ticket 可选，默认撤回最后一项训练',
  rally:'targetId 选生产建筑，给 x,z 或 unitIds 中一个己方单位',
  advance_age:'targetId 指定主城，推进时代',upgrade:'targetId，研究同类建筑升级或推进时代',
  research:'targetId 指定研究建筑，kind 指定科技 ID',study:'targetId 指定训练建筑，kind 指定进阶兵种',
  cancel_upgrade:'targetId，ticket 可选，默认取消第一项研究'
}

const buildingActions=new Set(['relocate','release','trade','cancel','toggle_gate','auto_reseed','recruit','undo_training','rally','advance_age','upgrade','research','study','cancel_upgrade'])
const queueable=new Set(['move','advance','patrol','defend','gather','interact','repair','resume_build','trade_route','enter','build','wall'])
const requireThat=(ok,message)=>{if(!ok)throw Error(message)}
const check=reason=>{if(reason)throw Error(reason)}

export function commandPort({rules:r,match,side,point,visible,owned,groupIds}){
  // Use the desktop/XR sender so ownership, rounding and wire fields stay identical.
  let pending
  const port=new r.RemoteOrders(match,c=>{pending=c;return true})
  function preview({kind,x,z,x2,z2,rotation=0,fromId}){
    requireThat(Object.hasOwn(r.catalogue,kind),'请指定建筑种类')
    const p=r.isWall(kind)?r.wallSnap(point(x,z)):r.snap(point(x,z))
    const from=fromId===undefined?undefined:owned(fromId)
    if(from)requireThat(side.camp(from)&&from.kind===kind,'请选择同类且可迁移的营地')
    const cost=from?side.campCost:r.catalogue[kind].cost
    if(x2!==undefined||z2!==undefined){
      requireThat(r.isWall(kind),'只有木墙和石墙能拖线')
      const q=r.wallSnap(point(x2,z2))
      const line=side.wallPlan(kind,p,q,0,visible)
      const deferred=new Set(line.sites.filter(s=>s.deferred).map(s=>s.x+','+s.z))
      return {kind,start:p,end:q,deferred:!!deferred.size||undefined,rotation:line.rot,fitted:line.fitted,valid:!!line.sites.length,reason:line.reason||undefined,
        count:line.sites.length,skipped:line.points.length-line.sites.length,
        width:r.catalogue[kind].w,depth:r.catalogue[kind].d,cost:line.cost,
        segments:line.points.map((t,i)=>({x:t.x,z:t.z,wallMask:t.wallMask,deferred:deferred.has(t.x+','+t.z)||undefined,valid:line.valid[i],reason:line.errors[i]||undefined}))}
    }
    requireThat(visible(p)||!from&&side.explored(p),'请指定己方视野内的地块')
    const plan=side.placement(kind,p.x,p.z,rotation,from)
    requireThat(visible(plan)||!from&&side.explored(plan),'请指定己方视野内的地块')
    return {kind,deferred:plan.deferred||undefined,valid:!plan.reason,reason:plan.reason||undefined,cost,x:plan.x,z:plan.z,
      width:plan.w,depth:plan.d,rotation:plan.rotation,wallMask:plan.wallMask,wallId:plan.wall?.id}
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
    const sites=side.suggestions(kind,center,rotation,from,radius,limit)
      .map(p=>({x:p.x,z:p.z,rotation:p.rotation,wallId:p.wall?.id}))
    return {sites,blocker:sites.length?null:'搜索范围内没有可见的合法位置'}
  }

  function buildingOrder({action,targetId,kind,x,z,buy,rotation=0,unitIds,count=1,ticket}){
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
        requireThat(side.units.length+side.reserved<side.capacity&&side.workload(b)<r.productionLimit,'人口或训练队列已满')
        check(side.short(side.fee(kind)))
        return port.recruit(b,kind,count)
      case 'undo_training':
        requireThat(b.queue,'训练队列为空')
        if(ticket!==undefined)requireThat(side.production(b).some(p=>p.role&&p.ticket===ticket),'训练已结束或不存在')
        return port.undoTraining(b,ticket??b.tickets?.at(-1)??b.queue)
      case 'rally':
        requireThat(r.roster(b.kind),'请选择生产建筑')
        if(unitIds){
          const leader=side.active.find(u=>u.id===unitIds[0])
          requireThat(unitIds.length===1&&leader&&r.vessel(leader.role)===(b.kind==='dock'),'请指定己方在场单位')
          return port.setRally(b,leader,leader)
        }
        return port.setRally(b,point(x,z))
      case 'release':
        requireThat(r.slots(b)&&side.garrison(b).length,'建筑内没有驻军')
        return port.release(b)
      case 'auto_reseed':
        requireThat(b.kind==='mill'&&['on','off'].includes(kind),'请选择磨坊并指定 on 或 off')
        return port.setAutoReseed(b,kind==='on')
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
      case 'cancel_upgrade':{
        const entry=side.production(b).find(p=>p.project&&(ticket===undefined||p.ticket===ticket))
        requireThat(entry,'该建筑当前没有研究项目')
        return port.cancelUpgrade(b,entry.ticket)
      }
      case 'trade':{
        const i=r.products.indexOf(kind)
        requireThat(b.kind==='market'&&[0,1,3].includes(i)&&typeof buy==='boolean','请选择集市、买卖方向和食物、木材或石材')
        const prices=side.market.prices(b.level)
        requireThat(b.progress===1,'集市尚未完工')
        requireThat(side.stock[buy?2:i]>=(buy?prices[kind].buy:prices.lot),'本次交易支付资源不足')
        return port.trade(b,i,buy)
      }
    }
  }

  function dispatch(o){
    const {action,kind,targetId,group,unitIds,x,z,append=false}=o
    requireThat(Object.hasOwn(actions,action),'未知操作')
    requireThat(o.ticket===undefined||['undo_training','cancel_upgrade'].includes(action)&&Number.isSafeInteger(o.ticket)&&o.ticket>=0,'无效队列编号')
    requireThat(o.count===undefined||action==='recruit'&&Number.isInteger(o.count)&&o.count>=1&&o.count<=5,'训练数量需为 1 至 5')
    requireThat(!append||queueable.has(action),'该操作不支持追加指令')
    if(action==='tribute'){
      const seat=o.seat-1
      requireThat(match.players[seat]&&seat!==side.owner&&!match.lost.has(seat)&&match.friendly(side.owner,seat),'请选择在场同队或盟友')
      requireThat(side.stock[r.products.indexOf(kind)]>=50,'请选择库存至少 50 的资源')
      return port.tribute(seat,kind)
    }
    if(action==='formation'){
      requireThat(Object.hasOwn(r.formations,kind),'无效阵型')
      if(group===undefined&&unitIds===undefined)return port.setFormation(kind)
    }
    if(buildingActions.has(action))return buildingOrder(o)
    requireThat(group===undefined||unitIds===undefined,'请在编队和单位列表中任选一种')
    const ids=new Set(group===undefined?unitIds:groupIds(group))
    const units=side.active.filter(u=>ids.has(u.id))
    requireThat(units.length===ids.size,'只能指挥己方在场单位')
    requireThat(units.length,'请选择己方单位或编队')
    const workers=units.filter(u=>r.builder(u.role))
    switch(action){
      case 'formation':return port.setFormation(kind,units)
      case 'retreat':
        requireThat(['on','off'].includes(kind)&&units.some(r.canRetreat),'请选择陆地作战单位和 on 或 off')
        return port.setRetreat(units,kind==='on')
      case 'stance':
        requireThat(Object.hasOwn(r.stances,kind)&&units.some(r.military),'请选择军事单位和有效姿态')
        return port.setStance(units,kind)
      case 'cancel_next':
        requireThat(units.some(u=>u.orders?.length),'没有排队指令')
        return port.cancelNext(units)
      case 'guard':case 'follow':{
        requireThat((targetId===undefined)!==(o.targetGroup===undefined),'请指定 targetId 或 targetGroup')
        const targets=o.targetGroup===undefined?[targetId]:groupIds(o.targetGroup)
        requireThat(side.linkPlan(units,action,targets).size,'请选择不同的己方或同队目标，陆海单位不能互相跟随')
        return port.link(units,action,targets)
      }
      case 'stop':case 'hold':case 'deposit':case 'unload':
        if(action==='deposit')requireThat(units.some(u=>u.load),'没有携带物资的单位')
        if(action==='unload')requireThat(units.some(u=>r.seatsIn(u.role)&&side.garrison(u).length),'请选择载有乘员的车辆或运输船')
        return port.groupAction(action,units)
      case 'move':case 'advance':case 'patrol':case 'defend':
        if(action==='defend')requireThat(units.some(r.military),'请选择军事单位和有效姿态')
        return port.orders(units,point(x,z),undefined,action,append)
      case 'build':case 'wall':{
        requireThat(workers.length,'请选择能够建造的单位')
        const plan=preview(o)
        requireThat(plan.valid,plan.reason||'此处不可建造')
        if(action==='wall'&&plan.end)return port.buildWall(kind,plan.start,plan.end,0,workers,append)
        if(action==='wall')requireThat(r.isWall(kind),'只有木墙和石墙能拖线')
        requireThat(!plan.end,'拖线请用 wall')
        return port.build(kind,plan.x,plan.z,plan.rotation,workers,append)
      }
      case 'board':case 'escort':{
        const friend=side.active.find(u=>u.id===targetId)
        requireThat(friend,'请指定己方在场单位')
        if(action==='board'){
          const seats=r.seatsIn(friend.role)
          requireThat(!friend.moving&&!friend.boarding&&side.garrison(friend).length+side.units.filter(u=>u.boarding===friend.id).length<seats,'请选择已停稳且有空位的载具')
          requireThat(units.some(u=>u.boarding!==friend.id&&r.canRide(u.role,friend.role)&&
            !(r.vehicle(u.role)&&(side.garrison(u).length||side.units.some(p=>p.boarding===u.id)))),'请指定符合载具要求的乘员')
          return port.board(units,friend)
        }
        const support=u=>r.roles[u.role].family==='support'
        requireThat(units.some(support)&&!support(friend),'请用辅助单位跟随非辅助单位')
        return port.escort(units,friend)
      }
      case 'scale_wall':case 'attack':{
        if(action==='scale_wall')requireThat(units.every(u=>u.role==='siegetower'),'请指定攻城塔')
        const enemy=side.site(targetId)??match.otherUnits.find(u=>u.id===targetId&&!u.shelter)
        requireThat(enemy&&(enemy.role==='wolf'||enemy.team!==undefined)&&visible(enemy)&&!(enemy.building&&r.planned(enemy)),'请指定可见的敌对目标')
        check(match.attackBlocker(units,enemy))
        return port.attack(units,enemy)
      }
    }
    // Right clicks on buildings may repair, resume, trade, deposit or farm.
    const t=side.orderTarget(targetId)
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
      if(t.kind==='field'&&t.progress===1&&!t.amount)check(side.short(r.catalogue.field.cost))
      else requireThat(r.isSource(t),'请选择尚未耗尽的资源')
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
