(() => {
  'use strict';

  const api = 'https://perplex-mas-inventory-api.duckfoolomw.workers.dev';
  const inventoryGrid = document.getElementById('inventory-grid');
  const supportedPickaxes = new Set(['wooden_pickaxe', 'stone_pickaxe', 'iron_pickaxe', 'diamond_pickaxe']);
  const previewMode = new URLSearchParams(location.search).get('preview');
  const buttons = [...document.querySelectorAll('.stone')];
  const byId = id => document.getElementById(id);
  const status = byId('status');
  const progress = byId('progress');
  const check = byId('check');
  const advance = byId('advance');
  const craftOpen = byId('mine-craft-open');
  const craftDialog = byId('mine-crafting');
  const crafting = window.PerplexGroupCrafting;
  let stage = 1;
  const holdTime = 2500;
  const crackFrameCount = 10;
  const crackSprite = new Image();
  crackSprite.src = 'images/mining-cracks.png';
  const fragments = [
    [30, 30, 12, -140, -95], [48, 26, 9, 30, -155], [60, 30, 13, 115, -95],
    [23, 53, 9, -170, 30], [44, 50, 16, -45, 110], [65, 56, 10, 125, 75],
    [30, 66, 11, -70, 120], [58, 69, 8, 80, 165]
  ];
  let mined = new Set();
  let pickaxe;
  let pickaxeIds = new Set();
  let inventory = [];
  const foregroundRefreshInterval = 30000;
  let lastRefreshAt = -Infinity;
  let miningRetryAt = 0;
  let loading = false;
  let saving = false;
  let press;

  if (previewMode) {
    byId('preview').hidden = false;
    byId('back').href = 'admin.html';
    byId('back').textContent = '← Admin Manager';
  }

  async function request(stone) {
    if (previewMode) {
      return {
        mined: stone ? [...mined, stone] : previewMode === 'win' ? ['left', 'right'] : [...mined],
        pickaxes: inventory.filter(item => supportedPickaxes.has(item.item_id)),
        awarded: Boolean(stone)
      };
    }

    const response = await fetch(api + '/mining-stage', {
      cache: 'no-store',
      ...(stone && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stone, pickaxe: pickaxe.item_id }) })
    });
    if (response.status === 429 && stone) {
      const retryAfter = response.headers.get('Retry-After');
      const delay = retryAfter && /^\d+$/.test(retryAfter)
        ? Number(retryAfter) * 1000
        : Date.parse(retryAfter) - Date.now();
      miningRetryAt = Date.now() + (Number.isFinite(delay) ? Math.max(0, delay) : 30000);
      throw new Error(miningRetryMessage());
    }
    const data = await response.json();
    if (response.status === 404) throw new Error('Live mining is waiting for its inventory connection.');
    if (!response.ok) throw new Error(data.error || 'Mining couldn’t load. Try again.');
    return data;
  }

  function miningRetryMessage() {
    const seconds = Math.max(0, Math.ceil((miningRetryAt - Date.now()) / 1000));
    return seconds > 0
      ? 'The server is limiting mining requests. Try this stone again in ' + seconds + ' seconds.'
      : 'The server is limiting mining requests. Try this stone again in a moment.';
  }

  function renderInventory() {
    const activeItem = document.activeElement?.dataset.itemId;
    inventoryGrid.replaceChildren();
    if (!inventory.length) {
      const message = document.createElement('p');
      message.className = 'inventory-empty';
      message.textContent = 'No items available.';
      inventoryGrid.append(message);
      return;
    }

    for (const item of inventory) {
      const usable = pickaxeIds.has(item.item_id);
      const tile = document.createElement(usable ? 'button' : 'div');
      tile.className = 'inventory-slot';
      if (usable) {
        tile.type = 'button';
        tile.dataset.itemId = item.item_id;
        tile.setAttribute('aria-pressed', String(pickaxe?.item_id === item.item_id));
        tile.disabled = saving || loading;
        tile.onclick = () => {
          if (saving || loading) return;
          if (press) cancelPress();
          pickaxe = item;
          render();
          if (stage === 1 && mined.size < buttons.length) status.textContent = 'Hold a stone to mine it.';
        };
      } else {
        tile.classList.add('unusable');
      }

      const image = item.image_url;
      const icon = document.createElement(image && /^https:\/\//i.test(image) ? 'img' : 'span');
      icon.className = 'inventory-icon';
      if (icon.tagName === 'IMG') {
        icon.alt = '';
        icon.src = image;
      } else {
        icon.setAttribute('aria-hidden', 'true');
        const symbols = { wooden_plank: '🟫', stick: '🪵', cobblestone: '🪨' };
        icon.textContent = usable ? '⛏️' : symbols[item.item_id] || '▪';
      }
      const name = document.createElement('span');
      name.textContent = item.name;
      const count = document.createElement('span');
      count.className = 'inventory-count';
      count.textContent = '×' + item.quantity;
      tile.append(icon, name, count);
      inventoryGrid.append(tile);
      if (usable && item.item_id === activeItem && !tile.disabled) tile.focus();
    }
  }

  function render(animateStone) {
    const left = buttons.length - mined.size;
    const icon = byId('tool-image');
    const image = pickaxe?.image_url;
    icon.hidden = !(image && /^https:\/\//i.test(image));
    if (!icon.hidden) icon.src = image;
    else icon.removeAttribute('src');
    byId('tool-name').textContent = pickaxe?.name || 'No pickaxe equipped';
    byId('remaining').textContent = left + ' stone left';
    status.classList.toggle('complete', left === 0);
    for (const button of buttons) {
      const stone = button.dataset.stone;
      const broken = mined.has(stone);
      if (broken && !button.classList.contains('broken') && stone === animateStone) {
        scatterStone(button);
      }
      button.classList.toggle('broken', broken);
      button.setAttribute('aria-disabled', String(broken || !pickaxe || saving || loading));
      const position = button.dataset.position;
      button.setAttribute('aria-label', broken ? position + ' stone mined, bedrock behind it' : 'Mine ' + position + ' stone');
    }
    advance.hidden = stage !== 1 || left > 0 || saving;
    check.disabled = loading || saving;
    renderInventory();
  }

  function update(data, animateStone) {
    mined = new Set(data.mined);
    pickaxeIds = new Set(data.pickaxes.map(item => item.item_id));
    pickaxe = inventory.find(item => item.item_id === pickaxe?.item_id && pickaxeIds.has(item.item_id));
    render(animateStone);
  }

  async function loadInventory() {
    const docs = window.PerplexDocuments;
    const { items } = await docs.get('/player-inventory');
    if (!Array.isArray(items)) throw new Error('Unexpected inventory response.');
    const selectedId = pickaxe?.item_id;
    inventory = items.filter(item => Number(item.quantity) > 0 && docs.metadata(item).section !== 'document');
    pickaxe = inventory.find(item => item.item_id === selectedId);
  }

  function showStage(next) {
    if (next === 2 && (mined.size !== buttons.length || saving)) return;
    stage = next;
    const second = stage === 2;
    byId('hall').dataset.stage = String(stage);
    byId('front-wall').hidden = second;
    byId('rear-wall').setAttribute('aria-hidden', String(!second));
    byId('stage-title').textContent = second ? 'Stage 2 · Bedrock' : 'Stage 1 · Stone';
    byId('remaining').hidden = second;
    byId('mining-meter').hidden = second;
    byId('back-stage').hidden = !second;
    render();
    if (second) status.textContent = 'The next wall is all bedrock.';
    else status.textContent = 'Stage 1 cleared.';
    byId('stage-title').focus();
  }

  async function refreshCraftingAccess() {
    try {
      const unlocked = await crafting.isUnlocked();
      craftOpen.hidden = !unlocked;
      if (!unlocked && craftDialog.open) craftDialog.close();
    } catch {
      // A network failure does not change the last confirmed unlock.
    }
  }

  function openCrafting() {
    if (craftOpen.hidden || craftDialog.open) return;
    cancelPress();
    const mount = document.createElement('div');
    byId('mine-craft-table').replaceChildren(mount);
    craftDialog.showModal();
    crafting.mount(mount, refresh);
  }

  async function refresh() {
    if (press || saving || loading) return;
    loading = true;
    lastRefreshAt = performance.now();
    render();
    refreshCraftingAccess();
    try {
      await loadInventory();
      update(await request());
      if (stage === 2 && mined.size < buttons.length) showStage(1);
      status.textContent = stage === 2 ? 'The next wall is all bedrock.'
        : mined.size === buttons.length ? 'Stage 1 cleared. Both stones were mined.'
          : pickaxe ? 'Hold a stone to mine it.'
            : pickaxeIds.size ? 'Choose a pickaxe from Group Inventory.'
              : 'Equip any pickaxe to start mining.';
    } catch (error) {
      status.textContent = error.message || 'Group Inventory couldn’t load.';
    } finally {
      loading = false;
      render();
    }
  }

  function scatterStone(button) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const colors = ['#737473', '#989c99', '#555855', '#828483'];
    for (const [index, [left, top, size, dx, dy]] of fragments.entries()) {
      const fragment = document.createElement('span');
      fragment.className = 'stone-fragment';
      fragment.setAttribute('aria-hidden', 'true');
      fragment.style.left = left + '%';
      fragment.style.top = top + '%';
      fragment.style.width = size + '%';
      fragment.style.background = colors[index % colors.length];
      fragment.style.setProperty('--dx', dx + '%');
      fragment.style.setProperty('--dy', dy + '%');
      button.append(fragment);
      setTimeout(() => fragment.remove(), 350);
    }
  }

  function drawCracks(canvas, fraction) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (fraction > 0 && crackSprite.naturalWidth > 0) {
      const frameIndex = Math.min(crackFrameCount - 1, Math.floor(fraction * crackFrameCount));
      const { width, height } = canvas;
      ctx.drawImage(crackSprite, frameIndex * width, 0, width, height, 0, 0, width, height);
    }
    progress.style.transform = 'scaleX(' + fraction + ')';
  }

  function cancelPress(keepCracks = false) {
    if (!press) return;
    cancelAnimationFrame(press.frame);
    clearTimeout(press.timer);
    if (!keepCracks) drawCracks(press.canvas, 0);
    press = undefined;
  }

  async function mine(stone, canvas) {
    saving = true;
    render();
    status.textContent = 'Breaking stone…';
    try {
      const data = await request(stone);
      update(data, stone);
      const complete = mined.size === buttons.length;
      const gain = data.awarded ? (previewMode ? 'Preview drop: Cobblestone +1. ' : 'Cobblestone +1. ')
        : 'That stone was already mined. ';
      status.textContent = gain + (complete ? 'Stage 1 cleared!' : 'One stone left.');
      if (!previewMode) {
        try {
          await loadInventory();
        } catch {
          status.textContent += ' Refresh inventory to see the new count.';
        }
        document.dispatchEvent(new Event('perplex-inventory-updated'));
      }
    } catch (error) {
      status.textContent = error.message;
    } finally {
      saving = false;
      drawCracks(canvas, 0);
      render();
    }
  }

  function finishPress() {
    if (!press) return;
    const { button, canvas } = press;
    drawCracks(canvas, 1);
    cancelPress(true);
    mine(button.dataset.stone, canvas);
  }

  function release(key) {
    if (!press || press.key !== key) return;
    if (performance.now() - press.started >= holdTime) finishPress();
    else cancelPress();
  }

  function begin(button, key) {
    if (stage !== 1 || press || saving || loading || !pickaxe || mined.has(button.dataset.stone)) return;
    if (Date.now() < miningRetryAt) {
      status.textContent = miningRetryMessage();
      return;
    }
    const started = performance.now();
    const canvas = button.querySelector('canvas');
    press = { button, canvas, key, started };
    function animate(now) {
      const fraction = Math.min(1, Math.max(0, (now - started) / holdTime));
      drawCracks(canvas, fraction);
      if (fraction < 1) press.frame = requestAnimationFrame(animate);
    }
    press.frame = requestAnimationFrame(animate);
    press.timer = setTimeout(finishPress, holdTime);
  }

  for (const button of buttons) {
    button.addEventListener('contextmenu', event => event.preventDefault());
    button.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      begin(button, event.pointerId);
      if (press?.key === event.pointerId) button.setPointerCapture(event.pointerId);
    });
    button.addEventListener('pointerup', event => release(event.pointerId));
    for (const eventName of ['pointercancel', 'lostpointercapture']) {
      button.addEventListener(eventName, event => {
        if (press?.key === event.pointerId) cancelPress();
      });
    }
    button.addEventListener('keydown', event => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      if (!event.repeat) begin(button, event.key);
    });
    button.addEventListener('keyup', event => release(event.key));
    button.addEventListener('blur', () => {
      if (press?.button === button && typeof press.key === 'string') cancelPress();
    });
  }
  window.addEventListener('blur', () => cancelPress());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelPress();
    else if (!craftDialog.open && performance.now() - lastRefreshAt >= foregroundRefreshInterval) refresh();
  });
  check.onclick = refresh;
  craftOpen.onclick = openCrafting;
  advance.onclick = () => showStage(2);
  byId('back-stage').onclick = () => showStage(1);
  refresh();
})();

