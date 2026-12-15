import ids from '../server/civilizations.json'
import type {Pack} from '../packs/schema'
import type {Family} from './roster'
import type {Goods} from './settlement'
export type {Pack}

// esbuild resolves this glob at build time. IDs come only from the reviewed
// manifest, never from a room, a save, a filesystem path or a URL at runtime.
declare const require:(path:string)=>Pack
export const packs:Pack[]=ids.map(id=>require(`./civilizations/${id}.json`))
export const realms:Record<string,Pack>=Object.fromEntries(packs.map(p=>[p.id,p]))
export const civilization=(id?:string)=>id&&Object.prototype.hasOwnProperty.call(realms,id)?realms[id]:undefined
export function savedPack(id?:string){
 const pack=civilization(id)
 if(id&&!pack)throw Error('Unavailable civilization pack: '+id)
 return pack
}
export const textOf=(p:Pack)=>(globalThis as any).__rcEnglish?p.en:p.zh
export function shieldHint(p:Pack,n:number,desktop:boolean){
 const rule=p.traits.shieldLine!
 return n?'重甲军阵 · '+n+' 人远防 +'+rule.armor:
   rule.minimum+' 名步兵靠拢'+(desktop?'按 X 结阵':'后选择驻守')
}
export function slopeHint(p:Pack){
 const rule=p.traits.highGround!
 return ' · 高差 '+rule.height+' 伤害 +'+rule.power
}
export const specializes=(p:Pack|undefined,f:Family)=>p?.families.includes(f)??false
export function bonus(p:Pack|undefined,f:Family,stat:keyof NonNullable<Pack['bonuses']>){
 return specializes(p,f)?p?.bonuses?.[stat]??0:0
}
export function discount(p:Pack|undefined,f:Family,cost:Goods){
 if(!p?.discount||!specializes(p,f))return cost
 const index=['food','wood','gold','stone'].indexOf(p.discount.resource)
 const paid:Goods=[...cost]
 paid[index]=Math.round(cost[index]*(100-p.discount.percent)/100)
 return paid
}
