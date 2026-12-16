// The school: reception, principal's office, four classrooms, corridors with lockers, library, cafeteria, sports hall
// and toilets. Teachers and students are real players only: the server (server/school.py) keeps who is a teacher or a
// student, which classes are on, what each whiteboard says, who a teacher muted and which doors are open.
// Lessons: every day one worksheet (data/lessons.json, pictures in data/lessons/NN/) is on the screen of every classroom.
// The teacher of a class turns its pages for everybody in the class; without a class each player reads every page alone.
import * as THREE from 'three';
import { sign, two } from './bigplaces.js';
import { tr, current } from './i18n.js';

const std = o => new THREE.MeshStandardMaterial(o), PI = Math.PI;
export const SCHOOL_SIZE = [60, 48, 4.6];
export const CLASSES = ['c1', 'c2', 'c3', 'c4'];
// rooms: id, x0, z0, x1, z1. The door of the building is in the middle of the front wall (z = +24).
const ROOMS = [['boys', -30, 13, -23, 24], ['girls', -23, 13, -16, 24], ['office', -16, 13, -6, 24], ['lobby', -6, 13, 6, 24], ['library', 6, 13, 30, 24],
  ['c1', -30, -10, -16, 8], ['c2', -16, -10, -2, 8], ['c3', 2, -10, 16, 8], ['c4', 16, -10, 30, 8], ['cafe', -30, -24, -2, -10], ['gym', 2, -24, 30, -10]];
// doors that open and close: id, x, z of the wall, which way the door turns (into the room)
const DOORS = [['b', -26.5, 13, -1], ['g', -19.5, 13, -1], ['o', -11, 13, -1], ['l', 10, 13, -1], ['c1', -18.2, 8, 1], ['c2', -4.2, 8, 1], ['c3', 4.2, 8, 1], ['c4', 18.2, 8, 1]];
const OPEN0 = new Set(['l', 'c1', 'c2', 'c3', 'c4']); // open when nobody has closed them yet
const AR_NUM = ['', '١', '٢', '٣', '٤'];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const qatarDay = () => Math.floor((Date.now() / 1000 + 3 * 3600) / 86400); // the lesson changes at midnight in Doha
const fitText = (x, s, size, maxW, weight = 600) => { do x.font = `${weight} ${size}px Segoe UI, Tahoma, Arial`; while (x.measureText(s).width > maxW && (size -= 2) > 12); };

function mats(I) {
  const M = I.mats, set = (k, f) => M[k] ||= f();
  set('swall', () => std({ color: 0xf3efe6, roughness: 0.9 })); set('sdado', () => std({ color: 0x5f93a3, roughness: 0.7 }));
  set('svinyl', () => std({ color: 0xc9d2d6, roughness: 0.5 })); set('sdesk', () => std({ color: 0xdcc296, roughness: 0.55 }));
  set('schair', () => std({ color: 0x2c5f93, roughness: 0.6 })); set('schair2', () => std({ color: 0xc0392b, roughness: 0.6 }));
  set('sboard', () => std({ color: 0xfbfbfb, roughness: 0.2 })); set('slocker', () => std({ color: 0x3d6e9c, metalness: 0.45, roughness: 0.45 }));
  set('swin', () => std({ color: 0xcfe6f5, emissive: 0xbcdcf2, emissiveIntensity: 0.85, roughness: 0.1 })); set('sdoor', () => std({ color: 0x9a6b43, roughness: 0.55 }));
  set('scourt', () => std({ color: 0xc58b4f, roughness: 0.4 })); set('sline', () => std({ color: 0xffffff, roughness: 0.5 }));
  set('sorange', () => std({ color: 0xe8692a, roughness: 0.5 })); set('scork', () => std({ color: 0xb58a5a, roughness: 0.95 }));
  set('sporcel', () => std({ color: 0xf6f8f9, roughness: 0.15 })); set('smirror', () => std({ color: 0xdfe9ee, metalness: 0.9, roughness: 0.05 }));
  set('sstall', () => std({ color: 0x8fb3c2, roughness: 0.5 })); set('sfood', () => std({ color: 0xe0a73a, roughness: 0.6 }));
}

export class School {
  constructor(G) {
    Object.assign(this, { G, st: { roles: {}, classes: {}, doors: {} }, seats: [], doors: [], boards: {}, screens: {}, view: {}, imgs: new Map(), L: null, dayOff: 0, rd: null, poi: null, bt: 0 });
    // a button to read today's lesson, shown while you are in a classroom
    const b = this.btn = document.createElement('button'); b.id = 'lessonHud'; b.className = 'hidden'; b.textContent = '📖 Today’s lesson'; document.getElementById('hud')?.appendChild(b);
    b.onclick = () => this.reader(this.myZone());
    addEventListener('lang', () => { for (const c in this.boards) this.drawBoard(c); for (const c in this.screens) this.drawScreen(c); this.renderReader(); }); // the writing on the boards and screens in the new language
    addEventListener('keydown', e => { if (!this.readerOpen()) return; const rtl = document.dir === 'rtl', k = e.key;
      const d = k === 'PageDown' || k === (rtl ? 'ArrowLeft' : 'ArrowRight') ? 1 : k === 'PageUp' || k === (rtl ? 'ArrowRight' : 'ArrowLeft') ? -1 : 0; if (d) { e.preventDefault(); e.stopPropagation(); this.turn(d); } }, true);
  }
  get here() { const p = this.G.interiors.poi; return this.G.mode === 'inside' && p && p.type === 'school' ? p : null; }
  get online() { return !!this.G.net?.online; }
  get me() { return this.G.net?.me?.id; }
  roleOf(id) { return this.st.roles[id] || ''; }
  get myRole() { return this.me ? this.roleOf(this.me) : ''; }
  cls(c, poi = this.here) { return poi ? this.st.classes[poi.id + ':' + c] : null; }
  mutedNow(id) { for (const k in this.st.classes) { const c = this.st.classes[k]; if (c.on && c.muted?.includes(id)) return true; } return false; }
  doorOpen(id) { const v = this.here ? this.st.doors[this.here.id + ':' + id] : undefined; return v === undefined ? OPEN0.has(id) : v; }
  zoneAt(x, z) { if (!this.here) return null; for (const r of ROOMS) if (x > r[1] && x < r[3] && z > r[2] && z < r[4]) return r[0]; return 'hall'; }
  inRoom(c) { const G = this.G, k = G.interiors.key(); return [...G.net.players.values()].filter(r => r.buf.length && (r.inside || null) === k && this.zoneAt(r.pos.x, r.pos.z) === c); }
  send(op, o = {}) {
    if (!this.online) { this.G.ui.toast('Teachers and students are real players, so this needs the online game.', 5); return false; }
    this.G.net.send({ t: 'school', op, ...o }); return true;
  }
  clear() { this.seats = []; this.doors = []; this.boards = {}; this.screens = {}; this.poi = null; }
  myZone() { const P = this.G.player.pos, z = this.here ? this.zoneAt(P.x, P.z) : null; return CLASSES.includes(z) ? z : null; }

