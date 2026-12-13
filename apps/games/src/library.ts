import {battlefield,storageKey} from './scale';
import {el} from './view';
declare const MAP_IMAGES:Record<string,string>;

const largeMaps=[
 ['forest','黑森林','密林隘口','三条林道贯穿松林。扼守林口，也可派农民伐木，另辟道路。'],
 ['islands','海岛','跨海登陆','两座主岛隔海相望。右击目标岛的陆地，部队会自动搭船，在中立岛换乘。'],
 ['highland','苍原长川','河谷会战','十六座桥连通两岸。沿河布防，或从远处的桥梁绕到敌后。']
];
export function mapLibrary(skirmish:boolean,open:(d:HTMLDialogElement)=>void,change:(map:string,duel:boolean)=>void){
 el('hud').insertAdjacentHTML('beforeend',`
   <dialog class="plate" id="mapLibrary" aria-labelledby="libraryTitle">
     <button class="x" title="关闭"><svg><use href="#close"/></svg></button>
     <h2 id="libraryTitle">选择地图</h2>
     <div class="tabs"><button data-game="town">自由建设</button><button data-game="duel">人机对战</button></div>
     <div class="mapChoices">
       ${largeMaps.map(([id,title,type,desc])=>`
         <button class="mapChoice" data-map="${id}">
           <img src="${MAP_IMAGES[id]}" alt="${title}地形图">
           <span class="mapCaption"><strong>${title}</strong><small>${type}</small></span>
           <span class="mapStory">${desc}</span>
           <span class="mapFoot">32 × 32 区块<b></b></span>
         </button>`).join('')}
     </div>
     <div class="otherMaps"><button data-map="valley">翠河谷地　4 × 4 <b></b></button>
       <button data-map="grand">长河群山　16 × 16 <b></b></button></div>
     <div class="mapNote">切换前自动保存。每张地图的自由建设和人机对战进度分别保留。</div>
   </dialog>`);
 const dialog=el<HTMLDialogElement>('mapLibrary');
 const modes=dialog.querySelectorAll<HTMLButtonElement>('[data-game]');
 const cards=dialog.querySelectorAll<HTMLButtonElement>('[data-map]');
 let duel=skirmish;
 function update(value:boolean){
   duel=value;
   for(const b of modes){
     const on=(b.dataset.game==='duel')===duel;
     b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))
   }
   for(const b of cards){
     const map=b.dataset.map!,active=map===battlefield&&duel===skirmish;
     let saved=false;
     try{saved=!!localStorage.getItem(storageKey(map,duel))}catch{}
     b.classList.toggle('current',active);
     b.querySelector('b')!.textContent=active?'当前对局':saved?'继续 ›':'进入 ›'
   }
 }
 for(const b of modes)b.onclick=()=>update(b.dataset.game==='duel');
 for(const b of cards)b.onclick=()=>{
   const map=b.dataset.map!;
   if(map===battlefield&&skirmish===duel)dialog.close();
   else change(map,duel)
 };
 dialog.querySelector<HTMLButtonElement>('.x')!.onclick=()=>dialog.close();
 const show=()=>{update(skirmish);open(dialog)};
 el('mapLink').onclick=el('prefsMaps').onclick=show;
 const atlasButton=document.getElementById('atlasMaps');
 if(atlasButton)atlasButton.onclick=show;
 return {dialog,show}
}
