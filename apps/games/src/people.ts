import * as T from 'three';
import {Builder,color} from './mesh';
import type {Source} from './settlement';
import {Role,roles} from './roster';
import {random} from './map';

const hair=0x59341d,boot=0x3e281d,cloth=0xe8d5b1,blue=0x275082,brass=0xc39948,iron=0x77818c;
const padded=new T.MeshPhongMaterial({vertexColors:true,specular:0x222222,shininess:12});
const leaf=new T.OctahedronGeometry(1);
const ball=new T.SphereGeometry(1,10,7);
class Figure extends Builder{
 oval(c:number,x:number,y:number,z:number,w:number,h:number,d:number,rx=0,rz=0){
   this.add(ball,c,x,y,z,w,h,d,rx,0,rz);return this
 }
}
function joint(parent:T.Group,name:string,x:number,y:number,z:number){
 const g=new T.Group();g.name=name;g.position.set(x,y,z);parent.add(g);return g
}
export function caravan(kind:Role,rank:number){
 const tone=roles[kind].color;
 const g=new T.Group(),b=new Figure();
 b.box(boot,0,.55,0,1.46,.29,2.54);
 for(const s of [-1,1]){
   for(const a of [-1,1]){
     const w=joint(g,'wheel'+s+a,s*.79,.46,a*.81),f=new Figure();
     f.cyl(boot,0,0,0,.45,.45,.18,12,0,0,1.57);
     f.cyl(hair,.099*s,0,0,.373,.373,.06,12,0,0,1.57);
     for(let j=0;j<4;j++)f.box(brass,s*.132,0,0,.06,.7,.048,j*.785);
     f.mesh(w,padded);
     b.box(boot,.64*s,1.11,a*1.15,.123,1.2,.123);
   }
   b.box(tone,.693*s,1.25,0,.1,1.01,2.29);
   for(let i=-2;i<=2;i++)b.box(hair,s*.771,1.19,i*.51,.09,1.09,.12);
   if(kind==='siege'||kind==='merchant')b.box(kind==='siege'?0x59381f:cloth,.37*s,1.99,0,.99,.164,2.64,0,0,-s*.697);
   if(kind==='siege'&&s===1){
     for(const sign of [-1,1])b.box(brass,sign*.48,1.23,1.15,.36,.96,.13);
     b.box(brass,0,1.59,1.15,.7,.24,.13);continue
   }
   b.box(brass,0,1.23,s*1.15,1.34,.96,.13);
   b.box(tone,0,1.25,s*1.23,.64,.64,.09,0,0,.785)
 }
 if(kind==='merchant'||kind==='siege')b.box(brass,0,2.336,0,.118,.122,2.72);
 if(kind==='merchant'){
   for(const side of [-1,1])for(let j=-2;j<=2;j++)b.box(j%2?cloth:0x9a4a2b,side*.752,1.62,j*.47,.064,.39,.468);
   b.box(hair,0,1.01,-1.51,.81,.62,.53);b.box(boot,0,1.22,-1.51,.86,.08,.56)
 }
 if(kind==='siege'){
   // An iron-capped log slides through the open nose of the covered cart.
   const log=new Figure();
   log.cyl(0x784126,0,1.15,.31,.195,.195,3.33,10,Math.PI/2);
   for(const z of [-1.27,-.66,.74,1.52,1.82])log.cyl(iron,0,1.15,z,.22,.22,.095,10,Math.PI/2);
   log.cyl(0x9da4ab,0,1.15,2.01,.128,.253,.27,8,Math.PI/2);
   for(const s of [-1,1])for(const z of [-.66,.74])b.beam(iron,[s*.14,1.09,z],[s*.34,1.92,z],.035,5);
   log.mesh(joint(g,'arm',0,0,0),padded)
 }
 if(kind==='ballista'){
   const bow=new Figure()
   b.cyl(iron,0,1.55,0,.31,.36,.74,10)
   bow.box(hair,0,1.88,0,.33,.19,2.94)
   for(const s of [-1,1]){
     bow.beam(boot,[0,1.92,.87],[s*.96,1.92,.76],.103,7)
     bow.beam(iron,[s*.96,1.92,.76],[s*1.63,1.92,.28],.076,6)
     bow.beam(cloth,[s*1.63,1.92,.28],[0,2.05,-1.1],.019,5)
     bow.cyl(brass,s*.62,1.91,.84,.15,.15,.42,9)
     bow.box(brass,s*.138,1.99,0,.04,.04,2.81)
   }
   bow.cyl(cloth,0,2.06,.23,.051,.051,2.78,7,Math.PI/2)
   bow.cyl(iron,0,2.06,1.81,.005,.125,.39,5,Math.PI/2)
   bow.mesh(joint(g,'arm',0,0,0),padded)
 }
 if(kind==='siegetower'){
   const bridge=new Figure()
   for(const s of [-1,1]){
     for(const z of [-1,1])b.box(boot,s*.68,2.84,z,.15,2.79,.15)
     for(let i=0;i<7;i++)b.box(i%2?hair:tone,s*.65,1.87+i*.24,0,.085,.218,2.05)
     for(const z of [-1,1])b.beam(brass,[s*.734,1.69,z],[s*.734,3.41,-z],.058,5)
     b.box(hair,s*.74,3.83,0,.19,.55,2.13)
     for(let i=-2;i<=2;i++)b.box(boot,s*.74,4.21,i*.46,.21,.23,.23)
     bridge.box(iron,s*.49,4.47,1.19,.087,1.98,.068)
   }
   b.box(boot,0,3.49,0,1.66,.18,2.26)
   b.cyl(brass,0,3.53,1.1,.12,.12,1.79,9,0,0,Math.PI/2)
   for(let i=0;i<9;i++)bridge.box(i%2?tone:0x976139,0,3.64+i*.218,1.1,1.31,.203,.137)
   bridge.mesh(joint(g,'arm',0,0,0),padded)
 }
 if(kind==='tower'||kind==='colossus'){
   const h=kind==='tower'?3.36:2.62;
   b.box(hair,0,1.73,0,1.45,.15,2.26);
   for(const s of [-1,1]){
     b.box(tone,s*.645,(h+1.73)/2,0,.078,h-1.7,1.55);
     for(const a of [-1,1])b.box(boot,s*.63,h/2+.85,a*.86,.13,h-1.45,.13);
     for(const y of [h-.11,h-.65])b.box(brass,0,y,s*.84,1.45,.1,.13);
     b.box(boot,0,h-1,s*.79,1.28,.56,.15);
     b.box(brass,0,h-.9,s*.887,.35,.35,.05,0,0,.786)
   }
   b.box(boot,0,h,0,1.73,.17,2.12);
   if(kind==='tower')b.cyl(tone,0,h+.52,0,.12,1.36,.94,4);
   else for(let j=-2;j<=2;j++)for(const s of [-1,1])b.box(brass,s*.76,h+.23,j*.43,.22,.5,.24)
 }
 if(kind==='trebuchet'){
   const frame=joint(g,'rig',0,0,0),rig=new Figure();
   for(const s of [-1,1]){
     const x=s*.58;
     for(const z of [-1,1])rig.beam(hair,[x,1.52,z*1.08],[x,3.32,0],.115,7);
     rig.box(brass,x,2.16,0,.17,.18,1.57);
     rig.cyl(iron,x,3.32,0,.23,.23,.22,10,0,0,1.57);
     b.box(tone,s*.84,1.06,0,.17,.38,3.3);
   }
   rig.mesh(frame,padded);
   const arm=joint(g,'arm',0,0,0),sweep=new Figure();
   sweep.box(0x92623a,0,3.96,0,.22,3.84,.23);
   sweep.box(iron,0,2.26,0,.86,.81,.73);
   for(const x of [-.34,.34])sweep.box(brass,x,2.26,0,.065,.88,.78);
   sweep.box(brass,0,5.66,0,.26,.27,.26);
   sweep.mesh(arm,padded)
 }
 if(roles[kind].model==='covered'){
   for(const s of [-1,1]){
     for(const z of [-.94,.94])b.box(0x803623,s*.58,1.89,z,.09,1.17,.09);
     b.box(0x304d53,s*.44,2.41,0,1.03,.13,2.65,0,0,-s*.33);
     b.box(0x9a4828,s*.91,2.22,0,.08,.12,2.75);
     b.box(brass,0,2.64,s*1.22,.115,.23,.12,0,0,.27)
   }
   b.box(hair,0,2.61,0,.14,.12,2.68);b.box(tone,0,1.84,0,1.01,.34,1.68)
 }
 if(kind==='breaker'){
   for(const s of [-1,1]){
     b.beam(hair,[s*.5,1.53,-.38],[s*.5,2.66,.64],.085,6);
     b.box(boot,s*.5,2.05,.64,.14,1.28,.14)
   }
   b.box(brass,0,2.6,.64,1.38,.15,.17);
   b.cyl(iron,0,1.68,.27,.22,.22,1.62,10,0,0,Math.PI/2);
   const sling=new Figure();
   sling.box(0x966642,0,1.68,-.75,.17,.2,2.3);
   sling.cyl(hair,0,1.84,-1.77,.39,.24,.24,8);
   sling.oval(0x605853,0,2,-1.77,.29,.26,.29);
   sling.mesh(joint(g,'arm',0,0,0),padded)
 }
 for(let n=0;n<rank;n++)for(const a of [-1,1]){
   b.box(0xe3bc65,a*.837,1.56-n*.36,0,.074,.13,2.39);
   b.box(0xe3bc65,0,1.62-n*.36,a*1.269,1.46,.114,.09)
 }
 if(rank){
   b.cyl(boot,.69,2.16,-1.12,.032,.045,1.69,7);
   b.box(blue,.956,2.751,-1.12,.59,.4,.057);
   b.box(brass,.933,2.747,-1.12,.176,.176,.097,0,0,.785)
 }
 b.mesh(g,padded);
 if(kind==='merchant')g.scale.setScalar(.76);
 if(kind==='colossus')g.scale.set(1.22,1.13,1.26);
 return g
}
function animal(kind:'sheep'|'deer'){
 const g=new T.Group(),sheep=kind==='sheep';
 const base=sheep?0xede2ce:0x96613b,h=sheep?.578:.897;
 const b=new Figure(),w=sheep?.274:.24,d=sheep?.481:.652;
 b.oval(base,0,h,0,w,sheep?.304:.329,d);
 if(sheep)for(let i=0;i<18;i++)b.oval(i%2?0xe1d3ba:base,Math.cos(i*1.37)*.162,h+.067+Math.sin(i)*.12,Math.sin(i*2.24)*.336,.15,.166,.165);
 b.mesh(g,padded);
 const head=joint(g,'head',0,h,d*.65),face=new Figure();
 if(!sheep)face.oval(base,0,.256,.119,.129,.417,.145,.435);
 const y=sheep?.145:.61,z=sheep?.191:.317;
 face.oval(sheep?0x594536:base,0,y,z,.133,.137,.199,.32);
 face.oval(0x3b291f,0,y-.071,z+.149,.096,.081,.079);
 for(const s of [-1,1]){
   face.oval(0x241911,s*.108,y+.037,z+.073,.026,.028,.031);
   face.oval(sheep?0x614b35:base,s*.126,y+.151,z-.048,.048,sheep?.106:.139,.053,.045,-s*(sheep?1.31:.5));
   if(!sheep){
     face.beam(0x523922,[s*.096,y+.096,z-.02],[s*.309,y+.546,z-.203],.023);
     face.beam(0x523922,[s*.177,y+.261,z-.086],[s*.251,y+.511,z+.096],.017)
   }
 }
 face.mesh(head,padded);
 for(const s of [-1,1])for(const a of [-1,1]){
   const leg=joint(g,'hoof'+s+a,s*w*.623,h-.088,a*d*.611),f=new Figure();
   f.oval(base,0,-.103,0,w*.396,h*.337,w*.383);
   f.cyl(sheep?boot:base,0,-h*.499+.056,0,w*.269,w*.174,h-.112,8);
   f.oval(0x392820,0,-h+.136,.02,w*.239,.08,w*.297);
   f.mesh(leg,padded)
 }
 return g
}
export function depositModel(kind:Source){
 if(kind==='sheep'||kind==='deer')return animal(kind);
 const b=new Figure(),g=new T.Group(),r=random(332);
 if(kind==='fish'){
   for(let i=0;i<9;i++){
     const x=Math.sin(i*3.8)*.95,z=Math.cos(i*1.4)*.75,y=.038+r()*.12;
     b.oval(i%3?0x75bdc9:0xedca86,x,y,z,.09,.105,.32,.3);
     b.rock(0xdee1b8,x,y+.08,z-.31,.13,.05,.107,.2);
   }
   for(let i=0;i<31;i++){
     const a=i*2.4;
     b.oval(0xc4eeee,Math.sin(a)*(1.12+r()*.21),.04,Math.cos(a)*.95,.05,.024,.046)
   }
   b.mesh(g);return g
 }
 if(kind==='berry'){
   for(let j=0;j<34;j++){
     const a=j*2.4,w=.73*Math.sqrt(j/34),x=w*Math.cos(a),z=w*Math.sin(a)*.87,y=.81-.81*w*w+.17*r();
     b.beam(hair,[x*.18,0,z*.18],[x,y,z],.014,3);
     b.rock(color(0x405522,.63+.6*r()),x*.88,y-.19,z*.88,.176,.239,.186,a);
     for(let h=0;h<7;h++){
       const k=a+h*2.4,dx=Math.cos(k),dz=Math.sin(k);
       b.add(leaf,color(h<3?0x506827:0x788937,.62+.57*r()),x+.101*dx,y-.23+h*.042,z+.102*dz,.068,.023,.154,r()*.93-.48,Math.PI*.5-k,r()*.7-.3)
     }
     if(j%3!==1)for(let h=0;h<4;h++){
       b.rock(h?0x9b2920:0x741c21,x+.067*Math.sin(h*2),y-.048+h*.028,z+.062*Math.cos(h*2),.045,.051,.045,a)
     }
   }
 }else{
   for(let j=0;j<14;j++){
     const x=r()*1.46-.73,z=r()*1.16-.58,y=.777-(x*x+z*z)*.702;
     b.rock(color(kind==='gold'?0x685a45:0xaaa99c,r()*.54+.67),x,y*.42,z,.548,.258+y*.632,.487,r()*6);
     if(kind==='gold')b.rock(j%2?0xd9a12c:0xffca59,x*1.129,y*1.041+.198,z*1.209,.354,.203,.237,r()*4)
   }
 }
 b.mesh(g);return g;
}
