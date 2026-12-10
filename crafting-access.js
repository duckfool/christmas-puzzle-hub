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
    if (!response.ok) {
      throw Object.assign(new Error(data.error || 'Crafting is unavailable.'), {
        status: response.status, retryAfter: response.headers.get('Retry-After')
      });
    }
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

  const dialog = byId('crafting');
  if (dialog) {
    const launcher = byId('openGroupCrafting');
    const table = byId('groupCraftingTable');
    const hub = byId('hubWrap');
    let openFromLink = location.hash === '#crafting';
    let checking = false;
    let session = 0;

    function openTable() {
      if (launcher.hidden || hub.hidden || dialog.open) return;
      openFromLink = false;
      dialog.showModal();
      if (table.hasChildNodes()) return;
      const mount = document.createElement('div');
      table.append(mount);
      window.mountPerplexCrafting(mount, {
        request,
        async loadItems() {
          const data = await request('/player-crafting-inventory');
          return data.items;
        },
        onCraft() { document.dispatchEvent(new Event('perplex-inventory-updated')); }
      });
    }

    function lockCrafting() {
      launcher.hidden = true;
      if (dialog.open) dialog.close();
      table.replaceChildren();
    }

    async function checkUnlock() {
      if (hub.hidden || document.hidden || checking) return;
      const activeSession = session;
      checking = true;
      try {
        const { unlocked } = await request('/crafting-access');
        if (activeSession !== session || hub.hidden) return;
        if (unlocked === true) {
          launcher.hidden = false;
          if (openFromLink) openTable();
        } else {
          lockCrafting();
        }
      } catch {
        // Retry on the next check.
      } finally {
        if (activeSession === session) checking = false;
      }
    }

    launcher.onclick = openTable;
    byId('loginForm').addEventListener('submit', checkUnlock);
    byId('logoutButton').addEventListener('click', () => {
      session++;
      checking = false;
      lockCrafting();
    });
    window.addEventListener('pageshow', checkUnlock);
    window.addEventListener('hashchange', () => {
      openFromLink = location.hash === '#crafting';
      if (openFromLink && !launcher.hidden) openTable();
      else if (openFromLink) checkUnlock();
    });
    document.addEventListener('visibilitychange', checkUnlock);
    window.setInterval(checkUnlock, 30000);
  }
})();
