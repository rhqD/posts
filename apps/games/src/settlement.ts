import {barrier,planned,isWall,Wall,Panel,wallLine,wallAxes,oblique,panelsIntersect,wallGapSquared,panelSize} from './walls';
import {type Plot,address,index,gx,gz,snap,tile,world,treeHalf,resourceHalf,footprint,oriented,overlaps,covers,eachCell,stampPlot} from './plots';
import {fitWoodlines} from './wall-fit';
import {channels,dockShore,shoals,water} from './water';
import {byId,durability,grade,gathering,smithFamilies,Topic} from './technology';
import {seaRows} from './geography';
import {grand,huge,forestMap,islands,west,eastern,boundary,gridWidth,buildEdge,chunkSize,worldId} from './scale';
import {deposits,bank, shore,width,bridges, clamp, fields, land, random, river, stone, trees} from './map';
import {prerequisites,ages,maxAge,Project,upgradePlan,requirement,housing,yieldPerHarvest,depotBonus,baseline,discovery,exchangeRate,capacityPerWorker,requiredAge,unlocks} from './progression';

export {requiredAge};
export type Point={x:number,z:number};
export const home=west;
export type Goods=[number,number,number,number];
export const names=['食物','木材','黄金','石材'];
export const products=['food','wood','gold','stone'];
export const catalogue={
 house:{title:'住宅',desc:'增加 5 人的人口上限',cost:[0,30,0,0],w:4.1,d:3.6,time:9,hp:450},
 lumber:{title:'伐木场',desc:'完工后村民自动伐木，就近交付',cost:[0,55,0,0],w:4.8,d:3.9,time:12,hp:500},
 quarry:{title:'采矿场',desc:'完工后村民自动采金或采石，就近交付',cost:[0,65,0,0],w:4.5,d:4.1,time:12,hp:500},
 mill:{title:'磨坊',desc:'就近存放所有食物',cost:[0,70,0,0],w:4.8,d:4.8,time:14,hp:600},
 field:{title:'农田',desc:'完工后自动耕种，收完休耕 20 秒',cost:[0,45,0,0],w:5,d:4,time:7,hp:150},
 barracks:{title:'兵营',desc:'招募城镇卫兵',cost:[0,100,0,40],w:5.7,d:4.6,time:20,hp:850},
 hall:{title:'城镇中心',desc:'训练村民、存放所有物资，人口上限 +8',cost:[0,180,0,120],w:7.7,d:6.4,time:27,hp:1400},
 market:{title:'集市',desc:'出售物资或用黄金购买资源',cost:[0,85,0,0],w:5.2,d:4.3,time:15,hp:630},
 academy:{title:'大学',desc:'研究建筑、营造、城防、远程与攻城科技',cost:[0,105,0,45],w:5.4,d:4.6,time:20,hp:780},
 palisade:{title:'木墙',desc:'低成本阻挡通行',cost:[0,8,0,0],...panelSize,time:3,hp:240},
 watch:{title:'哨站',desc:'提供视野与警戒',cost:[0,65,0,25],w:2.6,d:2.6,time:14,hp:470},
 range:{title:'射手营',desc:'训练游弓手',cost:[0,95,0,0],w:5.6,d:4.3,time:18,hp:710},
 stable:{title:'马厩',desc:'训练骑兵',cost:[0,110,0,0],w:5.8,d:4.6,time:19,hp:810},
 smith:{title:'铁匠铺',desc:'分兵种研究攻击与防护',cost:[0,75,0,30],w:4.4,d:4,time:16,hp:660},
 wall:{title:'石墙',desc:'阻挡通行',cost:[0,0,0,12],...panelSize,time:5,hp:680},
 gate:{title:'城门',desc:'建在己方已完工的木墙或石墙上，可锁死或允许友方通行',cost:[0,25,0,40],...panelSize,time:10,hp:610},
 castle:{title:'城堡',desc:'自动防御、驻军与训练亲卫',cost:[0,100,0,260],w:7,d:6.6,time:45,hp:2300},
 monastery:{title:'修道院',desc:'训练修士',cost:[0,130,30,0],w:5.1,d:4.8,time:22,hp:780},
 workshop:{title:'工坊',desc:'生产攻城车',cost:[0,145,25,0],w:5.7,d:4.8,time:24,hp:850},
 dock:{title:'船坞',desc:'沿岸建造，生产渔船、运输船、贸易船和箭船',cost:[0,105,0,0],w:4.8,d:4.8,time:19,hp:980},
 monument:{title:'帝国纪念堂',desc:'获得持续的黄金收入',cost:[0,280,220,250],w:7.6,d:7.4,time:60,hp:2100}
} as const;
export type Kind=keyof typeof catalogue;
const mineStock=750;
export const resources={
 tree:{title:'树木',act:'伐木',good:1,stock:40},berry:{title:'浆果丛',act:'采摘',good:0,stock:90},
 sheep:{title:'绵羊',act:'采肉',good:0,stock:60},deer:{title:'野鹿',act:'狩猎',good:0,stock:95},
 gold:{title:'金矿',act:'采金',good:2,stock:mineStock},rock:{title:'石矿',act:'采石',good:3,stock:mineStock},
 fish:{title:'鱼群',act:'捕鱼',good:0,stock:240},
 field:{title:'农田',act:'耕种',good:0,stock:150}
} as const;
export type Source=keyof typeof resources;
import {bonus,savedPack,discount,Pack} from './civilizations';
import {belongs,vessel,roles,Role,trainer,roster,primary,roleTitle,nextTier,builder,wheeled,mounted,trainingSeconds} from './roster';
export {roles,type Role,trainer,roster};
export const slots=(s:Site)=>s.progress<1||s.removed?0:s.kind==='hall'?8:s.kind==='castle'?12:s.kind==='watch'?4:0;
export {barrier};
export type Job='idle'|'move'|'build'|'collect'|'store'|'repair'|'enter'|'trade';
export type Formation='square'|'line'|'column';
export type Mode='move'|'advance'|'patrol'|'enter';
export type Order=Point & {mode:Mode;site?:number;construction?:true};
export interface Site extends Point{
 migrated?:boolean;campWood?:number;serial?:boolean;paid?:Goods[];struck?:number;pulse?:number;owner?:number;team?:number;enemy?:boolean;damage?:number;line?:Role[];flash?:number;
 gateBase?:{id:number,kind:Wall,hp:number};
 span?:number;locked?:boolean;durability?:number;level:number;upgrade?:Project & {role?:Role;topic?:string;toGate?:boolean};bonus?:Goods;
 id:number;kind:Source|Kind;building:boolean;w:number;d:number;amount:number;max:number;progress:number;rotation:number;
 queue:number;training:number;ready:number;fallen:number;treeIndex:number;removed:boolean; rally?:Point
}
export interface Person extends Point{
 hpBonus?:number;boarding?:number;landPassengers?:boolean;leg?:boolean;
 escort?:number;originMarket?:number;tradeHub?:number;rank?:number;shelter?:number;hold?:boolean;orders?:Order[];march?:Order;origin?:Point;chasing?:boolean|number;
 owner?:number;team?:number;enemy?:boolean;damage?:number;command?:number;strike?:number;flash?:number;deployment?:number;
 id:number;role:Role;angle:number;job:Job;target:number;resume:number;good:number;load:number;work:number;
 exitRoute?:number[];route:number[];destination:Point|null;moving:boolean;stride:number;rev:number
}
export function label(t:Site){return t.building?catalogue[t.kind as Kind].title:resources[t.kind as Source].title}
export function buildingHealth(s:Site){
 if(s.gateBase)return s.gateBase.hp;
 return Math.round(catalogue[s.kind as Kind].hp*(barrier(s.kind)?1+(s.level-1)*.25:1)*(s.durability||1))
}
export function dist(a:Point,b:Point){return Math.hypot(a.x-b.x,a.z-b.z)}
export function gap(a:Point,b:Site){
 const axis=oblique(b);
 if(axis)return Math.sqrt(wallGapSquared(axis,a.x-b.x,a.z-b.z,b.span));
 return Math.hypot(Math.max(0,Math.abs(a.x-b.x)-b.w/2),Math.max(0,Math.abs(a.z-b.z)-b.d/2))
}
export const canGather=(u:Person,s:Site)=>s.kind==='fish'?u.role==='fishing':u.role==='worker';
export const isSource=(s:Site)=>!s.removed&&s.progress>=1&&s.kind in resources&&s.amount>0;
export function accepts(s:Site,i:number){
 return !s.removed&&s.progress>=1&&(s.kind==='hall'||s.kind==='mill'&&i===0||s.kind==='lumber'&&i===1||s.kind==='quarry'&&i>=2)
}
let prepared=false;
export function prepareValley(){
 if(prepared||grand)return;prepared=true;
 // The performance sandbox and the colony initialise in separate documents.
 fields.length=0;stone.length=0;
 const r=random(776);
 for(const [cx,cz,n] of [[-33.3,24,24],[-20,12,28],[-9,37,12],[-29,7,20],[16,19,42],[27,-23,54]]){
   for(let j=0;j<180&&n>trees.filter(t=>Math.hypot(t[0]-cx,t[1]-cz)<4.6).length;j++){
     const x=cx+(r()-.5)*8,z=cz+(r()-.5)*6;
     if(bank(x,z)<2||trees.some(([a,b])=>(a-x)**2+(b-z)**2<1.88))continue;
     trees.push([x,z,.7+r()*.49,r()<.45?0:r()<.81?1:2,r()*6.28])
   }
 }
 for(const [x,z,s] of trees)stone.push({x,z,r:.39*s});
 stone.push({...home,r:4});
}
const N=gridWidth,H=N/2,K=N*N;
const directions=[1,-1,N,-N,N+1,N-1,-N+1,-N-1];
const sq=(a:number)=>a*a;
const limit=boundary;
const stepX=(k:number)=>k%N;
const cell=(p:Point)=>index(clamp(p.x,-limit,limit),clamp(p.z,-limit,limit));
const bounds=(x:number,z:number)=>Math.abs(x)<limit&&Math.abs(z)<limit;
const trunkWidth=.68;
// Keep lumberjacks on an exposed face. Small deposits can also be
// harvested from a corner if at least one of its two approaches is open.
function workEdge(kind:Source){
 const r=resourceHalf(kind)!;
 const offsets=new Map<number,[number,number]|null>();
 for(let j=-r;j<=r;j++)for(const sign of [-1,1]){
   offsets.set(j*N+sign*(r+1),null);
   offsets.set(j+sign*N*(r+1),null)
 }
 if(kind!=='tree')for(const i of [-1,1])for(const j of [-N,N])offsets.set((i+j)*(r+1),[i,j]);
 return offsets
}
const woodEdge=workEdge('tree');
type WorkEdge=ReturnType<typeof workEdge>;
const workEdges=new Map<Site['kind'],WorkEdge>([
 ['tree',woodEdge],['gold',workEdge('gold')],['rock',workEdge('rock')],['berry',workEdge('berry')]
]);
function exposed(edge:WorkEdge,grid:Uint8Array,center:number,k:number){
 const corner=edge.get(k-center);
 return corner===null||!!corner&&(!grid[k-corner[0]]||!grid[k-corner[1]])
}
const depositWidth=(k:string)=>k==='rock'?2.08:k==='gold'?1.86:k==='berry'?1.4:1.2;
export const treeScale=(s:Site)=>Number.isFinite(s.w)&&s.w>0?s.w/trunkWidth:1;

