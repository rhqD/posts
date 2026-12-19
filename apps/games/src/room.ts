import {offerCheckpoint,restoreCheckpoint} from './checkpoint'
import {recordedMap,recording,Recording} from './replay'
import {reportHtml,reportRows} from './battle-hud'
import {RoomComms} from './comms'
import {civilization,packs,textOf} from './civilizations'
import {preferred,realmButton,remember} from './realm-picker'
import {battlefield} from './scale'
import {Match,colors,Seat,Cmd,RemoteOrders} from './match'

declare const RULESET:string
type Player=Seat & {online:boolean,ready:boolean,resigned:boolean}
type State={started:boolean,round?:number,seed?:number,code:string,map:string,seats:Player[],watching:boolean,watchers:number,watchCode?:string,epoch?:number,rebuilding?:boolean,abortedAt?:number}
type Batch=[number,[number,Cmd][]]
const maps:Record<string,string>={grand:'长河群山 · 16×16',highland:'苍原长川 · 32×32',forest:'黑森林 · 32×32',islands:'海岛 · 32×32'}
const elem=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const slotKey=(code:string)=>'river-crown.room.'+code
// Transfer a seat only when leaving its page. Opening an invitation in a
// second tab while playing must never take over the active connection.
const returnKey='river-crown.return'
function lastSeat():{code:string,token:string,until:number}|undefined{
 try{
   const seat=JSON.parse(localStorage.getItem(returnKey)||'null')
   if(seat?.until>Date.now()&&/^[A-Z2-9]{8}$/.test(seat.code)&&typeof seat.token==='string')return seat
   if(seat)localStorage.removeItem(returnKey)
 }catch{}
}
function tabToken(code:string){
 try{return sessionStorage.getItem(slotKey(code))||''}catch{return ''}
}
const base='./play.html?map=grand#online'
const server=['localhost','127.0.0.1'].includes(location.hostname)?'ws://127.0.0.1:8791/play':'wss://battle.renhanquan.com/play'
const url=(map:string,code:string,watch=false)=>'./play.html?map='+map+(watch?'#online-watch=':'#online=')+code
const button=(text:string,run:()=>void)=>{
 const b=document.createElement('button');b.textContent=text;b.onclick=run;return b
}
const link=(text:string,href:string)=>{
 const a=document.createElement('a');a.textContent=text;a.href=href;if(href===base)a.onclick=e=>{e.preventDefault();location.hash='online';location.reload()};return a
}
export class RoomLink{
 private socket?:WebSocket
 private state!:State
 private me=-1
 private viewer=false
 private retired=false
 private chatId=0
 private mounted=false
 syncing=false
 get rematch(){return this.state.round!==undefined}
 private ended=false
 private armed=false
 private delay=700
 private code=''
 private token=''
 private rows=new Map<number,Batch[1]>()
 private history:Batch[]=[]
 private missingPrefix=0
 private beforeCP?:number
 private restored?:Match
 private request?:{at:number,round:number,upload:boolean}
 private stored=false
 private replay?:Recording
 private speed=1
 get replaying(){return !!this.replay}
 private replayLink(){
   const map=recordedMap(RULESET)
   if(!map)return
   const a=link('观看本机最近一局回放','./play.html?map='+map+'#online-replay')
   a.target='_blank';a.rel='noopener';a.className='replayLink'
   return a
 }
 private async playRecording(){
   try{
     const r=await recording()
     if(!r||r.map!==battlefield||r.version!==RULESET)throw Error()
     this.viewer=true;this.replay=r;this.rows=new Map(r.rows)
     this.state={started:true,map:r.map,code:'',watching:true,watchers:0,seed:r.seed,
       seats:r.seats.map(p=>({...p,online:true,ready:true,resigned:false}))}
     this.match=new Match(r.seats,0,r.seed)
     this.match.revealForSpectator()
     this.mount()
     const controls=document.createElement('div')
     controls.id='replaySpeed'
     const label=document.querySelector<HTMLElement>('.watchTitle b')!
     label.textContent='本机回放'
     for(const speed of [0,1,2,4,8]){
       const b=button(speed?speed+'×':'暂停',()=>{this.speed=speed;update()})
       function update(){for(const item of controls.children)item.setAttribute('aria-pressed',String(item===b))}
       if(speed===1)b.setAttribute('aria-pressed','true')
       controls.append(b)
     }
     label.after(controls)
   }catch{this.fail('无法读取当前版本的回放')}
 }
 private pending=0
 private through=0
 private lastSync=0
 private recovering=false
 private banner=document.createElement('div')
 private root=document.createElement('div')
 private room=document.createElement('div')
 private nickname=''
 private choice=preferred()
 private status=document.createElement('div')
 readonly comms=new RoomComms((text,team)=>this.post({type:'say',text,team}),c=>this.command(c))
 private command(c:Cmd){
   if(this.viewer||this.match!.lost.has(this.me))return false
   if(!this.armed||this.state.rebuilding||this.offset>40||this.socket?.readyState!==1){this.match!.blue.tell('同步中，指令未发送');return false}
   return this.post({type:'cmd',c})
 }
 private onStart:(session:RoomLink)=>void
 match?:Match
 get seat(){return this.me}
 get watching(){return this.viewer}
 get watchers(){return this.state.watchers??0}
 watchInvite(){
   const row=document.createElement('div')
   row.className='joinLine watchInvite'
   const code=this.state.watchCode
   if(!code)return row
   const note=document.createElement('span')
   note.id='watchCode';note.textContent='观战码 '+code
   const copy=button('复制观战链接',async()=>{
     const invite=new URL(url(this.state.map,code,true),location.href).href
     try{await navigator.clipboard.writeText(invite);copy.textContent='已复制观战链接'}
     catch{window.prompt('复制观战链接',invite)}
   })
   copy.id='copyWatch'
   row.append(note,copy)
   return row
 }
 get number(){return this.code}
 get offset(){return this.through*2-(this.match?.frame??0)}
 constructor(onStart:(session:RoomLink)=>void){
   this.onStart=onStart
   this.banner.id='networkNotice';this.banner.hidden=true
   this.root.id='online';this.root.innerHTML=`<section><header><svg><use href="#crown"/></svg>
     <div><small>群 雄 之 地　◆　2 — 8 人</small><h2>多人对战</h2></div><a href="./">返回主菜单</a></header>
     <div class="waiting"><label>领主名<input id="onlineName" placeholder="输入昵称" maxlength="12"></label>
     <button id="createRoom" class="primary">创建房间</button>
     <div class="or">或者加入朋友的房间</div>
     <div class="joinLine"><input id="inviteCode" maxlength="8" aria-label="房间号" autocapitalize="characters" autocomplete="off" placeholder="房间号或观战码"><button id="joinRoom">加入</button><button id="watchRoom">观战</button></div>
     <p>用房间号加入对战，或向房主索取观战码。观战可以查看全图，不占玩家席位。</p></div></section>`
   this.status.className='roomStatus';this.status.role='status'
   this.root.querySelector('section')!.append(this.room,this.status)
   document.body.append(this.root,this.banner)
   const name=elem<HTMLInputElement>('onlineName'),code=elem<HTMLInputElement>('inviteCode')
   elem('createRoom').before(realmButton(this.choice,p=>{this.choice=p;remember(p)}))
   if(location.hash==='#online-replay'){this.playRecording();return}
   const replay=this.replayLink()
   if(replay)this.root.querySelector('.waiting')!.append(replay)
   const watch=location.hash.startsWith('#online-watch=')
   code.value=location.hash.match(/^#online(?:-watch)?=([a-z0-9]{8})$/i)?.[1].toUpperCase()||''
   try{name.value=localStorage.getItem('river-crown.nick')||''}catch{}
   const connect=(join:boolean,observer=false)=>{
     if(this.ended||this.socket&&this.socket.readyState<2)return
     this.viewer=observer
     this.code=join?code.value.trim().toUpperCase():''
     if(join&&!/^[A-Z2-9]{8}$/.test(this.code)){this.status.textContent=observer?'请输入 8 位观战码':'请输入 8 位房间号';return}
     this.nickname=name.value.trim()||'领主'
     if(!observer)try{localStorage.setItem('river-crown.nick',this.nickname)}catch{}
     const last=lastSeat()
     this.token=this.code&&!observer?tabToken(this.code)||(last?.code===this.code?last.token:''):''
     this.connect()
   }
   elem('createRoom').onclick=()=>connect(false);elem('joinRoom').onclick=()=>connect(true)
   elem('watchRoom').onclick=()=>connect(true,true)
   code.onkeydown=e=>{if(e.key==='Enter')connect(true,watch)}
   const last=lastSeat()
   if(!watch&&last&&(!code.value||code.value===last.code)){
     const back=button('重回房间 '+last.code,()=>{code.value=last.code;connect(true)})
     back.id='resumeRoom'
     elem('createRoom').after(back)
     setTimeout(()=>back.remove(),Math.max(0,last.until-Date.now()))
   }
   addEventListener('pagehide',()=>{
     if(!this.ended&&!this.viewer&&!this.retired&&this.state&&this.token){
       try{localStorage.setItem(returnKey,JSON.stringify({code:this.code,token:this.token,
         until:Date.now()+(this.state.started?120000:25000)}))}catch{}
     }
     this.ended=true;this.socket?.close()
   })
   addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
   if(code.value&&(watch||tabToken(code.value)))connect(true,watch)
   else if(code.value)name.focus()
 }
 private post(msg:{type:string,[key:string]:unknown}){
   if(this.viewer&&msg.type!=='watch')return false
   if(this.ended||this.socket?.readyState!==1)return false
   const hello=msg.type==='join'||msg.type==='watch'
   this.socket.send(JSON.stringify({...msg,round:this.state?.round,...(hello&&{series:true,rebuild:1,epoch:this.state?.epoch,chatAfter:this.chatId,cp:1,
     beforeCP:this.beforeCP,archive:true,missingPrefix:this.missingPrefix,mounted:!!this.match})}))
   return true
 }
 private message(text:string){
   this.status.textContent=text
   if(this.match){this.banner.hidden=!text;this.banner.textContent=text}
 }
 private fail(text:string){
   this.ended=true;this.socket?.close()
   this.message(text)
   const where=this.match?this.banner:this.status
   where.append('　',link('重新进入大厅',base),'　',link('主菜单','./'))
 }
 private forgetSeat(){
   try{
     if(tabToken(this.code)===this.token)sessionStorage.removeItem(slotKey(this.code))
     if(lastSeat()?.token===this.token)localStorage.removeItem(returnKey)
   }catch{}
   this.token=''
 }
 private connect(){
   if(this.ended||this.socket&&this.socket.readyState<2)return
   this.message(this.token?'正在重新连接…':'正在连接游戏服…')
   const ws=this.socket=new WebSocket(server)
   let accepted=false,discard=false
   let prefix:Batch[]=[]
   this.request=undefined
   this.restored=undefined
   if(!this.match){this.rows.clear();this.missingPrefix=0}
   ws.onopen=()=>this.post(this.viewer?{type:'watch',batch:true,code:this.code,version:RULESET,after:this.through}:{type:'join',name:this.nickname,civilization:this.choice.id,code:this.code,token:this.token,version:RULESET,after:this.through})
   ws.onclose=e=>{
     discard=true
     if(this.ended||this.retired||ws!==this.socket)return
     this.armed=false
     if(e.code===4003||e.code===4008||e.code===4001){this.forgetSeat();this.fail('已离开房间');return}
     if(!this.token&&!(this.viewer&&this.state)){this.message('无法连接游戏服，请稍后重试');return}
     this.message(this.viewer?'连接中断，正在恢复观战…':'连接中断，正在重连 · 席位保留 '+(this.state?.started?120:25)+' 秒')
     setTimeout(()=>this.connect(),this.delay);this.delay=Math.min(8000,this.delay*1.6)
   }
   // Decode an optional snapshot before consuming any tail rows/live messages.
   let pending=Promise.resolve()
   ws.onmessage=e=>{
     pending=pending.then(()=>receive(e)).catch(()=>{
       if(!discard&&ws===this.socket)this.fail('战场载入失败，请刷新页面')
     })
   }
   const receive=async(e:MessageEvent)=>{
     if(this.ended||discard||ws!==this.socket)return
     const m=JSON.parse(e.data)
     if(Array.isArray(m)){
       if(m[0]!==this.through+1||m.length<2||m.length>(this.viewer?6:2)||!m.slice(1).every(Array.isArray)){
         this.fail('指令序列中断，请刷新重连');return
       }
       this.lastSync=performance.now()
       for(let i=1;i<m.length;i++){
         this.through++
         if(m[i].length)this.rows.set(this.through,m[i])
       }
       return
     }
     if(m.type==='error'){
       if(m.code==='SEAT_EXPIRED'){
         this.forgetSeat()
         if(!this.state&&!m.started){discard=true;ws.close();this.connect();return}
       }
       this.fail(m.text);return
     }
     if(m.type==='retired'){
       if(m.text)this.fail(m.text)
       else this.retired=true // Keep playing the already queued turns through the result.
       return
     }
     if(m.type==='welcome'){
       if(!!m.state.watching!==this.viewer){this.fail('观战身份不符');return}
       if(this.match&&(this.state.round!==m.state.round||this.state.epoch!==m.state.epoch||m.reloadCP)){this.reenter();return}
       this.state=m.state;this.me=m.you;this.code=m.state.code;this.token=m.token||''
       this.pending=m.through;this.delay=700;accepted=true
       if(!this.viewer)try{
         sessionStorage.setItem(slotKey(this.code),this.token)
         if(lastSeat()?.token===this.token)localStorage.removeItem(returnKey)
       }catch{}
       history.replaceState(null,'',(this.viewer?'#online-watch=':'#online=')+this.code)
       if(m.checkpoint&&this.state.map===battlefield){
         const cp=m.checkpoint
         this.message('正在恢复检查点…')
         try{
           const game=new Match(this.state.seats,this.viewer?0:this.me,this.state.seed)
           await restoreCheckpoint(game,this.state,RULESET,cp,this.pending)
           if(ws!==this.socket||ws.readyState!==1)return
           this.restored=game
           this.rows.clear()
           this.missingPrefix=cp.at
         }catch{
           if(discard||ws!==this.socket)return
           // Try the other retained copy, then fall back to the full log.
           this.beforeCP=Number.isSafeInteger(cp.at)&&(!this.beforeCP||cp.at<this.beforeCP)?cp.at:0
           discard=true;ws.close();return
         }
       }
       this.message('');return
     }
     if(!accepted)return
     if(m.type==='cpRequest'){
       if(!this.viewer&&m.round===this.state.round)this.request=m
       return
     }
     if(m.type==='history'){prefix.push(...m.rows);return}
     if(m.type==='historyEnd'){
       this.history=prefix.concat(this.history)
       prefix=[];this.missingPrefix=0;this.keepReport();return
     }
     if(m.type==='replay'){for(const [n,cmds] of m.rows)this.rows.set(n,cmds);return}
     if(m.type==='caught'){
       this.beforeCP=undefined
       this.through=this.pending;this.armed=true;this.lastSync=performance.now()
       if(!this.viewer&&this.pending>0)this.recovering=true
       const resuming=!!this.match
       this.update()
       if(resuming&&!this.viewer&&!this.syncing)this.loaded()
       return
     }
     if(m.type==='room'){
       if(this.match&&(m.round!==this.state.round||m.epoch!==this.state.epoch)){this.reenter();return}
       this.me=m.you;this.state=m;this.update();return
     }
     if(m.type==='hint')this.message(m.text)
     if(m.type==='say'&&(!m.id||m.id>this.chatId)){
       this.chatId=m.id??this.chatId
       this.comms.receive(m.who,m.name??this.state.seats[m.who]?.name??'',m.text,m.team)
       if(m.team&&m.ping&&this.match)this.match.blue.events.ping(m.ping,this.match.blue.time)
     }
   }
 }
 private keepReport(){
   if(!this.match?.winner||this.stored||this.replaying||this.missingPrefix)return
   this.stored=true
   const match=this.match
   const seats=match.seats.map(({team,civilization,bot},i)=>({team,civilization,bot,name:'P'+(i+1)}))
   recording({version:RULESET,seed:this.state.seed,map:this.state.map,seats,rows:this.history,
     frames:match.frame,checksum:match.checksum()}).catch(()=>this.message('本机回放未能保存'))
   try{sessionStorage.setItem('river.last.'+this.code,JSON.stringify({
     round:this.state.round,rows:reportRows(this.match.players)
   }))}catch{}
 }
 private reenter(){
   // Leave the old WebGL loop, input handlers, camera and simulation together.
   // The invitation hash and tab-local seat token survive a document reload.
   if(this.match?.winner)this.keepReport()
   this.ended=true
   this.socket?.close()
   location.reload()
 }
 private mount(){
   if(this.mounted)return
   this.mounted=true
   this.onStart(this)
   this.root.remove()
   this.teamList()
   this.message(this.viewer?'':'等待所有玩家进入战场…')
 }
 private advance(){
   const m=this.match!,n=Math.floor(m.frame/2)+1
   if(!(m.frame%2)){
     const batch=this.rows.get(n)
     if(batch?.length&&!this.replaying)this.history.push([n,batch])
     for(const [id,c] of batch||[])m.apply(id,c)
     this.rows.delete(n)
   }
   m.tick(.05)
 }
 private loaded(){
   const m=this.match!
   if(this.state.rebuilding){
     this.post({type:'loaded',epoch:this.state.epoch,hash:m.checksum(),ended:!!m.winner})
     this.message('正在等待所有玩家复核战况…')
   }else this.post({type:m.winner?'ended':'loaded'})
 }
 private syncBeforeMount(){
   if(this.syncing)return
   this.syncing=true
   this.message(this.viewer?'正在同步观战进度…':'正在恢复对局并复核战况…')
   elem('splash').hidden=false
   // Rebuild only simulation state up to the released spectator turn. Never
   // render history or start the renderer/audio while the backlog is draining.
   const pump=()=>{
     if(this.ended)return
     if(!this.armed){this.syncing=false;return}
     try{
       const until=performance.now()+12
       while(this.offset>0&&!this.match!.winner){
         this.advance()
         if(performance.now()>=until){setTimeout(pump,0);return}
       }
       this.syncing=false
       this.mount()
       if(this.match!.winner)this.keepReport()
       if(this.viewer)this.message('')
       else this.loaded()
     }catch(e){console.error(e);this.fail('战场载入失败，请刷新页面')}
   }
   pump()
 }
 private update(){
   const s=this.state
   if(s.started){
     if(this.match){
       if(!this.mounted)this.syncBeforeMount()
       else this.teamList()
       return
     }
     if(s.map!==battlefield){this.ended=true;location.replace(url(s.map,this.code,this.viewer));return}
     try{
       this.match=this.restored??new Match(s.seats,this.viewer?0:this.me,s.seed)
       this.restored=undefined
       if(this.viewer)this.match.revealForSpectator()
       new RemoteOrders(this.match,c=>this.command(c))
       if((this.viewer||s.rebuilding)&&this.offset>0){this.syncBeforeMount();return}
       this.mount()
     }catch(e){console.error(e);this.fail('战场载入失败，请刷新页面');return}
     if(!this.viewer)this.loaded()
     return
   }
   if(this.match){this.reenter();return}
   if(s.abortedAt)this.message('本局同步校验未通过，未判胜负。原房间和队伍已保留。')
   const host=this.me===0
   this.root.querySelector('.waiting')?.remove()
   const typing=document.activeElement===this.comms.input
   this.room.innerHTML=`<div class="joinLine"><strong id="roomCode"></strong><button id="copyInvite">复制参战链接</button></div>
     <div class="joinLine"><select aria-label="地图" id="roomMap"></select><button id="addBot">添加电脑</button></div>
     <div id="roomSeats"></div><p>开局前可自行选队。同队共享视野和城门，经济独立。摧毁各敌队的初始主城获胜。</p>`
   try{
     const last=JSON.parse(sessionStorage.getItem('river.last.'+this.code)||'null')
     if(last?.round===s.round&&last?.rows)
       this.room.insertAdjacentHTML('beforeend','<details><summary>上局战报</summary>'+reportHtml(last.rows)+'</details>')
   }catch{}
   const replay=this.replayLink()
   if(replay)this.room.append(replay)
   elem('roomCode').textContent=this.viewer?'观战 · 等待开局':'房间 '+this.code+'　·　'+s.seats.length+' / 8'
   if(this.viewer){
     elem('copyInvite').hidden=true
     elem('addBot').hidden=true
   }
   if(s.watchCode)elem('roomCode').parentElement!.after(this.watchInvite())
   const count=document.createElement('p')
   count.id='watchCount'
   count.textContent='观战 '+this.watchers+' / 8　·　'+(host?'观众可看全图，请只把观战链接发给观众。':'观众不占玩家席位。')
   elem('roomSeats').before(count)
   elem('copyInvite').onclick=async()=>{
     const invite=new URL(url(s.map,this.code),location.href).href
     try{await navigator.clipboard.writeText(invite);this.message('邀请链接已复制')}
     catch{this.message(invite)}
   }
   if(this.rematch){
     const rule=document.createElement('p')
     rule.className='roomRule'
     rule.textContent='第 '+(s.round!+1)+' 局 · 出生点随机分配，观众可查看最近 25 条聊天。'
     elem('roomSeats').before(rule)
   }
   const map=elem<HTMLSelectElement>('roomMap')
   for(const [id,label] of Object.entries(maps))map.add(new Option(label,id))
   map.value=s.map;map.disabled=!host;map.onchange=()=>this.post({type:'map',map:map.value})
   const add=elem<HTMLButtonElement>('addBot')
   add.disabled=!host||s.seats.length===8;add.onclick=()=>this.post({type:'bot'})
   for(const [i,p] of s.seats.entries()){
     const row=document.createElement('div'),team=document.createElement('select')
     const name=document.createElement('b'),tag=document.createElement('span')
     name.textContent=(i+1)+'　'+p.name+(i===this.me?'（我）':'');name.style.color=colors[i]
     for(let n=1;n<=8;n++)team.add(new Option('队伍 '+n,String(n)))
     team.value=String(p.team);team.disabled=this.viewer||!host&&i!==this.me
     team.ariaLabel='玩家 '+(i+1)+' 队伍'
     team.onchange=()=>this.post({type:'team',seat:i,team:+team.value})
     tag.textContent=!p.online?'离线':!i?'房主':p.bot?'电脑':p.ready?'已准备':'等待'
     const title=document.createElement('div'),pack=civilization(p.civilization)
     title.className='playerRealm';title.append(name)
     if(pack){
       const realm=button(textOf(pack).name,()=>{})
       realm.dataset.seat=String(i)
       realm.title=textOf(pack).unit+' · '+textOf(pack).description+' · '+textOf(pack).trait
       realm.disabled=this.viewer||!(i===this.me||host&&p.bot)
       if(!realm.disabled){
         realm.textContent+=' ▾'
         realm.onclick=()=>realmButton(pack,item=>{
           if(item.id===pack.id)return
           if(i===this.me){this.choice=item;remember(item)}
           this.post({type:'civilization',seat:i,civilization:item.id})
         }).click()
       }
       title.append(realm)
     }
     row.append(title,team,tag)
     if(host&&i!==0)row.append(button('移除',()=>this.post({type:'remove',seat:i})))
     elem('roomSeats').append(row)
   }
   if(this.viewer){
     this.room.append(this.comms.log,link('退出观战',base))
     return
   }
   const go=button(host?'开始对战':s.seats[this.me]?.ready?'取消准备':'准备就绪',()=>this.post({type:host?'start':'ready'}))
   go.className='primary';go.id='roomStart'
   this.room.append(this.comms.log,this.comms.form,go,link('离开房间',base))
   if(typing)this.comms.input.focus()
 }
 private teamList(){
   const info=elem('onlineSeats')
   if(!info)return
   this.comms.refresh()
   info.replaceChildren()
   if(!this.viewer&&this.lastSync){
     const sync=document.createElement('small')
     sync.textContent='上次同步 '+Math.max(0,Math.round(performance.now()-this.lastSync))+' ms · 待处理 '+Math.max(0,this.offset)+' 帧'
     info.append(sync)
   }
   const count=document.getElementById('watchCount')
   if(count)count.textContent='观战 '+this.watchers+' / 8'
   for(const [i,p] of this.state.seats.entries()){
     const line=document.createElement('div')
     const pack=civilization(p.civilization)
     line.style.color=colors[i];line.textContent=(i+1)+'　'+p.name+(pack?' · '+textOf(pack).name:'')+'　·　队伍 '+p.team+'　'+(this.match?.lost.has(i)?'已出局':!p.online?'断线':p.bot?'电脑':i===this.me?'我':'在线')
     if(!this.viewer&&this.match?.relation(this.me,i)==='ally')line.append(' · 盟友')
     info.append(line)
   }
 }
 ping(p:{x:number,z:number}){
   if(this.viewer||!this.armed)return false
   const x=Math.round(p.x),z=Math.round(p.z)
   return this.post({type:'say',team:true,text:'⚑ '+x+', '+z,ping:{x,z}})
 }
 resign(){this.post({type:'cmd',c:{op:'resign'}})}
 step(before:()=>void,elapsed:number,credit:number){
   const m=this.match!
   if(this.ended||m.winner||this.syncing)return 0
   if(this.replay){
     if(!this.speed)return credit
     let time=credit+elapsed*this.speed
     const start=performance.now()
     // Resignation is applied before a tick. It can finish a match without
     // incrementing frame, so allow that last command boundary to run.
     while(time>=.05&&!m.winner&&m.frame<=this.replay.frames&&performance.now()-start<14){
       before();this.advance();time-=.05
     }
     if(m.winner||m.frame>this.replay.frames){
       if(!m.winner||m.frame!==this.replay.frames||m.checksum()!==this.replay.checksum)this.fail('回放校验失败')
       else document.getElementById('replaySpeed')?.setAttribute('data-verified','true')
     }
     return Math.min(time,.2)
   }
   if(this.state.rebuilding)return 0
   if(this.viewer&&this.armed&&this.offset>16){this.syncBeforeMount();return 0}
   if(this.through===0)return 0
   if(this.armed&&performance.now()-this.lastSync>2800)this.message('等待同步 · '+Math.floor((performance.now()-this.lastSync)/1000)+' 秒')
   else if(this.armed&&this.banner.textContent){
     if(this.offset<20)this.message('')
     else this.message('正在追赶对局进度…')
   }
   let time=Math.min(.2,credit+elapsed)
   const start=performance.now()
   // Five spectator turns contain ten simulation steps. Play them at
   // normal speed and only fast-forward backlog beyond one batch + jitter.
   const catchUp=this.viewer?12:3
   while(this.offset>0&&(time>=.05||this.offset>catchUp)&&performance.now()-start<14&&!m.winner){
     before()
     this.advance()
     if(m.winner)this.keepReport()
     if(!this.viewer&&m.winner)this.post({type:"ended"})
     if(!this.viewer&&!m.winner&&m.frame%100===0&&this.offset<30){
       const at=m.frame/2,hash=m.checksum()
       this.post({type:'check',at,hash})
       const req=this.request,ws=this.socket
       if(req?.at===at){
         this.request=undefined
         void offerCheckpoint(m,this.state,RULESET,req,hash,msg=>
           ws===this.socket&&this.armed&&this.state.round===req.round&&this.post(msg)).catch(()=>{})
       }
     }
     if(m.frame%20===0)this.teamList()
     time=Math.max(0,time-.05)
   }
   if(this.recovering&&this.offset<4&&!m.winner){
     this.recovering=false
     m.blue.tell('已同步 · 近期威胁 '+m.blue.events.threats(m.blue.time).length+' · 空闲村民 '+m.blue.active.filter(u=>u.role==='worker'&&u.job==='idle').length)
   }
   return Math.min(.05,time)
 }
}
