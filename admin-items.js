(function(){
'use strict';
function adminFetch(target, options){
 const url=new URL(target);
 if(url.origin==='https://perplex-mas-inventory-api.duckfoolomw.workers.dev' && sessionStorage.getItem('perplex-testing')==='1') url.searchParams.set('testing','1');
 return fetch(url.href,options);
}
const API='https://perplex-mas-inventory-api.duckfoolomw.workers.dev/admin/items';
const INVENTORY_API='https://perplex-mas-inventory-api.duckfoolomw.workers.dev/admin/inventory';
const KEY='perplex-mas-admin-token';
let inventoryById=new Map();
let catalog, catalogRequest;
let catalogSession=0;
const $=id=>document.getElementById(id);
const msg=$('itemManagerStatus'),grid=$('itemCatalog');
const docs=window.PerplexDocuments;
function updateDocumentFields(){
 const input=$('itemDocumentUrl');
 const isDocument=$('itemIsDocument').checked;
 $('itemDocumentLink').hidden=!isDocument;
 input.disabled=!isDocument;
 input.setCustomValidity('');
}
$('itemIsDocument').addEventListener('change',updateDocumentFields);
$('itemDocumentUrl').addEventListener('input',event=>event.target.setCustomValidity(''));
function auth(){return {'Authorization':'Bearer '+sessionStorage.getItem(KEY)}}
window.loadPerplexAdminCatalog = function(force = false){
 if(!sessionStorage.getItem(KEY))return Promise.reject(new Error('Administrator verification required'));
 if(catalogRequest)return catalogRequest;
 if(catalog && !force)return Promise.resolve(catalog);
 const session=catalogSession;
 catalogRequest=(async()=>{
  const res=await adminFetch(API,{headers:auth(),cache:'no-store'});
  const data=await res.json();
  if(!res.ok)throw Object.assign(new Error(data.error||'Unable to load items'),{status:res.status});
  if(session!==catalogSession)throw new Error('Administrator session changed');
  catalog=data.items||[];
  return catalog;
 })().finally(()=>{if(session===catalogSession)catalogRequest=undefined});
 return catalogRequest;
};
$('adminSignOut').addEventListener('click',()=>{
 catalogSession++;
 catalog=undefined;
 catalogRequest=undefined;
});
function card(item){
 const el=document.createElement('article');el.className='card';
 const title=document.createElement('h3');title.textContent=item.name;
 const metadata=docs.metadata(item);
 const desc=document.createElement('p');desc.textContent=metadata.description||'No description';
 const meta=document.createElement('p');meta.textContent=(metadata.section==='document'?'Documents':'Items')+' · Maximum ×'+item.max_quantity+' · '+(item.stackable?'Stackable':'Not stackable')+' · '+(item.craftable?'Crafting material':'Not crafting material');
 const edit=document.createElement('button');edit.type='button';edit.textContent='Edit item';edit.addEventListener('click',()=>openEdit(item));
 const remove=document.createElement('button');remove.type='button';remove.textContent='Remove item';remove.style.background='#e5a7a0';remove.addEventListener('click',()=>removeItem(item,remove));
 const qty=inventoryById.get(item.item_id);
 const inventory=document.createElement('div');
 if(qty===undefined){inventory.textContent='Inventory quantity unavailable';}
 else {
  const count=document.createElement('p');count.textContent='Discovered: '+qty+' / '+item.max_quantity;
  const lock=document.createElement('button');lock.type='button';lock.textContent='− Lock one';lock.disabled=qty<=0;
  const unlock=document.createElement('button');unlock.type='button';unlock.textContent='+ Unlock one';unlock.disabled=qty>=item.max_quantity;
  lock.addEventListener('click',()=>setQuantity(item,qty-1,lock,unlock));
  unlock.addEventListener('click',()=>setQuantity(item,qty+1,lock,unlock));
  inventory.append(count,lock,unlock);
 }
 el.append(title,meta,desc,inventory,edit,remove);
 if(item.image_url){const img=document.createElement('img');img.src=item.image_url;img.alt=item.name;img.style.cssText='max-width:100%;height:130px;object-fit:contain';el.prepend(img)}
 return el;
}
async function setQuantity(item,quantity,...buttons){
 buttons.forEach(b=>b.disabled=true);
 msg.textContent='Updating '+item.name+'...';
 try{
  const res=await adminFetch(INVENTORY_API,{method:'PUT',headers:{...auth(),'Content-Type':'application/json'},body:JSON.stringify({item_id:item.item_id,quantity})});
  const data=await res.json();if(!res.ok)throw Error(data.error||'Unable to update quantity');
  await refresh();msg.textContent=item.name+' quantity updated to '+quantity+'.';
 }catch(e){msg.textContent=e.message;buttons.forEach(b=>b.disabled=false)}
}
async function removeItem(item,button){
 const answer=window.prompt('Permanently remove '+item.name+'? Type DELETE to confirm. This cannot be undone.');
 if(answer!=='DELETE')return;
 button.disabled=true;msg.textContent='Removing '+item.name+'...';
 try{
  const res=await adminFetch(API,{method:'DELETE',headers:{...auth(),'Content-Type':'application/json'},body:JSON.stringify({item_id:item.item_id})});
  const data=await res.json();if(!res.ok)throw Error(data.error||'Unable to remove item');
  if($('itemCreateForm').dataset.mode==='edit'&&$('itemId').value===item.item_id)resetForm();
  await refresh();msg.textContent='Removed '+item.name+'.';
 }catch(e){msg.textContent=e.message}finally{button.disabled=false}
}
function openEdit(item){
 $('itemCreateForm').hidden=false;$('addItemButton').hidden=true;
 $('itemFormHeading').textContent='Edit item';$('saveItemButton').textContent='Save changes';
 $('itemId').value=item.item_id;$('itemId').readOnly=true;$('itemId').dataset.edited='true';
 const {section,description,url}=docs.metadata(item);
 $('itemName').value=item.name;$('itemDescription').value=description;
 $('itemIsDocument').checked=section==='document';$('itemDocumentUrl').value=url;
 updateDocumentFields();
 $('itemImageUrl').value=item.image_url||'';$('itemQuantity').value=item.max_quantity;
 $('itemStackable').checked=Boolean(item.stackable);$('itemCraftable').checked=Boolean(item.craftable);
 $('itemCreateForm').dataset.mode='edit';
 $('itemCreateForm').scrollIntoView({behavior:'smooth',block:'start'});
}
function resetForm(){
 $('itemCreateForm').reset();updateDocumentFields();$('itemCreateForm').hidden=true;$('addItemButton').hidden=false;
 $('itemCreateForm').dataset.mode='create';$('itemId').readOnly=false;
 delete $('itemId').dataset.edited;$('itemFormHeading').textContent='Create an item';
 $('saveItemButton').textContent='Save item';
}
async function refresh(){
 msg.textContent='Loading items...';
 try{
  const items=await window.loadPerplexAdminCatalog(true);
  let inventoryError='';
  try{
   const invRes=await adminFetch(INVENTORY_API,{headers:auth(),cache:'no-store'});
   const invData=await invRes.json();
   if(!invRes.ok)throw Error(invData.error||'Inventory request failed');
   inventoryById=new Map((invData.items||[]).map(x=>[x.item_id,Number(x.quantity)]));
  }catch(e){inventoryById=new Map();inventoryError=' — quantities unavailable: '+e.message}
  grid.replaceChildren();
  for(const item of items)grid.append(card(item));
  msg.textContent=items.length+' saved item types'+inventoryError;
 }catch(e){msg.textContent=e.message}
}
$('addItemButton').addEventListener('click',()=>{resetForm();$('itemCreateForm').hidden=false;$('addItemButton').hidden=true});
$('cancelItemButton').addEventListener('click',resetForm);
$('refreshItemsButton').addEventListener('click',refresh);
$('itemName').addEventListener('input',()=>{
 const slug=$('itemName').value.toLowerCase().trim().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,64);
 if(!$('itemId').dataset.edited)$('itemId').value=slug;
});
$('itemId').addEventListener('input',()=>{$('itemId').dataset.edited='true'});
$('itemCreateForm').addEventListener('submit',async e=>{
 e.preventDefault();
 const id=$('itemId').value.trim();
 const section=$('itemIsDocument').checked?'document':'item';
 const link=$('itemDocumentUrl');
 const url=section==='document'?link.value.trim():'';
 if(url&&!docs.documentUrl(url)){
  link.setCustomValidity('Enter an HTTPS address or a page on the Puzzle Hub.');
  link.reportValidity();
  return;
 }
 const description=docs.encodeDescription($('itemDescription').value.trim(),section,url,id);
 if(description.length>2000){
  msg.textContent='The description and document link are too long. Shorten one and try again.';
  return;
 }
 const button=$('saveItemButton');button.disabled=true;msg.textContent='Saving item...';
 const editing=$('itemCreateForm').dataset.mode==='edit';
 const item={item_id:id,name:$('itemName').value.trim(),description,image_url:$('itemImageUrl').value.trim(),max_quantity:Number($('itemQuantity').value),stackable:$('itemStackable').checked,craftable:$('itemCraftable').checked};
 try{
  const res=await adminFetch(API,{method:editing?'PUT':'POST',headers:{...auth(),'Content-Type':'application/json'},body:JSON.stringify(item)});
  const data=await res.json();if(!res.ok)throw Error(data.error||'Could not save item');
  resetForm();
  await refresh();msg.textContent=(editing?'Updated ':'Saved ')+item.name+'.';
 }catch(e){msg.textContent=e.message}finally{button.disabled=false}
});
document.addEventListener('perplex-admin-ready',refresh);
})();
