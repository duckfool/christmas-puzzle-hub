// SoliTwist reports completion only for the restored deck and four full foundations.
window.CasinoAccess=(()=>{
 async function unlocked(){
   const user=sessionStorage.getItem('christmas-event-user');
   if(!user||!window.phaseTwo)return false;
   const {players,puzzles}=window.phaseTwo;
   const completed=async name=>(await puzzles(name)).some(p=>p.puzzle_id==='solitaire'&&Number(p.completed)===1);
   // Check the current solver first, then allow changes to the assignment.
   const first=Object.hasOwn(players,user)?user:'j_schwalls';
   const status=await fetch('https://perplex-mas-inventory-api.duckfoolomw.workers.dev/solitwist/status',{cache:'no-store'});
   if(!status.ok)throw Error();
   const {restored}=await status.json();
   if(!['4_of_spades','7_of_hearts','2_of_clubs','9_of_diamonds'].every(id=>restored.includes(id)))return false;
   if(await completed(first))return true;
   const others=Object.keys(players).filter(n=>n!==first);
   for(const name of ['j_schwalls',...others.filter(n=>n!=='j_schwalls')]){
     if(name!==first && await completed(name))return true;
   }
   return false;
 }
 return {unlocked};
})();