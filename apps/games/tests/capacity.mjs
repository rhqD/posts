// Local-only transport benchmark. No public endpoints, simulation or game assets.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import WebSocket from 'ws'

const batch=process.env.LEGACY!=='1'
const port=18794,origin='http://127.0.0.1:'+port
const relay=spawn('python3',['-B','server/relay.py'],{
 env:{...process.env,PORT:String(port),ORIGIN:origin},stdio:['ignore','pipe','inherit']
})
const clients=[]
const status=async()=>await (await fetch(origin+'/capacity')).json()
function send(c,request){c.ws.send(JSON.stringify(request))}
async function open(code='',watch=false,token='',after=0){
 const ws=new WebSocket('ws://127.0.0.1:'+port+'/play',{origin,perMessageDeflate:!process.env.PLAIN})
 const p={ws,t:after,gaps:[],rows:0}
 clients.push(p)
 ws.on('message',(data,binary)=>{
   assert(!binary)
   const msg=JSON.parse(data)
   if(Array.isArray(msg)){
     assert.equal(msg[0],p.t+1)
     assert.equal(msg.length,watch&&batch?6:2)
     p.t+=msg.length-1
     if(p.last)p.gaps.push(performance.now()-p.last)
     p.last=performance.now()
     for(const actions of msg.slice(1))p.rows+=actions.length
   }else if(msg.type==='welcome')Object.assign(p,msg)
   else if(msg.type==='replay')p.replay=(p.replay||0)+msg.rows.length
   else if(msg.type==='caught'){p.t=p.through;p.live=true}
   else if(msg.type==='error'){p.error=msg.text;p.failure=msg}
   else if(msg.type==='room')p.state=msg
 })
 await once(ws,'open')
 send(p,{type:watch?'watch':'join',...(watch&&batch?{batch}:{}),code,token,version:'0123456789abcdef',after,name:'Test'})
 for(let n=0;n<250&&!p.error&&!p.live;n++)await delay(5)
 assert(p.error||p.live)
 return p
}
async function exercise(rooms,group,hz){
 const peers=rooms.flatMap(r=>[...r.players,...r.watchers])
 const spectators=rooms.flatMap(r=>r.watchers)
 const count=connections=>connections.reduce((a,p)=>a+p.ws._socket.bytesRead,0)
 // Warm up the delayed stream under the same load for 3 seconds.
 const begin=performance.now()
 let before,beforeWatching,start
 for(let step=0;step<11*hz;step++){
   if(step===3*hz){
     for(const p of peers)p.gaps=[]
     start=performance.now()
     before=count(peers)
     beforeWatching=count(spectators)
   }
   for(const r of rooms)for(const p of r.players){
     const ids=Array.from({length:group},(_,j)=>(p.you+1)*1000000+1+(j+step*7)%147)
     send(p,{type:'cmd',c:{op:'orders',ids,p:{x:17.0123+step*0.45,z:-9.812+step}}})
   }
   await delay(Math.max(0,begin+(step+1)*1000/hz-performance.now()))
 }
 const seconds=(performance.now()-start)/1000
 const players=rooms.flatMap(r=>r.players)
 const gaps=players.flatMap(p=>p.gaps).sort((a,b)=>a-b)
 assert(peers.every(p=>p.t>0&&!p.error&&p.ws.readyState===1))
 assert(players.every(p=>p.gaps.length>=70))
 assert(spectators.every(p=>Math.abs(p.gaps.length-(batch?16:80))<=2))
 for(const r of rooms){
   for(const p of r.players)assert(Math.abs(p.t-r.players[0].t)<=1)
   for(const p of r.watchers){
     const lag=r.players[0].t-p.t
     assert(lag>=19&&lag<=(batch?26:22))
     assert.equal(p.watchDelayMs,2000)
     assert.equal(p.watchBatch,batch?5:1)
     assert(p.rows>0)
   }
 }
 const viewerHz=spectators.reduce((a,p)=>a+p.gaps.length,0)/spectators.length/seconds
 console.log({rooms:rooms.length,clients:peers.length,compression:peers[0].ws.extensions,batch,viewerHz:+viewerHz.toFixed(2),
   group,hz,mbps:+((count(peers)-before)*8/seconds/1e6).toFixed(3),
   viewerMbps:+((count(spectators)-beforeWatching)*8/seconds/1e6).toFixed(3),
   p95ms:Math.round(gaps[Math.floor(.95*gaps.length)]),maxms:Math.round(gaps.at(-1))})
}
try{
 await Promise.race([once(relay.stdout,'data'),once(relay,'exit').then(()=>{throw Error('local relay failed')})])
 const sizes=process.env.FULL?[8,8,8,8]:Array(16).fill(2)
 const rooms=[]
 for(const size of sizes){
   const host=await open(),players=[host],watchers=[]
   for(let i=1;i<size;i++)players.push(await open(host.state.code))
   const count=Math.floor(24/sizes.length)+Number(rooms.length<24%sizes.length)
   for(let i=0;i<count;i++)watchers.push(await open(host.state.watchCode,true))
   for(const p of players.slice(1))send(p,{type:'ready'})
   rooms.push({players,watchers})
 }
 const {slots,viewers}=await status()
 assert.deepEqual([slots,viewers],[32,24])
 const overflow=await open()
 assert.match(overflow.error,/暂满/)
 assert.equal(overflow.failure.code,'SERVER_BUSY')
 assert.equal(overflow.failure.retryAfterSeconds,30)
 const first=rooms[0].players[0]
 assert.match((await open(first.state.watchCode,true)).error,/观战人数已满/)
 for(const r of rooms)send(r.players[0],{type:'start'})
 await delay(100)
 assert.equal((await status()).games,sizes.length)
 for(const r of rooms)for(const p of r.players)send(p,{type:'loaded'})
 await delay(350)
 await exercise(rooms,10,1)
 await exercise(rooms,40,2)
 first.ws.close()
 await once(first.ws,'close')
 const rejoined=await open(first.state.code,false,first.token)
 assert(rejoined.replay>0&&rejoined.t>=first.t)
 console.log('Reconnect while full OK',await status())
}finally{
 for(const p of clients)p.ws.terminate()
 relay.kill()
}
