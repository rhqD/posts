import {clamp,random,tau} from './map';
type Sound='walk'|'hoof'|'wood'|'mason'|'grain'|'impact'|'chime'|'cart'|'alarm';
const tones:Record<Sound,[number,number,number,number,number[]]>={
 // Length, noise decay, low-pass coefficient, transient gain, resonant modes.
 alarm:[1.06,12,.25,0,[]],
 walk:[.19,34,.23,.63,[97,142]],hoof:[.24,51,.51,.52,[129,237,492]],
 wood:[.29,32,.66,.63,[194,310,631]],mason:[.4,56,.71,.48,[388,831,1723]],
 grain:[.29,14,.45,.68,[]],impact:[.59,25,.67,.84,[107,232,547,1207,1922]],
 chime:[1.1,47,.29,.089,[528,791,1056,1587]],cart:[.38,21,.25,.45,[97,193,315]]
};
function sample(ctx:AudioContext,name:Sound){
 const [length,decay,filter,noise,modes]=tones[name];
 const rate=24000;
 const buffer=ctx.createBuffer(1,Math.floor(rate*length),rate),dst=buffer.getChannelData(0);
 const rng=random(93+length*100);
 let low=0,drum=0;
 for(let i=0;i<dst.length;i++){
   const t=i/rate;
   if(name==='alarm'){
     // Two rising brass notes with soft attacks and a short release.
     const second=t>=.38,age=second?t-.38:t,phase=tau*(second?392:294)*age
     const envelope=Math.min(1,age*52)*Math.max(0,Math.min(1,((second?.68:.34)-age)*9))
     dst[i]=envelope*(.54*Math.sin(phase)+.23*Math.sin(phase*2)+.13*Math.sin(phase*3))*Math.exp(-age*1.4)
     continue
   }
   low+=filter*(rng()*2-1-low);
   drum+=.032*(low-drum);
   let value=noise*(low+drum*3.2)*Math.exp(-decay*t);
   for(let j=0;j<modes.length;j++){
     const delay=name==='chime'?j*.071:name==='impact'&&j>1?.027:0;
     const age=t-delay;
     if(age<=0)continue;
     const loss=name==='chime'?5:j>1&&(name==='impact'||name==='mason')?12:decay*.87;
     const bend=modes[j]<300?.67*(1-Math.exp(-age*83)):0;
     value+=Math.sin(tau*(modes[j]*age+bend))*Math.exp(-loss*age)*Math.min(1,age*420)*.32/(1+j*.37)
   }
   dst[i]=Math.tanh(value*1.35)*Math.min(1,t*630,(length-t)*34);
 }
 return buffer
}
const key='river-crown.volume';
export class FieldSound{
 volume=32;private ctx?:AudioContext;private master?:GainNode;private disabled=false;
 private random=random(111);private samples=new Map<Sound,AudioBuffer>();
 private limits=new Map<Sound,number>();private ends:number[]=[];private quiet=false;
 constructor(){
   try{const v=localStorage.getItem(key);if(v!==null&&Number.isFinite(+v))this.volume=clamp(+v,0,100)}catch{}
   // Audio is created only from a user gesture. Muted sessions allocate no samples.
   const unlock=()=>this.start();
   document.addEventListener('pointerdown',unlock,{passive:true});
   document.addEventListener('keydown',unlock);
   document.addEventListener('visibilitychange',()=>this.pause(document.hidden))
 }
 private start(){
   if(!this.volume||this.disabled||document.hidden)return;
   try{
     if(!this.ctx){
       const ctx=this.ctx=new AudioContext();
       this.master=ctx.createGain();this.master.gain.value=this.quiet?0:this.volume*.0037;
       this.master.connect(ctx.destination)
     }
     if(this.ctx.state==='suspended')void this.ctx.resume().catch(()=>{})
   }catch{this.disabled=true}
 }
 private gain(){
   if(this.master&&this.ctx)this.master.gain.setTargetAtTime(this.quiet?0:this.volume*.0037,this.ctx.currentTime,.02)
 }
 pause(value:boolean){
   if(this.quiet===value)return;
   this.quiet=value;this.gain()
 }
 setVolume(n:number){
   this.volume=clamp(n,0,100);
   try{localStorage.setItem(key,''+this.volume)}catch{}
   this.start();this.gain()
 }
 play(name:Sound,pan=0,gain=1){
   const ctx=this.ctx;
   if(!ctx||ctx.state!=='running'||this.quiet||!this.master||!this.volume||this.disabled)return;
   const now=ctx.currentTime;
   if((this.limits.get(name)??-1)>now)return;
   this.ends=this.ends.filter(t=>t>now);
   if(this.ends.length>=9&&name!=='chime'&&name!=='alarm')return;
   this.limits.set(name,now+(name==='chime'?.75:name==='impact'?.085:name==='hoof'?.078:.106));
   if(!this.samples.has(name))this.samples.set(name,sample(ctx,name));
   const clip=ctx.createBufferSource(),volume=ctx.createGain(),stereo=ctx.createStereoPanner();
   clip.buffer=this.samples.get(name)!;
   clip.playbackRate.value=name==='chime'||name==='alarm'?1:.82+.34*this.random();
   volume.gain.value=gain;stereo.pan.value=clamp(pan,-.87,.87);
   clip.connect(volume).connect(stereo).connect(this.master);clip.start(now);
   this.ends.push(now+clip.buffer.duration/clip.playbackRate.value);
   clip.onended=()=>{clip.disconnect();volume.disconnect();stereo.disconnect()}
 }
}
