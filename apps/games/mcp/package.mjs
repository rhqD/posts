import {build} from 'esbuild'
import {zipSync,strToU8} from 'fflate'
import {readFileSync,readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {ruleset} from '../ruleset.mjs'
import {languagePlugin,localizeJS,english} from '../locale/compiler.mjs'
import {notices as messages} from '../locale/page.mjs'
import {relayMessage} from '../locale/relay.mjs'
import {source,factions} from './engine.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const read=file=>readFileSync(root+file,'utf8')

// The public client contains the compiled rules only. Neither esbuild, the
// workspace nor a native binary is required on the user's machine.
export async function bundleClient(){
  return build({
    absWorkingDir:root,entryPoints:['mcp/launcher.mjs'],platform:'node',target:'node22',format:'esm',
    bundle:true,minify:true,write:false,metafile:true,legalComments:'inline',
    banner:{js:'import {createRequire as rcRequire} from "node:module";const require=rcRequire(import.meta.url);globalThis.__rcEnglish=process.argv.slice(2).includes("--en");'+
      'globalThis.__rcNotice=s=>('+relayMessage+')(s,'+JSON.stringify(messages)+');'},
    define:{'process.env.WS_NO_BUFFER_UTIL':'"1"','process.env.WS_NO_UTF_8_VALIDATE':'"1"'},
    plugins:[{name:'release-rules',setup(builder){
      builder.onLoad({filter:/[\\/]mcp[\\/]engine\.mjs$/},()=>({contents:'export const source='+JSON.stringify(localizeJS(source,english))+';export const factions='+JSON.stringify(factions)}))
      builder.onLoad({filter:/[\\/]ruleset\.mjs$/},()=>({contents:'export const ruleset='+JSON.stringify(ruleset)}))
    }},languagePlugin(/[\\/]mcp[\\/][^/\\]+\.mjs$/)]
  })
}

export function packageNames(metafile){
  const files=Object.values(metafile.outputs)[0].inputs
  const deps=new Set()
  for(const file of Object.keys(files)){
    const name=file.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1]
    if(name)deps.add(name)
  }
  return [...deps].sort()
}

function notices(meta){
  return packageNames(meta).map(name=>{
    const folder='node_modules/'+name+'/'
    const {version}=JSON.parse(read(folder+'package.json'))
    const license=name==='js-tiktoken'?'mcp/tiktoken.NOTICE.txt':
      folder+readdirSync(root+folder).find(file=>/^licen[cs]e$/i.test(file))
    return name+' '+version+'\n\n'+read(license).trim()
  }).join('\n\n----------------\n\n')+'\n'
}

export async function clientArchive(){
  const {outputFiles,metafile}=await bundleClient()
  const files={
    'river-crown.mjs':outputFiles[0].contents,
    'README.md':strToU8(read('mcp/INSTALL.md')),
    'river-crown/SKILL.md':strToU8(read('mcp/river-crown/SKILL.md')),
    'THIRD-PARTY-NOTICES.txt':strToU8(notices(metafile))
  }
  const bytes=zipSync(files,{level:9,mtime:new Date(2020,0,1)})
  const sha=createHash('sha256').update(bytes).digest('hex')
  return {bytes,sha,name:'river-crown-mcp.'+sha.slice(0,12)+'.zip'}
}
