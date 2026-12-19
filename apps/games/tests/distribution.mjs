import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {realpathSync,mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {unzipSync} from 'fflate'
import {publicFiles} from '../site-files.mjs'
import {manifestFile,readManifest,runtimeFile,digest} from '../mcp/manifest.mjs'
import {ruleset} from '../ruleset.mjs'

const files=publicFiles()
const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url))
for(const [file,type] of files){
  if(!type.startsWith('text/html'))continue
  const html=read(file).toString()
  assert(!html.includes('data:,')&&!/<!--(CREST|ICONS|CROWN_SYMBOL|ARCHIVE|SHA|QUEST_CREST)-->/.test(html))
  for(const icon of ['favicon.ico','favicon.svg','apple-touch-icon.png','site.webmanifest'])
    assert(html.includes('href="./'+icon+'"'),file+' missing '+icon)
}
const lobby=read('index.html').toString()
const card=[...files.keys()].find(name=>name.startsWith('share.'))
assert.equal(files.get(card),'image/jpeg')
assert.equal(read(card).readUInt16BE(),0xffd8)
const image='https://games.renhanquan.com/'+card
for(const tag of ['property="og:image" content="'+image+'"','name="twitter:image" content="'+image+'"',
  'name="twitter:card" content="summary_large_image"','property="og:image:width" content="1200"',
  'property="og:image:height" content="630"'])assert(lobby.includes(tag),tag)
const ico=read('favicon.ico')
assert.equal(ico.readUInt16LE(2),1)
assert.equal(ico.readUInt16LE(4),3)
assert.deepEqual([ico[6],ico[22],ico[38]],[16,32,48])
for(const icon of [...JSON.parse(read('site.webmanifest')).icons,{src:'./apple-touch-icon.png',sizes:'180x180'}]){
  const name=icon.src.slice(2)
  assert.equal(files.get(name),'image/png')
  const data=read(name)
  assert.equal(data.readUInt32BE(16)+'x'+data.readUInt32BE(20),icon.sizes)
}
const current=JSON.parse(read('mcp-current.json'))
assert(!files.has('mcp-current.json'))
assert.equal(current.version,ruleset)
assert.equal(digest(read(runtimeFile(current.sha))),current.sha)
assert.equal(files.get(runtimeFile(current.sha)),'application/octet-stream')
if(files.has(manifestFile)){
  const pub=readFileSync(new URL('../mcp/release-public.pub',import.meta.url))
  assert.deepEqual(readManifest(read(manifestFile),pub).releases[0],current)
  assert(publicFiles({signed:true}).has(manifestFile))
}else assert.throws(()=>publicFiles({signed:true}),/signed MCP/)
const zip=[...files.keys()].find(name=>name.endsWith('.zip'))
const archive=unzipSync(read(zip))
assert.deepEqual(Object.keys(archive).sort(),['README.md','THIRD-PARTY-NOTICES.txt','river-crown.mjs','river-crown/SKILL.md'])
assert.deepEqual(Buffer.from(archive['river-crown/SKILL.md']),readFileSync(new URL('../mcp/river-crown/SKILL.md',import.meta.url)))
const script=Buffer.from(archive['river-crown.mjs'])
assert(!script.includes('BEGIN PRIVATE KEY')&&script.includes('BEGIN PUBLIC KEY'))
assert(script.includes(read(runtimeFile(current.sha)).toString('base64')))
assert(!script.includes(process.cwd())&&!script.includes('sourceMappingURL=data:'))
const dir=mkdtempSync(join(tmpdir(),'River Crown 客户端 '))
try{
  const entry=join(realpathSync(dir),'river-crown.mjs')
  writeFileSync(entry,script)
  const run=(option,input='')=>execFileSync(process.execPath,[entry,...option.split(' ')],{
    cwd:dir,encoding:'utf8',input,env:{PATH:process.env.PATH},timeout:30000,maxBuffer:1024*1024
  })
  assert.equal(run('--version').trim(),ruleset)
  assert.deepEqual(JSON.parse(run('--config --auto --no-update --pin '+ruleset)).mcpServers['river-crown'].args,
    [entry,'--auto','--no-update','--pin',ruleset])
  assert.match(run('--check'),/自检通过.*idle/)
  assert.match(run('--check --auto --en'),/Check passed.*23 tools.*idle/)
  assert.deepEqual(JSON.parse(run('--config --auto --en')).mcpServers['river-crown'].args,[entry,'--auto','--en'])
  assert.match(run('--cli --no-update --en','help\nexit\n'),/Host private/)
  assert.match(run('--check --auto'),/自检通过.*idle/)
  assert.match(run('--check --watch --structured'),/自检通过.*idle/)
  assert.deepEqual(JSON.parse(run('--config --auto')).mcpServers['river-crown'].args,[entry,'--auto'])
  const config=JSON.parse(run('--config')).mcpServers['river-crown']
  assert.deepEqual(config,{command:process.execPath,args:[entry]})
  assert(run('--toml').includes('args = '+JSON.stringify([entry])))
  assert.match(run('--cli --no-update','get_room\nexit\n'),/idle/)
}finally{rmSync(dir,{recursive:true,force:true})}
console.log('Page icons, manifest, download digest and standalone MCP / CLI OK')
