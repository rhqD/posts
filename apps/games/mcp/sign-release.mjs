// Offline release command. Nothing in the launcher has access to a signing key.
import {generateKeyPairSync,createPrivateKey,createPublicKey,sign} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync,renameSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {homedir} from 'node:os'
import {join,resolve,dirname} from 'node:path'
import {api,readManifest,manifestFile,historyLimit,checkBytes,runtimeFile} from './manifest.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const pub=join(root,'mcp','release-public.pub')
const priv=resolve(process.env.RIVER_SIGNING_KEY||join(homedir(),'.config','river-crown','release','ed25519.pem'))
const out=join(root,'dist')
const target=join(out,manifestFile)
const args=process.argv.slice(2)
if(priv.startsWith(root))throw Error('Keep the signing key outside the game tree')
if(args[0]==='init'){
  if(existsSync(pub)||existsSync(priv))throw Error('Signing key already exists. Refusing to overwrite.')
  mkdirSync(dirname(priv),{recursive:true,mode:0o700})
  const pair=generateKeyPairSync('ed25519')
  writeFileSync(priv,pair.privateKey.export({type:'pkcs8',format:'pem'}),{flag:'wx',mode:0o600})
  writeFileSync(pub,pair.publicKey.export({type:'spki',format:'pem'}),{flag:'wx'})
  console.log('Generated Ed25519 release key. Back up the private key outside the repository.')
}else{
  const key=readFileSync(pub,'utf8')
  // Verify the staged code against this checkout before opening the key.
  const {bundleRuntime}=await import('./package.mjs')
  const {record:artifact}=await bundleRuntime()
  if(JSON.stringify(artifact)!==readFileSync(join(out,'mcp-current.json'),'utf8'))throw Error('Runtime changed. Rebuild and retest.')
  const {ruleset}=await import('../ruleset.mjs')
  if(artifact.version!==ruleset||!/^[a-f0-9]{64}$/.test(artifact.sha)||
    !readFileSync(join(out,'mcp.html'),'utf8').includes(artifact.sha))throw Error('Rebuild first')
  checkBytes(artifact,readFileSync(join(out,runtimeFile(artifact.sha))))
  if(args.length>1)throw Error('Use --first or the previous signed manifest filename')
  const previous=args[0]==='--first'?null:readManifest(readFileSync(args[0]||target),key)
  if(!previous&&existsSync(target))throw Error('Existing manifest. Omit --first.')
  const installed=existsSync(target)?readManifest(readFileSync(target),key):null
  if(installed&&previous.serial<installed.serial)throw Error('Stale release history')
  if(process.platform!=='win32'&&(statSync(priv).mode&0o077))throw Error('Set private key permissions to 0600')
  const secret=createPrivateKey(readFileSync(priv))
  if(!createPublicKey(secret).equals(createPublicKey(key)))throw Error('Wrong signing key')
  const releases=[artifact,...(previous?.releases??[]).filter(r=>r.sha!==artifact.sha)].slice(0,historyLimit)
  const data=Buffer.from(JSON.stringify({channel:'river-crown/production',api,
    serial:Math.max(Date.now(),(previous?.serial??0)+1),releases}))
  const envelope=Buffer.from(JSON.stringify({payload:data.toString('base64'),signature:sign(null,data,secret).toString('base64')}))
  const m=readManifest(envelope,key)
  const tmp=target+'.'+process.pid+'.tmp'
  writeFileSync(tmp,envelope,{flag:'wx'})
  renameSync(tmp,target)
  console.log('Signed',m.serial,artifact.version,runtimeFile(artifact.sha),'history',m.releases.length)
}
