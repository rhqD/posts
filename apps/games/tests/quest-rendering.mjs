import {buildSync} from 'esbuild'

// Run with real Three.js and Canvas textures, without modifying the game page.
export async function checkRendering(browser){
 const page=await browser.newPage()
 try{
   const code=buildSync({
     stdin:{contents:`
       export {Scene,Matrix4} from 'three'
       export {cell,span} from './src/duel'
       export {forest} from './src/forest'
       export {Valley} from './src/valley'
       export {Crowd} from './src/crowd'`,resolveDir:process.cwd()},
     define:{GRAND_MAP:'true'},bundle:true,format:'iife',globalName:'renderTest',write:false
   }).outputFiles[0].text
   await page.addScriptTag({content:code})
   await page.evaluate(()=>{
     const {Scene,Matrix4,cell,span,forest,Valley,Crowd}=renderTest
     const check=(ok,msg)=>{if(!ok)throw Error(msg)}
     const trees=[[2.1,3.1,1,0,0],[6,7,1,0,0],[-51,-66,1,0,0]]
     const stems=new Map(),cleared=new Set()
     const update=forest(new Scene(),trees,(idx,m,trunk,i)=>stems.set(idx,{m,trunk,i}))
     const fog={sight:new Uint8Array(span*span),revision:0}
     const draw=(far=false)=>update(0,far,false,cleared,far,fog)
     const {m,trunk}=stems.get(0)
     draw()
     check(!m.visible&&!trunk.visible,'unexplored trees')
     fog.sight[cell(1,2)]=1;fog.revision++;draw()
     check(m.visible&&trunk.visible,'linear filter at fog edge')
     fog.sight.fill(0);fog.sight[cell(6,7)]=2;fog.revision++;draw()
     check(m.visible&&!stems.get(2).trunk.visible,'one visible root keeps its batch')
     fog.sight[cell(6,7)]=1;fog.revision++;draw(true)
     check(!m.visible&&trunk.visible&&trunk.geometry===m.userData.compact,'remembered compact trees')
     const world={stems,sim:{treeLayout:trees,time:.5},tempM:new Matrix4(),cleared}
     const fall=()=>Valley.prototype.fall.call(world,{treeIndex:1,fallen:0})
     fall()
     check(!cleared.size&&Math.abs(world.tempM.elements[1])>.1,'falling tree')
     world.sim.time=2;fall();draw()
     check(cleared.has(1)&&m.visible&&trunk.visible&&trunk.geometry===m.userData.trunkGeo,'harvest and zoom in')
     for(const mesh of [m,trunk]){
       const out=new Matrix4()
       mesh.getMatrixAt(stems.get(1).i,out)
       check(out.getMaxScaleOnAxis()<.0001,'fallen tree stays cleared')
     }
     fog.sight=new Uint8Array(span*span);draw()
     check(!m.visible&&!trunk.visible,'new perspective at same revision')
     update(0,false,false,cleared)
     check(m.visible&&trunk.visible,'leave XR or disable fog')

     for(const role of ['worker','guard','knight','siege']){
       const scene=new Scene(),crowd=new Crowd(scene)
       const frame=(show,distance=5)=>{
         crowd.begin(2,undefined,2,distance,show)
         for(const id of [1,4])crowd.draw({role,id},1,0,0,0,0,.2,1)
         crowd.end()
         return scene.children.find(m=>m.visible)
       }
       const body=frame(false),overlay=body.children[0],original=body.geometry
       check(!overlay.visible&&overlay.geometry===original,'disabled tint')
       frame(true)
       const proxy=overlay.geometry
       check(overlay.visible&&body.geometry===original&&overlay.count===2,'unchanged primary mesh')
       check(role==='siege'?proxy===original:proxy.index.count<original.index.count,'silhouette budget')
       check(overlay.instanceMatrix===body.instanceMatrix&&proxy.attributes.actor===original.attributes.actor,'shared pose')
       frame(false);frame(true)
       check(overlay.geometry===proxy,'reuse tint after toggle')
       const far=frame(true,60)
       check(far.geometry===far.children[0].geometry,'reuse distant mesh')
       let disposed=0
       proxy.addEventListener('dispose',()=>disposed++)
       for(let i=0;i<602;i++){crowd.begin(0);crowd.end()}
       check(disposed===1&&!scene.children.length,'retire unused meshes exactly once')
       const next=frame(true)
       next.children[0].geometry.addEventListener('dispose',()=>disposed++)
       crowd.dispose()
       check(disposed===2&&!scene.children.length,'dispose active meshes exactly once')
     }
   })
   console.log('Tree fog, harvesting, zoom, shared poses and silhouette budgets OK')
 }finally{await page.close()}
}
