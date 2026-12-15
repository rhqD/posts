import {Resvg} from '@resvg/resvg-js'
import {readFileSync} from 'node:fs'

const read=name=>readFileSync(new URL('./src/'+name,import.meta.url),'utf8').trim()
const full=read('crest.svg'),small=read('favicon.svg')
const inner=full.slice(full.indexOf('>')+1,full.lastIndexOf('</svg>'))
const tile=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="512" height="512">
<defs><radialGradient id="tile" cx=".4" cy=".23" r=".88"><stop stop-color="#215465"/><stop offset=".7" stop-color="#0b2434"/><stop offset="1" stop-color="#061324"/></radialGradient></defs>
<rect width="128" height="128" fill="url(#tile)"/>
<g transform="translate(10 10) scale(.84375)">${inner}</g></svg>`
function render(svg,width){
 return new Resvg(svg,{fitTo:{mode:'width',value:width}}).render()
}

// Native 32-bit DIB entries with bottom-up BGRA rows and a padded AND mask.
function ico(){
 const sizes=[16,32,48]
 const header=Buffer.alloc(6+16*sizes.length)
 header.writeUInt16LE(1,2)
 header.writeUInt16LE(sizes.length,4)
 let offset=header.length
 const entries=sizes.map((n,i)=>{
   const rgba=render(small,n).pixels
   const stride=4*Math.ceil(n/32),mask=40+n*n*4
   const image=Buffer.alloc(mask+stride*n)
   const entry=6+i*16
   header[entry]=header[entry+1]=n
   header.writeUInt16LE(1,entry+4)
   header.writeUInt16LE(32,entry+6)
   header.writeUInt32LE(image.length,entry+8)
   header.writeUInt32LE(offset,entry+12)
   offset+=image.length
   image.writeUInt32LE(40,0)
   image.writeUInt32LE(n,4)
   image.writeUInt32LE(2*n,8)
   image.writeUInt16LE(1,12)
   image.writeUInt16LE(32,14)
   image.writeUInt32LE(n*n*4,20)
   for(let y=0;y<n;y++)for(let x=0;x<n;x++){
     const src=((n-1-y)*n+x)*4,dst=40+4*(y*n+x)
     image[dst]=rgba[src+2];image[dst+1]=rgba[src+1];image[dst+2]=rgba[src];image[dst+3]=rgba[src+3]
     if(!rgba[src+3])image[mask+y*stride+(x>>3)]|=128>>(x%8)
   }
   return image
 })
 return Buffer.concat([header,...entries])
}

export function iconAssets(){
 const icons=[192,512].map(width=>({src:'./icon-'+width+'.png',sizes:width+'x'+width,type:'image/png'}))
 return {
   'favicon.ico':ico(),'favicon.svg':small,
   'apple-touch-icon.png':render(tile,180).asPng(),
   'icon-192.png':render(tile,192).asPng(),'icon-512.png':render(tile,512).asPng(),
   'site.webmanifest':JSON.stringify({name:'群雄之地 · River Crown',short_name:'群雄之地',lang:'zh-CN',
     start_url:'./',display:'browser',theme_color:'#0a1a20',background_color:'#0a1a20',icons})
 }
}
export function branding(html,site){
 const links=site?`<link rel="icon" type="image/x-icon" sizes="16x16 32x32 48x48" href="./favicon.ico">
<link rel="icon" type="image/svg+xml" sizes="any" href="./favicon.svg">
<link rel="apple-touch-icon" sizes="180x180" href="./apple-touch-icon.png">
<link rel="manifest" href="./site.webmanifest">`:
   '<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,'+Buffer.from(small).toString('base64')+'">'
 return html.replace('<!--ICONS-->',links)
   .replace('<!--CREST-->','<svg class="crest" viewBox="0 0 128 128" aria-hidden="true">'+inner+'</svg>')
   .replace('<!--QUEST_CREST-->','<svg class="mark" viewBox="0 0 128 128" aria-hidden="true">'+inner+'</svg>')
   .replace('<!--CROWN_SYMBOL-->','<symbol id="crown" viewBox="0 0 128 128">'+inner+'</symbol>')
}
