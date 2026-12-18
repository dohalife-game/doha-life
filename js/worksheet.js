// The worksheet on every student desk: the pages of today's worksheet, with a pen, typed text, an eraser and undo.
// Students can write on it only after the lesson slides are finished (the teacher showed them to the end, or, without a
// class, you watched them all yourself). What you write stays on this device: one worksheet for each lesson and day.
const KEY = 'dl_ws', KEEP = 8, COLORS = ['#1d3d8f', '#111111', '#c0392b', '#1f7a45'];
const AR = /[؀-ۿ]/;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class Worksheet {
  constructor(school) { this.S = school; this.G = school.G; this.ed = null; }
  all() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  key(les, day) { return les.id + ':' + day; }
  doc(les, day) { return this.all()[this.key(les, day)] || { t: Date.now(), pages: {}, handed: false }; }
  put(les, day, d) {
    const a = this.all(); d.t = Date.now(); a[this.key(les, day)] = d;
    for (const k of Object.keys(a).sort((p, q) => a[q].t - a[p].t).slice(KEEP)) delete a[k]; // only the newest worksheets are kept
    try { localStorage.setItem(KEY, JSON.stringify(a)); return true; } catch (e) { this.G.ui.toast('There is no more space on this device for worksheets.', 4); return false; }
  }
  written(d) { return Object.values(d.pages).some(l => l.length); }
  get open() { return !!this.ed && !!document.getElementById('wsCv') && !document.getElementById('modal').classList.contains('hidden'); }

  // ---------- the editor ----------
  show(c) {
    const S = this.S, G = this.G, les = S.lessonFor(c); if (!les) { G.ui.toast('Loading today’s lesson…'); S.loadLessons(); return; }
    const day = S.lessonDay(c), ed = this.ed = { c, les, day, p: 0, tool: 'pen', color: COLORS[0], zoom: false, undo: [], d: this.doc(les, day) }; G.ui.closeAll();
    const m = G.ui.showModal(`<div class="panel lessonview wsview"><div class="ph"><h2>✏️ <span translate="no">${esc(S.title(les))}</span></h2><button class="x" data-close>✕</button></div><p class="sub" id="wsSub"></p>
      <div class="wstools" id="wsTools"><button class="btn tool" data-t="pen">✏️ Pen</button><button class="btn tool" data-t="text">🔤 Type</button><button class="btn tool" data-t="erase">🧽 Eraser</button><button class="btn tool" data-t="move">✋ Scroll</button>
      <span class="wscol">${COLORS.map(v => `<button class="sw" data-c="${v}" style="background:${v}" aria-label="colour"></button>`).join('')}</span>
      <button class="btn ghost" data-a="undo">↩ Undo</button><button class="btn ghost" data-a="clear">🗑 Clear the page</button><button class="btn ghost" data-a="zoom">🔍 Zoom</button></div>
      <div class="lvpage wspage" id="wsPage"><div class="wsin" id="wsIn"><img id="wsImg" alt="" draggable="false"><canvas id="wsCv"></canvas><div class="wslock hidden" id="wsLock"><span id="wsLockT"></span></div></div></div>
      <div class="btns lvbar"><button class="btn" data-p="-1">Previous page</button><b id="wsNum"></b><button class="btn" data-p="1">Next page</button><button class="btn ghost" data-a="slides">🎞 Lesson slides</button><button class="btn" data-a="hand" id="wsHand">📤 Hand in</button></div></div>`, 'wide');
    m.querySelector('#wsTools').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; G.audio?.click?.();
      if (b.dataset.t) { this.commitText(); ed.tool = b.dataset.t; } else if (b.dataset.c) ed.color = b.dataset.c; else if (b.dataset.a === 'undo') this.undo(); else if (b.dataset.a === 'clear') this.clearPage(b); else if (b.dataset.a === 'zoom') ed.zoom = !ed.zoom; this.render(); };
    m.querySelector('.lvbar').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; G.audio?.click?.();
      if (b.dataset.p) this.turn(+b.dataset.p); else if (b.dataset.a === 'slides') S.reader(c, 'slides'); else if (b.dataset.a === 'hand') this.handIn(); };
    const img = m.querySelector('#wsImg'), cv = m.querySelector('#wsCv'); img.onload = () => { cv.width = img.naturalWidth; cv.height = img.naturalHeight; this.draw(); }; img.onerror = () => G.ui.toast('This page could not be loaded.', 4);
    cv.addEventListener('pointerdown', e => this.down(e)); cv.addEventListener('pointermove', e => this.move(e)); for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, e => this.up(e));
    this.render();
  }
  locked() { return !this.S.canWrite(this.ed.c); }
  items() { const d = this.ed.d; return d.pages[this.ed.p] ||= []; }
  render() {
    if (!this.open) return; const ed = this.ed, S = this.S, $ = id => document.getElementById(id), les = ed.les, lock = this.locked(), cl = S.cls(ed.c);
    const set = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v; };
    set('wsSub', lock ? 'You can write on the worksheet when the lesson slides are finished.' : ed.d.handed ? 'You handed in this worksheet. You can still read it and add to it.' : 'Write your answers with the pen, or type them. Your writing stays on this device.');
    const lk = $('wsLock'); lk.classList.toggle('hidden', !lock);
    if (lock) set('wsLockT', cl ? `🔒 ${S.nm(cl)} is showing the lesson slides. You can write when they are finished.` : '🔒 Watch all the lesson slides first, then you can write here. Press “🎞 Lesson slides”.');
    for (const b of document.querySelectorAll('#wsTools button')) { b.disabled = lock && !b.dataset.a?.startsWith('zoom') && b.dataset.t !== 'move'; b.classList.toggle('on', b.dataset.t === ed.tool || b.dataset.c === ed.color || (b.dataset.a === 'zoom' && ed.zoom)); }
    const p = ed.p = Math.max(0, Math.min(les.n - 1, ed.p)), img = $('wsImg'), src = S.src(les, p); if (img.getAttribute('src') !== src) { img.src = src; $('wsPage').scrollTop = 0; }
    $('wsPage').classList.toggle('zoom', ed.zoom); $('wsIn').className = 'wsin t-' + (lock ? 'move' : ed.tool); set('wsNum', `${p + 1} / ${les.n}`);
    document.querySelector('[data-p="-1"]').disabled = p === 0; document.querySelector('[data-p="1"]').disabled = p >= les.n - 1;
    const h = $('wsHand'); h.disabled = lock || ed.d.handed; set('wsHand', ed.d.handed ? '✅ Handed in' : '📤 Hand in');
    this.draw();
  }
  turn(d) { this.commitText(); const ed = this.ed, p = Math.max(0, Math.min(ed.les.n - 1, ed.p + d)); if (p !== ed.p) { ed.p = p; ed.undo = []; this.render(); } }
  // where the pointer is, from 0 to 1000 across and down the page
  at(e) { const cv = e.target, r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 1000), Math.round((e.clientY - r.top) / r.height * 1000)]; }
  snap() { const ed = this.ed; ed.undo.push(JSON.stringify(this.items())); if (ed.undo.length > 40) ed.undo.shift(); }
  save() { const ed = this.ed; this.put(ed.les, ed.day, ed.d); }
  down(e) {
    const ed = this.ed; if (!ed || this.locked() || ed.tool === 'move' || e.button > 0) return; e.preventDefault(); const [x, y] = this.at(e);
    if (ed.tool === 'text') { this.commitText(); this.textBox(x, y); return; }
    e.target.setPointerCapture(e.pointerId); this.snap();
    if (ed.tool === 'pen') { ed.stroke = { k: 's', c: ed.color, w: 3, p: [x, y] }; this.items().push(ed.stroke); this.draw(); }
    else { ed.erasing = true; this.erase(x, y); }
  }
  move(e) {
    const ed = this.ed; if (!ed) return; if (ed.stroke) { const [x, y] = this.at(e), p = ed.stroke.p; if (Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) >= 2) { p.push(x, y); this.draw(); } }
    else if (ed.erasing) { const [x, y] = this.at(e); this.erase(x, y); }
  }
  up() { const ed = this.ed; if (!ed || (!ed.stroke && !ed.erasing)) return; if (ed.stroke && ed.stroke.p.length === 2) ed.stroke.p.push(ed.stroke.p[0] + 1, ed.stroke.p[1]); ed.stroke = null; ed.erasing = false; this.save(); }
  erase(x, y) {
    const L = this.items(), cv = document.getElementById('wsCv'), k = cv.height / cv.width, n = L.length;
    for (let i = L.length - 1; i >= 0; i--) { const it = L[i];
      if (it.k === 's') { for (let j = 0; j < it.p.length; j += 2) if (Math.hypot(it.p[j] - x, (it.p[j + 1] - y) * k) < 22) { L.splice(i, 1); break; } }
      else if (x > it.x - 8 && x < it.x + (it.w || 120) + 8 && y > it.y - it.z * 1.1 / k && y < it.y + it.z * 0.4 / k) L.splice(i, 1); }
    if (L.length !== n) this.draw();
  }
  undo() { const ed = this.ed, s = ed.undo.pop(); if (s === undefined) { this.G.ui.toast('Nothing to undo.'); return; } ed.d.pages[ed.p] = JSON.parse(s); this.save(); }
  clearPage(b) {
    if (!this.items().length) return; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = '🗑 Press again to clear'; setTimeout(() => { delete b.dataset.sure; b.textContent = '🗑 Clear the page'; }, 3000); return; }
    delete b.dataset.sure; b.textContent = '🗑 Clear the page'; this.snap(); this.ed.d.pages[this.ed.p] = []; this.save();
  }
  // typing: a box where you pressed; Enter or pressing somewhere else puts the words on the page
  textBox(x, y) {
    const inn = document.getElementById('wsIn'), cv = document.getElementById('wsCv'), t = document.createElement('input'), ed = this.ed;
    t.className = 'wsinput'; t.dir = 'auto'; t.maxLength = 120; t.style.left = x / 10 + '%'; t.style.top = y / 10 + '%'; t.style.color = ed.color; t.style.fontSize = Math.max(12, 24 * cv.clientWidth / 1000) + 'px';
    t.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') this.commitText(); else if (e.key === 'Escape') { t.remove(); ed.box = null; } }; t.onkeyup = e => e.stopPropagation(); t.onblur = () => setTimeout(() => this.commitText(), 0);
    inn.appendChild(t); ed.box = { t, x, y }; setTimeout(() => t.focus(), 30);
  }
  commitText() {
    const ed = this.ed, b = ed?.box; if (!b) return; ed.box = null; const s = b.t.value.trim(); b.t.remove(); if (!s) return;
    const cv = document.getElementById('wsCv'), x = cv.getContext('2d'); x.font = `600 24px "Segoe UI", Tahoma, Arial`; const w = Math.round(x.measureText(s).width); // the font is 24 of the 1000 parts of the width, so this is the width in those parts
    this.snap(); this.items().push({ k: 't', x: b.x, y: b.y + Math.round(8 * cv.width / cv.height), s, c: ed.color, z: 24, w }); this.save(); this.draw();
  }
  draw() {
    const cv = document.getElementById('wsCv'); if (!cv || !this.ed || !cv.width) return; const x = cv.getContext('2d'), W = cv.width, H = cv.height, sx = W / 1000, sy = H / 1000;
    x.clearRect(0, 0, W, H); x.lineCap = 'round'; x.lineJoin = 'round';
    for (const it of this.ed.d.pages[this.ed.p] || []) {
      if (it.k === 's') { x.strokeStyle = it.c; x.lineWidth = it.w * sx; x.beginPath(); x.moveTo(it.p[0] * sx, it.p[1] * sy); for (let j = 2; j < it.p.length; j += 2) x.lineTo(it.p[j] * sx, it.p[j + 1] * sy); x.stroke(); }
      else { x.fillStyle = it.c; x.font = `600 ${it.z * sx}px "Segoe UI", Tahoma, Arial`; x.direction = AR.test(it.s) ? 'rtl' : 'ltr'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillText(it.s, it.x * sx, it.y * sy); }
    }
  }
  handIn() {
    const ed = this.ed, G = this.G; if (this.locked()) return; this.commitText();
    if (!this.written(ed.d)) { G.ui.toast('Write your answers first, then hand in the worksheet.', 4); return; }
    ed.d.handed = true; this.save(); this.S.handedIn(ed.c, ed.les); this.render();
  }
}
