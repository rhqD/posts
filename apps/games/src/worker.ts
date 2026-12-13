import {Simulation,STEP,Command} from './sim';
let sim:Simulation,paused=false,rate=1,prev=performance.now(),debt=0,version=0;
function report(ms:number){
 const data=sim.data.slice();
 self.postMessage({version,data,ticks:sim.ticks,points:sim.points,ms},{transfer:[data.buffer]});
}
self.onmessage=({data})=>{
 if(data.type==='reset'){
   version=data.version;
   if(!sim)sim=new Simulation(data.count,data.mode);else sim.command(data);
   debt=0;prev=performance.now();report(0)
 }else if(data.type==='speed'){rate=data.rate;paused=data.paused;prev=performance.now()}
 else if(sim)sim.command(data);
}
setInterval(()=>{
 const now=performance.now();
 if(!paused&&sim){
   debt+=Math.min(.18,(now-prev)*.001)*rate;
   let n=0;
   while(debt>=STEP){sim.step();debt-=STEP;n++}
   if(n>0)report((performance.now()-now)/n);
 }
 prev=now;
},8);
