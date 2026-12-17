import {RoomComms} from './comms'
import {civilization,packs,textOf} from './civilizations'
import {preferred,realmButton,remember} from './realm-picker'
import {battlefield} from './scale'
import {Match,colors,Seat,Cmd,RemoteOrders} from './match'

declare const RULESET:string
type Player=Seat & {online:boolean,ready:boolean,resigned:boolean}
type State={started:boolean,round?:number,seed?:number,code:string,map:string,seats:Player[],watching:boolean,watchers:number,watchCode?:string}
type Batch=[number,[number,Cmd][]]
const maps:Record<string,string>={grand:'长河群山 · 16×16',highland:'苍原长川 · 32×32',forest:'黑森林 · 32×32',islands:'海岛 · 32×32'}
const elem=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const slotKey=(code:string)=>'river-crown.room.'+code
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
 private pending=0
 private through=0
 private banner=document.createElement('div')
 private root=document.createElement('div')
 private room=document.createElement('div')
 private nickname=''
 private choice=preferred()
 private status=document.createElement('div')
 readonly comms=new RoomComms(text=>this.post({type:'say',text}),c=>this.command(c))
 private command(c:Cmd){
   if(this.viewer||!this.armed||this.offset>40||this.match!.lost.has(this.me))return false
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
     this.token=this.code&&!observer?sessionStorage.getItem(slotKey(this.code))||'':''
     this.connect()
   }
   elem('createRoom').onclick=()=>connect(false);elem('joinRoom').onclick=()=>connect(true)
   elem('watchRoom').onclick=()=>connect(true,true)
   code.onkeydown=e=>{if(e.key==='Enter')connect(true,watch)}
   if(code.value&&(watch||sessionStorage.getItem(slotKey(code.value))))connect(true,watch)
   else if(code.value)name.focus()
 }
 private post(msg:{type:string,[key:string]:unknown}){
   if(this.viewer&&msg.type!=='watch')return false
   if(this.ended||this.socket?.readyState!==1)return false
   const hello=msg.type==='join'||msg.type==='watch'
   this.socket.send(JSON.stringify({...msg,round:this.state?.round,...(hello&&{series:true,chatAfter:this.chatId})}))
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
 private connect(){
   if(this.ended||this.socket&&this.socket.readyState<2)return
   this.message(this.token?'正在重新连接…':'正在连接游戏服…')
   const ws=this.socket=new WebSocket(server)
   let accepted=false
   ws.onopen=()=>this.post(this.viewer?{type:'watch',batch:true,code:this.code,version:RULESET,after:this.through}:{type:'join',name:this.nickname,civilization:this.choice.id,code:this.code,token:this.token,version:RULESET,after:this.through})
   ws.onclose=e=>{
     if(this.ended||this.retired||ws!==this.socket)return
     this.armed=false
     if(e.code===4003||e.code===4008||e.code===4001){this.fail('已离开房间');return}
     if(!this.token&&!(this.viewer&&this.state)){this.message('无法连接游戏服，请稍后重试');return}
     this.message(this.viewer?'连接中断，正在恢复观战…':'连接中断，正在重连 · 席位保留 '+(this.state.started?120:25)+' 秒')
     setTimeout(()=>this.connect(),this.delay);this.delay=Math.min(8000,this.delay*1.6)
   }
   ws.onmessage=e=>{
     if(this.ended||ws!==this.socket)return
     const m=JSON.parse(e.data)
     if(Array.isArray(m)){
       if(m[0]!==this.through+1||m.length<2||m.length>(this.viewer?6:2)||!m.slice(1).every(Array.isArray)){
         this.fail('指令序列中断，请刷新重连');return
       }
       for(let i=1;i<m.length;i++){
         this.through++
         if(m[i].length)this.rows.set(this.through,m[i])
       }
       return
     }
     if(m.type==='error'){this.fail(m.text);return}
     if(m.type==='retired'){
       if(m.text)this.fail(m.text)
       else this.retired=true // Keep playing the already queued turns through the result.
       return
     }
     if(m.type==='welcome'){
       if(!!m.state.watching!==this.viewer){this.fail('观战身份不符');return}
       if(this.match&&this.state.round!==m.state.round){this.reenter();return}
       this.state=m.state;this.me=m.you;this.code=m.state.code;this.token=m.token||''
       this.pending=m.through;this.delay=700;accepted=true
       if(!this.viewer)sessionStorage.setItem(slotKey(this.code),this.token)
       history.replaceState(null,'',(this.viewer?'#online-watch=':'#online=')+this.code)
       this.message('');return
     }
     if(!accepted)return
     if(m.type==='replay'){for(const [n,cmds] of m.rows)this.rows.set(n,cmds);return}
     if(m.type==='caught'){
       this.through=this.pending;this.armed=true
       const resuming=!!this.match
       this.update()
       if(resuming&&!this.viewer)this.post({type:this.match!.winner?'ended':'loaded'})
       return
     }
     if(m.type==='room'){
       if(this.match&&m.round!==this.state.round){this.reenter();return}
       this.me=m.you;this.state=m;this.update();return
     }
     if(m.type==='hint')this.message(m.text)
     if(m.type==='say'&&(!m.id||m.id>this.chatId)){
       this.chatId=m.id??this.chatId
       this.comms.receive(m.who,m.name??this.state.seats[m.who]?.name??'',m.text)
     }
   }
 }
 private reenter(){
   // Leave the old WebGL loop, input handlers, camera and simulation together.
   // The invitation hash and tab-local seat token survive a document reload.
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
     for(const [id,c] of this.rows.get(n)||[])m.apply(id,c)
     this.rows.delete(n)
   }
   m.tick(.05)
 }
 private syncViewer(){
   if(this.syncing)return
   this.syncing=true
   this.message('正在同步观战进度…')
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
       this.message('')
     }catch(e){console.error(e);this.fail('战场载入失败，请刷新页面')}
   }
   pump()
 }
 private update(){
   const s=this.state
   if(s.started){
     if(this.match){
       if(this.viewer&&!this.mounted)this.syncViewer()
       else this.teamList()
       return
     }
     if(s.map!==battlefield){this.ended=true;location.replace(url(s.map,this.code,this.viewer));return}
     try{
       this.match=new Match(s.seats,this.viewer?0:this.me,s.seed)
       if(this.viewer)this.match.revealForSpectator()
       new RemoteOrders(this.match,c=>this.command(c))
       if(this.viewer&&this.offset>0)this.syncViewer()
       else this.mount()
     }catch(e){console.error(e);this.fail('战场载入失败，请刷新页面');return}
     if(!this.viewer)this.post({type:'loaded'})
     return
   }
   if(this.match){this.reenter();return}
   const host=this.me===0
   this.root.querySelector('.waiting')?.remove()
   const typing=document.activeElement===this.comms.input
   this.room.innerHTML=`<div class="joinLine"><strong id="roomCode"></strong><button id="copyInvite">复制参战链接</button></div>
     <div class="joinLine"><select aria-label="地图" id="roomMap"></select><button id="addBot">添加电脑</button></div>
     <div id="roomSeats"></div><p>同队共享视野和城门，经济独立。不同队伍互为对手，摧毁各方初始主城获胜。开局后可在原标签页刷新重连。</p>`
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
     team.value=String(p.team);team.disabled=!host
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
 resign(){this.post({type:'cmd',c:{op:'resign'}})}
 step(before:()=>void,elapsed:number,credit:number){
   const m=this.match!
   if(this.ended||m.winner||this.syncing)return 0
   if(this.viewer&&this.armed&&this.offset>16){this.syncViewer();return 0}
   if(this.through===0)return 0
   if(this.armed&&this.banner.textContent){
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
     if(!this.viewer&&m.winner)this.post({type:"ended"})
     if(!this.viewer&&m.frame%100===0&&this.offset<30)this.post({type:'check',at:m.frame/2,hash:m.checksum()})
     if(m.frame%20===0)this.teamList()
     time=Math.max(0,time-.05)
   }
   return Math.min(.05,time)
 }
}
