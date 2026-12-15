import {cameraOptions} from './navigation';
import {Duel} from './duel';
import {Valley} from './valley';
import {catalogue,Kind,Settlement} from './settlement';
import {Table,Place} from './table';
import {groundMap,size} from './terrain';
import {el} from './view';
import {water} from './water';

declare const SITE_BUILD:boolean;

// This small living scene has no storage key. It can be opened on a new headset
// without copying a desktop save or mutating the player's own towns.
const places:Place[]=[
 {title:'河谷王城',x:-14.6,z:23.2,width:45,angle:-.26},
 {title:'风车农庄',x:-24.6,z:30.3,width:23,angle:.46},
 {title:'长桥码头',x:-3,z:18.1,width:27,angle:-.63},
 {title:'东岸城堡',x:12.3,z:25.1,width:29,angle:.36}
];
function village(){
 const sim=new Settlement();sim.age=3;sim.time=8;sim.sites[0].level=3;
 sim.stock=[900,950,490,470];
 const add=(k:Kind,x:number,z:number,rotation=0)=>{
   const spec=catalogue[k],b=sim.add(k,x,z,spec.w,spec.d,true);
   b.rotation=rotation;return b
 };
 add('mill',-28,32);const plots=[add('field',-22,33),add('field',-27,37)];
 add('house',-29,23);add('house',-23,16);add('house',-18,16,1);
 add('market',-11,31,1);add('lumber',-34,26);add('dock',-6,19);
 add('watch',-8.5,24.7);add('castle',11,19);
 add('house',8.8,30);add('stable',15.8,31);add('barracks',20.5,24);
 add('watch',4.8,23.4);
 const duel=new Duel(sim,undefined,true);
 duel.red.add('house',6.9,12.9,4.1,3.6,true);
 for(const obj of sim.objects){
   if(obj.building||obj.kind==='fish')continue;
   if(sim.sites.some(b=>b.building&&Math.abs(b.x-obj.x)<b.w/2+1.25&&Math.abs(b.z-obj.z)<b.d/2+1.25)||
     obj.kind==='tree'&&((obj.z>21&&obj.z<34&&obj.x>-28&&obj.x<16)||(obj.x>-16&&obj.x<9&&obj.z>13&&obj.z<21))){
      obj.removed=true;obj.amount=0;obj.fallen=1
   }
 }
 sim.paths.reset(sim.sites);
 sim.collect(sim.units[0],plots[0]);sim.collect(sim.units[1],plots[1]);
 const gold=sim.objects.find(s=>s.kind==='gold'&&!s.removed&&s.x<0&&s.z>20);
 if(gold)sim.collect(sim.units[2],gold);
 const hunter=sim.spawn('worker',-26,26.9);
 const food=sim.objects.find(s=>s.kind==='berry'&&!s.removed&&s.x<0&&s.z>24);
 if(food)sim.collect(hunter,food);
 const guards=[sim.units[3],sim.spawn('knight',-15,26.9),sim.spawn('courser',-14,25.3)];
 sim.orders(guards,{x:13,z:26},undefined,'patrol');
 const infantry=Array.from({length:5},(_,i)=>sim.spawn(i%2?'ranger':'guard',7+i*1.42,23.9));
 sim.orders(infantry,{x:21,z:27},undefined,'patrol');
 const fishing=sim.spawn('fishing',-3,20);
 const shoal=sim.objects.find(s=>s.kind==='fish'&&s.z===12);
 if(shoal)sim.collect(fishing,shoal);
 if(water(1,10))sim.spawn('galley',1,10).angle=-.36;
 sim.spawn('transport',-4,23).angle=.23;
 sim.spawn('worker',-21,27.5);
 return duel
}
// Bake soft shadows for the demonstration's fixed buildings and trees into
// its terrain texture once. Do not allocate an extra per-eye shadow pass.
function shadows(sim:Settlement){
 const c=groundMap.getContext('2d')!,scale=groundMap.width/size;
 c.save();c.setTransform(scale,0,0,scale,groundMap.width*.5,groundMap.height*.5);
 function shade(x:number,z:number,w:number,d:number,a:number,s:number){
   c.save();c.translate(x,z);c.rotate(a);c.scale(w,d);
   const g=c.createRadialGradient(0,0,0,0,0,1);
   g.addColorStop(0,'rgba(23,28,36,'+s+')');g.addColorStop(.57,'rgba(26,28,35,'+s*.69+')');g.addColorStop(1,'rgba(30,34,38,0)');
   c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
 }
 for(const s of sim.objects){
   if(s.removed)continue;
   if(s.building&&s.kind!=='field'){
     shade(s.x,s.z,s.w*.84,s.d*.84,0,.54);
     shade(s.x+1.7,s.z-1.52,s.w*.99,s.d*.56,-.67,.55)
   }else if(s.kind==='tree'){
     const a=sim.treeLayout[s.treeIndex][2];
     shade(s.x,s.z,a*1.95,a*1.95,0,.65);
     shade(s.x+1.3*a,s.z-a,3.5*a,1.6*a,-.64,.54)
   }
 }
 c.restore()
}
function init(){
 const duel=village(),sim=duel.blue,w=new Valley(sim,duel,false,true);
 w.view.silhouettes=cameraOptions().silhouettes;
 shadows(sim);
 const button=el<HTMLButtonElement>('vrButton'),message=el('explain'),nav=el('sites'),canvas=el('world');
 const buttons=places.map(({title},i)=>{
   const b=document.createElement('button');b.innerHTML='<i>0'+(i+1)+'</i>'+title;
   b.onclick=()=>{table.go(i);message.hidden=true};nav.append(b);return b
 });
 const table=new Table(w,places,{
   before(){message.hidden=true;pointer=undefined;previous=0},
   after(){previous=0;table.resize()},
   message(text){el('reason').textContent=text;message.hidden=false},
   elevation(degrees){el('degrees').textContent=degrees+'°'},
   destination(i){buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))}
 },true);
 let previous=0,debt=0,pointer:{id:number,x:number,y:number,rotate:boolean}|undefined;
 el('dismiss').onclick=()=>message.hidden=true;
 el('closer').onclick=()=>table.zoom(.8);el('farther').onclick=()=>table.zoom(1.25);
 el('home').onclick=()=>table.go(0);
 el('elevation').onclick=()=>table.cyclePitch();
 const game=SITE_BUILD?'./play.html':location.protocol==='file:'?'群雄之地.html':'/play';
 if(SITE_BUILD){
   const back=document.createElement('a');back.href='./';back.textContent='‹ 主菜单';
   el('game').before(back)
 }
 el('game').setAttribute('href',game);el('duel').setAttribute('href',game+'#duel');
 table.chart.mount(el('chart'));
 table.go(0,true);table.resize();table.bind(button);
 window.addEventListener('resize',()=>table.resize());
 canvas.oncontextmenu=e=>e.preventDefault();
 canvas.onpointerdown=e=>{
   if(table.active)return;
   message.hidden=true;canvas.setPointerCapture(e.pointerId);
   pointer={id:e.pointerId,x:e.clientX,y:e.clientY,rotate:e.button===2||e.shiftKey}
 };
 canvas.onpointermove=e=>{
   if(!pointer||pointer.id!==e.pointerId)return;
   const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
   const px=table.previewSpan/innerHeight;
   if(pointer.rotate){table.rotate(dx*.006);table.tilt(-dy*.22)}
   else table.pan(-dx*px,-dy*px*table.dragDepth);
   pointer.x=e.clientX;pointer.y=e.clientY
 };
 canvas.onlostpointercapture=()=>pointer=undefined;
 canvas.onwheel=e=>{e.preventDefault();table.zoom(Math.exp(Math.max(-.25,Math.min(.25,e.deltaY*.001))))};
 window.addEventListener('keydown',e=>{
   if(e.key==='Escape')message.hidden=true;
   if(e.key==='Home')table.go(0);
   if(e.code==='KeyY'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey)table.cyclePitch();
   if(e.key>='1'&&e.key<='4')table.go(+e.key-1)
 });
 w.renderer.setAnimationLoop((t,frame)=>{
   if(table.hidden||!frame&&document.hidden){previous=0;return}
   const dt=previous?Math.max(0,Math.min(.12,(t-previous)*.001)):0;previous=t;
   debt+=dt;
   while(debt>=.05){w.beforeStep();duel.tick(.05);debt-=.05}
   table.draw(t,dt,debt*20,frame);el('splash').hidden=true
 })
}
try{init()}catch(error){
 el('splash').textContent='战场未能启动，请检查 WebGL 2 支持并刷新。';console.error(error)
}
