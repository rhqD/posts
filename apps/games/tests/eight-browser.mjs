import {preview} from '../preview.mjs'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdirSync} from 'node:fs'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const live=process.env.GAMES_LIVE==='1'
const http=live?null:preview().listen(0,'127.0.0.1')
if(http)await once(http,'listening')
const base=live?'https://games.renhanquan.com':'http://127.0.0.1:'+http.address().port
const relay=live?null:spawn('python3',['server/relay.py'],{env:{...process.env,ORIGIN:base},stdio:['ignore','pipe','inherit']})
let browser
try{
 if(relay)await Promise.race([once(relay.stdout,'data'),once(relay,'exit').then(()=>{throw Error('relay unavailable')})])
 const errors=[],checks=Array.from({length:8},()=>new Map()),pages=[]
 mkdirSync('.test',{recursive:true})
 browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']})
 const names=['苍松','铁岭','青溪','暖阳','紫云','秋枫','远海','蔷薇','访客']
 const click=(p,id)=>p.locator(id).evaluate(el=>el.click())
 let code=''
 for(let i=0;i<9;i++){
   const p=await browser.newPage({locale:'zh-CN',viewport:{width:1050,height:690}})
   pages.push(p);p.setDefaultTimeout(45000)
   p.on('pageerror',e=>{errors.push(e.message);console.log(i,e.message.slice(0,130))})
   p.on('websocket',s=>{
     s.on('framesent',({payload})=>{const m=JSON.parse(String(payload));if(m.type==='check')checks[i].set(m.at,m.hash)})
     s.on('framereceived',({payload})=>{const m=JSON.parse(String(payload));if(m.type==='error')console.log('room error',i,m.text)})
   })
   // Limit drawing work for eight independent WebGL contexts on one laptop.
   await p.addInitScript(()=>{const raf=requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>setTimeout(()=>raf(cb),90)})
   await p.goto(base+'/play.html?map=grand#online'+(code?'='+code:''))
   await p.fill('#onlineName',names[i])
   await click(p,code?'#joinRoom':'#createRoom')
   if(i===8){
     await p.waitForFunction(()=>document.body.innerText.includes('房间已满'));await p.close();pages.pop();break
   }
   await p.waitForSelector('#roomCode')
   code=new URL(p.url()).hash.split('=')[1]
 }
 const host=pages[0]
 await host.waitForSelector('#roomSeats>div:nth-child(8)')
 for(let i=2;i<8;i++)await host.locator('#roomSeats select').nth(i).selectOption(String(i%2+1))
 await pages[7].waitForFunction(()=>document.querySelectorAll('#roomSeats select')[7].value==='2')
 await Promise.all(pages.slice(1).map(p=>click(p,'#roomStart')))
 await host.waitForFunction(()=>(document.querySelector('#roomSeats').innerText.match(/已准备/g)||[]).length===7)
 await host.screenshot({path:'.test/full-room.png',fullPage:true})
 console.log('8 seats 4v4 ready, 9th refused')
 await click(host,'#roomStart')
 await Promise.all(pages.map(p=>p.waitForSelector('#splash',{state:'hidden',timeout:95000})))
 await Promise.all(pages.map(p=>p.waitForFunction(()=>document.querySelector('#clock')?.textContent!=='00:00')))
 console.log('8 worlds loaded')
 await Promise.all(pages.map(async(p,i)=>{
   await p.keyboard.press('b')
   await click(p,'[data-cmd="train"][data-kind="worker"]')
   await p.keyboard.press('v')
   await p.mouse.click(510+i*3,360,{button:'right'})
 }))
 await pages[1].waitForTimeout(6250)
 await host.context().setOffline(true)
 await host.goto('about:blank')
 const before=await pages[1].innerText('#clock')
 await pages[1].waitForTimeout(2600)
 assert.notEqual(await pages[1].innerText('#clock'),before)
 await host.context().setOffline(false)
 await host.goto(base+'/play.html?map=grand#online='+code)
 await host.waitForSelector('#splash',{state:'hidden',timeout:60000})
 await host.waitForTimeout(10500)
 console.log('checkpoints',checks.map(c=>Array.from(c)))
 const common=[...checks[0].keys()].filter(t=>checks.every(c=>c.has(t)))
 assert(common.length>=2)
 for(const t of common)assert.equal(new Set(checks.map(c=>c.get(t))).size,1)
 for(const p of pages)assert.equal((await p.innerText('#networkNotice')).includes('停止'),false)
 assert.deepEqual(errors,[])
 console.log('8 independent Chrome sessions, synchronized training, movement and host reconnect OK')
}finally{
 await browser?.close()
 relay?.kill('SIGTERM');http?.close()
}
