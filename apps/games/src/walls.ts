import {buildEdge} from './scale';
import type {Point,Site} from './settlement';

export const panelSize={w:3,d:1} as const;
const depth=panelSize.d/2;
export type Wall='palisade'|'wall';
export type Panel=Point & {span?:number};
export const isWall=(k?:string):k is Wall=>k==='wall'||k==='palisade';
export const barrier=(k:string)=>isWall(k)||k==='gate';
export const planned=(s:Site)=>s.progress===0&&barrier(s.kind)&&!s.gateBase;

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
// Two panels may share a post or an edge cell. Reject only an intersection
// of their interiors, projected on both panels' local axes.
export function panelsIntersect(dx:number,dz:number,rotation:number,other:number,span?:number,otherSpan?:number){
 const a=wallAxes(rotation),b=wallAxes(other);
 const u=(span??panelSize.w)/2,v=(otherSpan??panelSize.w)/2;
 const x=Math.abs(a.x*b.x+a.z*b.z),z=Math.abs(a.x*b.z-a.z*b.x);
 const overlaps=(axis:Point,h:number,k:number)=>
   Math.abs(dx*axis.x+dz*axis.z)<h+x*k+z*depth-1e-7&&
   Math.abs(dz*axis.x-dx*axis.z)<depth+z*k+x*depth-1e-7;
 return overlaps(a,u,v)&&overlaps(b,v,u)
}
export function wallGapSquared(axis:Point,dx:number,dz:number,span?:number){
 return Math.max(0,Math.abs(dx*axis.x+dz*axis.z)-(span??panelSize.w)/2)**2+
        Math.max(0,Math.abs(dz*axis.x-dx*axis.z)-depth)**2
}
