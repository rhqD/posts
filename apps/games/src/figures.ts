import * as T from 'three';
import {Builder,color} from './mesh';
import {tau} from './map';
import {civilian,mounted,Role,roles,wheeled} from './roster';
import {caravan} from './people';

// Coordinates are in metres in the neutral pose, with +Z forward.
export const enum Bone {
 Base,Chest,Head,Thigh,Shin,Foot,OtherThigh,OtherShin,OtherFoot,
 Upper,Fore,OtherUpper,OtherFore,Cape,Tool,Grain,Timber,Ore,Stone,
 Mount,Muzzle,Tail,Front,FrontLower,FrontR,FrontRLower,Rear,RearLower,RearR,RearRLower,Count,
 // Villagers never ride. Use the spare mount slots for interchangeable
 // tool heads so changing tasks needs neither a new batch nor a larger palette.
 Hammer=Mount,Axe=Muzzle,Pick=Tail
}
export const bones=Bone.Count;
const enum Finish {Hide,Steel,Mail,Cloth,Livery,Skin,Gold,Hair}
const skin=0xc58c66,skinShadow=0xa66746,leather=0x613b27,boot=0x3c2a21,ink=0x211c1b,
 ivory=0xe7dcc1,linen=0xc6b99b,steel=0x83919a,rim=0xaeb7b7,gunmetal=0x45505c,
 mail=0x59636a,brass=0xce9951,bronze=0x866339,team=0x29588b;
