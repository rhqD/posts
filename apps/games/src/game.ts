import {cameraOptions} from './navigation';
import {RoomLink} from './room';
declare const SITE_BUILD:boolean;
import {colony,returnLink} from './colony';
import * as T from 'three';
import {terrain,greenery} from './terrain';
import {towns} from './towns';
import {lightPass} from './light';
import {time} from './mesh';
import {View,canvas,el} from './view';
import {Army} from './army';
import {Stats} from './metrics';
import {Mode,STRIDE,STEP} from './sim';
import {camps,clamp} from './map';
declare const WORKER_SOURCE:string;
const splash=el('splash'),world=canvas('world');
function fail(reason:string){
 splash.hidden=false;splash.querySelector('span')!.textContent=reason;
}
function main(){
 const worker=new Worker(URL.createObjectURL(new Blob([WORKER_SOURCE],{type:'text/javascript'})));
 worker.onerror=()=>fail('无法加载演练线程，请使用新版 Chrome 或 Safari 打开。');
 const scene=new T.Scene();
 const renderer=new T.WebGLRenderer({canvas:world,antialias:true,stencil:true,powerPreference:'high-performance'});
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
 scene.background=new T.Color(0xc5d2d9);
 scene.fog=new T.Fog(0xbfcace,65,158);
 const sun=new T.DirectionalLight(0xffe4b9,3.15);
 scene.add(new T.HemisphereLight(0xd5e4ff,0x968775,1.42),sun,sun.target);
 sun.castShadow=true;sun.shadow.bias=-.00024;sun.shadow.normalBias=.031;sun.shadow.radius=2;
 const sunshine=new T.Vector3(-67,65,36);
 terrain(scene);
 const treeLOD=greenery(scene),townTick=towns(scene),army=new Army(scene,cameraOptions().silhouettes),view=new View(),stats=new Stats(renderer,army);
 const render=lightPass(renderer);
 const camera=view.perspective,help=el<HTMLDialogElement>('helpBox'),slider=el<HTMLInputElement>('troops');
 let rate=1,paused=false,count=800,quality=2,version=0,loaded=false,show=0,mode:Mode='patrol',anim=0;
 let last=0,ticks=0;
 function resize(){
   camera.aspect=innerWidth/innerHeight;camera.fov=camera.aspect>=1.45?34:Math.min(67,34*Math.pow(1.45/camera.aspect,.67));camera.updateProjectionMatrix();
   const ratio=Math.min(devicePixelRatio,[.72,1,1.75][quality],Math.sqrt([1.15,2.08,3.91][quality]*1e6/(innerWidth*innerHeight)));
   renderer.setPixelRatio(ratio);renderer.setSize(innerWidth,innerHeight,false);stats.cancel();
 }
 function setQuality(q:number){
   quality=q;
   const n=[1024,1536,3072][q];
   if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
   sun.shadow.mapSize.set(n,n);
   sun.castShadow=q!==0;renderer.shadowMap.enabled=q!==0;
   for(const btn of document.querySelectorAll<HTMLElement>('[data-q]'))btn.classList.toggle('on',+btn.dataset.q! === q);
   resize();
 }
 window.addEventListener('resize',resize);
 setQuality(quality);
 function notice(msg:string){
   el('notice').textContent=msg;el('notice').hidden=false;clearTimeout(show);
   show=window.setTimeout(()=>el('notice').hidden=true,1800)
 }
 const initial=el('guideLine').innerHTML;
 function selection(){
   el('guideLine').classList.toggle('picked',!!army.selected.size);
   el('guideLine').innerHTML=army.selected.size?'已选 '+army.selected.size+' 人 <em>·</em> 右键指定目标 <em>·</em> Esc 取消':initial;
 }
 function clear(){army.selected.clear();selection()}
 function status(){
   const p=paused||document.hidden||help.open;
   el('freeze').title=paused?'继续演练（空格）':'暂停（空格）';
   worker.postMessage({type:'speed',paused:p,rate});
   el('freeze').querySelector('use')!.setAttribute('href',paused?'#play':'#pause');
   el('speed').textContent=rate+'×';
   stats.cancel();view.keys.clear()
 }
 function reset(m:Mode,home=true){
   stats.cancel();clear();mode=m;loaded=false;view.tracking=-1;
   const adjustWide=m==='battle'&&Math.abs(view.zoom-(36+view.battleSize*.0325))<.2;
   view.battleSize=count;
   if(home)view.home(m);else if(adjustWide)view.zoom=36+count*.0325;
   for(const btn of document.querySelectorAll<HTMLElement>('[data-mode]'))btn.classList.toggle('on',btn.dataset.mode===m);
   el('score').hidden=mode!=='battle';el('score').innerHTML='';
   worker.postMessage({type:'reset',mode,count,version:++version});
   status()
 }
 worker.onmessage=({data:d})=>{
   if(d.version!==version)return;
   army.update(d.data,rate,!loaded);
   loaded=true;ticks=d.ticks;
   stats.sim=d.ms;
   const sec=Math.floor(ticks*STEP);
   el('clock').textContent=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');
   if(mode==='battle'&&(!el('score').childElementCount||ticks%4===0)){
     el('score').innerHTML=camps.map((c,i)=>'<span style="color:'+c.light+'">'+c.name.slice(0,2)+'<b>'+d.points[i]+'</b></span>').join('')
   }
 };
 function switchPause(){paused=!paused;status();notice(paused?'已暂停 · 空格继续':'继续演练')}
 function speed(){rate=rate===2?.5:rate*2;status()}
 function guide(){help.showModal();status()}
 help.onclose=()=>status();
 help.querySelectorAll('button').forEach(b=>b.onclick=()=>help.close());
 const home=()=>view.home(mode);
 const full=async()=>{
   try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
   catch{notice('浏览器暂不支持全屏，请使用系统全屏快捷键')}
 }
 el('guide').onclick=guide;el('screen').onclick=full;
 el('resetView').onclick=home;el('restart').onclick=()=>reset(mode);el('freeze').onclick=switchPause;el('speed').onclick=speed;
 document.querySelectorAll<HTMLElement>('[data-q]').forEach(b=>b.onclick=()=>{if(+b.dataset.q! !==quality)setQuality(+b.dataset.q!)});
 document.querySelectorAll<HTMLElement>('[data-mode]').forEach(b=>b.onclick=()=>reset(b.dataset.mode as Mode));
 let sliderTimer=0;
 function troops(){
   clearTimeout(sliderTimer);if(count===+slider.value)return;
   count=+slider.value;reset(mode,false)
 }
 function updateCount(){
   el('count').textContent=slider.value;slider.style.setProperty('--fill',((+slider.value-100)/9)+'%');
   clearTimeout(sliderTimer);sliderTimer=window.setTimeout(troops,130);
 }
 slider.value='800';slider.oninput=updateCount;slider.onchange=troops;
 world.oncontextmenu=e=>e.preventDefault();
 world.onwheel=e=>{
   e.preventDefault();
   view.zoom*=Math.exp(clamp(e.deltaY*(e.deltaMode===1?.032:e.ctrlKey?.009:.00135),-.41,.41));
 };
 let pointer:{x:number,z:number,lx:number,lz:number,btn:number,drag:boolean,id:number}|null=null;
 const box=el('selectBox');
 world.onpointerdown=e=>{
   if(pointer)return;
   world.setPointerCapture(e.pointerId);world.focus();el('details').hidden=true;
   pointer={x:e.clientX,z:e.clientY,lx:e.clientX,lz:e.clientY,btn:e.ctrlKey?2:e.button,drag:false,id:e.pointerId};
 }
 world.onpointermove=e=>{
   if(!pointer||pointer.id!==e.pointerId)return;
   const p=pointer,x=e.clientX,z=e.clientY;
   if(!p.drag&&Math.hypot(x-p.x,z-p.z)<5)return;p.drag=true;
   if(p.btn===1||e.altKey){
     const k=view.distance*.62/innerHeight;
     view.pan((p.lx-x)*k,(p.lz-z)*k/Math.sin(view.pitch))
   }else if(p.btn===2){
     view.yaw+=(p.lx-x)*.007;view.angle+=(z-p.lz)*.005;
   }else{
     box.hidden=false;
     Object.assign(box.style,{left:Math.min(p.x,x)+'px',top:Math.min(p.z,z)+'px',width:Math.abs(x-p.x)+'px',height:Math.abs(z-p.z)+'px'})
   }
   p.lx=x;p.lz=z;
 }
 const proj=new T.Vector3();let ping=0;
 function order(x:number,z:number){
   if(!army.selected.size){notice('先用左键选中要移动的部队');return}
   const dest=view.ground(x,z);
   worker.postMessage({type:'move',ids:[...army.selected],x:dest.x,z:dest.z});
   const flag=el('marker');flag.hidden=false;flag.style.left=x+'px';flag.style.top=z+'px';
   clearTimeout(ping);ping=window.setTimeout(()=>flag.hidden=true,740);
   if(paused)notice('已下达指令，继续演练后执行')
 }
 world.onpointerup=e=>{
   if(!pointer||pointer.id!==e.pointerId)return;
   const p=pointer;pointer=null;box.hidden=true;
   const x=e.clientX,z=e.clientY;
   if(p.btn===2&&!p.drag){order(x,z);return}
   if(p.btn!==0||e.altKey)return;
   const ids:number[]=[];
   let best=Math.max(13,innerHeight/view.distance*1.08);
   for(let i=0;i<army.count;i++){
     const j=i*STRIDE,d=army.current;
     if(!d[j+6])continue;
     proj.set(d[j],army.height[i]+1.06,d[j+1]).project(camera);
     if(proj.z>1||proj.z< -1)continue;
     const u=(proj.x+1)*innerWidth*.5,v=(1-proj.y)*innerHeight*.5;
     if(p.drag){if((u-x)*(u-p.x)<=0&&(v-z)*(v-p.z)<=0)ids.push(i)}
     else if(Math.hypot(u-x,v-z)<best){best=Math.hypot(u-x,v-z);ids[0]=i}
   }
   if(e.pointerType==='touch'&&!p.drag&&!ids.length&&army.selected.size){order(x,z);return}
   if(!e.shiftKey)army.selected.clear();
   for(const j of ids)army.selected.add(j);
   selection()
 };
 world.onpointercancel=()=>{box.hidden=true;pointer=null};
 function inspect(force=false){
   if(view.tracking>=0&&!force){home();return}
   if(!loaded)return;
   let id=army.selected.values().next().value;
   if(id===undefined){
      if(mode==='patrol')id=88;
      else{
        let nearest=Infinity;
        for(let j=0;j<army.count;j++){
          const k=j*STRIDE,d=(army.current[k]-view.target.x)**2+(army.current[k+1]-view.target.z)**2;
          if(d<nearest){nearest=d;id=j}
        }
      }
   }
   if(id===undefined||id>=army.count)return;
   view.tracking=id;view.zoom=6.72;view.angle=.301;
   // Keep the first approach to the banner on the unobstructed side of the square.
   const angle=(mode==='patrol'&&id===88?.77:army.current[id*STRIDE+2]+.276)-view.az;
   view.yaw=view.az+Math.atan2(Math.sin(angle),Math.cos(angle));
   notice('随军视角 · 右键拖动环视 · C 返回')
 }
 world.ondblclick=()=>{if(!army.selected.size)home();else inspect(true)};
 const actions:Record<string,()=>void>={
   Digit1:()=>reset('patrol'),Digit2:()=>reset('march'),Digit3:()=>reset('battle'),
   Space:switchPause,KeyC:()=>inspect(),KeyT:speed,KeyR:()=>reset(mode),KeyF:full,Home:home,KeyH:guide,
   Escape:()=>{if(view.tracking!==-1)home();clear();el('details').hidden=true},Tab:()=>{el('hud').hidden=!el('hud').hidden}
 };
 document.onkeydown=e=>{
   if(e.metaKey||e.ctrlKey||help.open)return;
   if(e.target===slider&&e.code.startsWith('Arrow'))return;
   if(actions[e.code]){e.preventDefault();if(!e.repeat)actions[e.code]()}
   else view.keys.add(e.code);
 };
 document.onkeyup=e=>view.keys.delete(e.code);
 window.onblur=()=>view.keys.clear();
 document.onvisibilitychange=()=>{last=0;stats.frames=[];status()};
 world.addEventListener('webglcontextlost',e=>{e.preventDefault();fail('图形上下文已中断，正在尝试恢复…')});
 world.addEventListener('webglcontextrestored',()=>splash.hidden=true);
 function frame(t:number){
   const ms=last?t-last:0,dt=Math.min(.09,ms*.001);last=t;
   const velocity=paused||help.open?0:rate;
   anim+=dt*velocity;time.value=anim;
   if(view.tracking>=0&&view.tracking<army.count){
     const i=view.tracking*STRIDE;
     view.focus.x=army.current[i];view.focus.z=army.current[i+1];
   }
   view.tick(dt);
   treeLOD(quality,view.distance>84);townTick(anim,quality);
   sun.target.position.copy(view.target);sun.position.copy(view.target).add(sunshine);
   const r=clamp(view.distance*.77,11,76);
   Object.assign(sun.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:1,far:222});sun.shadow.camera.updateProjectionMatrix();
   scene.fog!.near=view.distance*.94;scene.fog!.far=view.distance+74;
   army.render(camera,view.tracking,quality,velocity,dt);
   render(scene,camera,quality);
   if(!el('hud').hidden)view.draw(t,army);
   if(loaded){
     if(!splash.hidden){splash.hidden=true;stats.since=t}
     else stats.tick(t,ms);
   }
   requestAnimationFrame(frame)
 }
 reset('patrol',false);requestAnimationFrame(frame)
}
try{if(SITE_BUILD&&location.hash.startsWith('#online'))new RoomLink(colony);else if(location.hash==='#drill'){main();returnLink()}else colony()}catch(e){fail('无法初始化 3D 场景。请检查 WebGL 2 与浏览器硬件加速设置。');console.error(e)}
