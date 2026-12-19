import * as T from 'three';
import {Mason} from './towns';
import {earthMaterial,masonry} from './surfaces';
import {forest} from './forest';
import {spine} from './geography';
import {grand,huge,forestMap,islands,boundary,chunks,chunkSize,west,eastern} from './scale';
import {highlands,shore,lakes,trees,camps,rubble,bridges,bridgeHeight,river,width,roadDist,bank,land,lanes,stone,fields,random,clamp,smooth,tau} from './map';
import {Builder,rng,batch,stamp,sway,color,time,wind} from './mesh';

export const size=huge?(chunks+2)*chunkSize:grand?408:122;
export const groundMap=document.createElement('canvas');
// The water shader samples the very same coastline as the CPU path grid.
const seaDepth=islands?new T.DataTexture(new Uint8Array(2048*2048),2048,2048,T.RedFormat):null;
function paint(){
  const C=groundMap,ctx=C.getContext('2d')!,r=random(1984),res=2048;
  C.width=C.height=res;
  const pic=ctx.createImageData(res,res),buf=pic.data;
  const xs=new Float32Array(res),zs=new Float32Array(res);
  for(let i=0;i<res;i++){xs[i]=i/res*size-size*.5;zs[i]=Math.sin(xs[i]*2.8)}
  for(let j=0;j<res;j++){
    const z=xs[j],rx=river(z),w=width(z),axis=forestMap?spine(z):0;
    for(let i=0;i<res;i++){
      const x=xs[i],noise=(r()+r()-1),v=Math.sin(x*.38+z*.53)+Math.cos(x*.69-z*.26)+Math.sin(x*2+zs[j])*.37+.22*zs[i]*zs[j];
      const tint=4.1*v+noise*11, k=4*(j*res+i);
      if(grand){
        const shoreDist=forestMap||islands?shore(x,z):Math.min(Math.abs(x-rx)-w,shore(x,z));
        const beach=1-smooth(-.35,1.6,shoreDist+noise*.36);
        const bands=Math.cos(x*.056+z*.064)*.36+.24*Math.sin(x*.109-z*.09)+.19*Math.sin(z*.26+x*.061);
        const ridge=highlands(x,z);
        if(forestMap){
          const floor=smooth(45,12,Math.abs(x-axis)+bands*12),moss=22*bands+v*3.5;
          buf[k]=99+tint+moss+beach*55+ridge*35-floor*40;
          buf[k+1]=121+tint+moss+beach*21+ridge*12-floor*34;
          buf[k+2]=64+tint*.81+beach*24+ridge*74-floor*11;
          buf[k+3]=255;continue
        }
        if(seaDepth){
          seaDepth.image.data[j*res+i]=clamp(-shoreDist*12+8,0,255);
          const sand=1-smooth(1,9,shoreDist+bands*2+noise*.51),pasture=24*bands+v*4;
          buf[k]=102+tint+pasture+99*sand+ridge*48;
          buf[k+1]=134+tint+pasture+43*sand+ridge*24;
          buf[k+2]=68+tint*.84+54*sand+ridge*70;
          buf[k+3]=255;continue
        }
        const grass=clamp(.39+bands*.45+.41*smooth(-110,98,z)+.09*v,0,1);
        const sand=clamp(smooth(-8,121,x)*smooth(4,116,z)*.87+beach+.065*v,0,1);
        const rock=smooth(.27,.89,ridge+.063*v+smooth(boundary-5,boundary+8,Math.max(Math.abs(x),Math.abs(z))));
        const frost=rock*(1-smooth(-171,-59,z));
        buf[k]=77+tint+grass*51+sand*74+rock*23+frost*60;
        buf[k+1]=111+tint+grass*29+sand*27+rock*3+frost*48;
        buf[k+2]=68+tint*.8+grass*2+sand*29+rock*62+frost*59;
        buf[k+3]=255;continue
      }
      const beach=1-smooth(.15,1.2,Math.abs(x-rx)-w+noise*.43);
      const region=smooth(0,21,x)*smooth(4,22,z)+.16*(1-smooth(19,41,Math.abs(x)+Math.abs(z)));
      const sand=clamp(region*.78+beach+v*.064,0,1);
      const mountain=smooth(43,53,Math.max(Math.abs(x),Math.abs(z))+v*1.3);
      buf[k]=110+tint*1.45+sand*81+mountain*14;
      buf[k+1]=127+tint*1.24+sand*38-mountain*25;
      buf[k+2]=62+tint*.68+sand*58+mountain*53;buf[k+3]=255;
    }
  }
  ctx.putImageData(pic,0,0);ctx.scale(res/size,res/size);ctx.translate(size/2,size/2);
  ctx.lineCap='round';
  function stain(x:number,z:number,radius:number,rgba:string,end:string){
    const g=ctx.createRadialGradient(x,z,0,x,z,radius);g.addColorStop(0,rgba);g.addColorStop(1,end);
    ctx.fillStyle=g;ctx.fillRect(x-radius,z-radius,radius*2,radius*2)
  }
  for(let i=0;i<(huge?35200:grand?11800:2800);i++){
    stain((r()-.5)*(grand?2*boundary+22:114),(r()-.5)*(grand?2*boundary+22:114),r()*(grand?4.5:1.8)+.16,r()<.53?'#c5a4524a':'#293e2652','#7d954400');
  }
  for(const [w,c] of [[3.85,'#a0895445'],[2.76,'#96764b96'],[2.26,'#9b7c54'],[2.04,'#b29972']] as [number,string][]){
    ctx.lineWidth=w;ctx.strokeStyle=c;ctx.beginPath();
    for(const [x,z,u,v] of lanes){ctx.moveTo(x,z);ctx.lineTo(u,v)}ctx.stroke();
  }
  for(const [x,z,u,v] of lanes){
    const len=Math.hypot(x-u,z-v);
    for(const sign of [-1,1]){
      ctx.beginPath();ctx.lineWidth=.145;ctx.strokeStyle='#58432b40';
      for(let i=0;i<=20;i++){
        const t=i/20,a=sign*(.51+.082*Math.cos(t*8));
        ctx.lineTo(x+(u-x)*t+a*(z-v)/len,z+(v-z)*t+a*(u-x)/len);
      }
      ctx.stroke()
    }
    for(let i=0;i<len*(grand?5:57);i++){
      const t=r(),a=(r()-.5)*3.8;
      ctx.fillStyle=r()<.6?'#e4cb9a60':'#73512e55';
      ctx.beginPath();ctx.ellipse(x+(u-x)*t+a*(z-v)/len,z+(v-z)*t+a*(u-x)/len,.035+r()*.13,.03+r()*.05,0,0,tau);ctx.fill()
    }
  }
  for(const {x,z} of grand?[west,eastern]:camps){
    stain(x,z,7,'#8e724c','#cfa16500');stain(x,z+Math.sign(z)*4,3.2,'#b49c78','#c4985e00');
  }
  for(const [x,z,w,h] of fields){
    ctx.fillStyle='#876139';ctx.fillRect(x-w/2,z-h/2,w,h);
    for(let j=.12;j<w-.1;j+=.29){
      ctx.fillStyle=r()<.5?'#966632':'#b28842';ctx.fillRect(x-w/2+j,z-h/2+.15,.228,h-.3)
    }
  }
  for(const {x,z,r} of stone){
    stain(x,z,r*1.67+.98,'#271701ef','#18221400');
    if(r<.56)stain(x+.49,z+.24,1.87,'#23420d88','#39510600');
  }
  for(const [x,z,r] of rubble)stain(x,z,r+.24,'#211e18aa','#372c1700');
  for(let i=0;i<53000;i++){
    const x=(r()-.5)*(grand?2*boundary+22:112),z=(r()-.5)*(grand?2*boundary+22:112);
    ctx.fillStyle=r()<.5?'#fff6a82f':'#3e47252f';
    ctx.fillRect(x,z,.06+r()*.145,.072)
  }
  const map=new T.CanvasTexture(C);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map
}
export function terrain(parent:T.Scene){
 const earth=earthMaterial(paint()),patches=new T.Group();
 function patch(x:number,z:number,w:number,steps:number){
   const g=new T.PlaneGeometry(w,w,steps,steps).rotateX(-Math.PI/2).translate(x,0,z);
   const pos=g.attributes.position,uv=g.attributes.uv;
   for(let i=0;i<pos.count;i++){
     const x=pos.getX(i),z=pos.getZ(i);
     pos.setY(i,land(x,z));
     uv.setXY(i,x/size+.5,.5-z/size)
   }
   g.computeVertexNormals();
   const piece=new T.Mesh(g,earth);piece.receiveShadow=true;return piece
 }
 const overview=patch(0,0,size,huge?612:grand?460:360);
 parent.add(overview);
 if(grand){
   // One extra strip outside each playable edge carries the coastline.
   const tiles=huge?chunks+2:12,w=size/tiles;
   for(let i=0;i<tiles;i++)for(let j=0;j<tiles;j++)
     patches.add(patch((i+.5)*w-size/2,(j+.5)*w-size/2,w,huge?32:60));
   parent.add(patches)
 }
 // Keep the sea beyond the XR horizon even at the widest valley zoom.
 const seaWidth=huge?6600:grand?3300:2200;
 const waterGeo=new T.PlaneGeometry(seaWidth,seaWidth,1,1).rotateX(-Math.PI/2);
 if(seaDepth){
   seaDepth.magFilter=seaDepth.minFilter=T.LinearFilter;seaDepth.needsUpdate=true
 }
 const waterMat=new T.MeshLambertMaterial({color:0xffffff});
 waterMat.onBeforeCompile=s=>{
   s.uniforms.seconds=time;s.uniforms.detail=wind;
   if(seaDepth)s.uniforms.coast={value:seaDepth};
   s.vertexShader='varying vec2 site;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsite=position.xz;');
   s.fragmentShader=`
    ${islands?'uniform sampler2D coast;':''}
    varying vec2 site;
    uniform float seconds,detail;
    float hash(vec2 p){return fract(sin(dot(mod(p,843.),vec2(31.7,283.1)))*4375.73);}
    float noise(vec2 p){
     vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
     return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
   `+s.fragmentShader.replace('#include <color_fragment>',`
    float z=site.y;
    float x=site.x-2.4*cos(.133*z)-1.14*sin(.245*z);
    float depth=3.65+.4*sin(.34*z+.1)+.32*sin(.6*z)-abs(x);
    ${islands?`
    depth=(texture2D(coast,site/${size}.+.5).r*255.-8.)/12.;
    `:grand?`
    x=site.x-23.*sin(z*.037)-9.*sin(z*.082)-3.4*cos(z*.157);
    depth=4.4+1.15*sin(.193*z)+.65*cos(.082*z)-abs(x);
    depth+=8.*(1.-smoothstep(0.,14.,abs(z-59.)))+6.*(1.-smoothstep(0.,14.,abs(z+86.)));
    ${huge?`
    x=site.x-44.*sin(z*.019)-15.*sin(z*.052)-5.*cos(z*.103);
    depth=6.8+1.15*sin(.193*z)+.65*cos(.082*z)+1.4*sin(z*.074)-abs(x);
    depth+=10.*(1.-smoothstep(0.,28.,abs(z-118.)))+9.*(1.-smoothstep(0.,25.,abs(z+275.)));
    `:''}
    depth=max(depth,2.5*smoothstep(${boundary-6}.,${boundary+15}.,max(abs(site.x),abs(z))));
    if(abs(x)>18.)depth=2.25;
    ${forestMap?'depth=2.25;':''}
    ${lakes.map(([lx,lz,rx,rz])=>`{
      vec2 pos=site-vec2(${lx}.,${lz}.);
      if(abs(pos.x)<${rx+6}.&&abs(pos.y)<${rz+6}.){
        pos+=vec2(1.65*sin(z*.37)+1.3*cos(site.x*.21),1.42*sin(site.x*.31));
        depth=(1.-length(pos/vec2(${rx}.,${rz}.)))*${Math.min(rx,rz)}.;
      }
    }`).join('\n')}
    `:'if(abs(site.x)>38. || abs(z)>55.)depth=2.2;'}
    float t=seconds*.5;
    float n=noise(site*.73+vec2(0.,t*.21));
    float a=noise(site*vec2(2.8,8.1)+vec2(1.,t));
    float b=noise(site*vec2(1.6,12.)-vec2(t*1.5,t*.72));
    float foam=(1.-smoothstep(.12,.64,depth+n*.4))*(.56+.21*sin(depth*18.+n*5.-t*2.));
    vec3 col=mix(vec3(.111,.23,.17),vec3(.022,.094,.133),smoothstep(.08,3.6,depth+n-.5));
    ${islands?`
    col=mix(vec3(.085,.43,.367),vec3(.012,.083,.137),smoothstep(0.,16.,depth+n*1.8));
    foam+=.35*(1.-smoothstep(.12,.49,abs(depth-1.2-.44*sin(t*2.+n*3.))));
    `:''}
    col+=vec3(.23,.27,.28)*foam+n*.037+(.029+.047*detail)*(a+b-.93);
    col+=smoothstep(1.59,1.84,a+b)*vec3(.72,.92,1.)*(.54+.48*detail);
    ${grand?`col=mix(col,vec3(.021,.067,.085)+.025*noise(site*.14),smoothstep(${boundary+8}.,${boundary+43}.,max(abs(site.x),abs(z))));`:''}
    diffuseColor.rgb=col;
   `);
 };
 const water=new T.Mesh(waterGeo,waterMat);water.receiveShadow=true;parent.add(water);
 const waterbed=new Mason();waterbed.finish=3;
 for(const [x,z,s] of rubble){
   waterbed.rock(color(rng()<.6?0x948777:0xa6a59a,.72+rng()*.38),x,Math.max(land(x,z),-.18),z,s*1.21,s*.93,s,rng()*6);
 }
 waterbed.mesh(parent,masonry);
 for(const b of bridges){
    const q=new Mason(),u=river(b);q.finish=2;
    const level=(x:number)=>bridgeHeight(u+x,b);
    for(let i=-12;i<=12;i++){
      const x=i*.5,y=level(x),rz=-.213*Math.sin(x*.505);
      q.box(color(0x876449,.7+rng()*.5),u+x,y-.12,b,.476,.22,3.75+rng()*.14,0,0,rz);
      for(const s of [-1,1]){
        const z=b+1.79*s;
        if(i%4===0){
          q.box(0x5b3b2a,u+x,(y-.32)*.5,z,.24,y+1.86,.25);
          q.box(0xb48656,u+x,y+.82,z,.32,.14,.32);
          q.box(0x434543,u+x,y+.6,z,.266,.14,.266);
          if(i!==12)q.beam(0x87522f,[u+x,y+.47,z],[u+x+2,level(x+2)+.47,z],.079);
          if(i%8===0&&i!==12)q.box(0x8f8066,u+x,-.06,z,.85,1.1,.86);
        }
        q.box(0x66412e,u+x,y-.35,z,.58,.3,.26,0,0,rz);
        q.rock(0x40382c,u+x,y+.003,z-.236*s,.037,.019,.038);
      }
    }
    q.mesh(parent,masonry);
 }
 return (distance:number)=>{
   if(grand){patches.visible=distance<205;overview.visible=!patches.visible}
 }
}
export function greenery(parent:T.Scene, layout=trees, register?: Parameters<typeof forest>[2]){
 const plants=forest(parent,layout,register);
 let n=0;
 const gravel=new Builder();
 for(let j=0;j<10;j++)gravel.rock(color(0x8d8170,.55+rng()*.98),rng()*.51,0,rng()*.52,.048+rng()*.066,.023+rng()*.038,.082,rng()*tau);
 const grit=batch(parent,gravel.geometry(),huge?3200:grand?1600:2200,undefined,false);
 for(const [x,z,u,v] of lanes){
   const len=Math.hypot(x-u,z-v);
   for(let k=0;k<len*(grand?.24:2)&&n<grit.instanceMatrix.count;k++){
     const t=rng(),a=(rng()-.54)*3.65;
     const px=x+(u-x)*t+a*(z-v)/len,pz=z+(v-z)*t+a*(u-x)/len;
     if(bank(px,pz)<.33)continue;
     stamp(grit,n++,px,land(px,pz)+.012,pz,rng()*tau,.37+rng()*.65);
   }
 }
 grit.count=n;
 const grains=new Builder();
 for(let i=0;i<4;i++){
   const x=rng()*.24,z=rng()*.31,h=.52+rng()*.29;
   grains.cyl(i%2?0xb49147:0xa17a31,x,h/2,z,.016,.036,h,3);
   grains.cyl(i%2?0xe5c77e:0xc4a162,x,h,z,.012,.035,.155,4)
 }
 const crops:T.InstancedMesh[]=[],grainGeo=grains.geometry(),cropMat=sway(.125);
 n=0;
 const fence=new Builder();
 for(const [x,z,w,h] of fields){
   const crop=batch(parent,grainGeo,Math.ceil(w/.31)*Math.ceil(h/.37),cropMat,false);n=0;crops.push(crop);
   for(let i=x-w/2+.19;i<x+w/2-.28;i+=.31) for(let j=z-h/2+.15;j<z+h/2-.34;j+=.37){
     stamp(crop,n++,i,land(i,j)-.065,j,0,1,rng()*.4+.77,1);
   }
   crop.count=n;
   for(const sign of [-1,1]){
    const a=z+sign*h/2;
    for(let i=0;i<=5;i++){
      const l=x-w/2+i*w/5, y=land(l,a);
      fence.box(0x734323,l,y+.26,a,.12,.77,.12);
      if(i>0)for(const dy of [.21,.48])fence.beam(0x9e663b,[l,y+dy,a],[l-w/5,land(l-w/5,a)+dy,a],.049,4);
    }
   }
 }
 fence.mesh(parent);
 return (q:number,far:boolean,wide=false,cleared?:Set<number>,distantTable=false,fog?:Parameters<typeof plants>[5])=>{
   const low=q===0||far;
   plants(q,far,wide,cleared,distantTable,fog);grit.visible=!low;
   for(const crop of crops)crop.visible=!low;wind.value=q===0?0:q===1?.65:1;
 }
}
