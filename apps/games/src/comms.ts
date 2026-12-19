import {products,names} from './settlement'
import {colors,Match,AllianceAction,Cmd,Relation} from './match'

const el=<K extends keyof HTMLElementTagNameMap>(kind:K,text='')=>{
 const element=document.createElement(kind)
 element.textContent=text
 return element
}
const captions:Record<Relation,string>={self:'我',team:'同队',enemy:'对手',ally:'盟友',invited:'邀请你结盟',offered:'等待答复'}
const labels:Record<AllianceAction,string>={offer:'邀请结盟',accept:'接受',decline:'拒绝',cancel:'撤回',break:'解除盟约'}
const notes:Record<AllianceAction,string>={offer:'发出结盟邀请',accept:'已结盟',decline:'拒绝了结盟邀请',cancel:'撤回了结盟邀请',break:'已解除盟约'}

// Chat stays out of the replay. Only diplomacy travels through the command stream.
export class RoomComms{
 readonly log=el('div')
 readonly form=el('form')
 readonly input=el('input')
 private panel=el('section')
 private list=el('div')
 private alert=el('div')
 private chat=el('button','聊天 ↵')
 private allies=el('button','盟友')
 onHeadset?:(text:string)=>void
 private confirmUntil=0
 private confirmSeat=-1
 private timer=0
 private unread=0
 private match?:Match
 private signature=''
 constructor(private send:(text:string,team?:boolean)=>boolean,private order:(c:Cmd)=>boolean){
   this.log.className='roomLog'
   this.log.setAttribute('role','log')
   this.input.maxLength=100
   this.input.placeholder='房间消息'
   this.input.setAttribute('aria-label','房间消息')
   this.input.autocomplete='off'
   const channel=el('select')
   channel.setAttribute('aria-label','聊天频道')
   channel.append(new Option('全体','all'),new Option('同队','team'))
   channel.onchange=()=>{
     this.input.placeholder=channel.value==='team'?'仅同队可见':'发送给玩家和观众'
     if(this.match)this.panel.querySelector('strong')!.textContent=this.input.placeholder
     this.input.focus()
   }
   channel.onkeydown=e=>e.stopPropagation()
   this.form.append(channel,this.input,el('button','发送'))
   this.form.onsubmit=e=>{
     e.preventDefault()
     const value=this.input.value.trim()
     if(value&&!this.send(value,channel.value==='team')){this.flash('消息未发送，请等待重连');return}
     this.input.value=''
     this.close()
   }
   this.input.onkeydown=e=>{
     e.stopPropagation()
     if(e.isComposing||e.keyCode===229)return
     if(e.key==='Escape'){e.preventDefault();this.close()}
   }
 }
 receive(i:number,name:string,text:string,team=false){
   if(team)name='[同队] '+name
   const row=el('div'),sender=el('b',name)
   sender.style.color=colors[i]
   row.append(sender,document.createTextNode('　'+text))
   this.log.append(row)
   if(this.log.childElementCount>25)this.log.firstElementChild!.remove()
   this.log.scrollTop=this.log.scrollHeight
   if(this.match&&(this.panel.hidden||this.log.hidden)&&(this.match.spectating||i!==this.match.me)){
     this.chat.textContent='聊天 ↵ · '+ ++this.unread
     this.flash(name+'　'+text)
   }
 }
 private flash(text:string){
   if(!this.match)return
   this.onHeadset?.(text)
   this.alert.textContent=text
   this.alert.hidden=false
   clearTimeout(this.timer)
   this.timer=window.setTimeout(()=>this.alert.hidden=true,6000)
 }
 attach(m:Match,clearKeys:()=>void){
   this.match=m
   this.chat.id='chatToggle';this.allies.id='pactToggle'
   for(const b of [this.chat,this.allies]){
     b.className='plate'
     b.setAttribute('aria-expanded','false')
     b.onclick=()=>{clearKeys();this.toggle(b===this.chat)}
   }
   document.getElementById('armyPick')!.after(this.chat)
   if(!m.spectating)this.chat.after(this.allies)
   this.panel.id='battleTalk'
   this.panel.hidden=true
   this.alert.id='talkFlash';this.alert.hidden=true;this.alert.role='status'
   const header=el('div'),close=el('button','×')
   close.setAttribute('aria-label','关闭')
   close.onclick=()=>this.close()
   header.append(el('strong'),close)
   this.list.id='pactList'
   this.input.placeholder='发送给玩家和观众'
   this.input.onfocus=clearKeys
   this.panel.append(header,this.log)
   if(!m.spectating)this.panel.append(this.form,this.list)
   document.getElementById('hud')!.append(this.panel,this.alert)
   document.getElementById('world')!.addEventListener('pointerdown',()=>this.close())
   if(m.spectating)return
   m.onAlliance=(i,j,action)=>{
     if(m.me!==i&&m.me!==j)return
     const other=m.seats[m.me===i?j:i].name
     this.flash(other+' · '+(action==='offer'&&m.me===j?captions.invited:notes[action]))
     this.refresh()
   }
   this.refresh()
 }
 key(e:KeyboardEvent){
   if(!this.match||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return false
   if(e.key==='Escape'&&!this.panel.hidden)this.close()
   else if(e.key==='Enter'&&!(e.target instanceof HTMLButtonElement&&this.panel.contains(e.target))){
     if(!e.repeat)this.toggle(true)
   }else return false
   e.preventDefault()
   return true
 }
 close(){
   if(!this.match)return
   this.input.blur()
   this.panel.hidden=true
   this.list.querySelectorAll('.confirm').forEach(b=>{b.classList.remove('confirm');b.textContent=labels.break})
   for(const b of [this.chat,this.allies])b.setAttribute('aria-expanded','false')
 }
 private toggle(talk:boolean){
   if(!this.panel.hidden&&talk===this.list.hidden){this.close();return}
   this.panel.hidden=false
   this.alert.hidden=true
   this.chat.setAttribute('aria-expanded',String(talk))
   this.allies.setAttribute('aria-expanded',String(!talk))
   this.panel.querySelector('strong')!.textContent=this.match?.spectating?'房间聊天 · 仅可查看':talk?this.form.querySelector('select')?.value==='team'?'仅同队可见':'房间聊天 · 玩家和观众可见':'盟友 · 双方同意后停战'
   this.log.hidden=this.form.hidden=!talk
   this.list.hidden=talk
   if(talk){
     this.unread=0;this.chat.textContent='聊天 ↵'
     if(!this.match?.spectating)this.input.focus()
     this.log.scrollTop=this.log.scrollHeight
   }else this.refresh()
 }
 quickChat(text:string,team=false){
   this.flash(this.send(text,team)?(team?'[同队] ':'已发送 · ')+text:'消息未发送，请等待重连')
 }
 private request(j:number,action:AllianceAction){
   if(!this.order({op:'alliance',target:j,key:action}))this.flash('尚未同步，请稍后再试')
 }
 get hasTeammate(){
   const m=this.match
   return !!m&&m.seats.some((_,i)=>m.relation(m.me,i)==='team'&&!m.lost.has(i))
 }
 pactChoices(give?:(seat:number)=>void){
   const m=this.match!
   const choices=[]
   for(const [j,p] of m.seats.entries()){
     if(j===m.me||m.lost.has(j))continue
     const info=(j+1)+' '+p.name
     if(give&&!m.lost.has(m.me)&&m.friendly(m.me,j))choices.push({
       title:'援助 '+(j+1),info,run:()=>give(j)
     })
     const options=this.options(m,j)
     if(!options.length)choices.push({title:captions[m.relation(m.me,j)],info,run:()=>this.flash(info)})
     for(const action of options){
       const confirm=action==='break'&&this.confirmSeat===j&&this.confirmUntil>performance.now()
       choices.push({title:confirm?'确认解盟':labels[action],info,run:()=>{
         if(action==='break'&&!confirm){
           this.confirmUntil=performance.now()+3500;this.confirmSeat=j;return
         }
         this.confirmSeat=-1
         this.request(j,action)
       }})
     }
   }
   return choices
 }
 aidChoices(j:number){
   const m=this.match!
   if(m.lost.has(j)||m.lost.has(m.me)||!m.friendly(m.me,j))return []
   return names.map((name,k)=>({
     title:'赠送 50 '+name,info:(j+1)+' '+m.seats[j].name,
     run:()=>{if(!this.order({op:'tribute',target:j,key:products[k]}))this.flash('尚未同步，请稍后再试')}
   }))
 }
 private options(m:Match,j:number){
   return (Object.keys(labels) as AllianceAction[]).filter(action=>m.canAlly(m.me,j,action))
 }
 refresh(){
   const m=this.match
   if(!m||m.spectating)return
   const states=m.seats.map((_,j)=>m.lost.has(j)?'out':m.relation(m.me,j))
   const key=states.join('/')
   if(this.signature===key)return
   this.signature=key
   const count=states.filter(s=>s==='invited').length
   this.allies.textContent='盟友'+(count?' · '+count:'')
   this.allies.classList.toggle('pending',count>0)
   this.list.replaceChildren()
   for(const [j,p] of m.seats.entries()){
     if(j===m.me)continue
     const row=el('div'),name=el('b',(j+1)+'　'+p.name),rel=states[j]
     name.style.color=colors[j]
     const sub=el('small',rel==='out'?'已出局':captions[rel]+(p.bot?' · 电脑':''))
     row.dataset.player=String(j+1)
     const details=el('div')
     details.append(name,sub);row.append(details)
     if((rel==='team'||rel==='ally')&&!m.lost.has(m.me)){
       const goods=el('select')
       goods.setAttribute('aria-label','援助物资')
       names.forEach((name,k)=>goods.add(new Option(name,products[k])))
       const give=el('button','赠送 50')
       give.onclick=()=>{if(!this.order({op:'tribute',target:j,key:goods.value}))this.flash('尚未同步，请稍后再试')}
       row.append(goods,give)
     }
     for(const action of this.options(m,j)){
       const button=el('button',labels[action])
       button.dataset.alliance=action
       button.onclick=()=>{
         if(action==='break'&&!button.classList.contains('confirm')){
           button.textContent='确认解盟'
           button.classList.add('confirm')
           window.setTimeout(()=>{button.textContent=labels[action];button.classList.remove('confirm')},3500)
           return
         }
         this.request(j,action)
       }
       row.append(button)
     }
     this.list.append(row)
   }
   this.list.append(el('p','盟友互不攻击，双方共享当前视野，解盟后停止共享。只有同队才共享城门和胜利。'))
 }
}
