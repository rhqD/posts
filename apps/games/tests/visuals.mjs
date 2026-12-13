// End-to-end comparison with the same offline file, camera and save fixture.
// Compare aggregate WebGL submissions, including shadows, at a fixed viewport.
import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const file=buildSync({entryPoints:['src/settlement.ts'],bundle:true,platform:'node',format:'esm',write:false}).outputFiles[0];
const {Settlement}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
const [label='current',html='群雄之地.html',secs='8',mode='full']=process.argv.slice(2);
mkdirSync('.test',{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']});
const stats={};
try{
const scene=async(name,roles,length,close)=>{
 const sim=new Settlement();
 if(roles.length){
  sim.units=[];
  for(const site of sim.sites)if(!site.building&&site.x<0&&site.x>-38&&site.z>17&&site.z<42)site.removed=true;
  const cols=close?roles.length:16;
  for(let i=0;i<length;i++){
    const u=sim.spawn(roles[i%roles.length],-21+(i%cols-(cols-1)/2)*(close?1.23:1.34),28+Math.floor(i/cols)*1.22);
    u.angle=.39;
  }
  sim.paths.reset(sim.sites);
  if(!close){
   for(const u of sim.units)sim.orders([u],{x:u.x,z:u.z+3.5},undefined,'patrol')
  }
 }
 const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,350))});
 page.on('console',e=>{if(e.type()==='error'){errors.push(e.text().slice(0,160));console.log(e.text().slice(0,500))}});
 await page.addInitScript(save=>{
  localStorage.setItem('river-crown.town.2',save);
  const s=window.drawStats={calls:0,tri:0};
  for(const k of ['drawElements','drawElementsInstanced','drawArrays','drawArraysInstanced']){
    const gl=WebGL2RenderingContext.prototype,fn=gl[k];
    gl[k]=function(...args){
      s.calls++;s.tri+=args[k.includes('Elements')?1:2]*(k.endsWith('Instanced')?args.at(-1):1)/3;
      return fn.apply(this,args)
    }
  }
 },sim.save());
 const press=k=>page.keyboard.press(k);
 await page.goto(pathToFileURL(resolve(html)).href);
 await page.waitForSelector('#splash',{state:'hidden',timeout:23000});
 const ready=await page.evaluate(()=>Math.round(performance.now()));
 if(close){
   if(roles.length)await press('g');
   await press('c');await page.waitForTimeout(800);
   await page.mouse.wheel(0,-430);
 }else{
   await page.mouse.wheel(0,220)
 }
 await press('Tab');
 await page.waitForTimeout(1600);
 await page.screenshot({path:'.test/'+label+'-'+name+'.png'});
 const data=await page.evaluate(ms=>new Promise(resolve=>{
   let last=0,start=0;const frames=[],calls=[],tri=[];
   const s=window.drawStats;
   function f(t){
     if(last){frames.push(t-last);calls.push(s.calls);tri.push(s.tri)}else start=t;
     s.calls=s.tri=0;last=t;
     if(t-start<ms)return requestAnimationFrame(f);
     const avg=list=>Math.round(list.reduce((x,y)=>x+y,0)/list.length);
     frames.sort((a,b)=>a-b);
     resolve({fps:+(1000*frames.length/(t-start)).toFixed(1),p95:+frames[Math.floor(frames.length*.95)].toFixed(1),draws:avg(calls),triangles:avg(tri)})
   }
   requestAnimationFrame(f)
 }),+secs*1000);
 stats[name]={ready,...data};console.log(label,name,stats[name]);
 assert.deepEqual(errors,[]);
 await page.close()
};
if(mode!=='quick')await scene('near',[],0,true);
if(mode!=='quick')await scene('company',['knight','guard','ranger','elite'],4,true);
await scene('march',['guard','ranger','scout','warden','knight','elite','runner','healer'],160,false);
writeFileSync('.test/'+label+'-times.json',JSON.stringify(stats,null,2));
}finally{await browser.close()}
