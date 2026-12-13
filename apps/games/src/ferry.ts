import * as T from 'three';
import {Builder,color} from './mesh';
import {ferries} from './geography';
import {land} from './map';
import type {Person} from './settlement';

const oak=0x845335,tar=0x422a21,brass=0xc89749,rope=0x664934;
export function piers(scene:T.Scene){
 for(const {left,right,z} of ferries)for(const dir of [1,-1]){
   const quay=new Builder(),x=dir>0?left:right;
   // Short timber stages with an open centre for landing.
   for(const s of [-1,1]){
     for(let j=-4;j<=7;j++){
       const dx=j*.48;
       quay.box(color(oak,1+.13*Math.cos(j*4)),dx,.74,s*2.35,.46,.22,1.25)
     }
     for(const dx of [-1.9,.5,3.35]){
       quay.cyl(tar,dx,.04,s*2.88,.17,.21,2.8,8);
       quay.cyl(brass,dx,1.34,s*2.88,.185,.185,.13,8);
       if(dx>0)quay.beam(rope,[dx,1.28,s*2.88],[dx-(dx<1?2.4:2.85),1.28,s*2.88],.043)
     }
     const lantern=s*2.86;
     quay.cyl(tar,3.35,1.84,lantern,.082,.115,1.3);
     quay.box(0xffce65,3.35,2.42,lantern,.33,.51,.33);
     quay.cyl(0x35434a,3.35,2.82,lantern,.03,.38,.36,4,0,Math.PI/4);
     quay.rock(0x888074,-2.4,land(x-dir*2.4,z+lantern)-.12,lantern,.67,.65,.75)
   }
   for(let i=0;i<6;i++)quay.box(i%2?oak:0x976042,-1.9+i*.41,.78,0,.395,.17,3.58);
   const pier=quay.mesh(scene);pier.position.set(x,0,z);pier.rotation.y=dir===1?0:Math.PI
 }
}

export function boat(red:boolean,role='transport',rank=0){
 const b=new Builder(),team=red?0x9c291b:0x1e5394,linen=role==='trader'?0xebaf54:role==='galley'?0xbacbd2:0xf6dda1;
 // Tapered clinker hull and gunwales, local bow along +Z.
 for(let i=-9;i<=9;i++){
   const z=i*.255,t=Math.abs(i)/10,w=1.05-.86*t**2.3,y=.16+.32*t**3;
   b.box(tar,0,y-.26,z,w*1.54,.63,.27);
   b.box(i%3?oak:0x74462a,0,y+.08,z,w*1.91,.49,.26);
   b.box(0xb28453,0,y+.33,z,w*1.74,.09,.24);
   for(const s of [-1,1]){
     b.box(team,s*w*.96,y+.355,z,.17,.19,.27);
     b.box(brass,s*w*.96,y+.472,z,.185,.052,.27)
   }
 }
 b.beam(tar,[0,.12,2.2],[0,1.33,2.64],.13);
 b.beam(oak,[0,.94,2.51],[0,1.32,3.09],.068);
 b.cyl(tar,0,2.77,0,.05,.12,5.22,9);
 b.beam(oak,[-1.62,4.69,0],[1.62,4.69,0],.069);
 for(const s of [-1,1]){
   b.beam(rope,[0,5.04,0],[0,.94,s*2.22],.023);
   b.beam(rope,[0,4.22,0],[s*.96,.63,-.34],.022);
   b.box(oak,0,.72,s*1.4,1.32,.15,.34)
 }
 // The sail bows with the wind. Seams, side stripes and a pennant carry team colours.
 if(role!=='fishing')for(let i=0;i<10;i++){
   const t=i/10,y=4.66-2.84*t,a=.12+.6*Math.sin(t*3.14),c=.12+.6*Math.sin((t+.1)*3.14);
   const h=Math.hypot(.284,a-c),tilt=Math.atan2(a-c,.284);
   for(let j=-4;j<=4;j++){
     const width=.323-.075*t;
     b.box(Math.abs(j)===4||!j&&i>2&&i<7?team:linen,j*width,y-.142,(a+c)/2,width+.005,h+.016,.035,tilt)
   }
 }
 b.box(team,0,5.11,-.62,.045,.42,1.3);b.cyl(brass,0,5.41,0,.085,.1,.15);
 if(role==='fishing'){
   for(const s of [-1,1]){
     b.beam(oak,[.6*s,1,-1],[2*s,2.4,.85],.066);
     for(let i=0;i<7;i++){
       const t=i/7;
       b.beam(rope,[s*2,2.4,t+.12],[s*.96,1,t+.28],.03,4);
       b.beam(rope,[s*(1+t),1+1.4*t,.13],[s*(1+t),1+1.4*t,1.07],.028,4)
     }
     b.cyl(0xa86f32,.44*s,.88,-.71,.34,.32,.79,8)
   }
 }else if(role==='trader'){
   for(let i=-1;i<=1;i++)for(const side of [-1,1]){
     b.box(i?0xa66a36:0x86502d,side*.45,.92,i*.82,.72,.75,.72);
     b.box(rope,side*.45,1.31,i*.82,.1,.06,.78)
   }
 }else if(role==='galley'){
   for(const s of [-1,1])for(let i=-3;i<=3;i++){
     b.beam(oak,[s*.71,.78,i*.49],[s*1.88,.025,i*.49-.56],.045);
     b.cyl(rank?brass:team,s*.97,.78,i*.49,.22,.22,.082,10,0,0,1.57)
   }
   b.box(tar,0,.94,-1.67,1.19,.88,.8);b.box(team,0,1.45,-1.67,1.35,.15,.98)
 }
 if(role==='transport')for(const s of [-1,1])for(let i=0;i<13;i++){
   const t=i/13;
   b.rock(0x99c5b3,s*(.75+t*1.11),.018,1-5*t,.12-.048*t,.03,.32,.39*s)
 }
 return b.geometry()
}

// One hull per shared departure, even when an entire formation is aboard.
export class FerryFleet{
 private hulls=[boat(false),boat(true)];
 private pool:T.Mesh[]=[];
 private trips=new Set<string>();
 private count=0;
 constructor(private scene:T.Scene){}
 begin(){this.trips.clear();this.count=0}
 passenger(u:Person,x:number,z:number,t:number){
   const {from,to,depart}=u.voyage!;
   const key=[from,to,depart,!!u.enemy].join('/');
   if(this.trips.has(key))return false;
   this.trips.add(key);
   const geo=this.hulls[+!!u.enemy];
   let mesh=this.pool[this.count++];
   if(!mesh){
     mesh=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true}));
     mesh.castShadow=mesh.receiveShadow=true;this.scene.add(mesh);this.pool.push(mesh)
   }
   mesh.visible=true;mesh.geometry=geo;
   const s=Math.sign(to-from);
   mesh.position.set(Math.max(Math.min(from,to)+2.6,Math.min(Math.max(from,to)-2.6,x)),.052+.039*Math.sin(t*3.6),z);
   mesh.rotation.set(.025*Math.cos(t*3),s*Math.PI/2,.033*Math.sin(t*2.6),'YXZ');
   return true
 }
 end(){for(let i=this.count;i<this.pool.length;i++)this.pool[i].visible=false}
}
