import * as T from 'three';
import {Builder,color,time} from './mesh';
import {worn} from './surfaces';
import {tau} from './map';

// The mesh is built in metres. Armour is lofted across transverse sections.
// The first component of "part" is the joint, the second is the surface treatment.
type Ring=[number,number,number,number?,number?]; // height, radii, fore-aft offset, side offset
type P=[number,number,number];
const iron=0x758292,edge=0x9ba6af,dark=0x313a45,gilt=0xa17b3e,gold=0xd7ac62,
  hide=0x442719,black=0x161419,brown=0x785033,mail=0x444955,linen=0xe4d6ad;
const dye=0xfc00cb,deep=0xfc00ca,bright=0xfc00c9;
const metals=new Set([iron,edge,dark,gilt,gold]);
const cache=new Map<string,T.BufferGeometry>();
class Suit extends Builder{
  tags:number[]=[];
  joint=0;
  tier:number;
  constructor(tier:number){super();this.tier=tier}
  tag(c:number){
    const group=metals.has(c)?1:c===mail?2:c===dye||c===bright||c===deep?3:0;
    const count=this.positions.length/3;
    for(let i=this.tags.length/2;i<count;i++){
      this.tags.push(this.joint,group);
      if(group===3){this.colors[i*3]=-1;this.colors[i*3+1]=c===bright?1.32:c===deep?.43:1;}
    }
  }
  add(geo:T.BufferGeometry,c:number,...args:any[]){
    super.add(geo,c,...args as [number,number,number]);this.tag(c);return this;
  }
  loft(c:number,rings:Ring[],n=[5,8,16][this.tier],start=0,arc=tau,flute=0){
    const v:number[]=[],idx:number[]=[],full=arc===tau,cols=n+(full?0:1);
    for(const [y,w,h,z=0,x=0] of rings){
      for(let j=0;j<cols;j++){
        const a=start+arc*j/n;
        v.push(x+Math.sin(a)*w,y,z+Math.cos(a)*h+flute*Math.cos(a*6));
      }
    }
    for(let i=0;i<rings.length-1;i++)for(let j=0;j<n;j++){
      const a=i*cols+j,b=i*cols+(j+1)%cols;
      idx.push(a,b,b+cols,a,b+cols,a+cols)
    }
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute(v,3));geom.setIndex(idx);geom.computeVertexNormals();
    this.add(geom,c,0,0,0);return this;
  }
  rim(c:number,y:number,w:number,d:number,h:number,z=0,x=0){
    this.loft(c,[[y-h*.5,w*.965,d*.97,z,x],[y-h*.33,w,d,z,x],[y+h*.42,w,d,z,x],[y+h*.5,w*.964,d*.97,z,x]]);
  }
  orb(c:number,x:number,y:number,z:number,w:number,h=w,d=w,rx=0,rz=0,segments=0){
    const n=segments||[5,7,12][this.tier],key='ball'+n;
    if(!cache.has(key))cache.set(key,new T.SphereGeometry(1,n,Math.ceil(n*.66)));
    this.add(cache.get(key)!,c,x,y,z,w,h,d,rx,0,rz);
  }
  pin(x:number,y:number,z:number,r=.009){this.orb(gold,x,y,z,r,r,r,0,0,5)}
  // Curved, double-sided cloth with vertical folds and a woven border.
  cloak(){
    const cols=[4,8,18][this.tier],rows=[2,4,9][this.tier];
    const prev=this.joint;this.joint=8;
    for(let layer=0;layer<(this.tier?2:1);layer++){
      const v:number[]=[],idx:number[]=[];
      for(let r=0;r<=rows;r++){
        for(let i=0;i<=cols;i++){
          const a=i/cols*2-1;
          const t=layer?.935+r/rows*.026:r/rows;
          const fold=Math.cos(a*13+t*.9)*(.013+.019*t);
          v.push(a*(.228+t*.088),1.505-t*.903-a*a*.09+.016*Math.sin(6*a)*t,-.11-t*.22+fold-a*a*.03-layer*.008);
          if(r&&i){
            const p=r*(cols+1)+i;
            idx.push(p-cols-2,p-cols-1,p,p-cols-2,p,p-1);
          }
        }
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals();
      this.add(g,layer?gilt:dye,0,0,0);
      if(!layer){g.setIndex(idx.reverse());g.computeVertexNormals();this.add(g,deep,0,.001,.009)}
    }
    this.joint=prev;
  }
  finish(){
    const g=this.geometry();g.setAttribute('part',new T.Float32BufferAttribute(this.tags,2));return g
  }
}
function lower(b:Suit){
  const med=b.tier>0,fine=b.tier===2;
  for(const s of [-1,1]){
    const x=.116*s;
    b.joint=s===1?1:2;
    b.loft(mail,[[.48,.074,.082,.039,x],[.93,.102,.105,0,.102*s]],med?8:5);
    if(med){
      b.loft(iron,[[.56,.078,.09,.039,x],[.77,.101,.111,.018,.109*s],[.855,.103,.111,.01,.103*s]],fine?11:6,-1.47,2.94);
      b.orb(dark,x,.511,.073,.097,.084,.091);
      b.orb(iron,x,.52,.104,.088,.072,.071);
    }
    b.joint=s===1?3:4;
    b.loft(dark,[[.084,.064,.075,-.013,x],[.53,.071,.082,.04,x]],med?8:5);
    if(med){
      b.loft(iron,[[.136,.056,.066,0,x],[.336,.088,.09,0,x],[.474,.077,.082,.031,x]]);
      if(fine){
        for(const [h,w,d,z] of [[.168,.07,.078,0],[.419,.088,.095,.016]]){
          b.rim(hide,h,w,d,.029,z,x);b.box(gilt,x+s*w,h,z,.012,.027,.042);
        }
        b.rim(edge,.452,.086,.094,.019,.024,x);
      }
    }
    b.loft(hide,[[.019,.09,.164,.061,x],[.091,.089,.152,.049,x],[.174,.068,.085,0,x]],med?9:5);
    if(med)b.orb(iron,x,.086,.115,.09,.058,.121);
    if(fine){
      b.orb(black,x,.031,.068,.095,.032,.166);
      for(let j=0;j<3;j++)b.orb(dark,x,.114-j*.012,.084+j*.04,.093,.038,.049);
      b.pin(x,.532,.176,.012)
    }
  }
  b.joint=0;
}
function chest(b:Suit){
  const med=b.tier>0,fine=b.tier===2;
  b.loft(dye,[[.698,.252,.186],[.955,.196,.146],[1.37,.235,.15],[1.462,.228,.124]]);
  if(med){
    b.loft(mail,[[.79,.249,.177],[1.07,.183,.136]]);
    b.loft(deep,[[.675,.26,.195],[.704,.257,.191]]);
    b.loft(dye,[[.674,.259,.197],[1.018,.187,.162]],fine?12:4,-.387,.774);
    b.loft(gilt,[[.676,.262,.2],[.691,.262,.2]],6,-.39,.78);
    for(const s of [-1,1])for(let i=0;i<(fine?4:2);i++){
      const y=.812+i*(fine?.056:.108),r=.25-i*(fine?.015:.031);
      b.loft(i%2?dark:iron,[[y-.023,r,.197-(y-.8)*.136],[y,r+.006,.202-(y-.8)*.136],[y+(fine?.062:.112),r-.014,.182-(y-.8)*.136]],fine?9:4,s<0?-1.73:.426,1.304);
    }
  }
  b.loft(iron,med?[[1.004,.166,.135],[1.142,.184,.157,.009],[1.301,.237,.186,.015],[1.398,.243,.163,.012],[1.476,.155,.133],[1.485,.068,.061]]:[[1,.173,.139],[1.37,.248,.182],[1.49,.079,.075]]);
  b.loft(hide,[[.972,.205,.165],[1.062,.201,.164]]);
  b.box(gilt,0,1.015,.176,.105,.077,.031);
  if(med){
    b.box(hide,0,1.016,.195,.067,.041,.012);
    b.rim(gilt,1.075,.192,.162,.02);
    b.loft(dark,[[1.402,.206,.173,.01],[1.488,.141,.139],[1.54,.116,.12]]);
    b.rim(gilt,1.504,.14,.139,.02);
    b.loft(mail,[[1.474,.118,.123],[1.633,.097,.095]]);
    for(const s of [-1,1]){
      b.orb(gilt,s*.157,1.398,.146,.039,.039,.016);
      if(fine){
        b.pin(.157*s,1.398,.166,.015);
        b.beam(gilt,[0,1.134,.174],[s*.116,1.292,.18],.006);
        b.beam(gilt,[s*.116,1.292,.18],[s*.15,1.395,.151],.006);
        for(let i=0;i<4;i++){
          const a=s*(.47+i*.32);
          b.pin(Math.sin(a)*.204,1.012,Math.cos(a)*.166)
        }
        b.loft(hide,[[.886,.064,.071,.027,s*.225],[.976,.07,.075,.029,s*.224],[1.017,.056,.068,.021,s*.22]],9);
        b.box(gilt,s*.223,.954,.103,.025,.043,.014)
      }
    }
    if(fine){
      for(let k=-3;k<=3;k++){
        const t=k*.021;
        b.beam(gilt,[t,1.19,.177-Math.abs(t)*.14],[t*1.82,1.32,.204-Math.abs(t)*.42],.004,5);
      }
      for(const s of [-1,1]){
        b.beam(hide,[s*.142,1.39,.154],[s*.069,1.468,.146],.015,6);
        for(let j=0;j<5;j++)b.pin(s*(.047+j*.025),1.379-j*.021,.192-Math.pow(j,2)*.0018,.005)
      }
    }
    b.orb(gilt,0,1.307,.202,.047,.063,.011);
    b.orb(deep,0,1.307,.215,.026,.039,.009);
    if(fine){
      b.rim(gilt,1.411,.21,.169,.012,.009);
      for(const h of [1.113,1.166])b.rim(dark,h,.189+(h-1.1)*.29,.159+(h-1.1)*.24,.014,.012)
    }
  }
  b.cloak()
}
function helmet(b:Suit,style:number){
  const med=b.tier>0,fine=b.tier===2;
  b.joint=7;
  b.loft(black,[[1.513,.089,.096,.02],[1.61,.122,.137,.021],[1.73,.116,.118,.02]]);
  const ornate=style===1||style===2;
  b.loft(style===2?dark:iron,med?
    [[1.56,.126,.127,.004],[1.686,.147,.153,.002],[1.759,.134,.145],[1.814,.087,.108,-.006],[1.84,.016,.029,-.014],[1.842,.001,.001]]:
    [[1.554,.122,.133],[1.723,.151,.156],[1.838,.023,.027]]);
  if(med){
    const n=fine?18:9;
    b.loft(dark,[[1.515,.104,.135,.034],[1.599,.14,.162,.012],[1.686,.149,.162,.012]],n,-1.66,3.32);
    b.loft(black,[[1.659,.159,.179,.016],[1.689,.152,.175,.016]],n,-1.49,2.98);
    b.loft(iron,[[1.53,.096,.14,.037],[1.591,.14,.168,.021],[1.657,.154,.203,.012]],n,-1.47,2.94);
    b.loft(ornate?gilt:edge,[[1.681,.158,.199,.011],[1.705,.158,.17,.009],[1.724,.144,.151,.005]],n,-1.73,3.46);
    b.box(ornate?gold:edge,0,1.66,.207,.021,.066,.022,-.33);
    for(const s of [-1,1]){
      b.orb(gilt,s*.153,1.657,.011,.013,.026,.026);
      if(fine){
        b.pin(s*.158,1.657,.011,.009);
        for(let i=0;i<4;i++){
          const a=s*(.196+i*.187);
          b.orb(black,Math.sin(a)*.148,1.601,Math.cos(a)*.186+.016,.006,.021,.007,.47);
        }
        for(let i=0;i<4;i++){
          const a=s*(.27+i*.35);
          b.pin(.158*Math.sin(a),1.697,.01+.181*Math.cos(a),.006)
        }
      }
    }
    if(fine){
      b.loft(ornate?gilt:edge,[[1.709,.16,.17,.015],[1.773,.13,.143,.005],[1.824,.091,.105],[1.854,.033,.029]],5,-.089,.178);
      b.loft(edge,[[1.519,.105,.148,.035],[1.534,.109,.145,.038]],16,-1.53,3.06)
    }
  }
  if(style!==0){
    b.cyl(gilt,0,1.842,-.019,.045,.053,.063,7);
    b.orb(dye,0,1.898,-.074,.032,.057,.112,.45);
    if(fine)for(let k=0;k<8;k++){
      const dx=(k-3.5)*.009;
      b.orb(k%2?bright:deep,dx,1.922+.013*Math.cos(k*2),-.134,.01,.041,.132,.19+.016*k);
    }
    if(med){
      b.orb(bright,.001,1.904,-.194,.037,.054,.129,-.473);
      b.orb(deep,.002,1.811,-.281,.035,.14,.053,.53);
      if(fine)for(const s of [-1,1])b.orb(dye,s*.029,1.837,-.228,.017,.111,.041,.72)
    }
  }
  b.joint=0;
}

