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
 const errors=[],checks=[[],[]]
 mkdirSync('.test',{recursive:true})
 browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']})
 const newPage=async i=>{
   const p=await browser.newPage({viewport:{width:1280,height:810}})
   p.setDefaultTimeout(22000)
   p.on('pageerror',e=>{errors.push(e.message);console.log('error',i,e.stack?.slice(0,260))})
   p.on('console',e=>{if(e.type()==='error')console.log('console',e.text().slice(0,160))})
   p.on('websocket',s=>{
    s.on('framesent',({payload})=>{const m=JSON.parse(String(payload));if(m.type==='check')checks[i].push([m.at,m.hash]);if(m.type==='cmd')console.log('command',i,m.c.op,m.c.target)})
    s.on('framereceived',({payload})=>{const m=JSON.parse(String(payload));if(m.type==='error')console.log(m.text)})
   })
   await p.goto(base+'/')
   await p.click('#onlineLink')
   await p.fill('#onlineName',i?'东岭':'西川')
   return p
 }
 const [a,b]=await Promise.all([newPage(0),newPage(1)])
 await a.screenshot({path:'.test/multiplayer.png'})
 await a.click('#createRoom')
 await a.waitForSelector('#roomCode')
 const code=new URL(a.url()).hash.split('=')[1]
 await b.fill('#inviteCode',code);await b.click('#joinRoom')
 await a.waitForSelector('#roomSeats>div:nth-child(2)')
 await b.waitForSelector('#roomStart')
 await b.click('#roomStart')
 await a.waitForFunction(()=>document.querySelector('#roomSeats').innerText.includes('已准备'))
 await a.screenshot({path:'.test/room.png'})
 await a.click('#roomStart')
 for(const p of [a,b])await p.waitForSelector('#splash',{state:'hidden'})
 await a.waitForFunction(()=>document.querySelector('#clock')?.textContent!=='00:00')
 console.log('live',live,'loaded')
 for(const p of [a,b]){
   await p.keyboard.press('b')
   await p.waitForSelector('[data-cmd="train"][data-kind="worker"]')
   await p.click('[data-cmd="train"][data-kind="worker"]')
   await p.keyboard.press('v')
   await p.mouse.click(655,480,{button:'right'})
 }
 await a.waitForTimeout(5500)
 await b.screenshot({path:'.test/room-east.png'});await a.screenshot({path:'.test/room-west.png'})
 await b.reload()
 await b.waitForSelector('#splash',{state:'hidden'})
 await b.waitForTimeout(6700)
 console.log('checks',checks)
 assert(checks[0].length&&checks[1].length)
 const common=checks[0].filter(([t])=>checks[1].some(([f])=>f===t))
 assert(common.length>=2)
 for(const [t,h] of common)assert.equal(checks[1].find(([f])=>f===t)[1],h)
 for(const p of [a,b])assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(k=>/duel|town/.test(k)).length),0)
 await b.click('#settings');b.on('dialog',d=>d.accept());await b.click('#newTown')
 await a.waitForSelector('#conclusion[open]');await b.waitForSelector('#conclusion[open]')
 assert.match(await a.innerText('#conclusion'),/我方获胜/)
 assert.match(await b.innerText('#conclusion'),/我方战败/)
 assert.deepEqual(errors,[])
 console.log('Room, train, move, reconnect, checksums and results OK')
}finally{
 await browser?.close()
 relay?.kill('SIGTERM');http?.close()
}
