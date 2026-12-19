import * as T from 'three';
import {random,tau,clamp} from './map';

const r=random(7659),S=512;
function tile(paint:(ctx:CanvasRenderingContext2D)=>void,grain=0){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=S;
 const ctx=canvas.getContext('2d')!;paint(ctx);
 if(grain){
   const im=ctx.getImageData(0,0,S,S),a=im.data;
   for(let j=0;j<a.length;j+=4){
     const k=grain*(r()+r()-1);
     for(let t=0;t<3;t++)a[j+t]+=k;
   }
   ctx.putImageData(im,0,0)
 }
 const tex=new T.CanvasTexture(canvas);
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;
 return tex
}
function gray(v:number){return 'rgb('+v+','+v+','+v+')'}
function blocks(roof:boolean){
 return tile(c=>{
   c.fillStyle=gray(76);c.fillRect(0,0,S,S);
   const h=roof?32:40;
   const rows=roof?16:13,high=S/rows;
   for(let j=0;j<rows;j++){
     const y=j*high;
     let i=0;
     const widths:number[]=[];
     for(let k=0;k<(roof?11:7);k++)widths.push(roof?46.55:42+r()*58);
     const sum=widths.reduce((a,b)=>a+b);
     for(const w of widths){
       const x=i*S/sum+(j%2?.056:.006)*S;
       const u=w*S/sum;
       const l=(roof?114:141)+r()*78;
       for(const offset of [-S,0]){
         const m=x+offset;
         if(m+u<0)continue;
         const a=roof?.45:1.7,g=c.createLinearGradient(m,y,m+u*.06,y+h);
         g.addColorStop(0,gray(l*.36));g.addColorStop(.08,gray(l*(roof?.63:1.22)));
         g.addColorStop(.27,gray(l*.9));g.addColorStop(.83,gray(l));g.addColorStop(.955,gray(l*(roof?1.5:.73)));g.addColorStop(1,gray(l*.34));
         c.fillStyle=g;c.beginPath();c.roundRect(m+a,y+a,u-a*1.4,high-a*1.35,roof?2:2+r()*6);c.fill();
         c.fillStyle='#0003';c.fillRect(m+a,y+3,1.5,high-4);
         for(let t=0;t<18;t++){
           c.fillStyle=r()<.5?'#19191215':'#fff1da18';
           c.beginPath();c.ellipse(m+r()*u,y+r()*high,r()*7,r()*3,r()*.4,0,tau);c.fill()
         }
       }
       i+=w
     }
   }
 },roof?24:45)
}
function patina(){
 return tile(c=>{
   c.fillStyle='#b1b1b1';c.fillRect(0,0,S,S);
   for(let i=0;i<9700;i++){
     const x=r()*S,y=r()*S,d=1+r()**6*52;
     const g=c.createRadialGradient(x,y,0,x,y,d);
     g.addColorStop(0,r()<.54?'#35352c32':'#f5f3ec3b');g.addColorStop(1,'#dddddd00');
     c.fillStyle=g;c.fillRect(x-d,y-d,d*2,d*2)
   }
 },54)
}
export const worn=patina(),slate=blocks(true),ashlar=blocks(false);
const grain=tile(c=>{
 c.fillStyle='#ababab';c.fillRect(0,0,S,S);
 for(let i=0;i<6000;i++){
   const x=r()*S,z=r()*S;
   c.fillStyle=r()<.58?'#10070132':'#fbe6d13d';c.beginPath();c.ellipse(x,z,.15+r()*1.3,r()*89,.004*r(),0,tau);c.fill()
 }
},26);
// Project the stone courses onto the faceted walls in local coordinates.
export const masonry=new T.MeshLambertMaterial({vertexColors:true});
masonry.onBeforeCompile=s=>{
 Object.assign(s.uniforms,{stoneMap:{value:ashlar},tileMap:{value:slate},woodMap:{value:grain},wearMap:{value:worn}});
 const vary='varying vec3 localP; varying vec3 faceN; varying float kind;\n';
 s.vertexShader=vary+'attribute float surfaceType;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    localP=position;faceN=normal;kind=surfaceType;
    #if defined(USE_INSTANCING) && defined(WALL_BLOCK)
      localP.xz+=instanceMatrix[3].xz;
    #elif defined(USE_INSTANCING)
      if(cameraPosition.y<6.8 && distance(instanceMatrix[3].xz,cameraPosition.xz)<3.95)
        transformed.y-=30.;
    #endif`);
 s.fragmentShader=vary+'uniform sampler2D stoneMap,tileMap,woodMap,wearMap;\n'+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 N=normalize(faceN);
    vec2 uv=vec2(abs(N.x)>abs(N.z)?localP.z:localP.x,localP.y);
    if(abs(N.y)>.9)uv=localP.xz;
    float weather=texture2D(wearMap,uv*.25).r;
    float detail=texture2D(wearMap,uv*1.26).g;
    float worn=.61*weather+.39*detail;
    vec3 albedo=diffuseColor.rgb;
    if(kind<.5){
      float rock=texture2D(stoneMap,uv*vec2(.278,.364)).r;
      albedo=mix(albedo,vec3(dot(albedo,vec3(.27,.57,.16))),.43)*rock*(.45+.99*worn);
      albedo*=.94+.13*smoothstep(.22,1.59,localP.y);
    }else if(kind<1.5){
      float shingle=texture2D(tileMap,uv*vec2(.525,.484)).r;
      albedo=albedo*shingle*(worn+.58);
    }else if(kind<2.5){
      float wood=texture2D(woodMap,(kind>2.1?uv.yx:uv)*vec2(.69,.48)).r;
      albedo=mix(albedo,vec3(dot(albedo,vec3(.25,.54,.21))),.32)*wood*(worn+.57);
    }else if(kind<3.5){
      albedo*=worn*(.63+.58*smoothstep(.25,1.31,localP.y));
    }else albedo*=.65+.47*worn;
    diffuseColor.rgb=albedo;
 `);
};
export function earthMaterial(map:T.Texture){
 const m=new T.MeshLambertMaterial({map});
 m.onBeforeCompile=s=>{
  s.uniforms.wear={value:worn};
  s.vertexShader='varying vec2 site;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsite=position.xz;');
  s.fragmentShader='varying vec2 site;uniform sampler2D wear;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float a=texture2D(wear,site*.123).r;
   float b=texture2D(wear,site*.402).r;
   float c=texture2D(wear,site*1.2).r;
   float detail=a*.44+b*.31+c*.25;
   diffuseColor.rgb*=.06+detail*1.54;
   diffuseColor.rgb+=vec3(.012,.009,.006)*(b-.46);
  `);
 };
 return m
}
