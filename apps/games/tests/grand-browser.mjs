import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
mkdirSync('.test',{recursive:true});
const huge=process.argv.includes('--huge'),prefix=huge?'huge':'grand',width=huge?760:392;
const file=huge?'群雄之地·苍原长川.html':'群雄之地·长河群山.html';
const samples={};
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,500))});
 page.on('console',e=>{if(e.type()==='error'){errors.push(e.text().slice(0,600));console.error(errors.at(-1))}});
 const url=new URL('../'+file,import.meta.url).href;
 const wait=ms=>page.waitForTimeout(ms);
 const ready=()=>page.waitForSelector('#splash',{state:'hidden',timeout:30000});
 const shot=async name=>{await wait(1200);await page.screenshot({path:'.test/'+prefix+'-'+name+'.png'});console.log(name)};
 const sample=async(name,pan=false)=>{
    if(pan)await page.keyboard.down('d');
    const fps=await page.evaluate(duration=>new Promise(resolve=>{
      const times=[];function tick(t){
        times.push(t);
        const dt=t-times[0];
        if(dt<duration)return requestAnimationFrame(tick);
        const frames=times.slice(1).map((n,i)=>n-times[i]).sort((a,b)=>a-b);
        resolve([Math.round(frames.length*10000/dt)/10,Math.round(frames[Math.floor(frames.length*.95)]),Math.round(frames.at(-1))])
      }requestAnimationFrame(tick)
    }),huge?8000:3200);samples[name]=fps;if(pan)await page.keyboard.up('d');
    const pixels=await page.evaluate(()=>{const c=document.getElementById('world');return [c.width,c.height]});
    console.log(name,'fps, p95 ms, worst ms',fps,'buffer',pixels)
 };
 const save=async key=>{
   await page.click('#settings');await page.click('#save');
   const saved=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
   await page.waitForSelector('#prefs',{state:'hidden'});return saved
 };
 const key='river-crown.'+prefix+'.town.1';
 const t=Date.now();console.log('Chrome',browser.version());
 await page.goto(url);await ready();console.log('startup ms',Date.now()-t);
 assert.match(await page.textContent('.atlasScale'),huge?/32 × 32/:/16 × 16/);
 await shot('wide');await sample('overview');
 await page.click('#atlasHome');await page.mouse.move(60,48);await shot('home');
 await sample('home');await sample('pan',true);
 if(huge){
   await page.mouse.move(742,402);await page.mouse.wheel(0,310);await wait(500);
   await sample('zoomed out',true);await page.keyboard.press('Home');await wait(700);
   await page.click('#settings');assert.equal(await page.locator('#edgeScroll').count(),0);
   await page.click('[data-camera=free]');await page.click('#continue');
   await page.mouse.move(716,409);await page.mouse.down({button:'right'});
   await page.mouse.move(795,470,{steps:12});await page.mouse.up({button:'right'});
   await wait(500);await page.keyboard.down('e');await sample('rotating 3D');await page.keyboard.up('e');
   await page.click('#settings');await page.click('[data-camera=classic]');await page.click('#continue');await page.keyboard.press('Home');await wait(500)
 }
 await page.keyboard.press('m');await wait(900);await page.mouse.click(960,571);await shot('lake');
 await page.keyboard.press('m');await wait(920);await page.mouse.click(huge?763:774,huge?511:512);await page.mouse.move(55,47);await shot('bridge');
 await page.keyboard.press('Home');await wait(850);
 const r=await page.locator('#mini').boundingBox();
 const mini=(x,z)=>[r.x+r.width*(.5+(x-z)/(width*2)),r.y+r.height*(.5+(x+z)/(width*2))];
 await page.keyboard.press('v');
 await page.mouse.click(...mini(huge?195:100,huge?-145:-70),{button:'right'});
 await wait(500);const data=await save(key);
 assert.equal(data.world,huge?'high-country-1':'long-river-1');
 assert(data.units.slice(0,3).every(u=>Math.hypot(u.destination.x-(huge?195:100),u.destination.z+(huge?145:70))<(huge?10:6)));assert(huge?data.units[0].moving:data.units[0].route.length>100);
 console.log('worker',data.units[0].destination,data.units[0].route.length);
 await page.reload();await ready();await wait(750);
 const restored=await save(key);
 assert(huge?restored.units[0].moving:restored.units[0].route.length>100);assert(restored.time>=data.time);
 assert.deepEqual(restored.units[0].destination,data.units[0].destination);
 assert(Math.hypot(restored.units[0].x-data.units[0].x,restored.units[0].z-data.units[0].z)>.2);
 await page.click('#atlasToggle');await wait(850);
 await page.mouse.click(982,299,{button:'right'});await wait(500);await shot('march');
 await page.keyboard.press('m');await wait(800);
 await page.click('#modeLink');await page.waitForSelector('#mission');await ready();
 await shot('duel');if(huge)await sample('duel');const duel=await save('river-crown.'+prefix+'.duel.1');
 assert(duel.duel);await page.keyboard.press('m');await shot('fog');
 assert.equal(await page.locator('.place:visible').count(),1);
 await page.keyboard.press('m');await wait(800);
 await page.click('#settings');await page.click('#swapValley');
 await page.waitForURL(new URL('../群雄之地.html#duel',import.meta.url).href);
 await ready();assert.equal(await page.locator('#atlasToggle').count(),0);
 await page.click('#settings');await page.click(huge?'#swapSize':'#swapValley');
 await page.waitForURL(url+'#duel');await ready();await page.waitForSelector('#mission');
 await page.click('#modeLink');await page.waitForSelector('#mission',{state:'detached'});await ready();
 const back=await save(key);assert(back.time>restored.time);
 // Create an extra formation in the disposable profile. The real saves remain untouched.
 await page.addInitScript(({k,huge})=>{
   const d=JSON.parse(localStorage.getItem(k)),scout=d.units[3];
   d.units=d.units.slice(0,3);
   for(let i=0;i<192;i++)d.units.push({...scout,role:'guard',id:d.nextId++,x:(huge?-214:-111)+i%16,z:(huge?180:94)+Math.floor(i/16)});
   localStorage.setItem(k,JSON.stringify(d))
 },{k:key,huge});
 await page.reload();await ready();await page.keyboard.press('g');await wait(450);
 assert.equal(await page.textContent('#r4'),'195 / 8');
 await page.mouse.click(...mini(huge?-206:-103,huge?186:100));await shot('army');
 await page.keyboard.press('m');await wait(700);
 await page.mouse.click(925,308,{button:'right'});await page.keyboard.press('m');await wait(500);
 await page.mouse.click(...mini(huge?-206:-103,huge?182:96));await wait(400);
 await sample('march, 192 guards');
 const result=await save(key);
 assert.equal(result.units.filter(u=>u.role==='guard'&&(huge?u.moving&&u.destination.x>150:u.route.length>100)).length,192);
 if(huge)assert(JSON.stringify(result).length<900000);
 assert.deepEqual(errors,[]);
 console.log(prefix,'map Chrome tests OK',JSON.stringify(samples))
}finally{await browser.close()}
