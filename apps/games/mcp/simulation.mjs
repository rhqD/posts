import {source} from './engine.mjs'
import {compileFunction} from 'node:vm'
import {commandPort} from './orders.mjs'
import {observations} from './observations.mjs'
import {intelligence} from './intelligence.mjs'

const load=compileFunction(source,['module','location'],{filename:'river-simulation.cjs'})

function fresh(room,me,watching){
  const mod={exports:{}}
  load(mod,{search:'?map='+room.map,hash:'#online'})
  const rules=mod.exports
  const match=new rules.Match(room.seats,watching?0:me,room.seed)
  return {rules,match}
}

export function createGame(room,me,{watching=false}={}){
  const {rules,match}=fresh(room,me,watching)
  if(watching)match.revealForSpectator()
  return perspective(rules,match,watching?0:me,watching)
}

export async function resumeGame(room,me,watching,version,packet,through){
  const {rules,match}=fresh(room,me,watching)
  await rules.restoreCheckpoint(match,room,version,packet,through)
  if(watching)match.revealForSpectator()
  return perspective(rules,match,watching?0:me,watching)
}

// Changing the observed player only resets local query state, never the match.
function perspective(rules,match,me,watching){
  const side=match.players[me]
  if(!side)throw Error('该席位不存在')
  const point=(x,z)=>{
    if(![x,z].every(n=>Number.isFinite(n)&&Math.abs(n)<=rules.boundary))
      throw Error('请给出地图边界内的 x、z')
    return {x,z}
  }
  const visible=t=>watching?match.visible(t):match.sees(side,t)
  const owned=id=>{
    const b=side.site(id)
    if(!b?.building||!side.owns(b))throw Error('请指定己方建筑')
    return b
  }
  const groups=new Map()
  const groupIds=n=>{
    const members=groups.get(n)
    if(!members)throw Error('编队不存在')
    return side.active.filter(u=>members.has(u.id)).map(u=>u.id)
  }
  function setGroup({group,unitIds,name}){
    const members=new Set(unitIds)
    if(side.active.filter(u=>members.has(u.id)).length!==members.size)throw Error('只能编入己方在场单位')
    if(members.size)groups.set(group,members)
    else groups.delete(group)
    if(!members.size||name==='')delete side.groupNames[group]
    else if(name)side.groupNames[group]=name
    return {group,unitIds:[...members],...(side.groupNames[group]?{name:side.groupNames[group]}:{})}
  }
  const messages=[]
  let sequence=0
  if(!watching)side.tell=text=>{
    messages.push({id:++sequence,seconds:match.frame/20,text})
    if(messages.length>40)messages.shift()
  }
  const context={rules,match,side,point,visible,owned,groups,groupIds,messages,watching}
  const views=observations(context)
  const read={match,offerCheckpoint:rules.offerCheckpoint,view:views.view,map:views.map,...intelligence(context,views)}
  if(watching)return {...read,watchedSeat:me+1,
    observe:seat=>{
      const next=perspective(rules,match,seat-1,true)
      if(seat!==me+1)read.trackEvents(false)
      return next
    },
    scoreboard:()=>({seconds:match.frame/20,winningTeam:match.winningTeam||null,...(match.winner==='draw'?{draw:true}:{}),
      players:match.players.map((p,i)=>({seat:i+1,team:p.team,civilization:p.civilization,eliminated:match.lost.has(i),
        kills:p.events.kills,lost:p.events.lost,razed:p.events.razed,age:p.age,population:p.units.length,capacity:p.capacity,...views.goods(p.stock),
        army:p.active.filter(t=>!rules.civilian(t.role)).length,buildings:p.buildings.length,
        capital:{x:p.capital.x,z:p.capital.z,hp:p.capital.removed?0:rules.health(p.capital)}}))})}
  const commands=commandPort(context)

  // Report effects immediately after applying our echoed command, before
  // simulation ticks or another player's command can change the result.
  function applyOwn(cmd){
    const from=sequence,firstId=side.nextId,stock=side.stock.slice()
    const rejections=side.events.rejected
    match.apply(me,cmd)
    const result={messages:messages.filter(m=>m.id>from).map(m=>m.text)}
    if(stock.some((n,i)=>n!==side.stock[i]))result.stockDelta=views.goods(side.stock.map((n,i)=>n-stock[i]))
    if(cmd.op==='build'||cmd.op==='wall'){
      result.created=side.buildings.filter(b=>b.id>=firstId).map(b=>b.id)
    }
    if(cmd.op==='attack'&&side.events.rejected!==rejections)result.status='failed'
    if(cmd.op==='formation')result.formation=side.formation
    if(cmd.target){
      const b=side.site(cmd.target)
      if(b?.building&&side.owns(b))result.building=views.building(b)
      if(cmd.op==='cancel')result.removed=!b
    }
    if(cmd.ids){
      const ids=new Set(cmd.ids)
      const units=side.units.filter(u=>ids.has(u.id))
      result.units=units.slice(0,12).map(views.task)
      if(units.length>12)result.unitCount=units.length
    }
    read.submitted(cmd,result)
    return result
  }
  return {...read,setGroup,applyOwn,...commands}
}
