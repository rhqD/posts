import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

export async function installViewer(page,runtime){
  await page.addInitScript({content:readFileSync(runtime,'utf8')+
    '\n;window.device=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true});window.device.installRuntime({forceInstall:true});'})
  await page.addInitScript(()=>{
    window.panel=[]
    const proto=CanvasRenderingContext2D.prototype,draw=proto.fillText
    proto.fillText=function(text,x,y,...args){
      if(this.canvas.width===1340&&this.canvas.height===392){
        if(y===49)window.panel=[]
        window.panel.push(text)
      }
      return draw.call(this,text,x,y,...args)
    }
  })
}

export async function checkViewer(page){
  await page.click('#visitVR')
  await page.waitForFunction(()=>window.device.activeSession&&window.panel[0]?.includes('延迟约 2.5 秒'))
  const panel=await page.evaluate(()=>window.panel.join(' '))
  assert.match(panel,/西川.*东岭/)
  assert(!/下令|训练|建造/.test(panel))
  const {press,choose}=controller(page)
  await choose(1)
  await page.waitForFunction(()=>window.panel[0]?.includes('领主 2'))
  await press('a-button',250)
  await press('b-button',1400)
  await page.waitForFunction(()=>!window.device.activeSession)
  console.log('WebXR spectator panel, Touch seat selection and exit OK')
}

function controller(page){
  const press=async(id,n)=>{
    await page.evaluate(key=>device.controllers.right.updateButtonValue(key,1),id)
    await page.waitForTimeout(n)
    await page.evaluate(key=>device.controllers.right.updateButtonValue(key,0),id)
  }
  // Aim the emulated right Touch ray at one of eight hinged-panel cells.
  const choose=async index=>{
    await page.evaluate(i=>{
      const phi=Math.PI/4,tilt=phi-Math.atan2(.58,1.47),d=Math.hypot(.58,1.47)
      const y=d*Math.sin(phi)+.018,z=d*Math.cos(phi)-.703
      const angle=-Math.atan2(y,z),scale=.9*Math.hypot(y,z)
      const x=(.205+(.1825+.325*(i%4)-.67)*1.15/1.34)*scale,v=-(.159+.108*Math.floor(i/4))*scale
      const h=-.018+Math.cos(angle)*v-Math.sin(angle)*.55,b=.703+Math.sin(angle)*v+Math.cos(angle)*.55
      const p=device.position,c=device.controllers.right
      c.position.set(p.x+x,p.y-.58+h*Math.cos(tilt)-b*Math.sin(tilt),p.z-1.47+h*Math.sin(tilt)+b*Math.cos(tilt))
      c.quaternion.set(Math.sin((tilt+angle)/2),0,0,Math.cos((tilt+angle)/2))
    },index)
    await page.waitForTimeout(300)
    await press('trigger',300)
    await page.waitForTimeout(350)
  }
  return {choose,press}
}

export async function checkDiplomacy(page){
  const {press,choose}=controller(page)
  await page.click('#visitVR')
  await page.waitForFunction(()=>window.device.activeSession&&window.panel.length>4)
  await press('b-button',240)
  await page.waitForFunction(()=>window.panel.includes('快捷聊天')&&window.panel.includes('盟友'))
  await choose(1)
  await page.waitForFunction(()=>window.panel.includes('接受')&&window.panel.includes('拒绝'))
  await choose(1)
  await page.waitForFunction(()=>window.panel.includes('解除盟约'))
  await choose(0)
  await choose(0)
  await page.waitForFunction(()=>window.panel.includes('收到'))
  await choose(2)
  await page.waitForFunction(()=>document.querySelector('.roomLog').textContent.includes('收到'))
  await page.evaluate(()=>window.device.activeSession.end())
  await page.waitForFunction(()=>!window.device.activeSession)
  console.log('WebXR player accepted pact and sent quick chat with the Touch controller')
}
