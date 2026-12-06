(() => {
  const api = 'https://perplex-mas-inventory-api.duckfoolomw.workers.dev';
  const byId = id => document.getElementById(id);

  async function request(path, method = 'GET', body) {
    const response = await fetch(api + path, {
      method,
      cache: 'no-store',
      ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Crafting is unavailable.');
    return data;
  }

  const reward = byId('snowfieldReward');
  if (reward) {
    const status = byId('snowfieldRewardStatus');
    const retry = byId('retrySnowfieldReward');
    const link = byId('openSnowfieldCrafting');
    let pending = false;
    window.unlockSnowfieldCrafting = retry.onclick = async () => {
      if (pending || !link.hidden || new URLSearchParams(location.search).has('preview')) return;
      reward.hidden = false;
      retry.hidden = true;
      status.textContent = 'Unlocking crafting for everyone…';
      const username = sessionStorage.getItem('christmas-event-user');
      if (!username || username === 'admin' || sessionStorage.getItem('perplex-mas-admin-token')) {
        status.textContent = 'Sign in as a player before starting Snowfield to unlock crafting for the group.';
        return;
      }
      pending = true;
      try {
        const completion = await request('/puzzle-complete', 'POST', { username, puzzle_id: 'snowfield' });
        if (completion.success !== true) throw new Error('Completion was not confirmed.');
        const { unlocked } = await request('/crafting-access');
        if (unlocked !== true) throw new Error('Unlock was not confirmed.');
        status.textContent = 'Crafting is unlocked for everyone!';
        link.hidden = false;
      } catch {
        status.textContent = 'Couldn’t unlock crafting. Your Snowfield win is still on screen.';
        retry.hidden = false;
      } finally {
        pending = false;
      }
    };
  }

  const section = byId('crafting');
  if (section) {
    const launcher = byId('openGroupCrafting');
    const table = byId('groupCraftingTable');

    function openTable() {
      launcher.setAttribute('aria-expanded', String(table.hidden));
      table.hidden = !table.hidden;
      if (table.hidden || table.hasChildNodes()) return;
      window.mountPerplexCrafting(table, {
        request,
        async loadItems() {
          const data = await request('/player-crafting-inventory');
          return data.items;
        },
        onCraft() { document.dispatchEvent(new Event('perplex-inventory-updated')); }
      });
    }

    async function checkUnlock() {
      if (!section.hidden) return;
      try {
        const { unlocked } = await request('/crafting-access');
        if (unlocked !== true || !section.hidden) return;
        section.hidden = false;
        if (location.hash === '#crafting' && table.hidden) {
          openTable();
          section.scrollIntoView();
        }
      } catch {
        // A later visit or return to the tab can retry.
      }
    }

    launcher.onclick = openTable;
    window.addEventListener('pageshow', checkUnlock);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) checkUnlock();
    });
  }
})();
