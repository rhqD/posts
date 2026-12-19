// Upload only the current allowlist, leaving previous versioned assets intact.
import {manifestFile} from './mcp/manifest.mjs';
import {publicFiles} from './site-files.mjs';
import {execFileSync} from 'node:child_process';
import {readFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';

const types=publicFiles({signed:true});
const phase=process.argv[2];
if(phase&&phase!=='--assets'&&phase!=='--pages')throw Error('Expected --assets or --pages');
const files=[...types.keys()].filter(name=>!phase||(name.endsWith('.html')||name===manifestFile)===(phase==='--pages'));
const digest=(data)=>createHash('sha256').update(data).digest('hex');
const checksums=files.map(file=>digest(readFileSync('dist/'+file)));
const bucket='oss://renhanquan-games/';
mkdirSync('.test/verified',{recursive:true});
const region=['--region','cn-hangzhou'];
for(const [i,file] of files.entries()){
 const versioned=/\.(?:[a-f0-9]{12}\.(?:jpg|zip)|[a-f0-9]{64}\.bin)$/.test(file);
 execFileSync('ossutil',['cp','dist/'+file,bucket+file,...region,'-f',
   '--content-type',types.get(file),
   '--cache-control',!versioned?'no-cache, max-age=0, must-revalidate':'public, max-age=31536000, immutable'],
   {stdio:'inherit'});
 const local='.test/verified/'+file;
 execFileSync('ossutil',['cp',bucket+file,local,...region,'-f','-q'],{stdio:'inherit'});
 if(digest(readFileSync(local))!==checksums[i])throw Error('Upload verification failed for '+file);
 console.log('Verified',file)
}
