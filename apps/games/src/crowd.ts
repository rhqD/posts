import * as T from 'three';
import {footUnit,largeUnit,markUnit,overlay,silhouette,veilColors,type Priority} from './silhouette';
import {bones,figure} from './figures';
import {pose} from './pose';
import {Role,civilian,mounted,wheeled} from './roster';
import {batch,stamp} from './mesh';
import {worn} from './surfaces';
import type {Person,Site} from './settlement';

// Three RGBA texels per affine joint. All batches share one palette upload;
// the instance's row is independent of its position inside its draw call.
const deform=`
 uniform highp sampler2D palette;
 attribute vec2 joint;
 attribute vec4 actor;
 void bend(inout vec3 p, inout vec3 n){
   ivec2 uv=ivec2(int(joint.x)*3,int(actor.x));
   vec4 a=texelFetch(palette,uv,0);
   vec4 b=texelFetch(palette,uv+ivec2(1,0),0);
   vec4 c=texelFetch(palette,uv+ivec2(2,0),0);
   vec4 v=vec4(p,1.);
   p=vec3(dot(a,v),dot(b,v),dot(c,v));
   n=vec3(dot(a.xyz,n),dot(b.xyz,n),dot(c.xyz,n));
 }
`;
const vary='varying vec3 local; varying float surfaceType;\n';
function fabric(texture:{value:T.DataTexture},detail:boolean){
 const mat=new T.MeshPhongMaterial({vertexColors:true,specular:0x9f968a,shininess:33});
 mat.customProgramCacheKey=()=>detail?'weave':'silhouette';
 mat.onBeforeCompile=s=>{
   s.uniforms.palette=texture;s.uniforms.weather={value:worn};
   s.vertexShader=deform+vary+s.vertexShader
    .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
      vec3 posed=position;bend(posed,objectNormal);`)
    .replace('#include <begin_vertex>','vec3 transformed=posed;')
    .replace('#include <color_vertex>',`#include <color_vertex>
      local=position;surfaceType=joint.y;
      if(actor.y>.5 && (abs(joint.y-4.)<.1 || (color.b>1.65*color.r && color.b>1.33*color.g)))vColor.rgb=actor.y<1.5?vec3(.47,.041,.024):
       actor.y<2.5?vec3(.05,.28,.78):actor.y<3.5?vec3(.75,.06,.05):
       actor.y<4.5?vec3(.05,.54,.18):actor.y<5.5?vec3(.86,.58,.08):
       actor.y<6.5?vec3(.45,.19,.86):actor.y<7.5?vec3(.86,.26,.04):
       actor.y<8.5?vec3(.03,.62,.68):vec3(.84,.18,.51);
      if(abs(joint.y-4.)<.1 && actor.y<.5)vColor.rgb=vec3(.026,.124,.36);
      vColor.rgb=mix(vColor.rgb,vec3(.96,.47,.15),actor.z*.49);`);
   s.fragmentShader=vary+'uniform sampler2D weather;\n'+s.fragmentShader
     .replace('#include <specularmap_fragment>',`#include <specularmap_fragment>
       bool metallic=abs(surfaceType-1.)<.3 || abs(surfaceType-6.)<.3;
       specularStrength=metallic?.48:.016;
       ${detail?`
       vec2 coords=vec2(local.x+.57*local.z,local.y-.43*local.z);
       float patina=texture2D(weather,coords*1.46).r;
       float noise=texture2D(weather,coords*vec2(3.8,1.65)).r;
       float grime=(1.-smoothstep(.09,.74,local.y))*(1.-patina);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.093,.041),.52*grime);
       diffuseColor.rgb*=.62+.41*patina+.32*noise;
       if(abs(surfaceType-3.)<.1||abs(surfaceType-4.)<.1){
         float thread=sin(coords.x*672.)*sin(coords.y*805.);
         diffuseColor.rgb*=.94+.085*thread*(1.-smoothstep(.001,.006,length(fwidth(coords))));
       }
       if(abs(surfaceType-2.)<.1){
         vec2 v=coords*vec2(69.,88.);
         v.x+=.5*mod(floor(v.y),2.);
         float fine=1.-smoothstep(.43,1.25,fwidth(v.x)+fwidth(v.y));
         diffuseColor.rgb*=mix(.91,.57+.78*smoothstep(.24,.43,length(fract(v)-.5)),fine);
         specularStrength=.093;
       }
       if(abs(surfaceType-5.)<.1){ diffuseColor.rgb*=vec3(1.14,1.05,.99);specularStrength=.069; }
       if(metallic)specularStrength*=.36+noise;
       `:''}`)
     .replace('#include <opaque_fragment>',`
       vec3 V=normalize(vViewPosition);
       float edge=1.-max(0.,dot(normal,V));
       if(metallic){
         vec3 R=inverseTransformDirection(reflect(-V,normal),viewMatrix);
         vec3 reflection=mix(vec3(.31,.234,.155),vec3(.86,.99,1.23),smoothstep(-.065,.23,R.y));
         float line=pow(max(0.,1.-abs(R.y-.46)),8.);
         outgoingLight=outgoingLight*.65+diffuseColor.rgb*(reflection*(.31+line*.48)+edge*edge*.37);
       }else outgoingLight+=vec3(.09,.074,.053)*edge*edge*edge;
       #include <opaque_fragment>`);
 };
 return mat
}
function depth(texture:{value:T.DataTexture}){
 const m=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
 m.onBeforeCompile=s=>{
   s.uniforms.palette=texture;
   s.vertexShader=deform+s.vertexShader.replace('#include <begin_vertex>',
    'vec3 transformed=position;vec3 unused=vec3(0.);bend(transformed,unused);')
 };return m
}
function atlas(rows:number){
 const t=new T.DataTexture(new Float32Array(rows*bones*12),bones*3,rows,T.RGBAFormat,T.FloatType);
 t.needsUpdate=true;return t
}
// The fourth actor component encodes own / allied / hostile colours.
function tint(texture:{value:T.DataTexture},priority:Priority){
 const mat=silhouette(0xffffff,priority);
 const colors=veilColors.map(c=>new T.Color(c));
 mat.onBeforeCompile=s=>{
   s.uniforms.palette=texture;
   s.uniforms.tints={value:colors};
   s.vertexShader=deform+'uniform vec3 tints[3];varying vec3 shade;\n'+s.vertexShader.replace('#include <begin_vertex>',`
     vec3 transformed=position;
     vec3 unused=vec3(0.);
     bend(transformed,unused);
     shade=tints[int(actor.w)];`);
   s.fragmentShader='varying vec3 shade;\n'+s.fragmentShader.replace('#include <color_fragment>','diffuseColor.rgb=shade;')
 };
 return mat
}
type Packet={mesh:T.InstancedMesh;layer:T.InstancedMesh;attr:T.InstancedBufferAttribute;used:number};
export class Crowd{
 private book=new Map<string,Packet>();
 private texture={value:atlas(8)};
 private styles=([largeUnit,footUnit] as const).map(priority=>({
   paints:[false,true].map(detail=>markUnit(fabric(this.texture,detail),priority)),
   tint:tint(this.texture,priority)
 }));
 private silhouettes=false;
 private shadow=depth(this.texture);
 private row=0;private serial=0;
 private frustum=new T.Frustum();private projection=new T.Matrix4();
 private sphere=new T.Sphere(new T.Vector3(),2.35);
 private uniformDistance=0;private eye=new T.Vector3();private quality=2;
 constructor(private scene:T.Scene){}
 begin(n:number,camera?:T.Camera,q=2,uniformDistance=0,silhouettes=false){
   this.silhouettes=silhouettes;
   if(n>this.texture.value.image.height){
     this.texture.value.dispose();this.texture.value=atlas(2**Math.ceil(Math.log2(n)))
   }
   this.uniformDistance=uniformDistance;
   this.serial++;this.row=0;this.quality=q;
   for(const p of this.book.values())p.mesh.count=0;
   if(camera){
     this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
     this.eye.copy(camera.position)
   }
 }
 private packet(r:Role,rank:number,tier:number,variant:number){
   const key=r+'-'+rank+'-'+tier+'-'+variant;
   let p=this.book.get(key);
   if(!p){
     const geo=figure(r,rank,tier,variant);
     const attr=new T.InstancedBufferAttribute(new Float32Array(1600*4),4).setUsage(T.DynamicDrawUsage);
     geo.setAttribute('actor',attr);
     const style=this.styles[mounted(r)||wheeled(r)?0:1];
     const mesh=batch(this.scene,geo,1600,style.paints[+(tier>0)]);
     mesh.frustumCulled=false;mesh.count=0;mesh.customDepthMaterial=this.shadow;
     mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
     p={mesh,attr,used:this.serial,layer:overlay(mesh,style.tint)};this.book.set(key,p)
   }
   // Only the occluded tint uses the distant model. Both passes share
   // instance transforms and the same pose rows. Wagons have one model.
   if(this.silhouettes&&tier>0&&!wheeled(r)&&p.layer.geometry===p.mesh.geometry){
     const proxy=figure(r,rank,0,variant);
     proxy.setAttribute('actor',p.attr);
     p.layer.geometry=proxy
   }
   p.used=this.serial;return p
 }
 portrait(r:Role,rank:number){
   this.begin(1);
   const p=this.packet(r,rank,2,r==='worker'?2:0);
   pose(this.texture.value.image.data as Float32Array,0,r,1,.22,0,0);
   stamp(p.mesh,0,0,0,0);p.attr.setXYZW(0,0,0,0,0);p.mesh.count=1;this.row=1;this.end()
 }
 draw(u:Person,t:number,x:number,y:number,z:number,yaw:number,stride:number,speed:number,job?:Site,side=0){
   const center=this.sphere.center.set(x,y+1.16,z);
   if(!this.frustum.intersectsSphere(this.sphere))return false;
   const d=this.uniformDistance||center.distanceTo(this.eye);
   const tier=wheeled(u.role)?1:d<[6.5,10,15][this.quality]?2:d<[15,26,35][this.quality]?1:0;
   const v=civilian(u.role)?u.id%3:0;
   const p=this.packet(u.role,u.rank||0,tier,v),index=p.mesh.count++;
   const scale=wheeled(u.role)?1:1+.018*Math.sin(4.66*u.id);
   stamp(p.mesh,index,x,y+.016,z,yaw,scale);
   pose(this.texture.value.image.data as Float32Array,this.row,u.role,u.id,t,stride,speed,u,job,tier===2,x,z,yaw);
   p.attr.setXYZW(index,this.row++,u.owner!==undefined?u.owner+2:u.enemy?1:0,Math.max(0,1-(t-(u.flash??-1))*5),side);
   return true
 }
 end(){
   for(const [key,p] of this.book){
     const {mesh:m,attr}=p;
     m.visible=m.count>0;
     p.layer.count=m.count;p.layer.visible=this.silhouettes;
     if(!m.count){
       if(this.serial-p.used>600){this.release(p);this.book.delete(key)}
       continue
     }
     for(const a of [m.instanceMatrix,attr]){
       a.clearUpdateRanges();a.addUpdateRange(0,m.count*a.itemSize);a.needsUpdate=true
     }
   }
   if(this.row)this.texture.value.needsUpdate=true
 }
 private release({mesh,layer}:Packet){
   this.scene.remove(mesh);
   if(layer.geometry!==mesh.geometry)layer.geometry.dispose();
   layer.dispose();mesh.geometry.dispose();mesh.dispose()
 }
 dispose(){
   for(const p of this.book.values())this.release(p)
   this.book.clear();this.texture.value.dispose();
   for(const {paints,tint} of this.styles){
     for(const mat of paints)mat.dispose();
     tint.dispose()
   }
   this.shadow.dispose()
 }
}
