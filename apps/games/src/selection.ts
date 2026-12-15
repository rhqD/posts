import * as T from 'three'

// Measure distance to the rim in screen pixels so the compressed side of the projected ellipse stays legible.
export function selectionRings(scene:T.Scene,capacity:number){
 const scale={value:1}
 const material=new T.ShaderMaterial({
   uniforms:{scale,strength:{value:1}},transparent:true,depthWrite:false,clipping:true,
   polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
   vertexShader:`
     #include <clipping_planes_pars_vertex>
     varying vec2 local;
     void main(){
       local=position.xz;
       vec4 mvPosition=modelViewMatrix*instanceMatrix*vec4(position,1.);
       gl_Position=projectionMatrix*mvPosition;
       #include <clipping_planes_vertex>
     }`,
   fragmentShader:`
     #include <clipping_planes_pars_fragment>
     varying vec2 local;
     uniform float scale, strength;
     void main(){
       #include <clipping_planes_fragment>
       float radius=length(local);
       float px=max(.0001,length(vec2(dFdx(radius),dFdy(radius))));
       float width=clamp(px*scale*1.58,.029,.215);
       float edge=abs(radius-1.);
       float aa=min(px*.57,.105);
       float line=1.-smoothstep(width-aa,width+aa,edge);
       float border=1.-smoothstep(width*1.74-aa,width*1.74+aa,edge);
       vec3 gold=mix(vec3(1.,.56,.006),vec3(1.,1.,.78),1.-smoothstep(.0,width,edge));
       gl_FragColor=vec4(mix(vec3(.026,.013,.003),gold,line),strength*border*mix(.86,1.,line));
       #include <colorspace_fragment>
     }`
 })
 // Share the instance buffer and shader across both passes. Only the part
 // behind foliage or a model gets the subdued outline.
 const hidden=material.clone()
 hidden.depthFunc=T.GreaterDepth
 hidden.uniforms.scale=scale
 hidden.uniforms.strength.value=.76
 const geometry=new T.RingGeometry(.53,1.47,64).rotateX(-Math.PI/2)
 geometry.addGroup(0,geometry.index!.count,0)
 geometry.addGroup(0,geometry.index!.count,1)
 const mesh=new T.InstancedMesh(geometry,[material,hidden],capacity)
 mesh.count=0
 scene.add(mesh)
 mesh.renderOrder=6
 mesh.frustumCulled=false
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
 mesh.onBeforeRender=renderer=>{
   scale.value=renderer.xr.isPresenting?1:Math.max(1,renderer.getPixelRatio())
 }
 return mesh
}
