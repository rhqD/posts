import {z} from 'zod'

// Only the authoring tools import Zod. Game clients import the inferred type.
const int=(lo:number,hi:number)=>z.int().min(lo).max(hi)
const decimal=(lo:number,hi:number)=>z.number().min(lo).max(hi)
const field=(max:number)=>z.string().min(1).max(max).regex(/^[^<>&"|`\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+$/u,'Plain text only')
export const id=z.string().regex(/^[a-z][a-z0-9]{1,31}$/).refine(v=>!(v in Object.prototype)&&v!=='prototype','Reserved ID')
const list=<T extends z.ZodType>(item:T,max:number)=>z.array(item).min(1).max(max)
  .refine(a=>a.length===new Set(a).size,'Duplicate entry')
export const manifest=list(id,64)
const text=z.strictObject({
  name:field(32),focus:field(40),place:field(48),seal:field(2),
  description:field(165),trait:field(220),unit:field(36),detail:field(155)
})
const family=z.enum(['foot','horse','ranged','engine','navy','civil','support'])
const style=z.enum(['jin','mongol','xia','song'])
const unit=z.strictObject({
  id,family:z.enum(['foot','horse','ranged','engine']),
  model:z.enum(['armored','steppe','highland','covered']).optional(),
  cost:z.tuple([int(0,500),int(0,500),int(0,500),int(0,500)]),
  time:int(5,180),hp:int(10,500),speed:decimal(.5,8),power:int(1,60),
  reach:decimal(1,13),interval:decimal(.5,6),structure:decimal(.1,10),
  armor:z.tuple([int(0,10),int(0,10)]),
  bonus:z.array(family).max(3)
})
const duration=int(50,100)
const traits=z.strictObject({
  shieldLine:z.strictObject({minimum:int(2,8),radius:decimal(1,6),armor:int(1,3)}).optional(),
  highGround:z.strictObject({height:decimal(.1,5),power:int(1,4)}).optional(),
  relocate:z.strictObject({kinds:list(z.enum(['lumber','quarry','mill']),3),radius:decimal(1,6),
    wood:int(1,55),timePercent:duration}).optional(),
  serial:z.strictObject({families:list(z.enum(['engine','navy','foot','horse','ranged']),5),timePercent:duration}).optional()
})
export const packSchema=z.strictObject({
  schemaVersion:z.literal(1),version:int(1,999999),id,author:field(60).optional(),
  zh:text,en:text,color:z.string().regex(/^#[a-fA-F0-9]{6}$/),
  families:list(family,7),
  discount:z.strictObject({resource:z.enum(['food','wood','gold','stone']),percent:int(0,30)}).optional(),
  bonuses:z.strictObject({meleeArmor:int(0,3).optional(),pierceArmor:int(0,3).optional(),
    speed:decimal(0,25).optional(),range:decimal(0,2).optional()}).optional(),
  buildings:z.strictObject({hall:style.optional(),castle:style.optional()}).optional(),
  unique:unit,traits
}).superRefine((p,ctx)=>{
  const error=(path:string,message:string)=>ctx.addIssue({code:'custom',path:path.split('.'),message})
  const u=p.unique
  if(u.id===p.id)error('unique.id','Unit and faction IDs must differ')
  if(/[0-9]$/.test(u.id))error('unique.id','Unit IDs may not end in a portrait rank number')
  if(!u.cost.some(Boolean))error('unique.cost','Training must consume resources')
  if(new Set(u.bonus).size!==u.bonus.length)error('unique.bonus','Duplicate family')
  if(u.model&&({armored:'foot',steppe:'horse',highland:'ranged',covered:'engine'})[u.model]!==u.family)
    error('unique.model','Model does not fit this unit family')
  if((u.family==='foot'||u.family==='horse')&&u.reach>3)error('unique.reach','Melee reach must be at most 3')
  const elevation=p.traits.highGround?.height
  if(elevation!==undefined&&Math.round(elevation*100)/100!==elevation)error('traits.highGround.height','Use at most two decimal places')
  for(const locale of ['zh','en'] as const)for(const [key,value] of Object.entries(p[locale])){
    if(!value.trim()||value!==value.trim())error(locale+'.'+key,'Remove surrounding whitespace')
    if(locale==='en'&&/[\u3400-\u9fff]/u.test(value))error(locale+'.'+key,'Use English text')
  }
})
export type Pack=z.infer<typeof packSchema>
