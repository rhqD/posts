import {colors} from './match';
import {Valley} from './valley';
import {spine} from './geography';
import {islands,forestMap,west,region,gridWidth,huge,chunks,boundary} from './scale';
import {el} from './view';
import {river} from './map';

// The atlas is a distant view of the live world. Picking and orders use the same camera.
export function atlas(land:Valley,toggle:()=>void,watching=false){
 const v=land.view;
 el('mapLink').parentElement!.insertAdjacentHTML('afterbegin',`<button id="atlasToggle" class="plate">${region} · 全图　M</button>`);
 el('hud').insertAdjacentHTML('beforeend',`
  <section id="atlas"><canvas id="positions"></canvas>
    <div class="atlasName"><small>群 雄 之 地　 ◆　 ${land.sim.players?'多人对战':land.duel?'人机对战':'自由建设'}</small>
    <h2>${region}</h2><div class="atlasScale">${boundary*2} × ${boundary*2}　<span>${chunks} × ${chunks} 区块</span></div>
      <button class="plate" id="atlasMaps">选择地图　N</button>
      ${islands?'<p>建造船坞和运输船，运兵登陆</p>':forestMap?'<p>守住林口，也可伐木开路</p>':''}</div>
    <div class="wind"><b>北</b><svg viewBox="-50 -50 100 100">
     <circle r="32"/><circle r="29"/><circle r="19" stroke-dasharray="1 4"/>
     <path d="M-22-22 0-9 22-22 9 0 22 22 0 9-22 22-9 0Z"/>
     <path fill="#142d31" d="M0-46 7-7 44 0 7 7 0 44-7 7-44 0-7-7Z"/>
     <path fill="currentColor" d="M0-46V0L-7-7ZM44 0H0L7-7ZM0 44V0L7 7ZM-44 0H0L-7 7Z"/><circle r="3" fill="#152626"/>
    </svg></div>
    <div class="atlasHint"><span>单击拉近　·　右键调兵</span><button class="plate" id="atlasHome"><svg><use href="#home"/></svg>返回主城　M</button></div>
  </section>`);
 el('atlasToggle').onclick=el('atlasHome').onclick=toggle;
 const places:[number,number,string][]=islands?[
   [(land.sim.capital??west).x,(land.sim.capital??west).z,'我方主城'],[-225,-83,'白 帆 岬'],[0,-158,'北 礁 岛'],[0,0,'金 潮 岛'],[0,158,'南 礁 岛'],[225,83,'椰 风 湾']
 ]:forestMap?[
   [(land.sim.capital??west).x,(land.sim.capital??west).z,'我方主城'],[-247,-208,'灰 雁 湖'],[247,208,'苔 镜 湖'],[spine(-202),-202,'北 松 隘'],[0,0,'鹿 鸣 关'],[spine(202),202,'南 杉 口'],[-237,-28,'暮 影 林'],[237,28,'银 枞 林']
 ]:huge?[[(land.sim.capital??west).x,(land.sim.capital??west).z,'我方主城'],[-244,-272,'霜 松 岭'],[-234,-182,'苍镜湖'],[-310,62,'鹭泽'],[-132,284,'绿湾'],[river(-34),-34,'长 川 渡'],[190,-193,'金 风 原'],[232,124,'琥珀湖'],[191,307,'赤 岩 丘 陵'],[146,-292,'雁归湖']]:[[(land.sim.capital??west).x,(land.sim.capital??west).z,'我方主城'],[-122,-136,'霜 松 岭'],[-117,-91,'苍镜湖'],[river(-17),-17,'长 河 渡'],[102,-88,'金 风 原'],[116,62,'琥珀湖'],[-66,142,'绿湾'],[82,140,'赤 岩 丘 陵']];
 if(watching){
   el('atlas').querySelector('.atlasHint span')!.textContent='单击拉近 · 数字键定位领主'
   el('atlas').querySelector('.atlasName small')!.textContent='群 雄 之 地　 ◆　 实时观战'
   el('atlas').querySelector('.atlasName p')?.remove()
   places.shift()
   for(const side of land.sim.players!){
     const seat=side.owner!+1
     places.splice(seat-1,0,[side.capital!.x,side.capital!.z,'领主 '+seat])
   }
 }
 const markers=places.map(([x,z,text],i)=>{
   const node=document.createElement('div');node.className=i?'place':'place seat';node.textContent=text;
   if(watching&&i<land.sim.players!.length){
     node.className='place seat';node.style.color=colors[i]
   }
   el('atlas').append(node);return {x,z,node}
 });
 const compass=el('atlas').querySelector<HTMLElement>('.wind')!;
 const surface=el<HTMLCanvasElement>('positions'),ctx=surface.getContext('2d')!;
 function drawPositions(){
   if(surface.width!==innerWidth||surface.height!==innerHeight){surface.width=innerWidth;surface.height=innerHeight}
   ctx.clearRect(0,0,innerWidth,innerHeight);
   if(v.distance<315)return;
   const own=land.sim.active,scout=own.find(u=>land.selected.has(u.id)&&u.route.length);
   // One representative route for the selected formation keeps packed columns readable.
   if(scout){
     const start=land.point(scout),route=scout.route;
     ctx.beginPath();ctx.moveTo(start.x,start.z);
     for(let j=route.length-1;j>=0;j=j?Math.max(0,j-6):-1){
       const k=route[j],p=land.point({x:(k%gridWidth-gridWidth/2)*.5,z:(Math.floor(k/gridWidth)-gridWidth/2)*.5});
       ctx.lineTo(p.x,p.z)
     }
     ctx.lineWidth=4;ctx.strokeStyle='#102231ac';ctx.stroke();
     ctx.lineWidth=2;ctx.strokeStyle='#ffebad';ctx.setLineDash([6,5]);ctx.stroke();ctx.setLineDash([])
   }
   ctx.lineWidth=1.5;ctx.strokeStyle='#09233b';
   for(const u of land.duel?[...land.duel.otherUnits.filter(u=>!u.shelter),...own]:own){
     if(u.enemy&&!land.duel?.visible(u))continue;
     const p=land.point(u),selected=land.selected.has(u.id);
     ctx.fillStyle=u.owner!==undefined?colors[u.owner]:u.enemy?'#ff563f':selected?'#ffeb88':'#7fd6ff';
     ctx.beginPath();ctx.arc(p.x,p.z,selected?3.6:2.9,0,Math.PI*2);ctx.fill();ctx.stroke()
   }
 }
 let shown=false;
 return ()=>{
   if(shown!==v.wide){
     shown=v.wide;document.body.classList.toggle('atlas',shown)
   }
   if(!shown)return;
   drawPositions();
   compass.style.transform='rotate('+(-v.az)+'rad)';
   for(const p of markers){
     const landmark=islands&&p.x===0||forestMap&&Math.abs(p.x)<40;
     const pt=land.point(p);
     p.node.hidden=v.distance<315||!pt.visible||!!land.duel&&!landmark&&!land.duel.visible(p);
     if(!p.node.hidden)p.node.style.transform='translate('+Math.round(pt.x)+'px,'+Math.round(pt.z)+'px) translate(-50%,-50%)'
   }
 }
}
