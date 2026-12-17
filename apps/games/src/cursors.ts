// Self-contained SVG keeps the native OS pointer in sync even between game frames.
// Hotspots are in CSS pixels, at the tool tip, fingertip or center of the target.
const ink='#231b19',gold='#edac44',light='#fff4c7',steel='#d9eafa',shade='#7391a6',wood='#ac6033',green='#88ed99';
const path=(fill:string,d:string)=>`<path fill="${fill}" d="${d}"/>`;
const accent=(fill:string,d:string)=>`<path stroke="none" fill="${fill}" d="${d}"/>`;
const line=(color:string,d:string,width=1.4)=>`<path fill="none" stroke="${color}" stroke-width="${width}" d="${d}"/>`;
const dot=(x:number,y:number,r:number,color:string)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
function icon(body:string,x=16,y=16,fallback='pointer'){
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><g stroke="${ink}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
 return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${x} ${y}, ${fallback}`
}
const handle=path(wood,'M3 26 23 5 27 9 7 30Q3 30 3 26Z')+line('#ffc070','M5 26 23 8');
const hammer=handle+path(shade,'M4 9 11 2 15 6 16 5 23 12Q29 15 29 23L23 18 20 19 11 11 9 13Z')+
 accent(steel,'M5 9 11 3 15 7 16 6 23 13 26 17 20 14 18 16 11 9 9 12Z')+line('#fff','M7 8 11 4')+path(gold,'M12 12 17 7 20 10 15 15Z');
const pointer=path(light,'M2 2 20 13 12 15 8 23Z')+accent(gold,'M4 6 12 14 8 20Z');
const enterArrow=path(green,'M2 17H11V12L21 20 11 28V23H2Z')+line('#f8ffe0','M4 19H13V17');
const coin=(x:number,y:number)=>dot(x,y,6.2,gold)+line(light,`M${x-4} ${y}q.5 -4 5 -4`,1.9)+accent('#8e501c',`M${x} ${y-2}l2 2 -2 2 -2 -2Z`);
const turn=path(green,'M3 15C3 5 14 0 23 6L27 2V13H16L19 9Q11 6 7 15Z');
const blades=path('#ff7359','M3 3 9 5 25 21 21 25 5 9Z')+path(light,'M29 3 27 9 11 25 7 21 23 5Z')+
 path(gold,'M3 19 5 17 15 27 13 29 9 26 5 30 2 27 6 23ZM29 19 27 17 17 27 19 29 23 26 27 30 30 27 26 23Z');
export const cursors={
 default:'',box:'crosshair',pan:'grabbing',
 select:icon(path(light,'M11 17V5Q11 1 15 2L16 4V11Q20 9 21 13Q24 11 25 15Q29 14 28 19L25 26H12L4 17Q3 13 7 14Z')+
   accent('#cb9152','M10 19 15 22 24 18 27 16 27 19 24 25H13Z')+line(ink,'M16 11V16M21 13V17M25 15V18M11 10H16')+
   path(gold,'M11 24 26 23 25 29 12 30Z')+line(light,'M13 26 23 25')+dot(21,27,1.4,'#4da5c7'),13,2),
 inspect:icon(path(wood,'M17 21 21 17 30 26 26 30Z')+dot(12.5,12.5,10.5,gold)+dot(12.5,12.5,7.5,'#7bc8de')+
   line('#fff','M8 12Q8 8 13 8',2)+line(light,'M22 20 28 26'),12,12,'help'),
 move:icon(pointer+path(green,'M13 23 21 16 30 23 26 24 21 21 16 25ZM13 29 21 23 30 29 26 30 21 27 16 31Z'),2,2,'default'),
 mine:icon(handle+path(shade,'M2 3Q13 1 23 10Q31 18 30 29Q25 20 17 15Q12 8 2 3Z')+
   accent(steel,'M5 4Q17 2 25 15L19 12Z')+line('#fff','M7 4Q15 4 22 11')+
   path(gold,'M14 12 21 5 26 10 19 17Z')+line(light,'M16 12 21 7'),2,3),
 wood:icon(path(wood,'M6 8 10 4 30 26Q30 30 26 30Z')+line('#ffc070','M12 8 28 26')+
   path(shade,'M2 12Q10 12 16 3L23 10Q15 15 15 24Q6 21 2 12Z')+
   accent(steel,'M3 13Q9 15 15 19L14 23Q6 20 3 13Z')+line('#fff','M4 14Q7 19 14 22')+
   path(gold,'M11 7 16 2 22 8 17 13Z')+line(light,'M13 7 16 4'),3,13),
 berries:icon(line(ink,'M6 18Q8 -9 26 18',5)+line(gold,'M6 18Q8 -9 26 18',2)+
   path('#7dbd56','M13 15Q4 16 2 7Q13 7 13 15M18 13Q19 6 29 5Q27 15 18 13Z')+
   dot(10,15,4.5,'#d44433')+dot(16,11,4.5,'#ff6d4f')+dot(23,15,4.5,'#dc4933')+dot(16,17,4.5,'#ab2826')+
   line('#ffdac2','M8 14 9 13M15 10 16 9M21 14 22 13')+
   path(wood,'M4 19H28L24 29H8Z')+line(gold,'M10 20 12 28M16 20V28M22 20 20 28M7 24H25')+path('#ffd275','M3 17H29V21H3Z')),
 hunt:icon(path(light,'M17 20 22 15 27 21Q32 21 30 25L28 27Q28 32 23 30L21 26Z')+
   path('#ac3f29','M7 5Q16 -2 24 10Q28 16 21 22Q16 27 10 24Q-3 19 7 5Z')+
   path('#fa7859','M6 6Q13 -1 19 6Q24 12 16 17Q9 22 4 16Q1 12 6 6Z')+
   line(light,'M5 13Q5 7 11 5M13 18Q18 17 20 12',2)+dot(12,11,2.6,light),12,11),
 farm:icon(path(wood,'M3 26 11 17 15 21 7 30Q3 30 3 26Z')+line(gold,'M5 27 12 20')+
   path(steel,'M10 19Q26 22 26 10L22 2Q35 10 27 21Q20 29 10 23Z')+accent(shade,'M13 22Q27 23 29 13Q27 26 13 24Z')+
   path(gold,'M11 18Q3 18 2 11Q8 10 11 18M11 15Q11 7 19 7Q19 13 11 15M10 11Q4 8 8 2Q14 4 10 11Z'),22,2),
 fish:icon(path('#4daec0','M2 16Q10 4 15 8L11 3 20 6 21 12 29 7 27 16 29 24 21 20Q9 28 2 16Z')+
   accent('#c6f5ea','M4 17Q15 19 23 16Q12 27 4 17Z')+line(light,'M6 14Q12 7 18 12')+
   dot(9,15,1.4,ink)+line(ink,'M13 13Q16 16 13 19')+path(gold,'M17 16 22 16 18 20Z'),3,16),
 build:icon(hammer,5,8),
 repair:icon(hammer+path(green,'M20 17H25V21H30V26H25V31H20V26H15V21H20Z'),5,8),
 store:icon(path(wood,'M4 12H28V29H4Z')+line(gold,'M6 14 26 27M6 27 26 14M5 14H27M5 27H27',2.5)+
   path(green,'M13 2H19V10H25L16 20 7 10H13Z')+line(light,'M15 4V12H12'),16,19),
 trade:icon(coin(11,12)+coin(19,19)+line(light,'M3 22Q5 29 15 29M29 10Q26 3 17 3',2.5)+
   path(green,'M2 28V19L10 23ZM30 4V13L22 9Z')),
 follow:icon(dot(21,8,5,light)+path('#67adcf','M13 25V20Q14 14 21 14Q28 14 29 21V25Z')+enterArrow,20,20),
 board:icon(path(light,'M17 3 28 14H17ZM14 6 7 14H14Z')+path(wood,'M6 17H30L25 25H11Z')+
   line('#9de2ff','M5 28Q10 25 14 28T23 28L28 27',2.4)+enterArrow,20,20),
 enter:icon(path(shade,'M10 4H15V9H19V4H23V9H27V4H30V13L27 15V28H11V15L10 13Z')+
   line(steel,'M13 12H28M25 17V26',2)+path(ink,'M16 28V20Q20 13 23 20V28Z')+enterArrow,20,20),
 rally:icon(path('#438cef','M8 5Q14 2 20 5L29 7 23 11 29 17Q21 19 16 15L8 16Z')+
   line('#a2e2ff','M10 6Q16 4 22 7')+path(gold,'M13 10 16 7 19 10 16 13Z')+
   path(gold,'M5 3H9V27L7 30 5 27Z')+dot(7,4,2.5,light),7,29,'crosshair'),
 patrol:icon(turn+'<g transform="rotate(180 16 16)">'+turn+'</g>'+dot(16,16,2.5,light),16,16,'crosshair'),
 advance:icon(path('#ff7954','M3 3 27 7 19 12 30 23 23 30 12 19 7 27Z')+
   line(light,'M5 5 22 8M5 5 24 24',2),3,3,'crosshair'),
 attack:icon(blades,16,16,'crosshair'),
 blocked:icon(dot(16,16,13,'#e25b43')+dot(16,16,8,'#301b19')+line(ink,'M8 8 24 24',7)+line('#ff785b','M8 8 24 24',4)+
   line('#ffcf99','M6 13Q8 6 15 5'),16,16,'not-allowed')
};
export type Cursor=keyof typeof cursors;
