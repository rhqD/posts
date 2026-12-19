import {createRequire} from 'node:module';
import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const file=buildSync({entryPoints:['src/settlement.ts'],platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0];
const {Settlement,catalogue}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
mkdirSync('.test',{recursive:true});
const sim=new Settlement();sim.age=4;sim.sites[0].level=4;sim.stock=[2500,2500,2500,2500];
for(const [k,x,z] of [['academy',-13,30],['academy',-30,22],['smith',-20,34],['mill',-27,14],['quarry',-12,14],['lumber',-13,37]]){
 const {w,d}=catalogue[k];sim.add(k,x,z,w,d,true)
}
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack?.slice(0,370))});
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,240))});
 const wait=t=>page.waitForTimeout(t),key=k=>page.keyboard.press(k),click=k=>page.locator(k).click({timeout:4000});
 const ready=async()=>{await page.waitForSelector('#splash',{state:'hidden',timeout:17000});await wait(220)};
 const snap=async name=>{await page.mouse.move(20,20);await wait(250);await page.screenshot({path:'.test/'+name+'.png'})};
 const saved=async()=>{await click('#settings');await click('#save');return page.evaluate(()=>JSON.parse(localStorage.getItem('river-crown.town.2')))};
 const tab=k=>click('[data-school='+k+']');
 await page.addInitScript(save=>{
   if(!sessionStorage.getItem('fixture')){
     localStorage.setItem('river-crown.town.2',save);sessionStorage.setItem('fixture','1')
   }
 },sim.save());
 await page.goto(new URL('../群雄之地.html',import.meta.url).href);await ready();
 await key('Space');await key('b');
 await page.locator('[data-cmd="train"][data-kind="worker"]').click({modifiers:['Shift']});
 assert.match(await page.innerText('#workStatus'),/5\/5/);
 for(let j=0;j<5;j++)await click('[data-cmd=undo]');
 await snap('hallStudies');
 const worker='[data-cmd=train][data-kind=worker]'
 await click(worker);await click('#orders [data-topic=loom1]');await click(worker)
 const slots=page.locator('#orders [data-cmd=removeSlot]')
 assert.deepEqual(await slots.evaluateAll(list=>list.map(b=>b.dataset.type)),['train','research','train'])
 assert(await page.isVisible('#orders [data-topic=haul1]'))
 await snap('hallQueue')
 await slots.nth(1).click()
 assert.deepEqual(await slots.evaluateAll(list=>list.map(b=>b.dataset.type)),['train','train'])
 await click('[data-cmd=undo]');await click('[data-cmd=undo]')
 await key('y');
 assert.equal(await page.locator('.topic .outcome').count(),120);
 assert.equal(await page.locator('.techCell button img').count(),123)
 for(const [id,lab] of [['field2','mill'],['wall2','academy'],['gate2','academy'],['tower2','academy'],['house2','hall'],['monument4','castle']]){
   assert.equal(await page.locator('.techCell [data-lesson='+id+']').getAttribute('data-faculty'),lab)
 }
 await click('[data-school=academy]');
 await click('[data-branch=academy]');
 assert.equal(await page.locator('#orders .researchCard').count(),9);
 const direct='#orders [data-topic=works1]';
 assert.match(await page.innerText(direct),/施工速度 \+25%/);
 await snap('directAcademy');
 await click(direct);
 assert(!await page.isVisible('#treePanel'));
 assert.match(await page.innerText('#orders .project'),/施工速度 \+25%/);
 await click('#orders [data-cmd=refund]');
 assert(await page.isEnabled(direct));
 await key('y');
 await snap('newTree');assert.equal(await page.locator('.topic').count(),120);
 assert(await page.evaluate(()=>Array.from(document.querySelectorAll('.techCell button img')).every(i=>i.complete&&i.naturalWidth)))
 await tab('academy');await snap('university');
 assert.equal(await page.locator('.lesson .outcome').count(),22);
 await click('.lesson[data-lesson=works2]');assert.ok(await page.isDisabled('[data-investigate=works2]'));
 await click('.needs [data-lesson=works1]');await click('[data-investigate=works1]');
 await key('y');await tab('academy');await click('.lesson[data-lesson=aim1]');await click('[data-investigate=aim1]');
 const a=await saved();assert.equal(a.sites.filter(b=>b.upgrade?.topic).length,2);
 await page.reload();await ready();await key('Space');
 await key('y');await tab('academy');assert.equal(await page.locator('.lesson.studying').count(),2);
 await click('.lesson[data-lesson=works1]');await snap('universityParallel');
 await click('[data-withdraw=works1]');assert.equal(await page.locator('.lesson.studying').count(),1);
 await tab('smith');await snap('newSmith');assert.equal(await page.locator('.lesson').count(),18);
 await click('.lesson[data-lesson=footArmor1]');await click('[data-investigate=footArmor1]');
 await key('b');await click('[data-cmd=topics]');await click('[data-investigate=haul1]');
 assert.doesNotMatch(await page.textContent('#ageTarget'),/undefined/);
 await key('Space');await key('t');
 await page.waitForSelector('#spendTime',{state:'hidden',timeout:13000});
 await wait(2400);
 const b=await saved();
 for(const id of ['footArmor1','aim1','haul1'])assert.ok(b.learned.includes(id));
 assert.ok(!b.learned.includes('works1'));
 await key('u');await click('[data-unit=guard]');await snap('newCombatStats');
 assert.equal(await page.locator('.numbers b').nth(2).textContent(),'2');
 await click('[data-book=town]');await tab('academy');await snap('universityFinal');
 await page.setViewportSize({width:390,height:844});await tab('smith');
 await snap('newSmithMobile');
 assert(await page.evaluate(()=>{const e=document.querySelector('#treePanel');return e.scrollWidth<=e.clientWidth+1}));
 await tab('quarry');await click('.lesson[data-lesson=stone1]');await click('[data-investigate=stone1]');
 await snap('quarryProgress');
 assert.deepEqual(errors,[]);console.log('Chrome technology overview, parallel study, refunds, ratings and mobile OK')
}finally{await browser.close()}
