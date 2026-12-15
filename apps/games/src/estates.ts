import {historicEstate} from './landmarks';
import * as T from 'three';
import {Builder,material,sway,color} from './mesh';
import {Mason,cottage,spire} from './towns';
import {masonry} from './surfaces';
import {Kind,catalogue} from './settlement';
import {tau,random} from './map';
const oak=0x593821,warm=0x845639,pale=0xd7c8a6,slate=0x384658,blue=0x184b89,
 iron=0x343436,gold=0xd9ae5d,ink=0x201b1b,stone=0xb8a789;
function roof(b:Mason,x:number,y:number,z:number,w:number,d:number,rise:number,c:number){
  const theta=Math.atan2(rise,d*.5),span=Math.hypot(d/2,rise);
  for(const s of [-1,1]){
    for(let j=0;j<10;j++)b.box(pale,x,y+rise*(j+.5)/10,z,w-.52,rise*.11,Math.max(.01,(d-.53)*(1-j/10)));
    b.finish=1;
    b.box(c,x,y+rise*.5+.09,z+s*d*.25,w,.166,span+.16,s*theta);
    b.finish=-1;
    b.box(oak,x,y,z+s*d*.5,w+.088,.18,.16);
    for(const a of [-1,1])b.box(warm,x+a*w*.5,y+rise*.5+.038,z+s*d*.25,.109,.16,span+.18,s*theta)
  }
  b.box(oak,x,y+rise+.11,z,w+.33,.16,.235)
}
function timber(b:Mason,x:number,y:number,z:number,w:number,h:number,d:number,entry=false){
 b.finish=3;b.box(pale,x,y+h/2,z,w,h,d);b.finish=-1;
 for(const s of [-1,1]){
   for(const dy of [.09,h*.94]){
     b.box(oak,x,y+dy,z+s*d*.5,w+.17,.176,.178);
     b.box(oak,x+s*w*.5,y+dy,z,.178,.176,d+.16)
   }
   for(const a of [-1,0,1])b.box(oak,x+s*w*.5,y+h/2,z+a*d*.5,.16,h,.16);
   for(const a of [-1,1]){
     const u=x+a*w*.31,v=z+s*(d/2+.036);
     b.box(oak,x+a*w*.174,y+h/2,v,.13,h,.16);
     b.box(warm,u,y+h*.56,v,.789,1.08,.218);
     b.box(ink,u,y+h*.56,v+s*.065,.618,.91,.13);
     b.box(warm,u,y+h*.56,v+s*.16,.056,.93,.052);
     b.box(warm,u,y+h*.56,v+s*.16,.614,.056,.058);
     b.box(oak,u,y+h*.56-.526,v+s*.074,.916,.108,.32);
     b.beam(oak,[x+a*w*.5,y+h*.31,v],[x+a*(w*.5-.54),y+h-.14,v],.073,4);
     b.beam(warm,[x+s*w*.5,y+.2,z],[x+s*w*.5,y+h-.08,z+a*d*.5],.09,4);
   }
 }
 if(!entry)return;
 for(const s of [-1,1]){
   b.box(oak,x+s*.66,y+1.08,z+d*.5+.12,.168,2.24,.213);
   for(let i=0;i<4;i++)b.box(warm,x+s*(.071+i*.151),y+.999,z+d*.5+.065,.144,2,.1);
   for(const v of [.5,1.63])b.box(iron,x+s*.328,y+v,z+d*.5+.151,.6,.084,.06);
   b.rock(gold,x+s*.117,y+1,z+d*.5+.19,.052,.09,.05);
 }
 b.box(oak,x,y+2.11,z+d*.5+.106,1.59,.18,.24)
}
function barrel(b:Mason,x:number,z:number,s=1,y=0){
 b.cyl(warm,x,y+.422*s,z,.306*s,.352*s,.838*s,10);
 for(const h of [.106,.632,.806])b.cyl(iron,x,y+h*s,z,(.37-h*.054)*s,(.37-h*.054)*s,.057*s,10)
}
function crates(b:Mason,x:number,z:number){
 for(let j=0;j<3;j++){
   const u=x+.784*(j===1?1:0),y=.36+(j===2?.72:0);
   b.box(warm,u,y,z,.76,.69,.7);
   for(const s of [-1,1]){
     b.box(oak,u,y+.29*s,z,.79,.078,.76);
     b.box(oak,u+.31*s,y,z,.081,.67,.78)
   }
   b.box(oak,u,y,z+.36,.84,.079,.063,0,0,.68)
 }
}
export function streamers(g:T.Group,x:number,y:number,z:number,s=1){
 const b=new Builder();
 b.cyl(oak,x,y+s*.86,z,.032,.052,s*2,7);b.rock(gold,x,y+1.903*s,z,.079,.12,.079);
 b.mesh(g);
 const f=new Builder();
 for(let i=0;i<9;i++){
   f.box(blue,(i+.5)*.182,-.41,.012,.19,.888-.03*i,.043);
   for(const d of [-1,1])f.box(gold,(i+.5)*.182,-.41+d*(.351-.014*i),.012,.19,.045,.064);
 }
 f.box(gold,.58,-.4,.017,.275,.275,.085,0,0,.785);
 const flag=f.mesh(g,sway(.197,0,'z','x'));flag.scale.setScalar(s);flag.position.set(x,y+s*1.81,z)
}
// The tower is part of the same masonry batch as the walls.
function turret(b:Mason,x:number,z:number,r:number,h:number,cap:boolean){
 const n=12;
 b.cyl(0xcab999,x,h*.5-.15,z,r*.934,r,h+.3,n);
 for(const y of [.5,h*.51,h-1.45,h-.31])b.cyl(0xe3d1b3,x,y,z,r*1.025,r*1.047,.164,n);
 for(let i=0;i<n;i++){
   const a=i*tau/n,s=Math.sin(a),c=Math.cos(a);
   if(i%2===0){
     b.box(ink,x+s*r*.92,h-.88,z+c*r*.92,.223,.735,.08,0,a);
     b.box(pale,x+s*r*.96,h-1.26,z+c*r*.96,.384,.093,.14,0,a);
   }
   b.box(0xad9b80,x+s*r,h-.13,z+c*r,.202,.32,.148,0,a);
   if(!cap)b.box(pale,x+s*r,h+.334,z+c*r,.286,.519,.258,0,a)
 }
 b.cyl(stone,x,h+.016,z,r*1.179,r*1.073,.234,n);
 if(cap){
   spire(b,x,z,h+.178,r*1.366,r*2.173,0x244367);
   b.cyl(gold,x,h+.266,z,r*1.438,r*1.438,.089,12);
 }
}
function arms(b:Mason,x:number,y:number,z:number,w:number){
 b.finish=4;
 b.box(blue,x,y,z,w,1.58*w,.075);
 for(const s of [-1,1])b.box(gold,x+s*.452*w,y,z+.05,.053*w,1.58*w,.036);
 b.box(gold,x,y,z+.06,.46*w,.46*w,.08,0,0,.785);
 b.box(gold,x,y+w*.8,z+.028,1.24*w,.081,.12);
 b.finish=-1;
}
function hall(b:Mason,g:T.Group,level:number){
 b.box(stone,0,.023,0,7.17,1.41,5.22);
 timber(b,0,.61,-.13,6.66,2.81,4.56,true);
 timber(b,0,3.36,-.13,6.92,1.81,4.81);
 roof(b,0,5.132,-.13,7.556,5.53,1.96,[slate,0x98492e,0x465871,0x233f67][level-1]);
 for(const s of [-1,1]){
   if(level<3){
     b.box(0x928574,s*2.7,.33,2.54,1.788,1.22,1.21);
     for(const dx of [-.639,.639])b.box(oak,s*2.67+dx,1.88,2.813,.171,2.81,.191);
     b.finish=1;b.box(slate,s*2.59,3.043,2.74,2.113,.16,1.889,.433);b.finish=-1;
   }else{
     turret(b,s*2.992,2.101,.901,6.49,level>=4);
     arms(b,s*2.992,3.795,3.054,.846);
   }
   if(level>=2){
     const x=s*1.673;
     b.box(pale,x,5.795,1.746,1.016,1.19,1.258);
     b.box(oak,x,5.824,2.41,.654,.776,.128);
     b.box(ink,x,5.818,2.483,.452,.597,.048);
     b.box(warm,x,5.818,2.514,.059,.627,.049);
     for(const a of [-1,1])b.box(slate,x+a*.32,6.447,1.77,.859,.114,1.691,0,0,-a*.536);
     b.box(pale,x,5.468,2.448,.924,.12,.201);
     streamers(g,s*3.342,6.678,-1.45,.697);
   }
   if(level>=4)turret(b,3.075*s,-1.806,.799,7.39,true);
   b.box(blue,s*1.61,3.239,2.724,.622,2.84,.096);
   for(const y of [2.047,4.417])b.box(gold,s*1.61,y,2.79,.635,.068,.062);
   b.box(gold,s*1.61,3.32,2.793,.352,.352,.08,0,0,.787);
   b.box(stone,s*3.29,4.975,-1.45,.59,3.36,.61);
   b.box(0x845239,s*3.29,6.625,-1.45,.69,.258,.732);
 }
 for(let j=0;j<5;j++)b.box(stone,0,.51-j*.152,2.46+j*.266,2.634+j*.216,.292,.355);
 for(let j=0;j<6;j++)b.box(j%2?linen:blue,-.96+.384*j,2.86,2.798,.391,.105,1.4,.37);
 if(level>=2){
   b.box(stone,0,3.38,2.662,2.733,.24,1.06);
   for(let j=-4;j<=4;j++)b.box(pale,j*.311,3.802,3.063,.104,.66,.118);
   b.box(level>=4?gold:oak,0,4.129,3.063,2.759,.12,.179);
   arms(b,0,3.681,3.203,.76);
 }
 if(level>=4){
   b.cyl(gold,0,7.588,-.246,1.843,1.843,.139,12);
   for(const side of [-1,1])b.box(gold,0,5.207,-.13+side*2.827,7.496,.104,.116);
 }
 b.cyl(stone,0,6.55,-.246,1.163,1.292,2.092,8);
 for(let j=0;j<8;j++){
   const a=j*tau/8;
   b.box(ink,Math.sin(a)*1.108,7.011,Math.cos(a)*1.108-.246,.472,.923,.109,0,a);
 }
 spire(b,0,-.246,7.545,1.773,2.17,0x354f68,8);
 streamers(g,0,9.98,-.246,1.06);
 crates(b,-3.32,3.023);barrel(b,2.548,3.008);barrel(b,3.33,2.882,.83);
}
const linen=0xf0dfaf;
function windmill(b:Mason,g:T.Group,level:number){
 b.cyl(stone,0,1.89,0,1.09,1.72,5.54,14);
 b.box(oak,0,.976,1.51,.96,2.15,.276);
 for(const y of [2.24,3.845,4.43])b.cyl(oak,0,y,0,1.77-y*.13,1.77-y*.13,.136,14);
 for(let i=0;i<7;i++){
   const a=i*tau/7;b.box(ink,1.29*Math.sin(a),3.1,1.29*Math.cos(a),.33,.686,.14,0,a);
 }
 spire(b,0,0,4.51,1.545,1.93,level>=3?slate:0x883a24);
 if(level>=2){
   const r=1.941;
   b.cyl(warm,0,2.362,0,r,r,.167,14);
   for(let i=0;i<14;i++){
     const a=i*tau/14;
     b.box(oak,Math.sin(a)*r,2.674,Math.cos(a)*r,.084,.576,.079,0,a);
     b.box(level===4?gold:warm,Math.sin(a)*r*.976,2.978,Math.cos(a)*r*.976,.899,.103,.078,0,a);
   }
   for(const side of [-1,1])barrel(b,side*1.623,.845,.92);
 }
 if(level>=3)streamers(g,0,6.674,0,.83);
 if(level===4)for(const side of [-1,1])arms(b,side*.831,1.38,1.433,.656);
 const f=new Builder();
 for(let j=0;j<4;j++){
   const a=j*tau/4;
   const board=(x:number,y:number,w:number,h:number,c:number,z:number)=>f.box(c,x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a),z,w,h,.089,0,0,a);
   board(0,1.722,.123,3.73,warm,0);board(.45,2.14,.839,2.64,linen,.03);
   for(let k=0;k<6;k++)board(.437,.862+k*.514,.91,.048,oak,.088)
 }
 f.rock(iron,0,0,.128,.31,.31,.17);
 const rotor=f.mesh(g);rotor.position.set(0,4.137,level>=2?2.135:1.743);rotor.name='rotor'
}
function frontier(b:Mason,g:T.Group,k:Kind,age:number){
 const tiles=age>=4?0x284e73:age>=3?slate:0x913f27;
 if(k==='palisade'){
   for(let i=-4;i<=4;i++){
     const h=1.96+.12*Math.cos(i*5);
     b.cyl(i%2?warm:oak,i*.33,h/2-.14,0,.16,.19,h+.28,8);
     b.cyl(0xbc8750,i*.33,h+.14,0,.01,.16,.29,8)
   }
   for(const s of [-1,1])for(const h of [.64,1.56])b.box(oak,0,h,.19*s,3,.16,.11)
 }else if(k==='wall'||k==='gate'){
   const gate=k==='gate',h=gate?3.55:2.73;
   for(let i=0;i<9;i++)for(let j=-3;j<=3;j++){
     const x=j*.432+(i%2?.07:-.07);
     if(gate&&i<6&&Math.abs(x)<.86)continue;
     b.box((i+j)%3?stone:0xc8b99e,x,(i+.5)*h/9,0,.422,h/9-.013,.96)
   }
   b.box(pale,0,h,0,3,.19,1.07);
   for(let i=-2;i<=2;i++)b.box(0xe0caaa,i*.631,h+.27,0,.35,.55,.97);
   if(gate){
     for(const side of [-1,1]){
       b.box(oak,.91*side,1.17,0,.12,2.5,1.04);
       b.box(oak,0,2.43,.51*side,1.98,.16,.12);
       for(let i=-2;i<=2;i++)b.box(iron,i*.33,2.33,side*.4,.073,.39,.08)
     }
     const door=new Mason();
     for(let j=0;j<10;j++)door.box(j%2?warm:oak,(j-4.5)*.17,1.11,0,.163,2.38,.42);
     for(const side of [-1,1]){
       for(const y of [.36,1.89])door.box(iron,0,y,.235*side,1.77,.13,.08);
       door.box(oak,0,1.13,.24*side,1.84,.23,.14);
       door.box(0xe1b368,0,1.13,.34*side,.26,.31,.09)
     }
     const leaf=door.mesh(g);leaf.name='gateDoor';leaf.visible=false;
     arms(b,0,3,.53,.68);streamers(g,0,h+.47,0,.66)
   }
 }else if(k==='watch'){
   for(const x of [-.76,.76])for(const z of [-.76,.76]){
     b.box(oak,x,2.14,z,.22,4.32,.22);
     b.beam(warm,[x,.41,z],[-x,3.8,z],.115);
     b.beam(warm,[x,.41,z],[x,3.8,-z],.115);
     b.box(stone,x,.43,z,.42,1,.42)
   }
   b.box(warm,0,4,0,2.23,.26,2.23);
   for(const s of [-1,1]){
     b.box(oak,0,4.46,s,2.15,.64,.16);b.box(oak,s,4.46,0,.16,.64,2.15);
     for(const x of [-1,1])b.box(oak,x,5,s,.153,1.85,.153)
   }
   spire(b,0,0,5.7,1.83,1.37,tiles);arms(b,0,4.31,1.14,.69);streamers(g,0,7,0,.69)
 }else if(k==='castle'){
   b.box(stone,0,1.93,0,5.96,4.14,5.42);
   for(const s of [-1,1]){
     for(const z of [-2.41,2.41])turret(b,s*2.62,z,.99,z<0?6.9:5.47,age===4||z<0);
     for(let i=-3;i<=3;i++){
       b.box(pale,i*.61,4.28,s*2.53,.367,.65,.48);
       b.box(pale,s*2.72,4.28,i*.61,.48,.65,.367)
     }
     for(const y of [.47,3.63]){b.box(pale,0,y,s*2.68,5.88,.22,.28);b.box(pale,s*2.95,y,0,.28,.22,5.45)}
     b.box(pale,s*1.15,1.58,2.77,.32,3.16,.36);
     arms(b,s*1.53,2.91,2.78,.73)
   }
   b.box(oak,0,1.45,2.733,2.11,2.97,.12);
   for(let i=-4;i<=4;i++)b.box(iron,i*.22,1.51,2.82,.055,2.9,.06);
   timber(b,0,4,-.5,3.94,2.43,3.16);
   roof(b,0,6.43,-.5,4.48,3.74,1.92,tiles);
   streamers(g,0,8.26,-.5,1.23)
 }else if(k==='monument'){
   for(let i=0;i<5;i++)b.box(i%2?pale:stone,0,.17+i*.21,0,7.48-i*.41,.29,7.28-i*.41);
   b.cyl(pale,0,3.1,0,2.26,2.39,4.27,12);
   for(let i=0;i<12;i++){
     const a=i*tau/12,x=Math.sin(a),z=Math.cos(a);
     b.box(blue,x*2.28,3.23,z*2.28,.64,2.33,.13,0,a);
     const u=2.53*Math.sin(a+.262),v=2.53*Math.cos(a+.262);
     b.cyl(pale,u,3.04,v,.168,.227,4.05,9);
     for(const y of [1.29,4.87])b.cyl(gold,u,y,v,.31,.31,.26,9)
   }
   b.cyl(stone,0,5.18,0,3.08,2.84,.61,12);
   for(let i=0;i<9;i++)b.cyl(i%3===0?gold:0xb57d38,0,5.59+i*.29,0,2.88*Math.sqrt(1-((i+1)/9)**2),2.88*Math.sqrt(1-(i/9)**2),.304,18);
   spire(b,0,0,8.01,.64,1.62,tiles);streamers(g,0,9.62,0,.97)
 }else if(k==='monastery'){
   b.box(pale,0,1.72,0,4.35,3.5,4.18);
   roof(b,0,3.5,0,4.85,4.71,1.66,tiles);
   turret(b,-1.41,1.43,.72,5.86,true);
   for(const s of [-1,1])for(let i=-1;i<=1;i++){
     b.box(stone,s*2.19,1.27,i*1.19,.29,2.62,.31);
     b.box(0x416078,s*2.19,2.52,i*1.19+.49,.12,1.26,.34)
   }
   b.box(oak,0,1.14,2.14,1.34,2.33,.15);
   for(let i=0;i<3;i++)b.cyl([gold,blue,pale][i],0,3.16,2.165+i*.05,.62-i*.175,.62-i*.175,.08,12,1.57);
   streamers(g,-1.41,7.54,1.43,.53)
 }else if(['range','stable','workshop','smith'].includes(k)){
   const w=catalogue[k].w-.72,h=k==='workshop'?3.04:2.45;
   timber(b,0,0,-.89,w,h,1.94,true);
   roof(b,0,h,-.89,w+.61,2.62,1.19,tiles);
   if(k==='range'){
     for(const x of [-1.65,0,1.65]){
       for(const s of [-1,1])b.beam(warm,[x+s*.44,.13,1.4],[x,1.59,1.08],.103);
       for(let i=0;i<4;i++)b.cyl([oak,linen,0x8d3626,linen][i],x,1.42,1.21+i*.051,.59-i*.14,.59-i*.14,.082,16,1.571)
     }
     streamers(g,1.85,h+1.13,-.88,.77)
   }else if(k==='stable'){
     roof(b,0,2.12,1.02,w+.49,2.22,.66,0x864528);
     for(let i=-2;i<=2;i++){
       b.box(oak,i*1.18,1.11,1.91,.16,2.22,.16);
       b.box(warm,i*1.18,.51,1,.15,.97,1.83);
       if(i!==2)for(const y of [.3,.77])b.box(warm,i*1.18+.59,y,1.91,1.15,.21,.14)
     }
     for(const x of [-1.76,.59,1.77]){
       b.box(x<0?oak:0x976442,x,1.14,1.63,.38,.96,.49,-.54);
       b.box(x<0?oak:0x976442,x,1.56,1.99,.41,.41,.81,.3);
       for(const s of [-1,1])b.box(ink,x+s*.11,1.8,1.78,.081,.31,.11);
       b.box(0xd9b67d,x,1.49,2.19,.43,.44,.062,.3)
     }
   }else if(k==='smith'){
     b.box(stone,1.14,2.44,-.74,.93,4.94,.93);b.box(pale,1.14,4.88,-.74,1.08,.36,1.08);
     b.box(stone,1.03,.92,.77,1.72,1.87,1.38);
     b.box(ink,1.03,.92,1.46,1.19,1.08,.07);b.box(0xed8b33,1.03,.64,1.51,.98,.44,.05);
     barrel(b,-1.24,1.09,.71);crates(b,-.6,.76)
   }else{
     crates(b,-1.65,.67);
     for(const x of [.37,1.82]){
       for(let i=0;i<8;i++)b.box(warm,x,1,1.23,.098,1.65,.13,0,0,i*Math.PI/8);
       b.cyl(iron,x,1,1.32,.214,.214,.22,12,1.57);
       for(let i=0;i<16;i++)b.box(oak,x+Math.sin(i*tau/16)*.83,1+Math.cos(i*tau/16)*.83,1.23,.36,.143,.19,0,0,-i*tau/16)
     }
   }
   if(age>=3)arms(b,0,h-.34,.19,.65)
 }
}
// Reuse the same foundations, scale and team banners as the generic estates.
// A missing or unknown architectural key falls through to the standard model.
function landmark(b:Mason,g:T.Group,kind:'hall'|'castle',level:number,style?:string){
 if(!style||!['jin','mongol','xia','song'].includes(style))return false;
 const fort=kind==='castle';
 const top=historicEstate(b,style,fort,level);
 streamers(g,0,top,style==='mongol'?-.55:-.16,fort?1.24:1);
 return true
}
export function estate(kind:Kind,level=1,style?:string){
 const b=new Mason(),g=new T.Group(),spec=catalogue[kind];
 if(kind==='dock'){
   for(let i=-8;i<=8;i++)b.box(i%3?warm:0x946846,0,.18,i*.277,4.84,.22,.263);
   for(const side of [-1,1]){
     for(const z of [-2.21,0,2.21]){
       b.cyl(oak,side*2.24,-.44,z,.15,.18,2.33,8);
       b.cyl(iron,side*2.24,.61,z,.164,.164,.12,8)
     }
     for(let j=0;j<4;j++)b.cyl(0x97663b,-1.62+j*.43,.57,side*1.78,.215,.18,.56,10)
   }
   timber(b,-.12,.29,-.82,3.16,1.96,1.89,true);
   roof(b,-.12,2.24,-.82,3.85,2.52,1.06,level>1?slate:0x93452d);
   streamers(g,-1.4,3.21,-.83,.87);
   b.cyl(oak,1.65,1.85,1,.13,.18,3.24,8);
   b.beam(warm,[1.65,3.17,1],[.69,3.17,2.66],.105,6);
   b.beam(oak,[1.65,1.87,1],[.91,3.17,2.26],.082,6);
   b.beam(iron,[.69,3.17,2.66],[.69,1.4,2.66],.033);
   b.box(warm,.69,1.26,2.66,.66,.58,.63);
   for(const x of [.48,.9])b.box(oak,x,1.26,2.66,.048,.61,.68);
   for(let i=0;i<4;i++)b.cyl(0xc3a56c,-1.42,.34+i*.061,.76,.36,.36,.05,12);
   b.mesh(g,masonry);return g
 }
 b.box(kind==='field'?0x78512d:0x887052,0,-.4,0,spec.w-.14,.92,spec.d-.14);
 if((kind==='hall'||kind==='castle')&&landmark(b,g,kind,level,style)){
   b.mesh(g,masonry);return g
 }
 frontier(b,g,kind,level);
 if(kind==='hall')hall(b,g,level);
 if(kind==='house'&&level===1){
   const cottageMesh=new T.Mesh(cottage(0,1),masonry);cottageMesh.castShadow=cottageMesh.receiveShadow=true;
   cottageMesh.scale.set(1.02,1.2,1.04);g.add(cottageMesh);
 }
 if(kind==='house'&&level>=2){
   const h=level>=3?4.102:3.63;
   timber(b,0,.06,0,3.178,2.19,2.54,true);
   timber(b,0,2.21,0,3.321,h-2.21,2.68);
   roof(b,0,h,0,3.87,3.241,1.251,level===2?0x92422c:0x384e68);
   b.box(stone,-1.123,h+.517,-.703,.552,2.01,.504);
   b.box(0x8a4a2c,-1.123,h+1.539,-.703,.655,.24,.646);
   if(level>=3){
     for(const x of [-1.501,1.501])for(const z of [-1.21,1.21])b.box(pale,x,1.088,z,.402,2.363,.395);
     arms(b,0,h-.894,1.543,.758)
   }
   if(level===4)turret(b,1.118,-.794,.59,h+1.03,true);
 }
 if(kind==='mill')windmill(b,g,level);
 if(kind==='market'){
   timber(b,0,.03,-.893,4.36,2.3,1.79,true);
   roof(b,0,2.28,-.893,4.83,2.345,1.12,level>2?slate:0x954027);
   for(const s of [-1,1]){
     b.box(oak,s*2.12,1.24,1.68,.127,2.51,.127);
     b.box(warm,s*1.38,.48,1.309,1.61,.887,.756);
     b.box(pale,s*1.38,.913,1.309,1.76,.092,.86);
     for(let i=-3;i<=3;i++)for(let j=-1;j<=1;j++)
       b.rock(s<0?0x9d3524:0xd6ad43,s*1.36+i*.215,1.033+.084*Math.cos(i+j),1.309+j*.239,.126,.156,.146,i+j)
   }
   for(let j=0;j<11;j++){
     const x=(j-5)*.426,c=j%2?linen:0x9b4429;
     b.box(c,x,2.366,.868,.432,.083,2.227,.25);
     b.box(c,x,1.941,1.934,.432,.337,.063)
   }
   if(level>2)streamers(g,0,3.5,-.89,.8);
   if(level>3)for(const s of [-1,1])arms(b,2.1*s,1.255,1.807,.51)
 }
 if(kind==='academy'){
   timber(b,0,.09,-.094,4.647,2.597,3.578,true);
   timber(b,0,2.677,-.094,4.865,1.997,3.698);
   roof(b,0,4.611,-.094,5.247,4.23,1.376,0x254667);
   for(const x of [-2.223,-.934,.934,2.223]){
     b.cyl(pale,x,1.265,1.926,.135,.188,2.59,10);
     b.box(pale,x,2.519,1.926,.448,.222,.494)
   }
   b.box(stone,0,2.746,1.899,5.173,.327,.856);
   b.cyl(gold,0,3.778,1.894,.698,.698,.242,16,1.57);
   b.cyl(blue,0,3.778,2.038,.601,.601,.053,16,1.57);
   for(let i=0;i<8;i++)b.box(gold,0,3.778,2.084,.047,1,.062,0,0,i*.393);
   if(level>=4)turret(b,1.755,-1.309,.814,5.703,true)
 }
 if(kind==='barracks'){
   timber(b,0,.11,-.38,4.918,2.79,3.364,true);
   if(level>=2){
     timber(b,0,2.832,-.38,5.016,1.42,3.445);arms(b,0,3.446,1.486,.78);
     if(level>=3)for(const x of [-2.136,2.136])turret(b,x,-1.406,.754,5.103,level===4)
   }
   roof(b,0,level>=2?4.238:2.833,-.38,5.641,4.139,1.441,level>=3?slate:0x583e36);
   for(const side of [-1,1]){
     streamers(g,side*2.234,2.943,1.476,.84);
     for(let i=0;i<3;i++){
       const x=side*(1.05+i*.544);
       b.cyl(oak,x,1.085,1.73,.069,.085,2.144,7);
       b.cyl(gold,x,1.271,1.858,.298,.324,.107,12,Math.PI*.5);
       b.cyl(blue,x,1.271,1.933,.245,.258,.097,12,Math.PI*.5)
     }
   }
 }
 if(kind==='lumber'||kind==='quarry'){
   for(const x of [-1.872,0,1.872])for(const z of [-1.51,.48])b.box(oak,x,1.138,z,.183,2.376,.196);
   if(level>=2){
     timber(b,0,2.252,-.514,3.956,1.308,2.113);
     arms(b,0,2.888,.703,.634);
   }
   if(level>=3){
     for(const x of [-1.872,1.872])for(const z of [-1.51,.48])b.box(stone,x,1.083,z,.381,2.427,.399);
     b.box(pale,0,2.244,-.514,4.34,.252,2.392);
   }
   if(level>=4)streamers(g,0,4.522,-.514,.861);
   roof(b,0,level>=2?3.56:2.268,-.514,4.492,2.542,.91,level>=3?0x244367:kind==='quarry'?slate:0x87492f);
   b.box(warm,0,.787,-1.532,3.85,1.52,.174);
   if(kind==='lumber'){
     for(let i=0;i<4;i++)for(let j=0;j<4-i;j++){
       const z=.174+j*.464+i*.232,y=.271+i*.38;
       b.cyl(0x52321b,-.82,y,z,.245,.248,2.48,9,0,0,1.571);
       for(const s of [-1,1])b.cyl(0xd2a067,-.82+s*1.25,y,z,.203,.203,.033,9,0,0,1.571);
     }
     b.cyl(0x6b4529,1.34,.463,1.129,.516,.632,.864,10);
     b.cyl(0xd09969,1.34,.905,1.129,.492,.51,.053,10)
   }else{
     crates(b,-1.625,.66);
     for(let j=0;j<13;j++)b.rock(j%3?0x817d73:0xbf9b52,.456+Math.sin(j)*.536,.416+.328*Math.cos(j*2),.953+Math.cos(j)*.516,.384,.412,.401,j);
     barrel(b,1.685,1.122);
     b.box(oak,1.27,1.642,1.03,.163,3.373,.176);
     b.box(warm,1.44,3.201,1.03,2.09,.159,.21);
     b.cyl(0x8f8057,2.164,2.44,1.031,.046,.046,1.43,6);
     b.cyl(iron,2.164,1.64,1.031,.29,.23,.486,9);
   }
 }
 if(kind==='field'){
   const wheat=new Builder(),r=random(581);
   for(let j=-7;j<=7;j++){
     b.box(0x573617,j*.309,.083,0,.187,.069,3.55);
     for(let k=0;k<23;k++){
       const x=j*.309+r()*.099,z=-1.799+k*.157,h=.53+r()*.24;
       wheat.cyl(0xbf9642,x,h/2,z,.023,.05,h,3);
       wheat.cyl(k%3?0xf1c565:0xd9a542,x,h,z,.013,.065,.21,4,.104)
     }
   }
   wheat.mesh(g,sway(.114),false).name='crop';
   for(const s of [-1,1]){
     b.box(oak,s*2.43,.356,0,.077,.102,3.95);
     for(let j=-2;j<=2;j++)b.box(warm,s*2.43,.24,j*.96,.13,.773,.125);
     if(level>=2)b.box(stone,0,.184,s*1.937,4.932,.373,.178);
     if(level>=3){
       b.box(stone,s*2.329,.213,0,.38,.434,3.902);
       b.finish=4;b.box(0x447988,s*2.329,.434,0,.236,.031,3.764);b.finish=-1;
     }
   }
   if(level>=4){
     b.cyl(stone,-1.742,.46,-1.376,.575,.575,.944,10);
     for(const x of [-2.134,-1.35])b.box(oak,x,1.373,-1.376,.123,1.139,.157);
     roof(b,-1.742,1.88,-1.376,1.31,1.236,.442,slate)
   }
 }
 b.mesh(g,masonry);
 return g;
}
export function siteFrame(kind:Kind){
 const {w,d}=catalogue[kind],g=new T.Group(),b=new Builder(),frame=new Builder();
 b.box(0x785c3a,0,-.244,0,w,.671,d);
 for(const s of [-1,1]){
   b.box(stone,0,.15,s*(d/2-.112),w,.31,.246);
   b.box(stone,s*(w/2-.112),.15,0,.248,.31,d);
   for(let j=-1;j<=1;j++){
     const x=j*(w/2-.18);
     frame.box(oak,x,1.31,s*(d/2-.16),.152,2.624,.15)
   }
   for(const y of [1.16,2.29]){
     frame.box(warm,0,y,s*(d/2-.16),w,.151,.17);
     frame.box(warm,s*(w/2-.18),y,0,.141,.141,d)
   }
   frame.beam(oak,[-w/2+.35,.2,s*d/2],[w/2-.35,2.359,s*d/2],.083,4)
 }
 for(let i=0;i<6;i++)b.box(0x9d6c37,0,.286+i*.121,.52,2.411,.11,.751);
 b.mesh(g);frame.mesh(g).name='scaffold';return g
}
