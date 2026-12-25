
'use strict';
const $=x=>document.getElementById(x),S=['♠','♥','♣','♦'],red=s=>s==='♥'||s==='♦',rank=n=>n===1?'A':n===11?'J':n===12?'Q':n===13?'K':String(n),last=a=>a[a.length-1],copy=o=>JSON.parse(JSON.stringify(o));let g,selected=null,history=[];

const restorationIds={'♠4':'4_of_spades','♥7':'7_of_hearts','♣2':'2_of_clubs','♦9':'9_of_diamonds'};
const restoredCards=new Set();
const restorationBase='https://perplex-mas-inventory-api.duckfoolomw.workers.dev';
const restorationPreview=new URLSearchParams(location.search).has('preview');
let restorationBusy=false, restorationReady=false;
async function syncRestorations(){
 if(restorationPreview){restorationReady=true;checkFinalVictory();return;}
 try{
 const response=await fetch(restorationBase+'/solitwist/status',{cache:'no-store'});
 if(!response.ok)throw Error();
 const data=await response.json();
 if(!Array.isArray(data.restored))throw Error();
 restoredCards.clear();data.restored.forEach(id=>restoredCards.add(id));
 restorationReady=true;render();checkFinalVictory();
 }catch(e){note('Could not load card restorations. Reopen the game to retry.');}
}
function restorationControl(c){
 let old=$('replaceCard');if(old)old.remove();
 const id=restorationIds[c.id];if(!id||restoredCards.has(id))return;
 const b=document.createElement('button');b.id='replaceCard';b.className='action';b.textContent=restorationPreview?'Replace Card (Preview)':'Replace Card';b.disabled=restorationBusy||!restorationReady;
 $('toFoundation').after(b);
 b.onclick=async()=>{
 if(restorationBusy)return;
 if(!confirm('Replace this misprinted card?'+(restorationPreview?' Preview only.':' This uses one corrected card from the shared inventory.')))return;
 restorationBusy=true;b.disabled=true;
 try{
 if(!restorationPreview){
 const username=sessionStorage.getItem('christmas-event-user');
 if(!username)throw Error('Return to the hub and log in first.');
 const response=await fetch(restorationBase+'/solitwist/restore',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,item_id:id})});
 const data=await response.json();if(!response.ok||!data.success)throw Error(data.error||'Replacement failed.');
 }
 restoredCards.add(id);render();note('Card restored!');checkFinalVictory();
 }catch(e){note(e.message||'Replacement failed. Try again.');}
 finally{restorationBusy=false;const current=$('replaceCard');if(current)current.disabled=!restorationReady;}
 };
}

