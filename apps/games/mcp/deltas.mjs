import {isDeepStrictEqual} from 'node:util'

// Optional snapshot diffs. Only cache the already projected public JSON, never a
// reference into a live match. A dropped row left this page, not necessarily the map.
export function snapshots(){
  let serial=0
  const cache=new Map()
  function read(name,params,value){
    const {cursor,...args}=params
    if(cursor===undefined)return value
    const data=JSON.parse(JSON.stringify(value))
    const last=cache.get(cursor)
    const nextCursor=++serial
    const baseline={...data,nextCursor,...(cursor&&(!last||last.name!==name||!isDeepStrictEqual(args,last.args))?{reset:true}:{})}
    if(Buffer.byteLength(JSON.stringify(data))>65536)throw Error('分页或精简后再使用快照游标')
    if(cache.size>=16)cache.delete(cache.keys().next().value)
    cache.set(nextCursor,{name,args,data})
    if(!last||baseline.reset)return baseline

    const changed={},removed=Object.keys(last.data).filter(key=>!Object.hasOwn(data,key))
    for(const [key,v] of Object.entries(data)){
      if(!isDeepStrictEqual(v,last.data[key]))changed[key]=v
    }
    return {nextCursor,changed,...(removed.length&&{removed})}
  }
  return {read,clear:()=>cache.clear()}
}
