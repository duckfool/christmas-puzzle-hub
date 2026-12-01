(function(){
const mode=new URLSearchParams(location.search).get('preview');
if(mode!=='play')return;
document.documentElement.style.visibility='hidden';
(async()=>{try{
const token=sessionStorage.getItem('perplex-mas-admin-token');if(!token)throw Error();
const r=await fetch('https://perplex-mas-inventory-api.duckfoolomw.workers.dev/admin/check',{headers:{Authorization:'Bearer '+token},cache:'no-store'});if(!r.ok||!(await r.json()).authenticated)throw Error();
const bar=document.createElement('div');bar.style.cssText='position:sticky;top:0;z-index:9999;background:#f4d68b;color:#222;padding:10px;text-align:center;font: bold 14px system-ui';
bar.textContent='Development Mode · No player progress saved';
const actions=document.createElement('div');actions.style.cssText='display:flex;justify-content:center;gap:12px;margin-top:8px;flex-wrap:wrap';
for(const [label,href] of [['Return to Admin','admin.html'],['Reset / Replay',location.pathname+'?preview=play'],['Preview Victory',location.pathname+'?preview=win']]){const a=document.createElement('a');a.href=href;a.textContent=label;a.style.color='#222';actions.append(a)}
bar.append(actions);document.body.prepend(bar);
for(const a of document.querySelectorAll('a[href="home.html"]'))a.href='admin.html';
const replay=document.getElementById('returnGame');if(replay)replay.href=location.pathname+'?preview=play';
document.documentElement.style.visibility='';
}catch(e){location.replace('admin.html')}})();
})();