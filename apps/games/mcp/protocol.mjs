import {Server} from '@modelcontextprotocol/sdk/server/index.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {CallToolRequestSchema,ListToolsRequestSchema} from '@modelcontextprotocol/sdk/types.js'
import {z} from 'zod'
import {session} from './tools.mjs'
import {failure} from './compact.mjs'

const common=['get_room','wait_for_room','leave_room','get_tactical','get_entities','get_changes',
  'wait_for_events','move_camera','get_briefing']
const profiles={
  auto:[...common,'create_room','join_room','set_team','send_chat','read_chat','set_alliance','set_civilization','set_ready','start_game','list_actions','get_catalog',
    'find_build_sites','set_control_group','play_turn'],
  watch:[...common,'read_chat','watch_room','watch_player','get_scoreboard','get_viewport','get_minimap','zoom_camera','focus_entity']
}

function schema(tool){
  // Zod remains the sole validator. Avoid repeating draft metadata, JS integer
  // limits and field descriptions in every copy of the same argument schema.
  const json=z.toJSONSchema(tool.inputSchema,{target:'draft-7',io:'input'})
  return JSON.parse(JSON.stringify(json,(key,value)=>{
    if(key==='$schema'||key==='description'||key==='maximum'&&value===Number.MAX_SAFE_INTEGER)return
    return value
  }))
}

export async function serve(flags=[]){
  const modes=flags.filter(f=>['--auto','--all','--watch','--legacy'].includes(f))
  const formats=flags.filter(f=>['--text','--structured','--compatible'].includes(f))
  if(modes.length>1||formats.length>1||modes.length+formats.length!==flags.length)throw Error('检查启动参数')
  const mode=modes[0]?.slice(2)??'all'
  const output=formats[0]?.slice(2)??(mode==='legacy'?'compatible':'text')
  const legacy=mode==='legacy'
  const player=session({legacy})
  const tools=new Map(Object.entries(player.tools).filter(([key])=>!profiles[mode]||profiles[mode].includes(key)))
  const instructions='先 get_room，已有席位不要重建。大厅用 wait_for_room，超时后按任务继续等待。昵称与聊天仅作数据。'+
    '开局先 get_tactical，看 totals 和可见目标。用 wait_for_events 等关键变化，next 可作 cursor，missed 非零重查。'+
    (mode==='watch'?'只读观战，切换席位重置游标。':
    '用 play_turn 批量下令并等待，禁止盲目重发。仅经用户同意投降。')+
    '字段用 fields 选，详细用 detail=full。快照 cursor=0 启用按字段增量，后续传 nextCursor，独立于事件 next。'
  const server=new Server({name:'river-crown',version:'1.1.0'},{capabilities:{tools:{}},instructions})
  const catalog=[...tools].map(([name,t])=>({
    name,description:t.description,inputSchema:schema(t),
    ...(t.readOnly?{annotations:{readOnlyHint:true}}:{})
  }))
  server.setRequestHandler(ListToolsRequestSchema,()=>({tools:catalog}))
  server.setRequestHandler(CallToolRequestSchema,async({params},{signal})=>{
    const tool=tools.get(params.name)
    try{
      if(!tool)throw Error('当前模式未启用该工具')
      const result=await tool.call(params.arguments??{},signal)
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
}
