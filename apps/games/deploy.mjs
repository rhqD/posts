// Only publish the four public files for games.renhanquan.com. Avoid a
// recursive upload, and leave earlier hashed covers available on the CDN.
import {execFileSync} from 'node:child_process';
import {readFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';

const index=readFileSync('dist/index.html','utf8');
const cover=index.match(/valley\.[a-f0-9]{12}\.jpg/)?.[0];
if(!cover||!index.includes('https://games.renhanquan.com/'))throw Error('Unexpected game build');
const files=[cover,'play.html','quest.html','index.html'];
const digest=(data)=>createHash('sha256').update(data).digest('hex');
const checksums=files.map(file=>digest(readFileSync('dist/'+file)));
if(cover!=='valley.'+checksums[0].slice(0,12)+'.jpg')throw Error('Invalid cover');
const bucket='oss://renhanquan-games/';
mkdirSync('.test/verified',{recursive:true});
const region=['--region','cn-hangzhou'];
for(const [i,file] of files.entries()){
 const html=file.endsWith('.html');
 execFileSync('ossutil',['cp','dist/'+file,bucket+file,...region,'-f',
   '--content-type',html?'text/html; charset=utf-8':'image/jpeg',
   '--cache-control',html?'no-cache, max-age=0, must-revalidate':'public, max-age=31536000, immutable'],
   {stdio:'inherit'});
 const local='.test/verified/'+file;
 execFileSync('ossutil',['cp',bucket+file,local,...region,'-f','-q'],{stdio:'inherit'});
 if(digest(readFileSync(local))!==checksums[i])throw Error('Upload verification failed for '+file);
 console.log('Verified',file)
}
