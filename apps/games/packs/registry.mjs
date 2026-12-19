import {readFileSync,writeFileSync,lstatSync,readdirSync,renameSync,unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {z} from 'zod'
import {manifest,packSchema} from './schema.ts'

const root=fileURLToPath(new URL('../',import.meta.url))
const maxBytes=32*1024
// Building, resource and unit keys share UI and network lookups.
export const reserved=new Set((
 'worker merchant fishing transport trader galley fireship demolition cannonship guard warden runner bulwark elite ranger skirm marksman longwatch '+
 'scout courser knight outrider royal siege tower breaker colossus trebuchet ballista siegetower petard healer cantor artisan porter '+
 'house lumber quarry mill field barracks hall market academy palisade watch range stable smith wall gate castle '+
 'monastery workshop dock monument tree berry sheep deer gold rock fish'
).split(' '))
function read(file,schema){
  const info=lstatSync(file)
  if(!info.isFile()||info.size>maxBytes)throw Error(file+': expected a regular JSON file up to 32 KiB')
  let input
  try{input=JSON.parse(readFileSync(file,'utf8'))}catch(e){throw Error(file+': '+e.message)}
  const result=schema.safeParse(input)
  if(!result.success)throw Error(file+'\n'+z.prettifyError(result.error))
  return result.data
}
export function validatePacks(packs){
  const taken=new Set(reserved)
  for(const p of packs){
    for(const id of [p.id,p.unique.id]){
      if(taken.has(id))throw Error(p.id+': duplicate or reserved ID '+id)
      taken.add(id)
    }
  }
  manifest.parse(packs.map(p=>p.id))
}
const listFile=base=>join(base,'server','civilizations.json')
const directory=base=>join(base,'src','civilizations')
export function loadPacks(base=root){
  const ids=read(listFile(base),manifest)
  const dir=directory(base)
  const packs=ids.map(id=>{
    const file=join(dir,id+'.json'),p=read(file,packSchema)
    if(p.id!==id)throw Error(file+': expected id '+id)
    return p
  })
  // The browser bundler expands a static glob. Never ship unlisted payloads.
  const files=new Set(ids.map(id=>id+'.json'))
  for(const entry of readdirSync(dir,{withFileTypes:true})){
    if(!entry.isFile()||entry.name.endsWith('.json')&&!files.has(entry.name))
      throw Error('Unregistered pack entry: '+entry.name)
  }
  validatePacks(packs)
  return packs
}
export function checkCandidate(file,enabled){
  const p=read(file,packSchema)
  validatePacks([...enabled,p])
  return p
}
export function checkPack(file,base=root){return checkCandidate(file,loadPacks(base))}
// Adding an approved file never replaces an existing package.
export function addPack(file,base=root){
  const list=listFile(base),ids=read(list,manifest),p=checkPack(file,base)
  const target=join(directory(base),p.id+'.json'),temp=list+'.'+process.pid+'.tmp'
  writeFileSync(target,JSON.stringify(p,null,2)+'\n',{flag:'wx'})
  try{
    writeFileSync(temp,JSON.stringify([...ids,p.id],null,2)+'\n',{flag:'wx'})
    renameSync(temp,list)
  }catch(e){unlinkSync(target);throw e}
  return p
}
export const editorSchema=()=>JSON.stringify(z.toJSONSchema(packSchema),null,2)+'\n'
