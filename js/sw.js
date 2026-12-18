// Keeps the game on the device, so it opens at once and also without internet.
// The server sends this file as /sw.js and fills in FILES: every game file with its fingerprint. When a file changes,
// the browser sees a different sw.js, fetches only the changed files and the game switches to them together.
const FILES = {};
const VERSION = '';
const APP = 'app-' + VERSION, LIB = 'engine-0.170.0', PAGES = 'lessons-1';
const HOSTS = ['https://cdn.jsdelivr.net/npm/three@0.170.0/', 'https://fastly.jsdelivr.net/npm/three@0.170.0/', 'https://unpkg.com/three@0.170.0/'];
const J = 'examples/jsm/', PARTS = ['package.json', 'build/three.module.js', J + 'environments/RoomEnvironment.js', J + 'math/SimplexNoise.js',
  ...['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'OutputPass', 'GTAOPass', 'SMAAPass', 'Pass', 'ShaderPass', 'MaskPass'].map(n => J + 'postprocessing/' + n + '.js'),
  ...['CopyShader', 'LuminosityHighPassShader', 'OutputShader', 'GTAOShader', 'PoissonDenoiseShader', 'SMAAShader'].map(n => J + 'shaders/' + n + '.js')];

const print = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(v => v.toString(16).padStart(2, '0')).join('').slice(0, 16);
// stored without its address, so a page opened with an invite link keeps that link
const plain = (b, r) => new Response(b, { headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream' } });

async function engine(part) {
  const c = await caches.open(LIB), hit = await c.match('/engine/' + part); if (hit) return hit;
  for (const h of HOSTS) try { const r = await fetch(h + part); if (r.ok) { const b = await r.arrayBuffer(); await c.put('/engine/' + part, plain(b, r)); return plain(b, r); } } catch (e) { }
  return Response.error();
}

async function install() {
  const c = await caches.open(APP), old = [];
  for (const k of await caches.keys()) if (k.startsWith('app-') && k !== APP) { const o = await caches.open(k), l = await o.match('/files'); if (l) old.push([o, await l.json()]); }
  await Promise.all([
    ...Object.entries(FILES).map(async ([p, mark]) => {
      for (const [o, l] of old) if (l[p] === mark) { const r = await o.match(p); if (r) return c.put(p, r); }
      const r = await fetch(p, { cache: 'no-cache' }); if (!r.ok) throw new Error(p + ' ' + r.status);
      const b = await r.arrayBuffer(); if (await print(b) !== mark) throw new Error(p + ' is from another version');
      await c.put(p, plain(b, r));
    }),
    ...PARTS.map(async p => { if (!(await engine(p)).ok) throw new Error('engine ' + p); }),
  ]);
  await c.put('/files', new Response(JSON.stringify(FILES)));
}
// the pictures of the worksheets are big, so they are kept apart from the game files and only fetched once
async function page(p) {
  const c = await caches.open(PAGES), hit = await c.match(p); if (hit) return hit;
  const r = await fetch(p); if (r.ok) { const b = await r.arrayBuffer(); await c.put(p, plain(b, r)); return plain(b, r); } return r;
}
async function tidy() { for (const k of await caches.keys()) if ((k.startsWith('app-') && k !== APP) || (k.startsWith('engine-') && k !== LIB)) await caches.delete(k); }

addEventListener('install', e => e.waitUntil(install()));
addEventListener('activate', e => e.waitUntil(tidy()));
addEventListener('message', e => { if (e.data === 'go') skipWaiting(); });
addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const h = HOSTS.find(h => r.url.startsWith(h)), u = new URL(r.url);
  if (h && PARTS.includes(r.url.slice(h.length))) { e.respondWith(engine(r.url.slice(h.length))); return; }
  if (u.origin !== location.origin) return;
  if (u.pathname === '/version' && !u.search) { e.respondWith(new Response(VERSION)); return; } // the version on this device
  if (/^\/data\/lessons\/\d+\/\d+\.jpg$/.test(u.pathname)) { e.respondWith(page(u.pathname)); return; } // worksheet pictures, kept once seen
  const p = u.pathname === '/index.html' ? '/' : u.pathname; if (!FILES[p]) return;
  e.respondWith(caches.open(APP).then(c => c.match(p)).then(hit => hit || fetch(r)));
});
