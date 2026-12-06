
const INVENTORY_API='https://perplex-mas-inventory-api.duckfoolomw.workers.dev';
'use strict';
const docs=window.PerplexDocuments;
let inventoryRequest=0;

function showInventorySection(section){
 for(const name of ['Items','Documents']){
  const selected=name===section;
  const button=document.getElementById('selectInventory'+name);
  button.setAttribute('aria-pressed',String(selected));
  button.classList.toggle('secondary',!selected);
  document.getElementById('inventory'+name).hidden=!selected;
 }
}

function itemImage(item, decorative){
 const frame=document.createElement('span');
 frame.className='inventory-item-image';
 const placeholder=()=>{
  frame.textContent='◇';
  if(!decorative){
   frame.setAttribute('role','img');
   frame.setAttribute('aria-label','Item image unavailable');
  }
 };
 if(decorative)frame.setAttribute('aria-hidden','true');
 if(!item.image_url||!/^https:\/\//i.test(item.image_url)){
  placeholder();
  return frame;
 }
 const img=document.createElement('img');
 img.alt=decorative?'':String(item.name||'Item');
 img.loading=decorative?'lazy':'eager';
 img.addEventListener('error',placeholder,{once:true});
 img.src=item.image_url;
 frame.append(img);
 return frame;
}

function showItemDetail(item){
 const detail=document.getElementById('inventoryItemDetail');
 document.getElementById('inventoryItemName').textContent=item.name||item.item_id||'Item';
 document.getElementById('inventoryItemImage').replaceChildren(itemImage(item,false));
 document.getElementById('inventoryItemQuantity').textContent='Quantity: '+item.quantity;
 document.getElementById('inventoryItemDescription').textContent=docs.metadata(item).description||'Discovered by your group';
 detail.showModal();
}

function itemTile(item){
 const button=document.createElement('button');
 button.type='button';
 button.className='inventory-tile';
 button.setAttribute('aria-label','View '+(item.name||item.item_id||'item'));
 button.append(itemImage(item,true));
 button.addEventListener('click',()=>showItemDetail(item));
 return button;
}

function renderInventory(container, entries, isDocument){
 container.replaceChildren();
 if(!entries.length){
  const empty=document.createElement('div');
  empty.className='inventory-empty';
  const title=document.createElement('strong');
  title.textContent=isDocument?'No documents available yet':'Your items section is empty';
  empty.append(title);
  container.append(empty);
  return;
 }
 const list=document.createElement('div');
 if(!isDocument){
  list.className='inventory-item-grid';
  list.append(...entries.map(itemTile));
  container.append(list);
  return;
 }
 list.style.cssText='display:grid;gap:12px';
 for(const item of entries){
  const card=document.createElement('article');
  card.className='card';
  card.style.minHeight='0';
  const title=document.createElement('h3');
  title.textContent=String(item.name||item.item_id||'Document');
  const desc=document.createElement('p');
  desc.textContent=docs.metadata(item).description||'Discovered by your group';
  if(item.image_url && /^https:\/\//i.test(item.image_url)){
   const img=document.createElement('img');
   img.src=item.image_url;img.alt=String(item.name||'Item');img.loading='lazy';
   img.style.cssText='max-width:100%;max-height:160px;object-fit:contain';
   card.append(img);
  }
  card.append(title,desc);
  const link=document.createElement('a');
  link.className='action secondary';
  link.href='documents.html#'+encodeURIComponent(item.item_id);
  link.textContent='Open in Documents';
  card.append(link);
  list.append(card);
 }
 container.append(list);
}

