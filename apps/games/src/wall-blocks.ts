import * as T from 'three';
import {surface} from './map';
import {batch,stamp} from './mesh';
import {Mason} from './towns';
import {masonry} from './surfaces';
import {fullWall,wallSize} from './walls';
import {wallLinks,pillar,headsSouthEast,headsSouthWest} from './wall-links';
import type {Site} from './settlement';

// Four identical faces let a single post finish a run or join any corner.
function stonePost(b:Mason){
 const ledge=(y:number,size:number,h:number,c:number)=>b.box(c,0,y,0,size,h,size);
 ledge(.05,1.71,.64,0x948168);
 ledge(.41,1.65,.15,0xc3b094);
 ledge(1.77,1.53,2.62,0xaf9c80);
 for(const x of [-.686,.686])for(const z of [-.686,.686])
   b.box(0xcbb697,x,1.77,z,.225,2.62,.225);
 ledge(3.06,1.65,.19,0x928067);
 ledge(3.23,1.83,.18,0xd1bea0);
 ledge(3.38,1.67,.14,0x867660);
 ledge(3.88,1.53,.91,0xbca98c);
 for(let i=0;i<4;i++){
   b.place(0,0,0,i*Math.PI/2);
   for(const x of [-.63,.63])b.box(0xd3c4a8,x,3.88,.765,.22,.94,.14);
   b.box(0x766755,0,3.90,.772,.29,.69,.036);
   b.box(0x241f1b,0,3.90,.799,.115,.54,.023);
   b.box(0xddd0b5,0,3.54,.8,.45,.10,.18)
 }
 b.place(0,0,0);
 ledge(4.37,1.68,.16,0x948069);
 ledge(4.53,1.88,.18,0xe1ceb0);
 ledge(4.63,1.37,.04,0x766755);
 for(const x of [-.61,.61])for(const z of [-.61,.61]){
   b.box(0xcbbb9e,x,4.87,z,.54,.52,.54);
   b.box(0xe7d8b8,x,5.15,z,.59,.11,.59)
 }
}

function timberPost(b:Mason){
 b.finish=2;b.box(0x543525,0,1.24,0,1.45,3.02,1.45);
 for(let i=0;i<4;i++){
   b.place(0,0,0,i*Math.PI/2);
   for(const x of [-.195,.195]){
     b.cyl(0x92623d,x,1.35,.615,.21,.22,3.26,8);
     b.cyl(0xc78a50,x,3.13,.615,.015,.21,.3,8)
   }
   b.cyl(0x75492d,.58,1.55,.58,.264,.295,3.68,8);
   b.cyl(0xd6a063,.58,3.62,.58,.016,.264,.46,8);
   b.finish=4;b.cyl(0x413932,.58,3.22,.58,.274,.274,.12,8);
   b.finish=2
 }
 b.place(0,0,0);b.finish=2.2;
 for(const h of [.34,2.08,2.65]){
   b.box(0x895831,0,h,0,1.72,.22,1.72);
   b.finish=4;b.box(0x423932,0,h+.015,0,1.75,.08,1.75);b.finish=2.2
 }
}

