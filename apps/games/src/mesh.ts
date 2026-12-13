import * as T from 'three';
import {tau,random} from './map';
export const rng=random(39577);
type P=[number,number,number];
type Tint=number|T.Color;
const cache=new Map<number,T.Color>();
export function color(n:Tint,br=1){
  if(typeof n!=='number')return n.clone().multiplyScalar(br);
  let c=cache.get(n);
  if(!c)cache.set(n,c=new T.Color(n));
  return c.clone().multiplyScalar(br);
}
export const material=new T.MeshLambertMaterial({vertexColors:true});
const sources=new Map<string,T.BufferGeometry>();
function shape(key:string,make:()=>T.BufferGeometry){
  if(!sources.has(key))sources.set(key,make());return sources.get(key)!;
}
const unitBox=new T.BoxGeometry();
const scratch=new T.Object3D(),p=new T.Vector3(),n=new T.Vector3(),norm=new T.Matrix3();
export class Builder{
  positions:number[]=[]; normals:number[]=[]; colors:number[]=[]; idx:number[]=[];
  mat=new T.Matrix4();
  place(x:number,y:number,z:number,angle=0,s=1){
    this.mat.makeRotationY(angle).scale(new T.Vector3(s,s,s)).setPosition(x,y,z);return this;
  }
  add(geo:T.BufferGeometry,c:Tint,x:number,y:number,z:number,w=1,h=1,d=1,rx=0,ry=0,rz=0){
    scratch.position.set(x,y,z);scratch.rotation.set(rx,ry,rz,'YXZ');scratch.scale.set(w,h,d);scratch.updateMatrix();
    scratch.matrix.premultiply(this.mat);norm.getNormalMatrix(scratch.matrix);
    const off=this.positions.length/3, tint=color(c),{position,normal,color:albedo}=geo.attributes;
    for(let k=0;k<position.count;k++){
      p.fromBufferAttribute(position,k).applyMatrix4(scratch.matrix);n.fromBufferAttribute(normal,k).applyMatrix3(norm).normalize();
      this.positions.push(p.x,p.y,p.z);this.normals.push(n.x,n.y,n.z);
      if(albedo)this.colors.push(tint.r*albedo.getX(k),tint.g*albedo.getY(k),tint.b*albedo.getZ(k));
      else this.colors.push(tint.r,tint.g,tint.b);
    }
    if(geo.index)for(const j of geo.index.array)this.idx.push(off+j);
    else for(let i=0;i<position.count;i++)this.idx.push(off+i);
    return this;
  }
  box(c:Tint,x:number,y:number,z:number,w:number,h:number,d:number,rx=0,ry=0,rz=0){
    return this.add(unitBox,c,x,y,z,w,h,d,rx,ry,rz);
  }
  cyl(c:Tint,x:number,y:number,z:number,top:number,bot:number,h:number,sides=10,rx=0,ry=0,rz=0){
    const g=shape('c'+[top/bot,sides],()=>{const a=new T.CylinderGeometry(top/bot,1,1,sides,1,false,Math.PI/sides).toNonIndexed();a.computeVertexNormals();return a});
    return this.add(g,c,x,y,z,bot,h,bot,rx,ry,rz);
  }
  rock(c:Tint,x:number,y:number,z:number,w:number,h:number,d:number,rot=0,level=0){
    const g=shape('i'+level,()=>new T.IcosahedronGeometry(1,level));
    return this.add(g,c,x,y,z,w,h,d,rot*.18,rot,rot*.14)
  }
  beam(c:Tint,a:P,b:P,r:number,sides=5){
    const v=new T.Vector3(...b).sub(new T.Vector3(...a));
    return this.cyl(c,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,r,r,v.length(),sides,Math.acos(v.y/v.length()),Math.atan2(v.x,v.z));
  }
  geometry(){
    const g=new T.BufferGeometry();
    for(const [k,a] of [['position',this.positions],['normal',this.normals],['color',this.colors]] as const)
      g.setAttribute(k,new T.Float32BufferAttribute(a,3));
    g.setIndex(this.idx);return g
  }
  mesh(parent:T.Object3D,mat:T.Material=material,cast=true){
    const m=new T.Mesh(this.geometry(),mat);parent.add(m);m.receiveShadow=true;m.castShadow=cast;return m;
  }
}
export function batch(group:T.Object3D,geo:T.BufferGeometry,count:number,mat:T.Material=material,cast=true){
  const inst=new T.InstancedMesh(geo,mat,count);
  inst.receiveShadow=true;inst.castShadow=cast;group.add(inst);return inst;
}
export function stamp(m:T.InstancedMesh,i:number,x:number,y:number,z:number,a=0,s=1,h=s,d=s){
  scratch.rotation.set(0,a,0);scratch.position.set(x,y,z);scratch.scale.set(s,h,d);scratch.updateMatrix();m.setMatrixAt(i,scratch.matrix);
}
export const time={value:0},wind={value:1};
export function sway(amount:number,bottom=0,dir='x',axis='y'){
 const mat=material.clone();
 mat.onBeforeCompile=s=>{
  s.uniforms.seconds=time;s.uniforms.gust=wind;
  s.vertexShader='uniform float seconds, gust;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    float seed=0.;
    #ifdef USE_INSTANCING
     seed=instanceMatrix[3].x*1.7+instanceMatrix[3].z*.63;
    #endif
    transformed.${dir}+=sin(seconds*2.6+seed+position.${axis}*2.2)*max(0.,position.${axis}-${bottom.toFixed(2)})*${amount.toFixed(4)}*gust;
  `);
 };
 mat.customProgramCacheKey=()=>[amount,bottom,dir,axis].join();
 return mat;
}
