import * as T from 'three';
import {Builder,color} from './mesh';
import {land,random} from './map';
import {visionWidth} from './scale';

// Dimensions are in metres, including in the desktop preview.
export const halfWidth=1,halfDepth=.605;
const brass=0xb78142,bright=0xefc480,oak=0x513322;
export function makeStand(){
 const root=new T.Group(),b=new Builder(),r=random(7029);
 const w=halfWidth,h=halfDepth;
 b.box(0x171c20,0,-.077,0,2*w+.022,.144,2*h+.022);
 for(let i=0;i<4;i++){
   const a=i%2?h:w,z=i%2?w:h;
   b.place(0,0,0,i*Math.PI/2);
   b.box(oak,0,-.07,z+.024,2*a+.046,.113,.049);
   for(let n=0;n<16;n++)b.box(color(0x62442e,.73+.43*r()),0,-.118+n*.0068,z+.049,2*a+.04,.0069,.002);
   b.box(0x261a19,0,-.082,z+.052,2*a+.055,.029,.007);
   for(const y of [-.102,-.062])b.box(brass,0,y,z+.052,2*a+.055,.004,.009);
   b.box(0x38271f,0,-.138,z+.025,2*a+.073,.026,.067);
   b.box(brass,0,-.15,z+.028,2*a+.074,.008,.067);
   b.box(0x38271f,0,-.018,z+.032,2*a+.086,.034,.064);
   b.box(bright,0,-.025,z+.064,2*a+.092,.008,.005);
   b.box(brass,0,0,z+.007,2*a+.012,.009,.014);
   b.box(0xd3ae65,0,0,z+.054,2*a+.096,.003,.004);
   for(let j=-Math.floor(a*20)+1;j<a*20;j++)
     b.box(j%5?brass:bright,j*.05,.001,z+.025,.002,.002,j%5?.012:.026);
   for(const side of [-1,1]){
     const x=side*(a-.019);
     b.box(0x96703c,x,-.079,z+.054,.086,.098,.016);
     b.box(0x3a2c24,x,-.082,z+.064,.05,.05,.005,0,0,.785);
     b.rock(bright,x,-.082,z+.072,.014,.014,.009);
     b.cyl(brass,side*a,.006,z,.032,.043,.017,8);
     b.cyl(0x29505b,side*a,.017,z,.019,.025,.01,8)
   }
 }
 b.mesh(root,new T.MeshBasicMaterial({vertexColors:true}),false);
 return root
}

