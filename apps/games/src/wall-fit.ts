import {eachCell,footprint,step,world} from './plots';
import type {Plot} from './plots';
import {barrier,panelSize,wallAxes} from './walls';
import type {Panel,wallLine} from './walls';
import type {Point,Settlement,Site} from './settlement';
import {buildEdge} from './scale';

type Contact={lo:number,hi:number,tree:boolean,plot:Plot};
const reach=panelSize.w; // at most one section beyond the pointer
const eps=1e-7;

// Intersect the actual occupied cells with the strip swept by a drag.
// Distances run along the wall, in world units, starting at the first click.
// A tree's visual scale and the direction of the drag do not affect its edge.
function contact(s:Site,start:Point,axis:Point):Contact|undefined{
 let lo=Infinity,hi=-Infinity;
 const plot=footprint(s);
 eachCell(plot,(i,j)=>{
   const x=world(i)-start.x,z=world(j)-start.z;
   if(Math.abs(z*axis.x-x*axis.z)>=(panelSize.d+step)/2-eps)return;
   const t=x*axis.x+z*axis.z;
   lo=Math.min(lo,t);hi=Math.max(hi,t)
 });
 if(lo<=hi)return {lo,hi,tree:s.kind==='tree',plot}
}

// Staggered trees can touch at a corner while projecting to disjoint
// intervals. Avoid billing a sliver of wall inside that same tree cluster.
function joined(a:Contact,b:Contact){
 const p=a.plot,q=b.plot;
 return a.tree&&b.tree&&p.right+1>=q.left&&p.bottom+1>=q.top&&
   q.right+1>=p.left&&q.bottom+1>=p.top
}

// Fit the clear runs between woods. Existing friendly sections are retained
// so a second drag can fill a gap in a saved wall without replacing it.
export function fitWoodlines(start:Point,end:Point,line:ReturnType<typeof wallLine>,town:Settlement,visible?:(p:Point)=>boolean){
 const dx=end.x-start.x,dz=end.z-start.z,distance=Math.hypot(dx,dz);
 if(!(distance>=step&&distance<=2*Math.SQRT2*buildEdge+reach))return;
 const rot=(4-Math.atan2(dz,dx)*2/Math.PI)%4,axis=wallAxes(rot);
 const obstacles:Contact[]=[],seen=new Set<number>();
 for(const p of line.points){
   for(const s of town.nearby(p,8)){
     if(s.removed||Math.abs(p.x-s.x)>8||Math.abs(p.z-s.z)>8||seen.has(s.id))continue;
     if(s.kind!=='tree'&&(!barrier(s.kind)||!!s.enemy!==town.enemy))continue;
     seen.add(s.id);
     if(visible&&!visible(s))continue;
     const b=contact(s,start,axis);
     if(!b||b.lo>distance+reach||b.hi< -reach)continue;
     obstacles.push(b);
   }
 }
 // Merge overlapping projections and clusters of touching tree cells.
 // Track all recent contacts, since the furthest projection need not be
 // the tree that touches the next one in a staggered woodline.
 const runs:{lo:number,hi:number,tree:boolean}[]=[];
 obstacles.sort((a,b)=>a.lo-b.lo);
 for(let i=0;i<obstacles.length;i++){
   const b=obstacles[i],last=runs[runs.length-1];
   let connected=!!last&&b.lo<=last.hi+step+eps;
   for(let j=i-1;j>=0&&!connected&&obstacles[j].lo>=b.lo-8;j--)
     connected=joined(obstacles[j],b);
   if(connected){last.hi=Math.max(last.hi,b.hi);last.tree||=b.tree}
   else runs.push({lo:b.lo,hi:b.hi,tree:b.tree})
 }
 let left:typeof runs[number]|undefined,right:typeof runs[number]|undefined;
 for(const b of runs){
   if(b.lo<=eps)left=b;
   if(b.hi>=distance-eps){right=b;break}
 }
 // Ordinary drags and single clicks must still allow a deliberate lane.
 const between=left&&right&&(left.tree||right.tree);
 if(!between&&!(left?.tree&&left.hi>=0)&&!(right?.tree&&right.lo<=distance))return;
 const first=left?.hi??-panelSize.w/2,last=right?.lo??distance+panelSize.w/2;
 const points:Panel[]=[];
 const fit=(a:number,b:number)=>{
   const length=b-a;
   if(length<=eps)return;
   const n=Math.max(1,Math.ceil((length-step-eps)/panelSize.w));
   const span=length/n;
   for(let i=0;i<n;i++){
     const t=a+(i+.5)*span;
     points.push({x:start.x+axis.x*t,z:start.z+axis.z*t,span})
   }
 };
 // The half-cell inset is the inverse of the padding in plots.covers.
 // Never claim a tree cell, even after cutting the same tree down later.
 let from=first+(left?step/2:0);
 for(const b of runs){
   if(b.hi<=first+eps||b.lo>=last-eps)continue;
   fit(from,b.lo-step/2);
   from=b.hi+step/2
 }
 fit(from,last-(right?step/2:0));
 return {points,rot}
}
