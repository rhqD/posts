import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']});
mkdirSync('.test',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,450))});
 page.on('console',e=>{if(e.type()==='error'){console.error(e.text().slice(0,500));errors.push(e.text().slice(0,500))}});
 const ready=()=>page.waitForSelector('#splash',{state:'hidden'});
 const wait=n=>page.waitForTimeout(n),key=k=>page.keyboard.press(k);
 const snap=async name=>{await wait(450);await page.screenshot({path:'.test/camera-'+name+'.png'});console.log(name)};
 // Record the actual four corners drawn on the minimap, in canvas coordinates.
 await page.addInitScript(()=>{
   // Even an older profile with edge scrolling explicitly enabled must stay still.
   if(!sessionStorage.getItem('edge-fixture')){
     localStorage.setItem('river-crown.camera.1',JSON.stringify({classic:true,edge:true,speed:1}));
     sessionStorage.setItem('edge-fixture','1')
   }
   const proto=CanvasRenderingContext2D.prototype,begin=proto.beginPath,line=proto.lineTo,close=proto.closePath;
   let points=[];
   proto.beginPath=function(){if(this.canvas.id==='mini')points=[];return begin.call(this)};
   proto.lineTo=function(x,y){
     if(this.canvas.id==='mini'){
       const p=this.getTransform().transformPoint({x,y});points.push([p.x,p.y])
     }
     return line.call(this,x,y)
   };
   proto.closePath=function(){
     if(this.canvas.id==='mini'&&points.length===4)window.viewport=points;
     return close.call(this)
   }
 });
 const frame=async()=>{
   await wait(230);
   const p=await page.evaluate(()=>window.viewport);
   return {x:(p[0][0]+p[2][0])/2,y:(p[0][1]+p[2][1])/2,w:p[1][0]-p[0][0],h:p[2][1]-p[1][1],slope:p[1][1]-p[0][1]}
 };
 const held=async(k,n)=>{await page.keyboard.down(k);await wait(n);await page.keyboard.up(k)};
 const almost=(a,b,err=.05)=>assert(Math.abs(a-b)<err,JSON.stringify({a,b,err}));
 await page.goto(new URL('../群雄之地.html',import.meta.url).href);await ready();await snap('home');
 const home=await frame();almost(home.slope,0);
 await page.click('#settings');await snap('settings');
 // A camera profile saved before silhouettes existed inherits the default.
 assert(await page.isChecked('#silhouettes'));await page.uncheck('#silhouettes');
 await page.click('#continue');
 await held('e',330);
 await page.mouse.move(700,325);await page.mouse.down({button:'right'});
 await page.mouse.move(1100,565,{steps:5});await page.mouse.up({button:'right'});
 assert.deepEqual(await frame(),home);
 await page.mouse.move(462,377);await wait(260);
 assert.match(await page.textContent('#cursorInfo'),/浆果/);
 await page.mouse.wheel(0,-360);await wait(550);await page.mouse.move(463,377);await wait(230);
 assert.match(await page.textContent('#cursorInfo'),/浆果/);
 const zoomed=await frame();assert(zoomed.w<home.w*.8);
 await key('Home');await wait(450);
 await page.mouse.move(744,456);await page.mouse.wheel(0,330);await snap('zoom');
 await key('Home');await page.mouse.move(1439,420);await wait(340);await page.mouse.move(1000,200);await snap('edge');
 assert.deepEqual(await frame(),home);
 await key('Home');await wait(400);
 await page.mouse.move(1439,1);await wait(245);await page.mouse.move(900,170);
 assert.deepEqual(await frame(),home);
 await page.keyboard.down('d');await held('w',270);await page.keyboard.up('d');
 const diag=await frame();assert(diag.x>home.x&&diag.y<home.y);
 await key('Home');await wait(400);await held('ArrowDown',250);
 const south=await frame();almost(home.x,south.x);assert(south.y>home.y);
 await key('Home');await wait(500);await key('v');await key('Control+3');await held('d',370);
 const east=await frame();assert(east.x>home.x);
 await key('3');await key('3');const center=await frame();almost(center.x,home.x,12);almost(center.y,home.y,12);
 await page.click('#settings');assert.equal(await page.locator('#edgeScroll').count(),0);await page.locator('#panSpeed').fill('140');await page.click('#continue');
 await page.mouse.move(1,410);await wait(380);assert.deepEqual(await frame(),center);
 await page.reload();await ready();await page.click('#settings');assert.equal(await page.locator('#edgeScroll').count(),0);
 assert.equal(await page.inputValue('#panSpeed'),'140');
 assert(!await page.isChecked('#silhouettes'));await page.check('#silhouettes');
 await page.click('#continue');
 const r=await page.locator('#mini').boundingBox();
 await page.mouse.click(r.x+r.width*.5,r.y+r.height*.5);const middle=await frame();
 almost(middle.x,210,3);almost(middle.y,210,3);
 console.log('Stationary edges and corners, keyboard, group, zoom, classic picking and minimap OK');
 await key('Home');await wait(700);
 await page.mouse.move(534,375);await page.mouse.wheel(0,-410);await snap('close');
 await page.goto(new URL('../群雄之地·长河群山.html',import.meta.url).href);await ready();
 await key('m');await snap('grand');
 await key('m');await wait(550);await page.mouse.click(774,512);await snap('river');
 await page.setViewportSize({width:1024,height:768});await snap('laptop');
 await page.setViewportSize({width:390,height:844});await snap('phone');
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
