(() => {
'use strict';
const cover='https://minecraft.wiki/images/Book_and_Quill_JE2_BE2.png?2128f&format=original';
const pages={13:2,43:3,62:4};
const ids=['journal','maze_journal_2','maze_journal_3','maze_journal_4'];
const codes=['827493','381625','592173','746281'];
const url=n=>'assets/documents/journal-'+n+'.webp';
function combine(items){
 const found=ids.slice(1).filter(id=>items.some(i=>i.item_id===id&&+i.quantity>0)).map(id=>Number(id.slice(-1)));
 const rest=items.filter(i=>!ids.slice(1).includes(i.item_id));
 const book=rest.find(i=>i.item_id==='journal'||i.name?.trim().toLowerCase()==='journal');
 if(!book&&!found.length)return rest;
 const journal={...book,item_id:book?.item_id||'journal',name:'Journal',image_url:cover,quantity:found.length?1:book.quantity,journalPages:found};
 return [...rest.filter(i=>i!==book),journal];
}
window.MazeJournal={cover,combine,url};
if(!document.getElementById('journalPickup'))return;
const el=id=>document.getElementById(id);
const api='https://perplex-mas-inventory-api.duckfoolomw.workers.dev';
const pickup=el('journalPickup'),reader=el('journalReader'),setup=el('journalSetup');
let current,preview,busy=false;
const local=new Set();
pickup.querySelector('img').src=cover;
pickup.querySelector('img').onerror=()=>{pickup.querySelector('img').hidden=true;el('bookFallback').hidden=false};
async function request(path,body,auth=false){
 const headers={};
 if(auth)headers.Authorization='Bearer '+sessionStorage.getItem('perplex-mas-admin-token');
 if(body)headers['Content-Type']='application/json';
 const response=await fetch(api+path,{headers,cache:'no-store',method:body?'POST':'GET',body:body?JSON.stringify(body):undefined});
 const data=await response.json();
 if(!response.ok||data.success===false)throw Error(data.error||'Inventory unavailable');
 return data;
}
async function inventory(){
 const {items}=await request('/player-inventory');
 return items.filter(i=>+i.quantity>0);
}
const isBook=i=>i.item_id==='journal'||i.name?.trim().toLowerCase()==='journal';
async function collect(n){
 if(preview){local.add(n);return [...local].sort()}
 let items=await inventory();
 for(const k of [n-1,0]){
  const has=()=>items.some(i=>k===0?isBook(i):i.item_id===ids[k]);
  if(has())continue;
  try{await request('/redeem-discovery',{code:codes[k]})}
  catch(error){items=await inventory();if(!has())throw error;continue}
  items=await inventory();
  if(!has())throw Error('Discovery not confirmed');
 }
 return combine(items).find(isBook).journalPages;
}
function show(n){
 window.DocumentGlass.stop();
 const image=el('journalArt');
 image.src=url(n);image.alt='Journal Entry '+n;
 el('journalFull').href=image.src;
 el('journalStatus').textContent='Journal Entry '+n+(preview?' · Preview':'');
}
pickup.onclick=async()=>{
 if(busy||!current)return;
 const n=current;
 busy=true;
 el('journalFull').hidden=true;
 el('journalTabs').replaceChildren();
 el('journalStatus').textContent='Opening Journal…';
 reader.showModal();
 try{
  const found=await collect(n);
  if(!found.includes(n))throw Error();
  for(const page of found){
   const b=document.createElement('button');b.textContent='Entry '+page;
   b.onclick=()=>show(page);el('journalTabs').append(b);
  }
  let unlocked=false;
  try {unlocked=window.DocumentGlass.available(await inventory())} catch {}
  window.DocumentGlass.attach(el('journalFull'),reader.querySelector('header'),unlocked);
  show(n);el('journalFull').hidden=false;
 }catch{el('journalStatus').textContent='Could not confirm this entry. Close and tap the book to retry.'}
 finally{busy=false}
};
window.MazeJournal.render=(room,test,admin)=>{
 current=pages[room];preview=test;
 setup.hidden=!admin;
 pickup.hidden=!current;
 if(current)pickup.setAttribute('aria-label','Open Journal Entry '+current);
};
setup.onclick=async()=>{
 setup.disabled=true;
 const status=el('setupStatus');
 status.textContent='Checking Journal discoveries…';
 try{
  const catalog=(await request('/admin/items',null,true)).items;
  const book=catalog.find(isBook);
  if(!book)throw Error('Journal item missing in Manage Items.');
  const discoveries=(await request('/admin/discoveries',null,true)).discoveries;
  for(let k=0;k<ids.length;k++){
   const id=k?ids[k]:book.item_id;
   if(k&&!catalog.some(i=>i.item_id===id)){
    await request('/admin/items',{item_id:id,name:'Journal Entry '+(k+1),description:'Journal page\n[inventory:document]',image_url:cover,max_quantity:1,stackable:false,craftable:false},true);
   }
   let exists=false;
   for(const d of discoveries.filter(d=>d.type==='code'&&d.item_id===id)){
    const result=await request('/admin/discoveries/token?id='+encodeURIComponent(d.id),null,true);
    if(String(result.token)===codes[k]){exists=true;break}
   }
   if(!exists){
    const result=await request('/admin/discoveries',{item_id:id,type:'code',custom_code:codes[k]},true);
    if(String(result.token)!==codes[k])throw Error('Check the discovery code for '+id);
   }
  }
  status.textContent='Journal ready. Test pickups stay in preview.';
 }catch(e){status.textContent='Journal setup incomplete. '+e.message}
 finally{setup.disabled=false}
};
})();