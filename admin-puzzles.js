(function(){
'use strict';
const base='https://perplex-mas-inventory-api.duckfoolomw.workers.dev/admin/';
const players=phaseTwo.players;
const list=document.getElementById('puzzleProgressList'),status=document.getElementById('puzzleProgressStatus'),refresh=document.getElementById('puzzleProgressRefresh');
let busy=false;
const earWorm = {
 puzzle_id: 'earworm',
 title: 'Ear Worm',
 description: 'Listen to six melodies and tap their pitches back in order.',
 icon: '🎵',
 page_url: 'ear-worm.html'
};
const snowfield = {
 puzzle_id: 'snowfield',
 title: 'Snowfield',
 description: 'Clear the minefield to unlock crafting for the group.',
 icon: '❄️',
 page_url: 'minesweeper.html'
};
const holly={puzzle_id:'hollyroller',title:'Holly Roller',description:'Spin the reels and collect three gold ingots.',icon:'🎰',page_url:'holly-roller.html'};
const chess={puzzle_id:'checkmate',title:'Checkmate Challenge',description:'Solve five puzzles per round. Find mate in one, two and three moves.',icon:'♞',page_url:'checkmate.html'};
const maths={puzzle_id:'quickmaths',title:'Quick Maths',description:'Beat the clock in three rounds of arithmetic and algebra.',icon:'⏱️',page_url:'quick-maths.html'};
const casino={puzzle_id:'casino',title:'By the Book',description:'Play five casino tables. Make 25 decisions before you lose your third life.',icon:'♠️',page_url:'casino.html'};
const furnace = {puzzle_id:'furnace',title:'The Furnace',description:'Explore the furnace room.',icon:'🔥',page_url:'furnace.html'};
const maze = {
 puzzle_id:'maze', title:'The Maze', description:'Find your way through the rooms.', icon:'🧭', page_url:'maze.html'
};
const crossword = {
 puzzle_id: 'onepiece',
 title: 'One Piece Crossword',
 description: 'Solve 28 clues on a voyage through the Grand Line.',
 icon: '⚓',
 page_url: 'crossword.html'
};
const mining = {
 puzzle_id: 'minecraftmining',
 title: 'Mining Expedition',
 description: 'Use a pickaxe from Group Inventory to mine the stone blocks.',
 icon: '⛏️',
 page_url: 'minecraft-mining.html'
};
async function api(path,body){const token=sessionStorage.getItem('perplex-mas-admin-token');if(!token)throw Error('Admin verification required');const r=await fetch(base+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store'});const data=await r.json();if(!r.ok)throw Error(data.error||'Request failed');return data}
function node(tag,value,parent){const e=document.createElement(tag);if(value)e.textContent=value;if(parent)parent.append(e);return e}
function button(parent,label,fn){const b=node('button',label,parent);b.type='button';b.onclick=fn;return b}
async function change(path,body){if(busy)return;busy=true;status.textContent='Saving…';for(const e of list.querySelectorAll('button,select,input'))e.disabled=true;try{if(path==="puzzle-assignments"&&body.puzzle_id==="hollyroller"&&body.assigned){status.textContent="Preparing Holly Roller ingots…";await HollyGold.prepare(api,body.username)}await api(path,body);busy=false;await load()}catch(e){status.textContent=e.message;busy=false;for(const x of list.querySelectorAll('button,select,input'))x.disabled=false}}
function restorationManager(parent){
 const panel=node('details','',parent);node('summary','SoliTwist Restoration Manager',panel);
 const info=node('p','',panel),cards=node('div','',panel);
 const names={'4_of_spades':'4 of Spades','7_of_hearts':'7 of Hearts','2_of_clubs':'2 of Clubs','9_of_diamonds':'9 of Diamonds'};
 let working=false;
 async function reset(id){if(working||!confirm('Reset '+(names[id]||'all restored cards')+' and return consumed cards to inventory?'))return;working=true;for(const b of panel.querySelectorAll('button'))b.disabled=true;try{await api('solitwist/reset',{item_id:id});await refreshCards();}catch(e){info.textContent=e.message;}finally{working=false;for(const b of panel.querySelectorAll('button'))b.disabled=false;}}
 async function refreshCards(){info.textContent='Loading restorations…';const data=await api('solitwist/status');cards.replaceChildren();for(const [id,name] of Object.entries(names)){const row=node('div','',cards);row.style.cssText='margin:8px 0';const restored=data.restorations.find(x=>x.item_id===id);node('strong',name,row);node('p',restored?'Restored by '+(players[restored.restored_by]||restored.restored_by)+' · '+restored.restored_at:'Not restored',row);if(restored)button(row,'Reset card',()=>reset(id));}if(data.restorations.length)button(cards,'Reset All Cards',()=>reset('all'));info.textContent=data.restorations.length+' / 4 cards restored.';}
 button(panel,'Refresh restorations',()=>refreshCards().catch(e=>info.textContent=e.message));panel.addEventListener('toggle',()=>{if(panel.open)refreshCards().catch(e=>info.textContent=e.message);});
}
function miningReset(parent) {
 const feedback = node('p', '', parent);
 feedback.setAttribute('role', 'status');
 const reset = button(parent, 'Reset Mining Expedition', async () => {
  if (!confirm('Restore every mining block for the group? Earned mining rewards will stay in Group Inventory.')) return;
  reset.disabled = true;
  feedback.textContent = 'Resetting the mine…';
  try {
   await api('mining-stage/reset', {});
   await load();
   status.textContent = 'The mine has been reset.';
  } catch (error) {
   feedback.textContent = error.message;
  } finally {
   reset.disabled = false;
  }
 });
}
function editor(parent,p={}){const form=node('form','',parent);form.style.cssText='display:grid;gap:8px;margin:12px 0';const fields={};for(const [key,label] of [['puzzle_id','Puzzle ID'],['title','Title'],['description','Description'],['icon','Icon'],['page_url','HTML page']]){const l=node('label',label,form);const i=node('input','',l);i.value=p[key]||'';i.required=['puzzle_id','title','page_url'].includes(key);i.style.width='100%';if(key==='puzzle_id'&&p.puzzle_id)i.readOnly=true;fields[key]=i}const b=node('button',p.puzzle_id?'Save details':'Register puzzle',form);b.type='submit';form.onsubmit=e=>{e.preventDefault();change('puzzle-library',Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value])))}}
function launch(p,mode){const u=new URL(p.page_url,location.href);if(u.origin!==location.origin||!u.pathname.startsWith(new URL('.',location.href).pathname))return;u.searchParams.set('preview',mode);location.href=u.href}
const memory={puzzle_id:phaseTwo.id,title:'Memory Blitz',icon:'🔢',page_url:'memory-grid.html',description:'Remember the numbered squares and tap them in order.'};
function phasePanel(lib,pr){
 const p=lib.puzzles.find(x=>x.puzzle_id===memory.puzzle_id);
 if(!p)return;
 const row=document.getElementById('memoryControls');
 const assigned=lib.assignments.filter(x=>x.puzzle_id===p.puzzle_id);
 const label=node('label','Assign to ',row),select=node('select','',label);
 for(const [key,name] of [['','Unassigned'],...Object.entries(players)])node('option',name,select).value=key;
 select.value=assigned[0]?.username||'';
 const feedback=node('p','',row);
 feedback.textContent=assigned.length&&p.status==='released'?'Assignment saved.':'Waiting for assignment or activation.';
 button(row,'Save assignment',async()=>{
   if(busy)return;
   const username=select.value,puzzle_id=p.puzzle_id;
   busy=true;
   const controls=document.querySelectorAll('#puzzleProgressList :is(button,select,input),#memoryControls :is(button,select,input)');
   controls.forEach(x=>x.disabled=true);
   feedback.textContent='Saving…';
   try{
     const latest=await api('puzzle-library');
     for(const old of latest.assignments.filter(x=>x.puzzle_id===puzzle_id&&x.username!==username))
       await api('puzzle-assignments',{puzzle_id,username:old.username,assigned:false});
     if(username)await api('puzzle-assignments',{puzzle_id,username,assigned:true});
     await api('puzzle-status',{puzzle_id,status:username?'released':'development'});
     busy=false;await load();
   }catch(e){feedback.textContent=e.message+' Refresh the library to check the assignment.';busy=false;controls.forEach(x=>x.disabled=false)}
 });
 for(const {username} of assigned){
   const done=pr.progress.some(x=>x.username===username&&x.puzzle_id===p.puzzle_id&&Number(x.completed)===1);
   node('p',players[username]+(done?' · Completed':' · Incomplete'),row);
   button(row,done?'Mark incomplete':'Mark complete',()=>change('puzzle-progress',{username,puzzle_id:p.puzzle_id,completed:!done}));
 }

}
async function loadLibrary(){
 const library=await api('puzzle-library');
 const registeredIds=new Set(library.puzzles.map(puzzle=>puzzle.puzzle_id));
 const missing=[earWorm,snowfield,mining,crossword,maze,memory,furnace,casino,maths,chess,holly].filter(puzzle=>!registeredIds.has(puzzle.puzzle_id));
 for(const puzzle of missing){
   await api('puzzle-library',puzzle);
   if(puzzle===casino||puzzle===maths||puzzle===chess||puzzle===holly)await api('puzzle-status',{puzzle_id:puzzle.puzzle_id,status:'released'});
 }
 return missing.length?api('puzzle-library'):library;
}
async function load(){if(busy)return;busy=true;refresh.disabled=true;status.textContent='Loading library…';list.replaceChildren();document.getElementById("memoryControls").replaceChildren();try{const [lib,pr,mine]=await Promise.all([loadLibrary(),api('puzzle-progress'),window.PerplexDocuments.get('/mining-stage').catch(()=>null)]);const add=node('details','',list);node('summary','+ Register new puzzle',add);editor(add);phasePanel(lib,pr);for(const p of lib.puzzles){if(p.puzzle_id===memory.puzzle_id)continue;const row=node('section','',list);row.className='discovery-row';row.style.cssText='display:block;margin:12px 0';node('h3',p.icon+' '+p.title,row);node('p',p.page_url,row);const s=node('select','',row);for(const [v,label] of [['development','In Development'],['ready','Ready'],['released','Released']]){const o=node('option',label,s);o.value=v} s.value=p.status;s.onchange=()=>change('puzzle-status',{puzzle_id:p.puzzle_id,status:s.value});button(row,'Play in Development Mode',()=>launch(p,'play'));button(row,'Go to Win Screen',()=>launch(p,'win'));if(p.puzzle_id==='solitaire'){
 button(row,'Preview Final Victory',()=>launch(p,'final-win'));
 restorationManager(row);
}
if(p.puzzle_id==='minecraftmining') miningReset(row);
const edit=node('details','',row);node('summary','Edit puzzle details',edit);editor(edit,p);const assignments=node('details','',row);const assigned=lib.assignments.filter(a=>a.puzzle_id===p.puzzle_id);node('summary','Player assignments ('+assigned.length+')',assignments);for(const [username,name] of Object.entries(players)){const line=node('div','',assignments);line.style.cssText='display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:8px 0';const label=node('label','',line);const cb=node('input','',label);cb.type='checkbox';cb.checked=assigned.some(a=>a.username===username);label.append(document.createTextNode(' '+name));cb.onchange=()=>change('puzzle-assignments',{puzzle_id:p.puzzle_id,username,assigned:cb.checked});if(cb.checked){if(p.puzzle_id==='minecraftmining'&&window.miningProgress.ironCleared(mine)){node('span',window.miningProgress.label,line);continue}const done=pr.progress.some(x=>x.username===username&&x.puzzle_id===p.puzzle_id&&Number(x.completed)===1);node('span',done?(p.puzzle_id==='minecraftmining'?window.miningProgress.label:'Completed'):'Incomplete',line);button(line,done?'Mark incomplete':'Mark complete',()=>change('puzzle-progress',{username,puzzle_id:p.puzzle_id,completed:!done}))}}}status.textContent='Puzzle library loaded from Cloudflare.'}catch(e){status.textContent=e.message}finally{busy=false;refresh.disabled=false}}
refresh.onclick=load;document.addEventListener('perplex-admin-ready',load);
})();