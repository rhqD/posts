import {catalogue,Settlement,Site} from './settlement';
import {ages,ranks} from './progression';
import {branches,byId,schools,School,Topic} from './technology';

const marks:Record<string,string>={
 建筑:'M3 26h26M5 22h22M7 22V12m6 10V12m6 10V12m6 10V12M3 10h26L16 3Z',
 营造:'M3 27h15M9 26V8l5-5v24M4 9h25L14 3M25 9v8m-3 0h6v5h-6Z',
 城防:'M6 27h20l-2-14 3-3V4h-4v4h-5V4h-4v4H9V4H5v6l3 3ZM8 13h16M14 27v-6q2-4 4 0v6',
 远程:'M16 3v26M3 16h26M16 6a10 10 0 1 0 .01 0M16 11a5 5 0 1 0 .01 0',
 攻城:'M11 4h10m-8 0v9L5 24q-1 4 3 4h16q4 0 3-4l-8-11V4M10 18q3-2 6 0t6 0M14 23h1m4 1h1',
 运输:'M2 7h4l3 14h16l4-11H8m5 0 2 11m8-11-2 11m-10 1a3 3 0 1 0 .01 0m12 0a3 3 0 1 0 .01 0',
 农耕:'M16 29V6m0 4Q11 6 16 2q5 4 0 8m0 5q-8 0-8-8 7 1 8 8 8 0 8-8-7 1-8 8m0 9q-9 0-10-9 9 1 10 9 9 0 10-9-9 1-10 9',
 林业:'M16 3 8 13h4L5 21h5l-6 4h24l-6-4h5l-7-8h4ZM16 25v5',
 金矿:'M4 24h24L24 14H8ZM10 14l3-7h6l3 7M15 14l-2 10m7-10 2 10',
 石矿:'M5 24 3 14l8-8h11l7 9-3 9ZM3 14l9 2 10-10M12 16l3 8m5-16 4 9-3 7',
 防护:'M4 7 16 3l12 4v8q-1 10-12 14Q5 25 4 15ZM16 4v24M5 13h22',
 攻击:'M3 14h26l-6 5h-4l-1 5h6v3H8v-3h6l-1-5Q6 19 3 14ZM10 14V9h13v5M16 3v3M8 5l2 2m14-2-2 2'
};
const badges:Record<string,string>={
 masonry:marks.建筑,works:marks.营造,watch:marks.城防,aim:marks.远程,siege:marks.攻城,
 haul:marks.运输,crop:marks.农耕,logging:marks.林业,gold:marks.金矿,stone:marks.石矿,
 loom:marks.防护,sight:marks.远程,fleet:marks.攻击,hull:marks.防护,shipwright:marks.营造,
 fish:'M3 16Q13 3 24 15l5-5v12l-5-5Q13 29 3 16Zm6-1h1m6-5q4 6 0 12'
};
export function seal(t:Topic){
 // Map stable IDs, since the display line is translated.
 const id=t.id.replace(/\d+$/,'');
 const path=id.endsWith('Attack')?marks.攻击:id.endsWith('Armor')?marks.防护:badges[id]||marks.运输;
 return '<svg class="seal" viewBox="0 0 32 32" aria-hidden="true"><path d="'+path+'"/></svg>'
}
export function schoolTabs(current?:School){
 return '<div class="schoolTabs"><button data-book="town" class="'+(!current?'lit':'')+'">四时代总览</button>'+
 schools.map(k=>'<button data-school="'+k+'" class="'+(current===k?'lit':'')+'">'+catalogue[k].title+'</button>').join('')+
 '<button data-unit="guard">兵种图鉴 ›</button></div>'
}
export function topicState(sim:Settlement,t:Topic,b=sim.labFor(t)){
 const reason=sim.topicBlocker(t,b);
 if(!reason)return ['open','可研究'];
 if(reason==='已研究')return ['done','已研究'];
 if(reason==='研究中')return ['studying','研究中'];
 if(reason.startsWith('先研究'))return ['locked','需前置科技'];
 if(reason.startsWith('需进入'))return ['locked','未解锁'];
 if(reason.includes('不足'))return ['poor','物资不足'];
 return ['locked',reason]
}
export function schoolPage(sim:Settlement,k:School,id:string|undefined,focus:Site|undefined,image:string,cost:(c:readonly number[])=>string){
 const lines=branches.get(k)!,list=lines.flat();
 const selected=list.find(t=>t.id===id)||list.find(t=>t.id===focus?.upgrade?.topic)
   ||list.find(t=>!sim.topicBlocker(t,sim.labFor(t,focus)))||list.find(t=>!sim.learned.has(t.id))||list[0];
 const labs=sim.buildings.filter(b=>b.kind===k&&b.progress===1);
 const active=sim.workingOn(selected.id),lab=sim.labFor(selected,focus);
 const reason=sim.topicBlocker(selected,lab);
 const done=sim.learned.has(selected.id),prereq=selected.requires&&byId.get(selected.requires);
 const count=list.filter(t=>sim.learned.has(t.id)).length;
 const cell=(t:Topic)=>{
   const [state,status]=topicState(sim,t,sim.labFor(t,focus));
   const job=state==='studying'?sim.workingOn(t.id)?.upgrade:undefined;
   const text=job?status+' '+Math.round(job.elapsed/job.time*100)+'%':status;
   return '<button class="lesson '+state+(selected===t?' selected':'')+'" data-lesson="'+t.id+'" aria-pressed="'+(selected===t)+'" title="'+t.effect+'">'+
     seal(t)+'<span><b>'+t.title.replace('远程步兵','远程')+'</b><span class="outcome">'+t.effect+'</span><small>'+text+'</small></span></button>'
 };
 const eras=[...new Set(list.map(t=>t.age))].sort();
 const headers=eras.map(n=>'<b>'+ranks[n]+' '+ages[n]+'</b>').join('');
 const grid='<div class="syllabus" style="--tracks:'+eras.length+'"><header><span>路线</span>'+headers+'</header>'+
   lines.map(row=>'<section><strong>'+row[0].line.replace('远程步兵','远程')+'</strong>'+eras.map(n=>{const t=row.find(v=>v.age===n);return t?cell(t):'<span></span>'}).join('')+'</section>').join('')+'</div>';
 const locate='<button class="go" data-branch="'+k+'">'+(labs.length?'前往':'建造')+catalogue[k].title+'</button>';
 const busy=labs.filter(b=>b.upgrade).length;
 let action='';
 if(active){
    const job=active.upgrade!;
    action='<progress value="'+job.elapsed+'" max="'+job.time+'"></progress><p>研究中 · 还需 '+Math.ceil(job.time-job.elapsed)+' 秒</p>'+
      '<button class="go" data-withdraw="'+selected.id+'">取消并退款</button>';
 }else if(done)action='<p class="complete">✓ 已研究 · 全城生效</p>';
 else action='<button data-investigate="'+selected.id+'" class="promote" '+(reason?'disabled':'')+'>'+(reason||'开始研究 · '+selected.title)+'</button>';
 const detail='<div class="studySheet"><div class="schoolArt"><img src="'+image+'" alt=""><div><h3>'+catalogue[k].title+'</h3><small>'+labs.length+' 座建成 · '+(labs.length-busy)+' 座空闲</small></div></div>'+
  '<div class="topicIntro"><small>'+ages[selected.age]+'　◆　'+selected.line+'</small><h3>'+selected.title+'</h3><p>'+selected.effect+'</p></div>'+
  '<div class="needs">'+(prereq?'前置科技 <button data-lesson="'+prereq.id+'">'+prereq.title+(sim.learned.has(prereq.id)?' ✓':' ›')+'</button>':'无前置科技')+'</div>'+
  '<div class="fee">'+cost(selected.cost)+'<span>'+selected.time+' 秒</span></div>'+
  '<div class="lessonActions">'+action+locate+'</div></div>';
 return schoolTabs(k)+'<div class="courseLayout"><div class="courseList"><div class="courseTitle"><strong>'+catalogue[k].title+'研究</strong><span>已研究 '+count+' / '+list.length+'</span></div>'+grid+
  '<p>每行从左到右依次解锁。每座建筑一次研究一项，多座可同时研究不同项目。</p></div>'+detail+'</div><div class="studyNote">查看科技时对局暂停，开始研究后自动返回领地。</div>'
}
