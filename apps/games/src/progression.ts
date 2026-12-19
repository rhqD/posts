import {feePercent} from './market';
// The subject receives the benefit. Only its research building takes orders.
export const researchHomes={field:'mill',house:'hall',watch:'academy',wall:'academy',gate:'academy',palisade:'academy',monument:'castle'} as const;
export const researchHome=(k:string)=>researchHomes[k as keyof typeof researchHomes];
export const specialized=(k:string)=>k==='academy'||k==='smith'||k==='dock';
import type {Goods,Kind,Site} from './settlement';

export const ranks=['','Ⅰ','Ⅱ','Ⅲ','Ⅳ'];
export const ages=['','拓荒时代','封建时代','城堡时代','帝国时代'];
export const maxAge=ages.length-1;
export const unlocks=['','基础建造与卫兵','集市、射手营、马厩、铁匠铺与石城防','大学、城堡、修道院与工坊','帝国纪念堂与最高阶科技'];
export const prerequisites:Partial<Record<Kind,Kind>>={market:'mill',stable:'barracks',range:'barracks',workshop:'smith'};
const gates:Partial<Record<Kind,number>>={market:2,range:2,stable:2,smith:2,wall:2,gate:2,academy:3,castle:3,monastery:3,workshop:3,monument:4};
export const requiredAge=(k:Kind)=>gates[k]||1;
export const baseline=(k:Kind)=>Math.max(1,requiredAge(k)-1);
export const discoveries:Record<Exclude<Kind,'hall'>,string[]>={
 dock:[],
 house:['木构加层','砖石民居','城市规划'],
 field:['轮作法','水渠灌溉','精耕法'],
 mill:['谷物烘干','水力碾磨','粮仓统筹'],
 lumber:['林场分区','水力锯木','木材转运'],
 quarry:['矿石筛选','深井开采','矿业行会'],
 barracks:['常备卫兵','精锐卫兵','帝国卫兵'],
 market:['标准衡器','商队契约','统一币制'],
 academy:['','驮运术','车马运输'],
 palisade:['硬木围栏','双层围栏','边境壁垒'],watch:['守夜人','烽火信号','边境巡卫'],
 range:['林地游弓手','城防弩手','王廷劲弩手'],stable:['巡境骑兵','扈从骑兵','王廷骑兵'],
 smith:['行会锻造','精工锻造','皇家工艺'],wall:['石灰砂浆','城垣加固','巨石城垣'],gate:['门楼','双重门楼','王城门楼'],
 castle:['','领主亲卫','王廷亲卫'],monastery:['','医术','济世术'],workshop:['','重型破阵车','御制破阵车'],
 monument:['','','万邦朝会']
};
export function discovery(kind:Kind,level:number){
 return kind==='hall'?ages[level]:discoveries[kind][level-2]
}
export const capacityPerWorker=(level:number)=>10+Math.max(0,level-2)*4;
export type Plan={cost:Goods,time:number};
export type Project=Plan & {elapsed:number};
const advances:Plan[]=[
 {cost:[200,0,0,0],time:130},
 {cost:[360,0,100,0],time:160},
 {cost:[600,0,200,100],time:190}
];
const improvements:Record<Exclude<Kind,'hall'>,Goods>={
 dock:[0,0,0,0],house:[0,25,0,0], field:[0,30,0,0], barracks:[0,45,15,0],
 mill:[0,35,0,0], lumber:[0,30,0,0], quarry:[0,35,0,0],
 market:[0,35,10,0],academy:[0,45,35,0],palisade:[0,20,0,0],watch:[0,30,10,0],range:[0,45,20,0],stable:[0,40,30,0],
 smith:[0,60,40,0],wall:[0,25,5,0],gate:[0,25,10,0],castle:[0,60,40,0],monastery:[0,30,35,0],workshop:[0,60,25,0],monument:[0,120,90,0]
};

export function researchCost(k:Kind,n:number):Plan{
 if(k==='hall')return advances[n-1];
 const base=improvements[k];
 return {cost:[0,base[1]+15*(n-1),base[2]+10*(n-1),15*(n-1)],time:4+4*n}
}
export function upgradePlan(s:Site):Plan|undefined{
 if(!s.building||s.removed||s.progress<1||s.level>=maxAge||specialized(s.kind)||researchHome(s.kind))return;
 return researchCost(s.kind as Kind,s.level)
}
export const qualifiers:Kind[][]=[[],['lumber','quarry','mill','dock','barracks'],['range','stable','smith','market'],['academy','workshop','monastery']];
export const ageNeeds=['初始城镇中心','伐木场、采矿场、磨坊、船坞、兵营任选两种','射手营、马厩、铁匠铺、集市任选两种','一座城堡，或大学、工坊、修道院任选两种'];
export function requirement(age:number,buildings:Site[]){
 const complete=buildings.filter(b=>!b.removed&&b.progress===1&&b.kind!=='hall');
 const has=(kind:Kind)=>complete.some(b=>b.kind===kind);
 if(age===3&&has('castle'))return '';
 const count=qualifiers[age]?.filter(has).length??2;
 return count>=2?'':ageNeeds[age]+'（'+count+'/2）'
}
export const housing=(kind:Site['kind'],level:number)=>
 kind==='hall'?8+2*(level-1):kind==='house'?5+2*(level-1):0;
export const villagerSeconds=25;
export const yieldPerHarvest=(level:number)=>150+50*(level-1);
export const depotBonus=(kind:Site['kind'],level:number)=>
 kind==='lumber'||kind==='quarry'||kind==='mill'?level-1:0;
export function benefit(kind:Site['kind'],level:number){
 switch(kind){
   case 'dock':return '岸边建造 · 造船、收鱼与海事研究';
   case 'hall':return '人口 +'+housing(kind,level)+' · 村民 '+villagerSeconds+' 秒/人';
   case 'house':return '人口上限 +'+housing(kind,level);
   case 'barracks':case 'range':case 'stable':case 'castle':case 'workshop':{
     const n=level-baseline(kind);
     const unit={barracks:'卫兵',range:'游弓手',stable:'骑兵',castle:'亲卫',workshop:'破阵车'}[kind];
     return (kind==='castle'?'城防 · ':'')+unit+(n?' 攻击 +'+n*2+' · 生命 +'+n*12:'训练与进阶')
   }
   case 'smith':return '分兵种研究攻击、近防与远防';
   case 'palisade':case 'wall':case 'gate':return (kind==='gate'?'城门防护':'阻挡通行')+' · 耐久 +'+(level-1)*25+'%';
   case 'watch':return '自动警戒 · 视野 '+(13+level*2)+' · 可驻军';
   case 'monastery':return '修士每次恢复 '+(8+(level-2)*4)+' 生命';
   case 'monument':return '每 10 秒获得 '+(level===4?35:15)+' 黄金';
   case 'field':return '每块田每轮产 '+yieldPerHarvest(level)+' 食物';
   case 'market':return '市场手续费 '+feePercent(level)+'%';
   case 'academy':return '研究建筑、营造、城防、远程与攻城科技';
   default:{
     const goods=kind==='lumber'?'木材':kind==='quarry'?'黄金与石材':'食物';
     return level===1?'就近存放'+goods:goods+'入库 +'+depotBonus(kind,level)*10+'%'
   }
 }
}