  // ---------- what the server says ----------
  onState(m) {
    const G = this.G, old = this.st, me = this.me; this.st = { roles: m.roles || {}, classes: m.classes || {}, doors: m.doors || {} }; if (m.day) this.dayOff = m.day - qatarDay();
    for (const k of new Set([...Object.keys(old.roles), ...Object.keys(this.st.roles)])) if (old.roles[k] !== this.st.roles[k]) {
      if (+k === me) { const r = this.st.roles[k]; G.ui.toast(r === 'teacher' ? '🧑‍🏫 You are a teacher now. Go to the teacher’s desk in a classroom to start a class.' : r === 'student' ? '🎒 You are a student now. Sit at a desk when a class starts.' : '🏫 You have no role at the school now.', 5); }
      else G.net.players.get(+k)?.refreshTag();
    }
    const p = this.here;
    if (p) for (const c of CLASSES) {
      const k = p.id + ':' + c, a = old.classes[k], b = this.st.classes[k], n = c.slice(1);
      if (!a && b) G.ui.toast(`🔔 Classroom ${n}: ${b.name} started a class.`, 5); else if (a && !b) G.ui.toast(`🔕 Classroom ${n}: the class has ended.`, 4);
      if (JSON.stringify(a) !== JSON.stringify(b)) { this.drawBoard(c); this.drawScreen(c); }
      // a student reading the lesson goes with the page the teacher shows
      if (this.rd?.c === c && b && b.teacher !== me && b.page !== a?.page) this.rd.p = b.page || 0;
    }
    this.renderReader();
    if (me && this.mutedNow(me) !== (old.muted || false)) { const mu = this.mutedNow(me); G.ui.toast(mu ? '🔇 Your teacher muted your microphone for this class.' : '🎤 Your teacher lets you talk again.', 4); }
    this.st.muted = me ? this.mutedNow(me) : false;
    G.voice?.applyMic(); G.voice?.retag();
  }

  // ---------- menus ----------
  roleMenu() {
    const G = this.G; if (!this.online) { G.ui.toast('Teachers and students are real players, so this needs the online game.', 5); return; }
    const r = this.myRole, on = k => r === k ? '✅ ' : '';
    G.ui.menu({ title: '🏫 Doha Life School', subtitle: 'Teachers and students are real players. Choose what you want to be here.', items: [
      { label: on('teacher') + '🧑‍🏫 Be a teacher', sub: 'Start and end classes, write on the whiteboard and mute students during your class', action: () => this.send('role', { role: 'teacher' }) },
      { label: on('student') + '🎒 Be a student', sub: 'Join classes, sit at a desk and talk with voice chat', action: () => this.send('role', { role: 'student' }) },
      { label: on('') + '🚶 No role', sub: 'Just visit the school', action: () => this.send('role', { role: '' }) }] });
  }
  teacherMenu(c) {
    const G = this.G, n = c.slice(1), cl = this.cls(c), me = this.me;
    if (!this.online) { G.ui.toast('Teachers and students are real players, so this needs the online game.', 5); return; }
    if (this.myRole !== 'teacher') { G.ui.toast('Only teachers can use the teacher’s desk. Choose your role at the reception.', 5); return; }
    if (cl && cl.teacher !== me) { G.ui.toast(`${esc(cl.name)} is teaching in this classroom.`, 4); return; }
    const items = [], les = this.lessonFor(c), lt = les ? `<span translate="no">${esc(this.title(les))}</span>` : 'Loading today’s lesson…'; this.loadLessons();
    if (!cl) items.push({ label: '🔔 Start the class', sub: 'Everybody in the school sees that your class has started', action: () => this.send('start', { c }) }, { label: '📖 Look at today’s lesson', sub: lt, action: () => this.reader(c) });
    else {
      items.push({ label: '📖 Show today’s lesson and turn its pages', sub: lt, action: () => this.reader(c) });
      items.push({ label: '✏️ Write on the whiteboard', sub: cl.board ? `<span translate="no">${esc(cl.board)}</span>` : 'Everybody in the classroom can read it', action: () => this.write(c) });
      if (cl.board) items.push({ label: '🧽 Clean the whiteboard', action: () => this.send('board', { c, text: '' }) });
      const kids = this.inRoom(c);
      if (kids.length) {
        items.push({ label: '🔇 Mute all students', sub: 'Only during this class', action: () => this.send('mute', { c, who: kids.map(r => r.id), on: true }) }, { label: '🎤 Let all students talk', action: () => this.send('mute', { c, who: kids.map(r => r.id), on: false }) });
        for (const r of kids) { const m = cl.muted.includes(r.id); items.push({ label: m ? `🎤 Let ${r.name} talk` : `🔇 Mute ${r.name}`, action: () => this.send('mute', { c, who: [r.id], on: !m }) }); }
      } else items.push({ label: '👥 No students in this classroom yet', sub: 'Students who come in can sit at the desks' });
      items.push({ label: '🔕 End the class', sub: 'Students can talk freely again', action: () => this.send('end', { c }) });
    }
    G.ui.menu({ title: `🏫 Classroom ${n}`, items });
  }
  write(c) {
    const G = this.G, cl = this.cls(c); G.ui.closeAll();
    const m = G.ui.showModal(`<div class="panel"><div class="ph"><h2>✏️ Whiteboard</h2><button class="x" data-close>✕</button></div><div class="tabbody"><p class="sub">Everybody in the classroom can read it. At most 160 letters.</p><textarea id="sbText" maxlength="160" rows="4" style="width:100%;font-size:16px"></textarea><div class="btns"><button class="btn" data-ok>Write</button></div></div></div>`);
    const ta = m.querySelector('#sbText'); ta.value = cl?.board || ''; ta.onkeydown = e => e.stopPropagation(); ta.onkeyup = e => e.stopPropagation(); setTimeout(() => ta.focus(), 50);
    m.querySelector('[data-ok]').onclick = () => { this.send('board', { c, text: ta.value }); G.ui.closeAll(); };
  }
  toggleDoor(d) {
    const open = !this.doorOpen(d.id); if (this.online) this.send('door', { d: d.id, open }); else this.st.doors[this.here.id + ':' + d.id] = open;
    this.G.audio?.door?.();
  }
  shoot() {
    const G = this.G; G.homes.busy('point', 1.3, '🏀 Shooting…', () => { const ok = Math.random() < 0.45; G.ui.toast(ok ? '🏀 Swish! Great shot.' : '🏀 Missed. Try again!', 2.5); if (ok) G.audio?.clap?.(); });
  }

