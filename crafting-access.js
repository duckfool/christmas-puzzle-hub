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
    const detail = byId('snowfieldRewardDetail');
    const retry = byId('retrySnowfieldReward');
    const link = byId('openSnowfieldCrafting');
    const view = byId('viewSnowfieldReward');
    const preview = new URLSearchParams(location.search).has('preview');
    let pending = false;

    function showReward() {
      view.hidden = false;
      if (!reward.open) reward.showModal();
    }

    function showStatus(title, message = '') {
      status.textContent = title;
      detail.textContent = message;
      detail.hidden = !message;
    }

    async function unlock() {
      if (pending || !link.hidden) return;
      retry.hidden = true;
      if (preview) {
        showStatus('Crafting unlocked!', 'Preview only. The group’s crafting access hasn’t changed.');
        return;
      }
      const username = sessionStorage.getItem('christmas-event-user');
      if (!username || username === 'admin' || sessionStorage.getItem('perplex-mas-admin-token')) {
        showStatus('Player sign-in required', 'Sign in as an assigned player before playing to unlock crafting for the group.');
        return;
      }
      pending = true;
      showStatus('Unlocking crafting…');
      try {
        const completion = await request('/puzzle-complete', 'POST', { username, puzzle_id: 'snowfield' });
        if (completion.success !== true) throw new Error('Completion was not confirmed.');
        const { unlocked } = await request('/crafting-access');
        if (unlocked !== true) throw new Error('Unlock was not confirmed.');
        showStatus('Crafting unlocked!', 'Everyone can now craft from the Puzzle Hub.');
        link.hidden = false;
      } catch {
        showStatus('Crafting unlock couldn’t be confirmed.', 'Try again to finish saving the group unlock.');
        retry.hidden = false;
      } finally {
        pending = false;
      }
    }

    view.onclick = showReward;
    retry.onclick = unlock;
    window.unlockSnowfieldCrafting = () => {
      showReward();
      return unlock();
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
