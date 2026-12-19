export const limit=12*1024*1024, compressedLimit=768*1024
export function requireValid(condition:unknown):asserts condition{
 if(!condition)throw Error('Invalid checkpoint')
}
// Web Streams use the browser's native compressor. Reads are capped even if a
// peer supplies a false size. Node 22+ uses this same code in the MCP bundle.
export async function stream(input:Uint8Array<ArrayBuffer>,compress:boolean){
 const transform=compress?new CompressionStream('gzip'):new DecompressionStream('gzip')
 const reader=new Blob([input]).stream().pipeThrough(transform).getReader()
 const chunks:Uint8Array[]=[]
 let total=0
 try{
   for(;;){
     const {value,done}=await reader.read()
     if(done)break
     total+=value.length
     requireValid(total<=(compress?compressedLimit:limit))
     chunks.push(value)
   }
 }finally{await reader.cancel().catch(()=>{})}
 const out=new Uint8Array(total)
 let offset=0
 for(const b of chunks){out.set(b,offset);offset+=b.length}
 return out
}
export async function sha(input:Uint8Array<ArrayBuffer>){
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',input))
 return Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('')
}
// Restoring JSON drops undefined fields. If a later command assigns one,
// its insertion order can differ even though both worlds are identical.
// Only normalize for comparisons. Array order and the payload are untouched.
export function comparisonValue(v:unknown){
 if(typeof v==='number')return Number.isInteger(v)?v:Math.round(v*1e6)/1e6
 if(!v||typeof v!=='object'||Array.isArray(v))return v
 const result:Record<string,unknown>=Object.create(null)
 for(const key of Object.keys(v).sort())result[key]=(v as Record<string,unknown>)[key]
 return result
}
// V8 versions can disagree in the last bit of trigonometric values. Compare
// at Match.checksum precision, but preserve all original bits in the payload.
export function witness(d:unknown){
 return sha(new TextEncoder().encode(JSON.stringify(d,(_,v)=>comparisonValue(v))))
}

export async function prepare(text:string,upload:boolean){
 const raw=upload?new TextEncoder().encode(text):undefined
 requireValid(!raw||raw.length<=limit)
 const [proof,digest,bytes]=await Promise.all([
   witness(JSON.parse(text)),raw?sha(raw):undefined,raw?stream(raw,true):undefined
 ])
 return {proof,digest,bytes}
}
