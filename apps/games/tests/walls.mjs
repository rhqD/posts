import {strict as assert} from 'node:assert'
import {buildSync} from 'esbuild'

const bundle=buildSync({stdin:{contents:"export * from './src/settlement'; export * from './src/plots';export * from './src/wall-links';export {health,maximum} from './src/duel'",resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false})
const {Settlement,footprint,eachCell,catalogue,index,wallLinks,pillar,health,maximum}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const at=(x,z)=>({x:-23+x,z:30+z})
function empty(){
  const t=new Settlement()
  t.sites=[];t.units=t.units.slice(0,1);Object.assign(t.units[0],at(0,0))
  t.stock.fill(5000);t.age=3;t.paths.reset(t.sites)
  return t
}
function checkRoute(t,open,label){
  for(const enemy of [false,true]){
    assert.equal(!!t.paths.path({...at(0,0),enemy},at(0,10)),open,label)
  }
}
function complete(t){
  for(let i=0;i<6000&&t.sites.some(s=>s.building&&s.progress!==1);i++)t.tick(.05)
  assert(t.sites.every(s=>!s.building||s.progress===1),'crew finishes every paid section')
}
function draw(t,kind,a,b){
  const plan=t.wallPlan(kind,a,b,3),stock=t.stock.slice()
  const batch=t.buildWall(kind,a,b,0,t.units,true)
  assert(batch?.length,JSON.stringify({a,b,plan}))
  assert.deepEqual(batch.map(footprint),plan.sites.map(p=>footprint({...p,rotation:plan.rot,kind})))
  assert.deepEqual(t.stock,stock.map((v,i)=>v-plan.cost[i]))
  return batch
}
// Four real drags sharing the exact same corner coordinates. No preplaced
// posts, forced completion or hand-adjusted lengths.
for(const kind of ['palisade','wall'])for(let side=6;side<=14;side++){
  const t=empty(),w=side/2
  const corners=[at(-w,-w),at(w,-w),at(w,w),at(-w,w)]
  const lines=corners.map((a,i)=>draw(t,kind,a,corners[(i+1)%4]))
  const label=kind+' '+side
  checkRoute(t,true,label+' planning')
  complete(t)
  checkRoute(t,false,label+' closure')
  const loaded=new Settlement(t.save())
  checkRoute(loaded,false,label+' reload')
  for(let i=0;i<4;i++)assert.equal(loaded.wallPlan(kind,corners[(i+1)%4],corners[i],0).sites.length,0,label+' retrace')
  const south=lines[2]
  loaded.site(south[Math.floor(south.length/2)].id).removed=true
  loaded.paths.buildings(loaded.sites)
  checkRoute(loaded,true,label+' breach')
  assert.equal(draw(loaded,kind,corners[3],corners[2]).length,1)
  complete(loaded);checkRoute(loaded,false,label+' repair')
}
console.log('18 wood and stone enclosures, reload, breaches and repair OK')

for(const offsets of [[[0,-7],[7,0],[0,7],[-7,0]],[[-4,-7],[7,-4],[4,7],[-7,4]],[[-6,-4],[6,-5],[7,5],[-5,6]]]){
  for(const direction of [1,-1]){
    const t=empty(),corners=offsets.map(([x,z])=>at(x*direction,z))
    for(let i=0;i<4;i++)draw(t,'palisade',corners[i],corners[(i+1)%4])
    complete(t);checkRoute(t,false,'oblique corner')
    for(let i=0;i<4;i++)assert.equal(t.wallPlan('wall',corners[(i+1)%4],corners[i],0).sites.length,0,'diagonal retrace')
  }
}
{
  const t=empty()
  const a=at(-6,3),b=at(6,3)
  for(const p of [a,b])t.add('house',p.x,p.z,catalogue.house.w,catalogue.house.d,true)
  t.paths.reset(t.sites)
  const line=draw(t,'wall',a,b)
  complete(t)
  for(let x=-6;x<=6;x+=.5)assert(t.paths.blocked[index(-23+x,33)],'continuous house seam')
  assert.equal(t.wallPlan('wall',b,a,0).sites.length,0)
  for(const s of line)eachCell(footprint(s),(i,j)=>assert(Math.abs(i*.5+23)<4))
}
{
  const t=empty(),a=at(-8,4),b=at(.5,4),c=at(8,4)
  draw(t,'palisade',a,b);draw(t,'palisade',b,c)
  const cross=draw(t,'wall',at(0,-4),at(0,8))
  assert(cross.some(v=>v.z<34)&&cross.some(v=>v.z>34))
  complete(t)
  for(let x=-8;x<=8;x+=.5)assert(t.paths.blocked[index(-23+x,34)],'straight extension')
  for(let z=-4;z<=8;z+=.5)assert(t.paths.blocked[index(-23,30+z)],'crossing')
}
console.log('Diagonal, house, extension and cross junctions OK')

// A click and either drag direction must identify the same logical cell.
// The gate inherits the square and faces the line without rotating walls.
for(const kind of ['palisade','wall'])for(const vertical of [false,true]){
  const t=empty(),point=i=>vertical?{x:-18,z:30+i}:{x:-22.5+i,z:34.5}
  const a=point(-6),b=point(6),p=point(0)
  const single=t.placement(kind,p.x,p.z,3)
  assert.deepEqual(single,t.placement(kind,p.x,p.z,0))
  assert.equal(single.rotation,0);assert.equal(single.w,single.d)
  assert.deepEqual(t.wallPlan(kind,a,b,1).points,t.wallPlan(kind,b,a,2).points.reverse())
  const post=t.build(kind,p.x,p.z,1,t.units)
  assert.deepEqual(footprint(post),single.plot)
  const rest=draw(t,kind,a,b)
  assert.equal(rest.length,8)
  assert(rest.every(s=>s.w===1.5&&s.d===1.5&&s.wallMask===511&&!s.rotation))
  complete(t)
  const gate=t.build('gate',p.x,p.z,3,t.units)
  assert.equal(gate.rotation,vertical?1:0)
  assert.deepEqual(footprint(gate),footprint(post))
  complete(t)
  const k=index(p.x,p.z)
  assert(!t.paths.blocked[k]&&t.paths.redGrid[k])
  assert(t.toggleGate(gate));assert(t.paths.blocked[k]&&t.paths.redGrid[k])
}
{
  const t=empty(),a=at(-7,3),b=at(7,3)
  const visible=p=>p.x<-25||p.x>-21
  const preview=()=>t.wallPlan('palisade',a,b,0,visible)
  const before=preview()
  assert(before.valid.includes(false)&&before.valid[0]&&before.valid.at(-1))
  t.add('tree',-23,33,.7,.7)
  assert.deepEqual(preview(),before,'hidden trees cannot alter the preview')
  const line=t.buildWall('palisade',a,b,0,t.units,false,visible)
  assert.equal(line.length,before.sites.length)
  assert.equal(t.stock[1],5000-4*line.length)
  assert(line.every(p=>p.x<-25||p.x>-21))
}
{
  const t=empty(),old=t.add('palisade',-21,34,3,1,true)
  old.progress=0
  const loaded=new Settlement(t.save()),wood=loaded.stock[1]
  loaded.cancel(loaded.site(old.id))
  assert.equal(loaded.stock[1],wood+8,'pre-tile save keeps original price')
}
console.log('Square taps, automatic gate faces, hidden terrain, partial billing and legacy refunds OK')

function posts(t){
  const sites=t.sites.filter(s=>!s.removed&&s.wallMask&&s.progress===1)
  const links=wallLinks(sites)
  return sites.filter(s=>s.kind!=='gate'&&pillar(links(s))).map(s=>s.id).sort((a,b)=>a-b)
}
for(const kind of ['palisade','wall']){
  const t=empty(),pt=(x,z=0)=>({x:-22.5+x*1.5,z:34.5+z*1.5})
  const [a,b,c]=draw(t,kind,pt(-2),pt(0))
  complete(t)
  assert.deepEqual(posts(t),[a.id,c.id])
  assert.equal(health(b),catalogue[kind].hp)
  assert.equal(health(c),health(b))
  c.damage=37
  const [d,e]=draw(t,kind,pt(0),pt(2))
  assert.deepEqual(posts(t),[a.id,c.id],'a plan cannot remove a finished post')
  complete(t)
  assert.deepEqual(posts(t),[a.id,e.id],'straight extension moves the post')
  assert.equal(health(c),maximum(b)-37)
  const breached=new Settlement(t.save())
  breached.site(c.id).removed=true
  breached.paths.buildings(breached.sites)
  assert.deepEqual(posts(breached),[a.id,b.id,d.id,e.id],'both sides of a breach are capped')
  assert.equal(draw(breached,kind,pt(-1),pt(1)).length,1)
  complete(breached)
  assert.deepEqual(posts(breached),[a.id,e.id],'filling a breach removes both inner posts')
  const [,f]=draw(t,kind,pt(0),pt(0,2))
  complete(t)
  assert.deepEqual(posts(t),[a.id,c.id,e.id,f.id],'T junction')
  const [,g]=draw(t,kind,pt(0),pt(0,-2))
  complete(t)
  assert.deepEqual(posts(t),[a.id,c.id,e.id,f.id,g.id],'crossing')
  assert.equal(health(c),health(b)-37)
  assert.deepEqual(posts(new Settlement(t.save())),posts(t))
  d.removed=true
  assert.deepEqual(posts(t),[a.id,c.id,e.id,f.id,g.id],'a single isolated tile is a post')
}
{
  const t=empty(),a={x:-27,z:33},b={x:-19.5,z:33}
  const run=draw(t,'wall',a,b),last=run.at(-1)
  const branch=draw(t,'wall',b,{x:b.x,z:39})
  complete(t)
  assert.deepEqual(posts(t),[run[0].id,last.id,branch.at(-1).id],'one post per L bend')
  const gate=t.build('gate',run[2].x,run[2].z,0,t.units)
  complete(t)
  assert(gate&&gate.progress===1)
  assert.deepEqual(posts(t),[run[0].id,last.id,branch.at(-1).id],'a gate maintains continuity')
  const end=run[0],outside={...end,x:end.x-1.5}
  for(const extension of [{...outside,enemy:true},{...outside,owner:47},{...outside,progress:.8},
    {...outside,wallMask:0x49},{...outside,removed:true}]){
    assert(pillar(wallLinks([end,run[1],extension])(end)))
  }
  assert(!pillar(wallLinks([end,run[1],outside])(end)))
}
for(const dz of [-6,-3,3,6]){
  const t=empty(),run=draw(t,'palisade',{x:-27,z:33},{x:-21,z:33+dz})
  complete(t)
  assert.deepEqual(posts(t),[run[0].id,run.at(-1).id],'diagonal or shallow stroke')
}
console.log('Post transitions, corners, junctions, health, gates, owner and partial tiles OK')
