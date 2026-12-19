import {catalogue,Settlement,Site,Kind,Role,Goods,Research,roster} from './settlement';
import {ages,ranks,baseline,benefit,discovery,researchCost,unlocks,requiredAge,ageNeeds} from './progression';
import {branches,School,Topic,specialized} from './technology';
import {available,primary,roles,effect,tierNames,tierAge,nextTier} from './roster';
import {badge} from './tech-art';

export const faculties:Kind[]=['hall','mill','lumber','quarry','market','barracks','range','stable','smith','workshop','dock','academy','monastery','castle'];
type Picture=(kind:string,level?:number)=>string
type Lesson={id:string,title:string,line:string,age:number,fee:Goods,time:number,result:string,
  topic?:Topic,role?:Role,rank:number,done:boolean,lab?:Site,job?:Research,reason:string,art:string}

export function seal(t:Topic){
 return badge(t.id.replace(/\d+$/,''),Number(t.id.at(-1))-(t.subject?baseline(t.subject):0))
}
export function upgradeArt(k:Kind,level:number,picture:Picture){
 const r=roster(k);
 return r&&primary(r)?portrait(r,level-baseline(k),picture):badge(k,level-baseline(k))
}
function portrait(r:Role,n:number,picture:Picture){
 return '<span class="techPortrait"><img alt="" src="'+picture(r,n+1)+'"><i>'+ranks[n]+'</i></span>'
}
export function schoolTabs(current?:Kind){
 return '<div class="schoolTabs"><button data-book="town" class="'+(!current?'lit':'')+'">四时代总览</button>'+
 faculties.map(k=>'<button data-school="'+k+'" class="'+(current===k?'lit':'')+'">'+catalogue[k].title+'</button>').join('')+
 '<button data-unit="guard">兵种图鉴 ›</button></div>'
}

