(function(){
'use strict';
let requestId=0, pending=0, rendered=null;
const original=showHub;
showHub=user=>refresh(user,false);
async function refresh(user,background){
if(!background){original(user);rendered=null;}
const seq=++requestId,grid=document.getElementById('puzzleGrid'),available=document.getElementById('availableCount'),complete=document.getElementById('completeCount');
if(!background){grid.replaceChildren();available.textContent='…';complete.textContent='…';}
function message(value){const e=document.createElement('div');e.className='no-puzzles';e.textContent=value;grid.replaceChildren(e);return e}
if(user===ADMIN.username){const e=message('Manage all puzzles in the Admin Puzzle Library.');const a=document.createElement('a');a.href='admin.html';a.className='action';a.textContent='Open Puzzle Library';e.append(document.createElement('br'),a);available.textContent=complete.textContent='—';return}
pending=seq;
if(!background)message('Loading your puzzles…');
try{
const r=await fetch('https://perplex-mas-inventory-api.duckfoolomw.workers.dev/player-puzzles?username='+encodeURIComponent(user),{cache:'no-store'});if(!r.ok)throw Error();const data=await r.json();if(!Array.isArray(data.puzzles))throw Error();
if(!await phaseTwo.allowed(user,data.puzzles).catch(error=>{if(background)throw error;return false})){
 data.puzzles=data.puzzles.filter(p=>p.puzzle_id!==phaseTwo.id);
}
let miningComplete = false;
if (data.puzzles.some(puzzle => puzzle.puzzle_id === 'minecraftmining')) {
  const mine = await window.PerplexDocuments.get('/mining-stage').catch(error=>{if(background)throw error;return null});
  miningComplete = window.miningProgress.ironCleared(mine);
}
if(seq!==requestId||current!==user)return;
const signature=JSON.stringify([data.puzzles,miningComplete]);
if(signature===rendered)return;
grid.replaceChildren();let done=0;
for(const p of data.puzzles){const card=document.createElement('article');card.className='card active';const completed=Number(p.completed)===1||(p.puzzle_id==='minecraftmining'&&miningComplete);if(completed)done++;for(const [tag,cls,value] of [['div','tag',completed?(p.puzzle_id==='minecraftmining'?window.miningProgress.label:'Completed'):'Assigned to you'],['div','art',p.icon],['h3','',p.puzzle_id===phaseTwo.id?'Memory Blitz':p.title],['p','',p.description]]){const e=document.createElement(tag);e.className=cls;e.textContent=value;card.append(e)}if(/^[a-zA-Z0-9_-]+\.html(?:\?game=1)?$/.test(p.page_url)){const a=document.createElement('a');a.className='action';a.href=p.page_url;a.textContent='Enter puzzle →';card.append(a)}grid.append(card)}
if(!data.puzzles.length)message('No puzzles assigned yet. Check back when the event begins.');
available.textContent=data.puzzles.length;complete.textContent=done;rendered=signature;
}catch(e){if((background&&rendered!==null)||seq!==requestId||current!==user)return;const m=message('Unable to load puzzles. ');const b=document.createElement('button');b.type='button';b.textContent='Retry';b.onclick=()=>showHub(user);m.append(b);available.textContent=complete.textContent='—'}
finally{if(pending===seq)pending=0}
}
setInterval(()=>{
 if(!document.hidden&&current&&current!==ADMIN.username&&!pending) return refresh(current,true);
},10000);
syncPuzzleProgress=async function(){};
if(current)showHub(current);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&current)showHub(current)});
})();