// Both cardinal directions share one unrotated mesh. Clip the outer
// courses to the same nine cells as the foundation at woods and buildings.
const meshes=new Map<number,T.Mesh>();
const material=masonry.clone();
material.defines={...material.defines,WALL_BLOCK:1};
material.onBeforeCompile=masonry.onBeforeCompile;
function shape(wood:boolean,mask:number,post=false){
 const key=mask+(wood?512:0)+(post?1024:0);
 if(!meshes.has(key)){
   const b=new Mason();
   if(wood)b.finish=2;
   if(mask===fullWall){
     if(post){if(wood)timberPost(b);else stonePost(b)}
     else if(wood){
       for(let i=0;i<4;i++)for(let j=0;j<4;j++){
         if(i>0&&i<3&&j>0&&j<3)continue;
         const x=(i-1.5)*.375,z=(j-1.5)*.375,h=i%3===0&&j%3===0?2.12:1.95;
         b.cyl((i+j)%2?0x845639:0x593821,x,h/2-.16,z,.195,.21,h+.32,8);
         b.cyl(0xb8814d,x,h+.145,z,.014,.195,.29,8)
       }
       b.box(0x52301c,0,.8,0,1.24,2.18,1.24);
       b.finish=2.2;
       for(const h of [.55,1.54])b.box(0x69412a,0,h,0,1.56,.16,1.56)
     }else{
       for(let i=0;i<10;i++){
         const h=i*.302-.132;
         for(const side of [-1,1])b.box((i+side)%3?0xb8a789:0xc8b99e,
           i%2?side*.375:0,h,i%2?0:side*.375,i%2?.741:1.502,.294,i%2?1.502:.741)
       }
       b.box(0xd7c8a6,0,2.79,0,1.53,.19,1.53);
       for(const x of [-.39,.39])for(const z of [-.39,.39])
         b.box(0xe0caaa,x,3.1,z,.45,.5,.45)
     }
   }else for(let i=0;i<9;i++)if(mask&(1<<i)){
     const x=i%3*.5-.5,z=Math.floor(i/3)*.5-.5;
     if(wood){
       const h=post?3.18:1.98;
       b.box(0x69412a,x,h/2-.14,z,.5,h+.28,.5);
       b.cyl(0xb8814d,x,h+.14,z,.015,.27,.29,6);
       if(post)b.box(0x352f26,x,2.88,z,.53,.12,.53)
     }else{
       const rows=post?12:8;
       for(let j=0;j<rows;j++)b.box((i+j)%2?0xb8a789:0xc8b99e,x,j*.38-.115,z,.501,.371,.501);
       b.box(0xe0caaa,x,rows*.38-.12,z,.5,.4,.5);
       if(post)for(const y of [3.21,4.43])b.box(0xd9c59c,x,y,z,.55,.17,.55)
     }
   }
   const mesh=new T.Mesh(b.geometry(),material);
   mesh.castShadow=mesh.receiveShadow=true;meshes.set(key,mesh)
 }
 return meshes.get(key)!
}
export function wallBlock(wood:boolean,mask:number){
 const g=new T.Group();g.add(shape(wood,mask).clone());return g
}

// Cache the topology between construction changes. Keep off-screen neighbours
// in VR, so a straight wall does not grow a post at the edge of the viewport.
export class WallBlocks{
 private sites:Site[]=[];
 private groups:(T.Group|undefined)[]=[];
 private used=0;
 private dirty=false;
 private batches=new Map<T.BufferGeometry,T.InstancedMesh>();
 constructor(private scene:T.Scene){}
 begin(){this.used=0}
 draw(s:Site,g?:T.Group){
   const i=this.used++;
   if(this.sites[i]!==s||this.groups[i]!==g){
     this.sites[i]=s;this.groups[i]=g;this.dirty=true
   }
 }
 end(){
   if(!this.dirty&&this.used===this.sites.length)return;
   this.sites.length=this.groups.length=this.used;this.dirty=false;
   const links=wallLinks(this.sites);
   for(const mesh of this.batches.values())mesh.count=0;
   for(let i=0;i<this.used;i++){
     const g=this.groups[i];if(!g)continue;
     const s=this.sites[i],wood=s.kind==='palisade',mask=s.wallMask!;
     const directions=links(s),post=pillar(directions);
     const geometry=shape(wood,mask,post).geometry;
     // The detached mesh is still used for mouse picking and wall snapping.
     (g.children[0] as T.Mesh).geometry=geometry;
     if(!geometry.boundingBox)geometry.computeBoundingBox();
     g.userData.wallHeight=geometry.boundingBox!.max.y;
     if(mask!==fullWall)continue;
     this.add(geometry,s.x,s.z);
     for(const dir of [-1,1]){
       if(!(directions&(dir<0?headsSouthWest:headsSouthEast)))continue;
       this.add(shape(wood,fullWall).geometry,s.x+dir*wallSize/2,s.z+wallSize/2,.48)
     }
   }
   for(const mesh of this.batches.values()){
     mesh.visible=mesh.count>0;mesh.instanceMatrix.needsUpdate=true
   }
 }
 private add(geo:T.BufferGeometry,x:number,z:number,size=1){
   let mesh=this.batches.get(geo);
   if(!mesh||mesh.count===mesh.instanceMatrix.count){
     const old=mesh;
     mesh=batch(this.scene,geo,old?old.count*2:32,material);
     mesh.frustumCulled=false;mesh.count=old?.count??0;
     if(old){
       mesh.instanceMatrix.array.set(old.instanceMatrix.array);
       this.scene.remove(old);old.dispose()
     }
     this.batches.set(geo,mesh)
   }
   stamp(mesh,mesh.count++,x,Math.max(0,surface(x,z)),z,0,size,1,size)
 }
}
