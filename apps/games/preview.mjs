import {publicFiles} from './site-files.mjs';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export function preview(){
 const root=new URL('./dist/',import.meta.url);
 const files=publicFiles();
 return createServer((req,res)=>{
   const path=req.url.split('?')[0];
   const file=path==='/'?'index.html':path.slice(1);
   if((req.method!=='GET'&&req.method!=='HEAD')||!path.startsWith('/')||!files.has(file)){
     res.writeHead(404).end();return
   }
   try{
     const data=readFileSync(new URL(file,root));
     res.writeHead(200,{'Content-Type':files.get(file),
       'Cache-Control':'no-store','Content-Length':data.length,'Permissions-Policy':'xr-spatial-tracking=(self)'});
     res.end(req.method==='HEAD'?undefined:data)
   }catch{res.writeHead(404).end()}
 })
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const server=preview();
 server.listen(Number(process.env.PORT||4173),'127.0.0.1',()=>{
   console.log('群雄之地 · http://127.0.0.1:'+server.address().port+'/')
 })
}
