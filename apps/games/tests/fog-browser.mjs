import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdirSync} from 'node:fs'
import {buildSync} from 'esbuild'
const file=buildSync({stdin:{contents:"export * from './src/settlement';export * from './src/duel'",resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0];
const {Settlement,Duel}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'))
const start=new Settlement(),d=new Duel(start)
start.spawn('siege',start.sites[0].x+6,start.sites[0].z+3)

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const mine=start.sites.find(s=>s.kind==='rock'&&s.x===-12&&s.z===4)
const scout=start.units[3],origin={x:scout.x,z:scout.z}
assert(!d.known(mine))
const visit=({x,z})=>{Object.assign(scout,{x,z});d.reveal()}
visit(mine)
mine.amount=421
visit(origin)
mine.amount=0;mine.removed=true
assert.equal(d.observed(mine).amount,421)
mkdirSync('.test',{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(save=>localStorage.setItem('river-crown.duel.1',save),start.save(d.snapshot()))
 await page.goto(new URL('../群雄之地.html#duel',import.meta.url).href)
 await page.waitForSelector('#splash',{state:'hidden'})
 await page.waitForTimeout(550)
 const toggle=page.locator('#intelToggle')
 assert.equal(await toggle.getAttribute('aria-pressed'),'true')
 await toggle.click({timeout:4000})
 assert.equal(await toggle.getAttribute('aria-pressed'),'false')
 await toggle.click({timeout:4000})
 assert.match(await page.locator('#scoreLive').textContent(),/击杀 0.*拆毁 0/)
 const mini=await page.locator('#mini').boundingBox()
 await page.mouse.click(mini.x+mini.width*(.5+(mine.x-mine.z)/220),mini.y+mini.height*(.5+(mine.x+mine.z)/220))
 await page.waitForTimeout(700)
 const cursor=page.locator('#cursorInfo')
 for(const dy of [0,15,30,-15,45,60,-30,75,-45]){
   await page.mouse.move(720,450+dy)
   await page.waitForTimeout(110)
   if(await cursor.isVisible()&&(await cursor.textContent()).includes('421')){
     await page.mouse.click(720,450+dy)
     break
   }
 }
 await page.waitForTimeout(400)
 await page.screenshot({path:'.test/last-scout.png'})
 assert.match(await page.locator('#personStatus').textContent(),/上次侦察.*421/)
 await page.keyboard.press('g')
 const option=page.locator('[data-cmd=retreat]')
 await option.click({timeout:4000})
 await page.waitForSelector('[data-cmd=retreat].chosen',{timeout:4000})
 await option.click()
 await page.waitForSelector('[data-cmd=retreat].chosen',{state:'detached',timeout:4000})
 assert.equal(await page.locator('[data-cmd=muster]').count(),0)
 await page.locator('[data-cmd=advance]').click({timeout:4000})
 await page.mouse.click(mini.x+mini.width*(.5-5/220),mini.y+mini.height*(.5+29/220))
 await page.locator('[data-cmd=advance].chosen').waitFor({state:'detached',timeout:4000})
 await page.locator('[data-cmd=stop]').click({timeout:4000})
 console.log('Army accepts one attack-move destination and stops on command.')
 assert.deepEqual(errors,[])
 console.log('Fogged stone still selectable at last known amount. Retreat toggle enabled and disabled.')
}finally{await browser.close()}
