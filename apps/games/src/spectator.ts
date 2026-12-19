import {colors,Match} from './match'
import {ages} from './progression'
import {civilian} from './roster'
import {el,View} from './view'

// The observed seat drives only the camera and ledger. The replay always uses
// the original player indices and a separate, fully visible display mask.
export function spectator(match:Match,view:View){
 document.body.classList.add('spectating')
 const bar=document.createElement('section')
 bar.id='spectators';bar.className='plate'
 bar.setAttribute('aria-label','观战视角')
 bar.innerHTML='<div class="watchTitle"><b>观战 · 延迟约 2.5 秒</b><span>点选领主或按 1–8 定位主城</span></div><div class="watchSeats"></div>'
 const list=bar.lastElementChild as HTMLElement
 el('hud').append(bar)
 let selected=0,auto=false,nextFocus=0
 const direct=document.createElement('button')
 direct.id='watchAction';direct.textContent='跟随交战'
 direct.setAttribute('aria-pressed','false')
 direct.onclick=()=>{auto=!auto;direct.setAttribute('aria-pressed',String(auto));nextFocus=0}
 bar.querySelector('.watchTitle')!.append(direct)
 function action(){
   if(!auto||match.frame<nextFocus)return
   nextFocus=match.frame+30
   const clusters=new Map<string,{x:number,z:number,count:number}>()
   for(const s of match.players)for(const u of s.units){
     if(u.shelter||s.time-(u.flash??-10)>2&&s.time-(u.strike??-10)>2)continue
     const key=Math.floor(u.x/18)+'/'+Math.floor(u.z/18)
     const at=clusters.get(key)??{x:0,z:0,count:0}
     at.x+=u.x;at.z+=u.z;at.count++;clusters.set(key,at)
   }
   const top=[...clusters.values()].sort((a,b)=>b.count-a.count)[0]
   if(top&&top.count>=2){view.center(top.x/top.count,top.z/top.count);nextFocus=match.frame+140}
 }
 const buttons=match.seats.map((s,i)=>{
   const b=document.createElement('button')
   b.dataset.watchSeat=String(i+1)
   b.style.setProperty('--seat',colors[i])
   b.innerHTML='<strong></strong><small></small>'
   b.firstElementChild!.textContent=(i+1)+'　'+s.name
   b.title='队伍 '+s.team+' · '+s.name
   b.onclick=()=>focus(i)
   list.append(b)
   return b
 })
 const head=document.querySelector<HTMLElement>('.sub')!
 function refresh(){
   action()
   const side=match.players[selected]
   const clock=Math.floor(match.frame/20)
   el('clock').textContent=String(Math.floor(clock/60)).padStart(2,'0')+':'+String(clock%60).padStart(2,'0')
   head.style.color=colors[selected]
   head.firstChild!.textContent='观战 · 领主 '+(selected+1)+' '
   el('ageName').textContent=ages[side.age]
   side.stock.forEach((n,i)=>el('r'+i).textContent=String(n))
   el('r4').textContent=side.units.length+' / '+side.capacity
   el('mission').textContent='队伍 '+side.team+' · '+(match.lost.has(selected)?'已出局':'军队 '+side.active.filter(u=>!civilian(u.role)).length+' · 建筑 '+side.buildings.length)
   buttons.forEach((b,i)=>{
     const p=match.players[i]
     b.setAttribute('aria-pressed',String(i===selected))
     b.lastElementChild!.textContent=match.lost.has(i)?'已出局':ages[p.age]+' · '+p.units.length+' 人'+' · ⚔ '+p.events.kills
   })
 }
 function focus(i=selected,center=true){
   if(!buttons[i])return
   selected=i
   if(center){auto=false;direct.setAttribute('aria-pressed','false');view.inspect(match.players[i].capital!)}
   refresh()
   buttons[i].scrollIntoView({block:'nearest',inline:'nearest'})
 }
 el('guide').title='观战帮助'
 el('resetView').onclick=()=>focus()
 const help=el<HTMLDialogElement>('helpBox')
 help.innerHTML='<h2>观战 · 延迟约 2.5 秒</h2><p>观众可查看全部队伍的战场。上方资源与人口属于当前关注的领主。点击下方领主或按数字键 1–8 定位主城，点击单位或建筑切换数据。</p><p>拖动战场或按 WASD 移动，滚轮缩放。按 M 打开全图，Home 返回关注的主城。按 N 查看队伍与退出观战。</p><button class="primary">返回战场</button>'
 help.querySelector('button')!.onclick=()=>help.close()
 refresh()
 return {focus,refresh}
}
