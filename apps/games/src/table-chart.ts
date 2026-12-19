import {colors} from './match';
import * as T from 'three';
import {planned} from './walls';
import {drawRally} from './rally';
import {boundary,grand,gridWidth,mapWidth,visionWidth} from './scale';
import {clamp,surface} from './map';
import {halfDepth,halfWidth} from './table-frame';
import type {Valley} from './valley';
import type {Person,Point} from './settlement';

// A north-up chart. Both the browser preview and the WebXR panel use the
// same playable bounds, independently of the desktop camera's projection.
const size=480,margin=12,span=size-2*margin,ratio=span/(2*boundary);
const pixel=(n:number)=>size/2+n*ratio;
function coordinate(f:number){
 return clamp((f*size-size/2)/ratio,-boundary+.5,boundary-.5)
}
export class TableChart{
 readonly canvas=document.createElement('canvas');
 private c=this.canvas.getContext('2d')!;
 private texture=new T.CanvasTexture(this.canvas);
 readonly face=new T.Mesh(new T.PlaneGeometry(.392,.392),new T.MeshBasicMaterial({map:this.texture,depthWrite:false,depthTest:false}));
 private last=-Infinity;
 private refreshAt=0;
 private corner=new T.Vector3();
 readonly marker=new T.Mesh(new T.RingGeometry(.81,1,36).rotateX(-Math.PI/2),
   new T.MeshBasicMaterial({color:0xffde77,transparent:true,depthTest:false,depthWrite:false,side:T.DoubleSide}));
 private destination?:Point;
 private until=0;
 constructor(private w:Valley,private center:(p:Point)=>void){
   this.canvas.width=this.canvas.height=size;
   this.texture.colorSpace=T.SRGBColorSpace;this.texture.generateMipmaps=false;this.texture.minFilter=T.LinearFilter;
   this.face.position.set(-.584,-.196,0);
   this.marker.visible=false;this.marker.renderOrder=12
 }
 mount(parent:HTMLElement){
   const canvas=this.canvas;
   canvas.title='小地图 · 点击或拖动定位';
   canvas.setAttribute('aria-label','小地图，点击或拖动定位');
   const aim=(e:PointerEvent)=>{
     const r=canvas.getBoundingClientRect();
     this.locate(this.position((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height))
   };
   canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);aim(e)};
   canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))aim(e)};
   canvas.oncontextmenu=e=>e.preventDefault();
   parent.append(canvas)
 }
 position(u:number,v:number):Point{return {x:coordinate(u),z:coordinate(v)}}
 locate(p:Point){this.center(p)}
 hint(p:Point){return this.w.recon.hint(p,13/ratio)}
 ping(point:Point){
   this.destination={...point};this.until=performance.now()+2000;this.last=-Infinity;
   this.marker.position.set(point.x,Math.max(0,surface(point.x,point.z))+.13,point.z)
 }
 private terrain(t:number){
   const {view,cleared}=this.w,c=this.c;
   if(this.w.mappedTrees!==cleared.size&&t>=this.refreshAt){
     view.map(cleared);this.w.mappedTrees=cleared.size;this.refreshAt=t+1600
   }
   const base=view.base,side=base.width*2*boundary/mapWidth,offset=(base.width-side)/2;
   c.drawImage(base,offset,offset,side,side,margin,margin,span,span);
   if(this.w.mist){
     const d=(visionWidth-2*boundary)/2;
     c.drawImage(this.w.mist.image,d,d,boundary*2,boundary*2,margin,margin,span,span)
   }
 }
 private route(u:Person){
   const c=this.c;
   c.beginPath();c.moveTo(pixel(u.x),pixel(u.z));
   for(let i=u.route.length-1;i>=0;i=i>0?Math.max(0,i-4):-1){
     const n=u.route[i];
     c.lineTo(pixel((n%gridWidth-gridWidth/2)*.5),pixel((Math.floor(n/gridWidth)-gridWidth/2)*.5))
   }
   c.lineWidth=5;c.strokeStyle='#162223';c.stroke();
   c.lineWidth=3;c.strokeStyle='#ffd870';c.setLineDash([8,5]);c.stroke();c.setLineDash([])
 }
 private units(){
   const {sim,duel,selected}=this.w,c=this.c;
   const unit=(u:Person)=>{
     if(u.shelter||u.enemy&&!duel?.visible(u))return;
     const picked=!u.enemy&&selected.has(u.id);
     c.beginPath();c.arc(pixel(u.x),pixel(u.z),picked?7:4.7,0,Math.PI*2);
     c.fillStyle=u.owner!==undefined?colors[u.owner]:u.enemy?'#ff6954':picked?'#ffdd64':'#77e4ff';
     c.strokeStyle='#142129';c.lineWidth=2.2;c.fill();c.stroke()
   };
   const scout=sim.units.find(u=>selected.has(u.id)&&!u.shelter&&u.route.length>0);
   if(scout)this.route(scout);
   if(duel)for(const u of duel.otherUnits)unit(u);
   for(const u of sim.units)if(!selected.has(u.id))unit(u);
   for(const u of sim.units)if(selected.has(u.id))unit(u);
 }
 draw(t:number,inverse:T.Matrix4,showChart:boolean){
   const life=(this.until-performance.now())/2000;
   this.marker.visible=life>0;
   if(life>0){
     this.marker.scale.setScalar(Math.max(.85,.038*inverse.getMaxScaleOnAxis())*(1+.2*Math.sin(life*21)));
     this.marker.material.opacity=Math.min(.98,life*3)
   }
   if(!showChart||t>=this.last&&t-this.last<100)return;
   this.last=t;
   const c=this.c,{sim,duel}=this.w;
   c.fillStyle='#0c2025';c.fillRect(0,0,size,size);
   c.save();c.beginPath();c.rect(margin,margin,span,span);c.clip();
   this.terrain(t);
   for(const raw of sim.objects){
     const s=duel?duel.observed(raw):raw
     if(!s||s.removed||s.enemy&&planned(s))continue;
     const x=pixel(s.x),z=pixel(s.z);
     if(!s.building){
       if(s.kind!=='gold'&&s.kind!=='rock'&&s.kind!=='fish'&&s.kind!=='berry')continue;
       c.fillStyle=s.kind==='gold'?'#ffcb4c':s.kind==='fish'?'#9aeeea':s.kind==='rock'?'#e5dad1':'#cc7a7b';
       const dot=grand?2.7:5;
       c.globalAlpha=s===raw?1:.5;c.fillRect(x-dot/2,z-dot/2,dot,dot);c.globalAlpha=1;continue
     }
     const r=s.kind==='hall'?11:s.kind==='castle'?9:5;
     c.fillStyle=s.owner!==undefined?colors[s.owner]:s.enemy?'#e64e38':'#2689db';c.strokeStyle=s.kind==='hall'?'#ffe4a1':'#102b3a';
     c.lineWidth=s.kind==='hall'?3:1.7;
     c.fillRect(x-r,z-r,2*r,2*r);c.strokeRect(x-r,z-r,2*r,2*r);
     if(s.kind==='hall'){c.fillStyle='#fff4d4';c.fillRect(x-4,z-4,8,8)}
   }
   this.w.recon.draw(c,pixel,colors)
   this.units();
   for(const a of sim.events.recent(sim.time).slice(0,6)){
     c.strokeStyle=a.kind==='ping'?'#70eefa':a.level>=4?'#ff5942':'#ffbb51';c.lineWidth=4
     c.beginPath();c.arc(pixel(a.x),pixel(a.z),12+(sim.time%1)*9,0,2*Math.PI);c.stroke()
   }
   // Stable central reference for zoom and heading, independent of head movement.
   c.beginPath();
   for(let i=0;i<4;i++){
     const q=this.corner.set(i===0||i===3?-halfWidth:halfWidth,0,i<2?-halfDepth:halfDepth).applyMatrix4(inverse);
     if(i===0)c.moveTo(pixel(q.x),pixel(q.z));else c.lineTo(pixel(q.x),pixel(q.z))
   }
   c.closePath();c.fillStyle='#fff7c31c';c.fill();
   c.strokeStyle='#17231fb0';c.lineWidth=7;c.stroke();c.strokeStyle='#fffae9';c.lineWidth=3.6;c.stroke();
   const center=this.corner.set(0,0,0).applyMatrix4(inverse);
   const x=pixel(center.x),z=pixel(center.z);
   c.save();c.translate(x,z);c.rotate(Math.atan2(inverse.elements[2],inverse.elements[0]));
   c.beginPath();c.moveTo(0,-22);c.lineTo(8,-8);c.lineTo(0,-12);c.lineTo(-8,-8);c.closePath();
   c.fillStyle='#fff9df';c.strokeStyle='#132634';c.lineWidth=2;c.fill();c.stroke();c.restore();
   const rally=this.w.rally;
   if(rally)drawRally(c,pixel(rally.x),pixel(rally.z));
   if(this.destination&&performance.now()<this.until){
     const p=this.destination;
     c.beginPath();c.arc(pixel(p.x),pixel(p.z),12,0,Math.PI*2);
     c.strokeStyle='#182427';c.lineWidth=8;c.stroke();c.strokeStyle='#ffe06b';c.lineWidth=4;c.stroke()
   }
   c.restore();
   c.strokeStyle='#d0aa6b';c.lineWidth=4;c.strokeRect(3,3,size-6,size-6);
   c.strokeStyle='#947344';c.lineWidth=2;c.strokeRect(10,10,size-20,size-20);
   c.fillStyle='#102327e8';c.beginPath();c.arc(42,42,24,0,Math.PI*2);c.fill();
   c.textAlign='center';c.font='bold 29px Georgia';c.fillStyle='#ffe2a3';c.fillText('N',42,52);
   this.texture.needsUpdate=true
 }
}
