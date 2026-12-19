import * as T from 'three';
import {surface} from './map';
import {panelSize,wallAxes,fullWall,wallSize} from './walls';
import type {Panel} from './walls';

// The entire stroke shares one mesh and one texture. Subdivide each tile to
// follow uneven ground, keeping the footprint clear under passing units.
function chalk(){
 const canvas=document.createElement('canvas');
 canvas.width=192;canvas.height=64;
 const c=canvas.getContext('2d')!;
 c.fillStyle='#231e17a8';c.fillRect(0,0,192,64);
 c.strokeStyle='#ffffff98';c.lineWidth=4;c.beginPath();
 for(let x=-32;x<192;x+=24){c.moveTo(x,57);c.lineTo(x+35,7)}
 c.stroke();
 c.strokeStyle='#fff';c.lineWidth=5;c.setLineDash([17,6]);c.strokeRect(4,4,184,56);
 c.fillStyle='#fff';
 for(const x of [1,181])for(const y of [1,53])c.fillRect(x,y,10,10);
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
 return new T.MeshBasicMaterial({map,vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2})
}
const tile=new T.PlaneGeometry(panelSize.w,panelSize.d,6,2).rotateX(-Math.PI/2);
const count=tile.attributes.position.count,indices=tile.index!.count;
export class WallMarks{
 readonly mesh:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
 private capacity=0;
 private used=0;
 private slots:{x:number,z:number,rot:number,color:number,span:number,depth:number}[]=[];
 private changed=false;
 constructor(material=chalk()){
   this.mesh=new T.Mesh(new T.BufferGeometry(),material);
   this.mesh.frustumCulled=false;this.mesh.renderOrder=1;this.mesh.visible=false
 }
 begin(){this.used=0}
 private grow(){
   const old=this.mesh.geometry,geom=new T.BufferGeometry();
   this.capacity=Math.max(16,this.capacity*2);
   for(const key of ['position','color','uv']){
     const n=key==='uv'?2:3,arr=new Float32Array(this.capacity*count*n);
     if(key==='uv')for(let i=0;i<this.capacity;i++)arr.set(tile.attributes.uv.array,i*count*n);
     else if(old.attributes[key])arr.set(old.attributes[key].array);
     geom.setAttribute(key,new T.BufferAttribute(arr,n))
   }
   const index=[];
   for(let i=0;i<this.capacity;i++)for(const k of tile.index!.array)index.push(i*count+k);
   geom.setIndex(index);this.mesh.geometry=geom;old.dispose()
 }
 draw(p:Panel & {deferred?:boolean,w?:number,d?:number},rot:number,color:number){
   if(p.deferred&&p.wallMask===undefined&&p.w&&p.d)return this.mark(p,0,color,p.w,p.d);
   if(p.wallMask===undefined)return this.mark(p,rot,color,p.span??panelSize.w,panelSize.d);
   if(!p.wallMask||p.wallMask===fullWall)return this.mark(p,0,color,wallSize,wallSize);
   for(let j=0;j<9;j++)if(p.wallMask&(1<<j))
     this.mark({x:p.x+j%3*.5-.5,z:p.z+Math.floor(j/3)*.5-.5},0,color,.5,.5)
 }
 private mark(p:Panel,rot:number,color:number,span:number,depth:number){
   const i=this.used++,last=this.slots[i];
   if(last&&last.x===p.x&&last.z===p.z&&last.rot===rot&&last.color===color&&last.span===span&&last.depth===depth)return;
   if(i===this.capacity)this.grow();
   this.changed=true;this.slots[i]={x:p.x,z:p.z,rot,color,span,depth};
   const a=wallAxes(rot),tint=new T.Color(color),v=tile.attributes.position;
   for(let j=0;j<count;j++){
     const along=v.getX(j)*span/panelSize.w;
     const x=p.x+a.x*along-a.z*v.getZ(j)*depth,z=p.z+a.z*along+a.x*v.getZ(j)*depth;
     this.mesh.geometry.attributes.position.setXYZ(i*count+j,x,Math.max(0,surface(x,z))+.085,z);
     this.mesh.geometry.attributes.color.setXYZ(i*count+j,tint.r,tint.g,tint.b)
   }
 }
 end(){
   this.mesh.visible=this.used>0;this.mesh.geometry.setDrawRange(0,this.used*indices);
   if(!this.changed)return;
   this.mesh.geometry.attributes.position.needsUpdate=this.mesh.geometry.attributes.color.needsUpdate=true;
   this.changed=false
 }
}
