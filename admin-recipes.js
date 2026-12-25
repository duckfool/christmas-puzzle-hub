(()=>{"use strict";
const root=document.getElementById("recipeManager"), base="https://perplex-mas-inventory-api.duckfoolomw.workers.dev";
const $=id=>document.getElementById(id);
let items=[], pattern=Array(9).fill(null), editing=null, busy=false;
async function api(path,method="GET",body){
 const token=sessionStorage.getItem("perplex-mas-admin-token");
 if(!token)throw Error("Administrator verification required");
 const url=new URL(base+path);if(sessionStorage.getItem("perplex-testing")==="1")url.searchParams.set("testing","1");
 const r=await fetch(url,{method,cache:"no-store",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
 const d=await r.json();
 if(!r.ok)throw Object.assign(new Error(d.error||"Request failed"),{status:r.status});
 return d;
}
function option(select,value,label){const o=document.createElement("option");o.value=value;o.textContent=label;select.append(o)}
function draw(){
 $("recipeGrid").replaceChildren();
 pattern.forEach((id,i)=>{
 const b=document.createElement("button");b.type="button";b.style.cssText="margin:0;min-width:0;aspect-ratio:1;background:#263b32;color:#fff;border:1px solid #91a597;overflow-wrap:anywhere;font-size:12px;padding:4px";
 const item=items.find(x=>x.item_id===id);
 if(item?.image_url){const img=document.createElement("img");img.src=item.image_url;img.alt="";img.style.cssText="display:block;width:100%;height:42px;object-fit:contain";b.append(img)}
 b.append(document.createTextNode(item?.name||id||"+"));b.setAttribute("aria-label","Slot "+(i+1)+": "+(item?.name||id||"empty"));
 b.onclick=()=>{pattern[i]=$("recipeIngredient").value||null;draw()};$("recipeGrid").append(b);
 });
}
function reset(){editing=null;pattern=Array(9).fill(null);$("recipeForm").reset();$("recipeSave").textContent="Save recipe";draw()}
function edit(r){editing=r.id;pattern=r.pattern.slice();$("recipeName").value=r.name;$("recipeOutput").value=r.result_item_id;$("recipeQty").value=r.result_quantity;$("recipeEnabled").checked=!!r.enabled;$("recipeSave").textContent="Save changes";draw();$("recipeForm").scrollIntoView({block:"start"})}
function button(label,fn){const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=()=>run(fn);return b}
async function refresh(forceCatalog=false){
 items=await window.loadPerplexAdminCatalog(forceCatalog);
 const recipes=await api("/admin/recipes");
 for(const [id,filter] of [["recipeIngredient",x=>Number(x.craftable)===1],["recipeOutput",()=>true]]){
 const s=$(id),old=s.value;s.replaceChildren();option(s,"",id==="recipeIngredient"?"Empty / erase":"Select result item");items.filter(filter).forEach(x=>option(s,x.item_id,x.name));s.value=old;if(s.selectedIndex<0)s.selectedIndex=0;
 }
 draw();$("recipeList").replaceChildren();
 for(const r of recipes.recipes||[]){if(kiln.owns(r))continue;const row=document.createElement("div");row.className="discovery-row";row.append(document.createTextNode(r.name+" — "+(r.enabled?"Enabled":"Disabled")+" · "+(items.find(x=>x.item_id===r.result_item_id)?.name||r.result_item_id)+" ×"+r.result_quantity),button("Edit",()=>edit(r)),button("Delete",async()=>{if(confirm("Delete "+r.name+"?")){await api("/admin/recipes?id="+r.id,"DELETE");await refresh()}}));$("recipeList").append(row)}
 let history;
 try{
  history=await api("/admin/crafting-history");
 }catch(error){
  const list=$("recipeHistory");
  list.replaceChildren(document.createTextNode(error.status===429
    ?"Crafting history is temporarily rate limited. Try Refresh recipes and items in a moment."
    :error.message));
  return;
 }
 $("recipeHistory").replaceChildren();
 const active=(history.history||[]).find(h=>!h.reversed_at);
 for(const h of history.history||[]){const row=document.createElement("div");row.className="discovery-row";row.append(document.createTextNode((h.result_name||h.result_item_id)+" ×"+h.result_quantity+" — "+(h.reversed_at?"Reversed":h.crafted_at)+" · "+Object.entries(h.ingredients).map(([id,n])=>(items.find(x=>x.item_id===id)?.name||id)+" ×"+n).join(", ")));if(active?.id===h.id)row.append(button("Reverse",async()=>{if(confirm("Reverse this craft?")){await api("/admin/crafting-history","POST",{id:h.id});await refresh();$("refreshItemsButton").click()}}));$("recipeHistory").append(row)}
}
async function run(fn){if(busy)return;busy=true;$("recipeStatus").textContent="Working…";try{await fn();$("recipeStatus").textContent="Ready"}catch(e){$("recipeStatus").textContent=e.message}finally{busy=false}}
$("recipeOpen").onclick=()=>{root.hidden=!root.hidden;if(!root.hidden)run(refresh)};
$("recipeRefresh").onclick=()=>run(()=>refresh(true));
$("recipeClear").onclick=()=>{pattern=Array(9).fill(null);draw()};
$("recipeNew").onclick=reset;
$("recipeForm").onsubmit=e=>{e.preventDefault();run(async()=>{await api("/admin/recipes",editing===null?"POST":"PUT",{id:editing,name:$("recipeName").value,pattern,result_item_id:$("recipeOutput").value,result_quantity:Number($("recipeQty").value),enabled:$("recipeEnabled").checked});reset();await refresh()})};
$("recipeTest").onclick=()=>run(async()=>{if(!confirm("Test this grid against saved recipes? Materials may be consumed."))return;const d=await api("/craft","POST",{pattern});await refresh();$("refreshItemsButton").click();alert(d.success?"Crafted "+d.item_id+" ×"+d.quantity:d.message||"Nothing happened.")});
document.addEventListener("perplex-admin-ready",()=>{reset();root.hidden=true});
$("adminSignOut").addEventListener("click",()=>{items=[];reset();root.hidden=true;$("recipeList").replaceChildren();$("recipeHistory").replaceChildren()});
const kiln=window.FurnaceRecipes;
const manager=$('kilnManager'),notice=$('kilnStatus');
let kilnBusy=false;
async function kilnRun(fn){
 if(kilnBusy)return;
 kilnBusy=true;notice.textContent='Loading…';
 $('kilnFields').disabled=true;
 try{notice.textContent=await fn()||''}catch(e){notice.textContent=e.message}
 finally{kilnBusy=false;$('kilnFields').disabled=false}
}
async function readKiln(){
 const [catalog,data]=await Promise.all([window.loadPerplexAdminCatalog(true),api('/admin/recipes')]);
 const available=catalog.filter(x=>window.PerplexDocuments.metadata(x).section!=='document');
 const coal=kiln.fuel(available);
 const all=data.recipes||[],saved=all.filter(kiln.owns).map(kiln.decode);
 const select=(id,title)=>{
   const el=$(id);el.replaceChildren();option(el,'',title);
   for(const item of available)if(item.item_id!==coal)option(el,item.item_id,item.name);
 };
 select('kilnInput','Choose material');select('kilnOutput','Choose result');
 $('kilnFuel').textContent=coal?'Coal × 1':'Coal missing from Items';
 const list=$('kilnList');list.replaceChildren();
 const find=id=>available.find(x=>x.item_id===id)||available.find(x=>x.name.toLowerCase().replace(/ /g,'_')===id);
 const label=id=>find(id)?.name||id;
 function fill(r){
   $('kilnInput').value=find(r.input)?.item_id||'';
   $('kilnOutput').value=find(r.output)?.item_id||'';
   $('kilnQty').value=r.qty;$('kilnOn').checked=r.on;
   $('kilnInput').disabled=r.id!=null;
   $('kilnSave').textContent=r.id!=null?'Save changes':'Save furnace recipe';
   $('kilnForm').dataset.edit=String(r.id??'');
   notice.textContent=(!find(r.input)||!find(r.output))&&r.input?'Select existing items, or create missing items in Item Manager and refresh.':'';
 }
 const blank=()=>fill({qty:1,on:true});
 $('kilnNew').onclick=blank;blank();
 const examples=[['iron_ore','iron_ingot'],['ancient_debris','netherite_scrap']];
 for(const [input,output] of examples){
   if(saved.some(x=>x.input===(find(input)?.item_id||input)))continue;
   const b=document.createElement('button');b.type='button';b.textContent='Set up '+input.replaceAll('_',' ')+' → '+output.replaceAll('_',' ');
   b.onclick=()=>fill({input,output,qty:1,on:true});list.append(b);
 }
 for(const r of saved){
   const row=document.createElement('div');row.className='discovery-row';
   const edit=document.createElement('button');edit.type='button';edit.textContent='Edit';edit.onclick=()=>fill(r);
   const del=document.createElement('button');del.type='button';del.textContent='Delete';
   del.onclick=()=>{if(confirm('Delete the furnace recipe for '+label(r.input)+'?'))kilnRun(async()=>{
     await api('/admin/recipes?id='+encodeURIComponent(r.id),'DELETE');await readKiln();return 'Recipe deleted.';
   })};
   row.append(document.createTextNode(label(r.input)+' + '+label(r.coal)+' → '+label(r.output)+' × '+r.qty+(r.on?' · Active':' · Off')),edit,del);list.append(row);
 }
 $('kilnForm').onsubmit=e=>{
   e.preventDefault();
   kilnRun(async()=>{
     if(!coal)throw Error('Add Coal to Items first.');
     const input=$('kilnInput').value,output=$('kilnOutput').value;
     const old=saved.find(x=>String(x.id)===$('kilnForm').dataset.edit);
     if(saved.some(x=>x.input===input&&x.id!==old?.id))throw Error('Edit the existing recipe for this material.');
     const payload=kiln.encode(old?.id??null,input,coal,output,Number($('kilnQty').value),$('kilnOn').checked);
     if(all.some(r=>r.id!==old?.id&&JSON.stringify(r.pattern)===JSON.stringify(payload.pattern)))throw Error('That ingredient pattern is already saved. No changes made.');
     const missing=[input,coal].filter(id=>!Number(find(id)?.craftable));
     if(missing.length)throw Error('Enable Crafting material in Item Manager for '+missing.map(label).join(', ')+', then refresh.');
     await api('/admin/recipes',old?'PUT':'POST',payload);
     await readKiln();return 'Recipe saved.';
   });
 };
 if(sessionStorage.getItem('perplex-testing')==='1')return 'Testing mode. Live recipes unchanged.';
 if(!coal)throw Error('Coal missing. Live recipes unchanged.');
 const recipes=saved.filter(r=>r.on&&r.coal===coal).map(({input,output,qty})=>({input,output,qty}));
 try{await api('/admin/furnace','POST',{fuel:coal,recipes})}catch(e){throw Error('Live sync failed. Check the furnace Worker and refresh. '+e.message)}
 return recipes.length+' active recipes synced to the shared furnace.';
}
$('kilnRelease').onclick=()=>kilnRun(async()=>{
 if(sessionStorage.getItem('perplex-testing')==='1')throw Error('Exit testing mode before releasing.');
 await readKiln();
 const data=await api('/furnace');
 if(!data.success||!data.recipes.length)throw Error('Add an active recipe before releasing.');
 await api('/admin/puzzle-status','POST',{puzzle_id:'furnace',status:'released'});
 return 'Furnace released. Check assignments in Puzzle Manager.';
});
function openKiln(){
 manager.hidden=false;manager.scrollIntoView({block:'start'});kilnRun(readKiln);
}
$('kilnOpen').onclick=openKiln;$('kilnShortcut').onclick=openKiln;
$('kilnRefresh').onclick=()=>kilnRun(readKiln);
$('kilnClose').onclick=()=>manager.hidden=true;
$('adminSignOut').addEventListener('click',()=>{manager.hidden=true;$('kilnList').replaceChildren()});
})();