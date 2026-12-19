import {baseline,benefit,discovery,requiredAge,researchCost,researchHomes,maxAge} from './progression';
export {specialized} from './progression';
import type {Goods,Kind} from './settlement';
import type {Family} from './roster';

export const schools=['academy','smith','hall','mill','lumber','quarry','dock','castle'] as const;
export type School=typeof schools[number];
export function isSchool(k:string):k is School{return schools.some(id=>id===k)}
export type Topic={id:string;kind:School;line:string;age:number;title:string;effect:string;cost:Goods;time:number;requires?:string;subject?:Kind;level?:number};
type Entry=[title:string,effect:string,cost:Goods];
export const topics:Topic[]=[];
export const branches=new Map<School,Topic[][]>();
function chain(kind:School,code:string,line:string,age:number,...items:Entry[]){
 const row:Topic[]=[];
 for(const [i,[title,effect,cost]] of items.entries()){
   const n=age+i;
   const topic={id:code+(i+1),kind,line,age:n,title,effect,cost,time:4*n,requires:row.at(-1)?.id};
   topics.push(topic);row.push(topic);
 }
 if(!branches.has(kind))branches.set(kind,[]);
 branches.get(kind)!.push(row)
}

chain('academy','masonry','建筑',3,
 ['砖石建筑学','建筑耐久 +10%（农田、墙和城门除外）',[0,105,0,55]],
 ['拱顶建筑学','建筑耐久加成提高到 25%（农田、墙和城门除外）',[0,160,75,85]]);
chain('academy','works','营造',3,
 ['工地起重机','村民施工速度 +25%',[70,100,35,0]],
 ['工匠行会','每份木材修复 18 点耐久，原为 12 点',[100,130,55,0]]);
chain('academy','watch','城防',3,
 ['城防测绘','哨站与城堡视野 +3',[0,65,60,25]],
 ['城垛增援','每名驻军为防御建筑额外增加 2 点攻击',[0,95,70,75]]);
chain('academy','aim','远程',3,
 ['弹道学','远程部队对移动人员额外造成 2 点伤害',[0,120,65,0]],
 ['精密测距','远程部队射程 +1（含草原游骑）',[0,160,110,0]]);
chain('academy','siege','攻城',3,
 ['化学','攻城单位攻击 +2',[115,0,95,0]],
 ['攻城工程学','攻城单位对建筑伤害 +20%',[0,145,130,0]]);

export const smithFamilies=['foot','horse','ranged'] as const;
const titles={foot:'步兵',horse:'骑兵',ranged:'远程步兵'};
for(const family of smithFamilies){
 for(const stat of ['Attack','Armor']){
   const attack=stat==='Attack',name=titles[family]+((globalThis as any).__rcEnglish?' ':'');
   const line=name+(attack?'攻击':'防护');
   const tiers=[1,2,3].map((i):Entry=>[
     line+' '+['','Ⅰ','Ⅱ','Ⅲ'][i],
     name+(attack?'攻击 +1':'近防、远防各 +1')+' · 累计 +'+i,
     [40*i,attack?25*i:0,25*i,attack?0:15*i]
   ]);
   chain('smith',family+stat,line,2,...tiers)
 }
}
chain('hall','haul','运输',2,
 ['驮运术','村民负重由 10 提至 14',[70,45,0,0]],
 ['车马运输','村民负重提高到 18',[120,95,40,0]]);
chain('mill','crop','农耕',2,
 ['畜力耕种','农田采集速度 +20%',[65,55,0,0]],
 ['分区轮耕','单人补种耗时从 7 秒缩短至 4 秒',[100,95,0,0]]);
chain('lumber','logging','林业',2,
 ['林地整备','伐木速度 +20%',[60,35,0,0]],
 ['林道运输','伐木速度加成提高到 40%',[95,65,35,0]]);
chain('quarry','gold','金矿',2,
 ['淘金法','采金速度 +20%',[70,45,0,0]],
 ['矿道排水','采金速度加成提高到 40%',[105,85,0,30]]);
