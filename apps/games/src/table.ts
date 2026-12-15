import * as T from 'three';
import {boundary,grand} from './scale';
import {clamp} from './map';
import {TableOrders} from './table-orders';
import {TablePointer} from './table-pointer';
import {TableChart} from './table-chart';
import {TablePanel} from './table-panel';
import {halfDepth as D,halfWidth as W,far,haze,sky,fieldVisibility,TreeClearance} from './table-frame';
import type {Valley,TableViewport} from './valley';

export type Place={title:string,x:number,z:number,width:number,angle:number};
// Viewing elevation at the centre of the field, measured from its surface.
const presets=[22,45,65,80];
const pitchKey='river-crown.table.pitch.1';
const drop=.58,reach=1.47,eyeDistance=Math.hypot(drop,reach);
const vrElevation=Math.atan2(drop,reach),previewElevation=Math.atan2(1.42,2.17);
function preferredPitch(){
 try{
   const n=Number(localStorage.getItem(pitchKey));
   if(n>=presets[0]&&n<=presets[3])return n
 }catch{}
 return 45
}
const dead=(n=0)=>Math.sign(n)*Math.max(0,(Math.abs(n)-.17)/.83);
const copyPlace=(p:Place)=>({...p});
type XRCallbacks={
 comms?:import('./comms').RoomComms;
 pause?:()=>void; paused?:()=>boolean;
 before?:()=>void; after?:()=>void; message:(msg:string)=>void;
 destination?:(i:number)=>void; elevation?:(degrees:number)=>void;
};
function failure(error:unknown){
 const name=(error as Error)?.name;
 if(name==='NotAllowedError'||name==='SecurityError')return '未取得 VR 权限。请在头显浏览器允许此网站使用沉浸模式后重试。';
 if(name==='NotSupportedError')return '没有可用的沉浸式 VR 会话。请用 Quest 浏览器直接打开此页。';
 if(name==='InvalidStateError')return '已有 VR 会话。请先退出其他沉浸页面后重试。';
 return 'VR 启动失败，已返回网页。'+(name||'请重新加载页面')
}

