import * as T from 'three'
import {color} from './mesh'
import {tau} from './map'
import type {Mason} from './towns'

const dark=0x30282a,wood=0x593821,red=0x983b28,gold=0xe2b45c,ivory=0xe3d4af
type Point=[number,number,number]

// A continuous hipped surface. Curve the slope and lift each corner at the
// eave. Ridges, brackets and tiles are baked into the building's masonry batch.
function eaves(b:Mason,x:number,y:number,z:number,w:number,d:number,h:number,tile:number){
 const ridge=w*.245,edge=color(tile,1.55),lift=Math.min(h*.29,w*.062)
 const corners=[[-1,1],[1,1],[1,-1],[-1,-1]]
 const vertices:number[]=[],indices:number[]=[]
 for(let face=0;face<4;face++){
   const [ax,az]=corners[face],[bx,bz]=corners[(face+1)%4]
   function point(u:number,v:number):Point{
     const a=ax+(bx-ax)*u,c=az+(bz-az)*u
     return [x+a*(w*.5*(1-v)+ridge*v),y+h*(.49*v+.51*v*v)+lift*(2*u-1)**4*(1-v)**2,z+c*d*.5*(1-v)]
   }
   const start=vertices.length/3
   for(let j=0;j<=4;j++)for(let i=0;i<=8;i++){
     vertices.push(...point(i/8,j/4))
     if(j===4||i===8)continue
     const a=start+j*9+i
     indices.push(a,a+1,a+9)
     if(j!==3||ax!==bx)indices.push(a+9,a+1,a+10)
   }
   for(let i=0;i<8;i++)b.beam(wood,point(i/8,0),point((i+1)/8,0),.065,5)
   for(let j=0;j<4;j++)b.beam(edge,point(0,j/4),point(0,(j+1)/4),.059,5)
   const corner=point(0,0)
   b.beam(edge,corner,[corner[0]+ax*.12,corner[1]+.18,corner[2]+az*.12],.057)
 }
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 geometry.setIndex(indices);geometry.computeVertexNormals()
 b.finish=1;b.add(geometry,tile,0,0,0);b.finish=-1
 geometry.dispose()
 b.box(edge,x,y+h+.018,z,ridge*2+.26,.123,.145)
 for(const s of [-1,1])b.box(edge,x+s*ridge,y+h+.11,z,.16,.26,.16,0,0,-s*.29)
}

function gallery(b:Mason,x:number,y:number,z:number,w:number,d:number,h:number,wall:number,posts:number){
 b.box(wall,x,y+h/2,z,w,h,d)
 for(const s of [-1,1]){
   for(let i=0;i<5;i++){
     const px=x+w*(i-2)/4,pz=z+s*d*.51
     b.box(posts,px,y+h/2,pz,.13,h+.1,.14)
     b.box(gold,px,y+h-.19,pz,.24,.108,.27)
     if(i<4){
       b.box(dark,px+w/8,y+h*.54,pz,w*.177,h*.5,.08)
       b.box(wood,px+w/8,y+h*.54,pz+s*.048,.066,h*.53,.052)
     }
   }
   for(let i=-1;i<=1;i++)b.box(posts,x+s*w*.504,y+h/2,z+i*d*.37,.1,h,.15)
   for(const yy of [y+.11,y+h-.048])b.box(posts,x,yy,z+s*d*.53,w+.39,.16,.22)
 }
}

function ger(b:Mason,x:number,y:number,z:number,r:number,h:number,shade:number){
 const trim=0x265578
 b.finish=4
 b.cyl(shade,x,y+h*.5,z,r*.958,r,h,20)
 for(const v of [.08,.74,.94])b.cyl(trim,x,y+h*v,z,r*(1.01-.04*v),r*(1.01-.04*v),h*.066,20)
 for(let i=0;i<20;i++){
   const a=i*tau/20,dx=Math.sin(a),dz=Math.cos(a)
   b.beam(wood,[x+dx*r,y,z+dz*r],[x+dx*r*.97,y+h,z+dz*r*.97],r*.011,4)
 }
 b.cyl(shade,x,y+h+r*.23,z,r*.243,r*1.05,.47*r,20)
 for(let i=0;i<10;i++){
   const a=i*tau/10,dx=Math.sin(a),dz=Math.cos(a)
   b.beam(trim,[x+dx*r*1.04,y+h,z+dz*r*1.04],[x+dx*r*.236,y+h+r*.49,z+dz*r*.236],.024*r,5)
 }
 b.cyl(trim,x,y+h+r*.49,z,r*.239,r*.26,.11*r,16)
 b.cyl(gold,x,y+h+r*.55,z,.02*r,r*.25,.095*r,16)
 b.box(red,x,y+h*.45,z+r,.5*r,h*.89,.14)
 b.box(gold,x,y+h*.9,z+r,.64*r,.13,.16)
 b.finish=-1
}

