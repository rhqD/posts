import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'

// Derive the versioned names from the current pages. Never publish dist/*
export function publicFiles(){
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
  return new Map(Object.entries({
    [cover]:'image/jpeg',[card]:'image/jpeg',[zip]:'application/zip',
    'favicon.ico':'image/x-icon','favicon.svg':'image/svg+xml',
    'apple-touch-icon.png':'image/png','icon-192.png':'image/png','icon-512.png':'image/png',
    'site.webmanifest':'application/manifest+json',
    'mcp.html':html,'play.html':html,'quest.html':html,'index.html':html
  }))
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  console.log([...publicFiles().keys()].join('\n'))
