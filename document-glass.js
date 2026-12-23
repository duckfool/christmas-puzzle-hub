(() => {
'use strict';
const available=items=>items.some(item=>Number(item.quantity)>0 &&
 [item.item_id,item.name].some(value=>['magnifyingglass','magnifier'].includes(String(value).toLowerCase().replace(/[^a-z]/g,''))));
const settings='YPVOKSOMIIKIOMVKQOEM';
function markAt(x,y,last){
 if(last&&Math.abs(x-last.cx)<65&&Math.abs(y-last.cy+12)<103)return last;
 const col=Math.round((x-132)/104),row=Math.round((y-258)/180);
 if(col<0||col>9||row<0||row>1)return null;
 const cx=132+104*col,cy=270+180*row;
 if(Math.abs(y-cy+12)>90||Math.abs(x-cx)>52)return null;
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
 let source,copy,drag=null,selected=null,side=0,frame=0,point=null,goal=null;
 function glide(){
  frame=0;
  if(!goal)return;
  const dx=goal.x-point.x,dy=goal.y-point.y;
  if(Math.abs(dx)+Math.abs(dy)<0.45)point={...goal};
  else{
   point.x+=dx*.46;point.y+=dy*.46;
   frame=requestAnimationFrame(glide);
  }
  lens.style.left=point.x+'px';lens.style.top=point.y+'px';
 }
 function hide(){
  if(frame)cancelAnimationFrame(frame);
  frame=side=0;selected=point=goal=null;
  lens.remove();aim.remove();source=copy=null;
 }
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
  if(touch&&!side)side=rect.top+rect.height/2>=innerHeight/2?-1:1;
  const centerY=touch?e.clientY+side*(edge+34):e.clientY;
  goal={x:centerX,y:Math.min(innerHeight-edge,Math.max(edge,centerY))};
  if(!point)point={...goal};
  if(!frame)glide();
  aim.style.left=e.clientX+'px';aim.style.top=e.clientY+'px';
  aim.hidden=!touch;
  const clue=cipher&&img?markAt(x*1200/w,y*720/h,selected):null;
  selected=clue;
  const z=cipher&&img?r/106*1200/w:img?2.6:2;
  // Ease toward each letter's center while retaining continuous finger tracking.
  const blend=(offset,span)=>offset*Math.min(1,Math.abs(offset)/span)*.28;
  const sampleX=clue?(clue.cx+blend(x*1200/w-clue.cx,65))*w/1200:x;
  const sampleY=clue?(clue.cy-20+blend(y*720/h-clue.cy+12,103)*.45)*h/720:y;
  const dx=r-z*sampleX,dy=r-z*sampleY;
  copy.style.transition=cipher?'transform 85ms ease-out':'none';
  copy.style.transform='translate('+dx+'px,'+dy+'px) scale('+z+')';
  if(clue){
   mark.style.left=(dx+clue.cx*w/1200*z)+'px';
   mark.style.top=(dy+(clue.cy-76)*h/720*z)+'px';
  }
  mark.hidden=!clue;
  mark.textContent=clue?clue.mark:'';
 }
 surface.addEventListener('pointerdown',e=>{
  if(active!==stop||!e.isPrimary||e.target.closest('.glass-toggle,summary'))return;
  e.preventDefault();selected=null;side=0;drag=e.pointerId;
  e.target.setPointerCapture?.(drag);paint(e);
 });
 surface.addEventListener('pointermove',e=>{
  if(e.pointerType==='mouse'||e.pointerId===drag)paint(e);
 });
 surface.addEventListener('pointerleave',hide);
 
 surface.addEventListener('pointercancel',()=>{drag=null;hide()});
 surface.addEventListener('pointerup',e=>{drag=null;if(e.pointerType!=='mouse')hide()});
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