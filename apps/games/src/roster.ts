import {packs,textOf,Pack} from './civilizations';
import type {Goods,Kind,Site} from './settlement';
import {baseline,discoveries,researchCost,villagerSeconds} from './progression';

// The simulation advances at 20 fixed steps per game second.
export const trebuchetSeconds=11,trebuchetTicks=trebuchetSeconds*20,trebuchetMinRange=4;
export const groups={civil:'经济',foot:'步兵',ranged:'远程',horse:'骑兵',engine:'攻城',support:'辅助',navy:'船只'};
export type Family=keyof typeof groups;
type Profile={
 model?:Pack['unique']['model'];civilization?:string;title:string;kind:Kind;family:Family;age:number;cost:Goods;time:number;rankTimes?:number[];hp:number;
 speed:number;power:number;reach:number;interval:number;bonus:Family[];description:string;
 color:number;tiers:string[];structure:number;
};
function unit(title:string,kind:Kind,family:Family,age:number,cost:Goods,seconds:number|number[],hp:number,
 speed:number,power:number,reach:number,interval:number,bonus:Family[],description:string,color:number,tiers:string[]=[],structure=.55):Profile{
 // A scalar applies at every rank. Arrays start with the unpromoted unit.
 const rankTimes=Array.isArray(seconds)?seconds:undefined;
 const time=typeof seconds==='number'?seconds:seconds[0];
 return {title,kind,family,age,cost,time,rankTimes,hp,speed,power,reach,interval,bonus,description,color,tiers,structure}
}
function signature(pack:Pack):Profile{
 const v=pack.unique,t=textOf(pack);
 return {...unit(t.unit,'castle',v.family,3,v.cost as Goods,v.time,v.hp,v.speed,v.power,v.reach,
   v.interval,v.bonus,t.detail,parseInt(pack.color.slice(1),16),[],v.structure),civilization:pack.id,model:v.model}
}
// Keep the built-in union checked without listing mod IDs in TypeScript.
export type SignatureId=string & {readonly __signature:unique symbol};
export function unitEntries<T>(value:(pack:Pack)=>T){
 return Object.fromEntries(packs.map(p=>[p.unique.id,value(p)])) as Record<SignatureId,T>
}
// These are distinct trainable types. A promotion never creates a second population slot.
export const roles={
 // Combat and animation profile only. Wildlife has no production or technology line.
 wolf:unit('野狼','hall','foot',1,[0,0,0,0],0,25,3.6,5,1.28,1,[],'靠近会遭到攻击，派兵护送村民',0x847661),
 worker:unit('村民','hall','civil',1,[40,0,0,0],villagerSeconds,40,2.74,0,0,1,[],'采集陆地资源，建造和维修',0x466797),
 merchant:unit('商队','market','civil',2,[35,55,0,0],51,70,3.3,0,0,1,[],'往返集市与城镇中心赚取黄金，右击指定端点',0xb36c2f,['远行商队','皇家商队']),

 fishing:unit('渔船','dock','navy',1,[0,65,0,0],40,62,3.6,0,0,1,[],'出港自动捕鱼并回港交付，也可右击鱼群指定渔场',0x358f85),
 transport:unit('运输船','dock','navy',1,[0,95,0,0],46,118,4.5,0,0,1,[],'可运 10 人，靠岸后选陆军右击登船，右击目标海岸登陆',0x57688f),
 trader:unit('贸易船','dock','navy',2,[0,80,25,0],36,90,4.35,0,0,1,[],'往返两座己方船坞赚取黄金，右击船坞改换航线',0xba7540),
 galley:unit('箭船','dock','navy',2,[0,90,30,0],[45,27,27],112,3.98,10,7,1.55,['navy'],'自动攻击敌船和近岸目标，可在船坞研究战船升级',0x395994,[],1.2),

 fireship:unit('喷火筏','dock','navy',2,[0,82,42,0],[38,34,32],126,4.6,6,5.65,.5,[],'近距离连续喷射火焰，克制箭船，提防爆破船',0xd26028,[],.65),
 demolition:unit('爆破筏','dock','navy',2,[0,62,38,0],[31,29,27],58,5.25,135,1.9,1,[],'接近后自爆，重创周围敌船，尤其克制喷火船。待命时只主动引爆敌方战船',0xa74329,[],1.05),
 cannonship:unit('炮船','dock','navy',4,[0,168,96,0],[54,48],114,3.12,28,12,4,[],'远距炮击海岸建筑，炮弹落地时造成范围伤害。移动可躲避，需战船护航',0x484e57,[],5.5),
 guard:unit('城镇卫兵','barracks','foot',1,[45,0,15,0],21,75,2.74,10,1.53,.97,['horse'],'经济实用，能对付骑兵',0x295889,[],1),
 warden:unit('长枪兵','barracks','foot',2,[45,25,0,0],22,92,2.55,9,1.85,1.1,['horse'],'无需黄金，对骑兵额外加成',0x2b6a66,['长矛卫士','重戟卫士'],.72),
 runner:unit('山地步兵','barracks','foot',2,[40,15,0,0],[46,35,20],56,3.85,8,1.52,.82,['engine','support'],'行动迅速，擅长对付攻城与辅助单位',0x7a5131,['山地勇士','山地先锋'],.86),
 bulwark:unit('重装步兵','barracks','foot',3,[65,0,30,0],13,140,2.18,13,1.58,1.22,['foot'],'耐久出色，受到的远程伤害降低',0x4f5969,['铁卫军'],1.1),
 elite:unit('城堡亲卫','castle','foot',3,[65,0,35,0],12,125,2.74,15,1.7,.97,['foot'],'城堡卫队，擅长步兵对抗',0x203a58,[],1),

 ranger:unit('游弓手','range','ranged',2,[30,35,10,0],[35,35,27,27],48,2.74,7,5.8,.97,['foot'],'基础远程单位，擅长对付步兵',0x40613b),
 skirm:unit('投矛手','range','ranged',2,[35,35,0,0],[26,22,22],62,3.1,6,5.3,.94,['ranged'],'无需黄金，远程对抗有优势',0x8b6633,['林地哨兵','王林哨兵']),
 marksman:unit('高地射手','range','ranged',3,[40,35,25,0],14,53,2.48,11,6.8,1.36,['horse'],'射程较远，对骑兵有优势',0x256773,['高地神射手']),
 longwatch:unit('王廷射手','range','ranged',4,[50,45,40,0],18,64,2.35,15,8,1.62,['foot','support'],'远程单位中射程最远，适合驻守',0x51417c,['御前射手']),

 scout:unit('侦察骑兵','stable','horse',2,[65,0,25,0],30,100,5.35,8,1.8,.97,['ranged'],'视野广，适合探路',0x315e95),
 courser:unit('轻骑兵','stable','horse',2,[75,0,0,0],30,82,5.65,8,1.7,.85,['support','engine'],'速度最快，训练无需黄金',0x997048,['驿骑卫队','御前轻骑']),
 knight:unit('重骑兵','stable','horse',3,[80,0,55,0],30,158,4.05,16,1.86,1.17,['ranged'],'生命较高，擅长对付远程单位',0x455374,['金甲骑士']),
 outrider:unit('草原游骑','stable','horse',3,[55,35,25,0],[37,30],83,4.8,9,5,1.12,['foot'],'可在远处交战的骑兵',0x396858,['草原骁骑']),
 royal:unit('王家骑卫','castle','horse',4,[110,0,75,0],22,210,3.65,19,1.93,1.25,['horse'],'重装骑兵，适合骑兵对抗',0x733743,['王冠骑卫'],.95),

 // Keep the role keys stable for existing saves, AI scripts and MCP orders.
 siege:unit('破阵车','workshop','engine',3,[0,90,40,0],36,180,1.65,4,.95,3.5,[],'近战冲车，可驻 4 名步兵。每人移速 +10%，对建筑伤害 +15%',0x245087,[],24),
 tower:unit('瞭望楼车','workshop','engine',3,[0,115,40,0],36,155,1.88,9,6.3,1.52,['ranged'],'移动视野，能远程支援',0x37766d,['高塔楼车'],2),
 breaker:unit('轻型投石车','workshop','engine',3,[0,125,65,0],46,125,1.92,12,5.8,2.12,['foot'],'命中单位时波及附近最多三名敌军',0x865239,['重型投石车'],1.6),
 colossus:unit('御城巨车','workshop','engine',4,[0,180,110,0],50,250,1.27,8,8.6,2.55,[],'远距离攻城，需要友军提供视野',0x493a72,['帝国巨车'],6),

 ballista:unit('弩炮','workshop','engine',3,[0,115,55,0],32,92,1.85,17,8,3,['foot'],'射程 2 至 8，重弩贯穿直线上的敌军，最多命中 5 人',0x946432,['重型弩炮'],.8),
 siegetower:unit('攻城塔','workshop','engine',3,[0,140,50,0],38,205,1.7,0,1,1,[],'可载 6 名步兵或步射手。右击敌方完工墙段，架桥 2 秒后翻墙',0x754a2a),
 petard:unit('爆破兵','castle','foot',3,[70,0,35,0],24,58,3.1,30,1,1,[],'仅按指定命令贴近敌方建筑自爆，重创墙门并波及附近敌人',0xb24429,[],12),
 trebuchet:unit('巨型投石机','castle','engine',4,[0,200,200,0],50,160,1.14,16,16,10,[],'远程攻城，展开和收起各需 11 秒。每 10 秒发射一轮，无法攻击近身目标',0x825125,[],12.5),
 ...unitEntries(signature),

 healer:unit('修士','monastery','support',3,[0,0,65,0],51,45,2.74,0,5,1,[],'自动治疗附近的受伤人员，右击友军可跟随',0xe6d3a6),
 cantor:unit('颂歌使','monastery','support',3,[30,0,75,0],51,60,2.65,0,5.5,1,[],'附近友军减伤，效果不叠加。右击友军可跟随',0x824750,['圣堂颂歌使'])
};
export type Role=keyof typeof roles;
export const allRoles=Object.keys(roles).filter(k=>k!=='wolf') as Role[];
export const trainer=Object.fromEntries(allRoles.map(r=>[r,roles[r].kind])) as Record<Role,Kind>;
export const roster=(k:Site['kind'])=>allRoles.find(r=>trainer[r]===k);
export const belongs=(r:Role,id?:string)=>r!=='wolf'&&Object.prototype.hasOwnProperty.call(roles,r)&&(!roles[r].civilization||roles[r].civilization===id);
export const available=(k:Site['kind'],age:number,id?:string)=>allRoles.filter(r=>trainer[r]===k&&roles[r].age<=age&&belongs(r,id));
export const mounted=(r:Role)=>roles[r].family==='horse';
export const wheeled=(r:Role)=>roles[r].family==='engine'||r==='merchant';
export const builder=(r:Role)=>r==='worker';
export const vessel=(r:Role)=>roles[r].family==='navy';
export const warship=(r:Role)=>vessel(r)&&roles[r].power>0;
export const civilian=(r:Role)=>roles[r].family==='civil'||vessel(r)&&!warship(r);
export const blastRadius=(r:Role,rank=0)=>r==='demolition'?3.6+rank*.5:r==='cannonship'?1.65+rank*.5:r==='petard'?petardRadius:0;
export const fleetLine=(r:Role)=>r==='galley'?'fleet':r==='fireship'?'flame':r==='demolition'?'blast':r==='cannonship'?'ordnance':'';
export const navalCounter=(r:Role)=>r==='galley'?'demolition':r==='fireship'?'galley':r==='demolition'?'fireship':undefined;
export function matchup(r:Role,other:Role){
 if(navalCounter(r)===other)return r==='galley'?3.1:r==='fireship'?1.9:1.25;
 if(r==='demolition'&&other==='galley')return .55;
 if(r==='demolition'&&!vessel(other))return .35;
 return bonusAgainst(r,roles[other].family)
}
export function advantage(r:Role){
 const list=roles[r].bonus.map(f=>groups[f]+' ×'+bonusAgainst(r,f));
 const counter=navalCounter(r);
 if(counter)list.push(roles[counter].title+' ×'+matchup(r,counter));
 if(roles[r].structure>1)list.push('建筑 ×'+roles[r].structure);
 return list.join('、')
}
export const vehicle=(r:Role)=>r==='siege'||r==='siegetower';
export const seatsIn=(r:Role)=>r==='siege'?4:r==='siegetower'?6:r==='transport'?10:0;
export const canRide=(role:Role,carrier:Role)=>carrier==='transport'?!vessel(role):
 vehicle(carrier)&&(roles[role].family==='foot'||carrier==='siegetower'&&roles[role].family==='ranged');
