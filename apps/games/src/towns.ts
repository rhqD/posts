import * as T from 'three';
import {masonry} from './surfaces';
import {camps,land,houses,mills,tau,clamp} from './map';
import {rng,Builder,color,stamp,batch,sway} from './mesh';
const beam=0x593821,wood=0x845639,brick=0x985534,slate=0x34343a,ink=0x100f0e,gold=0xc99849,limestone=0xc7b597;
export class Mason extends Builder{
  codes:number[]=[];finish=-1;
  add(g:T.BufferGeometry,c:number|T.Color,...args:any[]){
    super.add(g,c,...args as [number,number,number]);
    let k=this.finish;
    if(k===-1){
      if(c===beam||c===wood||c===0x79513a||c===0x663f21||c===0x9b6036||c===0x8c2a1d||c===0xa65c2e)k=args[3]>args[4]?2.2:2;
      else if([ink,slate,gold,0x1b416e,0xf7bc65,0xf2bd64].includes(c as number))k=4;
      else k=0
    }
    while(this.codes.length<this.positions.length/3)this.codes.push(k);
    return this
  }
  geometry(){const g=super.geometry();g.setAttribute('surfaceType',new T.Float32BufferAttribute(this.codes,1));return g}
}
export function cottage(i:number,variant:number){
 const b=new Mason(),timber=i===1?0x8c2a1d:beam,c=camps[i];
 const wall=[0xd4c4a5,0xeadbc4,0xd9b681,0x936948][i];
 const roof=i===0?[0x873d26,0x9e4f32,0x424b56][variant]:i===2?0xbb703a:c.roof;
 b.box(0x84756a,0,.04,0,3.19,1.37,2.56);
 b.finish=3;b.box(wall,0,1.19,0,3,1.72,2.41);b.finish=-1;
 for(const side of [-1,1]){
  for(let j=-1;j<=1;j++){
    b.box(timber,j*1.455,1.2,side*1.22,.13,1.86,.119);
    if(j<1){
     const x=.7+j*1.4;
     if(j===-1&&side===1){
       b.box(timber,x,.88,1.264,.8,1.43,.125); b.box(0x9b6036,x,.86,1.334,.56,1.19,.045);
       b.box(0xba9f80,x,.14,1.46,.95,.29,.5)
     }else{
       b.box(timber,x,1.18,side*1.25,.69,.77,.08);
       b.box(ink,x,1.18,side*1.3,.51,.57,.061);
       b.box(wood,x,1.19,side*1.334,.046,.55,.039);
       for(const j of [-1,1]){
          b.box(wood,x+j*.433,1.19,side*1.334,.197,.622,.05);
          b.box(beam,x,1.18+j*.155,side*1.344,.519,.035,.04);
       }
       b.box(timber,x,.8,side*1.29,.85,.1,.26);
     }
    }
  }
  for(const y of [1.89,.36])b.box(timber,0,y,side*1.25,3.14,.143,.138);
  b.box(timber,side*1.52,1.17,0,.12,1.65,.13);
  b.box(ink,side*1.52,1.17,-.6,.08,.66,.47);
  b.box(beam,side*1.58,1.17,-.6,.064,.67,.037);
  for(const dy of [-.32,0,.32])b.box(wood,side*1.58,1.17+dy,-.6,.089,.056,.566);
  b.box(wood,side*1.548,1.215,.52,.096,1.332,.11,.643);
  b.box(beam,side*1.529,.49,0,.099,.124,2.46);
 }
 if(i===2){
   b.box(0xffe3af,0,2,0,3.39,.25,2.76);
   b.cyl(0xd09c52,0,2.19,0,1.15,1.23,.36,12);
   b.rock(variant===1?0xd2792d:c.roof,0,2.24,0,1.21,1,1.21,0,1);
   b.cyl(gold,0,3.37,0,.035,.1,.62,6)
 }else{
   const steep=i===1?.61:i===3?1.1:.85;
   b.finish=3;b.box(wall,0,1.89,0,2.96,1.67,1.67,Math.PI/4);b.finish=-1;
   for(const d of [-1,1]){
     b.box(timber,d*1.53,1.9,0,.135,.12,2.37);
     b.box(timber,d*1.52,2.474,0,.132,1.142,.1);
     for(const sign of [-1,1]){
       b.box(beam,d*1.54,2.34,sign*.51,.092,.106,1.31,sign*.698);
       b.box(beam,d*1.521,.673,sign*.79,.108,.086,.818,-sign*.778)
     }
   }
   for(const sign of [1,-1]){
    const tilt=Math.atan(steep)*sign;
    b.box(beam,0,2.04+.62*steep,sign*.69,3.65,.153,1.86*Math.hypot(1,steep),tilt);
    b.finish=1;for(let j=0;j<7;j++){
      const t=j*.25;
      b.box(color(roof,rng()*.25+.86),0,2.21+(.66-.75+t)*steep,sign*(1.53-t),3.69,.159,.38*Math.hypot(1,steep),tilt*.88);
    }
    b.finish=-1;for(const dir of [-1,1])b.box(wood,dir*1.82,2.02+.63*steep,sign*.77,.123,.19,1.76*Math.hypot(1,steep),tilt);
   }
   b.box(color(roof,.64),0,2.26+1.44*steep,0,3.86,.21,.23);
   b.box(0xc2a382,-1.04,3.04,-.56,.46,1.43,.45);b.box(brick,-1.04,3.77,-.56,.56,.18,.56);
 }
 b.cyl(wood,1.56,.45,1.47,.31,.29,.84,8);
 for(const y of [.24,.68])b.cyl(slate,1.56,y,1.47,.328,.328,.07,8);
 return b.geometry();
}
function windowSlots(b:Builder,x:number,z:number,y:number,r:number,n:number,h=.74){
 for(let i=0;i<n;i++){
  const a=i*tau/n,dx=Math.sin(a),dz=Math.cos(a);
  b.box(ink,x+dx*r,y,z+dz*r,h*.382,h,.074,0,a);
  b.box(0xcdb284,x+dx*(r+.025),y-h*.5,z+dz*(r+.025),h*.6,.12,.18,0,a);
 }
}
export function spire(b:Mason,x:number,z:number,y:number,r:number,h:number,shade:number,sides=12){
 b.cyl(0x344359,x,y,z,r,r*.94,.25,sides);
 const layers=9;b.finish=1;
 for(let i=0;i<layers;i++){
   const a=i/layers,d=(i+1)/layers;
   b.cyl(color(shade,.77+a*.48),x,y+(i+.5)*h/layers+.12,z,Math.max(.01,r*(1-d)**1.24),r*(1-a)**1.24+.061,h/layers+.041,sides);
 }
 b.finish=-1;b.cyl(gold,x,y+h+.16,z,.036,.126,.52,6);
 b.rock(gold,x,y+h+.46,z,.117,.132,.117);
}
function keep(b:Mason,roof:number){
 function tower(x:number,z:number,r:number,h:number,cone=true){
   const n=16;
   b.cyl(0x8d846d,x,.48,z,r,r*1.14,1.88,n);
   b.cyl(0xc7b99f,x,(h+.54)/2,z,r*.944,r,h-.54,n);
   for(const y of [1.17,h-1.52,h-.33]){
    b.cyl(y<2?0xb09b80:0xd1bb95,x,y,z,r*1.025,r*1.005,.174,n);
   }
   for(let i=0;i<h*r*3;i++){
    const a=Math.floor(rng()*n)*tau/n,y=1.5+Math.floor(rng()*(h-2)*3)/3;
    b.box(color(0xc3af91,.82+rng()*.49),x+Math.sin(a)*r*.94,y,z+Math.cos(a)*r*.94,.36,.17,.065,0,a)
   }
   windowSlots(b,x,z,h-.95,.924*r,8,.785);
   for(let a=0;a<8;a++){
     const angle=a*tau/8;
     b.box(0xb7a98f,x+Math.sin(angle)*.959*r,h-.562,z+Math.cos(angle)*.959*r,.445,.113,.145,0,angle);
   }
   for(let j=0;j<n;j++){
     const a=j*tau/n;
     b.box(0xa79984,x+Math.sin(a)*r,h-.37,z+Math.cos(a)*r,.202,.455,.202,0,a)
   }
   b.cyl(0xc8b89b,x,h-.19,z,1.112*r,.93*r,.55,n);
   b.cyl(limestone,x,h+.14,z,r*1.127,r*1.127,.32,n);
   if(cone)spire(b,x,z,h+.37,r*1.39,r*2.6,roof);
   else{
    for(let i=0;i<10;i++){
     const a=i*tau/10;
     b.box(limestone,x+Math.sin(a)*r,h+.56,z+Math.cos(a)*r,.41,.51,.33,0,a);
    }
   }
 }
 b.box(0x908379,0,.15,0,8.55,1.3,7.57);
 b.box(limestone,0,2.95,-.8,4.36,5.4,3.83);
 b.box(0xb69a76,0,5.22,-.8,4.75,.3,4.2);
 b.finish=1;for(let i=0;i<8;i++){
   b.box(color(roof,.79+.05*i),0,5.55+i*.34,-.8,5.21-i*.39,.41,4.6-i*.5);
 }
 b.finish=-1;for(const x of [-1.48,-.76,0,.76,1.48]){
   b.box(ink,x,4.41,1.161,.37,1.15,.17);b.box(wood,x,4.41,1.26,.063,1.09,.081);
   b.box(0xc3ae8b,x,3.824,1.274,.513,.121,.22);
   for(const y of [4.25,4.67])b.box(wood,x,y,1.251,.353,.041,.079)
 }
 for(const s of [-1,1]){
   b.box(0xcebb9d,s*3.78,1.58,0,.67,3.44,6.24);b.box(0xb5a080,s*3.78,3,0,.8,.18,6.5);
   for(let n=-3;n<=3;n++)b.box(limestone,s*3.78,3.58,n*.83,.71,.56,.52);
   b.box(limestone,s*2.32,1.66,3.28,2.98,3.43,.85);
   for(let n=0;n<4;n++)b.box(0xe6cfa6,s*(.41+n*.81),3.61,3.28,.46,.6,.84);
   tower(s*3.73,-2.87,1.09,5.26,true);
   tower(s*3.73,3.04,1.145,3.95,false);
 }
 b.box(limestone,0,3.11,3.28,2.38,.62,.84);
 b.box(0x372b2c,0,1.25,3.31,1.84,2.7,.47);
 for(let i=-3;i<=3;i++)b.box(0x79513a,i*.238,1.35,3.69,.223,2.54,.145);
 for(let j=0;j<5;j++)b.box(0x988370,0,.574-j*.14,4.028+j*.25,2.25+j*.163,.29,.39);
 for(const side of [-1,1]){
    for(let j=0;j<8;j++)b.box(0xb8a586,side*1.043,.157+j*.252,3.774,.344,.24,.33);
    for(let j=0;j<3;j++){
      b.box(slate,side*.49,.93+.578*j,3.79,.83,.074,.07);
      for(let n=0;n<3;n++)b.rock(gold,side*(.194+.282*n),.93+.578*j,3.839,.025,.029,.024)
    }
    b.box(beam,side*.058,1.619,3.772,.091,1.998,.087);
    b.box(gold,side*.227,1.411,3.825,.061,.15,.067)
 }
 for(let j=-3;j<=3;j++)b.box(beam,j*.235,2.489,3.68,.217,.808-Math.abs(j)*.114,.129);
 for(let j=0;j<=10;j++){
   const a=j*Math.PI/10;
   b.box(0xc7ae87,Math.cos(a)*1.04,1.99+Math.sin(a)*1.04,3.75,.35,.29,.28,0,0,a)
 }
 for(const s of [-1,1]){
   b.box(0x1b416e,s*2,2.36,3.776,.81,1.89,.122);
   b.box(gold,s*2,2.511,3.85,.07,.851,.041);
   b.box(gold,s*2,2.67,3.85,.478,.071,.041);
   for(const d of [-1,1]){
      b.box(gold,s*2+.146*d,2.298,3.85,.056,.375,.04,0,0,-d*.735);
      b.box(gold,s*2+.367*d,2.349,3.85,.024,1.757,.03)
   }
   b.box(gold,s*2,1.529,3.85,.773,.055,.04);
   b.box(gold,s*2,3.26,3.85,1.02,.092,.11)
 }
 tower(-1.12,-1.37,1.38,8.29);
 tower(1.62,.04,.95,7.12);
}
function palace(b:Builder,i:number,roof:number){
 if(i===1){
  b.box(0x9f9280,0,.2,0,7.8,1.4,6.8);
  for(let j=0;j<4;j++){
    const y=j*2.63+.9,w=4.39-j*.73;
    b.box(0xd7b077,0,y+.99,0,w*1.45,2.31,w*1.39);
    for(const a of [-1,1])for(let k=-2;k<=2;k++){
      b.cyl(0xb3341b,k*w*.376,y+1,a*w*.709,.14,.18,2.38,8);
      b.cyl(0xab291a,a*w*.74,y+.98,k*w*.35,.15,.18,2.34,8);
    }
    for(let k=0;k<4;k++)b.cyl(color(roof,1.31-k*.137),0,y+2.13+k*.37,0,(w*.83-k*.42)*1.41,(w-k*.42)*1.41,.46,4);
    for(const a of [1,-1])for(const t of [1,-1])b.beam(gold,[a*w*.78,y+2.14,t*w*.78],[a*w,y+2.43,t*w],.095);
  }
 }else if(i===2){
   for(const t of [-1,1])for(const d of [-1,1]){
     b.cyl(0xffdea2,t*3.6,3.39,d*2.9,.61,.99,7.46,10);
     b.cyl(0xb78a49,t*3.6,6.3,d*2.9,.95,.9,.28);
     windowSlots(b,t*3.6,d*2.9,6.74,.631,5,.61);
     spire(b,t*3.6,d*2.9,7.14,.91,1.95,roof);
   }
   b.box(0xffd8a1,0,2.07,0,7.52,4.74,6.42);b.box(0xf5c183,0,4.46,0,7.86,.42,6.82);
   b.cyl(0xffe7a4,0,5.1,0,3.29,3.29,1.27,16);windowSlots(b,0,0,5.07,3.22,16,.93);
   b.cyl(gold,0,5.84,0,3.47,3.47,.29,16);
   b.rock(roof,0,6.04,0,3.44,3.66,3.44,0,2);b.cyl(gold,0,9.9,0,.08,.29,1.3);
   for(const s of [-1,0,1])b.box(ink,s*1.85,1.54,3.28,1.22,3.29,.21);
 }else{
    b.box(0x927366,0,.28,0,8.78,1.5,6.8);
    for(let j=0;j<3;j++){
      const y=j*2.61+.75,w=4-j*.96;
      b.box(0xa65c2e,0,y+.97,0,w*1.82,2.62,w*1.46);
      for(let n=-3;n<=3;n++)b.box(beam,n*w/3.5,y+1.2,.75*w,.31,2.71,.27);
      for(const s of [-1,1])b.box(roof,s*w*.54,y+2.86,0,w*1.36,.44,w*1.93,0,0,-s*.61);
    }
    for(const s of [-1,1])for(const z of [-1,1]){
      b.cyl(wood,s*3.98,2.35,z*3.11,1.12,1.29,5.11,6);spire(b,s*3.98,z*3.11,4.91,1.61,2.8,roof,6);
    }
 }
}

