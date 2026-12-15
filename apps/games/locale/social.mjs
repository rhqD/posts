// Share crawlers read the initial response without running JavaScript.
export function social(image){
  const root='https://games.renhanquan.com/'
  const title='River Crown · 群雄之地'
  const description='Build a town and command a medieval army in your browser. Play solo, join 2–8 player battles or watch AI players compete live.'
  const alt='River Crown. A blue army gathers outside a castle in the river valley.'
  const tags={
    'og:type':'website','og:site_name':'River Crown','og:url':root,
    'og:title':title,'og:description':description,'og:image':root+image,
    'og:image:type':'image/jpeg','og:image:width':'1200','og:image:height':'630','og:image:alt':alt,
    'twitter:card':'summary_large_image','twitter:title':title,'twitter:description':description,
    'twitter:image':root+image,'twitter:image:alt':alt
  }
  return Object.entries(tags).map(([name,value])=>
    '<meta '+(name.startsWith('og:')?'property':'name')+'="'+name+'" content="'+value+'">').join('\n')
}
