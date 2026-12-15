import * as T from 'three';
import type {Kind} from './settlement';
import type {TableOrders} from './table-orders';
import type {Valley} from './valley';

// One textured plane in the pointer overlay. Drawing and hit testing share
// pixel coordinates, including the gutters that must not click through.
const width=1024,height=704,metres=.33;
const margin=20,top=100,cellW=328,cellH=180,cols=3,count=9;
const up=new T.Vector3(0,1,0);
const previous=584,next=846,buttonWidth=154;
export type BuildButton=Kind|'prev'|'next';

export class BuildPalette{
 private canvas=document.createElement('canvas');
 private c=this.canvas.getContext('2d')!;
 private texture=new T.CanvasTexture(this.canvas);
 readonly mesh=new T.Mesh(new T.PlaneGeometry(metres,metres*height/width),
   new T.MeshBasicMaterial({map:this.texture,depthTest:false,depthWrite:false}));
 private inverse=new T.Matrix4();
 private ray=new T.Ray();
 private target=new T.Vector3();
 private axis=new T.Vector3();
 private center=new T.Vector3();
 private icons=new Map<Kind,HTMLImageElement>();
 private age=0;
 private page=0;
 private items:ReturnType<TableOrders['buildOptions']>=[];
 private signature='';
 private dirty=true;
 private hover?:BuildButton|null;
 private refresh=0;
 private last=0;
 constructor(private w:Valley,private orders:TableOrders){
   this.canvas.width=width;this.canvas.height=height;
   this.texture.colorSpace=T.SRGBColorSpace;
   this.texture.minFilter=T.LinearFilter;this.texture.generateMipmaps=false;
   this.mesh.visible=false;this.mesh.renderOrder=2;this.mesh.matrixAutoUpdate=false
 }
 private get pages(){return Math.max(1,Math.ceil(this.items.length/count))}
 hide(){
   this.mesh.visible=false;this.page=0;this.refresh=0;this.dirty=true
 }
 track(grip:T.Vector3|undefined,head:T.Vector3,frameInverse:T.Matrix4,t:number){
   if(!grip||!this.orders.quickBuild){this.hide();return}
   // Separate the two silhouettes as seen from the headset. A fixed Y
   // offset lets the controller cover the last row when looking down.
   const aim=this.target.copy(grip).sub(head),distance=aim.length();
   const axis=this.axis.crossVectors(aim,up);
   if(distance<.1||axis.lengthSq()<1e-6){this.hide();return}
   const range=Math.max(.48,distance+.105);
   const lift=Math.atan2(metres*height/(2*width)+.014,range)+Math.atan2(.074,distance);
   aim.applyAxisAngle(axis.normalize(),Math.min(lift,aim.angleTo(up)-.05)).setLength(range).add(head);
   if(!this.mesh.visible||t-this.last>150)this.center.copy(aim);
   else this.center.lerp(aim,1-Math.exp(-Math.max(0,t-this.last)/37));
   this.last=t;
   const m=this.mesh.matrix;
   m.identity().lookAt(head,this.center,up).setPosition(this.center).premultiply(frameInverse);
   this.mesh.matrixWorldNeedsUpdate=true;this.inverse.copy(m).invert();
   if(!this.mesh.visible||t>=this.refresh||this.age!==this.w.sim.age){
     if(this.age!==this.w.sim.age){this.age=this.w.sim.age;this.icons.clear()}
     this.items=this.orders.buildOptions();
     this.page=Math.min(this.page,this.pages-1);this.refresh=t+150;
     const key=this.age+'|'+this.items.map(b=>b.kind+b.missing).join('|');
     if(this.signature!==key){this.signature=key;this.dirty=true}
   }
   this.mesh.visible=true
 }
 intersect(ray:T.Ray,point:T.Vector3):BuildButton|null|undefined{
   if(!this.mesh.visible)return;
   const r=this.ray.copy(ray).applyMatrix4(this.inverse);
   if(r.direction.z>=0||r.origin.z<=0)return;
   r.at(-r.origin.z/r.direction.z,point);
   const x=width/2+point.x*width/metres,y=height/2-point.y*width/metres;
   if(x<0||x>=width||y<0||y>=height)return;
   point.applyMatrix4(this.mesh.matrix);
   if(this.pages>1&&y>=14&&y<=84){
     if(x>=previous&&x<previous+buttonWidth)return 'prev';
     if(x>=next&&x<next+buttonWidth)return 'next'
   }
   const u=x-margin,v=y-top;
   if(u<0||v<0||u>=cellW*cols||v>=cellH*(count/cols))return null;
   if(u%cellW<4||u%cellW>cellW-4||v%cellH<4||v%cellH>cellH-4)return null;
   const i=this.page*count+Math.floor(v/cellH)*cols+Math.floor(u/cellW);
   return this.items[i]?.kind??null
 }
 activate(button:BuildButton){
   if(!this.mesh.visible||!this.orders.quickBuild)return;
   if(button==='prev'||button==='next'){
     this.page=(this.page+(button==='prev'?-1:1)+this.pages)%this.pages;this.dirty=true;
     return
   }
   this.orders.chooseBuilding(button);
   if(this.orders.building)this.hide()
 }
 private icon(kind:Kind){
   let image=this.icons.get(kind);
   if(!image){
     const src=this.w.art[kind+this.age]||this.w.art[kind];
     if(!src)return;
     image=new Image();image.onload=()=>{this.dirty=true};
     image.src=src;this.icons.set(kind,image)
   }
   return image.complete&&image.naturalWidth?image:undefined
 }
 draw(hover?:BuildButton|null){
   if(!this.mesh.visible)return;
   const first=this.page*count;
   if(!this.dirty&&hover===this.hover)return;
   this.hover=hover;this.dirty=false;
   const c=this.c;
   const text=(s:string,x:number,y:number,n:number,color:string,max:number)=>{
     c.font='bold '+n+'px sans-serif';c.fillStyle=color;c.fillText(s,x,y,max)
   };
   const box=(x:number,y:number,w:number,h:number,fill:string,line:string)=>{
     c.fillStyle=fill;c.fillRect(x,y,w,h);c.strokeStyle=line;c.strokeRect(x,y,w,h)
   };
   c.lineWidth=4;box(2,2,width-4,height-4,'#091e24','#d4af6d');
   c.textAlign='left';text('村民建造',32,66,47,'#ffe2a1',510);
   c.textAlign='center';
   if(this.pages>1){
     for(const [x,label,hot] of [[previous,'上一页',hover==='prev'],[next,'下一页',hover==='next']] as const){
       box(x,14,buttonWidth,70,hot?'#f4cb80':'#183d44',hot?'#ffefbc':'#947d50');
       text(label,x+buttonWidth/2,62,36,hot?'#18282b':'#ffe6b4',buttonWidth-12)
     }
     text((this.page+1)+'/'+this.pages,792,62,36,'#ffe6b4',98)
   }
   let hint='右扳机选建筑 · 指向地面按 A 开工',warn=false;
   for(let i=0;i<count;i++){
     const item=this.items[first+i];if(!item)break;
     const x=margin+i%cols*cellW,y=top+Math.floor(i/cols)*cellH;
     const hot=item.kind===hover,dim=!!item.missing;
     if(hot&&dim){hint=item.missing;warn=true}
     box(x+5,y+5,cellW-10,cellH-10,hot?'#f4cf86':dim?'#152a30':'#183d44',hot?'#fff1bb':dim?'#384748':'#537070');
     const icon=this.icon(item.kind);
     if(icon){
       c.globalAlpha=dim&&!hot ? .54 : 1;
       if(!hot){
         const halo=c.createRadialGradient(x+74,y+92,16,x+74,y+92,75);
         halo.addColorStop(0,'#f8db9e85');halo.addColorStop(1,'#f8db9e00');
         c.fillStyle=halo;c.fillRect(x+5,y+10,144,160)
       }
       c.drawImage(icon,x+6,y+22,134,134);
       c.globalAlpha=1
     }
     const mid=x+(icon?226:cellW/2),w=icon?174:cellW-26;
     text(item.title,mid,y+80,42,hot?'#18282b':dim?'#a6b6b3':'#fff3d6',w);
     text(item.cost,mid,y+129,34,hot?'#513310':dim?'#f39b85':'#efca87',w)
   }
   text(hint,width/2,681,34,warn?'#ffb393':'#a9e2cc',width-56);
   this.texture.needsUpdate=true
 }
}
