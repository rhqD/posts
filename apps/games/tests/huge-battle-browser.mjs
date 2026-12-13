// Load a disposable large battle. No user profile or existing save is opened.
import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
const file=buildSync({stdin:{contents:"export * from './src/settlement';export * from './src/duel';export * from './src/scale'",resolveDir:process.cwd()},
  platform:'node',bundle:true,format:'esm',define:{GRAND_MAP:'true',HUGE_MAP:'true'},write:false}).outputFiles[0];
const {Settlement,Duel,mapWidth,gridWidth}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
const town=new Settlement(),war=new Duel(town);
const arena={x:-239,z:260};
for(const side of [town,war.red]){
 for(let i=0;i<192;i++){
   const x=arena.x+(side.enemy?1:-1)*(i%12+1);
   const k=town.paths.free({x,z:arena.z-8+Math.floor(i/12)});
   side.spawn(i%4?'guard':'elite',(k%gridWidth-gridWidth/2)*.5,(Math.floor(k/gridWidth)-gridWidth/2)*.5)
 }
}
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
mkdirSync('.test',{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const key='river-crown.huge.duel.1',errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(({key,data})=>localStorage.setItem(key,data),{key,data:town.save(war.snapshot())});
 await page.goto(new URL('../群雄之地·苍原长川.html#duel',import.meta.url).href);
 await page.waitForSelector('#splash',{state:'hidden',timeout:30000});
 const r=await page.locator('#mini').boundingBox(),z=arena.z;
 await page.mouse.click(r.x+r.width*(.5+(arena.x-z)/(2*mapWidth)),r.y+r.height*(.5+(arena.x+z)/(2*mapWidth)));
 await page.mouse.move(742,441);await page.mouse.wheel(0,170);await page.mouse.move(20,36);
 await page.waitForTimeout(480);
 await page.screenshot({path:'.test/huge-battle.png'});
 const stats=await page.evaluate(()=>new Promise(resolve=>{
   const times=[],world=document.querySelector('#world');
   const sizes=new Set();
   function measure(t){
     times.push(t);sizes.add(world.width+'x'+world.height);
     if(t-times[0]<15000)return requestAnimationFrame(measure);
     const ms=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b);
     resolve({seconds:(t-times[0])/1000,frames:ms.length,fps:Math.round(ms.length*10000/(t-times[0]))/10,
       p95:+ms[Math.floor(ms.length*.95)].toFixed(2),worst:+ms.at(-1).toFixed(2),buffers:[...sizes]})
   }
   requestAnimationFrame(measure)
 }));
 console.log('Battle sample',stats);
 assert.equal(await page.locator('#conclusion').isVisible(),false);
 await page.click('#settings');await page.click('#save');
 const survivors=await page.evaluate(key=>{
    const state=JSON.parse(localStorage.getItem(key));
    return [state.units.length,state.duel.red.units.length]
 },key);
 console.log('32x32, 192 vs 192 plus 4 starting units each',stats,'survivors',survivors);
 assert(survivors[0]+survivors[1]<392);assert.deepEqual(errors,[]);
}finally{await browser.close()}
