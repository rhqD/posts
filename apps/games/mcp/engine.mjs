import {loadPacks} from '../packs/registry.mjs'
import {buildSync} from 'esbuild'
import {fileURLToPath} from 'node:url'

export const factions=Object.fromEntries(loadPacks().map(p=>[p.id,{zh:p.zh.name+' · '+p.zh.focus,en:p.en.name+' · '+p.en.focus}]))
// Compile the same checked-in simulation once. Each match needs fresh map globals.
// Only local source is compiled. Room input is passed as data, never as code.
export const source=buildSync({
  stdin:{contents:`
    export {Match,RemoteOrders} from './src/match'
    export {boundary} from './src/scale'
    export {isSource,canGather,catalogue,slots,products} from './src/settlement'
    export {roles,builder,vessel,wheeled,civilian,roster,nextTier,roleTitle} from './src/roster'
    export {planned,isWall} from './src/walls'
    export {snap,index} from './src/plots'
    export {water} from './src/water'
    export {ages,upgradePlan,discovery,exchangeRate,requiredAge,prerequisites,ageNeeds} from './src/progression'
    export {topics,byId} from './src/technology'
    export {health,maximum,altitude,shieldLine} from './src/duel'
    export {power,armor,reach} from './src/ratings'`,
    resolveDir:fileURLToPath(new URL('../',import.meta.url))},
  charset:'utf8',platform:'node',target:'es2021',bundle:true,write:false,format:'cjs',minify:true
}).outputFiles[0].text
