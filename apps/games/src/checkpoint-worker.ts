import {prepare} from './checkpoint-codec'

// One job per worker. The snapshot string is immutable while the match continues.
self.onmessage=async({data})=>{
 try{
   const result=await prepare(data.text,data.upload)
   self.postMessage(result,{transfer:result.bytes?[result.bytes.buffer]:[]})
 }catch{self.postMessage(null)}
}