  // ---------- lessons ----------
  today() { return qatarDay() + this.dayOff; }
  loadLessons() {
    if (this.L || this._lp) return;
    const done = j => { this._lp = null; this.L = j?.lessons?.length ? j : false; for (const c in this.screens) this.drawScreen(c); this.renderReader(); };
    this._lp = fetch('/data/lessons.json').then(r => r.ok ? r.json() : null).then(done, () => done(null));
  }
  lessonFor(c) {
    const L = this.L; if (!L) return null; const n = L.lessons.length, [y, mo, d] = L.start.split('-').map(Number), s = Math.round(Date.UTC(y, mo - 1, d) / 86400000), day = this.cls(c)?.lesson ?? this.today();
    return L.lessons[((day - s) % n + n) % n];
  }
  title(les) { return les[current()] || les.en; }
  pageOf(c, les) { const cl = this.cls(c); return Math.max(0, Math.min(les.n - 1, cl ? cl.page || 0 : this.view[c] || 0)); }
  src(les, p) { return '/data/lessons/' + les.id + '/' + (p + 1) + '.jpg'; }
  img(les, p) {
    const k = this.src(les, p); let im = this.imgs.get(k); if (im) return im;
    im = new Image(); im.decoding = 'async'; im.onload = () => { for (const c in this.screens) this.drawScreen(c); }; im.onerror = () => { im.bad = true; for (const c in this.screens) this.drawScreen(c); };
    im.src = k; this.imgs.set(k, im); if (this.imgs.size > 24) this.imgs.delete(this.imgs.keys().next().value); return im;
  }
  // the screen next to the whiteboard: the title of today's lesson, the page and who is teaching
  drawScreen(c) {
    const s = this.screens[c]; if (!s) return; const x = s.ctx, W = 800, H = 1160, les = this.lessonFor(c), cl = this.cls(c);
    x.direction = document.dir === 'rtl' ? 'rtl' : 'ltr'; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillStyle = '#0d1b2a'; x.fillRect(0, 0, W, H);
    if (!les) { const t = tr(this.L === false ? 'The lessons could not be loaded.' : 'Loading today’s lesson…'); x.fillStyle = '#9fb3c8'; fitText(x, t, 38, W - 80); x.fillText(t, W / 2, H / 2); s.tex.needsUpdate = true; return; }
    const p = this.pageOf(c, les), t = this.title(les), head = `${tr('Today’s lesson')} · ${p + 1} / ${les.n}`;
    x.fillStyle = '#16324f'; x.fillRect(0, 0, W, 104); x.fillStyle = '#e8c46a'; x.fillRect(0, 100, W, 4); fitText(x, head, 28, W - 40); x.fillText(head, W / 2, 28);
    x.fillStyle = '#ffffff'; fitText(x, t, 38, W - 40, 700); x.fillText(t, W / 2, 70);
    const im = this.img(les, p), top = 116, aw = W - 32, ah = H - 64 - top;
    if (im.complete && im.naturalWidth) { const k = Math.min(aw / im.naturalWidth, ah / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k, l = (W - w) / 2, u = top + (ah - h) / 2; x.fillStyle = '#ffffff'; x.fillRect(l, u, w, h); x.drawImage(im, l, u, w, h); }
    else { const m = tr(im.bad ? 'This page could not be loaded.' : 'Loading…'); x.fillStyle = '#f4f6f8'; x.fillRect(16, top, aw, ah); x.fillStyle = '#8a929a'; fitText(x, m, 40, aw - 40); x.fillText(m, W / 2, top + ah / 2); }
    if (p + 1 < les.n) this.img(les, p + 1); // ready for the next page
    const foot = cl ? `${tr('Teacher')}: ${cl.name}` : tr('No class right now'); x.fillStyle = cl ? '#3ccf7a' : '#9fb3c8'; fitText(x, foot, 30, W - 40); x.fillText(foot, W / 2, H - 32);
    s.tex.needsUpdate = true;
  }
  // reading the lesson on your own screen, page by page
  readerOpen() { return !!this.rd && !!document.getElementById('lvImg') && !document.getElementById('modal').classList.contains('hidden'); }
  reader(c) {
    const G = this.G; if (!c) return; if (this.L === false) this.L = null; this.loadLessons();
    const les = this.lessonFor(c); this.rd = { c, p: les ? this.pageOf(c, les) : 0, zoom: false }; G.ui.closeAll();
    const m = G.ui.showModal(`<div class="panel lessonview"><div class="ph"><h2 id="lvTitle">📖 Today’s lesson</h2><button class="x" data-close>✕</button></div><p class="sub" id="lvSub"></p><div class="lvpage" id="lvPage"><img id="lvImg" alt=""></div>
      <div class="btns lvbar"><button class="btn" data-lv="-1">Previous page</button><b id="lvNum"></b><button class="btn" data-lv="1">Next page</button><button class="btn ghost" data-lv="zoom">🔍 Zoom</button></div></div>`, 'wide');
    m.querySelector('.lvbar').onclick = e => { const b = e.target.closest('[data-lv]'); if (!b || b.disabled) return; G.audio?.click?.(); if (b.dataset.lv === 'zoom') { this.rd.zoom = !this.rd.zoom; this.renderReader(); } else this.turn(+b.dataset.lv); };
    this.renderReader();
  }
  renderReader() {
    if (!this.readerOpen()) return; const $ = id => document.getElementById(id), c = this.rd.c, les = this.lessonFor(c), cl = this.cls(c), set = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v; };
    set('lvSub', !les ? (this.L === false ? 'The lessons could not be loaded. Check the internet connection and try again.' : 'Loading today’s lesson…')
      : cl && cl.teacher === this.me ? 'You are the teacher: the screen in the classroom and your students follow the page you show.'
      : cl ? `${cl.name} is teaching: you see the page your teacher shows. You can also look at other pages.` : 'No class right now. You can read every page yourself.');
    if (!les) { $('lvImg').removeAttribute('src'); set('lvNum', ''); return; }
    const p = this.rd.p = Math.max(0, Math.min(les.n - 1, this.rd.p)), h = `📖 <span translate="no">${esc(this.title(les))}</span>`, im = $('lvImg'), src = this.src(les, p);
    if (this.rd.h !== h) { this.rd.h = h; $('lvTitle').innerHTML = h; }
    if (im.getAttribute('src') !== src) { im.src = src; $('lvPage').scrollTop = 0; }
    $('lvPage').classList.toggle('zoom', this.rd.zoom); set('lvNum', `${p + 1} / ${les.n}`);
    document.querySelector('[data-lv="-1"]').disabled = p === 0; document.querySelector('[data-lv="1"]').disabled = p >= les.n - 1;
    if (!cl && this.view[c] !== p) { this.view[c] = p; this.drawScreen(c); } // without a class the screen shows the page you read
  }
  turn(d) {
    const c = this.rd?.c, les = c && this.lessonFor(c); if (!les) return; const p = Math.max(0, Math.min(les.n - 1, this.rd.p + d)); if (p === this.rd.p) return;
    this.rd.p = p; const cl = this.cls(c); if (cl && cl.teacher === this.me) this.send('page', { c, page: p }); this.renderReader();
  }

  // ---------- whiteboards ----------
  drawBoard(c) {
    const b = this.boards[c]; if (!b) return; const cl = this.cls(c), x = b.ctx, W = 1024, H = 340, n = c.slice(1);
    x.fillStyle = '#fbfbfb'; x.fillRect(0, 0, W, H); x.direction = document.dir === 'rtl' ? 'rtl' : 'ltr'; x.textBaseline = 'top';
    x.fillStyle = '#8a929a'; x.font = '600 30px Segoe UI, Tahoma, Arial'; x.textAlign = 'left'; x.fillText(`${tr('Classroom')} ${n}`, 24, 16); x.textAlign = 'right'; x.fillText('الفصل ' + AR_NUM[n], W - 24, 16);
    x.textAlign = 'center';
    if (!cl) { x.fillStyle = '#b5bcc3'; x.font = '600 40px Segoe UI, Tahoma, Arial'; x.fillText(tr('No class right now'), W / 2, 150); }
    else {
      x.fillStyle = '#1f7a45'; x.font = '700 34px Segoe UI, Tahoma, Arial'; x.fillText(`${tr('Class is on')} · ${tr('Teacher')}: ${cl.name}`, W / 2, 62);
      x.fillStyle = '#1d3d8f'; x.font = '600 46px "Segoe Print", "Comic Sans MS", Tahoma, Arial'; const words = (cl.board || '').split(/\s+/), lines = []; let l = '';
      for (const w of words) { const t = l ? l + ' ' + w : w; if (x.measureText(t).width > W - 80 && l) { lines.push(l); l = w; } else l = t; } if (l) lines.push(l);
      lines.slice(0, 4).forEach((s, k) => x.fillText(s, W / 2, 120 + k * 54));
    }
    b.tex.needsUpdate = true;
  }

