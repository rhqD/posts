import {loadPacks} from './packs/registry.mjs'
import {createHash} from 'node:crypto'
import {readdirSync,readFileSync} from 'node:fs'

// Match the version advertised by the browser, independently of the MCP host's cwd.
const src=new URL('./src/',import.meta.url)
const hash=createHash('sha256')
for(const name of readdirSync(src).filter(n=>n.endsWith('.ts')).sort()){
  hash.update(name).update(readFileSync(new URL(name,src)))
}
// Registry order determines default seats. Validate all packages before building.
const units=new URL('civilizations/',src)
for(const {id} of loadPacks()){
  const name=id+'.json'
  hash.update('civilizations/'+name).update(readFileSync(new URL(name,units)))
}
export const ruleset=hash.digest('hex').slice(0,16)
