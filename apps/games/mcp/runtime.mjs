import {z} from 'zod'
import {session} from './tools.mjs'
import {ruleset} from '../ruleset.mjs'
import {api} from './manifest.mjs'

const common=['get_room','wait_for_room','leave_room','get_tactical','get_entities','get_changes',
  'wait_for_events','move_camera','get_briefing']
const profiles={
  auto:[...common,'create_room','join_room','set_team','send_chat','read_chat','set_alliance','set_civilization','set_ready','start_game','list_actions','get_catalog',
    'find_build_sites','set_control_group','play_turn'],
  watch:[...common,'read_chat','watch_room','watch_player','get_scoreboard','get_viewport','get_minimap','zoom_camera','focus_entity']
}

function schema(name,tool){
  // Zod remains the sole validator. Avoid repeating draft metadata, JS integer
  // limits and field descriptions in every copy of the same argument schema.
  const json=z.toJSONSchema(tool.inputSchema,{target:'draft-7',io:'input'})
  // get_changes and wait_for_events already publish the full filter enum.
  // play_turn shares that filter and still uses the same Zod validator.
  if(name==='play_turn')delete json.properties.events.items.enum
  return JSON.parse(JSON.stringify(json,(key,value)=>{
    // The runtime validates exact action IDs. Hosts can cache this schema
    // across releases and discover the current IDs through list_actions.
    if(key==='enum'&&Array.isArray(value)&&value.includes('move')&&value.includes('recruit'))return
    if(key==='$schema'||key==='description'||key==='maximum'&&value===Number.MAX_SAFE_INTEGER)return
    return value
  }))
}

export function createRuntime({legacy=false}={}){
  const player=session({legacy})
  const catalog=Object.entries(player.tools).map(([name,t])=>({
    name,description:t.description,inputSchema:schema(name,t),
    ...(t.readOnly?{annotations:{readOnlyHint:true}}:{})
  }))
  return Object.assign(player,{version:ruleset,api,catalog,profiles})
}
