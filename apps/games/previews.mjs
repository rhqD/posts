// Generate indexed relief maps at build time from the exact game layouts.
// Opening the picker never instantiates a second world or fetches any assets.
import {build} from 'esbuild';
import {crc32,deflateSync} from 'node:zlib';
function chunk(name,data){
 const body=Buffer.concat([Buffer.from(name),data]),bytes=Buffer.alloc(body.length+8);
 bytes.writeUInt32BE(data.length);body.copy(bytes,4);bytes.writeUInt32BE(crc32(body),bytes.length-4);
 return bytes
}
function thumbnail({trees,bank,land,boundary,forestMap,islands,lanes,ferries,bridges,river,west,eastern}){
 const n=252,scale=n/(2*boundary),px=x=>Math.floor(n/2+x*scale),coord=i=>(i+.5-n/2)/scale;
 const pixels=Buffer.alloc((n+1)*n),palette=[];
 for(const tint of [0x174760,0x278080,0xe1bf7b,0x81713d,forestMap?0x758447:0x9b9b50,
    0x748053,0x607048,0x30523a,0x1b392e,0xe2bb76,0xffdd95,0x163444,0x48acff,0xec5440]){
   for(let i=0;i<8;i++)for(const shift of [16,8,0])palette.push(Math.min(255,((tint>>shift)&255)*(.76+.07*i)))
 }
 function dot(x,y,c,v=4){
   if(x<0||x>=n||y<0||y>=n)return;
   pixels[x+1+y*(n+1)]=c*8+Math.max(0,Math.min(7,Math.floor(v)))
 }
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const x=coord(i),z=coord(j),d=bank(x,z),h=land(x,z);
   const noise=Math.sin(x*8.311+z*.92)+Math.cos(i*36.2+j*j*.3);
   const terrain=d<0?d<-10?0:1:d<(islands?6:2)?2:h>5?6:h>3?5:x>0&&z>0&&!forestMap&&!islands?3:4;
   dot(i,j,terrain,3.5+noise*.7+(land(x+2,z+2)-h)*1.55)
 }
 for(const [x,z,s,k] of trees){
   const i=px(x),j=px(z);
   dot(i,j,k?7:8,1);dot(i,j-1,k?6:7,s*4);
 }
 function line(x,z,u,v,dashed=false){
   const steps=Math.ceil(Math.hypot(x-u,z-v)*scale*2);
   for(let k=0;k<=steps;k++){
     if(dashed&&k%9>=4)continue;
     const a=x+(u-x)*k/steps,b=z+(v-z)*k/steps;
     if(dashed||bank(a,b)>0)dot(px(a),px(b),dashed?10:9)
   }
 }
 for(const [x,z,u,v] of lanes)line(x,z,u,v);
 for(const z of bridges)line(river(z)-8,z,river(z)+8,z,true);
 for(const {left,right,z} of ferries)line(left,z,right,z,true);
 for(const [i,p] of [west,eastern].entries()){
   for(let x=-7;x<=7;x++)for(let z=-7;z<=7;z++){
     const d=Math.abs(x)+Math.abs(z);
     if(d<=7)dot(px(p.x)+x,px(p.z)+z,d>6?11:d>=5?10:12+i)
   }
 }
 const header=Buffer.alloc(13);header.writeUInt32BE(n);header.writeUInt32BE(n,4);header[8]=8;header[9]=3;
 const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('PLTE',Buffer.from(palette)),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
 return 'data:image/png;base64,'+png.toString('base64')
}
export async function previews(){
 const source=['scale','geography','map'].map(k=>"export * from './src/"+k+"'").join(';');
 const maps={};
 for(const id of ['highland','forest','islands']){
   const output=await build({stdin:{contents:source,resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',write:false,
     banner:{js:'const location={hash:"",search:"?map='+id+'"};'}});
   const layout=await import('data:text/javascript;base64,'+Buffer.from(output.outputFiles[0].contents).toString('base64'));
   maps[id]=thumbnail(layout)
 }
 return maps
}