type Ring=[number,number,number,number?,number?];
const spheres=new Map<number,T.SphereGeometry>();
class Tailor extends Builder {
 tags:number[]=[];bone=Bone.Base;
 sides:number;fine:boolean;mid:boolean;
 constructor(public level:number){
   super();this.sides=[6,10,18][level];this.fine=level===2;this.mid=level>0
 }
 add(geo:T.BufferGeometry,tint:number|T.Color,...params:any[]){
   super.add(geo,tint,...params as [number,number,number]);
   const surface=tint===team?Finish.Livery:tint===steel||tint===gunmetal||tint===rim?Finish.Steel:
    tint===mail?Finish.Mail:tint===brass||tint===bronze?Finish.Gold:tint===skin||tint===skinShadow?Finish.Skin:
    tint===leather||tint===boot?Finish.Hide:tint===ink?Finish.Hair:Finish.Cloth;
   for(let j=this.tags.length/2;j<this.positions.length/3;j++)this.tags.push(this.bone,surface);
   return this
 }
 oval(c:number|T.Color,x:number,y:number,z:number,w:number,h:number,d:number,rx=0,rz=0,n=[5,7,12][this.level]){
   if(!spheres.has(n))spheres.set(n,new T.SphereGeometry(1,n,Math.max(3,Math.ceil(n*.66))));
   return this.add(spheres.get(n)!,c,x,y,z,w,h,d,rx,0,rz)
 }
 // Elliptical cross sections taper anatomical volumes and cloth. Offset folds
 // at successive rings so hems do not read as straight-sided cylinders.
 loft(c:number|T.Color,rings:Ring[],folds=0,N=this.sides){
   const points:number[]=[],index:number[]=[];
   for(const [y,w,d,z=0,x=0] of rings){
     for(let j=0;j<N;j++){
       const a=j*tau/N,k=folds*(Math.cos(7*a+y*2)+.34*Math.sin(a*4-y*7));
       points.push(x+Math.sin(a)*(w+k),y,z+Math.cos(a)*(d+k));
     }
   }
   for(let i=1;i<rings.length;i++)for(let j=0;j<N;j++){
     const a=(i-1)*N+j,b=(i-1)*N+(j+1)%N;
     index.push(a,b,b+N,a,b+N,a+N)
   }
   // Crease both edges. The cap normals should never smear across the side.
   const bottom=points.length/3,top=bottom+N;
   points.push(...points.slice(0,N*3),...points.slice(-N*3));
   for(let i=1;i<N-1;i++){
     index.push(bottom,bottom+i+1,bottom+i,top,top+i,top+i+1)
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setIndex(index);g.computeVertexNormals();
   this.add(g,c,0,0,0);return this
 }
 band(c:number,y:number,w:number,d:number,h:number,z=0,x=0){
   this.loft(c,[[y-h*.5,w,d,z,x],[y+h*.5,w,d,z,x]])
 }
 pin(x:number,y:number,z:number,r=.009){if(this.fine)this.oval(brass,x,y,z,r,r,r,0,0,5)}
 finish(){
   const geo=this.geometry();geo.setAttribute('joint',new T.Uint8BufferAttribute(this.tags,2));return geo
 }
}
function face(b:Tailor,r:Role,rank:number,style:number){
 b.bone=Bone.Head;
 const spec=roles[r],dye=spec.color,civil=civilian(r),monk=spec.family==='support',hood=spec.family==='ranged'||r==='outrider'||r==='runner';
 const hair=[0x452d21,0x76523a,0x422b20][style],bearded=style!==1||monk;
 const N=b.fine?24:b.sides;
 if(b.mid){
   b.loft(skin,[[1.531,.052,.061,.036],[1.561,.081,.091,.034],[1.615,.094,.106,.018],[1.666,.098,.108,.009],[1.691,.096,.1,.008],[1.722,.103,.113,.005],[1.785,.099,.107],[1.823,.065,.073],[1.838,.018,.026]],0,N);
   b.oval(hair,0,1.704,-.043,.108,.132,.103);
   b.loft(skin,[[1.628,.018,.014,.126],[1.646,.021,.028,.128],[1.698,.011,.015,.109],[1.72,.013,.011,.106]],0,8);
   for(const s of [-1,1]){
     b.oval(skinShadow,.097*s,1.65,-.006,.019,.037,.021,0,.09*s);
     b.oval(skinShadow,s*.04,1.683,.104,.032,.014,.009,0,.08*s);
     b.oval(ink,s*.04,1.684,.112,.018,.005,.005);
     b.oval(hair,s*.043,1.702,.109,.03,.007,.008,0,.145*s);
     if(b.fine){
       b.oval(0xc6ad8d,.039*s,1.684,.114,.015,.0038,.0035);
       b.oval(ink,.038*s,1.684,.117,.005,.005,.003);
       b.oval(skin,s*.024,1.641,.13,.011,.008,.011);
       b.oval(hair,s*.088,1.687,.048,.013,.045,.024,.15);
       b.oval(skinShadow,s*.041,1.668,.107,.021,.003,.004,-.1,.05*s)
     }
   }
   if(bearded){
     b.loft(monk?0x8c7a63:hair,[[monk?1.432:1.494,.029,.035,.079],[1.549,.079,.081,.055],[1.59,.092,.11,.024],[1.624,.092,.098,.011]],.003);
     for(const s of [-1,1])b.oval(hair,.023*s,1.616,.129,.03,.011,.012,0,-s*.33);
   }
   b.oval(bearded?ink:0x844938,0,1.601,.129,.028,.004,.007)
 }else b.oval(skin,0,1.681,.013,.111,.155,.119);
 if(civil){
   const straw=r==='worker'&&style===2;
   const cap=r==='worker'&&style===0?0x793d2c:team;
   if(straw){
     b.loft(0xb5894e,[[1.754,.263,.268,.017],[1.763,.263,.269,.017],[1.795,.131,.143],[1.884,.106,.113],[1.895,.059,.064]],0,b.fine?36:b.sides);
     b.band(boot,1.811,.135,.145,.032);
     if(b.fine){
       for(let j=0;j<30;j++){
         const a=tau*j/30;
         b.beam(j%2?0x99683b:0xcb9f61,[.128*Math.sin(a),1.795,.14*Math.cos(a)],[.261*Math.sin(a),1.763,.268*Math.cos(a)+.017],.0025,3)
       }
       for(const y of [1.768,1.776,1.786]){
         const w=.254-(y-1.768)*4.2;b.band(0xb08345,y,w,w+.01,.003,.013)
       }
     }
   }else{
     b.loft(cap,[[1.735,.116,.132],[1.768,.135,.143],[1.83,.122,.136,-.022],[1.867,.072,.067,-.052]],.003);
     b.band(boot,1.75,.124,.137,.023)
   }
 }else if(spec.model==='highland'||spec.model==='steppe'||spec.model==='armored'){
   const steppe=spec.model==='steppe',west=spec.model==='highland';
   const tone=steppe?0x52352a:west?0x9d542d:gunmetal;
   b.loft(tone,[[1.728,.149,.159],[1.78,.148,.155],[1.855,.084,.095],[1.914,.029,.036]],0,N);
   b.band(steppe?0xe1c697:west?0x693621:bronze,1.752,.158,.169,steppe?.076:.038);
   if(!west)b.oval(spec.model==='armored'?0xb53022:0xd89846,0,1.918,0,.033,.072,.04);
   for(const s of [-1,1]){
     b.oval(west?0x8b4123:tone,s*.126,1.628,-.032,.04,.136,.109,-.2,-s*.11);
     if(b.mid&&!steppe)for(let j=0;j<3;j++)b.pin(s*.151,1.71-.062*j,.033,.008)
   }
   if(west)b.band(0xdeaa57,1.796,.144,.143,.018);
   if(spec.model==='armored'){
     b.loft(steel,[[1.704,.18,.193],[1.723,.179,.194],[1.766,.138,.146]]);
     b.band(gunmetal,1.717,.182,.196,.014)
   }
 }else if(hood||monk){
   const tone=monk&&r==='healer'?ivory:dye;
   b.oval(tone,0,1.745,-.079,.147,.18,.14,-.3);
   b.loft(tone,[[1.722,.126,.146],[1.765,.149,.154,.01],[1.847,.113,.112,-.019],[1.913,.048,.055,-.063]],.004);
   for(const s of [-1,1])b.oval(tone,.111*s,1.653,-.001,.037,.14,.104,-.08,-.11*s);
   b.band(rank?brass:leather,1.756,.15,.162,.024);
   if(r==='cantor'||r==='longwatch')b.loft(dye,[[1.766,.139,.139],[1.936,.093,.098],[2.026,.022,.052]]);
 }else{
   const edge=rank||r==='royal'||r==='elite'?brass:rim;
   b.loft(rank>1?rim:steel,[[1.701,.127,.145],[1.765,.132,.143],[1.822,.102,.108],[1.869,.048,.06],[1.884,.011,.015]],0,N);
   b.band(edge,1.726,.139,.153,.03);
   if(r==='warden'||r==='courser'||r==='bulwark')b.loft(steel,[[1.685,.188,.207],[1.699,.194,.211],[1.746,.126,.137]]);
   for(const s of [-1,1]){
     b.oval(gunmetal,s*.102,1.633,.039,.023,.109,.079,.19,-s*.13);
     if(b.mid)b.beam(edge,[s*.075,1.556,.096],[s*.093,1.705,.113],.008)
   }
   if(b.mid){
     b.beam(edge,[0,1.61,.16],[0,1.748,.151],.014,7);
     for(let i=-4;i<=4;i++)b.pin(.134*Math.sin(i*.44),1.729,.155*Math.cos(i*.44),.006);
     b.beam(edge,[0,1.871,.03],[0,1.759,.147],.009)
   }
   if(r==='royal'||r==='elite'||rank||r==='scout'){
     const plume=rank>=2?ivory:r==='royal'?0x9d3434:team;
     b.oval(plume,0,1.942,-.054,.042,.13,.06,-.66);
     b.oval(plume,0,1.994,-.18,.037,.054,.142,-.23);
     if(rank>1)b.oval(dye,0,1.947,-.229,.04,.048,.172,-.39)
   }
 }
 if(!civil&&(rank||r==='marksman'||r==='longwatch')){
   for(const s of [-1,1])b.oval(rank>1?ivory:brass,.066*s,1.918,-.074,.023,.136,.054,-.38,-.31*s)
 }
}


function cloak(b:Tailor,c:number,ride:boolean,rank:number){
 b.bone=Bone.Cape;
 const cols=[5,9,17][b.level],rows=[2,4,8][b.level],length=ride?.61:.88;
 for(let layer=0;layer<(b.mid?2:1);layer++){
   const p:number[]=[],idx:number[]=[];
   for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
     const a=j/cols*2-1,t=layer?.915+i/rows*.039:i/rows;
     const fold=Math.cos(14*a+t*2)*(.014+.019*t);
     p.push(a*(.214+t*.079),1.477-length*t-a*a*.045,-.139-(ride?.356:.175)*t+fold+a*a*.062-layer*.008);
     if(i&&j){const k=i*(cols+1)+j;idx.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1)}
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx);g.computeVertexNormals();
   b.add(g,layer?(rank?brass:linen):c,0,0,0);
   if(!layer){g.setIndex([...idx].reverse());g.computeVertexNormals();b.add(g,leather,0,0,.006)}
 }
}
function dress(b:Tailor,r:Role,rank:number){
 const spec=roles[r],civil=civilian(r),ride=mounted(r),monk=spec.family==='support';
 const heavy=['bulwark','knight','royal','elite'].includes(r)||spec.model==='armored',tint=spec.color;
 const shirt=civil?linen:tint;
 b.bone=Bone.Chest;
 b.loft(skinShadow,[[1.412,.085,.085],[1.61,.07,.073]]);
 b.loft(heavy?mail:shirt,[[.907,.183,.142],[1.08,.168,.113],[1.294,.203,.138,.008],[1.42,.239,.137],[1.477,.191,.108],[1.516,.085,.087]],.006);
 b.bone=Bone.Base;
 const bottom=monk?.24:ride?.823:heavy?.764:.726;
 b.loft(monk||civil?shirt:mail,[[bottom,.237,.181],[.91,.192,.152],[1.088,.166,.122]],.009);
 b.band(civil?team:tint,bottom+.017,.242,.187,.04);
 if(!civil&&!monk){
   b.loft(tint,[[.782,.227,.187],[.963,.19,.157],[1.063,.173,.137]],.009);
   b.band(rank?brass:linen,.805,.232,.192,.023)
 }
 b.bone=Bone.Chest;
 if(civil){
   const apron=0x664633;
   b.loft(team,[[1.007,.183,.137],[1.18,.182,.138,.013],[1.369,.233,.141],[1.413,.22,.138]],.005);
   for(const s of [-1,1]){
     b.beam(leather,[s*.128,1.02,.125],[s*.166,1.445,.098],.031);
     b.beam(leather,[s*.166,1.445,.098],[s*.125,1.465,-.09],.031);
     b.box(bronze,s*.149,1.347,.132,.048,.053,.014);b.pin(s*.148,1.347,.142)
   }
   b.box(apron,0,1.183,.155,.263,.319,.027);
   b.box(boot,0,1.334,.17,.267,.021,.017);
   b.bone=Bone.Base;
   b.loft(apron,[[.701,.156,.046,.157],[.852,.162,.044,.149],[1.054,.136,.027,.141]],.004);
   b.bone=Bone.Chest;
 }else{
   if(heavy||rank>1){
     b.loft(rank>1?rim:steel,[[1.04,.178,.131],[1.173,.184,.15,.016],[1.31,.225,.154,.021],[1.41,.234,.148],[1.489,.124,.111]]);
     for(let j=0;j<3;j++)b.band(j===2&&rank?brass:gunmetal,1.083+j*.05,.193,.16+j*.003,.019,.008);
     if(b.mid)for(const s of [-1,1]){
       b.beam(rim,[0,1.18,.179],[s*.152,1.417,.129],.009);
       b.pin(s*.112,1.378,.163);
     }
   }else{
     b.loft(tint,[[1.033,.181,.13],[1.23,.202,.148,.013],[1.419,.238,.148],[1.489,.112,.095]],.006);
     b.beam(leather,[-.168,1.082,.118],[.141,1.452,.127],.033);
     b.beam(leather,[.143,1.461,.126],[.143,1.469,-.126],.032);
   }
   if(r!=='runner'&&!monk){
     b.box(team,0,1.337,.182,.088,.089,.018,0,0,.785);
     b.box(rank?brass:linen,0,1.337,.194,.042,.042,.009,0,0,.785)
   }
   if(monk||rank||heavy||spec.family==='ranged'||ride)cloak(b,monk?tint:rank>1?team:tint,ride,rank)
 }
 b.bone=Bone.Chest;
 const scarf=monk?tint:civil?0x714331:team;
 b.loft(scarf,[[1.393,.193,.153],[1.449,.248,.155],[1.505,.16,.131],[1.552,.112,.113]],.006);
 b.band(rank?brass:civil?leather:bronze,1.509,.158,.136,.016);
 if(b.mid){
   b.oval(brass,-.103,1.45,.143,.027,.029,.014);
   b.oval(ink,-.103,1.45,.154,.013,.014,.008);
   for(const s of [-1,1])b.beam(scarf,[s*.172,1.463,.111],[0,1.408,.166],.019);
 }
 b.bone=Bone.Base;
 b.band(boot,1.047,.204,.177,.083);
 b.box(brass,0,1.048,.179,.088,.059,.024);
 if(b.mid){
   b.box(leather,0,1.048,.193,.052,.037,.01);
   b.box(leather,.169,.977,.113,.106,.117,.067,0,.43);
   b.box(boot,.172,1.004,.124,.12,.045,.067,0,.43);b.pin(.176,1.002,.159);
   for(let i=0;i<13;i++)b.pin(.205*Math.sin(i*.49),1.047,.177*Math.cos(i*.49),.006)
 }
}
function limbs(b:Tailor,r:Role,rank:number){
 const spec=roles[r],civil=civilian(r),monk=spec.family==='support',heavy=['elite','knight','royal','bulwark'].includes(r)||spec.model==='armored';
 const upper=civil?ivory:heavy?mail:spec.color;
 for(const s of [-1,1]){
   const x=s*.112,leg=s<0?Bone.Thigh:Bone.OtherThigh;
   b.bone=leg;
   b.loft(civil?0x554234:gunmetal,[[.496,.072,.079,.018,x],[.584,.079,.089,.006,x],[.805,.102,.113,0,x],[.956,.089,.088,0,x]],.003);
   b.bone=leg+1;
   b.loft(heavy?steel:boot,[[.105,.059,.066,0,x],[.208,.052,.058,-.009,x],[.365,.077,.088,-.012,x],[.521,.071,.076,.013,x]],.001);
   b.oval(heavy?steel:leather,x,.515,.022,.081,.084,.086);
   b.band(heavy?gunmetal:leather,.438,.087,.091,.054,0,x);
   if(b.mid)for(const y of [.172,.214,.404])b.band(heavy?rim:0x76523d,y,y<.3?.061:.084,y<.3?.07:.093,.013,-.008,x);
   b.bone=leg+2;
   b.loft(boot,[[.019,.075,.144,.064,x],[.058,.078,.153,.071,x],[.108,.072,.119,.036,x],[.161,.059,.072,0,x]]);
   b.band(ink,.023,.079,.154,.038,.07,x);
   const a=s<0?Bone.Upper:Bone.OtherUpper,X=s*.243;
   b.bone=a;
   b.loft(upper,[[1.088,.064,.065,.002,X],[1.158,.077,.081,0,X],[1.203,.085,.09,0,X],[1.269,.08,.088,0,X],[1.369,.098,.099,0,s*.233],[1.429,.084,.082,0,s*.229],[1.461,.056,.051,0,s*.223],[1.469,.018,.02,0,s*.219]],.004);
   b.band(civil?linen:leather,1.149,.089,.095,.054,0,X);
   if(heavy||rank){
     b.oval(rank>1?rim:steel,X,1.406,0,.118,.089,.127);
     b.band(rank?brass:gunmetal,1.388,.121,.129,.023,0,X);
     if(b.mid)b.band(steel,1.335,.108,.103,.05,0,X);
     b.pin(X,1.394,.129)
   }
   b.bone=a+1;
   const cuff=civil?skin:heavy?steel:monk?spec.color:leather;
   b.oval(civil?skinShadow:upper,X,1.088,.003,.061,.064,.066);
   b.loft(cuff,[[.812,.042,.045,.026,X],[.931,.055,.063,.018,X],[1.033,.064,.069,.006,X],[1.096,.056,.058,0,X]],.002);
   b.band(civil?leather:rank?brass:boot,.857,.053,.06,.041,.022,X);
   if(b.mid&&!civil)b.band(heavy?rim:boot,1.014,.068,.074,.031,.006,X);
   const glove=civil||monk?skin:boot;
   b.oval(glove,X,.778,.044,.047,.077,.054,-.18);
   b.oval(glove,X-s*.034,.787,.073,.022,.044,.026,-.49);
   if(b.fine)for(let k=0;k<4;k++)b.oval(glove,X-s*.008,.728+.005*k,.008+k*.024,.037,.034,.013,-.18,0,7);
   if(s===1&&monk){
     b.box(0x703b2b,X,.762,.113,.169,.224,.062);
     b.box(brass,X,.762,.149,.061,.061,.012,0,0,.785)
   }
   if(s===1&&!civil&&!monk&&!mounted(r)&&spec.family==='foot'&&r!=='runner'&&r!=='petard'){
     const tone=rank>=2?team:spec.color;
     b.cyl(bronze,.338,.924,.093,.262,.262,.048,b.mid?20:9,0,0,1.57);
     b.cyl(tone,.371,.924,.093,.237,.237,.027,b.mid?20:9,0,0,1.57);
     b.box(ivory,.388,.924,.093,.012,.184,.184,.785);
     b.oval(brass,.398,.924,.093,.038,.07,.07);
     for(let i=0;i<12;i++)b.pin(.387,.924+.214*Math.cos(i*tau/12),.093+.214*Math.sin(i*tau/12),.009)
   }
 }
}
function loads(b:Tailor){
 b.bone=Bone.Tool;
 b.cyl(leather,-.247,.744,.092,.019,.022,.651,7,1.34);
 b.bone=Bone.Hammer;
 b.box(gunmetal,-.247,.826,.391,.094,.16,.098,-.21);
 b.bone=Bone.Axe;
 b.loft(steel,[[.681,.008,.108,.425,-.247],[.76,.023,.067,.406,-.247],[.835,.035,.041,.39,-.247],[.87,.034,.039,.382,-.247]],0,6);
 b.bone=Bone.Pick;
 b.loft(gunmetal,[[.594,.006,.009,.372,-.247],[.741,.023,.03,.403,-.247],[.826,.032,.046,.391,-.247],[.935,.024,.025,.352,-.247],[1.044,.012,.009,.282,-.247]],0,6);
 b.bone=Bone.Grain;
 b.oval(0x9c7649,0,1.205,-.269,.204,.237,.165);
 b.band(0x7a5634,1.381,.137,.12,.039,-.274);
 b.bone=Bone.Timber;
 for(let i=0;i<3;i++){
   const y=1.114+.117*i;
   b.cyl(0x65452d,0,y,-.259,.062,.061,.73,7,0,0,1.57);
   for(const s of [-1,1])b.cyl(0xc39562,s*.367,y,-.259,.048,.049,.007,7,0,0,1.57)
 }
 for(let i=0;i<2;i++){
   b.bone=Bone.Ore+i;
   b.box(leather,0,1.183,-.249,.441,.28,.255);
   for(let j=0;j<4;j++)b.rock(i?steel:0xc49e44,(j-1.5)*.088,1.333,-.26,.082,.075,.101,j)
 }
}


