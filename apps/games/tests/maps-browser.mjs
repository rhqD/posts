import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
mkdirSync('.test',{recursive:true});
const quick=process.argv.includes('--quick');
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,500))});
 page.on('console',e=>{if(e.type()==='error'){errors.push(e.text().slice(0,600));console.error(errors.at(-1))}});
 const url=new URL('../群雄之地·苍原长川.html',import.meta.url).href;
 const wait=ms=>page.waitForTimeout(ms);
 const ready=async()=>{await page.waitForSelector('#splash',{state:'hidden',timeout:25000});await wait(800)};
 const shot=async name=>{await page.screenshot({path:'.test/maps-'+name+'.png'});console.log(name)};
 const measure=async name=>{
   if(quick)return;
   const fps=await page.evaluate(()=>new Promise(resolve=>{
     const times=[];function tick(t){
       times.push(t);
       const dt=t-times[0];
       if(dt<5000)return requestAnimationFrame(tick);
       const frames=times.slice(1).map((n,i)=>n-times[i]).sort((a,b)=>a-b);
       const c=document.getElementById('world');
       resolve([Math.round(frames.length*10000/dt)/10,Math.round(frames[Math.floor(frames.length*.95)]*10)/10,Math.round(frames.at(-1)),c.width,c.height])
     }requestAnimationFrame(tick)
   }));
   console.log(name,'fps, p95, worst ms, resolution',fps)
 };
 const go=async(id,duel=false)=>{
   await page.click('[data-map='+id+']');await page.waitForURL(url+'?map='+id+(duel?'#duel':''));
   await ready()
 };
 const mini=async (x,z,button='left')=>{
   const r=await page.locator('#mini').boundingBox();
   await page.mouse.click(r.x+r.width*(.5+(x-z)/1520),r.y+r.height*(.5+(x+z)/1520),{button})
 };
 const save=async(key)=>{
   await page.click('#settings');await page.click('#save');
   return page.evaluate(k=>JSON.parse(localStorage.getItem('river-crown.'+k+'.1')),key)
 };
 console.log('Chrome',browser.version());await page.goto(url);await ready();
 await page.click('#atlasMaps');await wait(300);await shot('library');
 await go('forest');assert.equal(await page.textContent('.atlasName h2'),'黑森林');
 await shot('forest');await measure('forest overview');
 await page.click('#atlasHome');await wait(850);await shot('forest-home');
 await mini(0,0);await wait(1000);await shot('pass');await measure('forest pass');
 await page.keyboard.down('d');await measure('forest pan');await page.keyboard.up('d');
 await page.mouse.wheel(0,720);await wait(950);await measure('forest zoomed out');
 await page.keyboard.press('Home');await wait(750);
 const wood=await save('forest.town');assert.equal(wood.world,'pine-passes-1');
 await page.keyboard.press('n');await go('islands');await shot('islands');await measure('islands overview');
 await page.click('#atlasHome');await wait(800);await shot('island-home');
 await mini(-83,158);await wait(850);await shot('port');
 const island=await save('islands.town');assert.equal(island.world,'tide-isles-1');
 // Move the initial party close to a former ferry route in the disposable profile.
 await page.addInitScript(()=>{
   if(sessionStorage.getItem('party-set'))return;
   const k='river-crown.islands.town.1',d=JSON.parse(localStorage.getItem(k));
   sessionStorage.setItem('party-set','1');
   for(const [i,u] of d.units.entries()){u.x=-87-i*.5;u.z=158}
   localStorage.setItem(k,JSON.stringify(d))
 });
 await page.reload();await ready();await page.keyboard.press('v');
 await mini(0,158,'right');
 await page.waitForFunction(()=>document.querySelector('#notice')?.textContent.includes('运输船'),null,{timeout:4000});
 await shot('transport-required');
 await wait(1000);
 const crossing=await save('islands.town');
 assert(crossing.units.every(u=>!u.voyage&&u.x<-84));
 await page.reload();await ready();await wait(1200);
 const arrived=await save('islands.town');
 assert(arrived.units.every(u=>!u.voyage&&u.x<-84));
 await mini(0,0);await wait(950);await measure('island');
 await page.click('#mapLink');await page.click('[data-game=duel]');await go('forest',true);
 await page.waitForSelector('#mission');const battle=await save('forest.duel');assert(battle.duel);
 await page.click('#settings');await page.click('#prefsMaps');await go('islands',true);
 await page.waitForSelector('#mission');assert((await save('islands.duel')).duel);
 await page.keyboard.press('m');await wait(950);await shot('chart');
 await page.keyboard.press('m');await wait(950);
 await page.click('#modeLink');await page.waitForSelector('#mission',{state:'detached'});await ready();
 assert((await save('islands.town')).time>arrived.time);
 await page.keyboard.press('n');await go('forest');
 assert((await save('forest.town')).time>wood.time);
 await page.keyboard.press('n');await go('valley');assert.equal(await page.locator('#atlasToggle').count(),0);
 await page.click('#mapLink');await go('grand');assert.match(await page.textContent('.atlasScale'),/16 × 16/);
 await page.click('#atlasMaps');await go('highland');assert.match(await page.textContent('.atlasScale'),/32 × 32/);
 assert.deepEqual(errors,[]);
 console.log('Map library, switches, cross-sea orders blocked, restore OK')
} finally{await browser.close()}
