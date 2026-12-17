// Start ten simulated minutes into a match without waiting ten wall-clock minutes.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {once} from 'node:events'
import {preview} from '../preview.mjs'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const server=preview().listen(0,'127.0.0.1')
await once(server,'listening')
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--no-proxy-server']})
try{
 const page=await browser.newPage({locale:'zh-CN',viewport:{width:1440,height:900}})
 const errors=[],sent=[]
 page.on('pageerror',e=>errors.push(e.message))
 const state={type:'room',watching:true,watchers:1,code:'ABCD2345',map:'grand',started:true,round:2,
   seed:3486312,seats:[1,2].map(team=>({team,name:'P'+team,bot:false,online:true,ready:true}))}
 let live
 await page.routeWebSocket('ws://127.0.0.1:8791/play',ws=>{
   const send=m=>ws.send(JSON.stringify(m))
   live=send
   ws.onMessage(data=>{
     const hello=JSON.parse(String(data))
     sent.push(hello.type)
     if(hello.type!=='watch')return
     send({type:'welcome',state,you:-1,through:6000})
     send({type:'replay',rows:[[2,[[0,{op:'recruit',key:'worker',target:1000000}]]]]})
     send({type:'caught'})
     send({...state,you:-1})
     send([6001,[],[],[],[],[]])
   })
 })
 await page.addInitScript(()=>{
   const first=()=>{
     if(document.querySelector('#spectators')&&document.querySelector('#splash')?.hidden){
       window.firstScene=[document.querySelector('#clock').textContent,document.querySelector('#r4').textContent]
     }else requestAnimationFrame(first)
   }
   requestAnimationFrame(first)
 })
 const start=Date.now()
 await page.goto('http://127.0.0.1:'+server.address().port+'/play.html?map=grand#online-watch='+state.code)
 await page.waitForFunction(()=>window.firstScene)
 const [clock,pop]=await page.evaluate(()=>window.firstScene)
 console.log('First visible scene',clock,pop,'after',Date.now()-start,'ms')
 assert.equal(clock,'10:00')
 assert.match(pop,/^5\s*\//)
 live([6006,[],[],[],[],[]])
 await page.waitForFunction(()=>document.querySelector('#clock').textContent==='10:01')
 assert.deepEqual(sent,['watch'])
 assert.deepEqual(errors,[])
}finally{
 await browser.close()
 server.close()
}
