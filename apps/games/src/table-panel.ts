import * as T from 'three';
import {halfDepth} from './table-frame';
import type {TableChart} from './table-chart';
import type {TableOrders} from './table-orders';

// Meter scale at one metre away. The top edge is the hinge of the panel.
const width=1.15,height=.392,offset=.205;
const cols=4,row=108,top=105;
const left=20,cell=325;
export class TablePanel{
 readonly root=new T.Group();
 private canvas=document.createElement('canvas');
 private c=this.canvas.getContext('2d')!;
 private tex=new T.CanvasTexture(this.canvas);
 private inverse=new T.Matrix4();
 private ray=new T.Ray();
 private touch=new T.Vector3();
 private menu?:ReturnType<TableOrders['menu']>;
 private signature='';
 private icons=new Map<string,HTMLImageElement>();
 private nextUpdate=0;
 private angle=45;
 constructor(private orders:TableOrders,readonly chart:TableChart){
   this.canvas.width=1340;this.canvas.height=392;
   this.tex.colorSpace=T.SRGBColorSpace;this.tex.generateMipmaps=false;this.tex.minFilter=T.LinearFilter;
   const mesh=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:this.tex,depthWrite:false,depthTest:false}));
   mesh.position.set(offset,-height/2,0);
   this.root.add(mesh,chart.face);this.root.visible=false;
   this.root.position.set(0,-.018,halfDepth+.098);
 }
 orient(angle:number,dist:number){
   const r=this.root;
   const y=dist*Math.sin(angle)-r.position.y,z=dist*Math.cos(angle)-r.position.z;
   r.rotation.x=-Math.atan2(y,z);r.scale.setScalar(.9*Math.hypot(y,z));r.updateMatrix();
   this.inverse.copy(r.matrix).invert();this.angle=Math.round(T.MathUtils.radToDeg(angle))
 }
 intersect(ray:T.Ray,point:T.Vector3){
   const r=this.ray.copy(ray).applyMatrix4(this.inverse);
   if(r.direction.z>=0||r.origin.z<=0)return;
   const h=r.at(-r.origin.z/r.direction.z,this.touch);
   if(h.y>0||h.y< -height)return;
   point.copy(h).applyMatrix4(this.root.matrix);
   const u=(h.x-this.chart.face.position.x)/height+.5;
   if(u>=0&&u<=1)return this.chart.position(u,-h.y/height);
   if(Math.abs(h.x-offset)>width/2)return;
   const x=Math.floor((((h.x-offset)/width+.5)*this.canvas.width-left)/cell),y=Math.floor((-h.y*1000-top)/row);
   return x>=0&&x<cols&&y>=0&&y<2?x+y*cols:-1
 }
 button(i:number){return this.menu?.choices[i]?.title||''}
 activate(i:number,title:string,batch=false){
   // Do not buy a different item if the queue changed the UI during a click.
   const choice=this.orders.menu().choices[i];
   if(title&&choice?.title===title)(batch&&choice.batch?choice.batch:choice.run)();
   this.nextUpdate=0
 }
 invalidate(){this.nextUpdate=0}
 draw(t:number,hover:number,hint:string){
   if(!this.menu||t>=this.nextUpdate){
     this.menu=this.orders.menu();this.nextUpdate=t+140
   }
   const {name,stock,choices}=this.menu;
   const signature=[name,stock,hint,this.angle,hover,...choices.map(a=>a.title+a.info+(a.outcome||''))].join('|');
   if(signature===this.signature)return;
   this.signature=signature;
   const c=this.c;
   const print=(s:string,x:number,y:number,size:number,color:string,max:number,center=false)=>{
     c.font='bold '+size+'px sans-serif';c.fillStyle=color;c.textAlign=center?'center':'left';c.fillText(s,x,y,max)
   };
   c.fillStyle='#0b1e25';c.fillRect(0,0,1340,392);
   c.lineWidth=4;c.strokeStyle='#bf9454';c.strokeRect(3,3,1334,386);
   c.fillStyle='#142f35';c.fillRect(10,10,1320,85);
   print(name,32,49,37,'#ffdf99',470);
   print(stock,530,48,31,'#e7d9bb',778);
   print(choices[hover]?.outcome||hint,32,86,30,'#aff0d1',1276);
   choices.forEach(({title,info,outcome,image},i)=>{
     if(!title)return;
     const x=left+i%4*cell+4,y=top+Math.floor(i/4)*row+4,hot=hover===i;
     c.fillStyle=hot?'#ffda92':i===0?'#614324':'#173943';c.fillRect(x,y,cell-8,row-8);
     c.lineWidth=hot?5:2;c.strokeStyle=hot?'#ffeac0':i===0?'#d7ab61':'#4d7377';c.strokeRect(x,y,cell-8,row-8);
     const inset=image?66:0,center=x+158+inset/2;
     if(image){
       let img=this.icons.get(image)
       if(!img){
         img=new Image()
         img.onload=()=>{this.signature=''}
         this.icons.set(image,img)
         img.src=image
       }
       if(img.complete&&img.naturalWidth)c.drawImage(img,x+7,y+22,64,64)
     }
     print(title,center,y+(outcome?31:info?43:64),outcome?30:38,hot?'#282018':'#fff2d3',292-inset,true);
     if(outcome)print(outcome,center,y+60,24,hot?'#153723':'#b7e7da',294-inset,true);
     if(info)print(info,center,y+(outcome?89:80),outcome?23:28,hot?'#483420':'#eaca89',289-inset,true)
   });
   print(this.orders.spectator?'右扳机 查看　 A 定位　 长按 B 退出　 按右摇杆收起　 X 归位　 Y '+this.angle+'°':'右扳机 点选 / 框选　 左扳机 追加　 A 下令　 B 取消 / 长按退出　 按右摇杆收起　 X 归位　 Y '+this.angle+'°',670,367,31,'#f4d39c',1280,true);
   this.tex.needsUpdate=true
 }
}
