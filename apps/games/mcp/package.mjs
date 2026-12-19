import {build} from 'esbuild'
import {zipSync,strToU8} from 'fflate'
import {readFileSync,readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'
import {digest} from './manifest.mjs'
import {ruleset} from '../ruleset.mjs'
import {languagePlugin,localizeJS,english} from '../locale/compiler.mjs'
import {notices as messages} from '../locale/page.mjs'
import {relayMessage} from '../locale/relay.mjs'
import {source,factions} from './engine.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const read=file=>readFileSync(root+file,'utf8')

// The public client contains the compiled rules only. Neither esbuild, the
// workspace nor a native binary is required on the user's machine.
export async function bundleRuntime(version=ruleset){
  const {outputFiles,metafile}=await build({
    absWorkingDir:root,entryPoints:['mcp/runtime.mjs'],platform:'node',target:'node22',format:'cjs',
    bundle:true,minify:true,write:false,metafile:true,legalComments:'inline',
    define:{'process.env.WS_NO_BUFFER_UTIL':'"1"','process.env.WS_NO_UTF_8_VALIDATE':'"1"'},
    plugins:[{name:'release-rules',setup(builder){
      builder.onLoad({filter:/[\\/]mcp[\\/]engine\.mjs$/},()=>({contents:'export const source='+JSON.stringify(localizeJS(source,english))+';export const factions='+JSON.stringify(factions)}))
      builder.onLoad({filter:/[\\/]ruleset\.mjs$/},()=>({contents:'export const ruleset='+JSON.stringify(version)}))
    }},languagePlugin(/[\\/]mcp[\\/][^/\\]+\.mjs$/)]
  })
  const data=gzipSync(outputFiles[0].contents,{level:9})
  return {record:{version,sha:digest(data),size:data.length},data,metafile}
}

export async function bundleClient({publicKey=read('mcp/release-public.pub'),runtime}={}){
  runtime??=await bundleRuntime()
  const embedded={...runtime.record,data:runtime.data.toString('base64')}
  const result=await build({
    absWorkingDir:root,entryPoints:['mcp/launcher.mjs'],platform:'node',target:'node22',format:'esm',
    bundle:true,minify:true,write:false,metafile:true,legalComments:'inline',
    banner:{js:'import {createRequire as rcRequire} from "node:module";const require=rcRequire(import.meta.url);globalThis.__rcEnglish=process.argv.slice(2).includes("--en");'+
      'globalThis.__rcNotice=s=>('+relayMessage+')(s,'+JSON.stringify(messages)+');'},
    plugins:[{name:'bootstrap',setup(builder){
      builder.onLoad({filter:/[\\/]mcp[\\/]embedded\.mjs$/},()=>({
        contents:'export const fallback=null,publicKey='+JSON.stringify(publicKey)+',embedded='+JSON.stringify(embedded)
      }))
    }},languagePlugin(/[\\/]mcp[\\/][^/\\]+\.mjs$/)]
  })
  return {...result,runtime}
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

function notices(...metas){
  return [...new Set(metas.flatMap(packageNames))].sort().map(name=>{
    const folder='node_modules/'+name+'/'
    const {version}=JSON.parse(read(folder+'package.json'))
    const license=name==='js-tiktoken'?'mcp/tiktoken.NOTICE.txt':
      folder+readdirSync(root+folder).find(file=>/^licen[cs]e$/i.test(file))
    return name+' '+version+'\n\n'+read(license).trim()
  }).join('\n\n----------------\n\n')+'\n'
}

export async function clientArchive(){
  const {outputFiles,metafile,runtime}=await bundleClient()
  const files={
    'river-crown.mjs':outputFiles[0].contents,
    'README.md':strToU8(read('mcp/INSTALL.md')),
    'river-crown/SKILL.md':strToU8(read('mcp/river-crown/SKILL.md')),
    'THIRD-PARTY-NOTICES.txt':strToU8(notices(metafile,runtime.metafile))
  }
  const bytes=zipSync(files,{level:9,mtime:new Date(2020,0,1)})
  const sha=digest(bytes)
  return {bytes,sha,runtime,name:'river-crown-mcp.'+sha.slice(0,12)+'.zip'}
}
