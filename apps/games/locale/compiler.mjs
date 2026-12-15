import {parse} from 'acorn'
import {transformSync} from 'esbuild'
import {readFileSync} from 'node:fs'

const han=/[\u3400-\u9fff]/
const paths=/\.html($|[?#])/
export function translateText(text,lookup){
  // Templates can contain both text nodes and localizable attributes. Keep IDs,
  // SVG markup, URLs (including the offline file names) and indentation intact.
  if(!han.test(text))return text
  return text.replace(/[^<>"\n]+/g,part=>{
    const key=part.trim()
    if(!han.test(key)||paths.test(key))return part
    return part.replace(key,()=>lookup(key))
  })
}

export function localizeJS(code,lookup){
  if(!han.test(code))return code
  const edits=[]
  function walk(node,parent){
    // Bundled JSON already contains both texts. Never reinterpret a pack's
    // labels through the global phrase dictionary (homonyms are common).
    if(node.type==='ObjectExpression'&&node.properties.some(p=>(p.key?.name??p.key?.value)==='schemaVersion'))return
    const literal=node.type==='Literal',chunk=node.type==='TemplateElement'
    if(literal||chunk){
      const zh=literal?node.value:node.value.cooked
      if(typeof zh!=='string'||!han.test(zh))return
      const en=translateText(zh,lookup)
      if(zh===en)return
      const choice='globalThis.__rcEnglish?'+JSON.stringify(en)+':'+JSON.stringify(zh)
      if(parent.key===node&&!parent.computed)throw Error('Language-dependent key '+zh)
      edits.push([node.start,node.end,chunk?'${'+choice+'}':'('+choice+')'])
      return
    }
    for(const v of Object.values(node)){
      if(Array.isArray(v))for(const item of v){if(item?.type)walk(item,node)}
      else if(v?.type)walk(v,node)
    }
  }
  walk(parse(code,{ecmaVersion:'latest',sourceType:'module'}))
  edits.sort((a,b)=>b[0]-a[0])
  for(const [start,end,replacement] of edits)code=code.slice(0,start)+replacement+code.slice(end)
  return code
}
export function js(path){
  const code=readFileSync(path,'utf8')
  if(!path.endsWith('.ts'))return code
  return transformSync(code,{loader:'ts',target:'esnext',charset:'utf8'}).code
}

const phrases=JSON.parse(readFileSync(new URL('./en.json',import.meta.url)))
export function english(key){
  if(!Object.hasOwn(phrases,key))throw Error('Missing English translation: '+key)
  return phrases[key]
}

// Insert only the branches needed by this entry point. Never translate data
// supplied at runtime (chat, names, room tokens, saves, orders or URLs).
export function languagePlugin(filter){
  return {name:'river-language',setup(builder){
    builder.onLoad({filter},({path})=>({contents:localizeJS(js(path),english),loader:'js'}))
  }}
}
