// Starts the game. The 3D engine (three.js) comes from a public address; if that one is down or blocked
// the next one is used. Runs before any module, because the import map must exist first.
(async () => {
  const V = 'three@0.170.0/';
  const hosts = ['https://cdn.jsdelivr.net/npm/' + V, 'https://fastly.jsdelivr.net/npm/' + V, 'https://unpkg.com/' + V];
  const answers = async h => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 6000);
    try { const r = await fetch(h + 'package.json', { signal: c.signal }); return r.ok && (await r.json()).version === '0.170.0'; }
    catch (e) { return false; } finally { clearTimeout(t); }
  };
  let host = null;
  for (let round = 0; round < 2 && !host; round++) for (const h of hosts) if (await answers(h)) { host = h; break; }
  if (!host) {
    const el = document.getElementById('loadtext');
    el.textContent = 'The 3D engine could not be loaded. Check your internet connection, then tap here to try again.';
    document.getElementById('loading').onclick = () => location.reload();
    const s = document.createElement('script'); s.type = 'module'; s.src = 'js/i18n.js'; document.body.append(s);
    return;
  }
  window.threeHost = host;
  const map = document.createElement('script'); map.type = 'importmap';
  map.textContent = JSON.stringify({ imports: { three: host + 'build/three.module.js', 'three/addons/': host + 'examples/jsm/' } });
  document.head.append(map);
  for (const src of ['js/i18n.js', 'js/install.js', 'js/main.js']) { const s = document.createElement('script'); s.type = 'module'; s.src = src; document.body.append(s); }
})();
