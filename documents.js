(() => {
  'use strict';

  const docs = window.PerplexDocuments;
  const list = document.getElementById('documentList');
  const status = document.getElementById('documentStatus');
  const retry = document.getElementById('retryDocuments');
  const scores = [
    ['Jingle Bells', 'Jingle_Bells'],
    ['Zelda’s Lullaby', 'Zeldas_Lullaby'],
    ['Menu Theme', 'Plants_vs_Zombies'],
    ['Ground Theme', 'Super_Mario_Bros'],
    ['Megalovania', 'Megalovania'],
    ['One Beer', 'One_Beer']
  ];
  let requestId = 0;

  function link(text, url) {
    const anchor = document.createElement('a');
    anchor.textContent = text;
    anchor.href = url;
    return anchor;
  }

  function card(item,unlocked) {
    const article = document.createElement('article');
    article.id = item.item_id;
    const title = document.createElement('h2');
    title.textContent = item.name || 'Document';
    if(item.item_id !== 'the_cipher') article.append(title);
    const { description, url } = docs.metadata(item);
    if (description) {
      const copy = document.createElement('p');
      copy.textContent = description;
      article.append(copy);
    }
    const target = docs.documentUrl(url);
    if (item.item_id === 'the_cipher') {
      const artwork = 'assets/documents/cipher.webp?v=4';
      const full = link('', artwork);
      const image = document.createElement('img');
      image.className = 'document-artwork';
      image.src = artwork;
      image.alt = 'Christmas card: V S J W U G U G S L. O G G F W K W N W F.';
      full.append(image);
      article.append(full);
    } else if (item.item_id === 'map') {
      const artwork = 'assets/documents/mining-expedition-map.webp';
      const fullSize = link('', artwork);
      const image = document.createElement('img');
      image.className = 'document-artwork';
      image.src = artwork;
      image.alt = 'Open full-size map showing a red X beside the middle house';
      image.width = 1254;
      image.height = 1254;
      fullSize.append(image);
      article.append(fullSize);
    } else if (target) {
      article.append(link('Open document', target));
    } else if (!url && item.item_id === docs.sheetMusicId) {
      const files = document.createElement('ul');
      for (const [name, file] of scores) {
        const entry = document.createElement('li');
        entry.append(link(name + ' (PDF)', 'assets/documents/' + file + '_Sheet_Music.pdf'));
        if(unlocked){
          const score=document.createElement('details');
          const summary=document.createElement('summary');
          summary.textContent='Inspect '+name;
          const page=document.createElement('img');
          page.src='assets/documents/'+file+'_Sheet_Music.webp';
          page.alt=name+' sheet music';page.loading='lazy';
          score.append(summary,page);entry.prepend(score);
        }
        files.append(entry);
      }
      article.append(files);
    }
    if(item.journalPages){
      for(const page of item.journalPages){
        const details=document.createElement('details');
        const title=document.createElement('summary');
        title.textContent='Journal Entry '+page;
        title.style.cssText='padding:14px 0;cursor:pointer;color:#ffe2a2;font-weight:bold';
        const path=window.MazeJournal.url(page);
        const full=link('',path);
        const image=document.createElement('img');
        image.alt=title.textContent;image.loading='lazy';image.src=path;
        image.style.cssText='display:block;width:100%;height:auto';
        full.append(image);details.append(title,full);article.append(details);
      }
    }
    window.DocumentGlass.attach(article,article,unlocked,item.item_id==='the_cipher');
    return article;
  }

  async function loadDocuments() {
    const request = ++requestId;
    const username = docs.player();
    retry.hidden = true;
    if (!username) {
      list.replaceChildren();
      status.textContent = 'Sign in from the Puzzle Hub to see your group’s documents.';
      return;
    }
    try {
      const { items } = await docs.get('/player-inventory');
      if (!Array.isArray(items)) throw Error('Invalid inventory response');
      const documents = await docs.visibleDocuments(items, username);
      if (request !== requestId || docs.player() !== username) return;
      window.DocumentGlass.stop();
      const unlocked=window.DocumentGlass.available(items);
      list.replaceChildren(...documents.map(item=>card(item,unlocked)));
      status.textContent = documents.length ? '' : 'Your group hasn’t unlocked any documents you can view yet.';
      const focus = document.getElementById(location.hash.slice(1));
      if (focus?.parentNode === list) focus.scrollIntoView();
    } catch {
      if (request !== requestId) return;
      status.textContent = 'Could not load group documents.';
      retry.hidden = false;
    }
  }

  retry.addEventListener('click', loadDocuments);
  window.addEventListener('pageshow', event => { if (event.persisted) void loadDocuments(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void loadDocuments(); });
  void loadDocuments();
})();