function horse(b:Tailor,r:Role,rank:number){
 const coat=roles[r].model==='steppe'?0xe4ded0:r==='royal'?0xb7a792:r==='knight'?0x50342b:r==='courser'?0x955634:0x784125;
 const heavy=r==='royal'||r==='knight';
 b.bone=Bone.Mount;
 b.oval(coat,0,1.181,-.04,.334,.364,.843,-.043);
 b.oval(coat,0,1.213,-.564,.331,.351,.389);
 b.oval(coat,0,1.211,.499,.332,.429,.384,.19);
 b.oval(coat,0,1.545,.696,.219,.557,.285,.49);
 b.oval(ink,0,1.646,.488,.133,.56,.108,.526);
 b.oval(boot,0,1.513,-.068,.344,.133,.481);
 for(const s of [-1,1]){
   b.box(rank?team:roles[r].color,s*.334,1.242,-.15,.053,heavy?.604:.456,.971);
   b.box(brass,s*.362,heavy?.96:1.045,-.15,.022,.037,.966);
   b.box(ivory,s*.368,1.231,-.453,.028,.156,.156,.785);
   if(heavy)b.oval(rank?brass:steel,s*.258,1.35,.571,.103,.26,.267,.186);
   b.beam(boot,[s*.323,1.494,.289],[s*.306,1.107,.724],.032);
   b.beam(leather,[s*.25,1.73,.304],[s*.137,1.825,1.203],.013)
 }
 b.bone=Bone.Muzzle;
 b.oval(coat,0,1.953,.921,.183,.263,.241,.07);
 b.oval(coat,0,1.818,1.118,.137,.167,.338,.606);
 b.oval(0x392d26,0,1.685,1.331,.135,.122,.16,.406);
 b.oval(ivory,0,1.985,1.152,.032,.185,.032,-.834);
 for(const s of [-1,1]){
   b.loft(coat,[[2.102,.051,.046,.898,s*.076],[2.208,.055,.034,.906,s*.092],[2.308,.025,.021,.926,s*.105],[2.346,.005,.008,.931,s*.11]],.001);
   b.oval(ink,s*.094,2.219,.937,.032,.086,.011,.138,-s*.185);
   b.oval(coat,s*.149,2.016,1.025,.038,.043,.064,.39);
   b.oval(ink,s*.171,1.995,1.041,.021,.024,.034);
   if(b.fine)b.oval(0xdacaa5,s*.189,2.003,1.051,.004,.004,.005);
   b.oval(ink,s*.088,1.723,1.421,.023,.024,.036,.697);
   if(b.mid){
     b.beam(leather,[s*.167,2.075,.884],[s*.076,2.068,1.124],.014);
     b.beam(leather,[s*.076,2.068,1.124],[-s*.001,2.065,1.144],.014);
     b.beam(ink,[s*.104,1.611,1.274],[s*.094,1.636,1.432],.008);
     b.pin(s*.166,2.087,.885,.022)
   }
   b.beam(boot,[s*.168,2.104,.815],[s*.127,1.737,1.272],.023);
   b.oval(brass,s*.137,1.779,1.241,.021,.033,.033)
 }
 b.cyl(leather,0,1.784,1.228,.161,.16,.051,12,-.932);
 b.bone=Bone.Tail;
 b.loft(ink,[[.332,.054,.068,-1.17],[.681,.11,.082,-1.093],[1.156,.067,.059,-.962],[1.379,.065,.082,-.797]],.006);
 for(let j=0;j<4;j++){
   const x=(j%2?1:-1)*.188,front=j<2,z=front?.522:-.578,k=z+(front?-.03:-.159);
   b.bone=Bone.Front+j*2;
   b.loft(coat,[[.568,.054,.061,k,x],[.768,.082,.098,z,x],[1.087,.133,.177,z+.068,x],[1.311,.12,.127,z,x]]);
   b.bone++;
   b.oval(coat,x,.603,k,.07,.071,.074);
   b.loft(coat,[[.121,.049,.05,z,x],[.226,.064,.061,z-.038,x],[.455,.046,.048,k,x],[.615,.058,.065,k,x]]);
   b.band(ivory,.171,.055,.064,.095,z-.011,x);
   b.loft(ink,[[.014,.084,.099,z+.031,x],[.05,.078,.093,z+.024,x],[.131,.058,.064,z,x]])
 }
}
function wagon(b:Tailor,r:Role,rank:number){
 const g=caravan(r,rank);g.updateMatrixWorld(true);
 g.traverse(o=>{
   if(!(o instanceof T.Mesh))return;
   const name=o.parent!.name;
   b.bone=name==='rig'?Bone.Chest:name==='arm'?Bone.Head:name.startsWith('wheel')?Bone.Front+['wheel-1-1','wheel-11','wheel1-1','wheel11'].indexOf(name):Bone.Base;
   b.mat.copy(o.matrixWorld);
   b.add(o.geometry,0xffffff,0,0,0);
   o.geometry.dispose()
 })
}
export function figure(r:Role,rank:number,level:number,variant:number){
 const b=new Tailor(level);
 if(wheeled(r))wagon(b,r,rank);
 else{
   if(mounted(r))horse(b,r,rank);
   dress(b,r,rank);limbs(b,r,rank);face(b,r,rank,variant);
   if(civilian(r))loads(b)
   if(r==='petard'){
     b.bone=Bone.Chest
     b.cyl(0x973515,0,1.23,-.34,.211,.218,.61,10)
     for(const y of [.967,1.22,1.48])b.cyl(y===1.22?brass:gunmetal,0,y,-.34,.226,.226,.054,10)
     b.beam(linen,[0,1.52,-.34],[.094,1.72,-.42],.022)
     b.oval(0xff9c31,.096,1.735,-.42,.046,.069,.046)
     for(const s of [-1,1])b.beam(leather,[s*.14,1.46,-.29],[s*.14,1.25,.132],.028)
   }
 }
 const geo=b.finish();geo.boundingSphere=new T.Sphere(new T.Vector3(0,1.27,0),r==='siegetower'?4.6:2.7);
 return geo
}
