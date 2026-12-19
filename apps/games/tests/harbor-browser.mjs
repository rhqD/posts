import {createRequire} from 'node:module';
import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const file=buildSync({entryPoints:['src/settlement.ts'],platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0];
const {Settlement}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
mkdirSync('.test',{recursive:true});
const sim=new Settlement();sim.stock=[1800,1600,1200,150];sim.age=4;sim.sites[0].level=4;
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,500))});
 page.on('console',e=>{if(e.type()==='error'){errors.push(e.text().slice(0,600));console.error(errors.at(-1))}});
 const wait=t=>page.waitForTimeout(t),click=sel=>page.click(sel,{timeout:5000}),key=k=>page.keyboard.press(k);
 const shot=async name=>{await page.screenshot({path:'.test/harbor-'+name+'.png'});console.log(name)};
 const save=async()=>{await click('#settings');await click('#save');return page.evaluate(()=>JSON.parse(localStorage.getItem('river-crown.town.2')))};
 const ready=async()=>{await page.waitForSelector('#splash',{state:'hidden',timeout:15000});await wait(700)};
 await page.addInitScript(data=>{if(!sessionStorage.getItem('seed')){localStorage.setItem('river-crown.town.2',data);sessionStorage.setItem('seed','1')}},sim.save());
 await page.goto(new URL('../群雄之地.html',import.meta.url).href);await ready();await click('#speed');await shot('build');
 const r=await page.locator('#mini').boundingBox();
 const pan=async(x,z)=>{await page.mouse.click(r.x+r.width*(.5+(x-z)/220),r.y+r.height*(.5+(x+z)/220));await wait(920)};
 await pan(-6,19);await click('[data-kind=dock]');
 let placed=false;
 for(const y of [450,471,490,438,425,407,518])for(const x of [720,705,735,690,750]){
   if(placed)break;
   await page.mouse.move(x,y);await wait(90);
   if(!(await page.textContent('#cursorInfo')).startsWith('船坞 ·'))continue;
   await page.mouse.click(x,y);await wait(350);placed=await page.isVisible('.buildProgress')
 }
 await shot('works');assert(placed);await page.waitForSelector('.buildProgress',{state:'detached',timeout:18000});
 await key('y');await click('[data-branch=dock]');await wait(750);await shot('dock');
 assert.equal(await page.locator('[data-cmd=train]').count(),7);
 for(const k of ['fireship','demolition','cannonship'])assert(await page.isVisible('[data-cmd=train][data-kind='+k+']'));
 await click('[data-cmd=topics]');await click('.lesson[data-lesson=fish1]');await shot('tech');await click('[data-investigate=fish1]');
 await click('[data-kind=fishing]');await click('[data-kind=transport]');await click('[data-kind=galley]');
 await wait(3000);let d=await save();assert(d.learned.includes('fish1'));
 await page.reload();await ready();await click('#speed');await key('y');await click('[data-branch=dock]');await wait(900);
 await page.waitForFunction(()=>document.querySelector('#r4').textContent.startsWith('7 /'),null,{timeout:100000});
 await wait(1200);await shot('fleet');d=await save();
 assert(d.delivered[0]>0);assert(d.units.find(u=>u.role==='galley'));
 await key('y');assert.equal(await page.locator('.topic').count(),120);
 await click('[data-school=dock]');await page.setViewportSize({width:390,height:844});await wait(400);await shot('mobile');
 await key('Escape');await page.setViewportSize({width:1440,height:900});await key('u');await click('[data-unit=galley]');await shot('book');
 assert.deepEqual(errors,[]);console.log('Harbor UI, ship queue, shared technology, fish delivery and reload passed')
}finally{await browser.close()}