function heraldry(b:Suit,style:number){
  const fine=b.tier===2,med=b.tier>0;
  b.place(.293,1.1,.289,.31);
  if(style===2){
    b.cyl(gilt,0,0,0,.307,.319,.064,med?24:10,Math.PI/2);
    b.cyl(dye,0,0,.039,.274,.286,.032,med?24:10,Math.PI/2);
    b.orb(gilt,0,0,.058,.089,.089,.055);
    if(med)for(let i=0;i<8;i++){
      const a=i*tau/8;
      b.box(linen,.15*Math.sin(a),.15*Math.cos(a),.063,.025,.119,.012,0,0,-a);
      if(fine)b.pin(.242*Math.sin(a),.242*Math.cos(a),.061,.013);
    }
  }else{
    const face=(c:number,r:number,z:number)=>{
      const path=[[0,-.422],[.151,-.282],[.241,-.066],[.243,.272],[0,.318],[-.243,.272],[-.241,-.066],[-.151,-.282]];
      const geo=new T.BufferGeometry(),points=[0,0,z+.037],idx:number[]=[];
      for(const [x,y] of path)points.push(x*r,y*r,z-.108*Math.abs(x));
      for(let j=0;j<8;j++)idx.push(0,j+1,(j+1)%8+1);
      geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
      geo.setIndex(idx);geo.computeVertexNormals();b.add(geo,c,0,0,0);
      if(r===1){
        geo.setIndex(idx.reverse());geo.computeVertexNormals();b.add(geo,hide,0,0,-.007);
      }
    };
    face(gilt,1,0);face(deep,.94,.012);face(dye,.894,.024);
    if(med){
      b.box(gold,0,-.03,.064,.041,.503,.017);
      for(const s of [-1,1]){
        b.box(linen,s*.088,.102,.055,.164,.054,.019,0,.161*s);
        b.box(gold,s*.034,.171,.065,.026,.088,.012,0,0,-.529*s);
        b.box(gold,s*.068,-.051,.055,.033,.194,.014,0,.13*s,-.762*s);
        b.box(gold,s*.119,.091,.048,.033,.123,.011,0,.18*s,.098*s);
        if(fine){
          for(const [x,y] of [[.187,.218],[.189,.016],[.153,-.123],[.098,-.224]])b.pin(s*x,y,.046-x*.11,.011);
          b.box(linen,.067*s,-.156,.053,.018,.12,.012,0,0,-.734*s)
        }
      }
      b.orb(gilt,0,.093,.081,.052,.052,.018);
      if(fine)b.orb(deep,0,.093,.099,.024,.024,.013);
    }else b.box(linen,0,.058,.067,.161,.161,.014,0,0,.785);
  }
  b.place(0,0,0);
}
function arms(b:Suit,style:number){
  const med=b.tier>0,fine=b.tier===2;
  for(const s of [-1,1]){
    const x=s*.281;
    b.joint=s===1?5:6;
    b.loft(mail,[[1.053,.069,.078,.108,x],[1.18,.084,.091,.012,x],[1.401,.094,.092,0,x*.91]],med?9:5);
    b.loft(iron,[[1.32,.115,.145,.008,x*.953],[1.436,.118,.136,0,x*.925],[1.514,.029,.06,0,x*.838]],med?11:5);
    if(med){
      b.rim(gilt,1.322,.123,.148,.023,.009,x*.952);
      for(let i=0;i<2;i++){
        b.loft(i?dark:iron,[[1.197+i*.055,.101,.118,.015,x],[1.27+i*.055,.094,.109,.006,x]]);
        if(fine)b.rim(edge,1.202+i*.055,.106,.12,.013,.013,x);
      }
      b.orb(dark,x,1.085,.02,.093,.089,.095);
      if(fine){
        for(let i=0;i<4;i++){
          const a=.23+i*.36;b.pin(x*.95+s*.121*Math.sin(a),1.348,.009+.145*Math.cos(a));
        }
        b.orb(gilt,x,1.409,.144,.027,.027,.012)
      }
    }
    b.loft(dark,[[1.045,.069,.071,.155,x],[1.15,.086,.088,.087,x]],med?9:5);
    if(med)b.orb(iron,x,1.095,.123,.073,.082,.135,.45);
    b.orb(hide,x,1.055,.225,.074,.077,.079);
    if(fine){
      b.cyl(gilt,x,1.061,.192,.074,.074,.017,11,1.87);
      for(let i=0;i<4;i++)b.orb(iron,x+s*.042,1.016+.026*i,.239,.041,.016,.055,0,0,7)
    }
  }
  b.joint=5;heraldry(b,style);
  b.joint=6;
  if(style===1){
    b.cyl(brown,-.3,1.643,.25,.021,.025,3.156,7);
    b.cyl(gilt,-.3,3.26,.25,.004,.067,.204,7);
    b.joint=9;
    for(let i=0;i<(med?12:4);i++){
      const width=1.12/(med?12:4),x=(i+.5)*width;
      b.box(dye,-.3-x,2.813,.25,width+.004,.657-.05*x,.018);
      if(med)for(const s of [-1,1])b.box(gold,-.3-x,2.813+s*(.286-.025*x),.25,width+.004,.027,.03)
    }
    b.box(linen,-.787,2.806,.25,.077,.394,.042);
    b.box(linen,-.787,2.866,.25,.316,.074,.044);
  }else{
    b.cyl(hide,-.296,1.034,.245,.027,.026,.318,6,.196);
    b.orb(gilt,-.296,.894,.215,.039,.044,.039);
    b.box(gilt,-.296,1.161,.269,.201,.034,.043,.197);
    b.loft(edge,[[1.176,.044,.019,.271,-.296],[1.691,.035,.017,.368,-.296],[1.879,.002,.002,.408,-.296]],4);
    if(fine)b.beam(dark,[-.296,1.177,.291],[-.296,1.657,.38],.004);
  }
}
export function knight(tier:number,style:number){
  const b=new Suit(tier);lower(b);chest(b);arms(b,style);helmet(b,style);
  return b.finish()
}


