import * as T from 'three';
import {boundary} from './scale';
import {clamp,surface} from './map';
import {isWall,planned} from './walls';
import {gap,treeScale,Person,Point} from './settlement';
import {mounted,vessel,wheeled} from './roster';
import type {TreeClearance} from './table-frame';
import {TableOrders} from './table-orders';
import type {Target} from './table-orders';
import {TrackedController} from './table-controller';
import {TablePanel} from './table-panel';
import {BuildPalette,type BuildButton} from './table-build';
import type {Valley,Entity} from './valley';

type Hit=Target & {flat:T.Vector3};
type Gesture={start:T.Vector3,point:Point,append:boolean,entity?:Entity,drag:boolean,origin:T.Vector3}|{button:number,title:string,pressed:number}|{chart:true}|{build:BuildButton};
const chest=(u:Person)=>u.role==='siegetower'?3.1:u.role==='wolf'?.63:vessel(u.role)?1.1:mounted(u.role)||wheeled(u.role)?1.55:.94;
const floor=(x:number,z:number)=>Math.max(0,surface(x,z));
const roofs:Record<string,number>={hall:8.1,castle:8.6,watch:6.3,mill:6,field:.24,dock:2.7,wall:2,palisade:2,gate:3};
const gold=0xffd479,aqua=0x6fe9ea;
class Beam {
 line=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),
   new T.LineBasicMaterial({transparent:true,opacity:.69,depthTest:true,depthWrite:false}));
 dot=new T.Mesh(new T.SphereGeometry(.009,10,8),new T.MeshBasicMaterial({depthTest:false,depthWrite:false}));
 constructor(parent:T.Group,readonly controller:TrackedController){
   this.dot.renderOrder=4;this.line.renderOrder=3;this.line.frustumCulled=false;this.dot.material.transparent=true;
   parent.add(this.line,this.dot);this.hide()
 }
 hide(){this.dot.visible=this.line.visible=false;this.controller.hide()}
 show(ray:T.Ray,point:T.Vector3,color:number){
   const start=this.controller.grip?this.controller.tip:ray.origin;
   // Both endpoints are already in the tilted field's local coordinates.
   const ends=this.line.geometry.attributes.position;
   ends.setXYZ(0,start.x,start.y,start.z);ends.setXYZ(1,point.x,point.y,point.z);
   ends.needsUpdate=true;
   this.dot.position.copy(point);this.dot.material.color.setHex(color);
   this.line.material.color.setHex(color);
   this.dot.visible=this.line.visible=true
 }
}

