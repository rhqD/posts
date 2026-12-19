// Original painted heraldic tiles. The same small image is used in the book,
// command cards, the production queue and the headset's canvas.
const ink='#241c1a',steel='url(#s)',gold='url(#g)',wood='#a96433',red='#b94735',blue='#458c9d',leaf='#65a966'
function shape(d:string,fill=steel){return '<path d="'+d+'" fill="'+fill+'"/>'}
function stroke(d:string,c=ink,w=1.6){return '<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="'+w+'"/>'}
function disk(x:number,y:number,r:number,c=gold){return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'}
const sword=shape('M14 41 41 9 48 6 47 15 20 45Z')+stroke('M19 42 46 9','#748093')+shape('M7 37 11 33 26 46 23 50Z',gold)+shape('M13 42 17 46 11 52 7 48Z',wood)
const axe=shape('M8 48 34 9 39 13 13 52Z',wood)+shape('M27 9 43 17 51 15Q52 31 36 37L35 28 21 20Z')+stroke('M47 19Q46 29 37 32','#fffcda',2)
const arrows=shape('M11 9 52 41 44 40 11 14Z',gold)+shape('M10 12 Q44 1 44 44 Q48 5 10 12Z',wood)+stroke('M10 12 15 36 44 44','#fff3cf',1.5)+shape('M9 41 43 8 39 18 36 16 13 46Z')
const helmet=shape('M14 34 Q10 10 29 10 Q47 11 45 34L42 46 32 50 30 34 23 34 22 48 14 42Z')+shape('M12 23H46V29H12Z',gold)+stroke('M29 12V26','#fff4cb',3)+shape('M20 32 28 34 27 38 19 36ZM40 32 33 34 34 38 41 36Z',ink)
const shield=shape('M11 15 29 8 48 15 46 34 Q44 43 29 51 Q13 43 12 33Z',gold)+shape('M16 18 29 13 43 18 41 33Q38 41 29 45L17 34Z',blue)+shape('M26 14H32V26H42V31H32V43L29 46 26 43V31H17V26H26Z',steel)
const horse=shape('M10 46 23 31 19 28 10 33 6 26 21 12 21 5 28 10 37 7 35 12 Q51 18 48 47L36 42Z')+stroke('M27 12Q44 19 39 42',wood,5)+disk(20,19,1.7,ink)+stroke('M10 23 17 30M23 27 36 19',red,3)
const fort=shape('M9 50 12 23 8 20V9H16V15H23V9H32V15H39V9H48V20L44 23 47 50Z')+shape('M22 50V39Q29 27 36 39V50Z',ink)+stroke('M12 23H44M14 29H43M15 37H20M39 37H45','#806446',2)
const house=shape('M10 26H46V49H10Z',gold)+shape('M4 28 26 8 54 26 51 30 26 17 8 32Z',red)+shape('M20 49V35Q25 30 30 35V49ZM35 31H42V40H35Z',wood)
const wheel=(x:number,y:number)=>disk(x,y,8,wood)+disk(x,y,5,ink)+disk(x,y,2)
const cart=shape('M6 12 13 14 18 36 44 35 52 18H16L11 9Z',wood)+stroke('M17 23H47M19 29H45','#ffbd59',2)+wheel(21,41)+wheel(42,41)
const grain=stroke('M25 49 31 8M25 46 13 29M26 43 42 27','#92672b',3)+[0,9,18].map(d=>'<g transform="translate(0 '+d+')">'+shape('M29 19 Q16 18 18 8Q27 9 29 19ZM30 17Q32 7 41 6Q43 15 30 17Z',gold)+'</g>').join('')
const tree=shape('M25 30H34V50H25Z',wood)+shape('M29 4 44 23 37 21 50 34 38 31 46 42 27 38 10 43 18 32 9 33 21 20 14 23Z',leaf)+stroke('M28 13 22 21M26 26 18 32','#b9dd72',2)
const sail=shape('M6 32H52L42 46H17Z',wood)+shape('M26 6 12 29H26ZM30 6V29H49Z')+stroke('M11 50Q16 46 23 50T36 50T49 50','#6ad7e3',2.5)
const mine=(c:string)=>shape('M5 41 12 28 26 23 37 40 28 49H11ZM29 43 36 28 50 30 54 43 46 48H33Z',c)+stroke('M10 38 25 35 26 25M41 29 43 41 51 42','#fff4c2',2)+shape('M13 34 38 8 43 12 18 37Z',wood)+shape('M20 8Q45 4 49 28L38 18Z')
const flame=shape('M25 4Q52 26 40 40Q26 55 13 37Q6 27 21 16L20 28Q32 19 25 4Z',red)+shape('M31 19Q29 26 22 32Q17 40 27 44Q40 40 31 19Z',gold)
const bomb=disk(25,34,17,'#405368')+stroke('M12 31Q13 23 22 22','#a7c0d2',3)+shape('M25 16 30 9 39 14 34 21Z',wood)+stroke('M35 12Q40 4 47 13','#ffc650',3)+shape('M45 6 48 13 56 14 50 18 51 24 45 19 39 20 42 14Z',gold)
const targets=disk(29,28,21)+disk(29,28,16,red)+disk(29,28,10)+disk(29,28,5,red)+shape('M28 29 44 9 51 7 49 14Z')
const scroll=shape('M13 16Q8 9 17 7H46L41 39Q47 50 36 50H10L15 43Z',gold)+stroke('M15 17H40M20 23H36M20 29H34M17 36H36M14 44H40',wood,2)+disk(36,37,6,red)
const art:Record<string,string>={
 hall:fort+shape('M14 28 16 13 23 20 29 9 36 20 44 13 43 28Z',gold),
 loom:shape('M11 10H47V49H11Z',wood)+shape('M16 13H42V45H16Z',red)+stroke('M19 13V44M25 13V44M31 13V44M37 13V44M16 22H41M16 29H41M16 36H41','#ffde93',2)+shape('M5 36 46 16 53 17 11 40Z'),
 haul:cart,sight:shape('M3 29 Q28 0 55 29 Q30 56 3 29Z')+disk(29,29,12,blue)+disk(29,29,6,ink)+disk(24,25,3,'white'),
 field:grain,house,mill:house+wheel(18,40),crop:grain+shape('M7 50Q8 26 24 49Q41 25 47 42L26 53Z',leaf),
 lumber:tree,logging:axe,quarry:mine('#9cadb9'),gold:mine(gold),stone:mine(steel),
 market:disk(22,22,15)+disk(36,35,16)+shape('M35 24 43 34 35 44 28 34Z',wood),
 masonry:shape('M7 20H28V32H7ZM29 20H51V32H29ZM15 7H40V19H15ZM13 33H40V46H13Z')+stroke('M8 20H48M13 33H42','#fff4cb',2),
 works:shape('M22 22H28V52H22Z',wood)+shape('M10 9H35L48 21H10Z')+stroke('M31 10 46 25','#ffe1a3',2),
 tower:fort,wall:fort+shape('M6 33H24V45H6ZM25 33H51V45H25Z'),palisade:[9,23,37].map(x=>shape('M'+x+' 48v-29l6 -11 6 11v29Z',wood)).join('')+stroke('M7 29H51M7 40H51','#f4bd6e',3),
 gate:fort+stroke('M25 39V50M30 36V50M34 38V50M22 43H36','#d0924a',2),
 watch:fort+shape('M21 41V21H39V41L30 48Z',red),aim:targets,siege:bomb,
 fish:shape('M6 30Q22 6 41 25L53 15V42L41 32Q20 51 6 30Z')+disk(17,26,2,ink)+stroke('M10 46Q16 42 22 46T36 46T50 46','#6ed5ed',3),
 fleet:sail,flame:flame+shape('M6 38H49L40 50H15Z',wood),blast:bomb+shape('M5 40H50L42 51H15Z',wood),
 ordnance:shape('M8 27 44 7 51 20 13 41Z')+wheel(23,42)+stroke('M39 11 45 22','#ffc256',4),
 hull:sail+stroke('M13 36H45M17 41H42','#d6edfa',3),shipwright:sail+'<g transform="translate(24 14) scale(.7)">'+axe+'</g>',
 monument:scroll,monastery:scroll
}
const cache=new Map<string,string>()
export function emblem(code:string,level=1){
 const key=code+level
 if(cache.has(key))return cache.get(key)!
 const family=code.startsWith('horse')?horse:code.startsWith('ranged')?arrows:helmet
 const crest=code.endsWith('Armor')?shield:sword
 const image=art[code]||'<g transform="translate(-2 -1) scale(.68)">'+family+'</g><g transform="translate(14 9) scale(.83)">'+crest+'</g>'
 const bg=code.endsWith('Armor')?'#21647f':/^(foot|horse|ranged|siege|aim|works)/.test(code)?'#983c2c':/^(fleet|flame|blast|ordnance|hull|fish|shipwright)/.test(code)?'#22698a':/^(field|crop|mill|lumber|logging|gold|stone|quarry)/.test(code)?'#35725a':'#79502c'
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 60 60"><defs>'+
   '<linearGradient id="s" x2=".7" y2="1"><stop stop-color="#fcfcf0"/><stop offset=".54" stop-color="#b1c8d4"/><stop offset="1" stop-color="#587188"/></linearGradient>'+
   '<linearGradient id="g" x2=".7" y2="1"><stop stop-color="#fff2ad"/><stop offset=".53" stop-color="#edad41"/><stop offset="1" stop-color="#965626"/></linearGradient>'+
   '<radialGradient id="b" cy=".32" r=".75"><stop stop-color="'+bg+'"/><stop offset="1" stop-color="#121b22"/></radialGradient></defs>'+
   '<rect width="58" height="58" x="1" y="1" rx="5" fill="url(#b)" stroke="url(#g)" stroke-width="2"/>'+
   '<g stroke="#251915" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">'+image+
   '<path d="M37 58V42L48 38 59 42V58Z" fill="#28232a" stroke="#ddac5b"/>'+[0,1,2,3].slice(0,level).map((_,i)=>stroke('M'+(48+4*i-2*(level-1))+' 44v10','#ffe1a1',2.6)).join('')+'</g></svg>'
 const url='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
 cache.set(key,url);return url
}
export function badge(code:string,level:number){
 return '<img class="techIcon" alt="" src="'+emblem(code,level)+'">'
}
