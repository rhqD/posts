// Local WebXR test host. Only the two built pages are served. No directory
// lookup, uploads, file APIs, telemetry, public tunnels or trust store changes.
import {createServer} from 'node:https';
import {networkInterfaces} from 'node:os';
import {readFileSync,existsSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {X509Certificate} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const root=fileURLToPath(new URL('.',import.meta.url));
const lan=Object.entries(networkInterfaces()).flatMap(([iface,items])=>
 items.filter(a=>a.family==='IPv4'&&!a.internal&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address))
  .map(a=>({...a,iface}))).sort((a,b)=>Number(!a.iface.startsWith('en'))-Number(!b.iface.startsWith('en')));
const local=lan.find(a=>!process.env.QUEST_IP||a.address===process.env.QUEST_IP);
if(!local)throw Error('找不到可用的局域网 IPv4 地址。请检查 Wi-Fi 或 QUEST_IP。');
const host=local.address,port=Number(process.env.QUEST_PORT||8443);
const dir=join(root,'.test','quest-tls');
mkdirSync(dir,{recursive:true,mode:0o700});
const certFile=join(dir,host+'.crt'),keyFile=join(dir,host+'.key');
function current(){
 if(!existsSync(certFile)||!existsSync(keyFile))return false;
 const c=new X509Certificate(readFileSync(certFile));
 return c.checkIP(host)&&Date.parse(c.validTo)>Date.now()+86400000
}
if(!current()){
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-sha256','-days','30',
  '-subj','/CN=River Crown local preview','-addext','subjectAltName=IP:'+host,
  '-addext','extendedKeyUsage=serverAuth','-addext','basicConstraints=critical,CA:FALSE',
  '-keyout',keyFile,'-out',certFile],{stdio:['ignore','ignore','pipe']})
}
const routes=new Map([['/','群雄之地·VR沙盘.html'],['/play','群雄之地.html']]);
for(const file of routes.values())if(!existsSync(join(root,file)))throw Error('请先运行 npm run build');
const cert=readFileSync(certFile);
const server=createServer({cert,key:readFileSync(keyFile),minVersion:'TLSv1.2'},(req,res)=>{
 const path=req.url.split('?')[0],file=routes.get(path);
 if(req.headers.host!==host+':'+port||!['HEAD','GET'].includes(req.method)){
   res.writeHead(403).end();return
 }
 if(!file){res.writeHead(path==='/favicon.ico'?204:404).end();return}
 try{
   const html=readFileSync(join(root,file));
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':html.length,
    'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    'Cross-Origin-Resource-Policy':'same-origin','Permissions-Policy':'xr-spatial-tracking=(self)',
    'X-Frame-Options':'DENY'});
   res.end(req.method==='HEAD'?undefined:html)
 }catch{res.writeHead(503).end()}
});
const address=s=>s.split('.').reduce((a,v)=>a<<8|Number(v),0);
const subnet=address(host)&address(local.netmask);
server.on('connection',socket=>{
 if(!socket.remoteAddress||(address(socket.remoteAddress)&address(local.netmask))!==subnet)socket.destroy()
});
server.listen(port,host,()=>{
 console.log('Quest 3 · '+local.iface+' · https://'+host+':'+port+'/');
 console.log('本机临时证书 SHA-256  '+new X509Certificate(cert).fingerprint256);
 console.log('仅向当前子网提供练习和游戏页面。按 Ctrl+C 停止。')
})