async function loadSharedInventory(){
 const request=++inventoryRequest;
 const username=docs.player();
 const status=document.getElementById('inventoryMessage');
 try{
  const {items}=await docs.get('/player-inventory');
  if(!Array.isArray(items))throw Error('Unexpected inventory response');
  const documents=await docs.visibleDocuments(items,username);
  if(request!==inventoryRequest||docs.player()!==username)return;
  const physical=items.filter(item=>Number.isSafeInteger(Number(item.quantity)) &&
    Number(item.quantity)>0 && docs.metadata(item).section==='item');
  renderInventory(document.getElementById('inventoryItems'),physical,false);
  renderInventory(document.getElementById('inventoryDocuments'),documents,true);
  status.textContent='Group inventory synchronized.';
  document.dispatchEvent(new Event('perplex-inventory-updated'));
 }catch(error){
  if(request!==inventoryRequest)return;
  status.textContent='Unable to load group inventory. Please try again.';
  console.error(error);
 }
}
for(const section of ['Items','Documents']){
 document.getElementById('selectInventory'+section).addEventListener('click',()=>showInventorySection(section));
}
document.getElementById('inventoryLaunch').addEventListener('click',loadSharedInventory);
const QR_TOKEN_PATTERN=/^[A-Za-z0-9_-]{32,128}$/;
const qrLinkToken=new URLSearchParams(window.location.search).get('qr');
if(qrLinkToken){
 if(QR_TOKEN_PATTERN.test(qrLinkToken)){
  const showQrConfirmation=()=>{
   if(document.getElementById('hubWrap').hidden)return;
   if(document.getElementById('qrConfirm'))return;
   const panel=document.createElement('div');panel.id='qrConfirm';panel.className='card';panel.style.margin='12px 0';
   const heading=document.createElement('strong');heading.textContent='QR item discovered';
   const note=document.createElement('p');note.textContent='Unlock this item for the entire group?';
   const confirm=document.createElement('button');confirm.type='button';confirm.className='action';confirm.textContent='Unlock QR item';
   const cancel=document.createElement('button');cancel.type='button';cancel.className='action secondary';cancel.textContent='Not now';cancel.style.marginLeft='8px';
   const message=document.createElement('p');message.setAttribute('role','status');
   const clearLink=()=>{const url=new URL(location.href);url.searchParams.delete('qr');history.replaceState(null,'',url)};
   cancel.onclick=()=>{clearLink();panel.remove()};
   confirm.onclick=async()=>{
    confirm.disabled=true;message.textContent='Unlocking...';
    try{
     const response=await redeemPerplexDiscovery({qr_token:qrLinkToken});
     const data=await response.json();
     if(!response.ok)throw Error(data.error||'Unlock failed');
     clearLink();panel.remove();document.getElementById('inventoryLaunch').click();
     document.getElementById('inventoryMessage').textContent=data.newly_unlocked?'QR item unlocked for everyone!':'This item is already unlocked.';
    }catch(error){message.textContent=error.message;confirm.disabled=false}
   };
   panel.append(heading,note,confirm,cancel,message);
   document.getElementById('hubWrap').prepend(panel);
  };
  const loginForm=document.getElementById('loginForm');
  loginForm.addEventListener('submit',()=>setTimeout(showQrConfirmation,0));
  showQrConfirmation();
 }else{
  console.warn('Invalid QR link token format');
 }
}


// Only the authenticated admin can request testing mode; Worker verifies the bearer token.
function redeemPerplexDiscovery(payload){
 const token=sessionStorage.getItem('perplex-mas-admin-token');
 const testing=sessionStorage.getItem('christmas-event-user')==='duckfool' && sessionStorage.getItem('perplex-testing')==='1' && !!token;
 return fetch(INVENTORY_API+'/redeem-discovery'+(testing?'?testing=1':''),{method:'POST',headers:{'Content-Type':'application/json',...(testing?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(payload)});
}

// Inventory form is owned by this module, independently of hub login.
document.getElementById('inventoryClaimForm').onsubmit=async e=>{
 e.preventDefault();
 const input=document.getElementById('inventoryCode'), status=document.getElementById('inventoryMessage');
 const code=input.value.trim();
 if(!/^[0-9]{6}$/.test(code)){status.textContent='Enter exactly six digits.';return;}
 status.textContent='Checking code...';
 try{
  const response=await redeemPerplexDiscovery({code});
  const data=await response.json();
  if(!response.ok)throw Error(data.error||'Unable to unlock item.');
  input.value='';await loadSharedInventory();
  status.textContent=data.newly_unlocked?'Item unlocked for everyone!':'Item already unlocked.';
 }catch(error){status.textContent=error.message||'Unable to contact inventory service.';}
};
document.getElementById('logoutButton').addEventListener('click',()=>{
 sessionStorage.removeItem('perplex-testing');
 sessionStorage.removeItem('perplex-mas-admin-token');
});
