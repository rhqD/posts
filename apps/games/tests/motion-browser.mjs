// Use a fresh context and synthetic save, with no microphone access.
import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const file=buildSync({entryPoints:['src/settlement.ts'],bundle:true,platform:'node',format:'esm',write:false}).outputFiles[0];
const {Settlement}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
mkdirSync('.test',{recursive:true});
const sim=new Settlement();
for(const s of sim.sites)if(!s.building&&s.x<-10&&s.x>-32&&s.z>27&&s.z<44)s.removed=true;
sim.paths.reset(sim.sites);
const worker=sim.units[0];
const site=sim.build('barracks',-23,33,0,[worker]);
assert(site);
site.progress=.23;
for(let j=0;j<45;j++)sim.tick(.05);
assert.equal(worker.job,'build');
assert.equal(worker.moving,false);
const rider=sim.spawn('knight',-15,29);
sim.groups[1]=[worker.id];sim.groups[2]=[rider.id];
sim.orders([rider],{x:-15,z:42},undefined,'patrol');
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.setDefaultTimeout(12000);
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,450))});
 page.on('console',e=>{if(e.type()==='error'){errors.push(e.text().slice(0,360));console.log(e.text().slice(0,800))}});
 await page.addInitScript(save=>{
   localStorage.setItem('river-crown.town.2',save);
   const src=AudioBufferSourceNode.prototype,start=src.start;
   window.clips=[];
   src.start=function(...args){
     window.clips.push({time:this.context.currentTime,length:+this.buffer.duration.toFixed(3),
       signal:this.buffer.getChannelData(0).some(x=>Math.abs(x)>.01)});
     return start.apply(this,args)
   }
 },sim.save());
 const wait=n=>page.waitForTimeout(n),key=k=>page.keyboard.press(k),click=s=>page.locator(s).click();
 const get=()=>page.evaluate(()=>window.clips);
 const ready=()=>page.waitForSelector('#splash',{state:'hidden'});
 await page.goto(new URL('../群雄之地.html',import.meta.url).href);await ready();
 assert.equal((await get()).length,0);
 await key('1');await key('c');await key('Tab');
 await page.waitForFunction(()=>window.clips.filter(x=>x.length===.29).length>=3);
 const sound=await get();
 assert(sound.every(x=>x.signal));
 const strikes=sound.filter(x=>x.length===.29);
 const period=(strikes.at(-1).time-strikes[0].time)/(strikes.length-1);
 assert(Math.abs(period-1/.92)<.22);
 await page.screenshot({path:'.test/work.png'});
 await key('Space');await wait(160);
 const n=(await get()).length;
 await wait(1180);assert.equal((await get()).length,n);
 await key('Tab');await key('Space');await key('Home');
 await click('#settings');await click('#silence');
 assert.equal(await page.inputValue('#effectsGain'),'0');
 await click('#continue');await wait(140);
 const muted=(await get()).length;
 await wait(1360);assert.equal((await get()).length,muted);
 await click('#settings');await click('#silence');
 assert.equal(await page.inputValue('#effectsGain'),'32');
 await page.locator('#effectsGain').fill('46');
 await click('#continue');await key('2');await key('c');
 await page.waitForFunction(n=>window.clips.slice(n).filter(x=>x.length===.24).length>=2,muted);
 await page.reload();await ready();await click('#settings');
 assert.equal(await page.inputValue('#effectsGain'),'46');
 assert.deepEqual(errors,[]);
 console.log('Motion audio passed. Work interval',period.toFixed(2),'s, hoofbeats, pause, mute and saved volume OK');
}finally{await browser.close()}