function deal(){let cards=S.flatMap(s=>Array.from({length:13},(_,i)=>({s,r:i+1,id:s+(i+1),up:false})));const take=(s,r)=>cards.splice(cards.findIndex(c=>c.s===s&&c.r===r),1)[0];const front=[['♥',7],['♠',7],['♣',7],['♦',7],['♠',8],['♥',8],['♣',8]];let t=front.map(([s,r])=>[{...take(s,r),up:true}]);let rest=[];for(let r=8;r<=13;r++)for(const s of S)if(cards.some(c=>c.s===s&&c.r===r))rest.push(take(s,r));let k=0;for(let i=1;i<7;i++){let a=[];for(let j=0;j<i;j++)a.push(rest[k++]);t[i]=[...a,...t[i]]}let seed=12072026;for(let i=cards.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;let j=Math.floor(seed/4294967296*(i+1));[cards[i],cards[j]]=[cards[j],cards[i]]}return{t,stock:cards,w:[],f:S.map(()=>[]),moves:0}}
function pile(o,k,i){return k==='t'?o.t[i]:k==='w'?o.w:o.f[i]}
function card(c,back=false){let b=document.createElement('button');b.type='button';b.className='card'+(red(c.s)?' red':'')+(back?' back':'');if(back)return b;const corrected=restoredCards.has(restorationIds[c.id]);let a=document.createElement('span'),z=document.createElement('span'),p=document.createElement('span');a.className='corner';z.className='corner bottom';p.className='pip';a.innerHTML=rank(c.r)+'<br>'+c.s;z.innerHTML=(!corrected&&c.s==='♦'&&c.r===9?'6':rank(c.r))+'<br>'+(!corrected&&c.s==='♣'&&c.r===2?'♠':c.s);if(!corrected&&c.s==='♠'&&c.r===4)a.innerHTML='4<br><span style="color:#c52b3b">♠</span>';p.textContent=c.s;if(!corrected&&c.s==='♥'&&c.r===7)p.style.color='#20242a';b.append(a,z,p);b.setAttribute('aria-label',rank(c.r)+' of '+c.s);return b}
function note(t){$('message').textContent=t}
function inspect(){if(!selected){$('inspection').classList.add('hidden');return}let c=pile(g,selected.k,selected.i)[selected.j];if(!c){selected=null;$('inspection').classList.add('hidden');return}$('inspection').classList.remove('hidden');let b=card(c);b.classList.add('large');b.disabled=true;$('zoom').replaceChildren(b);$('cardName').textContent=rank(c.r)+' '+c.s;restorationControl(c)}
function render(){let w=$('tableau').clientWidth,cw=Math.floor((w-18)/7);document.documentElement.style.setProperty('--cw',cw+'px');document.documentElement.style.setProperty('--ch',Math.round(cw*1.43)+'px');$('moves').textContent='Moves: '+g.moves;$('foundCount').textContent='Foundations: '+g.f.reduce((n,p)=>n+p.length,0)+'/52';$('stockCount').textContent='Stock: '+g.stock.length;$('undo').disabled=!history.length;
$('stock').replaceChildren();if(g.stock.length){let b=card(last(g.stock),true);b.onclick=draw;$('stock').append(b)}else{let b=document.createElement('button');b.className='empty';b.textContent=g.w.length?'↻':'—';b.onclick=recycle;$('stock').append(b)}
$('waste').replaceChildren();if(g.w.length){let b=card(last(g.w));b.onclick=()=>pick('w',0,g.w.length-1);if(selected?.k==='w')b.classList.add('selected');$('waste').append(b)}
$('foundations').replaceChildren();S.forEach((s,i)=>{let box=document.createElement('div');box.className='slot';box.onclick=()=>{if(selected&&move('f',i))return;if(g.f[i].length)pick('f',i,g.f[i].length-1)};if(g.f[i].length){let b=card(last(g.f[i]));b.style.pointerEvents='none';if(selected?.k==='f'&&selected.i===i)b.classList.add('selected');box.append(b)}else box.textContent=s;$('foundations').append(box)});
$('tableau').replaceChildren();g.t.forEach((col,i)=>{let box=document.createElement('div');box.className='column';if(!col.length){let b=document.createElement('button');b.className='empty';b.textContent='K';b.onclick=()=>{if(selected&&!move('t',i))note('Only a King can enter an empty column.')};box.append(b)}col.forEach((c,j)=>{let b=card(c,!c.up);b.style.setProperty('--y',j*27+'px');if(selected?.k==='t'&&selected.i===i&&j>=selected.j)b.classList.add('selected');b.onclick=()=>pick('t',i,j);box.append(b)});$('tableau').append(box)});inspect();save()}
function save(){
 puzzleSave.write({g,previewCards:restorationPreview?[...restoredCards]:[],history:history.slice(-30),selected,code:$('codeInput').value,
  done:!$('done').classList.contains('hidden')});
}
function commit(o){history.push(copy(g));if(history.length>150)history.shift();g=o;selected=null;save();render();note('Move recorded.')}
function draw(){if(!g.stock.length)return;let o=copy(g);o.w.push({...o.stock.pop(),up:true});o.moves++;commit(o)}
function recycle(){if(g.stock.length||!g.w.length)return;let o=copy(g);o.stock=o.w.reverse().map(c=>({...c,up:false}));o.w=[];o.moves++;commit(o)}
function move(k,i){if(!selected||(selected.k===k&&selected.i===i))return false;let o=copy(g),a=pile(o,selected.k,selected.i),b=pile(o,k,i),run=a.slice(selected.j);if(!run.length||run.some(c=>!c.up)||(selected.k!=='t'&&run.length!==1))return false;for(let j=0;j<run.length-1;j++)if(run[j].r!==run[j+1].r+1||red(run[j].s)===red(run[j+1].s))return false;let c=run[0],d=last(b),valid=k==='t'?(d?d.r===c.r+1&&red(d.s)!==red(c.s):c.r===13):k==='f'&&run.length===1&&c.s===S[i]&&(d?d.r+1===c.r:c.r===1);if(!valid)return false;a.splice(selected.j);b.push(...run);if(selected.k==='t'&&a.length)last(a).up=true;o.moves++;commit(o);checkFinalVictory();return true}
function pick(k,i,j){let c=pile(g,k,i)[j];if(!c||!c.up)return;if(selected?.k===k&&selected.i===i&&selected.j===j){selected=null;render();return}if(selected&&move(k,i))return;selected={k,i,j};render();note('Inspect the enlarged card below. Tap a destination to move it.')}
let finalVictoryShown = false;

