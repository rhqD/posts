import {readManifest,manifestFile,digest,runtimeFile} from './mcp/manifest.mjs'
import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'

// Derive the versioned names from the current pages. Never publish dist/*
export function publicFiles({signed=false}={}){
  const read=file=>readFileSync(new URL('./dist/'+file,import.meta.url))
  const index=read('index.html').toString(),guide=read('mcp.html').toString()
  const cover=index.match(/valley\.[a-f0-9]{12}\.jpg/)?.[0]
  const card=index.match(/share\.[a-f0-9]{12}\.jpg/)?.[0]
  const zip=guide.match(/href="\.\/(river-crown-mcp\.[a-f0-9]{12}\.zip)"/)?.[1]
  if(!index.includes('https://games.renhanquan.com/')||!cover||!card||!zip)throw Error('Unexpected game build')
  for(const name of [cover,card,zip]){
    const sha=createHash('sha256').update(read(name)).digest('hex')
    if(name.split('.')[1]!==sha.slice(0,12)||name===zip&&!guide.includes(sha))throw Error('Invalid digest for '+name)
  }
  const html='text/html; charset=utf-8'
  const current=JSON.parse(read('mcp-current.json'))
  if(!/^[a-f0-9]{64}$/.test(current.sha)||!guide.includes(current.sha))throw Error('Wrong MCP runtime')
  const bin=runtimeFile(current.sha)
  const data=read(bin)
  if(digest(data)!==current.sha||current.size!==data.length)throw Error('Corrupt MCP runtime')
  const files=new Map(Object.entries({
    [bin]:'application/octet-stream',
    [cover]:'image/jpeg',[card]:'image/jpeg',[zip]:'application/zip',
    'favicon.ico':'image/x-icon','favicon.svg':'image/svg+xml',
    'apple-touch-icon.png':'image/png','icon-192.png':'image/png','icon-512.png':'image/png',
    'site.webmanifest':'application/manifest+json',
    'mcp.html':html,'play.html':html,'quest.html':html,'index.html':html
  }))
  // Allow unsigned previews. Never serve an old index alongside a newer build.
  if(existsSync(new URL('./dist/'+manifestFile,import.meta.url))){
    const key=readFileSync(new URL('./mcp/release-public.pub',import.meta.url))
    const latest=readManifest(read(manifestFile),key).releases[0]
    if(latest.sha===current.sha&&latest.version===current.version&&latest.size===current.size)
      files.set(manifestFile,'application/json; charset=utf-8')
  }
  if(signed&&!files.has(manifestFile))throw Error('Current build needs a signed MCP manifest. Run npm run mcp:sign.')
  return files
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  console.log([...publicFiles().keys()].join('\n'))
