import {EventEmitter} from 'node:events'
import {isDeepStrictEqual} from 'node:util'
import WebSocket from 'ws'
import {ruleset} from '../ruleset.mjs'
import {createGame,resumeGame} from './simulation.mjs'

// The tool caller can supply a code or an invitation, never a relay endpoint.
const local=process.env.RIVER_LOCAL==='1'
const origin=local?'http://127.0.0.1:4173':'https://games.renhanquan.com'
const testPort=local?Number(process.env.RIVER_TEST_PORT||8791):8791
const endpoint=local?'ws://127.0.0.1:'+testPort+'/play':'wss://battle.renhanquan.com/play'

export function invitation(value,watching=false){
  let code=value.trim()
  if(code.includes('://')){
    const link=URL.parse(code)
    if(!link||link.origin!==origin||link.pathname!=='/play.html'||link.username||link.password)
      throw Error('请使用当前游戏站的邀请链接')
    code=link.hash.match(watching?/^#online-watch=([a-z0-9]{8})$/i:/^#online=([a-z0-9]{8})$/i)?.[1]??''
  }
  if(!/^[A-HJ-NP-Z2-9]{8}$/i.test(code))throw Error(watching?'需要有效的 8 位观战码或观战链接':'需要有效的 8 位房间号或邀请链接')
  return code.toUpperCase()
}

function rejection(text,seconds){
  return Object.assign(new Error(text),{code:'SERVER_BUSY',
    retryAfterSeconds:Number.isInteger(seconds)&&seconds>0&&seconds<=300?seconds:30})
}

export class Room{
  #socket
  #token=''
  #events=new EventEmitter()
  #timer
  #retryUntil=0
  #head=0
  #log=[]
  #turn=0
  #error=''
  #online=false
  #state
  #me=-1
  #game
  #echo
  #echoTurn=0
  #effect
  #chat=[]
  #messageId=0
  #lastResult
  #beforeCP
  #checkpointRequest
  constructor(onReset=()=>{}){this.onReset=onReset}
  #adopt(state,me){
    if(this.#game&&(!state.started||state.round!==this.#state.round||state.epoch!==this.#state.epoch)){
      const m=this.#game.match
      this.#lastResult=m.winner&&!state.abortedAt&&!state.rebuilding?{round:this.#state.round,winningTeam:m.winningTeam||null,...(m.winner==='draw'?{draw:true}:{}),seconds:m.frame/20,
        players:m.players.map((p,i)=>({seat:i+1,age:p.age,kills:p.events.kills,lost:p.events.lost,razed:p.events.razed,delivered:p.delivered.reduce((a,b)=>a+b,0)}))}:undefined
      this.#game=undefined
      this.#beforeCP=this.#checkpointRequest=undefined
      this.#echo=this.#effect=undefined
      this.#turn=this.#head=this.#echoTurn=0
      this.#log=[]
      this.onReset()
    }
    this.#state=state
    this.#me=me
  }

  async open(name,code='',watching=false,civilization){
    this.watching=watching
    this.name=name;this.civilization=civilization
    this.code=code
    this.#connect()
    try{if(!await this.#until(()=>this.#online,15000))throw Error('等待入房确认超时')}
    catch(e){this.close();throw e}
  }

  #connect(){
    const ws=this.#socket=new WebSocket(endpoint,{origin,handshakeTimeout:10000,perMessageDeflate:true})
    ws.on('open',()=>this.#send(this.watching?
      {type:'watch',batch:true,version:ruleset,code:this.code,after:this.#turn}:
      {type:'join',version:ruleset,name:this.name,civilization:this.civilization,code:this.code,token:this.#token,after:this.#turn}))
    this.#checkpointRequest=undefined
    let pending=Promise.resolve(),discard=false
    ws.on('message',data=>{
      pending=pending.then(async()=>{
        if(this.#socket!==ws||discard)return
        const msg=JSON.parse(data.toString())
        this.#receive(msg)
        if(msg.type==='welcome'&&msg.checkpoint){
          const cp=msg.checkpoint
          try{
            const game=await resumeGame(this.#state,this.#me,this.watching,ruleset,cp,this.#head)
            if(this.#socket!==ws||ws.readyState!==WebSocket.OPEN)return
            if(this.#game)this.onReset()
            this.#game=game
            this.#turn=cp.at
          }catch{
            if(discard||this.#socket!==ws)return
            this.#beforeCP=Number.isSafeInteger(cp.at)&&(!this.#beforeCP||cp.at<this.#beforeCP)?cp.at:0
            discard=true;ws.close()
          }
        }
      }).catch(()=>{if(this.#socket===ws)this.close('对局数据无法同步，请重新建房')})
    })
    // A failed handshake or a broken TCP connection also emits close.
    ws.on('error',err=>{
      if(this.#socket===ws&&!this.#state&&/^Unexpected server response: (429|503)$/.test(err.message))
        this.close(rejection('联机服务器繁忙，请 30 秒后重试。你仍然可以体验单机模式。',30))
    })
    ws.on('close',status=>{
      discard=true
      if(this.#socket!==ws)return
      this.#online=false
      if(this.#game?.match.winner&&this.#state.round===undefined){this.#online=true;return}
      if(!(this.watching?this.#state:this.#token)||[4001,4003,4008].includes(status)){
        this.close(this.#token?'席位已失效、被移除或请求过快':'无法连接游戏服')
        return
      }
      this.#retryUntil||=Date.now()+(this.#state.started?115000:23000)
      if(Date.now()>=this.#retryUntil){this.close('重连超时');return}
      this.#events.emit('update','连接中断，正在自动重连，请先查询房间')
      this.#timer=setTimeout(()=>this.#connect(),1200)
    })
  }
  close(reason='已离开房间'){
    clearTimeout(this.#timer)
    this.#error=reason instanceof Error?reason.message:reason
    this.#online=false
    this.#token=''
    const ws=this.#socket
    this.#socket=undefined
    ws?.close()
    this.#events.emit('update',reason)
  }
  #send(msg){
    if(this.watching&&msg.type!=='watch')throw Error('观战模式只读')
    if(this.#socket?.readyState!==WebSocket.OPEN)throw Error('游戏服未连接')
    const hello=msg.type==='watch'||msg.type==='join'
    this.#socket.send(JSON.stringify({...msg,round:this.#state?.round,...(hello&&{series:true,rebuild:1,epoch:this.#state?.epoch,chatAfter:this.#messageId,cp:1,beforeCP:this.#beforeCP})}))
  }
  #receive(m){
    if(globalThis.__rcEnglish&&m.text&&['hint','error','retired'].includes(m.type))
      m.text=globalThis.__rcNotice(m.text)
    if(Array.isArray(m)){
      if(m.length<2||m.length>(this.watching?6:2)||!m.slice(1).every(Array.isArray))throw Error('指令序号中断')
      for(let i=1;i<m.length;i++)this.#advance(m[0]+i-1,m[i])
      return
    }
    if(m.type==='retired'){
      if(m.text||!this.#game?.match.winner)this.close(m.text||'对局已结束')
      return
    }
    if(m.type==='error'||m.type==='hint'){
      // Only an explicit pre-admission rejection can trigger a retry.
      if(m.type==='error'&&!this.#state&&!this.#token&&this.code&&m.code==='RULESET_MISMATCH'&&
         typeof m.requiredVersion==='string'&&/^[a-f0-9]{16}$/.test(m.requiredVersion)){
        this.close(Object.assign(Error(m.text),{code:m.code,requiredVersion:m.requiredVersion}))
        return
      }
      const reason=m.code==='SERVER_BUSY'?rejection(m.text,m.retryAfterSeconds):m.text
      if(m.type==='error')this.close(reason)
      else this.#events.emit('update',reason)
      return
    }
    if(m.type==='say'){
      if(m.id&&m.id<=this.#messageId)return
      this.#messageId=m.id??this.#messageId+1
      this.#chat.push({id:this.#messageId,seat:m.who+1,...(m.team?{team:true,ping:m.ping}:{}),name:m.name??this.#state.seats[m.who]?.name,text:m.text})
      if(this.#chat.length>25)this.#chat.shift()
      if(m.who!==this.#me)this.#game?.chat(m.who+1,this.#messageId)
      this.#events.emit('update')
      return
    }
    if(m.type==='welcome'){
      if(!!m.state.watching!==this.watching)throw Error('观战身份不符')
      this.#token=m.token??''
      this.#adopt(m.state,m.you)
      this.code=m.state.code
      this.#head=m.through
      this.#log=[]
      return
    }
    if(m.type==='cpRequest'){
      if(!this.watching&&m.round===this.#state.round)this.#checkpointRequest=m
      return
    }
    if(m.type==='replay'){this.#log.push(...m.rows);return}
    if(m.type==='room'&&m.rebuilding&&this.#state.epoch!==m.epoch){
      // Keep the seat. A fresh welcome streams the entire command log,
      // and #adopt discards the unverified world before replay.
      this.#online=false
      this.#socket.close()
      return
    }
    if(m.type==='room')this.#adopt(m,m.you)
    else if(m.type!=='caught')return
    const loading=this.#state.started&&!this.#game
    if(loading)this.#game=createGame(this.#state,this.#me,{watching:this.watching})
    if(m.type==='caught'){
      this.#beforeCP=undefined
      // Only non-empty turns are recorded. Preserve all intervening ticks.
      const log=new Map(this.#log)
      this.#log=[]
      // Historical spectator catch-up must not flood the live event feed.
      if(this.watching)this.#game?.trackEvents(false)
      try{
        while(this.#turn<this.#head)this.#advance(this.#turn+1,log.get(this.#turn+1)??[],true)
      }finally{if(this.watching)this.#game?.trackEvents(true)}
      this.#online=true
      this.#retryUntil=0
    }
    if(!this.watching&&(loading||this.#game&&m.type==='caught')){
      const {match}=this.#game
      this.#send(this.#state.rebuilding?{type:'loaded',epoch:this.#state.epoch,hash:match.checksum(),ended:!!match.winner}:
        {type:match.winner?'ended':'loaded'})
    }
    this.#events.emit('update')
  }
  #advance(turn,actions,replay=false){
    if(!this.#game||turn!==this.#turn+1)throw Error('指令序号中断')
    const {match}=this.#game
    this.#turn=turn
    if(match.winner)return
    for(const [player,cmd] of actions){
      if(player===this.#me&&this.#echo&&isDeepStrictEqual(cmd,this.#echo)){
        this.#effect=this.#game.applyOwn(cmd)
        this.#echoTurn=turn
      }else match.apply(player,cmd)
    }
    match.tick(.05)
    match.tick(.05)
    if(replay&&this.watching)return
    if(turn%10===0||match.winner){
      this.#game.sample()
      if(!replay)this.#events.emit('sample')
    }
    if(this.watching)return
    if(match.winner)this.#send({type:'ended'})
    else if(!replay&&turn%50===0){
      const hash=match.checksum()
      this.#send({type:'check',at:turn,hash})
      const req=this.#checkpointRequest,ws=this.#socket
      if(req?.at===turn){
        this.#checkpointRequest=undefined
        void this.#game.offerCheckpoint(match,this.#state,ruleset,req,hash,msg=>{
          if(this.#socket!==ws||!this.#online||this.#state.round!==req.round)return false
          this.#send(msg);return true
        }).catch(()=>{})
      }
    }
    if(!replay&&(this.#echoTurn===turn||match.winner||actions.some(([,c])=>c.op==='alliance')))this.#events.emit('update')
  }
  #until(test,ms,signal,samples=false){
    if(signal?.aborted)throw Error('等待已取消')
    if(this.#error)throw Error(this.#error)
    if(test())return true
    return new Promise((resolve,reject)=>{
      const finish=(reason)=>{
        this.#events.off('update',onUpdate)
        this.#events.off('sample',onSample)
        signal?.removeEventListener('abort',abort)
        clearTimeout(timer)
        if(reason)reject(reason instanceof Error?reason:Error(reason))
        else resolve(test())
      }
      const onUpdate=reason=>{if(reason||test())finish(reason)}
      const onSample=()=>onUpdate()
      const abort=()=>finish('等待已取消')
      if(samples)this.#events.on('sample',onSample)
      signal?.addEventListener('abort',abort,{once:true})
      const timer=setTimeout(()=>finish(),ms)
      this.#events.on('update',onUpdate)
    })
  }
  async #request(msg,test){
    this.#send(msg)
    if(!await this.#until(test,8000))throw Error('未收到确认，请查看房间状态后再操作')
  }
  #check(){
    if(this.#error)throw Error(this.#error)
    if(!this.#online||this.#state.rebuilding)throw Error('正在重连，请稍后再试')
  }
  #lobby(host=false){
    this.#check()
    if(this.#state.started)throw Error('已开局，无法修改房间设置')
    if(host&&this.#me!==0)throw Error('只有房主可以操作')
  }
  #ready(minPlayers){
    const seats=this.#state.seats
    return seats.filter(p=>!p.bot&&p.online).length>=minPlayers&&new Set(seats.map(p=>p.team)).size>=2&&
      seats.every((p,i)=>p.bot||(p.online&&(i===0||p.ready)))
  }
  get closed(){return !!this.#error}
  status(){
    const s=this.#state
    const winner=this.#game?.match.winningTeam
    const watchLink=code=>origin+'/play.html?map='+s.map+'#online-watch='+code
    return {code:this.code,map:s.map,me:this.watching?null:this.#me+1,host:this.#me===0,
      watching:this.watching,watchers:s.watchers??0,round:s.round,
      ...(!s.started&&this.#lastResult?{lastResult:this.#lastResult}:{}),
      ...(this.watching?{watchedSeat:this.#game?.watchedSeat}:s.watchCode?{watchCode:s.watchCode,watchInvite:watchLink(s.watchCode)}:{}),
      phase:this.closed?'disconnected':!this.#online||s.rebuilding?'reconnecting':this.#game?.match.winner?'finished':s.started?'playing':'lobby',
      ...(s.abortedAt?{abortedAt:s.abortedAt}:{}),
      ...(this.closed?{error:this.#error}:{}),
      ...(s.started?{seconds:this.#game?.match.frame/20,winningTeam:winner||null,...(this.#game?.match.winner==='draw'?{draw:true}:{})}:
        this.watching?{}:{invite:origin+'/play.html?map='+s.map+'#online='+this.code,canStart:this.#online&&this.#me===0&&this.#ready(1)}),
      seats:s.seats.map(({name,team,civilization,bot,ready,online,resigned},i)=>({
        seat:i+1,name,team,civilization,bot,ready,online,resigned,
        ...(this.#game&&!this.watching?{relation:this.#game.match.relation(this.#me,i)}:{}),
        eliminated:this.#game?.match.lost.has(i)??false
      }))}
  }
  async wait(condition,players,seconds,signal){
    const ok=await this.#until(()=>this.#online&&(this.#state.started||
      (condition==='players'?this.#state.seats.filter(p=>p.online&&!p.bot).length>=players:
       condition==='ready'&&this.#ready(players))),seconds*1000,signal)
    return {...this.status(),timedOut:!ok}
  }
  async events(options,signal){
    const game=this.game
    const seconds=options.timeoutSeconds??0
    game.sample()
    const start=game.eventPosition(options)
    if(!seconds)return game.changes(options)
    if(this.waiting)throw Error('已有事件等待，请勿并发等待')
    this.waiting=true
    try{
      // Pin the start even if a second read consumes the implicit cursor.
      const pinned={...options,after:undefined,cursor:start}
      await this.#until(()=>game!==this.#game||game.pending(pinned),seconds*1000,signal,true)
      if(game!==this.#game)throw Error('视角已切换，请重新读取战况')
      this.#check()
      game.sample()
      const timedOut=!game.pending(pinned)
      const result=game.changes(pinned)
      if(options.after===undefined&&options.cursor===undefined)game.ackEvents(result.next)
      return {...result,timedOut,...(game.match.winner?{winningTeam:game.match.winningTeam||null,...(game.match.winner==='draw'?{draw:true}:{})}:{})}
    }finally{this.waiting=false}
  }
  async map(map){
    this.#lobby(true)
    if(this.#state.map!==map)await this.#request({type:'map',map},()=>this.#state.map===map)
  }
  async choose(civilization,seat){
    this.#lobby(false)
    const id=seat===undefined?this.#me:seat-1
    const target=this.#state.seats[id]
    if(!target||id!==this.#me&&!(this.#me===0&&target.bot))throw Error('只能选择自己或房主所管理电脑的势力')
    if(target.civilization!==civilization)
      await this.#request({type:'civilization',seat:id,civilization},()=>this.#state.seats[id]?.civilization===civilization)
  }
  async team(seat,team){
    this.#lobby(false)
    const id=seat===undefined?this.#me:seat-1
    if(this.#me!==0&&id!==this.#me)throw Error('只有房主可以调整其他玩家的队伍')
    if(!this.#state.seats[id])throw Error('指定席位不存在')
    if(this.#state.seats[id].team!==team)
      await this.#request({type:'team',seat:id,team},()=>this.#state.seats[id]?.team===team)
  }
  async bot(){
    this.#lobby(true)
    if(this.#state.seats.length>=8)throw Error('房间已满')
    const count=()=>this.#state.seats.filter(p=>p.bot).length
    const before=count()
    await this.#request({type:'bot'},()=>count()>before)
  }
  async remove(seat){
    this.#lobby(true)
    if(seat===1||!this.#state.seats[seat-1])throw Error('请指定房主以外的有效席位')
    const count=this.#state.seats.length
    await this.#request({type:'remove',seat:seat-1},()=>this.#state.seats.length<count)
  }
  readChat(after){
    return {messages:this.#chat.filter(m=>m.id>after),latest:this.#messageId}
  }
  async say(text,team=false,x,z){
    this.#check()
    if(this.#game?.match.winner)throw Error('对局已结束')
    const previous=this.#messageId
    const value=text.trim().replace(/\s+/g,' ')
    const mine=()=>this.#chat.find(m=>m.id>previous&&m.seat===this.#me+1&&m.text===value)
    let ping
    if(x!==undefined||z!==undefined){
      const max=this.#state.map==='grand'?184:368
      if(!this.#game||!team||![x,z].every(n=>Number.isFinite(n)&&Math.abs(n)<=max))throw Error('标记需在对局中选择同队频道和地图内坐标')
      ping={x:Math.round(x),z:Math.round(z)}
    }
    await this.#request({type:'say',text:value,team,ping},mine)
    return {sent:mine().id}
  }
  async ready(ready){
    this.#lobby()
    if(this.#me===0)throw Error('房主无需准备，可直接调用 start_game')
    const current=()=>this.#state.seats[this.#me].ready
    if(current()!==ready)await this.#request({type:'ready'},()=>current()===ready)
  }
  async start(){
    this.#lobby(true)
    if(!this.#ready(1))throw Error('至少需要两队，所有非房主玩家都要在线并准备就绪')
    await this.#request({type:'start'},()=>this.#state.started)
  }
  get game(){
    this.#check()
    if(!this.#game)throw Error('尚未开局')
    return this.#game
  }
  observe(seat){
    if(!this.watching)throw Error('仅限观战模式')
    if(this.game.watchedSeat!==seat){
      this.#game=this.game.observe(seat)
      this.#events.emit('update')
    }
    return this.game.strategy()
  }
  view(params){
    if(params.mode&&params.summary!==undefined)throw Error('mode 和旧版 summary 不能同时传入')
    if(params.mode!=='full'&&params.summary===undefined)return this.game.strategy(params)
    if(params.maxTokens!==undefined)throw Error('旧版详细状态没有预算上限，请改用默认战报或分页查询')
    return {...this.status(),...this.game.view(params)}
  }
  async alliance(seat,action){
    const {match}=this.game
    if(!match.canAlly(this.#me,seat-1,action))throw Error('当前无法进行该结盟操作，请查看房间席位关系')
    const {receivedTurn}=await this.#submit({op:'alliance',key:action,target:seat-1})
    return {receivedTurn,seat,relation:match.relation(this.#me,seat-1)}
  }
  async order(params){
    const game=this.game
    let cmd
    try{cmd=game.order(params)}
    catch(e){
      // Only a local, pre-send rejection can safely be skipped. Never
      // continue after uncertain delivery, disconnection or game over.
      if(!game.match.winner&&!game.match.lost.has(this.#me))e.orderRejected=true
      throw e
    }
    return this.#submit(cmd)
  }
  async #submit(cmd){
    this.#echo=cmd
    this.#echoTurn=0
    try{
      await this.#request({type:'cmd',c:this.#echo},()=>this.#echoTurn>0)
      return {receivedTurn:this.#echoTurn,effect:this.#effect,checkResultWith:'get_game_state'}
    }finally{this.#echo=undefined;this.#effect=undefined}
  }
  async resign(){
    const {match}=this.game
    if(match.winner||match.lost.has(this.#me))throw Error('已出局或对战已结束')
    await this.#request({type:'cmd',c:{op:'resign'}},()=>this.#state.seats[this.#me].resigned)
  }
  async leave(resign){
    const match=this.#game?.match
    if(!this.watching&&!this.closed&&match&&!match.winner&&!match.lost.has(this.#me)){
      if(!resign)throw Error('对局进行中，确认投降需传入 resign=true')
      await this.resign()
    }
    this.close()
    return {left:true,lobbyGraceSeconds:this.watching||match?0:25}
  }
}
