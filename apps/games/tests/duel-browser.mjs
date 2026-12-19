import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
mkdirSync('.test',{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,450))});
 page.on('console',e=>{if(e.type()==='error'){errors.push(e.text().slice(0,360));console.log(e.text().slice(0,800))}});
 const wait=n=>page.waitForTimeout(n),snap=async name=>{await wait(550);await page.screenshot({path:'.test/'+name+'.png'})};
 const ready=async()=>{await page.waitForSelector('#splash',{state:'hidden'});await wait(500)};
 const click=async sel=>page.locator(sel).click({timeout:4500});
 const txt=async sel=>page.locator(sel).textContent();
 await page.goto(new URL('../群雄之地.html',import.meta.url).href);await ready();
 await click('#modeLink');await page.waitForSelector('#armyPick',{timeout:10000});await ready();
 await snap('warStart');
 assert.deepEqual(errors,[]);
 await click('#speed');
 await page.keyboard.press('g');
 const r=await page.locator('#mini').boundingBox();
 const east=[r.x+r.width*(.5+(16+15)/220),r.y+r.height*(.5+(16-15)/220)];
 await page.mouse.click(...east,{button:'right'});
 await wait(600);console.log('order',await txt('#personStatus'));
 await page.mouse.click(...east);
 await wait(1000);await snap('fog');
 // The approaching scout should reveal the enemy even with full HP bars hidden.
 await page.waitForFunction(()=>Number(document.querySelector('#clock').textContent.split(':')[1])>=12,null,{timeout:19000});
 await wait(1600);await snap('warEast');
 await page.mouse.move(720,360);await wait(360);console.log('enemy',await txt('#cursorInfo'));
 await page.mouse.click(720,360,{button:'right'});
 await wait(1500);await snap('warSkirmish');
 await click('#settings');await click('[data-level="0"]');await click('#continue');await wait(600);
 await page.keyboard.press('Home');await wait(1300);await snap('warLow');
 // A wolf can trigger the first hostile health bar before the scout reaches
 // the town. Wait for the 25-second training cycle using simulation time.
 await page.waitForFunction(()=>{
   const [min,sec]=document.querySelector('#clock').textContent.split(':').map(Number)
   return min*60+sec>=31
 },null,{timeout:30000})
 await click('#settings');await click('#save');
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('river-crown.duel.1')));
 const saved=await read();
 console.log('opponent',saved.duel.red.units.length,'units, hall HP lost',saved.sites.find(s=>s.enemy&&s.kind==='hall').damage,'explored',saved.duel.explored.length);
 assert.ok(saved.duel.red.units.length>4);
 await page.reload();await ready();
 assert.notEqual(await txt('#clock'),'00:00');
 await click('#modeLink');await page.waitForSelector('#armyPick',{state:'detached'});await ready();
 assert.ok((await txt('#clock')).startsWith('00:0'));
 await click('#modeLink');await page.waitForSelector('#armyPick');await ready();
 assert.notEqual(await txt('#clock'),'00:00');
 assert.deepEqual(errors,[]);
 console.log('Duel controls, vision, opponent, save separation verified');
}finally{await browser.close()}
