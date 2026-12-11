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

  function mountGroupTable(root, onCraft = () => {}) {
    window.mountPerplexCrafting(root, {
      request,
      async loadItems() {
        const data = await request('/player-crafting-inventory');
        return data.items;
      },
      onCraft
    });
  }

  window.PerplexGroupCrafting = {
    async isUnlocked() {
      const data = await request('/crafting-access');
      return data.unlocked === true;
    },
    mount: mountGroupTable
  };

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
    let retryAfter = 0;
    let retryTimer;
    const cacheKey = 'perplex-crafting-unlocked-at';
    const cacheLifetime = 5 * 60 * 1000;

    function restoreShortcut() {
      if (hub.hidden || !launcher.hidden) return;
      try {
        const confirmedAt = Number(sessionStorage.getItem(cacheKey));
        if (confirmedAt > 0 && Date.now() - confirmedAt < cacheLifetime) launcher.hidden = false;
      } catch {
        // The live status still works when session storage is unavailable.
      }
    }

    function rememberUnlock(unlocked) {
      try {
        if (unlocked) sessionStorage.setItem(cacheKey, String(Date.now()));
        else sessionStorage.removeItem(cacheKey);
      } catch {
        // Session storage is only used during refresh.
      }
    }

    function openTable() {
      if (launcher.hidden || hub.hidden || dialog.open) return;
      openFromLink = false;
      dialog.showModal();
      if (table.hasChildNodes()) return;
      const mount = document.createElement('div');
      table.append(mount);
      mountGroupTable(mount, () => document.dispatchEvent(new Event('perplex-inventory-updated')));
    }

    function lockCrafting() {
      launcher.hidden = true;
      if (dialog.open) dialog.close();
      table.replaceChildren();
    }

    async function checkUnlock() {
      if (hub.hidden || document.hidden || checking || Date.now() < retryAfter) return;
      const activeSession = session;
      checking = true;
      try {
        const { unlocked } = await request('/crafting-access');
        if (activeSession !== session || hub.hidden) return;
        if (typeof unlocked !== 'boolean') return;
        clearTimeout(retryTimer);
        retryTimer = undefined;
        rememberUnlock(unlocked);
        if (unlocked) {
          launcher.hidden = false;
          if (openFromLink) openTable();
        } else {
          lockCrafting();
        }
      } catch (error) {
        if (activeSession !== session || hub.hidden) return;
        const seconds = Number(error.retryAfter);
        if (error.status === 429) {
          retryAfter = Date.now() + (seconds > 0 ? seconds * 1000 : 60000);
        } else if (retryTimer === undefined) {
          retryTimer = setTimeout(checkUnlock, 3000);
        }
      } finally {
        if (activeSession === session) checking = false;
      }
    }

    function checkOnEntry() {
      restoreShortcut();
      return checkUnlock();
    }

    launcher.onclick = openTable;
    byId('loginForm').addEventListener('submit', checkOnEntry);
    byId('logoutButton').addEventListener('click', () => {
      session++;
      checking = false;
      clearTimeout(retryTimer);
      retryTimer = undefined;
      lockCrafting();
    });
    window.addEventListener('pageshow', checkOnEntry);
    checkOnEntry();
    window.addEventListener('hashchange', () => {
      openFromLink = location.hash === '#crafting';
      if (openFromLink && !launcher.hidden) openTable();
      else if (openFromLink) checkUnlock();
    });
    document.addEventListener('visibilitychange', checkUnlock);
    window.setInterval(checkUnlock, 30000);
  }
})();
