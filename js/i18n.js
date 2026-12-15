// Languages. The game is written in English; this file shows it in another language without changing the rest of the code:
// it watches the page and replaces every English text with its translation from data/lang-xx.json.
// A key may contain {} for a part that changes ("You own {} cars"). In a translation {} stands for the parts in the same
// order, {1} {2} … for a certain part. {#} in a key is a part that starts with a digit. Parts are translated too (names of places, for example).
// What players write themselves stays as it is: put translate="no" on the element, or call keep(name).
export const LANGS = { ar: { n: 'العربية', rtl: true, v: 'ar' }, en: { n: 'English', v: 'en-GB' }, fr: { n: 'Français', v: 'fr-FR' }, ur: { n: 'اردو', rtl: true, v: 'ur-PK' } };
const KEY = 'dohalife_lang', ATTR = ['placeholder', 'aria-label', 'title'], LATIN = /[A-Za-zÀ-ž]{2}|^[A-Za-z]$|\d ?[mLhs]\b/, SENTENCE = /[a-z]{2} [a-z]+ [a-z]{2}/;
// in Arabic and Urdu a number with a sign in front or a temperature must stay in one piece: +20, 34°C
const NUMBER = /(^|[\s(])([+−-]\d[\d,.]*%?|-?\d+°C)(?![\d–-])/g, NUM = /(^|[\s(])[+−-]\d|°C/;
const CORE = /^([^\p{L}\p{N}_“"'(+#]*)(.*?)([^\p{L}\p{N}_%)”"'!?.…]*)$/su, esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const TOUCH = [/(اضغط) ([EFP])(?![A-Za-z])/g, /([Aa]ppuyez sur) ([EFP])(?![A-Za-z])/g, /()([EFP])(?= دبا)/g], ICON = { E: '✋', F: '🚗', P: '📷' };

let lang = 'en', words = new Map(), names = new Map(), byStart = new Map(), free = [], cache = new Map(), touch = false, signMap = null;
const raws = new WeakMap(), attrs = new WeakMap(), own = new Set(), files = {};
export const missing = new Set(); // texts without a translation, for tests
export const current = () => lang;
export const voice = () => LANGS[lang].v;
export const keep = name => { if (name) own.add(String(name)); };
export const setTouch = v => { touch = v; };
export const setSigns = m => { if (m !== signMap) { signMap = m; cache.clear(); } }; // the buttons of a game controller instead of keys

function learn(dict) {
  words = new Map(); byStart = new Map(); free = []; cache.clear(); missing.clear();
  for (const [k, v] of Object.entries(dict)) {
    if (!v) continue; if (!/\{#?\}/.test(k)) { words.set(k, v); continue; }
    const lit = k.split(/\{#?\}/), kind = k.match(/\{#?\}/g), p = { re: new RegExp('^' + lit.map((x, i) => esc(x) + (!kind[i] ? '' : (kind[i] === '{}' ? '(' : '(\\d') + (k.includes(' · ') ? '.*?)' : '(?:(?! · ).)*?)'))).join('') + '$', 's'), v, n: lit.join('').replace(/[^\p{L}]/gu, '').length }, a = lit[0].slice(0, 2);
    if (a.length === 2) { if (!byStart.has(a)) byStart.set(a, []); byStart.get(a).push(p); } else free.push(p);
  }
  for (const L of [free, ...byStart.values()]) L.sort((a, b) => b.n - a.n);
}
function pattern(s, depth, weak) {
  const letters = s.replace(/[^\p{L}]/gu, '').length;
  for (const L of [byStart.get(s.slice(0, 2)), free]) if (L) for (const p of L) {
    if (!weak && p.n < letters * 0.3) continue; const m = p.re.exec(s); if (!m) continue;
    let k = 0, bad = false; const part = i => find(m[i] || '', depth + 1) ?? (bad ||= SENTENCE.test(m[i] || ''), m[i] || ''), out = p.v.replace(/\{([\d#]?)\}/g, (_, d) => part(+d || ++k)); if (bad) continue; return out;
  }
  return null;
}
function one(s, depth, weak) { return words.get(s) ?? names.get(s) ?? pattern(s, depth, weak); }
// signs between the words: in Arabic and Urdu arrows point the other way and the comma looks different
const SIGNS = { '←': '→', '→': '←', ',': '،', ';': '؛', '?': '؟' }, signs = s => LANGS[lang].rtl ? s.replace(/[←→,;?]/g, a => SIGNS[a]).replace(/\.(?!\.)/g, lang === 'ur' ? '۔' : '.') : s;
// null = no translation known
function find(s, depth = 0) {
  if (!LATIN.test(s) || own.has(s)) return s; if (depth > 4) return null;
  const c = CORE.exec(s); if (c && own.has(c[2])) return s; let t = words.get(s) ?? names.get(s); if (t == null && c && c[2] && (t = words.get(c[2]) ?? names.get(c[2])) != null) return signs(c[1]) + t + signs(c[3]);
  t ??= pattern(s, depth); if (t != null) return t; if (c && c[2] && c[2] !== s && (t = one(c[2], depth)) != null) return signs(c[1]) + t + signs(c[3]);
  const bare = c && c[2] || s; if (/[.…!?]$/.test(bare) && (t = one(bare.replace(/[.…!?]+$/, ''), depth)) != null) return signs(c[1]) + t + signs(bare.match(/[.…!?]+$/)[0] + c[3]);
  if (depth === 0 && bare.length > 12 && !/[.…!?]$/.test(bare) && (t = words.get(bare + '.')) != null) return signs(c[1]) + t.replace(/[.۔]$/, '') + signs(c[3]);
  for (const cut of [/(\n+)/, /(\s+(?=\((?:step |QAR )?\d))/, /(\s+[·|—–→]\s+)/, /((?<=[.!?…”])\s+(?=\S))/, /(:\s+)/, /(,\s+)/, /(\s+\(|\)\s*)/]) {
    const L = s.split(cut); if (L.length < 3) continue; let hit = 0; const out = L.map((x, i) => { if (i % 2 || !LATIN.test(x)) return i % 2 ? signs(x) : x; const q = find(x, depth + 1); if (q != null) hit++; return q ?? x; });
    if (hit) { if (depth === 0) for (let i = 0; i < L.length; i += 2) if (LATIN.test(L[i]) && find(L[i], 1) == null) missing.add(L[i]); return out.join(''); }
  }
  if (c && (t = one(c[2], depth, true)) != null) return signs(c[1]) + t + signs(c[3]);
  return null;
}
/** The text in the language of the player. */
export function tr(s) {
  if (lang === 'en' || !s || !LATIN.test(s) && !NUM.test(s)) return s; let t = cache.get(s); if (t !== undefined) return t;
  const m = /^(\s*)(.*?)(\s*(?:\[[YN←→]\])?\s*)$/s.exec(s), q = m[2].replace(/\s+/g, ' ').replace(/’/g, "'"), f = find(m[2].includes('\n') ? m[2] : q);
  if (f == null) missing.add(q); t = f == null ? s : m[1] + f + m[3]; if (LANGS[lang].rtl) t = t.replace(NUMBER, '$1\u2066$2\u2069'); if (touch || signMap) for (const r of TOUCH) t = t.replace(r, (_, a, k) => (a ? a + ' ' : '') + (signMap || ICON)[k]);
  if (cache.size > 6000) cache.clear(); cache.set(s, t); return t;
}

// ---------- the page ----------
const off = e => !e || /^(SCRIPT|STYLE|TEXTAREA)$/.test(e.tagName) || e.closest('[translate=no]');
function text(n) {
  const v = n.nodeValue, r = raws.get(n); if (r && r.out === v) return; if (!v || !LATIN.test(v) && !NUM.test(v) || off(n.parentElement)) { if (r) raws.delete(n); return; }
  const t = tr(v); if (t !== v) { raws.set(n, { raw: v, out: t }); n.nodeValue = t; } else if (r) raws.delete(n);
}
function attr(e, a) {
  const v = e.getAttribute(a); if (!v) return; const r = attrs.get(e) || {}; if (r[a] && r[a].out === v) return; if (off(e)) return;
  const t = tr(v); if (t !== v) { r[a] = { raw: v, out: t }; attrs.set(e, r); e.setAttribute(a, t); }
}
function all(root, fn) {
  if (root.nodeType === 3) { fn(root); return; } if (root.nodeType !== 1) return;
  const w = document.createTreeWalker(root, 5), each = e => { for (const a of ATTR) if (e.hasAttribute(a)) fn(e, a); }; each(root); for (let n; (n = w.nextNode());) if (n.nodeType === 3) fn(n); else each(n);
}
const show = (n, a) => a ? attr(n, a) : text(n), back = (n, a) => { if (a) { const r = attrs.get(n)?.[a]; if (r && r.out === n.getAttribute(a)) n.setAttribute(a, r.raw); if (r) delete attrs.get(n)[a]; } else { const r = raws.get(n); if (r && r.out === n.nodeValue) n.nodeValue = r.raw; raws.delete(n); } };
const eye = new MutationObserver(L => { for (const m of L) { if (m.type === 'characterData') text(m.target); else if (m.type === 'attributes') attr(m.target, m.attributeName); else for (const n of m.addedNodes) all(n, show); } });

async function file(name) { if (!files[name]) { const r = await fetch(`data/${name}.json`); if (!r.ok) throw new Error(name); files[name] = await r.json(); } return files[name]; }
/** Switch the language at once, also in the middle of the game. */
export async function setLang(l, remember = true) {
  if (!LANGS[l]) l = 'en'; const L = LANGS[l]; let dict = {}, N = {};
  if (l !== 'en') [dict, N] = await Promise.all([file('lang-' + l), L.rtl ? file('lang-names') : {}]);
  eye.disconnect(); all(document.body, back); lang = l; names = new Map(Object.entries(N)); learn(dict);
  const h = document.documentElement; h.lang = l; h.dir = L.rtl ? 'rtl' : 'ltr'; if (remember) try { localStorage.setItem(KEY, l); } catch (e) { }
  if (l !== 'en') { all(document.body, show); eye.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR }); }
  document.querySelectorAll('[data-lang]').forEach(q => { const on = q.dataset.lang === l; q.classList.toggle('on', on); q.setAttribute('aria-pressed', on); });
  dispatchEvent(new Event('lang'));
}
export function wanted() {
  try { const k = localStorage.getItem(KEY); if (LANGS[k]) return k; } catch (e) { }
  for (const n of navigator.languages || [navigator.language || '']) { const k = n.slice(0, 2).toLowerCase(); if (LANGS[k]) return k; } return 'en';
}
/** The four buttons, for the start page and the settings. */
export const langButtons = () => `<div class="langs" translate="no" dir="ltr" role="group" aria-label="Language">${Object.entries(LANGS).map(([k, L]) => `<button type="button" data-lang="${k}" lang="${k}" class="${k === lang ? 'on' : ''}" aria-pressed="${k === lang}">${L.n}</button>`).join('')}</div>`;
document.addEventListener('click', async e => {
  const b = e.target.closest?.('[data-lang]'); if (!b || b.dataset.lang === lang) return;
  try { await setLang(b.dataset.lang); } catch (err) { console.warn('language', err); const n = LANGS[b.dataset.lang].n; b.textContent = '⚠ ' + n; setTimeout(() => { b.textContent = n; }, 2500); } // no connection and not saved on this device
});
const first = document.getElementById('titleLang'); if (first) first.innerHTML = langButtons();
export const ready = setLang(wanted(), false).catch(e => console.warn('language', e)).then(() => { if (first) first.innerHTML = langButtons(); });