// treeIndex belongs to a particular generated forest. A saved site's position
// and ID survive layout changes, including when the tree has already fallen.
function restoreForest(sites:Site[]){
 const key=(x:number,z:number)=>x+','+z;
 const pending=new Map<string,Site>();
 for(const s of sites)if(s.kind==='tree')pending.set(key(s.x,s.z),s);
 const layout:number[][]=[];
 for(const tree of trees){
   const [x,z]=tree,pos=key(x,z),s=pending.get(pos);
   if(s){
     s.treeIndex=layout.length;
     pending.delete(pos);
   }else if(bounds(x,z))continue; // Only scenery outside the playable area is independent of saves.
   layout.push(tree);
 }
 // Older maps may contain trees that the current generator no longer places.
 for(const s of pending.values()){
   s.treeIndex=layout.length;
   layout.push([s.x,s.z,treeScale(s),0,(s.id*2.4)%(Math.PI*2)]);
 }
 return layout
}
type Crossing={start:number;goal:number;grid:Uint8Array;segment:number[]};
class Paths{
 private corridors:Crossing[]=[];
 // Every team has its own gate permissions, with shared pathfinding buffers.
 private teams=new Map<number,Uint8Array>();
 configure(teams:number[]){
   for(const team of new Set(teams))this.teams.set(team,new Uint8Array(K))
 }
 grid(key:boolean|number){
   return typeof key==='number'?this.teams.get(key)!:key?this.redGrid:this.blocked
 }
 private stamps=grand?new Uint32Array(K):undefined;
 private generation=0;
 redGrid=new Uint8Array(K);base=new Uint8Array(K);blocked=new Uint8Array(K);prev=new Int32Array(K);fifo=new Int32Array(K);rev=0;
 constructor(private nearby:(p:Point,r:number)=>Site[]){
   if(huge){
     // Reuse river extents over each row instead of evaluating every bend per cell.
     for(let row=0;row<N;row++){
       const z=gz(row*N),x0=river(z),w=width(z)+.65;
       const bridge=bridges.find(b=>Math.abs(z-b)<1.57);
       const bx=bridge===undefined?Infinity:river(bridge);
       for(let j=0;j<N;j++){
         const x=(j-H)*.5;
         if(!bounds(x,z)||((!forestMap&&!islands&&Math.abs(x-x0)<w||shore(x,z)<.65)&&Math.abs(x-bx)>6.25))this.base[row*N+j]=1
       }
     }
     return
   }
   for(let i=0;i<K;i++){
      const x=gx(i),z=gz(i);
      if(!bounds(x,z)||bank(x,z)<.65&&!bridges.some(b=>Math.abs(z-b)<1.57&&(!grand||Math.abs(x-river(b))<=6.25)))this.base[i]=1;
   }
 }
 // Natural obstacles are shared by both factions. Exclude sealed pockets
 // from suggested destinations, but keep buildings out of this flood: a
 // courtyard closed with player walls must stay usable from the inside.
 private terrain=new Uint8Array(K);
 // Components are separated by sea, never by walls. Track the five land
 // masses during the existing flood so failed overseas orders cost O(1).
 private regions=islands?new Uint8Array(K):undefined;
 private roots=islands?[home,eastern,...seaRows.map(z=>({x:0,z}))]:[home];
 across(from:Point,to:Point){
   const ids=this.regions;
   if(!ids)return false;
   const region=(p:Point)=>ids[cell(p)]||ids[this.free(p)];
   const a=region(from),b=region(to);
   return !!a&&!!b&&a!==b
 }
 reset(sites:Site[],cleared?:Site){
   const grid=this.blocked;
   grid.set(this.base);
   for(const s of sites){
     if(s.removed||!workEdges.has(s.kind))continue;
     stampPlot(grid,footprint(s))
   }
   const land=this.terrain,queue=this.fifo,ids=this.regions;
   let tail=0,region=0;
   const visit=(k:number)=>{
     if(!grid[k]&&land[k]){
       land[k]=0;queue[tail++]=k;
       if(ids)ids[k]=region
     }
   };
   if(!cleared){
     land.fill(1);ids?.fill(0);
     for(const p of this.roots){
       region++;
       const root=grid[cell(p)]?this.free(p):cell(p);
       if(root>=0)visit(root)
     }
   }else{
     // Resources only disappear. Start at the newly freed footprint and
     // expand into any space it opens, leaving all other regions alone.
     eachCell(footprint(cleared),(i,j)=>{
       const k=address(i,j);
       if(ids)region=ids[k-1]||ids[k+1]||ids[k-N]||ids[k+N];
       if(!land[k-1]||!land[k+1]||!land[k-N]||!land[k+N])visit(k)
     })
   }
   for(let i=0;i<tail;i++){
     const k=queue[i];
     if(ids)region=ids[k];
     visit(k-1);visit(k+1);visit(k-N);visit(k+N)
   }
   this.buildings(sites)
 }
 buildings(sites:Site[]){
   this.corridors.length=0;this.rev++;
   if(this.teams.size){for(const grid of this.teams.values())grid.set(this.terrain)}
   else{this.blocked.set(this.terrain);this.redGrid.set(this.terrain)}
   for(const s of sites)if(s.building&&!s.removed&&!planned(s)&&s.kind!=='field')this.raster(s)
 }
 // New wall sections only add obstacles. Do not rebuild the entire forest grid per section.
 startWall(s:Site){
   this.corridors.length=0;this.rev++;this.raster(s)
 }
 private raster(s:Site){
   const plot=footprint(s),open=s.kind==='gate'&&s.progress===1&&!s.locked;
   if(this.teams.size){
     for(const [team,grid] of this.teams)if(!open||team!==s.team)stampPlot(grid,plot);
     return
   }
   if(!open||s.enemy)stampPlot(this.blocked,plot);
   if(!open||!s.enemy)stampPlot(this.redGrid,plot)
 }
 free(p:Point,red:boolean|number=false){
   const grid=this.grid(red);
   const k=cell(p);
   if(!grid[k]&&!this.base[k])return k;
   if(islands&&bank(p.x,p.z)<-18)return -1;
   for(let r=1;r<(huge?102:grand?70:42);r++){
     let best=Infinity,idx=-1;
     for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
       if(Math.abs(j)!==r&&Math.abs(i)!==r||stepX(k)+i<1||stepX(k)+i>N-2)continue;
       const a=k+i+j*N;
       if(grid[a]!==0||this.base[a])continue;
       const d=sq(gx(a)-p.x)+sq(gz(a)-p.z);
       if(d<best){best=d;idx=a}
     }
     if(idx>=0)return idx
   }
   return -1
 }
 // The route is stored backwards. Revalidate its edges, including diagonal
 // clearance, when a building or tree elsewhere on the map changes.
 clearRoute(u:Person){
   if(!u.rev||!u.route?.length)return false;
   const grid=this.grid(u.team??!!u.enemy);
   let k=cell(u);
   if(grid[k])return false;
   for(let i=u.route.length-1;i>=0;i--){
     const a=u.route[i],off=a-k;
     if(grid[a]!==0)return false;
     if(Math.abs(off)>1&&Math.abs(off)!==N&&(grid[k+Math.sign(off)*N]||grid[a-Math.sign(off)*N]))return false;
     k=a
   }
   return true
 }
 private distances=new Int32Array(K);
 private frontier:number[][]=[];
 // A* for the individual formation slots. Costs and the octile heuristic
 // are integers, so the next priority can only be 0..28 above the current one.
 private toward(start:number,goal:number,grid:Uint8Array){
   if(goal<0)return -1;
   const bucket=this.frontier,g=this.distances,prev=this.prev;
   const tx=goal%N,tz=Math.floor(goal/N);
   const estimate=(a:number)=>{
     const x=Math.abs(a%N-tx),z=Math.abs(Math.floor(a/N)-tz);
     return 10*Math.max(x,z)+4*Math.min(x,z)
   };
   const seen=this.stamps;
   if(seen){
     this.generation=(this.generation+1)>>>0;
     if(!this.generation){seen.fill(0);this.generation=1}
     seen[start]=this.generation
   }else g.fill(2147483647);
   g[start]=0;
   let priority=estimate(start),pending=1;
   for(let i=0;i<29;i++)(bucket[i]??=[]).length=0;
   bucket[priority%29].push(start);
   while(pending){
     while(!bucket[priority%29].length)priority++;
     const k=bucket[priority%29].pop()!;pending--;
     if(k===goal)return k;
     if(g[k]+estimate(k)!==priority)continue;
     for(const off of directions){
       const a=k+off,diag=Math.abs(off)>1&&Math.abs(off)!==N;
       const cost=g[k]+(diag?14:10);
       if(grid[a]||(!seen||seen[a]===this.generation)&&cost>=g[a])continue;
       if(diag&&(grid[k+Math.sign(off)*N]||grid[a-Math.sign(off)*N]))continue;
       if(seen)seen[a]=this.generation;
       g[a]=cost;prev[a]=k;pending++;
       bucket[(cost+estimate(a))%29].push(a)
     }
   }
   return -1
 }
 // Long journeys within a formation share a verified middle section. Both
 // connectors are still searched on the current grid with diagonal clearance.
 private journey(u:Person,start:number,goal:number,grid:Uint8Array){
   if(goal<0)return null;
   const nearby=(a:number,b:number)=>Math.abs(gx(a)-gx(b))<24&&Math.abs(gz(a)-gz(b))<24;
   const long=grand&&Math.max(Math.abs(gx(goal)-gx(start)),Math.abs(gz(goal)-gz(start)))>58;
   if(long){
     const cached=this.corridors.find(v=>v.grid===grid&&nearby(start,v.start)&&nearby(goal,v.goal));
     if(cached){
       const mid=cached.segment,entry=mid[mid.length-1],exit=mid[0];
       if(this.toward(start,entry,grid)>=0){
         const first=this.trace(u,start,entry,grid);
         if(this.toward(exit,goal,grid)>=0){
           const last:number[]=[];
           for(let v=goal;v!==exit;v=this.prev[v])last.push(v);
           return last.concat(mid.slice(0,-1),first)
         }
       }
     }
   }
   if(this.toward(start,goal,grid)<0)return null;
   const route=this.trace(u,start,goal,grid);
   if(long&&route.length>100){
     this.corridors.unshift({start,goal,grid,segment:route.slice(34,-34)});
     if(this.corridors.length>12)this.corridors.pop()
   }
   return route
 }
 // Selecting a buried trunk starts work on an exposed edge of the same
 // connected grove. Only a tree touching the previous row can be considered.
 woodline(u:Person,tree:Site){
   const red=u.team??!!u.enemy;
   if(this.resourceSpot(tree,red,woodEdge)>=0)return tree;
   const seen=new Set([tree.id]),queue=[tree],span=2*treeHalf+1;
   let next:Site|undefined,best=Infinity;
   for(let head=0;head<queue.length&&!next;){
     const end=queue.length;
     while(head<end){
       const t=queue[head++],center=cell(t);
       for(const s of this.nearby(t,(span+1)*.5)){
         if(s.kind!=='tree'||s.removed||seen.has(s.id))continue;
         const k=cell(s);
         if(Math.abs(stepX(k)-stepX(center))>span||Math.abs(gz(k)-gz(center))*2>span)continue;
         seen.add(s.id);
         if(this.resourceSpot(s,red,woodEdge)<0){queue.push(s);continue}
         const d=dist(u,s)+.5*dist(s,tree);
         if(d<best){best=d;next=s}
       }
     }
   }
   return next
 }
 private resourceSpot(site:Site,red:boolean|number,edge:WorkEdge,from?:Point){
   const center=cell(site),grid=this.grid(red);
   let best=Infinity,spot=-1;
   for(const delta of edge.keys()){
     const k=center+delta;
     if(grid[k]||this.base[k]||!exposed(edge,grid,center,k))continue;
     const d=from?sq(gx(k)-from.x)+sq(gz(k)-from.z):0;
     if(d>=best)continue;
     if(!from)return k;
     best=d;spot=k
   }
   return spot
 }
 // Exit at the first traversable work spot. A ring of blocked terrain cannot be jumped.
 path(u:Person,p:Point,site?:Site,people:Person[]=[]){
   const team=u.team??!!u.enemy;
   const start=this.free(u,team),goal=site?-1:this.free(p,team);
   if(this.regions){
     const end=site?this.free(p,team):goal;
     if(end<0||this.regions[start]!==this.regions[end])return null
   }
   if(start<0)return null;
   let found=-1,head=0,tail=1;
   const prev=this.prev,queue=this.fifo,grid=this.grid(u.team??!!u.enemy);
   if(!site)return this.journey(u,start,goal,grid);
   const plan=planned(site),edge=workEdges.get(site.kind),center=cell(site);
   if((site.kind==='sheep'||site.kind==='deer')&&this.terrain[center])return null;
   // Skip the full search for completely surrounded deposits.
   const distant=grand&&dist(u,p)>36;
   const work=edge?this.resourceSpot(site,u.team??!!u.enemy,edge,distant?u:undefined):-1;
   if(edge&&work<0)return null;
   if(distant){
     // A worker must reach the outside of the future wall, even on a long march.
     const a=wallAxes(site.rotation),side=((u.z-p.z)*a.x-(u.x-p.x)*a.z)<0?-1:1;
     const target=edge?work:this.free(plan?{x:p.x-side*a.z,z:p.z+side*a.x}:p,u.team??!!u.enemy);
     const distance=gap({x:gx(target),z:gz(target)},site);
     if(target>=0&&(edge||distance<=.93&&(!plan||distance>.34))){
       const route=this.journey(u,start,target,grid);
       if(route)return route
     }
   }
   // A local work order must not clear 2.36 million cells.
   const seen=this.stamps;
   if(seen){
     this.generation=(this.generation+1)>>>0;
     if(!this.generation){seen.fill(0);this.generation=1}
     seen[start]=this.generation
   }else prev.fill(-1);
   prev[start]=start;queue[0]=start;
   const radius=.93,axis=oblique(site);
   // Workers on the same job prefer separate, adjacent work spots.
   const reserved=people.filter(a=>a!==u&&a.target===site.id).map(a=>a.route.length?a.route[0]:cell(a));
   let fallback=-1,stopAfter=K;
   while(head<tail&&head<stopAfter){
     const k=queue[head++];
     const dx=gx(k)-p.x,dz=gz(k)-p.z;
     const gap2=axis?wallGapSquared(axis,dx,dz,site.span):
       sq(Math.max(0,Math.abs(dx)-site.w*.5))+sq(Math.max(0,Math.abs(dz)-site.d*.5));
     if(!this.base[k]&&(!plan||gap2>.34*.34)&&(edge?exposed(edge,grid,center,k):site.kind==='field'
        ?Math.abs(dx)<=site.w*.31&&Math.abs(dz)<=site.d*.31:gap2<=radius*radius)){
       if(!reserved.some(a=>sq(gx(a)-gx(k))+sq(gz(a)-gz(k))<.77)){found=k;break}
       if(fallback<0){fallback=k;stopAfter=head+320}
     }
     for(const off of directions){
       const a=k+off;
       if(grid[a]||(seen?seen[a]===this.generation:prev[a]!==-1))continue;
       if(Math.abs(off)>1&&Math.abs(off)!==N&&(grid[k+Math.sign(off)*N]||grid[a-Math.sign(off)*N]))continue;
       if(seen)seen[a]=this.generation;
       prev[a]=k;queue[tail++]=a;
     }
   }
   if(found<0)found=fallback;
   if(found<0)return null;
   return this.trace(u,start,found,grid)
 }
 private trace(u:Person,start:number,found:number,grid:Uint8Array){
   const route:number[]=[];
   for(let k=found;k!==start;k=this.prev[k])route.push(k);
   if(grid[cell(u)])route.push(start);
   return route
 }
}
// Shared by both factions. Entries retain their IDs after depletion so a worker
// on the return journey can still look up its former resource.
class SiteIndex{
 byId=new Map<number,Site>();
 structures:Site[]=[];
 objects:Site[]=[];
 trees:Site[]=[];
 falling=new Set<Site>();
 private cells=new Map<number,Site[]>();
 private key(s:Point){return Math.floor(s.x/chunkSize)+64*Math.floor(s.z/chunkSize)}
 add(s:Site){
   this.byId.set(s.id,s);
   if(s.kind==='tree'){
     this.trees.push(s);
     if(s.removed)this.falling.add(s)
   }else this.objects.push(s);
   if(s.building)this.structures.push(s);
   const k=this.key(s);
   if(!this.cells.has(k))this.cells.set(k,[]);
   this.cells.get(k)!.push(s)
 }
 undoBuilding(s:Site){
   this.byId.delete(s.id);this.structures.pop();this.objects.pop();this.cells.get(this.key(s))!.pop()
 }
 near(p:Point,r:number){
   const found:Site[]=[];
   for(let x=Math.floor((p.x-r)/chunkSize);x<=Math.floor((p.x+r)/chunkSize);x++)
     for(let z=Math.floor((p.z-r)/chunkSize);z<=Math.floor((p.z+r)/chunkSize);z++){
       const group=this.cells.get(x+64*z);
       if(group)found.push(...group)
     }
   return found
 }
}
const noTraits:Pack['traits']={};
export class Settlement{
 age=1;formation:Formation='square';groups:Record<number,number[]>={};
 get active(){return this.units.filter(u=>!u.shelter)}
 learned=new Set<string>();
 research:Partial<Record<Kind,number>>={};
 promotions:Partial<Record<Role,number>>={};
 enemy=false;
 rival?:Settlement;
 owner?:number;team?:number;players?:Settlement[];capital?:Site;
 friendlyTo?:(side:Settlement)=>boolean;
 owns(o:{owner?:number,enemy?:boolean}){
   return this.owner===undefined?!!o.enemy===this.enemy:o.owner===this.owner
 }
 // A multiplayer map gets its own layout. Never edit the campaign's tree array.
 resetStarts(points:Point[]){
   this.units=[];
   this.sites=this.sites.filter(s=>!s.building&&s.kind!=='sheep'&&!points.some(p=>Math.abs(p.x-s.x)<17&&Math.abs(p.z-s.z)<17));
   this.treeLayout=[];
   this.index=new SiteIndex();
   for(const s of this.sites){
     if(s.kind==='tree')s.treeIndex=this.treeLayout.push(trees[s.treeIndex])-1;
     this.index.add(s)
   }
 }
 stock:Goods=[180,240,60,150];delivered:Goods=[0,0,0,0];time=0;
 treeLayout=trees;
 units:Person[]=[];sites:Site[]=[];paths:Paths;nextId=1;
 index?:SiteIndex;
 get structures(){return this.index?.structures??this.sites}
 get objects(){return this.index?.objects??this.sites}
 nearby(p:Point,r:number){return this.index?.near(p,r)??this.sites}
 tell:(msg:string)=>void=()=>{};income:(s:Site,i:number,n:number)=>void=()=>{};
 pack?:Pack;
 get civilization(){return this.pack?.id}
 get traits():Pack['traits']{return this.pack?.traits??noTraits}
 get campCost():Goods{return [0,this.traits.relocate?.wood??0,0,0]}
 serialFor(role:Role){
   const rule=this.traits.serial;
   return rule?.families.some(f=>f===roles[role].family)?rule:undefined
 }
 permits(role:Role){return belongs(role,this.civilization)}
 speedOf(role:Role){const spec=roles[role];return spec.speed*(1+bonus(this.pack,spec.family,'speed')/100)}
 constructor(saved?:string,opponent?:Settlement){
   prepareValley();
   this.paths=opponent?.paths??new Paths((p,r)=>this.nearby(p,r));
   this.index=opponent?.index??(huge?new SiteIndex():undefined);
   if(opponent){
     this.enemy=true;this.rival=opponent;opponent.rival=this;
     this.sites=opponent.sites;this.time=opponent.time;
     this.nextId=1000000;
     if(saved){
       const d=JSON.parse(saved).duel.red;this.pack=savedPack(d.civilization);
       this.units=d.units;this.stock=d.stock;this.delivered=d.delivered;
       this.age=d.age;this.nextId=d.nextId;
       this.promotions=d.promotions||{};this.restoreResearch(d.research,d.learned);
       this.restoreRoutes()
     }
     return
   }
   if(saved){
     const d=JSON.parse(saved);this.pack=savedPack(d.civilization);
     if(d.format!==2||d.world!==worldId)throw new Error('incompatible save');
     if(huge){
       // This world has a versioned deterministic layout. Rebuild untouched
       // trees, retaining original IDs, and apply only harvest differences.
       let id=d.firstTree;
       if(!Number.isSafeInteger(id)||id<1||d.forestSize!==trees.length)throw new Error('incompatible forest');
       if(d.harvest){
         if(d.depositCount!==deposits.length)throw new Error('incompatible resources');
         const harvest=new Map<number,number[]>(d.harvest.map((v:number[])=>[v[0],v]));
         deposits.forEach(([kind,x,z],i)=>{
           const w=depositWidth(kind),c=harvest.get(i);
           // Compressed saves store remaining ore but omit each deposit's old capacity.
           const max=c&&(kind==='gold'||kind==='rock')?(d.mineStock??250):resources[kind].stock;
           d.sites.push({id:id-deposits.length+i,x,z,w,d:w*.94,kind,amount:c?c[1]:max,max,
             ready:c?.[2]||0,fallen:c?.[3]||0,removed:!!c?.[4],...(c?.[5]?{struck:c[5]}:{}),building:false,level:1,
             progress:1,rotation:0,queue:0,training:0,treeIndex:-1})
         });
         d.sites.sort((a:Site,b:Site)=>a.id-b.id)
       }
       const changed=new Map<number,number[]>(d.grove.map((c:number[])=>[c[0],c]));
       trees.forEach(([x,z,scale],treeIndex)=>{
         if(!bounds(x,z))return;
         const w=trunkWidth*scale,c=changed.get(treeIndex),max=resources.tree.stock;
         d.sites.push({id:id++,x,z,w,d:w,kind:'tree',amount:c?c[1]:max,max,fallen:c?.[2]||0,removed:!!c?.[3],
           building:false,level:1,progress:1,rotation:0,queue:0,training:0,ready:0,treeIndex})
       })
     }else if(grand){
       for(const [id,x,z,w,amount,fallen,removed] of d.grove){
         d.sites.push({id,x,z,w,d:w,kind:'tree',amount,max:resources.tree.stock,fallen,removed:!!removed,
           building:false,level:1,progress:1,rotation:0,queue:0,training:0,ready:0,treeIndex:-1})
       }
     }
     this.groups=d.groups||{};this.formation=d.formation||'square';
     this.stock=d.stock;this.delivered=d.delivered;this.time=d.time;this.units=d.units;this.sites=d.sites;this.nextId=d.nextId;
     this.age=Number.isInteger(d.age)?clamp(d.age,1,maxAge):1;
     for(const s of this.sites){
       if((s.kind==='gold'||s.kind==='rock')&&s.max<mineStock){
         if(s.amount>0&&!s.removed)s.amount+=mineStock-s.max;
         s.max=mineStock
       }
       // Old flocks used a regrowth timer. A depleted animal stays depleted.
       if(s.kind==='sheep'||s.kind==='deer'||s.kind==='berry'){
         s.ready=0;
         if(!s.amount)s.removed=true;
         if(s.kind!=='berry'&&s.amount<s.max&&!s.struck)s.struck=this.time-3
       }
       this.index?.add(s);
       const age=s.enemy?d.duel?.red?.age||1:this.age;
       s.level=s.kind==='hall'?age:Number.isInteger(s.level)?clamp(s.level,1,age):1;
     }
     this.promotions=d.promotions||{};this.restoreResearch(d.research,d.learned);
     if(!huge)this.treeLayout=restoreForest(this.sites);
     if(!this.objects.some(s=>s.kind==='fish'))this.addFish();
     this.paths.reset(this.sites);
     this.restoreRoutes();
     return
   }
   this.add('hall',home.x,home.z,7.7,6.4,true);
   if(grand){
     for(const [x,z] of [[-1.6,4.65],[.05,5.15],[1.6,4.53]])this.spawn('worker',home.x+x,home.z+z);
     this.spawn('scout',home.x+5.15,home.z+3.8);
     for(const [x,z] of [[4,7],[5,7],[6,7],[5,8],[3,9]])this.add('sheep',home.x+x,home.z+z,1,.9);
     for(const [k,x,z] of deposits){
       const w=depositWidth(k);
       this.add(k,x,z,w,w*.94)
     }
   }else{
   this.spawn('worker',-22.6,27.65);this.spawn('worker',-20.95,28.15);this.spawn('worker',-19.4,27.53);
   this.spawn('scout',-15.85,26.8);
   for(const [x,z] of [[-17.34,30.18],[-16.1,30.4],[-14.91,29.81],[-15.7,31.6],[-18.1,31.64]])this.add('sheep',x,z,1,.9);
   for(const [x,z] of [[-29.8,28.4],[-31.4,29.9],[-29.8,30.28],[-31.7,28.3],[13,-6],[26,12],[12,31],[-20,-22],[-23,-21]])this.add('berry',x,z,1.4,1.35);
   for(const [x,z] of [[-12.3,15.1],[-10.7,15.86],[-13.3,16.8],[-23,-15],[19,23],[22,24],[28,-14],[16,-22]])this.add('deer',x,z,1.24,1.14);
   for(const [x,z] of [[-12.4,22],[-10.4,21],[-11.41,19.3],[12,-7],[21,15],[31,22],[25,-15],[18,-26],[-24,-20],[-18,-26],[-34,34]])this.add('gold',x,z,1.86,1.77);
   for(const [x,z] of [[-30.1,18.4],[-31.94,17.36],[-29.6,16.48],[-15,-14],[11,17],[23,22],[26,-23],[15,-31],[-12,4],[-23,-26]])this.add('rock',x,z,2.08,1.91);
   }
   trees.forEach(([x,z,s],i)=>{
     if(!bounds(x,z))return;
     const t=this.add('tree',x,z,trunkWidth*s,trunkWidth*s);t.treeIndex=i;
   });
   this.addFish();
   this.paths.reset(this.sites)
 }
 private restoreRoutes(){
   for(const u of this.units){
     u.rev=0;
     if(u.shelter||vessel(u.role)||u.exitRoute?.length)continue;
     // A save made aboard a retired public ferry resumes on the departure
     // beach. Real passengers keep their transport and its saved orders.
     const old=u as Person & {voyage?:{from:number,z:number}};
     if(old.voyage){
       u.x=old.voyage.from;u.z=old.voyage.z;
       delete old.voyage;this.resetOrders(u)
     }
     // A pre-update save may put a villager between trunks. Do not walk
     // a straight, unchecked first segment from the old blocked position.
     const k=this.paths.free(u,this.team??this.enemy);
     if(k>=0&&cell(u)!==k){u.x=gx(k);u.z=gz(k);u.route=[]}
   }
 }
 private addFish(){for(const {x,z} of shoals())this.add('fish',x,z,1.6,1.6)}
 // Paths are recomputed against current obstacles on the first simulation tick
 // after load. Keep commands, targets and destinations, not a copy of every step.
 snapshotUnits(){
   return huge?this.units.map(u=>u.route.length?{...u,route:[],rev:0}:u):this.units
 }
 save(duel?:object){
   const {stock,delivered,time,sites,nextId,age,research}=this;
   const units=this.snapshotUnits();
   const grove=huge?this.index!.trees.filter(s=>s.removed||s.amount!==s.max).map(s=>[s.treeIndex,s.amount,s.fallen,+s.removed]):grand?sites.filter(b=>b.kind==='tree').map(b=>[b.id,b.x,b.z,b.w,b.amount,b.fallen,+b.removed]):undefined;
   let savedSites=huge?this.objects:grand?sites.filter(b=>b.kind!=='tree'):sites;
   const firstTree=this.index?.trees[0].id;
   // Five maps with two modes share one storage quota. Generated deposits
   // occupy the consecutive IDs just before the trees on both new maps.
   const harvest:number[][]|undefined=forestMap||islands?[]:undefined;
   if(harvest&&firstTree){
     const first=firstTree-deposits.length;
     savedSites=savedSites.filter(s=>{
       if(s.id<first||s.id>=firstTree)return true;
       if(s.amount!==s.max||s.removed||s.ready||s.struck)harvest.push([s.id-first,s.amount,s.ready,s.fallen,+s.removed,s.struck||0]);
       return false
     })
   }
   return JSON.stringify({format:2,civilization:this.civilization,mineStock,world:worldId,firstTree,forestSize:huge?trees.length:undefined,grove,
     harvest,depositCount:harvest?deposits.length:undefined,stock,delivered,time,units,sites:savedSites,
     nextId,age,research,learned:[...this.learned],promotions:this.promotions,duel,groups:this.groups,formation:this.formation})
 }
 level(k:Kind){return k==='hall'?this.age:this.research[k]??baseline(k)}
 get carry(){return capacityPerWorker(2+grade(this.learned,'haul'))}
 get fallow(){return this.learned.has('crop2')?12:20}
 workingOn(id:string){
   return this.structures.find(b=>b.upgrade?.topic===id&&!b.removed&&this.owns(b))
 }
 labFor(t:Topic,preferred?:Site){
   const score=(b:Site)=>(b.upgrade?100:0)+(b===preferred?-10:b.queue);
   return this.workingOn(t.id)||this.buildings.filter(b=>b.kind===t.kind&&b.progress===1).sort((a,b)=>score(a)-score(b))[0]
 }
 topicBlocker(t:Topic,b?:Site){
   if(this.learned.has(t.id))return '已研究';
   if(this.workingOn(t.id))return '研究中';
   if(this.age<t.age)return '需进入'+ages[t.age];
   if(t.requires&&!this.learned.has(t.requires))return '先研究'+byId.get(t.requires)!.title;
   if(!b||b.kind!==t.kind||!b.building||b.removed||!this.owns(b)||b.progress<1)return '需建成'+catalogue[t.kind].title;
   if(b.upgrade)return '建筑忙碌';
   if(t.kind==='smith'&&t.id.includes('Attack')&&this.researchAt('smith'))return '旧锻造项目研究中';
   return this.short(t.cost)
 }
 startTopic(b:Site,id:string){
   const t=byId.get(id);
   if(!t)return false;
   const reason=this.topicBlocker(t,b);
   if(reason){this.tell(reason);return false}
   this.pay(t.cost);
   b.upgrade={cost:t.cost,time:t.time,elapsed:0,topic:id};
   this.tell('开始研究'+t.title);return true
 }
 // Old games used one level for all attack branches and another for transport.
 private inheritLines(){
   for(let i=1;i<this.level('smith');i++)
     for(const family of smithFamilies)this.learned.add(family+'Attack'+i);
   for(let i=1;i<=this.level('academy')-2;i++)this.learned.add('haul'+i)
 }
 private applyResearch(s:Site){
   s.level=this.level(s.kind as Kind);
   s.durability=durability(this.learned,s.kind as Kind);
   if(s.kind==='field'){
     const next=yieldPerHarvest(s.level);
     if(!s.ready)s.amount+=next-s.max;
     s.max=next;
   }
 }
 rank(r:Role){return r==='galley'?grade(this.learned,'fleet'):primary(r)?this.level(trainer[r])-baseline(trainer[r]):this.promotions[r]||0}
 private promote(u:Person){u.rank=this.rank(u.role);if(u.role==='worker'&&this.learned.has('loom1'))u.hpBonus=15}
 studying(r:Role){
   return primary(r)?this.researchAt(trainer[r]):this.buildings.find(b=>b.upgrade?.role===r)
 }
 studyBlocker(b:Site,r:Role){
   if(!b.building||b.kind!==trainer[r]||b.removed||b.progress<1||!this.owns(b))return '需要对应建筑';
   if(primary(r))return this.upgradeBlocker(b);
   const next=nextTier(r,this.rank(r));
   if(!next)return '进阶已完成';
   if(this.studying(r))return '全城正在研究';
   if(b.upgrade)return '这座建筑正在研究';
   if(this.age<next.age)return '需进入'+ages[next.age];
   return this.short(next.cost)
 }
 study(b:Site,r:Role){
   const reason=this.studyBlocker(b,r);
   if(reason){this.tell(reason);return false}
   if(primary(r))return this.startUpgrade(b);
   const plan=nextTier(r,this.rank(r))!;
   this.pay(plan.cost);b.upgrade={cost:plan.cost,time:plan.time,elapsed:0,role:r};
   this.tell('开始研究'+plan.title);return true
 }
 // Old saves used two extra worker types. Use their historical costs only
 // while loading, never as live roles or as part of the multiplayer roster.
 private restoreVillagers(){
   const legacy=(role?:string)=>role==='artisan'||role==='porter';
   const promotions=this.promotions as Partial<Record<'artisan'|'porter',number>>;
   for(const role of ['artisan','porter'] as const){
     const rank=promotions[role]||0;
     if(rank>=1)this.pay([0,60,30,0],-1);
     if(rank>=2)this.pay([0,70,55,0],-1);
     delete promotions[role]
   }
   for(const u of this.units){
     const role:string=u.role;
     if(!legacy(role))continue;
     // Preserve wounds proportionally so a wounded specialist survives conversion.
     const oldMax=(role==='artisan'?52:55)+12*(u.rank||0);
     const newMax=roles.worker.hp+(this.learned.has('loom1')?15:0);
     if(u.damage)u.damage=Math.floor(u.damage*newMax/oldMax);
     u.role='worker'
   }
   // Both sides share the sites array. Refund only the owner's live queues.
   for(const b of this.structures){
     if(b.kind!=='hall'||!this.owns(b))continue;
     if(legacy(b.upgrade?.role)){
       if(b.removed)delete b.upgrade;
       else this.cancelUpgrade(b)
     }
     if(!b.line)continue;
     for(let i=0;i<b.line.length;i++){
       const role:string=b.line[i];
       if(!legacy(role))continue;
       if(!b.removed)this.pay([10,role==='artisan'?25:15,0,0],-1);
       b.line[i]='worker'
     }
   }
 }
 private restoreResearch(saved?:Partial<Record<Kind,number>>,learned?:string[]){
   if(Array.isArray(learned))for(const id of learned)if(byId.has(id))this.learned.add(id);
   const own=this.buildings;
   // Local upgrades from early builds become shared discoveries. Keep the best one.
   for(const k of Object.keys(catalogue) as Kind[]){
     if(k==='hall')continue;
     const high=Math.max(baseline(k),saved?.[k]||0,...own.filter(b=>b.kind===k).map(b=>b.level));
     if(high>baseline(k))this.research[k]=Math.min(this.age,high)
   }
   this.inheritLines();
   this.restoreVillagers();
   // Refuse to overwrite a save when an author has removed or renamed a unit.
   for(const u of this.units){
     if(!Object.prototype.hasOwnProperty.call(roles,u.role))throw Error('Unavailable unit: '+u.role);
     this.promote(u)
   }
   for(const b of own)if(b.line?.some(r=>!this.permits(r)))throw Error('Unavailable queued unit');
   const pending=new Set<string>();
   for(const b of own){
     // Earlier land queues kept receipts for units that had already spawned.
     if(b.paid&&b.paid.length>b.queue)b.paid.splice(0,b.paid.length-b.queue);
     if(b.upgrade&&!b.upgrade.toGate){
       const job=b.upgrade;
       // Training stores a fraction. Age projects store seconds, so rescale
       // legacy saves once while preserving progress and the paid cost.
       if(b.kind==='hall'&&!job.topic&&!job.role){
         const plan=upgradePlan(b);
         if(plan&&job.time>0&&job.time!==plan.time){
           job.elapsed=job.elapsed/job.time*plan.time;job.time=plan.time
         }
       }
       // Finish already paid transport at the original building. Future work goes to the hall.
       if(!job.topic&&!job.role&&b.kind==='academy')job.topic='haul'+(b.level-1);
       const key=job.topic?'topic:'+job.topic:job.role?'unit:'+job.role:'building:'+b.kind;
       const stale=job.topic?!byId.has(job.topic)||this.learned.has(job.topic):
         !job.role&&b.level<this.level(b.kind as Kind);
       if(stale||pending.has(key))this.cancelUpgrade(b);
       else pending.add(key)
     }
     this.applyResearch(b)
   }
 }
 add(kind:Site['kind'],x:number,z:number,w:number,d:number,building=false){
   const src=resources[kind as Source];
   const s:Site={id:this.nextId++,kind,x,z,w,d,building,level:kind==='hall'?this.age:1,amount:src?.stock||0,max:src?.stock||0,progress:1,rotation:0,queue:0,training:0,ready:0,fallen:0,treeIndex:-1,removed:false};
   if(building){if(this.owner!==undefined){s.owner=this.owner;s.team=this.team}if(this.enemy)s.enemy=true;this.applyResearch(s)}
   this.sites.push(s);this.index?.add(s);return s;
 }
 spawn(role:Role,x:number,z:number){
   const u:Person={id:this.nextId++,x,z,role,angle:.47,job:'idle',moving:false,target:0,resume:0,good:-1,load:0,work:0,route:[],destination:null,stride:0,rev:0};
   if(this.owner!==undefined){u.owner=this.owner;u.team=this.team}
   if(this.enemy)u.enemy=true;
   this.promote(u);this.units.push(u);return u
 }
 private lookup(id:number){return this.index?this.index.byId.get(id):this.sites.find(s=>s.id===id)}
 site(id:number){const s=this.lookup(id);return s?.removed?undefined:s}
 get buildings(){return this.structures.filter(s=>s.building&&!s.removed&&this.owns(s))}
 get capacity(){return Math.min(200,this.buildings.reduce((n,s)=>n+(s.progress<1?0:housing(s.kind,s.level)),0))}
 get reserved(){return this.buildings.reduce((n,b)=>n+b.queue,0)}
 short(c:readonly number[]){const i=c.findIndex((a,i)=>a>this.stock[i]);return i<0?'':names[i]+'不足，还差 '+(c[i]-this.stock[i])}
 pay(c:readonly number[],factor=1){c.forEach((n,i)=>this.stock[i]-=Math.round(n*factor))}
 researchAt(kind:Site['kind']){return this.structures.find(s=>s.kind===kind&&!s.removed&&s.upgrade&&!s.upgrade.toGate&&!s.upgrade.role&&!s.upgrade.topic&&this.owns(s))}
 get advancing(){return this.researchAt('hall')}
 upgradeBlocker(s:Site){
   if(!this.owns(s)||!s.building||s.progress<1||s.removed)return '请先完成建造';
   if(s.upgrade?.toGate)return '正在改建城门';
   if(s.upgrade?.topic)return '这座建筑正在研究科技';
   if(s.upgrade?.role)return '这座建筑正在研究其他兵种';
   if(this.researchAt(s.kind))return s.kind==='hall'?'正在推进时代':'全城正在研究这项科技';
   const plan=upgradePlan(s);
   if(!plan)return s.kind==='hall'?'已达帝国时代':'此类科技已全部研究';
   if(s.kind==='hall'){
     const unmet=requirement(this.age,this.buildings);
     if(unmet)return unmet;
   }else if(s.level>=this.age)return '需进入'+ages[s.level+1];
   return this.short(plan.cost)
 }
 startUpgrade(s:Site){
   const reason=this.upgradeBlocker(s);
   if(reason){this.tell(reason);return false}
   const plan=upgradePlan(s)!;
   this.pay(plan.cost);
   s.upgrade={...plan,elapsed:0};
   this.tell(s.kind==='hall'?'开始迈向'+ages[this.age+1]:'开始研究'+discovery(s.kind as Kind,s.level+1));
   return true
 }
 cancelUpgrade(s:Site){
   if(!s.upgrade||!this.owns(s))return false;
   this.pay(s.upgrade.cost,-1);
   delete s.upgrade;this.tell('已取消，物资已退回');
   return true
 }
 toggleGate(s:Site){
   if(s.kind!=='gate'||s.removed||s.progress!==1||!this.owns(s))return false;
   s.locked=!s.locked;
   this.paths.buildings(this.structures);
   if(s.locked)this.clearFootprint(s);
   this.tell(s.locked?'城门已锁死 · 禁止所有单位通行':'城门已开放 · 仅允许友方通行');
   return true
 }
 // A unit can be standing on a plan or in a doorway as it closes. Move
 // occupants to the nearest free cell before revalidating their orders.
 private clearFootprint(s:Site){
   for(const side of this.players??[this,this.rival]){
     if(!side)continue;
     const grid=this.paths.grid(side.team??side.enemy);
     for(const u of side.units){
       if(u.shelter||vessel(u.role)||dist(u,s)>4||!grid[cell(u)])continue;
       const k=this.paths.free(u,side.team??side.enemy);
       if(k>=0){u.x=gx(k);u.z=gz(k);u.rev=0}
     }
   }
 }
 private upgradeStep(s:Site,dt:number){
   const job=s.upgrade!;
   job.elapsed+=dt;
   if(job.elapsed+1e-8<job.time)return;
   delete s.upgrade;
   // Only saves made before gates became worker-built can contain this job.
   if(job.toGate){
     const loss=(s.damage||0)/buildingHealth(s);
     s.kind='gate';s.locked=false;this.applyResearch(s);
     if(loss)s.damage=Math.floor(loss*buildingHealth(s));
     this.paths.buildings(this.structures);this.tell('城门已建成 · 允许友方通行');return
   }
   if(job.topic){
     const t=byId.get(job.topic)!;
     this.learned.add(t.id);
     if(t.id==='loom1'||t.id.startsWith('fleet'))for(const u of this.units)this.promote(u);
     if(t.id.startsWith('masonry'))for(const b of this.buildings)this.applyResearch(b);
     if(t.id==='crop2')for(const field of this.buildings){
       if(field.kind==='field'&&field.ready)field.ready=Math.max(this.time,field.ready-8)
     }
     this.tell(t.title+'研究完成 · 全城生效');return
   }
   if(job.role){
     const r=job.role;this.promotions[r]=this.rank(r)+1;
     for(const u of this.units)if(u.role===r)this.promote(u);
     this.tell(roleTitle(r,this.rank(r))+'研究完成 · 全城生效');return
   }
   if(s.kind==='hall'){
     this.age++;
     for(const b of this.buildings)if(b.kind==='hall')b.level=this.age;
     this.tell('已进入'+ages[this.age]+' · '+unlocks[this.age]);
   }else{
     const k=s.kind as Kind;
     this.research[k]=s.level+1;
     if(k==='smith')this.inheritLines();
     for(const b of this.buildings)if(b.kind===k)this.applyResearch(b);
     for(const u of this.units)if(trainer[u.role]===k)this.promote(u);
     this.tell(discovery(k,s.level)+'研究完成 · 全城生效')
   }
 }
 trade(s:Site,index:number,buy:boolean){
   if(s.kind!=='market'||s.removed||s.progress<1||!this.owns(s)||![0,1,3].includes(index))return false;
   const from=buy?2:index,to=buy?index:2;
   if(this.stock[from]<50){this.tell(names[from]+'不足 50');return false}
   const gain=exchangeRate(s.level);
   this.stock[from]-=50;this.stock[to]+=gain;
   this.tell('交易完成 · +'+gain+' '+names[to]);return true
 }
 troop(b:Site):Role{return b.line?.[0]||roster(b.kind)||'guard'}
 fee(role:Role):Goods{
   const cost=discount(this.pack,roles[role].family,roles[role].cost);
   return vessel(role)&&this.learned.has('shipwright1')?[cost[0],Math.round(cost[1]*.8),cost[2],cost[3]]:cost
 }
 duration(b:Site,role=this.troop(b)){
   return this.productionTime(role,b?.serial===true&&this.troop(b)===role)
 }
 // Quote the *next* queue slot separately from the job already in progress.
 nextDuration(b:Site|undefined,role:Role){
   return this.productionTime(role,!!b?.queue&&b.line?.[b.queue-1]===role)
 }
 private productionTime(role:Role,repeat:boolean){
   const base=trainingSeconds(role,this.rank(role),this.learned.has('shipwright1'));
   const rule=repeat&&this.serialFor(role);
   return rule?Math.round(base*rule.timePercent/10)/10:base
 }
 private completed(s:Site,role:Role){
   s.queue--;s.line?.shift();s.paid?.shift();s.training=0;
   // Only a real launch/spawn can pass the bonus down the line.
   if(s.queue&&s.line?.[0]===role&&this.serialFor(role))s.serial=true;
   else delete s.serial
 }
 recruit(b:Site,requested?:Role,batch=false){
   const kind=requested||roster(b.kind);
   if(!kind||!this.permits(kind)||trainer[kind]!==b.kind||this.age<roles[kind].age||b.progress<1||b.removed||!this.owns(b))return false;
   const fee=this.fee(kind);
   const room=this.capacity-this.units.length-this.reserved;
   for(let i=0;i<(batch?5:1);i++){
     const err=i>=room?'人口已满，先建住宅':b.queue>=5?'训练队列已满':this.short(fee);
     if(err){this.tell(err);return i>0}
     b.line??=Array(b.queue).fill(this.troop(b));
     this.pay(fee);b.line.push(kind);
     if(b.kind==='dock'||this.pack)(b.paid??=[]).push(fee);
     b.queue++
   }
   return true
 }
 undoTraining(s:Site){
   if(!s.queue||!this.owns(s))return;
   const role=s.line?.pop()||this.troop(s);this.pay(s.paid?.pop()||roles[role].cost,-1);
   if(!--s.queue){s.training=0;delete s.serial}
   this.tell(s.kind==='dock'?'已取消一艘船，费用已退回':'已取消一名训练，费用已退回')
 }