// Each line has one owner. The book, shortcuts, and command panel all resolve
// costs and availability against the simulation, including other busy labs.
export function curriculum(sim:Settlement,k:Kind,focus:Site|undefined,picture:Picture){
 const free=sim.productionSite(k,focus);
 const lines:Lesson[][]=[];
 if(!specialized(k)){
   const live=sim.researchAt(k),level=sim.level(k),r=roster(k);
   const line:Lesson[]=[];
   for(let n=baseline(k)+1;n<=4;n++){
     const plan=researchCost(k,n-1),lab=live||free;
     line.push({id:'level-'+k+n,title:discovery(k,n),line:k==='hall'?'时代':r&&primary(r)?roles[r].title:catalogue[k].title,
       age:n,fee:plan.cost,time:plan.time,result:k==='hall'?unlocks[n]:benefit(k,n),rank:n,done:level>=n,lab,
       job:live&&level===n-1?sim.projectFor(live):undefined,art:upgradeArt(k,n,picture),
       reason:level<n-1?'需前置科技':!lab?'需建成'+catalogue[k].title:sim.upgradeBlocker(lab)})
   }
   if(line.length)lines.push(line)
 }
 for(const row of branches.get(k as School)||[]){
   lines.push(row.map(t=>{
     const lab=sim.labFor(t,focus)
     return {id:t.id,title:t.title,line:t.line,age:t.age,fee:t.cost,time:t.time,topic:t,
       rank:t.level??0,result:t.effect,done:sim.learned.has(t.id),lab,job:lab&&sim.projectFor(lab,t.id),
       reason:sim.topicBlocker(t,lab),art:seal(t)}
   }))
 }
 for(const r of available(k,4,sim.civilization)){
   if(primary(r)||!tierNames(r).length)continue;
   const lab=sim.studying(r)||free,level=sim.rank(r);
   lines.push(tierNames(r).map((name,i)=>{
     const next=nextTier(r,i)!;
     return {id:'unit-'+r+(i+1),title:name,line:roles[r].title,age:tierAge(r,i+1),role:r,rank:i+1,
       result:effect(r,i+1),fee:next.cost,time:next.time,art:portrait(r,i+1,picture),done:level>i,lab,
       job:lab&&level===i?sim.projectFor(lab,undefined,r):undefined,
       reason:level<i?'需前置科技':!lab?'需建成'+catalogue[k].title:sim.studyBlocker(lab,r)}
   }))
 }
 return lines
}
function status(t:Lesson,age:number){
 if(t.done)return ['done','已研究']
 if(t.job)return ['studying',t.lab?.upgrade===t.job?'研究中 '+Math.floor(t.job.elapsed/t.job.time*100)+'%':'已排队']
 if(t.age>age&&!t.id.startsWith('level-hall'))return ['locked','未解锁']
 if(!t.reason)return ['open','可研究']
 if(t.reason.includes('不足'))return ['poor','物资不足']
 return ['locked',t.reason.startsWith('先研究')?'需前置科技':t.reason]
}
export function techOverview(sim:Settlement,focus:Site|undefined,picture:Picture){
 const header=ages.slice(1).map((name,i)=>'<div class="'+(sim.age===i+1?'present':'')+'"><b>'+ranks[i+1]+' '+name+'</b><small>'+ageNeeds[i]+'</small></div>').join('')
 const unlocksByAge=ages.slice(1).map((name,i)=>{
   const buildings=(Object.keys(catalogue) as Kind[]).filter(k=>requiredAge(k)===i+1).map(k=>
     '<button class="newKind" data-branch="'+k+'" title="'+catalogue[k].desc+'"><img alt="" src="'+picture(k,i+1)+'"><span>'+catalogue[k].title+'</span></button>').join('');
   const units=Object.entries(roles).filter(([r,u])=>sim.permits(r as Role)&&u.age===i+1).map(([r,u])=>
     '<button data-unit="'+r+'">'+u.title+'</button>').join('');
   return '<div><div class="newKinds">'+buildings+'</div><div class="eraRoles">'+units+'</div></div>'
 }).join('');
 const rows=faculties.map(k=>{
   const lines=curriculum(sim,k,focus,picture)
   const columns=lines.map(line=>ages.slice(1).map((_,i)=>{
     const items=line.filter(l=>l.age===i+1).map(t=>{
       const [state,desc]=status(t,sim.age)
       return '<button class="'+(k==='hall'&&!t.topic?'eraTech':'topic')+' '+state+'" data-lesson="'+t.id+'" data-faculty="'+k+'" title="'+catalogue[k].title+' · '+desc+'&#10;'+t.result+'">'+
         t.art+'<span><b>'+t.title+'</b><small>'+desc+'</small><small class="outcome">'+t.result+'</small></span></button>'
     }).join('')
     const linked=items&&line.some(t=>t.age===i)
     return '<div class="techCell'+(linked?' continuation':'')+'">'+items+'</div>'
   }).join('')).join('')
   return '<section><div class="faculty" style="grid-row:1 / span '+lines.length+'"><button data-campus="'+k+'" title="'+catalogue[k].desc+'"><img alt="" src="'+picture(k,Math.max(sim.age,requiredAge(k)))+'"><b>'+catalogue[k].title+'</b></button>'+
     '<button data-branch="'+k+'">'+(sim.buildings.some(b=>b.kind===k)?'前往':'建造')+' ›</button></div>'+columns+'</section>'
 }).join('')
 return schoolTabs()+'<div class="techLegend"><span class="done">已研究</span><span class="studying">研究中</span><span class="open">可研究</span><span>未解锁</span>点击图标查看路线、费用和前置条件</div>'+
   '<div class="techScroll"><div class="techAtlas"><header><div>研究地点</div>'+header+'</header>'+rows+'<section class="ageUnlocks"><b>新解锁</b>'+unlocksByAge+'</section></div></div>'
}
export function schoolPage(sim:Settlement,k:Kind,id:string|undefined,focus:Site|undefined,picture:Picture,cost:(c:readonly number[])=>string){
 const lines=curriculum(sim,k,focus,picture),list=lines.flat();
 const selected=list.find(t=>t.id===id)||list.find(t=>t.job&&t.lab===focus)
   ||list.find(t=>!t.reason&&!t.done)||list.find(t=>!t.done)||list[0];
 const labs=sim.buildings.filter(b=>b.kind===k&&b.progress===1);
 const {job,lab,done,reason}=selected,row=lines.find(l=>l.includes(selected))!,prereq=row[row.indexOf(selected)-1];
 const count=list.filter(t=>t.done).length;
 const cell=(t:Lesson)=>{
   const [state,text]=status(t,sim.age);
   return '<button class="lesson '+state+(selected===t?' selected':'')+'" data-lesson="'+t.id+'" data-faculty="'+k+'" aria-pressed="'+(selected===t)+'" title="'+t.result+'">'+
     t.art+'<span><b>'+t.title+'</b><span class="outcome">'+t.result+'</span><small>'+text+'</small></span></button>'
 };
 const eras=[...new Set(list.map(t=>t.age))].sort();
 const headers=eras.map(n=>'<b>'+ranks[n]+' '+ages[n]+'</b>').join('');
 const grid='<div class="syllabus" style="--tracks:'+eras.length+'"><header><span>路线</span>'+headers+'</header>'+
   lines.map(line=>'<section><strong>'+line[0].line+'</strong>'+eras.map(n=>{
     const items=line.filter(t=>t.age===n);
     return items.length?'<div class="steps">'+items.map(cell).join('')+'</div>':'<span></span>'
   }).join('')+'</section>').join('')+'</div>';
 const locate='<button class="go" data-branch="'+k+'">'+(labs.length?'前往':'建造')+catalogue[k].title+'</button>';
 const busy=labs.filter(b=>sim.workload(b)).length;
 let action='';
 if(job&&lab){
   action=(job===lab.upgrade?'<progress value="'+job.elapsed+'" max="'+job.time+'"></progress><p>研究中 · 还需 '+Math.ceil(job.time-job.elapsed)+' 秒</p>':'<p>已排队</p>')+
     '<button class="go" data-faculty="'+k+'" data-withdraw="'+selected.id+'" data-lab="'+lab.id+'" data-ticket="'+(job.ticket??0)+'">取消并退款</button>'
 }else if(done)action='<p class="complete">✓ 已研究 · 全城生效</p>';
 else action='<button data-faculty="'+k+'" data-investigate="'+selected.id+'" class="promote" '+(reason?'disabled':'')+'>'+(reason||(lab&&sim.workload(lab)?'加入队列':'开始研究 · '+selected.title))+'</button>';
 const detail='<div class="studySheet"><div class="schoolArt"><img src="'+picture(k,Math.max(requiredAge(k),sim.age))+'" alt=""><div><h3>'+catalogue[k].title+'</h3><small>'+labs.length+' 座建成 · '+(labs.length-busy)+' 座空闲</small></div></div>'+
  '<div class="topicIntro">'+selected.art+'<small>'+ages[selected.age]+'　◆　'+selected.line+'</small><h3>'+selected.title+'</h3><p>'+selected.result+'</p></div>'+
  '<div class="needs">'+(prereq?'前置科技 <button data-faculty="'+k+'" data-lesson="'+prereq.id+'">'+prereq.title+(prereq.done?' ✓':' ›')+'</button>':selected.id.startsWith('level-hall')?'':'无前置科技')+
    (selected.id.startsWith('level-hall')?(prereq?'<br>':'')+ageNeeds[selected.age-1]:'')+'</div>'+
  '<div class="fee">'+cost(selected.fee)+'<span>'+selected.time+' 秒</span></div>'+
  '<div class="lessonActions">'+action+locate+'</div></div>';
 return schoolTabs(k)+'<div class="courseLayout"><div class="courseList"><div class="courseTitle"><strong>'+catalogue[k].title+'研究</strong><span>已研究 '+count+' / '+list.length+'</span></div>'+grid+
  '<p>每行从左到右依次解锁。每座建筑一次研究一项，多座可同时研究不同项目。</p></div>'+detail+'</div>'
}
