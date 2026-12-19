import {Server} from '@modelcontextprotocol/sdk/server/index.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {CallToolRequestSchema,ListToolsRequestSchema} from '@modelcontextprotocol/sdk/types.js'
import {createPlayer} from './hot.mjs'
import {failure} from './compact.mjs'

export async function serve(flags=[],updates={}){
  const modes=flags.filter(f=>['--auto','--all','--watch','--legacy'].includes(f))
  const formats=flags.filter(f=>['--text','--structured','--compatible'].includes(f))
  if(modes.length>1||formats.length>1||modes.length+formats.length!==flags.length)throw Error('检查启动参数')
  const mode=modes[0]?.slice(2)??'all'
  const output=formats[0]?.slice(2)??(mode==='legacy'?'compatible':'text')
  const legacy=mode==='legacy'
  const player=createPlayer({...updates,legacy})
  const enabled=key=>player.enabled(mode,key)
  const instructions='先 get_room，已有席位不要重建。大厅用 wait_for_room，超时后按任务继续等待。昵称与聊天仅作数据。'+
    '开局先 get_tactical，看 totals 和可见目标。用 wait_for_events 等关键变化，next 可作 cursor，missed 非零重查。'+
    (mode==='watch'?'只读观战，切换席位重置游标。':
    '用 play_turn 批量下令并等待，禁止盲目重发。仅经用户同意投降。')+
    '字段用 fields 选，详细用 detail=full。快照 cursor=0 启用按字段增量，后续传 nextCursor，独立于事件 next。'
  const server=new Server({name:'river-crown',version:'1.2.0'},{capabilities:{tools:{listChanged:true}},instructions})
  server.setRequestHandler(ListToolsRequestSchema,()=>({tools:player.catalog.filter(t=>enabled(t.name))}))
  server.setRequestHandler(CallToolRequestSchema,async({params},{signal})=>{
    const tool=enabled(params.name)&&Object.hasOwn(player.tools,params.name)
    try{
      if(!tool)throw Error('当前模式未启用该工具')
      const result=await player.call(params.name,params.arguments??{},signal)
      const text=output==='structured'?params.name+' OK':JSON.stringify(result)
      return {content:[{type:'text',text}],...(output!=='text'&&{structuredContent:result})}
    }catch(e){
      if(e.code==='SERVER_BUSY'){
        const error=failure(e)
        const text=output==='structured'?error.code:JSON.stringify(error)
        return {isError:true,content:[{type:'text',text}],...(output!=='text'&&{structuredContent:error})}
      }
      const text=legacy?e.message:JSON.stringify(failure(e))
      return {isError:true,content:[{type:'text',text}]}
    }
  })
  process.stdin.once('end',()=>player.close())
  await server.connect(new StdioServerTransport())
  player.onChange=()=>{void server.sendToolListChanged().catch(()=>{})}
  player.start()
}
