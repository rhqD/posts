import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {once} from 'node:events'
import {preview} from '../preview.mjs'
import {createGame} from '../mcp/simulation.mjs'
import {ruleset} from '../ruleset.mjs'

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const server=preview().listen(0,'127.0.0.1')
await once(server,'listening')
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--no-proxy-server']})
try{
 const state={type:'room',watching:true,watchers:1,code:'ABCD2345',map:'forest',started:true,round:2,seed:3486312,
   seats:Array.from({length:8},(_,i)=>({team:i+1,name:'P'+i,bot:i>=4,online:true,ready:true}))}
 const g=createGame(state,0),m=g.match,through=5850,at=5700
 for(let i=0;i<at*2;i++)m.tick(.05)
 assert(!m.winner)
 const parts=[]
 let proof
 await g.offerCheckpoint(m,state,ruleset,{at,round:2,upload:true},m.checksum(),msg=>{
   if(msg.type==='cpProof')proof=msg
   else parts.push(msg.data)
   return true
 })
 const cp={...proof,data:parts.join('')}
 console.log('Black Forest 8 seats 4 bots after 9:30',m.players.map(p=>p.units.length),'compressed bytes',Buffer.from(cp.data,'base64').length)
 for(const snapshot of [false,true]){
   const page=await browser.newPage({locale:'zh-CN',viewport:{width:1440,height:900}})
   const errors=[],sent=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.routeWebSocket('ws://127.0.0.1:8791/play',ws=>{
     ws.onMessage(data=>{
       const hello=JSON.parse(String(data))
       sent.push(hello.type)
       const send=msg=>ws.send(JSON.stringify(msg))
       send({type:'welcome',state,you:-1,through,...(snapshot&&!hello.beforeCP?{checkpoint:cp}:{})})
       send({type:'replay',rows:[[5800,[[0,{op:'formation',key:'column'}]]]]})
       send({type:'caught'})
       if(snapshot)send({type:'historyEnd'})
       send({...state,you:-1})
       send([through+1,[],[],[],[],[]])
     })
   })
   await page.addInitScript(()=>{
     const first=()=>{
       if(document.querySelector('#spectators')&&document.querySelector('#splash')?.hidden){
         window.firstScene=[document.querySelector('#clock').textContent,Math.round(performance.now())]
       }else requestAnimationFrame(first)
     }
     requestAnimationFrame(first)
   })
   await page.goto('http://127.0.0.1:'+server.address().port+'/play.html?map=forest#online-watch='+state.code)
   await page.waitForFunction(()=>window.firstScene,null,{timeout:60000})
   const [clock,elapsed]=await page.evaluate(()=>window.firstScene)
   console.log('First scene',clock,snapshot?'checkpoint':'full replay',elapsed,'ms')
   assert.equal(clock,'09:45')
   assert.deepEqual(sent,['watch'])
   assert.deepEqual(errors,[])
   await page.close()
 }
}finally{await browser.close();server.close()}

