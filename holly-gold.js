window.HollyGold=(()=>{
 const slots={chaosonlyone:651827,dare05:314502,dristian11:864913,silvrhawkeye:247359,headword_:579324,presidentbeast0:720658,crimsonfrost:439710,mattyice:902146,megasnorlax927:183492,j_schwalls:368275};
 function code(user,index){
   if(!Object.hasOwn(slots,user)||!Number.isInteger(index)||index<0||index>3)throw Error('Invalid ingot reward');
   return String(slots[user]+index);
 }
 const isGold=x=>[x.name,x.item_id].some(v=>String(v).toLowerCase().replace(/[^a-z]/g,'')==='goldingot');
 async function prepare(api,user){
   const gold=(await api('items')).items.find(isGold);
   if(!gold)throw Error('Add Gold Ingot in Manage Items before assigning Holly Roller.');
   const existing=new Set();
   for(const d of (await api('discoveries')).discoveries.filter(x=>x.type==='code'&&x.item_id===gold.item_id)){
     existing.add(String((await api('discoveries/token?id='+encodeURIComponent(d.id))).token));
   }
   // A double on the last spin can bring a player from two to four.
   for(let i=0;i<4;i++){
     const value=code(user,i);
     if(existing.has(value))continue;
     const result=await api('discoveries',{item_id:gold.item_id,type:'code',custom_code:value});
     if(String(result.token)!==value)throw Error('Could not register Holly Roller gold.');
   }
 }
 async function redeem(user,index){
   const response=await fetch('https://perplex-mas-inventory-api.duckfoolomw.workers.dev/redeem-discovery',{
     method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:code(user,index)}),keepalive:true
   });
   const data=await response.json();
   if(!response.ok||data.success===false){
     if(/already (?:been )?(?:used|redeemed)/i.test(data.error||''))return;
     throw Error(data.error||'Inventory unavailable');
   }
 }
 return {prepare,redeem};
})();