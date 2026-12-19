import {buildSync} from 'esbuild'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const source=['settlement','duel','wildlife'].map(m=>'export * from "./src/'+m+'"').join(';')
const file=buildSync({stdin:{contents:source,resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0]
const {Settlement,Duel,wolf}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'))
mkdirSync('.test',{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']})
try{
 const s=new Settlement()
 const d=new Duel(s)
 const mill=s.add('mill',-26,28,4.8,4.8,true)
 const f=s.add('field',-24,34,5,4,true);f.amount=0
 s.add('field',-18.5,34,5,4,true)
 s.paths.reset(s.sites)
 d.wolves=[wolf(9000000,{x:-21,z:30})]
 const page=await browser.newPage({locale:'zh-CN',viewport:{width:1440,height:900}})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 page.setDefaultTimeout(9000)
 await page.addInitScript(data=>{if(!sessionStorage.seeded){
   localStorage.setItem('river-crown.duel.1',data);sessionStorage.seeded='yes'
 }},s.save(d.snapshot()))
 await page.goto(new URL('../群雄之地.html#duel',import.meta.url).href)
 await page.waitForSelector('#splash',{state:'hidden',timeout:20000})
 const key=k=>page.keyboard.press(k),click=sel=>page.locator(sel).first().click()
 await key('Space');await page.waitForTimeout(600)
 await page.screenshot({path:'.test/wolf-field.png'})
 await key('y');await click('[data-branch=mill]')
 const card='#orders [data-cmd=autoReseed]'
 await page.waitForSelector(card)
 assert.equal(await page.getAttribute(card,'aria-pressed'),'false')
 await click(card)
 await page.waitForSelector(card+'[aria-pressed=true]')
 await page.waitForTimeout(1600)
 await page.screenshot({path:'.test/wolf-mill.png'})
 await page.setViewportSize({width:390,height:844})
 await page.waitForTimeout(400)
 const bounds=await page.locator(card).boundingBox()
 assert(bounds&&bounds.x>=0&&bounds.x+bounds.width<=390&&bounds.y+bounds.height<=844)
 await page.screenshot({path:'.test/wolf-mobile.png'})
 await page.setViewportSize({width:1440,height:900})
 await click('#settings');await click('#save')
 const save=await page.evaluate(()=>JSON.parse(localStorage.getItem('river-crown.duel.1')))
 assert.equal(save.autoReseed,true)
 assert.equal(save.stock[1],s.stock[1])
 assert.equal(save.sites.find(b=>b.id===f.id).amount,0)
 assert.equal(save.duel.wolves.length,1)
 assert.deepEqual(errors,[])
 console.log('Mill switch on desktop and mobile, no up-front charge, saved spent plot and wolf OK',mill.kind)
}finally{await browser.close()}