// Face both eyes with a label placed just above the target, at its stereo depth.
class CursorLabel{
 private canvas=document.createElement('canvas');
 private c=this.canvas.getContext('2d')!;
 private image=new T.CanvasTexture(this.canvas);
 private sprite=new T.Sprite(new T.SpriteMaterial({map:this.image,transparent:true,depthTest:false,depthWrite:false}));
 private text='';
 constructor(parent:T.Group){
   this.canvas.width=352;this.canvas.height=88;
   this.image.colorSpace=T.SRGBColorSpace;this.image.minFilter=T.LinearFilter;this.image.generateMipmaps=false;
   this.sprite.renderOrder=8;this.sprite.center.set(.5,-.47);this.sprite.visible=false;
   parent.add(this.sprite)
 }
 show(text:string,point:T.Vector3){
   this.sprite.visible=!!text;if(!text)return;
   this.sprite.position.copy(point);
   if(text===this.text)return;
   this.text=text;
   const c=this.c;
   c.clearRect(0,0,352,88);c.font='bold 48px sans-serif';c.textAlign='center';
   const w=Math.min(346,c.measureText(text).width+46);
   c.fillStyle='#0b2025ef';c.fillRect(176-w/2,5,w,76);
   c.lineWidth=3;c.strokeStyle='#d3ae66';c.strokeRect(176-w/2,5,w,76);
   c.fillStyle='#ffedbf';c.fillText(text,176,60,w-18);this.image.needsUpdate=true;
   this.sprite.scale.set(.248,.062,1)
 }
}
export class TablePointer{
 readonly overlay=new T.Scene();
 private root=new T.Group();
 private palette:BuildPalette;
 private cursor=new CursorLabel(this.root);
 private right=new Beam(this.root,new TrackedController(this.overlay,1));
 private left=new Beam(this.root,new TrackedController(this.overlay,-1));
 private ray=new T.Ray();
 private local=new T.Ray();
 private flat=new T.Vector3();
 private a=new T.Vector3();
 private b=new T.Vector3();
 private near=new T.Vector3();
 private point=new T.Vector3();
 private end=new T.Vector3();
 private box=new T.Box3();
 private rotation=new T.Quaternion();
 private gesture?:Gesture;
 private leftDown=false;
 private rightDown=false;
 private rect=new T.LineLoop(new T.BufferGeometry().setFromPoints(Array.from({length:4},()=>new T.Vector3())),
   new T.LineBasicMaterial({color:gold,depthTest:false,depthWrite:false}));
 private lastLeft?:Entity;
 private leftHeld=false;
 private cancelUntilRelease=false;
 constructor(private w:Valley,private orders:TableOrders,private panel:TablePanel,
  private anchor:T.Group,private frameInverse:T.Matrix4,private map:T.Group,private inverse:T.Matrix4,
  private contains:(x:number,z:number)=>boolean,private clearance:TreeClearance){
   this.palette=new BuildPalette(w,orders);
   const light=new T.DirectionalLight(0xfff6e9,1.8);light.position.set(-2,4,2);
   this.overlay.add(light,new T.HemisphereLight(0xf5faff,0xa8bbd4,2),this.root);this.root.add(this.rect,this.panel.root,this.palette.mesh);
   this.rect.visible=false;this.rect.frustumCulled=false
 }
 cancel(){
   this.rect.visible=false;this.gesture=undefined;this.lastLeft=undefined;
   this.cancelUntilRelease=this.rightDown;this.leftHeld=true;
   this.w.hover=undefined;this.panel.invalidate()
 }
 reset(){
   this.cancel();this.leftDown=this.rightDown=this.cancelUntilRelease=false;
   this.right.hide();this.left.hide();this.palette.hide()
 }
 private pose(frame:XRFrame,source:XRInputSource,beam:Beam){
   const space=this.w.renderer.xr.getReferenceSpace();
   if(!space)return false;
   const pose=frame.getPose(source.targetRaySpace,space);if(!pose)return false;
   const {position:p,orientation:q}=pose.transform;
   beam.controller.track(frame,source,space,pose);
   if(beam.controller.grip)beam.controller.tip.applyMatrix4(this.frameInverse);
   this.ray.origin.set(p.x,p.y,p.z);
   this.ray.direction.set(0,0,-1).applyQuaternion(this.rotation.set(q.x,q.y,q.z,q.w));
   this.ray.applyMatrix4(this.frameInverse);return true
 }
 // Vertical unit capsules are easier to hit than moving hands or tools.
 // Intersect in game coordinates. The test cost is bounded by nearby map
 // cells instead of raycasting every triangle of the forest.
 private pick(d:number,scale:number){
   const r=this.local,w=this.w,sim=w.sim,duel=w.duel;
   const a=this.a,b=this.b,q=this.near,v=this.point;
   let best=d+.6,target:Entity|undefined;
   const mark=(e:Entity,t:number)=>{
     if(t<0||t>=best)return;
     target=e;best=t
   };
   const capsule=(e:Entity,y:number,h:number,width:number)=>{
     a.set(e.x,y+.06,e.z);b.set(e.x,y+h,e.z);
     const distance=r.distanceSqToSegment(a,b,q);
     if(distance<width*width)mark(e,r.origin.distanceTo(q)-Math.sqrt(width*width-distance))
   };
   const units=(list:Person[])=>{
     for(const u of list){
       if(u.shelter||u.enemy&&!duel?.visible(u))continue;
       if(!this.contains(u.x,u.z))continue;
       const radius=vessel(u.role)?1.38:mounted(u.role)||wheeled(u.role)?.81:.5;
       capsule(u,floor(u.x,u.z),chest(u)*1.63,Math.max(radius,Math.min(1.05,.025/scale)))
     }
   };
   units(sim.units);if(duel)units(duel.otherUnits);
   const reach=Math.min(55,14/Math.max(.25,-r.direction.y));
   for(const raw of sim.nearby(v,reach)){
     const s=duel?duel.observed(raw):raw
     if(!s||s.removed||Math.abs(s.x-v.x)>reach||Math.abs(s.z-v.z)>reach)continue;
     if(!this.contains(s.x,s.z))continue;
     const y=floor(s.x,s.z);
     if(s.kind==='tree'){
       const size=treeScale(s)*this.clearance.factor(s.x,s.z);
       if(size>.08)capsule(s,y,4.6*size,Math.max(.39,1.05*size))
     }else if(planned(s)){
       if(!s.enemy&&gap(v,s)<.08)mark(s,d)
     }else if(s.building){
       const wallHeight=s.wallMask&&isWall(s.kind)?w.objects.get(s.id)?.userData.wallHeight:undefined;
       const h=s.progress<1?1.65:(wallHeight??roofs[s.kind]??4.3);
       const box=this.box;
       box.min.set(s.x-s.w*.47,y-.12,s.z-s.d*.47);
       box.max.set(s.x+s.w*.47,y+h*(wallHeight ? .96 : .72),s.z+s.d*.47);
       if(r.intersectBox(box,q))mark(s,r.origin.distanceTo(q));
       if(!wallHeight&&h>2)capsule(s,y,h,Math.min(s.w,s.d)*.2)
     }else capsule(s,y,s.kind==='deer'?1.35:.73,Math.max(.6,s.w*.49))
   }
   r.at(target?best:d,this.end).applyMatrix4(this.map.matrix);
   return target
 }
 private hit(beam:Beam,add:boolean):Hit|undefined{
   const ray=this.ray;
   if(ray.direction.y>=-.015||ray.origin.y<=0)return;
   const base=-ray.origin.y/ray.direction.y;
   if(base>8)return;
   ray.at(base,this.flat);
   const scale=this.map.scale.x,r=this.local.copy(ray).applyMatrix4(this.inverse);
   const v=this.point;
   let d=base/scale;
   for(let i=0;i<3;i++){
     r.at(d,v);d=(floor(v.x,v.z)-r.origin.y)/r.direction.y
   }
   r.at(d,v);
   if(d<0)return;
   const e=this.orders.groundOnly?undefined:this.pick(d,scale);
   if(!e&&(Math.abs(v.x)>boundary||Math.abs(v.z)>boundary||!this.contains(v.x,v.z)))return;
   if(!e)r.at(d,this.end).applyMatrix4(this.map.matrix);
   beam.show(ray,this.end,e?.enemy?0xff664f:add?aqua:e?0x94ffbe:gold);
   const point={x:clamp(v.x,-boundary+.5,boundary-.5),z:clamp(v.z,-boundary+.5,boundary-.5)};
   return {point:isWall(this.orders.building)?this.w.wallPoint(point,r):point,entity:e,flat:this.flat}
 }
 private drag(g:Extract<Gesture,{start:T.Vector3}>,finish:T.Vector3,commit:boolean){
   const loX=Math.min(g.start.x,finish.x),hiX=Math.max(g.start.x,finish.x);
   const loZ=Math.min(g.start.z,finish.z),hiZ=Math.max(g.start.z,finish.z);
   const attr=this.rect.geometry.attributes.position;
   attr.setXYZ(0,loX,0,loZ);attr.setXYZ(1,hiX,0,loZ);attr.setXYZ(2,hiX,0,hiZ);attr.setXYZ(3,loX,0,hiZ);
   attr.needsUpdate=true;this.rect.visible=!commit;
   if(!commit)return;
   const selected:Person[]=[];
   for(const u of this.w.sim.units){
     if(u.shelter)continue;
     const v=this.a.set(u.x,floor(u.x,u.z)+chest(u),u.z).applyMatrix4(this.map.matrix);
     if(v.y>=g.origin.y||!this.contains(u.x,u.z))continue;
     v.sub(g.origin).multiplyScalar(-g.origin.y/v.y).add(g.origin);
     if(v.x>=loX&&v.x<=hiX&&v.z>=loZ&&v.z<=hiZ)selected.push(u)
   }
   this.orders.box(selected,g.append)
 }
 update(frame:XRFrame,t:number,command:boolean,head:T.Vector3){
   this.root.position.copy(this.anchor.position);this.root.quaternion.copy(this.anchor.quaternion);
   this.right.hide();this.left.hide();this.rect.visible=false;
   let left:XRInputSource|undefined,right:XRInputSource|undefined;
   for(const source of frame.session.inputSources){
     if(!source.gamepad)continue;
     if(source.handedness==='left')left=source;
     if(source.handedness==='right')right=source
   }
   const l=!!left?.gamepad?.buttons[0]?.pressed,r=!!right?.gamepad?.buttons[0]?.pressed;
   if(left&&this.pose(frame,left,this.left)){
     const hit=this.hit(this.left,true);
     if(l&&!this.leftDown){this.lastLeft=hit?.entity;this.leftHeld=false}
     if(!l&&this.leftDown&&!this.leftHeld&&hit&&this.lastLeft){
       this.orders.select(this.lastLeft,true);this.panel.invalidate()
     }
   }else this.lastLeft=undefined;
   if(l&&(r||command))this.leftHeld=true;
   this.leftDown=l;
   this.palette.track(this.panel.root.visible&&right?this.left.controller.grip:undefined,head,this.frameInverse,t);
   if(!this.palette.mesh.visible&&this.gesture&&'build'in this.gesture)this.gesture=undefined;
   let hover=-1,hit:Hit|undefined,chartPoint:Point|undefined,build:BuildButton|null|undefined;
   const valid=right&&this.pose(frame,right,this.right);
   if(valid){
     build=this.palette.intersect(this.ray,this.end);
     const slot=build===undefined&&this.panel.root.visible?this.panel.intersect(this.ray,this.end):undefined;
     if(build!==undefined){
       this.right.show(this.ray,this.end,build?gold:aqua)
     }else if(slot!==undefined){
       if(typeof slot==='number')hover=slot;else chartPoint=slot;
       this.right.show(this.ray,this.end,chartPoint?aqua:gold)
     }else hit=this.hit(this.right,false);
     if(r&&!this.rightDown&&!this.cancelUntilRelease){
       if(build)this.gesture={build};
       else if(chartPoint)this.gesture={chart:true};
       else if(hover>=0)this.gesture={button:hover,title:this.panel.button(hover),pressed:t};
       else if(hit)this.gesture={start:hit.flat.clone(),point:hit.point,origin:this.ray.origin.clone(),entity:hit.entity,append:l,drag:false}
     }
     const g=this.gesture;
     if(g&&'chart'in g&&chartPoint)this.panel.chart.locate(chartPoint);
     if(g&&'start'in g&&this.ray.direction.y<-.03){
       const finish=this.ray.at(-this.ray.origin.y/this.ray.direction.y,this.flat);
       if(!this.orders.aiming&&finish.distanceToSquared(g.start)>.055**2)g.drag=true;
       if(g.drag)this.drag(g,finish,!r)
     }
     if(!r&&this.rightDown&&g){
       if('build'in g){
         if(build===g.build)this.palette.activate(build)
       }else if('button'in g){
         if(hover===g.button)this.panel.activate(hover,g.title,t-g.pressed>=600)
       }else if('start'in g&&!g.drag&&hit){
         if(this.orders.aiming)this.orders.direct(hit,g.point,g.append);
         else this.orders.select(g.entity,g.append)
       }
       this.panel.invalidate()
     }
     if(command&&!r){
       if(build!==undefined){if(build)this.palette.activate(build)}
       else if(chartPoint)this.orders.mapOrder(chartPoint,l);
       else if(hit)this.orders.direct(hit,undefined,l);
       else if(hover>=0)this.panel.activate(hover,this.panel.button(hover));
       else this.orders.note('请用右手指向战场上的目标');
       this.panel.invalidate()
     }
   }else this.gesture=undefined;
   if(!r){this.gesture=undefined;this.cancelUntilRelease=false}
   if(this.palette.mesh.visible&&(command||!r&&this.rightDown)&&!this.orders.quickBuild)this.palette.hide();
   this.rightDown=r;
   this.orders.hover(hit,this.gesture&&'start'in this.gesture?this.gesture.point:undefined);
   this.cursor.show(hit&&!this.rect.visible?this.orders.cursor(hit):'',this.right.dot.position);
   this.palette.draw(build);
   if(this.panel.root.visible)this.panel.draw(t,hover,this.rect.visible?'松开右扳机完成框选':chartPoint&&!command?this.panel.chart.hint(chartPoint)||this.orders.mapHint:
     build&&this.palette.mesh.visible?'左手建造 · 右扳机选建筑':this.orders.hint(hit))
 }
}
