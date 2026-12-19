import {controls,attack,colors} from './match';
import {cursors,type Cursor} from './cursors';
import {targetCursor} from './cursor-intent';
import type {RoomLink} from './room';
import {spectator} from './spectator';
import {Settlement,Site,Person,Kind,Role,Source,Point,names,catalogue,resources,roles,label,isSource,dist,Formation,Mode,roster,slots,trainer} from './settlement';
import {isWall,planned} from './walls';
import {channels} from './water';
import {Table,Place} from './table';
import {preferred,realmButton,remember} from './realm-picker';
import {packs,textOf,shieldHint,slopeHint} from './civilizations';
import {packing} from './settlement';
import {boltMinRange,canRide,seatsIn,vehicle,bridgeSeconds,trebuchetTicks,trebuchetMinRange,vessel,primary,matchup,advantage,fleetLine,groups,allRoles,available,civilian,builder,mounted,wheeled,roleTitle,tierNames,rankNames,tierAge,nextTier,effect,Family} from './roster';
import {Valley,Entity} from './valley';
import {el,canvas} from './view';
import {clamp} from './map';
import {mapLibrary} from './library';
import {mapWidth,grand,grandFile,huge,hugeFile,region,battlefield,islands,forestMap,storageKey} from './scale';
import {atlas} from './atlas';
import {cameraOptions,navigation} from './navigation';
import {ages,ranks,maxAge,benefit,upgradePlan,discovery,requiredAge,researchHome,unlocks} from './progression';
import {baseArmor,armor,power,buildingDamage,reach,rangedHit} from './ratings';
import {branches,byId,isSchool,subjectId,specialized} from './technology';
import {curriculum,faculties,schoolPage,techOverview,seal,upgradeArt} from './scholar';
import {Duel,health,maximum,difficulties,shieldLine,downhill,altitude} from './duel';
declare const SITE_BUILD:boolean;
const skirmish=location.hash==='#duel';
const saveKey=storageKey(battlefield,skirmish);
const drawings=[
 '<path d="M4 15l11-7 9 2 3 10-8 7-12-3z" fill="#8e3917"/><path d="M4 15l8-9 11 2 1 8-5 5-12-1z" fill="#dc6940"/><path d="M8 15q4-10 12-5l-2 5-5 2z" fill="#f8ae72"/><path d="m20 10 6-7 4 3-7 8" fill="#f7e2b8"/><circle cx="27" cy="4" r="3" fill="#fff0cb"/><circle cx="30" cy="7" r="2" fill="#efe6c9"/>',
 '<path d="M3 22 19 9l10 3-1 8-14 9z" fill="#804823"/><path d="M3 21 16 7l12 3 1 3-17 12" fill="#c38a4d"/><path d="M4 13 17 3l8 4-12 12z" fill="#a65f2a"/><path d="m9 10 9-6 6 2-11 7" fill="#e6ae66"/><g fill="#ebbd7c" stroke="#6b391c" stroke-width="1.4"><circle cx="8" cy="22" r="5.2"/><circle cx="16" cy="24" r="5"/><circle cx="10" cy="15" r="5.3"/></g><path d="M6 22h4m4 2h4M8 15h4" stroke="#a56a34"/>',
 '<path fill="#aa6815" d="m2 20 8-7 8 2 7-1 6 11-11 3-17-2z"/><path fill="#ffbd21" d="m4 16 8-4 5 3-5 8H2zm12 6 6-7 6 3 3 6-15 1zM9 14l4-9 12 2 2 9-14 1z"/><path fill="#fff09a" d="m4 16 8-4 5 3-8 4zm9-11 11 2-4 4-11-1zm4 16 5-6 6 3-5 4z"/>',
 '<path fill="#6c747d" d="M1 24 6 13l7-9 9 1 7 10 2 9-12 4z"/><path fill="#c4cccb" d="M6 13l7-9 9 1-6 8zm8 7 8-7 7 2-4 6zM1 24l5-11 6 5-2 6z"/><path fill="#919ca6" d="m13 20 11 1 6 3-11 4zM16 13l6-8 3 7z"/>',
 '<path fill="#bb9048" d="M2 27v-4q0-7 9-8l5 3 5-3q9 1 9 8v4z"/><circle fill="#d5a967" cx="7" cy="11" r="4"/><circle fill="#d5a967" cx="25" cy="11" r="4"/><circle cx="16" cy="9" r="6" fill="#ffdfa5"/><path fill="#ffdda0" d="M7 29v-5q0-8 9-8t9 8v5z"/>'
];
const icon=(i:number)=>'<svg viewBox="0 0 32 32" aria-hidden="true">'+drawings[i]+'</svg>';
const cost=(c:readonly number[])=>c.map((n,i)=>n?icon(i)+n:'').join('');
const textCost=(c:readonly number[])=>c.map((n,i)=>n?n+' '+names[i]:'').filter(Boolean).join(' · ');
const kinds=Object.keys(catalogue) as Kind[];

