import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';
async function match(gate=false){
 const src=buildSync({stdin:{contents:"export * from './src/settlement';export * from './src/duel'",resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0];
 const {Settlement,Duel}=await import('data:text/javascript;base64,'+Buffer.from(src.contents).toString('base64'));
 const sim=new Settlement();
 if(gate){
   sim.age=2;sim.add('gate',-26,30,3,1,true);sim.add('wall',-21,33,3,1,true);
   for(const x of [-26,-16])sim.add('tree',x,18.5,.68,.68);
   return sim.save()
 }
 const d=new Duel(sim);
 assert(!d.visible({x:-31,z:37})&&d.visible({x:-23,z:33}));
 d.red.add('watch',-31,37,2.6,2.6,true);
 d.red.add('house',-23,33,4.1,3.6,true);
 return sim.save(d.snapshot())
}

// Drive real IWER Touch rays. Observe the visible canvas labels and saves,
// without adding a debug command API to the game.
export async function checkOrders(page,path,snap){
 const wait=n=>page.waitForTimeout(n);
 await page.addInitScript(()=>{
   window.panel=[];window.palette=[];
   const proto=CanvasRenderingContext2D.prototype,draw=proto.fillText;
   proto.fillText=function(text,x,y,...rest){
     if(this.canvas.width===1024&&this.canvas.height===704){
       if(y===66)window.palette=[];
       window.palette.push(text)
     }
     if(this.canvas.width===1340&&this.canvas.height===392){
       if(y===49)window.panel=[];
       window.panel.push(text)
     }
     return draw.call(this,text,x,y,...rest)
   }
 });
 const town=path.startsWith('https://')?new URL('/play',path).href:new URL('../群雄之地.html',import.meta.url).href;
 const labels=async()=>page.evaluate(()=>window.panel);
 const line=async()=>{const l=await labels();console.log(l.slice(0,4));return l.join(' ')};
 const check=async pattern=>assert.match(await line(),pattern);
 const press=async (hand='right',id='trigger')=>{
   await page.evaluate(([h,id])=>device.controllers[h].updateButtonValue(id,1),[hand,id]);await wait(190);
   await page.evaluate(([h,id])=>device.controllers[h].updateButtonValue(id,0),[hand,id]);await wait(330)
 };
 const start=async button=>{
   await page.waitForSelector(button,{timeout:18500});await page.click(button);await wait(1400);
   assert(await page.evaluate(()=>!!device.activeSession));
   await page.evaluate(()=>device.quaternion.set(-Math.sin(.345),0,0,Math.cos(.345)));await wait(410)
 };
 const end=async()=>{await page.evaluate(()=>device.activeSession.end());await wait(750)};
 const place=async (x,y,z,rot,hand='right')=>{
   await page.evaluate(([x,y,z,a,h])=>{
     const p=device.position,c=device.controllers[h];
     c.position.set(p.x+x,p.y-.58+y,p.z-1.47+z);
     c.quaternion.set(Math.sin(a/2),0,0,Math.cos(a/2))
   },[x,y,z,rot,hand]);await wait(180)
 };
 const phi=Math.PI/4,tilt=phi-Math.atan2(.58,1.47),c=Math.cos(tilt),s=Math.sin(tilt);
 let center=[-19,26,36,-.38];
 const point=async (x,z,hand='right')=>{
   const [u,v,w,a]=center,i=(x-u)*2/w,j=(z-v)*2/w;
   const X=i*Math.cos(a)+j*Math.sin(a),Z=j*Math.cos(a)-i*Math.sin(a);
   await place(X,c-s*Z,s+c*Z,tilt-Math.PI/2,hand)
 };
 const plane=async (u,v0)=>{
   const d=Math.hypot(.58,1.47);
   const y=d*Math.sin(phi)+.018,z=d*Math.cos(phi)-.703;
   const theta=-Math.atan2(y,z),scale=.9*Math.hypot(y,z);
   const x=u*scale,v=v0*scale;
   const h=-.018+Math.cos(theta)*v-Math.sin(theta)*.55,b=.703+Math.sin(theta)*v+Math.cos(theta)*.55;
   await place(x,h*c-b*s,h*s+b*c,tilt+theta)
 };
 // Hold the left Touch controller up next to the field. Use a ray from
 // the right hand, with the coordinates below in metres relative to the head.
 const holdLeft=async()=>{
   await place(-.22,.58-.36,1.47-.56,0,'left');await wait(260)
 };
 const aimLeft=async(x,y,z)=>{
   await page.evaluate(([x,y,z])=>{
     const p=device.position,c=device.controllers.right;
     c.position.set(p.x+.16,p.y-.29,p.z-.23);
     x-=.16;y+=.29;z+=.23;
     const w=Math.hypot(x,y,z)-z,n=Math.hypot(y,x,w);
     c.quaternion.set(y/n,-x/n,0,w/n)
   },[x,y,z]);await wait(250)
 };
 const palette=async()=>page.evaluate(()=>window.palette.join(' '));
 const chart=(x,z)=>plane(-.584+.392*.95*x/92,-.196-.392*.95*z/92);
 const panel=async i=>{
   await plane(.205+(.1825+.325*(i%4)-.67)*1.15/1.34,-(.159+.108*Math.floor(i/4)));
   await press()
 };
 await page.goto(town,{timeout:20000});
 await start('#visitVR');
 const save=async()=>page.evaluate(()=>JSON.parse(localStorage.getItem('river-crown.town.2')));
 const initial=await save();
 await snap('order-start');
 await point(-22.6,27.65);await press();await check(/村民 · 待命/);
 await point(-23.6,28.5);await press('right','a-button');await check(/已下令 · 移动/);
 await snap('order-move');await wait(450);await end();
 const moved=await save();
 assert(moved.units[0].x < -22.7 && moved.units[0].z>27.7);
 for(let i=1;i<4;i++){
   const u=moved.units[i],v=initial.units[i];assert.equal(u.job,'idle');
   assert(Math.hypot(u.x-v.x,u.z-v.z)<.05)
 }
 // Re-enter with the head still tilted and select the same villager again.
 await start('#visitVR');
 await point(moved.units[0].x,moved.units[0].z);await press();await check(/村民 · 右扳机选中/);
 await point(-20.95,28.15,'left');await press('left');await check(/已选 2 个单位/);
 await press('right','b-button');await check(/领地指令/);
 await point(-26,24.8);
 await page.evaluate(()=>device.controllers.right.updateButtonValue('trigger',1));await wait(220);
 await point(-16.6,29.8);await snap('order-box');
 await page.evaluate(()=>device.controllers.right.updateButtonValue('trigger',0));await wait(460);
 await check(/已选 3 个单位/);
 await holdLeft();
 assert.match(await palette(),/村民建造.*住宅.*木30/);
 assert.match(await palette(),/农田.*木45/);
 assert.doesNotMatch(await palette(),/城堡/);
 await aimLeft(-.400,-.196,-.648);await snap('left-build');
 await press();await check(/旋转建筑/);
 await press('right','b-button');await check(/左手建造/);
 await press();await check(/旋转建筑/);
 await point(-23,33);await press('right','a-button');await check(/住宅已开工/);
 await snap('order-build');
 await panel(0);await panel(7);await panel(3);await check(/木墙/);
 assert.doesNotMatch(await line(),/旋转建筑/);
 await point(-24,17);
 await page.evaluate(()=>device.controllers.right.updateButtonValue('trigger',1));await wait(280);
 await point(-18,17);await wait(260);await check(/松开建造 5 段/);
 await snap('order-wall');
 await page.evaluate(()=>device.controllers.right.updateButtonValue('trigger',0));await wait(460);
 await check(/木墙已规划/);
 const tree=initial.sites.filter(v=>v.kind==='tree'&&!v.removed).sort((a,b)=>Math.hypot(a.x+27,a.z-26)-Math.hypot(b.x+27,b.z-26))[0];
 console.log('tree',tree.x,tree.z);
 await point(tree.x,tree.z);await press('right','a-button');await check(/伐木/);await snap('order-tree');
 await point(-21,23);await press();await check(/城镇中心/);
 await panel(0);await check(/训练 1 名|已加入训练/);await snap('order-hall');
 await end();
 const saved=await save();
 assert.equal(saved.sites.filter(s=>s.kind==='palisade').length,5);
 assert(saved.sites.some(s=>s.kind==='house'&&!s.removed&&s.x===-23&&s.z===33));
 assert.equal(saved.units.filter(u=>u.job==='collect'&&saved.sites.some(s=>s.id===u.target&&s.kind==='tree')).length,3);
 assert(saved.sites[0].queue||saved.units.length===5);
 await start('#visitVR');
 // Drag the north-up chart to the scout and select at the centre of the rotated field.
 await chart(-31,18);await page.evaluate(()=>device.controllers.right.updateButtonValue('trigger',1));
 await wait(220);await chart(-15.85,26.8);await page.evaluate(()=>device.controllers.right.updateButtonValue('trigger',0));await wait(950);
 center=[-15.85,26.8,36,-.38];
 await point(-15.85,26.8);await press();await check(/侦察骑兵/);
 await panel(2);await check(/护卫.*跟随.*区域防守/)
 await snap('order-tactics')
 await panel(5);await check(/防御/)
 await panel(2);await panel(7);await check(/护心阵/)
 await panel(5);await check(/护心阵/)
 await panel(2);await panel(1)
 const hall=initial.sites.find(b=>b.kind==='hall')
 await point(hall.x,hall.z);await press('right','a-button');await check(/已下令 · 护卫/)
 await chart(-19,14);await press('right','a-button');await check(/已下令 · 移动/);await snap('order-map');
 await end();
 const scout=(await save()).units[3];assert.equal(scout.job,'move');
 assert.equal(scout.stance,'defensive');assert.equal(scout.shape,'box');assert(!scout.link);
 assert(Math.hypot(scout.destination.x+19,scout.destination.z-14)<.1);
 await page.goto(path,{timeout:20000});
 const onLeave=await save();
 await start('#vrButton');
 center=[-14.6,23.2,45,-.26];
 // The castle is 1.15 m to the right, beyond the former one-metre rim.
 // Select with the HUD off and confirm that it stays selected on return.
 await press('right','thumbstick');
 await point(11,19);await press();await snap('field');
 await press('right','thumbstick');await check(/城堡/);
 await point(11,25);await press('right','a-button');await check(/集结点已设置/);
 await holdLeft();
 await point(-21,27.5);await press();await check(/村民/);
 assert.match(await palette(),/农田.*下一页|下一页.*农田/);
 await aimLeft(-.188,-.153,-.757);await press();
 assert.match(await palette(),/城门/);
 await snap('left-more');
 await page.evaluate(()=>{device.controllers.left.connected=false});
 await page.waitForFunction(()=>!Array.from(device.activeSession.inputSources).some(s=>s.handedness==='left'));
 await panel(0);await check(/住宅/);
 await page.evaluate(()=>{device.controllers.left.connected=true});
 await page.waitForFunction(()=>Array.from(device.activeSession.inputSources).some(s=>s.handedness==='left'));
 await panel(1);await check(/旋转建筑/);
 await point(-21,27.5);await press('right','a-button');await check(/移开|重叠/);
 await press('right','b-button');await check(/建造/);
 await panel(1);await point(-12.4,22);await press('right','a-button');await check(/已下令 · 移动/);
 await point(-21,23);await press();await check(/城镇中心/);
 // A single villager button precedes the age action, even in Castle Age.
 await check(/村民 .*进入帝国时代/);
 await panel(1);await check(/开始迈向帝国时代/);await snap('order-age');
 await point(-28,32);await press();await check(/磨坊/);
 await panel(2);await check(/自动补种已开启/);
 await panel(2);await check(/自动补种已关闭/);
 await panel(0);await check(/开始研究谷物烘干/);
 await press('right','b-button');
 await panel(1);await check(/已选/);
 await press('left','thumbstick');await press('left','thumbstick');await wait(950);
 center=[-3,18.1,27,-.63];
 await point(6.9,12.9);await wait(120);await press('right','a-button');await check(/进攻/);
 await snap('order-attack');
 await end();assert.deepEqual(await save(),onLeave);
 if(path.startsWith('https://')){
   // Two stationary targets in a disposable duel, one outside explored terrain.
   await page.evaluate(s=>localStorage.setItem('river-crown.duel.1',s),await match());
   await page.click('#duel');await start('#visitVR');
   center=[-19,26,36,-.38];
   await point(-15.85,26.8);await press();await check(/侦察骑兵/);
   await point(-31,37);await wait(300);assert.doesNotMatch(await line(),/红方\s*哨站/);
   await point(-23,33);await wait(240);await check(/红方\s*住宅/);
   await press('right','a-button');await check(/进攻 · 住宅/);
   await snap('order-duel');await end();
   const duel=await page.evaluate(()=>JSON.parse(localStorage.getItem('river-crown.duel.1')));
   const house=duel.sites.find(b=>b.kind==='house'&&b.enemy&&b.x===-23);
   assert(duel.units.some(u=>u.command===house.id)||house.damage>0);
   await page.goto(path,{timeout:16000});
   await page.evaluate(()=>localStorage.removeItem('river-crown.duel.1'));
 }
 // Use the same Touch ray to lock and unlock a finished gate.
 await page.evaluate(data=>localStorage.setItem('river-crown.town.2',data),await match(true));
 await page.goto(town,{timeout:20000});
 await start('#visitVR');center=[-19,26,36,-.38];
 await point(-26,30);await press();await check(/仅友方通行/);
 await panel(0);await check(/已锁死/);await snap('order-gate');
 await panel(0);await check(/仅友方通行/);
 await point(-22.6,27.65);await press();await check(/村民 · 待命/);
 await panel(0);await panel(7);await panel(3);await check(/木墙/);
 await point(-26,18.5);
 await page.evaluate(()=>device.controllers.right.updateButtonValue('trigger',1));await wait(260);
 await point(-16,18.5);await wait(300);await check(/松开建造 5 段.*贴合林缘/);
 await page.evaluate(()=>device.controllers.right.updateButtonValue('trigger',0));await wait(460);
 await check(/木墙已规划/);
 await panel(0);await panel(7);await panel(7);await panel(3);await check(/城门/);
 await point(-24,34);await wait(320);await check(/木墙或石墙/);
 await point(-21,33);await wait(350);await check(/按 A 在墙上建造/);await snap('order-gate-preview');
 await press('right','a-button');await check(/城门已开工/);await end();
 const restored=await save();
 const site=restored.sites.find(s=>s.gateBase);
 assert(site&&site.kind==='gate'&&site.x===-21&&site.z===33&&site.gateBase.kind==='wall');
 assert.equal(restored.stock[1],195);assert.equal(restored.stock[3],110);
 assert.equal(restored.sites.find(s=>s.kind==='gate').locked,false);
 assert.deepEqual(restored.sites.filter(s=>s.kind==='palisade').map(s=>[s.w,s.d,s.rotation]),Array(5).fill([1.5,1.5,0]));
 await page.goto(path,{timeout:20000});
 // No resources should be spent when the palette refuses an unaffordable house.
 initial.stock[1]=12;
 await page.evaluate(data=>localStorage.setItem('river-crown.town.2',JSON.stringify(data)),initial);
 await page.goto(town,{timeout:20000});await start('#visitVR');
 await holdLeft();await point(-22.6,27.65);await press();
 await aimLeft(-.400,-.196,-.648);await press();
 assert.match(await palette(),/不足，还差 18/);
 assert.doesNotMatch(await line(),/旋转建筑/);
 await end();assert.equal((await save()).stock[1],12);
 await page.goto(path,{timeout:20000});
 // Isolate the next scenario in this fresh test context.
 await page.evaluate(()=>localStorage.removeItem('river-crown.town.2'));
 console.log('Single movement, minimap dragging and orders, selection, additive selection, box drag, A gathering, training, construction preview and attack OK')
}
