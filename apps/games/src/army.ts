import * as T from 'three';
import {footUnit,markUnit,overlay,silhouette,veilColors} from './silhouette';
import {selectionRings} from './selection';
import {surface,camps,clamp} from './map';
import {Builder,stamp,batch,material} from './mesh';
import {STRIDE,MAX} from './sim';
import {knight,armourMaterial,armourDepth} from './knight';
const tint=[0x174989,0x9f2520,0xcb801a,0x19704d].map(c=>new T.Color(c));
export class Army{
 count=0;current=new Float32Array(MAX*STRIDE);
 next:Float32Array=new Float32Array(0);previous=new Float32Array(MAX*STRIDE);
 height=new Float32Array(MAX);selected=new Set<number>();phase=new Float32Array(MAX);
 flat=new T.Vector3();planes=new T.Frustum();proj=new T.Matrix4();
 visible=0;last=0;duration=50;
 private shades:T.InstancedMesh[]=[];
 men:T.InstancedMesh[]=[];rings:T.InstancedMesh;shade:T.InstancedMesh;
 constructor(scene:T.Scene,show:boolean){
   const mat=markUnit(armourMaterial(),footUnit),depth=armourDepth();
   const veil=silhouette(veilColors[0],footUnit);
   veil.onBeforeCompile=depth.onBeforeCompile;
   for(let i=0;i<9;i++){
     const g=knight(Math.floor(i/3),i%3);
     g.setAttribute('anim',new T.InstancedBufferAttribute(new Float32Array(MAX*3),3).setUsage(T.DynamicDrawUsage));
     const m=batch(scene,g,MAX,mat);
     m.customDepthMaterial=depth;m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);
     m.setColorAt(0,tint[0]);this.men.push(m);
     if(show)this.shades.push(overlay(m,veil))
   }
   this.rings=selectionRings(scene,MAX);
   this.shade=batch(scene,new T.CircleGeometry(.39,9).rotateX(-Math.PI/2),MAX,
    new T.MeshBasicMaterial({color:0x221d16,depthWrite:false,transparent:true,opacity:.33,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),false);
   this.shade.frustumCulled=false;
 }
 update(data:Float32Array,speed:number,reset:boolean){
   this.next=data;this.count=data.length/STRIDE;
   if(reset){this.selected.clear();this.current.set(data);this.phase.fill(0)}
   this.previous.set(this.current);this.duration=50/speed;this.last=performance.now()
 }
 render(cam:T.Camera,tracked:number,q:number,speed:number,dt:number){
   if(!this.count){for(const m of [...this.men,...this.shades,this.shade,this.rings])m.count=0;return}
   this.planes.setFromProjectionMatrix(this.proj.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
   const k=clamp((performance.now()-this.last)/this.duration,0,1);
   const d=this.current,b=this.previous,a=this.next;
   this.visible=0;this.shade.count=this.rings.count=0;
   for(const m of this.men)m.count=0;
   for(let j=0;j<this.count;j++){
     const i=j*STRIDE;
     // Snap to the reinforcement point instead of interpolating across the field.
     const jump=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])>1.2;
     let h=b[i+2],delta=a[i+2]-h;
     if(delta>Math.PI)delta-=Math.PI*2;if(delta<-Math.PI)delta+=Math.PI*2;
     d[i+2]=Math.atan2(Math.sin(h+delta*k),Math.cos(h+delta*k));
     for(const u of [0,1,3,4,5])d[i+u]=b[i+u]+(jump?1:k)*(a[i+u]-b[i+u]);
     d[i+6]=a[i+6];
     const x=d[i],z=d[i+1],y=this.height[j]=surface(x,z);
     if(!a[i+6]||!this.planes.containsPoint(this.flat.set(x,y+.99,z)))continue;
     const dist=this.flat.distanceTo(cam.position);
     if(tracked!==-1&&tracked!==j&&dist<5.7){
       const p=this.flat.project(cam);
       if(dist<2.6||(Math.abs(p.x)<.21&&Math.abs(p.y)<.51))continue;
     }
     this.visible++;
     const level=dist<[7,12,18][q]?2:dist<[19,29,37][q]?1:0;
     const type=level*3+(Math.floor(j/4)%25===22?1:Math.floor(j/4)%3===0?2:0);
     const m=this.men[type],n=m.count++;
     this.phase[j]+=dt*speed*(3.3+Math.min(d[i+3],3.5)*2.2);
     const f=Math.min(1,d[i+3]*1.47),attack=Math.sin(Math.PI*d[i+4]);
     m.geometry.attributes.anim.setXYZ(n,Math.sin(this.phase[j]+j)*f,attack,d[i+5]);
     const scale=1.01+.04*Math.sin(j*72.5);
     const lift=a[i+6]<0?scale*(.44+.56*Math.min(1,-a[i+6]/.54)):scale;
     stamp(m,n,x,y+.006,z,d[i+2],scale,lift);
     m.setColorAt(n,tint[j%4]);
     stamp(this.shade,this.shade.count++,x+.035,y+.038,z,0,.94,1,.83);
     if(this.selected.has(j))stamp(this.rings,this.rings.count++,x,y+.08,z,0,.49);
   }
   for(const [i,layer] of this.shades.entries())layer.count=this.men[i].count;
   for(const m of [...this.men,this.shade,this.rings]){
      m.visible=m.count>0;
      if(!m.count)continue;
      m.instanceMatrix.needsUpdate=true;
      if(m.instanceColor)m.instanceColor.needsUpdate=true;
      if(m.geometry.attributes.anim)m.geometry.attributes.anim.needsUpdate=true;
   }
 }
}
