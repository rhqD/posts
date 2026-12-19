import type {Seat,Cmd} from './match'

// One completed game on this device. No room credentials, chat or player names.
export type Recording={
 version:string;map:string;seed?:number;seats:Seat[];frames:number;checksum:string
 rows:[number,[number,Cmd][]][]
}
const marker='river-crown.latest'
export function recordedMap(version:string){
 try{
   const last=JSON.parse(localStorage.getItem(marker)||'null')
   if(last?.version===version&&['grand','highland','forest','islands'].includes(last.map))return String(last.map)
 }catch{}
}
export function recording(save?:Recording){
 return new Promise<Recording|undefined>((resolve,reject)=>{
   const open=indexedDB.open('river-crown-replays',1)
   open.onupgradeneeded=()=>open.result.createObjectStore('games')
   open.onerror=()=>reject(open.error)
   open.onsuccess=()=>{
     const db=open.result
     const tx=db.transaction('games',save?'readwrite':'readonly')
     const store=tx.objectStore('games')
     const result=save?store.put(save,'latest'):store.get('latest')
     tx.oncomplete=()=>{
       db.close()
       if(save)try{localStorage.setItem(marker,JSON.stringify({version:save.version,map:save.map}))}catch{}
       resolve(save??result.result as Recording|undefined)
     }
     tx.onabort=()=>{db.close();reject(tx.error)}
   }
 })
}
