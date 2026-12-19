// Generate a readable numerical reference straight from the live balance tables.
import {loadPacks} from './packs/registry.mjs';
import {buildSync} from 'esbuild';
import {writeFileSync} from 'node:fs';
loadPacks();
const entries=['civilizations','settlement','roster','progression','technology','ratings'];
const {contents}=buildSync({stdin:{contents:entries.map(k=>"export * from './src/"+k+"'").join(';'),resolveDir:process.cwd()},platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0];
const {packs,Settlement,topics,schools,byId,allRoles,roles,catalogue,groups,advantage,power,buildingDamage,armor,reach,rangedHit,trebuchetSeconds,boltMinRange,trebuchetMinRange,rankNames,ages,names,prerequisites,requiredAge,ageNeeds,researchCost,baseline,specialized,researchHome,discovery,benefit,primary,tierNames,nextTier,effect,trainingSeconds}=await import('data:text/javascript;base64,'+Buffer.from(contents).toString('base64'));
const base=new Settlement(),full=new Settlement();
full.age=4;
for(const t of topics)full.learned.add(t.id);
const rows=['# 群雄之地 · 建筑、单位与科技','',
 '表中每组数值按「初始 → 完成全部研究」排列。相同的数值只写一次。满级包括该兵种的全部进阶和对应专项科技，按新开局计算。对特定目标的额外加成和临时减伤另算。','',
 '「近攻」使用目标的近防，「远攻」使用目标的远防。兵种优势按目标所属类别计算。草原游骑属于骑兵，使用骑兵攻防科技。',''];
const compare=(a,b)=>a===b?a:a+' → '+b;
function table(header,data){
 rows.push('| '+header.join(' | ')+' |','| '+header.map(()=>'---').join(' | ')+' |');
 for(const row of data)rows.push('| '+row.join(' | ')+' |');
 rows.push('')
}
const price=cost=>cost.map((n,i)=>n?n+' '+names[i]:'').filter(Boolean).join('、');
const kinds=Object.keys(catalogue).sort((a,b)=>requiredAge(a)-requiredAge(b));
rows.push('## 势力与城堡专属兵种','','下面的费用与属性按通用基础值列出。势力加成会在对局中生效，实际招募价格按资源分别四舍五入。每局只能训练自己势力的专属兵种。','');
table(['势力','标识','地域意象','常驻加成','战术机制','城堡时代专属兵种','战术'],packs.map(p=>[p.zh.name,p.id,p.zh.place,p.zh.description,p.zh.trait,p.zh.unit,p.zh.detail]));
rows.push('## 时代晋级','','任选两种建筑时，每种只计一次。城镇中心升级时暂停本地生产，其他城镇中心可继续工作。','');
table(['目标','已建成的建筑','费用','用时'],[1,2,3].map(n=>{
 const plan=researchCost('hall',n);
 return [ages[n+1],ageNeeds[n],price(plan.cost),plan.time+' 秒']
}));
rows.push('## 建筑','','建造用时按一名村民计算。城镇中心的造价和用时适用于城堡时代起增建的城镇中心。','');
table(['建筑','时代','前置','建造费用','用时','耐久','可生产单位或用途'],kinds.map(k=>{
 const b=catalogue[k],units=allRoles.filter(r=>roles[r].kind===k).map(r=>roles[r].title);
 return [b.title,ages[requiredAge(k)],k==='hall'?'开局赠送一座':prerequisites[k]?catalogue[prerequisites[k]].title:'—',price(b.cost),b.time+' 秒',b.hp,units.join('、')||b.desc]
}));
rows.push('## 单位属性','','费用按首次开放时计算。生产用时按游戏内秒数列出，箭头右侧为完成全部进阶和科技后的用时，船只包含「造船匠」加成。','');
for(const [family,name] of Object.entries(groups)){
 rows.push('### '+name,'');
 const data=allRoles.filter(r=>roles[r].family===family).map(r=>{
   const s=roles[r],rank=rankNames(r).length;
   const offense=s.power?(rangedHit(r)?'远攻 ':'近攻 ')+compare(power(base,r),power(full,r,rank)):'—';
   const endurance=compare(s.hp,s.hp+12*rank+(r==='worker'?15:0));
   const defenses=[false,true].map(flag=>compare(armor(base,r,flag),armor(full,r,flag)));
   const matchup=advantage(r);
   return [s.title,ages[s.age].replace('时代',''),catalogue[s.kind].title,price(s.cost),compare(s.time,trainingSeconds(r,rank,true))+' 秒',endurance,offense,...defenses,r==='ballista'||r==='trebuchet'?(r==='ballista'?boltMinRange:trebuchetMinRange)+'–'+reach(base,r):compare(reach(base,r),reach(full,r))||'—',s.speed,matchup||'—']
 });
 table(['单位','时代','生产建筑','费用','用时','生命','攻击','近防','远防','距离','移速','优势对局'],data)
}
rows.push('## 攻城实测基准','',
 '按未升级满血城堡、无维修和加成、每次命中计算。时间从已经进入射程后下令开始，包含首次展开，不计行军和城堡还击。攻击间隔按 0.25 秒战斗判定周期向上取整。','');
table(['器械','单次对建筑伤害','攻击间隔','命中次数','拆除时间'],['siege','trebuchet'].map(r=>{
 const damage=Math.round(buildingDamage(base,r)),period=Math.ceil(roles[r].interval*4)/4;
 const hits=Math.ceil(catalogue.castle.hp/damage),first=r==='trebuchet'?trebuchetSeconds:.25;
 return [roles[r].title,damage,period+' 秒',hits,first+(hits-1)*period+' 秒']
}));
rows.push('破阵车按空车计算。最多可驻 4 名步兵，每人额外提高 10% 移速和 15% 对建筑伤害。攻城塔可载 6 名步兵或步射手，贴墙后架桥 2 秒。爆破兵对墙门的主目标伤害翻倍。','');
rows.push('巨型投石机展开与收起各需 '+trebuchetSeconds+' 秒。实际命中时机由模拟决定，画面中的抛射轨迹单独播放。','');
const common=[],promotions=[];
for(const k of kinds){
 if(k==='hall'||researchHome(k)||specialized(k)||allRoles.some(r=>roles[r].kind===k&&primary(r)))continue;
 for(let n=baseline(k);n<4;n++){
   const plan=researchCost(k,n);
   common.push([catalogue[k].title,discovery(k,n+1),ages[n+1],price(plan.cost),plan.time+' 秒',benefit(k,n+1)])
 }
}
for(const r of allRoles)for(const [i,title] of tierNames(r).entries()){
 const step=nextTier(r,i);
 promotions.push([catalogue[roles[r].kind].title,roles[r].title,title,ages[step.age],price(step.cost),step.time+' 秒',effect(r,i+1)])
}
rows.push('## 建筑科技','','同一建筑的各级科技按表中顺序研究，效果为研究后的总值。','');
table(['研究地点','项目','时代','费用','用时','效果'],common);
rows.push('## 陆地单位进阶','','同一单位按表中顺序进阶。建筑面板与兵种图鉴中的同名进阶共享进度。战船升级归入船坞专项研究。','');
table(['研究地点','单位','项目','时代','费用','用时','累计效果'],promotions);
rows.push('## 专项研究','',
 '按 Y 选择研究建筑。每行科技只需支付一次，研究完成后全阵营生效。本表按研究建筑分组。','');
for(const k of schools){
 rows.push('### '+catalogue[k].title,'');
 const data=topics.filter(t=>t.kind===k).map(t=>[t.title,ages[t.age],t.requires?byId.get(t.requires).title:'—',price(t.cost),t.time+' 秒',t.effect]);
 table(['研究','时代','前置','费用','用时','效果'],data)
}
writeFileSync('兵种与科技.md',rows.join('\n'));
console.log(kinds.length,'buildings,',allRoles.length,'units,',common.length,'building upgrades,',promotions.length,'unit promotions,',topics.length,'specialized topics exported')
