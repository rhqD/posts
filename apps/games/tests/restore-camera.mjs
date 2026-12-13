// Optional smoke test for the offline build. Run with Playwright and Chrome installed.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,450))});
 const key='river-crown.town.2';
 const ready=()=>page.waitForSelector('#splash',{state:'hidden',timeout:15000});
 const text=selector=>page.locator(selector).textContent();
 const save=async()=>{
   await page.click('#settings');await page.click('#save');
   return page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 };
 await page.goto(new URL('../群雄之地.html',import.meta.url).href);
 await ready();
 const original=await save();
 const data=structuredClone(original);
 data.stock[2]=173;data.time=125;
 const trees=data.sites.filter(s=>s.kind==='tree'&&Math.abs(s.x+21)<9);
 assert.ok(trees.length>=5);
 trees[0].treeIndex=999999;
 delete trees[1].treeIndex;
 trees[2].treeIndex=trees[3].treeIndex;
 trees[3].treeIndex=-1;trees[3].removed=true;trees[3].amount=0;trees[3].fallen=123;
 trees[4].x+=.07;trees[4].amount=24;
 // Seed a simulated older save in this isolated browser context only.
 await page.addInitScript(({key,data})=>{
   if(!sessionStorage.getItem('seeded')){
     localStorage.setItem(key,JSON.stringify(data));sessionStorage.setItem('seeded','1');
   }
 },{key,data});
 await page.reload();await ready();
 assert.equal(await text('#r2'),'173');
 const before=await text('#clock');
 // Exercise rotation and the original perspective picking coordinates in free mode.
 await page.click('#settings');await page.click('[data-camera=free]');await page.click('#continue');
 await page.mouse.move(715,450);
 await page.waitForTimeout(320);
 await page.keyboard.down('a');await page.waitForTimeout(420);await page.keyboard.up('a');
 await page.mouse.down({button:'right'});
 await page.mouse.move(1000,540,{steps:10});await page.mouse.up({button:'right'});
 await page.mouse.wheel(0,450);
 await page.keyboard.down('e');await page.waitForTimeout(540);await page.keyboard.up('e');
 await page.keyboard.press('Home');
 await page.mouse.move(340,468,{steps:8});
 await page.waitForTimeout(1300);
 const after=await text('#clock');
 console.log('Chrome',browser.version(),'clock while panning',before,'→',after);
 assert.deepEqual(errors,[]);
 assert.notEqual(before,after);
 assert.match(await text('#cursorInfo'),/浆果/);
 await page.mouse.click(340,468,{button:'right'});
 await page.waitForFunction(()=>Number(document.querySelector('#r0').textContent)>180,null,{timeout:20000});
 const saved=await save();
 const forest=saved.sites.filter(s=>s.kind==='tree');
 assert.equal(forest.length,original.sites.filter(s=>s.kind==='tree').length);
 assert.equal(new Set(forest.map(s=>s.treeIndex)).size,forest.length);
 for(const tree of trees.slice(0,5)){
   const t=forest.find(s=>s.id===tree.id);
   assert.ok(Number.isInteger(t.treeIndex)&&t.treeIndex>=0&&t.treeIndex<999999);
   assert.deepEqual([t.amount,t.x,t.z,t.removed],[tree.amount,tree.x,tree.z,tree.removed]);
 }
 await page.reload();await ready();
 await page.mouse.move(720,440);await page.waitForTimeout(1200);
 assert.equal(await text('#r2'),'173');
 assert.ok(Number(await text('#r0'))>=saved.stock[0]);
 assert.deepEqual(errors,[]);
 console.log('Restored, panned, zoomed, rotated, gathered, saved and reloaded');
 await page.click('#settings');await page.click('#drill');
 await page.waitForSelector('#returnGame');await ready();
 await page.click('#returnGame');await page.waitForSelector('#ledger');await ready();
 await page.mouse.move(635,419);await page.waitForTimeout(480);
 assert.equal(await text('#r2'),'173');
 assert.deepEqual(errors,[]);
 console.log('Round trip to drill preserved the repaired save');

 // Check that even the autosave interval and pagehide leave an unreadable save untouched.
 const invalid='{"format":2,"sites":[';
 await page.addInitScript(({key,invalid})=>{
   if(!sessionStorage.getItem('broken')){
     sessionStorage.setItem('broken','1');localStorage.setItem(key,invalid);
   }
 },{key,invalid});
 await page.reload();await ready();
 assert.match(await text('#saveInfo'),/停用保存/);
 await page.waitForFunction(()=>document.querySelector('#clock').textContent>='00:16',null,{timeout:30000});
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),invalid);
 await page.reload();await ready();
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),invalid);
 assert.deepEqual(errors,[]);
 console.log('Unreadable save survived autosave and page reload');
}finally{await browser.close()}
