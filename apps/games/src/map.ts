import {grand,huge,boundary,west,eastern,chunkSize,forestMap,islands} from './scale';
import {coast,beaches,passes,passGap,spine,beachClearing} from './geography';
export const tau = Math.PI*2, R=55, BATTLE=-15;
export const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(x,b));
export const mix=(a:number,b:number,f:number)=>a+(b-a)*f;
export function smooth(a:number,b:number,x:number) {const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
export function random(seed:number){
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
}
export const camps=[
  {x:-21,z:23,color:0x1561cb,light:'#68b8ff',name:'西境王国',roof:0x3b4a5c},
  {x:21,z:-23,color:0xd83428,light:'#ff7263',name:'东方王朝',roof:0x345355},
  {x:21,z:23,color:0xf39a13,light:'#ffc14f',name:'沙漠王朝',roof:0x507b75},
  {x:-21,z:-23,color:0x188452,light:'#65df9f',name:'北境部族',roof:0x435c5d},
];
// The river narrows into fixed crossings independent of detail level.
export const bridges:number[]=forestMap||islands?[]:huge?[-342,-301,-247,-213,-146,-104,-70,-34,15,57,94,151,194,237,302,343]:grand?[-159,-113,-63,-17,31,79,124,164]:[-26,0,26];
export const lakes:number[][]=islands?[]:forestMap?[
 [-247,-208,41,25],[247,208,41,25],[-140,36,18,26],[140,-36,18,26]
]:huge?[
 [-234,-182,46,28],[-132,284,36,22],[232,124,29,43],[146,-292,41,19],[-310,62,18,28],
 [-194,-31,24,18],[-101,105,22,13],[187,273,29,17],[308,-225,18,13]
]:[[-117,-91,23,14],[-66,142,19,13],[116,62,18,25],[73,-146,22,10],[-155,31,11,16]];
export function shore(x:number,z:number){
 if(islands)return coast(x,z);
 let d=100;
 for(const l of lakes){
   const dx=x-l[0],dz=z-l[1];
   if(Math.abs(dx)>l[2]+6||Math.abs(dz)>l[3]+6)continue;
   const u=(dx+Math.sin(z*.37)*1.65+Math.cos(x*.21)*1.3)/l[2],v=(dz+Math.sin(x*.31)*1.42)/l[3];
   d=Math.min(d,(Math.sqrt(u*u+v*v)-1)*Math.min(l[2],l[3]))
 }
 return d
}
function longWidth(z:number){
 let v=4.4+1.15*Math.sin(.193*z)+.65*Math.cos(.082*z);
 if(huge)v+=2.4+1.4*Math.sin(z*.074)+10*(1-smooth(0,28,Math.abs(z-118)))+9*(1-smooth(0,25,Math.abs(z+275)));
 for(const b of bridges)if(Math.abs(z-b)<9)return mix(3.72,v,smooth(2,9,Math.abs(z-b)));
 return v+8*(1-smooth(0,14,Math.abs(z-59)))+6*(1-smooth(0,14,Math.abs(z+86)))
}
function bend(z:number){
 if(huge)return 44*Math.sin(z*.019)+15*Math.sin(z*.052)+5*Math.cos(z*.103);
 return 23*Math.sin(z*.037)+9*Math.sin(z*.082)+3.4*Math.cos(z*.157)}
export function river(z:number){
 if(!grand)return 2.4*Math.cos(z*.133)+1.14*Math.sin(z*.245);
 for(const b of bridges)if(Math.abs(z-b)<5)return mix(bend(b),bend(z),smooth(1.5,5,Math.abs(z-b)));
 return bend(z)
}
export const width=(z:number)=>grand?longWidth(z):3.65+.4*Math.sin(.34*z+.1)+.32*Math.sin(.6*z);
export const bank=(x:number,z:number)=>forestMap||islands?shore(x,z):grand?Math.min(Math.abs(x-river(z))-width(z),shore(x,z)):Math.abs(x-river(z))-width(z);
export function highlands(x:number,z:number){
 const fold=Math.cos(x*.072+z*.044)+.63*Math.cos(z*.119-x*.038)+.45*Math.sin(x*.185+.135*z);
 if(forestMap)return (.13+.52*smooth(-1,1.9,fold))*smooth(6,35,passGap(z))*smooth(8,45,Math.abs(x-spine(z)));
 if(islands)return .52*smooth(.1,1.78,fold)*smooth(8,32,Math.abs(x)-75);
 let ridge=Math.abs(Math.abs(x)-143-13*Math.cos(z*.064)-7*Math.sin(z*.11));
 if(huge)ridge=Math.min(ridge,Math.abs(Math.abs(x)-285+26*Math.cos(z*.031)+9*Math.sin(z*.08)));
 const spur=Math.abs(Math.abs(z)-148+19*Math.cos(x*.042)-6*Math.sin(x*.131));
 return Math.max(1-smooth(1,19,ridge),1-smooth(0,14,spur))*
    (.24+.76*smooth(-.65,1.76,fold))*smooth(30,66,Math.abs(x))
}
// The browser loads one match per document. Flatten the multiplayer
// starts before creating terrain meshes and running any building checks.
let startPads:{x:number,z:number}[]=[]
export function setCamps(points:typeof startPads){startPads=points}
function longLand(x:number,z:number){
 const edge=Math.max(Math.abs(x),Math.abs(z));
 const rough=2*Math.cos(x*.21+z*.14)+1.2*Math.sin(x*.47-z*.25)+2.25*Math.cos(z*.259+x*.09);
 const d=bank(x,z),rim=smooth(boundary-7,boundary+8,edge+rough);
 let h=1.58+.46*Math.sin(x*.143+z*.101)+.39*Math.cos(x*.163-z*.138)+.17*Math.sin(z*.574+x*.222)
   +highlands(x,z)*(10+rough)+rim*(9+rough);
 let town=Math.min(Math.max(Math.abs(x-west.x),Math.abs(z-west.z)),Math.max(Math.abs(x-eastern.x),Math.abs(z-eastern.z)));
 if(startPads.length){
   town=50
   for(const p of startPads)town=Math.min(town,Math.max(Math.abs(p.x-x),Math.abs(p.z-z)))
 }
 h=mix(1.48+.13*Math.cos(x*.34-z*.23),h,startPads.length?smooth(15,23,town):smooth(7,16,town));
 h=mix(.99,h,smooth(1.5,8,d));
 return mix(-1.6,mix(-.88,h,smooth(-1.4,1.5,d+.19*Math.sin(x*1.6+z*2.25))),1-smooth(boundary+6,boundary+15,edge+rough))
}
export function land(x:number,z:number){
  if(grand)return longLand(x,z);
  const d=bank(x,z), border= Math.max(Math.abs(x),Math.abs(z))+.85*Math.sin(x*.6+z*.73)+1.1*Math.cos(x*.47-z*.25);
  const hills=smooth(37,56,border);
  let ground=1.06+.28*Math.sin(x*.31+z*.17)+.17*Math.cos(x*.41-z*.37)+.12*Math.sin(z*.76+x*.28)
    +hills*(4.2+1.3*Math.cos(z*.72+x*.4)+1.1*Math.sin(z*.21-x*.7)+.83*Math.cos(z*1.31+x*.71));
  const town=Math.max(Math.abs(Math.abs(x)-21),Math.abs(Math.abs(z)-23));
  ground=mix(ground,1.45-.035*(Math.abs(z)-23),1-smooth(4,9,town));
  ground=mix(ground,1.1,(1-smooth(11,15,Math.hypot(x-BATTLE,z)))*.94);
  const coast=1-smooth(53,59,border);
  const t=smooth(-1.8,2.6,d+.13*Math.sin(3*x+z*2.8));
  return mix(-1.8,mix(-.8,ground,t),coast);
}
export const bridgeHeight=(x:number,b:number)=>1.09+.42*Math.cos((x-river(b))*.505);
export function surface(x:number,z:number){
  for(const b of bridges) if(Math.abs(z-b)<1.99&&Math.abs(x-river(b))<6.35) return Math.max(land(x,z),bridgeHeight(x,b));
  return land(x,z);
}
export type Obstacle={x:number,z:number,r:number};
export const stone:Obstacle[]=[];
export const lanes:number[][]=[];
export const fields:number[][]=[];
export const houses:number[][]=[];
export const mills:number[][]=[];
export const trees:number[][]=[];
export const rubble:number[][]=[];
export function lane(...pts:number[]){
  for(let j=0;j<pts.length-2;j+=2) lanes.push([pts[j],pts[j+1],pts[j+2],pts[j+3]]);
}
// Vegetation only needs to know about roads within four world units.
const roadBins=new Map<number,number[][]>();
function indexRoads(){
  const bin=(x:number)=>Math.floor(x/chunkSize);
  for(const segment of lanes){
    const [x,z,u,v]=segment;
    for(let i=bin(Math.min(x,u)-4);i<=bin(Math.max(x,u)+4);i++)
      for(let j=bin(Math.min(z,v)-4);j<=bin(Math.max(z,v)+4);j++){
        const key=i+j*64;
        if(!roadBins.has(key))roadBins.set(key,[]);
        roadBins.get(key)!.push(segment)
      }
  }
}
export function roadDist(x:number,z:number){
  let best=1e6;
  const choices=huge?roadBins.get(Math.floor(x/chunkSize)+64*Math.floor(z/chunkSize)):lanes;
  if(!choices)return Infinity;
  for(const [ax,az,bx,bz] of choices){
    const u=bx-ax,v=bz-az,t=clamp(((x-ax)*u+(z-az)*v)/(u*u+v*v),0,1);
    best=Math.min(best,(ax+u*t-x)**2+(az+v*t-z)**2);
  }
  return Math.sqrt(best)
}
function layout(){
  const rng=random(294);
  for(const [i,c] of camps.entries()){
    const sx=-Math.sign(c.x),sz=Math.sign(c.z);
    const X=(p:number)=>c.x+sx*p,Z=(p:number)=>c.z+sz*p;
    stone.push({x:c.x,z:c.z,r:4.5});
    lane(X(0),Z(2),X(.4),Z(5.5),X(4),Z(7.3),X(9),Z(6),X(13),Z(3),0,Z(3));
    lane(X(.4),Z(5.5),X(-6),Z(7),X(-10),Z(6),X(-17),Z(9),X(-25),Z(13));
    lane(X(4),Z(7.3),X(3),Z(12),X(6),Z(20),X(6),Z(27));
    lane(X(-10),Z(6),X(-7),Z(-2),X(-9),Z(-9),X(-11),0);
    lane(X(9),Z(6),X(7),Z(.5),X(7),Z(-8.5),X(10),0,0,0);
    lane(X(-9),Z(-9),X(0),Z(-8),X(7),Z(-8.5));
    for(const [a,b,s] of [[-6.4,2,.98],[-11.2,2.9,1.12],[-6.7,10.7,.92],[-11.3,10.4,1.12],[-2.2,10,1],[3.2,14.3,.78],[-6.4,-4.6,.84],[-12.8,-3.1,1.1],[10.6,-2.6,.91],[-16,5.1,.85],[2,-12.1,.95]]){
      const x=X(a),z=Z(b);
      houses.push([x,z,i,(sz===1?0:Math.PI)+rng()*.84-.42,s]);stone.push({x,z,r:1.86*s});
    }
    const mx=X(-14.8),mz=Z(-7.8); mills.push([mx,mz,i]);stone.push({x:mx,z:mz,r:1.9});
    for(const [a,b,w,h] of [[-19,-3,6.6,7.6],[-15,-13,7,5.5],[-16,13,5,7.2],[9.4,13.4,6.9,7.2],[9.4,20.2,6.9,5.1],[-3.8,-12,5,4.6]]){
      fields.push([X(a),Z(b),w,h]);
    }
  }
  for(let n=0;n<17500;n++){
    const x=(rng()-.5)*110,z=(rng()-.5)*110,d=bank(x,z),r=rng();
    if(d<.7||land(x,z)<.32||Math.hypot(x-BATTLE,z)<13||Math.hypot(x-14,z)<9)continue;
    const dx=Math.abs(x)-21,dz=Math.abs(z)-23;
    const town=Math.abs(dx)<14&&Math.abs(dz)<16;
    const lush=.4*Math.sin(x*.54+z*.25)+.42*Math.sin(z*.68-x*.21)+.6*Math.cos((x+z)*.23);
    if(town&&(r<.83||Math.hypot(dx,dz)<7||dx<0&&dz<7||dz>5&&dx<7)||!town&&lush<.14&&r<.83)continue;
    if(roadDist(x,z)<(town?2.4:1.55)||fields.some(([fx,fz,w,h])=>Math.abs(x-fx)<w/2+.8&&Math.abs(z-fz)<h/2+.8))continue;
    if(stone.some(o=>(o.x-x)**2+(o.z-z)**2<(o.r+(o.r<.64?.76:1.1))**2))continue;
    const s=(.68+rng()*.72)*(town?.79:1);
    const kind=(x>0&&z>8&&rng()<.72)?4: (z<-9&&x<0||rng()<.53)?0:(rng()<.73?1:rng()<.7?2:3);
    trees.push([x,z,s,kind,rng()*tau]);stone.push({x,z,r:.39*s});
  }
  for(let n=0;n<660;n++){
    const z=(rng()-.5)*112,x=river(z)+(rng()<.5?1:-1)*(width(z)+rng()*1.9-1.12);
    if(bridges.some(b=>Math.abs(z-b)<2.5)) continue;
    rubble.push([x,z,.12+rng()**3*.91]);
  }
}


export type Deposit='rock'|'gold'|'berry'|'deer'|'sheep';
export const deposits:[Deposit,number,number][]=[];
if(grand)longValley();else layout();
function highCountryRoads(){
 // The two winding trunk roads follow the river. Spurs lead to highland mines,
 // lake settlements, and the approaches on both sides of each bridge.
 const westBank:number[]=[],eastBank:number[]=[];
 for(const [i,z] of bridges.entries()){
   const x=river(z),a=-102+18*Math.sin(i*2.1),b=106+20*Math.cos(i*1.32);
   const u=z+11*Math.sin(i*3.35),v=z-12*Math.sin(i*2.39);
   westBank.push(a,u);eastBank.push(b,v);
   lane(a,u,(a+x)/2,z-9*Math.sin(i),x-10,z,x+10,z,(b+x)/2,z+7*Math.cos(i),b,v);
 }
 lane(...westBank);lane(...eastBank);
 lane(-102,-342,-163,-321,-183,-279,-246,-291,-297,-320,-345,-309);
 lane(-183,-279,-151,-248,-109,-237);
 lane(-246,-291,-275,-249,-302,-198,-285,-165,-322,-128,-345,-79);
 lane(-285,-165,-244,-130,-192,-142,-160,-109,-93,-114);
 lane(-244,-130,-269,-86,-247,-19,-227,16,-259,58,-243,108,-213,137,west.x,west.z);
 lane(-86,-44,-130,-22,-165,-49,-224,-78,-269,-86,-325,-62);
 lane(-94,14,-153,43,-192,22,-227,16);
 lane(-243,108,-290,133,-315,105,-344,89);
 lane(-315,105,-301,172,-259,155,-238,185,west.x,west.z+6,west.x,west.z);
 lane(west.x,west.z+6,-190,178,-143,143,-87,144);
 lane(-301,172,-327,243,-296,295,-229,306,-210,256,-239,207,-206,178);
 lane(-229,306,-187,337,-117,323,-85,343);
 lane(-210,256,-178,222,-108,235);
 lane(126,-342,186,-327,231,-269,291,-304,345,-283);
 lane(105,-236,147,-251,193,-221,eastern.x,eastern.z);
 lane(193,-221,231,-269,289,-246,269,-180,226,-151,206,-166,206,-172);
 lane(206,-166,188,-166,153,-132,116,-145);
 lane(269,-180,317,-166,303,-111,333,-68,303,-15);
 lane(88,-65,155,-76,199,-118,249,-88,303,-111);
 lane(155,-76,181,-22,154,32,106,52);
 lane(181,-22,239,3,276,-36,303,-15,326,61,285,110,310,169);
 lane(123,99,172,81,208,54,239,3);
 lane(208,54,258,61,285,110);
 lane(121,200,154,158,210,189,257,172,310,169,338,246,294,288,308,344);
 lane(210,189,188,222,228,263,221,305,252,327,294,288);
 lane(110,301,163,316,221,305);
 indexRoads()
}
function forestRoads(){
 // The lanes enter the three gaps from both sides. The central belt is solid
 // harvestable timber, with resource clearings beyond the ends of each pass.
 for(const z of passes){
   const x=spine(z);
   lane(-100,z-14,x-49,z,x+49,z,100,z+14)
 }
 for(const d of [-1,1]){
   const road=(...p:number[])=>lane(...p.map(n=>n*d));
   road(-312,-297,-248,-281,-159,-310,-100,-216,-124,-122,-100,-14,-84,96,-100,188,-141,277,-212,315,-300,272);
   road(-248,-281,-315,-184,-242,-123,-262,-25,-203,54,-229,113,-206,172,-206,178,-172,194,-100,188);
   road(-124,-122,-242,-123,-311,-66,-324,36,-281,108,-229,113);
   road(-262,-25,-181,-59,-100,-14);
   road(-84,96,-158,108,-203,54);
   road(-206,178,-274,187,-300,272);
   road(-206,178,-190,232,-212,315)
 }
 indexRoads()
}
function islandRoads(){
 for(const {left,right,z} of beaches){
   const d=left<-70?-1:1,main=d<0?left:right,outer=d<0?right:left;
   lane(main,z,158*d,z+6*d,206*d,z);
   lane(outer,z,0,z);
 }
 for(const d of [-1,1]){
   const road=(...p:number[])=>lane(...p.map(n=>n*d));
   road(-206,-158,-250,-93,-206,0,-238,83,-206,158,-206,178,-232,236,-169,273);
   road(-250,-93,-278,-21,-281,71,-290,113,-248,143,-206,158);
   road(-206,178,-156,221,-132,245)
 }
 lane(-14,-45,0,0,18,40);lane(-8,138,0,158,-12,200);lane(8,-138,0,-158,12,-200);
 indexRoads()
}
function longValley(){
 const r=random(forestMap?81371:islands?46549:huge?261213:173897);
 if(forestMap)forestRoads();else if(islands)islandRoads();else if(huge)highCountryRoads();else{
 // Bridge approaches meet a pair of meandering roads, with branches to the settlements.
 const left=[[-72,-145],[-67,-109],[-80,-55],[-65,-27],[-76,17],[-71,84],[-92,119],[-85,165]];
 const right=[[42,-166],[72,-119],[58,-76],[73,-15],[83,23],[62,84],[68,111],[54,156]];
 for(const [i,z] of bridges.entries()){
   const x=river(z);
   lane(...left[i],x-16,z+(i%3-1)*4,x-8,z,x+8,z,x+20,z+(i%2?3:-4),...right[i]);
 }
 lane(...left[0],-87,-128,...left[1],-61,-87,...left[2],...left[3],-82,-9,...left[4],-56,53,...left[5],...left[6],-99,144,...left[7],-43,169);
 lane(...right[0],44,-138,...right[1],...right[2],52,-43,...right[3],74,6,...right[4],58,50,...right[5],...right[6],48,137,...right[7]);
 lane(...left[0],-119,-159,-144,-149,-152,-109,-170,-93);
 lane(...left[2],-126,-57,-160,-33,-154,-7,-123,9,...left[4]);
 lane(-123,9,-126,38,-114,57,-119,77,west.x,west.z,west.x,92,-92,92,...left[5]);
 lane(-119,77,-153,87,-160,111,-135,134,...left[6]);
 lane(...right[1],109,-125,142,-147,167,-137);
 lane(109,-125,119,-99,115,-80,eastern.x,-80,eastern.x,eastern.z);
 lane(...right[2],83,-86,eastern.x,eastern.z);
 lane(115,-80,138,-58,129,-35,101,-11,...right[3]);
 lane(138,-58,161,-30,157,14,122,26,...right[4]);
 lane(157,14,147,68,159,95,136,118,97,105,...right[6]);
 lane(136,118,117,151,72,167,...right[7]);
 }
 for(const a of [west,eastern]){
   const local:[Deposit,number,number][]=[
     ['berry',-9,5],['berry',-10,7],['berry',-8,7],['berry',-10,4],
     ['rock',-9,-5],['rock',-11,-6],['rock',-8,-7],['gold',9,-1],['gold',11,-2],['gold',9,-3],
     ['deer',6,-9],['deer',8,-10],['deer',8,-8]
   ];
   for(const [k,x,z] of local)deposits.push([k,a.x+x,a.z+z]);
 }
 // Reserve enough open space around each start and make resource clusters discoverable in every region.
 const away=(x:number,z:number)=>Math.min(Math.hypot(x-west.x,z-west.z),Math.hypot(x-eastern.x,z-eastern.z));
 const goods:Deposit[]=['gold','rock','berry','deer','gold','berry','rock','sheep'];
 const reach=huge?13:6;
 if(islands||forestMap){
   for(const z of (islands?[-158,0,158]:passes))for(const d of [-1,1]){
     const x=islands?d*14:spine(z)+d*56;
     for(let i=0;i<5;i++)deposits.push(['gold',x+(i%3)*2.4,z+d*((islands?9:13)+Math.floor(i/3)*2.4)])
   }
 }
 for(let i=0;i<=2*reach;i++)for(let j=0;j<=2*reach;j++){
   const kind=goods[(i*5+j*3)%goods.length];
   for(let n=0;n<16;n++){
     const x=(i-reach)*27+r()*19-9.5,z=(j-reach)*27+r()*19-9.5;
     if(forestMap&&(Math.abs(x-spine(z))<48||passGap(z)<13&&Math.abs(x)<90))continue;
     if(islands&&(beachClearing(x,z,9)||Math.abs(x)<30&&Math.abs(z-158*Math.round(z/158))<18))continue;
     if(away(x,z)<21||bank(x,z)<5||roadDist(x,z)<3.4||highlands(x,z)>.42)continue;
     for(let k=0;k<3;k++)deposits.push([kind,x+1.38*Math.sin(k*tau/3),z+1.38*Math.cos(k*tau/3)]);
     break
   }
 }
 // Local bins keep generation linear even with thousands of harvestable trees.
 const occupied=new Map<number,number[][]>();
 const square=(x:number,z:number)=>Math.floor(x/3)+Math.floor(z/3)*256;
 function reserve(x:number,z:number,space:number){
   const key=square(x,z);
   if(!occupied.has(key))occupied.set(key,[]);
   occupied.get(key)!.push([x,z,space])
 }
 for(const [,x,z] of deposits)reserve(x,z,2.1);
 for(const {x,z} of [west,eastern]){
   stone.push({x,z,r:4});
   for(const [dx,dz] of [[4,7],[5,7],[6,7],[5,8],[3,9],[-2,4],[0,5],[2,4],[6,4]])reserve(x+dx,z+dz,1.6)
 }
 function trunk(x:number,z:number,scale:number,kind:number){
   trees.push([x,z,scale,kind,r()*tau]);stone.push({x,z,r:.39*scale});reserve(x,z,1.54)
 }
 function plant(x:number,z:number,near=false){
   if(islands&&beachClearing(x,z,5)||forestMap&&Math.abs(x-spine(z))<54&&passGap(z)<0)return;
   // Keep the approaches visible from the fixed diagonal camera. Both
   // settlements also need a clear apron for new units and construction.
   if(huge&&!near){
     if([west,eastern].some(p=>Math.abs(x-p.x)<18&&z>p.z-4&&z<p.z+25))return;
     if(bridges.some(b=>Math.abs(z-b)<8&&Math.abs(x-river(b))<13))return
   }
   if(bank(x,z)<1.6||roadDist(x,z)<1.88||(!near&&away(x,z)<16)||land(x,z)<.52)return;
   const key=square(x,z);
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
     const neighbors=occupied.get(key+i+j*256);
     if(neighbors)for(const v of neighbors)if((x-v[0])**2+(z-v[1])**2<v[2]**2)return
   }
   const scale=.74+.69*r(),kind=forestMap?(r()<.86?0:1):islands?(r()<.55?4:r()<.81?1:2):x>54&&z>90&&r()<.48?4:z<-40&&r()<.86?0:
     x>39&&z>0&&r()<.63?r()<.67?2:3:r()<.45?0:1;
   trunk(x,z,scale,kind)
 }
 if(forestMap){
   // With a minimum trunk scale of 1, adjacent rows cover the half-unit
   // navigation grid even on a bend. Chopping a swath opens a real new route.
   for(let z=1-boundary;z<boundary;z++){
     if(passGap(z)<0)continue;
     const x=Math.round(spine(z)*2)*.5;
     for(let i=-5;i<=5;i++)trunk(x+i*1.5,z,1+.29*r()*smooth(0,6,passGap(z)),0)
   }
   for(let i=0;i<58500;i++){
     const z=(r()*2-1)*boundary,x=spine(z)+(r()*2-1)*(33+9*Math.sin(z*.081)+7*Math.cos(z*.11));
     plant(x,z)
   }
 }
 for(const a of [west,eastern])for(let i=0;i<110;i++){
   plant(a.x-13+r()*6-3,a.z+r()*7-3.5,true);plant(a.x+r()*9-4.5,a.z-13+r()*5-2.5,true)
 }
 const rim=boundary+5;
 if(forestMap){
   // Branching stands run from the central spine to the outer ridges.
   // Roads and the broad meadows around both towns remain clear.
   for(const d of [-1,1])for(let i=0;i<42000;i++){
     const t=r(),x=12+305*t;
     const strand=i%3;
     const z=strand===0?-86-52*t+28*Math.sin(t*10):
       strand===1?74+43*t+19*Math.sin(t*10.5):244+57*t+22*Math.cos(t*15);
     plant(x*d,(z+(r()+r()-1)*(18+11*Math.cos(21*t+strand)))*d)
   }
 }
 for(let i=0;i<(forestMap?900:huge?1520:405);i++){
   const x=r()*(2*rim)-rim,z=r()*(2*rim)-rim,rx=4+r()*14,rz=3+r()*9;
   for(let j=0;j<49;j++){
     const t=tau*r(),d=Math.sqrt(r()),u=x+Math.sin(t)*rx*d,v=z+Math.cos(t)*rz*d;
     if(Math.max(Math.abs(u),Math.abs(v))<rim+1)plant(u,v)
   }
 }
 if(forestMap||islands){
   for(let j=0;j<85000;j++){
     const x=(2*r()-1)*boundary,z=(2*r()-1)*boundary;
     if(Math.abs(bank(x,z))<1.12&&!beachClearing(x,z))rubble.push([x,z,.16+r()**3*1.2])
   }
   return
 }
 for(let j=0;j<(huge?2450:1460);j++){
   const z=r()*(2*rim+1)-rim;
   if(bridges.some(b=>Math.abs(z-b)<3))continue;
   rubble.push([river(z)+(r()<.5?-1:1)*(width(z)+r()*1.82-.98),z,.12+r()**3*.82])
 }
}
