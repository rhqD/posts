import * as T from 'three';
import {random,tau} from './map';
import {mounted,wheeled} from './roster';
import type {Person,Site} from './settlement';
import {gait,workCycle} from './pose';
import {FieldSound} from './sound';

const limit=168;
type Beat={foot:number;work:number;hit:number};
export class FieldEffects{
 sound=new FieldSound();
 private history=new WeakMap<Person,Beat>();private next=0;
 private rng=random(512);private scale={value:1};private now={value:0};
 private point=new T.Vector3();private view!:T.Camera;private uniformDistance=0;private quality=2;
 private positions=new T.BufferAttribute(new Float32Array(limit*3),3);
 private launch=new T.BufferAttribute(new Float32Array(limit*4),4);
 private params=new T.BufferAttribute(new Float32Array(limit*3),3);
 private points:T.Points;private until=-1;private emitted=0;
 constructor(scene:T.Scene){
   const g=new T.BufferGeometry();
   g.setAttribute('position',this.positions);g.setAttribute('launch',this.launch);g.setAttribute('traits',this.params);
   const mat=new T.ShaderMaterial({uniforms:{clock:this.now,scale:this.scale},depthWrite:false,transparent:true,
    vertexShader:`uniform float clock,scale;
      attribute vec4 launch; attribute vec3 traits;
      varying vec2 fade;
      void main(){
        float t=clock-launch.w, k=t/max(traits.y,.001);
        bool dust=traits.x<.5;
        vec3 p=position+launch.xyz*t;
        if(!dust)p.y-=t*t*4.85;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(scale*traits.z*(dust?(.48+1.4*k):1.)/max(1.,gl_Position.w),1.,96.);
        fade=vec2(traits.x,1.-smoothstep(.08,1.,k));
        if(k<0.||k>=1.||traits.y<=.0)gl_Position=vec4(2.,2.,2.,1.);
      }`,
    fragmentShader:`varying vec2 fade;
      void main(){
        vec2 uv=gl_PointCoord-.5;
        float radius=length(uv)*2.;
        if(radius>=1.)discard;
        float alpha=fade.y*(1.-smoothstep(.0,1.,radius));
        if(fade.x<.5)gl_FragColor=vec4(.55,.36,.18,alpha*.24);
        else if(fade.x<1.5)gl_FragColor=vec4(.45,.23,.072,alpha*.9);
        else gl_FragColor=vec4(2.,.98,.29,alpha);
        #include <colorspace_fragment>
      }`});
   this.points=new T.Points(g,mat);this.points.frustumCulled=false;scene.add(this.points)
 }
 begin(t:number,view:T.Camera,quality:number,height:number,uniformDistance=0){
   this.uniformDistance=uniformDistance;
   this.now.value=t;this.view=view;this.quality=quality;this.scale.value=height*.5*view.projectionMatrix.elements[5];
   this.emitted=0
 }
 private burst(kind:number,x:number,y:number,z:number,size:number,count:number){
   if(!this.quality)return;
   for(let j=0;j<count&&this.emitted<(this.quality===1?5:12);j++){
     const i=this.next++%limit,seed=this.rng,a=tau*seed(),v=kind?.41+seed()*1.18:.04+seed()*.38;
     const span=kind?.15+.23*seed():.34+.36*seed();
     this.positions.setXYZ(i,x,y,z);
     this.launch.setXYZW(i,v*Math.cos(a),kind?.73+seed()*1.54:.18+seed()*.36,v*Math.sin(a),this.now.value);
     this.params.setXYZ(i,kind,span,size*(.64+.55*seed()));
     this.emitted++;this.until=this.now.value+.73
   }
 }
 visit(u:Person,s:Site|undefined,x:number,y:number,z:number,yaw:number,stride:number){
   const t=this.now.value;
   this.point.set(x,y,z);
   const d=this.uniformDistance||this.point.distanceTo(this.view.position);
   if(d>78)return;
   const ride=mounted(u.role),cart=wheeled(u.role);
   const foot=Math.floor(gait(stride,u.id)/Math.PI);
   const work=Math.floor(workCycle(t,u.id,u.role)-.71);
   const hit=u.strike??-1;
   let b=this.history.get(u);
   if(!b){b={foot,work,hit:-1};this.history.set(u,b)}
   const clash=hit!==b.hit&&t-hit>=.195&&t-hit<.48;
   const labor=work!==b.work&&s&&!s.ready&&!u.moving&&['repair','collect','build'].includes(u.job);
   const step=foot!==b.foot&&u.moving;
   b.work=work;b.foot=foot;
   if(!clash&&!labor&&!step)return;
   const pan=this.point.project(this.view).x,a=1/(1+d*.055);
   if(step){
     this.sound.play(ride?'hoof':cart?'cart':'walk',pan,a*(ride?.98:cart?.66:.58));
     if(d<52&&this.rng()<(ride?.85:.32))this.burst(0,x-.24*Math.sin(yaw),y+.084,z-.24*Math.cos(yaw),ride?.55:.32,1)
   }
   if(clash){
     b.hit=hit;
     this.sound.play(u.role==='healer'?'chime':'impact',pan,a*1.17)
   }
   if(labor){
     const soft=['berry','field','sheep','deer'].includes(s.kind);
     this.sound.play(soft?'grain':s.kind==='gold'||s.kind==='rock'?'mason':'wood',pan,a*1.08);
     if(!soft)this.burst(1,x+Math.sin(yaw)*.98-Math.cos(yaw)*.25,y+.67,z+Math.cos(yaw)*.98+Math.sin(yaw)*.25,.044,4)
   }
 }
 end(){
   if(this.emitted)this.positions.needsUpdate=this.launch.needsUpdate=this.params.needsUpdate=true;
   this.points.visible=!!this.quality&&this.now.value<this.until
 }
}
