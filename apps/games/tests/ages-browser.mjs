import {createRequire} from 'node:module';
import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const file=buildSync({entryPoints:['src/settlement.ts'],platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0];
const {Settlement}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
mkdirSync('.test',{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']});
try{
 const sim=new Settlement();sim.stock=[1500,550,500,350];
 const house=sim.build('house',-23,32,0,sim.units.slice(0,3));
 assert.ok(house);
 for(let i=0;i<400;i++)sim.tick(.05);
 sim.add('mill',30,15,4.8,4.8,true);sim.add('smith',30,24,5,4,true);sim.add('monastery',30,33,5,5,true);
 sim.add('barracks',-22,39,5.7,4.6,true);
 sim.add('house',-35,36,4.1,3.6,true);
 const data=JSON.parse(sim.save());delete data.age;delete data.research;for(const s of data.sites)delete s.level;
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,450))});
 await page.addInitScript(data=>{
  if(!sessionStorage.getItem('seeded')){
   localStorage.setItem('river-crown.town.2',JSON.stringify(data));sessionStorage.setItem('seeded','1');
  }
 },data);
 const wait=n=>page.waitForTimeout(n),snap=async name=>{await page.mouse.move(1100,90);await wait(520);await page.screenshot({path:'.test/'+name+'.png'})};
 const cmd=async k=>page.locator('[data-cmd="'+k+'"]').click({timeout:3500});
 const ready=async()=>{await page.waitForSelector('#splash',{state:'hidden'});await page.click('#speed')};
 const finish=async()=>{await page.waitForSelector('#spendTime',{state:'hidden',timeout:140000});assert.deepEqual(errors,[])};
 const key=k=>page.keyboard.press(k);
 await page.goto(new URL('../群雄之地.html',import.meta.url).href);await ready();
 await page.click('#ageTrack');await wait(800);await snap('age1');
 await cmd('upgrade');await wait(550);await cmd('refund');
 assert.equal(await page.textContent('#r0'),'1500');
 await cmd('upgrade');await wait(950);
 await page.click('#settings');await page.click('#save');await page.reload();await ready();
 await key('b');await wait(550);await snap('aging');
 await finish();
 assert.equal(await page.textContent('#ageName'),'封建时代');await snap('age2');
 const open=async branch=>{
   await key('y');await page.locator('[data-branch="'+branch+'"]').first().click();
   await wait(300);
 };
 const place=async (kind,name)=>{
   await key('Home');await key('v');await wait(840);
   await page.mouse.move(710,458);await page.mouse.wheel(0,375);await wait(820);
   await page.click('[data-kind="'+kind+'"]');
   for(let y of [620,540,410,340,260,660,465,570,225])for(let x of [720,920,480,350,1040,840,570,240,1130,650,997,425]){
     await page.mouse.move(x,y);await wait(100);
     if(!(await page.textContent('#cursorInfo')).startsWith(name+' · '))continue;
     await page.mouse.click(x,y);await wait(200);
     if(!await page.isVisible('.buildProgress'))continue;
     await page.waitForSelector('.buildProgress',{state:'detached',timeout:28000});
     console.log('Built',name,'at',x,y);return
   }
   await snap('placement-failed');throw Error('No free space for '+name)
 };
 await key('y');await snap('technology');await key('Escape');
 await open('hall');await snap('ageHouse');
 assert.match(await page.textContent('[data-topic=house2]'),/木构加层/);
 await page.click('[data-topic=house2]');await finish();
 assert.equal(await page.textContent('#r4'),'4 / 24');
 await key('v');assert.ok(await page.isVisible('[data-kind=market]'));
 assert.equal(await page.locator('[data-kind=academy]').count(),0);
 await place('market','集市');
 await open('market');await snap('trading');
 await page.locator('[data-cmd=sell]').first().click();await wait(300);
 assert.equal(await page.textContent('#r2'),'581');
 assert.equal(await page.textContent('[data-cmd=sell][data-i="0"]'),'卖 +79');
 assert.equal(await page.textContent('[data-cmd=buy][data-i="0"]'),'买 −147');
 assert.equal(await page.textContent('[data-cmd=buy][data-i="1"]'),'买 −130');
 await key('b');await cmd('upgrade');await finish();
 assert.equal(await page.textContent('#ageName'),'城堡时代');await snap('age3');
 await open('barracks');await snap('troopCards');
 assert.equal(await page.locator('[data-cmd=train]').count(),4);
 await place('academy','大学');
 await open('academy');await cmd('topics');await page.click('[data-investigate=masonry1]');await finish();
 await key('b');await cmd('upgrade');await finish();
 assert.equal(await page.textContent('#ageName'),'帝国时代');
 await wait(2200);await snap('age4');
 await key('y');await snap('technology4');await key('Escape');await key('v');await snap('advancedCards');
 await page.setViewportSize({width:390,height:844});await snap('agePhone');
 await page.reload();await ready();
 assert.equal(await page.textContent('#ageName'),'帝国时代');
 assert.deepEqual(errors,[]);
 console.log('Chrome age I to IV, global research, building unlocks and reload OK');
}finally{await browser.close()}
