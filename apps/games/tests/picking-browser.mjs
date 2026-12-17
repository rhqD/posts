import {buildSync} from 'esbuild';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const file=buildSync({stdin:{contents:"export * from './src/settlement';export * from './src/duel';",resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0];
const {Settlement,Duel}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
const town=new Settlement(),duel=new Duel(town);
// Use the existing health bars as independent screen anchors for the idle villagers.
for(const u of town.active)u.damage=1;
const key='river-crown.duel.1';
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
 page.setDefaultTimeout(18000);
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,280))});
 await page.addInitScript(([key,save])=>localStorage.setItem(key,save),[key,town.save(duel.snapshot())]);
 const {mouse,keyboard}=page;
 const drag=async(x,y,a,b,button='left')=>{
   await mouse.move(x,y);await mouse.down({button});await mouse.move(a,b,{steps:3});await mouse.up({button});
 };
 const label=()=>page.innerText('#portrait h3');
 const save=async()=>{
   await page.click('#settings');await page.click('#save');
   return page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key)
 };
 await page.goto(new URL('../群雄之地.html#duel',import.meta.url).href);
 await page.waitForSelector('#splash',{state:'hidden'});
 await keyboard.press('Space');await page.waitForTimeout(400);
 const bars=()=>page.locator('.healthBar:not(.site):not(.hostile)').evaluateAll(bars=>bars.map(b=>[Math.round(parseFloat(b.style.left)),Math.round(parseFloat(b.style.top))]));
 const [[x,y],,[thirdX,thirdY]]=await bars();
 await drag(x-9,y+9,x+7,y+21); // head only
 assert.equal(await label(),'村民');
 await drag(x+5,y+57,x-8,y+42); // legs only, reverse direction
 assert.equal(await label(),'村民');
 await keyboard.down('Shift');
 await drag(thirdX-5,thirdY+20,thirdX+6,thirdY+44);
 await keyboard.up('Shift');
 assert.equal(await label(),'村民 × 2');
 await drag(504,448,554,472);
 assert.equal(await label(),'西境王国');
 // Dispatch whole gestures without yielding to a frame. The first case has no move at all.
 const gesture=events=>page.locator('#world').evaluate((w,events)=>{
   for(const [type,x,y,buttons,button=0] of events){
     const Input=type==='mouseup'?MouseEvent:PointerEvent;
     w.dispatchEvent(new Input(type,{pointerType:'mouse',pointerId:876,bubbles:true,
       clientX:x,clientY:y,button,buttons}))
   }
 },events);
 const start=['pointerdown',583,390,1],corner=['pointermove',722,496,1],end=['pointerup',722,496,0];
 for(const sequence of [
   [start,end],
   [start,corner,['pointermove',722,496,0],end],
   [start,['pointermove',722,496,0],end],
   [start,['pointermove',604,399,0],end], // button state changes before final coordinates
   [start,corner,['mouseup',722,496,0]],
   [start,corner,['pointerup',295,273,0]], // jump to empty on release
   [start,corner,['lostpointercapture',0,0,0]]
 ]){
   await keyboard.press('g');assert.equal(await label(),'侦察骑兵');
   await gesture(sequence);
   assert.equal(await label(),'村民 × 3',JSON.stringify(sequence));
   assert(await page.isHidden('#selectBox'))
 }
 await keyboard.press('g');
 await gesture([start,corner]);
 const count=n=>page.waitForSelector('#selectBox[data-count="'+n+'"]');
 await count(3);assert.equal(await label(),'侦察骑兵','preview is not a command target');
 await keyboard.down('Shift');await count(4);await keyboard.up('Shift');await count(3);
 await gesture([['pointermove',295,273,0],['pointerup',295,273,0]]);
 assert.equal(await label(),'村民 × 3','keep last displayed group on release jump');
 await gesture([start,corner]);await count(3);
 await gesture([['pointermove',295,273,1]]);await count(0);
 await gesture([['pointerup',295,273,0]]);
 assert.equal(await label(),'西境王国','respect an empty preview');
 await keyboard.press('g');await gesture([start,corner]);await count(3);
 await gesture([['pointercancel',722,496,0],end]);
 assert(await page.isHidden('#selectBox'));assert.equal(await label(),'侦察骑兵');
 await gesture([start,corner]);await count(3);
 await keyboard.press('Escape');await gesture([end]);
 assert(await page.isHidden('#selectBox'));assert.equal(await label(),'侦察骑兵');
 console.log('Same-frame release, buttonless motion, mouseup fallback, preview and cancellation OK');
 // Simulate delivery in the same frame, including a browser that folds
 // the far corner into the final motion sample.
 const flick=async(endX,endY,duration,coalesce=false)=>{
   await page.locator('#world').evaluate((w,[endX,endY,duration,coalesce])=>{
     const input=(type,x,y,t,samples=[])=>{
       const e=new PointerEvent(type,{pointerType:'mouse',pointerId:876,bubbles:true,
         clientX:x,clientY:y,button:0,buttons:type==='pointerup'?0:1,coalescedEvents:samples});
       Object.defineProperty(e,'timeStamp',{value:t});return e
     };
     w.dispatchEvent(input('pointerdown',583,390,0));
     const peak=input('pointermove',722,496,10);
     if(!coalesce)w.dispatchEvent(peak);
     w.dispatchEvent(input('pointermove',endX,endY,duration-1,coalesce?[peak]:[]));
     w.dispatchEvent(input('pointerup',endX,endY,duration))
   },[endX,endY,duration,coalesce])
 };
 await flick(607,395,39);assert.equal(await label(),'村民 × 3');
 await keyboard.press('g');await flick(584,391,42,true);assert.equal(await label(),'村民 × 3');
 await flick(633,440,40);assert.equal(await label(),'村民','respect a smaller nonempty final box');
 await flick(607,395,420);assert.equal(await label(),'西境王国','slow resize to empty cancels');
 await mouse.move(583,390);await mouse.down();await mouse.move(647,435);
 await page.locator('#world').evaluate(w=>w.releasePointerCapture(1));
 await mouse.move(722,808);await mouse.up(); // over the HUD after capture loss
 assert.equal(await label(),'村民 × 3');
 assert(await page.isHidden('#selectBox'));
 console.log('Quick flick, coalesced points, intentional resize and release over HUD after lost capture OK');
 await drag(820,547,580,390);
 assert.equal(await label(),'队伍 × 4');
 console.log('Head, feet, Shift, reverse drag, empty ground, missing move event and mixed selection OK');

 // The command immediately after release must see the full group.
 await keyboard.press('g');
 await gesture([start,corner,['pointermove',722,496,0],end,
   ['pointerdown',540,465,2,2],['pointerup',540,465,0,2]]);
 const ordered=(await save()).units;
 assert.equal(ordered.filter(u=>u.job==='move').length,3);
 assert(ordered.filter(u=>u.job==='move').every(u=>u.role==='worker'));
 await mouse.click(730,302); // solid roof
 assert.match(await label(),/城镇中心/);
 await mouse.click(x,y+30);assert.equal(await label(),'村民');
 await drag(540,465,547,465,'right'); // slight slip on an open road
 assert(await page.isVisible('#marker'));
 const worker=async()=> (await save()).units[0];
 const first=await worker();
 assert.equal(first.target,0);assert.equal(first.job,'move');assert(first.moving);
 await mouse.click(540,465,{button:'right'});
 assert.deepEqual((await worker()).destination,first.destination);
 // The old oversized town-center pick volume extended into this patch of grass.
 await mouse.move(747,498);await page.waitForTimeout(300);
 assert(await page.isHidden('#cursorInfo'));
 await keyboard.down('Control');await mouse.click(747,498);await keyboard.up('Control');
 const grass=await worker();
 assert.equal(grass.target,0);assert.equal(grass.job,'move');assert(grass.moving);
 assert.notDeepEqual(grass.destination,first.destination);
 await keyboard.press('Space');
 await page.waitForFunction(()=>document.querySelector('#clock').textContent>='00:05');
 await keyboard.press('Space');
 const after=await worker();
 assert(Math.hypot(after.x-grass.destination.x,after.z-grass.destination.z)<.65);
 console.log('Roof, right-click drift, Control-click, ground marker and arrival at the door OK');

 await page.click('#settings');await page.click('[data-camera=free]');await page.click('#continue');
 await page.waitForTimeout(750);
 const [[a,b]]=await bars();
 await drag(a-8,b+17,a+8,b+41);
 assert.equal(await label(),'村民');
 const before=await worker();
 await drag(505,480,690,542,'right');
 await page.waitForTimeout(500);
 const rotated=await worker();
 assert.deepEqual(rotated.destination,before.destination);
 assert.equal(rotated.job,before.job);
 assert.notDeepEqual((await bars())[0],[a,b]);
 console.log('Free camera selects and rotates without issuing a stray order');
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
