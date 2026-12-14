import {previews} from './previews.mjs';
import {build} from 'esbuild';
import {readdirSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const site=process.argv.includes('--web');
const output=site?'dist':'.';
mkdirSync(output,{recursive:true});
const read=p=>readFileSync(p,'utf8');
const license=read(new URL('../LICENSE',import.meta.resolve('three')));
const rules=createHash('sha256');
for(const name of readdirSync('src').filter(n=>n.endsWith('.ts')).sort())rules.update(name).update(read('src/'+name));
const RULESET=JSON.stringify(rules.digest('hex').slice(0,16));
let background='none';
const bundle=async (entry,define={})=>(await build({
 entryPoints:['src/'+entry+'.ts'],write:false,bundle:true,format:'iife',
 target:'es2021',minify:true,legalComments:'none',define:{...define,RULESET,SITE_BUILD:String(site)}
})).outputFiles[0].text;
function emit(file,template,css,js){
 const html=read(template).replace('/*STYLE*/',()=>css)
   .replace('/*GAME*/',()=>js.replace(/<\/script/gi,'<\\/script'))
   .replace('<!--CREDIT-->',()=>'<!--\n'+license+'\n-->');
 writeFileSync(join(output,file),html);
 console.log(file,Math.round(Buffer.byteLength(html)/1024),'KiB')
}

if(site){
 const cover=readFileSync('src/valley.jpg');
 const image='valley.'+createHash('sha256').update(cover).digest('hex').slice(0,12)+'.jpg';
 background='url(./'+image+')';
 writeFileSync(join(output,image),cover);
 const css=read('src/lobby.css').replaceAll('/*COVER*/',image);
 writeFileSync(join(output,'index.html'),read('src/lobby.html').replace('/*STYLE*/',()=>css))
}
const worker=await bundle('worker'),maps=await previews();
// The website uses ?map= for all five maps. Keep the three file:// entry
// points for the downloadable game and its existing offline saves.
for(const side of site?[4]:[4,16,32]){
 const game=await bundle('game',{MAP_IMAGES:JSON.stringify(maps),WORKER_SOURCE:JSON.stringify(worker),GRAND_MAP:String(side>=16),HUGE_MAP:String(side===32)});
 const file=site?'play.html':side===32?'群雄之地·苍原长川.html':side===16?'群雄之地·长河群山.html':'群雄之地.html';
 emit(file,'src/index.html',read('src/style.css')+'\n'+read('src/colony.css')+'\n'+read('src/room.css').replace('/*LAND*/',background),game)
}
const preview=await bundle('quest',{GRAND_MAP:'false',HUGE_MAP:'false'});
emit(site?'quest.html':'群雄之地·VR沙盘.html','src/quest.html',read('src/quest.css'),preview);
