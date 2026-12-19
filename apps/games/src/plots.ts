import {gridWidth} from './scale';
import {barrier,panelSize,wallAxes,fullWall} from './walls';
import type {Point,Site} from './settlement';

// Cell centres are half a world unit apart. Coordinates are signed here,
// including on the west side of the origin. Arrays use the centred index.
export const step=.5,treeHalf=2;
export function resourceHalf(kind:Site['kind']){
 return kind==='tree'?treeHalf:kind==='gold'||kind==='rock'?2:kind==='berry'?1:undefined
}
export const tile=(x:number)=>Math.round(x/step);
export const world=(n:number)=>n*step;
export const snap=(p:Point)=>({x:world(tile(p.x)),z:world(tile(p.z))});
const half=gridWidth/2;
export const address=(i:number,j:number)=>i+half+(j+half)*gridWidth;
export const index=(x:number,z:number)=>address(tile(x),tile(z));
export const gx=(k:number)=>world(k%gridWidth-half);
export const gz=(k:number)=>world(Math.floor(k/gridWidth)-half);

export type Shape=Pick<Site,'kind'|'x'|'z'|'w'|'d'|'rotation'|'span'|'wallMask'>;
export type Plot={left:number,right:number,top:number,bottom:number,axis?:Point,span?:number,mask?:number,x:number,z:number};
export function oriented(w:number,d:number,rotation:number){
 if(Number.isInteger(rotation))return rotation%2?{w:d,d:w}:{w,d};
 const a=wallAxes(rotation);
 return {w:Math.abs(a.x)*w+Math.abs(a.z)*d,d:Math.abs(a.z)*w+Math.abs(a.x)*d}
}

// Visual variation of resource meshes never changes their territory. Regular
// buildings have an odd number of cells so their centre stays on a grid point.
export function footprint(s:Shape):Plot{
 const x=tile(s.x),z=tile(s.z);
 if(s.wallMask!==undefined)return {left:x-1,right:x+1,top:z-1,bottom:z+1,x,z,mask:s.wallMask===fullWall?undefined:s.wallMask};
 const fixed=resourceHalf(s.kind);
 const hw=fixed??Math.ceil(s.w-.5),hd=fixed??Math.ceil(s.d-.5);
 if(barrier(s.kind)&&(s.span!==undefined||!Number.isInteger(s.rotation))){
   // Preserve a straight visual rampart at any angle. Sample the same
   // integer cells for its preview, construction and completed gate.
   const axis=wallAxes(s.rotation),cx=s.x/step,cz=s.z/step;
   const pad=.5*(Math.abs(axis.x)+Math.abs(axis.z));
   return {left:Math.ceil(cx-s.w-pad),right:Math.floor(cx+s.w+pad),
     top:Math.ceil(cz-s.d-pad),bottom:Math.floor(cz+s.d+pad),axis,span:s.span,x:cx,z:cz}
 }
 return {left:x-hw,right:x+hw,top:z-hd,bottom:z+hd,x,z}
}
export function covers(b:Plot,i:number,j:number){
 if(i<b.left||i>b.right||j<b.top||j>b.bottom)return false;
 if(b.mask!==undefined)return !!(b.mask&(1<<(i-b.left+3*(j-b.top))));
 if(!b.axis)return true;
 const a=b.axis,dx=i-b.x,dz=j-b.z;
 return Math.abs(dx*a.x+dz*a.z)<(b.span??panelSize.w)+.5-1e-7&&Math.abs(dz*a.x-dx*a.z)<panelSize.d+.5-1e-7
}
export function eachCell(b:Plot,visit:(i:number,j:number)=>void){
 for(let j=b.top;j<=b.bottom;j++)for(let i=b.left;i<=b.right;i++)
   if(!b.axis&&b.mask===undefined||covers(b,i,j))visit(i,j)
}
export function overlaps(a:Plot,b:Plot){
 const l=Math.max(a.left,b.left),r=Math.min(a.right,b.right);
 const t=Math.max(a.top,b.top),d=Math.min(a.bottom,b.bottom);
 if(l>r||t>d)return false;
 if(!a.axis&&!b.axis&&a.mask===undefined&&b.mask===undefined)return true;
 for(let j=t;j<=d;j++)for(let i=l;i<=r;i++)if(covers(a,i,j)&&covers(b,i,j))return true;
 return false
}
// Hot path for dense forests. A row is contiguous for every axis-aligned plot.
export function stampPlot(grid:Uint8Array,b:Plot){
 if(b.axis||b.mask!==undefined){eachCell(b,(i,j)=>{grid[address(i,j)]=1});return}
 for(let j=b.top;j<=b.bottom;j++){
   const first=address(b.left,j),last=first+b.right-b.left;
   for(let k=first;k<=last;k++)grid[k]=1
 }
}
