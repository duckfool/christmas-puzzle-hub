(() => {
  'use strict';

  const api = 'https://perplex-mas-inventory-api.duckfoolomw.workers.dev';
  const inventoryGrid = document.getElementById('inventory-grid');
  const ignitionTool = 'flint_steel';
  const obsidianItem = 'obsidian';
  const portalRoom = 4;
  const netherRoom = 5;
  const supportedPickaxes = new Set(['wooden_pickaxe', 'stone_pickaxe', 'iron_pickaxe', 'diamond_pickaxe']);
  const previewMode = new URLSearchParams(location.search).get('preview');
  const saveKey = 'mining-expedition:' + (previewMode || 'live');
  const buttons = [...document.querySelectorAll('[data-stone]')];
  const obsidianButtons = [...document.querySelectorAll('[data-obsidian]')];
  const obsidianSlots = new Set(obsidianButtons.map(button => button.dataset.obsidian));
  const netherrackSlots = new Set(buttons.filter(button => button.dataset.netherrack)
    .map(button => button.dataset.netherrack));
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
  const chestOpen = byId('chest-open');
  const chestDialog = byId('nether-chest');
  const chestSlots = byId('chest-slots');
  const chestMap = byId('chest-map');
  const chestMapEmpty = byId('chest-map-empty');
  const chestMessage = byId('chest-message');
  const chestCover = buttons.find(button => button.dataset.reveal === 'Chest');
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
  const obsidianHoldTime = 8000;
  const netherrackHoldTime = 800;
  const miningSounds = new Map();
  let miningAudio;
  let blockBreakBuffer;
  const portalSoundPath = 'images/mining-portal-idle.mp3';
  const portalTravelSoundPath = 'images/mining-portal-travel.mp3';
  let portalSound;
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
      ? savedBlocks.filter(block => buttons.some(button => button.dataset.stage === number && button.dataset.stone === block && !button.dataset.netherrack))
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
  let frameConnected = Boolean(previewMode);
  let netherrackConnected = Boolean(previewMode);
  let signCoverConnected = Boolean(previewMode);
  let chestClaimConnected = Boolean(previewMode);
  let chestMapClaimed = Boolean(previewMode && savedProgress.chestMapClaimed);
  let minedNetherrack = new Set(previewMode && Array.isArray(savedProgress.netherrackMined)
    ? savedProgress.netherrackMined.filter(slot => netherrackSlots.has(slot))
    : []);
  let missingObsidian = new Set(previewMode && Array.isArray(savedProgress.obsidianMissing)
    ? savedProgress.obsidianMissing.filter(slot => obsidianSlots.has(slot))
    : []);
  let press;

  if (previewMode) {
    byId('preview').hidden = false;
    byId('back').href = 'admin.html';
    byId('back').textContent = '← Admin Manager';
  }

  function readProgress() {
    if (!previewMode) {
      try {
        const saved = localStorage.getItem(saveKey);
        if (saved) return JSON.parse(saved) ?? {};
      } catch {
        // Fall back to this tab's saved room.
      }
    }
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
      data.chestMapClaimed = chestMapClaimed;
      data.obsidianMissing = [...missingObsidian];
      data.netherrackMined = [...minedNetherrack];
      data.mined = Object.fromEntries(Object.entries(mined).map(([number, blocks]) => [number, [...blocks]]));
    }
    try {
      (previewMode ? sessionStorage : localStorage).setItem(saveKey, JSON.stringify(data));
    } catch {
      // Mining stays playable when storage is unavailable.
    }
  }

  async function request(stone, action) {
    if (previewMode) {
      const state = (number) => previewMode === 'win' && number < portalRoom
        ? ['left', 'right']
        : [...mined[number], ...(stone && !action && number === stage ? [stone] : [])];
      const frame = new Set(missingObsidian);
      if (action === 'break_obsidian') frame.add(stone);
      if (action === 'place_obsidian') frame.delete(stone);
      return {
        ...Object.fromEntries(Object.entries(rooms)
          .filter(([, room]) => room.state)
          .map(([number, room]) => [room.state, state(Number(number))])),
        pickaxes: inventory.filter(item => supportedPickaxes.has(item.item_id)),
        awarded: Boolean(stone),
        chestMapClaimed: chestMapClaimed || action === "claim_map",
        portalOpen: frame.size === 0 && (portalOpen || action === 'ignite'),
        obsidianMissing: [...frame],
        netherrackMined: [...minedNetherrack, ...(action === 'break_netherrack' ? [stone] : [])]
      };
    }

    const body = action ? { stage, action, tool: equippedTool?.item_id, ...(stone && { slot: stone }) } : stone ? { stage, stone, pickaxe: equippedTool.item_id } : null;
    const response = await fetch(api + '/mining-stage', {
      cache: 'no-store',
      ...(body && { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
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

  function visibleInventory() {
    if (!previewMode || !missingObsidian.size) return inventory;
    const owned = inventory.find(item => item.item_id === obsidianItem);
    const item = { item_id: obsidianItem, name: 'Obsidian', ...owned, quantity: Number(owned?.quantity || 0) + missingObsidian.size };
    return [...inventory.filter(entry => entry.item_id !== obsidianItem), item];
  }

  function selectEquippedItem(id) {
    equippedTool = visibleInventory().find(item => item.item_id === id);
  }

  function inventoryIcon(item, usable) {
    const image = /^https:\/\//i.test(item.image_url || '') ? item.image_url
      : (item.item_id === obsidianItem ? 'images/mining-obsidian.png'
          : item.item_id === 'map' ? 'images/mining-map.png' : '');
    const icon = document.createElement(image ? 'img' : 'span');
    icon.className = 'inventory-icon';
    if (icon.tagName === 'IMG') {
      icon.alt = '';
      icon.src = image;
    } else {
      icon.setAttribute('aria-hidden', 'true');
      const symbols = { wooden_plank: '🟫', stick: '🪵', cobblestone: '🪨', iron_ore: '🪨', diamond: '💎', flint_steel: '🔥', ancient_debris: '🪨' };
      icon.textContent = symbols[item.item_id] || (usable ? '⛏️' : '▪');
    }
    return icon;
  }

  function renderInventory() {
    const activeItem = document.activeElement?.dataset.itemId;
    inventoryGrid.replaceChildren();
    const items = visibleInventory();
    if (!items.length) {
      const message = document.createElement('p');
      message.className = 'inventory-empty';
      message.textContent = 'No items available.';
      inventoryGrid.append(message);
      return;
    }

    for (const item of items) {
      const usable = pickaxeIds.has(item.item_id) ||
        (stage === portalRoom && (item.item_id === ignitionTool || item.item_id === obsidianItem));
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
          if (supportedPickaxes.has(item.item_id)) prepareMiningAudio().catch(() => {});
          render();
          status.textContent = roomStatus();
        };
      } else {
        tile.classList.add('unusable');
      }

      const name = document.createElement('span');
      name.textContent = item.name;
      const count = document.createElement('span');
      count.className = 'inventory-count';
      count.textContent = '×' + item.quantity;
      tile.append(inventoryIcon(item, usable), name, count);
      inventoryGrid.append(tile);
      if (usable && item.item_id === activeItem && !tile.disabled) tile.focus();
    }
  }

  function renderChestInventory() {
    let items = visibleInventory();
    if (previewMode && chestMapClaimed && !items.some(item => item.item_id === 'map')) {
      items = [...items, { item_id: 'map', name: 'Map', quantity: 1 }];
    }
    const hotbar = equippedTool ? [equippedTool] : [];
    const pack = items.filter(item => item.item_id !== equippedTool?.item_id);
    hotbar.push(...pack.splice(27, 9 - hotbar.length));

    for (const [grid, contents, minimum] of [
      [byId('chest-inventory-slots'), pack, 27],
      [byId('chest-hotbar'), hotbar, 9]
    ]) {
      const count = Math.max(minimum, Math.ceil(contents.length / 9) * 9);
      grid.replaceChildren();
      for (let index = 0; index < count; index++) {
        const slot = document.createElement('div');
        const item = contents[index];
        slot.className = 'chest-slot';
        if (item) {
          slot.classList.add('has-item');
          slot.title = item.name + ' ×' + item.quantity;
          slot.setAttribute('role', 'img');
          slot.setAttribute('aria-label', slot.title);
          slot.append(inventoryIcon(item, supportedPickaxes.has(item.item_id)));
          if (Number(item.quantity) > 1) {
            const stack = document.createElement('span');
            stack.className = 'chest-stack-count';
            stack.textContent = item.quantity;
            slot.append(stack);
          }
        } else {
          slot.setAttribute('aria-hidden', 'true');
        }
        grid.append(slot);
      }
    }
  }

  function remaining(number = stage) {
    return buttons.filter(button => Number(button.dataset.stage) === number && !button.dataset.netherrack).length - mined[number].size;
  }

  function canMineNetherrack() {
    return netherrackConnected && portalOpen && supportedPickaxes.has(equippedTool?.item_id);
  }

  function canMine(number) {
    return Boolean(equippedTool && supportedPickaxes.has(equippedTool.item_id) && connectedRooms.has(number) &&
      (rooms[number].pickaxes ?? [...supportedPickaxes]).includes(equippedTool.item_id));
  }

  function roomStatus() {
    const room = rooms[stage];
    if (stage === portalRoom) {
      if (missingObsidian.size) {
        return equippedTool?.item_id === obsidianItem
          ? 'Tap an empty frame slot to place Obsidian.'
          : 'The portal frame is incomplete. Equip Obsidian to fill its empty slots.';
      }
      if (portalOpen) return 'Tap the portal to enter the Nether.';
      if (frameConnected && equippedTool?.item_id === 'diamond_pickaxe') return 'Hold an Obsidian block for 8 seconds to mine it.';
      if (!portalConnected) return 'Portal ignition is waiting for the Worker update.';
      return equippedTool?.item_id === ignitionTool
        ? 'Tap the bottom opening to ignite the portal.'
        : 'Equip Flint and Steel from Group Inventory.';
    }
    if (!room.state) return '';
    if (stage === netherRoom && chestMapClaimed) return 'Map collected. Mining Expedition complete!';
    if (stage === netherRoom && netherrackConnected && minedNetherrack.size < netherrackSlots.size) {
      return remaining() ? 'Any pickaxe mines Netherrack. Ancient Debris requires a Diamond Pickaxe.'
        : 'Ancient Debris cleared. Any pickaxe can mine the remaining Netherrack.';
    }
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
    syncPortalSound();
    ignition.tabIndex = stage === portalRoom && !portalOpen ? 0 : -1;
    ignition.disabled = portalOpen || saving || loading || missingObsidian.size > 0;
    byId('remaining').textContent = left + (stage === 1 ? (left === 1 ? ' stone left' : ' stones left') : ' ' + (rooms[stage].block ?? rooms[stage].name) + ' left');
    status.classList.toggle('complete', left === 0);
    for (const button of buttons) {
      const room = Number(button.dataset.stage);
      const stone = button.dataset.stone;
      const rackSlot = button.dataset.netherrack;
      const broken = rackSlot ? minedNetherrack.has(rackSlot) : mined[room].has(stone);
      if (broken && !button.classList.contains('broken') && room === stage && stone === animateStone) {
        showBlockBreak(button);
      }
      button.classList.toggle('broken', broken);
      const canBreak = rackSlot ? canMineNetherrack() : canMine(room) && (stone !== 'sign' || signCoverConnected);
      button.setAttribute('aria-disabled', String(broken || !canBreak || saving || loading));
      button.tabIndex = room === stage && !broken ? 0 : -1;
      const material = rackSlot ? 'Netherrack' : room === 1 ? 'stone' : (rooms[room].block ?? rooms[room].name);
      const block = button.dataset.position + ' ' + material;
      const revealed = button.dataset.reveal;
      button.setAttribute('aria-label', broken
        ? block + ' mined' + (revealed ? ', ' + revealed + ' revealed' : '')
        : 'Mine ' + block);
    }
    for (const button of obsidianButtons) {
      const slot = button.dataset.obsidian;
      const missing = missingObsidian.has(slot);
      if (missing && !button.classList.contains('broken') && slot === animateStone) showBlockBreak(button);
      button.classList.toggle('broken', missing);
      const canAct = missing ? equippedTool?.item_id === obsidianItem : equippedTool?.item_id === 'diamond_pickaxe';
      button.setAttribute('aria-disabled', String(!frameConnected || !canAct || saving || loading));
      button.tabIndex = stage === portalRoom ? 0 : -1;
      button.setAttribute('aria-label', (missing ? 'Place Obsidian at ' : 'Mine Obsidian at ') + button.dataset.position);
    }
    chestOpen.hidden = stage !== netherRoom || !mined[netherRoom].has(chestCover.dataset.stone);
    chestOpen.disabled = saving || loading;
    chestMap.hidden = chestMapClaimed;
    chestMapEmpty.hidden = !chestMapClaimed;
    chestMap.disabled = saving || loading;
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
    netherrackConnected = Array.isArray(data.netherrackMined);
    signCoverConnected = Boolean(previewMode) || data.signCoverConnected === true;
    minedNetherrack = new Set(netherrackConnected ? data.netherrackMined.filter(slot => netherrackSlots.has(slot)) : []);
    chestClaimConnected = typeof data.chestMapClaimed === 'boolean';
    chestMapClaimed = data.chestMapClaimed === true;
    frameConnected = Array.isArray(data.obsidianMissing);
    missingObsidian = new Set(frameConnected ? data.obsidianMissing.filter(slot => obsidianSlots.has(slot)) : []);
    portalOpen = data.portalOpen === true && missingObsidian.size === 0;
    pickaxeIds = new Set(data.pickaxes.map(item => item.item_id));
    selectEquippedItem(equippedTool?.item_id);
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
    selectEquippedItem(selectedId);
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

  function portalSoundRequested() {
    return portalOpen && (restoreRoom ?? stage) < netherRoom && !document.hidden;
  }

  function syncPortalSound() {
    if (!portalSoundRequested()) {
      if (portalSound) {
        portalSound.stop();
        portalSound.disconnect();
        portalSound = undefined;
      }
      return;
    }
    if (portalSound || miningAudio?.state !== 'running') return;
    loadMiningSound(portalSoundPath).then(buffer => {
      if (!buffer || portalSound || !portalSoundRequested() || miningAudio.state !== 'running') return;
      const sound = miningAudio.createBufferSource();
      sound.buffer = buffer;
      sound.loop = true;
      sound.connect(miningAudio.destination);
      sound.start();
      portalSound = sound;
    }).catch(() => {});
    loadMiningSound(portalTravelSoundPath);
  }

  async function ignitePortal() {
    if (stage !== portalRoom || portalOpen || missingObsidian.size || saving || loading) return;
    if (!portalConnected || equippedTool?.item_id !== ignitionTool) {
      status.textContent = roomStatus();
      return;
    }

    resumeGameAudio().catch(() => {});
    if (miningAudio) loadMiningSound(portalSoundPath);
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

  function loadMiningSound(path) {
    if (!miningSounds.has(path)) {
      miningSounds.set(path, fetch(path)
        .then(response => {
          if (!response.ok) throw new Error('Mining audio unavailable.');
          return response.arrayBuffer();
        })
        .then(bytes => miningAudio.decodeAudioData(bytes))
        .catch(() => {
          miningSounds.delete(path);
          return null;
        }));
    }
    return miningSounds.get(path);
  }

  async function resumeGameAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!miningAudio) {
      try {
        if (navigator.audioSession) navigator.audioSession.type = 'playback';
      } catch {
        // The browser can still use its default audio session.
      }
      miningAudio = new AudioContext();
      miningAudio.addEventListener('statechange', syncPortalSound);
    }
    if (miningAudio.state !== 'running') await miningAudio.resume();
  }

  async function prepareMiningAudio() {
    // Selecting a pickaxe gives touch browsers a tap to unlock audio before a hold.
    const resumed = resumeGameAudio();
    if (!miningAudio) return resumed;
    blockBreakBuffer = loadMiningSound('images/mining-block-break.mp3');
    const [buffer] = await Promise.all([loadMiningSound('images/mining-block-hold.wav'), resumed]);
    return buffer;
  }

  async function startMiningSound(activePress) {
    try {
      const buffer = await prepareMiningAudio();
      if (!buffer || press !== activePress || miningAudio.state !== 'running') return;

      const sound = miningAudio.createBufferSource();
      const volume = miningAudio.createGain();
      sound.buffer = buffer;
      sound.loop = true;
      sound.connect(volume);
      volume.connect(miningAudio.destination);
      sound.onended = () => {
        sound.disconnect();
        volume.disconnect();
      };
      sound.start();
      activePress.miningSound = { sound, volume };
    } catch {
      // Mining works even when the browser cannot play sound.
    }
  }

  function stopMiningSound(activePress) {
    const playing = activePress.miningSound;
    if (!playing) return;
    const now = miningAudio.currentTime;
    playing.volume.gain.setTargetAtTime(0, now, .008);
    playing.sound.stop(now + .035);
  }

  function playOneShot(buffer) {
    if (!buffer || miningAudio?.state !== 'running') return;
    const sound = miningAudio.createBufferSource();
    sound.buffer = buffer;
    sound.connect(miningAudio.destination);
    sound.start();
  }

  async function playPortalTravelSound() {
    const resumed = resumeGameAudio();
    if (!miningAudio) return resumed;
    const [buffer] = await Promise.all([loadMiningSound(portalTravelSoundPath), resumed]);
    playOneShot(buffer);
  }

  function showBlockBreak(button) {
    blockBreakBuffer?.then(playOneShot).catch(() => {});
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
    stopMiningSound(press);
    if (!keepCracks) drawCracks(press.canvas, 0);
    press = undefined;
  }

  async function mine(button, canvas) {
    const rackSlot = button.dataset.netherrack;
    const stone = button.dataset.stone;
    saving = true;
    render();
    status.textContent = 'Breaking ' + (rackSlot ? 'Netherrack' : (rooms[stage].block ?? rooms[stage].name)) + '…';
    try {
      const data = rackSlot ? await request(rackSlot, 'break_netherrack') : await request(stone);
      update(data, stone);
      saveProgress();
      const gain = data.awarded
        ? (previewMode ? 'Preview drop: ' : '') + (rackSlot ? 'Netherrack' : rooms[stage].drop) + ' +1. '
        : 'That block was already mined. ';
      const left = remaining();
      status.textContent = gain + (rackSlot ? 'Bedrock revealed.'
        : button === chestCover ? 'Chest revealed. Tap it to open.'
        : stone === 'sign' ? 'Sign revealed.'
        : left ? left + (left === 1 ? ' block left.' : ' blocks left.') : 'Room cleared!');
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

  async function changeObsidian(slot, action, canvas) {
    saving = true;
    render();
    const removing = action === 'break_obsidian';
    try {
      const data = await request(slot, action);
      update(data, removing ? slot : undefined);
      saveProgress();
      status.textContent = roomStatus();
      if (!previewMode) {
        try {
          await loadInventory();
          status.textContent = roomStatus();
        } catch {
          status.textContent += ' Refresh inventory to see the new count.';
        }
        document.dispatchEvent(new Event('perplex-inventory-updated'));
      }
    } catch (error) {
      status.textContent = error.message;
    } finally {
      saving = false;
      if (canvas) drawCracks(canvas, 0);
      render();
    }
  }

  function finishPress() {
    if (!press) return;
    const { button, canvas } = press;
    drawCracks(canvas, 1);
    cancelPress(true);
    if (button.dataset.obsidian) changeObsidian(button.dataset.obsidian, 'break_obsidian', canvas);
    else mine(button, canvas);
  }

  function release(key) {
    if (!press || press.key !== key) return;
    if (performance.now() - press.started >= press.duration) finishPress();
    else cancelPress();
  }

  function begin(button, key) {
    if (Number(button.dataset.stage) !== stage || press || saving || loading) return;
    const slot = button.dataset.obsidian;
    const rackSlot = button.dataset.netherrack;
    const broken = slot ? missingObsidian.has(slot)
      : rackSlot ? minedNetherrack.has(rackSlot) : mined[stage].has(button.dataset.stone);
    if (broken) return;
    if (button.dataset.stone === 'sign' && !signCoverConnected) {
      status.textContent = 'The block above the chest is waiting for the Worker update.';
      return;
    }
    const canBreak = slot ? frameConnected && equippedTool?.item_id === 'diamond_pickaxe'
      : rackSlot ? canMineNetherrack() : canMine(stage);
    if (!canBreak) {
      status.textContent = roomStatus();
      return;
    }
    if (Date.now() < miningRetryAt) {
      status.textContent = miningRetryMessage();
      return;
    }
    const started = performance.now();
    const canvas = button.querySelector('canvas');
    const duration = slot ? obsidianHoldTime : rackSlot ? netherrackHoldTime : holdTime;
    press = { button, canvas, key, started, duration };
    startMiningSound(press);
    function animate(now) {
      const fraction = Math.min(1, Math.max(0, (now - started) / duration));
      drawCracks(canvas, fraction);
      if (fraction < 1) press.frame = requestAnimationFrame(animate);
    }
    press.frame = requestAnimationFrame(animate);
    press.timer = setTimeout(finishPress, duration);
  }

  for (const button of obsidianButtons) {
    button.onclick = () => {
      const slot = button.dataset.obsidian;
      if (stage !== portalRoom || saving || loading || !frameConnected || !missingObsidian.has(slot)) return;
      if (equippedTool?.item_id === obsidianItem && Date.now() >= miningRetryAt) changeObsidian(slot, 'place_obsidian');
      else status.textContent = Date.now() < miningRetryAt ? miningRetryMessage() : roomStatus();
    };
  }

  for (const button of [...buttons, ...obsidianButtons]) {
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
      if (missingObsidian.has(button.dataset.obsidian)) return;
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
    syncPortalSound();
    if (document.hidden) cancelPress();
    else if (!craftDialog.open && !chestDialog.open && performance.now() - lastRefreshAt >= foregroundRefreshInterval) refresh();
  });
  document.addEventListener('click', () => {
    if (portalSoundRequested() && miningAudio?.state !== 'running') resumeGameAudio().catch(() => {});
  });
  ignition.onclick = ignitePortal;
  portal.onclick = () => {
    if (stage !== portalRoom || !portalOpen || saving || loading) return;
    showStage(netherRoom);
    playPortalTravelSound().catch(() => {});
  };
  for (let slot = 1; slot < 27; slot++) {
    const emptySlot = document.createElement('div');
    emptySlot.className = 'chest-slot';
    emptySlot.setAttribute('aria-hidden', 'true');
    chestSlots.append(emptySlot);
  }
  chestOpen.onclick = () => {
    if (chestOpen.hidden || chestOpen.disabled || chestDialog.open) return;
    cancelPress();
    chestMessage.textContent = chestMapClaimed ? 'Map collected. Mining Expedition complete!' : 'Map';
    renderChestInventory();
    chestDialog.showModal();
  };
  chestMap.onclick = async () => {
    if (chestMapClaimed || saving || loading) return;
    if (!chestClaimConnected) {
      chestMessage.textContent = 'Map collection is waiting for the Worker update.';
      return;
    }
    saving = true;
    chestMap.disabled = true;
    chestMessage.textContent = 'Taking the map…';
    try {
      const data = await request(undefined, 'claim_map');
      if (!data.chestMapClaimed) throw new Error('The map could not be collected.');
      update(data);
      saveProgress();
      chestMessage.textContent = previewMode ? 'Preview complete! Map collected.'
        : 'Map added to Group Inventory. Mining Expedition complete!';
      status.textContent = roomStatus();
      if (!previewMode) {
        await loadInventory().catch(() => {});
        document.dispatchEvent(new Event('perplex-inventory-updated'));
      }
      renderChestInventory();
    } catch (error) {
      chestMessage.textContent = error.message;
    } finally {
      saving = false;
      render();
    }
  };
  check.onclick = refresh;
  craftOpen.onclick = openCrafting;
  advance.onclick = () => showStage(stage + 1);
  byId('back-stage').onclick = () => showStage(stage - 1);
  refresh();
})();

