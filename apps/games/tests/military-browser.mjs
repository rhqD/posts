import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
const file=buildSync({stdin:{contents:"export * from './src/settlement';export * from './src/duel'",resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0];
const {Settlement,Duel,health,maximum,trainer,catalogue,dist}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
const add=(a,k,x,z)=>a.add(k,x,z,catalogue[k].w,catalogue[k].d,true);
assert.equal(Object.keys(catalogue).length,21);
const a=new Settlement(),d=new Duel(a);
a.stock=[2000,2000,2000,2000];a.age=4;a.sites[0].level=4;
for(const s of a.sites)if(!s.building&&s.x<-4&&s.x>-40&&s.z>8&&s.z<38&&s.kind!=='berry')s.removed=true;
for(const [i,k] of ['guard','guard','elite','elite','ranger','ranger','healer','siege','scout'].entries())a.spawn(k,-26+1.63*i,30);
add(a,'barracks',-37,37);add(a,'smith',-35,22);
for(const [k,x,z] of [['castle',-12,16],['monastery',-29,21],['range',-28,35],['stable',-12,24],['workshop',-21,35],['wall',-15,34],['gate',-12,34],['wall',-9,34],['watch',-34,32],['monument',-22,13],['house',-36.5,28],['house',-31,15]]){
 const base=k==='gate'?add(a,'wall',x,z):undefined;
 d.reveal(); // Refresh vision after building the preceding structures.
 assert.equal(a.placement(k,x,z,0).reason,'',k);
 if(base)base.removed=true;
 add(a,k,x,z);
}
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
 await key('Space');await click('[data-cmd="tab"][data-i="1"]');
 assert.equal(await page.locator('[data-cmd=choose]').count(),7);await snap('militaryCamps');
 await click('[data-cmd="tab"][data-i="2"]');assert.equal(await page.locator('[data-cmd=choose]').count(),4);
 await key('g');await key('Control+3');await click('[data-shape=line]');await key('x');await page.mouse.move(1200,30);await wait(2100);await page.screenshot({path:'.test/military.png'});
 assert.equal(await page.locator('#groupList button').count(),1)
 await page.locator('#groupList button').click({button:'right'})
 await page.locator('#groupList input').fill('前锋')
 await key('Enter')
 await page.waitForFunction(()=>document.querySelector('#groupList button').textContent.includes('前锋'))
 await click('[data-stance=defensive]');await click('[data-shape=box]')
 await key('v');await key('Control+4');await key('3');await key('k');await key('4')
 await page.waitForSelector('[data-cmd=guard].chosen')
 await key('l');await click('#groupList button:nth-child(2)')
 await page.waitForSelector('[data-cmd=follow].chosen')
 await click('[data-shape=line]');await key('x')
 await page.mouse.dblclick(510,420);assert.match(await txt('#portrait h3'),/× 2/);
 await key('v');await key('3');assert.match(await txt('#portrait h3'),/10/);
 await key('f');await page.mouse.click(1050,555);
 await page.keyboard.down('Shift');await page.mouse.click(645,611,{button:'right'});await page.keyboard.up('Shift');
 let save=await read();assert.equal(save.formation,'line');assert.equal(save.groups[3].length,10);assert.equal(save.groupNames[3],'前锋');
 assert.ok(save.units.some(u=>u.march?.mode==='advance'&&u.orders?.length));
 await key('p');await page.mouse.click(700,508);save=await read();
 assert.ok(save.units.some(u=>u.march?.mode==='patrol'));
 await click('#settings');await click('[data-difficulty="2"]');await click('#continue');
 await key('y');assert.equal(await page.locator('.newKind').count(),21);assert.equal(await page.locator('.topic').count(),120);await snap('techBranches');await page.locator('[data-branch=range]').first().click();await wait(1000);
 await click('[data-cmd=upgrade]');await click('[data-cmd=train][data-kind=ranger]');
 assert.deepEqual(await page.locator('.workSlots button').evaluateAll(items=>items.map(b=>b.dataset.type)),['research','train']);await snap('rangeUpgrade');
 await key('g');await key('x');
 save=await read();assert.equal(save.duel.difficulty,2);assert.ok(save.units.filter(u=>u.role!=='worker').every(u=>u.hold));
 await page.reload();await ready();await key('3');assert.match(await txt('#portrait h3'),/10/);
 assert.match(await txt('#mission'),/困难/);
 await click('#speed');await page.waitForFunction(()=>document.querySelector('#clock').textContent>='00:09');
 save=await read();
 assert.equal(save.research.range,2);assert.ok(save.units.filter(u=>u.role==='ranger').every(u=>u.rank===1));
 await key('v');await page.mouse.move(683,320);await wait(200);
 assert.match(await txt('#cursorInfo'),/城镇中心/);
 await key('j');await page.mouse.click(683,320);await wait(4400);
 save=await read();assert.ok(save.units.some(u=>u.shelter));
 await key('b');await click('[data-cmd=release]');save=await read();assert.ok(!save.units.some(u=>u.shelter));
 await page.setViewportSize({width:390,height:844});await key('g');await snap('troopsPhone');
 const pop=await page.locator('#r4').boundingBox();assert.ok(pop.x+pop.width<=390);
 assert.deepEqual(errors,[]);
 console.log('Chrome verified training, orders, control group restoration, difficulty, shared promotion and garrison');
}finally{await browser.close()}
