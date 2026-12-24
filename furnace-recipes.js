window.FurnaceRecipes=(()=>{
 const prefix='[Furnace:v1] ';
 const owns=r=>typeof r.name==='string'&&r.name.startsWith(prefix);
 const fuel=items=>items.find(x=>x.item_id==='coal')?.item_id||items.find(x=>x.name.trim().toLowerCase()==='coal')?.item_id;
 function encode(id,input,coal,output,qty,on){
   if(!input||!coal||!output||new Set([input,coal,output]).size!==3||!Number.isSafeInteger(qty)||qty<1)throw Error('Choose distinct materials and a positive whole quantity.');
   const pattern=Array(9).fill(null);pattern[1]=input;pattern[4]=coal;
   return {id,name:prefix+(on?'On ':'Off ')+input.slice(0,85),pattern,result_item_id:output,result_quantity:qty,enabled:false};
 }
 function decode(r){
   if(!owns(r)||Number(r.enabled)!==0||!Array.isArray(r.pattern)||!r.pattern[1]||!r.pattern[4]||!r.result_item_id||!(Number(r.result_quantity)>0))throw Error('Check furnace recipe '+r.id+' in the admin manager.');
   return {id:r.id,input:r.pattern[1],coal:r.pattern[4],output:r.result_item_id,qty:Number(r.result_quantity),on:r.name.startsWith(prefix+'On ')};
 }
 return {owns,encode,decode,fuel};
})();