// One continuous field shared by the desktop preview and the tracked, stereoscopic view.
// The camera remains in native XR metres. Only the game world is scaled.
export class Table {
 private board=new T.Scene();
 private stage=new T.Scene();
 private anchor=new T.Group();
 private map=new T.Group();
 private clearance=new TreeClearance();
 private visibilityMask:ReturnType<typeof fieldVisibility>;
 private sky=sky();
 private frusta=[new T.Frustum(),new T.Frustum()];
 private stereo=false;
 private model=new T.Matrix4();
 private clip=new T.Matrix4();
 private bounds=new T.Sphere(new T.Vector3(),6.5);
 private heading=0;
 private pitch=preferredPitch();
 private desiredPitch=this.pitch;
 private savedPitch=this.pitch;
 private camera=new T.PerspectiveCamera(44,1,.028,far);
 private preview=new T.PerspectiveCamera(44,1,.028,far);
 private viewport:TableViewport={target:new T.Vector3(),distance:0,camera:new T.OrthographicCamera(-1,1,1,-1,.02,200),
   contains:(x,z)=>{
     const b=this.bounds;b.center.set(x,2.5,z);
     return this.frusta[0].intersectsSphere(b)||this.stereo&&this.frusta[1].intersectsSphere(b)
   }
 };
 private frameInverse=new T.Matrix4();
 private mapInverse=new T.Matrix4();
 private place:Place;
 private goal:Place;
 private location=0;
 private session?:XRSession;
 private placing=true;
 private pressing=new Map<XRInputSource,number>();
 private bStart?:number;
 private orders:TableOrders;
 private panel:TablePanel;
 readonly chart:TableChart;
 private pointer:TablePointer;
 private command=false;
 private rot=new T.Quaternion();
 private look=new T.Vector3();
 private supported=false;
 private busy=false;
 private demo=false;
 private attached=false;
 private savedShadows=false;
 private button?:HTMLButtonElement;
 private idleLabel='';
 constructor(private world:Valley,readonly places:Place[],private events:XRCallbacks,demo=false){
   this.demo=demo;
   this.visibilityMask=fieldVisibility(world.terrainRoots,world.stems.values(),this.clearance,world.mist);
   this.board.fog=new T.Fog(haze,2.85,far-.15);
   this.place=copyPlace(places[0]);this.goal=copyPlace(places[0]);
   this.board.add(this.anchor);this.anchor.add(this.map);
   const center=(p:{x:number,z:number})=>{this.goal.x=p.x;this.goal.z=p.z};
   this.chart=new TableChart(world,center);this.map.add(this.chart.marker);
   this.orders=new TableOrders(world,center,()=>this.go(this.location+1),()=>this.exit(),
     p=>this.chart.ping(p),events.pause,events.paused,events.comms);
   this.panel=new TablePanel(this.orders,this.chart);
   this.pointer=new TablePointer(world,this.orders,this.panel,this.anchor,this.frameInverse,this.map,this.mapInverse,this.viewport.contains,this.clearance);
   this.stage.add(this.sky);
   this.viewport.camera.up.set(0,0,-1);
   this.world.renderer.xr.addEventListener('sessionend',()=>this.finish());
   if(demo)this.attach();
   this.center();
   this.events.elevation?.(this.pitch)
 }
 get active(){return this.world.renderer.xr.isPresenting&&!!this.session}
 get hidden(){return this.session?.visibilityState==='hidden'||this.session?.visibilityState==='visible-blurred'}
 get transitioning(){return this.busy}
 get width(){return this.goal.width}
 private attach(){
   if(this.attached)return;
   const r=this.world.renderer;
   this.savedShadows=r.shadowMap.enabled;r.shadowMap.enabled=false;
   this.visibilityMask(true);
   this.map.add(this.world.scene);this.attached=true
 }
 private detach(){
   if(!this.attached)return;
   this.visibilityMask(false);
   this.map.remove(this.world.scene);this.attached=false;
   this.world.renderer.shadowMap.enabled=this.savedShadows
 }
 async bind(button:HTMLButtonElement){
   this.button=button;
   this.idleLabel=button.textContent||'进入 VR';
   const check=async()=>{
     if(this.busy||this.active)return;
     let ok=false;
     try{ok=!!navigator.xr&&isSecureContext&&await navigator.xr.isSessionSupported('immersive-vr')}catch{}
     this.supported=ok;
     button.hidden=!this.demo&&!ok;button.disabled=false;
     button.dataset.ready=String(ok);
     button.textContent=ok?this.idleLabel:'如何进入 VR';
   };
   button.disabled=true;button.onclick=()=>this.active?this.exit():this.enter();
   navigator.xr?.addEventListener('devicechange',check);
   await check()
 }
 private async enter(){
   if(this.active||this.busy)return;
   if(!this.supported||!navigator.xr){
     this.events.message(!window.isSecureContext?'浏览器未启用安全上下文。请用 Quest 浏览器打开 Mac 提供的 HTTPS 地址。':'当前为平面预览。请用 Quest 浏览器直接打开同一个 HTTPS 地址。若已在头显内，请检查浏览器的沉浸模式权限并刷新。');
     return
   }
   const r=this.world.renderer,button=this.button!;
   this.busy=true;button.disabled=true;button.textContent='正在进入…';
   try{
     // Keep requestSession directly in the user gesture.
     const s=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor']});
     this.session=s;this.placing=true;
     this.events.before?.();
     r.xr.enabled=true;
     // Keep the reference frame level when entering again with the head tilted.
     r.xr.setReferenceSpaceType(s.enabledFeatures?.includes('local-floor')?'local-floor':'local');
     r.xr.setFramebufferScaleFactor(.84);
     this.attach();
     this.orders.enter();
     this.pointer.reset();
     s.addEventListener('visibilitychange',this.visibility);
     await r.xr.setSession(s);
     if(this.session!==s)return;
     if(r.xr.getFoveation()!==undefined)r.xr.setFoveation(.45);
     button.textContent='退出 VR';button.disabled=false;
   }catch(err){
     console.warn('WebXR',err);
     if(this.session)try{await this.session.end()}catch{}
     this.finish();this.events.message(failure(err))
   }finally{
     this.busy=false;
     if(!this.session){button.disabled=false;button.textContent=this.idleLabel}
   }
 }
 private finish(){
   const r=this.world.renderer;
   if(!this.session)return;
   this.session.removeEventListener('visibilitychange',this.visibility);this.session=undefined;
   this.visibility();this.orders.exit();
   r.xr.enabled=false;
   if(!this.demo)this.detach();
   this.rememberPitch();this.center();this.events.after?.();
   if(this.button){this.button.disabled=false;this.button.textContent=this.idleLabel}
 }
 async exit(){
   try{await this.session?.end()}catch{this.events.message('请通过 Quest 菜单退出 VR')}
 }
 resize(){
   if(this.active||this.busy)return;
   const w=innerWidth,h=Math.max(1,innerHeight),c=this.preview;
   c.aspect=w/h;
   c.position.set(0,1.42,2.17).setLength(1.96);
   c.lookAt(0,0,0);
   c.fov=clamp(50/c.aspect,49,82);c.updateProjectionMatrix();
   const r=this.world.renderer;
   r.setPixelRatio(Math.min(1.45,devicePixelRatio,Math.sqrt(2200000/(w*h))));
   r.setSize(w,h,false)
 }
 go(i:number,snap=false){
   this.location=(i+this.places.length)%this.places.length;
   this.goal=copyPlace(this.places[this.location]);
   if(snap)this.place=copyPlace(this.goal);
   this.events.destination?.(this.location)
 }
 pan(x:number,z:number){
   const g=this.goal,c=Math.cos(g.angle),s=Math.sin(g.angle);
   g.x=clamp(g.x+x*c-z*s,-boundary+1,boundary-1);
   g.z=clamp(g.z+x*s+z*c,-boundary+1,boundary-1)
 }
 rotate(a:number){this.goal.angle+=a}
 zoom(f:number){
   const g=this.goal,width=clamp(g.width*f,15,216);
   // Pull the small valley towards the middle as the whole island fits.
   // The larger maps stay centred on the area the player is inspecting.
   if(!grand&&width>92&&width>g.width){
     const k=(216-width)/(216-Math.max(92,g.width));
     g.x*=k;g.z*=k
   }
   g.width=width
 }
 get previewSpan(){return this.width*this.preview.position.length()*Math.tan(T.MathUtils.degToRad(this.preview.fov*.5))}
 get dragDepth(){return 1/Math.sin(T.MathUtils.degToRad(this.pitch))}
 tilt(by:number){this.setPitch(this.desiredPitch+by)}
 private setPitch(degrees:number){
   if(!Number.isFinite(degrees))return;
   const next=clamp(degrees,presets[0],presets[3]);
   if(Math.round(next)!==Math.round(this.desiredPitch))this.events.elevation?.(Math.round(next));
   this.desiredPitch=next
 }
 cyclePitch(){
   this.setPitch(presets.find(p=>p>Math.round(this.desiredPitch))??presets[0])
 }
 private rememberPitch(){
   const value=Math.round(this.desiredPitch);
   if(value===this.savedPitch)return;
   this.savedPitch=value;
   try{localStorage.setItem(pitchKey,String(value))}catch{}
 }
 // Rotate the field around its fixed centre, independently of the head pose.
 // Terrain, horizon, controls and picking rays all use this frame.
 private orient(){
   const a=this.anchor,angle=T.MathUtils.degToRad(this.pitch);
   const vr=!!this.session;
   a.rotation.set(angle-(vr?vrElevation:previewElevation),this.heading,0,'YXZ');
   a.updateMatrix();
   this.frameInverse.copy(a.matrix).invert();
   this.sky.quaternion.copy(a.quaternion);
   if(vr)this.panel.orient(angle,eyeDistance)
 }
 private adjustPitch(dt:number){
   const delta=this.desiredPitch-this.pitch;
   if(Math.abs(delta)<.04){
     if(delta!==0){this.pitch=this.desiredPitch;this.orient()}
     this.rememberPitch();return
   }
   const step=clamp(dt,0,.05);
   this.pitch+=clamp(delta*(1-Math.exp(-step*12)),-105*step,105*step);
   this.orient()
 }
 private center(pose?:XRViewerPose){
   const a=this.anchor;
   a.position.set(0,0,0);this.heading=0;
   if(pose){
     const {position:p,orientation:q}=pose.transform;
     this.look.set(0,0,-1).applyQuaternion(this.rot.set(q.x,q.y,q.z,q.w));
     this.heading=Math.atan2(-this.look.x,-this.look.z);
     a.position.set(p.x-reach*Math.sin(this.heading),p.y-drop,p.z-reach*Math.cos(this.heading))
   }
   this.panel.root.visible=!!pose;this.placing=false;
   this.pitch=this.desiredPitch;this.orient()
 }
 private input(frame:XRFrame,dt:number,t:number){
   const space=this.world.renderer.xr.getReferenceSpace();
   this.command=false;
   if(!space||this.hidden)return;
   const pose=frame.getViewerPose(space);if(!pose)return;
   if(this.placing)this.center(pose);
   const head=pose.transform.position;
   this.sky.position.set(head.x,head.y,head.z);
   let hasRight=false;
   for(const source of frame.session.inputSources){
     const pad=source.gamepad;if(!pad)continue;
     const [x,z]=[dead(pad.axes[2]),dead(pad.axes[3])];
     const key=+!!pad.buttons[4]?.pressed+2*(+!!pad.buttons[5]?.pressed)+4*(+!!pad.buttons[3]?.pressed);
     const last=this.pressing.get(source)||0,down=key&~last;this.pressing.set(source,key);
     if(source.handedness==='left'){
       this.pan(x*dt*this.width*.42,z*dt*this.width*.42);
       if(down&1){this.pointer.cancel();this.center(pose);this.go(0,true)}
       if(down&2)this.cyclePitch();
       if(down&4){this.pointer.cancel();this.go(this.location+1)}
     }else if(source.handedness==='right'){
       hasRight=true;
       if(pad.buttons[1]?.value>.5)this.tilt(-dt*z*48);
       else{this.rotate(-dt*x*1.24);this.zoom(Math.exp(dt*z*1.05))}
       if(down&4){
         this.pointer.cancel();
         this.panel.root.visible=!this.panel.root.visible
       }
       if(down&1)this.command=true;
       if(down&2){this.pointer.cancel();this.bStart=t}
       if(this.bStart!==undefined){
         if(t-this.bStart>=850){this.bStart=undefined;this.exit()}
         else if(!(key&2)){this.bStart=undefined;this.orders.cancel();this.panel.invalidate()}
       }
     }
   }
   if(!hasRight)this.bStart=undefined
 }
 private visibility=()=>{
   this.bStart=undefined;this.pointer.reset();this.pressing.clear()
 };
 draw(t:number,dt:number,alpha:number,frame?:XRFrame){
   const w=this.world,r=w.renderer;
   if(this.busy&&!frame)return;
   if(frame){
     if(!this.active||this.hidden)return;
     this.input(frame,Math.min(dt,.045),t);
     if(this.placing)return
   }else if(!this.demo||this.active)return;
   else this.sky.position.copy(this.preview.position);
   this.adjustPitch(dt);
   const p=this.place,g=this.goal;
   const k=1-Math.exp(-Math.min(dt,.08)*9);
   for(const a of ['x','z','width','angle'] as const){
     const d=g[a]-p[a],step=a==='angle'?Math.atan2(Math.sin(d),Math.cos(d)):d;
     p[a]=Math.abs(step)<1e-5?g[a]:p[a]+k*step
   }
   const scale=2*W/p.width;
   this.map.scale.setScalar(scale);this.map.rotation.y=p.angle;
   this.map.position.set(-p.x*scale,0,-p.z*scale).applyQuaternion(this.map.quaternion);
   this.map.updateMatrix();this.mapInverse.copy(this.map.matrix).invert();
   const eye=frame?this.camera:this.preview,clear=r.autoClear;
   try{
     // Drawing the sky first updates the tracked matrices for both eyes.
     r.autoClear=true;r.render(this.stage,eye);
     this.updateView(frame?r.xr.getCamera().cameras:undefined,scale);
     if(frame)this.pointer.update(frame,t,this.command,this.sky.position);
     w.frame(t,dt,alpha,this.viewport);
     this.chart.draw(t,this.mapInverse,!frame||this.panel.root.visible);
     r.autoClear=false;r.render(this.board,eye);
     // Keep the handheld models in front of terrain while retaining depth
     // between their moving parts and the aiming lines.
     if(frame){r.clearDepth();r.render(this.pointer.overlay,eye)}
   }finally{r.autoClear=clear}
 }
 private updateView(eyes:T.Camera[]|undefined,scale:number){
   // Project directly from map coordinates. An object can be visible to just
   // one eye, particularly at the edges when turning or leaning sideways.
   this.clearance.update(this.sky.position,this.frameInverse,this.mapInverse,scale);
   this.model.multiplyMatrices(this.anchor.matrix,this.map.matrix);
   this.stereo=!!eyes&&eyes.length>1;
   for(let i=0;i<(this.stereo?2:1);i++){
     const eye=eyes?.[i]??this.preview;
     this.clip.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse).multiply(this.model);
     this.frusta[i].setFromProjectionMatrix(this.clip)
   }
   // Keep detail tied to zoom. The secondary top-down camera used by crowd
   // batches must encompass both eye frusta, not just the central chart box.
   const v=this.viewport,c=v.camera,p=this.place;
   v.target.set(p.x,0,p.z);v.distance=Math.hypot(W,D)/scale;
   const extent=(this.sky.position.distanceTo(this.anchor.position)+far*3)/scale;
   c.position.set(p.x,80,p.z);c.lookAt(v.target);
   c.left=c.bottom=-extent;c.right=c.top=extent;c.updateProjectionMatrix();c.updateMatrixWorld()
 }
}
