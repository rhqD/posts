import type {Site} from './settlement';
import {index,step} from './plots';
import {wallSize,isWall} from './walls';
import {gridWidth} from './scale';

// View-local connectivity. Never consult the simulated map behind the fog.
// Bits run clockwise from +x. A diagonal only counts when both intervening
// sides are empty, so a corner does not also create posts on its neighbours.
const stride=wallSize/step;
const offsets=[1,gridWidth+1,gridWidth,gridWidth-1,-1,-gridWidth-1,-gridWidth,1-gridWidth];
const edges=[0x124,0x100,0x1c0,0x040,0x049,0x001,0x007,0x004];
const shifts=[2,8,6,4,-2,-8,-6,-4];
export const headsSouthEast=1<<1,headsSouthWest=1<<3;

export function wallLinks(sites:Site[]){
 const cells=new Map<number,Site[]>();
 for(const s of sites){
   if(!s.wallMask||s.removed||!(isWall(s.kind)?s.progress===1:s.kind==='gate'))continue;
   const k=index(s.x,s.z),parts=cells.get(k);
   if(parts)parts.push(s);else cells.set(k,[s])
 }
 return (s:Site)=>{
   const k=index(s.x,s.z);
   let links=0;
   for(const start of [0,1])for(let i=start;i<8;i+=2){
     if(start&&(links&((1<<(i-1))|(1<<((i+1)%8)))))continue;
     const neighbours=cells.get(k+offsets[i]*stride);
     if(!neighbours)continue;
     const face=s.wallMask!&edges[i],n=shifts[i],opposite=n>0?face>>n:face<<-n;
     if(neighbours.some(t=>t.owner===s.owner&&!!t.enemy===!!s.enemy&&(t.wallMask!&opposite)))
       links|=1<<i
   }
   return links
 }
}

export function pillar(links:number){
 // A shallow dragged line alternates between cardinal and diagonal steps.
 // Keep its intermediate tiles low, just like a horizontal or vertical run.
 const rest=links&(links-1);
 if(!rest||rest&(rest-1))return true;
 const angle=Math.clz32(links&-links)-Math.clz32(rest);
 return angle<3||angle>5
}
