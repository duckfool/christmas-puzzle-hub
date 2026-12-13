(function(){
const managed = document.currentScript?.hasAttribute('data-managed-preview');
const mode = new URLSearchParams(location.search).get('preview');

window.showPerplexDevelopmentHeader = function (links = []) {
  const bar=document.createElement('div');bar.style.cssText='position:sticky;top:0;z-index:9999;background:#f4d68b;color:#222;padding:10px;text-align:center;font: bold 14px system-ui';
  bar.textContent='Development Mode · No player progress saved';
  const actions=document.createElement('div');actions.style.cssText='display:flex;justify-content:center;gap:12px;margin-top:8px;flex-wrap:wrap';
  for (const [label, href, onClick] of [
    ['Return to Admin', 'admin.html'],
    ...links
  ]) {
    const link = document.createElement('a');
    link.href = href;
    link.textContent = label;
    link.style.color = '#222';
    if (onClick) link.addEventListener('click', onClick);
    actions.append(link);
  }
  bar.append(actions);
  document.body.prepend(bar);
};

if (managed || mode !== 'play') return;
document.documentElement.style.visibility = 'hidden';
(async()=>{try{
const token=sessionStorage.getItem('perplex-mas-admin-token');if(!token)throw Error();
const r=await fetch('https://perplex-mas-inventory-api.duckfoolomw.workers.dev/admin/check',{headers:{Authorization:'Bearer '+token},cache:'no-store'});if(!r.ok||!(await r.json()).authenticated)throw Error();
window.showPerplexDevelopmentHeader([
  ['Reset / Replay', location.pathname+'?preview=play',()=>window.puzzleSave?.reset()],
  ['Preview Victory', location.pathname+'?preview=win']
]);
for(const a of document.querySelectorAll('a[href="home.html"]'))a.href='admin.html';
const replay=document.getElementById('returnGame');if(replay)replay.href=location.pathname+'?preview=play';
document.documentElement.style.visibility='';
}catch(e){location.replace('admin.html')}})();
})();