const unitTitle=(u:Person)=>roleTitle(u.role,u.rank||0);
const title=(e:Entity)=>'kind' in e?label(e):unitTitle(e);
const categories:Kind[][]=[
 ['house','lumber','quarry','mill','field','dock','hall','market','academy','monument'],
 ['barracks','range','stable','smith','castle','monastery','workshop'],
 ['palisade','watch','wall','gate']
];
import {formations,stances,stanceOf,Stance,Link,military,canRetreat} from './tactics'
import {combatInfo} from './recon'
import {battleHud,reportHtml,reportRows} from './battle-hud'
const commands={defend:'区域防守',guard:'护卫',follow:'跟随',advance:'攻击移动',patrol:'巡逻',enter:'进驻'};
const instr=(s:Site)=>s.progress<1?'继续建造':isSource(s)?resources[s.kind as Source].act:s.kind==='field'?'补种':'查看';
const nav=(url:string)=>{location.hash=url;location.reload()};
export function returnLink(){
 el('hud').insertAdjacentHTML('beforeend','<button class="plate" id="returnGame"><svg><use href="#home"/></svg>返回城镇经营</button>');
 el('returnGame').onclick=()=>nav('town')
}
export function colony(session?:RoomLink){
 const net=session?.match,watching=session?.watching;
 let observer:ReturnType<typeof spectator>|undefined;
 const skirmish=!!net||location.hash==='#duel';
 function ownerName(e:Entity){
   if('role'in e&&e.role==='wolf')return '野生动物 · '
   if(net&&e.owner!==undefined)return (!watching&&net.ally(e)?'友方 · ':'')+net.seats[e.owner].name+' · ';
   if(!e.enemy)return '';
   return duel?.red.pack?textOf(duel.red.pack).name+' · ':'东境'
 }
 document.body.classList.add('colony');
 const mode=(grand?region+' · ':'')+(watching?'实时观战':net?'多人对战':skirmish?islands||forestMap?'人机对战':'河谷对决':'城镇经营');
 document.title='群雄之地 · '+mode;
 const hud=el('hud'),world=canvas('world'),help=el<HTMLDialogElement>('helpBox');
 document.querySelector('.sub')!.innerHTML='西境王国 <i>◆</i> <span id="ageName"></span>';
 document.querySelector('aside')!.insertAdjacentHTML('beforeend','<button class="plate square" title="画质、存档和演武沙盘" id="settings"><svg viewBox="0 0 24 24"><path d="M3 6h18M3 12h18M3 18h18"/></svg></button>');
 hud.insertAdjacentHTML('beforeend',`
 <div id="ledger" class="plate">${[...names,'人口'].map((n,i)=>'<div class="good" title="'+n+'">'+icon(i)+'<span><em>'+n+'</em><b id="r'+i+'"></b></span></div>').join('')}</div>
 <div id="frontier">
   <button id="ageTrack" class="plate" title="前往城镇中心查看时代升级条件（B）">
     <span id="ageSteps">${ages.slice(1).map((a,i)=>'<i title="'+a+'">'+ranks[i+1]+'</i>').join('')}</span>
     <span id="ageTarget"></span><b id="ageFill"></b>
   </button>
   <div id="goal"></div>
   <button class="plate" id="techLink">科技树　Y</button>
   <button class="plate" id="rosterLink">兵种　U</button>
   <button class="plate" id="modeLink">${skirmish?'返回自由建设':'人机对战 · 独立存档'} <span>›</span></button>
   ${skirmish?'<div id="mission">保卫主城 · 摧毁东北方敌方主城</div><button class="plate" id="armyPick">全选军队　G</button>':''}
   <div class="mapButtons"><button class="plate" id="mapLink">选择地图　N</button></div>
 </div><button id="idle" class="plate" title="选择下一名空闲村民（.）"><svg><use href="#men"/></svg>空闲村民 <b>3</b></button>
 <div id="floatLayer"></div>
 <div id="dashboard">
  <div id="portrait" class="plate"><img id="face" alt=""><div class="detail"><h3></h3><div id="hp"><div></div></div><span id="life"></span><div id="personStatus"></div></div></div>
  <div id="orders" class="plate"></div>
 </div><div id="tip"></div><div id="cursorInfo" hidden></div>
 <dialog class="plate" id="treePanel"><button class="x" title="关闭"><svg><use href="#close"/></svg></button><h2>西境科技树</h2><div id="treeContent"></div></dialog>
 <dialog class="plate" id="prefs">
   <button class="x" title="关闭"><svg><use href="#close"/></svg></button><h2>${mode}</h2>
   <div class="row"><label>画质</label><div class="tabs"><button data-level="0">低</button><button data-level="1">中</button><button data-level="2" class="on">高</button></div></div>
   ${skirmish&&!net?'<div class="row"><label>对战难度</label><div class="tabs">'+difficulties.map((d,i)=>'<button data-difficulty="'+i+'">'+d+'</button>').join('')+'</div></div>':''}
   <div class="row"><label>视角</label><div class="tabs"><button data-camera="classic">经典斜视</button><button data-camera="free">自由 3D</button></div></div>
   <div class="row cameraControls"><label for="silhouettes">显示被遮挡的单位剪影</label><input type="checkbox" id="silhouettes" checked></div>
   <div class="row cameraControls"><label for="panSpeed">键盘平移速度</label><input type="range" id="panSpeed" min="40" max="200" step="10"><output id="panValue" for="panSpeed"></output></div>
   <div class="row soundtrack"><label for="effectsGain">音效</label><input id="effectsGain" type="range" min="0" max="100" step="1"><button id="silence" class="go"></button></div>
   <button class="primary" id="prefsMaps">选择地图　N</button>
   <button id="save" class="primary">保存进度</button><button class="primary" id="drill">前往演武沙盘</button>
   <button class="primary" id="newTown">重新开局</button><button class="primary" id="wide">切换全屏</button>
   <button class="primary" id="swapValley">${grand?'返回翠河谷地 · 原地图':'试玩长河群山 · 16 倍地图'}</button>
   <button class="primary" id="swapSize">${huge?'长河群山 · 16 × 16 区块':'苍原长川 · 32 × 32 区块'}</button>
   <p id="saveInfo">进度保存在当前浏览器。每 15 秒及切换模式前自动保存。</p>
   ${SITE_BUILD?'<button class="primary" id="gamesHome">保存并返回主菜单</button>':''}
   <button class="primary" id="continue">返回领地</button>
 </dialog>
 <dialog class="plate" id="conclusion">
   <svg><use href="#crown"/></svg><h2></h2><p></p>
   <button class="primary" id="again">再来一局</button>
   <button class="go" id="returnTown">返回自由建设</button>
 </dialog>`);
 const prefs=el<HTMLDialogElement>('prefs'),treePanel=el<HTMLDialogElement>('treePanel');
 help.innerHTML=`<button class="x" title="关闭"><svg><use href="#close"/></svg></button><h2>开拓${region}</h2>
 <p>${net?'按 N 查看队伍。多人对战不会覆盖单机存档。':'按 N 选择地图。每张地图和每种模式都有独立存档。'}</p>
 ${islands?'<p>陆地单位不能直接跨海。先派村民在岸边建造船坞，训练运输船并让它靠岸。选中陆地单位，右击运输船登船，再选船右击目标岛的岸边登陆。</p>':forestMap?'<p>中部的松林有北、中、南三处林口。伐倒连成一线的树木，可在密林中开辟新路。</p>':''}
 ${grand?'<p>按 M 打开全图，单击任意地点拉近，右击可调动已选部队。再次按 M 或按 Home 返回主城。</p>':''}
 <p>开局已选中三名村民。右击树木、果丛、羊、鹿或矿石即可采集。村民初始可携带 10 份物资，送入合适的仓库后才计入库存。</p>
 <div class="keys"><span>选择与追加</span><b>左键点选或框选 · Shift 追加</b>
 <span>造船</span><b>城镇 → 船坞 · 沿水岸建造</b>
 <span>指派工作 / 移动</span><b>右键 · Mac 可用 Control 点击</b>
 <span>选择村民</span><b>V 全选 · 句号切换空闲村民</b>
 <span>建造</span><b>分类栏或 1–9 · R 旋转 · 左键放置，拖动建墙</b>
 <span>取消放置</span><b>右键 / Esc</b>
 <span>城镇中心</span><b>B · 训练村民或推进时代</b>
 <span>研究科技</span><b>Y 城镇科技 · U 兵种与进阶</b>
 ${skirmish?'<span>对战</span><b>G 全选军队 · 右击敌军或建筑进攻</b>':''}
 <span>移动镜头</span><b>WASD / 方向键 · 中键或 Alt 拖动</b>
 <span>经典斜视</span><b>滚轮在指针处缩放 · Home 回主城</b>
 <span>自由 3D</span><b>右上角设置切换 · Q / E 或右键拖动旋转</b>
 <span>跟随 / 同类选择</span><b>C 跟随 · 双击选中视野内同类</b>
 <span>编队</span><b>Ctrl 或 ⌘ + 数字建队 · 数字召回 · 双按定位</b>
 <span>战术</span><b>K 护卫 · L 跟随 · 点击目标或按编队数字</b>
 <span>指令</span><b>F 攻击移动 · P 巡逻 · X 驻守</b>
 <span>驻军</span><b>J 后点主城、哨站或城堡</b>
 <span>暂停 · 速度 · 菜单</span><b>空格 · T · Esc</b></div>
 <p>点击左上角的时代栏查看条件。进入新时代会改变全城建筑外观并开放新建筑、兵种和科技。在同类建筑中的任意一座研究一次，所有现有及新建的同类建筑都能受益。训练与研究共用 5 个位置，按点击顺序进行。点击队列中的图标可取消该项并全额退款。</p>
 ${net?'<p>同队共享视野和城门。回车聊天，Alt + 右击小地图标记，N 查看队伍。在「盟友」中结盟或赠送资源。</p>':skirmish?'<p>摧毁东北方的红色主城即可获胜。失去初始主城则失败。先用骑兵探路，右击小地图可派兵，空闲部队自动迎敌。卫兵克骑兵，骑兵克游弓手，游弓手克卫兵。每升一个时代，军队攻击力提高 2。</p>':''}
 <p>伐木场和采矿场建成后，参与施工的村民就近开工。羊、鹿、浆果和鱼群都有限，农田可持续供应食物。</p>
 <p>在岸线上建船坞，渔船自动捕鱼并回港。运输船靠岸后选中陆军，右击船身登船，再选船右击另一处岸边登陆。贸易船需要两座水路相通的己方船坞。箭船远射，喷火船近战，爆破船近身自爆，炮船压制岸防。右击敌军指定目标。船只不能穿过低桥。</p>
 <p>修士和颂歌使可右击友军跟随。按 U 查看兵种进阶，点击卡片可查看各自的训练条件、能力和研究费用。多座同类建筑可以同时研究不同兵种。商队在集市和城镇中心之间往返赚取黄金。选中村民，右击资源、工地或受损建筑即可切换工作。</p>
 <p>木墙、石墙单击补一格，按住左键拖动连建。拖到旧墙、建筑或树林上自动接合，不用旋转。松开后只为绿色段扣费，红色段跳过。金色地标可穿行，动工后挡路。右键或 Esc 取消预览。集结旗跟随选中的生产建筑显示。按住 Shift 连续右击安排路线或连续放置建筑。村民右击受损建筑可用木材维修。封建时代选中村民，在「城防」里选城门，点击己方建好的木墙或石墙。选中城门可锁死或允许友方通行。驻军可增加守军火力。编队占用的数字键可用 Alt 加数字建造。多人可合作建造，右击工地继续施工。磨坊收食物，伐木场收木材，采矿场收金石。城镇中心接收所有物资。右击地面为训练建筑设置集结点。</p>
 <button class="primary">返回领地</button>`;
 let backup:string|null=null,saveEnabled=true;
 let sim:Settlement,duel:Duel|undefined;
 if(net){sim=net.blue;duel=net}
 else try{
   backup=localStorage.getItem(saveKey);
   sim=new Settlement(backup||undefined)
   if(skirmish)duel=new Duel(sim,backup||undefined)
 }catch{
   // A failed read must never let autosave replace an existing town with a new one.
   saveEnabled=false;sim=new Settlement();if(skirmish)duel=new Duel(sim);
   el('saveInfo').textContent='存档读取失败，当前为临时领地。已停用保存以保护原进度，重新开局会清除原存档。'
 }
 if(!net&&!backup){
   sim.pack=preferred();
   if(duel)duel.red.pack=packs[(packs.indexOf(sim.pack)+1+Math.floor(Math.random()*(packs.length-1)))%packs.length]
 }
 if(sim.pack){
   const head=document.querySelector<HTMLElement>('.sub')!;
   head.firstChild!.textContent=textOf(sim.pack).name+' ';
   head.title=textOf(sim.pack).description
 }
 if(!net){
   const chooser=realmButton(sim.pack??preferred(),p=>{
     if(confirm('重新开局会替换当前领地及其进度。确定重新开局吗？')){
       remember(p);saveEnabled=false;try{localStorage.removeItem(saveKey)}catch{}location.reload()
     }else return false
   },true)
   el('prefs').querySelector('h2')!.after(chooser)
 }
 // Prepare static water connectivity behind the loading screen.
 channels();
 const options=cameraOptions();
 const land=new Valley(sim,duel,options.classic),v=land.view,art=land.art,sel=land.selected;
 navigation(v,options);
 let tab=0,aim:Exclude<Mode,'move'>|Link|undefined;
 const party=()=>sim.active.filter(u=>sel.has(u.id));
 const workers=()=>party().filter(u=>builder(u.role));
 const pickAll=()=>{clear();tab=0;for(const u of sim.active)if(u.role==='worker')sel.add(u.id);refresh(true)};
 // The command panel can grow by a second row of research actions.
 const dashboard=el('dashboard');
 new ResizeObserver(()=>{
   hud.style.setProperty('--dashboard-height',dashboard.offsetHeight+'px');
   hud.style.setProperty('--orders-height',orders.offsetHeight+'px')
 }).observe(dashboard);
 const box=el('selectBox'),cursor=el('cursorInfo'),orders=el('orders'),tip=el('tip'),goal=el('goal');
 let table:Table|undefined;
 let paused=false,rate=1,active:Kind|undefined,movingCamp:Site|undefined,rot=0,dirty=true,mouse:Point|null=null;
 let noticeTimer=0,previous='',lastDraw=-1000,autosave=0,saveWarning=false,lastGoal='';
 const stopped=()=>paused||(table?.active?table.hidden:document.hidden)||help.open||prefs.open||treePanel.open||library.dialog.open||!!duel?.winner;
 function notice(message:string){
   const n=el('notice');n.textContent=message;n.hidden=false;
   clearTimeout(noticeTimer);noticeTimer=window.setTimeout(()=>n.hidden=true,2000)
 }
 const audio=land.effects.sound,slider=el<HTMLInputElement>('effectsGain'),silence=el('silence');
 let lastVolume=audio.volume||32;
 const updateAudio=()=>{
   slider.value=String(audio.volume);silence.textContent=audio.volume?'静音':'开启';
   slider.title='音量 '+audio.volume+'%';silence.setAttribute('aria-pressed',String(audio.volume===0))
 };
 slider.oninput=()=>{audio.setVolume(+slider.value);if(audio.volume)lastVolume=audio.volume;updateAudio()};
 silence.onclick=()=>{audio.setVolume(audio.volume?0:lastVolume);updateAudio()};
 updateAudio();
 sim.tell=message=>{
   if(watching)return;
   notice(message);
   if(/已建成|已就绪|研究完成|已进入/.test(message))audio.play('chime',0,.73)
 };
 function popup(s:Point,d:HTMLElement,h:number){
   const screen=land.point(s,h);
   d.style.left=screen.x+'px';d.style.top=screen.z+'px';d.hidden=!screen.visible
 }
 if(duel&&!watching)sim.events.onDefeat=t=>{
   if(!duel.visible(t))return
   land.recon.forget(t.id)
   const d=document.createElement('div')
   d.className='reward'
   d.textContent=('role'in t?'击杀 · ':'摧毁 · ')+title(t)
   popup(t,d,'role'in t?2.7:4)
   if(d.hidden)return
   const layer=el('floatLayer')
   if(layer.childElementCount>=24)return
   layer.append(d);setTimeout(()=>d.remove(),1750)
 }
 sim.income=(s,i,n)=>{
   if(watching)return;
   const d=document.createElement('div');d.className='reward';d.textContent='+'+n+' '+names[i];el('floatLayer').appendChild(d);
   popup(s,d,3.6);setTimeout(()=>d.remove(),1750);
   const row=el('r'+i).closest('.good')!;row.classList.add('gain');setTimeout(()=>row.classList.remove('gain'),700);
 };
 function save(){
   if(net)return true;
   if(!saveEnabled)return false;
   try{localStorage.setItem(saveKey,sim.save(duel?.snapshot()));saveWarning=false;el('saveInfo').textContent='已保存到当前浏览器 · '+new Date().toLocaleTimeString();return true}
   catch{
     if(!saveWarning)notice('无法写入本地存档，刷新后进度可能丢失');
     saveWarning=true;el('saveInfo').textContent='无法写入本地存档，请检查浏览器权限或剩余空间。';return false
   }
 }
 window.addEventListener('pagehide',save);
 document.onvisibilitychange=()=>{if(document.hidden)save()};
 let currentCursor:Cursor='default',pointerMoved=false,lastHover=-1000;
 function setCursor(next:Cursor){
   if(next===currentCursor)return;
   currentCursor=next;
   world.style.cursor=cursors[next];
   cursor.classList.toggle('attackTarget',next==='attack')
 }
 let quickBuild=false;
 const cancel=()=>{quickBuild=false;if(down?.start)down=null;pointerMoved=true;setCursor('default');aim=undefined;active=undefined;movingCamp=undefined;rot=0;land.ghost.visible=false;cursor.hidden=true;dirty=true};
 function clear(){cancel();sel.clear();land.focus=undefined;v.tracking=-1}
 function focus(e:Entity,center=false){
   clear();if('kind'in e)land.focus=e;else sel.add(e.id);
   if(center){
     const hall='kind'in e&&e.kind==='hall';
     v.center(e.x,e.z);v.zoom=v.classic?v.townScale:hall?45:32;
     v.angle=hall?.72:'kind'in e?1.03:.65;
   }
   refresh(true);
 }
 let nextIdle=0;
 function idle(){
   const list=sim.active.filter(u=>u.role==='worker'&&u.job==='idle');
   if(!list.length)return notice('村民都在忙碌');
   focus(list[(nextIdle++)%list.length],true)
 }
 function choose(k:Kind){
   const quick=!sel.size&&!land.focus;
   if(!quick&&!workers().length)return notice('先选中村民');
   const block=sim.buildingBlocker(k);if(block)return notice(block);
   if(sim.short(catalogue[k].cost))return notice(sim.short(catalogue[k].cost));
   cancel();quickBuild=quick;tab=categories.findIndex(a=>a.includes(k));active=k;rot=0;refresh(true);
 }
 // Quick build chooses a single idle villager at placement time. Pass the
 // actual ID through the normal command path so every peer uses the same crew.
 function crewAt(point:Point){
   if(!quickBuild)return workers();
   const u=sim.active.filter(u=>builder(u.role)&&u.job==='idle'&&!u.orders?.length&&!u.link&&!u.post&&!u.hold&&!u.command)
     .sort((a,b)=>dist(a,point)-dist(b,point)||a.id-b.id)[0];
   if(!u){notice('没有空闲村民，请先选定建造者');return []}
   return [u]
 }
 function keepCrew(crew:Person[],shift:boolean){
   if(!shift||movingCamp)cancel();
   else if(quickBuild){quickBuild=false;sel.add(crew[0].id)}
 }
 function caption(u:Person){
   if(u.boarding)return sim.units.some(t=>t.id===u.boarding&&vehicle(t.role))?'前往登车':'前往登船';
   if(vehicle(u.role))return '乘员 '+sim.garrison(u).length+' / '+seatsIn(u.role)+
     (u.bridgeAt!==undefined?' · 架桥中 '+Math.max(0,bridgeSeconds+u.bridgeAt-sim.time).toFixed(1)+' 秒':u.moving?' · 移动中':'')
   if(u.role==='transport')return '乘员 '+sim.garrison(u).length+' / 10'+(u.moving?' · 航行中':'');
   if(u.role==='fishing'&&u.job==='collect')return u.moving?'驶向鱼群':'捕鱼中';
   if(u.link)return commands[u.link]+(u.chasing?' · 交战中':'')
   if(u.returning)return '返回防区'
   if(u.post)return '区域防守'
   if(u.escort)return '跟随友军';
   if(u.job==='trade')return '商路往返中';
   if(u.job==='repair')return '维修中';
   if(u.job==='enter')return '前往驻军';
   if(u.role==='trebuchet'&&u.deployment){
     const folding=packing(u);
     if(!folding&&u.deployment===trebuchetTicks)return '已展开';
     const remaining=folding?u.deployment:trebuchetTicks-u.deployment;
     return (folding?'收起中':'展开中')+' · '+Math.ceil(remaining/20)+' s'
   }
   if(stanceOf(u)==='stand'&&!u.moving&&!u.command)return '原地驻守';
   if(u.strike!==undefined&&sim.time-u.strike<1.2)return u.role==='healer'?'治疗中':'交战中';
   if(u.march)return u.march.mode==='advance'?'攻击移动':'巡逻中';
   if(u.command)return '进攻中';
   const s=sim.site(u.target);
   if(u.job==='move')return '前往目的地';
   if(u.job==='store')return '送往'+(s?label(s):'仓库');
   if(u.job==='build')return '建造'+(s?label(s):'');
   if(u.job==='collect'&&s?.struck)return '采肉';
   if(u.job==='collect'&&s)return resources[s.kind as Source].act;
   return '待命'
 }
 function buildingInfo(s:Site){
   if(planned(s))return '已规划 · 已扣材料，可通行';
   if(s.migrated)return '迁营中 · 撤销只退迁营费';
   if(s.serial&&sim.traits.serial)return '同型连造 · 用时减少 '+(100-sim.traits.serial.timePercent)+'%';
   if(s.gateBase)return '建门中 · '+Math.floor(s.progress*100)+'% · 暂不通行';
   if(s.progress<1)return '施工中 · '+Math.floor(s.progress*100)+'%';
   if(s.upgrade?.toGate)return '改建城门中 · 暂不可通行';
   if(s.kind==='gate')return s.locked?'已锁死 · 禁止所有单位通行':'仅允许友方通行';
   if(s.kind==='field'&&!s.amount)return '已收完 · 补种需要 45 木材';
   if(s.kind==='field')return '余粮 '+s.amount+' / '+s.max+' 食物';
   if(!s.building)return (duel&&!duel.visible(s)?'上次侦察 · ':'')+(s.struck?'已倒地 · ':'')+'剩余 '+s.amount+' / '+s.max+' '+names[resources[s.kind as Source].good];
   if(isSchool(s.kind)){
     const list=branches.get(s.kind)!.flat();
     const base=s.kind==='hall'?'村民负重 '+sim.carry:benefit(s.kind,s.level);
     return base+' · 专项 '+list.filter(t=>sim.learned.has(t.id)).length+'/'+list.length
   }
   return benefit(s.kind,s.level)
 }
 const picture=(k:string,level=1)=>art[level>1?k+level:k]||art[k];
 function card(k:string,text:string,c:readonly number[],cmd:string,num='',seconds=0){
   const level=k in catalogue?sim.age:1+sim.rank(k as Role);
   const buildTime=k in catalogue?catalogue[k as Kind].time/(sim.learned.has('works1')?1.25:1):0;
   const help=k in catalogue?benefit(k as Kind,sim.level(k as Kind))+' · 村民建造 '+buildTime+' 秒':roles[k as Role].description+' · 训练 '+seconds+' 秒 · Shift + 点击训练 5 个 · U 查看进阶';
   return '<button class="buildCard" data-cmd="'+cmd+'" data-kind="'+k+'" title="'+text+' · '+textCost(c)+'&#10;'+help+'">'+(num?'<i>'+num+'</i>':'')+'<img alt="" src="'+picture(k,level)+'"><small>'+text+'</small><b>'+cost(c)+'</b></button>'
 }
 const catalogHtml=()=>categories[tab].map(k=>{
   const n=kinds.indexOf(k)+1;
   if(sim.age<requiredAge(k)||k==='hall'&&sim.age<3)return '';
   const block=sim.buildingBlocker(k);
   const button=card(k,catalogue[k].title,catalogue[k].cost,'choose',n>9?'':(sim.groups[n]?.length?'⌥':'')+n);
   return block?button.replace('class="buildCard"','class="buildCard pending"').replace('title="','title="'+block+' · '):button
 }).join('');
 function projectName(s:Site,job=s.upgrade!){
   if(job.toGate)return '改建城门';
   if(job.topic)return byId.get(job.topic)!.title;
   if(job.role)return roleTitle(job.role,sim.rank(job.role)+1);
   return s.kind==='hall'?ages[sim.age+1]:discovery(s.kind as Kind,s.level+1)
 }
 function productionBar(s:Site){
   if(!sim.workload(s))return '';
   const items=sim.production(s),job=s.upgrade;
   const slots=items.map(({project:p,role:r,ticket},i)=>{
     const name=p?projectName(s,p):roleTitle(r!,sim.rank(r!));
     const art=p?.topic?seal(byId.get(p.topic)!):p&&!p.role?upgradeArt(s.kind as Kind,s.level+1,picture):
       '<img alt="" src="'+picture(r||p!.role!,r?sim.rank(r)+1:sim.rank(p!.role!)+2)+'">';
     return '<button data-cmd="removeSlot" data-ticket="'+ticket+'" data-type="'+(p?'research':'train')+'" title="'+name+' · 取消并退款" aria-label="'+name+' · 取消并退款">'+art+'<i>'+(i+1)+'</i></button>'
   }).join('');
   const result=job?.topic?byId.get(job.topic)!.effect:job?.role?effect(job.role,sim.rank(job.role)+1):s.kind==='hall'?unlocks[sim.age+1]:benefit(s.kind,s.level+1);
   return '<div class="workLine">'+(job?'<div class="project"><div><strong>'+projectName(s)+'</strong> <small id="eta"></small><progress id="spendTime"></progress><small class="outcome">'+result+'</small></div><button data-cmd="refund" data-ticket="'+(job.ticket??0)+'" class="go">'+(job.toGate?'取消改建':'取消研究')+'</button></div>':
     '<strong>'+roleTitle(sim.troop(s),sim.rank(sim.troop(s)))+' · '+items.length+'/5</strong>')+
     '<div class="workSlots">'+slots+'</div></div>'
 }
 function upgradeCard(s:Site){
   const home=researchHome(s.kind);
   if(home)return '<button class="upgradeAction" data-cmd="visitLab" data-school="'+home+'"><img alt="" src="'+picture(home,Math.max(sim.age,requiredAge(home)))+'"><span><strong>'+catalogue[home].title+' ›</strong><small>查看研究路线</small></span></button>';
   const plan=upgradePlan(s),target=s.level+1,hall=s.kind==='hall',lab=sim.researchAt(s.kind);
   if(!plan)return '<div class="maxRank"><svg><use href="#crown"/></svg><div>'+(hall?'帝国时代':roster(s.kind)&&s.kind!=='market'?'本线已完成':'全城研究完成')+'<small>'+benefit(s.kind,s.level)+'</small></div></div>';
   const name=hall?'进入'+ages[target]:'研究'+discovery(s.kind as Kind,target);
   const result=benefit(s.kind,target);
   const preview=upgradeArt(s.kind as Kind,target,picture);
   if(lab)return '<button class="upgradeAction" data-cmd="locateLab">'+preview+'<span><strong>'+name+'</strong><small>'+(lab.upgrade===sim.projectFor(lab)?'研究中':'已排队')+'</small></span></button>';
   return '<button class="upgradeAction" data-cmd="upgrade" title="'+name+' · '+textCost(plan.cost)+' · '+plan.time+' 秒&#10;'+result+(hall?' · '+unlocks[target]:' · 同类建筑永久共享')+'">'+preview+
     '<span><strong>'+name+' <em>↑</em></strong><b>'+cost(plan.cost)+'<small>'+plan.time+' 秒</small></b><small class="outcome">'+(hall?unlocks[target]:result)+'</small><small id="unlock"></small></span></button>'
 }
 // One actionable level per line. The full tree remains available for
 // planning, even while this building is working on something else.
 function researchRack(s:Site,list:Role[]){
   const cards:string[]=[];
   if(s.kind==='mill'){
     cards.push('<button class="researchCard seedCard" data-cmd="autoReseed" aria-pressed="'+sim.autoReseed+'">'+
       '<span class="researchTitle">'+icon(0)+'<strong>自动补种</strong><b>'+(sim.autoReseed?'已开启':'已关闭')+'</b></span>'+
       '<span class="outcome">全城农田收完后原地重种</span><span class="researchFee">'+cost(catalogue.field.cost)+'<time>'+sim.reseedSeconds+' 秒</time></span></button>')
   }
   const add=(attr:string,badge:string,title:string,result:string,fee:readonly number[],seconds:number)=>{
     cards.push('<button class="researchCard" data-cmd="research" '+attr+'>'+
       '<span class="researchTitle">'+badge+'<strong>'+title+'</strong></span>'+
       '<span class="outcome">'+result+'</span><span class="researchFee">'+cost(fee)+'<time>'+seconds+' 秒</time></span>'+
       '<small class="requirement"></small></button>')
   };
   if(isSchool(s.kind))for(const line of branches.get(s.kind)!){
     const t=line.find(t=>!sim.learned.has(t.id));
     if(t)add('data-topic="'+t.id+'"',seal(t),t.title,t.effect,t.cost,t.time)
   }
   for(const r of list){
     if(primary(r))continue;
     const n=sim.rank(r),next=nextTier(r,n);
     if(next)add('data-study="'+r+'"','<img alt="" src="'+picture(r,n+2)+'">',next.title,effect(r,n+1),next.cost,next.time)
   }
   return cards.length?'<div class="researchRack">'+cards.join('')+'</div>':''
 }
 function updateRack(s:Site){
   orders.querySelectorAll<HTMLButtonElement>('.researchCard').forEach(b=>{
     if(b.dataset.cmd==='autoReseed')return
     const why=b.dataset.topic?sim.topicBlocker(byId.get(b.dataset.topic)!,s):sim.studyBlocker(s,b.dataset.study as Role);
     b.disabled=!!why;
     const label=b.querySelector('.requirement')!;
     if(label.textContent!==why)label.textContent=why
   })
 }
 function management(s:Site){
   const list=available(s.kind,sim.age,sim.civilization),training=list.length>0,field=s.kind==='field';
   const studies=faculties.includes(s.kind as Kind)?'<button class="studyLink" data-cmd="topics">'+(s.kind==='hall'?'城镇科技':specialized(s.kind)?'研究路线':'专项研究')+'</button>':'';
   const relocate=sim.camp(s)?'<button class="studyLink" data-cmd="relocate" title="迁移后拆除旧营，撤销只退迁营费">迁营 · '+textCost(sim.campCost)+'</button>':'';
   const links=relocate+studies+(training?'<button class="unitGuide" data-cmd="units">'+(s.kind==='dock'?'船只图鉴':'兵种进阶')+' U</button>':'')+(slots(s)?'<button data-cmd="release" title="点击让驻军出城">驻军 '+sim.garrison(s).length+'/'+slots(s)+' · 出城</button>':'')+'<button data-cmd="all">全选村民</button>'+(s.kind==='hall'?'':'<button data-cmd="base">城镇中心 B</button>');
   const heading='<h3>'+(s.kind==='market'?'贸易与研究':s.kind==='hall'?'训练与时代':s.kind==='dock'?'造船与研究':training?'训练与研究':s.kind==='gate'?'城门管理':isWall(s.kind)?'城墙管理':'科技研究 · 全城共享')+'<div>'+links+'</div></h3>'+productionBar(s);
   const rack=researchRack(s,list);
   if(rack&&specialized(s.kind)&&!training)return heading+rack;
   const trade=s.kind==='market'?'<div class="trade"><small>每笔 100 份 · 价格以黄金计</small>'+[0,1,3].map(i=>{
     const {sell,buy}=sim.market.quote(i,s.level);
     return '<div>'+icon(i)+'<button data-cmd="sell" data-i="'+i+'" title="出售 100 '+names[i]+'换 '+sell+' 黄金">卖 +'+sell+'</button><button data-cmd="buy" data-i="'+i+'" title="支付 '+buy+' 黄金买入 100 '+names[i]+'">买 −'+buy+'</button></div>'
   }).join('')+'</div>':'';
   const activity=s.kind==='gate'?'<p>'+(s.locked?'目前已锁死':'仅友方通行')+'<br><small>敌方始终无法通过</small></p><button class="go" data-cmd="toggleGate">'+(s.locked?'允许友方通行':'锁死城门')+'</button>':
     isWall(s.kind)?'<p>在此建门<br><small>选村民 → 城防 → 城门</small></p>':
     training?trade+list.map(r=>card(r,roleTitle(r,sim.rank(r)),sim.fee(r),'train','',sim.nextDuration(s,r))).join('')+
     '<div class="queueInfo"><p id="workStatus"></p><button class="go" data-cmd="undo">'+(s.kind==='dock'?'撤回一艘':'撤回一名')+'</button></div>':
     field?'<p id="workStatus"></p><button class="go" data-cmd="gather">'+(s.amount?'派空闲村民':'补种 · 45 木材')+'</button>':
     specialized(s.kind)?'<p>'+benefit(s.kind,s.level)+'<br><small>点击查看费用、条件与研究进度</small></p>':
     '<p>'+benefit(s.kind,s.level)+'<br><small>'+(s.level<maxAge?'研究后 · '+benefit(s.kind,s.level+1):'已研究全部科技')+'</small></p>';
   const action=specialized(s.kind)?'':upgradeCard(s);
   return heading+'<div class="management'+(s.kind==='dock'?' dockMenu':'')+(training?' troops batch':'')+(action?'':' fullOffer')+'"><div class="offer">'+activity+'</div>'+action+'</div>'+rack
 }
 const guiders='<button class="go" data-cmd="all">全选村民 V</button><button class="go" data-cmd="base">城镇中心 B</button>';
 function panel(s:Site|undefined,group:Person[]){
   const builders=group.some(u=>builder(u.role));
   if(!s&&(!group.length||builders&&!group.some(military)))return '<h3><div>'+['城镇','军事','城防'].map((n,i)=>'<button class="'+(i===tab?'chosen':'')+'" data-cmd="tab" data-i="'+i+'">'+n+'</button>').join('')+'</div><div>'+(builders?'<button data-cmd="enter">驻军</button><button data-cmd="stop">停止</button><button data-cmd="deposit">交付物资</button>':'<small>就近派 1 名空闲村民</small><button data-cmd="all">全选村民 V</button>')+'<button data-cmd="base">城镇中心 B</button></div></h3><div class="cards">'+catalogHtml()+'</div>';
   if(s&&s.progress<1)return '<h3>施工管理</h3><div class="offer"><p id="workStatus"></p><button class="go" data-cmd="resume">派空闲村民</button><button class="go" data-cmd="cancel">撤销工地</button></div>';
   if(s?.building)return management(s);
   if(s?.kind==='fish')return '<h3>鱼群</h3><div class="offer"><p>剩余 '+s.amount+' 食物 · 选中渔船右击这里捕鱼</p>'+guiders+'</div>';
   if(!s&&group.length&&group.every(u=>vessel(u.role)&&civilian(u.role))){
     const boat=group.some(u=>u.role==='transport');
     const hint=group.length===1?roles[group[0].role].description:'右击水面下达航行指令，单选一艘船查看用途。';
     return '<h3>舰队指令<div><button data-cmd="units">船只图鉴 U</button></div></h3><div class="offer"><p>'+hint+'</p>'+
       (boat?'<button class="go" data-cmd="disembark">靠岸卸载</button>':'')+
       '<button class="go" data-cmd="stop">停止</button><button class="go" data-cmd="navalTech">船坞科技</button></div>'
   }
   if(s&&s.kind in resources)return '<h3>'+title(s)+'<small>选择村民后右击目标</small></h3><div class="offer"><p id="workStatus"></p><button class="go" data-cmd="gather">派空闲村民</button>'+guiders+'</div>';
   if(!s&&group.length&&group.every(u=>civilian(u.role)))return '<h3>经济单位<div><button data-cmd="units">兵种进阶 U</button></div></h3><div class="offer"><p>'+roles[group[0].role].description+'</p><button class="go" data-cmd="stop">停止</button><button class="go" data-cmd="deposit">交付物资</button></div>';
   if(!s&&group.length){
     const troops=group.filter(military),sea=group.every(u=>vessel(u.role))
     const options=(items:Record<string,string>,cmd:string,on:(id:string)=>boolean,hints:string[])=>
       '<div class="tacticRow">'+Object.entries(items).map(([id,name],i)=>'<button data-cmd="'+cmd+'" data-'+cmd+'="'+id+'" title="'+hints[i]+'" aria-pressed="'+on(id)+'" class="go '+(on(id)?'chosen':'')+'">'+name+'</button>').join('')+'</div>'
     const formation=options(formations,'shape',id=>group.every(u=>(u.shape??sim.formation)===id),
       ['紧凑行军','展开正面','通过狭道','保护攻城与辅助单位','拉开间距，降低范围伤害','左右分列'])
     const stance=options(stances,'stance',id=>troops.every(u=>stanceOf(u)===id),
       ['主动接敌并追击','短距离追击后返回','只攻击射程内的敌人','只执行指定攻击'])
     const list=[['advance','攻击移动','F','沿途迎敌，战斗后继续前进'],['patrol','巡逻','P','按住 Shift 追加巡逻点'],['guard','护卫','K','保护单位、建筑或数字编队'],['follow','跟随','L','跟随单位或数字编队，不主动攻击'],['defend','守区','I','到达指定位置，迎敌后返回'],['hold','驻守','X','留在原地，范围内自动迎敌'],['stop','停止','','清空单位指令']]
     const eligible=troops.filter(canRetreat),retreat=eligible.length>0&&eligible.every(u=>u.retreat)
     if(eligible.length)list.push(['retreat','伤兵撤退','','生命降至 25% 时取消当前任务，撤回主城一次'])
     if(!sea)list.push(['enter','驻军','J','进入己方主城、城堡或哨站'])
     if(group.some(u=>vehicle(u.role)))list.push(['disembark','下车','','让车内乘员在附近下车'])
     if(group.some(u=>u.role==='transport'))list.push(['disembark','靠岸卸载','','靠岸卸载'])
     const queue=group.find(u=>u.orders?.length)?.orders
     const queued=queue?'<button data-cmd="cancelNext" title="'+queue.slice(0,5).map(o=>(o.mode==='move'?'移动':commands[o.mode])+' ('+Math.round(o.x)+', '+Math.round(o.z)+')').join(' → ')+'">撤回下一项 · '+queue.length+'</button>':''
     return '<h3>'+(sea?'舰队指令':'部队指令')+'<div>'+queued+(sea?'<button data-cmd="navalTech">船坞科技</button>':'')+'<button class="unitGuide" data-cmd="units">兵种进阶 U</button></div></h3><div class="tactics">'+list.map(([cmd,label,key,hint])=>'<button data-cmd="'+cmd+'" title="'+hint+'" class="go '+(cmd===aim||cmd==='retreat'&&retreat||cmd==='hold'&&group.every(u=>u.hold)||group.every(u=>u.link===cmd)?'chosen':'')+'">'+label+(key?'<small>'+key+'</small>':'')+'</button>').join('')+'</div>'+stance+formation
   }
   return '<h3>领地指令</h3><div class="offer"><p>选择村民采集、建造。<br>点击城镇中心训练新村民。</p>'+guiders+'</div>'
 }
 function refresh(force=false){
   if(watching){observer?.refresh();return}
   if(movingCamp?.removed)cancel();
   if(land.focus?.removed){land.focus=undefined;dirty=true}
   const group=party(),s=land.focus,u=group[0],k=s?.kind||u?.role||'hall';
   const key=(s?[s.id,s.kind,s.tickets?.join(','),s.waiting?.map(j=>j.ticket).join(','),s.upgrade?.ticket,s.queue,s.kind==='market'?sim.market.base.join(','):'',s.locked,sim.autoReseed,s.amount>0,sim.traits.serial?s.line?.at(-1):'',s.upgrade?.toGate,s.progress===1,s.level,sim.researchAt(s.kind)?.id,s.upgrade?.role,s.upgrade?.topic,sim.learned.size,...available(s.kind,sim.age,sim.civilization).map(r=>sim.rank(r)),sim.garrison(s).length].join('-'):group.map(p=>[p.id,p.rank,p.hold,p.retreat,p.stance,p.shape,p.link,p.orders?.length].join(':')).join(',')+sim.formation)+'-'+active+'-'+sim.age+'-'+sim.buildings.filter(b=>b.progress===1).length;
   if(force||dirty||key!==previous){
     previous=key;dirty=false;
     orders.innerHTML=panel(s,group);
     el<HTMLImageElement>('face').src=picture(k,s?.building||k==='hall'?sim.age:1+(u?.rank||0));
     el('portrait').querySelector('h3')!.textContent=s?label(s)+(s.building?' · '+ranks[sim.age]:''):u?(group.length===1?unitTitle(u):(group.every(m=>m.role==='worker')?'村民':group.every(m=>vessel(m.role))?'舰队':'队伍')+' × '+group.length):sim.pack?textOf(sim.pack).name:'西境王国';
     el('ageName').textContent=ages[sim.age];
     el('ageSteps').querySelectorAll('i').forEach((node,i)=>node.className=sim.age===i+1?'current':sim.age>i+1?'passed':'');
   }
   sim.stock.forEach((n,i)=>el('r'+i).textContent=''+n);
   el('r4').textContent=sim.units.length+' / '+sim.capacity;
   el('r4').parentElement!.parentElement!.title='人口 · '+sim.reserved+' 名训练中';
   el('idle').querySelector('b')!.textContent=''+sim.active.filter(a=>a.role==='worker'&&a.job==='idle').length;
   const max=s?(s.building?maximum(s):s.max):group.reduce((a,p)=>a+maximum(p),0);
   const life=s?(s.building?health(s):s.amount):group.reduce((n,p)=>n+health(p),0);
   el('life').textContent=max?life+' / '+max+(s&&!s.building?' 储量':' 生命'):ages[sim.age];
   el('hp').style.visibility=s&&!s.building||life>0&&life<max?'visible':'hidden';
   el('hp').firstElementChild!.setAttribute('style','width:'+(max?life/max*100:100)+'%');
   const desc=el('personStatus');
   if(s)desc.textContent=buildingInfo(s);
   else if(!u)desc.textContent='已建成 '+sim.buildings.filter(b=>b.progress===1).length+' 座建筑';
   else if(group.every(m=>vessel(m.role))){
     const aboard=group.filter(m=>m.role==='transport').reduce((n,m)=>n+sim.garrison(m).length,0);
     desc.textContent=group.length>1?'已选择 '+group.length+' 艘'+(aboard?' · 乘员 '+aboard+' 人':' · 右击水面航行'):
       caption(u)+(u.role==='fishing'?' · 载鱼 '+u.load+' / '+sim.capacityOf(u):u.role==='trader'?' · 两港贸易':'')
   }else{
     const jobs=new Set(group.map(caption));
     const load=group.reduce((n,m)=>n+m.load,0);
     desc.textContent=(jobs.size===1?caption(u):'分工作业')+(load?' · 携带 '+load+(group.length===1?' '+names[u.good]:' 份物资'):u.role==='worker'?' · 可采集或建造':u.role==='merchant'?' · 指定商路':' · '+(u.orders?.length?'排队 '+u.orders.length:'右键移动'))
   }
   if(!s&&u?.role==='siegetower'&&group.length===1)desc.textContent=caption(u)
   if(!s&&u&&roles[u.role].power&&group.every(m=>m.role===u.role)){
     const r=u.role;
     if(!u.orders?.length)desc.textContent=(group.length===1?caption(u):'已选择 '+group.length+(vessel(r)?' 艘':' 人'));
     if(r==='siege'||r==='trebuchet'||r==='petard')desc.append(' · 对建筑 '+Math.round(buildingDamage(sim,r,u.rank,r==='siege'?sim.garrison(u).length:0)));
     desc.appendChild(document.createElement('br'));
     const shield=group.length===1?shieldLine(sim,u):0;
     desc.append((rangedHit(r)?'远攻 ':'近攻 ')+power(sim,r)+'　近防 '+armor(sim,r,false)+'　远防 '+(armor(sim,r,true)+shield));
   }
   if(!s&&group.length&&sim.traits.shieldLine&&group.some(p=>roles[p.role].family==='foot')){
     const n=group.filter(p=>shieldLine(sim,p)).length;
     desc.firstChild!.textContent=shieldHint(sim.pack!,n,true)
   }
   if(!s&&u&&sim.traits.highGround){
     const archers=group.filter(p=>roles[p.role].family==='ranged');
     if(archers.length){
       const levels=archers.map(altitude),low=Math.min(...levels),high=Math.max(...levels);
       desc.firstChild!.textContent='地势 '+(low/100).toFixed(2)+(low===high?'':'–'+(high/100).toFixed(2))+slopeHint(sim.pack!)
     }
   }
   orders.querySelectorAll<HTMLElement>('.buildCard').forEach(c=>{
     const id=c.dataset.kind!;
     c.classList.toggle('active',active===id);c.classList.toggle('poor',!!sim.short(catalogue[id as Kind]?.cost||sim.fee(id as Role)));
   });
   const info=el('workStatus');
   if(info&&s){
     const count=sim.units.filter(a=>a.target===s.id&&(a.job==='collect'||a.job==='build')).length;
     if(planned(s))info.textContent='已预付材料 · '+(count?count+' 人前往施工':'等待派工');
     else if(s.progress<1)info.innerHTML=count+' 名村民 · '+(count?'施工中':'等待复工')+'<progress value="'+s.progress+'"></progress>';
     else if(roster(s.kind)){
       info.title=sim.production(s).map(({project:p,role:r})=>p?projectName(s,p):roleTitle(r!,sim.rank(r!))).join(' → ');
       info.innerHTML=s.upgrade?'研究中<br>'+sim.workload(s)+'/5':s.queue?roleTitle(sim.troop(s),sim.rank(sim.troop(s)))+'<br>'+sim.workload(s)+'/5 · '+Math.floor(s.training*100)+'%<progress value="'+s.training+'"></progress>':s.kind==='market'?'商队自动<br>往返主城':s.kind==='dock'&&!s.rally?'渔船自动<br>出港捕鱼':s.rally?'已设置<br>集结点':'右击设置<br>集结点';
       orders.querySelector<HTMLElement>('[data-cmd="undo"]')!.hidden=!s.queue;
     }else info.textContent=buildingInfo(s)+' · '+count+' 人在此工作';
   }
   if(s?.building&&s.progress===1)updateRack(s);
   const project=s?.building&&s.progress===1?s.upgrade:undefined;
   if(project){
     const job=project,p=job.elapsed/job.time;
     el<HTMLProgressElement>('spendTime').value=p;
     el('eta').textContent=Math.floor(p*100)+'% · 还需 '+Math.ceil(job.time-job.elapsed)+' 秒';
   }
   if(s?.building&&el('unlock')){
     const reason=sim.upgradeBlocker(s),unlock=el('unlock');
     unlock.textContent=reason;
     unlock.closest('button')!.classList.toggle('locked',!!reason);
   }
   tip.textContent=aim==='guard'||aim==='follow'?commands[aim]+' · 选择目标或按编队数字':movingCamp?'迁营 · 左键选址后拆除旧营，撤销只退迁营费 · 右键取消':s&&sim.camp(s)?sim.campBlocker(s)||'可迁营 · 就近指派一名村民，重建用时减少 '+(100-sim.traits.relocate!.timePercent)+'%':s&&sim.traits.serial&&available(s.kind,sim.age,sim.civilization).some(r=>sim.serialFor(r))?'同型单位连续排队，第二件起用时减少 '+(100-sim.traits.serial.timePercent)+'%':active==='gate'?'左键点击己方已建成的木墙或石墙 · 自动对齐 · 右键取消':isWall(active)?'左键拖墙 · 自动接合墙体、建筑和树林 · Shift 连建 · 右键取消':active==='dock'?'船坞中心对准岸线 · R 旋转 · 左键建造':s?.kind==='dock'?'右击水面设置集结点 · 无集结点时渔船自动捕鱼':u&&vehicle(u.role)&&!aim?roles[u.role].description:u&&vessel(u.role)?u.role==='transport'?'右击水面航行 · 右击岸边登陆':u.role==='trader'?'右击另一座己方船坞开始贸易':u.role==='fishing'?'右击鱼群捕鱼 · 满载后自动回港':'右击水面航行 · 右击敌军进攻':aim?commands[aim]+' · 左击目标，Esc 取消':active?catalogue[active].title+' · 左键建造，Shift 连建，R 旋转':paused?'已暂停 · 空格继续':project?.toGate?'改建中 · 取消可退回全部物资':project?'研究中 · 取消可退回全部物资':s?.gateBase?'完工前原墙挡路 · 撤销工地可恢复原墙并退回城门材料':s?.kind==='gate'?'锁死后，双方都无法通行':isWall(s?.kind)?'封建时代选中村民，在「城防」选择城门后点击这段墙':s?.kind==='hall'&&sim.age<maxAge?'下个时代 · '+unlocks[sim.age+1]:s?.building?'每项科技只需研究一次 · 同类建筑共享':workers().length?'右键采集、移动或维修 · 按 1–9 建造':group.length?'Ctrl / ⌘ + 数字编队 · Shift 追加路线 · 双击选同类':s?'按 V 选择全部村民  ·  句号选择空闲村民':'左键选择  ·  右键移动  ·  H 操作说明';
   const got=sim.delivered.reduce((n,m)=>n+m,0)>0,house=sim.buildings.some(b=>b.kind==='house'&&b.progress===1),trained=sim.units.filter(a=>a.role==='worker').length>3;
   const hall=freeHall(),job=sim.projectFor(hall),waiting=job&&job!==hall.upgrade,age=sim.age;
   const percent=job?Math.floor(100*job.elapsed/job.time):0;
   const next=ages[age+1],reason=sim.upgradeBlocker(hall);
   el('ageTarget').textContent=job?next+' · '+(waiting?'已排队':percent+'%'):next?'迈向'+next+' ›':'帝国时代 · 最高时代';
   el('ageFill').style.width=percent+'%';
   el('ageTrack').classList.toggle('available',!reason);
   const tutorial=age===1&&(!got||!house||!trained)&&!job&&!!reason;
   const goalText=tutorial?'<strong>开拓领地　'+(+got+Number(house)+Number(trained))+' / 3</strong>'+(!got?'右击树木或浆果丛，送回第一批物资':!house?'选择村民，建造第一座住宅':'选中城镇中心，训练一名新村民'):
     waiting?next+' · 已排队':job?'时代升级中 · 还需 '+Math.ceil(job.time-job.elapsed)+' 秒':!next?'按 Y 查看全城科技':reason||'条件已满足 · 按 B 推进时代';
   if(lastGoal!==goalText)goal.innerHTML=lastGoal=goalText;
   const clock=Math.floor(sim.time);
   el('clock').textContent=String(Math.floor(clock/60)).padStart(2,'0')+':'+String(clock%60).padStart(2,'0')
 }

 const freeHall=()=>sim.advancing||sim.productionSite('hall')||(sim.capital??sim.sites[0]);
 const selectHall=()=>focus(freeHall(),true);
 el('ageTrack').onclick=selectHall;
 function showTech(){
   treePanel.classList.remove('units','scholar');
   treePanel.querySelector('h2')!.textContent=sim.pack?textOf(sim.pack).name+' · 科技树':'西境科技树';
   el('treeContent').innerHTML=techOverview(sim,land.focus,picture);
   if(!treePanel.open)menu(treePanel);
   treePanel.scrollLeft=treePanel.scrollTop=0;
 }
 function showSchool(k:Kind,id?:string){
   treePanel.classList.remove('units');treePanel.classList.add('scholar');
   treePanel.querySelector('h2')!.textContent=sim.pack?textOf(sim.pack).name+' · 科技树':'西境科技树';
   el('treeContent').innerHTML=schoolPage(sim,k,id,land.focus,picture,cost);
   if(!treePanel.open)menu(treePanel);
   treePanel.scrollLeft=treePanel.scrollTop=0;
   if(id&&innerWidth<760)treePanel.querySelector('.studySheet')?.scrollIntoView({block:'nearest'})
 }
 const facility=(r:Role)=>sim.productionSite(trainer[r],land.focus);
 function showUnits(r:Role='guard'){
   treePanel.classList.remove('scholar');treePanel.classList.add('units');
   treePanel.querySelector('h2')!.textContent='兵种、船只与进阶';
   const spec=roles[r],n=sim.rank(r),next=nextTier(r,n),k=trainer[r];
   const lab=facility(r),fleet=fleetLine(r),topic=fleet?fleet+(n+1):undefined;
   const studying=topic?sim.workingOn(topic):sim.studying(r);
   const studyJob=studying&&sim.projectFor(studying,topic,topic||primary(r)?undefined:r);
   const locked=spec.age>sim.age;
   const reason=locked?ages[spec.age]+'开放':!lab?'需建造'+catalogue[k].title:sim.studyBlocker(lab,r);
   const roleCard=(id:Role)=>{
     const v=roles[id],level=sim.rank(id);
     return '<button data-unit="'+id+'" class="unitCell '+(r===id?'picked ':'')+(sim.age<v.age?'future':'')+'"><i>'+ranks[v.age]+'</i><img src="'+picture(id,level+1)+'" alt=""><b>'+roleTitle(id,level)+'</b><small>'+catalogue[v.kind].title+'</small></button>'
   };
   const rows=(Object.keys(groups) as Family[]).map(f=>'<section><h4>'+groups[f]+'</h4>'+allRoles.filter(id=>sim.permits(id)&&roles[id].family===f).map(roleCard).join('')+'</section>').join('');
   const branch=[spec.title,...rankNames(r)].map((name,i)=>{
     const age=i?tierAge(r,i):spec.age;
     const state=i===n&&!locked?'当前':i<n?'已完成':i===n+1&&studyJob?(studying?.upgrade===studyJob?'研究中':'已排队'):ages[age].replace('时代','');
     return '<div class="'+(i===n&&!locked?'now':i<n?'past':'')+'"><img src="'+picture(r,i+1)+'" alt=""><span>'+name+(i?'<small class="outcome">'+(fleetLine(r)?byId.get(fleetLine(r)+i)!.effect:effect(r,i))+'</small>':'')+'</span><small>'+state+'</small></div>'
   }).join('');
   const count=sim.units.filter(u=>u.role===r).length;
   const status=ages[spec.age]+' · '+catalogue[k].title+' · 已有 '+count;
   const boost=power(sim,r);
   const cells=[['生命',spec.hp+n*12+(r==='worker'&&sim.learned.has('loom1')?15:0)],[boost?(rangedHit(r)?'远攻':'近攻'):'攻击',boost||'—'],['近防',armor(sim,r,false)],['远防',armor(sim,r,true)],[r==='cantor'||r==='healer'?'范围':'射程',r==='trebuchet'||r==='ballista'?(r==='ballista'?boltMinRange:trebuchetMinRange)+'–'+reach(sim,r):reach(sim,r)||'—'],['移速',+sim.speedOf(r).toFixed(2)]];
   const research=vessel(r)?'<div class="advanceNote"><button class="go" data-school="dock">船坞科技与战船升级 ›</button></div>':studyJob?'<div class="advanceNote">'+(studying?.upgrade===studyJob?'研究中 · 剩余 '+Math.ceil(studyJob.time-studyJob.elapsed)+' 秒':'已排队')+'</div><button class="go" data-book="cancel" data-ticket="'+(studyJob.ticket??0)+'" data-r="'+r+'">取消并退款</button>':
     next?'<div class="advanceNote">'+effect(r,n+1)+'</div><button class="promote" data-book="study" data-r="'+r+'" '+(reason?'disabled':'')+'><strong>'+(reason||'研究'+next.title)+'</strong><span>'+cost(next.cost)+'　'+next.time+' 秒</span></button>':
     '<div class="advanceNote">'+(r==='worker'?'当前负重 '+sim.carry+' · <button class="go" data-school="hall">城镇中心科技 ›</button>':'此兵种已完成全部进阶')+'</div>';
   const button=lab&&!locked?'<button class="go" data-book="train" data-r="'+r+'">训练 · '+sim.nextDuration(lab,r)+' 秒</button>':'';
   const bonus=advantage(r);
   const notes=[];
   if(boost>spec.power+2*n)notes.push('攻击 +'+(boost-spec.power-2*n));
   const armorBoost=armor(sim,r,false)-baseArmor[r][0];
   if(armorBoost)notes.push('近防 +'+armorBoost);
   const rangedBoost=armor(sim,r,true)-baseArmor[r][1];if(rangedBoost)notes.push('远防 +'+rangedBoost);
   if(reach(sim,r)>spec.reach)notes.push('射程 +'+(reach(sim,r)-spec.reach));
   const extras=notes.length?'<br><em>科技加成　'+notes.join(' · ')+'</em>':'';
   const visibleRoles=allRoles.filter(id=>sim.permits(id));
   const risks=visibleRoles.filter(id=>id!==r&&matchup(id,r)>1).sort((a,b)=>Number(roles[b].age<=sim.age)-Number(roles[a].age<=sim.age)).slice(0,3);
   const counters=risks.length?'<div class="counterList">受制于 '+risks.map(id=>'<button data-unit="'+id+'">'+roles[id].title+'</button>').join('')+'</div>':'';
   el('treeContent').innerHTML='<div class="bookTop"><button class="go" data-book="town">‹ 城镇科技</button><span>已开放 '+visibleRoles.filter(id=>roles[id].age<=sim.age).length+' / '+visibleRoles.length+'　·　每项进阶只需研究一次，现有与新训单位同步生效</span></div>'+
    '<div class="bookLayout"><div class="muster">'+rows+'</div><div class="unitSheet">'+
    '<div class="identity"><img alt="" src="'+picture(r,n+1)+'"><div><small>'+groups[spec.family]+'　◆　'+ranks[spec.age]+'</small><h3>'+roleTitle(r,n)+'</h3><span>'+status+'</span></div></div>'+
    '<div class="numbers">'+cells.map(([a,b])=>'<div><small>'+a+'</small><b>'+b+'</b></div>').join('')+'</div>'+
    '<p>'+spec.description+extras+(bonus?'<br><em>优势对局　'+bonus+'</em>':'')+(r==='cantor'?'<br><em>'+effect(r,n)+'</em>':'')+'</p>'+counters+
    '<div class="enlist"><span>'+cost(sim.fee(r))+'</span>'+button+'<button class="go" data-branch="'+k+'">'+(lab?'前往':'建造')+catalogue[k].title+'</button></div>'+
    '<h4>进阶路线</h4><div class="tiers">'+branch+'</div>'+research+'</div></div>';
   if(!treePanel.open)menu(treePanel);
   treePanel.scrollTop=0;treePanel.scrollLeft=0;
 }
 el('rosterLink').onclick=()=>showUnits(land.focus&&roster(land.focus.kind)||party().find(u=>!civilian(u.role))?.role||'guard');
 el('techLink').onclick=showTech;
 treePanel.onclick=e=>{
   const b=(e.target as HTMLElement).closest('button');if(!b)return;
   const data=b.dataset;
   const school=(data.school||data.campus) as Kind;
   if(school&&faculties.includes(school))return showSchool(school);
   const faculty=data.faculty as Kind;
   if(data.lesson)return showSchool(faculty,data.lesson);
   if(data.investigate){
     const option=curriculum(sim,faculty,land.focus,picture).flat().find(t=>t.id===data.investigate);
     const lab=option?.lab;
     if(!option||!lab||option.reason||option.done)return showSchool(faculty,data.investigate);
     const ok=option.topic?controls(sim).startTopic(lab,option.id):option.role?controls(sim).study(lab,option.role):controls(sim).startUpgrade(lab);
     if(ok){treePanel.close();focus(lab,true);refresh(true)}
     else showSchool(faculty,data.investigate);
     return
   }
   if(data.withdraw){
     const lab=sim.site(Number(data.lab));
     if(lab)controls(sim).cancelUpgrade(lab,Number(data.ticket));
     showSchool(faculty,data.withdraw);refresh(true);return
   }
   if(b.dataset.unit)return showUnits(b.dataset.unit as Role);
   if(b.dataset.book==='town')return showTech();
   if(b.dataset.book==='study'||b.dataset.book==='train'){
     const r=b.dataset.r as Role,lab=facility(r);
     if(!lab)return;
     treePanel.close();focus(lab,true);
     if(b.dataset.book==='study')controls(sim).study(lab,r);else controls(sim).recruit(lab,r,e.shiftKey);
     refresh(true);return
   }
   if(b.dataset.book==='cancel'){
     const lab=sim.studying(b.dataset.r as Role);
     if(lab){controls(sim).cancelUpgrade(lab,Number(data.ticket));showUnits(b.dataset.r as Role);refresh(true)}
     return
   }
   treePanel.close();
   const k=b.dataset.branch as Kind;if(!k)return;
   if(k==='hall')return selectHall();
   if(sim.age<requiredAge(k))return notice(ages[requiredAge(k)]+'开放'+catalogue[k].title);
   const existing=sim.researchAt(k)||sim.buildings.filter(s=>s.kind===k).sort((a,b)=>b.progress-a.progress)[0];
   if(existing)focus(existing,true);else{if(!workers().length)clear();choose(k)}
 };
 function selectArmy(){
   const army=sim.active.filter(u=>!civilian(u.role));
   if(!army.length)return notice('先在兵营训练部队');
   clear();for(const u of army)sel.add(u.id);refresh(true)
 }
 if(duel){
   el('armyPick').onclick=selectArmy;
   const set=(i:number)=>{
     duel!.setDifficulty(i);
     prefs.querySelectorAll<HTMLElement>('[data-difficulty]').forEach(b=>b.classList.toggle('on',Number(b.dataset.difficulty)===i));
     el('mission').textContent=difficulties[i]+(duel!.red.pack?' · 对手 '+textOf(duel!.red.pack).name:' · 摧毁东北方敌方主城')
   };
   if(!net)set(duel.difficulty);
   prefs.querySelectorAll<HTMLElement>('[data-difficulty]').forEach(b=>b.onclick=()=>{set(Number(b.dataset.difficulty));save()})
 }
 el('modeLink').onclick=()=>{if(save()||confirm('当前进度无法保存，仍然切换模式吗？'))nav(duel?'town':'duel')};
 const overview=watching?undefined:battleHud(sim,hud,caption,p=>{if(v.wide)v.inspect();v.center(p.x,p.z)},b=>focus(b,true),(g,center)=>{
   if(aim==='guard'||aim==='follow')return assignLink(g.map(u=>u.id))
   clear();for(const u of g)sel.add(u.id)
   if(center&&g.length)v.center(g[0].x,g[0].z)
   refresh(true)
 },duel?land.recon:undefined)
 const end=el<HTMLDialogElement>('conclusion');
 end.oncancel=e=>e.preventDefault();
 el('again').onclick=()=>{saveEnabled=false;localStorage.removeItem(saveKey);location.reload()};
 el('returnTown').onclick=()=>{save();nav('town')};
 function result(){
   if(!duel?.winner||end.open)return;
   const won=duel.winner==='blue';
   end.querySelector('h2')!.textContent=won?islands||forestMap?region+'大捷':'河谷大捷':'主城失守';
   const fallen=won?duel.red.pack:sim.pack;
   end.querySelector('p')!.textContent=(fallen?textOf(fallen).name+' · 主城已陷落':won?'东境主城已陷落':'西境主城已陷落')+' · '+ages[sim.age]+' · '+el('clock').textContent;
   if(net){
     end.querySelector('h2')!.textContent=watching?'对局结束':won?'我方获胜':'我方战败'
     end.querySelector('p')!.textContent='队伍 '+net.winningTeam+' 获胜 · '+el('clock').textContent
   }
   if(duel.winner==='draw'){
     end.querySelector('h2')!.textContent='平局'
     end.querySelector('p')!.textContent=el('clock').textContent
   }
   end.querySelector('p')!.insertAdjacentHTML('afterend',reportHtml(reportRows(net?.players??[sim,duel.red])))
   save();menu(end)
 }

 function tactic(cmd:string){
   const group=party();if(!group.length)return notice('请先选择单位');
   cancel();
   if(cmd==='stop'||cmd==='hold'){
     controls(sim).groupAction(cmd,group)
   }else aim=cmd as typeof aim;
   refresh(true)
 }
 orders.onclick=e=>{
   const b=(e.target as HTMLElement).closest('button');if(!b)return;
   const s=land.focus,cmd=b.dataset.cmd;
   const free=sim.active.filter(u=>u.role==='worker'&&u.job==='idle');
   if(cmd==='navalTech')showSchool('dock');
   if(cmd==='disembark')controls(sim).groupAction('unload',party());
   if(cmd==='units')showUnits(party()[0]?.role||roster(s!.kind));
   if(cmd==='choose')choose(b.dataset.kind as Kind);
   if(cmd==='base')selectHall();
   if(cmd==='all')pickAll();
   if(cmd==='tab'){cancel();tab=Number(b.dataset.i)}
   if(cmd==='shape'){controls(sim).setFormation(b.dataset.shape as Formation,party());dirty=true;notice('下次行军采用所选阵型')}
   if(cmd==='retreat'){
     const group=party().filter(canRetreat),on=!group.every(u=>u.retreat)
     controls(sim).setRetreat(group,on);dirty=true
     notice(on?'生命降至 25% 时撤回主城一次':'已关闭伤兵撤退')
   }
   if(cmd==='stance'){controls(sim).setStance(party(),b.dataset.stance as Stance);dirty=true}
   if(cmd==='cancelNext'){controls(sim).cancelNext(party());dirty=true}
   if(cmd&&['guard','follow','defend','hold','stop','enter','advance','patrol'].includes(cmd))tactic(cmd);
   if(cmd==='release'&&s){
     const units=sim.garrison(s);if(!units.length)return notice('选择单位，按 J 后点击这座建筑即可驻军');
     controls(sim).release(s);clear();for(const u of units)sel.add(u.id);refresh(true);return
   }
   if(cmd==='deposit'){
     const loaded=workers().filter(u=>u.load);if(!loaded.length)notice('选中的村民还没有携带物资');
     controls(sim).groupAction('deposit',loaded)
   }
   if(s){
     if(cmd==='topics')showSchool(s.kind as Kind);
     if(cmd==='visitLab')showSchool(b.dataset.school as Kind,subjectId(s.kind as Kind,Math.min(4,s.level+1)));
     if(cmd==='locateLab'){const lab=sim.researchAt(s.kind);if(lab)focus(lab,true)}
     if(cmd==='removeSlot'){
       if(b.dataset.type==='train')controls(sim).undoTraining(s,Number(b.dataset.ticket));
       else controls(sim).cancelUpgrade(s,Number(b.dataset.ticket))
     }
     if(cmd==='relocate'){
       const reason=sim.campBlocker(s);
       if(reason)return notice(reason);
       cancel();movingCamp=s;active=s.kind as Kind;rot=s.rotation;refresh(true);return
     }
     if(cmd==='toggleGate')controls(sim).toggleGate(s);
     if(cmd==='upgrade')controls(sim).startUpgrade(s);
     if(cmd==='refund')controls(sim).cancelUpgrade(s,Number(b.dataset.ticket));
     if(cmd==='sell'||cmd==='buy')controls(sim).trade(s,Number(b.dataset.i),cmd==='buy');
     if(cmd==='train')controls(sim).recruit(s,b.dataset.kind as Role,e.shiftKey);
     if(cmd==='research'){
       if(b.dataset.topic)controls(sim).startTopic(s,b.dataset.topic);
       else if(b.dataset.study)controls(sim).study(s,b.dataset.study as Role)
     }
     if(cmd==='autoReseed')controls(sim).setAutoReseed(s,!sim.autoReseed)
     if(cmd==='undo')controls(sim).undoTraining(s,s.tickets?.at(-1)??s.queue);
     if(cmd==='cancel'){controls(sim).cancel(s);clear();refresh(true)}
     if(cmd==='resume'||cmd==='gather'){
       const u=free.sort((a,b)=>dist(a,s)-dist(b,s))[0];
       if(!u)notice('没有空闲村民');
       else if(s.kind==='field'&&s.progress===1&&!s.amount&&sim.short(catalogue.field.cost))notice(sim.short(catalogue.field.cost));
       else if(controls(sim).orders([u],s,s))notice('已指派一名村民')
     }
   }
   refresh()
 };
 const track=(u:Person)=>{v.tracking=u.id;v.angle=.345;v.zoom=8.2;v.yaw=u.angle+.53};
 function follow(){
   if(v.tracking>=0)land.home();else if(party()[0])track(party()[0]);else notice('请先选择单位')
 }
 function pause(){if(net)return notice('联机对战中无法单人暂停');paused=!paused;el('freeze').querySelector('use')!.setAttribute('href',paused?'#play':'#pause');refresh()}
 function speed(){if(net)return;rate=rate===2?.5:rate*2;el('speed').textContent=rate+'×'}
 function menu(d:HTMLDialogElement){session?.comms.close();if(down?.start)cancel();v.keys.clear();setCursor('default');cursor.hidden=true;d.showModal()}
 el('idle').onclick=idle;el('freeze').onclick=pause;el('speed').onclick=speed;
 el('settings').onclick=()=>menu(prefs);el('guide').onclick=()=>menu(help);el('resetView').onclick=()=>land.home();
 el('save').onclick=()=>{if(save()){prefs.close();notice('进度已保存')}};
 if(SITE_BUILD)el('gamesHome').onclick=()=>{
   if(save()||confirm('进度无法保存，仍然离开游戏吗？'))location.href='./'
 };
 el('newTown').onclick=()=>{
   if(confirm('重新开局会替换当前领地及其进度。确定重新开局吗？')){
     saveEnabled=false;try{localStorage.removeItem(saveKey)}catch{}location.reload()
   }
 };
 el('swapValley').onclick=()=>switchMap(grand?'群雄之地.html':grandFile);
 el('swapSize').onclick=()=>switchMap(huge?grandFile:hugeFile);
 function switchMap(file:string){
   if(!save()&&!confirm('进度无法保存，仍然切换地图吗？'))return;
   const path=new URL(SITE_BUILD?'./play.html':file,location.href);
   if(SITE_BUILD)path.searchParams.set('map',file===hugeFile?'highland':file===grandFile?'grand':'valley');
   if(skirmish)path.hash='duel';
   location.href=path.href
 };
 el('drill').onclick=()=>{if(save()||confirm('浏览器无法保存这次进度，仍然前往演武沙盘吗？'))nav('drill')};
 el('wide').onclick=async()=>{try{
    if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();
    prefs.close()
   }catch{el('saveInfo').textContent='请使用系统全屏快捷键。'}};
 prefs.querySelectorAll<HTMLElement>('[data-level]').forEach(b=>b.onclick=()=>{
   land.quality=Number(b.dataset.level);land.resize();
   for(const k of prefs.querySelectorAll('[data-level]'))k.classList.toggle('on',b===k);
 });
 for(const b of help.querySelectorAll('button'))b.onclick=()=>help.close();
 prefs.querySelector<HTMLElement>('.x')!.onclick=el('continue').onclick=()=>prefs.close();
 const flag=el('marker');let flagTimer=0;
 const mini=canvas('mini');
 if(duel&&!duel.practice&&!watching){
   const toggle=document.createElement('button'),tip=document.createElement('span')
   toggle.id='intelToggle';tip.id='intelTip'
   const map=mini.parentElement!
   map.append(toggle,tip)
   const update=()=>{
     toggle.textContent=land.recon.enabled?'目击 ✓':'目击'
     toggle.title='空心标记为最后目击位置，点击切换'
     toggle.setAttribute('aria-pressed',String(land.recon.enabled))
     tip.textContent=''
   }
   toggle.onclick=()=>{land.recon.enabled=!land.recon.enabled;update()}
   update()
   mini.addEventListener('pointermove',e=>{
     tip.textContent=land.recon.hint(v.miniPoint(e),mapWidth*.032)
   })
   mini.addEventListener('pointerleave',()=>{tip.textContent=''})
 }
 mini.oncontextmenu=e=>e.preventDefault();
 mini.addEventListener('pointerdown',e=>{
   if(watching||e.button!==2&&!e.ctrlKey&&!aim)return;
   e.stopImmediatePropagation();e.preventDefault();
   if(aim==='guard'||aim==='follow')return notice('请在战场上确认目标');
   const p=v.miniPoint(e);
   if(e.altKey&&session){if(!session.ping(p))notice('尚未同步，请稍后再试');return}
   if(land.focus?.progress===1&&roster(land.focus.kind)){
     controls(sim).setRally(land.focus,p);notice('集结点已更新')
   }else if(controls(sim).orders(party(),p,undefined,aim||'move',e.shiftKey)){ping(e.clientX,e.clientY);cancel()}
 },true);
 function ping(x:number,z:number){flag.hidden=false;flag.style.left=x+'px';flag.style.top=z+'px';clearTimeout(flagTimer);flagTimer=window.setTimeout(()=>flag.hidden=true,690)}
 function assignLink(ids:number[]){
   if(aim!=='guard'&&aim!=='follow')return
   const force=party()
   if(!sim.linkPlan(force,aim,ids).size)return notice('请选择同队目标，陆海单位不能互相跟随')
   if(controls(sim).link(force,aim,ids)){notice('已下令 · '+commands[aim]);cancel();refresh(true)}
 }
 function order(x:number,z:number,e?:Entity,append=false){
   if(active){cancel();refresh();return}
   const p=v.ground(x,z),s=e&&'kind'in e?e:undefined;
   if(land.focus?.progress===1&&roster(land.focus.kind)){
     const leader=e&&'role'in e&&sim.owns(e)&&vessel(e.role)===(land.focus.kind==='dock')?e:undefined
     controls(sim).setRally(land.focus,leader??p,leader)
     if(!e||'kind'in e)ping(x,z)
     notice(leader?'集结旗跟随单位':'集结点已更新');return
   }
   if(!sel.size)return notice('请先点选单位，或按 V 选择村民');
   // Unit targets already have a hover/selection ring. Clear any stale
   // ground marker too, including when the previous order is still fading.
   const unit=e&&'role'in e;
   if(unit)flag.hidden=true;
   if(aim==='guard'||aim==='follow')return assignLink(e?[e.id]:[])
   if(aim){
     if(controls(sim).orders(party(),p,aim==='enter'?s:undefined,aim,append)&&!unit)ping(x,z);
     if(!append||aim!=='patrol')cancel()
     refresh();return
   }
   if(e&&'role'in e&&seatsIn(e.role)&&!e.enemy&&party().some(u=>canRide(u.role,e.role))){
     controls(sim).board(party(),e);return
   }
   if(s?.kind==='fish'&&!party().some(u=>vessel(u.role)))return notice('先在船坞建造渔船，再右击鱼群');
   if(e?.enemy&&duel){if(attack(duel,party(),e)&&!unit)ping(x,z);return}
   if(e&&'role'in e&&!e.enemy&&party().every(u=>roles[u.role].family==='support')&&controls(sim).escort(party(),e)){notice('已跟随'+unitTitle(e));return}
   if(s?.kind==='field'&&!s.amount&&s.progress===1&&workers().length&&!append&&sim.short(catalogue.field.cost))return notice(sim.short(catalogue.field.cost))
   if(s?.building&&s.damage&&workers().length&&!sim.stock[1])return notice('维修需要木材');
   const issued=controls(sim).orders(party(),p,s,'move',append);
   if(issued&&!unit)ping(x,z);
   if(issued&&paused)notice('指令已下达，继续后执行');refresh()
 }
 function action(x:number,z:number,shift:boolean,touch:boolean){
   if(v.wide&&!aim){v.inspect(v.ground(x,z));return}
   if(active){
     const k=active,plan=land.placement(k,isWall(k)?land.screenWall(x,z):v.ground(x,z),rot,k==='gate'?land.hit(x,z):undefined,movingCamp);
     if(plan.reason)return notice(plan.reason);
     const crew=movingCamp?[]:crewAt(plan);
     if(!movingCamp&&!crew.length)return;
     const placed=movingCamp?controls(sim).relocate(movingCamp,plan.x,plan.z,plan.rotation):controls(sim).build(k,plan.x,plan.z,plan.rotation,crew,shift);
     if(placed){keepCrew(crew,shift);notice(typeof placed==='boolean'?'已下达建造指令':label(placed)+(placed.gateBase?'已开工 · 完工前仍挡路':planned(placed)?'已规划':'已开工'));refresh()}
     return
   }
   const item=land.hit(x,z);
   if(aim){order(x,z,item,shift);return}
   if(item?.enemy){
     if(touch&&sel.size)order(x,z,item);else notice(ownerName(item)+title(item)+' · 剩余生命 '+health(item));
     return
   }
   if(touch&&sel.size&&(!item||'kind' in item&&(item.progress<1||isSource(item)))){order(x,z,item);return}
   if(!item){if(!shift)clear()}
   else if('kind' in item)focus(item);
   else{
     if(!shift)clear();
     land.focus=undefined;
     const remove=shift&&sel.has(item.id);
     if(remove)sel.delete(item.id);else sel.add(item.id)
   }
   refresh()
 }
 const visibleSite=duel?(p:Point)=>duel.visible(p):undefined;
 type Gesture='order'|'rotate'|'pan'|'wall'|'box';
 type BoxSample=Point & {time:number,area:number};
 type Press={x:number,z:number,dx:number,dz:number,btn:number,id:number,device:string,gesture:Gesture,
   drag:boolean,shift:boolean,start?:Point,time:number,peak?:BoxSample};
 let down:Press|null=null;
 let lastWasClick=false;
 world.oncontextmenu=e=>e.preventDefault();
 world.onwheel=e=>{
   e.preventDefault();
   const ratio=Math.exp(clamp(e.deltaY*(e.deltaMode===1?.035:e.ctrlKey?.009:.00142),-.43,.43));
   v.wheel(e.clientX,e.clientY,ratio)
 };
 world.onpointerdown=e=>{
   // A fresh press by this mouse also recovers from a lost release outside the window.
   if(down?.gesture==='box'&&down.id===e.pointerId)dropPointer();
   if(down)return;
   world.focus();
   // The window listeners also handle a release after capture is transferred.
   try{world.setPointerCapture(e.pointerId)}catch(err){
     if(!(err instanceof DOMException&&err.name==='NotFoundError'))throw err
   }
   const btn=e.ctrlKey?2:e.altKey?1:e.button;
   const start=btn===0&&!v.wide&&isWall(active)?land.screenWall(e.clientX,e.clientY):undefined;
   const gesture:Gesture=btn===2?(v.fixed||v.classic&&v.wide?'order':'rotate'):
     start?'wall':watching||btn===1||e.pointerType==='touch'||active?'pan':'box';
   down={x:e.clientX,z:e.clientY,dx:e.clientX,dz:e.clientY,btn,id:e.pointerId,device:e.pointerType,gesture,drag:false,shift:e.shiftKey,start,time:e.timeStamp};
   lastWasClick=false;
   mouse={x:e.clientX,z:e.clientY};cursor.hidden=true;
 };
 function sampleBox(p:Press,e:PointerEvent){
   const x=e.clientX,z=e.clientY,area=Math.abs((x-p.x)*(z-p.z));
   if(area>=25&&area>=(p.peak?.area??0)){p.peak={x,z,area,time:e.timeStamp};p.drag=true}
 }
 function movePointer(e:PointerEvent){
   const x=e.clientX,z=e.clientY;mouse={x,z};pointerMoved=true;
   const p=down;
   if(!p||p.id!==e.pointerId||p.gesture==='order')return;
   if(p.gesture==='box'){
     p.shift=e.shiftKey;
     // Chrome can combine several samples, including the widest one, into a single move.
     for(const sample of e.getCoalescedEvents?.()??[])sampleBox(p,sample);
     sampleBox(p,e)
   }
   if(!p.drag&&Math.hypot(x-p.x,z-p.z)<(p.gesture==='rotate'?10:5))return;
   p.drag=true;
   if(p.gesture==='wall'){
     if(e.buttons&2){cancel();refresh()}
     return
   }
   if(p.gesture==='rotate'){v.yaw+=(p.dx-x)*.007;v.angle+=(z-p.dz)*.005}
   else if(p.gesture==='pan'){
     const d=1/v.pixels;
     v.pan((p.dx-x)*d,(p.dz-z)*d/Math.sin(v.pitch))
   }else{
     box.hidden=false;Object.assign(box.style,{left:Math.min(p.x,x)+'px',top:Math.min(p.z,z)+'px',width:Math.abs(x-p.x)+'px',height:Math.abs(z-p.z)+'px'})
   }
   p.dx=x;p.dz=z
 }
 const preview=new Set<number>(),appended=new Set<number>();
 function insideBox(p:Press,x:number,z:number,ids:Set<number>){
   const left=Math.max(0,Math.min(p.x,x)),right=Math.min(innerWidth,Math.max(p.x,x));
   const top=Math.max(0,Math.min(p.z,z)),bottom=Math.min(innerHeight,Math.max(p.z,z));
   for(const u of sim.units)if(!u.shelter&&land.inBox(u,left,top,right,bottom))ids.add(u.id)
 }
 function previewBox(p:Press){
   // Draw rings without changing command targets or rebuilding the orders panel.
   preview.clear();
   insideBox(p,p.dx,p.dz,preview);
   if(p.shift){
     appended.clear();
     for(const id of sel)appended.add(id);
     for(const id of preview)appended.add(id)
   }
   land.boxPreview=p.shift?appended:preview;
   const count=String(land.boxPreview.size);
   if(box.dataset.count!==count)box.dataset.count=count
 }
 function dropPointer(){
   if(down?.start)cancel();
   down=null;box.hidden=true;delete box.dataset.count;land.boxPreview=undefined;pointerMoved=true
 }
 function finishBox(p:Press,e:MouseEvent){
   if(p.gesture!=='box')return false;
   // Capture loss itself has no reliable coordinates.
   const lost=e.type==='lostpointercapture';
   const x=lost?p.dx:e.clientX,z=lost?p.dz:e.clientY;
   if(!p.drag&&Math.hypot(x-p.x,z-p.z)<5)return false;
   // Commit in the input event even if the whole drag happened between two frames.
   const picked=new Set<number>();
   insideBox(p,x,z,picked);
   // A release can jump away from the last held corner. A nonempty final box wins.
   if(!picked.size&&p.drag&&(x!==p.dx||z!==p.dz))insideBox(p,p.dx,p.dz,picked);
   // Keep the most recently displayed group if the last move and release
   // both jumped to empty ground before another frame could show that resize.
   if(!picked.size&&land.boxPreview&&preview.size){
     for(const u of sim.units)if(!u.shelter&&preview.has(u.id))picked.add(u.id)
   }
   const peak=p.peak;
   if(!picked.size&&!land.boxPreview&&peak&&e.timeStamp-p.time<=200&&e.timeStamp-peak.time<=90&&
     Math.abs((x-p.x)*(z-p.z))<peak.area*.75)insideBox(p,peak.x,peak.z,picked);
   dropPointer();
   if(!(lost?p.shift:e.shiftKey))clear();
   if(picked.size)land.focus=undefined;
   for(const id of picked)sel.add(id);
   refresh();
   return true
 }
 window.addEventListener('pointermove',e=>{
   const p=down;
   // Motion can report buttons=0 before the true end point arrives. Keep the
   // box alive until release, cancellation or loss of capture.
   if(p&&e.pointerId===p.id&&!e.buttons&&p.gesture!=='box'){dropPointer();return}
   if(e.target===world||p?.id===e.pointerId)movePointer(e)
 },true);
 // Some hosts deliver only mouseup. The first successful release clears down.
 window.addEventListener('mouseup',e=>{
   if(down?.device==='mouse'&&down.gesture==='box'&&e.button===0){
     if(!finishBox(down,e))dropPointer()
   }
 },true);
 world.onpointerleave=()=>{setCursor('default');mouse=null;land.hover=undefined;cursor.hidden=true;land.ghost.visible=false};
 window.addEventListener('pointerup',e=>{
   const p=down;if(!p||p.id!==e.pointerId)return;
   const x=e.clientX,z=e.clientY;
   if(finishBox(p,e))return;
   // A short drag may end before the browser delivers its first move.
   if(x!==p.dx||z!==p.dz)movePointer(e);
   down=null;box.hidden=true;pointerMoved=true;
   if(observer){
     if(!p.drag&&p.btn===0){
       if(v.wide)v.inspect(v.ground(x,z))
       else{
         const target=land.hit(x,z)
         if(target?.owner!==undefined)observer.focus(target.owner,false)
       }
     }
     return
   }
   if(p.start&&isWall(active)&&p.drag){
     land.ghost.visible=false;cursor.hidden=true;
     if(x<0||z<0||x>=innerWidth||z>=innerHeight)return;
     const crew=crewAt(p.start);
     if(!crew.length)return;
     const k=active,placed=controls(sim).buildWall(k,p.start,land.screenWall(x,z),0,crew,e.shiftKey,visibleSite);
     if(placed){
       keepCrew(crew,e.shiftKey);
       notice(typeof placed==='boolean'?'已下达建墙指令':catalogue[k].title+'已规划 · 共 '+placed.length+' 段');refresh()
     }
     return
   }
   if(!p.drag){
     // Aim at the press point so a slight slip cannot redirect the order.
     if(p.btn===2&&x>=0&&z>=0&&x<innerWidth&&z<innerHeight)order(p.x,p.z,land.hit(p.x,p.z),e.shiftKey);
     if(p.btn===0){lastWasClick=true;action(x,z,e.shiftKey,e.pointerType==='touch')}
   }
 },true);
 window.addEventListener('pointercancel',e=>{if(down?.id===e.pointerId)dropPointer()},true);
 world.onlostpointercapture=e=>{
   if(down?.id!==e.pointerId)return;
   if(down.gesture!=='box')dropPointer();
   else if(!e.buttons&&down.drag)finishBox(down,e)
 };
 window.addEventListener('blur',dropPointer);
 world.ondblclick=e=>{
    if(!lastWasClick||watching||active||aim)return;
    const hit=land.hit(e.clientX,e.clientY);
    if(!hit)land.home();else if('role'in hit&&!hit.enemy){
      clear();for(const u of sim.active){
        if(u.role===hit.role&&land.inBox(u,0,0,innerWidth,innerHeight))sel.add(u.id)
      }
      refresh(true)
    }
 };
 const toggleAtlas=()=>{
   if(!grand)return;
   cancel();
   if(v.wide){if(observer)observer.focus();else land.home()}else v.overview();
   refresh()
 };
 const drawAtlas=grand?atlas(land,toggleAtlas,watching):undefined;
 const library=mapLibrary(skirmish,menu,(map,duelMode)=>{
   if(!save()&&!confirm('进度无法保存，仍然切换地图吗？'))return;
   if(map===battlefield)return nav(duelMode?'duel':'town');
   const path=new URL(location.href);
   path.searchParams.set('map',map);path.hash=duelMode?'duel':'';
   location.href=path.href
 });
 const actions:Record<string,()=>void>={
   KeyN:net?()=>menu(prefs):library.show,
   KeyM:toggleAtlas,
   KeyI:()=>tactic('defend'),KeyK:()=>tactic('guard'),KeyL:()=>tactic('follow'),KeyG:selectArmy,KeyY:showTech,KeyU:()=>showUnits(party().find(u=>u.role!=='worker')?.role||(land.focus&&roster(land.focus.kind))||'guard'),KeyF:()=>tactic('advance'),KeyP:()=>tactic('patrol'),KeyX:()=>tactic('hold'),KeyJ:()=>tactic('enter'),
   KeyZ:()=>overview?.jump(),KeyV:pickAll,Period:idle,KeyB:selectHall,Space:pause,KeyT:speed,Home:()=>land.home(),KeyH:()=>menu(help),
   KeyC:follow,Tab:()=>hud.hidden=!hud.hidden,KeyR:()=>{if(active&&active!=='gate'&&!isWall(active))rot=(rot+1)%4},
   Escape:()=>{if(active||aim)cancel();else if(v.wide||v.tracking>=0)land.home();else if(land.focus||sel.size)clear();else menu(prefs);refresh()}
 };
 let recalled=-1,recallTime=0;
 document.onkeydown=e=>{
   if(table?.active||table?.transitioning)return;
   if(help.open||prefs.open||treePanel.open||library.dialog.open||end.open)return;
   if(down?.gesture==='box'){
     down.shift=e.shiftKey;
     if(e.code==='Escape'){dropPointer();e.preventDefault();return}
   }
   if(session?.comms.key(e)){hud.hidden=false;v.keys.clear();return}
   if(observer){
     if(e.metaKey||e.ctrlKey)return
     if(/^Digit[1-8]$/.test(e.code)){if(!e.repeat)observer.focus(Number(e.code.slice(-1))-1);return}
     if(e.code==='Home'||e.code==='Escape'&&v.wide){e.preventDefault();observer.focus();return}
     if(actions[e.code]&&!['KeyM','KeyH','KeyN','Tab','Escape'].includes(e.code))return
   }
   if(/^Digit[0-9]$/.test(e.code)){
     const n=Number(e.code.slice(-1));
     e.preventDefault();if(e.repeat)return;
     if(e.ctrlKey||e.metaKey){
       sim.groups[n]=party().map(u=>u.id);
       if(!sim.groups[n].length)delete sim.groupNames[n]
       notice('编队 '+n+(sim.groups[n].length?' · '+sim.groups[n].length+' 人':' 已清空'));refresh(true);return
     }
     const live=sim.active.filter(u=>sim.groups[n]?.includes(u.id));
     if(aim==='guard'||aim==='follow'){assignLink(live.map(u=>u.id));return}
     if(live.length&&!e.altKey){
       clear();for(const u of live)sel.add(u.id);
       if(recalled===n&&e.timeStamp-recallTime<400){
         const x=live.reduce((sum,u)=>sum+u.x,0)/live.length,z=live.reduce((sum,u)=>sum+u.z,0)/live.length;
         if(v.wide)v.inspect();
         v.center(x,z)
       }
       recalled=n;recallTime=e.timeStamp;
       notice('编队 '+n+' · '+live.length+(live.every(m=>vessel(m.role))?' 艘':' 人'));refresh(true)
     }else if(kinds[n-1])choose(kinds[n-1]);
     return
   }
   if(e.metaKey||e.ctrlKey)return;
   if(actions[e.code]){e.preventDefault();if(!e.repeat)actions[e.code]()}
   else v.keys.add(e.code)
 };
 document.onkeyup=e=>{
   if(down?.gesture==='box')down.shift=e.shiftKey;
   v.keys.delete(e.code)
 };
 window.addEventListener('resize',()=>{if(!table?.transitioning)land.resize()});
 const progressBars=new Map<number,HTMLElement>();
 const bars=new Map<number,HTMLElement>();
 function battleBars(){
   if(!duel)return;
   const showing=new Set<number>();
   for(const t of [...sim.active,...duel.otherUnits.filter(u=>!u.shelter),...sim.buildings,...duel.otherBuildings]){
     if(!t.damage||t.enemy&&!duel.visible(t))continue;
     const site='kind'in t;
     if(site&&t.progress<1)continue;
     const max=maximum(t),hp=health(t);
     if(hp>=max||hp<=0)continue;
     let bar=bars.get(t.id);
     if(!bar){
       bar=document.createElement('div');bar.className='healthBar'+(t.enemy?' hostile':'')+(site?' site':'');
       bar.appendChild(document.createElement('b'));bars.set(t.id,bar);el('floatLayer').appendChild(bar)
     }
     showing.add(t.id);
     bar.firstElementChild!.setAttribute('style','width:'+hp/max*100+'%');
     bar.classList.toggle('hostile',!!t.enemy&&(!!watching||!duel.ally(t)));
     bar.classList.toggle('hit',sim.time-(t.flash??-1)<.23);
     popup(t,bar,site?(t.kind==='hall'?6:3.6):vessel(t.role)?t.role==='fishing'?3:5.8:mounted(t.role)?3.1:t.role==='siegetower'?5.9:wheeled(t.role)?3.35:2.32)
   }
   for(const [id,bar] of bars)if(!showing.has(id)){bar.remove();bars.delete(id)}
 }
 function indicators(){
   for(const s of sim.structures){
     if(!s.building||s.enemy)continue;
     let d=progressBars.get(s.id);
     if(s.removed||planned(s)||s.progress===1&&!s.queue&&!s.upgrade){if(d){d.remove();progressBars.delete(s.id)}continue}
     if(!d){d=document.createElement('div');d.className='buildProgress';progressBars.set(s.id,d);el('floatLayer').appendChild(d)}
     const f=s.upgrade?s.upgrade.elapsed/s.upgrade.time:s.progress<1?s.progress:s.training;
     const task=s.upgrade?projectName(s):s.progress<1?label(s):roleTitle(sim.troop(s),sim.rank(sim.troop(s)));
     d.innerHTML=task+' '+Math.floor(f*100)+'%<b style="width:'+f*100+'%"></b>';
     popup(s,d,s.progress<1?3.1:4.8)
   }
 }
 function hover():Cursor{
   const stroke=down?.drag?down.start:undefined;
   if(v.wide||!mouse||prefs.open||help.open||treePanel.open||library.dialog.open||end.open){
     land.hover=undefined;land.ghost.visible=false;cursor.hidden=true;return 'default'
   }
   if(down&&!stroke){
     land.hover=undefined;land.ghost.visible=false;cursor.hidden=true;
     return !down.drag?currentCursor:down.gesture==='box'?'box':'pan'
   }
   const {x,z}=mouse;
   cursor.style.left=Math.max(3,x>innerWidth-272?x-263:x+30)+'px';
   cursor.style.top=Math.max(3,z<92?z+20:z-82)+'px';
   if(active){
     const position=isWall(active)?land.screenWall(x,z):v.ground(x,z);
     if(isWall(active)&&stroke){
       const plan=sim.wallPlan(active,stroke,position,0,visibleSite);
       land.hover=undefined;land.previewWall(plan);cursor.hidden=false;
       const count=plan.sites.length;
       cursor.textContent=(count?catalogue[active].title+' × '+count+' · '+textCost(plan.cost):'')+
         (plan.sites.some(s=>s.deferred)?' · 到场核验，无法建造时退款':'')+(plan.reason?(count?' · 跳过 '+(plan.points.length-count)+' 段，':'')+plan.reason:plan.woods?' · 贴合林缘':plan.fitted?' · 自动接合':'');
       cursor.style.color=plan.reason?'#ffb090':'#b9e7b6';return count?'build':'blocked'
     }
     const plan=land.placement(active,position,rot,active==='gate'?land.hit(x,z):undefined,movingCamp);
     const {plot,reason}=plan;
     land.hover=undefined;const suggested=land.preview(active,plan,movingCamp);cursor.hidden=false;
     if(isWall(active)&&plan.wallMask===0&&reason==='与建筑或资源重叠'){
       cursor.textContent='从这里拖动接墙';cursor.style.color='#ffe3ae';return 'build'
     }
     const size=plan.deferred?'到场核验，无法建造时退款':plan.wall?'已对齐'+label(plan.wall):isWall(active)?'单击补墙，拖动连建':(plot.right-plot.left+1)+'×'+(plot.bottom-plot.top+1)+' 格';
     cursor.textContent=reason?reason+(suggested?' · 青色虚线处可建':''):catalogue[active].title+' · '+size+' · '+textCost(movingCamp?sim.campCost:catalogue[active].cost);
     cursor.style.color=reason?'#ffb090':'#b9e7b6';return reason?'blocked':'build'
   }else{
     const o=land.hover=land.hit(x,z);cursor.hidden=!o;cursor.style.color='#ffe3ae';
     if(watching){
       if(o)cursor.textContent=ownerName(o)+title(o)+' · '+('role'in o||o.building?health(o)+' 生命':'剩余 '+o.amount)
       return o?'inspect':'default'
     }
     const group=sel.size?party():[];
     const reason=o?.enemy&&duel?duel.attackBlocker(group,o):undefined;
     if(aim==='guard'||aim==='follow'){
       cursor.hidden=false;cursor.textContent=commands[aim]+' · 选择目标或按编队数字'
       return !o||sim.linkPlan(group,aim,[o.id]).size?'follow':'blocked'
     }
     const intent=targetCursor(sim,group,o,aim,land.focus,reason!=='');
     if(aim){cursor.hidden=false;cursor.textContent=commands[aim]+(aim==='enter'?' · 点击己方主城、哨站或城堡':' · 选择目的地');return intent}
     if(intent==='rally'){
       if(o)cursor.textContent='右键设置集结点 · '+ownerName(o)+title(o);
       return intent
     }
     if(o?.enemy&&duel){
       cursor.textContent=(reason||('kind'in o&&isWall(o.kind)&&group.some(u=>u.role==='siegetower'&&sim.garrison(u).length)?'右击翻墙':group.every(u=>u.role==='petard')?'右击引爆':'右键攻击'))+' · '+ownerName(o)+title(o)+' · '+health(o)+' 生命'+
         combatInfo(duel,o);
       if(!reason&&sim.traits.highGround&&'role'in o&&!vessel(o.role)){
         cursor.textContent+=' · 地势 '+(altitude(o)/100).toFixed(2);
         if(group.some(u=>downhill(sim,u,o)))cursor.textContent+=' · 居高临下 +'+sim.traits.highGround.power
       }
       cursor.style.color=duel.ally(o)?'#a4efc1':'#ffb5a2';return intent
     }
     const history=o&&'kind'in o&&!o.building&&duel&&!duel.visible(o)?'上次侦察 · ':''
     if(o&&'kind'in o&&o.kind==='fish'){cursor.textContent=history+'鱼群 · 剩余 '+o.amount+' 食物 · 渔船可捕捞';return intent}
     if(!o&&sim.traits.highGround&&group.some(u=>roles[u.role].family==='ranged')){
       const p=v.ground(x,z);
       if(!duel||duel.known(p)){cursor.hidden=false;cursor.textContent='地势 '+(altitude(p)/100).toFixed(2)}
     }
     if(o)cursor.textContent=history+title(o)+('kind'in o?' · '+(planned(o)?'已规划，可通行':o.building&&o.progress<1?Math.floor(o.progress*100)+'%':o.kind==='field'&&!o.amount?'已收完 · 补种需要 45 木材':o.kind in resources?o.amount+' '+names[resources[o.kind as Source].good]:buildingInfo(o))+
       (intent==='repair'?' · 右键维修，每 1 木材恢复 '+(sim.learned.has('works2')?18:12)+' 耐久':
        intent==='blocked'?' · 维修需要木材':
        intent==='trade'?' · 右键指定商路':intent==='store'?' · 右键交付物资':
        intent==='build'||intent==='farm'||isSource(o)&&intent!=='inspect'?' · 右键'+instr(o):''):
        ' · '+caption(o)+(intent==='enter'?' · 右击登车':intent==='board'?' · 右击登船':intent==='follow'?' · 右键跟随':''));
     return intent
   }
 }
 if(net&&session){
   const prefsList=document.createElement('div')
   prefsList.id='onlineSeats'
   const watchCount=document.createElement('p')
   watchCount.id='watchCount'
   el('saveInfo').before(prefsList,watchCount)
   if(session.seat===0)el('saveInfo').before(session.watchInvite())
   for(const id of ['freeze','save','drill','swapSize','swapValley','prefsMaps','mapLink'])el(id).hidden=true
   document.getElementById('atlasMaps')?.setAttribute('hidden','')
   el('mission').textContent='队伍 '+sim.team+' · 守卫初始主城'
   el('modeLink').textContent='房间 '+session.number+' · 队伍 N'
   el('modeLink').onclick=()=>menu(prefs)
   el('saveInfo').textContent='断线后保留席位 120 秒。可刷新或在同一浏览器的多人大厅重回房间。'
   el('gamesHome').textContent='离开并返回主菜单'
   el('newTown').textContent='投降'
   el('newTown').onclick=()=>{if(confirm('放弃自己的主城和部队？队友仍可继续。')){session.resign();prefs.close()}}
   if(session.rematch){
     el('again').textContent='即将自动返回原房间…'
     el<HTMLButtonElement>('again').disabled=true
   }else{
     el('again').textContent='返回联机大厅';el('again').onclick=()=>{location.hash='online';location.reload()}
   }
   el('returnTown').textContent='返回主菜单';el('returnTown').onclick=()=>location.href='./'
   const head=document.querySelector<HTMLElement>('.sub')!
   if(!session.replaying)session.comms.attach(net,()=>v.keys.clear())
   if(watching){
     el('newTown').hidden=true
     el('modeLink').textContent='观战 · 队伍 N'
     el('saveInfo').textContent='全图观战 · 离开不会影响玩家对局。'
     el('gamesHome').textContent='退出观战'
     observer=spectator(net,v)
     if(session.replaying){
       el('modeLink').textContent='本机回放'
       el('saveInfo').textContent='本机回放'
     }
   }else{
     if(!sim.pack)head.firstChild!.textContent='领主 '+(session.seat+1)+' '
     head.style.color=colors[session.seat]
   }
   el('treePanel').querySelector('h2')!.textContent='领地科技树'
 }
 if(!watching)refresh(true);
 if(!saveEnabled)notice('存档读取失败，已停用保存以保护原进度');
 else if(backup)notice('领地进度已恢复');
 let prev=0,debt=0;
 // Keep the player's existing simulation live. The XR camera has its own
 // transform and can be discarded without changing the desktop view.
 if(window.isSecureContext&&navigator.xr){
   const button=document.createElement('button');
   button.className='plate';button.id='visitVR';button.textContent='进入 VR';button.hidden=true;
   hud.append(button);
   navigator.xr.isSessionSupported('immersive-vr').then(ok=>{
     if(!ok)return;
     const places:Place[]=[];
     function landmarks(){
       const home=(sim.capital??sim.sites[0]);
       places.length=0;
       const visit=(title:string,p:Point,width:number,angle:number)=>places.push({title,x:p.x,z:p.z,width,angle});
       if(watching&&net){
         for(const p of net.players)visit('领主 '+(p.owner!+1),p.capital!,36,-.38)
         return
       }
       visit('主城',{x:home.x+2,z:home.z+3},36,-.38);
       if(!v.wide)visit('当前视野',v.target,25,-v.az);
       for(const b of sim.buildings)if(b.progress===1&&['dock','castle','mill','academy'].includes(b.kind))
         visit(catalogue[b.kind].title,b,28,.47);
       visit('河谷',{x:islands?-82:0,z:islands?158:0},44,-.26);
     }
     landmarks();
     table=new Table(land,places,{
       pause,paused:()=>paused,comms:session?.comms,
       before(){
         session?.comms.close();prev=0;v.keys.clear();land.hover=undefined;mouse=null;dropPointer();cancel();
         landmarks();table!.go(0,true);save()
       },
       after(){prev=0;land.resize();refresh(true);save()},
       message:notice
     });
     table.bind(button)
   }).catch(()=>{})
 }
 function frame(t:number,xrFrame?:XRFrame){
   if(table?.transitioning&&!xrFrame)return;
   const elapsed=prev?Math.max(0,Math.min(.16,(t-prev)*.001)):0;prev=t;
   const frozen=stopped();audio.pause(frozen);
   if(session){
     debt=session.step(()=>land.beforeStep(),elapsed,debt)
     if(session.syncing)return
   }else if(!frozen){
     debt+=elapsed*rate;autosave+=elapsed;
     while(debt>=.05){land.beforeStep();if(duel)duel.tick(.05);else sim.tick(.05);debt-=.05}
     if(autosave>15){autosave=0;save()}
   }
   // Keep off-camera attacks audible in XR too, without updating the desktop HUD.
   if(!watching&&!frozen&&sim.events.attackWarning(sim.time))audio.play('alarm')
   if(table?.active){
     if(xrFrame)table.draw(t,elapsed,debt*20,xrFrame);
     return
   }
   // Coalesce pointer events. Shallow views scan the whole map, so retain
   // the existing HUD rate there. Placement still tracks every frame.
   if(active||t-lastDraw>95||pointerMoved&&v.pitch>.5&&t-lastHover>=32){
     setCursor(hover());pointerMoved=false;lastHover=t
   }
   if(t-lastDraw>95){overview?.update();refresh();indicators();if(duel){battleBars();result()}lastDraw=t}
   if(down?.gesture==='box'&&down.drag)previewBox(down);
   land.frame(t,elapsed,debt*20);drawAtlas?.();el('splash').hidden=true
 }
 land.renderer.setAnimationLoop(frame)
}
