import * as T from 'three';
import {visionWidth} from './scale';
import {smooth} from './map';

// Reference span in metres for zoom, the north-up chart and the command strip.
// It does not clip the terrain or bound controller input.
export const halfWidth=1,halfDepth=.605;
export const haze=0xb8d2d9,far=6;

// The horizon follows the ground when the player changes elevation. Keep the
// sky centred on the viewer so leaning never introduces background parallax.
export function sky(){
 const mat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
   uniforms:{haze:{value:new T.Color(haze)}},
   vertexShader:`varying vec3 dir;
   void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec3 dir;uniform vec3 haze;
   void main(){
     vec3 d=normalize(dir);
     vec3 c=mix(haze,vec3(.092,.295,.53),smoothstep(.0,.86,d.y));
     c+=vec3(.25,.18,.09)*pow(max(0.,dot(d,normalize(vec3(-.58,.33,-1.)))),16.);
     gl_FragColor=vec4(c,1.);
     #include <colorspace_fragment>
   }`});
 return new T.Mesh(new T.SphereGeometry(far-.25,32,20),mat)
}

// The desktop depth pass cannot be reused with two XR eyes. Apply its
// visibility mask directly on the static terrain and tree instance roots.
function veil(shader:{uniforms:Record<string,T.IUniform>,vertexShader:string,fragmentShader:string},mist:T.Texture,coord:string){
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

// Scale only trees close enough to intrude on the viewer at a low angle.
// Both eyes and the picking capsules use the same head centre in map space.
const inner=.38,outer=1.16;
export class TreeClearance{
 readonly view=new T.Vector4();
 private head=new T.Vector3();
 update(position:T.Vector3,frameInverse:T.Matrix4,mapInverse:T.Matrix4,scale:number){
   const p=this.head.copy(position).applyMatrix4(frameInverse).applyMatrix4(mapInverse);
   const strength=.84*(1-smooth(.6,1.28,p.y*scale))*smooth(.014,.043,scale);
   this.view.set(p.x,p.z,scale,strength)
 }
 factor(x:number,z:number){
   const v=this.view;
   return 1-v.w*(1-smooth(inner,outer,Math.hypot(x-v.x,z-v.y)*v.z))
 }
}

export function fieldVisibility(roots:T.Object3D[],stems:Iterable<{m:T.InstancedMesh,trunk:T.InstancedMesh}>,treesNear:TreeClearance,mist?:T.Texture){
 const entries:{mesh:T.Mesh,original:T.Material,masked:T.Material}[]=[];
 function prepare(meshes:Set<T.Mesh>,coord:string){
   const materials=new Map<T.Material,T.Material>();
   for(const mesh of meshes){
     const original=mesh.material;
     if(Array.isArray(original))continue;
     let masked=materials.get(original);
     if(!masked){
       masked=original.clone();
       masked.customProgramCacheKey=()=>original.customProgramCacheKey()+'-chart-'+coord;
       masked.onBeforeCompile=(s,r)=>{
         original.onBeforeCompile(s,r);
         if(coord==='instanceMatrix[3].xz'){
           s.uniforms.treeView={value:treesNear.view};
           s.vertexShader='uniform vec4 treeView;\n'+s.vertexShader.replace('#include <project_vertex>',`
             float rangeM=length(instanceMatrix[3].xz-treeView.xy)*treeView.z;
             transformed*=1.-treeView.w*(1.-smoothstep(${inner},${outer},rangeM));
             #include <project_vertex>
           `)
         }
         if(mist)veil(s,mist,coord)
       };
       materials.set(original,masked)
     }
     entries.push({mesh,original,masked})
   }
 }
 const terrain=new Set<T.Mesh>(),trees=new Set<T.Mesh>();
 for(const root of roots)root.traverse(mesh=>{if(mesh instanceof T.Mesh)terrain.add(mesh)});
 for(const {m,trunk} of stems){trees.add(m);trees.add(trunk)}
 prepare(terrain,'position.xz');prepare(trees,'instanceMatrix[3].xz');
 return (enabled:boolean)=>{
   for(const {mesh,original,masked} of entries)mesh.material=enabled?masked:original
 }
}
