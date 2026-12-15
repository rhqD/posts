import * as T from 'three';
import {Builder} from './mesh';

// Millimetres in the controller's own frame, +Y through the buttons, -Z forward.
// Sweep a single shell from the heel through the neck into the thumb rest.
function shell(side:number){
 const rings=[
   // height, fore/aft centre, lateral radius, fore/aft radius
   [-113,43,0,0],[-112,43,10,10],[-109,42,13,14],[-102,39,14,15],
   [-82,30,15,17],[-60,19,16,18],[-43,12,17,19],[-34,9,18,21],
   [-25,6,21,24],[-18,3,27,30],[-13,0,32,35],[-8,0,35,37],[-4,0,35,37],[-3,0,34,36]
 ];
 const p:number[]=[],idx:number[]=[],n=28;
 for(const [y,z,w,d] of rings){
   const start=p.length/3;
   for(let i=0;i<n;i++){
     const a=i*Math.PI*2/n;
     p.push(w*Math.sin(a)+side*Math.max(0,-y-20)*.065,y,z+d*Math.cos(a));
     if(start){
       const j=start+i,k=start+(i+1)%n;
       idx.push(j-n,k-n,j,k-n,k,j)
     }
   }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setIndex(idx);g.computeVertexNormals();return g
}

const porcelain=0xf3f5f6,ink=0x171c24,rubber=0x353c45,edge=0x626c76;
const markings={
 A:[[-3,3,0,-3,3,3],[-2,1,2,1]],
 B:[[-2,3,-2,-3,1,-3,2.4,-2,2.4,-1,1,0,-2,0],[1,0,2.6,1,2.6,2,1,3,-2,3]],
 X:[[-2.4,-3,2.4,3],[2.4,-3,-2.4,3]],
 Y:[[-2.6,-3,0,0,2.6,-3],[0,0,0,3]]
};
function key(letter:keyof typeof markings){
 const b=new Builder().cyl(rubber,0,2,0,6.5,6.5,5,20).cyl(ink,0,4.9,0,5.7,6.5,.8,20);
 for(const line of markings[letter])for(let i=2;i<line.length;i+=2)
   b.beam(0xffffff,[line[i-2],5.4,line[i-1]],[line[i],5.4,line[i+1]],.65,6);
 return b
}

const nose=new T.Vector3(0,-13,-37);
class TouchModel{
 readonly root=new T.Group();
 private stick:T.Mesh;
 private trigger:T.Mesh;
 private squeeze:T.Mesh;
 private lower:T.Mesh;
 private upper:T.Mesh;
 private glow:T.Color;
 // The XR grip frame runs along the handle. The aiming frame is used only
 // as a fallback for tracked pointers that don't expose gripSpace.
 private align:T.Quaternion;
 private offset:T.Vector3;
 constructor(private side:number){
   const left=side<0,accent=left?0x61dce5:0xffbf54;
   this.glow=new T.Color(accent);
   this.align=new T.Quaternion().setFromEuler(new T.Euler(Math.PI/4,-side*.122,0,'YXZ')).invert();
   this.offset=new T.Vector3(-side*.004,.016,-.050);
   this.root.scale.setScalar(.001);
   this.root.renderOrder=6;
   const part=(b:Builder,x=0,y=0,z=0)=>{
     const m=new T.Mesh(b.geometry(),new T.MeshPhongMaterial({vertexColors:true,specular:0x191e24,shininess:34}));
     m.position.set(x,y,z);this.root.add(m);return m
   };
   const oval=new T.SphereGeometry(1,16,10);
   const body=new Builder().add(shell(side),porcelain,0,0,0)
     .add(new T.CylinderGeometry(1,1,1,32),ink,0,-2,0,34,3,36)
     .add(new T.CylinderGeometry(.96,1,1,32),rubber,0,-.5,0,34,1.4,36)
     .add(new T.CylinderGeometry(1,1,1,32),ink,0,.28,0,32,.4,34)
     .add(oval,ink,0,-12,-34,8,4,3)
     .add(oval,accent,0,-12,-36,5,1.7,1.3)
     .cyl(edge,side*13,1,-8,12.2,13,1.5,24)
     .cyl(ink,side*13,2,-8,11.3,12,1,24)
     .cyl(ink,-side*10,1.2,13,7.5,8,1.7,20)
     .cyl(ink,-side*17,1.2,-5,7.5,8,1.7,20)
     .cyl(rubber,side*8,1,19,4.8,5,1.7,18)
     .box(accent,0,1,28,8,1.2,1.4);
   if(left)for(const z of [17.5,19,20.5])body.box(porcelain,-8,2,z,4,.5,.65);
   else body.add(new T.TorusGeometry(2,.45,5,16),porcelain,8,2,19,1.35,1,1,Math.PI/2);
   part(body);
   this.lower=part(key(left?'X':'A'),-side*10,1,13);
   this.upper=part(key(left?'Y':'B'),-side*17,1,-5);
   this.stick=part(new Builder().add(oval,rubber,0,0,0,10,6,10)
     .cyl(ink,0,6,0,5,5,9,16).cyl(rubber,0,11,0,9,8,3,24)
     .cyl(ink,0,12.6,0,7,7,.5,20)
     .add(new T.TorusGeometry(8.1,1.05,6,24),edge,0,12.6,0,1,1,1,Math.PI/2),side*13,2,-8);
   this.trigger=part(new Builder().add(oval,0xb7c1cc,0,-10,0,11,15,7,-.46),0,-17,-22);
   this.squeeze=part(new Builder().add(oval,0xb7c1cc,0,0,0,5,15,10,-.45),-side*14,-48,13)
 }
 update(pose:XRPose,grip:boolean,pad:Gamepad){
   const {position:p,orientation:q}=pose.transform,root=this.root;
   root.visible=true;
   root.quaternion.set(q.x,q.y,q.z,q.w);
   root.position.set(0,0,0);
   if(grip){root.quaternion.multiply(this.align);root.position.copy(this.offset)}
   root.position.y+=.009;root.position.z+=.037;
   root.position.applyQuaternion(root.quaternion).add(p);
   root.rotateX(.12);
   const trigger=this.press(this.trigger,pad.buttons[0]),squeeze=this.press(this.squeeze,pad.buttons[1]);
   this.trigger.rotation.x=-trigger*.38;
   this.squeeze.position.x=-this.side*(14-squeeze*3);
   this.stick.rotation.set((pad.axes[3]||0)*.4,0,-(pad.axes[2]||0)*.4);
   this.stick.position.y=2-2*this.press(this.stick,pad.buttons[3]);
   this.lower.position.y=1-2.5*this.press(this.lower,pad.buttons[4]);
   this.upper.position.y=1-2.5*this.press(this.upper,pad.buttons[5])
 }
 private press(mesh:T.Mesh,b?:GamepadButton){
   const amount=b?.value||Number(!!b?.pressed);
   mesh.material.emissive.copy(this.glow).multiplyScalar(amount*.65);
   return amount
 }
}

export class TrackedController{
 private model?:TouchModel;
 private anchor=new T.Vector3();
 readonly tip=new T.Vector3();
 constructor(private scene:T.Scene,private side:-1|1){}
 get grip(){return this.model?.root.visible?this.anchor:undefined}
 hide(){if(this.model)this.model.root.visible=false}
 track(frame:XRFrame,source:XRInputSource,space:XRReferenceSpace,ray:XRPose){
   const pose=source.gripSpace?frame.getPose(source.gripSpace,space):ray;
   if(!pose||source.hand||!source.gamepad||source.targetRayMode!=='tracked-pointer'){this.hide();return}
   if(!this.model){
     this.model=new TouchModel(this.side);
     this.scene.add(this.model.root)
   }
   const p=pose.transform.position;
   this.anchor.set(p.x,p.y,p.z);
   this.model.update(pose,!!source.gripSpace,source.gamepad);
   const root=this.model.root;
   this.tip.copy(nose).multiplyScalar(.001).applyQuaternion(root.quaternion).add(root.position)
 }
}
