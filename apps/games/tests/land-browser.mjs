import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
const file=buildSync({stdin:{contents:"export * from './src/settlement';export * from './src/duel'",resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0];
const {Settlement,Duel,roles,catalogue}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
const add=(a,k,x,z)=>a.add(k,x,z,catalogue[k].w,catalogue[k].d,true);
assert.equal(Object.keys(catalogue).length,21);
const a=new Settlement(),d=new Duel(a);
a.stock=[2000,2000,2000,2000];a.age=4;a.sites[0].level=4;
for(const s of a.sites)if(!s.building&&s.x<-4&&s.x>-40&&s.z>8&&s.z<38&&s.kind!=='berry')s.removed=true;

add(a,'barracks',-37,37);add(a,'smith',-35,22);
for(const [k,x,z] of [['castle',-12,16],['monastery',-29,21],['range',-28,35],['stable',-12,24],['workshop',-21,35],['wall',-15,34],['gate',-12,34],['wall',-9,34],['watch',-34,32],['monument',-22,13],['house',-36.5,28],['house',-31,15]]){
 const base=k==='gate'?add(a,'wall',x,z):undefined;
 d.reveal(); // Refresh line of sight after placing the preceding buildings.
 assert.equal(a.placement(k,x,z,0).reason,'',k);
 if(base)base.removed=true;
 add(a,k,x,z);
}
add(a,'market',-10,37);add(a,'house',-8,9);add(a,'house',-15,8);
let j=0;for(const k of Object.keys(roles))if(a.permits(k)&&roles[k].family!=='navy'&&k!=='worker'&&k!=='scout'){a.spawn(k,-28+(j%11)*1.55,28.9+Math.floor(j/11)*2);j++}
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
mkdirSync('.test',{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,450))});
 page.on('console',e=>{if(e.type()==='error'){errors.push(e.text().slice(0,360));console.log(e.text().slice(0,800))}});
 const wait=n=>page.waitForTimeout(n),snap=async name=>{await page.mouse.move(1100,110);await wait(650);await page.screenshot({path:'.test/'+name+'.png'})};
 const ready=async()=>{await page.waitForSelector('#splash',{state:'hidden'});await wait(600)};
 const click=async sel=>page.locator(sel).click({timeout:4500});
 const key=k=>page.keyboard.press(k);
 const txt=async sel=>page.locator(sel).textContent();
 const read=async()=>{await click('#settings');await click('#save');return page.evaluate(()=>JSON.parse(localStorage.getItem('river-crown.duel.1')))};
 await page.addInitScript(save=>{
  if(!sessionStorage.getItem('seeded')){
   localStorage.setItem('river-crown.duel.1',save);sessionStorage.setItem('seeded','1');
  }
 },a.save(d.snapshot()));
 await page.goto(new URL('../群雄之地.html#duel',import.meta.url).href);await ready();
 await key('Space');await key('b');
 const train=page.locator('[data-cmd=train]');
 assert.equal(await train.count(),1);assert.equal(await train.getAttribute('data-kind'),'worker');
 assert.match(await train.textContent(),/村民/);
 await key('g');assert.match(await txt('#portrait h3'),/24/);
 await key('u');assert.equal(await page.locator('.unitCell').count(),33);
 await click('[data-unit=knight]');await snap('landBook');
 await click('[data-book=train]');await wait(950);await snap('landStable');
 assert.equal(await page.locator('[data-cmd=train]').count(),4);
 await click('[data-cmd=train][data-kind=courser]');
 assert.match(await txt('[data-study=knight] .outcome'),/攻击.*生命/);
 await click('[data-study=knight]');
 let save=await read();
 let lab=save.sites.find(s=>s.kind==='stable'&&!s.enemy);
 assert.equal(lab.upgrade,undefined);assert.equal(lab.waiting[0].role,'knight');assert.deepEqual(lab.line,['knight','courser']);
 await key('u');await click('[data-unit=knight]');await click('[data-book=cancel]');await key('Escape');
 save=await read();assert.equal(save.sites.find(s=>s.id===lab.id).waiting,undefined);
 await key('u');await click('[data-unit=knight]');await click('[data-book=study]');await snap('landStudy');
 await read();await page.reload();await ready();await click('#speed');
 await page.waitForFunction(()=>document.querySelector('#clock').textContent>='01:18',null,{timeout:85000});
 save=await read();assert.equal(save.promotions.knight,1);
 assert.ok(save.units.some(u=>u.role==='knight'&&u.rank===1));assert.ok(save.units.some(u=>u.role==='courser'&&!u.rank));
 await key('g');await wait(850);await snap('landArmy');
 await key('y');await click('.eraRoles [data-unit=merchant]');await click('[data-book=train]');
 await wait(1100);await snap('landMarket');assert.equal(await page.locator('[data-cmd=sell]').count(),3);
 await key('u');await click('[data-unit=knight]');await page.setViewportSize({width:390,height:844});await snap('landPhone');
 await key('Escape');await key('b');await wait(700);await snap('landHallPhone');
 assert.deepEqual(errors,[]);
 console.log('Chrome roster, unit advancement, mixed queues, refund, reload, market and mobile OK');
}finally{await browser.close()}
