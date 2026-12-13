import * as T from 'three';
import {clamp,river,land,surface,bank,mix,trees,camps,bridges,tau,BATTLE} from './map';
import {groundMap,size} from './terrain';
import {Army} from './army';
import {STRIDE,Mode} from './sim';
export const el=<E extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as E;
export const canvas=(id:string)=>el<HTMLCanvasElement>(id);
import {ferries} from './geography';
import {grand,huge,islands,forestMap,boundary,mapWidth} from './scale';
const W=mapWidth, M=420, pixel=(x:number)=>(x/W+.5)*M;
// 45° in plan and 30° above ground give a 2:1 diamond on a level tile.
const heading=Math.PI/4,elevation=Math.PI/6;
export const townZoom=50;
export class View {
 perspective=new T.PerspectiveCamera(34,1,.45,huge?4800:grand?2400:380);
 private ortho=new T.OrthographicCamera(-1,1,1,-1,.1,1100);
 camera:T.PerspectiveCamera|T.OrthographicCamera=this.perspective;
 classic=false;townScale=townZoom;
 private zoomX=0;private zoomY=0;
 scrollSpeed=1;
 get fixed(){return this.classic&&!this.wide&&this.tracking<0}
 get height(){return this.distance*2*Math.tan(this.perspective.fov*Math.PI/360)}
 get pixels(){return innerHeight/this.height}
 get depth(){return this.camera===this.ortho?this.ortho.far/2:this.distance}
 target=new T.Vector3();focus=new T.Vector3();
 battleSize=800;tracking=-1;mode:Mode='patrol';keys=new Set<string>();
 az=.47;pitch=.72;distance=60;yaw=.47;angle=.72;zoom=60;
 cursor=new T.Vector3();
 mini=canvas('mini');base=document.createElement('canvas');
 lastDraw=-1;
 private waterways?:HTMLCanvasElement;
 constructor(private treeLayout=trees){
   this.home('patrol',true);
   this.map();
   const point=(e:PointerEvent)=>{
     const p=this.miniPoint(e);
     if(this.wide)this.inspect();
     this.center(p.x,p.z);
   }
   this.mini.onpointerdown=e=>{this.mini.setPointerCapture(e.pointerId);point(e)};
   this.mini.onpointermove=e=>{if(this.mini.hasPointerCapture(e.pointerId))point(e)};
 }
 miniPoint(e:PointerEvent){
   const r=this.mini.getBoundingClientRect();
   const a=(e.clientX-r.left)/r.width-.5,b=(e.clientY-r.top)/r.height-.5;
   // Inverse of the rotated map, including its 2:1 vertical compression.
   return this.fixed?{x:(a+b)*W,z:(b-a)*W}:{x:a*W,z:b*W}
 }
 get wide(){return grand&&this.zoom>325}
 get overviewDistance(){
   return Math.max(420,Math.min(huge?3500:1680,(boundary+(huge?52:40))/(Math.tan(this.perspective.fov*Math.PI/360)*Math.min(1,this.perspective.aspect))))
 }
 overview(snap=false){
   this.tracking=-1;this.focus.set(0,1,0);
   this.yaw=this.az+Math.atan2(-Math.sin(this.az),Math.cos(this.az));
   this.angle=1.44;this.zoom=this.overviewDistance;
   if(snap){
     this.target.copy(this.focus);this.az=this.yaw;this.pitch=this.angle;this.distance=this.zoom
   }
 }
 inspect(point?:{x:number;z:number}){
   this.tracking=-1;
   this.angle=.84;this.zoom=this.classic?this.townScale:64;
   if(point)this.center(point.x,point.z)
 }
 center(x:number,z:number){
   this.tracking=-1;
   this.focus.set(x,Math.max(1,surface(x,z)+1.02),z);
   this.zoomX=this.zoomY=0
 }
 wheel(x:number,y:number,ratio:number){
   if(this.classic&&this.wide){
     if(ratio<1)this.inspect(this.ground(x,y));
     return
   }
   if(this.fixed){
     this.zoomX=(x/innerWidth-.5)*this.perspective.aspect;
     this.zoomY=(y/innerHeight-.5)/Math.sin(elevation);
     this.townScale=clamp(this.townScale*ratio,12,grand?210:108);
     return
   }
   if(grand&&this.zoom>78&&ratio<1){
     const p=this.ground(x,y);
     this.focus.x+=(p.x-this.focus.x)*(1-ratio);
     this.focus.z+=(p.z-this.focus.z)*(1-ratio)
   }
   this.zoom*=ratio
 }
 home(mode:Mode,snap=false){
    this.mode=mode;this.tracking=-1;
    if(mode==='patrol'){this.focus.set(-16.27,2,26.37);this.yaw=.45;this.angle=.565;this.zoom=37.3}
    if(mode==='march'){this.focus.set(0,1,0);this.yaw=.225;this.angle=.918;this.zoom=108}
    if(mode==='battle'){this.focus.set(BATTLE,1,1.74);this.yaw=.26;this.angle=.917;this.zoom=36+this.battleSize*.0325}
    if(snap){this.target.copy(this.focus);this.az=this.yaw;this.pitch=this.angle;this.distance=this.zoom}
    else this.yaw=this.az+Math.atan2(Math.sin(this.yaw-this.az),Math.cos(this.yaw-this.az));
 }
 pan(x:number,z:number){
   if(x||z)this.tracking=-1;
   this.focus.x+=x*Math.cos(this.az)+z*Math.sin(this.az);
   this.focus.z+=z*Math.cos(this.az)-x*Math.sin(this.az);
 }
 tick(dt:number,focusLift=0){
   const k=(a:string,b='')=>+(this.keys.has(a)||this.keys.has(b));
   const horizontal=k('KeyD','ArrowRight')-k('KeyA','ArrowLeft');
   const vertical=k('KeyS','ArrowDown')-k('KeyW','ArrowUp');
   const zoomKey=k('Minus','NumpadSubtract')-k('Equal','NumpadAdd');
   const f=1-Math.exp(-dt*12.5);
   if(this.classic&&this.wide){
     if(zoomKey<0)this.inspect();
   }else if(horizontal||vertical)this.tracking=-1;
   if(this.fixed){
     this.az=this.yaw=heading;this.pitch=this.angle=elevation;
     if(zoomKey){
       this.zoomX=this.zoomY=0;
       this.townScale=clamp(this.townScale*Math.exp(zoomKey*dt*1.3),12,grand?210:108)
     }
     this.zoom=this.townScale;
     if(this.camera!==this.ortho)this.distance=this.zoom;
     const before=this.height;
     this.distance=mix(this.distance,this.zoom,1-Math.exp(-dt*22));
     if(Math.abs(this.distance-this.zoom)<.002)this.distance=this.zoom;
     // Offset the projection by the same fraction as the zoom on each frame.
     // This anchors even a point on a slope without repeatedly raycasting it.
     const delta=before-this.height;
     this.pan(this.zoomX*delta,this.zoomY*delta);
     const d=Math.min(dt,.06)*this.height*this.scrollSpeed/Math.max(1,Math.hypot(horizontal,vertical));
     this.pan(horizontal*d,vertical*d/Math.sin(elevation));
     this.limitCenter();
     // Keep a level scrolling plane across rolling terrain. Recenter vertically
     // only if a large change in elevation would hide the local ground.
     const y=Math.max(1,surface(this.focus.x,this.focus.z)+1.02);
     this.focus.y=clamp(this.focus.y,y-this.height*.32,y+this.height*.32);
     this.target.copy(this.focus);
     const c=this.camera=this.ortho;
     c.top=this.height/2;c.bottom=-c.top;c.right=c.top*this.perspective.aspect;c.left=-c.right;
     c.updateProjectionMatrix()
   }else{
     if(!(this.classic&&this.wide)){
       const d=dt*this.distance*.56*this.scrollSpeed/Math.max(1,Math.hypot(horizontal,vertical));
       this.pan(horizontal*d,vertical*d);
       this.yaw+=dt*(k('KeyE')-k('KeyQ'))*1.56;
       this.zoom*=1+dt*zoomKey
     }
     this.angle=clamp(this.angle,.17,grand?1.51:1.414);this.zoom=clamp(this.zoom,4.35,grand?this.overviewDistance:143);
     this.limitCenter();
     this.focus.y=Math.max(1,surface(this.focus.x,this.focus.z)+1.02)+focusLift;
     const blend=this.camera===this.perspective?f:1;
     this.az=mix(this.az,this.yaw,blend);this.pitch=mix(this.pitch,this.angle,blend);
     this.distance=mix(this.distance,this.zoom,blend);this.target.lerp(this.focus,blend);
     const cam=this.camera=this.perspective;
     if(grand){const near=this.distance>200?15:.45;if(near!==cam.near){cam.near=near;cam.updateProjectionMatrix()}}
   }
   const cam=this.camera;
   cam.position.setFromSphericalCoords(this.depth,Math.PI/2-this.pitch,this.az).add(this.target);
   if(cam===this.perspective)cam.position.y=Math.max(land(cam.position.x,cam.position.z)+1.6,cam.position.y);
   cam.lookAt(this.target);cam.updateMatrixWorld()
 }
 private limitCenter(){
   this.focus.x=clamp(this.focus.x,-boundary-1,boundary+1);
   this.focus.z=clamp(this.focus.z,-boundary-1,boundary+1)
 }
 ground(x:number,z:number,footprint=false){
   const p=this.cursor.set(x/innerWidth*2-1,1-z/innerHeight*2,.55).unproject(this.camera);
   if(this.camera===this.ortho){
     const dx=Math.sin(heading)/Math.tan(elevation),dz=Math.cos(heading)/Math.tan(elevation);
     const u=p.x-p.y*dx,v=p.z-p.y*dz;
     if(footprint)return {x:u+this.target.y*dx,z:v+this.target.y*dz};
     // March down a parallel ray, taking the first surface on ridges and bridges.
     const below=(h:number)=>h<=Math.max(0,surface(u+h*dx,v+h*dz));
     let top=grand?32:14;
     while(top>0&&!below(top-.5))top-=.5;
     let base=top-.5;
     for(let i=0;i<8;i++){
       const h=(base+top)/2;
       if(below(h))base=h;else top=h
     }
     return {x:u+top*dx,z:v+top*dz}
   }
   const from=this.camera.position;
   p.sub(from);
   let y=1,u=0,v=0;
   for(let i=0;i<5;i++){
     const f=(y-from.y)/p.y;
     u=from.x+f*p.x;v=from.z+f*p.z;
     y=Math.max(0,surface(u,v));
   }
   return {x:u,z:v}
 }
 map(cleared?:Set<number>){
   const m=this.base;m.width=m.height=M;
   const ctx=m.getContext('2d')!;
   ctx.drawImage(groundMap,(1-W/size)*1024,(1-W/size)*1024,2048*W/size,2048*W/size,0,0,M,M);
   ctx.fillStyle='#30280f42';ctx.fillRect(0,0,M,M);
   if(huge){ctx.fillStyle='#244a30df';ctx.beginPath()}
   for(const [i,[x,z,s]] of this.treeLayout.entries()){
     if(cleared?.has(i))continue;
     if(huge)ctx.rect(pixel(x)-s,pixel(z)-s,1.8*s,1.8*s);
     else{ctx.fillStyle='#244a30df';ctx.beginPath();ctx.arc(pixel(x),pixel(z),(grand?1.6:3.9)*s,0,tau);ctx.fill()}
   }
   if(huge)ctx.fill();
   if(!forestMap&&!islands)for(let y=0;y<M;y++){
     const z=(y/M-.5)*W,x=pixel(river(z)),r=-bank(river(z),z)*M/W;
     ctx.fillStyle='#328797';ctx.fillRect(x-r,y,r*2,1);
   }
   if(grand){
     if(!this.waterways){
       this.waterways=document.createElement('canvas');this.waterways.width=this.waterways.height=M;
       const water=this.waterways.getContext('2d')!;
       water.fillStyle='#2e7781';
       for(let x=0;x<M;x++)for(let z=0;z<M;z++)if(bank((x/M-.5)*W,(z/M-.5)*W)<0)water.fillRect(x,z,1,1)
     }
     ctx.drawImage(this.waterways,0,0)
   }
   for(const {left,right,z} of ferries){
     ctx.save();ctx.fillStyle=ctx.strokeStyle='#ffdb93';ctx.setLineDash([2.2,1.6]);
     ctx.beginPath();ctx.moveTo(pixel(left),pixel(z));ctx.lineTo(pixel(right),pixel(z));ctx.stroke();
     for(const x of [left,right])ctx.fillRect(pixel(x)-1.8,pixel(z)-1.8,3.6,3.6);
     ctx.restore()
   }
   const a=huge?4:grand?7:21,h=huge?1:grand?2:4;
   for(const z of bridges){ctx.fillStyle='#e4bd84';ctx.fillRect(pixel(river(z))-a,pixel(z)-h,2*a,h*2)}
   const g=ctx.createRadialGradient(210,210,141,210,210,276);g.addColorStop(0,'#32391b00');g.addColorStop(1,'#111704bb');
   ctx.fillStyle=g;ctx.fillRect(0,0,M,M)
 }
 draw(t:number,army:Army){
   if(t-this.lastDraw<72)return;this.lastDraw=t;
   const ctx=this.mini.getContext('2d')!;ctx.drawImage(this.base,0,0);
   const a=army.current;
   for(let j=0;j<army.count;j++){
     const i=j*STRIDE;if(a[i+6]===0)continue;
     ctx.fillStyle=army.selected.has(j)?'#fff':camps[j%4].light;
     ctx.fillRect(pixel(a[i])-2,pixel(a[i+1])-2,4,4);
   }
   for(const c of camps){
     const x=pixel(c.x),z=pixel(c.z);
     ctx.lineWidth=5;ctx.strokeStyle='#282117';ctx.fillStyle=c.light;
     ctx.beginPath();ctx.moveTo(x-13,z-14);ctx.lineTo(x+13,z-14);ctx.lineTo(x+11,z+6);ctx.lineTo(x,z+16);ctx.lineTo(x-11,z+6);ctx.closePath();ctx.stroke();ctx.fill();
     ctx.fillStyle='#432d23';ctx.fillRect(x-7,z-7,14,11);ctx.fillStyle=c.light;ctx.fillRect(x-2,z,4,5)
   }
   ctx.beginPath();for(const [x,y] of [[0,0],[1,0],[1,1],[0,1]]){
     const p=this.ground(x*innerWidth,y*innerHeight);ctx.lineTo(pixel(p.x),pixel(p.z));
   }
   ctx.closePath();ctx.fillStyle='#fffed622';ctx.fill();ctx.strokeStyle='#2f3014a6';ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle='#fff6d9';ctx.lineWidth=2.7;ctx.stroke();
 }
}
