// Playing without internet. sw.js keeps the game files on the device; this file keeps the whole city map there as one
// packed file (made by tools/pack_map.py), reads streets from it, and switches to a newer game version when there is one.
import { installed } from './install.js';

const STORE = 'doha-map', $ = id => document.getElementById(id), sw = navigator.serviceWorker;
export const canSave = !!(sw && window.caches && window.DecompressionStream && crypto.subtle);

// The city map normally comes from a public copy (index.html says where), then its backup address, then the game server.
const base = document.querySelector('meta[name="map-base"]')?.content || '';
const sources = base ? [...new Set([base, base.replace('//cdn.jsdelivr.net/', '//fastly.jsdelivr.net/')])].map(url => ({ url, fails: 0 })) : [];

// ---------- the packed map ----------
const info = fetch('data/map/offline.json').then(r => r.ok ? r.json() : null).catch(() => null);
function unpack(buf, fresh) { const n = new DataView(buf).getUint32(0, true); return { buf, fresh, at: 4 + n, index: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) }; }
let pack = (async () => {
  if (!canSave) return null;
  try {
    const c = await caches.open(STORE), keys = await c.keys(); if (!keys.length) return null;
    const i = await info, now = i && keys.find(k => k.url.endsWith('/' + i.file)); return unpack(await (await c.match(now || keys[0])).arrayBuffer(), !!now);
  } catch (e) { console.warn('saved map not usable', e); return null; }
})();
function read(p, path) { const e = p?.index[path]; return e ? new Response(new Blob([new Uint8Array(p.buf, p.at + e[0], e[1])]).stream().pipeThrough(new DecompressionStream('gzip'))) : null; }

export async function mapFetch(path) {
  const p = await pack, own = p?.fresh && read(p, path); if (own) return own;
  for (const s of sources) {
    if (s.fails >= 3) continue;
    try { const r = await fetch(s.url + path, { signal: AbortSignal.timeout(12000) }); if (r.ok) { s.fails = 0; return r; } } catch (e) { }
    s.fails++;
  }
  try { const r = await fetch('data/map/' + path); if (r.ok) return r; throw new Error('map ' + r.status); }
  catch (e) { const old = read(p, path); if (old) return old; throw e; } // an older saved map is better than none
}

async function saveMap(progress) {
  if ((await pack)?.fresh) return;
  const i = await info; if (!i) throw new Error('The download is not available right now. Please try again later.');
  navigator.storage?.persist?.().catch(() => { });
  for (const from of [...sources.map(s => s.url), 'data/map/']) {
    let buf; try {
      const r = await fetch(from + i.file); if (!r.ok) continue;
      const parts = [], rd = r.body.getReader(); let got = 0;
      for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; progress(Math.min(1, got / i.size)); }
      buf = await new Blob(parts).arrayBuffer();
      const sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(v => v.toString(16).padStart(2, '0')).join(''); if (sha !== i.sha) continue;
    } catch (e) { continue; }
    const c = await caches.open(STORE), key = new URL('data/map/' + i.file, location.origin).href;
    try { await c.put(key, new Response(buf)); } catch (e) { throw new Error('There is not enough free space on this device.'); }
    for (const k of await c.keys()) if (k.url !== key) await c.delete(k);
    pack = Promise.resolve(unpack(buf, true)); return;
  }
  throw new Error('The download stopped. Check your internet connection and try again.');
}

// ---------- the game files ----------
// Browsers put off their own update checks for a minute after they start, so the game asks the server itself which
// version is current (/version) and registers that one. The address with ? goes past sw.js, the one without is answered by it.
const ask = async u => { try { const r = await fetch(u, { cache: 'no-store', signal: AbortSignal.timeout(20000) }), v = r.ok ? (await r.text()).trim() : ''; return /^[0-9a-f]{16}$/.test(v) ? v : null; } catch (e) { return null; } };
const register = v => sw.register('/sw.js?v=' + v, { updateViaCache: 'none' });
const settled = w => new Promise(r => { const f = () => { if (w.state !== 'installing') r(w.state); }; w.addEventListener('statechange', f); f(); setTimeout(() => r('slow'), 90000); });
async function saveGame() {
  if ((await sw.getRegistration())?.active) return;
  const v = await ask('/version?now'); if (!v) throw new Error('The game server does not answer. Please try again in a minute.');
  const reg = await register(v).catch(() => { throw new Error('This browser does not allow saving the game. Please use Chrome, Edge or Safari.'); }), w = reg.installing || reg.waiting;
  if (!reg.active && (!w || !['installed', 'activating', 'activated'].includes(await settled(w)))) throw new Error('The game files could not be saved. Check your internet connection and try again.');
}
let saving = false;
const busy = () => { const G = window.G; return saving || G?.running || G?.studio || G?.loadingArea || !$('authBox').classList.contains('hidden'); };
// true: a newer version of the game is ready and the page is about to reload with it
export async function newest(force, say) {
  if (!canSave || !sw.controller) return false; // not stored yet: this page came straight from the server
  const [own, now] = await Promise.all([ask('/version'), ask('/version?now')]); if (own && own === now) return false;
  let w; try { const reg = now ? await register(now) : await sw.getRegistration(); w = reg?.installing || reg?.waiting; } catch (e) { }
  if (!w) return false; say?.();
  if (await settled(w) !== 'installed' || (!force && busy()) || Date.now() - (+sessionStorage.getItem('dl_up') || 0) < 15000) return false;
  sessionStorage.setItem('dl_up', Date.now()); sw.addEventListener('controllerchange', () => location.reload(), { once: true }); w.postMessage('go'); return true;
}
if (canSave) { if (sw.controller) newest(false); else setTimeout(() => saveGame().catch(() => { }), 8000); }

// ---------- title screen ----------
export function titleNote(t) { const n = $('offNote'); n.textContent = t; n.classList.toggle('hidden', !t); }
export async function offlineTitle() {
  const b = $('btnSave'), i = await info, mb = i ? ` (${Math.round(i.size / 1e6)} MB)` : ''; if (!canSave) return;
  const ready = async () => !!((await pack)?.fresh && (await sw.getRegistration())?.active);
  const done = () => { b.classList.add('hidden'); titleNote(navigator.onLine ? '✅ Saved on this device. The offline game works without internet.' : '📴 No internet. The offline game works; Play Online needs a connection.'); };
  const run = async () => {
    if (saving) return; if (await ready()) { done(); return; } saving = true; b.disabled = true; b.classList.remove('hidden'); titleNote(''); b.textContent = '⬇ Saving…';
    try { await saveMap(p => { b.textContent = `⬇ Saving the city… ${Math.round(p * 100)}%`; }); b.textContent = '⬇ Saving the game…'; await saveGame(); done(); }
    catch (e) { titleNote('⚠ ' + e.message); b.textContent = '📥 Try again' + mb; } finally { saving = false; b.disabled = false; }
  };
  b.onclick = run; if (await ready()) { done(); return; }
  if (!navigator.onLine) { done(); return; }
  b.textContent = '📥 Play without internet' + mb; b.classList.remove('hidden'); addEventListener('appinstalled', run);
  if (installed() && !navigator.connection?.saveData) run();
}
