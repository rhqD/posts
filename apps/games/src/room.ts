import {battlefield} from './scale'
import {Match,colors,Seat,Cmd,RemoteOrders} from './match'

declare const RULESET:string
type Player=Seat & {online:boolean,ready:boolean,resigned:boolean}
type State={started:boolean,code:string,map:string,seats:Player[]}
type Batch=[number,[number,Cmd][]]
const maps:Record<string,string>={grand:'长河群山 · 16×16',highland:'苍原长川 · 32×32',forest:'黑森林 · 32×32',islands:'海岛 · 32×32'}
const elem=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const slotKey=(code:string)=>'river-crown.room.'+code
const base='./play.html?map=grand#online'
const server=['localhost','127.0.0.1'].includes(location.hostname)?'ws://127.0.0.1:8791/play':'wss://battle.renhanquan.com/play'
const url=(map:string,code:string)=>'./play.html?map='+map+'#online='+code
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
 private status=document.createElement('div')
 private log=document.createElement('div')
 private speech=document.createElement('input')
 private chat=document.createElement('form')
 private onStart:(session:RoomLink)=>void
 match?:Match
 get seat(){return this.me}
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
     <div class="joinLine"><input id="inviteCode" maxlength="8" aria-label="房间号" autocapitalize="characters" autocomplete="off" placeholder="8 位房间号"><button id="joinRoom">加入</button></div>
     <p>私人房间支持自由混战、分队和电脑对手。电脑与 Quest 3 可以同场对战。</p></div></section>`
   this.status.className='roomStatus';this.status.role='status';this.log.className='roomLog'
   this.speech.maxLength=100;this.speech.placeholder='房间消息';this.speech.setAttribute('aria-label','房间消息')
   this.chat.append(this.speech,button('发送',()=>{}))
   this.chat.onsubmit=e=>{e.preventDefault();if(this.speech.value.trim())this.post({type:'say',text:this.speech.value});this.speech.value=''}
   this.root.querySelector('section')!.append(this.room,this.status)
   document.body.append(this.root,this.banner)
   const name=elem<HTMLInputElement>('onlineName'),code=elem<HTMLInputElement>('inviteCode')
   code.value=location.hash.match(/^#online=([A-Z0-9]{8})$/)?.[1]||''
   try{name.value=localStorage.getItem('river-crown.nick')||''}catch{}
   const connect=(join:boolean)=>{
     this.code=join?code.value.trim().toUpperCase():''
     if(join&&!/^[A-Z2-9]{8}$/.test(this.code)){this.status.textContent='请输入 8 位房间号';return}
     this.nickname=name.value.trim()||'领主'
     try{localStorage.setItem('river-crown.nick',this.nickname)}catch{}
     if(this.code)this.token=sessionStorage.getItem(slotKey(this.code))||''
     this.connect()
   }
   elem('createRoom').onclick=()=>connect(false);elem('joinRoom').onclick=()=>connect(true)
   code.onkeydown=e=>{if(e.key==='Enter')connect(true)}
   if(code.value&&sessionStorage.getItem(slotKey(code.value)))connect(true)
   else if(code.value)name.focus()
 }
 private post(msg:object){
   if(this.ended||this.socket?.readyState!==1)return false
   this.socket.send(JSON.stringify(msg));return true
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
   ws.onopen=()=>this.post({type:'join',name:this.nickname,code:this.code,token:this.token,version:RULESET,after:this.through})
   ws.onclose=e=>{
     if(this.ended||ws!==this.socket)return
     this.armed=false
     if(e.code===4003||e.code===4008||e.code===4001){this.fail('已离开房间');return}
     if(!this.token){this.message('无法连接游戏服，请稍后重试');return}
     this.message('连接中断，正在重连 · 席位保留 '+(this.state.started?120:25)+' 秒')
     setTimeout(()=>this.connect(),this.delay);this.delay=Math.min(8000,this.delay*1.6)
   }
   ws.onmessage=e=>{
     if(this.ended||ws!==this.socket)return
     const m=JSON.parse(e.data)
     if(Array.isArray(m)){
       if(m[0]!==this.through+1){this.fail('指令序列中断，请刷新重连');return}
       if(m[1].length)this.rows.set(m[0],m[1])
       this.through=m[0];return
     }
     if(m.type==='error'){this.fail(m.text);return}
     if(m.type==='welcome'){
       this.state=m.state;this.me=m.you;this.code=m.state.code;this.token=m.token
       this.pending=m.through;this.delay=700;accepted=true
       sessionStorage.setItem(slotKey(this.code),this.token)
       history.replaceState(null,'','#online='+this.code)
       this.message('');return
     }
     if(!accepted)return
     if(m.type==='replay'){for(const [n,cmds] of m.rows)this.rows.set(n,cmds);return}
     if(m.type==='caught'){
       this.through=this.pending;this.armed=true
       const resuming=!!this.match
       this.update()
       if(resuming)this.post({type:'loaded'})
       return
     }
     if(m.type==='room'){
       this.me=m.you;this.state=m;this.update();return
     }
     if(m.type==='hint')this.message(m.text)
     if(m.type==='say'){
       const line=document.createElement('div')
       line.textContent=(this.state.seats[m.who]?.name||'')+'　'+m.text
       this.log.append(line);if(this.log.childElementCount>25)this.log.firstElementChild!.remove()
       this.log.scrollTop=this.log.scrollHeight
       if(this.match)this.match.blue.tell(line.textContent)
     }
   }
 }
 private update(){
   const s=this.state
   if(s.started){
     if(this.match){this.teamList();return}
     if(s.map!==battlefield){this.ended=true;location.replace(url(s.map,this.code));return}
     try{
       this.match=new Match(s.seats,this.me)
       new RemoteOrders(this.match,c=>{
         if(!this.armed||this.offset>40||this.match!.lost.has(this.me))return false
         return this.post({type:'cmd',c})
       })
       this.onStart(this)
       this.root.remove()
       this.teamList()
       this.message('等待所有玩家进入战场…')
     }catch(e){console.error(e);this.fail('战场载入失败，请刷新页面');return}
     this.post({type:'loaded'})
     return
   }
   const host=this.me===0
   this.root.querySelector('.waiting')?.remove()
   this.room.innerHTML=`<div class="joinLine"><strong id="roomCode"></strong><button id="copyInvite">复制邀请链接</button></div>
     <div class="joinLine"><select aria-label="地图" id="roomMap"></select><button id="addBot">添加电脑</button></div>
     <div id="roomSeats"></div><p>同队共享视野和城门，经济独立。不同队伍互为对手，摧毁各方初始主城获胜。开局后可在原标签页刷新重连。</p>`
   elem('roomCode').textContent='房间 '+this.code+'　·　'+s.seats.length+' / 8'
   elem('copyInvite').onclick=async()=>{
     const invite=new URL(url(s.map,this.code),location.href).href
     try{await navigator.clipboard.writeText(invite);this.message('邀请链接已复制')}
     catch{this.message(invite)}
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
     row.append(name,team,tag)
     if(host&&i!==0)row.append(button('移除',()=>this.post({type:'remove',seat:i})))
     elem('roomSeats').append(row)
   }
   const go=button(host?'开始对战':s.seats[this.me]?.ready?'取消准备':'准备就绪',()=>this.post({type:host?'start':'ready'}))
   go.className='primary';go.id='roomStart'
   this.room.append(this.log,this.chat,go,link('离开房间',base))
 }
 private teamList(){
   const info=elem('onlineSeats')
   if(!info)return
   info.replaceChildren()
   for(const [i,p] of this.state.seats.entries()){
     const line=document.createElement('div')
     line.style.color=colors[i];line.textContent=(i+1)+'　'+p.name+'　·　队伍 '+p.team+'　'+(this.match?.lost.has(i)?'已出局':!p.online?'断线':p.bot?'电脑':i===this.me?'我':'在线')
     info.append(line)
   }
 }
 resign(){this.post({type:'cmd',c:{op:'resign'}})}
 step(before:()=>void,elapsed:number,credit:number){
   const m=this.match!
   if(this.ended||m.winner)return 0
   if(this.through===0)return 0
   if(this.armed&&this.banner.textContent){
     if(this.offset<20)this.message('')
     else this.message('正在追赶对局进度…')
   }
   let time=Math.min(.2,credit+elapsed)
   const start=performance.now()
   while(this.offset>0&&(time>=.05||this.offset>3)&&performance.now()-start<14&&!m.winner){
     before()
     const n=Math.floor(m.frame/2)+1
     if(!(m.frame%2)){
       for(const [id,c] of this.rows.get(n)||[])m.apply(id,c)
       this.rows.delete(n)
     }
     m.tick(.05)
     if(m.winner)this.post({type:"ended"})
     if(m.frame%100===0&&this.offset<30)this.post({type:'check',at:m.frame/2,hash:m.checksum()})
     if(m.frame%20===0)this.teamList()
     time=Math.max(0,time-.05)
   }
   return Math.min(.05,time)
 }
}
