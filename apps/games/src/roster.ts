import type {Goods,Kind,Site} from './settlement';
import {baseline,discoveries,researchCost} from './progression';

export const groups={civil:'经济',foot:'步兵',ranged:'远程',horse:'骑兵',engine:'攻城',support:'辅助',navy:'船只'};
export type Family=keyof typeof groups;
type Profile={
 title:string;kind:Kind;family:Family;age:number;cost:Goods;time:number;hp:number;
 speed:number;power:number;reach:number;interval:number;bonus:Family[];description:string;
 color:number;tiers:string[];structure:number;
};
function unit(title:string,kind:Kind,family:Family,age:number,cost:Goods,time:number,hp:number,
 speed:number,power:number,reach:number,interval:number,bonus:Family[],description:string,color:number,tiers:string[]=[],structure=.55):Profile{
 return {title,kind,family,age,cost,time,hp,speed,power,reach,interval,bonus,description,color,tiers,structure}
}
// These are distinct trainable types. A promotion never creates a second population slot.
export const roles={
 worker:unit('农民','hall','civil',1,[40,0,0,0],8,40,2.74,0,0,1,[],'采集陆地资源，建造和维修',0x466797),
 artisan:unit('营造师','hall','civil',2,[50,25,0,0],11,52,2.9,0,0,1,[],'只做营建和维修，效率高于农民',0x915338,['工匠长','王室营造师']),
 porter:unit('驮运工','hall','civil',2,[50,15,0,0],10,55,3,0,0,1,[],'专采木材与矿石，双倍负重',0x806543,['驮运领班','行会驮运工']),
 merchant:unit('商队','market','civil',2,[35,55,0,0],14,70,3.3,0,0,1,[],'往返集市与城镇中心赚取黄金，右击指定端点',0xb36c2f,['远行商队','皇家商队']),

 fishing:unit('渔船','dock','navy',1,[0,65,0,0],15,62,3.6,0,0,1,[],'出港自动捕鱼并回港交付，也可右击鱼群指定渔场',0x358f85),
 transport:unit('运输船','dock','navy',1,[0,95,0,0],19,118,4.5,0,0,1,[],'可运 10 人，靠岸后选陆军右击登船，右击目标海岸登陆',0x57688f),
 trader:unit('贸易船','dock','navy',2,[0,80,25,0],17,90,4.35,0,0,1,[],'往返两座己方船坞赚取黄金，右击船坞改换航线',0xba7540),
 galley:unit('箭船','dock','navy',2,[0,90,30,0],21,112,3.98,10,7,1.55,['navy'],'自动攻击敌船和近岸目标，可在船坞研究战船升级',0x395994,[],1.2),

 guard:unit('城镇卫兵','barracks','foot',1,[45,0,15,0],10,75,2.74,10,1.53,.97,['horse'],'经济实用，能对付骑兵',0x295889,[],1),
 warden:unit('长枪兵','barracks','foot',2,[45,25,0,0],11,92,2.55,9,1.85,1.1,['horse'],'无需黄金，对骑兵额外加成',0x2b6a66,['长矛卫士','重戟卫士'],.72),
 runner:unit('山地步兵','barracks','foot',2,[40,15,0,0],8,56,3.85,8,1.52,.82,['engine','support'],'行动迅速，擅长对付攻城与辅助单位',0x7a5131,['山地勇士','山地先锋'],.86),
 bulwark:unit('重装步兵','barracks','foot',3,[65,0,30,0],15,140,2.18,13,1.58,1.22,['foot'],'耐久出色，受到的远程伤害降低',0x4f5969,['铁卫军'],1.1),
 elite:unit('城堡亲卫','castle','foot',3,[65,0,35,0],15,125,2.74,15,1.7,.97,['foot'],'城堡卫队，擅长步兵对抗',0x203a58,[],1),

 ranger:unit('游弓手','range','ranged',2,[30,35,10,0],11,48,2.74,7,5.8,.97,['foot'],'基础远程单位，擅长对付步兵',0x40613b),
 skirm:unit('投矛手','range','ranged',2,[35,35,0,0],10,62,3.1,6,5.3,.94,['ranged'],'无需黄金，远程对抗有优势',0x8b6633,['林地哨兵','王林哨兵']),
 marksman:unit('高地射手','range','ranged',3,[40,35,25,0],14,53,2.48,11,6.8,1.36,['horse'],'射程较远，对骑兵有优势',0x256773,['高地神射手']),
 longwatch:unit('王廷射手','range','ranged',4,[50,45,40,0],18,64,2.35,15,8,1.62,['foot','support'],'远程单位中射程最远，适合驻守',0x51417c,['御前射手']),

 scout:unit('侦察骑兵','stable','horse',2,[65,0,25,0],13,100,5.35,8,1.8,.97,['ranged'],'视野广，适合探路',0x315e95),
 courser:unit('轻骑兵','stable','horse',2,[75,0,0,0],12,82,5.65,8,1.7,.85,['support','engine'],'速度最快，训练无需黄金',0x997048,['驿骑卫队','御前轻骑']),
 knight:unit('重骑兵','stable','horse',3,[80,0,55,0],18,158,4.05,16,1.86,1.17,['ranged'],'生命较高，擅长对付远程单位',0x455374,['金甲骑士']),
 outrider:unit('草原游骑','stable','horse',3,[55,35,25,0],16,83,4.8,9,5,1.12,['foot'],'可在远处交战的骑兵',0x396858,['草原骁骑']),
 royal:unit('王家骑卫','castle','horse',4,[110,0,75,0],22,210,3.65,19,1.93,1.25,['horse'],'重装骑兵，适合骑兵对抗',0x733743,['王冠骑卫'],.95),

 siege:unit('攻城车','workshop','engine',3,[0,90,40,0],20,180,1.65,4,2.3,1.65,[],'基础攻城单位，对建筑有额外伤害',0x245087,[],8),
 tower:unit('瞭望楼车','workshop','engine',3,[0,115,40,0],19,155,1.88,9,6.3,1.52,['ranged'],'移动视野，能远程支援',0x37766d,['高塔楼车'],2),
 breaker:unit('破阵车','workshop','engine',3,[0,125,65,0],23,125,1.92,12,5.8,2.12,['foot'],'命中单位时波及附近最多三名敌军',0x865239,['重型破阵车'],1.6),
 colossus:unit('御城巨车','workshop','engine',4,[0,180,110,0],28,250,1.27,8,8.6,2.55,[],'攻城距离最远，需要友军提供视野',0x493a72,['帝国巨车'],6),

 healer:unit('修士','monastery','support',3,[0,0,65,0],14,45,2.74,0,5,1,[],'自动治疗附近的受伤人员，右击友军可跟随',0xe6d3a6),
 cantor:unit('颂歌使','monastery','support',3,[30,0,75,0],16,60,2.65,0,5.5,1,[],'附近友军减伤，效果不叠加。右击友军可跟随',0x824750,['圣堂颂歌使'])
};
export type Role=keyof typeof roles;
export const allRoles=Object.keys(roles) as Role[];
export const trainer=Object.fromEntries(allRoles.map(r=>[r,roles[r].kind])) as Record<Role,Kind>;
export const roster=(k:Site['kind'])=>allRoles.find(r=>trainer[r]===k);
export const available=(k:Site['kind'],age:number)=>allRoles.filter(r=>trainer[r]===k&&roles[r].age<=age);
export const mounted=(r:Role)=>roles[r].family==='horse';
export const wheeled=(r:Role)=>roles[r].family==='engine'||r==='merchant';
export const builder=(r:Role)=>r==='worker'||r==='artisan';
export const vessel=(r:Role)=>roles[r].family==='navy';
export const civilian=(r:Role)=>roles[r].family==='civil'||vessel(r)&&r!=='galley';
export const primary=(r:Role)=>!vessel(r)&&r!=='worker'&&!roles[r].tiers.length;
export const tierNames=(r:Role):string[]=>{
 if(!primary(r))return roles[r].tiers;
 if(r==='healer')return ['医师修士','济世修士'];
 return discoveries[trainer[r] as Exclude<Kind,'hall'>].filter(Boolean)
};
// Warship ranks come from shared dock research, not an additional unit purchase.
export const rankNames=(r:Role)=>r==='galley'?['中型战船','重型战船']:tierNames(r);
export const roleTitle=(r:Role,n:number)=>rankNames(r)[n-1]||roles[r].title;
export const tierAge=(r:Role,n:number)=>primary(r)?baseline(trainer[r])+n:Math.min(4,roles[r].age+n);
export function nextTier(r:Role,n:number){
 if(n>=tierNames(r).length)return;
 const age=tierAge(r,n+1);
 const plan=primary(r)?researchCost(trainer[r],age-1):{
   cost:[0,30+age*10,15*(age-1)+n*10,0] as Goods,time:age*4
 };
 return {...plan,age,title:roleTitle(r,n+1)}
}
export function bonusAgainst(r:Role,f:Family){
 return roles[r].bonus.includes(f)?r==='warden'?2.35:1.65:1
}
export function effect(r:Role,n:number){
 if(r==='artisan')return '营建与维修速度 ×'+(1.75+.25*n);
 if(r==='merchant')return '每次收益 +'+(n*3)+' 黄金';
 if(r==='porter')return '负重加成 +'+(100+25*n)+'%';
 if(r==='healer')return '每次恢复 '+(8+4*n)+' 生命';
 if(r==='cantor')return '友军减伤 '+(15+5*n)+'%';
 return '攻击 +'+(2*n)+' · 生命 +'+(12*n)+' · 训练 −'+(2*n)+' 秒'
}
