import {buildEdge} from './scale';
import type {Point,Site} from './settlement';

export const panelSize={w:3,d:1} as const;
const half=panelSize.w/2,depth=panelSize.d/2;
export type Wall='palisade'|'wall';
export const isWall=(k?:string):k is Wall=>k==='wall'||k==='palisade';
export const barrier=(k:string)=>isWall(k)||k==='gate';
export const planned=(s:Site)=>s.progress===0&&barrier(s.kind);
export const snap=(p:Point)=>({x:Math.round(p.x*2)/2,z:Math.round(p.z*2)/2});

// Rotation is in quarter turns, like the building renderer. A drag may
// produce fractional turns. Neighbouring panels share an exact end face.
export function wallLine(start:Point,end:Point,rotation:number){
 const length=panelSize.w;
 const dx=end.x-start.x,dz=end.z-start.z,distance=Math.hypot(dx,dz);
 // Near the horizon a perspective ray can intersect the ground far beyond the map.
 const steps=Number.isFinite(distance)?Math.min(Math.round(distance/length),Math.ceil(2*Math.SQRT2*buildEdge/length)):0;
 const rot=steps?(4-Math.atan2(dz,dx)*2/Math.PI)%4:rotation;
 const points=Array.from({length:steps+1},(_,i)=>i?{
   x:start.x+i*length*dx/distance,z:start.z+i*length*dz/distance
 }:{...start});
 return {rot,points}
}

// Keep axis-aligned extents for indexing. Only oblique walls need an extra
// local-space test for blocking cells and checking placement near corners.
export function wallAxes(rotation:number){
 const angle=rotation*Math.PI/2;
 return {x:Math.cos(angle),z:-Math.sin(angle)}
}
export function oblique(s:Site){
 return barrier(s.kind)&&!Number.isInteger(s.rotation)?wallAxes(s.rotation):undefined
}
// Test the two local axes after the caller's axis-aligned bounds check.
// Project a second oblique panel into the first one's coordinate system.
export function outside(axis:Point,dx:number,dz:number,hw:number,hd:number,pad:number,other?:Point){
 const x=other?Math.abs(axis.x*other.x+axis.z*other.z):Math.abs(axis.x);
 const z=other?Math.abs(axis.x*other.z-axis.z*other.x):Math.abs(axis.z);
 if(other){hw=half;hd=depth}
 return Math.abs(dx*axis.x+dz*axis.z)>=half+x*hw+z*hd+pad-1e-7||
        Math.abs(dz*axis.x-dx*axis.z)>=depth+z*hw+x*hd+pad-1e-7
}
export function wallGapSquared(axis:Point,dx:number,dz:number){
 return Math.max(0,Math.abs(dx*axis.x+dz*axis.z)-half)**2+
        Math.max(0,Math.abs(dz*axis.x-dx*axis.z)-depth)**2
}
