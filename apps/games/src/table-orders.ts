import {formations,stances,Formation,Stance,Link,canRetreat} from './tactics'
import {controls,attack,Match} from './match';
import {isWolf} from './wildlife';
import {isWall,planned} from './walls';
import {snap} from './plots';
import {shieldHint,slopeHint} from './civilizations';
import {catalogue,resources,roster,names,isSource,canGather,label,dist,slots} from './settlement';
import type {Kind,Site,Source,Person,Point,Settlement,Mode} from './settlement';
import {type Role,canRide,seatsIn,vehicle,available,builder,civilian,vessel,primary,nextTier,roleTitle,roles,effect} from './roster';
import {canEngage,health,shieldLine,downhill,altitude} from './duel';
import {emblem} from './tech-art';
import {baseline,researchHome,ages,discovery,upgradePlan,benefit,unlocks} from './progression';
import {branches,isSchool,byId,type Topic} from './technology';
import type {Entity,Valley} from './valley';

import {combatInfo} from './recon'
function techImage(t:Topic){return emblem(t.id.replace(/\d+$/,''),Number(t.id.at(-1))-(t.subject?baseline(t.subject):0))}
export type Choice={title:string,image?:string,batch?:()=>void,info:string,outcome?:string,run:()=>void};
export type Target={point:Point,entity?:Entity};
const cost=(c:readonly number[])=>c.map((n,i)=>n?['食','木','金','石'][i]+n:'').filter(Boolean).join(' ');
const title=(e:Entity)=>('role'in e?roleTitle(e.role,e.rank||0):label(e));
const work=(s:Site)=>s.progress<1?'施工':s.kind==='field'&&!s.amount?'补种':s.damage?'维修':isSource(s)?resources[s.kind as Source].act:'移动';
const modes={defend:'区域防守',guard:'护卫',follow:'跟随',move:'移动',advance:'攻击移动',patrol:'巡逻',enter:'驻军'};
const buildings:Kind[]=['house','lumber','quarry','mill','field','barracks','dock','watch','palisade','market','range','stable','smith','wall','gate','hall','academy','castle','monastery','workshop','monument'];
type ModeKey=Mode|Link;

