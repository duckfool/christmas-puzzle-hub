(() => {
  'use strict';

  const api = 'https://perplex-mas-inventory-api.duckfoolomw.workers.dev';
  const inventoryGrid = document.getElementById('inventory-grid');
  const ignitionTool = 'flint_and_steel';
  const portalRoom = 4;
  const supportedPickaxes = new Set(['wooden_pickaxe', 'stone_pickaxe', 'iron_pickaxe', 'diamond_pickaxe']);
  const previewMode = new URLSearchParams(location.search).get('preview');
  const saveKey = 'mining-expedition:' + (previewMode || 'live');
  const buttons = [...document.querySelectorAll('.stone')];
  const rooms = {
    1: { name: 'Stone', drop: 'Cobblestone', state: 'mined' },
    2: {
      name: 'Iron Ore', drop: 'Iron Ore', state: 'ironMined',
      pickaxes: ['stone_pickaxe', 'iron_pickaxe', 'diamond_pickaxe'],
      requiredTool: 'a stone, iron, or diamond pickaxe'
    },
    3: {
      name: 'Diamond Ore', drop: 'Diamond', state: 'diamondMined',
      pickaxes: ['iron_pickaxe', 'diamond_pickaxe'],
      requiredTool: 'an iron or diamond pickaxe'
    },
    4: { name: 'Obsidian' },
    5: {
      name: 'Nether', block: 'Ancient Debris', drop: 'Ancient Debris', state: 'debrisMined',
      pickaxes: ['diamond_pickaxe'],
      requiredTool: 'a diamond pickaxe'
    }
  };
  const walls = [...document.querySelectorAll('[data-room]')];
  const byId = id => document.getElementById(id);
  const status = byId('status');
  const progress = byId('progress');
  const check = byId('check');
  const advance = byId('advance');
  const ignition = byId('ignite-portal');
  const portal = byId('portal-surface');
  const portalVideos = [...portal.querySelectorAll('video')];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const craftOpen = byId('mine-craft-open');
  const craftDialog = byId('mine-crafting');
  const crafting = window.PerplexGroupCrafting;
  const savedProgress = readProgress();
  let restoreRoom = Number.isInteger(savedProgress.room) && rooms[savedProgress.room] ? savedProgress.room : 1;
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
  const mined = {};
  const connectedRooms = new Set();
  for (const number of Object.keys(rooms)) {
    const savedBlocks = previewMode ? savedProgress.mined?.[number] : null;
    mined[number] = new Set(Array.isArray(savedBlocks)
      ? savedBlocks.filter(block => block === 'left' || block === 'right')
      : []);
  }
  let equippedTool;
  let pickaxeIds = new Set();
  let inventory = [];
  const foregroundRefreshInterval = 30000;
  let lastRefreshAt = -Infinity;
  let miningRetryAt = 0;
  let loading = false;
  let saving = false;
  let portalOpen = Boolean(previewMode && savedProgress.portalOpen === true);
  let portalConnected = Boolean(previewMode);
  let press;

  if (previewMode) {
    byId('preview').hidden = false;
    byId('back').href = 'admin.html';
    byId('back').textContent = '← Admin Manager';
  }

  function readProgress() {
    try {
      return JSON.parse(sessionStorage.getItem(saveKey)) ?? {};
    } catch {
      return {};
    }
  }

  function saveProgress() {
    const data = { room: stage };
    if (previewMode) {
      data.portalOpen = portalOpen;
      data.mined = Object.fromEntries(Object.entries(mined).map(([number, blocks]) => [number, [...blocks]]));
    }
    try {
      sessionStorage.setItem(saveKey, JSON.stringify(data));
    } catch {
      // Mining stays playable when storage is unavailable.
    }
  }

  async function request(stone, action) {
    if (previewMode) {
      const state = (number) => previewMode === 'win' && number < portalRoom
        ? ['left', 'right']
        : [...mined[number], ...(stone && number === stage ? [stone] : [])];
      return {
        ...Object.fromEntries(Object.entries(rooms)
          .filter(([, room]) => room.state)
          .map(([number, room]) => [room.state, state(Number(number))])),
        pickaxes: inventory.filter(item => supportedPickaxes.has(item.item_id)),
        awarded: Boolean(stone),
        portalOpen: portalOpen || action === 'ignite'
      };
    }

    const body = action ? { stage, action } : stone ? { stage, stone, pickaxe: equippedTool.item_id } : null;
    const response = await fetch(api + '/mining-stage', {
      cache: 'no-store',
      ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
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
      ? 'The server is limiting mining requests. Try this block again in ' + seconds + ' seconds.'
      : 'The server is limiting mining requests. Try this block again in a moment.';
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
      const usable = pickaxeIds.has(item.item_id) || (stage === portalRoom && item.item_id === ignitionTool);
      const tile = document.createElement(usable ? 'button' : 'div');
      tile.className = 'inventory-slot';
      if (usable) {
        tile.type = 'button';
        tile.dataset.itemId = item.item_id;
        tile.setAttribute('aria-pressed', String(equippedTool?.item_id === item.item_id));
        tile.disabled = saving || loading;
        tile.onclick = () => {
          if (saving || loading) return;
          if (press) cancelPress();
          equippedTool = item;
          render();
          status.textContent = roomStatus();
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
        const symbols = { wooden_plank: '🟫', stick: '🪵', cobblestone: '🪨', iron_ore: '🪨', diamond: '💎', flint_and_steel: '🔥', ancient_debris: '🪨' };
        icon.textContent = symbols[item.item_id] || (usable ? '⛏️' : '▪');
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

  function remaining(number = stage) {
    return buttons.filter(button => Number(button.dataset.stage) === number).length - mined[number].size;
  }

  function canMine(number) {
    return Boolean(equippedTool && supportedPickaxes.has(equippedTool.item_id) && connectedRooms.has(number) &&
      (rooms[number].pickaxes ?? [...supportedPickaxes]).includes(equippedTool.item_id));
  }

  function roomStatus() {
    const room = rooms[stage];
    if (stage === portalRoom) {
      if (portalOpen) return 'Tap the portal to enter the Nether.';
      if (!portalConnected) return 'Portal ignition is waiting for the Worker update.';
      return equippedTool?.item_id === ignitionTool
        ? 'Tap the bottom opening to ignite the portal.'
        : 'Equip Flint and Steel from Group Inventory.';
    }
    if (!room.state) return '';
    if (!remaining()) return 'Room cleared.';
    const block = room.block ?? room.name;
    if (!connectedRooms.has(stage)) return block + ' mining is waiting for the Worker update.';
    if (stage > 1 && !canMine(stage)) return 'Equip ' + room.requiredTool + ' to mine ' + block + '.';
    if (canMine(stage)) return 'Hold a block to mine it.';
    return pickaxeIds.size ? 'Choose a pickaxe from Group Inventory.' : 'Equip any pickaxe to start mining.';
  }

  function render(animateStone) {
    const left = remaining();
    const icon = byId('tool-image');
    const image = equippedTool?.image_url;
    icon.hidden = !(image && /^https:\/\//i.test(image));
    if (!icon.hidden) icon.src = image;
    else icon.removeAttribute('src');
    byId('tool-name').textContent = equippedTool?.name || 'No tool equipped';
    portal.hidden = !portalOpen;
    portal.tabIndex = stage === portalRoom && portalOpen ? 0 : -1;
    portal.disabled = stage !== portalRoom || saving || loading;
    syncPortalAnimation();
    ignition.tabIndex = stage === portalRoom && !portalOpen ? 0 : -1;
    ignition.disabled = portalOpen || saving || loading;
    byId('remaining').textContent = left + (stage === 1 ? (left === 1 ? ' stone left' : ' stones left') : ' ' + (rooms[stage].block ?? rooms[stage].name) + ' left');
    status.classList.toggle('complete', left === 0);
    for (const button of buttons) {
      const room = Number(button.dataset.stage);
      const stone = button.dataset.stone;
      const broken = mined[room].has(stone);
      if (broken && !button.classList.contains('broken') && room === stage && stone === animateStone) {
        scatterStone(button);
      }
      button.classList.toggle('broken', broken);
      button.setAttribute('aria-disabled', String(broken || !canMine(room) || saving || loading));
      button.tabIndex = room === stage && !broken ? 0 : -1;
      const block = button.dataset.position + ' ' + (room === 1 ? 'stone' : (rooms[room].block ?? rooms[room].name));
      const revealed = button.dataset.reveal;
      button.setAttribute('aria-label', broken
        ? block + ' mined' + (revealed ? ', ' + revealed + ' revealed' : '')
        : 'Mine ' + block);
    }
    advance.hidden = stage === portalRoom || !rooms[stage + 1] || left > 0 || saving;
    check.disabled = loading || saving;
    renderInventory();
  }

  function update(data, animateStone) {
    for (const [number, room] of Object.entries(rooms)) {
      if (!room.state) continue;
      const state = data[room.state];
      mined[number] = new Set(Array.isArray(state) ? state : []);
      if (Array.isArray(state)) connectedRooms.add(Number(number));
      else connectedRooms.delete(Number(number));
    }
    portalConnected = typeof data.portalOpen === 'boolean';
    portalOpen = data.portalOpen === true;
    pickaxeIds = new Set(data.pickaxes.map(item => item.item_id));
    equippedTool = inventory.find(item => item.item_id === equippedTool?.item_id && (pickaxeIds.has(item.item_id) || item.item_id === ignitionTool));
    render(animateStone);
  }

  async function loadInventory() {
    const docs = window.PerplexDocuments;
    const { items } = await docs.get('/player-inventory');
    if (!Array.isArray(items)) throw new Error('Unexpected inventory response.');
    const selectedId = equippedTool?.item_id;
    inventory = items.filter(item => Number(item.quantity) > 0 && docs.metadata(item).section !== 'document');
    if (previewMode === 'win' && !inventory.some(item => item.item_id === ignitionTool)) {
      inventory.push({ item_id: ignitionTool, name: 'Flint and Steel (preview)', quantity: 1 });
    }
    equippedTool = inventory.find(item => item.item_id === selectedId);
  }

  function lastAvailableRoom() {
    const numbers = Object.keys(rooms).map(Number);
    return numbers.find(number => number === portalRoom ? !portalOpen : remaining(number)) ?? numbers.at(-1);
  }

  function showStage(next, focusTitle = true) {
    if (!rooms[next] || saving || next > lastAvailableRoom()) return;

    cancelPress();
    stage = next;
    byId('hall').dataset.stage = String(stage);
    for (const wall of walls) {
      const room = Number(wall.dataset.room);
      wall.hidden = room !== stage && (room !== stage + 1 || stage === portalRoom);
      wall.setAttribute('aria-hidden', String(room !== stage));
    }
    byId('stage-title').textContent = 'Room ' + stage + ' · ' + rooms[stage].name;
    const viewOnly = !rooms[stage].state;
    byId('remaining').hidden = viewOnly;
    byId('mining-meter').hidden = viewOnly;
    status.hidden = viewOnly && stage !== portalRoom;
    byId('back-stage').hidden = stage === 1;
    render();
    status.textContent = roomStatus();
    saveProgress();
    if (focusTitle) byId('stage-title').focus();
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
      const nextRoom = Math.min(restoreRoom ?? stage, lastAvailableRoom());
      restoreRoom = null;
      if (nextRoom !== stage) showStage(nextRoom, false);
      else saveProgress();
      status.textContent = roomStatus();
    } catch (error) {
      status.textContent = error.message || 'Group Inventory couldn’t load.';
    } finally {
      loading = false;
      render();
    }
  }

  function syncPortalAnimation() {
    const playing = portalOpen && stage === portalRoom && !document.hidden && !reducedMotion.matches;
    for (const video of portalVideos) {
      if (playing && video.paused) {
        video.play().catch(() => {});
      } else if (!playing && !video.paused) {
        video.pause();
      }
    }
  }

  reducedMotion.addEventListener('change', syncPortalAnimation);

  async function ignitePortal() {
    if (stage !== portalRoom || portalOpen || saving || loading) return;
    if (!portalConnected || equippedTool?.item_id !== ignitionTool) {
      status.textContent = roomStatus();
      return;
    }

    saving = true;
    render();
    try {
      update(await request(undefined, 'ignite'));
      saveProgress();
      status.textContent = roomStatus();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      saving = false;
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
    status.textContent = 'Breaking ' + (rooms[stage].block ?? rooms[stage].name) + '…';
    try {
      const data = await request(stone);
      update(data, stone);
      saveProgress();
      const gain = data.awarded
        ? (previewMode ? 'Preview drop: ' : '') + rooms[stage].drop + ' +1. '
        : 'That block was already mined. ';
      status.textContent = gain + (remaining() ? 'One block left.' : 'Room cleared!');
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
    if (Number(button.dataset.stage) !== stage || press || saving || loading ||
        mined[stage].has(button.dataset.stone)) return;
    if (!canMine(stage)) {
      status.textContent = roomStatus();
      return;
    }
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
    syncPortalAnimation();
    if (document.hidden) cancelPress();
    else if (!craftDialog.open && performance.now() - lastRefreshAt >= foregroundRefreshInterval) refresh();
  });
  ignition.onclick = ignitePortal;
  portal.onclick = () => {
    if (stage === portalRoom && portalOpen) showStage(portalRoom + 1);
  };
  check.onclick = refresh;
  craftOpen.onclick = openCrafting;
  advance.onclick = () => showStage(stage + 1);
  byId('back-stage').onclick = () => showStage(stage - 1);
  refresh();
})();

