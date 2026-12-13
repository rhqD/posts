import {createRequire} from 'node:module';
import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
async function create(map){
 const file=buildSync({entryPoints:['src/settlement.ts'],platform:'node',bundle:true,format:'esm',write:false,
   banner:{js:'const location='+JSON.stringify({search:'?map='+map,hash:''})+';'}}).outputFiles[0];
 const {Settlement}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
 return new Settlement()
}
mkdirSync('.test',{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,350))});
 page.on('console',e=>{if(e.type()==='error'){errors.push(e.text().slice(0,500));console.error(errors.at(-1))}});
 const wait=t=>page.waitForTimeout(t),key=k=>page.keyboard.press(k);
 const shot=async name=>{await page.screenshot({path:'.test/shore-'+name+'.png'});console.log(name)};
 const save=async k=>{await page.click('#settings');await page.click('#save');return page.evaluate(k=>JSON.parse(localStorage.getItem(k)),k)};
 const start=async(map,k,sim)=>{
   await page.addInitScript(({k,data})=>{if(!sessionStorage.getItem(k)){localStorage.setItem(k,data);sessionStorage.setItem(k,'1')}},{k,data:sim.save()});
   const url=new URL('../群雄之地.html',import.meta.url);url.searchParams.set('map',map);
   await page.goto(url.href);await page.waitForSelector('#splash',{state:'hidden',timeout:22000});
 };
 const small=await create('valley'),foodKey='river-crown.town.2';
 const sites=['sheep','deer','berry'].map(k=>small.objects.find(s=>s.kind===k));
 for(const s of small.objects)if(s.kind==='sheep'&&!sites.includes(s))s.removed=true;
 for(const [i,s] of sites.entries()){
   s.x=-20+3.3*i;s.z=31.4;s.max=s.amount=8;
   const u=small.units[i];u.x=s.x-1.2;u.z=35
 }
 small.paths.reset(small.sites);
 for(const [i,s] of sites.entries())assert(small.collect(small.units[i],s));
 await start('valley',foodKey,small);
 await key('1').then(()=>key('Escape'));
 const r=await page.locator('#mini').boundingBox();
 await page.mouse.click(r.x+r.width*(.5-48/220),r.y+r.height*(.5+14/220));
 await page.mouse.wheel(0,-690);await wait(780);await shot('food');
 await wait(1800);await shot('fallen');await wait(2550);await shot('wilting');await wait(2700);await shot('empty');
 const result=await save(foodKey);
 for(const s of sites){
   const saved=result.sites.find(t=>t.id===s.id);
   assert(saved.removed&&saved.fallen&&saved.amount===0);
   if(s.kind!=='berry')assert(saved.struck>0&&saved.struck<saved.fallen);
 }
 console.log('Animal fall and berry depletion ran with no rendering errors');
 const isle=await create('islands'),isleKey='river-crown.islands.town.1';
 isle.time=45;isle.age=3;isle.sites[0].level=3;isle.stock=[630,470,340,280];
 for(const [i,u] of isle.units.entries()){u.x=-84.5-i*.4;u.z=185+i*.9}
 const dock=isle.add('dock',-82,191,4.8,4.8,true);
 const ship=isle.spawn('transport',-79,185);ship.angle=1.21;
 isle.spawn('trader',-74,190).angle=2.57;
 isle.spawn('fishing',-69,195).angle=-.78;
 isle.spawn('galley',-68,184).angle=-1.98;
 isle.groups[1]=[ship.id];isle.groups[2]=isle.units.slice(4).map(u=>u.id);
 await start('islands',isleKey,isle);await wait(900);
 await key('y');await page.click('[data-branch=dock]');await wait(1250);await shot('port');
 await key('2');await key('2');await wait(1400);await shot('ships');
 await key('1');await key('1');await wait(1150);await key('v');
 let hit=false;
 for(const y of [435,451,420,475,495,396,517,370]){
   await page.mouse.move(720,y);await wait(130);
   if(!(await page.textContent('#cursorInfo')).includes('登船'))continue;
   await page.mouse.click(720,y,{button:'right'});hit=true;break
 }
 await shot('boarding');assert(hit);await wait(4400);await key('1');await wait(400);
 const boarded=await save(isleKey);assert.equal(boarded.units.filter(u=>u.shelter===ship.id).length,3);
 await page.click('[data-cmd=disembark]');await wait(350);
 assert(!(await save(isleKey)).units.some(u=>u.shelter));assert.deepEqual(errors,[]);
 console.log('Islands ship selection, boarding and disembark controls passed')
}finally{await browser.close()}