// XR owns its gestures and build preview. All changes go through the same
// simulation and selection as the desktop, including research and route checks.
export class TableOrders {
 private sim:Settlement;
 private observed=0;
 get spectator(){return this.w.duel instanceof Match&&this.w.duel.spectating?this.w.duel:undefined}
 private mode?:ModeKey;
 private project?:Kind;
 private movingCamp?:Site;
 private rotation=0;
 private page=0;
 private section:'main'|'build'|'tech'|'queue'|'talk'|'pacts'|'tactics'='main';
 private until=0;
 private feedback='';
 private problem='';
 private lineHint='';
 private visibleSite=(p:Point)=>!this.w.duel||this.w.duel.visible(p);
 private previousTell?:Settlement['tell'];
 constructor(private w:Valley,private locate:(p:Point)=>void,private next:()=>void,
  private leave:()=>void,private ping:(p:Point)=>void,private pause?:()=>void,private paused?:()=>boolean,
  private comms?:import('./comms').RoomComms){
   this.sim=w.sim
 }
 private get opponent(){return this.sim.players?'敌方':'红方'}
 get selected(){return this.w.selected}
 get party(){return this.sim.units.filter(u=>!u.shelter&&this.selected.has(u.id))}
 get aiming(){return !!(this.mode||this.project)}
 get building(){return this.project}
 get quickBuild(){
   return !!this.selected.size&&!this.aiming&&this.section==='main'&&!this.w.focus&&
     !this.spectator&&!this.ended&&!this.paused?.()&&
     this.sim.units.some(u=>this.selected.has(u.id)&&!u.shelter&&builder(u.role))
 }
 buildOptions(){
   return buildings.filter(k=>!this.sim.buildingBlocker(k)).map(kind=>{
     const b=catalogue[kind];
     return {kind,title:b.title,cost:cost(b.cost),missing:this.sim.short(b.cost)}
   })
 }
 chooseBuilding(k:Kind){
   if(this.ended||this.spectator||this.paused?.()||this.aiming||!this.party.some(u=>builder(u.role)))return;
   const why=this.sim.buildingBlocker(k)||this.sim.short(catalogue[k].cost);
   if(why){this.note(why);return}
   this.reset();this.project=k;this.until=0
 }
 get groundOnly(){return !!this.project&&this.project!=='gate'||this.mode==='move'||this.mode==='advance'||this.mode==='defend'||this.mode==='patrol'}
 get mapHint(){
   if(this.ended||this.paused?.()||performance.now()<this.until)return this.hint();
   if(this.project||this.mode==='enter'||this.mode==='guard'||this.mode==='follow')return '小地图 · 右扳机定位，请在战场上确认目标';
   return '小地图 · 右扳机点击或拖动定位'+(this.selected.size?' · A '+modes[this.mode||'move']:this.w.focus&&roster(this.w.focus.kind)?' · A 设置集结点':'')
 }
 private recipient?:number
 mapOrder(point:Point,append=false){
   if(this.project||this.mode==='enter'||this.mode==='guard'||this.mode==='follow'){this.note('请在战场上确认目标');return}
   this.direct({point},undefined,append)
 }
 get ended(){return !!this.w.duel?.winner}
 enter(){
   if(this.previousTell)return;
   if(this.comms)this.comms.onHeadset=text=>{this.note(text);this.until=performance.now()+5000};
   if(this.spectator)return;
   const tell=this.previousTell=this.sim.tell;
   this.sim.tell=text=>{tell(text);this.note(text.replace('按 G 集结军队','请集结军队'))};
   this.reset();this.until=0
 }
 exit(){
   this.reset();this.w.hover=undefined;
   if(this.comms)this.comms.onHeadset=undefined;
   if(this.previousTell){this.sim.tell=this.previousTell;this.previousTell=undefined}
 }
 note(text:string){
   this.feedback=text;this.until=performance.now()+2000
 }
 private reset(){
   this.mode=undefined;this.project=undefined;this.movingCamp=undefined;this.rotation=0;this.problem='';
   this.w.ghost.visible=false;this.recipient=undefined;this.page=0;this.section='main'
 }
 cancel(){
   if(!this.aiming&&this.section==='main'){this.selected.clear();this.w.focus=undefined}
   this.reset();this.until=0
 }
 select(e?:Entity,append=false){
   if(this.spectator){
     if(e?.owner!==undefined)this.observed=e.owner
     return
   }
   if(this.ended||e&&'kind'in e&&e.removed)return;
   if(e&&this.w.duel?.ally(e)){this.note('友方 · '+title(e));return}
   if(e?.enemy){this.note((isWolf(e)?'野生动物 · ':this.opponent)+title(e)+' · 生命 '+health(e)+' · 选己方部队后按 A 进攻');return}
   if(append&&(!e||'kind'in e))return;
   this.reset();this.until=0;
   if(!append)this.selected.clear();
   this.w.focus=undefined;
   if(e&&'role'in e){
     if(!e.shelter&&this.sim.units.includes(e))this.selected.add(e.id)
   }else if(e&&'kind'in e&&!e.removed)this.w.focus=e
 }
 box(units:Person[],append:boolean){
   if(this.spectator||this.ended)return;
   if(!append)this.selected.clear();
   this.reset();this.w.focus=undefined;
   for(const u of units)if(!u.enemy&&!u.shelter)this.selected.add(u.id);
   this.note(this.selected.size?'已选中 '+this.selected.size+' 个单位':'框内没有己方单位')
 }
 private group(list:Person[],center=false){
   if(!list.length){this.note('未找到可选单位');return}
   this.box(list,false);
   if(center)this.locate(list[0])
 }
 hover(target?:Target,start?:Point){
   this.lineHint='';
   this.w.hover=this.project?undefined:target?.entity;
   if(!this.project||!target){this.w.ghost.visible=false;return}
   if(start&&isWall(this.project)){
     const plan=this.sim.wallPlan(this.project,snap(start),snap(target.point),0,this.visibleSite);
     this.w.previewWall(plan);
     this.lineHint=plan.sites.length?'松开建造 '+plan.sites.length+' 段 · '+cost(plan.cost)+(plan.reason?' · 跳过 '+(plan.points.length-plan.sites.length)+' 段':plan.woods?' · 贴合林缘':plan.fitted?' · 自动接合':''):plan.reason;
     return
   }
   const plan=this.w.placement(this.project,target.point,this.rotation,target.entity,this.movingCamp);
   const suggested=this.w.preview(this.project,plan,this.movingCamp)
   if(isWall(this.project)&&plan.wallMask===0&&plan.reason==='与建筑或资源重叠')this.lineHint='从这里拖动接墙';
   if(!plan.reason&&plan.deferred)this.lineHint='到场核验，无法建造时退款';
   this.problem=plan.reason+(suggested?' · 青色虚线处可建':'')
 }
 direct({point:p,entity:e}:Target,start?:Point,append=false){
   if(this.spectator){this.select(e);this.locate(p);return}
   if(this.ended)return;
   if(this.paused?.()){this.note('请先继续游戏');return}
   const sim=this.sim,s=e&&'kind'in e?e:undefined,focus=this.w.focus;
   if(this.project){
     if(start&&isWall(this.project)){
       const k=this.project;
       const built=controls(sim).buildWall(k,snap(start),snap(p),0,this.party,append,this.visibleSite);
       if(built){if(!append)this.reset();this.note(typeof built==='boolean'?'已下达建墙指令':catalogue[k].title+'已规划 · '+built.length+' 段')}
       return
     }
     const k=this.project,{x,z,rotation,reason,deferred}=this.w.placement(k,p,this.rotation,e,this.movingCamp);
     if(reason){this.note(reason);return}
     const placed=this.movingCamp?controls(sim).relocate(this.movingCamp,x,z,rotation):controls(sim).build(k,x,z,rotation,this.party,append);
     if(placed){if(!append||!isWall(k))this.reset();this.note(catalogue[k].title+(deferred||isWall(k)?'已规划':'已开工'))}
     return
   }
   if(focus?.building&&!focus.removed&&focus.progress===1&&!focus.enemy&&roster(focus.kind)){
     const leader=e&&'role'in e&&sim.owns(e)&&vessel(e.role)===(focus.kind==='dock')?e:undefined
     controls(sim).setRally(focus,leader??p,leader)
     if(!leader)this.ping(p)
     this.note(leader?'集结旗跟随单位':'集结点已设置');return
   }
   const group=this.party;
   if(!group.length){this.note('先用右扳机选中己方单位');return}
   if(this.mode){
     const mode=this.mode;
     if(mode==='guard'||mode==='follow'){
       if(!e||!sim.linkPlan(group,mode,[e.id]).size){this.note('请在战场上确认目标');return}
       if(controls(sim).link(group,mode,[e.id])){this.reset();this.note('已下令 · '+modes[mode])}
       return
     }
     if(controls(sim).orders(group,p,mode==='enter'?s:undefined,mode,append)){this.ping(p);this.reset();this.note('已下令 · '+modes[mode])}
     return
   }
   if(e?.enemy){
     if(this.w.duel?.visible(e)&&attack(this.w.duel,group,e))this.note((this.actionFor(e)||'进攻')+' · '+title(e));
     return
   }
   if(e&&'role'in e&&seatsIn(e.role)&&group.some(u=>canRide(u.role,e.role))){
     if(controls(sim).board(group,e))this.note(vehicle(e.role)?'正在登车':'正在登船');return
   }
   if(e&&'role'in e&&group.every(u=>u.role==='healer'||u.role==='cantor')&&controls(sim).escort(group,e)){this.note('正在跟随');return}
   if(s&&isSource(s)){
     const gatherers=group.filter(u=>canGather(u,s));
     if(gatherers.length){
       if(controls(sim).orders(gatherers,s,s,'move',append))this.note(work(s)+' · '+label(s));
       return
     }
     if(s.kind==='fish'||group.some(u=>civilian(u.role))){
       this.note(s.kind==='fish'?'请选择渔船':'请选择能采集这种资源的村民');return
     }
   }
   if(s?.building&&s.damage&&!sim.stock[1]&&group.some(u=>builder(u.role))){this.note('维修需要木材');return}
   if(controls(sim).orders(group,p,s,'move',append)){
     if(!s)this.ping(p);
     this.note(s?work(s)+' · '+label(s):'已下令 · 移动')
   }
 }
 private inspect(u:Person){
   const s=u.target?this.sim.site(u.target):undefined;
   if(vehicle(u.role))return title(u)+' · '+'乘员 '+this.sim.garrison(u).length+' / '+seatsIn(u.role)+(u.bridgeAt!==undefined?' · 架桥中':'')
   const action=u.link?modes[u.link]:u.command?'进攻':u.march?modes[u.march.mode as ModeKey]:u.job==='collect'&&s?work(s):
     ({idle:'待命',move:'移动',store:'交付',repair:'维修',build:'建造',enter:'驻军',trade:'贸易',collect:'采集'})[u.job];
   return title(u)+' · '+action+(u.load?' '+u.load:'')
 }
 private describe(s:Site){
   if(planned(s))return label(s)+' · 已扣材料，可通行';
   if(s.progress<1)return label(s)+' · 施工 '+Math.floor(s.progress*100)+'%';
   if(s.kind==='field'&&!s.amount)return label(s)+' · '+'已收完 · 补种需要 45 木材';
   if(s.kind==='gate')return label(s)+(s.locked?' · 已锁死':' · 仅友方通行');
   if(s.upgrade)return label(s)+(s.upgrade.toGate?' · 改建城门 ':' · 研究 ')+Math.floor(100*s.upgrade.elapsed/s.upgrade.time)+'%';
   if(s.queue)return label(s)+(s.serial?' · 连造 ':' · 训练 ')+s.queue+' 名 '+Math.floor(100*s.training)+'%';
   return (!s.building&&!this.visibleSite(s)?'上次侦察 · ':'')+label(s)+(s.kind in resources?' · 剩余 '+Math.ceil(s.amount):'')
 }
 private actionFor(e:Entity){
   if(!this.selected.size)return '';
   const matches=(check:(u:Person)=>boolean)=>this.sim.units.some(u=>this.selected.has(u.id)&&!u.shelter&&check(u));
   if(this.w.duel?.ally(e))return '';
   if(e.enemy){
     if('kind'in e&&isWall(e.kind)&&e.progress===1&&matches(u=>u.role==='siegetower'&&this.sim.garrison(u).length>0))return '翻墙'
     return matches(u=>canEngage(this.sim,u,e))?'进攻':''
   }
   if('role'in e)return seatsIn(e.role)&&matches(u=>canRide(u.role,e.role))?vehicle(e.role)?'登车':'登船':'';
   if((e.progress<1||e.damage||e.kind==='field'&&!e.amount)&&matches(u=>builder(u.role)))return work(e);
   return isSource(e)&&matches(u=>canGather(u,e))?resources[e.kind as Source].act:''
 }
 cursor(target:Target){
   const e=target.entity;
   if(this.spectator)return e?title(e):'';
   if(this.paused?.()||this.ended)return '';
   if(this.lineHint)return this.lineHint;
   if(this.project)return this.problem?'此处不可建':'A 建造'+catalogue[this.project].title;
   if(this.mode)return 'A '+modes[this.mode];
   if(!e)return this.selected.size?'A 移动':this.w.focus&&roster(this.w.focus.kind)?'A 集结点':'';
   const action=this.actionFor(e);
   if(this.w.duel?.ally(e))return '友方 '+title(e);
   if(e.enemy)return (action?'A '+action:(isWolf(e)?'野生动物 · ':this.opponent)+title(e))+' · '+health(e);
   return action?'A '+action:title(e)
 }
 hint(target?:Target){
   const e=target?.entity;
   if(this.spectator){
     if(this.ended&&this.spectator.winner==='draw')return '平局 · 长按 B 返回网页'
     if(this.ended)return '队伍 '+this.spectator.winningTeam+' 获胜 · 长按 B 返回网页'
     if(performance.now()<this.until)return this.feedback;
     return e?title(e)+(e.owner===undefined?'':' · 领主 '+(e.owner+1)+' · 生命 '+health(e)):'点击领主切换数据并定位主城 · 所有队伍可见'
   }
   if(this.ended&&this.w.duel!.winner==='draw')return '平局 · 长按 B 返回网页'
   if(this.ended)return (this.w.duel!.winner==='blue'?'胜利 · 敌方主城已陷落':'战败 · 主城失守')+'　长按 B 返回网页';
   if(this.paused?.())return '已暂停 · 点击面板上的继续';
   if(performance.now()<this.until)return this.feedback;
   if(this.lineHint)return this.lineHint;
   if(isWall(this.project))return catalogue[this.project].title+' · 右扳机拖墙，自动接合，按 A 补一格';
   if(this.movingCamp)return this.problem||'按 A 迁营，旧营拆除 · 撤销只退迁营费';
   if(this.project==='gate')return '城门 · '+(target?(this.problem||'按 A 在墙上建造'):'指向己方已建成的城墙');
   if(this.project)return catalogue[this.project].title+' · '+(target?(this.problem||'按 A 确认建造'):'指向建造位置');
   if(this.mode)return modes[this.mode]+' · 指向目标后按 A';
   if(this.section==='build')return '右扳机选择建筑，指向空地按 A 开工';
   if(this.section==='queue')return '选择一项取消并退款';
   if(this.section==='tech')return '右扳机开始研究 · 研究成果由全城共享';
   if(!e&&this.w.focus?.progress===1&&roster(this.w.focus.kind))return '指向地面按 A 设置集结点';
   if(!e&&this.sim.traits.shieldLine&&this.party.some(u=>roles[u.role].family==='foot')){
     const n=this.party.filter(u=>shieldLine(this.sim,u)).length;
     return shieldHint(this.sim.pack!,n,false)
   }
   if(!e&&target&&this.sim.traits.highGround&&this.party.some(u=>roles[u.role].family==='ranged')&&this.visibleSite(target.point))
     return '地势 '+(altitude(target.point)/100).toFixed(2)+slopeHint(this.sim.pack!);
   if(!e)return this.selected.size?'A 移动 · 指向资源采集，指向'+this.opponent+'进攻':'右扳机选择单位或建筑 · 按下左摇杆切换地点';
   if(this.w.duel?.ally(e))return '友方 '+title(e)+' · 生命 '+health(e);
   const name=(isWolf(e)?'野生动物 · ':e.enemy?this.opponent+' ':'')+title(e);
   const action=this.actionFor(e);
   if(e.enemy)return name+' · 生命 '+health(e)+(this.w.duel?combatInfo(this.w.duel,e):'')+(this.party.some(u=>downhill(this.sim,u,e))?' · 居高临下 +'+this.sim.traits.highGround!.power:'')+(action?' · A '+action:' · 请先选择军队');
   if(action)return name+' · A '+action;
   if('role'in e)return name+' · 右扳机选中，左扳机追加';
   return name+' · 右扳机查看'
 }
 private actions(group:Person[],s?:Site){
   const sim=this.sim,choices:Choice[]=[];
   const add=(title:string,run:Choice['run'],info='',outcome='',image?:string)=>choices.push({title,info,outcome,run,image});
   const back=()=>{this.reset();this.until=0};
   if(this.ended){add('返回网页',this.leave);return choices}
   if(this.paused?.()){add('继续',this.pause!);add('退出 VR',this.leave);return choices}
   if(this.aiming){
     if(this.project&&this.project!=='gate'&&!isWall(this.project))add('旋转建筑',()=>{this.rotation=(this.rotation+1)%4});
     add('取消',back);return choices
   }
   if(this.comms&&(this.section==='talk'||this.section==='pacts')){
     add('返回',back);
     if(this.section==='talk'){
       for(const message of ['你好！','收到','稍等一下','请求支援','一起进攻','打得好！']){
         add(message,()=>{back();this.comms!.quickChat(message)},'玩家和观众可见')
       }
       if(this.comms.hasTeammate)add('队内求援',()=>{back();this.comms!.quickChat('请求支援',true)},'仅同队可见')
     }else if(this.recipient!==undefined)choices.push(...this.comms.aidChoices(this.recipient))
     else choices.push(...this.comms.pactChoices(j=>{this.recipient=j;this.page=0}));
     return choices
   }
   if(this.section==='build'){
     add('返回',back);
     for(const k of buildings){
       const b=catalogue[k],reason=sim.buildingBlocker(k);
       add(b.title,()=>this.chooseBuilding(k),reason||cost(b.cost))
     }
     return choices
   }
   if(s){
     const icon=(r:Role,n:number)=>this.w.art[r+(n+1)]||emblem(s.kind,Math.max(1,n))
     if(this.section==='queue'){
       add('返回',back)
       for(const [i,{role,project:p,ticket}] of sim.production(s).entries()){
         const topic=p?.topic&&byId.get(p.topic),r=role||p?.role
         const n=r?sim.rank(r)+Number(!role):s.level+1
         const title=topic?topic.title:r?roleTitle(r,n):discovery(s.kind as Kind,n)
         const image=topic?techImage(topic):r?icon(r,n):emblem(s.kind,n-baseline(s.kind as Kind))
         add((i+1)+' · '+title,()=>{if(role)controls(sim).undoTraining(s,ticket);else controls(sim).cancelUpgrade(s,ticket);back()},'取消并退款',i?'已排队':role?'训练中':'研究中',image)
       }
       return choices
     }
     if(this.section==='tech'){
       add('返回',back);
       if(isSchool(s.kind))for(const line of branches.get(s.kind)||[]){
         const t=line.find(t=>!sim.learned.has(t.id));if(!t)continue;
         add(t.title,()=>{if(controls(sim).startTopic(s,t.id))this.reset()},sim.topicBlocker(t,s)||cost(t.cost)+' · '+t.time+' 秒',t.effect,techImage(t))
       }
       for(const r of available(s.kind,sim.age,sim.civilization)){
         const p=nextTier(r,sim.rank(r));if(!p||primary(r))continue;
         add(p.title,()=>{if(controls(sim).study(s,r))this.reset()},sim.studyBlocker(s,r)||cost(p.cost)+' · '+p.time+' 秒',effect(r,sim.rank(r)+1),icon(r,sim.rank(r)+1))
       }
       if(choices.length===1)add('研究已完成',back);
       return choices
     }
     if(s.progress<1||isSource(s)||s.kind==='field')add(s.kind==='field'&&!s.amount&&s.progress===1?'补种 · 45 木材':'派空闲村民',()=>{
       const u=sim.active.filter(u=>u.role==='worker'&&u.job==='idle').sort((a,b)=>dist(a,s)-dist(b,s))[0];
       if(!u)this.note('没有空闲村民');else if(controls(sim).orders([u],s,s))this.note('已指派村民')
     });
     if(s.reseeding)add('取消补种',()=>controls(sim).cancel(s),'退回材料')
     if(s.migrated)add('撤销迁营',()=>{controls(sim).cancel(s);this.w.focus=undefined},'只退迁营费');
     if(s.gateBase)add('撤销建门',()=>{controls(sim).cancel(s);this.w.focus=undefined},'恢复原墙并退款');
     if(planned(s))add('撤销规划',()=>{controls(sim).cancel(s);this.w.focus=undefined},'退回材料');
     if(s.building&&s.progress===1){
       if(s.kind==='market')for(const i of [0,1,3]){
         const {buy,sell}=sim.market.quote(i,s.level)
         add('买入 100 '+names[i],()=>controls(sim).trade(s,i,true),'黄金 −'+buy)
         add('出售 100 '+names[i],()=>controls(sim).trade(s,i,false),'黄金 +'+sell)
       }
       if(sim.camp(s))add('迁营',()=>{
         const reason=sim.campBlocker(s);
         if(reason){this.note(reason);return}
         this.reset();this.project=s.kind as Kind;this.movingCamp=s;this.rotation=s.rotation;this.until=0
       },cost(sim.campCost)+' · 就近派工');
       if(s.kind==='gate')add(s.locked?'允许友方通行':'锁死城门',()=>controls(sim).toggleGate(s),s.locked?'当前已锁死':'当前仅友方');
       const list=available(s.kind,sim.age,sim.civilization);
       for(const r of list){
         const title=roleTitle(r,sim.rank(r))
         const train=(batch=false)=>{
           if(controls(sim).recruit(s,r,batch))this.note((batch?'批量训练 · ':'已加入训练队列 · ')+title)
         }
         choices.push({title,info:cost(sim.fee(r))+' · '+sim.nextDuration(s,r)+' 秒',
           outcome:'点按训练 1 名 · 按住右扳机 0.6 秒后松开，最多训练 5 名',run:()=>train(),batch:()=>train(true)})
       }
       if(s.upgrade){
         const t=s.upgrade;
         add(t.toGate?'取消改建':'取消研究',()=>controls(sim).cancelUpgrade(s,t.ticket??0),t.topic?byId.get(t.topic)?.title:'退款')
       }
       const plan=upgradePlan(s),r=roster(s.kind)
       if(plan&&!sim.researchAt(s.kind))add((s.kind==='hall'?'进入':'研究')+discovery(s.kind as Kind,s.level+1),()=>controls(sim).startUpgrade(s),sim.upgradeBlocker(s)||cost(plan.cost)+' · '+plan.time+' 秒',s.kind==='hall'?unlocks[s.level+1]:benefit(s.kind,s.level+1),
         r&&primary(r)?icon(r,sim.rank(r)+1):emblem(s.kind,s.level+1-baseline(s.kind as Kind)));
       if(isSchool(s.kind)||list.some(r=>!primary(r)&&nextTier(r,sim.rank(r))))add('科技与进阶',()=>{this.section='tech';this.page=0})
       const home=researchHome(s.kind)
       if(home&&s.level<4){
         const lab=sim.productionSite(home)
         add('前往'+catalogue[home].title,()=>{
           if(!lab){this.note('需建成'+catalogue[home].title);return}
           this.select(lab);this.locate(lab);this.section='tech';this.page=0
         },lab?'科技与进阶':'需建成'+catalogue[home].title)
       }
       if(sim.workload(s)>1)add('生产队列',()=>{this.section='queue';this.page=0},'选择一项取消并退款')
       if(s.kind==='mill')add(sim.autoReseed?'关闭自动补种':'开启自动补种',()=>{controls(sim).setAutoReseed(s,!sim.autoReseed)},'每块田 45 木材')
       if(s.queue)add('撤回训练',()=>controls(sim).undoTraining(s,s.tickets?.at(-1)??s.queue));
       if(slots(s)&&sim.garrison(s).length)add('出城',()=>{const u=sim.garrison(s);controls(sim).release(s);this.group(u)})
     }
   }else if(group.length){
     if(this.section==='tactics'){
       add('返回',back)
       for(const mode of ['guard','follow','defend'] as const)add(modes[mode],()=>{back();this.mode=mode})
       for(const [key,name] of Object.entries(stances))add(name,()=>{controls(sim).setStance(group,key as Stance);back();this.note(name)})
       for(const [key,name] of Object.entries(formations))add(name,()=>{controls(sim).setFormation(key as Formation,group);back();this.note(name)})
       const eligible=group.filter(canRetreat)
       if(eligible.length){
         const on=!eligible.every(u=>u.retreat)
         add(on?'伤兵撤退':'关闭撤退',()=>{controls(sim).setRetreat(eligible,on);back()},'生命降至 25% 时撤回主城一次')
       }
       if(group.some(u=>u.orders?.length))add('撤回下一项',()=>{controls(sim).cancelNext(group);back()})
       return choices
     }
     if(group.some(u=>builder(u.role)))add('建造',()=>{this.section='build';this.page=0});
     if(group.some(u=>!civilian(u.role))){
       for(const cmd of ['advance','patrol'] as const)add(modes[cmd],()=>{this.mode=cmd;this.until=0});
       add('战术与阵型',()=>{this.section='tactics';this.page=0})
       add('驻守',()=>{controls(sim).groupAction('hold',group);this.note('原地驻守')})
     }
     add('只移动',()=>{this.mode='move';this.until=0});
     add('停止',()=>{controls(sim).groupAction('stop',group);this.note('任务已停止')});
     if(group.some(u=>u.load))add('交付物资',()=>{controls(sim).groupAction('deposit',group)});
     if(group.some(u=>vehicle(u.role)))add('下车',()=>{controls(sim).groupAction('unload',group)});
     if(group.some(u=>u.role==='transport'))add('靠岸卸载',()=>{controls(sim).groupAction('unload',group)});
     add('定位队伍',()=>this.locate(group[0]));
     if(group.some(u=>!vessel(u.role)))add('驻军',()=>{this.mode='enter';this.until=0})
   }
   if(this.comms){
     add('快捷聊天',()=>{this.section='talk';this.page=0},'玩家和观众可见');
     add('盟友',()=>{this.section='pacts';this.page=0},'双方同意后停战')
   }
   add('全选村民',()=>this.group(sim.active.filter(u=>u.role==='worker')));
   add('全选军队',()=>this.group(sim.active.filter(u=>!civilian(u.role))));
   add('空闲村民',()=>this.group(sim.active.filter(u=>u.role==='worker'&&u.job==='idle').slice(0,1),true));
   add('城镇中心',()=>{const hall=sim.buildings.find(b=>b.kind==='hall');if(hall){this.select(hall);this.locate(hall)}});
   add('切换地点',this.next);
   if(this.pause&&!sim.players)add('暂停',this.pause);
   add('退出 VR',this.leave);
   return choices
 }
 menu(){
   const match=this.spectator
   if(match){
     const player=match.players[this.observed]
     const choices:Choice[]=match.players.map((p,i)=>({
       title:(i+1)+' '+match.seats[i].name,
       info:match.lost.has(i)?'已出局':'队伍 '+p.team+' · '+p.units.length+' 人',
       run:()=>{this.observed=i;this.locate(p.capital!)}
     }))
     return {name:'延迟约 2.5 秒 · 领主 '+(this.observed+1),
       stock:ages[player.age]+'   '+cost(player.stock)+'   人口 '+player.units.length+'/'+player.capacity,choices}
   }
   const sim=this.sim,group=this.party;
   if(this.w.focus?.removed){this.w.focus=undefined;this.reset()}
   if(!group.length&&!this.w.focus&&(this.selected.size||this.aiming||this.section==='build'||this.section==='tech'||this.section==='queue')){this.selected.clear();this.reset()}
   const s=this.w.focus;
   const name=this.section==='talk'?'房间聊天 · 玩家和观众可见':this.section==='pacts'?'盟友 · 双方同意后停战':s?this.describe(s):group.length===1?this.inspect(group[0]):group.length?'已选 '+group.length+' 个单位':this.comms?'多人对战':this.w.duel&&!this.w.duel.practice?'人机对战':'领地指令';
   const near=group.length?this.w.recon?.nearby(group):0
   const stock=ages[sim.age]+'   '+cost(sim.stock)+'   人口 '+sim.units.length+'/'+sim.capacity+
     (near?' 敌 '+near:'')+(this.w.duel?'   击杀 '+sim.events.confirmedKills+' · 拆毁 '+sim.events.confirmedRazed:'');
   let choices=this.actions(group,s);
   if(choices.length>8){
     const pages=Math.ceil(choices.length/6);
     this.page=Math.min(this.page,pages-1);
     const buttons=choices.slice(this.page*6,this.page*6+6);
     while(buttons.length<6)buttons.push({title:'',info:'',run:()=>{}});
     buttons.push({title:'上一页',info:'',run:()=>{this.page=(this.page+pages-1)%pages}},
       {title:'下一页',info:(this.page+1)+' / '+pages,run:()=>{this.page=(this.page+1)%pages}});
     choices=buttons
   }else this.page=0;
   return {name,stock,choices}
 }
}
