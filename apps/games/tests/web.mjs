import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {preview} from '../preview.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const server=preview().listen(0,'127.0.0.1');
await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
mkdirSync('.test',{recursive:true});
let browser;
try{
 browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message.slice(0,250)));
 page.on('response',r=>{if(r.status()>=400||!r.url().startsWith(base+'/'))errors.push(r.url().slice(0,120))});
 const ready=()=>page.waitForSelector('#splash',{state:'hidden',timeout:30000});
 const shot=async name=>{
   await page.waitForTimeout(320);
   await page.screenshot({path:'.test/web-'+name+'.png'})
 };
 await page.goto(base+'/');
 assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),'https://games.renhanquan.com/');
 await shot('desktop');
 await page.setViewportSize({width:390,height:844});await shot('mobile');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.click('#help');await page.waitForSelector('dialog[open]');await page.keyboard.press('Escape');
 await page.setViewportSize({width:1440,height:900});
 await page.click('#quest');await page.waitForURL(base+'/quest.html');await ready();await shot('quest');
 assert.equal(await page.locator('#game').getAttribute('href'),'./play.html');
 await page.click('#duel');await page.waitForURL(base+'/play.html#duel');await ready();
 await page.waitForSelector('#armyPick');await page.click('#settings');await page.click('#swapValley');
 await page.waitForURL(base+'/play.html?map=grand#duel');await ready();
 await page.click('#settings');await page.click('#gamesHome');await page.waitForURL(base+'/');
 await page.click('#town');await page.waitForURL(base+'/play.html');await ready();await shot('town');
 await page.keyboard.press('n');await page.click('[data-map=forest]');
 await page.waitForURL(base+'/play.html?map=forest');await ready();
 assert(await page.evaluate(()=>!!localStorage.getItem('river-crown.town.2')&&!!localStorage.getItem('river-crown.duel.1')));
 assert.deepEqual(errors,[]);
 console.log('Standalone menu, help, Quest navigation, duel, saves, town and map switch OK')
}finally{await browser?.close();server.close()}
