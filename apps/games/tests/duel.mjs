import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
const file=buildSync({stdin:{contents:"export * from './src/settlement';export * from './src/duel'",resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0];
const {Settlement,Duel,health}=await import('data:text/javascript;base64,'+Buffer.from(file.contents).toString('base64'));
const run=(d,seconds)=>{for(let i=0;i<seconds*20&&!d.winner;i++)d.tick(.05)};
{
 const blue=new Settlement(),d=new Duel(blue),red=d.red;
 assert.ok(!d.visible(d.redHall));
 assert.equal(d.attack([blue.units[3]],d.redHall),false);
 assert.equal(blue.recruit(d.redHall),false);
 assert.ok(!blue.startUpgrade(d.redHall));
 assert.equal(blue.capacity,8);
 run(d,370);
 assert.ok(red.age>=2);
 assert.equal(blue.age,1);
 assert.equal(blue.level('house'),1);
 assert.ok(red.level('house')>1);
 assert.ok(red.buildings.some(b=>b.kind==='barracks'&&b.progress===1));
 const saved=blue.save(d.snapshot()),restored=new Duel(new Settlement(saved),saved);
 assert.deepEqual(restored.red.stock,red.stock);
 assert.deepEqual(restored.red.research,red.research);
 assert.equal(restored.redHall.id,d.redHall.id);
 assert.equal(restored.redHall.level,red.age);
 assert.equal(restored.red.paths,restored.blue.paths);
 run(restored,55);
 assert(restored.red.units.some(u=>u.role==='ranger'&&u.command),'first raid uses archers');
 run(restored,295);assert.equal(restored.winner,'red');
 assert.ok(restored.blue.sites[0].removed);
 console.log('Opponent gathered, built, researched, attacked and won after save restoration');
}
{
 const blue=new Settlement(),d=new Duel(blue);
 const workers=blue.units.slice(0,3);
 const barracks=blue.build('barracks',-23,33,0,workers);assert.ok(barracks);
 run(d,12);
 assert.equal(barracks.progress,1);
 let house;
 for(let x=-30;x<=-10&&!house;x++)for(let z=29;z<=38&&!house;z++)
   if(!blue.placement('house',x,z,0).reason)house=blue.build('house',x,z,0,workers);
 assert.ok(house);run(d,14);
 assert.equal(house.progress,1);
 const node=k=>blue.sites.find(s=>s.kind===k);
 blue.orders(workers.slice(0,2),node('sheep'),node('sheep'));
 blue.collect(workers[2],node('gold'));
 for(let i=0;i<150;i++){
   if(barracks.queue<3)blue.recruit(barracks);
   run(d,1)
 }
 const group=blue.units.filter(u=>u.role!=='worker');
 console.log('First trained force',group.length,blue.stock);
 assert.ok(group.length>=8);
 blue.orders(group,{x:15,z:-10},undefined,'advance');
 run(d,65);
 assert.ok(d.visible(d.redHall));
 assert.ok(d.attack(blue.units,d.redHall));
 run(d,140);
 console.log('After attack',d.winner,health(d.redHall),blue.units.length,d.red.units.length);
 assert.equal(d.winner,'blue');
 console.log('Player victory from starting resources');
}

{
 const blue=new Settlement(),duel=new Duel(blue)
 const b=blue.add('market',-19,18,4,4,true)
 blue.stock[2]=200
 assert(blue.trade(b,3,true))
 const scout=blue.units[3],mine=blue.sites.find(s=>s.kind==='gold'&&!duel.known(s))
 const move=p=>{scout.x=p.x;scout.z=p.z;duel.reveal()}
 move(mine)
 mine.amount-=5
 move(blue.buildings[0])
 const seen=mine.amount
 mine.amount=0;mine.removed=true
 const data=blue.save(duel.snapshot()),restored=new Duel(new Settlement(data),data)
 assert.equal(restored.blue.orderTarget(mine.id).amount,seen)
 assert.deepEqual(restored.red.market.base,[115,100,132])
 assert.equal(restored.blue.market,restored.red.market)
}
