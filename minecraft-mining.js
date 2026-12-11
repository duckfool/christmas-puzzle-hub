(() => {
  'use strict';

  const endpoint = 'https://perplex-mas-inventory-api.duckfoolomw.workers.dev/mining-stage';
  const previewMode = new URLSearchParams(location.search).get('preview');
  const buttons = [...document.querySelectorAll('.stone')];
  const byId = id => document.getElementById(id);
  const status = byId('status');
  const progress = byId('progress');
  const check = byId('check');
  const advance = byId('advance');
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
      const position = button.dataset.position;
      button.setAttribute('aria-label', broken ? position + ' stone mined, bedrock behind it' : 'Mine ' + position + ' stone');
    }
    advance.hidden = stage !== 1 || left > 0 || saving;
    check.disabled = loading || saving;
  }

  function update(data, animateStone) {
    mined = new Set(data.mined);
    pickaxe = data.pickaxes[0];
    render(animateStone);
  }

  function showStage(next) {
    if (next === 2 && (mined.size !== buttons.length || saving)) return;
    stage = next;
    const second = stage === 2;
    byId('hall').dataset.stage = String(stage);
    byId('front-wall').hidden = second;
    byId('rear-wall').setAttribute('aria-hidden', String(!second));
    byId('stage-title').textContent = second ? 'Stage 2 · Bedrock' : 'Stage 1 · Stone';
    byId('mining-toolbar').hidden = second;
    byId('mining-meter').hidden = second;
    byId('back-stage').hidden = !second;
    check.hidden = second || Boolean(previewMode);
    render();
    if (second) status.textContent = 'The next wall is all bedrock.';
    else status.textContent = 'Stage 1 cleared.';
    byId('stage-title').focus();
  }

  async function refresh() {
    if (stage !== 1 || press || saving || loading) return;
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
    if (stage !== 1 || press || saving || loading || !pickaxe || mined.has(button.dataset.stone)) return;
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
  advance.onclick = () => showStage(2);
  byId('back-stage').onclick = () => showStage(1);
  refresh();
})();