// The cut-away sides follow the actual shore and hills as the map scrolls.
export class Edge{
 private positions=new T.BufferAttribute(new Float32Array(4*129*2*3),3);
 private point=new T.Vector3();
 private map=new T.Matrix4();
 readonly mesh:T.Mesh;
 constructor(){
   const colors=[],indices=[];
   for(let j=0;j<4;j++)for(let i=0;i<=128;i++){
     const a=2*(j*129+i);
     if(i<128)indices.push(a,a+1,a+2,a+1,a+3,a+2);
     const tint=color(0x725535,.95+.08*Math.sin(i*.36));
     colors.push(.025,.012,.008,tint.r,tint.g,tint.b)
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',this.positions.setUsage(T.DynamicDrawUsage));
   g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
   g.setIndex(indices);
   this.mesh=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
   this.mesh.frustumCulled=false
 }
 update(transform:T.Matrix4,scale:number){
   if(transform.equals(this.map))return;
   this.map.copy(transform);
   for(let j=0;j<4;j++)for(let i=0;i<=128;i++){
     const s=j<2?1:-1,t=i/64-1,k=2*(j*129+i);
     const x=(j%2?s:t)*halfWidth,z=(j%2?t:s)*halfDepth;
     const p=this.point.set(x,0,z).applyMatrix4(transform);
     const y=Math.max(0,land(p.x,p.z))*scale;
     this.positions.setXYZ(k,x,-.02,z);this.positions.setXYZ(k+1,x,y+.001,z)
   }
   this.positions.needsUpdate=true
 }
}

// Low-contrast horizon, distant hills and stars. The camera stays inside the
// sky, so leaning closer never shifts the background along with the map.
export function night(){
 const sky=new T.Group();
 const g=new T.SphereGeometry(12,48,32);
 const mat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{horizon:{value:0}},
   vertexShader:`varying vec3 dir;
   void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec3 dir;uniform float horizon;
   float wave(float x){return sin(x*7.)*.28+sin(x*15.+.42)*.12+sin(x*27.+1.)*.04+sin(x*58.)*.022;}
   void main(){
     vec3 d=normalize(dir);
     float a=atan(d.x,-d.z);
     float t=d.y+horizon;
     vec3 c=mix(vec3(.075,.15,.18),vec3(.003,.009,.022),smoothstep(-.07,.32,t));
     c+=vec3(.19,.076,.022)*pow(max(0.,dot(d,normalize(vec3(-.6,.01,-1.)))),7.);
     for(int i=0;i<4;i++){
        float fi=float(i);
        float y=wave(a+fi*1.7)*.21-.035-fi*.052;
        c=mix(c,mix(vec3(.028,.064,.077),vec3(.004,.013,.022),fi*.31),1.-smoothstep(y-.002,y+.002,t));
     }
     c=mix(c,vec3(.002,.006,.011),1.-smoothstep(-.88,-.21,t));
     gl_FragColor=vec4(c,1.);
     #include <colorspace_fragment>
   }`});
 const globe=new T.Mesh(g,mat);globe.renderOrder=-10;sky.add(globe);
 globe.onBeforeRender=r=>{mat.uniforms.horizon.value=r.xr.isPresenting?0:.31};
 const pos=[],rng=random(177);
 for(let i=0;i<780;i++){
   const a=rng()*Math.PI*2,h=rng()*1.35+.11;
   pos.push(10*Math.cos(h)*Math.sin(a),10*Math.sin(h),10*Math.cos(h)*Math.cos(a))
 }
 const stars=new T.BufferGeometry();stars.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 sky.add(new T.Points(stars,new T.PointsMaterial({size:.017,opacity:.54,transparent:true,depthWrite:false,color:0xffedd1})));
 return sky
}
// The clipping planes alone leave floating foliage from trees rooted off the
// board. Taper whole instances at the rim and give the front row a lower
// profile. Both eyes use the same board coordinates and unmodified game data.
export function rimTrees(stems:Iterable<{m:T.InstancedMesh,trunk:T.InstancedMesh}>,map:T.Matrix4,mist?:T.Texture){
 const trees=new Set<T.InstancedMesh>();
 for(const {m,trunk} of stems){trees.add(m);trees.add(trunk)}
 const materials=new Map<T.Material,T.Material>();
 const limits=new T.Vector2(halfWidth,halfDepth);
 const batches=Array.from(trees,mesh=>{
   const original=mesh.material as T.Material;
   let tapered=materials.get(original);
   if(!tapered){
     tapered=original.clone();
     tapered.customProgramCacheKey=()=>original.customProgramCacheKey()+'-table';
     tapered.onBeforeCompile=(shader,renderer)=>{
       original.onBeforeCompile(shader,renderer);
       shader.uniforms.tableMap={value:map};
       shader.uniforms.tableBounds={value:limits};
       shader.vertexShader='uniform mat4 tableMap; uniform vec2 tableBounds;\n'+
         shader.vertexShader.replace('#include <project_vertex>',`
           vec2 rootOnBoard=(tableMap*instanceMatrix[3]).xz;
           vec2 gap=tableBounds-abs(rootOnBoard);
           float rim=smoothstep(0.,.105,min(gap.x,gap.y));
           float front=smoothstep(0.,.32,tableBounds.y-rootOnBoard.y);
           transformed*=rim*mix(.48,1.,front);
           #include <project_vertex>
         `)
       if(mist)veil(shader,mist,'instanceMatrix[3].xz')
     };
     materials.set(original,tapered)
   }
   return {mesh,original,tapered}
 });
 return (enabled:boolean)=>{
   for(const {mesh,original,tapered} of batches)mesh.material=enabled?tapered:original
 }
}

// The desktop depth pass cannot be reused with two XR eyes. Apply its
// visibility mask directly on the static terrain and tree instance roots.
function veil(shader:Parameters<T.Material['onBeforeCompile']>[0],mist:T.Texture,coord:string){
 shader.uniforms.sightMask={value:mist};
 shader.vertexShader='varying vec2 chartUV;\n'+shader.vertexShader.replace('#include <project_vertex>',
    'chartUV='+coord+'/'+visionWidth+'.0+.5;\n#include <project_vertex>');
 shader.fragmentShader='varying vec2 chartUV; uniform sampler2D sightMask;\n'+shader.fragmentShader.replace(
   '#include <opaque_fragment>',`
    float cover=texture2D(sightMask,chartUV).a;
    ${coord==='position.xz'?'':'if(cover>.89)discard;'}
    outgoingLight=mix(outgoingLight,vec3(.004,.011,.016),cover);
    #include <opaque_fragment>
   `)
}
export function tableTerrain(roots:T.Object3D[],mist?:T.Texture){
 const entries:{mesh:T.Mesh,original:T.Material,masked:T.Material}[]=[];
 const materials=new Map<T.Material,T.Material>();
 if(mist)for(const root of roots)root.traverse(mesh=>{
   if(!(mesh instanceof T.Mesh)||Array.isArray(mesh.material))return;
   const original=mesh.material as T.Material;
   let masked=materials.get(original);
   if(!masked){
     masked=original.clone();
     masked.customProgramCacheKey=()=>original.customProgramCacheKey()+'-chart';
     masked.onBeforeCompile=(s,r)=>{original.onBeforeCompile(s,r);veil(s,mist,'position.xz')};
     materials.set(original,masked)
   }
   entries.push({mesh,original,masked})
 });
 return (enabled:boolean)=>{
   for(const {mesh,original,masked} of entries)mesh.material=enabled?masked:original
 }
}
