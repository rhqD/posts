import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdirSync} from 'node:fs'
import {createRequire} from 'node:module'
import {preview} from '../preview.mjs'

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const server=preview().listen(0,'127.0.0.1')
await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port
mkdirSync('.test',{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
try{
 const p=await browser.newPage({locale:'en-US',viewport:{width:1280,height:800}})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 const shot=async name=>p.screenshot({path:'.test/en-'+name+'.jpg',quality:84})
 const ready=async()=>p.waitForSelector('#splash',{state:'hidden'})
 const clean=async()=>{
   const text=await p.evaluate(()=>document.body.innerText.replaceAll('中文',''))
   assert(!/\p{Script=Han}/u.test(text),text.split("\n").filter(line=>/\p{Script=Han}/u.test(line)).join(" "))
 }
 await p.goto(base)
 await shot('desktop')
 assert.equal(await p.innerText('h1'),'River Crown')
 await p.click('#help');await clean();await p.keyboard.press('Escape')
 for(const width of [320,390]){
   await p.setViewportSize({width,height:820})
   await shot('mobile'+width)
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 }
 await p.click('.mcpLink')
 await p.waitForSelector('#profile')
 await shot('guide')
 await clean()
 await p.selectOption('#profile','--watch')
 assert.equal(await p.innerText('#codex code'),'node river-crown.mjs --toml --watch --en')
 assert.match(await p.innerText('#example'),/watch_room/)
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await p.setViewportSize({width:1280,height:800})
 await p.goto(base+'/quest.html')
 await ready();await clean();await shot('quest')
 await p.goto(base+'/play.html?map=grand#duel')
 await ready();await shot('duel');await clean()
 await p.keyboard.press('g')
 await p.keyboard.press('Control+1')
 await p.click('[data-stance=defensive]')
 await p.click('[data-shape=box]')
 assert.equal(new Set(await p.locator('[data-shape]').allTextContents()).size,6)
 for(const [width,height] of [[1280,800],[844,390],[390,844]]){
   await p.setViewportSize({width,height});await p.waitForTimeout(300)
   await shot('formations-'+width);await clean()
   assert(await p.evaluate(()=>{
     const rect=s=>document.querySelector(s).getBoundingClientRect()
     const fits=s=>rect(s).left>=0&&rect(s).right<=innerWidth+1&&rect(s).bottom<=innerHeight+1
     return fits('#orders')&&fits('#groupList')&&rect('#groupList').bottom<=rect('#orders').top
       && Array.from(document.querySelectorAll('#orders button')).every(b=>b.scrollWidth<=b.clientWidth+2)
   }),String(width))
 }
 await p.setViewportSize({width:1280,height:800})
 for(const key of ['y','u','n']){
   await p.keyboard.press(key);await p.waitForTimeout(180)
   await shot(key);await clean();await p.keyboard.press('Escape')
 }
 await p.click('#settings');await shot('prefs')
 await p.click('#save');await p.click('#settings')
 const snapshot=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('river-crown.grand.duel.1')))
 assert.equal(await p.innerText('label[for=silhouettes]'),'Show silhouettes of obscured units')
 assert(await p.isChecked('#silhouettes'))
 const before=await snapshot()
 assert(before)
 await Promise.all([p.waitForEvent('load'),p.click('#prefs .language')])
 await ready()
 assert.equal(await p.getAttribute('html','lang'),'zh-CN')
 assert.equal(new URL(p.url()).hash,'#duel')
 assert.equal(new URL(p.url()).search,'?map=grand')
 assert.equal((await snapshot()).world,before.world)
 assert.match(await p.innerText('#techLink'),/科技树/)
 await p.goto(base)
 assert.equal(await p.innerText('h1'),'群雄之地')
 await Promise.all([p.waitForEvent('load'),p.click('.language')])
 assert.equal(await p.innerText('h1'),'River Crown')
 await p.click('#onlineLink');await p.waitForSelector('#createRoom')
 await clean();await shot('online')
 assert.deepEqual(errors,[])
 console.log('English lobby, guide, Quest, online entry, duel, tech, units, maps and saved-language switch OK')
}finally{await browser.close();server.close()}