function pennant(){
 const b=new Builder();
 for(let j=0;j<9;j++){
   const x=.13+.236*j;
   b.box(0xffffff,x,-.57,.02*Math.sin(j*.64),.252,1.21-.047*j,.04);

 }
 return b.geometry();
}
export function towns(scene:T.Scene){
 const flagMat=sway(.18,0,'z','x'), rotors:T.Group[]=[],chimneys:number[][]=[];
 const flag=pennant();
 const emblem=new Builder().box(gold,.92,-.57,0,.44,.44,.09,0,0,.785).geometry();
 camps.forEach(({x,z,roof,color:shade},i)=>{
   const f=i===1||i===3?-1:1;
   const b=new Mason().place(x,1.4,z,f<0?Math.PI:0);
   if(i===0)keep(b,roof);else palace(b,i,roof);
   const u=i===0?-1.12:0,v=i===0?-1.37:0;
   b.cyl(0x663f21,u,11.2,v,.044,.074,6.69);
   b.rock(gold,u,14.6,v,.15,.15,.15);
   b.mesh(scene,masonry);
   const banner=new T.Mesh(flag,flagMat.clone());
   banner.material.onBeforeCompile=flagMat.onBeforeCompile;
   const mark=new T.Mesh(emblem,sway(.18,0,'z','x'));banner.add(mark);
   banner.material.color.set(shade);banner.position.set(x+u*f,15.6,z+f*v);scene.add(banner);
   for(let j=0;j<3;j++){
     const cottages=houses.filter(a=>a[2]===i).filter((_,n)=>n%3===j);
     const m=batch(scene,cottage(i,j),cottages.length,masonry);
     cottages.forEach(([hx,hz,,a,s],k)=>{
       const y=land(hx,hz);stamp(m,k,hx,y,hz,a,s*1.067,s*1.289,s*1.08);
       if(i!==2&&k%2===0)chimneys.push([hx-(1.04*Math.cos(a)+.56*Math.sin(a))*s,y+4.95*s,hz+(-.56*Math.cos(a)+1.04*Math.sin(a))*s])
     })
   }
 });
 for(const [x,z,i] of mills){
   const y=land(x,z),a=z>0?.53:2.62,b=new Mason().place(x,y,z,a);
   b.cyl(0xefdcb1,0,1.87,0,1.03,1.65,5.28,12);
   b.box(beam,0,1,1.51,.86,2.13,.22);
   b.cyl(beam,0,3.96,0,1.26,1.23,.22,12);
   windowSlots(b,0,0,2.93,1.18,7);
   spire(b,0,0,4.48,1.49,2.11,i===0?0x834731:camps[i].roof);
   b.mesh(scene,masonry);
   const disk=new T.Group();disk.position.set(x+Math.sin(a)*1.74,y+4.32,z+Math.cos(a)*1.74);disk.rotation.y=a;scene.add(disk);
   const rotor=new T.Group();disk.add(rotor);rotors.push(rotor);
   for(let j=0;j<4;j++){
     const blade=new Builder();
     blade.box(wood,0,1.64,0,.13,3.69,.14);
     blade.box(0xfff0c9,.43,2.1,0,.79,2.56,.08);
     for(let t=0;t<6;t++)blade.box(0x855833,.4,.86+t*.5,.052,.89,.047,.05);
     blade.mesh(rotor).rotation.z=j*Math.PI*.5;
   }
   new Builder().rock(beam,0,0,.13,.37,.36,.27).mesh(rotor);
 }
 const mist=document.createElement('canvas');mist.width=mist.height=96;
 const c=mist.getContext('2d')!,grad=c.createRadialGradient(48,48,0,48,48,48);
 grad.addColorStop(0,'#efe5dbbf');grad.addColorStop(.45,'#e6dcd69f');grad.addColorStop(1,'#d2c6b300');c.fillStyle=grad;c.fillRect(0,0,96,96);
 const smokeMat=new T.MeshBasicMaterial({transparent:true,map:new T.CanvasTexture(mist),opacity:.137,depthWrite:false});
 smokeMat.onBeforeCompile=s=>{
   s.vertexShader=s.vertexShader.replace('#include <project_vertex>',`
      vec4 mvPosition=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
      mvPosition.xy+=position.xy*length(instanceMatrix[0].xyz);
      gl_Position=projectionMatrix*mvPosition;`);
 };
 const smoke=batch(scene,new T.PlaneGeometry(2,2),chimneys.length*8,smokeMat,false);smoke.frustumCulled=false;
 return (t:number,q:number)=>{
   rotors.forEach((o,i)=>o.rotation.z=-t*.61+i+.56);
   smoke.visible=q>0;
   if(q===0)return;
   chimneys.forEach(([x,y,z],j)=>{
     for(let i=0;i<8;i++){
       const age=(t*.21+i*.125+j*.071)%1;
       stamp(smoke,j*8+i,x+age**2*1.7,y+age*2.59,z+.14*Math.sin(age*7+j),age*4,.16+.65*Math.sin(age*3.14));
     }
   });smoke.instanceMatrix.needsUpdate=true;
 }
}
