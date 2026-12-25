(() => {
  'use strict';

  const api = 'https://perplex-mas-inventory-api.duckfoolomw.workers.dev';
  const manualId = 'bomb_defusal_manual';
  const sheetMusicId = 'sheet_music';
  const defaultDocuments = new Map([[manualId, 'countdown-manual.html'], [sheetMusicId, '']]);
  const metadataPattern = /(?:^|\n)\[inventory:(item|document)(?:\|([^\]\r\n]*))?\]$/;

  function player() {
    try { return sessionStorage.getItem('christmas-event-user'); }
    catch { return null; }
  }

  function documentUrl(value) {
    if (!value) return '';
    try {
      const url = new URL(value, location.href);
      return (url.protocol === 'https:' || url.origin === location.origin) &&
        !url.username && !url.password && ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch {
      return '';
    }
  }

  function metadata(item) {
    if(item.journalPages)return {...metadata({...item,journalPages:null}),section:'document'};
    const text = String(item.description || '');
    const match = text.match(metadataPattern);
    const defaultUrl = defaultDocuments.get(item.item_id) || '';
    if (!match) {
      return { section: defaultDocuments.has(item.item_id) ? 'document' : 'item', description: text, url: defaultUrl };
    }
    let url = '';
    try { url = match[2] ? decodeURIComponent(match[2]) : defaultUrl; }
    catch { /* An invalid URL is handled as blank. */ }
    return { section: match[1], description: text.slice(0, match.index), url };
  }

  function encodeDescription(description, section, url, itemId) {
    if (section === 'item' && !defaultDocuments.has(itemId)) return description;
    const suffix = url && section === 'document' ? '|' + encodeURIComponent(url) : '';
    return [description, '[inventory:' + section + suffix + ']'].filter(Boolean).join('\n');
  }

  async function get(path) {
    const response = await fetch(api + path, { cache: 'no-store' });
    if (!response.ok) throw Error('Could not load ' + path.split('?')[0]);
    const data=await response.json();
    if(path==='/player-inventory'&&Array.isArray(data.items)&&window.MazeJournal)data.items=window.MazeJournal.combine(data.items);
    return data;
  }

  async function visibleDocuments(items, username) {
    if (!username) return [];
    const documents = items.filter(item => Number(item.quantity) > 0 && metadata(item).section === 'document');
    if(window.CasinoAccess && !documents.some(item=>item.item_id==='casino_book')){
      try{
        if(await window.CasinoAccess.unlocked())documents.push({
          item_id:'casino_book',name:'The Casino Book',quantity:1,max_quantity:1,
          image_url:new URL('casino-book.svg',location.href).href,
          description:encodeDescription('SoliTwist reward · Strategy guides for all five tables.','document','casino-book.html','casino_book')
        });
      }catch{ /* Other group documents remain usable if progress is offline. */ }
    }
    if (!documents.some(item => item.item_id === manualId)) return documents;

    try {
      const { puzzles } = await get('/player-puzzles?username=' + encodeURIComponent(username));
      if (Array.isArray(puzzles) && !puzzles.some(puzzle => puzzle.puzzle_id === 'christmas-countdown')) {
        return documents;
      }
    } catch {
      // Keep the other documents available if the manual assignment check fails.
    }
    return documents.filter(item => item.item_id !== manualId);
  }

  window.PerplexDocuments = { api, manualId, sheetMusicId, player, documentUrl, metadata, encodeDescription, get, visibleDocuments };
})();