const rig=`
  attribute vec3 anim;
  attribute vec2 part;
  uniform float elapsed;
  vec2 turn(vec2 p,float a){
    float s=sin(a),c=cos(a);
    return mat2(c,s,-s,c)*p;
  }
  void pose(inout vec3 v,inout vec3 n){
    float id=part.x;
    float stepCycle=anim.x;
    float lean=anim.y;
    float swing=mod(id,2.)==1.?stepCycle:-stepCycle;
    float breath=.012*sin(elapsed*2.34+instanceMatrix[3].x*1.55);
    if(id>=1. && id<=4.){
      if(id>2.){
        float bend=.48*max(swing,0.);
        v.yz=turn(v.yz-vec2(.51,.035),bend)+vec2(.51,.035);
        n.yz=turn(n.yz,bend);
      }
      float leg=-swing*.368;
      v.yz=turn(v.yz-vec2(.927,0.),leg)+vec2(.927,0.);
      n.yz=turn(n.yz,leg);
    }else{
      if(id==5.||id==6.||id==9.){
        float a=swing*.16+(id==6.?lean*1.36:-lean*.17);
        if(id==9.)a=-stepCycle*.16;
        v.yz=turn(v.yz-vec2(1.39,0.),a)+vec2(1.39,0.);
        n.yz=turn(n.yz,a);
      }
      if(id==7.){
        float a=sin(elapsed*1.1+instanceMatrix[3].z)*.109;
        v.xz=turn(v.xz,a);n.xz=turn(n.xz,a);
      }
      if(id==8.){
        v.z+=(1.47-v.y)*(.05*sin(elapsed*3.3+v.x*5.+v.y*5.)-.127*abs(stepCycle));
      }
      if(id==9.)v.z+=max(0.,-v.x-.305)*.12*sin(v.x*5.+elapsed*3.);
      float rock=lean*.19+breath+.017*stepCycle;
      v.yz=turn(v.yz-vec2(.987,0.),rock)+vec2(.987,0.);
      n.yz=turn(n.yz,rock);
      v.y+=breath*.48;
    }
    v.y-=.035*abs(stepCycle);
  }
`;
const varying=`
  varying float finishKind;
  varying vec3 localPos;
`;
export function armourMaterial(){
  const m=new T.MeshPhongMaterial({vertexColors:true,specular:0x989183,shininess:48});
  m.onBeforeCompile=shader=>{
    shader.uniforms.elapsed=time;shader.uniforms.patina={value:worn};
    shader.vertexShader=rig+varying+shader.vertexShader
     .replace('#include <color_vertex>',`#include <color_vertex>
       vColor.xyz=color.x<0.?instanceColor*color.y:color;
       vColor.xyz=mix(vColor.xyz,vec3(.8,.49,.25),anim.z*.53);
       finishKind=part.y;localPos=position;`)
     .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
       vec3 posed=position;pose(posed,objectNormal);`)
     .replace('#include <begin_vertex>','vec3 transformed=posed;');
    shader.fragmentShader=varying+'uniform sampler2D patina;\n'+shader.fragmentShader
     .replace('#include <specularmap_fragment>',`#include <specularmap_fragment>
       bool isMetal=abs(finishKind-1.)<.2;
       specularStrength=isMetal?.36:.018;
       float grain=fract(sin(dot(floor(localPos*312.),vec3(8.103,76.38,42.2)))*4512.7);
       vec2 coords=vec2(localPos.x+localPos.z*.72,localPos.y+.24*localPos.z);
       float ox=texture2D(patina,coords*1.57).r;
       float streak=texture2D(patina,coords*vec2(3.45,.48)).r;
       float stain=mix(ox,streak,.5);
       diffuseColor.rgb*=.785+.292*grain;
       diffuseColor.rgb*=.49+.8*stain;
       if(finishKind>2.5){
         float mud=(1.-smoothstep(.53,1.1,localPos.y))*(1.-stain);
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.154,.083,.032),mud*.72);
       }
       if(isMetal)specularStrength*=.28+stain;

       if(finishKind>1.5&&finishKind<2.5){
         vec2 ring=vec2((localPos.x+.37*localPos.z)*67.,localPos.y*84.);
         ring.x+=.5*mod(floor(ring.y),2.);
         diffuseColor.rgb*=.56+.88*smoothstep(.23,.46,length(fract(ring)-.5));
       }
     `)
     .replace('#include <opaque_fragment>',`
       if(isMetal){
         vec3 V=normalize(vViewPosition);
         vec3 R=inverseTransformDirection(reflect(-V,normal),viewMatrix);
         float sky=smoothstep(-.04,.19,R.y);
         float rim=pow(1.-max(0.,dot(normal,V)),3.);
         vec3 ambient=mix(vec3(.29,.22,.17),vec3(.86,.95,1.16),sky);
         float line=pow(max(0.,1.-abs(R.y-.49)),9.);
         outgoingLight=outgoingLight*.62+diffuseColor.rgb*(ambient*(.43+line*.76)+rim*.59);
       }
       #include <opaque_fragment>`);
  };
  return m;
}
export function armourDepth(){
 const mat=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
 mat.onBeforeCompile=s=>{
   s.uniforms.elapsed=time;
   s.vertexShader=rig+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    vec3 unused=vec3(0.);pose(transformed,unused);`);
 };
 return mat;
}
