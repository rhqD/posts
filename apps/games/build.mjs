import {languagePlugin} from './locale/compiler.mjs';
import {page} from './locale/page.mjs';
import {social} from './locale/social.mjs';
import {branding,iconAssets} from './icons.mjs';
import {runtimeFile} from './mcp/manifest.mjs';
import {clientArchive} from './mcp/package.mjs';
import {previews} from './previews.mjs';
import {build} from 'esbuild';
import {ruleset} from './ruleset.mjs';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const site=process.argv.includes('--web');
const output=site?'dist':'.';
mkdirSync(output,{recursive:true});
const read=p=>readFileSync(p,'utf8');
const license=read(new URL('../LICENSE',import.meta.resolve('three')));
const RULESET=JSON.stringify(ruleset);
let background='none';
const bundle=async (entry,define={})=>(await build({
 entryPoints:['src/'+entry+'.ts'],write:false,bundle:true,format:'iife',
 plugins:[languagePlugin(/[\\/]src[\\/][^/\\]+\.ts$/)],target:'es2021',minify:true,legalComments:'none',define:{...define,RULESET,SITE_BUILD:String(site)}
})).outputFiles[0].text;
function emit(file,template,css,js){
 const html=branding(page(read(template),site,file==='play.html'),site).replace('/*STYLE*/',()=>css)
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
 const card=readFileSync('locale/share.jpg');
 const share='share.'+createHash('sha256').update(card).digest('hex').slice(0,12)+'.jpg';
 writeFileSync(join(output,share),card);
 const css=read('src/lobby.css').replaceAll('/*COVER*/',image)+read('src/realms.css');
 const home=await bundle('home');
 writeFileSync(join(output,'index.html'),branding(page(read('src/lobby.html'),true),true).replace('</head>',()=>social(share)+'\n</head>').replace('/*STYLE*/',()=>css).replace('</body>',()=>'<script>'+home+'</script></body>'));
 for(const [name,data] of Object.entries(iconAssets()))writeFileSync(join(output,name),data);
 const {bytes,name,sha,runtime}=await clientArchive();
 writeFileSync(join(output,'mcp-current.json'),JSON.stringify(runtime.record));
 writeFileSync(join(output,runtimeFile(runtime.record.sha)),runtime.data);
 writeFileSync(join(output,name),bytes);
 const guide=branding(page(read('src/mcp.html'),true),true)
   .replace('/*STYLE*/',()=>read('src/mcp.css')).replaceAll('/*COVER*/',image)
   .replaceAll('<!--ARCHIVE-->',name).replace('<!--SIZE-->',Math.ceil(bytes.length/1024)+' KiB')
   .replace('<!--RUNTIME-->',runtime.record.sha).replace('<!--VERSION-->',ruleset).replace('<!--SHA-->',sha);
 writeFileSync(join(output,'mcp.html'),guide);
 console.log(name,bytes.length,'bytes',ruleset)
}
const worker=await bundle('worker'),maps=await previews();
const checkpointWorker=site?await bundle('checkpoint-worker'):'';
// The website uses ?map= for all five maps. Keep the three file:// entry
// points for the downloadable game and its existing offline saves.
for(const side of site?[4]:[4,16,32]){
 const game=await bundle('game',{MAP_IMAGES:JSON.stringify(maps),WORKER_SOURCE:JSON.stringify(worker),CHECKPOINT_WORKER:JSON.stringify(checkpointWorker),GRAND_MAP:String(side>=16),HUGE_MAP:String(side===32)});
 const file=site?'play.html':side===32?'群雄之地·苍原长川.html':side===16?'群雄之地·长河群山.html':'群雄之地.html';
 emit(file,'src/index.html',read('src/style.css')+'\n'+read('src/colony.css')+read('src/realms.css')+'\n'+read('src/room.css').replace('/*LAND*/',background),game)
}
const preview=await bundle('quest',{GRAND_MAP:'false',HUGE_MAP:'false'});
emit(site?'quest.html':'群雄之地·VR沙盘.html','src/quest.html',read('src/quest.css'),preview);
