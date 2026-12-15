import {View,el} from './view';

const storageKey='river-crown.camera.1';
export function cameraOptions(){
 let saved:{classic?:boolean;speed?:number;silhouettes?:boolean}={};
 try{saved=JSON.parse(localStorage.getItem(storageKey)||'{}')||{}}catch{}
 const speed=saved.speed;
 return {classic:saved.classic!==false,silhouettes:saved.silhouettes!==false,
   speed:typeof speed==='number'&&speed>=.4&&speed<=2?speed:1}
}

export function navigation(v:View,options:ReturnType<typeof cameraOptions>){
 const speed=el<HTMLInputElement>('panSpeed');
 const silhouettes=el<HTMLInputElement>('silhouettes');
 const modes=document.querySelectorAll<HTMLButtonElement>('[data-camera]');
 const update=()=>{
   v.scrollSpeed=options.speed;
   v.silhouettes=silhouettes.checked=options.silhouettes;
   speed.value=String(Math.round(options.speed*100));
   el('panValue').textContent=speed.value+'%';
   for(const b of modes){
     const on=(b.dataset.camera==='classic')===v.classic;
     b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))
   }
 };
 function store(){
   update();
   try{localStorage.setItem(storageKey,JSON.stringify(options))}catch{}
 }
 for(const b of modes)b.onclick=()=>{
   const classic=b.dataset.camera==='classic';
   if(classic===v.classic)return;
   v.tracking=-1;v.classic=options.classic=classic;
   v.center(v.target.x,v.target.z);
   v.angle=.72;v.yaw=.344;v.zoom=classic?v.townScale:40;
   store()
 };
 silhouettes.onchange=()=>{options.silhouettes=silhouettes.checked;store()};
 speed.oninput=()=>{options.speed=Number(speed.value)/100;store()};
 update();
 const clear=()=>v.keys.clear();
 window.addEventListener('blur',clear);
 window.addEventListener('resize',clear);
 document.addEventListener('visibilitychange',clear);
}
