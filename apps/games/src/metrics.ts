import * as T from 'three';
import {el,canvas} from './view';
import {Army} from './army';
export class Stats{
 sim=0;frames:number[]=[];history:number[]=[];since=0;fps=0;p95=0;
 sample:number[]|null=null;started=0;description='';
 renderer:T.WebGLRenderer;army:Army;
 constructor(renderer:T.WebGLRenderer,army:Army){
  this.renderer=renderer;this.army=army;
  const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
  el('gpu').textContent=info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  el('perf').onclick=()=>el('details').hidden=!el('details').hidden;
  el('sample').onclick=()=>{
   if(this.sample)return this.cancel('已取消测试');
   this.started=performance.now();this.sample=[];
   this.description=document.querySelector('.modes .on')!.textContent!.trim()+' · '+army.count+' 人 · '+document.querySelector('.tabs .on')!.textContent+'画质';
   el('result').textContent='保持当前设置，可正常控制镜头。';
   el('sample').textContent='取消测试 · 15 s';
  };
 }
 cancel(reason='设置已变更，请重新测量'){
   if(!this.sample)return;
   el('result').textContent=reason;this.sample=null;el('sample').textContent='测量 15 秒帧率';
 }
 tick(t:number,ms:number){
   if(ms>0){
     this.frames.push(ms);
     if(this.sample&&t>this.started+ms)this.sample.push(ms);
   }
   if(t-this.since<480)return;
   this.since=t;
   if(!this.frames.length)return;
   const a=this.frames.sort((a,b)=>a-b),mean=a.reduce((n,f)=>n+f,0)/a.length;
   this.frames=[];this.fps=1000/mean;this.p95=a[Math.ceil(a.length*.95)-1];
   const trend=this.history;
   trend.push(this.fps);if(trend.length>40)trend.shift();
   el('fps').textContent=Math.round(this.fps).toString();
   const graph=canvas('plot').getContext('2d')!,shade=this.fps>=48?'#9decb0':this.fps>=29.5?'#ffda89':'#ffa482';
   el('fps').style.color=shade;graph.clearRect(0,0,132,60);graph.beginPath();
   for(let i=0;i<40;i++){
     const v=trend[Math.max(i-40+trend.length,0)];
     graph.lineTo(i*3.4,57-v*51/Math.max(...trend,72));
   }
   graph.strokeStyle=shade;graph.lineWidth=3;graph.stroke();
   graph.lineTo(132,60);graph.lineTo(0,60);graph.fillStyle=shade+'30';graph.fill();
   const {render}=this.renderer.info,dom=this.renderer.domElement;
   if(!el('details').hidden){
     const rows=[
      ['实际分辨率',dom.width+' × '+dom.height],['视野内单位',this.army.visible+' / '+this.army.count],
      ['平均帧时',mean.toFixed(1)+' ms'],['帧时 P95',this.p95.toFixed(1)+' ms'],
      ['模拟每步',this.sim.toFixed(2)+' ms'],['绘制调用',render.calls],['三角形',(render.triangles/10000).toFixed(1)+' 万']
     ];
     el('readings').innerHTML=rows.map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('');
   }
   if(this.sample){
     const dt=t-this.started;
     el('sample').textContent='取消测试 · '+Math.max(0,Math.ceil(15-dt*.001))+' s';
     if(dt>=15000&&this.sample.length){
        const s=this.sample.sort((a,b)=>a-b);
        const avg=1000*s.length/s.reduce((n,f)=>n+f,0);
        this.cancel(this.description+' ｜ 平均 '+avg.toFixed(1)+' FPS，帧时 P95 为 '+s[Math.ceil(.95*s.length)-1].toFixed(1)+' ms。');
     }
   }
 }
}
