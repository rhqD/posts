import {buildSync} from 'esbuild';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const file=buildSync({stdin:{contents:"export * from './src/cursors';export * from './src/settlement';export * from './src/cursor-intent';export * from './src/duel'",resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0];
const {cursors,Settlement,Duel,targetCursor}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
// Check conditional actions that require a fleet, cargo, repairs or allied targets.
const town=new Settlement(),worker=town.units[0],scout=town.units[3];
const hall=town.buildings.find(s=>s.kind==='hall');
const ship=town.spawn('transport',0,0),boat=town.spawn('fishing',0,0);
const healer=town.spawn('healer',0,0),market=town.add('market',0,0,4,4,true);
const check=(name,group,target,aim)=>assert.equal(targetCursor(town,group,target,aim),name);
for(const [kind,icon] of Object.entries({tree:'wood',rock:'mine',gold:'mine',field:'farm',berry:'berries',fish:'fish',sheep:'hunt',deer:'hunt'})){
 const site=town.add(kind,0,0,1,1,kind==='field'),group=kind==='fish'?[boat]:[worker,scout];
 check(icon,group,site);
 assert.notEqual(targetCursor(town,[scout],site),icon);
 site.amount=0
 if(kind==='field')check('farm',group,site) // Right-click an exhausted plot to replant.
 else assert.notEqual(targetCursor(town,group,site),icon)
}
const ram=town.spawn('siege',1,1),tower=town.spawn('siegetower',4,1)
const foot=town.spawn('guard',1,2),archer=town.spawn('ranger',1,3)
check('enter',[foot],ram);check('enter',[archer],tower);check('select',[archer],ram)
tower.moving=true;check('blocked',[foot],tower)
check('board',[worker],ship);
ship.moving=true;check('blocked',[worker],ship);
check('follow',[healer],worker);
check('trade',[town.spawn('merchant',0,0)],market);
worker.load=3;worker.good=1;check('store',[worker],hall);
market.progress=.3;check('build',[worker],market);
market.progress=1;market.damage=10;check('repair',[worker],market);
town.stock[1]=0;check('blocked',[worker],market);
check('enter',[scout],hall,'enter');
check('blocked',[scout],market,'enter');
const side=new Settlement(),duel=new Duel(side),guard=duel.red.spawn('guard',-13,29);
guard.damage=1;
duel.red.add('house',-10,28,4,3,true);
duel.ally=()=>true;
assert.equal(targetCursor(side,[side.units[3]],guard,undefined,undefined,!!duel.attackBlocker([side.units[3]],guard)),'blocked');
console.log('Harvest, mixed parties, depleted nodes, boarding, repair, cargo, trade, garrison and allies OK');

const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,280))});
 const {mouse,keyboard}=page;
 const url=new URL('../群雄之地.html',import.meta.url).href;
 await page.addInitScript(save=>localStorage.setItem('river-crown.duel.1',save),side.save(duel.snapshot()));
 const load=async suffix=>{
   await page.goto(url+suffix);if(suffix)await page.reload();await page.waitForSelector('#splash',{state:'hidden'});
   await keyboard.press('Space');await page.waitForTimeout(380)
 };
 const expect=async(name,x,y)=>{
   if(x!==undefined)await mouse.move(x,y);
   const css=cursors[name]||'default';
   try{
     await page.waitForFunction(want=>getComputedStyle(document.getElementById('world')).cursor===want,css,{timeout:3000})
   }catch{
     const [style,info]=await page.evaluate(()=>[getComputedStyle(document.getElementById('world')).cursor,document.getElementById('cursorInfo').innerText]);
     assert.fail('Expected '+name+' at '+[x,y]+', saw '+(Object.keys(cursors).find(k=>cursors[k]===style)||style.slice(0,50))+' '+info)
   }
 };
 await load('');
 await page.evaluate(async icons=>{
   for(const value of Object.values(icons))if(value.startsWith('url(')){
     const image=new Image();image.src=value.split('"')[1];await image.decode();
     if(image.width!==32||image.height!==32)throw Error('Invalid cursor size')
   }
 },cursors);
 await expect('select',625,430);await mouse.click(625,430);
 await expect('move',540,465);await expect('wood',523,311);
 await expect('berries',456,378);await expect('hunt',660,532);await expect('hunt',1101,431);
 await expect('mine',1026,492);
 assert.match(await page.innerText('#cursorInfo'),/右键采金/);
 await keyboard.press('g');await expect('inspect');
 await keyboard.press('v');await expect('mine');
 await mouse.click(1026,492,{button:'right'});
 await page.click('#settings');await page.click('#save');
 const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('river-crown.town.2')));
 const first=state.units[0];assert.equal(first.job,'collect');
 assert.equal(state.sites.find(s=>s.id===first.target).kind,'gold');
 await expect('select',731,301);await mouse.click(731,301);await expect('rally',540,465);
 await keyboard.press('v');await page.click('[data-kind=house]');
 await expect('blocked',720,300)
 // Approach a known empty plot from the town centre.
 for(let i=1;i<10;i++){
   await mouse.move(720-i*18,300+i*16.5);await page.waitForTimeout(310)
   if((await page.innerText('#cursorInfo')).includes('青色虚线'))break
 }
 assert.match(await page.innerText('#cursorInfo'),/青色虚线/)
 await page.screenshot({path:'.test/nearby-plot.png'})
 await expect('build',540,465);await keyboard.press('Escape');
 await expect('move');await keyboard.press('Escape');await expect('default');
 await expect('select',785,485);await mouse.move(1390,43);await expect('default');
 // First-age farming is available before any mill is placed.
 await keyboard.press('v');
 assert.equal(await page.locator('[data-kind=field].pending').count(),0);
 await page.click('[data-kind=field]');await expect('build',540,465);
 await mouse.click(540,465);
 await page.click('#settings');await page.click('#save');
 const townSave=await page.evaluate(()=>JSON.parse(localStorage.getItem('river-crown.town.2')));
 assert(!townSave.sites.some(s=>s.kind==='mill'));
 assert(townSave.sites.some(s=>s.kind==='field'&&s.progress===0));
 assert.equal(townSave.stock[1],state.stock[1]-45);
 await load('#duel');await keyboard.press('g');
 assert.equal(await page.locator('.healthBar.hostile.site').count(),0)
 assert.equal(await page.locator('.healthBar.hostile:not(.site)').count(),1)
 const enemy=await page.locator('.healthBar.hostile:not(.site)').first().boundingBox();
 await expect('attack',enemy.x+enemy.width/2,enemy.y+32);
 assert.match(await page.innerText('#cursorInfo'),/攻 .*射程 .*近防 .*远防/)
 await keyboard.press('Control+1')
 await page.waitForFunction(()=>document.getElementById('groupList').textContent.includes('敌 1'),null,{timeout:3000})
 await page.screenshot({path:'.test/visible-front.png'})
 await keyboard.press('v');await expect('blocked');
 await keyboard.press('g');await keyboard.press('f');await expect('advance',540,465);
 await keyboard.press('p');await expect('patrol');
 await keyboard.press('j');await expect('enter',731,301);
 assert.deepEqual(errors,[]);
 console.log('Native Chrome cursors, selection changes, right-click gathering, placement, rally, attack and tactics OK')
}finally{await browser.close()}
