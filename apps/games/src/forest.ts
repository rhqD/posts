import * as T from 'three';
import {grand,huge,west,eastern,boundary,chunkSize,visionWidth} from './scale';
import {random,tau,trees,land,fields,bank,roadDist} from './map';
import {Builder,batch,stamp,sway,color} from './mesh';
const rng=random(1566289);
function frond(kind:number){
 const can=document.createElement('canvas');can.width=can.height=384;
 const c=can.getContext('2d')!;
 function twig(x:number,y:number,u:number,v:number,th:number){
   c.strokeStyle='#63513e';c.lineWidth=th;c.lineCap='round';
   c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
 }
 if(kind===3){
   for(let j=0;j<135;j++){
     const x=rng()*348+16,y=94+rng()*251,b=87* Math.sin(j*14.977),green=113+rng()*136;
     c.fillStyle='rgb('+green+','+green+','+(green*.68)+')';
     c.beginPath();c.moveTo(x-3,386);c.quadraticCurveTo(x,370-y*.7,x+b,386-y);
     c.quadraticCurveTo(x+4,366-y*.7,x+4,386);c.fill()
   }
 }else{
   twig(192,388,192,28,7);
   for(const side of [-1,1]){
     const count=kind===1?11:27;
     for(let j=0;j<count;j++){
       const y=366-j*225/count;
       const h=(kind===1?88:127)*(y/385)**.44*(.55+rng()*.59);
       const u=192+h*side,v=y-27-rng()*40;
       twig(192,y,u,v,3.2);
       if(kind===1){
         for(let i=0;i<14;i++){
           const x=u+rng()*108-54,z=v+rng()*99-47;
           twig(u,v,x,z,1.1);
           for(let k=0;k<7;k++){
             const l=104+Math.min(135,rng()*87+46-y*.172+42);
             c.fillStyle='rgb('+l+','+l+','+(l*.94)+')';
             c.beginPath();c.ellipse(x+rng()*36-18,z+rng()*36-18,4+rng()*7,3+rng()*3,rng()*tau,0,tau);c.fill()
           }
         }
       }else{
         for(let i=0;i<72;i++){
           const t=rng(),x=192+(u-192)*t,z=y+(v-y)*t;
           const h=kind===4?42+(1-t)*42:16+rng()*26;
           const light=75+Math.min(160,rng()*108+t*45+34-y*.084);
           c.strokeStyle='rgb('+light+','+light+','+(light*.96)+')';
           c.lineWidth=kind===4?4.4:2.2;
           c.beginPath();c.moveTo(x,z);c.lineTo(x+side*(rng()*h-.21*h),z-(.54+rng()*.56)*h);c.stroke()
         }
       }
     }
   }
 }
 const tex=new T.CanvasTexture(can);tex.anisotropy=2;return tex
}
const maps=[frond(0),frond(1),frond(3),frond(4)];
function leaves(k:number){
 const m=sway(k===5?.17:.017,k===5?0:1.1);
 m.map=maps[k===5?2:k===4?3:k===0?0:1];m.side=T.DoubleSide;m.alphaTest=.4;
 // Keep the diffuse normals of both sides of the bough pointing toward the crown.
 const wind=m.onBeforeCompile;
 m.onBeforeCompile=(shader,renderer)=>{
    wind(shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal*=faceDirection;
    `);
 };
 m.customProgramCacheKey=()=>k===5?'meadow':'canopy';
 return m
}
class Sprays{
 p:number[]=[];co:number[]=[];uv:number[]=[];ix:number[]=[];ns:number[]=[];
 sheet(base:T.Vector3,end:T.Vector3,spread:T.Vector3,tone:T.Color){
   const n=this.p.length/3;
   for(const top of [0,1])for(const side of [-1,1]){
      const p=(top?end:base).clone().addScaledVector(spread,side);
      this.p.push(p.x,p.y,p.z);this.uv.push(side<0?0:1,top);
      const f=top?1.43:.72;
      this.co.push(tone.r*f,tone.g*f,tone.b*f);
      const d=new T.Vector3(p.x,.77+top*.3,p.z).normalize();this.ns.push(d.x,d.y,d.z)
   }
   this.ix.push(n,n+1,n+2,n+2,n+1,n+3)
 }
 geometry(){
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('color',new T.Float32BufferAttribute(this.co,3));
   g.setAttribute('normal',new T.Float32BufferAttribute(this.ns,3));g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
   g.setIndex(this.ix);return g;
 }
}
function crown(k:number,far:boolean){
 const sheets=new Sprays(),pine=k===0,palm=k===4;
 const count=palm?13:pine?far?27:67:far?16:43;
 const tones=[0x35543b,0x718042,0x9c8e43,0xb05d28,0x899349];
 for(let i=0;i<count;i++){
    const a=i*2.39996,t=i/count,dx=Math.sin(a),dz=Math.cos(a);
    const y=pine?1.04+t*4.92:palm?3.68:1.69+t*2.63;
    const reach=pine?1.59*(1-t)**.67+.13:palm?1.84:1.9*Math.sin(.92+t*2.06)**.61;
    const b=new T.Vector3(.12*dx,y,.12*dz);
    const tip=new T.Vector3(dx*reach,y+(pine?.12+t*.75:palm?.21:1.03)+rng()*.55-.32,dz*reach);
    const w=(pine?.66*(1-t)+.298:palm?.49:far?1.44:1.16)*(.79+rng()*.41);
    const axis=new T.Vector3(dz,(i%3-1)*.75,-dx).normalize().multiplyScalar(w);
    sheets.sheet(b,tip,axis,color(tones[k],(.64+t*.65)*(.73+.62*rng())));
 }
 return sheets.geometry()
}
// XR samples the linear fog texture at each instance root (table-frame.ts).
// Include adjacent texels on both sides, even for roots near a cell edge.
// Explored cells (1) must keep their trees just like visible cells (2).
function rootCell(x:number){
 return Math.max(1,Math.min(visionWidth-2,Math.floor(x+visionWidth/2)))
}
function hasKnownTree(cells:Uint32Array,sight:Uint8Array){
 for(let i=0;i<cells.length;i++){
   const p=cells[i],a=p-visionWidth,b=p+visionWidth;
   if(sight[p]||sight[p-1]||sight[p+1]||
      sight[a]||sight[a-1]||sight[a+1]||
      sight[b]||sight[b-1]||sight[b+1])return true
 }
 return false
}
export function forest(scene:T.Scene, layout=trees, register?:(idx:number,mesh:T.InstancedMesh,stem:T.InstancedMesh,i:number)=>void){
 const groups:{m:T.InstancedMesh,cells:Uint32Array}[]=[];
 const skyline=new T.Group();if(grand)scene.add(skyline);
 for(let k=0;k<5;k++){
   const normal=crown(k,false),low=crown(k,true),leaf=leaves(k);
   const trunk=new Builder(),pine=k===0;
   trunk.cyl(0x4b3723,0,pine?2.81:1.85,0,.042,.177,pine?5.85:4.22,7);
   trunk.cyl(0x433323,0,.24,0,.153,.279,.7,7);
   if(k!==4)for(let j=0;j<6;j++){
     const a=j*2.4,y=1.05+j*.43;
     trunk.beam(0x4a3825,[0,y,0],[.81*Math.sin(a),y+(pine?.2:1.07),.81*Math.cos(a)],.054,4)
   }
   const trunkGeo=trunk.geometry();
   let compact:T.BufferGeometry|undefined;
   if(grand){
     // At atlas scale each tree is just a few pixels wide. Keep the same
     // instance transforms so harvested trees disappear in both views.
     const shade=[0x304937,0x667640,0x988042,0xa35827,0x808136][k];
     const canopy=new Builder();
     if(pine){
       canopy.cyl(shade,0,3.18,0,.075,1.54,5.44,5);
       canopy.cyl(0x253b2b,0,.72,0,1.47,.45,.54,5)
     }else canopy.rock(shade,0,k===4?3.38:3,0,1.91,k===4?1.21:2.01,1.81,.21);
     const geo=canopy.geometry();compact=geo;
     const ids=layout.map((v,i)=>v[3]===k?i:-1).filter(j=>j>=0);
     const group=batch(skyline,geo,ids.length,undefined,false);
     group.receiveShadow=false;group.frustumCulled=false;
     ids.forEach((idx,i)=>{
       const [x,z,s,,a]=layout[idx];
       stamp(group,i,x,land(x,z)-.16,z,a,s);
       group.setColorAt(i,color(0xffffff,.67+rng()*.56));
       group.userData.indices??=new Map();group.userData.indices.set(idx,i)
     })
   }
   const bins=new Map<number,number[]>();
   for(const [idx,t] of layout.entries()){
     if(t[3]!==k)continue;
     const bin=huge?chunkSize*2:grand?45:28,key=Math.floor(t[0]/bin)*128+Math.floor(t[1]/bin);
     if(!bins.has(key))bins.set(key,[]);bins.get(key)!.push(idx)
   }
   for(const group of bins.values()){
     const m=batch(scene,normal,group.length,leaf),stem=batch(scene,trunkGeo,group.length);
     const cells=new Uint32Array(group.length);
     m.userData={low,normal,stem,compact,trunkGeo};groups.push({m,cells});
     group.forEach((idx,i)=>{
       const [x,z,s,,a]=layout[idx];
       cells[i]=rootCell(x)+rootCell(z)*visionWidth;
       for(const obj of [m,stem])stamp(obj,i,x,land(x,z)-.22,z,a,s*.96,s*(k===0?.96:1.06),s*.96);
       m.setColorAt(i,color(0xffffff,.72+.56*rng()));
       register?.(idx,m,stem,i)
     })
   }
 }
 const sheets=new Sprays();
 for(let i=0;i<3;i++){
   const v=new T.Vector3(Math.sin(i*2.09)*.46,0,Math.cos(i*2.09)*.46);
   sheets.sheet(new T.Vector3(),new T.Vector3(.079,.455,-.05),v,color(0x9b9d53,.67+.67*rng()));
 }
 const gs=sheets.geometry(),mat=leaves(5);
 const meadows=new T.Group();scene.add(meadows);
 const beds=new Map<number,number[][]>();
 const count=huge?154000:grand?51000:10600;
 let j=0;
 for(let i=0;i<count*2&&j<count;i++){
    let x=(rng()-.5)*(grand?2*boundary+2:86),z=(rng()-.5)*(grand?2*boundary+2:86);
    if(grand&&i<10400){
      const c=i%2?west:eastern;
      x=c.x+(rng()-.5)*56;z=c.z+(rng()-.5)*56
    }
    const b=bank(x,z);
    if(b<.18||roadDist(x,z)<1.12||fields.some(([u,v,w,h])=>Math.abs(u-x)<w*.5&&Math.abs(v-z)<h*.5))continue;
    const h=(.45+rng()*.78)*(b<1.16?2.53:1);
    const bin=grand?Math.floor(x/38)*128+Math.floor(z/38):0;
    if(!beds.has(bin))beds.set(bin,[]);
    beds.get(bin)!.push([x,z,h,rng()*tau,h*(.53+rng()*.74),.65+rng()*.71]);j++
 }
 for(const bed of beds.values()){
   const grass=batch(meadows,gs,bed.length,mat,false);
   bed.forEach(([x,z,h,angle,height,tint],i)=>{
     stamp(grass,i,x,land(x,z)-.055,z,angle,h,height,h);
     grass.setColorAt(i,color(0xffffff,tint))
   })
 }
 let lastLOD=-1,lastRevision=-1,lastSight:Uint8Array|undefined;
 const gone=new Set<number>();
 const hidden=new T.Matrix4().makeScale(0,0,0);
 return (q:number,far:boolean,wide=false,cleared?:Set<number>,distantTable=false,fog?:{sight:Uint8Array,revision:number})=>{
    if(grand&&cleared&&cleared.size!==gone.size){
      for(const index of cleared)if(!gone.has(index)){
        for(const group of skyline.children as T.InstancedMesh[]){
          const slot=group.userData.indices?.get(index);
          if(slot!==undefined){group.setMatrixAt(slot,hidden);group.instanceMatrix.needsUpdate=true;break}
        }
        gone.add(index)
      }
    }
    const compact=grand&&distantTable&&!wide;
    const lod=wide?2:compact?3:q===0||far?1:0;
    meadows.visible=q>0&&!far;
    const sight=fog?.sight,revision=fog?.revision??-1;
    if(lod===lastLOD&&sight===lastSight&&revision===lastRevision)return;
    const swap=lod!==lastLOD;
    lastLOD=lod;lastSight=sight;lastRevision=revision;
    skyline.visible=wide;
    for(const {m,cells} of groups){
      // Reuse the atlas crowns in the trunk batches. This preserves
      // per-tree harvesting and fog without a leaf pass in each eye.
      const stem=m.userData.stem;
      const show=!wide&&(!sight||hasKnownTree(cells,sight));
      m.visible=show&&!compact;stem.visible=show;
      if(!swap)continue;
      stem.geometry=compact?m.userData.compact:m.userData.trunkGeo;
      m.geometry=q===0||far?m.userData.low:m.userData.normal
    }
 }
}