 buildingBlocker(k:Kind){
   const age=k==='hall'?3:requiredAge(k),need=prerequisites[k];
   if(this.age<age)return ages[age]+'开放'+catalogue[k].title;
   if(need&&!this.buildings.some(s=>s.kind===need&&s.progress===1))return '需先建成'+catalogue[need].title;
   return ''
 }
 // Resolve against actual occupied cells, including short and oblique panels.
 // At a shared post prefer the nearest section, never an adjacent empty cell.
 private gatePlot(p:Point){
   const i=tile(p.x),j=tile(p.z);
   let wall:Site|undefined,best=Infinity;
   if(Number.isFinite(i)&&Number.isFinite(j)&&Math.abs(p.x)<=boundary&&Math.abs(p.z)<=boundary){
     for(const s of this.nearby(p,4)){
       if(s.removed||!this.owns(s)||!barrier(s.kind)||!s.building||Math.abs(s.x-p.x)>4||Math.abs(s.z-p.z)>4)continue;
       const d=dist(s,p);
       if(d>=best||!covers(footprint(s),i,j))continue;
       best=d;wall=s
     }
   }
   let reason=this.buildingBlocker('gate');
   if(!reason){
     if(!wall)reason='请选择己方已建成的木墙或石墙';
     else if(!isWall(wall.kind))reason='这里已有城门';
     else if(wall.progress!==1)reason='请先完成这段城墙';
     else if(wall.upgrade)reason='这段城墙正在施工或研究';
     else reason=this.short(catalogue.gate.cost)
   }
   const {x,z,w,d,rotation,span}=wall??{...snap(p),...panelSize,rotation:0,span:undefined};
   const plot=footprint({kind:'gate',x,z,w,d,rotation,span});
   return {x,z,w,d,rotation,span,plot,reason,wall}
 }
 camp(b:Site){
   return !!this.traits.relocate?.kinds.some(k=>k===b.kind)&&this.owns(b)&&b.building
 }
 private campCrew(b:Site){
   return this.units.filter(u=>u.role==='worker'&&!u.shelter&&!u.boarding&&this.owns(u)&&
     (u.job==='idle'||u.job==='collect'||u.job==='store')&&gap(u,b)<=this.traits.relocate!.radius)
     .sort((a,c)=>Number(a.job!=='idle')-Number(c.job!=='idle')||gap(a,b)-gap(c,b)||a.id-c.id)
 }
 campBlocker(b:Site){
   if(!this.camp(b)||b.removed||b.progress!==1||b!==this.site(b.id))return '请选本势力可迁移的己方完工营地';
   if(b.damage||b.upgrade||b.queue)return '先修复营地并完成研究';
   if(!this.campCrew(b).length)return '请让空闲或采集中的村民靠近营地';
   return this.short(this.campCost)
 }
 relocate(b:Site,x:number,z:number,rot:number){
   if(!this.camp(b)){this.tell('请选本势力可迁移的己方完工营地');return}
   const k=b.kind as Kind,plan=this.placement(k,x,z,rot,b);
   if(plan.reason){this.tell(plan.reason);return}
   // Keep a real builder on the correct side of walls and sea. Retire the
   // original only if a path to the new foundation can actually be assigned.
   const worker=this.campCrew(b).find(u=>this.paths.path(u,b,b));
   if(!worker){this.tell('村民走不到这块地');return}
   b.removed=true;
   const result=this.construct(k,[plan],rot,[worker],false,undefined,true)?.[0];
   if(!result){b.removed=false;this.paths.buildings(this.structures);return}
   // Haulers already returning to the old depot keep their cargo and job.
   for(const u of this.units)if(u.target===b.id&&u.job==='store')this.deposit(u,u.resume);
   return result
 }
 // Site searches for computer players prefer empty plots so they do not
 // repeatedly displace their own economy or a teammate's formation.
 vacant(k:Kind,x:number,z:number){
   const p=this.placement(k,x,z,0);
   return !p.reason&&!(this.players??[this]).some(s=>s.units.some(u=>!u.shelter&&covers(p.plot,tile(u.x),tile(u.z))))
 }
 placement(k:Kind,x:number,z:number,rot:number,from?:Site){
   if(k==='gate')return this.gatePlot({x,z});
   const test=this.checkPlot(k,snap({x,z}),rot,from?this.campCost:catalogue[k].cost);
   if(from)test.reason=(from.kind===k?this.campBlocker(from):'营地类型不符')||test.reason;
   return {...test,rotation:rot,span:undefined,wall:undefined}
 }
 private checkPlot(k:Kind,{x,z,span}:Panel,rot:number,cost:readonly number[]=catalogue[k].cost){
   const spec=catalogue[k],{w,d}=oriented(span??spec.w,spec.d,rot);
   const plot=footprint({kind:k,x,z,w,d,rotation:rot,span});
   let reason=this.buildingBlocker(k)||this.short(cost);
   if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(rot)||
     Math.abs(x)+w/2>buildEdge||Math.abs(z)+d/2>buildEdge)
     return {x,z,w,d,plot,reason:'超出可建设范围'};
   if(!reason&&k==='dock'&&(!dockShore(x,z)||bridges.some(m=>Math.abs(z-m)<5&&Math.abs(x-river(m))<10)))reason='请将船坞中心放在岸线上，避开桥梁';
   if(!reason&&k!=='dock'){
     const y=land(x,z);
     eachCell(plot,(i,j)=>{
       if(reason)return;
       const a=world(i),b=world(j),coast=bank(a,b);
       if(islands&&coast<1.16)reason='海面上不可建设';
       else if(coast<1.16||bridges.some(m=>Math.abs(b-m)<2.1&&Math.abs(a-river(m))<6.8))reason='河道和桥梁上不可建设';
       else if(Math.abs(land(a,b)-y)>.82)reason='地面起伏太大'
     })
   }
   if(!reason&&this.nearby({x,z},14).some(s=>{
     if(s.removed||Math.abs(x-s.x)>14||Math.abs(z-s.z)>14||!overlaps(plot,footprint(s)))return false;
     return !(barrier(k)&&barrier(s.kind))||panelsIntersect(x-s.x,z-s.z,rot,s.rotation,span,s.span)
   }))reason='与建筑或资源重叠';
   if(!reason&&!barrier(k)){
     for(const side of this.players??[this.rival]){
       if(!side||side===this||this.friendlyTo?.(side))continue;
       if(side.units.some(u=>!u.shelter&&covers(plot,tile(u.x),tile(u.z)))){reason='敌方单位占据此处';break}
     }
   }
   return {x,z,w,d,plot,reason}
 }
 wallPlan(k:Wall,start:Point,end:Point,rotation:number,visible?:(p:Point)=>boolean){
   const spec=catalogue[k],a=snap(start),b=snap(end),line=wallLine(a,b,rotation);
   const fit=fitWoodlines(a,b,line,this,visible);
   const {points,rot}=fit??line;
   let reason='';
   const sites=[],plots=[],valid:boolean[]=[];
   for(const p of points){
     const test=this.checkPlot(k,p,rot);
     const error=visible&&!visible(p)?'需在己方视野内建造':test.reason||this.short(spec.cost.map(n=>n*(sites.length+1)));
     plots.push(test.plot);valid.push(!error);
     if(error){reason||=error;continue}
     sites.push({...p,w:test.w,d:test.d})
   }
   if(fit&&!points.length)reason='墙线已被树林或城墙占满';
   return {points,rot,sites,plots,valid,reason,fitted:!!fit,cost:spec.cost.map(n=>n*sites.length)}
 }
 build(k:Kind,x:number,z:number,rot:number,party:Person[],append=false){
   const plan=this.placement(k,x,z,rot);
   if(plan.reason){this.tell(plan.reason);return}
   return this.construct(k,[plan],plan.rotation,party,append,plan.wall)?.[0]
 }
 buildWall(k:Wall,start:Point,end:Point,rot:number,party:Person[],append=false,visible?:(p:Point)=>boolean){
   if(!isWall(k)){this.tell('只能拖放木墙或石墙');return}
   const plan=this.wallPlan(k,start,end,rot,visible);
   if(!plan.sites.length){this.tell(plan.reason);return}
   return this.construct(k,plan.sites,plan.rot,party,append)
 }
 // Search only the future footprint and its first free neighbours, before
 // rasterising. Never pull a unit through a tree, wall or closed gate.
 private departures(plot:Plot){
   const routes=new Map<Person,number[]>(),taken=new Set<number>();
   for(const side of this.players??[this]){
     if(side!==this&&!this.friendlyTo?.(side))continue;
     const grid=this.paths.grid(side.team??side.enemy);
     for(const u of side.units){
       if(u.shelter)continue;
       // Adjacent orders can land in the same turn. Extend any earlier exit.
       const start=u.exitRoute?.[0]??cell(u);
       if(!covers(plot,tile(gx(start)),tile(gz(start))))continue;
       const boat=vessel(u.role),queue=[start],prev=new Map([[start,start]]);
       let end=-1;
       search:for(let i=0;i<queue.length;i++){
         const k=queue[i];
         for(const a of [k-1,k+1,k-N,k+N]){
           if(prev.has(a)||(boat?!water(gx(a),gz(a)):grid[a]||this.paths.base[a]))continue;
           prev.set(a,k);
           if(covers(plot,tile(gx(a)),tile(gz(a))))queue.push(a);
           else if(!taken.has(a)){end=a;break search}
           else if(end<0)end=a
         }
       }
       if(end<0)return;
       taken.add(end);
       const route:number[]=[];
       for(let a=end;a!==start;a=prev.get(a)!)route.push(a);
       routes.set(u,route.concat(u.exitRoute||[]))
     }
   }
   return routes
 }
 private construct(k:Kind,sites:(Panel & {w:number,d:number})[],rot:number,party:Person[],append:boolean,wall?:Site,migrated=false){
   const workers=party.filter(u=>builder(u.role)&&!u.shelter&&this.owns(u));
   if(!workers.length){this.tell('请先选择村民');return}
   // Reserve each footprint and price independently. Plans leave both grids open.
   const batch:Site[]=[];
   for(const {x,z,w,d,span} of sites){
     const exits=barrier(k)?undefined:this.departures(footprint({kind:k,x,z,w,d,rotation:rot}));
     if(!barrier(k)&&!exits){this.tell('周围没有可让行的位置');return}
     const b=this.add(k,x,z,w,d,true);
     if(span!==undefined)b.span=span;
     b.rotation=rot;b.progress=0;if(migrated){b.migrated=true;b.campWood=this.campCost[1]}
     // The old wall remains the physical barrier until the gate opens.
     // Only retire its ID after a builder can reach the new foundation.
     if(wall&&isWall(wall.kind)){
       b.gateBase={id:wall.id,kind:wall.kind,hp:buildingHealth(wall)};
       b.damage=wall.damage
     }
     if(!planned(b)&&!wall)this.paths.buildings(this.structures);
     if(workers.some(u=>{
       const end=exits?.get(u)?.[0]??u.exitRoute?.[0];
       return this.paths.path(end===undefined?u:{...u,x:gx(end),z:gz(end)},b,b)
     })){
       if(wall)wall.removed=true;
       if(exits)for(const [u,route] of exits)u.exitRoute=route;
       batch.push(b);continue
     }
     this.sites.pop();this.index?.undoBuilding(b);this.nextId--;
     if(!planned(b)&&!wall)this.paths.buildings(this.structures)
   }
   if(!batch.length){this.tell('村民走不到这块地');return}
   this.pay(migrated?this.campCost:catalogue[k].cost,batch.length);
   for(const u of workers){
     const queue=append&&u.job==='build';
     if(!queue){this.resetOrders(u);this.task(u,'build',batch[0])}
     for(let i=queue?0:1;i<batch.length;i++){
       const b=batch[i];
       (u.orders??=[]).push({x:b.x,z:b.z,mode:'move',site:b.id,construction:true})
     }
   }
   return batch
 }
 cancel(b:Site){
   if(!b.building||!this.owns(b)||b.removed||b.progress===1)return;
   // Pre-pack relocation sites always cost 20 wood.
   this.pay(b.migrated?[0,b.campWood??20,0,0]:catalogue[b.kind as Kind].cost,-1);
   if(b.gateBase){
     const original=this.lookup(b.gateBase.id);
     if(original&&original.removed&&original.kind===b.gateBase.kind&&this.owns(original)){
       original.removed=false;this.applyResearch(original);
       original.damage=Math.floor((b.damage||0)*buildingHealth(original)/b.gateBase.hp)
     }
   }
   b.removed=true;if(!planned(b))this.paths.buildings(this.structures);
   for(const u of this.units){
     if(u.target===b.id)this.stop(u);
     if(u.orders)u.orders=u.orders.filter(o=>o.site!==b.id)
   }
   this.tell('工地已撤销，材料已退回')
 }
 // Orders for the private fleet share the land command queue and population.
 private sail(u:Person,p:Point,job:Job='move',target=0){
   const path=channels().path(u,p,job==='store'||job==='trade');
   if(!path)return false;
   u.job=job;u.destination={x:p.x,z:p.z};u.route=path;u.target=target;
   u.moving=path.length>0;u.rev=1;u.work=0;
   return true
 }
 private fish(u:Person,preferred?:Site){
   const nodes=preferred?[preferred]:this.objects.filter(b=>b.kind==='fish'&&isSource(b)).sort((a,b)=>dist(u,a)-dist(u,b));
   for(const s of nodes)if(s.kind==='fish'&&isSource(s)&&this.sail(u,s,'collect',s.id))return true;
   return false
 }
 private returnCatch(u:Person){
   const docks=this.buildings.filter(s=>s.kind==='dock'&&s.progress===1).sort((a,b)=>dist(u,a)-dist(u,b));
   for(const s of docks)if(this.sail(u,s,'store',s.id))return true;
   this.stop(u);this.tell('渔船找不到可达的船坞');return false
 }
 private seaTrade(u:Person,end?:Site){
   const docks=this.buildings.filter(s=>s.kind==='dock'&&s.progress===1).sort((a,b)=>dist(u,a)-dist(u,b));
   const origin=docks.find(s=>s!==end&&channels().path(u,s,true));
   if(!origin)return false;
   for(const b of end?[end]:docks.reverse()){
     if(b===origin||!docks.includes(b)||!this.sail(u,b,'trade',b.id))continue;
     u.originMarket=origin.id;u.tradeHub=b.id;u.leg=dist(u,origin)<6;
     return true
   }
   return false
 }
 private shipOrder(u:Person,o:Order,s?:Site){
   if(u.role==='fishing'){
     if(s?.kind==='fish')return u.load>=this.capacityOf(u)?this.returnCatch(u):this.fish(u,s);
     if(s?.kind==='dock'&&u.load)return this.sail(u,s,'store',s.id)
   }
   if(u.role==='trader'&&s?.kind==='dock')return this.seaTrade(u,s);
   if(u.role==='transport'&&bank(o.x,o.z)>=-.25){
     if(!this.sail(u,o))return false;
     u.landPassengers=this.garrison(u).length>0;return true
   }
   return this.sail(u,o)
 }
 board(group:Person[],boat:Person){
   if(boat.role!=='transport'||!this.units.includes(boat))return 0;
   if(boat.moving){this.tell('等运输船停靠后再登船');return 0}
   const k=this.paths.free(boat,this.team??this.enemy);
   if(k<0||dist(boat,{x:gx(k),z:gz(k)})>4.75){this.tell('先让运输船驶近岸边');return 0}
   let n=0,left=10-this.garrison(boat).length;
   for(const u of group){
     if(u.shelter||vessel(u.role)||!this.units.includes(u)||left<=0)continue;
     this.resetOrders(u);
     if(this.task(u,'move',{x:gx(k),z:gz(k)})){u.boarding=boat.id;left--;n++}
   }
   this.tell(n?'正在登船 · '+n+' 人':'没有空位或无法登船');return n
 }
 unload(boat:Person){
   const k=this.paths.free(boat,this.team??this.enemy);
   if(k<0||dist(boat,{x:gx(k),z:gz(k)})>4.75){this.tell('靠岸后才能卸载');return false}
   for(const u of this.garrison(boat)){
     u.x=gx(k);u.z=gz(k);delete u.shelter
   }
   return true
 }
 private navigation(u:Person,dt:number){
   if(u.job==='idle'){
     if(u.orders?.length)this.begin(u,u.orders.shift()!);
     return
   }
   const s=this.site(u.target);
   if(u.target&&!s){
     if(u.role==='fishing'&&u.load){this.returnCatch(u);return}
     this.stop(u);if(u.role==='fishing'&&!u.orders?.length)this.fish(u);return
   }
   if(!u.rev&&u.destination){
     const work=u.work;
     if(!this.sail(u,u.destination,u.job,u.target)){this.stop(u);return}
     u.work=work
   }
   if(u.route.length){
     const k=u.route[u.route.length-1],dx=gx(k)-u.x,dz=gz(k)-u.z,d=Math.hypot(dx,dz),step=roles[u.role].speed*dt;
     const turn=Math.atan2(dx,dz)-u.angle;
     u.angle+=clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-dt*3,dt*3);
     if(d<=step){u.x=gx(k);u.z=gz(k);u.route.pop()}
     else{u.x+=step*dx/d;u.z+=step*dz/d}
     u.moving=true;return
   }
   u.moving=false;
   if(u.job==='collect'&&s?.kind==='fish'){
     u.work+=dt*(2+.2*grade(this.learned,'fish'));
     if(u.work>=1){u.work--;s.amount--;u.good=0;u.load++;
       if(!s.amount){s.removed=true;this.paths.rev++}
       if(u.load>=this.capacityOf(u)||!s.amount){u.resume=s.id;this.returnCatch(u)}
     }
     return
   }
   if(u.job==='store'&&s?.kind==='dock'){
     const next=this.site(u.resume);
     this.stock[0]+=u.load;this.delivered[0]+=u.load;this.income(s,0,u.load);
     u.load=0;u.good=-1;this.stop(u);
     if(!u.orders?.length&&(!next||!this.fish(u,next)))this.fish(u);
     return
   }
   if(u.job==='trade'&&s){
     const next=this.site(s.id===u.originMarket?u.tradeHub!:u.originMarket!);
     if(next&&u.leg){
       const gold=4+Math.floor(dist(s,next)/6);
       this.stock[2]+=gold;this.delivered[2]+=gold;this.income(s,2,gold)
     }
     if(!u.orders?.length&&next&&this.sail(u,next,'trade',next.id)){u.leg=true;return}
   }
   if(u.landPassengers)this.unload(u);
   this.stop(u)
 }
 stop(u:Person){
   delete u.boarding;delete u.landPassengers;
   u.route=[];u.job='idle';u.target=0;u.destination=null;u.moving=false;u.work=0;u.resume=0
 }
 task(u:Person,job:Job,p:Point|Site,resume=0){
   if(vessel(u.role))return this.sail(u,p);
   const s='kind' in p?p:undefined;
   const end=u.exitRoute?.[0];
   const route=this.paths.path(end===undefined?u:{...u,x:gx(end),z:gz(end)},p,s,this.units);
   if(!route)return false;
   u.job=job;u.target=s?.id||0;u.destination={x:p.x,z:p.z};u.resume=resume;u.route=route;
   u.work=0;u.rev=this.paths.rev;u.moving=route.length>0;return true
 }
 deposit(u:Person,resume=0){
   if(!u.load)return false;
   if(u.role==='fishing')return this.returnCatch(u);
   const choices=this.buildings.filter(b=>accepts(b,u.good)).sort((a,b)=>gap(u,a)-gap(u,b));
   for(const s of choices)if(this.task(u,'store',s,resume))return true;
   this.stop(u);this.tell('没有可到达的仓库');return false
 }
 collect(u:Person,s:Site){
   if(!canGather(u,s)||!isSource(s)||s.building&&!this.owns(s))return false;
   if(s.kind==='fish')return this.fish(u,s);
   const good=resources[s.kind as Source].good;
   if(u.load&&(u.good!==good||u.load>=this.capacityOf(u)))return this.deposit(u,s.id);
   const target=s.kind==='tree'?this.paths.woodline(u,s):s;
   return !!target&&this.task(u,'collect',target)
 }
 capacityOf(u:Person){return u.role==='fishing'?15+grade(this.learned,'fish')*5:this.carry}
 private tradeRoute(u:Person,endpoint:Site){
   const buildings=this.buildings.filter(b=>b.progress===1);
   const match=(k:Kind)=>endpoint.kind===k?endpoint:buildings.filter(b=>b.kind===k)
     .sort((a,b)=>dist(b,endpoint)-dist(a,endpoint))[0];
   const market=match('market'),hall=match('hall');
   if(!hall||!market||endpoint.progress<1){this.tell('商队需要已建成的集市与城镇中心');return false}
   u.originMarket=market.id;u.tradeHub=hall.id;
   return this.task(u,'trade',market)
 }
 resetOrders(u:Person){
   this.stop(u);delete u.escort;delete u.originMarket;delete u.tradeHub;delete u.command;delete u.march;delete u.origin;delete u.orders;delete u.hold;delete u.chasing
 }
 escort(group:Person[],leader:Person){
   if(!this.units.includes(leader)||leader.shelter||roles[leader.role].family==='support')return false;
   const followers=group.filter(u=>roles[u.role].family==='support'&&!u.shelter&&this.owns(u));
   for(const u of followers){this.resetOrders(u);u.escort=leader.id}
   return followers.length>0
 }
 garrison(s:Site|Person){return this.units.filter(u=>u.shelter===s.id)}
 release(s:Site){
   for(const [i,u] of this.garrison(s).entries()){
     for(let j=0;j<32;j++){
       const a=(i+j)*Math.PI/6,r=1+Math.floor(j/12);
       const k=this.paths.free({x:s.x+Math.sin(a)*(s.w/2+r),z:s.z+Math.cos(a)*(s.d/2+r)},this.team??this.enemy);
       if(k<0||j<31&&this.units.some(t=>!t.shelter&&sq(t.x-gx(k))+sq(t.z-gz(k))<.72))continue;
       u.x=gx(k);u.z=gz(k);delete u.shelter;break
     }
   }
 }
 private begin(u:Person,o:Order){
   const s=o.site?this.site(o.site):undefined;
   if(o.site&&!s)return false;
   if(vessel(u.role))return this.shipOrder(u,o,s);
   if(o.mode==='enter'){
     if(!s||!slots(s)||wheeled(u.role)||this.garrison(s).length>=slots(s))return false;
     return this.task(u,'enter',s)
   }
   if(s){
     if(u.role==='merchant'&&(s.kind==='market'||s.kind==='hall'))return this.tradeRoute(u,s);
     if(builder(u.role)&&s.progress<1)return this.task(u,'build',s);
     if(builder(u.role)&&s.building&&s.damage)return this.task(u,'repair',s);
     if(canGather(u,s)&&isSource(s))return this.collect(u,s);
     if(u.load&&accepts(s,u.good))return this.task(u,'store',s);
     return this.task(u,'move',s)
   }
   if(!this.task(u,'move',o))return false;
   if(o.mode!=='move'){
     u.march=o;
     if(o.mode==='patrol')u.origin={x:u.x,z:u.z}
   }
   return true
 }
 groupAction(op:'hold'|'stop'|'deposit'|'unload',g:Person[]){
   for(const u of g){
     if(op==='unload'){if(u.role==='transport')this.unload(u);continue}
     if(op==='deposit'&&!u.load)continue
     this.resetOrders(u)
     if(op==='hold')u.hold=true
     if(op==='deposit')this.deposit(u)
   }
 }
 setRally(b:Site,p:Point){b.rally={x:p.x,z:p.z}}
 setFormation(shape:Formation){this.formation=shape}
 orders(group:Person[],p:Point,s?:Site,mode:Mode='move',append=false){
   group=group.filter(u=>!u.shelter&&this.owns(u));
   if(!group.length||s?.building&&!this.owns(s))return 0;
   if(islands){
     const deep=!s&&bank(p.x,p.z)<-3;
     group=group.filter(u=>vessel(u.role)||!deep&&!this.paths.across(u,s??p));
     if(!group.length){this.tell('跨海需要运输船，请先在岸边建造船坞');return 0}
   }
   const cols=this.formation==='column'?1:this.formation==='line'?Math.min(10,group.length):Math.ceil(Math.sqrt(group.length));
   const rows=Math.ceil(group.length/cols);
   const dx=p.x-group.reduce((a,u)=>a+u.x,0)/group.length,dz=p.z-group.reduce((a,u)=>a+u.z,0)/group.length;
   const theta=Math.atan2(dx,dz),sin=Math.sin(theta),cos=Math.cos(theta);
   group.sort((a,b)=>(a.x-b.x)*cos-(a.z-b.z)*sin);
   let placed=0;
   for(const [i,u] of group.entries()){
     const x=(i%cols-(cols-1)/2)*1.2,z=(Math.floor(i/cols)-(rows-1)/2)*1.25;
     const o:Order=vessel(u.role)?{mode,site:s?.id,x:p.x,z:p.z}:{mode,site:s?.id,x:p.x+x*cos+z*sin,z:p.z-x*sin+z*cos};
     if(append&&(u.job!=='idle'||u.command||u.orders?.length)){
       if(builder(u.role)&&s?.building&&s.progress<1&&mode==='move')o.construction=true;
       if((u.orders??=[]).length<20){u.orders.push(o);placed++}
       continue
     }
     this.resetOrders(u);
     if(this.begin(u,o))placed++
   }
   if(placed!==group.length)this.tell(mode==='enter'?'请选择有空位的己方主城、哨站或城堡':placed?'部分单位无法到达':'无法到达目标');
   return placed
 }
 // Yield space at a shared destination without pushing units through a wall.
 private separate(){
   const buckets=new Map<number,Person[]>(),grid=this.paths.grid(this.team??this.enemy);
   for(const u of this.units){
     if(u.shelter||u.moving)continue;
     const boat=vessel(u.role),space=boat?3.4:1;
     const boarding=u.role==='transport'&&this.units.some(t=>t.boarding===u.id);
     const key=Math.floor(u.x/space)+Math.floor(u.z/space)*N+(boat?N*N:0);
     for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
       const near=buckets.get(key+i+N*j);if(!near)continue;
       for(const v of near){
         const d=dist(u,v),radius=boat?3.4:.82;
         if(d>=radius||u.hold||u.job!=='idle'||boarding)continue;
         const a=d>.001?Math.atan2(u.x-v.x,u.z-v.z):u.id*2.4,r=Math.min(.14,radius-d);
         const p={x:u.x+r*Math.sin(a),z:u.z+r*Math.cos(a)};
         if(boat){
           if(!water(p.x,p.z))continue
         }else{
           const k=cell(p);
           if(grid[k]||this.paths.base[k])continue;
           // Local separation must obey the same corner rule as a path.
           if(grid[index(p.x,u.z)]||grid[index(u.x,p.z)])continue
         }
         u.x=p.x;u.z=p.z
       }
     }
     if(!buckets.has(key))buckets.set(key,[]);
     buckets.get(key)!.push(u);
   }
 }
 // Dispatch only on completion. Idle villagers, including anyone told to
 // stop, are never polled for work. An explicit queue has first refusal.
 private finishWork(u:Person,s:Site){
   const repairing=u.job==='repair';
   this.stop(u);
   if(!builder(u.role))return;
   // Another crew may already have completed part of a queued wall.
   while(u.orders?.[0]?.construction){
     const next=this.site(u.orders[0].site!);
     if(next&&next.progress<1)break;
     u.orders.shift()
   }
   if(u.orders?.length)return;
   if(!repairing){
     if(s.kind==='field'&&this.collect(u,s))return;
     if(s.kind==='lumber'||s.kind==='quarry'){
       const sites=this.nearby(s,18).filter(t=>isSource(t)&&dist(s,t)<=18&&
         (s.kind==='lumber'?t.kind==='tree':t.kind==='gold'||t.kind==='rock'));
       sites.sort((a,b)=>gap(s,a)-gap(s,b)||dist(u,a)-dist(u,b)||a.id-b.id);
       for(const t of sites)if(this.collect(u,t))return
     }
   }
   // Keep the same ordering on all peers. Only repair crews may spend wood.
   const sites=this.buildings.filter(b=>b!==s&&(b.progress<1||repairing&&b.damage&&this.stock[1]>0));
   sites.sort((a,b)=>gap(u,a)-gap(u,b)||a.id-b.id);
   for(const b of sites)if(this.task(u,b.progress<1?'build':'repair',b))return
 }
 private finishBuilding(s:Site){
   for(const u of this.units)if(u.job==='build'&&u.target===s.id)this.finishWork(u,s)
 }
 replacement(u:Person,s:Site){
   if(!u.orders?.length){
     const nearby=this.nearby(s,18).filter(a=>a!==s&&a.kind===s.kind&&isSource(a)&&
       (!a.building||this.owns(a))&&dist(a,s)<=18);
     nearby.sort((a,b)=>gap(u,a)-gap(u,b)||a.id-b.id);
     for(const a of nearby)if(this.collect(u,a))return;
     // Without a ripe alternative, a farmer stays for the next crop.
     if(s.kind==='field'&&!s.removed&&s.ready&&this.task(u,'collect',s))return
   }
   if(u.load)this.deposit(u);else this.stop(u)
 }
 training(s:Site,dt:number){
   const role=this.troop(s),spec=roles[role];
   s.training+=dt/this.duration(s,role);
   if(s.training+1e-8<1)return;
   if(s.kind==='dock'){
     const nearby=this.units.filter(u=>vessel(u.role)&&dist(u,s)<11);
     const p=channels().launch(s,nearby);if(!p){s.training=1;return}
     const ship=this.spawn(role,p.x,p.z);
     ship.angle=Math.atan2(p.x-s.x,p.z-s.z);this.completed(s,role);
     if(!s.rally||!this.sail(ship,s.rally)){
       if(role==='fishing'&&!this.fish(ship))this.tell('附近没有可达鱼群');
       if(role==='trader'&&!this.seaTrade(ship)){this.tell('贸易船需要两座水路相通的船坞');return}
     }
     this.tell(spec.title+'已下水');return
   }
   for(let i=0;i<24;i++){
     const a=(i*.25+s.rotation*.5)*Math.PI,r=1.28+.4*Math.floor(i/8);
     const p={x:s.x+Math.sin(a)*(s.w/2+r),z:s.z+Math.cos(a)*(s.d/2+r)};
     const k=this.paths.free(p,this.team??this.enemy);
     if(k<0||this.units.some(u=>sq(u.x-gx(k))+sq(u.z-gz(k))<.76))continue;
     const u=this.spawn(role,gx(k),gz(k));
     this.completed(s,role);
     if(s.rally)this.task(u,'move',s.rally);
     else if(role==='merchant')this.tradeRoute(u,s);
     this.tell(roleTitle(role,this.rank(role))+'已就绪');return
   }
   s.training=1
 }
 private walkStep(u:Person,route:number[],dt:number){
   const k=route[route.length-1],dx=gx(k)-u.x,dz=gz(k)-u.z,length=Math.hypot(dx,dz);
   const speed=(u.load&&u.role==='worker'?2.24:this.speedOf(u.role))*dt;
   if(length>.01){
     const delta=Math.atan2(dx,dz)-u.angle;
     u.angle+=clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-dt*13,dt*13);
     u.stride+=Math.min(speed,length)*(mounted(u.role)?2.71:4.51);
   }
   if(length<=speed){u.x=gx(k);u.z=gz(k);route.pop()}
   else {u.x+=dx/length*speed;u.z+=dz/length*speed}
 }
 tick(dt:number){
   this.time+=dt;
   for(const s of this.players?this.structures:this.objects){
     if(s.removed||!this.owns(s))continue;
     if(s.kind==='monument'&&s.progress===1){
       s.pulse=(s.pulse||0)+dt;
       if(s.pulse>=10){s.pulse-=10;const n=s.level===4?35:15;this.stock[2]+=n;this.income(s,2,n)}
     }
     if(s.upgrade)this.upgradeStep(s,dt);
     else if(s.queue)this.training(s,dt);
     if(s.kind==='field'&&s.ready&&s.ready<=this.time){s.amount=s.max;s.ready=0}
   }
   for(const u of this.units){
     if(u.shelter)continue;
     if(u.exitRoute?.length){
       // Yield first, then replan the original job from the exit. Cargo,
       // queued commands and allied orders belong to the unit's owner.
       u.moving=true;
       this.walkStep(u,u.exitRoute,dt);
       if(!u.exitRoute.length){delete u.exitRoute;u.rev=0;u.moving=false}
       continue
     }
     if(u.role==='trebuchet'){
       // Automatic setup and packing, measured in simulation ticks. Keep the pending route.
       if(u.route.length){
         if(u.deployment){u.deployment--;u.moving=false;continue}
       }else if(u.hold||u.command||u.chasing)u.deployment=Math.min(60,(u.deployment||0)+1)
     }
     if(vessel(u.role)){this.navigation(u,dt);continue}
     if(u.escort&&Math.round(this.time*20)%6===0){
       const leader=this.units.find(t=>t.id===u.escort&&!t.shelter);
       if(!leader||u.orders?.length){delete u.escort;this.stop(u)}
       else if(dist(u,leader)<2.85){if(u.moving)this.stop(u)}
       else if(dist(u,leader)>3.65&&(!u.moving||!u.destination||dist(leader,u.destination)>1.5))this.task(u,'move',leader)
     }
     if(u.job==='idle'){
       if(!u.chasing&&!u.command&&u.orders?.length)this.begin(u,u.orders.shift()!);
       continue
     }
     const s=u.target?this.lookup(u.target):undefined;
     if(s?.removed){
       if(u.job==='collect')this.replacement(u,s);else this.stop(u);
       continue
     }
     if(s&&(u.job==='build'&&s.progress===1||u.job==='repair'&&!s.damage)){
       this.finishWork(u,s);continue
     }
     if((u.target&&!s)||!u.destination&&u.rev!==this.paths.rev){this.resetOrders(u);continue}
     if(u.rev!==this.paths.rev&&this.paths.clearRoute(u))u.rev=this.paths.rev;
     if(u.rev!==this.paths.rev){
       const route=this.paths.path(u,u.destination!,s,this.units);
       if(!route){
         if(u.job==='collect'&&s?.kind==='tree'&&this.collect(u,s))continue;
         this.stop(u);this.tell('通路被阻挡，请重新指派');continue
       }
       u.rev=this.paths.rev;u.route=route;
     }
     u.moving=u.route.length>0;
     if(u.moving){
       this.walkStep(u,u.route,dt);
       continue
     }
     if(!s||u.job==='move'){
       if(u.boarding){
         const boat=this.units.find(t=>t.id===u.boarding&&t.role==='transport');
         this.stop(u);
         if(boat&&dist(u,boat)<=4.75&&this.garrison(boat).length<10)u.shelter=boat.id;
         else this.tell('运输船已离岸或满载');
         continue
       }
       this.stop(u);
       if(!u.chasing&&u.march){
         if(u.origin&&!u.orders?.length&&dist(u,u.origin)>.55){
           const back=u.origin;u.origin={x:u.x,z:u.z};u.march={...back,mode:'patrol'};
           if(!this.task(u,'move',back))delete u.march;
         }else {delete u.march;delete u.origin}
       }
       continue
     }
     u.angle=Math.atan2(s.x-u.x,s.z-u.z);
     if(u.job==='trade'){
       const market=this.site(u.originMarket!),hall=this.site(u.tradeHub!);
       if(!market||!hall||u.orders?.length){this.stop(u);continue}
       const atHall=s.id===hall.id;
       if(atHall){
         const gain=3+Math.floor(dist(hall,market)/4)+3*(u.rank||0);
         this.stock[2]+=gain;this.delivered[2]+=gain;this.income(hall,2,gain)
       }
       if(!this.task(u,'trade',atHall?market:hall))this.stop(u)
     }else if(u.job==='enter'){
       this.resetOrders(u);
       if(this.garrison(s).length<slots(s)){u.shelter=s.id;u.x=s.x;u.z=s.z}
       else this.tell('驻军已满')
     }else if(u.job==='repair'){
       if(!this.stock[1]){this.stop(u);continue}
       u.work+=dt;
       if(u.work>=.5){
         u.work-=.5;this.stock[1]--;s.damage=Math.max(0,s.damage-(this.learned.has('works2')?18:12));
         if(!s.damage)this.finishWork(u,s)
       }
     }else if(u.job==='store'){
       let amount=u.load;
       const bonus=depotBonus(s.kind,s.level);
       if(bonus){
         // Carry fractional gains between deliveries of the same resource.
         const remainder=s.bonus??=[0,0,0,0];
         const tenths=remainder[u.good]+u.load*bonus;
         amount+=Math.floor(tenths/10);remainder[u.good]=tenths%10;
       }
       this.stock[u.good]+=amount;this.delivered[u.good]+=amount;
       this.income(s,u.good,amount);u.good=-1;u.load=0;
       const back=u.resume?this.lookup(u.resume):undefined;
       this.stop(u);
       if(back&&(!isSource(back)||!this.collect(u,back)))this.replacement(u,back)
     }else if(u.job==='build'){
       const start=planned(s);
       const seconds=catalogue[s.kind as Kind].time*(s.migrated?(this.traits.relocate?.timePercent??100)/100:1);
       s.progress=Math.min(1,s.progress+dt*(this.learned.has('works1')?1.25:1)/seconds);
       if(start&&s.progress>0){this.paths.startWall(s);this.clearFootprint(s)}
       if(s.progress===1){
         if(s.kind==='gate'){
           if(s.gateBase){
             const {hp}=s.gateBase;delete s.gateBase;
             if(s.damage)s.damage=Math.floor(s.damage*buildingHealth(s)/hp)
           }
           this.paths.buildings(this.structures)
         }
         delete s.migrated;delete s.campWood;this.finishBuilding(s);this.tell(label(s)+'已建成')
       }
     }else if(u.job==='collect'&&s.amount){
       // A former hauler may already have more than a villager can carry.
       if(u.load>=this.capacityOf(u)){this.deposit(u,s.id);continue}
       u.work+=dt*gathering(this.learned,s.kind)*(s.kind==='field'?1.55:s.kind==='tree'?1.93:1.72);
       if(u.work<1)continue;
       if((s.kind==='sheep'||s.kind==='deer')&&!s.struck)s.struck=this.time;
       u.work-=1;s.amount--;u.load++;u.good=resources[s.kind as Source].good;
       if(!s.amount){
         if(s.kind==='field'){
           s.ready=this.time+this.fallow;
           // Redirect the rest of the crew once, not on every fallow tick.
           for(const other of this.units)if(other!==u&&other.job==='collect'&&other.target===s.id){
             if(other.load)this.deposit(other,s.id);else this.replacement(other,s)
           }
         }else{
           s.removed=true;s.fallen=this.time;
           if(s.kind==='tree')this.index?.falling.add(s);
           // Livestock never obstructs walking cells.
           if(s.kind!=='sheep'&&s.kind!=='deer')this.paths.reset(this.sites,s)
         }
       }
       if(u.load>=this.capacityOf(u)||!s.amount)this.deposit(u,s.id)
     }else if(s.kind!=='field'&&s.ready)this.replacement(u,s)
   }
   if(Math.round(this.time*20)%4===0)this.separate()
 }
}
