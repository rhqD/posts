import {createHash,verify} from 'node:crypto'

export const api=1
export const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
export const versionId=/^[a-f0-9]{16}$/
export const buildId=/^[a-f0-9]{64}$/
export const manifestFile='river-crown-updates.json'
export const runtimeFile=id=>'river-crown-runtime.'+id+'.bin'
export const maxPackage=8*1024*1024
export const historyLimit=8

// Signed bytes bind the channel, sequence and the exact ordered allowlist.
// Neither a room nor a manifest supplies a URL or a local filename.
export function readManifest(bytes,key){
  const {payload,signature}=JSON.parse(bytes.toString('utf8'))
  const data=Buffer.from(payload,'base64')
  if(!verify(null,data,key,Buffer.from(signature,'base64')))throw Error('Invalid River Crown signature')
  const m=JSON.parse(data.toString('utf8'))
  if(m.channel!=='river-crown/production' || m.api!==api||
     !Number.isSafeInteger(m.serial)||m.serial<=0||
     !Array.isArray(m.releases)||!m.releases.length||m.releases.length>historyLimit)
    throw Error('Unsupported River Crown update')
  const seen=new Set()
  for(const r of m.releases){
    if(typeof r.version!=='string'||!versionId.test(r.version)||typeof r.sha!=='string'||!buildId.test(r.sha)||
       seen.has(r.sha)||!Number.isSafeInteger(r.size)||r.size<=0||r.size>maxPackage)
      throw Error('Invalid River Crown release')
    seen.add(r.sha)
  }
  return m
}

export function checkBytes(r,bytes){
  if(bytes.length!==r.size||digest(bytes)!==r.sha)throw Error('Runtime integrity check failed')
  return bytes
}
