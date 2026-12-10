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
 for(const r of recipes.recipes||[]){const row=document.createElement("div");row.className="discovery-row";row.append(document.createTextNode(r.name+" — "+(r.enabled?"Enabled":"Disabled")+" · "+(items.find(x=>x.item_id===r.result_item_id)?.name||r.result_item_id)+" ×"+r.result_quantity),button("Edit",()=>edit(r)),button("Delete",async()=>{if(confirm("Delete "+r.name+"?")){await api("/admin/recipes?id="+r.id,"DELETE");await refresh()}}));$("recipeList").append(row)}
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
})();