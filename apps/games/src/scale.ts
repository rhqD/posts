// A drill document always uses the small, independent battlefield.
declare const GRAND_MAP:boolean, HUGE_MAP:boolean;
const drill=typeof location!=='undefined'&&location.hash==='#drill';
const choice=typeof location!=='undefined'&&!drill?new URLSearchParams(location.search).get('map'):null;
export const forestMap=choice==='forest', islands=choice==='islands';
export const huge=forestMap||islands||choice==='highland'||!drill&&choice!=='valley'&&choice!=='grand'&&typeof HUGE_MAP!=='undefined'&&HUGE_MAP;
export const grand=huge||choice==='grand'||!drill&&choice!=='valley'&&typeof GRAND_MAP!=='undefined'&&GRAND_MAP;
export const chunks=huge?32:grand?16:4, chunkSize=23;
export const boundary=chunks*chunkSize/2;
export const buildEdge=boundary-4;
export const gridWidth=huge?1536:grand?800:200;
export const mapWidth=grand?boundary*2+24:110;
export const visionWidth=mapWidth+2;
export const west=huge?{x:-206,z:172}:grand?{x:-103,z:86}:{x:-21,z:23};
export const eastern=huge?{x:206,z:-172}:grand?{x:103,z:-86}:{x:16,z:-15};
export const battlefield=forestMap?'forest':islands?'islands':huge?'highland':grand?'grand':'valley';
export const region=forestMap?'黑森林':islands?'海岛':huge?'苍原长川':grand?'长河群山':'翠河谷地';
export const worldId=forestMap?'pine-passes-1':islands?'tide-isles-1':huge?'high-country-1':grand?'long-river-1':undefined;
export const grandFile='群雄之地·长河群山.html',hugeFile='群雄之地·苍原长川.html';
export function storageKey(map:string,duel:boolean){
 const prefix=map==='valley'?'':(map==='highland'?'huge':map)+'.';
 return 'river-crown.'+prefix+(duel?'duel.1':map==='valley'?'town.2':'town.1')
}
