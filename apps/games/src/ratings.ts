import {bonus} from './civilizations';
import {ramDamage,roles,Role,vessel,unitEntries} from './roster';
import {forgeGrade,grade} from './technology';
import type {Settlement} from './settlement';

// Pairs are close and ranged defense, respectively. The same lookup drives
// the roster, selected-unit readout and combat for both sides.
export const baseArmor:Record<Role,[number,number]>={
 wolf:[0,0],fishing:[0,1],transport:[0,3],trader:[0,2],galley:[0,3],fireship:[0,3],demolition:[0,1],cannonship:[0,4],worker:[0,0],merchant:[0,2],
 guard:[1,1],warden:[1,0],runner:[0,1],bulwark:[3,5],elite:[2,2],
 ranger:[0,0],skirm:[0,3],marksman:[0,1],longwatch:[0,0],
 scout:[0,1],courser:[1,1],knight:[3,2],outrider:[0,1],royal:[3,3],
 trebuchet:[1,6],...unitEntries(p=>p.unique.armor),
 ballista:[0,5],siegetower:[0,13],petard:[0,2],siege:[0,14],tower:[1,4],breaker:[0,3],colossus:[2,4],healer:[0,0],cantor:[0,1]
};
export function shoots(role:Role){return roles[role].family==='ranged'||role==='outrider'}
export function rangedHit(role:Role){return role==='galley'||role==='cannonship'||shoots(role)||roles[role].family==='engine'&&roles[role].reach>3}
export function armor(side:Settlement,r:Role,ranged:boolean){
 if(r==='wolf')return 0
 const extra=vessel(r)&&ranged?grade(side.learned,'hull'):r==='worker'&&side.learned.has('loom1')?ranged?2:1:0;
 return extra+bonus(side.pack,roles[r].family,ranged?'pierceArmor':'meleeArmor')+baseArmor[r][Number(ranged)]+forgeGrade(side.learned,roles[r].family,true)
}
export function reach(side:Settlement,r:Role){
 return roles[r].reach+bonus(side.pack,roles[r].family,'range')+(r==='galley'?grade(side.learned,'fleet'):r==='cannonship'?grade(side.learned,'ordnance'):0)+Number(shoots(r)&&side.learned.has('aim2'))
}
export function buildingDamage(side:Settlement,r:Role,rank=side.rank(r),crew=0){
 const spec=roles[r];
 return power(side,r,rank)*spec.structure*(r==='siege'?1+crew*ramDamage:1)*(spec.family==='engine'&&side.learned.has('siege2')?1.2:1)
}
export function power(side:Settlement,r:Role,rank=side.rank(r)){
 const spec=roles[r];
 if(!spec.power)return 0;
 // Preserve paid siege bonuses from saves made before individual smith lines.
 const bonus=spec.family==='engine'?side.level('smith')-1+(side.learned.has('siege1')?2:0):forgeGrade(side.learned,spec.family);
 return spec.power+2*rank+bonus
}
