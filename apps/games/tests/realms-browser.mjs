import {loadPacks} from '../packs/registry.mjs'
import {createRequire} from 'node:module'
import {once} from 'node:events'
import {mkdirSync} from 'node:fs'
import {preview} from '../preview.mjs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
mkdirSync('.test',{recursive:true})
const packs=loadPacks()
const server=preview().listen(0,'127.0.0.1')
await once(server,'listening')
const url=process.env.RIVER_TEST_HOME||'http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--no-proxy-server']})
try{
 for(const [locale,defaultId] of [['zh-CN','grove'],['en-US','tide']]){
   const pack=packs.find(p=>p.id===(process.env.RIVER_TEST_PACK||defaultId))
   const {id,unique:{id:unit}}=pack
   const p=await browser.newPage({locale,viewport:{width:390,height:844}})
   p.setDefaultTimeout(18000)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message.slice(0,135)))
   await p.goto(url)
   await p.click('main .realmButton')
   assert.equal(await p.locator('[data-realm]').count(),packs.length)
   assert.deepEqual(await p.locator('[data-realm] strong').allTextContents(),packs.map(p=>locale==='zh-CN'?p.zh.name:p.en.name))
   assert.match(await p.innerText('.realmPicker .period'),/1206/)
   assert.equal(await p.locator('.realmCards .trait').count(),packs.length)
   assert.match(await p.innerText('.realmCards'),locale==='zh-CN'?/重甲军阵.*逐水草.*居高临下.*分段营造/s:/Shield line.*Nomad camps.*High ground.*Serial production/s)
   assert(await p.locator('.realmPicker').evaluate(d=>d.scrollWidth===d.clientWidth))
   await p.setViewportSize({width:1280,height:900})
   await p.screenshot({path:'.test/civilizations-'+locale+'.png'})
   await p.click('[data-realm='+id+']');await p.click('#duel')
   await p.waitForSelector('#splash',{state:'hidden'})
   await p.keyboard.press('Space')
   await p.keyboard.press('u')
   await p.waitForSelector('[data-unit='+unit+']')
   assert((await p.innerText('[data-unit='+unit+']')).includes(pack[locale==='zh-CN'?'zh':'en'].unit))
   assert.equal(await p.locator('.unitCell').count(),34)
   for(const id of ['fireship','demolition','cannonship','ballista','siegetower','petard'])assert.equal(await p.locator('[data-unit='+id+']').count(),1)
   assert.equal(await p.locator('[data-unit=trebuchet]').count(),1)
   const zh=locale==='zh-CN'
   assert.match(await p.innerText('[data-unit=siege]'),zh?/破阵车/:/Battering ram/)
   assert.match(await p.innerText('[data-unit=breaker]'),zh?/轻型投石车/:/Field catapult/)
   await p.click('[data-unit=trebuchet]')
   await p.getByText('4–16',{exact:true}).waitFor()
   await p.getByText(zh?/展开和收起各需 11 秒/:/11 seconds to deploy or pack/).first().waitFor()
   await p.keyboard.press('Escape')
   await p.click('#settings');await p.click('#save')
   const save=await p.evaluate(()=>JSON.parse(localStorage.getItem('river-crown.duel.1')))
   assert.equal(save.civilization,id)
   assert(save.duel.red.civilization&&save.duel.red.civilization!==id)
   const other=packs.find(p=>p.id!==id).id
   await p.goto(url);await p.click('.realmButton');await p.click('[data-realm='+other+']');await p.click('#duel')
   await p.waitForSelector('#splash',{state:'hidden'})
   await p.click('#settings')
   await p.click('#prefs .realmButton')
   assert.equal(await p.locator('[data-realm='+id+']').getAttribute('aria-pressed'),'true')
   p.once('dialog',d=>d.dismiss())
   await p.click('[data-realm='+other+']')
   assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('river-crown.duel.1')).civilization),id)
   assert.deepEqual(errors,[])
   console.log(locale,id,unit,'selection, roster, opponent, save, preference change and cancellation OK')
   await p.close()
 }
}finally{await browser.close();server.close()}
