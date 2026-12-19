import {covers,footprint,resourceHalf,step,tile} from './plots';
import {barrier,fullWall,wallSize} from './walls';
import type {Panel} from './walls';
import type {Point,Settlement,Site} from './settlement';
import {boundary} from './scale';

type Visible=(p:Point)=>boolean;
const cells=wallSize/step;
const coord=(n:number)=>Math.round(tile(n)/cells);
export const wallSnap=(p:Point)=>({x:coord(p.x)*wallSize,z:coord(p.z)*wallSize});

// One square is three by three navigation cells. Existing terrain and
// buildings still own their cells. The mask preserves that boundary when
// a tree is felled, a foundation is cancelled or an old panel is broken.
export function wallPost(town:Settlement,p:Point,visible?:Visible){
 const center=wallSnap(p),x=tile(center.x),z=tile(center.z);
 let wallMask=fullWall,woods=false;
 if(!(Math.max(Math.abs(center.x),Math.abs(center.z))<=boundary+wallSize)||visible&&!visible(center))
   return {point:{...center,wallMask},woods};
 for(const s of town.nearby(center,9)){
   if(s.removed||s.deferred&&!town.owns(s)||Math.abs(s.x-center.x)>9||Math.abs(s.z-center.z)>9)continue;
   if((!s.building&&resourceHalf(s.kind)===undefined)||s.kind==='field'||visible&&!visible(s))continue;
   const b=footprint(s);
   if(x+1<b.left||x-1>b.right||z+1<b.top||z-1>b.bottom)continue;
   const before=wallMask;
   for(let j=0;j<3;j++)for(let i=0;i<3;i++)
     if(covers(b,x+i-1,z+j-1))wallMask&=~(1<<(i+3*j));
   if(before!==wallMask&&s.kind==='tree')woods=true;
   if(!wallMask)break
 }
 return {point:{...center,wallMask},woods}
}

// The nearest tile on each major-axis step gives an 8-connected line.
// Interpolating absolute integer coordinates keeps half-way ties identical
// in both directions. Only work order and spending order reverse.
export function wallStroke(town:Settlement,a:Point,b:Point,visible?:Visible){
 const points:Panel[]=[];
 if(!(Math.max(Math.abs(a.x),Math.abs(a.z),Math.abs(b.x),Math.abs(b.z))<=boundary))
   return {rot:0,points,fitted:false,woods:false,reason:'超出可建设范围'};
 const x=coord(a.x),z=coord(a.z),dx=coord(b.x)-x,dz=coord(b.z)-z;
 const n=Math.max(Math.abs(dx),Math.abs(dz)),den=n||1;
 let fitted=false,woods=false;
 for(let k=0;k<=n;k++){
   const p={x:Math.round((x*den+k*dx)/den)*wallSize,z:Math.round((z*den+k*dz)/den)*wallSize};
   const post=wallPost(town,p,visible);
   fitted||=post.point.wallMask!==fullWall;
   woods||=post.woods;
   if(post.point.wallMask)points.push(post.point)
 }
 return {rot:0,points,fitted,woods}
}

// A wall has no facing. Only a gate or siege bridge needs to know the
// direction of the line. Legacy panels keep their original orientation.
export function wallDirection(town:Settlement,wall:Site){
 if(wall.wallMask===undefined)return wall.rotation;
 const weights=[0,0,0,0];
 for(const s of town.nearby(wall,4)){
   if(s.removed||s===wall||!barrier(s.kind)||s.owner!==wall.owner||!!s.enemy!==!!wall.enemy)continue;
   const x=s.x-wall.x,z=s.z-wall.z;
   if(Math.max(Math.abs(x),Math.abs(z))>wallSize+.01||!x&&!z)continue;
   weights[x===0?2:z===0?0:x*z<0?1:3]++
 }
 return weights.indexOf(Math.max(...weights))*.5
}