export const bridgeSeconds=2,boltLimit=5,boltWidth=.63,boltMinRange=2,boltSecondary=.65,petardRadius=2.6;
export const ramSpeed=.1,ramDamage=.15;
export const primary=(r:Role)=>r!=='petard'&&r!=='siegetower'&&r!=='wolf'&&!vessel(r)&&r!=='worker'&&r!=='trebuchet'&&!roles[r].civilization&&!roles[r].tiers.length;
export const tierNames=(r:Role):string[]=>{
 if(!primary(r))return roles[r].tiers;
 if(r==='healer')return ['医师修士','济世修士'];
 return discoveries[trainer[r] as Exclude<Kind,'hall'>].filter(Boolean)
};
// Warship ranks come from shared dock research, not an additional unit purchase.
export const rankNames=(r:Role)=>r==='galley'?['中型战船','重型战船']:
 r==='fireship'?['喷火船','重型喷火船']:r==='demolition'?['爆破船','重型爆破船']:r==='cannonship'?['重型炮船']:tierNames(r);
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
export function trainingSeconds(r:Role,rank:number,shipwright=false){
 const spec=roles[r],seconds=spec.rankTimes?.[rank]??spec.time;
 return shipwright&&vessel(r)?Math.round(seconds/1.5*10)/10:seconds
}
export function effect(r:Role,n:number){
 if(r==='merchant')return '每次收益 +'+(n*3)+' 黄金';
 if(r==='healer')return '每次恢复 '+(8+4*n)+' 生命';
 if(r==='cantor')return '友军减伤 '+(15+5*n)+'%';
 const saved=roles[r].time-trainingSeconds(r,n);
 return '攻击 +'+(2*n)+' · 生命 +'+(12*n)+(saved?' · 训练 −'+saved+' 秒':'')
}
