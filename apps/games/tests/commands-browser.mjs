import {buildSync} from 'esbuild';
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const file=buildSync({stdin:{contents:"export * from './src/settlement';export * from './src/duel';export {gridWidth,mapWidth} from './src/scale'",resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0];
const {Settlement,Duel,gridWidth:N,mapWidth}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
const start=new Settlement(),match=new Duel(start),target=match.red.spawn('guard',-13,29);
target.damage=1;
mkdirSync('.test',{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,280))});
 await page.addInitScript(save=>{
   if(!sessionStorage.getItem('seeded')){
     localStorage.setItem('river-crown.duel.1',save);
     sessionStorage.setItem('seeded','1')
   }
 },start.save(match.snapshot()));
 const key=k=>page.keyboard.press(k),mouse=page.mouse;
 const loaded=async()=>{await page.waitForSelector('#splash',{state:'hidden'});await key('Space');await page.waitForTimeout(500)};
 const shot=async name=>{await page.waitForTimeout(350);await page.screenshot({path:'.test/cmd-'+name+'.png'})};
 const save=async(k='river-crown.town.2')=>{
   await page.click('#settings');await page.click('#save');
   return page.evaluate(key=>JSON.parse(localStorage.getItem(key)),k)
 };
 const url=new URL('../群雄之地.html',import.meta.url).href;
 // Town center -> tech tree -> missing lumber camp must never select the economy.
 for(const mode of ['town','explicit','busy']){
   const explicit=mode==='explicit';
   const p=await browser.newPage({viewport:{width:1440,height:900}});
   if(mode==='busy'){
     const t=new Settlement(),food=t.sites.find(s=>s.kind==='berry');
     const crew=t.active.filter(u=>u.role==='worker');
     assert.equal(t.orders(crew,food,food),crew.length);
     await p.addInitScript(data=>localStorage.setItem('river-crown.town.2',data),t.save())
   }
   await p.goto(url);await p.waitForSelector('#splash',{state:'hidden'});
   await p.keyboard.press('Space');
   await p.keyboard.press(explicit?'v':'b');
   await p.keyboard.press('y');
   await p.click('[data-school=lumber]');
   await p.click('[data-branch=lumber]');
   for(const [x,z] of [[900,333],[512,314],[1100,451],[468,493],[989,568],[740,255],[1027,252],[404,259]]){
     await p.mouse.move(x,z);await p.waitForTimeout(190);
     const cursor=await p.textContent('#cursorInfo');
     if(cursor.startsWith('伐木场 · ')){await p.mouse.click(x,z);break}
   }
   if(mode==='busy')assert.match(await p.innerText('#notice'),/没有空闲村民/);
   await p.click('#settings');await p.click('#save');
   const town=await p.evaluate(()=>JSON.parse(localStorage.getItem('river-crown.town.2')));
   const site=town.sites.find(s=>s.kind==='lumber');
   const villagers=town.units.filter(u=>u.role==='worker');
   if(mode==='busy'){
     assert(!site);
     assert(villagers.every(u=>u.job==='collect'));
     assert.equal(town.stock[1],240);
     await p.close();continue
   }
   assert(site,'the lumber camp must be placed');
   const builders=villagers.filter(u=>u.job==='build'&&u.target===site.id);
   assert.equal(builders.length,explicit?villagers.length:1);
   if(!explicit){
     const distance=u=>Math.hypot(u.x-site.x,u.z-site.z);
     assert(villagers.every(u=>u===builders[0]||u.job==='idle'&&distance(u)>=distance(builders[0])))
   }
   console.log('Lumber camp from tech tree, builders',builders.length,'of',villagers.length);
   await p.close()
 }
 await page.goto(url);await loaded();
 await page.click('[data-cmd=tab][data-i="2"]');
 await page.click('[data-kind=palisade]');
 await mouse.move(968,398);
 await page.waitForTimeout(280);
 assert.match(await page.innerText('#cursorInfo'),/木墙 · 单击补墙，拖动连建 · 4 木材/);
 await key('r');await page.waitForTimeout(250);
 assert.match(await page.innerText('#cursorInfo'),/木墙 · 单击补墙，拖动连建 · 4 木材/);
 await key('r');
 const drag=async()=>{
   await mouse.move(781,304);await mouse.down();await mouse.move(968,398,{steps:10});
   await page.waitForTimeout(240);
   assert.match(await page.innerText('#cursorInfo'),/木墙 × 7 · 28 木材/);
 };
 await drag();await shot('wall');
 await key('Escape');await mouse.up();
 assert.equal((await save()).stock[1],240);
 await page.click('[data-kind=palisade]');
 await drag();await mouse.up();
 await shot('sites');
 const data=await save();
 const walls=data.sites.filter(s=>s.kind==='palisade');
 console.log('built',walls.map(s=>[s.x,s.z]));
 assert.equal(walls.length,7);assert.equal(data.stock[1],212);
 const builders=data.units.filter(u=>u.job==='build');
 assert.equal(builders.length,1);
 assert.equal(builders[0].orders.length,6);
 await key('b');await page.waitForTimeout(650);
 await mouse.click(540,520,{button:'right'});await mouse.move(1160,170);
 await shot('rally');
 const hall=s=>s.sites.find(b=>b.kind==='hall');
 // Verify the marker is actually drawn and hidden, not just present in the save.
 const hasFlag=()=>page.locator('#mini').evaluate(canvas=>{
   const a=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
   let n=0;
   for(let i=0;i<a.length;i+=4)if(a[i]===255&&a[i+1]===206&&a[i+2]===75)n++;
   return n>15
 });
 const dest=hall(await save()).rally;assert(dest);assert(await hasFlag());
 await key('v');await page.waitForTimeout(360);assert(!await hasFlag());
 await key('b');await shot('again');assert(await hasFlag());
 assert.deepEqual(hall(await save()).rally,dest);
 await page.reload();await loaded();await key('b');await shot('restored');assert(await hasFlag());
 assert.deepEqual(hall(await save()).rally,dest);
 // A second town has one completed wall across the stroke, plus a wall
 // in the foreground for worker-built gate placement.
 const town=new Settlement();town.age=2;
 town.add('wall',-23,17,3,1,true);
 const foreground=town.add('palisade',-26,30,3,1,true);
 await page.evaluate(data=>sessionStorage.setItem('townFixture',data),town.save());
 await page.addInitScript(()=>{
   const town=sessionStorage.getItem('townFixture');
   if(town){
     sessionStorage.removeItem('townFixture');
     localStorage.setItem('river-crown.town.2',town)
   }
 });
 await page.reload();await loaded();await key('v');
 await page.click('[data-cmd=tab][data-i="2"]');
 await page.click('[data-kind=palisade]');
 await mouse.move(781,304);await mouse.down();await mouse.move(968,398,{steps:10});
 await page.waitForTimeout(300);await shot('skip');
 assert.match(await page.innerText('#cursorInfo'),/木墙 × 6 · 24 木材 · 贴合林缘/);
 await mouse.up();
 const partial=await save();
 const joined=partial.sites.filter(s=>s.kind==='palisade'&&s.z===16.5);
 assert.equal(joined.length,6);
 assert(joined.every(s=>s.w===s.d&&s.rotation===0&&s.wallMask));
 assert(!joined.some(s=>s.x===-24));
 assert.equal(partial.stock[1],216);
 await mouse.click(510,419);
 assert.equal(await page.locator('[data-cmd=convertGate]').count(),0);
 await key('v');await page.click('[data-cmd=tab][data-i="2"]');
 await page.click('[data-kind=gate]');await mouse.move(680,550);await page.waitForTimeout(260);
 assert.match(await page.innerText('#cursorInfo'),/木墙或石墙/);
 await mouse.click(680,550);assert.equal((await save()).stock[1],216);
 await mouse.move(510,419);await key('r');await shot('gate-preview');
 assert.match(await page.innerText('#cursorInfo'),/已对齐木墙/);
 await mouse.click(510,419);
 const stage=await save(),site=stage.sites.find(s=>s.gateBase?.id===foreground.id);
 assert(site&&site.kind==='gate'&&!site.progress&&!site.upgrade&&site.id!==foreground.id);
 assert.equal(stage.stock[1],191);assert.equal(stage.stock[3],110);
 assert(stage.units.some(u=>u.job==='build'&&u.target===site.id));
 await mouse.click(510,419);await shot('gate-work');
 assert(await page.isVisible('[data-cmd=cancel]'));
 await key('t');await key('Space');
 const lock=page.locator('[data-cmd=toggleGate]');
 await lock.waitFor({timeout:26000});await key('Space');
 assert.equal(await lock.innerText(),'锁死城门');await shot('open');
 await lock.click();await shot('locked');
 assert.equal(await lock.innerText(),'允许友方通行');
 const gate=data=>data.sites.find(s=>s.id===site.id);
 assert(gate(await save()).locked);
 await page.reload();await loaded();await mouse.click(510,419);
 assert.equal(await lock.innerText(),'允许友方通行');
 await lock.click();assert.equal(gate(await save()).locked,false);
 console.log('Skipped middle segment, built a gate only on a finished wall and toggled it after reload in Chrome OK');
 // Forest edges 10 units apart used to leave two cells open at the end.
 // Drag from trunk to trunk in the actual camera, then load the real save.
 const pass=new Settlement();
 pass.sites=pass.sites.filter(s=>s.building||s.x< -32||s.x> -14||s.z<26);
 for(const x of [-28,-18])for(const z of [32,34,36,38])pass.add('tree',x,z,.68,.68);
 for(const x of [-26,-24,-22,-20])pass.add('tree',x,38,.68,.68);
 await page.evaluate(data=>sessionStorage.setItem('townFixture',data),pass.save());
 await page.reload();await loaded();await key('v');
 await page.click('[data-cmd=tab][data-i="2"]');await page.click('[data-kind=palisade]');
 await mouse.move(427,453);await mouse.down();await mouse.move(635,550,{steps:10});
 await shot('woodline');
 assert.match(await page.innerText('#cursorInfo'),/木墙 × 6 · 24 木材 · 贴合林缘/);
 await mouse.up();
 const plans=await save(),sections=plans.sites.filter(s=>s.kind==='palisade');
 assert.equal(plans.stock[1],216);assert.equal(sections.length,6);
 assert(sections.every(s=>s.w===s.d&&s.wallMask&&s.progress===0));
 const crossing=(sim,enemy)=>sim.paths.path({x:-23,z:35,enemy},{x:-23,z:29});
 assert(crossing(new Settlement(JSON.stringify(plans)),false));
 await key('t');await key('Space');
 await page.waitForFunction(()=>document.querySelector('#clock').textContent>='00:20');
 await key('Space');await shot('sealed');
 const finished=new Settlement(JSON.stringify(await save()));
 assert(sections.every(s=>finished.site(s.id).progress===1));
 assert.equal(crossing(finished,true),null);assert.equal(crossing(finished,false),null);
 console.log('Trunk-to-trunk mouse drag closed both directions in the saved game OK');
 // Send one villager across the home woodline with a real minimap click.
 const grove=new Settlement(),villager=grove.units[0];
 grove.units=[villager];villager.x=-27.5;villager.z=25;
 await page.evaluate(data=>sessionStorage.setItem('townFixture',data),grove.save());
 await page.reload();await loaded();await key('v');
 const mini=await page.locator('#mini').boundingBox();
 const aim=(x,z)=>[mini.x+mini.width*(.5+(x-z)/(2*mapWidth)),mini.y+mini.height*(.5+(x+z)/(2*mapWidth))];
 await mouse.click(...aim(-33,24));
 await mouse.click(...aim(-38.5,25),{button:'right'});
 const travel=(await save()).units[0];
 assert.equal(travel.job,'move');
 const north=k=>(Math.floor(k/N)-N/2)*.5;
 assert(travel.route.some(k=>north(k)<=20.5||north(k)>=28));
 assert(travel.route.every(k=>!grove.paths.blocked[k]));
 await key('t');await key('Space');await page.waitForTimeout(1500);await shot('forest');
 await page.waitForTimeout(4500);
 const arrived=(await save()).units[0];
 assert(arrived.x < -37 && arrived.job==='idle');
 console.log('Villager took',travel.route.length,'steps around the western grove and arrived OK');
 await page.goto(url+'#duel');await page.reload();await loaded();
 await key('g');
 const enemy=await page.locator('.healthBar.hostile:not(.site)').first().boundingBox();
 assert(enemy);
 const point=[enemy.x+enemy.width/2,enemy.y+32];
 await mouse.move(...point);await shot('attack');
 console.log('hover',await page.textContent('#cursorInfo'));
 assert.match(await page.innerText('#cursorInfo'),/右键攻击/);
 assert(await page.locator('#world').evaluate(e=>getComputedStyle(e).cursor.includes('svg')));
 await mouse.click(530,460,{button:'right'});
 assert(await page.isVisible('#marker'),'ground commands keep their feedback');
 await mouse.click(...point,{button:'right'});
 assert(await page.isHidden('#marker'),'targeting a unit clears even a previous ground marker');
 const battle=await save('river-crown.duel.1');
 assert(battle.units.some(u=>u.command===target.id));
 await key('v');await mouse.move(...point);await page.waitForTimeout(340);
 assert.match(await page.innerText('#cursorInfo'),/作战的部队/);
 assert.deepEqual(errors,[]);
 console.log('Wall drag, cancel, rally reselection, save, enemy cursor and attack OK');
}finally{await browser.close()}
