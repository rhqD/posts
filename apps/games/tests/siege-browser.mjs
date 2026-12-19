import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const source="export * from './src/settlement';export * from './src/duel'"
const file=buildSync({stdin:{contents:source,resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0]
const {Settlement,Duel}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'))
const s=new Settlement(),d=new Duel(s)
s.units=[];d.red.units=[]
const foot=s.spawn('guard',-21,29),cart=s.spawn('siegetower',-17,28)
foot.damage=cart.damage=1;foot.stance='passive'
const wall=d.red.add('wall',-13,28,1,3,true)
wall.damage=1;wall.rotation=1;wall.span=3
s.paths.buildings(s.structures)
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']})
try{
 const page=await browser.newPage({locale:'zh-CN',viewport:{width:1440,height:900}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(save=>localStorage.setItem('river-crown.duel.1',save),s.save(d.snapshot()))
 await page.goto(new URL('../群雄之地.html#duel',import.meta.url).href)
 await page.waitForSelector('#splash',{state:'hidden'})
 await page.keyboard.press('Space')
 await page.waitForTimeout(550)
 const marker=async(selector,i,dy)=>{
   const b=await page.locator(selector).nth(i).boundingBox()
   return [b.x+b.width/2,b.y+dy]
 }
 const troop='.healthBar:not(.hostile):not(.site)'
 const person=await marker(troop,0,35),tower=await marker(troop,1,62)
 const hover=async(p,pattern)=>{
   await page.mouse.move(...p);await page.waitForTimeout(300)
   assert.match(await page.innerText('#cursorInfo'),pattern,p.join(',')+' '+await page.innerText('#cursorInfo'))
 }
 await hover(person,/步|卫/)
 await page.mouse.click(...person)
 await hover(tower,/右击登车/)
 await page.mouse.click(...tower,{button:'right'})
 await page.keyboard.press('Space')
 await page.waitForFunction(()=>document.querySelectorAll('.healthBar:not(.hostile):not(.site)').length===1,null,{timeout:5500})
 await page.mouse.click(...tower)
 await page.waitForSelector('[data-cmd=disembark]',{timeout:2000})
 assert.match(await page.innerText('#personStatus'),/1 \/ 6/)
 const target=await marker('.healthBar.hostile.site',0,77)
 await hover(target,/右击翻墙/)
 await page.mouse.click(...target,{button:'right'})
 await page.waitForFunction(()=>document.querySelector('#personStatus').textContent.includes('架桥中'),null,{timeout:7000})
 await page.waitForTimeout(1000)
 await page.screenshot({path:'.test/siege-bridge.png'})
 await page.waitForFunction(()=>document.querySelector('#personStatus').textContent.includes('0 / 6'),null,{timeout:4000})
 await page.click('#settings');await page.click('#save')
 const save=await page.evaluate(()=>JSON.parse(localStorage.getItem('river-crown.duel.1')))
 assert(save.units.find(u=>u.id===foot.id).x>wall.x)
 assert.deepEqual(errors,[])
 console.log('Chrome right-click board, select upper tower, bridge countdown, landing and save OK')
}finally{await browser.close()}
