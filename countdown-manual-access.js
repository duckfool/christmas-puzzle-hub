(() => {
  'use strict';
  const hubLink = document.getElementById('bombManualLink');
  const manual = document.getElementById('manualContents');
  const notice = document.getElementById('manualAccessStatus');
  const api = 'https://perplex-mas-inventory-api.duckfoolomw.workers.dev';
  let previousPlayer;
  let requestId = 0;
  let pending = false;

  function getPlayer() {
    try { return sessionStorage.getItem('christmas-event-user'); }
    catch { return null; }
  }

  async function get(path) {
    const response = await fetch(api + path, { cache: 'no-store' });
    if (!response.ok) throw new Error('Could not check manual access');
    return response.json();
  }

  async function availability(player) {
    if (!player) return 'Sign in to the Puzzle Hub to open the manual.';
    const { puzzles } = await get('/player-puzzles?username=' + encodeURIComponent(player));
    if (!Array.isArray(puzzles)) throw new Error('Invalid puzzle list');
    if (puzzles.some(puzzle => puzzle.puzzle_id === 'christmas-countdown')) {
      return 'The manual is for teammates who are not assigned to The Christmas Countdown.';
    }
    const { items } = await get('/player-inventory');
    if (!Array.isArray(items)) throw new Error('Invalid inventory');
    return items.some(item => item.item_id === 'bomb_defusal_manual' && Number(item.quantity) > 0)
      ? '' : 'The group has not unlocked the Bomb Defusal Manual yet.';
  }

  function render(message) {
    if (hubLink) hubLink.hidden = Boolean(message);
    if (manual) {
      manual.hidden = Boolean(message);
      notice.hidden = !message;
      notice.textContent = message;
    }
  }

  async function refresh(force = false) {
    const player = getPlayer();
    if (!force && pending && previousPlayer === player) return;
    if (previousPlayer !== player && hubLink) hubLink.hidden = true;
    previousPlayer = player;
    const id = ++requestId;
    pending = true;
    let message;
    try { message = await availability(player); }
    catch { message = 'Could not check manual access. Try refreshing this page.'; }
    if (id !== requestId) return;
    pending = false;
    if (getPlayer() === player) render(message);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void refresh();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) void refresh(true);
  });
  if (hubLink) {
    document.getElementById('loginForm').addEventListener('submit', () => { void refresh(true); });
    document.getElementById('logoutButton').addEventListener('click', () => { void refresh(true); });
    document.addEventListener('perplex-inventory-updated', () => { void refresh(true); });
    window.setInterval(() => {
      if (!document.hidden && getPlayer()) void refresh();
    }, 20000);
  }
  void refresh();
})();
