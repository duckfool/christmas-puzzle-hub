(() => {
  const mode = new URLSearchParams(location.search).get('preview');
  const disabled = mode !== null && mode !== 'play';
  const owner = mode === 'play' ? 'preview' :
    'player:' + (sessionStorage.getItem('christmas-event-user') || 'guest').toLowerCase();
  const key = 'perplexmas:resume:1:' + owner + ':' + location.pathname.split('/').pop();
  let resetting = false;
  function warn() {
    if (document.getElementById('resumeWarning')) return;
    const el = document.createElement('p');
    el.id = 'resumeWarning';
    el.setAttribute('role','status');
    el.textContent = 'Progress could not be saved on this device.';
    document.body.prepend(el);
  }
  window.puzzleSave = {
    read(legacy) {
      if (disabled) return null;
      try {
        let raw = localStorage.getItem(key);
        if (!raw && legacy && mode === null && owner !== 'player:guest') {
          raw = localStorage.getItem(legacy);
          if (raw && !localStorage.getItem(legacy + ':owner')) {
            localStorage.setItem(legacy + ':owner', owner);
          }
          if (localStorage.getItem(legacy + ':owner') !== owner) return null;
        }
        return JSON.parse(raw);
      } catch {return null}
    },
    write(value) {
      if (disabled || resetting) return;
      try {localStorage.setItem(key, JSON.stringify(value))} catch {warn()}
    },
    reset() {
      if (mode !== 'play') return;
      resetting = true;
      try {localStorage.removeItem(key)} catch {warn()}
    }
  };
})();
