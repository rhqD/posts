import {checkOrders} from './quest-input.mjs';
import {checkRendering} from './quest-rendering.mjs';
import {X509Certificate,createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const runtime=readFileSync('.test/xr-tools/node_modules/iwer/build/iwer.min.js','utf8');
const path=process.argv.find(p=>p.startsWith('https://'))||new URL('../群雄之地·VR沙盘.html',import.meta.url).href;
const args=['--enable-gpu','--disable-background-timer-throttling'];
if(path.startsWith('https://')){
 const ip=new URL(path).hostname;
 const cert=new X509Certificate(readFileSync('.test/quest-tls/'+ip+'.crt'));
 const pin=createHash('sha256').update(cert.publicKey.export({type:'spki',format:'der'})).digest('base64');
 args.push('--no-proxy-server','--ignore-certificate-errors-spki-list='+pin)
}
const browser=await chromium.launch({channel:'chrome',args});
try{
 await checkRendering(browser);
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack?.slice(0,450))});
 page.on('console',e=>{if(e.type()==='error'){errors.push(e.text().slice(0,450));console.log('Error',errors.at(-1))}else if(e.type()==='warning')console.log(e.text().slice(0,180))});
 page.setDefaultTimeout(7500);
 const wait=ms=>page.waitForTimeout(ms),snap=async name=>{await page.screenshot({path:'.test/vr-'+name+'.png'});console.log(name)};
 await page.addInitScript({content:runtime+'\n;window.device=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true});window.device.installRuntime({forceInstall:true});'});
 page.on('response',r=>console.log('HTTP',r.status(),r.url().slice(0,100)));
 if(!process.argv.includes('--navigation')){
   await checkOrders(page,path,snap);assert.deepEqual(errors,[]);
 }
 if(!process.argv.includes('--orders')){
 // Observe the central zoom reference, including the part that extends
 // past the minimap edges when the entire valley fits in view.
 await page.addInitScript(()=>{
   const proto=CanvasRenderingContext2D.prototype;
   const move=proto.moveTo,line=proto.lineTo,close=proto.closePath;
   let points=[];
   const chart=c=>c.canvas.width===480&&c.canvas.height===480;
   proto.moveTo=function(x,y){if(chart(this))points=[[x,y]];return move.call(this,x,y)};
   proto.lineTo=function(x,y){if(chart(this))points.push([x,y]);return line.call(this,x,y)};
   proto.closePath=function(){
     if(chart(this)&&points.length===4&&this.getTransform().isIdentity){
       window.mapCorners=points;
       const [[x,y],[u,v]]=points;
       window.mapSpan=Math.hypot(x-u,y-v)*(location.search.includes('map=forest')?736:92)/456
     }
     return close.call(this)
   }
 });
 const span=async size=>{
   try{await page.waitForFunction(n=>Math.abs(window.mapSpan-n)<.5,size,{timeout:9500})}
   catch(e){console.log('expected span',size,await page.evaluate(()=>[window.mapSpan,window.mapCorners,document.querySelector('#chart canvas')?.width]));throw e}
 };
 await page.goto(path,{timeout:16500});
 await page.waitForSelector('#splash',{state:'hidden',timeout:15000});
 await wait(850);await snap('desk');await span(45);
 await page.mouse.move(730,455);
 for(let i=0;i<9;i++)await page.mouse.wheel(0,300);
 await span(216);await snap('desk-wide');await page.keyboard.press('Home');await span(45);
 const pitch=async()=>parseInt(await page.textContent('#degrees'));
 const settled=async value=>page.waitForFunction(p=>localStorage.getItem('river-crown.table.pitch.1')===String(p),value);
 assert.equal(await pitch(),45);
 await page.click('#elevation');await settled(65);await snap('desk-high');
 await page.keyboard.press('y');await settled(80);await snap('desk-top');
 await page.mouse.move(720,445);await page.mouse.down({button:'right'});await page.mouse.move(720,775,{steps:4});await page.mouse.up({button:'right'});
 assert.equal(await pitch(),22);await settled(22);await snap('desk-low');
 await page.keyboard.press('y');await settled(45);
 for(const n of [2,3,4,1]){
   await page.keyboard.press(String(n));await wait(850);if(n!==1)await snap('desk'+n)
 }
 console.log(await page.textContent('#vrButton'));
 await page.click('#vrButton');await wait(1800);await snap('eyes');
 console.log(await page.evaluate(()=>({vr:!!device.activeSession,stereo:device.stereoEnabled,notice:document.querySelector('#reason').textContent,canvas:document.querySelector('#world').width})));
 assert(await page.evaluate(()=>!!device.activeSession));
 await page.evaluate(()=>{device.quaternion.set(-Math.sin(.26),0,0,Math.cos(.26));device.position.x+=.17});
 await wait(900);await snap('lean');
 const press=async (hand,id)=>{
   await page.evaluate(([h,id])=>device.controllers[h].updateButtonValue(id,1),[hand,id]);
   await wait(270);
   await page.evaluate(([h,id])=>device.controllers[h].updateButtonValue(id,0),[hand,id]);
   await wait(230)
 };
 const zoom=async value=>page.evaluate(v=>device.controllers.right.updateAxes('thumbstick',0,v),value);
 await page.evaluate(()=>{device.position.x-=.17;device.quaternion.set(-Math.sin(.345),0,0,Math.cos(.345))});
 await zoom(1);await span(216);await zoom(0);await snap('zoom-out');
 await zoom(-1);await span(15);await zoom(0);
 await press('left','x-button');await span(45);
 for(const value of [65,80,22,45]){
   await press('left','y-button');assert.equal(await pitch(),value);
   await settled(value);await snap('pitch-'+value)
 }
 const fine=async z=>page.evaluate(z=>{
    const c=device.controllers.right;
    c.updateButtonValue('squeeze',z?1:0);
    c.updateAxes('thumbstick',0,z)
 },z);
 await fine(-1);
 await page.waitForFunction(()=>parseInt(document.querySelector('#degrees').textContent)>=54);await fine(0);
 const custom=await pitch();
 assert(custom>45&&custom<65);await settled(custom);
 await fine(1);
 await page.waitForFunction(p=>parseInt(document.querySelector('#degrees').textContent)<p-3,custom);await fine(0);
 assert(await pitch()<custom);
 await fine(-1);await page.waitForFunction(()=>document.querySelector('#degrees').textContent==='80°');await fine(0);
 await settled(80);
 await press('left','thumbstick');
 await wait(760);await snap('next');
 assert.equal(await page.locator('[aria-pressed=true]').textContent(),'02风车农庄');
 assert.equal(await pitch(),80);
 await page.evaluate(()=>{
    device.controllers.left.updateAxes('thumbstick',.63,0);
    device.controllers.right.updateAxes('thumbstick',.6,.7);
    device.controllers.right.position.set(.24,1.37,-.22);
    device.controllers.right.quaternion.set(-Math.sin(.18),0,0,Math.cos(.18));
 });
 await wait(500);
 await page.evaluate(()=>{for(const c of Object.values(device.controllers))c.updateAxes('thumbstick',0,0)});
 await snap('aim');await press('right','trigger');await wait(500);await snap('located');await press('left','x-button');assert.equal(await pitch(),80);
 assert.equal(await page.locator('[aria-pressed=true]').textContent(),'01河谷王城');
 await press('right','b-button');
 assert(await page.evaluate(()=>!!device.activeSession));
 await page.evaluate(()=>device.controllers.right.updateButtonValue('b-button',1));await wait(1200);
 await page.evaluate(()=>device.controllers.right.updateButtonValue('b-button',0));
 await wait(900);await snap('returned');assert(!(await page.evaluate(()=>!!device.activeSession)));
 assert.equal(await page.evaluate(()=>localStorage.getItem('river-crown.town.2')),null);
 await page.click('#vrButton');await wait(1000);assert(await page.evaluate(()=>!!device.activeSession));
 assert.equal(await pitch(),80);
 await page.evaluate(()=>device.activeSession.end());await wait(500);
 await snap('exit2');await page.click('#game',{timeout:5000});
 await page.waitForSelector('#visitVR',{timeout:15000});await wait(550);
 await snap('game');await page.click('#visitVR');
 await wait(1200);assert(await page.evaluate(()=>!!device.activeSession));
 await page.evaluate(()=>device.quaternion.set(-Math.sin(.22),0,0,Math.cos(.22)));
 await wait(450);await snap('town');
 if(path.startsWith('https://')){
   assert.equal(await page.evaluate(()=>localStorage.getItem('river-crown.table.pitch.1')),'80');
   await press('left','y-button');await settled(22);await snap('town-low');
   await press('left','y-button');await settled(45)
 }
 await page.evaluate(()=>device.activeSession.end());await wait(900);await snap('town-exit');
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('river-crown.town.2')));
 assert(saved.time>0&&saved.units.length===4);
 await page.keyboard.press('v');await page.click('[data-kind=house]');await page.mouse.move(700,470);await wait(300);
 assert.match(await page.textContent('#cursorInfo'),/住宅|重叠|移开|建设|起伏/);
 await page.keyboard.press('Escape');
 await page.click('#modeLink');
 await page.waitForSelector('#armyPick',{timeout:15000});
 await page.waitForSelector('#visitVR',{timeout:15000});await page.click('#visitVR');await wait(1450);
 await page.evaluate(()=>device.quaternion.set(-Math.sin(.28),0,0,Math.cos(.28)));
 await wait(700);await snap('duel');assert(await page.evaluate(()=>!!device.activeSession));
 await page.evaluate(()=>device.activeSession.end());await wait(600);
 assert(await page.evaluate(()=>!!JSON.parse(localStorage.getItem('river-crown.duel.1')).duel));
 if(path.startsWith('https://')){
   await page.goto(new URL('/play?map=forest',path).href,{timeout:40000});
   await page.waitForSelector('#visitVR',{timeout:30000});await page.click('#visitVR');
   await span(36);await page.evaluate(()=>device.quaternion.set(-Math.sin(.345),0,0,Math.cos(.345)));
   await zoom(1);await span(216);await zoom(0);await wait(500);await snap('forest-wide');
   await press('left','x-button');await span(36);await wait(450);await snap('forest-home');
   await page.evaluate(()=>device.activeSession.end());await wait(650);
   assert(!await page.evaluate(()=>!!device.activeSession))
 }
 console.log('XR demo, zoom range, elevation presets, grip adjustment, controller actions, reentry, game save and return OK');
 assert.deepEqual(errors,[])
 }
}finally{await browser.close()}
