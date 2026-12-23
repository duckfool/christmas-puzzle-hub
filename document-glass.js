(() => {
'use strict';
const available=items=>items.some(item=>Number(item.quantity)>0 &&
 [item.item_id,item.name].some(value=>['magnifyingglass','magnifier'].includes(String(value).toLowerCase().replace(/[^a-z]/g,''))));
const settings='YPVOKSOMIIKIOMVKQOEM';
function markAt(x,y){
 const col=Math.round((x-132)/104),row=Math.round((y-270)/180);
 if(col<0||col>9||row<0||row>1)return null;
 const cx=132+104*col,cy=270+180*row;
 if(Math.abs(y-cy)>89||Math.abs(x-cx)>52)return null;
 return {cx,cy,mark:'A–'+settings[row*10+col]};
}
const create=(tag,cls)=>Object.assign(document.createElement(tag),{className:cls});
const instances=new WeakMap();
let active;
function attach(surface,toolbar,enabled,cipher=false){
 const old=instances.get(surface);
 if(old){old.toggle.hidden=!enabled;if(!enabled)old.stop();return}
 if(!enabled)return;
 const toggle=create('button','glass-toggle');
 toggle.type='button';
 toggle.title='Magnifying Glass';
 toggle.setAttribute('aria-label','Magnifying Glass');
 toggle.setAttribute('aria-pressed','false');
 toggle.innerHTML='<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><circle cx="13" cy="13" r="10" fill="#f9edc7" stroke="currentColor" stroke-width="2.6"/><path d="M21 21L29 29" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M7 13Q7 8 13 7" fill="none" stroke="#ae863e" stroke-width="2"/></svg>';
 toolbar.prepend(toggle);
 const lens=create('div','glass-lens'),aim=create('div','glass-aim'),mark=create('span','glass-mark');
 lens.setAttribute('aria-hidden','true');
 let source,copy,drag=null;
 function hide(){lens.remove();aim.remove();source=copy=null;drag=null}
 function stop(){
  hide();surface.classList.remove('inspecting');
  toggle.setAttribute('aria-pressed','false');
  if(active===stop)active=null;
 }
 instances.set(surface,{stop,toggle});
 toggle.onclick=()=>{
  if(active===stop){stop();return}
  active?.();active=stop;
  toggle.setAttribute('aria-pressed','true');
  surface.classList.add('inspecting');
  if(surface.tagName==='IMG')surface.draggable=false;
 };
 function paint(e){
  if(active!==stop)return;
  if(e.target.closest?.('.glass-toggle,summary')){hide();return}
  const img=e.target.closest?.('img')|| (surface.tagName==='IMG'?surface:null);
  const target=img||surface;
  const rect=target.getBoundingClientRect();
  let w=rect.width,h=rect.height,x=e.clientX-rect.left,y=e.clientY-rect.top;
  if(img){
   if(!img.naturalWidth)return;
   const ratio=Math.min(w/img.naturalWidth,h/img.naturalHeight);
   x-=(w-img.naturalWidth*ratio)/2;y-=(h-img.naturalHeight*ratio)/2;
   w=img.naturalWidth*ratio;h=img.naturalHeight*ratio;
  }
  if(x<0||x>w||y<0||y>h){hide();return}
  const host=surface.closest('dialog')||document.body;
  if(source!==target||copy?.dataset.glassSrc!==(img?.src||'')){

   source=target;
   copy=target.cloneNode(true);
   copy.dataset.glassSrc=img?.src||'';
   copy.removeAttribute('id');
   copy.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'));
   copy.classList.remove('inspecting');
   copy.setAttribute('inert','');
   copy.style.cssText+=';position:absolute!important;left:0;top:0;margin:0!important;transform-origin:0 0;max-height:none!important;max-width:none!important;pointer-events:none';
   copy.style.width=w+'px';copy.style.height=h+'px';
   lens.replaceChildren(copy,mark);
   host.append(lens,aim);
  }
  const r=lens.clientWidth/2,edge=r+10;
  const touch=e.pointerType!=='mouse';
  const centerX=Math.min(innerWidth-edge,Math.max(edge,e.clientX));
  const centerY=touch?(e.clientY>2*edge+32?e.clientY-edge-32:e.clientY+edge+32):e.clientY;
  lens.style.left=centerX+'px';
  lens.style.top=Math.min(innerHeight-edge,Math.max(edge,centerY))+'px';
  aim.style.left=e.clientX+'px';aim.style.top=e.clientY+'px';
  aim.hidden=!touch;
  const clue=cipher&&img?markAt(x*1200/w,y*720/h):null;
  const z=clue?Math.min(4,r/103*1200/w):img?2.6:2;
  const dx=r-z*(clue?clue.cx*w/1200:x),dy=r-z*(clue?(clue.cy-26)*h/720:y);
  copy.style.transform='translate('+dx+'px,'+dy+'px) scale('+z+')';
  mark.hidden=!clue;
  mark.textContent=clue?clue.mark:'';
 }
 surface.addEventListener('pointerdown',e=>{
  if(active!==stop||!e.isPrimary||e.target.closest('.glass-toggle,summary'))return;
  e.preventDefault();drag=e.pointerId;
  e.target.setPointerCapture?.(drag);paint(e);
 });
 surface.addEventListener('pointermove',e=>{
  if(e.pointerType==='mouse'||e.pointerId===drag)paint(e);
 });
 surface.addEventListener('pointerleave',hide);
 
 surface.addEventListener('pointercancel',hide);
 surface.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')hide()});
 surface.addEventListener('click',e=>{
  if(active===stop&&e.target.closest('a')&&e.target.closest('a').querySelector('img'))e.preventDefault();
 },true);
 surface.closest('dialog')?.addEventListener('close',stop,{once:surface.tagName==='IMG'});
}
window.addEventListener('resize',()=>active?.());
document.addEventListener('keydown',e=>{if(e.key==='Escape')active?.()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)active?.()});
window.DocumentGlass={available,attach,stop:()=>active?.()};
if(document.body.hasAttribute('data-manual-glass')){
 const main=document.querySelector('main');
 const bar=create('div','manual-glass');
 document.body.append(bar);
 async function sync(){
  let unlocked=false;
  try{
   const response=await fetch('https://perplex-mas-inventory-api.duckfoolomw.workers.dev/player-inventory',{cache:'no-store'});
   unlocked=response.ok&&available((await response.json()).items);
  }catch{}
  attach(main,bar,unlocked);
 }
 window.addEventListener('pageshow',sync);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
}
})();