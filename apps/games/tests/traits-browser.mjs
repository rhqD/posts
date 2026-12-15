import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {buildSync} from 'esbuild'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const file=buildSync({stdin:{contents:"export * from './src/settlement';export {realms} from './src/civilizations'",resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0]
const {Settlement,realms}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'))
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--no-proxy-server']})
const url=process.env.RIVER_PLAY||new URL('../群雄之地.html',import.meta.url).href
try{
 for(const id of ['gale','crag','grove','tide']){
   const s=new Settlement()
   s.pack=realms[id];s.age=3;s.stock=[1000,1000,1000,1000]
   if(id==='gale')s.add('lumber',-22,31,4.8,3.9,true)
   if(id==='crag')for(const x of [-22,-21,-20])s.spawn('guard',x,30)
   if(id==='grove')s.spawn('ranger',-22,30)
   if(id==='tide')s.add('workshop',-22,31,5.7,4.8,true)
   const p=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN'})
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message.slice(0,160)))
   p.setDefaultTimeout(15000)
   await p.addInitScript(save=>localStorage.setItem('river-crown.town.2',save),s.save())
   await p.goto(url)
   await p.waitForSelector('#splash',{state:'hidden'})
   await p.keyboard.press('Space')
   await p.waitForTimeout(450)
   if(id==='grove'||id==='crag'){
     await p.keyboard.press('g')
     if(id==='crag')await p.keyboard.press('x')
     await p.locator('#personStatus').filter({hasText:id==='crag'?/重甲军阵 · 3 人远防/:/地势.*0.45/}).waitFor()
   }else{
     await p.mouse.click(570,452)
     if(id==='gale'){
       await p.click('[data-cmd=relocate]')
       await p.mouse.move(574,621)
       await p.locator('#cursorInfo').filter({hasText:/20 木材/}).waitFor()
       await p.mouse.click(574,621)
       await p.click('#settings');await p.click('#save')
       const data=await p.evaluate(()=>JSON.parse(localStorage.getItem('river-crown.town.2')))
       assert(data.sites.some(b=>b.migrated&&b.kind==='lumber'))
       assert.equal(data.stock[1],980)
     }else{
       const card=p.locator('[data-kind=siege]')
       await card.click()
       await p.locator('[data-kind=siege][title*="30.6"]').waitFor()
       await card.click()
       await p.locator('#workStatus').filter({hasText:'2/5'}).waitFor()
     }
   }
   assert.deepEqual(errors,[])
   console.log(id,'in-game controls OK')
   await p.close()
 }
}finally{await browser.close()}
