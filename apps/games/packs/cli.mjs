import {writeFileSync} from 'node:fs'
import {addPack,checkPack,loadPacks,editorSchema} from './registry.mjs'

try{
  const [action,path,...rest]=process.argv.slice(2)
  if(rest.length)throw Error('Expected one input path')
  if(action==='schema'&&!path)writeFileSync(new URL('./civilization.schema.json',import.meta.url),editorSchema())
  else if(action==='check'||action==='add'&&path){
    const packs=path?[action==='add'?addPack(path):checkPack(path)]:loadPacks()
    console.log('Verified',packs.map(p=>p.id+'@'+p.version+' / '+p.unique.id).join(', '))
  }else throw Error('Use check [file], add <file> or schema')
}catch(e){console.error(e.message);process.exitCode=1}
