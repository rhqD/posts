import {Builder,color} from './mesh';

const oak=0x845335,tar=0x422a21,brass=0xc89749,rope=0x664934;
export function boat(red:boolean,role='transport',rank=0){
 const b=new Builder(),team=red?0x9c291b:0x1e5394,linen=role==='fireship'?0xbe6330:role==='cannonship'?0x8da19b:role==='trader'?0xebaf54:role==='galley'?0xbacbd2:0xf6dda1;
 // Tapered clinker hull and gunwales, local bow along +Z.
 for(let i=-9;i<=9;i++){
   const z=i*.255,t=Math.abs(i)/10,w=1.05-.86*t**2.3,y=.16+.32*t**3;
   b.box(tar,0,y-.26,z,w*1.54,.63,.27);
   b.box(i%3?oak:0x74462a,0,y+.08,z,w*1.91,.49,.26);
   b.box(0xb28453,0,y+.33,z,w*1.74,.09,.24);
   for(const s of [-1,1]){
     b.box(team,s*w*.96,y+.355,z,.17,.19,.27);
     b.box(brass,s*w*.96,y+.472,z,.185,.052,.27)
   }
 }
 b.beam(tar,[0,.12,2.2],[0,1.33,2.64],.13);
 b.beam(oak,[0,.94,2.51],[0,1.32,3.09],.068);
 // Powder rafts keep a low, reinforced deck with exposed casks and a
 // raised, red fuse rack. The short rig leaves the powder stores visible.
 if(role==='demolition'){
   for(const s of [-1,1]){
     b.beam(tar,[s*.91,.68,-1.6],[s*.91,.68,1.6],.14);
     for(let k=-2;k<=2;k++){
       const x=s*.395,z=k*.67;
       b.cyl(k%2?0x9c4933:0x7c3523,x,1.01,z,.32,.32,.85,10);
       for(const y of [.72,1.26])b.cyl(rank?brass:tar,x,y,z,.336,.336,.079,10);
       b.cyl(0x311d19,x,1.445,z,.12,.14,.11,8)
     }
     b.beam(brass,[s*.33,1.45,1.5],[0,1.57,1.94],.035)
   }
   b.cyl(tar,0,1.67,-1.96,.055,.077,2.42,8);
   b.box(team,0,2.46,-2.67,.05,.65,1.47);
   b.cyl(0xf08427,0,1.56,1.95,.12,.19,.4);
   for(let i=0;i<rank;i++)b.box(brass,0,1.52,-1.2+i*.45,1.64,.08,.14)
   return b.geometry()
 }
 b.cyl(tar,0,2.77,0,.05,.12,5.22,9);
 b.beam(oak,[-1.62,4.69,0],[1.62,4.69,0],.069);
 for(const s of [-1,1]){
   b.beam(rope,[0,5.04,0],[0,.94,s*2.22],.023);
   b.beam(rope,[0,4.22,0],[s*.96,.63,-.34],.022);
   b.box(oak,0,.72,s*1.4,1.32,.15,.34)
 }
 // The sail bows with the wind. Seams, side stripes and a pennant carry team colours.
 if(role!=='fishing')for(let i=0;i<10;i++){
   const t=i/10,y=4.66-2.84*t,a=.12+.6*Math.sin(t*3.14),c=.12+.6*Math.sin((t+.1)*3.14);
   const h=Math.hypot(.284,a-c),tilt=Math.atan2(a-c,.284);
   for(let j=-4;j<=4;j++){
     const width=.323-.075*t;
     b.box(Math.abs(j)===4||!j&&i>2&&i<7?team:linen,j*width,y-.142,(a+c)/2,width+.005,h+.016,.035,tilt)
   }
 }
 b.box(team,0,5.11,-.62,.045,.42,1.3);b.cyl(brass,0,5.41,0,.085,.1,.15);
 if(role==='fishing'){
   for(const s of [-1,1]){
     b.beam(oak,[.6*s,1,-1],[2*s,2.4,.85],.066);
     for(let i=0;i<7;i++){
       const t=i/7;
       b.beam(rope,[s*2,2.4,t+.12],[s*.96,1,t+.28],.03,4);
       b.beam(rope,[s*(1+t),1+1.4*t,.13],[s*(1+t),1+1.4*t,1.07],.028,4)
     }
     b.cyl(0xa86f32,.44*s,.88,-.71,.34,.32,.79,8)
   }
 }else if(role==='trader'){
   for(let i=-1;i<=1;i++)for(const side of [-1,1]){
     b.box(i?0xa66a36:0x86502d,side*.45,.92,i*.82,.72,.75,.72);
     b.box(rope,side*.45,1.31,i*.82,.1,.06,.78)
   }
 }else if(role==='fireship'){
   // Two copper siphons, riveted pressure pots and side shields.
   for(const s of [-1,1]){
     b.cyl(0x8e4122,s*.46,1.06,-.91,.42,.37,.95,10);
     b.cyl(brass,s*.46,1.62,-.91,.18,.42,.28,10);
     b.beam(brass,[s*.46,1.56,-.91],[s*.42,1.34,1.46],.085,7);
     b.box(tar,s*.36,.91,1.54,.54,.57,.91);
     b.cyl(0x93572a,s*.36,1.32,2.04,.15,.23,1.82,10,1.57);
     b.cyl(brass,s*.36,1.32,2.93,.22,.16,.29,10,1.57);
     b.cyl(0x341b16,s*.36,1.32,3.09,.15,.15,.05,10,1.57);
     for(let j=-1-rank;j<=1+rank;j++)b.box(j%2?team:brass,s*1.01,.94,j*.43,.09,.51,.39)
   }
 }else if(role==='cannonship'){
   // A reinforced forecastle carries a chase gun on a timber carriage.
   b.box(tar,0,1.01,1.34,1.54,.87,1.35);
   b.box(oak,0,1.46,1.34,1.7,.12,1.46);
   b.cyl(0x343234,0,1.8,2.02,.24,.37,2.46,12,1.51);
   for(const z of [.96,1.47,2.96,3.22]){
     const r=.45-.05*z;
     b.cyl(rank?brass:0x645952,0,1.8+.061*(z-2),z,r,r,.118,12,1.51)
   }
   b.cyl(0x15191b,0,1.88,3.3,.185,.185,.07,10,1.51);
   for(const s of [-1,1]){
     b.box(team,.45*s,1.64,1.36,.18,.43,1.26);
     b.box(tar,s*.92,.94,0,.16,.65,3.5);
     for(let j=-2;j<=2;j++)b.box(brass,s*1.02,1.05,j*.63,.08,.14,.38);
     b.beam(tar,[.66*s,.97,-1.9],[.66*s,2.15,-1.9],.088)
   }
   b.box(team,0,2.18,-1.71,1.72,.18,1.2);b.box(brass,0,2.28,-1.71,1.58,.09,1.06)
 }else if(role==='galley'){
   for(const s of [-1,1])for(let i=-3;i<=3;i++){
     b.beam(oak,[s*.71,.78,i*.49],[s*1.88,.025,i*.49-.56],.045);
     b.cyl(rank?brass:team,s*.97,.78,i*.49,.22,.22,.082,10,0,0,1.57)
   }
   b.box(tar,0,.94,-1.67,1.19,.88,.8);b.box(team,0,1.45,-1.67,1.35,.15,.98)
 }
 if(role==='transport')for(const s of [-1,1])for(let i=0;i<13;i++){
   const t=i/13;
   b.rock(0x99c5b3,s*(.75+t*1.11),.018,1-5*t,.12-.048*t,.03,.32,.39*s)
 }
 return b.geometry()
}
