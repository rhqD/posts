// Run against a disposable relay, never against a public room.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createRequire} from 'node:module'
import {setTimeout as delay} from 'node:timers/promises'
import {preview} from '../preview.mjs'
const port=process.env.RIVER_TEST_PORT||'18925'
process.env.RIVER_LOCAL='1';process.env.RIVER_TEST_PORT=port
const {Room}=await import('../mcp/room.mjs')
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const origin='http://127.0.0.1:4173'
const http=preview().listen(4173,'127.0.0.1')
await once(http,'listening')
const relay=spawn('python3',['-B','server/relay.py'],{env:{...process.env,PORT:port,ORIGIN:origin},stdio:['ignore','pipe','inherit']})
const host=new Room(),watch=new Room(),errors=[]
let browser
async function until(ok,seconds=15){
 for(let i=0;i<seconds*10;i++){
   if(host.closed)throw Error(host.status().error)
   if(await ok())return
   await delay(100)
 }
 throw Error('timeout '+ok)
}
try{
 await Promise.race([once(relay.stdout,'data'),once(relay,'exit').then(()=>{throw Error('relay unavailable')})])
 await host.open('Host')
 const {code,watchCode}=host.status()
 browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']})
 async function page(locale,corrupt=0,existing){
   const context=existing??await browser.newContext({locale,viewport:{width:1180,height:780}})
   const p=await context.newPage()
   p.setDefaultTimeout(18000)
   const log={heads:[],parts:0,checks:[],proofs:[],prefix:[],tail:[]}
   p.on('pageerror',e=>errors.push(e.message))
   await p.addInitScript(({port,corrupt})=>{
     window.WebSocket=class extends WebSocket{
       constructor(url){super(url.replace(':8791/',':'+port+'/'))}
       send(data){
         const m=JSON.parse(data)
         if(window.failNextCheck&&m.type==='check'){
           window.failNextCheck=false
           m.hash=m.hash==='1'?'2':'1'
           return super.send(JSON.stringify(m))
         }
         super.send(data)
       }
       set onmessage(fn){
         super.onmessage=e=>{
           const m=JSON.parse(e.data)
           if(m.checkpoint&&corrupt-->0){
             m.checkpoint.digest='0'.repeat(64)
             return fn(new MessageEvent('message',{data:JSON.stringify(m)}))
           }
           fn(e)
         }
       }
     }
   },{port,corrupt})
   p.on('websocket',s=>{
     s.on('framesent',({payload})=>{
       const m=JSON.parse(String(payload))
       if(m.type==='check')log.checks.push(m.at)
       if(m.type==='cpPart')log.parts++
       if(m.type==='cpProof')log.proofs.push(m.at)
     })
     s.on('framereceived',({payload})=>{
       const m=JSON.parse(String(payload))
       if(m.type==='welcome')log.heads.push([m.through,m.checkpoint?.at??0])
       if(m.type==='history')log.prefix.push(...m.rows.map(r=>r[0]))
       if(m.type==='replay')log.tail.push(...m.rows.map(r=>r[0]))
       if(m.type==='error')errors.push(m.text)
     })
   })
   return {p,log}
 }
 const {p,log}=await page('en-US')
 await p.goto(origin+'/play.html?map=grand#online='+code)
 await p.fill('#onlineName','Second')
 await p.click('#joinRoom')
 await p.waitForSelector('#roomStart')
 assert(await p.locator('#roomSeats select').first().isDisabled())
 await p.locator('#roomSeats select').nth(1).selectOption('4')
 await until(()=>host.status().seats[1]?.team===4)
 await p.click('#roomStart')
 await until(()=>host.status().canStart)
 await host.start()
 await until(()=>host.status().seconds>1)
 const h=host.game.match.blue.capital
 await host.order({action:'recruit',targetId:h.id,kind:'worker'})
 const cached=async()=> (await (await fetch('http://127.0.0.1:'+port+'/capacity')).json()).checkpointBytes
 await until(()=>host.status().seconds>32.8,38)
 console.log('30s:',await cached(),log.proofs,log.parts,log.checks)
 assert((await cached())>0&&log.proofs.includes(300)&&!log.parts)
 await host.order({action:'formation',kind:'column'})
 await watch.open('Observer',watchCode,true)
 assert(watch.game.match.frame>=600)
 assert.equal(watch.game.match.blue.units.length,5)
 assert(watch.game.match.frame<=host.game.match.frame-30)
 await until(()=>watch.game.match.blue.formation==='column')
 await p.reload()
 await until(()=>log.heads.some(([,at])=>at===300)&&log.checks.includes(400))
 assert(log.prefix.some(t=>t<300))
 assert(log.tail.every(t=>t>300)&&log.tail.length)
 console.log('Rejoined from 30s, full history separate, spectator tail OK')
 await until(()=>host.status().seconds>63.2,35)
 assert(log.parts>0&&log.proofs.includes(600))
 const viewer=await page('zh-CN',1)
 await viewer.p.goto(origin+'/play.html?map=grand#online-watch='+watchCode)
 await viewer.p.waitForSelector('#spectators')
 assert.deepEqual(viewer.log.heads.map(([,at])=>at),[600,300])
 assert(viewer.log.heads.every(([n,at])=>at<=n))
 console.log('60s:',await cached(),log.parts,'chunks, damaged newest snapshot -> older snapshot',viewer.log.heads)
 const fallback=await page('zh-CN',2)
 await fallback.p.goto(origin+'/play.html?map=grand#online-watch='+watchCode)
 await fallback.p.waitForSelector('#spectators')
 assert.deepEqual(fallback.log.heads.map(([,at])=>at),[600,300,0])
 assert(fallback.log.tail.some(t=>t<300))
 await fallback.p.close()
 await until(()=>log.checks.includes(700))
 await host.resign()
 await viewer.p.waitForSelector('#conclusion[open]')
 await p.waitForSelector('#online .replayLink')
 assert.equal((await cached()),0)
 const review=await p.context().newPage()
 await review.goto(origin+'/play.html?map=grand#online-replay')
 await review.locator('#replaySpeed button').last().click()
 await review.waitForSelector('#replaySpeed[data-verified=true]',{state:'attached',timeout:23000})
 await review.close()
 await p.click('#roomStart')
 await until(()=>host.status().canStart)
 await host.start()
 await until(()=>host.status().seconds>1)
 await host.order({action:'formation',kind:'box'})
 const context=p.context()
 await p.goto('about:blank')
 await p.close()
 await until(()=>!host.status().seats[1].online)
 const back=await page('en-US',0,context)
 await back.p.goto(origin+'/play.html?map=grand#online')
 await back.p.click('#resumeRoom')
 await until(()=>host.status().seats[1].online)
 await back.p.waitForSelector('#splash',{state:'hidden'})
 assert.equal(host.status().seats[1].team,4)
 assert.equal(host.status().seats.length,2)
 const old=host.game
 await back.p.evaluate(()=>{window.failNextCheck=true})
 await until(()=>back.log.heads.length===2)
 await until(()=>host.status().phase==='playing'&&host.game!==old)
 assert.equal(host.game.match.blue.formation,'box')
 assert.equal(host.status().round,2)
 await until(()=>back.log.checks.some(n=>n>back.log.heads[1][0]))
 assert.equal(host.status().phase,'playing')
 assert.equal(host.status().code,code)
 console.log('New tab rejoined the same seat. Chrome and MCP rebuilt round 2 and resumed in sync.')
 assert.deepEqual(errors,[])
 console.log('Two writers, mixed clients, delayed frontier, room reset and full offline replay verified')
}finally{
 host.close();watch.close()
 await browser?.close();relay.kill('SIGTERM');http.close()
}

