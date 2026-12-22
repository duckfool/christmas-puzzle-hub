(function(){
const base='https://perplex-mas-inventory-api.duckfoolomw.workers.dev';
window.recordPuzzleCompletion=async function(id,{silent=false,onSaved}={}){
if(new URLSearchParams(location.search).has('preview'))return;
const username=sessionStorage.getItem('christmas-event-user');
if(!username||username==='admin'||sessionStorage.getItem('perplex-mas-admin-token'))return;
const notice=document.createElement('div');notice.setAttribute('role','status');notice.style.cssText='text-align:center;padding:12px';if(!silent)document.body.prepend(notice);
async function save(){notice.textContent='Saving puzzle completion…';try{const r=await fetch(base+'/puzzle-complete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,puzzle_id:id}),keepalive:true});if(!r.ok||!(await r.json()).success)throw Error();if(silent)notice.remove();else notice.textContent='Puzzle completion saved.'}catch(e){if(silent)document.body.prepend(notice);notice.textContent='Completion not saved. ';const b=document.createElement('button');b.textContent='Retry saving';b.onclick=save;notice.append(b);return}onSaved?.()}await save();
};
})();