import * as T from 'three';
import {surface} from './map';
import {buildEdge} from './scale';
import {eachCell,footprint,step,tile,world} from './plots';
import type {Plot} from './plots';
import type {Point,Settlement} from './settlement';
import type {Duel} from './duel';

// One terrain-following patch around the pointer, shared by mouse and XR.
// Keep the grid local even on the largest maps. Upload only changed pixels.
const radius=14,count=2*radius+1,px=16;
const occupied=1,good=2,bad=3;
const ink=['#19272138','#72360097','#35ce8887','#ed3728a3'];
const outline=['','#ffc273e8','#b3ffc6','#ff9888'];
export class PlotGuide{
 readonly mesh:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
 private readonly ctx:CanvasRenderingContext2D;
 private readonly cells=new Uint8Array(count*count);
 private readonly previous=new Uint8Array(count*count);
 private suggestion=''
 private x=NaN;
 private z=NaN;
 constructor(){
   const canvas=document.createElement('canvas');
   canvas.width=canvas.height=count*px;
   this.ctx=canvas.getContext('2d')!;
   const map=new T.CanvasTexture(canvas);
   map.colorSpace=T.SRGBColorSpace;
   const geom=new T.PlaneGeometry(count*step,count*step,count,count).rotateX(-Math.PI/2);
   this.mesh=new T.Mesh(geom,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,
     polygonOffset:true,polygonOffsetFactor:-1}));
   this.mesh.frustumCulled=false;this.mesh.renderOrder=-1;this.mesh.visible=false
 }
 show(sim:Settlement,duel:Duel|undefined,center:Point,plots:Plot[],valid:boolean[],suggestion?:Plot){
   const x=tile(center.x),z=tile(center.z);
   if(!(Math.abs(world(x))<=buildEdge+6&&Math.abs(world(z))<=buildEdge+6)){
     this.mesh.visible=false;return
   }
   this.mesh.visible=true;
   if(x!==this.x||z!==this.z){
     this.x=x;this.z=z;
     this.mesh.position.set(world(x),0,world(z));
     const p=this.mesh.geometry.attributes.position;
     for(let i=0;i<p.count;i++){
       const h=surface(world(x)+p.getX(i),world(z)+p.getZ(i));
       p.setY(i,Math.max(0,h)+.058)
     }
     p.needsUpdate=true
   }
   const cells=this.cells;
   cells.fill(0);
   const mark=(plot:Plot,color:number)=>{
     if(plot.left>x+radius||plot.right<x-radius||plot.top>z+radius||plot.bottom<z-radius)return;
     eachCell(plot,(i,j)=>{
       if(Math.abs(i-x)>radius||Math.abs(j-z)>radius)return;
       const k=i-x+radius+(j-z+radius)*count;
       cells[k]=Math.max(cells[k],color)
     })
   };
   for(const s of sim.nearby(center,14)){
     if(s.removed||s.deferred&&!sim.owns(s)||Math.abs(s.x-center.x)>14||Math.abs(s.z-center.z)>14||duel&&!duel.visible(s))continue;
     mark(footprint(s),occupied)
   }
   for(let n=0;n<plots.length;n++)mark(plots[n],valid[n]?good:bad);
   const key=suggestion?[suggestion.x-x,suggestion.z-z,suggestion.right-suggestion.left,suggestion.bottom-suggestion.top].join('/'):''
   if(key===this.suggestion&&cells.every((c,i)=>c===this.previous[i]))return;
   this.suggestion=key
   this.previous.set(cells);
   this.draw(suggestion)
 }
 private draw(suggestion?:Plot){
   const c=this.ctx,cells=this.cells;
   c.clearRect(0,0,count*px,count*px);
   for(let j=0;j<count;j++)for(let i=0;i<count;i++){
     const x=i*px,y=j*px,k=i+j*count,v=cells[k];
     c.globalAlpha=Math.min(1,(radius+.5-Math.max(Math.abs(i-radius),Math.abs(j-radius)))/5);
     c.fillStyle=ink[v];c.fillRect(x,y,px,px);
     c.fillStyle='#fff4ce99';c.fillRect(x,y,px,1.4);c.fillRect(x,y,1.4,px);
     if(!v)continue;
     c.fillStyle=outline[v];
     const w=v===occupied?2:3;
     if(i&&cells[k-1]!==v)c.fillRect(x,y,w,px);
     if(i<count-1&&cells[k+1]!==v)c.fillRect(x+px-w,y,w,px);
     if(j&&cells[k-count]!==v)c.fillRect(x,y,px,w);
     if(j<count-1&&cells[k+count]!==v)c.fillRect(x,y+px-w,px,w)
   }
   if(suggestion){
     const q=suggestion,x=(q.x-this.x+radius+.5)*px,z=(q.z-this.z+radius+.5)*px
     c.save()
     c.globalAlpha=1
     c.strokeStyle='#7dffde';c.lineWidth=4;c.setLineDash([9,5])
     c.strokeRect((q.left-this.x+radius)*px,(q.top-this.z+radius)*px,(q.right-q.left+1)*px,(q.bottom-q.top+1)*px)
     c.setLineDash([]);c.beginPath();c.arc(x,z,9,0,Math.PI*2);c.fillStyle='#124a3f';c.fill();c.stroke()
     c.restore()
   }
   this.mesh.material.map!.needsUpdate=true
 }
}
