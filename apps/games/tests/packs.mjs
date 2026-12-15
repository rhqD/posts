import assert from 'node:assert/strict'
import {cpSync,readFileSync,writeFileSync,mkdtempSync,mkdirSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {buildSync} from 'esbuild'
import {loadPacks,checkPack,addPack,reserved,editorSchema} from '../packs/registry.mjs'
import {ruleset} from '../ruleset.mjs'

const enabled=loadPacks()
const template='packs/examples/estuary.json'
const input=JSON.parse(readFileSync(template))
assert.deepEqual(JSON.parse(readFileSync('packs/civilization.schema.json')),JSON.parse(editorSchema()))
mkdirSync('.test',{recursive:true})
const dir=mkdtempSync(join(process.cwd(),'.test','pack-fixture-'))
const file=join(dir,'submission.json')
const json=(path,obj)=>writeFileSync(path,JSON.stringify(obj,null,2)+'\n')
const load=path=>import(pathToFileURL(join(dir,path)).href)
try{
  for(const name of ['src','server/civilizations.json','ruleset.mjs','packs','mcp','locale']){
    cpSync(name,join(dir,name),{recursive:true})
  }
  // Test a new admission even on a development checkout that already has the example.
  while(enabled.some(p=>p.id===input.id||p.unique.id===input.unique.id)){
    input.id+='x';input.unique.id+='x'
  }
  const bad=[
    p=>p.id='../invalid',p=>p.id='constructor',p=>p.schemaVersion=2,p=>p.version=0,
    p=>p.zh.name='<em>bad</em>',p=>p.author='a"b',p=>p.unique.cost[1]=-1,
    p=>p.unique.id='worker',p=>p.unique.id='house',p=>p.unique.id=enabled[0].unique.id,
    p=>p.unique.model='armored',p=>p.unique.cost.fill(0),p=>p.unique.time=0,
    p=>p.traits.extra={},p=>p.traits.relocate.kinds.push('castle'),p=>p.traits.highGround.height=.004,
    p=>p.script='extension.js',p=>p.buildings={castle:'https://example.invalid/art'},
    p=>p.discount.percent=110,p=>p.id=enabled[0].id
  ]
  for(const mutate of bad){
    const p=structuredClone(input);mutate(p);json(file,p)
    assert.throws(()=>checkPack(file,dir),undefined,String(mutate))
  }
  writeFileSync(file,' '.repeat(32769));assert.throws(()=>checkPack(file,dir),/32 KiB/)
  json(file,input)
  assert.equal(loadPacks(dir).length,enabled.length)
  const p=addPack(file,dir)
  assert.throws(()=>addPack(file,dir),/duplicate or reserved ID/)
  assert.equal(loadPacks(dir).length,enabled.length+1)
  assert.notEqual((await load('ruleset.mjs')).ruleset,ruleset)
  const entries=['civilizations','settlement','roster','ratings','duel','match']
  const code=buildSync({stdin:{contents:entries.map(k=>"export * from './src/"+k+"'").join(';'),resolveDir:dir},
    platform:'browser',bundle:true,format:'esm',write:false}).outputFiles[0].text
  const r=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
  for(const k of [...Object.keys(r.catalogue),...Object.keys(r.resources),...r.allRoles.filter(k=>!r.roles[k].civilization)])assert(reserved.has(k),k)
  const pack=r.civilization(p.id),id=p.unique.id
  assert(pack&&!pack.buildings&&!pack.unique.model)
  assert.equal(r.roles[id].title,p.zh.unit)
  assert.equal(r.roles[id].civilization,p.id)
  const s=new r.Settlement();s.pack=pack;s.age=3;s.stock=[500,500,500,500]
  assert.equal(r.available('castle',3,p.id).includes(id),true)
  assert(!r.available('castle',3,enabled[0].id).includes(id))
  const castle=s.add('castle',-24,35,7,6.6,true)
  assert(s.recruit(castle,id))
  assert.equal(r.armor(s,id,true),p.unique.armor[1])
  assert.deepEqual(s.fee(id),[30,48,30,0])
  assert.equal(s.campCost[1],25)
  assert(s.camp(s.add('lumber',-14,31,4.8,3.9,true)))
  assert(!s.camp(s.add('mill',-12,12,4.8,4.8,true)))
  const traveller=new r.Settlement()
  traveller.pack=pack
  const source=traveller.add('lumber',-22,31,4.8,3.9,true)
  traveller.paths.buildings(traveller.structures)
  traveller.stock[1]=25
  const moving=traveller.relocate(source,-22,36,0)
  assert(moving?.migrated);assert.equal(traveller.stock[1],0)
  const refunded=new r.Settlement(traveller.save())
  refunded.cancel(refunded.site(moving.id))
  assert.equal(refunded.stock[1],25)
  const hero=s.spawn(id,-28,-13),target=s.spawn('guard',-22,-13)
  assert.equal(r.downhill(s,hero,target),1)
  const save=s.save()
  assert.equal(new r.Settlement(save).site(castle.id).line[0],id)
  assert.throws(()=>new r.Settlement(JSON.stringify({...JSON.parse(save),civilization:'missing'})),/Unavailable/)
  assert.throws(()=>new r.Settlement(JSON.stringify({...JSON.parse(save),civilization:enabled[0].id})),/Unavailable/)
  const seats=[p,...enabled.slice(0,1)].map((p,i)=>({name:p.id,team:i+1,bot:false,civilization:p.id}))
  const {session}=await load('mcp/tools.mjs'),tools=session().tools
  assert(tools.set_civilization.inputSchema.safeParse({civilization:p.id}).success)
  assert.match((await tools.list_actions.call()).factions[p.id],/泽川社/)
  const {createGame}=await load('mcp/simulation.mjs')
  const g=createGame({map:'grand',seats},0),watch=createGame({map:'grand',seats},1,{watching:true})
  for(const game of [g,watch]){
    const a=game.match.players[0];a.age=3
    const b=a.add('castle',a.capital.x+12,a.capital.z,7,6.6,true)
    game.match.apply(0,{op:'recruit',target:b.id,key:id})
    assert.equal(b.queue,1)
    for(let i=0;i<600;i++)game.match.tick(.05)
    assert(a.units.some(u=>u.role===id))
  }
  assert.equal(g.match.checksum(),watch.match.checksum())
  assert(g.catalog({category:'units',ids:[id]}).items.some(t=>t.kind===id))
  const path=join(dir,'src','civilizations',p.id+'.json')
  json(path,{...p,version:p.version+1})
  assert.notEqual((await import(pathToFileURL(join(dir,'ruleset.mjs')).href+'?updated')).ruleset,(await load('ruleset.mjs')).ruleset)
  const rogue=join(dir,'src','civilizations','unlisted.json');json(rogue,p)
  assert.throws(()=>loadPacks(dir),/Unregistered/)
  console.log('Pack validation, static discovery, generic models, traits, registration, save, MCP and observer replay OK')
}finally{rmSync(dir,{recursive:true,force:true})}
