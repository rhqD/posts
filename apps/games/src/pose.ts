import * as T from 'three';
import {Bone as B,bones} from './figures';
import {clamp,surface,tau} from './map';
import {bridgeSeconds,trebuchetTicks,mounted,roles,Role,wheeled,civilian} from './roster';
import type {Person,Site} from './settlement';

// All pivots refer to the mesh's unposed coordinates. Each palette entry
// transforms a whole segment and inherits the motion of its parent.
const palette=Array.from({length:bones},()=>new T.Matrix4());
const rotation=new T.Euler(),fold=new T.Matrix4();
function pivot(i:number,parent:number,x:number,y:number,z:number,rx:number,ry=0,rz=0){
 const m=palette[i].makeRotationFromEuler(rotation.set(rx,ry,rz,'YXZ')),e=m.elements;
 e[12]=x-(e[0]*x+e[4]*y+e[8]*z);
 e[13]=y-(e[1]*x+e[5]*y+e[9]*z);
 e[14]=z-(e[2]*x+e[6]*y+e[10]*z);
 if(parent>=0)m.premultiply(palette[parent]);
 return m
}
function hide(i:number){palette[i].makeScale(0,0,0)}
function pack(data:Float32Array,offset:number,from:number,end:number){
 for(let j=from;j<end;j++){
   const e=palette[j].elements,k=offset+j*12;
   for(let a=0;a<3;a++){
     const q=k+a*4;
     data[q]=e[a];data[q+1]=e[a+4];data[q+2]=e[a+8];data[q+3]=e[a+12]
   }
 }
}
// These clocks are also used by the sound and particle emitters.
export const gait=(stride:number,id:number)=>stride+id*.59;
export const workCycle=(t:number,id:number)=>(t+id*1.127)*.92;
const smooth=(t:number)=>{const f=clamp(t,0,1);return f*f*(3-2*f)};
const swing=(p:number)=>smooth(p/.35)-smooth((p-.41)/.56);
export function pose(data:Float32Array,row:number,r:Role,id:number,t:number,stride:number,move:number,
  u?:Person,job?:Site,near=false,x=0,z=0,yaw=0){
 const offset=row*bones*12;
 const hit=u?.strike!==undefined?clamp((t-u.strike)/.68,0,1):1;
 const action=smooth(hit/.31)-smooth((hit-.42)/.58),recover=Math.sin(hit*Math.PI);
 const clock=t+id*1.127;
 const spec=roles[r];
 if(wheeled(r)){
   const sx=r==='merchant'?.76:r==='colossus'?1.22:1,sy=r==='merchant'?.76:r==='colossus'?1.13:1,sz=r==='merchant'?.76:r==='colossus'?1.26:1;
   pivot(B.Base,-1,0,.46*sy,0,.017*move*Math.sin(stride)+.054*action);
   for(let j=0;j<4;j++)pivot(B.Front+j,B.Base,(j<2?-.79:.79)*sx,.46*sy,(j%2?.81:-.81)*sz,stride/(.46*4.51*sy));
   if(r==='trebuchet'){
     const raised=u?smooth((u.deployment||0)/trebuchetTicks):1;
     const frame=pivot(B.Chest,B.Base,0,1.52,0,0);
     const sy=.22+.78*raised;
     frame.multiply(fold.makeScale(1,sy,1).setPosition(0,1.52*(1-sy),0));
     pivot(B.Head,B.Base,0,3.32,0,-1.53+raised*(.95+action*1.27)).elements[13]-=1.8*(1-sy)
   }
   pack(data,offset,0,r==='trebuchet'?3:1);
   if(r==='ballista'||r==='siegetower'){
     if(r==='ballista')palette[B.Head].multiplyMatrices(palette[B.Base],fold.makeTranslation(0,0,-action*.31))
     else pivot(B.Head,B.Base,0,3.53,1.1,u?.bridgeAt===undefined?0:Math.PI*.5*smooth((t-u.bridgeAt)/(bridgeSeconds*.8)))
     pack(data,offset,B.Head,B.Head+1)
   }
   if(r==='siege'||r==='breaker'){
     if(r==='siege')palette[B.Head].multiplyMatrices(palette[B.Base],fold.makeTranslation(0,0,action*.54));
     else pivot(B.Head,B.Base,0,1.68,.27,.26+action*1.31);
     pack(data,offset,B.Head,B.Head+1)
   }
   pack(data,offset,B.Front,B.Front+4);return
 }
 const rider=mounted(r),civil=civilian(r),support=spec.family==='support';
 const working=!!u&&!u.moving&&(u.job==='collect'&&!job?.ready||u.job==='build'||u.job==='repair');
 const gather=working&&u?.job==='collect'&&job?.kind!=='tree'&&job?.kind!=='gold'&&job?.kind!=='rock';
 const phase=gait(stride,id),beat=Math.sin(phase)*move;
 const oscillate=Math.sin(clock*2.21),idle=(1-move)*oscillate;
 const cycle=workCycle(t,id)%1;
 const wind=working?swing(cycle):0;
 const down=working?swing((cycle+.69)%1):0;
 const lift=working?smooth(cycle/.37)-smooth((cycle-.43)/.28):0;
 const stance=(phase/tau)%1;
 const travel=(.25-Math.min(stance,1-stance))*(tau/4.51)*move;
 const bob=(Math.sqrt(.825*.825-travel*travel)-.826)*move;
 let up=-.016+bob-.085*down-(gather?.14:0)-recover*.07,side=.021*beat+.006*idle,tip=0;
 if(rider){
   // Diagonal trot. The supporting hooves travel backwards at ground speed.
   // During recovery each knee folds in the correct direction for that leg.
   const rise=move*(-.033-.048*Math.cos(phase*2-1.92));
   const pitch=-.016*beat+.006*idle;
   const m=pivot(B.Mount,-1,0,1.18,0,pitch);m.elements[13]+=rise;
   pivot(B.Muzzle,B.Mount,0,1.706,.758,.054*idle+.085*beat,.066*Math.sin(clock*1.5));
   pivot(B.Tail,B.Mount,0,1.345,-.832,.183*move+.066*idle,0,.241*Math.sin(clock*2.75));
   for(let j=0;j<4;j++){
     const sign=j%2?1:-1,front=j<2;
     const p=(stance+(front===(j%2===1)?.5:0))%1;
     const air=Math.max(0,(p-.31)/.69),lift=Math.sin(Math.PI*air)*move;
     const dz=(p<.31?.155-p:smooth(air)*.31-.155)*move*tau/2.71;
     const x0=sign*.188,z0=front?.522:-.578,k=z0-(front?.03:.159);
     const height=1.166+rise-pitch*z0-.238*lift;
     const reach=dz+.031;
     const l1=front?.593:.613,l2=front?.577:.605;
     const distance=clamp(Math.hypot(height,reach),.4,l1+l2-.0001);
     const angle=Math.atan2(reach,height),dir=front?1:-1;
     const upper=(front?-.051:-.262)-angle-dir*Math.acos(clamp((l1*l1+distance*distance-l2*l2)/(2*l1*distance),-1,1));
     const lower=(front?.106:.32)-angle+dir*Math.acos(clamp((l2*l2+distance*distance-l1*l1)/(2*l2*distance),-1,1));
     pivot(B.Front+2*j,B.Mount,x0,1.2,z0,(upper-pitch)*move);
     pivot(B.Front+2*j+1,B.Front+2*j,x0,.608,k,(lower-upper)*move)
   }
   up=.704+rise-.018*Math.cos(phase*2)*move;tip=.1+.074*beat;side*=.52;
   pack(data,offset,B.Mount,bones)
 }
 palette[B.Base].makeTranslation(side,up,0);
 const strideTurn=.083*beat;
 const turn=strideTurn+(working?.206*(wind-down):spec.family==='ranged'?-action*.61:(action-.34*recover)*.59);
 const tilt=.034+tip+.016*idle+move*.119+recover*.19+(u?.load?.135:0)+(gather?.49:0)+down*.403-.112*wind;
 pivot(B.Chest,B.Base,0,1.024,0,tilt,turn,-.023*beat-.013*idle);
 pivot(B.Head,B.Chest,0,1.518,0,-tilt*.66+.019*idle+(gather?.26:0)+down*.16,
   -.7*turn+.132*Math.sin(clock*.95)*(1-move),.016*idle);
 pivot(B.Cape,B.Chest,0,1.468,-.12,.069+.12*move+.032*Math.sin(clock*3.5)+.035*beat,0,-.05*beat);
 for(const s of [-1,1]){
   const leg=s<0?B.Thigh:B.OtherThigh;
   const p=(stance+(s<0?.5:0))%1;
   const air=Math.max(0,(p-.5)*2);
   const dz=(p<.5?.25-p:smooth(air)*.5-.25)*move*tau/4.51;
   const step=Math.sin(air*Math.PI)*move;
   const footZ=dz+s*.054*(1-move);
   let slope=0;
   if(near&&!rider){
     const sn=Math.sin(yaw),cs=Math.cos(yaw);
     slope=clamp(surface(x+cs*s*.115+sn*footZ,z-sn*s*.115+cs*footZ)-surface(x,z),-.09,.09)
   }
   const length=.834+up-.158*step-slope;
   const flex=Math.acos(clamp(Math.hypot(footZ,length)/.837,.42,.999));
   const hip=rider?-.83:-Math.atan2(footZ,length)-flex+.04;
   const knee=rider?1.18:flex*2-.081;
   pivot(leg,B.Base,s*.112,.951,0,hip,0,rider?s*.713:s*.032);
   pivot(leg+1,leg,s*.112,.516,.018,knee,0,rider?-s*.652:0);
   pivot(leg+2,leg+1,s*.112,.117,0,rider?-.487:-hip-knee+.46*step*(1-air)-.074*move*Math.cos(p*tau));
   const arm=s<0?B.Upper:B.OtherUpper;
   let shoulder=-.125+.37*s*Math.cos(phase)*move,elbow=-.2-.29*move,spread=.092,twist=0;
   if(rider){shoulder=-.545;elbow=-.714;twist=-s*.182}
   if(support){shoulder=-.285-.456*action;elbow=-.97-.1*oscillate;twist=-s*.3}
   if(!civil&&!support){
     if(spec.reach>3){
       shoulder-=s===1?1.349*action:.838*action;
       elbow-=s===1?.012:1.137*action;spread+=s===1?.035:.77*action;
     }else if(s<0){
       shoulder+=.58*recover-1.78*action;elbow-=.75*recover-.32*action;spread+=.311*recover;
     }else if(!rider){shoulder=-.25-.42*recover;elbow=-.775;spread=.17}
   }
   if(working){
     shoulder=gather?-.42-.391*wind:s<0?-.57-1.08*lift:-.366-.386*down;
     elbow=gather?-.21-.9*down:s<0?-.33-.39*lift:-.473-.31*wind;
     twist=-s*(gather?.269:.197);spread=.124
   }
   pivot(arm,B.Chest,s*.225,1.407,0,shoulder,twist,s*spread);
   pivot(arm+1,arm,s*.243,1.088,.002,elbow);
 }
 pack(data,offset,B.Base,B.Tool);
 if(civil){
   hide(B.Hammer);hide(B.Axe);hide(B.Pick);
   if(working&&!gather){
     const head=u.job!=='collect'?B.Hammer:job?.kind==='tree'?B.Axe:B.Pick;
     palette[head].copy(pivot(B.Tool,B.Fore,-.247,.773,.054,.56+.36*down-.1*lift))
   }else hide(B.Tool);
   for(let i=0;i<4;i++){
     if(u?.load&&u.good===i)palette[B.Grain+i].copy(palette[B.Chest]);else hide(B.Grain+i)
   }
   pack(data,offset,B.Tool,B.Pick+1)
 }
}
