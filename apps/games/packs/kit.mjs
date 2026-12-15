import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {buildSync} from 'esbuild'
import {zipSync} from 'fflate'
import {editorSchema,loadPacks} from './registry.mjs'

// Only export IDs for conflict checks. The kit never redistributes approved packs.
const enabled=loadPacks().map(({id,unique})=>({id,unique:{id:unique.id}}))
const checker=buildSync({
  platform:'node',target:'node22',format:'esm',bundle:true,minify:true,write:false,legalComments:'inline',
  stdin:{resolveDir:process.cwd(),contents:`
    import {checkCandidate} from './packs/registry.mjs'
    try{
      if(process.argv.length!==3)throw Error('Usage: node check.mjs <civilization.json>')
      const p=checkCandidate(process.argv[2],${JSON.stringify(enabled)})
      console.log('Verified',p.id+'@'+p.version,'/',p.unique.id)
    }catch(e){console.error(e.message);process.exitCode=1}
  `}
}).outputFiles[0].contents
const archive=zipSync({
 'check.mjs':checker,
 'README.md':readFileSync('packs/README.md'),
 'estuary.json':readFileSync('packs/examples/estuary.json'),
 'civilization.schema.json':Buffer.from(editorSchema()),
 'ZOD-LICENSE.txt':readFileSync('node_modules/zod/LICENSE')
},{level:9,mtime:new Date(2020,0,1)})
mkdirSync('.test',{recursive:true})
writeFileSync('.test/river-crown-packs.zip',archive)
console.log('.test/river-crown-packs.zip',archive.length,'bytes')
