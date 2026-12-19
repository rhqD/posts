import {compileFunction} from 'node:vm'
import {createRequire} from 'node:module'
import {gunzipSync} from 'node:zlib'
import {randomUUID} from 'node:crypto'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {mkdirSync,readFileSync,writeFileSync,readdirSync,renameSync,unlinkSync,statSync} from 'node:fs'
import {api,checkBytes,readManifest,runtimeFile,manifestFile,digest} from './manifest.mjs'

const origin='https://games.renhanquan.com/'
const maxIndex=32*1024
const require=createRequire(import.meta.url)
const byNewest=(a,b)=>b.serial-a.serial

export async function download(name,maxBytes,timeout){
  const res=await fetch(origin+name,{redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(timeout)})
  if(!res.ok||!res.body||Number(res.headers.get('content-length'))>maxBytes){
    await res.body?.cancel()
    throw Error('Update download unavailable')
  }
  let length=0
  const data=[]
  for await(const bytes of res.body){
    length+=bytes.length
    if(length>maxBytes)throw Error('Update too large')
    data.push(bytes)
  }
  return Buffer.concat(data,length)
}

// Only compile the exact bytes that passed the signed digest check. No
// executable file is reopened after validation, even with two local AIs.
export function instantiate(bytes,record,legacy){
  const code=gunzipSync(checkBytes(record,bytes),{maxOutputLength:32*1024*1024}).toString('utf8')
  const mod={exports:{}}
  compileFunction(code,['module','exports','require'],{filename:runtimeFile(record.sha)})(mod,mod.exports,require)
  const runtime=mod.exports.createRuntime({legacy})
  if(runtime.api!==api||runtime.version!==record.version||runtime.attached||!runtime.catalog?.length)
    throw Error('Incompatible River Crown runtime')
  return runtime
}

function cached(file,limit){
  try{
    const info=statSync(file)
    if(info.isFile()&&info.size<=limit)return readFileSync(file)
  }catch{}
}
const matches=(r,id)=>r.sha===id||r.version===id
const indexName=serial=>'index-'+serial+'.json'
export function runtimeStore({publicKey,embedded,legacy=false,fetchFile=download,
  dir=join(homedir(),'.cache','river-crown',digest(publicKey).slice(0,16))}){
  const path=name=>join(dir,name)
  const local=()=>instantiate(Buffer.from(embedded.data,'base64'),embedded,legacy)
  function names(){try{return readdirSync(dir)}catch{return []}}
  function write(name,data){
    const tmp=path('.tmp-'+randomUUID())
    try{
      mkdirSync(dir,{recursive:true,mode:0o700})
      writeFileSync(tmp,data,{flag:'wx',mode:0o600})
      renameSync(tmp,path(name))
    }catch{try{unlinkSync(tmp)}catch{}}
  }
  function history(){
    const list=[]
    for(const name of names().filter(n=>/^index-\d{1,16}\.json$/.test(n))){
      try{
        const m=readManifest(cached(path(name),maxIndex),publicKey)
        if(name===indexName(m.serial))list.push(m)
      }catch{}
    }
    return list.sort(byNewest)
  }
  let index=history()[0]
  function accept(m){
    if(!index||m.serial>index.serial)index=m
    else if(m.serial<index.serial||JSON.stringify(index)!==JSON.stringify(m))
      throw Error('Stale or conflicting update index')
  }
  async function refresh(){
    // Pick up a newer verified local index from another AI even when offline.
    const localIndex=history()[0]
    if(localIndex&&(!index||localIndex.serial>index.serial))index=localIndex
    const bytes=await fetchFile(manifestFile,maxIndex,2500)
    const existing=history()
    if(existing.length&&(!index||existing[0].serial>index.serial))index=existing[0]
    try{accept(readManifest(bytes,publicKey))}
    catch(e){throw Object.assign(e,{code:'MANIFEST_REJECTED'})}
    if(existing[0]?.serial!==index.serial)write(indexName(index.serial),bytes)
    for(const old of existing.slice(1)){
      // Only remove old, verified metadata. Other processes may be publishing
      // a newer index in this directory.
      if(old.serial<index.serial)try{unlinkSync(path(indexName(old.serial)))}catch{}
    }
  }
  function prune(active){
    // Do not evict an update another process just installed under a newer index.
    if(history()[0]?.serial>index?.serial)return
    const files=names().filter(n=>/^river-crown-runtime\.[0-9a-f]{64}\.bin$/.test(n))
    const keep=new Set([runtimeFile(active)])
    for(const r of index?.releases??[]){
      const name=runtimeFile(r.sha)
      if(keep.size<3&&files.includes(name))keep.add(name)
    }
    for(const file of files)if(!keep.has(file))try{unlinkSync(path(file))}catch{}
  }
  function choices(id){
    const known=index?.releases??[]
    return id?[...known,embedded].filter(r=>matches(r,id)):known
  }
  async function load(record,network){
    if(record.sha===embedded.sha)return local()
    const name=runtimeFile(record.sha)
    let bytes=cached(path(name),record.size)
    if(bytes&&digest(bytes)!==record.sha)bytes=undefined
    const fresh=!bytes
    if(!bytes){
      if(!network)throw Error('Not cached')
      bytes=await fetchFile(name,record.size,7500)
    }
    const next=instantiate(bytes,record,legacy)
    try{
      for(const name of ['get_room','create_room','join_room','watch_room','leave_room','list_actions','play_turn'])
        if(!next.tools[name]?.call||!next.catalog.some(t=>t.name===name))throw Error('Missing required tool')
      for(const mode of ['auto','watch']){
        const names=next.profiles?.[mode]
        if(!Array.isArray(names)||!names.includes('get_room')||!names.includes(mode==='auto'?'play_turn':'watch_room')||
          names.some(name=>!Object.hasOwn(next.tools,name)))throw Error('Invalid tool profile')
      }
      const check=await next.tools.get_room.call({})
      const list=await next.tools.list_actions.call({})
      if(check.phase!=='idle'||next.attached||!list.actions?.move)throw Error('Runtime self-test failed')
    }catch(e){next.close();throw e}
    if(fresh)write(name,bytes)
    prune(record.sha)
    return next
  }
  return {embedded,local,choices,load,refresh}
}
