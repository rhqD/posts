import type {Point,Site} from './settlement';

// Legacy panels and the source mesh of a gate. New walls are square.
export const panelSize={w:3,d:1} as const;
export const wallSize=1.5,fullWall=0x1ff;
const depth=panelSize.d/2;
export type Wall='palisade'|'wall';
export type Panel=Point & {span?:number,wallMask?:number};
export const isWall=(k?:string):k is Wall=>k==='wall'||k==='palisade';
export const barrier=(k:string)=>isWall(k)||k==='gate';
export const planned=(s:Site)=>s.progress===0&&(!!s.deferred||barrier(s.kind)&&!s.gateBase);

// Keep axis-aligned extents for indexing. Only oblique walls need an extra
// local-space test for blocking cells and checking placement near corners.
export function wallAxes(rotation:number){
 const angle=rotation*Math.PI/2;
 return {x:Math.cos(angle),z:-Math.sin(angle)}
}
export function oblique(s:Site){
 return s.wallMask===undefined&&barrier(s.kind)&&!Number.isInteger(s.rotation)?wallAxes(s.rotation):undefined
}
export function wallGapSquared(axis:Point,dx:number,dz:number,span?:number){
 return Math.max(0,Math.abs(dx*axis.x+dz*axis.z)-(span??panelSize.w)/2)**2+
        Math.max(0,Math.abs(dz*axis.x-dx*axis.z)-depth)**2
}
