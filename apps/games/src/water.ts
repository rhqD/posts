import {boundary,gridWidth,grand,huge} from './scale';
import {bank,bridges,river,random} from './map';
import type {Point} from './settlement';

// Water-only navigation. A boat never uses a land route or a ferry lane.
// Cache connected components so an isolated pond cannot consume a full
// path search for every shoal on the map.
const size=boundary*2+1;
const total=size*size;
const xOf=(i:number)=>i%size-boundary,zOf=(i:number)=>Math.floor(i/size)-boundary;
const encode=(i:number)=>(xOf(i)*2+gridWidth/2)+(zOf(i)*2+gridWidth/2)*gridWidth;
const dirs=[1,-1,size,-size,1+size,1-size,-1+size,-1-size];
export function water(x:number,z:number){
 return Math.abs(x)<boundary&&Math.abs(z)<boundary&&bank(x,z)<-.54&&
   !bridges.some(b=>Math.abs(z-b)<2.6&&Math.abs(x-river(b))<7)
}
export function shoals(){
 const r=random(67382),out:Point[]=[],step=huge?24:grand?18:11;
 for(let x=-boundary+2;x<boundary;x+=step)for(let z=-boundary+2;z<boundary;z+=step){
   for(let n=0;n<14;n++){
     const a=x+Math.floor(r()*step),b=z+Math.floor(r()*step);
     if(Math.abs(a)>boundary-3||Math.abs(b)>boundary-3||bank(a,b)>-1.7||!water(a,b))continue;
     if(out.some(p=>Math.abs(a-p.x)<7&&Math.abs(b-p.z)<7))continue;
     out.push({x:a,z:b});break
   }
 }
 return out
}
export function dockShore(x:number,z:number){
 const d=bank(x,z);
 if(d<-.7||d>1.35)return false;
 let wet=false,dry=false;
 for(const [a,b] of [[3,0],[-3,0],[0,3],[0,-3],[2,2],[-2,-2],[-2,2],[2,-2]]){
   if(water(x+a,z+b))wet=true;
   if(bank(x+a,z+b)>1.5)dry=true
 }
 return wet&&dry
}
class Channels{
 private region=new Int32Array(total);
 private queue=new Int32Array(total);
 private prev=new Int32Array(total);
 private stamp=new Uint32Array(total);private tick=0;
 private goal=-1;private head=0;private tail=0;
 constructor(){
   const g=this.region,q=this.queue;
   for(let k=0;k<total;k++)if(water(xOf(k),zOf(k)))g[k]=-1;
   let id=0;
   for(let k=0;k<total;k++)if(g[k]===-1){
     q[0]=k;g[k]=++id;let count=1;
     for(let j=0;j<count;j++){
       const t=q[j];
       for(const d of [1,-1,size,-size])if(g[t+d]===-1){q[count++]=t+d;g[t+d]=id}
     }
   }
 }
 near(p:Point,r=5,id=0,min=0){
   let best=Infinity,result=-1;
   for(let z=Math.max(1-boundary,Math.ceil(p.z-r));z<=Math.min(boundary-1,p.z+r);z++)
     for(let x=Math.max(1-boundary,Math.ceil(p.x-r));x<=Math.min(boundary-1,p.x+r);x++){
       const i=x+boundary+(z+boundary)*size;
       if(!this.region[i]||id&&this.region[i]!==id)continue;
       const d=(x-p.x)**2+(z-p.z)**2;
       if(d<best&&d<=r*r&&d>=min*min){best=d;result=i}
     }
   return result
 }
 launch(p:Point,ships:Point[]=[]){
   const first=this.near(p,5,0,3.25);
   if(first<0)return;
   const id=this.region[first];
   let best=-Infinity,spot={x:xOf(first),z:zOf(first)};
   for(let x=Math.ceil(p.x-5.5);x<=p.x+5.5;x++)for(let z=Math.ceil(p.z-5.5);z<=p.z+5.5;z++){
     const d=Math.hypot(x-p.x,z-p.z);
     if(d<3.25||d>5.5||this.region[x+boundary+(z+boundary)*size]!==id)continue;
     let separation=4.5;
     for(const s of ships)separation=Math.min(separation,Math.hypot(x-s.x,z-s.z));
     // Favour deeper berths, with room for the next vessel to pass.
     const score=separation*3-Math.abs(4.35-d)-Math.max(-3,bank(x,z));
     if(score>best){best=score;spot={x,z}}
   }
   return spot
 }
 path(p:Point,to:Point,port=false){
   const start=this.near(p,2);
   if(start<0)return null;
   const g=this.region,id=g[start];
   const end=this.near(to,port?5:6,id,port?3.25:0);
   if(end<0)return null;
   // Expand back from the destination once per fleet order. Each subsequent
   // ship can read the same shortest-path tree, extending it only if needed.
   const q=this.queue,seen=this.stamp,prev=this.prev;
   if(this.goal!==end){
     this.goal=end;this.tick=(this.tick+1)>>>0||1;
     if(this.tick===1)seen.fill(0);
     seen[end]=this.tick;q[0]=end;this.head=0;this.tail=1
   }
   const t=this.tick;
   while(seen[start]!==t&&this.head<this.tail){
     const a=q[this.head++];
     for(const off of dirs){
       const b=a+off;
       if(g[b]!==id||seen[b]===t)continue;
       if(Math.abs(off)>1&&Math.abs(off)!==size&&(!g[a+Math.sign(off)*size]||!g[b-Math.sign(off)*size]))continue;
       seen[b]=t;prev[b]=a;q[this.tail++]=b
     }
   }
   if(seen[start]!==t)return null;
   const route:number[]=[];
   for(let i=start;i!==end;i=prev[i])route.push(encode(prev[i]));
   return route.reverse()
 }
}
let routes:Channels;
export const channels=()=>routes??=new Channels()