// Only the silhouettes and period-inspired decoration differ. Collision,
// entrances and selection still use the common gameplay footprint.
export function historicEstate(b:Mason,style:string,fort:boolean,level:number){
 const base=(fort?3.25:1.06)+level*.21
 const tiers=fort?2:1
 const stone=style==='xia'?0xc3935a:style==='song'?0xc1bbad:style==='mongol'?0x91704c:0x95836f
 b.box(stone,0,base*.5,0,5.91,base,4.94)
 for(const t of [.13,.95])b.box(0xc9b48e,0,base*t,0,6.07,.19,5.11)
 if(!fort){
   for(let j=0;j<5;j++)b.box(0xbcab93,0,.08+base*(j+.5)/10,3.12-.141*j,3.92-.23*j,base*(j+1)/5,.8)
 }else{
   for(const s of [-1,1]){
     for(let j=-4;j<=4;j++)b.box(stone,.65*j,base+.22,s*2.37,.43,.51,.34)
     for(let j=-3;j<=3;j++)b.box(stone,s*2.86,base+.22,j*.62,.38,.51,.42)
     b.box(wood,s*1.09,1.42,2.55,.21,2.92,.28)
   }
   b.box(red,0,1.38,2.52,2.05,2.83,.17)
   for(let i=-2;i<=2;i++)for(let j=1;j<=4;j++)b.box(gold,i*.38,j*.54,2.626,.073,.073,.052)
   b.box(wood,0,2.81,2.6,2.64,.25,.24)
 }
 if(style==='mongol'){
   const radius=fort?2.06:2.33,H=1.97+level*.17
   if(fort)for(const s of [-1,1])for(let i=-6;i<=6;i++){
     b.cyl(i%2?wood:0x755139,s*2.9,base/2+.31,i*.374,.127,.18,base+1.14,6)
     if(Math.abs(i)>2)b.cyl(wood,i*.431,base/2+.31,s*2.52,.13,.18,base+1.12,6)
   }
   ger(b,0,base,-.55,radius,H,0xe7dabe)
   for(const s of [-1,1]){
     const x=s*2.38
     if(fort){
       b.box(wood,x,base+1.11,1.98,1.18,2.35,1.17)
       b.box(0xae8250,x,base+2.19,1.98,1.52,.23,1.56)
       ger(b,x,base+2.3,1.98,.84,.89,ivory)
     }else ger(b,x,base*.63,1.99,1.06,1.33,ivory)
   }
   return base+H+radius*.59
 }
 if(style==='xia'){
   // Tapered rammed-earth towers, inset courses and compact tiled canopies.
   const tile=0x395b50
   for(const s of [-1,1])for(const f of [-1,1]){
     const x=s*2.55,z=f*2.04,H=base+(f<0?2.75:1.55)
     b.cyl(stone,x,H/2,z,.81,1.23,H,4)
     for(const y of [H-.37,H])b.box(0x80552e,x,y,z,1.39,.13,1.39)
     for(const t of [-1,1])b.box(dark,x+.32*t,H-.85,z+f*.64,.115,.38,.09)
     b.box(0xddbb82,x,H+.21,z,1.26,.38,1.26)
   }
   b.box(0xc3915c,0,base+.95,0,3.93,2,3.21)
   if(!fort){
     b.box(wood,0,base+.87,1.64,1.51,1.83,.24)
     b.box(red,0,base+.83,1.79,1.18,1.67,.12)
     b.box(0xdaac61,0,base+.84,1.865,.07,1.66,.064)
     b.box(wood,0,base+1.78,1.78,1.89,.19,.64)
   }
   const y=base+2
   for(let i=0;i<(fort?3:2);i++){
     const w=4.12-i*.84
     b.box(0xe0b980,0,y+i*.97,0,w-.6,1.13,w-.85)
     for(const s of [-1,1])for(const j of [-1,0,1])b.box(wood,j*w*.2,y+i*.97,s*(w-.76)*.5,.18,.47,.08)
     eaves(b,0,y+.43+i*.97,0,w,w-.12,.77,tile)
   }
   return y+(fort?3.17:2.2)
 }
 const song=style==='song',tile=song?0x304d53:0x4a4a48
 const post=song?0x6a3522:0x972e22
 const floor=base+(fort?.43:0),hallHeight=fort?1.58:2.12
 gallery(b,0,floor,-.16,4.85,3.63,hallHeight,song?0xe5dcc8:0xd2a881,post)
 if(!fort){
   b.box(post,0,floor+.85,1.86,1.49,1.82,.19)
   for(const s of [-1,1]){
     b.box(0x833626,s*.31,floor+.79,1.983,.57,1.58,.07)
     b.box(gold,s*.14,floor+.83,2.037,.071,.09,.05)
   }
   b.box(0x244134,0,floor+1.83,1.99,1.28,.29,.19)
   for(const x of [-.33,0,.33])b.box(gold,x,floor+1.83,2.107,.127,.11,.05)
 }
 if(song){
   for(const s of [-1,1])for(let i=-2;i<=2;i++){
     b.box(post,i*1.23,floor+.23,s*2.24,.096,.63,.103)
     b.box(post,2.75*s,floor+.23,i*1.08,.096,.63,.103)
   }
   for(const s of [-1,1]){
     b.box(post,0,floor+.49,s*2.24,5.69,.099,.086)
     b.box(post,2.75*s,floor+.49,0,.086,.099,4.52)
     for(const x of [-2.19,2.19]){
       b.cyl(0xc03925,x,floor+hallHeight-.52,s*1.98,.187,.187,.39,10)
       b.cyl(gold,x,floor+hallHeight-.73,s*1.98,.15,.15,.095,8)
     }
   }
 }else for(const s of [-1,1])for(const f of [-1,1]){
   const x=s*2.55,z=f*2.04,H=base+(f<0?1.87:1.05)
   b.box(stone,x,H*.5,z,1.39,H,1.46)
   gallery(b,x,H,z,1.23,1.19,.84,0xd6a780,red)
   eaves(b,x,H+.84,z,1.92,1.91,.68,tile)
 }
 const count=tiers+(song?1:0)
 let y=floor+hallHeight
 for(let i=0;i<count;i++){
   const w=(song?6.75:6.07)-i*1.17,d=(song?5.71:4.88)-i*.91
   const rise=i===count-1?1.55:1
   eaves(b,0,y,-.16,w,d,rise,tile)
   if(i===count-1)return y+rise
   gallery(b,0,y+.57,-.16,w-2.57,d-2.17,.98,song?ivory:0xb4422b,post)
   y+=1.55
 }
 return y
}
