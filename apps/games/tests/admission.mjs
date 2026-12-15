// End-to-end overload test on loopback. Only this child has a synthetic
// sampler. No load generator or test controls are installed on the ECS.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {createRequire} from 'node:module'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {unzipSync} from 'fflate'
import {preview} from '../preview.mjs'
import {publicFiles} from '../site-files.mjs'

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const origin='http://127.0.0.1:4173'
const web=preview().listen(4173,'127.0.0.1')
await once(web,'listening')
const server=spawn('python3',['-B','-u','-c',`
import asyncio,sys,relay
def update():
    value = sys.stdin.readline().strip()
    for _ in range(16):
        relay.PRESSURE.update(1,dict(egress=float(value=="egress"), relayCpu=float(value=="cpu")))
    print(relay.PRESSURE.mode)
async def run():
    asyncio.get_running_loop().add_reader(0, update)
    await relay.main()
asyncio.run(run())
`],{cwd:'server',env:{...process.env,ORIGIN:origin,PORT:'8791'},stdio:['pipe','pipe','inherit']})
const dir=mkdtempSync(join(tmpdir(),'river-busy-'))
const entry=join(dir,'river-crown.mjs')
let browser
const clients=[]
async function pressure(value,mode){
 server.stdin.write(value+'\n')
 const [line]=await once(server.stdout,'data')
 assert.equal(line.toString().trim(),mode)
}
async function agent(flags){
 const c=new Client({name:'busy',version:'1.0'})
 await c.connect(new StdioClientTransport({command:process.execPath,args:[entry,...flags],
   env:{RIVER_LOCAL:'1',PATH:process.env.PATH}}))
 clients.push(c)
 return (name,args={})=>c.callTool({name,arguments:args})
}
function busy(r){
 assert.equal(r.isError,true)
 const e=r.structuredContent??JSON.parse(r.content[0].text)
 assert.equal(e.code,'SERVER_BUSY')
 assert.equal(e.retryAfterSeconds,30)
 return e.message
}
try{
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Test relay unavailable')})])
 const zip=[...publicFiles().keys()].find(x=>x.endsWith('.zip'))
 writeFileSync(entry,unzipSync(readFileSync('dist/'+zip))['river-crown.mjs'])
 const host=await agent(['--auto','--structured','--en'])
 const other=await agent(['--auto'])
 const room=(await host('create_room',{bots:1})).structuredContent
 await pressure('egress','no_new_games')
 assert.match(busy(await host('start_game')),/reserved/)
 assert.equal((await host('get_room')).structuredContent.code,room.code)
 assert.match(busy(await other('create_room')),/繁忙/)
 assert.equal(JSON.parse((await other('get_room')).content[0].text).phase,'idle')
 await pressure('cpu','reconnect_only')
 assert.match(busy(await other('join_room',{invite:room.code})),/繁忙/)
 browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server']})
 for(const locale of ['zh-CN','en-US']){
   const p=await browser.newPage({locale})
   await p.goto(origin+'/play.html?map=grand#online')
   await p.click('#createRoom')
   await p.waitForFunction(()=>document.querySelector('.roomStatus').innerText.includes('30'))
   assert.match(await p.innerText('.roomStatus'),locale==='en-US'?/play solo/:/单机模式/)
   await p.click('.roomStatus a:last-child')
   await p.waitForSelector('#town')
   await p.close()
 }
 await pressure('idle','open')
 const result=await host('start_game')
 assert.equal(result.structuredContent.phase,'playing')
 await pressure('cpu','reconnect_only')
 assert.equal((await host('get_room')).structuredContent.phase,'playing')
 const status=await (await fetch('http://127.0.0.1:8791/capacity')).json()
 assert.deepEqual(status.rejected,{no_new_games:2,reconnect_only:3})
 assert.equal(status.rooms,1)
 console.log('Busy responses, retained lobby, recovery, active match and bilingual notices OK')
}finally{
 for(const c of clients)await c.close()
 await browser?.close()
 server.kill()
 web.close()
 rmSync(dir,{recursive:true,force:true})
}
