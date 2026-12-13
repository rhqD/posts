import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export function preview(){
 const root=new URL('./dist/',import.meta.url);
 const files=new Set(['/','/index.html','/play.html','/quest.html']);
 const html=readFileSync(new URL('index.html',root),'utf8');
 const image=html.match(/valley\.[a-f0-9]{12}\.jpg/)?.[0];
 if(!image)throw new Error('Missing game cover, run npm run build');
 files.add('/'+image);
 return createServer((req,res)=>{
   const path=req.url.split('?')[0];
   if((req.method!=='GET'&&req.method!=='HEAD')||!files.has(path)){
     res.writeHead(path==='/favicon.ico'?204:404).end();return
   }
   try{
     const file=path==='/'?'index.html':path.slice(1);
     const data=readFileSync(new URL(file,root));
     res.writeHead(200,{'Content-Type':file===image?'image/jpeg':'text/html; charset=utf-8',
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
