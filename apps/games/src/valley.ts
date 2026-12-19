import {WolfModels} from './wolf-model'
import {isWolf} from './wildlife'
import {largeUnit,markUnit,silhouette,veilColors} from './silhouette';
import {selectionRings} from './selection';
import {Flights} from './flights';
import type {Pack} from './civilizations';
import {colors} from './match';
import * as T from 'three';
import {boat} from './ferry';
import {grand,huge,mapWidth,west} from './scale';
import {View,canvas,townZoom} from './view';
import {land,surface,clamp,smooth} from './map';
import {Settlement,Kind,Source,catalogue,roles,Site,Person,Point,treeScale,gap} from './settlement';
import {vessel,mounted,wheeled,rankNames,Role,allRoles,belongs} from './roster';
import {maxAge} from './progression';
import {Duel,health,maximum,span,buildingRange} from './duel';
import {barrier,isWall,panelSize,planned,wallAxes,fullWall,wallSize} from './walls';
import {snap} from './plots';
import type {Panel} from './walls';
import {PlotGuide} from './plot-guide';
import {WallMarks} from './wall-mark';
import {WallBlocks,wallBlock} from './wall-blocks';
import {drawRally} from './rally';
import {estate,siteFrame,streamers} from './estates';
import {depositModel} from './people';
import {FieldEffects} from './effects';
import {Crowd} from './crowd';
import {terrain,greenery} from './terrain';
import {time,batch,stamp,Builder} from './mesh';
import {lightPass} from './light';
export type Entity=Site|Person;
const tint={rock:new T.Color(0xa6a092),gold:new T.Color(0xecbb44),berry:new T.Color(0xa54929)};
export const ground=(p:Point)=>Math.max(0,surface(p.x,p.z));
const unitHeight=(role:Role)=>role==='siegetower'?5.1:role==='wolf'?1.32:vessel(role)?role==='fishing'||role==='demolition'?2.45:5:mounted(role)?2.71:wheeled(role)?2.53:1.84;
const sunOffset=new T.Vector3(-54,72,44);
const shipModels=new Map<string,T.Group>();
function vesselModel(role:Role,enemy=false,rank=0){
 const key=role+'-'+enemy+'-'+rank;
 if(!shipModels.has(key)){
   const group=new T.Group(),mesh=new T.Mesh(boat(enemy,role,rank),new T.MeshLambertMaterial({vertexColors:true}));
   mesh.castShadow=mesh.receiveShadow=true;
   const scale=role==='fishing'?.68:role==='demolition'?.72+rank*.045:role==='fireship'?.86+rank*.05:role==='cannonship'?1.08+rank*.05:role==='galley'?1+rank*.055:role==='trader'?.92:1;
   mesh.scale.set(scale,role==='fishing'?.48:scale,scale);group.add(mesh);
   shipModels.set(key,group)
 }
 return shipModels.get(key)!.clone()
}
const hullShades=veilColors.map(color=>silhouette(color,largeUnit));
function vesselView(u:Person){
 const ship=vesselModel(u.role,u.enemy,u.rank),hull=ship.children[0] as T.Mesh<T.BufferGeometry,T.Material>;
 const shade=new T.Mesh(hull.geometry,hullShades[0]);
 markUnit(hull.material,largeUnit);
 hull.renderOrder=1;shade.renderOrder=4;
 hull.add(shade);
 return {ship,shade,rank:u.rank,sunk:undefined as number|undefined}
}
const cache=new Map<string,T.Group>();
export function model(k:string,v=0,pack?:Pack){
 if(k in catalogue&&!v)v=1;
 const style=k==='hall'||k==='castle'?pack?.buildings?.[k]:undefined;
 const id=k+v+(style||'');
 if(!cache.has(id)){
   let g:T.Group;
   if(k in catalogue)g=estate(k as Kind,v,style);
   else if(k.startsWith('site-'))g=siteFrame(k.slice(5) as Kind);
   else if(k==='tree'){
     g=new T.Group();const b=new Builder();b.cyl(0x5d4028,0,1.2,0,.07,.168,2.55);
     for(let i=0;i<4;i++)b.cyl([0x26412a,0x396038,0x537633,0x708b46][i],0,1.36+i*.638,0,.033,1.33-.21*i,1.82,11);
     b.mesh(g)
   }
   else g=depositModel(k as Source);
   cache.set(id,g)
 }
 return cache.get(id)!.clone()
}
function portraits(renderer:T.WebGLRenderer,pack?:Pack,buildingsOnlyAt?:number){
 const result:Record<string,string>={},scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.01,120);
 const people=new Crowd(scene);
 const sun=new T.DirectionalLight(0xffedce,2.94);sun.position.set(-4,7,5);scene.add(sun,new T.HemisphereLight(0xfff7ef,0xceccca,1.94));
 renderer.setSize(192,192,false);renderer.setClearColor(0x000000,0);
 // The VR practice scene only needs one set of building thumbnails.
 const kinds=Object.keys(catalogue);
 if(!buildingsOnlyAt)kinds.push(...allRoles.filter(r=>belongs(r,pack?.id)),'tree','berry','rock','gold','deer','sheep','fish');
 for(const k of kinds){
  const last=buildingsOnlyAt??(k in catalogue?maxAge:k in roles?1+rankNames(k as Role).length:1);
  for(let level=buildingsOnlyAt??1;level<=last;level++){
   const ship=k in roles&&vessel(k as Role),unit=k in roles&&!ship;
   let scale=1,focus=new T.Vector3(),g:T.Group|undefined;
   if(unit){
     const r=k as Role;people.portrait(r,level-1);
     if(wheeled(r)){scale=r==='siegetower'?3.15:r==='trebuchet'?3.3:r==='merchant'?1.45:r==='tower'?2.51:2.18;focus.y=r==='siegetower'?2.65:r==='trebuchet'?2.4:r==='tower'?2:1.29}
     else if(mounted(r)){focus.y=1.92;scale=1.05}
     else{focus.y=1.576;scale=k==='worker'?.421:.524}
   }else{
     people.begin(0);people.end();
     g=ship?vesselModel(k as Role,false,level-1):model(k,k in catalogue?level:0,pack);scene.add(g);
     const bounds=new T.Box3().setFromObject(g),mid=bounds.getSize(new T.Vector3());
     bounds.getCenter(focus);scale=Math.max(mid.x,mid.z,mid.y)*.63
   }
   if(k==='field')scale=3.08;
   cam.left=cam.bottom=-scale;cam.right=cam.top=scale;
   cam.position.set(unit?wheeled(k as Role)?-.98:-.46:.57,unit?wheeled(k as Role)?.44:.062:.57,1).normalize().multiplyScalar(25).add(focus);cam.lookAt(focus);cam.updateProjectionMatrix();
   renderer.render(scene,cam);
   result[buildingsOnlyAt||level===1?k:k+level]=renderer.domElement.toDataURL('image/png');if(g)scene.remove(g)
  }
 }
 people.dispose();return result
}
type Stem={m:T.InstancedMesh,trunk:T.InstancedMesh,i:number,done:boolean};
function factionModel(key:string,variant:number,enemy?:boolean,owner?:number,pack?:Pack){
 if(owner===undefined&&!enemy)return model(key,variant,pack);
 const dye=new T.Color(owner===undefined?'#c13126':colors[owner])
 const id='faction-'+owner+key+variant+(pack?.id||'');
 if(!cache.has(id)){
   const group=model(key,variant,pack);
   group.traverse(mesh=>{
     if(!(mesh instanceof T.Mesh)||!mesh.geometry.attributes.color)return;
     const c=(mesh.geometry=mesh.geometry.clone()).attributes.color;
     for(let i=0;i<c.count;i++){
       if(c.getZ(i)>c.getX(i)*1.8&&c.getZ(i)>c.getY(i)*1.38)c.setXYZ(i,dye.r,dye.g,dye.b);
     }
   });
   cache.set(id,group)
 }
 return cache.get(id)!.clone()
}
// The XR field culls in map coordinates before applying the metre-scale
// transform. This keeps both eyes on the same simulation and animation frame.
export interface TableViewport {
 target:T.Vector3; distance:number; camera:T.OrthographicCamera;
 contains:(x:number,z:number)=>boolean;
}
import {Recon} from './recon'
export class Valley{
 readonly recon=new Recon()
 scene=new T.Scene();renderer=new T.WebGLRenderer({canvas:canvas('world'),alpha:true,antialias:true,stencil:true,powerPreference:'high-performance'});
 effects=new FieldEffects(this.scene);
 private flights?:Flights;
 crowd: Crowd;
 landscape:(distance:number)=>void;
 terrainRoots:T.Object3D[]=[];
 private wolfModels?:WolfModels
 private ships=new Map<Person,ReturnType<typeof vesselView>>();
 private dots?:T.InstancedMesh;
 private dotsRevision=-1;
 private fogPixels?:ImageData;
 view:View;sim:Settlement;sun=new T.DirectionalLight(0xffe2b3,3.55);light;trees;art:Record<string,string>;
 stems=new Map<number,Stem>();objects=new Map<number,T.Group>();quality=2;
 cleared=new Set<number>();mappedTrees=0;
 private selection:T.InstancedMesh;
 rings:T.InstancedMesh;shadow:T.InstancedMesh;projection=new T.Vector3();ghost=new T.Group();ghostKey='';
 private readonly flag=new T.Group();
 private readonly reachLine=new T.LineLoop(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xffdd83,depthTest:false,transparent:true,opacity:.82,depthWrite:false}))
 private reachKey=''
 private previewRange?:{x:number,z:number,w:number,d:number,r:number}
 private drawRange(){
   const s=this.focus
   const p=this.ghost.visible?this.ghostKey==='stroke'?undefined:this.previewRange:
     s?.building&&!s.enemy&&!s.removed&&buildingRange(s.kind,s.level)?{x:s.x,z:s.z,w:s.w,d:s.d,r:buildingRange(s.kind,s.level)}:undefined
   this.reachLine.visible=!!p?.r
   if(!p?.r)return
   const {x,z,w,d,r}=p,key=[x,z,w,d,r].join('/')
   if(this.reachKey===key)return
   this.reachKey=key
   // Gap to a rectangular footprint, matching the simulation's rounded corners.
   const attr=this.reachLine.geometry.getAttribute('position')
   for(let i=0;i<128;i++){
     const a=(i+.5)*Math.PI/64,c=Math.cos(a),s=Math.sin(a)
     const px=x+Math.sign(c)*w*.5+c*r,pz=z+Math.sign(s)*d*.5+s*r
     attr.setXYZ(i,px,Math.max(0,surface(px,pz))+.12,pz)
   }
   attr.needsUpdate=true
 }
 get rally(){const s=this.focus;return s?.building&&!s.removed&&!s.enemy&&s.progress===1?s.rally:undefined}
 private readonly plans=new WallMarks();
 private readonly blocks=new WallBlocks(this.scene);
 private readonly guide=new PlotGuide();
 private checkHint=0
 private hint?:Point
 private nearbyPlot(k:Kind,p:ReturnType<Settlement['placement']>,from?:Site){
   const sim=this.sim
   if(!p.reason||barrier(k)||sim.canSee&&!sim.canSee(p)||
       (from?sim.campBlocker(from):sim.buildingBlocker(k)||sim.short(catalogue[k].cost))){
     this.hint=undefined
     return
   }
   // Limit the search cost while the mouse or controller sweeps the map.
   // Always revalidate the cached result, even while the camera is still.
   const now=performance.now()
   if(now>=this.checkHint){
     this.checkHint=now+150
     this.hint=sim.suggestions(k,p,p.rotation,from,5,1)[0]
   }
   const q=this.hint
   if(!q||Math.hypot(q.x-p.x,q.z-p.z)>5)return
   const trial=sim.placement(k,q.x,q.z,p.rotation,from)
   if(!trial.reason&&!trial.deferred)return trial.plot
 }
 private readonly stroke=new WallMarks(this.plans.mesh.material);
 ghostColor=new T.MeshBasicMaterial({transparent:true,opacity:.5,depthWrite:false});
 tempM=new T.Matrix4();selected=new Set<number>();boxPreview?:Set<number>;private focused?:Site;hover?:Entity;
 set focus(s:Site|undefined){this.focused=s}
 get focus(){
   const s=this.focused
   return s&&this.duel&&!s.building?this.sim.orderTarget(s.id):s
 }
 mist?:T.CanvasTexture;fogRevision=-1;
 constructor(sim:Settlement,public duel?:Duel,classic=true,tableOnly=false){
  this.sim=sim;if(tableOnly)this.quality=0;
  if(duel){
    this.flights=new Flights(this.scene,duel)
    duel.onSight=()=>this.recon.sample(duel)
    duel.onSight()
    sim.events.onDefeat=t=>this.recon.forget(t.id)
  }
  this.art=portraits(this.renderer,sim.pack,tableOnly?sim.age:undefined);this.crowd=new Crowd(this.scene);const {scene,sun,renderer}=this;
  renderer.shadowMap.type=T.PCFShadowMap;scene.background=new T.Color(0xc5d2d9);scene.fog=new T.Fog(0xbfcace,44,124);
  scene.add(new T.HemisphereLight(0xc8deff,0xa48a73,1.53),sun,sun.target);
  sun.shadow.bias=-.00024;sun.shadow.normalBias=.031;sun.shadow.radius=2;
  const first=scene.children.length;
  this.landscape=terrain(scene);
  if(duel&&!duel.practice)this.terrainRoots=scene.children.slice(first);
  if(grand){
    this.dots=batch(scene,new T.IcosahedronGeometry(1,0),sim.objects.filter(s=>!s.building&&s.kind!=='tree').length,new T.MeshLambertMaterial(),false);
    this.dots.frustumCulled=false
  }
  this.trees=greenery(scene,sim.treeLayout,(idx,m,trunk,i)=>this.stems.set(idx,{m,trunk,i,done:false}));
  if(duel&&!duel.practice){
    const map=document.createElement('canvas');map.width=map.height=span;
    this.mist=new T.CanvasTexture(map);this.mist.flipY=false;this.mist.generateMipmaps=false;this.mist.minFilter=T.LinearFilter
  }
  this.view=new View(sim.treeLayout);this.view.classic=classic;this.home(true);this.light=lightPass(renderer,this.mist);
  this.selection=selectionRings(scene,440);
  this.rings=batch(scene,new T.RingGeometry(.962,1,64).rotateX(-Math.PI*.5),440,new T.MeshBasicMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,opacity:.88}),false);
  this.rings.renderOrder=5;this.rings.frustumCulled=false;
  const shade=document.createElement('canvas');shade.width=shade.height=64;
  const ctx=shade.getContext('2d')!,gradient=ctx.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'#fff');gradient.addColorStop(.54,'#ffffffad');gradient.addColorStop(1,'#ffffff00');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
  this.shadow=batch(scene,new T.CircleGeometry(.67,15).rotateX(-Math.PI*.5),huge||sim.players?4100:670,new T.MeshBasicMaterial({map:new T.CanvasTexture(shade),transparent:true,color:0x100d06,opacity:.52,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),false);
  this.shadow.frustumCulled=false;
  this.reachLine.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(128*3),3))
  this.reachLine.visible=false;this.reachLine.frustumCulled=false;this.reachLine.renderOrder=6
  scene.add(this.reachLine,this.ghost,this.flag,this.plans.mesh,this.guide.mesh);this.ghost.visible=this.flag.visible=false;
  streamers(this.flag,0,0,0);
  this.flag.name='rally';this.flag.traverse(o=>{o.castShadow=false});
  this.resize();
  if(grand&&!duel&&sim.time===0)this.view.overview(true)
 }
 home(snap=false){
  const v=this.view;v.tracking=-1;
  v.yaw=.344;v.angle=.72;v.townScale=townZoom;
  v.zoom=v.classic?townZoom:this.sim.age>1?44:38.65;
  const start=this.sim.capital??west
  v.center(start.x+(v.classic?1.6:.52),start.z+3.51);
  if(snap){v.target.copy(v.focus);v.distance=v.zoom;v.az=v.yaw;v.pitch=v.angle}
 }
 private renderScale=1;
 private frameWindow=0;private frameCount=0;private stableTime=0;
 // Adjust only the 3D drawing buffer on sustained frame misses. Leave the
 // projection, simulation clock, pointer coordinates and HUD at full scale.
 private pace(dt:number){
   if(document.hidden||dt<=0||dt>=.13){
     this.frameWindow=this.frameCount=this.stableTime=0;return
   }
   this.frameWindow+=dt;this.frameCount++;
   if(this.frameWindow<1.5)return;
   const fps=this.frameCount/this.frameWindow;
   this.stableTime=fps>59?this.stableTime+this.frameWindow:0;
   this.frameCount=this.frameWindow=0;
   const next=fps<56?Math.max(.7,this.renderScale-.1):
     this.stableTime>14?Math.min(1,this.renderScale+.1):this.renderScale;
   if(Math.abs(next-this.renderScale)>.01){
     this.renderScale=next;this.stableTime=0;this.resize()
   }
 }
 resize(){
  if(this.renderer.xr.isPresenting)return;
  const c=this.view.perspective,q=this.quality,r=this.renderer;
  c.aspect=innerWidth/innerHeight;c.fov=c.aspect>=1.42?34:Math.min(68,34*Math.pow(1.42/c.aspect,.68));c.updateProjectionMatrix();
  if(this.view.wide)this.view.zoom=this.view.overviewDistance;
  r.setPixelRatio(this.renderScale*Math.min(devicePixelRatio,[.77,1,1.75][q],Math.sqrt([1.18,2.08,3.9][q]*1e6/(innerWidth*innerHeight))));
  r.setSize(innerWidth,innerHeight,false);this.sun.castShadow=r.shadowMap.enabled=q!==0;
  const n=[1024,1536,3072][q];
  if(this.sun.shadow.mapSize.x!==n){this.sun.shadow.map?.dispose();this.sun.shadow.map=null;this.sun.shadow.mapSize.set(n,n)}
 }
 point(p:Point,h=0){
   const camera=this.view.camera;
   const a=this.projection.set(p.x,ground(p)+h,p.z).applyMatrix4(camera.matrixWorldInverse);
   const pixels=innerHeight*.5*camera.projectionMatrix.elements[5]/(camera instanceof T.PerspectiveCamera?Math.max(camera.near,-a.z):1);
   a.applyMatrix4(camera.projectionMatrix);
   return {x:(a.x+1)*innerWidth*.5,z:(1-a.y)*innerHeight*.5,visible:a.z<1&&a.z>-1,pixels}
 }
 // Use the last rendered pose, including interpolation between simulation ticks.
 // The box covers the body, not the wider click tolerance or selection ring.
 inBox(u:Person,left:number,top:number,right:number,bottom:number){
   const p=this.history.get(u)?.drawn??u,feet=this.point(p);
   if(this.view.wide)return feet.visible&&feet.x+3>=left&&feet.x-3<=right&&feet.z+3>=top&&feet.z-3<=bottom;
   const head=this.point(p,unitHeight(u.role));
   if(!feet.visible&&!head.visible)return false;
   const radius=vessel(u.role)?1.48:mounted(u.role)||wheeled(u.role)?.76:.34;
   const width=Math.max(2,radius*feet.pixels),depth=Math.max(2,width*Math.sin(this.view.pitch));
   return Math.max(feet.x,head.x)+width>=left&&Math.min(feet.x,head.x)-width<=right&&
     Math.max(feet.z,head.z)+depth>=top&&Math.min(feet.z,head.z)-depth<=bottom
 }
 private picker=new T.Raycaster();
 private intersections:T.Intersection[]=[];
 hit(x:number,z:number):Entity|undefined{
   const v=this.view;
   if(v.wide)return;
   const g=v.ground(x,z);
   let facade:Site|undefined;
   const ray=this.picker;
   ray.setFromCamera(new T.Vector2(x*2/innerWidth-1,1-z*2/innerHeight),v.camera);
   ray.far=ray.ray.origin.distanceTo(this.projection.set(g.x,ground(g),g.z))+.22;
   // Use projected vertical silhouettes for units and resources.
   let best=1,hit:Entity|undefined;
   const check=(p:Entity,h:number,r:number,handicap:number)=>{
     const at='role' in p?this.history.get(p)?.drawn??p:p;
     const b=this.point(at,.05),a=this.point(at,h);
     if(!a.visible||!b.visible)return;
     const t=clamp(((x-b.x)*(a.x-b.x)+(z-b.z)*(a.z-b.z))/Math.max(1,(a.x-b.x)**2+(a.z-b.z)**2),0,1);
     const cost=Math.hypot(x-b.x-(a.x-b.x)*t,z-b.z-(a.z-b.z)*t)/Math.max(9,r*b.pixels)+handicap;
     if(cost<best){best=cost;hit=p}
   };
   for(const raw of v.pitch>.5?this.sim.nearby(g,25):this.sim.sites){
     const s=this.duel?this.duel.observed(raw):raw
     if(!s||s.removed||s.enemy&&!this.duel?.visible(s))continue;
     if(Math.abs(g.x-s.x)>(s.building?24:15)&&v.pitch>.5)continue;
     if(planned(s)){
       if(!s.enemy&&best>.75&&gap(g,s)<.08){hit=s;best=.75}
       continue
     }
     if(s.building){
       // At low angles the ray may pass over many sites before reaching
       // terrain. Skip meshes to either side, leaving room for roof overhang.
       const {origin,direction}=ray.ray;
       const offset=(s.x-origin.x)*direction.z-(s.z-origin.z)*direction.x;
       if(Math.abs(offset)<Math.max(s.w,s.d)+2){
         this.objects.get(s.id)?.traverseVisible(o=>{
           if(!(o instanceof T.Mesh))return;
           const hits=this.intersections;hits.length=0;
           o.raycast(ray,hits);
           for(const h of hits)if(h.distance<ray.far){ray.far=h.distance;facade=s}
         })
       }
       // A footprint covers open courtyards and unfinished sites. Outside it,
       // only the actual roof/walls can intercept a ground order.
       if(gap(g,s)===0&&best>.47){hit=s;best=.47}
     }else if(s.kind==='tree')check(s,3.65*treeScale(s),1.1,.15);
     else check(s,s.kind==='deer'?1.55:.96,Math.max(.77,s.w*.64),.08)
   }
   const checkUnit=(u:Person,other:boolean)=>{
     const big=mounted(u.role)||wheeled(u.role);
     const radius=vessel(u.role)?1.68:big?(other?1:.88):(other?.74:.53);
     check(u,unitHeight(u.role),radius,other&&this.selected.size?-.38:-.21)
   };
   for(const u of this.sim.active)checkUnit(u,false);
   if(this.duel)for(const u of this.duel.otherUnits)if(!u.shelter&&this.duel.visible(u))checkUnit(u,true);
   if(facade){
     if(!hit||'kind' in hit&&hit.building)return facade;
     // Preserve clicks on workers, livestock and trunks in front of the wall.
     const at='role' in hit?this.history.get(hit)?.drawn??hit:hit;
     const center=this.projection.set(at.x,ground(at)+1,at.z);
     if(center.distanceTo(ray.ray.origin)>ray.far+.7)return facade
   }
   return hit
 }
 // Use the actual rail under the pointer, even if the ray hits the ground
 // several cells beyond it. Never pull a junction to the panel's centre.
 wallPoint(p:Point,ray:T.Ray){
   const pick=this.picker;
   pick.ray.copy(ray);
   pick.far=ray.origin.distanceTo(this.projection.set(p.x,ground(p),p.z))+.2;
   const reach=Math.min(60,6+6/Math.max(.1,-ray.direction.y));
   let anchor=p;
   for(const s of this.sim.nearby(p,reach)){
     if(s.removed||!barrier(s.kind)||!this.sim.owns(s)||planned(s)||this.duel&&!this.duel.visible(s))continue;
     const {origin,direction}=ray;
     if(Math.abs((s.x-origin.x)*direction.z-(s.z-origin.z)*direction.x)>3)continue;
     this.objects.get(s.id)?.traverseVisible(o=>{
       if(!(o instanceof T.Mesh))return;
       const hits=this.intersections;hits.length=0;
       o.raycast(pick,hits);
       for(const h of hits)if(h.distance<pick.far){
         pick.far=h.distance;
         if(s.wallMask!==undefined){anchor=s;continue}
         const a=wallAxes(s.rotation),half=(s.span??panelSize.w)/2;
         const t=clamp((h.point.x-s.x)*a.x+(h.point.z-s.z)*a.z,-half,half);
         anchor={x:s.x+t*a.x,z:s.z+t*a.z}
       }
     })
   }
   return snap(anchor)
 }
 screenWall(x:number,z:number){
   const p=this.view.ground(x,z);
   this.picker.setFromCamera(new T.Vector2(x*2/innerWidth-1,1-z*2/innerHeight),this.view.camera);
   return this.wallPoint(p,this.picker.ray)
 }
 private previewPanels(points:Panel[],rot:number,valid:boolean[]){
   if(this.ghostKey!=='stroke'){
     this.ghost.clear();this.ghost.add(this.stroke.mesh);this.ghostKey='stroke';
     this.ghost.position.set(0,0,0);this.ghost.rotation.y=0;this.ghost.scale.x=1
   }
   this.ghost.visible=true;
   this.stroke.begin();
   for(const [i,p] of points.entries())this.stroke.draw(p,rot,valid[i]?0x79ff9c:p.wallMask===0?0xffd477:0xff5144);
   this.stroke.end()
 }
 previewWall(plan:ReturnType<Settlement['wallPlan']>){
   if(!plan.points.length){this.ghost.visible=false;this.guide.mesh.visible=false;return}
   this.guide.show(this.sim,this.duel,plan.points[plan.points.length-1],plan.plots,plan.valid);
   this.previewPanels(plan.points,plan.rot,plan.valid)
 }
 // A wall's upper rail can project several cells behind its foundation.
 // Use the picked panel for both the preview and the actual order.
 placement(k:Kind,ground:Point,rot:number,hit?:Entity,from?:Site){
   const p=k==='gate'&&hit&&'kind' in hit&&barrier(hit.kind)?hit:ground;
   const plan=this.sim.placement(k,p.x,p.z,rot,from);
   if(this.duel&&!this.duel.known(plan))plan.reason='需在己方视野内建造';
   return plan
 }
 preview(k:Kind,p:ReturnType<Settlement['placement']>,from?:Site){
   this.ghost.visible=true;
   const {rotation:rot,plot}=p,valid=!p.reason;
   this.previewRange={x:p.x,z:p.z,w:p.w,d:p.d,r:buildingRange(k,this.sim.level(k))}
   const suggestion=this.nearbyPlot(k,p,from)
   this.guide.show(this.sim,this.duel,p,[plot],[valid],suggestion);
   if(isWall(k))return this.previewPanels([p],rot,[valid]);
   const level=this.sim.age;
   if(this.ghostKey!==k+level){
     this.ghost.clear();this.ghostKey=k+level;
     const m=model(k,level,this.sim.pack);m.traverse(o=>{if(o instanceof T.Mesh){o.material=this.ghostColor;o.castShadow=false}});
     this.ghost.add(m);
   }
   this.ghost.scale.x=(p.wallMask?wallSize:p.span??panelSize.w)/panelSize.w;
   this.ghostColor.color.set(valid?0x7ae8a0:0xfa5447);
   this.ghost.position.set(p.x,ground(p)+.14,p.z);this.ghost.rotation.y=rot*Math.PI*.5;
   return !!suggestion
 }
 ring({x,z}:Point,r:number,color:number|'selected',d=r,afloat=false){
   const mesh=color==='selected'?this.selection:this.rings;
   if(mesh.count>=mesh.instanceMatrix.count)return;
   const y=afloat?0:surface(x,z);
   if(y<=0)this.tempM.makeScale(r,1,d).setPosition(x,.11,z);
   else{
     const dx=(surface(x+r,z)-surface(x-r,z))*.5,dz=(surface(x,z+d)-surface(x,z-d))*.5;
     this.tempM.set(r,0,0,x,dx,1,dz,y+.076,0,0,d,z,0,0,0,1);
   }
   mesh.setMatrixAt(mesh.count,this.tempM);
   if(color!=='selected')mesh.setColorAt(mesh.count,new T.Color(color));
   mesh.count++
 }
 fall(s:Site){
   const stem=this.stems.get(s.treeIndex),tree=this.sim.treeLayout[s.treeIndex];
   if(!stem||stem.done||!tree)return;
   const [x,z,scale,k,a]=tree,t=clamp((this.sim.time-s.fallen)/1.22,0,1);
   const f=scale*Math.max(.00001,Math.min(1,(1-t)*3));
   this.tempM.makeRotationY(a).multiply(new T.Matrix4().makeRotationZ(-1.53*Math.min(1,t*t*1.85))).scale(new T.Vector3(.96*f,(k===0?.96:1.06)*f,.96*f)).setPosition(x,land(x,z)-.22,z);
   for(const obj of [stem.m,stem.trunk]){obj.setMatrixAt(stem.i,this.tempM);obj.instanceMatrix.needsUpdate=true}
   if(t>=1){stem.done=true;this.cleared.add(s.treeIndex)}
 }
 private dimmed=new WeakMap<T.Material,T.Material>()
 private originals=new WeakMap<T.Material,T.Material>()
 // XR renders directly to the headset, bypassing the desktop fog pass.
 // Share a shaded material per original and only swap on visibility edges.
 private shadeResource(g:T.Group,dim:boolean){
   if(!!g.userData.dusk===dim)return
   g.userData.dusk=dim
   const shade=(m:T.Material)=>{
     if(!dim)return this.originals.get(m)??m
     let dark=this.dimmed.get(m)
     if(!dark){
       dark=m.clone()
       if('color'in dark&&dark.color instanceof T.Color)dark.color.multiplyScalar(.43)
       this.dimmed.set(m,dark);this.originals.set(dark,m)
     }
     return dark
   }
   g.traverse(o=>{if(o instanceof T.Mesh)o.material=Array.isArray(o.material)?o.material.map(shade):shade(o.material)})
 }
 private history=new WeakMap<Person,{x:number;z:number;yaw:number;stride:number;weight:number;drawn:Point}>();
 private lastTime=0;
 private saveMotion(u:Person){
   let h=this.history.get(u);
   if(!h){h={x:0,z:0,yaw:0,stride:0,weight:+u.moving,drawn:{x:u.x,z:u.z}};this.history.set(u,h)}
   h.x=u.x;h.z=u.z;h.stride=u.stride;h.yaw=u.angle
 }
 beforeStep(){
   for(const u of this.sim.units)this.saveMotion(u);
   if(this.duel)for(const u of this.duel.otherUnits)this.saveMotion(u)
 }
 frame(t:number,dt:number,alpha=1,table?:TableViewport){
   const {view:v,sim,scene,sun}=this;
   if(!this.ghost.visible)this.guide.mesh.visible=false;
   const viewport=table||v;
   if(huge&&!table)this.pace(dt);
   const changedFog=this.duel&&this.fogRevision!==this.duel.revision
   if(this.duel&&this.mist&&changedFog){
     this.dotsRevision=-1
     const ctx=this.mist.image.getContext('2d')!,im=this.fogPixels??=ctx.createImageData(span,span);
     const mask=this.duel.sight;
     for(let i=0;i<mask.length;i++)im.data[4*i+3]=mask[i]===2?0:mask[i]===1?145:255;
     ctx.putImageData(im,0,0);this.mist.needsUpdate=true;this.fogRevision=this.duel.revision;
     const live=new Set([...sim.units,...this.duel.otherUnits].map(u=>u.id));
     for(const id of this.selected)if(!live.has(id))this.selected.delete(id);
     if(!live.has(v.tracking))v.tracking=-1;
   }
   time.value=sim.time;
   const follow=!table&&sim.units.find(u=>!u.shelter&&u.id===v.tracking);
   if(follow){
     const h=this.history.get(follow);
     v.focus.x=h?h.x+(follow.x-h.x)*alpha:follow.x;v.focus.z=h?h.z+(follow.z-h.z)*alpha:follow.z
   }
   if(!table)v.tick(dt,follow&&mounted(follow.role)?.46:0);
   const {distance,target,camera}=viewport;
   this.landscape(distance);
   // Desktop fog samples individual fragments, so root-based culling is XR-only.
   this.trees(table?0:this.quality,distance>84,grand&&distance>=185,this.cleared,
     !!table&&distance>60,table&&this.mist?this.duel:undefined);
   const dots=this.dots,far=grand&&distance>=135;
   const refreshDots=far&&this.dotsRevision!==sim.paths.rev;
   if(dots){dots.visible=far;if(refreshDots)dots.count=0}
   if(sim.index)for(const s of sim.index.falling){
     if(this.duel&&(!this.duel.known(s)||!this.duel.visible(s)&&this.duel.observed(s)))continue
     this.fall(s);
     if(this.cleared.has(s.treeIndex))sim.index.falling.delete(s)
   }
   this.shadow.count=this.rings.count=this.selection.count=0;
   this.drawRange()
   const rally=this.rally;
   this.flag.visible=!!rally&&(!table||table.contains(rally.x,rally.z));
   if(rally&&this.flag.visible){
     const scale=clamp(distance*.032,1.32,table?3:12);
     this.flag.position.set(rally.x,ground(rally)+.09,rally.z);
     this.flag.rotation.y=table?0:v.az;
     this.flag.scale.setScalar(scale);
     this.ring(rally,.58*scale,0xffd55e)
   }
   this.plans.begin();this.blocks.begin();
   for(const raw of sim.objects){
     const s=this.duel?this.duel.observed(raw):raw
     if(raw.kind==='tree'){
       if(raw.removed&&(!this.duel||this.duel.known(raw)&&!s?.amount))this.fall(raw)
       continue
     }
     let g=this.objects.get(raw.id);
     if(!s){
       if(g){scene.remove(g);this.objects.delete(raw.id)}
       continue
     }
     if(s.removed&&g&&s.fallen&&sim.time-s.fallen<1.65&&['sheep','deer','berry'].includes(s.kind)){
       const t=smooth(0,1.65,sim.time-s.fallen);
       if(s.kind==='berry'){
         g.rotation.z=.35*t;g.scale.set(.55+.16*t,.55*(1-t),.55+.14*t)
       }else{g.scale.setScalar(1-t);g.position.y=ground(s)+(.29-(s.kind==='sheep'?.578:.897)*Math.cos(1.47))*(1-t)}
       continue
     }
     if(s.removed||s.enemy&&!this.duel?.visible(s)){
       if(g){this.scene.remove(g);this.objects.delete(s.id)}
       continue
     }
     const square=s.wallMask!==undefined&&isWall(s.kind)&&s.progress===1;
     if(s.wallMask&&s.kind==='gate')this.blocks.draw(s);
     if(table||grand&&!s.building){
       const margin=distance+58;
       const distant=table?!table.contains(s.x,s.z):far||Math.abs(s.x-target.x)>margin||Math.abs(s.z-target.z)>margin;
       if(g)g.visible=!distant;
       if(distant){
         if(square)this.blocks.draw(s);
         if(refreshDots&&dots&&(s.kind==='fish'||s.kind==='gold'||s.kind==='rock'||s.kind==='berry')){
           const i=dots.count++;
           stamp(dots,i,s.x,ground(s)+.27,s.z,0,1.18,.97,1.18);
           dots.setColorAt(i,s.kind==='fish'?new T.Color(0x99ffff):tint[s.kind])
         }
         continue
       }
     }
     if(planned(s)){
       if(!s.enemy)this.plans.draw(s,s.rotation,s===this.focus||s===this.hover?0xffffff:s.kind==='gate'?0x90efff:0xffd56e);
       continue
     }
     if(g&&!table&&(!grand||s.building))g.visible=true;
     const era=s.building?(s.enemy?this.duel!.sideFor(s).age:sim.age):0;
     if(s.building&&g&&(g.userData.level!==era||g.userData.kind!==s.kind)){
       scene.remove(g);g=undefined
     }
     if(!g){
       g=isWall(s.kind)&&s.wallMask?wallBlock(s.kind==='palisade',s.wallMask):
         factionModel(s.kind,era,s.enemy,s.owner,s.building?(this.duel?.sideFor(s)??sim).pack:undefined);
       g.userData.level=era;g.userData.kind=s.kind;g.position.set(s.x,ground(s),s.z);
       g.rotation.y=s.building?s.rotation*Math.PI*.5:s.id*4.32;
       if(s.span!==undefined)g.scale.x=s.span/panelSize.w;
       if(s.kind==='gate'&&s.wallMask)g.scale.x=wallSize/panelSize.w;
       if(s.building&&s.progress<1){
         const frame=siteFrame(s.kind as Kind);frame.name='works';
         if(s.gateBase)frame.add(factionModel(s.gateBase.kind,era,s.enemy,s.owner));
         g.add(frame)
       }
       scene.add(g);this.objects.set(s.id,g);
     }
     if(!s.building)this.shadeResource(g,!!table&&s!==raw)
     const works=g.getObjectByName('works');
     if(works){
       works.visible=s.progress<1;
       works.getObjectByName('scaffold')!.visible=s.progress>=.24&&s.kind!=='field';
       for(const part of g.children)if(part!==works){
         part.visible=s.progress>=.61;
         if(!part.userData.startScale)part.userData.startScale=part.scale.y;
         part.scale.y=part.userData.startScale*clamp((s.progress-.59)/.41,.05,1)
       }
     }
     if(square){
       if(s.wallMask===fullWall&&g.parent){scene.remove(g);g.updateMatrixWorld(true)}
       this.blocks.draw(s,g)
     }
     if(s.kind==='gate')g.getObjectByName('gateDoor')!.visible=!!s.locked&&s.progress===1;
     if(s.kind==='mill')g.getObjectByName('rotor')!.rotation.z=-sim.time*.56+.6;
     if(s.kind==='field'&&s.progress===1){
       const crop=g.getObjectByName('crop')!
       crop.visible=s.amount>0
       if(crop.visible)crop.scale.y=.61+.39*s.amount/s.max
     }
     const anim=s===raw?sim.time:0
     if(s.kind==='fish'){
       g.position.y=.05+.055*Math.sin(anim*3.5+s.id);
       g.rotation.y=s.id+anim*.34;
     }else if(s.kind==='deer'||s.kind==='sheep'){
       const head=g.getObjectByName('head')!;
       if(s.struck){
         const dt=sim.time-s.struck,drop=smooth(0,.48,dt),roll=smooth(.19,.88,dt);
         const h=s.kind==='sheep'?.578:.897;
         // Fold the legs, then roll about the torso.
         g.rotation.order='YXZ';g.rotation.z=roll*1.47;
         head.rotation.x=.3+.82*drop;head.rotation.y=.35*roll;
         for(const a of [-1,1])for(const b of [-1,1])g.getObjectByName('hoof'+a+b)!.rotation.x=b*drop*1.16;
         g.position.y=ground(s)+h*(1-Math.cos(g.rotation.z))-(h-.29)*drop
       }else head.rotation.x=(s.kind==='sheep'?.48:.23)*(1+Math.cos(anim*1.17+s.id*46));
       g.rotation.y=s.id*4.32+.23*Math.sin((s.struck||anim)*.618+s.id)
     }else if(!s.building)g.scale.setScalar(.51+.49*s.amount/s.max);
     if(s===this.focus||s===this.hover||table&&s.enemy)this.ring(s,Math.max(.89,s.w*.66),s.enemy?(this.duel?.ally(s)?0x65d99e:0xff5247):s===this.focus?0xffde8b:0xecf8e0,Math.max(.84,s.d*.68));
     stamp(this.shadow,this.shadow.count++,s.x,ground(s)+.055,s.z,0,s.w*1.04,1,s.d);
   }
   this.plans.end();this.blocks.end();
   if(dots&&refreshDots){
     this.dotsRevision=sim.paths.rev;
     dots.instanceMatrix.needsUpdate=true;
     if(dots.instanceColor)dots.instanceColor.needsUpdate=true
   }
   for(const s of [this.focus,this.hover])if(s&&'kind'in s&&s.kind==='tree'&&!s.removed)this.ring(s,.88,0xffe092);
   const units=this.duel?[...sim.units,...this.duel.otherUnits]:sim.units;
   if(this.duel?.wolves.length){
     this.wolfModels??=new WolfModels(scene,this.duel.wolves.length)
     this.wolfModels.begin()
     for(const w of this.duel.wolves)if(w.fallenAt!==undefined&&sim.time-w.fallenAt<2.25)units.push(w)
   }
   const uniformDistance=table?distance*.57:v.fixed?v.distance:0;
   const show=v.silhouettes&&(table?distance<=325:!v.wide);
   this.crowd.begin(units.length,camera,table?2:this.quality,uniformDistance,show);
   const clock=Math.max(0,sim.time-(1-alpha)*.05),delta=Math.max(0,clock-this.lastTime);this.lastTime=clock;
   this.flights?.sea.begin();
   const liveShips=this.ships.size>8?new Set(units):undefined;
   for(const [u,model] of this.ships){
     const {ship,rank,shade}=model;
     if((liveShips?liveShips.has(u):units.includes(u))&&rank===u.rank){ship.visible=false;continue}
     // Retain the visible hull only, with no picking, selection or simulation.
     if(health(u)<=0&&this.duel?.visible(u)&&(model.sunk!==undefined||ship.visible)){
       model.sunk??=clock;
       const t=(clock-model.sunk)/2.15;
       if(t<1){
         shade.visible=false;ship.visible=!table||table.contains(u.x,u.z);
         ship.position.y=.04-6.2*t*t;
         ship.rotation.set(.45*t,u.angle,1.32*t,'YXZ');
         if(ship.visible&&t<.48)this.flights?.sea.burn(u.x,u.z,clock,u.id)
         continue
       }
     }
     scene.remove(ship);this.ships.delete(u)
   }
   this.effects.begin(clock,camera,table?0:this.quality,this.renderer.domElement.height,uniformDistance);
   for(const u of units){
     if(u.shelter||u.enemy&&!this.duel?.visible(u)){
       if(u.shelter){this.selected.delete(u.id);if(v.tracking===u.id)v.tracking=-1}
       continue
     }
     if(table&&!table.contains(u.x,u.z))continue;
     const h=this.history.get(u),f=h&&Math.abs(h.x-u.x)+Math.abs(h.z-u.z)<1.5?1-alpha:0;
     const x=u.x+(h?h.x-u.x:0)*f,z=u.z+(h?h.z-u.z:0)*f,y=surface(x,z);
     if(h){h.drawn.x=x;h.drawn.z=z}
     const yaw=u.angle+(h?Math.atan2(Math.sin(h.yaw-u.angle),Math.cos(h.yaw-u.angle)):0)*f;
     if(isWolf(u)){
       this.wolfModels!.draw(u,x,y,z,yaw,u.stride+(h?h.stride-u.stride:0)*f,clock)
       if(u.fallenAt===undefined){
         stamp(this.shadow,this.shadow.count++,x,y+.047,z,yaw,.72,1,1.48)
         this.ring({x,z},.74,u===this.hover?0xffc988:0xe37231)
       }
       continue
     }
     const selected=!u.enemy&&(this.boxPreview??this.selected).has(u.id);
     const side=!u.enemy?0:this.duel?.ally(u)?1:2;
     if(vessel(u.role)){
       let model=this.ships.get(u);
       if(!model){model=vesselView(u);this.ships.set(u,model);scene.add(model.ship)}
       const {ship,shade}=model;
       shade.material=hullShades[side];
       shade.visible=show;
       ship.visible=true;ship.position.set(x,.04+.045*Math.sin(clock*2.65+u.id),z);
       ship.rotation.set(.022*Math.cos(clock*3),yaw,.04*Math.sin(clock*2.4+u.id),'YXZ');
       if(u.damage&&u.damage>=maximum(u)*.58)this.flights?.sea.burn(x,z,clock,u.id)
       const radius=u.role==='fishing'||u.role==='demolition'?1.8:2.75;
       if(selected||this.hover===u||u.enemy){
         const color=selected?'selected':u.enemy?(side===1?0x65d99e:0xfb5b43):0xe9f6f9;
         this.ring({x,z},radius,color,radius,true)
       }
       continue
     }
     const stride=u.stride+(h?h.stride-u.stride:0)*f;
     if(h)h.weight+=(+u.moving-h.weight)*(1-Math.exp(-delta*22));
     const job=u.target&&!u.moving?sim.site(u.target):undefined;
     if(!this.crowd.draw(u,clock,x,y,z,yaw,stride,h?h.weight:+u.moving,job,side))continue;
     if(delta>0)this.effects.visit(u,job,x,y,z,yaw,stride);
     const big=mounted(u.role)||wheeled(u.role);
     stamp(this.shadow,this.shadow.count++,x,y+.047,z,yaw,big?1.04:.78,1,big?1.96:.66);
     const radius=big?1.1:.64;
     if(selected)this.ring({x,z},radius,'selected')
     else if(u.enemy)this.ring({x,z},radius,u.owner!==undefined?Number(colors[u.owner].replace('#','0x')):0xfa5340)
     else if(this.hover===u)this.ring({x,z},radius,0xe9f6f9)
   }
   this.wolfModels?.end();this.crowd.end();this.effects.end();this.flights?.draw(clock,table);
   this.selection.visible=this.selection.count>0;
   if(this.selection.visible)this.selection.instanceMatrix.needsUpdate=true;
   for(const m of [this.rings,this.shadow]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}
   if(table){
     sun.target.position.copy(target);
     sun.position.copy(target).add(sunOffset);
     return
   }
   const r=clamp(v.distance*.81,11,huge?580:grand?304:76);
   const lightScale=Math.max(1,r/76);
   sun.target.position.copy(v.target);sun.position.set(-54,72,44).multiplyScalar(lightScale).add(v.target);
   Object.assign(sun.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:1,far:222*lightScale});sun.shadow.camera.updateProjectionMatrix();
   scene.fog!.near=v.fixed?v.depth+v.height*.65:v.distance*.94;scene.fog!.far=v.depth+(grand?Math.max(74,v.distance*.92):74);
   this.light(scene,v.camera,this.quality);
   if(!v.wide&&t-v.lastDraw>93)this.mini(t)
 }
 mini(t:number){
   const v=this.view,c=v.mini.getContext('2d')!,M=420,px=(x:number)=>(x/mapWidth+.5)*M;
   if(this.cleared.size!==this.mappedTrees){v.map(this.cleared);this.mappedTrees=this.cleared.size}
   v.lastDraw=t;
   document.body.classList.toggle('diamond',v.fixed);
   c.clearRect(0,0,M,M);c.save();
   if(v.fixed)c.setTransform(.5,.5,-.5,.5,M/2,0);
   c.drawImage(v.base,0,0);
   for(const raw of this.sim.objects){
     if(raw.kind==='tree')continue
     const s=this.duel?this.duel.observed(raw):raw
     if(!s||s.removed||s.enemy&&(planned(s)||!this.duel?.visible(s)))continue;
     const r=s.building?s.w*(huge?.55:grand?.85:1.8):huge?1:grand?1.55:4;
     c.fillStyle=s.owner!==undefined?colors[s.owner]:s.enemy?'#ff5345':s.building?(s.progress<1?'#f5bd75':'#4aabff'):s.kind==='fish'?'#a4ffff':s.kind==='gold'?'#ffe639':s.kind==='rock'?'#ece4cf':'#e38154';
     c.fillRect(px(s.x)-r,px(s.z)-r,2*r,2*r);
     if(s.building){c.lineWidth=2;c.strokeStyle='#0f2f4b';c.strokeRect(px(s.x)-r,px(s.z)-r,2*r,2*r)}
   }
   if(this.duel&&this.mist){
     c.drawImage(this.mist.image,1,1,mapWidth,mapWidth,0,0,M,M);
     this.recon.draw(c,px,colors)
     c.fillStyle='#ff6554';
     for(const u of this.duel.otherUnits.filter(u=>!u.shelter))if(this.duel.visible(u)){c.fillStyle=isWolf(u)?'#ff9e42':u.owner===undefined?"#ff5345":colors[u.owner];c.beginPath();c.arc(px(u.x),px(u.z),4,0,6.29);c.fill()}
   }
   for(const u of this.sim.active){
     c.fillStyle=this.selected.has(u.id)?'#fff5c1':u.owner!==undefined?colors[u.owner]:'#86d0ff';c.beginPath();c.arc(px(u.x),px(u.z),4,0,6.29);c.fill()
   }
   c.beginPath();for(const [x,z] of [[0,0],[1,0],[1,1],[0,1]]){
     const p=v.ground(x*innerWidth,z*innerHeight,true);c.lineTo(px(p.x),px(p.z))
   }
   c.closePath();
   c.fillStyle='#fff1b31c';c.fill();c.strokeStyle='#19241cba';c.lineWidth=v.fixed?7:5;c.stroke();
   c.strokeStyle='#fff7da';c.lineWidth=v.fixed?4:2.6;c.stroke();
   for(const a of this.sim.events.recent(this.sim.time).slice(0,6)){
     const pulse=(t%1250)/1250
     c.beginPath();c.arc(px(a.x),px(a.z),(10+16*pulse)*(v.fixed?1.35:1),0,Math.PI*2)
     c.strokeStyle='#29130b';c.lineWidth=8;c.stroke()
     c.strokeStyle=a.kind==='ping'?'#70eefa':a.level>=4?'#ff5942':'#ffbb51';c.lineWidth=5;c.stroke()
   }
   if(this.rally)drawRally(c,px(this.rally.x),px(this.rally.z),v.fixed);
   if(v.fixed){c.strokeStyle='#dabb78';c.lineWidth=4;c.strokeRect(0,0,M,M)}
   c.restore();
 }
}