  // ---------- every frame ----------
  update(dt) {
    const show = !!this.myZone() && !this.G.ui.modalOpen; if (show !== this._bs) { this._bs = show; this.btn.classList.toggle('hidden', !show); }
    if (this.here && this.L && (this._dt = (this._dt || 0) + dt) > 10) { this._dt = 0; const d = this.today(); if (d !== this._day) { this._day = d; for (const c in this.screens) this.drawScreen(c); } }
    if (!this.here || !this.doors.length) return;
    for (const d of this.doors) { const o = this.doorOpen(d.id), t = o ? d.swing * 1.55 : 0; d.a += (t - d.a) * Math.min(1, dt * 7); d.piv.rotation.y = d.a; d.col.y0 = o ? -100 : 0; }
  }

  // ---------- the building ----------
  build(I, poi, c) {
    const { A, w, d, h } = c, G = this.G, col = I.col, seats = this.seats = [], g = I.group; mats(I); this.poi = poi; this.doors = []; this.boards = {}; this.screens = {}; this.loadLessons();
    const box = (k, x0, y0, z0, x1, y1, z1) => A(k).box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0);
    // floors of the rooms over the corridor tiles
    for (const r of ROOMS) { const k = r[0][0] === 'c' && r[0].length === 2 ? 'svinyl' : { library: 'wood', office: 'wood', lobby: 'marble', gym: 'scourt' }[r[0]]; if (k) A(k).flat(r[1], r[2], r[3], r[4], 0.004, 1); }
    // walls: a painted lower part, plaster above, a gap with a lintel where there is a door
    const seg = (ax, az, bx, bz) => { if (Math.abs(bx - ax) + Math.abs(bz - az) < 0.05) return; const alongX = az === bz, t = 0.2;
      if (alongX) { box('sdado', ax, 0, az - 0.12, bx, 1.1, az + 0.12); box('swall', ax, 1.1, az - t / 2, bx, h, az + t / 2); col.box(ax, az - t / 2, bx, az + t / 2, 10); }
      else { box('sdado', ax - 0.12, 0, az, ax + 0.12, 1.1, bz); box('swall', ax - t / 2, 1.1, az, ax + t / 2, h, bz); col.box(ax - t / 2, az, ax + t / 2, bz, 10); } };
    const wall = (ax, az, bx, bz, gaps = [], gw = 1.2) => { const alongX = az === bz, a = alongX ? ax : az, b = alongX ? bx : bz, cuts = gaps.map(q => Array.isArray(q) ? q : [q - gw / 2, q + gw / 2]).sort((p, q) => p[0] - q[0]); let s = a;
      for (const [g0, g1] of cuts) { if (alongX) { seg(s, az, g0, az); box('swall', g0, 2.3, az - 0.1, g1, h, az + 0.1); } else { seg(ax, s, ax, g0); box('swall', ax - 0.1, 2.3, g0, ax + 0.1, h, g1); } s = g1; }
      if (alongX) seg(s, az, b, az); else seg(ax, s, ax, b); };
    wall(-30, 13, -6, 13, [-26.5, -19.5, -11]); wall(6, 13, 30, 13, [10]);
    wall(-30, 8, -2, 8, [-18.2, -4.2]); wall(2, 8, 30, 8, [4.2, 18.2]);
    wall(-30, -10, -2, -10); wall(2, -10, 30, -10);
    for (const x of [-23, -16, -6, 6]) wall(x, 13, x, 24);
    wall(-16, -10, -16, 8); wall(16, -10, 16, 8); wall(-2, -24, -2, 8, [[-18.5, -15.5]]); wall(2, -24, 2, 8, [[-14, -11.2]]);
    // doors that turn on their hinge, shared with the other players of the session
    const dg = new THREE.BoxGeometry(1.12, 2.24, 0.05), hg = new THREE.BoxGeometry(0.14, 0.03, 0.07);
    for (const [id, x, z, swing] of DOORS) {
      const piv = new THREE.Group(); piv.position.set(x - 0.56, 0, z); const leaf = new THREE.Mesh(dg, I.mats.sdoor); leaf.position.set(0.56, 1.13, 0); leaf.castShadow = true; piv.add(leaf);
      for (const s of [-1, 1]) { const hd = new THREE.Mesh(hg, I.mats.metal); hd.position.set(1.0, 1.02, s * 0.05); piv.add(hd); }
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.6, 0.055), I.mats.glass); win.position.set(0.56, 1.6, 0); piv.add(win); g.add(piv);
      const o = { id, piv, swing, a: 0, col: col.box(x - 0.6, z - 0.12, x + 0.6, z + 0.12, 3) }; this.doors.push(o);
      I.spot(x, z, 1.25, () => this.doorOpen(id) ? 'Close the door' : 'Open the door', () => this.toggleDoor(o));
    }
    // windows on the outside walls
    const win = (x, z, alongX, len = 1.8, y = 1.9, hh = 1.3) => { const n = alongX ? [0, 0, z > 0 ? -1 : 1] : [x > 0 ? -1 : 1, 0, 0];
      if (alongX) { box('swin', x - len / 2, y - hh / 2, z + n[2] * 0.03 - 0.02, x + len / 2, y + hh / 2, z + n[2] * 0.03 + 0.02); box('white', x - len / 2 - 0.06, y - hh / 2 - 0.08, z + n[2] * 0.06 - 0.04, x + len / 2 + 0.06, y - hh / 2, z + n[2] * 0.06 + 0.06); }
      else { box('swin', x + n[0] * 0.03 - 0.02, y - hh / 2, z - len / 2, x + n[0] * 0.03 + 0.02, y + hh / 2, z + len / 2); box('white', x + n[0] * 0.06 - 0.04, y - hh / 2 - 0.08, z - len / 2 - 0.06, x + n[0] * 0.06 + 0.06, y - hh / 2, z + len / 2 + 0.06); } };
    for (let z = -8; z < 7; z += 3.2) { win(-30, z, false); win(30, z, false); }
    for (let z = -22; z < -11; z += 3.4) { win(-30, z, false); win(30, z, false, 1.8, 3.4, 0.9); }
    for (let x = -27; x < -3; x += 3.6) win(x, -24, true); for (let x = 5; x < 29; x += 3.6) win(x, -24, true, 1.8, 3.4, 0.9);
    for (let z = 15; z < 23; z += 3) win(30, z, false); for (const x of [-14, -8.5]) win(x, 24, true);
    for (const x of [-26.5, -19.5]) win(x, 24, true, 1.0, 2.7, 0.5);
    // furniture kit
    const chair = (x, z, yaw, k = 'schair', sit = true, front = false) => { const s = Math.sin(yaw), cc = Math.cos(yaw), o = front ? -0.75 : 0.75;
      A(k).box(x, 0.45, z, 0.44, 0.04, 0.42, yaw); A(k).box(x - s * 0.2, 0.72, z - cc * 0.2, 0.44, 0.42, 0.04, yaw);
      for (const [a, b] of [[-0.19, -0.17], [0.19, -0.17], [-0.19, 0.17], [0.19, 0.17]]) A('metal').box(x + cc * a + s * b, 0.22, z - s * a + cc * b, 0.03, 0.44, 0.03);
      if (sit) seats.push({ x, z, yaw, p: [x - s * o, z - cc * o], who: null }); };
    const table = (x, z, lx, lz, k = 'sdesk', y = 0.74) => { A(k).box(x, y, z, lx, 0.04, lz); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) A('metal').box(x + a * (lx / 2 - 0.06), y / 2, z + b * (lz / 2 - 0.06), 0.04, y, 0.04); col.box(x - lx / 2, z - lz / 2, x + lx / 2, z + lz / 2, 0.8); };
    const pc = (x, z, yaw) => { const s = Math.sin(yaw), cc = Math.cos(yaw); A('dark').box(x, 1.02, z, 0.52, 0.32, 0.03, yaw); A('screen').box(x + s * 0.018, 1.02, z + cc * 0.018, 0.48, 0.28, 0.01, yaw); A('dark').box(x - s * 0.04, 0.82, z - cc * 0.04, 0.05, 0.16, 0.05, yaw); A('dark').box(x + s * 0.25, 0.77, z + cc * 0.25, 0.42, 0.02, 0.14, yaw); };
    const books = (x0, x1, z, y, face, rnd) => { for (let x = x0; x < x1 - 0.05;) { const bw = 0.03 + rnd() * 0.04, bh = 0.2 + rnd() * 0.1; A('prod' + Math.floor(rnd() * 9)).box(x + bw / 2, y + bh / 2, z, bw, bh, 0.2); x += bw + 0.004; } void face; };
    const shelf = (x0, x1, z, face, rnd, hh = 2.0, lv = 5) => { const zc = z + face * 0.18; box('wood', x0, 0, zc - 0.2, x1, 0.06, zc + 0.2); for (let k = 0; k <= lv; k++) box('wood', x0, k * hh / lv, zc - 0.2, x1, k * hh / lv + 0.03, zc + 0.2); for (const x of [x0, x1]) box('wood', x - 0.02, 0, zc - 0.2, x + 0.02, hh, zc + 0.2); box('wood', x0, 0, zc - face * 0.19 - 0.01, x1, hh, zc - face * 0.19 + 0.01); for (let k = 0; k < lv; k++) books(x0 + 0.05, x1 - 0.05, zc, k * hh / lv + 0.03, face, rnd); col.box(x0, zc - 0.2, x1, zc + 0.2, 2); };
    const shelfZ = (x, z0, z1, face, rnd, hh = 1.9, lv = 5) => { const xc = x + face * 0.18; box('wood', xc - 0.2, 0, z0, xc + 0.2, 0.06, z1); for (let k = 0; k <= lv; k++) box('wood', xc - 0.2, k * hh / lv, z0, xc + 0.2, k * hh / lv + 0.03, z1); for (const z of [z0, z1]) box('wood', xc - 0.2, 0, z - 0.02, xc + 0.2, hh, z + 0.02);
      for (let k = 0; k < lv; k++) for (let z = z0 + 0.05; z < z1 - 0.1;) { const bw = 0.03 + rnd() * 0.04, bh = 0.2 + rnd() * 0.1; A('prod' + Math.floor(rnd() * 9)).box(xc, k * hh / lv + 0.03 + bh / 2, z + bw / 2, 0.2, bh, bw); z += bw + 0.004; } col.box(xc - 0.2, z0, xc + 0.2, z1, 2); };
    const plant = (x, z) => c.plant(x, z), rnd = c.rng;
    const label = (key, en, ar, x, y, z, face, bg = '#16324f', sw = 2.6) => sign(I, A, 'school:' + key, x, y, z, sw, 0.42, two(en, ar, bg, '#ffffff', '#e8c46a'), face, 0.75);
    const clock = (x, y, z, face) => { A('white').place(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 24), x, y, z, face, 1, 1, 1, null, PI / 2); A('dark').place(new THREE.TorusGeometry(0.22, 0.02, 6, 24), x, y, z, face); A('dark').box(x + Math.sin(face) * 0.03, y + 0.06, z + Math.cos(face) * 0.03, 0.015, 0.13, 0.01, face); A('dark').box(x + Math.sin(face) * 0.03 + Math.cos(face) * 0.05, y, z + Math.cos(face) * 0.03, 0.1, 0.015, 0.01, face); };
    const flag = (x, y, z, face, sw = 1.2) => sign(I, A, 'school:flag', x, y, z, sw, sw * 0.4, (cx, W, H) => { cx.fillStyle = '#8a1538'; cx.fillRect(0, 0, W, H); cx.fillStyle = '#ffffff'; cx.beginPath(); cx.moveTo(0, 0); const n = 9, bx = W * 0.3, tw = W * 0.06; for (let k = 0; k < n; k++) { cx.lineTo(bx, k * H / n); cx.lineTo(bx + tw, (k + 0.5) * H / n); } cx.lineTo(bx, H); cx.lineTo(0, H); cx.closePath(); cx.fill(); }, face, 0.5);
    const poster = (key, x, y, z, face, draw, sw = 1.2, sh = 0.85) => sign(I, A, 'school:p' + key, x, y, z, sw, sh, draw, face, 0.55);
    const MAP = (cx, W, H) => { cx.fillStyle = '#bfe3f2'; cx.fillRect(0, 0, W, H); cx.fillStyle = '#7cb46a'; for (const [x, y, rx, ry] of [[0.2, 0.35, 0.12, 0.18], [0.28, 0.7, 0.07, 0.15], [0.5, 0.3, 0.1, 0.1], [0.53, 0.6, 0.09, 0.2], [0.7, 0.35, 0.18, 0.15], [0.83, 0.72, 0.06, 0.07]]) { cx.beginPath(); cx.ellipse(x * W, y * H, rx * W, ry * H, 0, 0, PI * 2); cx.fill(); } cx.strokeStyle = '#2c4a63'; cx.lineWidth = 10; cx.strokeRect(5, 5, W - 10, H - 10); cx.fillStyle = '#c0392b'; cx.beginPath(); cx.arc(W * 0.61, H * 0.42, 9, 0, PI * 2); cx.fill(); };
    const ABC = (cx, W, H) => { cx.fillStyle = '#fff8e1'; cx.fillRect(0, 0, W, H); const L = 'ا ب ت ث ج ح خ د ذ ر ز س'.split(' '), C = ['#c0392b', '#2980b9', '#27ae60', '#8e44ad', '#d35400', '#16a085']; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.font = '700 120px Tahoma, Arial'; L.forEach((ch, k) => { cx.fillStyle = C[k % C.length]; cx.fillText(ch, W * (0.12 + (k % 6) * 0.152), H * (0.3 + Math.floor(k / 6) * 0.42)); }); };
    const NUM = (cx, W, H) => { cx.fillStyle = '#eef6ff'; cx.fillRect(0, 0, W, H); cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.font = '700 110px Segoe UI, Arial'; ['1 + 1 = 2', '2 × 3 = 6', '10 ÷ 2 = 5'].forEach((s, k) => { cx.fillStyle = ['#2c5f93', '#c0392b', '#1f7a45'][k]; cx.fillText(s, W / 2, H * (0.2 + k * 0.3)); }); };

    // ----- classrooms
    CLASSES.forEach((cid, i) => {
      const r = ROOMS.find(q => q[0] === cid), x0 = r[1], x1 = r[3], cx = (x0 + x1) / 2, z0 = r[2], n = i + 1, outer = x0 === -30 ? -1 : x1 === 30 ? 1 : 0;
      // whiteboard with a tray, the writing on it changes when the teacher writes
      box('metal', cx - 2.2, 0.98, z0 + 0.1, cx + 2.2, 2.32, z0 + 0.14); box('sboard', cx - 2.12, 1.04, z0 + 0.12, cx + 2.12, 2.26, z0 + 0.16); box('metal', cx - 1.6, 0.98, z0 + 0.12, cx + 1.6, 1.0, z0 + 0.26);
      const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 340; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const bm = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.2), std({ map: tex, roughness: 0.25 })); bm.position.set(cx, 1.65, z0 + 0.168); g.add(bm); this.boards[cid] = { ctx: cv.getContext('2d'), tex }; this.drawBoard(cid);
      clock(cx, 2.85, z0 + 0.12, 0); flag(cx + 3.4, 2.55, z0 + 0.1, 0, 1.0);
      label(cid + 'in', `Classroom ${n}`, 'الفصل ' + AR_NUM[n], cx - 4.75, 3.3, z0 + 0.1, 0, '#1f5f7a', 1.8);
      // the lesson screen: today's worksheet, its pages turned by the teacher of the class
      box('dark', cx - 5.6, 0.56, z0 + 0.1, cx - 3.9, 2.94, z0 + 0.15);
      const sc = document.createElement('canvas'); sc.width = 800; sc.height = 1160; const stex = new THREE.CanvasTexture(sc); stex.colorSpace = THREE.SRGBColorSpace; stex.anisotropy = 4;
      const sm = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.32), std({ map: stex, emissive: 0xffffff, emissiveMap: stex, emissiveIntensity: 0.7, roughness: 0.35 })); sm.position.set(cx - 4.75, 1.75, z0 + 0.155); g.add(sm);
      this.screens[cid] = { ctx: sc.getContext('2d'), tex: stex }; this.drawScreen(cid);
      I.spot(cx - 4.75, z0 + 1.2, 1.3, 'Read today’s lesson', () => this.reader(cid));
      // teacher's desk with a computer and the teacher's chair
      const tx = cx + 3.2, tz = z0 + 2.4; box('sdesk', tx - 0.8, 0.72, tz - 0.38, tx + 0.8, 0.76, tz + 0.38); box('wood', tx - 0.78, 0.05, tz + 0.3, tx + 0.78, 0.72, tz + 0.36); for (const s of [-1, 1]) box('wood', tx + s * 0.76 - 0.03, 0, tz - 0.36, tx + s * 0.76 + 0.03, 0.72, tz + 0.36); col.box(tx - 0.8, tz - 0.38, tx + 0.8, tz + 0.38, 0.8);
      pc(tx + 0.35, tz - 0.12, PI); box('white', tx - 0.6, 0.76, tz - 0.1, tx - 0.3, 0.79, tz + 0.12); chair(tx, tz - 0.85, 0, 'schair2');
      I.spot(tx - 1.35, tz, 1.25, () => this.deskLabel(cid), () => this.teacherMenu(cid));
      // students' desks in four rows, every chair facing the whiteboard
      for (let row = 0; row < 4; row++) for (const dx of [-4.6, -1.6, 1.4, 4.4]) {
        const x = cx + dx - 0.4, z = z0 + 5.4 + row * 2.4; box('sdesk', x - 0.5, 0.7, z - 0.28, x + 0.5, 0.74, z + 0.28); box('metal', x - 0.47, 0.5, z - 0.26, x + 0.47, 0.52, z + 0.24);
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box('metal', x + a * 0.45 - 0.02, 0, z + b * 0.23 - 0.02, x + a * 0.45 + 0.02, 0.7, z + b * 0.23 + 0.02);
        col.box(x - 0.5, z - 0.28, x + 0.5, z + 0.28, 0.75); if (rnd() < 0.45) A('prod' + Math.floor(rnd() * 9)).box(x + (rnd() - 0.5) * 0.4, 0.755, z, 0.21, 0.03, 0.28, rnd()); chair(x, z + 0.58, PI);
      }
      // a bookcase, a notice board, posters, an air conditioner and a bin
      const sx = outer ? (outer < 0 ? x1 : x0) : x0, face = sx === x0 ? 1 : -1;
      shelfZ(sx + face * 0.02, z0 + 9.5, z0 + 11.5, face, rnd, 1.4, 3);
      box('scork', sx + face * 0.04 - 0.03, 1.2, z0 + 13.2, sx + face * 0.04 + 0.03, 2.2, z0 + 15.4); for (let k = 0; k < 5; k++) box('prod' + (k * 2 % 9), sx + face * 0.075 - 0.005, 1.35 + (k % 2) * 0.42, z0 + 13.4 + k * 0.4, sx + face * 0.075 + 0.005, 1.65 + (k % 2) * 0.42, z0 + 13.72 + k * 0.4);
      poster(cid + 'm', sx + face * 0.04, 1.75, z0 + 5.5, face > 0 ? PI / 2 : -PI / 2, MAP, 1.5, 1.0); poster(cid + 'a', sx + face * 0.04, 1.75, z0 + 7.6, face > 0 ? PI / 2 : -PI / 2, i % 2 ? NUM : ABC, 1.4, 0.8);
      box('white', sx + face * 0.02 - 0.12, 3.3, z0 + 3.6, sx + face * 0.02 + 0.12, 3.62, z0 + 4.8); box('dark', x1 - 0.7, 0, z0 + 16.6, x1 - 0.4, 0.4, z0 + 16.9);
      label(cid, `Classroom ${n}`, 'الفصل ' + AR_NUM[n], [-18.2, -4.2, 4.2, 18.2][i] + (i < 2 ? -1.6 : 1.6), 2.6, 8.12, 0, '#1f5f7a', 1.9);
    });
    // ----- corridor: lockers, notice board, benches, water, signs
    for (const [a, b] of [[-29.6, -19.2], [-17.2, -5.4], [5.4, 17.2], [19.2, 29.6]]) for (let x = a; x < b - 0.45; x += 0.48) { box('slocker', x, 0, 8.12, x + 0.46, 1.85, 8.55); box('dark', x + 0.05, 1.5, 8.555, x + 0.2, 1.53, 8.56); box('metal', x + 0.36, 0.9, 8.555, x + 0.39, 1.05, 8.58); col.box(x, 8.12, x + 0.46, 8.6, 2); }
    box('scork', 14, 1.2, 12.84, 20, 2.3, 12.88); for (let k = 0; k < 8; k++) box('prod' + (k % 9), 14.2 + k * 0.72, 1.4 + (k % 3) * 0.25, 12.82, 14.75 + k * 0.72, 1.75 + (k % 3) * 0.25, 12.83);
    poster('c', 17, 2.55, 12.86, PI, (cx, W, H) => { cx.fillStyle = '#16324f'; cx.fillRect(0, 0, W, H); cx.fillStyle = '#e8c46a'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.font = '700 130px Segoe UI, Tahoma'; cx.fillText('★ ★ ★', W / 2, H / 2); }, 1.8, 0.4);
    for (const [x0, x1] of [[22.5, 25.5], [-15.6, -12.6]]) { box('wood', x0, 0.42, 12.35, x1, 0.47, 12.8); for (const x of [x0 + 0.1, x1 - 0.1]) box('metal', x - 0.03, 0, 12.4, x + 0.03, 0.42, 12.75); for (let x = x0 + 0.5; x < x1 - 0.3; x += 1) seats.push({ x, z: 12.55, yaw: PI, p: [x, 11.7], who: null }); col.box(x0, 12.35, x1, 12.8, 0.5); }
    const water = (x, z, face) => { box('white', x - 0.25, 0, z - 0.2, x + 0.25, 1.15, z + 0.2); box('metal', x - 0.2, 0.95, z - 0.15, x + 0.2, 1.0, z + 0.15); A('swin').place(new THREE.CylinderGeometry(0.15, 0.15, 0.42, 14), x, 1.36, z); col.box(x - 0.3, z - 0.25, x + 0.3, z + 0.25, 1.6);
      I.spot(x + Math.sin(face) * 0.8, z + Math.cos(face) * 0.8, 1.1, 'Drink cold water', () => G.homes.busy('carry', 1.5, '💧 Drinking cold water…', () => { G.state.stamina = Math.min(100, G.state.stamina + 10); G.ui.toast('💧 Cold water. Alhamdulillah!'); })); };
    water(28.8, 12.4, PI); water(-2.9, -11, -PI / 2);
    sign(I, A, 'school:dir', 0, 3.3, 8.1, 3.6, 0.5, two('Cafeteria · Sports hall', 'المقصف · الصالة الرياضية', '#1b4d3e', '#ffffff', '#e8c46a'), 0, 0.75);
    plant(-1.5, 12.4); plant(1.5, 12.4);
    // ----- reception (lobby)
    box('sdesk', -2.6, 0, 18.6, 2.6, 1.05, 19.3); box('marble', -2.7, 1.05, 18.55, 2.7, 1.1, 19.4); box('wood', -2.6, 0, 17.4, -2.0, 1.05, 18.6); box('wood', 2.0, 0, 17.4, 2.6, 1.05, 18.6); col.box(-2.7, 17.9, 2.7, 19.4, 1.2);
    pc(-1, 18.3, PI); pc(1, 18.3, PI); box('sdesk', -2, 0.72, 17.9, 2, 0.76, 18.55); chair(-1, 17.4, 0); chair(1, 17.4, 0);
    sign(I, A, 'school:name', -5.88, 3.25, 18.5, 5.4, 0.9, two('Doha Life School', 'مدرسة دوحة لايف', '#16324f', '#ffffff', '#e8c46a'), PI / 2, 0.85);
    label('rec', 'Reception', 'الاستقبال', 0, 2.2, 19.42, 0, '#1f5f7a', 1.8);
    box('glass', -5.85, 0.1, 20.2, -5.35, 2.0, 22.8); box('wood', -5.86, 0, 20.2, -5.34, 0.1, 22.8); for (let k = 0; k < 4; k++) A('gold').place(new THREE.CylinderGeometry(0.06, 0.1, 0.3, 10), -5.6, 0.6 + (k % 2) * 0.6, 20.6 + k * 0.6); col.box(-5.9, 20.2, -5.3, 22.8, 2);
    for (const z of [15.2, 16.0, 16.8]) chair(5.35, z, -PI / 2, 'schair', true, true); plant(5.3, 22.9); plant(-5.2, 14);
    flag(5.88, 3.1, 18.5, -PI / 2, 1.5);
    I.spot(0, 20.7, 1.7, 'Choose your role: teacher or student', () => this.roleMenu());
    // ----- principal's office
    box('wood', -12.2, 0.72, 20.0, -9.8, 0.77, 21.0); box('wood', -12.15, 0, 20.05, -12.05, 0.72, 20.95); box('wood', -9.95, 0, 20.05, -9.85, 0.72, 20.95); box('wood', -12.1, 0.1, 20.05, -9.9, 0.72, 20.12); col.box(-12.2, 20, -9.8, 21, 0.8);
    pc(-10.6, 20.6, 0); box('white', -11.7, 0.77, 20.3, -11.3, 0.8, 20.6); chair(-11, 21.6, PI, 'cushion'); chair(-11.6, 19.2, 0, 'schair'); chair(-10.4, 19.2, 0, 'schair');
    shelfZ(-15.98, 15.0, 18.0, 1, rnd, 2.1, 5); flag(-15.88, 2.9, 21, PI / 2, 1.1); plant(-6.6, 23.3); plant(-15.4, 23.3);
    box('cushion2', -6.85, 0, 15.0, -6.25, 0.45, 17.4); box('cushion2', -6.3, 0.45, 15.0, -6.15, 0.85, 17.4); for (let z = 15.4; z < 17.2; z += 0.8) seats.push({ x: -6.6, z, yaw: -PI / 2, p: [-7.4, z], who: null }); col.box(-6.9, 15, -6.1, 17.4, 0.5);
    label('office', 'Principal’s office', 'مكتب المدير', -11, 2.75, 12.88, PI, '#5a1a22', 2.2);
    // ----- toilets
    for (const [id, x0, en, ar] of [['boys', -30, 'Toilets · Boys', 'دورة مياه البنين'], ['girls', -23, 'Toilets · Girls', 'دورة مياه البنات']]) {
      const x1 = x0 + 7; label(id, en, ar, x0 + (id === 'boys' ? 3.5 : 3.5), 2.75, 12.88, PI, id === 'boys' ? '#1f4e8c' : '#8a2a5a', 2.2);
      for (let k = 0; k < 3; k++) { const sx = x0 + 0.4 + k * 1.6; box('sstall', sx - 0.03, 0.15, 21.2, sx + 0.03, 2.1, 24); if (k < 2) { box('sporcel', sx + 0.55, 0, 23.2, sx + 1.05, 0.42, 23.8); box('sporcel', sx + 0.6, 0.42, 23.7, sx + 1.0, 0.8, 23.9); box('sdoor', sx + 0.15, 0.15, 21.18, sx + 1.4, 2.05, 21.23); } col.box(sx - 0.05, 21.15, sx + 0.05, 24, 2.2); }
      col.box(x0 + 0.4, 21.15, x0 + 3.6, 21.25, 2.2);
      box('marble', x1 - 0.65, 0.8, 14.5, x1 - 0.05, 0.88, 19.5); for (const z of [15.3, 17, 18.7]) { A('sporcel').place(new THREE.CylinderGeometry(0.22, 0.16, 0.14, 16), x1 - 0.38, 0.84, z); box('metal', x1 - 0.16, 0.9, z - 0.02, x1 - 0.06, 1.05, z + 0.02); }
      box('smirror', x1 - 0.06, 1.2, 14.6, x1 - 0.03, 2.1, 19.4); col.box(x1 - 0.7, 14.5, x1, 19.5, 1.1); box('white', x1 - 0.2, 1.3, 20.1, x1 - 0.05, 1.6, 20.5);
    }
    // ----- library
    shelf(7, 29.6, 24, -1, rnd, 2.3, 6);
    for (const z of [18.2, 21.0]) { for (const f of [-1, 1]) shelf(21, 29.5, z + f * 0.2, f, rnd, 1.7, 4); }
    for (const [tx, tz] of [[12.4, 18.6], [16.4, 18.6], [12.4, 21.6], [16.4, 21.6]]) { table(tx, tz, 2.0, 0.9, 'wood'); for (const dx of [-0.5, 0.5]) { chair(tx + dx, tz - 0.75, 0); chair(tx + dx, tz + 0.75, PI); } if (rnd() < 0.7) A('prod' + Math.floor(rnd() * 9)).box(tx + 0.3, 0.78, tz, 0.3, 0.04, 0.22, 0.3); }
    box('sdesk', 13.6, 0.72, 13.25, 20.4, 0.76, 13.95); for (let x = 14.4; x < 20; x += 1.7) { pc(x, 13.45, 0); chair(x, 14.4, PI); } col.box(13.6, 13.2, 20.4, 13.95, 0.8);
    box('wood', 7.2, 0, 15.6, 8.0, 1.0, 18.2); box('marble', 7.15, 1.0, 15.55, 8.05, 1.05, 18.25); pc(7.6, 17.2, PI / 2); col.box(7.2, 15.6, 8, 18.2, 1.1); plant(7, 23); plant(29.4, 14);
    A('red').flat(11, 17.4, 18, 22.8, 0.012, 1);
    label('lib', 'Library', 'المكتبة', 10 + 1.9, 2.75, 12.88, PI, '#2f5d3a', 1.9);
    // ----- cafeteria
    box('metal', -28, 0, -23.6, -14, 0.9, -22.6); box('marble', -28.05, 0.9, -23.65, -13.95, 0.95, -22.55); box('glass', -28, 1.25, -23.0, -14, 1.3, -22.6); for (let x = -27.4; x < -14.5; x += 1.6) { box('sfood', x, 0.95, -23.4, x + 1.1, 1.05, -22.8); box('metal', x - 0.1, 0.95, -22.75, x + 1.2, 0.98, -22.55); } col.box(-28, -24, -14, -22.5, 1.4);
    sign(I, A, 'school:menu', -21, 2.7, -23.86, 5, 1.2, (cx, W, H) => { cx.fillStyle = '#20262c'; cx.fillRect(0, 0, W, H); cx.fillStyle = '#e8c46a'; cx.font = '700 64px Segoe UI, Tahoma'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('Menu · قائمة الطعام', W / 2, H * 0.17); cx.fillStyle = '#fff'; cx.font = '500 44px Segoe UI, Tahoma'; ['Chicken machboos · مجبوس دجاج', 'Falafel sandwich · ساندويتش فلافل', 'Fruit · فواكه', 'Laban · لبن'].forEach((s, k) => cx.fillText(s, W / 2, H * (0.38 + k * 0.16))); }, 0, 0.7);
    for (const tz of [-19, -14.2]) for (const tx of [-24.5, -15.5, -7]) { table(tx, tz, 3.2, 0.9, 'sdesk'); for (const dx of [-1, 0, 1]) { chair(tx + dx, tz - 0.75, 0, 'schair2'); chair(tx + dx, tz + 0.75, PI, 'schair2'); } }
    label('cafe', 'Cafeteria', 'المقصف', -1.88, 2.75, -17, PI / 2, '#8a4b14', 1.9); plant(-29.4, -10.6); plant(-3, -23.4);
    // ----- sports hall
    const lineB = (x0, z0, x1, z1) => box('sline', x0, 0.006, z0, x1, 0.012, z1);
    lineB(4, -22.5, 28, -22.4); lineB(4, -11.6, 28, -11.5); lineB(4, -22.5, 4.1, -11.5); lineB(27.9, -22.5, 28, -11.5); lineB(15.95, -22.5, 16.05, -11.5);
    A('sline').place(new THREE.RingGeometry(1.75, 1.85, 48), 16, 0.012, -17, 0, 1, 1, 1, null, -PI / 2);
    for (const [hx, s] of [[3.3, 1], [28.7, -1]]) { A('sline').place(new THREE.RingGeometry(4.9, 5.0, 40, 1, -PI / 2, PI), hx, 0.012, -17, 0, 1, 1, 1, null, -PI / 2, s > 0 ? 0 : PI); box('dark', hx - s * 0.6 - 0.08, 0, -17.08, hx - s * 0.6 + 0.08, 3.4, -16.92); box('dark', hx - s * 0.6, 3.2, -17.05, hx, 3.26, -16.95); box('sline', hx - 0.03, 2.75, -17.9, hx + 0.03, 3.8, -16.1); A('sorange').place(new THREE.TorusGeometry(0.23, 0.02, 6, 20), hx + s * 0.28, 3.05, -17, 0, 1, 1, 1, null, PI / 2); col.box(hx - s * 0.6 - 0.1, -17.1, hx - s * 0.6 + 0.1, -16.9, 3.4); }
    for (const [x0, x1] of [[5.5, 11.5], [20.5, 26.5]]) { box('wood', x0, 0.42, -11.0, x1, 0.47, -10.45); for (const x of [x0 + 0.1, x1 - 0.1]) box('metal', x - 0.03, 0, -10.95, x + 0.03, 0.42, -10.5); for (let x = x0 + 0.6; x < x1 - 0.3; x += 1.2) seats.push({ x, z: -10.72, yaw: PI, p: [x, -11.6], who: null }); col.box(x0, -11, x1, -10.45, 0.5); }
    box('metal', 28.6, 0, -23.6, 29.7, 1.0, -22.4); for (let k = 0; k < 6; k++) A('sorange').place(new THREE.SphereGeometry(0.12, 10, 8), 28.85 + (k % 3) * 0.3, 1.12, -23.3 + Math.floor(k / 3) * 0.5); col.box(28.6, -23.6, 29.7, -22.4, 1.2);
    label('gym', 'Sports hall', 'الصالة الرياضية', 1.88, 2.75, -12.6, -PI / 2, '#1b4d3e', 2.1);
    I.spot(24.2, -17, 1.6, 'Shoot a basketball', () => this.shoot());
  }
  deskLabel(c) {
    const cl = this.cls(c), n = c.slice(1);
    if (!cl) return this.myRole === 'teacher' ? `Classroom ${n}: start a class` : `Classroom ${n}: teacher’s desk`;
    return cl.teacher === this.me ? `Classroom ${n}: class controls` : `Classroom ${n}: ${cl.name} is teaching`;
  }
}
