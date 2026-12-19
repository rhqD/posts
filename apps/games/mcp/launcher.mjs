import {fileURLToPath} from 'node:url'
import {embedded} from './embedded.mjs'
import {createPlayer,options} from './hot.mjs'

const file=fileURLToPath(import.meta.url)
const [major,minor]=process.versions.node.split('.').map(Number)
if(major<22||major===22&&minor<15)throw Error('请使用 Node.js 22.15 或更新版本')

const args=process.argv.slice(2)
const opts=options(args.filter(arg=>arg!=='--en'))
const {flags}=opts
const ruleset=embedded?.version??createPlayer({disabled:true}).status.version
const configArgs=[file,...args.filter(arg=>arg!=='--en'&&arg!==flags[0]),...(args.includes('--en')?['--en']:[])]
switch(flags[0]){
  case undefined:
  case '--all':case '--auto':case '--watch':case '--legacy':
  case '--text':case '--structured':case '--compatible':
    await (await import('./protocol.mjs')).serve(flags,opts)
    break
  case '--cli':
    await import('./cli.mjs')
    break
  case '--config':
    console.log(JSON.stringify({mcpServers:{'river-crown':{command:process.execPath,args:configArgs}}},null,2))
    break
  case '--toml':
    console.log('[mcp_servers.river-crown]\ncommand = '+JSON.stringify(process.execPath)+'\nargs = '+JSON.stringify(configArgs))
    break
  case '--check': {
    const {Client}=await import('@modelcontextprotocol/sdk/client/index.js')
    const {StdioClientTransport}=await import('@modelcontextprotocol/sdk/client/stdio.js')
    const client=new Client({name:'river-crown-check',version:'1.0.0'})
    try{
      await client.connect(new StdioClientTransport({command:process.execPath,args:[...configArgs,"--no-update"]}))
      const {tools}=await client.listTools()
      const result=await client.callTool({name:'get_room',arguments:{}})
      if(result.isError||(result.structuredContent??JSON.parse(result.content[0].text)).phase!=='idle'||!tools.some(t=>t.name==='get_tactical'))
        throw Error('自检失败，请重新解压客户端')
      console.log('自检通过 · '+tools.length+' 个工具 · idle · '+ruleset)
    }finally{await client.close()}
    break
  }
  case '--update': {
    const player=createPlayer(opts)
    try{
      const ok=await player.start()
      console.log(JSON.stringify({ok:ok&&!player.status.warning,...player.status,sha256:player.sha256}))
      if(!ok||player.status.warning)process.exitCode=1
    }finally{player.close()}
    break
  }
  case '--version':
    console.log(ruleset)
    break
  default:
    console.error('可选参数 --check、--config、--toml、--cli、--version、--auto、--watch、--all、--legacy。默认通过 stdio 启动 MCP。')
    console.error('--update | --no-update | --pin <ruleset | sha256>')
    process.exitCode=1
}
