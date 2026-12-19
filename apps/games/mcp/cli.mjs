import {createInterface} from 'node:readline'
import {failure} from './compact.mjs'
import {createPlayer,options} from './hot.mjs'

const player=createPlayer(options(process.argv.slice(2)))
player.start()
const cli=createInterface({input:process.stdin,output:process.stdout,prompt:'群雄之地 > '})
const prompt=()=>{if(process.stdin.isTTY)cli.prompt()}
function help(){
  console.log('输入工具名和可选的 JSON 参数。输入 exit 断开连接。')
  console.log('例如 create_room {"map":"forest"} 或 join_room 房间号、watch_room 观战码')
  for(const [key,t] of Object.entries(player.tools))console.log(key,Object.keys(t.inputSchema.shape).join(' '),t.description)
}
if(process.stdin.isTTY)help()
prompt()
try{
  for await(const line of cli){
    const [,key,raw]=line.trim().match(/^(\S*)\s*(.*)$/)
    if(key==='exit')break
    try{
      if(!key||key==='help'||!Object.hasOwn(player.tools,key))help()
      else{
        const args=(key==='join_room'||key==='watch_room')&&raw&&!raw.startsWith('{')?{invite:raw}:raw?JSON.parse(raw):{}
        console.log(JSON.stringify(await player.call(key,args),null,2))
      }
    }catch(e){console.error(e.code==='SERVER_BUSY'?JSON.stringify(failure(e)):e.message)}
    prompt()
  }
}finally{
  cli.close()
  player.close()
}
