(() => {
  'use strict';

  const endpoint = 'https://perplex-mas-inventory-api.duckfoolomw.workers.dev/mining-stage';
  const previewMode = new URLSearchParams(location.search).get('preview');
  const buttons = [...document.querySelectorAll('.stone')];
  const byId = id => document.getElementById(id);
  const status = byId('status');
  const progress = byId('progress');
  const check = byId('check');
  const holdTime = 2500;
  const crackFrameTime = 180;
  const crackSteps = [
    [[7, 7], [7, 8], [8, 8]],
    [[8, 9], [8, 10], [7, 10]],
    [[6, 7], [6, 6], [5, 6], [5, 5]],
    [[8, 7], [9, 7], [9, 6], [10, 6], [10, 5]],
    [[7, 11], [6, 11], [6, 12], [5, 12], [5, 13]],
    [[9, 9], [10, 9], [10, 10], [11, 10], [12, 10], [12, 11]],
    [[4, 5], [4, 4], [3, 4], [2, 4], [2, 3], [1, 3], [0, 3], [5, 4]],
    [[11, 5], [11, 4], [12, 4], [12, 3], [13, 3], [13, 2], [14, 2], [14, 1]],
    [[5, 14], [4, 14], [4, 15], [13, 11], [14, 11], [14, 12], [15, 12], [9, 11], [9, 12], [10, 12]],
    [[6, 8], [5, 8], [5, 9], [4, 9], [3, 9], [3, 10], [2, 10], [1, 10], [1, 11], [0, 11], [6, 3], [6, 2], [7, 2], [7, 1], [8, 1], [8, 0], [10, 13], [11, 13], [11, 14], [11, 15]]
  ];
  const crackCoverage = [
    [2, 2], [6, 4], [11, 7], [16, 12], [23, 18],
    [31, 24], [40, 30], [56, 44], [73, 56], [83, 62]
  ];
  const crackFrames = buildCrackFrames();
  const crackLeadIn = holdTime - crackFrames.length * crackFrameTime;
  const fragments = [
    [30, 30, 12, -140, -95], [48, 26, 9, 30, -155], [60, 30, 13, 115, -95],
    [23, 53, 9, -170, 30], [44, 50, 16, -45, 110], [65, 56, 10, 125, 75],
    [30, 66, 11, -70, 120], [58, 69, 8, 80, 165]
  ];
  let mined = new Set();
  let pickaxe;
  let loading = false;
  let saving = false;
  let press;

  if (previewMode) {
    byId('preview').hidden = false;
    byId('back').href = 'admin.html';
    byId('back').textContent = '← Admin Manager';
    check.hidden = true;
  }

  async function request(stone) {
    if (previewMode) {
      return {
        mined: stone ? [...mined, stone] : previewMode === 'win' ? ['left', 'right'] : [...mined],
        pickaxes: [{ name: 'Preview Pickaxe' }],
        awarded: Boolean(stone)
      };
    }

    const response = await fetch(endpoint, {
      cache: 'no-store',
      ...(stone && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stone }) })
    });
    const data = await response.json();
    if (response.status === 404) throw new Error('Live mining is waiting for its inventory connection.');
    if (!response.ok) throw new Error(data.error || 'Mining couldn’t load. Try again.');
    return data;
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
      button.setAttribute('aria-label', broken ? stone + ' stone mined' : 'Mine ' + stone + ' stone');
    }
    check.disabled = loading || saving;
  }

  function update(data, animateStone) {
    mined = new Set(data.mined);
    pickaxe = data.pickaxes[0];
    render(animateStone);
  }

  async function refresh() {
    if (press || saving || loading) return;
    loading = true;
    render();
    try {
      update(await request());
      status.textContent = mined.size === buttons.length ? 'Stage 1 cleared. Both stones were mined.'
        : pickaxe ? 'Hold a stone to mine it.'
          : 'Craft any pickaxe in the Puzzle Hub, then check inventory.';
    } catch (error) {
      status.textContent = error.message;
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

  function fillAdjacent(layer, size, seeds) {
    const queue = [...seeds].reverse();
    for (let i = 0; i < queue.length && layer.size < size; i++) {
      const pixel = queue[i];
      const x = pixel % 16;
      const y = Math.floor(pixel / 16);
      for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        const next = ny * 16 + nx;
        if (nx < 0 || nx >= 16 || ny < 0 || ny >= 16 || layer.has(next)) continue;
        layer.add(next);
        queue.push(next);
        if (layer.size === size) break;
      }
    }
  }

  function buildCrackFrames() {
    const strong = new Set();
    const visible = new Set();
    return crackCoverage.map(([darkCount, softCount], frame) => {
      for (const [x, y] of crackSteps.slice(0, frame + 1).flat()) {
        if (strong.size === darkCount) break;
        strong.add(y * 16 + x);
      }
      fillAdjacent(strong, darkCount, strong);
      for (const pixel of strong) visible.add(pixel);
      fillAdjacent(visible, darkCount + softCount, strong);
      return { strong: [...strong], soft: [...visible].filter(pixel => !strong.has(pixel)) };
    });
  }

  function drawCracks(canvas, fraction) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (fraction > 0) {
      const elapsed = fraction * holdTime;
      const frameIndex = Math.min(crackFrames.length - 1,
        Math.max(0, Math.floor((elapsed - crackLeadIn) / crackFrameTime)));
      const { strong, soft } = crackFrames[frameIndex];
      ctx.fillStyle = 'rgba(0, 0, 0, .58)';
      for (const pixel of soft) ctx.fillRect(pixel % 16, Math.floor(pixel / 16), 1, 1);
      ctx.fillStyle = 'rgba(0, 0, 0, .96)';
      for (const pixel of strong) ctx.fillRect(pixel % 16, Math.floor(pixel / 16), 1, 1);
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
      const gain = data.awarded ? 'Cobblestone +1. ' : 'That stone was already mined. ';
      status.textContent = gain + (complete ? 'Stage 1 cleared!' : 'One stone left.');
      if (!previewMode && data.awarded) document.dispatchEvent(new Event('perplex-inventory-updated'));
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
    if (press || saving || loading || !pickaxe || mined.has(button.dataset.stone)) return;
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
    else if (!previewMode) refresh();
  });
  check.onclick = refresh;
  refresh();
})();