chain('quarry','stone','石矿',2,
 ['采石法','采石速度 +20%',[60,50,0,0]],
 ['石料分拣','采石速度加成提高到 40%',[90,95,20,0]]);
chain('hall','loom','防护',1,['织布','村民生命 +15，近防 +1，远防 +2',[0,0,45,0]]);
chain('hall','sight','瞭望',2,['城镇瞭望','建筑视野 +3',[65,0,25,0]],['城镇巡逻','建筑视野加成提高到 +6',[100,0,55,0]]);
chain('dock','fish','捕捞',1,['钓线','捕鱼速度 +10%，载鱼量 +5',[40,45,0,0]],['刺网','捕鱼速度累计 +20%，载鱼量累计 +10',[70,70,0,0]]);
chain('dock','fleet','战船',3,['中型战船','箭船攻击 +2、射程 +1、生命 +12',[0,110,60,0]],['重型战船','箭船累计攻击 +4、射程 +2、生命 +24',[0,160,105,0]]);
chain('dock','flame','喷火',3,['喷火船','喷火筏攻击 +2、生命 +12、基础建造 34 秒',[0,98,75,0]],['重型喷火船','喷火筏累计攻击 +4、生命 +24、基础建造 32 秒',[0,150,115,0]]);
chain('dock','blast','爆破',3,['爆破船','爆破筏攻击 +2、生命 +12、爆炸半径 +0.5、基础建造 29 秒',[0,85,60,0]],['重型爆破船','爆破筏累计攻击 +4、生命 +24、爆炸半径 +1、基础建造 27 秒',[0,130,90,0]]);
chain('dock','ordnance','舰炮',4,['重型炮船','炮船攻击 +2、生命 +12、射程 +1、爆炸半径 +0.5、基础建造 48 秒',[0,195,145,0]]);
chain('dock','hull','船体',3,['修船厂','所有船只远防 +1',[70,80,0,0]],['干船坞','船只远防加成提高到 +2',[110,95,55,0]]);
chain('dock','shipwright','造船',4,['造船匠','造船速度 +50%，新订单木材费用降低 20%',[120,0,90,0]]);
// Keep the original subject levels, costs and effects for existing towns.
// watch1/2 already identify garrison and vision studies.
export const subjectId=(subject:Kind,level:number)=>(subject==='watch'?'tower':subject)+level;
const subjects={field:'农田',house:'住宅',watch:'哨塔',wall:'石墙',gate:'城门',palisade:'木墙',monument:'纪念堂'};
for(const subject of Object.keys(researchHomes) as (keyof typeof researchHomes)[]){
 const kind=researchHomes[subject],row:Topic[]=[];
 for(let level=baseline(subject)+1;level<=maxAge;level++){
   const t:Topic={id:subjectId(subject,level),kind,subject,level,line:subjects[subject],
     age:Math.max(level,requiredAge(kind)),title:discovery(subject,level),
     effect:benefit(subject,level),requires:row.at(-1)?.id,...researchCost(subject,level-1)};
   topics.push(t);row.push(t)
 }
 if(!branches.has(kind))branches.set(kind,[]);
 branches.get(kind)!.push(row)
}
export const byId=new Map(topics.map(t=>[t.id,t]));
export const grade=(known:Set<string>,line:string)=>known.has(line+'3')?3:known.has(line+'2')?2:known.has(line+'1')?1:0;
export const forgeGrade=(known:Set<string>,family:Family,defense=false)=>grade(known,family+(defense?'Armor':'Attack'));
export function gathering(known:Set<string>,kind:string){
 switch(kind){
   case 'field':return known.has('crop1')?1.2:1;
   case 'tree':return 1+.2*grade(known,'logging');
   case 'gold':return 1+.2*grade(known,'gold');
   case 'rock':return 1+.2*grade(known,'stone');
   default:return 1
 }
}
export function durability(known:Set<string>,kind:Kind){
 if(kind==='field'||kind==='wall'||kind==='palisade'||kind==='gate')return 1;
 return known.has('masonry2')?1.25:known.has('masonry1')?1.1:1
}
