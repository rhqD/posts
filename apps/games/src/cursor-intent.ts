import {accepts,canGather,isSource,slots} from './settlement';
import type {Person,Settlement,Site,Source,Mode} from './settlement';
import {canRide,seatsIn,vehicle,builder,roles,roster,vessel,wheeled} from './roster';
import type {Cursor} from './cursors';

const harvest:Record<Source,Cursor>={
 gold:'mine',rock:'mine',tree:'wood',field:'farm',sheep:'hunt',deer:'hunt',berry:'berries',fish:'fish'
};

// Predict the contextual action without submitting an order or pathfinding.
// An explicit command takes priority over ordinary work and selection.
export function targetCursor(sim:Settlement,group:Person[],target?:Person|Site,aim?:Exclude<Mode,'move'>,
 focus?:Site,attackBlocked=true):Cursor{
 if(aim==='enter'){
   if(!target)return 'enter';
   return 'kind' in target&&sim.owns(target)&&slots(target)>sim.garrison(target).length&&
     group.some(u=>!vessel(u.role)&&!wheeled(u.role))?'enter':'blocked'
 }
 if(aim)return aim==='defend'?'patrol':aim;
 if(focus?.progress===1&&roster(focus.kind))return 'rally';
 if(!target)return group.length?'move':'default';
 if(target.enemy)return !group.length?'inspect':attackBlocked?'blocked':'attack';
 if('role' in target){
   if(seatsIn(target.role)&&group.some(u=>canRide(u.role,target.role))){
     return target.moving||sim.garrison(target).length+sim.units.filter(u=>u.boarding===target.id).length>=seatsIn(target.role)?'blocked':vehicle(target.role)?'enter':'board'
   }
   if(group.length&&roles[target.role].family!=='support'&&group.every(u=>roles[u.role].family==='support'))return 'follow';
   return 'select'
 }
 const s=target;
 if(s.building&&group.some(u=>builder(u.role))){
   if(s.kind==='field'&&s.progress===1&&!s.amount)return 'farm'
   if(s.damage&&!sim.stock[1])return 'blocked';
   if(s.progress<1)return 'build';
   if(s.damage)return 'repair'
 }
 if(isSource(s)&&group.some(u=>canGather(u,s)))return harvest[s.kind as Source];
 if(s.kind==='fish'&&group.length&&!group.some(u=>vessel(u.role)))return 'blocked';
 if(s.progress===1&&group.some(u=>u.role==='merchant'&&(s.kind==='market'||s.kind==='hall')||
   u.role==='trader'&&s.kind==='dock'))return 'trade';
 if(group.some(u=>u.load&&(u.role==='fishing'?s.kind==='dock':accepts(s,u.good))))return 'store';
 return s.building?'select':'inspect'
}
