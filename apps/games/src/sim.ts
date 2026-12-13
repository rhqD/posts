import {camps,stone,bridges,river,bank,random,clamp,BATTLE,tau} from './map';
export const STRIDE=7, STEP=.05, MAX=1000;
const N=224, K=N*N, CELL=2, HALF=N/2;
const ix=(x:number)=>Math.floor(x*CELL)+HALF, at=(x:number,z:number)=>ix(z)*N+ix(x);
const blocked=new Uint8Array(K), moves=[1,N,-1,-N,N+1,N-1,-N-1,-N+1];
for(let k=0;k<K;k++){
  const x=(k%N+.5-HALF)/CELL,z=(Math.floor(k/N)+.5-HALF)/CELL;
  blocked[k]=+(Math.max(Math.abs(x),Math.abs(z))>49||
   (bank(x,z)<.69&&!bridges.some(b=>Math.abs(b-z)<1.72)));
}
function exclude(x:number,z:number,r:number){
 for(let j=ix(z-r);j<=ix(z+r);j++)for(let i=ix(x-r);i<=ix(x+r);i++){
    if(i>0&&j>0&&i<N&&j<N&&Math.hypot((i+.5-HALF)/CELL-x,(j+.5-HALF)/CELL-z)<r)blocked[j*N+i]=1;
 }
}
for(const o of stone)exclude(o.x,o.z,o.r+.21);
for(const {x,z} of camps)for(const dx of [-3.5,3.5])for(const dz of [-3,3])exclude(x+dx,z+dz,1.45);
export const open=(x:number,z:number)=>Math.abs(x)<49&&Math.abs(z)<49&&!blocked[at(x,z)];
const ox=(k:number)=>(k%N+.5-HALF)/CELL, oz=(k:number)=>(Math.floor(k/N)+.5-HALF)/CELL;
const q=new Int32Array(K);
function legal(k:number,d:number){
  return !blocked[k+d]&&(Math.abs(d)===1||Math.abs(d)===N||(!blocked[k+Math.sign(d)*N]&&!blocked[k+(d-Math.sign(d)*N)]));
}
// A shared distance field per order lets large groups route through the same crossings.
function field(goal:number){
  const dist=new Uint16Array(K).fill(65535);dist[goal]=0;
  let front=0,back=1;q[0]=goal;
  while(front<back){
    const k=q[front++],v=dist[k]+1;
    for(const d of moves)if(dist[k+d]===65535&&legal(k,d)){dist[k+d]=v;q[back++]=k+d}
  }
  return dist;
}
const connected=field(at(BATTLE,0));
function free(x:number,z:number,used?:Set<number>){
 const i=ix(clamp(x,-47,47)),j=ix(clamp(z,-47,47));
 let best=Infinity,k=0;
 for(let r=0;r<38;r++){
   for(let u=i-r;u<=i+r;u++)for(let v=j-r;v<=j+r;v++){
     if(Math.abs(u-i)<r&&Math.abs(v-j)<r||u<1||v<1||u>=N-1||v>=N-1)continue;
     const a=v*N+u,dist=(ox(a)-x)**2+(oz(a)-z)**2;
     if(dist<best&&connected[a]!==65535&&!used?.has(a)){k=a;best=dist}
   }
   if(best<(r+.5)**2*.25)break;
 }
 if(used)used.add(k);
 return k||at(BATTLE,0)
}
const posts=[[3.27,7.15],[8.05,1.81],[7.3,-4.12],[8.12,-10.3],[2.1,-8.28],[-4.4,-8.24],[-9.3,-3.2],[-10.9,-13.6],[-10,16],[-.7,16.8]];
type Order={x:number,z:number,flow:Uint16Array,manual:boolean};
type Unit={id:number,side:number,x:number,z:number,heading:number,speed:number,vx:number,vz:number,
  ox:number,oz:number,order:Order|null,hit:number,attack:number,cool:number,hp:number,rest:number,foe:number};
