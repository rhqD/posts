import type {Recon} from './recon'
import {health,maximum} from './duel'
import {Settlement,Point,Site,Person,roster,names} from './settlement'

const labels={formation:'部队脱节',unreachable:'目标不可达',ping:'队伍标记',capital:'主城遇袭',building:'建筑受袭',workers:'经济单位遇袭',incursion:'敌军逼近主城',battle:'部队交战'}
export function battleHud(sim:Settlement,hud:HTMLElement,caption:(u:Person)=>string,sound:()=>void,
 center:(p:Point)=>void,select:(s:Site)=>void,recall:(g:Person[],center:boolean)=>void,recon?:Recon){
 const make=(id:string)=>{
   const node=document.createElement('div')
   node.id=id;hud.append(node);return node
 }
 const alarms=make('alarmList'),groups=make('groupList'),idle=make('productionIdle')
 const tally=recon?document.createElement('span'):undefined
 if(tally){
   tally.id='scoreLive'
   tally.title='仅统计视野内确认的击杀与摧毁'
   document.getElementById('mini')!.parentElement!.append(tally)
 }
 const prod=document.createElement('button')
 idle.append(prod);prod.title='定位空闲军事建筑'
 const factories=()=>sim.buildings.filter(b=>b.progress===1&&!b.queue&&!b.upgrade&&b.kind!=='hall'&&roster(b.kind))
 let factory=0
 prod.onclick=()=>{const list=factories();if(list.length)select(list[factory++%list.length])}
 const members=(n:number)=>sim.active.filter(u=>sim.groups[n]?.includes(u.id))
 const buttons=new Map<number,HTMLButtonElement>()
 let lastId=0,ring=-10,lastUpdate=-1
 let key=''
 const samples:{time:number;stock:number[];delivered:number[]}[]=[]
 function update(){
   const t=sim.time
   if(performance.now()-lastUpdate<220&&lastUpdate>0)return
   lastUpdate=performance.now()
   if(tally){
     const {kills,razed}=sim.events.battle()
     const score='击杀 '+kills+' · 拆毁 '+razed
     if(tally.textContent!==score)tally.textContent=score
   }
   const recent=sim.events.recent(t).slice(0,3)
   if(recent.some(a=>a.id>lastId&&a.level>=3)&&t-ring>1.4){ring=t;sound()}
   lastId=sim.events.sequence
   const next=recent.map(a=>a.id).join('/')
   if(next!==key){
     key=next;alarms.replaceChildren()
     for(const a of recent){
       const b=document.createElement('button')
       b.className=a.level>=4?'critical':''
       b.textContent='◆  '+labels[a.kind]+'   ↗'
       b.title='点击定位 · Z 查看重要警报'
       b.onclick=()=>center(a)
       alarms.append(b)
     }
   }
   for(const n of [1,2,3,4,5,6,7,8,9,0]){
     const g=sim.groups[n]?.length?members(n):[]
     let b=buttons.get(n)
     if(!g.length){if(b){b.remove();buttons.delete(n)}continue}
     if(!b){
       b=document.createElement('button');b.style.order=String(n||10)
       b.onclick=e=>recall(members(n),e.detail>1)
       b.oncontextmenu=e=>{
         e.preventDefault()
         const input=document.createElement('input')
         input.maxLength=12;input.placeholder='编队名称';input.value=sim.groupNames[n]||''
         input.setAttribute('aria-label',input.placeholder)
         b!.hidden=true;b!.before(input);input.style.order=b!.style.order
         input.onkeydown=ev=>{
           ev.stopPropagation()
           if(ev.isComposing)return
           if(ev.key==='Escape')input.value=sim.groupNames[n]||''
           if(ev.key==='Enter'||ev.key==='Escape'){ev.preventDefault();input.blur()}
         }
         input.onblur=()=>{
           const name=input.value.trim()
           if(name&&sim.groups[n]?.length)sim.groupNames[n]=name
           else delete sim.groupNames[n]
           input.remove();b!.hidden=false;lastUpdate=-1
         }
         input.focus();input.select()
       }
       buttons.set(n,b);groups.append(b)
     }
     const pct=Math.round(100*g.reduce((s,u)=>s+health(u),0)/g.reduce((s,u)=>s+maximum(u),0))
     const fight=g.some(u=>t-(u.flash??-10)<3||t-(u.strike??-10)<2)
     const near=recon?.nearby(g)
     const contact=near?' 敌 '+near:''
     const text=n+contact+(sim.groupNames[n]?' '+sim.groupNames[n]:'')+'　'+g.length+'/'+sim.groups[n].length+'　'+(fight?'交战中':caption(g[0]))
     if(b.textContent!==text)b.textContent=text
     b.style.setProperty('--life',pct+'%')
     b.title=text+(near?' · 25 范围内可见敌军':'')+' · 点击选择 · 双击定位 · 右键命名'
     b.classList.toggle('fighting',fight)
   }
   const count=factories().length
   prod.hidden=!count;prod.textContent='待命生产建筑 '+count
   const pop=document.getElementById('r4')!
   pop.closest('.good')!.classList.toggle('nearLimit',sim.units.length+sim.reserved>=sim.capacity-1)
   if(!samples.length||t-samples[samples.length-1].time>=1){
     samples.push({time:t,stock:sim.stock.slice(),delivered:sim.delivered.slice()})
     while(samples.length>1&&samples[1].time<t-60)samples.shift()
     const old=samples[0],span=Math.round(t-old.time)
     for(let i=0;i<4;i++){
       const income=sim.delivered[i]-old.delivered[i],net=sim.stock[i]-old.stock[i]
       const spanEl=document.getElementById('r'+i)!.closest<HTMLElement>('.good')!
       spanEl.title=names[i]+' · '+span+' 秒 · 交付 +'+income+' · 净变化 '+(net>0?'+':'')+net
     }
   }
 }
 return {update,jump(){
   const recent=sim.events.recent(sim.time,60)
   if(recent.length)center(recent[0])
 }}
}

export const reportRows=(players:Settlement[])=>players.map((s,i)=>[
 i+1,s.age,s.delivered.reduce((a,b)=>a+b,0),s.events.kills,s.events.lost,s.events.razed,s.learned.size])
export function reportHtml(rows:number[][]){
 if(!Array.isArray(rows)||rows.length>8||!rows.every(r=>Array.isArray(r)&&r.length===7&&r.every(Number.isSafeInteger)))return ''
 return '<table class="battleReport"><thead><tr>'+['席位','时代','交付','击杀','损失','拆毁','科技'].map(a=>'<th>'+a+'</th>').join('')+
   '</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(n=>'<td>'+n+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
}
