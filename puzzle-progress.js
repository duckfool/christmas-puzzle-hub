(function(){
const base='https://perplex-mas-inventory-api.duckfoolomw.workers.dev';
const assigned={solitaire:'j_schwalls',ballknowledge:'mattyice',quirkquiz:'megasnorlax927'};
window.recordPuzzleCompletion=async function(id){
if(new URLSearchParams(location.search).has('preview'))return;
const username=sessionStorage.getItem('christmas-event-user');
if(username!==assigned[id])return;
const notice=document.createElement('div');notice.setAttribute('role','status');notice.style.cssText='text-align:center;padding:12px';document.body.prepend(notice);
async function save(){notice.textContent='Saving puzzle completion…';try{const r=await fetch(base+'/puzzle-complete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,puzzle_id:id}),keepalive:true});if(!r.ok||!(await r.json()).success)throw Error();notice.textContent='Puzzle completion saved.'}catch(e){notice.textContent='Completion not saved. ';const b=document.createElement('button');b.textContent='Retry saving';b.onclick=save;notice.append(b)}}await save();
};
})();