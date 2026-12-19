// Project only public observations. No path evaluation or lookups on the simulation.
export function pick(data,keys){
  if(!keys)return data
  return Object.fromEntries(keys.filter(k=>Object.hasOwn(data,k)&&data[k]!==undefined).map(k=>[k,data[k]]))
}

const goods=['food','wood','gold','stone']
const core=['seconds','phase','me','watchedSeat','team','civilization','winningTeam','draw','eliminated','age','capital',...goods,
  'population','capacity','reserved','workers','idleWorkers','army','visibleEnemies','nearestEnemy','groups']
export function economy(state,fields=core){
  return pick(state,fields)
}

export function describeRow(row,{detail,fields},catalog=false){
  if(detail==='full'&&!fields)return row
  if(catalog)return pick(row,fields??['kind','title','building','targetId','cost','age','blocker'])
  const data={...row,type:row.type??row.role??row.kind}
  return pick(data,fields??['id','type','x','z','hp','amount','visible'])
}

export function receipt({receivedTurn,effect}){
  const {stockDelta,created,messages,building,removed,formation,units,unitCount}=effect
  const deliveries=units?.filter(u=>u.dropoffId).map(u=>pick(u,['id','carrying','load','dropoffId','resumeTargetId']))
  return {receivedTurn,...pick(effect,['orderId','status','tracked']),
    ...(deliveries?.length&&{deliveries}),
    ...(stockDelta&&{delta:Object.fromEntries(Object.entries(stockDelta).filter(([,v])=>v))}),
    ...(created&&{created:created.slice(0,8),...(created.length>8&&{createdCount:created.length})}),
    ...(building&&pick(building,['queue','locked','rally'])),
    ...(building?.production?.length&&{production:building.production}),
    ...(building?.project&&{project:building.project.kind}),
    ...(units&&{units:unitCount??units.length}),
    ...(messages?.length&&{messages}),removed,formation}
}

export function failure(e){
  if(e.code==='RULESET_MISMATCH')return {code:e.code,message:e.message,requiredVersion:e.requiredVersion}
  if(e.code==='UPDATE_FAILED'||e.code==='UPDATE_BUSY')return {code:e.code,message:e.message}
  if(e.code==='SERVER_BUSY')return {code:e.code,message:e.message,retryAfterSeconds:e.retryAfterSeconds}
  const issue=e.issues?.[0]
  if(issue)return {code:'BAD_INPUT',message:(issue.path.join('.')||'参数')+' 无效'+
    (issue.minimum!==undefined?'，最小 '+issue.minimum:issue.maximum!==undefined?'，最大 '+issue.maximum:'')}
  const message=String(e.message||'操作失败').replace(/\s+/g,' ').slice(0,96)
  const code=/游标|cursor/i.test(message)?'CURSOR':/取消$|cancelled$/i.test(message)?'CANCELLED':
    /正在自动重连|未收到确认|连接中断|无法连接|超时|reconnecting|no acknowledgement|connection lost|cannot connect|timeout/i.test(message)?'CONNECTION':
    /只读|只有房主|read-only|host only/i.test(message)?'FORBIDDEN':/可见|目标|己方|单位|建筑|visible|target|\bown\b|unit|building/i.test(message)?'TARGET':'REJECTED'
  return {code,message}
}