function showFinalVictory() {
 const reward=$('casinoReward'),link=$('openCasinoBook');
 link.style.display='none';
 if(restorationPreview||sessionStorage.getItem('perplex-mas-admin-token')){
   reward.textContent='Preview only · No group reward granted.';
   link.href='casino-book.html?preview=final-win';
   link.style.display='inline-block';
 }else if(!sessionStorage.getItem('christmas-event-user')){
   reward.textContent='Sign in through the Puzzle Hub and reopen SoliTwist to save your victory.';
 }else{
   reward.textContent='The Casino Book unlocks when your final victory is saved.';
   void window.recordPuzzleCompletion('solitaire',{silent:true,onSaved(){
     reward.textContent='Unlocked for everyone in Group Documents.';
     link.style.display='inline-block';
   }});
 }
 $('game').classList.add('hidden');
 $('done').classList.add('hidden');
 $('finalVictory').classList.remove('hidden');
 window.scrollTo(0, 0);
}

function checkFinalVictory() {
 if (finalVictoryShown || !restorationReady) return;
 if (!g.f.every(pile => pile.length === 13)) return;
 if (!Object.values(restorationIds).every(id => restoredCards.has(id))) return;

 finalVictoryShown = true;
 showFinalVictory();

}

$('returnFromVictory').onclick = () => {
 $('finalVictory').classList.add('hidden');
 $('game').classList.remove('hidden');
 render();
 window.scrollTo(0, 0);
};

function finish(){$('game').classList.add('hidden');$('done').classList.remove('hidden');save();window.scrollTo(0,0)}function returnGame(){try{sessionStorage.setItem('misprinted-deck-view','game')}catch(e){}$('done').classList.add('hidden');$('game').classList.remove('hidden');if(!g)g=deal();render();window.scrollTo(0,0)}
$('returnGame').onclick=e=>{e.preventDefault();returnGame();};$('undo').onclick=()=>{if(!history.length)return;g=history.pop();selected=null;save();render();note('Move undone.')};$('restart').onclick=()=>{if(!confirm('Restart Solitaire? This erases current game progress.'))return;g=deal();finalVictoryShown=false;if(restorationPreview)restoredCards.clear();$('codeInput').value='';history=[];selected=null;save();render();note('Game restarted.')};$('toFoundation').onclick=()=>{if(!selected)return;let c=pile(g,selected.k,selected.i)[selected.j];if(!move('f',S.indexOf(c.s)))note('That card cannot go to its foundation yet.')};$('deselect').onclick=()=>{selected=null;render()};$('lockForm').onsubmit=e=>{e.preventDefault();if($('codeInput').value==='4729')finish();else note('Incorrect combination. Look for four misprints.')};$('codeInput').addEventListener('input',()=>queueMicrotask(save));$('codeInput').oninput=e=>e.target.value=e.target.value.replace(/\D/g,'').slice(0,4);$('copy').onclick=async()=>{try{await navigator.clipboard.writeText('4729');$('copy').textContent='Copied!'}catch(e){$('copy').textContent='Code: 4729'}};
try{{g=deal();let saved=puzzleSave.read('misprinted-deck-v1');if(saved?.g){let all=[...saved.g.stock,...saved.g.w,...saved.g.t.flat(),...saved.g.f.flat()];if(all.length===52&&new Set(all.map(c=>c.id)).size===52){g=saved.g;history=Array.isArray(saved.history)?saved.history:[];
if(restorationPreview)for(const id of saved.previewCards||[])restoredCards.add(id);
selected=saved.selected||null;$('codeInput').value=saved.code||''}}
render();
if(saved?.done&&!new URLSearchParams(location.search).has('game'))finish();if(new URLSearchParams(location.search).has('preview')){}else if(new URLSearchParams(location.search).has('game')){try{sessionStorage.setItem('misprinted-deck-view','game')}catch(e){}}}}catch(e){g=deal();render()}

const victoryPreview = new URLSearchParams(location.search).get('preview');
if(victoryPreview==='win'||victoryPreview==='final-win'){(async()=>{try{const token=sessionStorage.getItem('perplex-mas-admin-token');if(!token)throw Error();const r=await fetch('https://perplex-mas-inventory-api.duckfoolomw.workers.dev/admin/check',{headers:{Authorization:'Bearer '+token},cache:'no-store'});if(!r.ok||!(await r.json()).authenticated)throw Error();if(victoryPreview==='final-win')showFinalVictory();else finish();const back=document.createElement('a');back.href='admin.html';back.textContent='Admin preview · Return to Admin Manager';back.style.cssText='display:block;text-align:center;padding:12px;color:inherit';document.body.prepend(back);}catch(e){location.replace('admin.html')}})();}

syncRestorations();
