(()=>{
"use strict";
window.mountPerplexCrafting=function(root,{request,loadItems,onCraft=()=>{}}){
 let items=[],grid=Array(9).fill(null),reward=null,busy=false;
 let previewTimer, previewVersion=0, lastPreviewAt=0, previewPausedUntil=0;
 let previewPending=false;
 let cachedPreview;
 const previewDelay=450;
 const previewSpacing=2000;
 const previewCacheTime=20000;

 function pausePreviews(error){
   if(error.status!==429)return;
   const seconds=Number(error.retryAfter);
   previewPausedUntil=Date.now()+(seconds>0 ? seconds*1000 : 60000);
 }
 root.innerHTML='<style>.mc-panel{background:#c6c6c6;color:#373737;border:3px solid #555;box-shadow:inset 3px 3px #fff,inset -3px -3px #888;padding:14px;font-family:monospace}.mc-layout{display:flex;align-items:center;justify-content:center;gap:clamp(8px,4vw,24px)}.mc-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));width:min(52%,180px);gap:2px}.mc-slot{aspect-ratio:1;min-width:0;background:#8b8b8b!important;color:white!important;border:0!important;border-radius:0!important;box-shadow:inset 3px 3px #373737,inset -3px -3px white;margin:0!important;padding:5px!important;display:flex;align-items:center;justify-content:center;overflow:hidden;font-size:10px}.mc-slot img{width:100%;height:100%;object-fit:contain;image-rendering:pixelated}.mc-output{width:min(20%,65px);position:relative}.mc-output span{position:absolute;bottom:4px;right:5px;color:white;text-shadow:1px 1px black}.mc-picker{margin-top:12px;display:flex;flex-wrap:wrap;gap:5px}.mc-picker button{display:flex;align-items:center;gap:6px}.mc-picker img{width:30px;height:30px;object-fit:contain}.mc-picker[hidden]{display:none}</style><div class="mc-panel"><strong>Crafting</strong><div class="mc-layout"><div class="mc-grid"></div><svg width="40" viewBox="0 0 40 30" aria-hidden="true"><path fill="#777" d="M0 10H23V0L40 15 23 30V20H0Z"/></svg><div class="mc-slot mc-output" aria-label="Crafting result"></div></div><div class="mc-picker" hidden></div><p class="mc-status" role="status"></p><button type="button" class="mc-clear">Clear grid</button><button type="button" class="mc-craft">Craft</button></div>';
 const q=s=>root.querySelector(s),status=q(".mc-status"),picker=q(".mc-picker"),craftButton=q(".mc-craft");

 function updateCraftButton(){
   craftButton.disabled=busy||previewPending||!grid.some(Boolean);
 }
 function graphic(el,item){if(item?.image_url&&/^https:\/\//i.test(item.image_url)){const img=document.createElement("img");img.src=item.image_url;img.alt=item.name||item.item_id;el.append(img)}else if(item)el.append(document.createTextNode(item.name||item.item_id))}
 function drawResult(){
   const out=q(".mc-output");
   out.replaceChildren();
   graphic(out,reward);
   out.setAttribute("aria-label",reward ? "Crafting result: "+(reward.name||reward.item_id)+" ×"+reward.quantity : "Crafting result");
   if(reward){
     const quantity=document.createElement("span");
     quantity.textContent="×"+reward.quantity;
     out.append(quantity);
   }
 }

 function draw(){q(".mc-grid").replaceChildren();grid.forEach((id,i)=>{const b=document.createElement("button");b.type="button";b.className="mc-slot";const item=items.find(x=>x.item_id===id);b.setAttribute("aria-label","Slot "+(i+1)+": "+(item?.name||id||"empty"));graphic(b,item);b.disabled=busy;b.onclick=()=>choose(i);q(".mc-grid").append(b)});drawResult();updateCraftButton()}

 function clearResult(){
   clearTimeout(previewTimer);
   previewVersion++;
   previewPending=false;
   reward=null;
 }

 function showPreview(result){
   if(!result.success)return;
   reward={
     ...items.find(item=>item.item_id===result.item_id),
     ...result.item,
     item_id:result.item_id,
     quantity:result.quantity
   };
   drawResult();
 }

 function previewRecipe(){
   if(!grid.some(Boolean))return;
   const version=previewVersion;
   const pattern=grid.slice();
   const key=JSON.stringify(pattern);
   const now=Date.now();
   if(cachedPreview?.key===key && now-cachedPreview.at<previewCacheTime){
     showPreview(cachedPreview.result);
     return;
   }
   if(now<previewPausedUntil){
     status.textContent="Recipe preview is temporarily unavailable. You can still try to craft.";
     return;
   }
   previewPending=true;
   updateCraftButton();
   status.textContent="Checking recipe…";
   const delay=Math.max(previewDelay,lastPreviewAt+previewSpacing-now);
   previewTimer=setTimeout(async()=>{
     if(version!==previewVersion)return;
     try{
       if(Date.now()<previewPausedUntil)throw new Error("Preview paused");
       lastPreviewAt=Date.now();
       const result=await request("/craft-preview","POST",{pattern});
       if(version!==previewVersion)return;
       cachedPreview={key,result,at:Date.now()};
       status.textContent="";
       showPreview(result);
     }catch(error){
       pausePreviews(error);
       if(version===previewVersion){
         status.textContent="Recipe preview is temporarily unavailable. You can still try to craft.";
       }
     }finally{
       if(version===previewVersion){
         previewPending=false;
         updateCraftButton();
       }
     }
   },delay);
 }

 function changeGrid(){
   clearResult();
   status.textContent="";
   draw();
   previewRecipe();
 }
 function choose(i){picker.replaceChildren();picker.hidden=false;const add=(label,fn,item)=>{const b=document.createElement("button");b.type="button";if(item?.image_url&&/^https:\/\//i.test(item.image_url)){const img=document.createElement("img");img.src=item.image_url;img.alt="";b.append(img)}b.append(document.createTextNode(label));b.onclick=()=>{fn();picker.hidden=true;changeGrid()};picker.append(b)};add("Remove",()=>grid[i]=null);for(const item of items){const available=Number(item.quantity)-grid.filter((id,j)=>j!==i&&id===item.item_id).length;if(Number(item.craftable)===1&&available>0)add(item.name+" ×"+available,()=>grid[i]=item.item_id,item)}}
 async function refresh(){
   if(loadItems){
     items=await loadItems();
   }else{
     const [catalog,inventory]=await Promise.all([request("/admin/items"),request("/admin/inventory")]);
     const quantities=new Map((inventory.items||[]).map(x=>[x.item_id,Number(x.quantity)]));
     items=(catalog.items||[]).map(x=>({...x,quantity:quantities.get(x.item_id)||0}));
   }
   draw();
 }
 q(".mc-clear").onclick=()=>{if(busy)return;grid=Array(9).fill(null);picker.hidden=true;changeGrid()};
 craftButton.onclick=async()=>{if(craftButton.disabled)return;const lastResult=reward;busy=true;picker.hidden=true;clearResult();cachedPreview=undefined;draw();try{const result=await request("/craft","POST",{pattern:grid});if(result.success){reward={...items.find(x=>x.item_id===result.item_id),item_id:result.item_id,quantity:result.quantity};grid=Array(9).fill(null);
     try{
       await refresh();
       reward={...reward,...items.find(x=>x.item_id===result.item_id),quantity:result.quantity};
       status.textContent="Crafted "+(reward.name||reward.item_id)+"!";
     }catch{
       status.textContent="Crafted "+(reward.name||reward.item_id)+"! Could not refresh inventory.";
     }
     onCraft()}else status.textContent=result.message||"Nothing happened."}catch(e){pausePreviews(e);if(e.status===429){reward=lastResult;status.textContent="Too many attempts. Wait a moment, then press Craft again."}else status.textContent=e.message}finally{busy=false;draw()}};
 draw();refresh().catch(e=>status.textContent=e.message);
};
})();