export type Mode='patrol'|'march'|'battle';
export type Command={type:'reset',mode:Mode,count:number}|{type:'move',ids:number[],x:number,z:number};
export class Simulation{
  units:Unit[]=[];
  mode:Mode='patrol';ticks=0;points=[0,0,0,0];
  rng=random(815);
  heads=new Int32Array(N*N);next=new Int32Array(MAX);
  data=new Float32Array(0);
  constructor(count=800,mode:Mode='patrol'){this.reset(count,mode)}
  reset(count:number,mode:Mode){
    this.ticks=0;this.units=[];this.mode=mode;this.points.fill(0);this.rng=random(815);
    const per=count/4;
    this.data=new Float32Array(STRIDE*count);
    const used=new Set<number>();
    for(let i=0;i<count;i++){
      const side=i%4,c=camps[side],sx=-Math.sign(c.x),sz=Math.sign(c.z),j=Math.floor(i/4);
      const row=Math.floor((j%25)/5)-2,col=(j%5)-2,group=Math.floor(j/25);
      let [dx,dz]=posts[group];
      let x=c.x+sx*(dx+col*1.09),z=c.z+sz*(dz+row*1.16);
      if(mode==='battle'){
        const w=Math.ceil(Math.sqrt(per));
        x=BATTLE-sx*(1+(j%w)*.69);z=sz*(1+Math.floor(j/w)*.69);
      }
      const k=free(x,z,used); x=ox(k);z=oz(k);
      this.units.push({id:i,side,x,z,vx:0,vz:0,speed:0,heading:mode==='battle'?Math.atan2(sx,-sz):sz>0?.65:3.65,
       ox:x,oz:z,order:null,attack:0,cool:this.rng()*1.42,hit:0,hp:4,rest:0,foe:-1});
    }
    if(mode==='march')this.march();
    this.write();
  }
  command(cmd:Command){
    if(cmd.type==='reset')this.reset(cmd.count,cmd.mode);
    else this.move(cmd.ids,cmd.x,cmd.z,true)
  }
  move(ids:number[],x:number,z:number,manual:boolean){
    if(!ids.length)return;
    const w=Math.ceil(Math.sqrt(ids.length)),used=new Set<number>();
    const target=free(x,z),flow=field(target);
    const list=ids.map(id=>this.units[id]).filter(Boolean).sort((a,b)=>a.z-b.z);
    for(let j=0;j<list.length;j+=w){
      const row=list.slice(j,j+w).sort((a,b)=>a.x-b.x);
      row.forEach((u,i)=>{
        const k=free(ox(target)+(i-(row.length-1)*.5)*.64,oz(target)+(j/w-(Math.ceil(list.length/w)-1)*.5)*.64,used);
        u.order={x:ox(k),z:oz(k),flow,manual};u.foe=-1;
      });
    }
  }
  march(){
    for(let s=0;s<4;s++){
      const c=camps[s],dir=Math.sign(c.x)*(Math.floor(this.ticks/460)%2?1:-1);
      this.move(this.units.filter(u=>u.side===s&&!u.order?.manual).map(u=>u.id),dir*14,Math.sign(c.z)*6,false)
    }
  }
  write(){
    for(const u of this.units){
      const i=u.id*STRIDE,b=this.data;
      b[i]=u.x;b[i+1]=u.z;b[i+2]=u.heading;b[i+3]=u.speed;b[i+4]=u.attack;b[i+5]=u.hit;b[i+6]=u.rest>0?-u.rest:u.hp;
    }
  }
  step(){
    this.ticks++;
    const t=this.ticks*STEP;
    if(this.mode==='march'&&this.ticks%460===0)this.march();
    const {units,heads,next}=this;
    heads.fill(-1);
    for(const u of units){
      if(u.rest>0)continue;
      const k=(Math.floor(u.z)+HALF)*N+Math.floor(u.x)+HALF;
      next[u.id]=heads[k];heads[k]=u.id;
    }
    for(const u of units){
      const {x,z,id,side,order}=u;
      u.cool-=STEP;u.hit=Math.max(0,u.hit-STEP*4.6);u.attack=Math.max(0,u.attack-STEP*2.52);
      if(u.rest>0){
        u.rest-=STEP;
        if(u.rest<=0){
          u.x=u.ox;u.z=u.oz;u.hp=4;u.cool=.4;u.attack=0;u.speed=u.hit=u.vx=u.vz=0;u.foe=-1;
        }
        continue;
      }
      let dx=0,dz=0,v=0,fx=0,fz=0;
      const k=(Math.floor(z)+HALF)*N+Math.floor(x)+HALF;
      let nearest=4.4,enemy=-1;
      for(let a=k-N;a<=k+N;a+=N)for(let b=a-1;b<=a+1;b++)for(let j=heads[b];j!==-1;j=next[j]){
        if(j===id)continue;
        const other=units[j],rx=x-other.x,rz=z-other.z,d2=rx*rx+rz*rz;
        if(d2<(this.mode==='battle'?.643:this.mode==='patrol'?.78:.42)){
          const d=Math.sqrt(d2)||.01,m=((this.mode==='battle'?.802:this.mode==='patrol'?.884:.648)-d)*(this.mode==='battle'?12:5.7)/d;
          fx+=rx*m;fz+=rz*m;
          if(d2<.00001)fx+=(id>j?1:-1)*.31;
        }
        if(this.mode==='battle'&&other.side!==side&&d2<nearest&&other.rest<=0){enemy=j;nearest=d2}
      }
      if(order){
        dx=order.x-x;dz=order.z-z;
        const dist=Math.hypot(dx,dz),cell=at(x,z),val=order.flow[cell];
        if(dist>1&&val>1){
          let best=val,bias=Infinity,idx=cell;
          for(const d of moves){
            const k=cell+d,num=order.flow[k];
            if(num>best||num===val||!legal(cell,d))continue;
            const f=(order.x-ox(k))**2+(order.z-oz(k))**2;
            if(num<best||f<bias){idx=k;bias=f;best=num}
          }
          if(idx!==cell){
            const tx=ox(idx)-x,tz=oz(idx)-z;
            if(dist>11||val>dist*2.32+3||bank(x,z)<1.45||!open(x+dx/dist*.69,z+dz/dist*.69)){dx=tx;dz=tz}
          }
        }
        v=dist<.21?0:Math.min(3.23,dist*3.7);
      }else if(this.mode==='battle'){
        if(enemy<0&&((id+this.ticks)%8===0||u.foe<0)){
          nearest=Infinity;
          for(let j=0;j<units.length;j++){
            const o=units[j];if(o.side===side||o.rest>0)continue;
            const d=(x-o.x)**2+(z-o.z)**2;
            if(d<nearest){enemy=j;nearest=d}
          }
        }else if(enemy<0)enemy=u.foe;
        u.foe=enemy;
        const foe=units[enemy];
        if(foe&&foe.rest<=0){
          dx=foe.x-x;dz=foe.z-z;
          if(dx*dx+dz*dz<1.74){
            if(u.cool<=0){
              u.cool=1.16+this.rng()*.7;u.attack=1;foe.hit=1;
              if(--foe.hp<=0){foe.rest=.54;this.points[side]++;u.foe=-1}
            }
          }else v=1.72+id%7*.13;
        }else{u.foe=-1;dx=BATTLE-x;dz=-z;v=1.2}
      }else{
        const team=Math.floor(id/100),a=t*.52+team*1.53;
        dx=u.ox+Math.sin(a)*(team===0?.43:team%2?.53:1.27)-x;
        dz=u.oz+(team===0?Math.sin(a-.24)*1.14:Math.cos(a)*(team%2?1.44:.63))-z;
        v=Math.min(1.14,Math.hypot(dx,dz)*3);
      }
      const d=Math.hypot(dx,dz)||1;
      u.vx+=(v*dx/d+fx-u.vx)*.54;u.vz+=(v*dz/d+fz-u.vz)*.54;
      const px=x+STEP*u.vx,pz=z+STEP*u.vz;
      if(open(px,pz)){u.x=px;u.z=pz}
      else if(open(px,z))u.x=px;
      else if(open(x,pz))u.z=pz;
      u.speed=Math.hypot(x-u.x,z-u.z)/STEP;
      if(v>.14||u.foe>=0){
        const delta=Math.atan2(dx,dz)-u.heading;
        u.heading+=clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-.24,.24);
        u.heading=Math.atan2(Math.sin(u.heading),Math.cos(u.heading));
      }
    }
    this.write()
  }
}
