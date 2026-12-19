import {buildSync} from 'esbuild'
import {createRequire} from 'node:module'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const f=buildSync({stdin:{contents:"export * from './src/settlement';export * from './src/duel'",resolveDir:process.cwd()},
  platform:'node',bundle:true,format:'esm',write:false,banner:{js:"const location={search:'?map=islands',hash:'#duel'};"}}).outputFiles[0]
const {Settlement,Duel}=await import('data:text/javascript;base64,'+Buffer.from(f.contents).toString('base64'))
const s=new Settlement(),d=new Duel(s),red=d.red
s.age=red.age=s.sites[0].level=d.redHall.level=4
s.stock=[1300,2400,2200,800]
s.add('dock',-82,191,4.8,4.8,true)
s.add('house',-91,184,4,4,true)
s.add('house',-93,189,4,4,true)
for(const id of ['flame1','blast1','fleet1','ordnance1'])s.learned.add(id)
const left=[s.spawn('cannonship',-77,184),s.spawn('fireship',-70,184),s.spawn('demolition',-73,190),s.spawn('galley',-70,177)]
const right=[red.spawn('galley',-64.4,184),red.spawn('fireship',-65,190),red.spawn('transport',-63,177),red.spawn('galley',-59,182)]
for(const a of left)a.angle=Math.PI/2
for(const a of right)a.angle=-Math.PI/2
for(const a of [left[0],left[1],right[0],right[1],left[3]])a.hold=true
right[0].damage=54
left[0].command=right[0].id
left[2].command=right[1].id
left[3].command=right[2].id
s.groups[1]=[left[1].id];s.groups[2]=left.map(u=>u.id)
d.nextPlan=120
const k='river-crown.islands.duel.1',data=s.save(d.snapshot())
mkdirSync('.test',{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']})
try{
 const page=await browser.newPage({locale:'zh-CN',viewport:{width:1440,height:900}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(({k,data})=>localStorage.setItem(k,data),{k,data})
 await page.goto(new URL('../群雄之地.html?map=islands#duel',import.meta.url).href)
 await page.waitForSelector('#splash',{state:'hidden'})
 const key=k=>page.keyboard.press(k)
 await key('1');await key('1');await key('Escape')
 const snapshot=name=>page.screenshot({path:'.test/navy-'+name+'.png'})
 await page.waitForTimeout(850);await snapshot('fire')
 await page.waitForTimeout(365);await snapshot('blast')
 await page.waitForTimeout(1700);await snapshot('sink')
 await page.waitForFunction(()=>document.querySelector('#clock').textContent>='00:05')
 await page.click('#settings');await page.click('#save')
 const saved=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),k)
 console.log('survivors',saved.units.filter(u=>u.role!=='worker').map(u=>u.role),saved.duel.red.units.map(u=>u.role))
 assert(!saved.units.some(u=>u.id===left[2].id))
 assert(!saved.duel.red.units.some(u=>u.id===right[1].id))
 assert(!saved.duel.red.units.some(u=>u.id===right[0].id))
 await key('y');await page.click('[data-branch=dock]')
 await page.waitForSelector('[data-cmd=train][data-kind=cannonship]')
 await snapshot('dock')
 await page.setViewportSize({width:390,height:844})
 await page.waitForTimeout(300);await snapshot('small')
 assert.deepEqual(errors,[])
 console.log('Island skirmish: four warship classes, demo strike, fire, cannon fire and dock OK')
}finally{await browser.close()}
