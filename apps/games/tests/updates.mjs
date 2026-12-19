import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,sign} from 'node:crypto'
import {mkdtempSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {createServer,createConnection} from 'node:net'
import {gzipSync,gunzipSync} from 'node:zlib'
import {setTimeout as delay} from 'node:timers/promises'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {ToolListChangedNotificationSchema} from '@modelcontextprotocol/sdk/types.js'
import {bundleClient,bundleRuntime} from '../mcp/package.mjs'
import {digest,runtimeFile,manifestFile,api} from '../mcp/manifest.mjs'
import {runtimeStore,download} from '../mcp/runtime-store.mjs'
import {createPlayer,options} from '../mcp/hot.mjs'

const pair=generateKeyPairSync('ed25519')
const publicKey=pair.publicKey.export({type:'spki',format:'pem'})
const old=await bundleRuntime('aaaaaaaaaaaaaaaa')
const embedded={...old.record,data:old.data.toString('base64')}
const base=await bundleRuntime('bbbbbbbbbbbbbbbb')
function artifact(src,version=base.record.version){
  const data=gzipSync(src)
  return {data,record:{sha:digest(data),size:data.length,version}}
}
// Alter the catalog to exercise list_changed through one persistent stdio transport.
const next=artifact(gunzipSync(base.data).toString()+'\nconst original=module.exports.createRuntime;'+
  'module.exports={createRuntime(opts){const r=original(opts); r.catalog.find(t=>t.name==="get_room").description="UPDATED";return r}}')
function manifest(serial,...releases){
  const payload=Buffer.from(JSON.stringify({api,channel:'river-crown/production',serial,releases:releases.map(r=>r.record)}))
  return Buffer.from(JSON.stringify({payload:payload.toString('base64'),signature:sign(null,payload,pair.privateKey).toString('base64')}))
}
function scratch(t){
  const dir=mkdtempSync(join(tmpdir(),'rc-updates-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}

test('signed updates, corrupt CDN/cache, self-test, downgrade protection, offline pins',async t=>{
  const dir=scratch(t)
  const cdn=new Map()
  let requests=0
  const fetchFile=async file=>{
    requests++
    if(!cdn.has(file))throw Error('offline')
    return cdn.get(file)
  }
  const make=(args=[])=>{
    const p=createPlayer({store:runtimeStore({publicKey,embedded,dir,fetchFile}),...options(args)})
    t.after(()=>p.close())
    return p
  }
  assert.throws(()=>options(['--pin','../../evil']))
  const client=make()
  assert(await client.start())
  assert.equal(client.status.warning,'offline')
  const real=manifest(10,next,old)
  const bad=JSON.parse(real)
  bad.signature=Buffer.alloc(64).toString('base64')
  cdn.set(manifestFile,Buffer.from(JSON.stringify(bad)))
  await client.start()
  assert.equal(client.status.warning,'rejected')
  assert.equal(requests,2)
  assert.equal(client.status.version,old.record.version)
  cdn.set(manifestFile,real)
  const bin=runtimeFile(next.record.sha)
  cdn.set(bin,Buffer.alloc(next.data.length))
  await client.start()
  assert(!existsSync(join(dir,bin)))
  assert.equal(client.status.version,old.record.version)
  assert.equal(client.status.warning,'fallback')
  cdn.set(bin,next.data)
  await Promise.all([client.start(),make().start()])
  assert.deepEqual(readFileSync(join(dir,bin)),next.data)
  assert.equal(client.status.version,next.record.version)
  assert(!client.status.warning)
  const saved=requests
  const pinned=make(['--no-update','--pin',next.record.sha])
  assert(await pinned.start())
  assert.equal(pinned.status.version,next.record.version)
  const off=make(['--no-update'])
  assert(await off.start())
  assert.equal(off.status.version,old.record.version)
  const missing=make(['--pin','cccccccccccccccc','--no-update'])
  await assert.rejects(missing.call('create_room'),{code:'UPDATE_FAILED'})
  assert.equal(requests,saved)
  cdn.set(manifestFile,manifest(9,old))
  const stale=make()
  await stale.start()
  assert.equal(stale.status.version,next.record.version)
  assert.equal(stale.status.warning,'rejected')
  cdn.clear()
  const offline=make()
  await offline.start()
  assert.equal(offline.status.version,next.record.version)
  writeFileSync(join(dir,bin),Buffer.alloc(next.data.length))
  const corrupt=make()
  await corrupt.start()
  assert.equal(corrupt.status.version,old.record.version)
  cdn.set(manifestFile,real)
  cdn.set(bin,next.data)
  await corrupt.start()
  assert.deepEqual(readFileSync(join(dir,bin)),next.data)
  const broken=artifact('exports.createRuntime=()=>({api:1,version:"cccccccccccccccc",catalog:[{}],tools:{},close(){}})','cccccccccccccccc')
  cdn.set(manifestFile,manifest(11,broken,next,old))
  cdn.set(runtimeFile(broken.record.sha),broken.data)
  await client.start()
  assert.equal(client.status.version,next.record.version)
  assert.equal(client.status.warning,'fallback')
  assert(!existsSync(join(dir,runtimeFile(broken.record.sha))))
})

test('fixed origin, rejected redirects, hard byte limit even without Content-Length',async t=>{
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    assert.equal(url,'https://games.renhanquan.com/'+manifestFile)
    assert.equal(opts.redirect,'error')
    return new Response(Buffer.alloc(33))
  })
  await assert.rejects(download(manifestFile,32,1000),/too large/)
})

test('real launcher and relay: same process switches on join/watch, locks through reconnect and rematch, upgrades after leave',{timeout:50000},async t=>{
  const dir=scratch(t)
  const {outputFiles}=await bundleClient({runtime:old,publicKey})
  const entry=join(dir,'river-crown.mjs'),preload=join(dir,'test-network.mjs')
  writeFileSync(entry,outputFiles[0].contents)
  writeFileSync(join(dir,manifestFile),manifest(1,next,old))
  writeFileSync(join(dir,runtimeFile(next.record.sha)),next.data)
  // A test-only Node preload intercepts the real distribution's HTTPS requests.
  // No override for the CDN or signing key is shipped to users.
  writeFileSync(preload,[
    'import {readFileSync,appendFileSync} from "node:fs"',
    'globalThis.fetch=async (url,opts)=>{',
    '  const u=new URL(url)',
    '  if(u.origin!=="https://games.renhanquan.com"||opts.redirect!=="error")throw Error("bad URL")',
    '  appendFileSync("requests",process.pid+" "+u.pathname+"\\n")',
    '  return new Response(readFileSync("."+u.pathname))',
    '}'
  ].join('\n'))
  const portProbe=createServer().listen(0,'127.0.0.1')
  await once(portProbe,'listening')
  const PORT=String(portProbe.address().port)
  await new Promise(resolve=>portProbe.close(resolve))
  const relay=spawn('python3',['-B','server/relay.py'],{env:{...process.env,PORT,ORIGIN:'http://127.0.0.1:4173'},stdio:['ignore','pipe','inherit']})
  const clients=[]
  t.after(async()=>{await Promise.all(clients.map(c=>c.close()));relay.kill('SIGTERM')})
  await Promise.race([once(relay.stdout,'data'),once(relay,'exit').then(()=>{throw Error('relay startup')})])
  // Force a real TCP disconnect on the guest link without stopping the relay.
  const sockets=new Set()
  const proxy=createServer(client=>{
    const upstream=createConnection(Number(PORT),'127.0.0.1')
    sockets.add(client)
    client.on('close',()=>{upstream.destroy();sockets.delete(client)})
    upstream.on('close',()=>client.destroy())
    client.on('error',()=>client.destroy())
    upstream.on('error',()=>upstream.destroy())
    client.pipe(upstream).pipe(client)
  }).listen(0,'127.0.0.1')
  await once(proxy,'listening')
  t.after(()=>{for(const socket of sockets)socket.destroy();proxy.close()})
  async function open(...args){
    const c=new Client({name:'test-hot',version:'1'})
    clients.push(c)
    let changes=0
    c.setNotificationHandler(ToolListChangedNotificationSchema,()=>{changes++})
    const transport=new StdioClientTransport({command:process.execPath,cwd:dir,
      args:['--import',pathToFileURL(preload).href,entry,...args],
      env:{HOME:dir,PATH:process.env.PATH,RIVER_LOCAL:'1',RIVER_TEST_PORT:args.includes("--all")?String(proxy.address().port):PORT}})
    await c.connect(transport)
    const call=async(name,input={})=>{
      const r=await c.callTool({name,arguments:input})
      const value=JSON.parse(r.content[0].text)
      if(r.isError)throw Object.assign(Error(value.message),value)
      return value
    }
    return Object.assign(call,{changes:()=>changes,list:async()=>(await c.listTools()).tools,
      hits:()=>readFileSync(join(dir,'requests'),'utf8').split('\n').filter(line=>line.startsWith(transport.pid+' ')).length})
  }
  const wait=async (c,check)=>{
    for(let i=0;i<100;i++){
      const state=await c('get_room')
      if(check(state))return state
      await delay(100)
    }
    assert.fail(JSON.stringify(await c('get_room')))
  }
  const [owner,guest,viewer,pin]=await Promise.all([open('--auto','--no-update'),open('--all'),open('--watch'),open('--auto','--pin',next.record.sha)])
  const a=await owner('create_room',{name:'old'})
  assert.equal(owner.hits(),0)
  await wait(guest,s=>s.runtime.version===next.record.version)
  assert.equal((await guest.list()).find(t=>t.name==='get_room').description,'UPDATED')
  const order=(await guest.list()).find(t=>t.name==='issue_order')
  assert.equal(order.inputSchema.properties.action.enum,undefined)
  assert.equal(order.inputSchema.properties.action.type,'string')
  await assert.rejects(pin('join_room',{invite:a.invite}),{code:'RULESET_MISMATCH',requiredVersion:old.record.version})
  assert.equal((await pin('get_room')).phase,'idle')
  const before=guest.changes()
  const b=await guest('join_room',{invite:a.invite,name:'guest'})
  assert.equal(b.me,2)
  assert.equal(b.seats.length,2)
  assert(guest.changes()>before)
  assert.notEqual((await guest.list()).find(t=>t.name==='get_room').description,'UPDATED')
  const locked=await guest('get_room',{fields:['runtime']})
  assert.equal(locked.runtime.version,old.record.version)
  assert(locked.runtime.locked)
  assert.deepEqual(Object.keys(locked),['runtime'])
  const count=guest.hits()
  await guest('set_ready',{ready:true})
  await owner('start_game')
  await wait(guest,s=>s.phase==='playing')
  await viewer('watch_room',{invite:a.watchInvite})
  assert.equal((await viewer('get_room')).runtime.version,old.record.version)
  assert.equal(sockets.size,1)
  for(const socket of sockets)socket.destroy()
  const down=await wait(guest,s=>s.phase==='reconnecting')
  assert(down.runtime.locked)
  const up=await wait(guest,s=>s.phase==='playing')
  assert.equal(up.runtime.version,old.record.version)
  assert.equal(up.code,a.code)
  assert.equal(up.me,2)
  assert.equal(guest.hits(),count)
  await guest('get_tactical')
  await assert.rejects(guest('issue_order',{action:'not_an_action'}),{code:'BAD_INPUT'})
  await guest('resign',{confirm:true})
  await wait(guest,s=>s.phase==='lobby')
  assert.equal((await guest('get_room')).runtime.version,old.record.version)
  await guest('set_ready',{ready:true})
  assert.equal((await owner('start_game')).round,2)
  await wait(guest,s=>s.phase==='playing')
  assert.equal(guest.hits(),count)
  assert.equal(owner.hits(),0)
  await viewer('leave_room')
  await wait(viewer,s=>s.runtime.version===next.record.version&&!s.runtime.locked)
  assert.equal((await guest('get_room')).runtime.version,old.record.version)
  await guest('leave_room',{resign:true})
  const renewed=await guest('create_room',{name:'new'})
  assert(renewed.host)
  assert.equal((await guest('get_room')).runtime.version,next.record.version)
  assert.equal((await pin('join_room',{invite:renewed.invite})).me,2)
})
