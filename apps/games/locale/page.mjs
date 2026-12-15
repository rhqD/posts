import {readFileSync} from 'node:fs'
import {english,localizeJS,translateText} from './compiler.mjs'
import {relayMessage} from './relay.mjs'

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8')
export const notices=Object.fromEntries(JSON.parse(read('notices.json')).map(k=>[k,english(k)]))

// Runs before game, guide, or lobby initialization. The small table here
// covers the static HTML only. Game strings are compiled at their call sites.
function bootstrap(table,messages,relayMessage,site){
  const key='river-crown.language'
  const url=new URL(location.href)
  const param=url.searchParams.get('lang')
  const valid=v=>v==='zh'||v==='en'
  let saved
  try{saved=localStorage.getItem(key)}catch{}
  const language=valid(param)?param:valid(saved)?saved:
    site&&!/^zh(?:-|$)/i.test(navigator.language)?'en':'zh'
  const en=globalThis.__rcEnglish=language==='en'
  document.documentElement.lang=en?'en':'zh-CN'
  if(valid(param))try{localStorage.setItem(key,language)}catch{}
  if(en){
    function render(s){
      const k=s.trim()
      return Object.hasOwn(table,k)?s.replace(k,()=>table[k]):s
    }
    document.title=render(document.title)
    const description=document.querySelector('meta[name=description]')
    if(description)description.content=render(description.content)
    const nodes=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
    while(nodes.nextNode()){
      const node=nodes.currentNode
      if(!node.parentElement.closest('script,style')&&node.data.trim())node.data=render(node.data)
    }
    for(const attr of ['title','aria-label','placeholder','alt']){
      for(const el of document.querySelectorAll('['+attr+']'))el.setAttribute(attr,render(el.getAttribute(attr)))
    }
    const download=document.querySelector('a[href="https://nodejs.org/zh-cn/download"]')
    if(download)download.href='https://nodejs.org/en/download'
  }
  function switcher(){
    const b=document.createElement('button')
    b.className='language'
    b.type='button'
    b.lang=en?'zh-CN':'en'
    b.textContent=en?'中文':'English'
    b.title=en?'切换到中文':'Switch to English'
    b.onclick=()=>{
      const prefs=b.closest('#prefs')
      if(prefs){
        prefs.querySelector('#save').click()
        if(prefs.open)return // Saving failed. Keep the current game running.
      }
      // Use the current URL as the game adds a room fragment after joining.
      const next=new URL(location.href),to=en?'zh':'en'
      try{localStorage.setItem(key,to);next.searchParams.delete('lang')}
      catch{next.searchParams.set('lang',to)}
      if(next.href===location.href)location.reload()
      else location.replace(next.href)
    }
    return b
  }
  const header=document.querySelector('.mcpLink,header #home,#vrButton')
  if(header)header.after(switcher())
  document.addEventListener('DOMContentLoaded',()=>{
    const waiting=document.querySelector('#online .waiting')
    if(waiting)waiting.prepend(switcher())
    // No game-wide mutation observers. Only these two relay status lines
    // receive untranslated notices. Keep reconnect links and chat intact.
    if(en&&waiting)for(const line of document.querySelectorAll('.roomStatus,#networkNotice')){
      new MutationObserver(()=>{
        for(const node of line.childNodes){
          if(node.nodeType===3){
            const text=relayMessage(node.data,messages)
            if(node.data!==text)node.data=text
          }
        }
      }).observe(line,{childList:true})
    }
    const prefs=document.getElementById('prefs')
    if(prefs&&!location.hash.startsWith('#online')){
      const control=switcher()
      control.classList.add('primary')
      prefs.querySelector('#wide').after(control)
    }
    // Preserve the choice on normal links even in private storage-denied tabs.
    if(valid(param))for(const link of document.querySelectorAll('a[href^="./"]:not([download])')){
      const address=new URL(link.href)
      address.searchParams.set('lang',language)
      link.href=address.href
    }
  },{once:true})
}

export function page(template,site,game=false){
  const table={}
  const html=template.replace(/<script>([\s\S]*?)<\/script>/g,(_,js)=>'<script>'+localizeJS(js,english)+'</script>')
  translateText(template.replace(/<script>[\s\S]*?<\/script>/g,''),k=>table[k]=english(k))
  const init='('+bootstrap+')('+JSON.stringify(table)+','+JSON.stringify(game?notices:{})+','+relayMessage+','+site+')'
  return html.replace('<script>',()=>'<script>'+init+'</script>\n<script>')
    .replace('</style>',()=>read('language.css')+'</style>')
}
