import {islands} from './scale';

// Each lobe describes part of a coast. The two home islands are rotational
// counterparts, with three independent islands between them.
const lobes=[
 [-219,68,121,195],[-212,-98,105,110],[-193,210,123,115],[-287,118,62,82],
 [0,0,58,75],[19,27,39,46],[0,174,44,58],[-12,194,37,42]
];
export const seaRows=[-158,0,158];
export function coast(x:number,z:number){
 // Keep the last few metres of each landing flat across the travel lane.
 const row=Math.round(z/158)*158;
 if(Math.abs(row)<=158&&Math.abs(z-row)<10){
   const t=Math.max(0,(Math.abs(z-row)-3)/7);
   z=row+(z-row)*t*t*(3-2*t)
 }
 const u=x+7*Math.sin(z*.081+x*.011)+3*Math.sin(z*.177)+1.4*Math.sin(x*.21+z*.357);
 const v=z+8*Math.sin(x*.065-z*.02)+2*Math.sin(x*.133)+1.3*Math.sin(z*.259-x*.22);
 let best=-80;
 for(let i=0;i<lobes.length;i++){
   const l=lobes[i],s=i<4?Math.sign(-u)||1:Math.sign(v)||1;
   const dx=(u*s-l[0])/l[2],dz=(v*s-l[1])/l[3];
   if(Math.abs(dx)>1.5||Math.abs(dz)>1.5)continue;
   best=Math.max(best,(1-Math.sqrt(dx*dx+dz*dz))*Math.min(l[2],l[3]))
 }
 return best
}
export type Crossing={left:number,right:number,z:number};
export const ferries:Crossing[]=[];
if(islands)for(const z of seaRows){
 // Match the walkable half-metre grid exactly. No hand-placed bridge or
 // independent collision mesh can drift away from the generated shoreline.
 for(const dir of [-1,1]){
   let a=0,b=dir*206;
   while(Math.abs(a)<160&&coast(a+dir*.5,z)>=.65)a+=dir*.5;
   while(Math.abs(b)>40&&coast(b-dir*.5,z)>=.65)b-=dir*.5;
   if((b-a)*dir<8)throw Error('Missing channel');
   ferries.push({left:Math.min(a,b),right:Math.max(a,b),z})
 }
}
export function landing(x:number,z:number,pad=5){
 return ferries.some(f=>Math.abs(z-f.z)<pad&&(Math.abs(x-f.left)<pad||Math.abs(x-f.right)<pad))
}

export const passes=[-202,0,202];
export const spine=(z:number)=>23*Math.sin(z*.019)+8*Math.sin(z*.043);
export function passGap(z:number){
 return Math.min(Math.abs(z)-9,Math.abs(Math.abs(z)-202)-7)
}
