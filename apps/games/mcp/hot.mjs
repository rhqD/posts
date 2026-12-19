import {fallback,embedded,publicKey} from './embedded.mjs'
import {versionId,buildId} from './manifest.mjs'
import {runtimeStore} from './runtime-store.mjs'

const entering=new Set(['join_room','watch_room','create_room'])
const problem=(code,text)=>Object.assign(Error(text),{code})
const busy=()=>problem('UPDATE_BUSY','Room entry in progress. Check get_room first.')
const unavailable=()=>problem('UPDATE_FAILED','Requested runtime unavailable. Check --pin, --no-update or install the current launcher.')

export function options(args){
  const flags=[]
  let pin,disabled=false
  for(let i=0;i<args.length;i++){
    const f=args[i]
    if(f==='--no-update')disabled=true
    else if(f==='--pin'){
      const value=args[++i]
      if(pin||!(versionId.test(value)||buildId.test(value)))throw Error('Expected --pin <ruleset or runtime SHA-256>')
      pin=value
    }else flags.push(f)
  }
  return {flags,pin,disabled}
}

// One host owns one seat. The room, simulation, token and event cursors
// live together in one runtime for the entire lifetime of that seat.
export function createPlayer({legacy=false,pin,disabled=false,store}={}){
  store??=embedded?runtimeStore({publicKey,embedded,legacy}):null
  let active=store?store.local():fallback({legacy})
  let sha=store?.embedded.sha
  let loading,opening=false,closed=false,warning
  const network=store&&!disabled
  const isCurrent=id=>id===active.version||id===sha
  function commit(runtime,record){
    if(closed||active.attached){runtime.close();return false}
    const old=active
    const changed=JSON.stringify([runtime.catalog,runtime.profiles])!==JSON.stringify([old.catalog,old.profiles])
    active=runtime
    sha=record.sha
    old.close()
    if(changed)host.onChange?.()
    return true
  }
  async function choose(id){
    if(!store)return !id||isCurrent(id)
    if(disabled&&!id)return true
    // Only download the preferred release. Automatic recovery may use
    // previously verified local versions but never try a chain of downloads.
    const records=store.choices(id)
    for(const [i,record] of records.entries()){
      if(closed||active.attached)return false
      if(sha===record.sha)return true
      try{
        const runtime=await store.load(record,network&&i===0)
        return commit(runtime,record)
      }catch{warning='fallback'}
    }
    return !id||isCurrent(id)
  }
  function refresh(){
    if(closed||active.attached)return Promise.resolve(false)
    if(!loading)loading=(async()=>{
      warning=undefined
      if(network)try{await store.refresh()}catch(e){warning=e.code==='MANIFEST_REJECTED'?'rejected':'offline'}
      return choose(pin)
    })().finally(()=>{loading=undefined})
    return loading
  }
  async function enter(name,args,signal){
    if(opening)throw busy()
    opening=true
    try{
      if(!await refresh())throw unavailable()
      if(signal?.aborted||closed)throw Error('Cancelled')
      try{return await active.tools[name].call(args,signal)}
      catch(e){
        // A rejection is sent BEFORE allocating a seat. Never replay a
        // create, an ambiguous failure, or any order already in progress.
        if(e.code!=='RULESET_MISMATCH'||name==='create_room'||active.attached||
           !network||pin||!versionId.test(e.requiredVersion)||isCurrent(e.requiredVersion))throw e
        if(!await choose(e.requiredVersion))throw e
        if(signal?.aborted||closed)throw Error('Cancelled')
        return await active.tools[name].call(args,signal)
      }
    }finally{opening=false}
  }
  const host={
    enabled(mode,key){return mode==='all'||mode==='legacy'||!!active.profiles?.[mode]?.includes(key)},
    get tools(){return active.tools},
    get catalog(){return active.catalog},
    get sha256(){return sha},
    get status(){
      return {version:active.version,build:sha?.slice(0,12),locked:active.attached,
        ...(loading?{checking:true}:{}),...(pin?{pin}:{}),...(disabled?{auto:false}:{}),...(warning?{warning}:{})}
    },
    start(){return refresh()},
    async call(name,args={},signal){
      if(closed)throw Error('Closed')
      if(!Object.hasOwn(active.tools,name))throw Error('Unknown tool')
      if(entering.has(name)&&!active.attached)return enter(name,args,signal)
      if(opening&&!active.tools[name].readOnly)throw busy()
      const result=await active.tools[name].call(args,signal)
      if(name==='leave_room'&&!active.attached)void refresh()
      if(name==='get_room'&&store&&(!args.fields||args.fields.includes('runtime')))return {...result,runtime:host.status}
      return result
    },
    close(){closed=true;active.close()}
  }
  return host
}
