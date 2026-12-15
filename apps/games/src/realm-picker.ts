import {civilization,packs,Pack,textOf} from './civilizations'
const key='river-crown.civilization'
export function preferred():Pack{
 try{return civilization(localStorage.getItem(key)??'')??packs[0]}catch{return packs[0]}
}
export function remember(p:Pack){
 try{localStorage.setItem(key,p.id)}catch{}
}
function banner(p:Pack){
 return '<svg viewBox="0 0 48 56" aria-hidden="true"><path fill="'+p.color+'" stroke="#deb974" stroke-width="1.8" d="M4 4H44V44L24 53 4 44Z"/><path fill="none" stroke="#fff1ba99" d="M7 7H41V42L24 49 7 42Z"/><text x="24" y="35" text-anchor="middle" fill="#ffe7ac" font-family="Songti SC,SimSun,serif" font-size="28" font-weight="700">'+(textOf(p).seal)+'</text></svg>'
}
export function realmButton(p:Pack,choose:(pack:Pack)=>void|boolean,inGame=false){
 const b=document.createElement('button')
 b.className='realmButton'
 function update(){
   b.innerHTML=banner(p)+'<span><small>'+('新局势力')+'</small><strong>'+textOf(p).name+'</strong></span><span class="realmChoose">'+'选择势力'+'  ›</span>'
 }
 update()
 b.onclick=()=>{
   const d=document.createElement('dialog')
   d.className=packs.length>4?'realmPicker expanded':'realmPicker';d.setAttribute('aria-label','选择势力')
   d.innerHTML='<button class="realmClose" aria-label="关闭">×</button><div class="period">公元 1206 年 · 群雄并立</div><h2>选择势力</h2><p></p><div class="realmCards"></div><div class="interpretation">取材于十三世纪初，建筑、专属兵种和加成为游戏设定。</div>'
   d.querySelector('p')!.textContent=inGame?'更换势力会重新开局，确认后才会替换进度。':'新对局使用所选势力，已有存档保留原选择。'
   d.querySelector('button')!.onclick=()=>d.close()
   for(const item of packs){
     const c=document.createElement('button'),t=textOf(item)
     if(item.author)c.title=item.author;
     c.dataset.realm=item.id;c.setAttribute('aria-pressed',String(item.id===p.id))
     c.innerHTML='<header>'+banner(item)+'<span><strong>'+t.name+'</strong><small>'+t.place+' · '+t.focus+'</small></span></header>'+
       '<span>'+t.description+'</span><small class="trait">'+t.trait+'</small><span class="signature">'+t.unit+'</span><small>'+t.detail+'</small>'
     c.onclick=()=>{if(choose(item)===false)return;d.close();p=item;update()}
     d.querySelector('.realmCards')!.append(c)
   }
   document.body.append(d);d.onclose=()=>d.remove();d.showModal()
   d.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({preventScroll:true})
 }
 return b
}
