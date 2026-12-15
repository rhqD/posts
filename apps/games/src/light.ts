import * as T from 'three';
import {visionWidth} from './scale';

// Read the scene depth only on high quality. Pair opposite taps to avoid
// darkening a smooth, tilted ground plane. Sample radius is in world units.
export function lightPass(renderer:T.WebGLRenderer,visibility?:T.Texture){
 const supported=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float');
 // Keep the unit stencil in the same 32-bit attachment as scene depth.
 const depth=new T.DepthTexture(1,1,T.UnsignedInt248Type);
 depth.format=T.DepthStencilFormat;
 const target=new T.WebGLRenderTarget(1,1,{
   depthTexture:depth,stencilBuffer:true,resolveStencilBuffer:false,samples:4,
   type:supported?T.HalfFloatType:T.UnsignedByteType,minFilter:T.LinearFilter,magFilter:T.LinearFilter
 });
 const pass=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const uniforms={picture:{value:target.texture},depth:{value:target.depthTexture},
   ortho:{value:false},visibility:{value:visibility},unproject:{value:new T.Matrix4()},high:{value:true},
   frustum:{value:new T.Vector4()},pixel:{value:new T.Vector2()}};
 const shader=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms,defines:visibility?{DUEL:1}:{},
 vertexShader:`varying vec2 coord;
 void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`varying vec2 coord;
 uniform sampler2D picture,depth;
 uniform sampler2D visibility;
 uniform mat4 unproject;
 uniform bool high,ortho;
 uniform vec4 frustum;
 uniform vec2 pixel;
 float viewDepth(vec2 p){
    float z=texture2D(depth,p).r;
    if(ortho)return mix(frustum.x,frustum.y,z);
    return frustum.x*frustum.y/(frustum.y-z*(frustum.y-frustum.x));
 }
 float occlusion(float z,float h1,float h2,float width){
    float d1=z-h1,d2=z-h2;
    float m=clamp(d1/width,-1.,1.);
    float n=clamp(d2/width,-1.,1.);
    return max(0.,(m+n)*.5-.04)*(1.-smoothstep(.26,1.48,max(d1,d2)));
 }
 void main(){
   vec3 col=texture2D(picture,coord).rgb;
   if(high){
   float z=viewDepth(coord);
   vec2 span=.5*frustum.zw/(ortho?1.:z);
   float occ=0.;
   float phase=6.283*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
   vec2 dir=vec2(cos(phase),sin(phase));
   for(int i=0;i<8;i++){
     float w=.065+float(i)*.064;
     vec2 s=dir*span*w;
     occ+=occlusion(z,viewDepth(coord+s),viewDepth(coord-s),w);
     dir=mat2(.362,-.932,.932,.362)*dir;
   }
   vec3 avg=(texture2D(picture,coord+pixel).rgb+texture2D(picture,coord-pixel).rgb)*.5;
   col=max(vec3(0.),col+.13*(col-avg));
   col*=1.-min(.5,occ*.171);
   // Roll off strong sun highlights, preserving readable detail in the shade.
   col=pow(col,vec3(1.05))*1.08;
   col=mix(col,vec3(.72)+.28*(1.-exp(-(col-.72)*3.57)),step(.72,col));
   col=mix(vec3(dot(col,vec3(.25,.65,.10))),col,.949);
   }
   #ifdef DUEL
     vec4 world=unproject*vec4(coord*2.-1.,texture2D(depth,coord).r*2.-1.,1.);
     float fog=texture2D(visibility,world.xz/world.w/${visionWidth}.+.5).a;
     col=mix(col,vec3(.004,.011,.016),fog);
   #endif
   gl_FragColor=vec4(col,1.);
   #include <colorspace_fragment>
 }`});
 pass.add(new T.Mesh(new T.PlaneGeometry(2,2),shader));
 renderer.info.autoReset=false;
 const dim=new T.Vector2();
 return (scene:T.Scene,cam:T.PerspectiveCamera|T.OrthographicCamera,quality:number)=>{
   renderer.info.reset();
   uniforms.high.value=quality>=2&&supported;
   if(!uniforms.high.value&&!visibility){
     if(target.width>1)target.setSize(1,1);
     renderer.render(scene,cam);return;
   }
   if(visibility)uniforms.unproject.value.multiplyMatrices(cam.matrixWorld,cam.projectionMatrixInverse);
   renderer.getDrawingBufferSize(dim);target.setSize(dim.x,dim.y);
   uniforms.ortho.value=cam instanceof T.OrthographicCamera;
   uniforms.frustum.value.set(cam.near,cam.far,cam.projectionMatrix.elements[0],cam.projectionMatrix.elements[5]);
   uniforms.pixel.value.set(1/dim.x,1/dim.y);
   renderer.setRenderTarget(target);renderer.render(scene,cam);renderer.setRenderTarget(null);
   renderer.render(pass,lens)
 }
}
