window.phaseTwo=(()=>{
 const players={chaosonlyone:'Christian',dare05:'Darius',dristian11:'Dristian',silvrhawkeye:'Jacob',headword_:'Ed',presidentbeast0:'Yerlin',crimsonfrost:'RJ',mattyice:'Matt',megasnorlax927:'Joe',j_schwalls:'Girlfriends'};
 const id='memorygrid';
 const base='https://perplex-mas-inventory-api.duckfoolomw.workers.dev';
 async function read(path){
   const res=await fetch(base+path,{cache:'no-store'});
   if(!res.ok)throw Error('Progress unavailable');
   return res.json();
 }
 async function puzzles(user){
   const data=await read('/player-puzzles?username='+encodeURIComponent(user));
   if(!Array.isArray(data.puzzles))throw Error('Assignments unavailable');
   return data.puzzles;
 }
 async function allowed(user,own){
   if(!Object.hasOwn(players,user))return false;
   own=own||await puzzles(user);
   if(!own.some(p=>p.puzzle_id===id))return false;
   const groups=await Promise.all(Object.keys(players).map(name=>name===user?own:puzzles(name)));
   const originals=groups.flat().filter(p=>p.puzzle_id!==id&&p.puzzle_id!=='quickmaths'&&p.puzzle_id!=='checkmate'&&p.puzzle_id!=='hollyroller');
   // Require all nine original games even if an assignment is missing.
   if(new Set(originals.map(p=>p.puzzle_id)).size<9)return false;
   const pending=originals.filter(p=>Number(p.completed)!==1);
   if(!pending.length)return true;
   if(pending.some(p=>p.puzzle_id!=='minecraftmining'))return false;
   return miningProgress.ironCleared(await read('/mining-stage'));
 }
 return {id,players,allowed,puzzles};
})();