// Game controllers: PS5 and PS4 (DualSense, DualShock), Xbox, Switch Pro and other controllers the browser reads with the standard layout.
// In the world the buttons follow the usual layout of big open-world games (GTA 6 default): R2 / RT drives, △ / Y gets in and out, ✕ / A jumps.
// In menus and the phone the D-pad moves a yellow marker, ✕ / A chooses, ○ / B goes back and the right stick scrolls.
import { setSigns, current } from './i18n.js';
import { clamp } from './util.js';

const $ = id => document.getElementById(id);
export const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, VIEW = 8, MENU = 9, LS = 10, RS = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15, PAD = 17;
const NAMES = {
  ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', '↑', '↓', '←', '→', 'PS', 'Touchpad'],
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', '↑', '↓', '←', '→', 'Xbox', 'Share'],
  nin: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'LS', 'RS', '↑', '↓', '←', '→', 'Home', 'Capture'],
};
const XB = /045e|xbox|xinput/i, PS = /054c|dualsense|dualshock|playstation|^wireless controller/i; // "Xbox Wireless Controller" is an Xbox pad
const typeOf = id => XB.test(id) ? 'xbox' : PS.test(id) ? 'ps' : /057e|nintendo|pro controller|joy-con/i.test(id) ? 'nin' : 'xbox';
const nameOf = id => XB.test(id) ? 'Xbox controller' : PS.test(id) ? (/0ce6|0df2|dualsense/i.test(id) ? 'PS5 controller' : 'PlayStation controller') : /057e|nintendo|pro controller|joy-con/i.test(id) ? 'Switch Pro controller' : /045e|xbox|xinput/i.test(id) ? 'Xbox controller' : 'Controller';
/** One button drawn like on the controller. */
export const glyph = (i, type = 'xbox') => `<kbd class="pb ${type} b${i}" translate="no">${NAMES[type][i]}</kbd>`;
const FOC = 'button, [role="button"], a[href], input:not([type="hidden"]), select, textarea, [data-go], [data-do], [data-c], [data-i], [tabindex="0"]';
const SKIP = '.x, [data-close], [data-do="close"], [data-go="back"], [data-go="home"], #mapClose, [data-stop]';

export class Pad {
  constructor(G) {
    this.G = G; this.prev = []; this.b = []; this.on = false; this.type = 'xbox'; this.name = ''; this.idx = null; this.sel = null; this.sig = null; this.rep = {}; this.still = 0;
    const off = () => this.use(false);
    addEventListener('keydown', off, true); addEventListener('mousedown', off, true); addEventListener('touchstart', off, { capture: true, passive: true });
    addEventListener('mousemove', e => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 8) off(); }, true);
    addEventListener('gamepadconnected', e => { this.idx = e.gamepad.index; this.know(e.gamepad); G.ui?.toast(`🎮 ${this.name} connected. Its buttons are in the phone: Help.`, 5); });
    addEventListener('gamepaddisconnected', e => { if (e.gamepad.index !== this.idx) return; this.idx = null; this.use(false); G.ui?.toast('🎮 Controller disconnected.'); });
  }
  know(gp) { if (this.id === gp.id) return; this.id = gp.id; this.type = typeOf(gp.id); this.name = nameOf(gp.id); if (this.on) { document.body.dataset.pad = this.type; this.signs(); } }
  get connected() { return !!this.G.input.pad; }
  glyph(i) { return glyph(i, this.type); }
  signs() { const n = NAMES[this.type]; setSigns(this.on ? { E: n[Y], F: n[Y], P: n[RB] } : null); }

  /** The controller is in use: show its buttons in prompts and menus. Keyboard, mouse or touch switch back. */
  use(on) {
    if (this.on === on) return; this.on = on; const G = this.G, I = G.input; I.usingPad = on;
    document.body.classList.toggle('pad', on); document.body.dataset.pad = this.type; this.signs();
    if (!on) { this.mark(null); I.padRun = false; } G.homes?.drawBar?.(true);
  }

  /** Every frame, also on the title screen. */
  poll(dt) {
    const G = this.G, I = G.input; I.noRumble = G.state?.settings?.rumble === false; I.padKeys.clear(); I.padBack = false; I.padAim = 0; I.padDt = dt; I.padMove = I.padLook = true; I.pad = null;
    const list = navigator.getGamepads ? [...navigator.getGamepads()].filter(p => p && p.connected) : [];
    let gp = list.find(p => p.index === this.idx) || null;
    for (const p of list) if (p !== gp && p.buttons.some(x => x.pressed)) { gp = p; this.idx = p.index; } // the controller someone presses
    gp ||= list[0]; if (!gp) { this.prev = []; return; }
    this.know(gp);
    if (gp.mapping !== 'standard' && !this.warned) { this.warned = true; G.ui?.toast('🎮 Your browser does not know the button layout of this controller, so some buttons may be mixed up. A USB cable or another browser can help.', 7); }
    const b = this.b = gp.buttons.map(x => x.pressed); this.gp = gp; I.pad = gp;
    if (b.some(Boolean) || gp.axes.some(a => Math.abs(a) > 0.45)) this.use(true);
    const ctx = this.context();
    if (ctx.k === 'map') this.map(dt);
    else if (ctx.k === 'menu') { I.padMove = I.padLook = false; this.nav(ctx, dt, true); }
    else if (ctx.k === 'bar') { if (ctx.scroll) I.padLook = false; this.nav(ctx, dt, false); this.game(dt, ctx); }
    else { this.mark(null); if (ctx.k === 'game') this.game(dt, null); }
    this.prev = b;
  }
  hit(k) { return this.b[k] && !this.prev[k]; }

  context() {
    const G = this.G, ui = G.ui;
    if (G.studio) return { k: 'menu', el: $('studio') };
    if (!G.running) { const t = $('title'); return t && !t.classList.contains('hidden') ? { k: 'menu', el: t, first: '#btnContinue, #btnOnline, #authName', back: () => { if (!$('authBox')?.classList.contains('hidden')) $('authBack')?.click(); } } : { k: 'none' }; }
    if (G.loadingArea || G.fading || G.net?.chatOpen) return { k: 'none' };
    if (ui.modalOpen === 'map') return { k: 'map' };
    if (ui.modalOpen) { const m = $('modal'); return { k: 'menu', el: m.classList.contains('hidden') ? $('codeBox') || m : m, back: () => ui.closeAll() }; }
    if (G.cell?.on) return { k: 'bar', el: G.cell.el, scroll: G.cell.cb, back: () => G.cell.back() };
    if (G.homes?.deco && G.homes.bar) return { k: 'bar', el: G.homes.bar, deco: true, back: () => G.input.pressedSet.add('Escape') };
    const sv = $('serve'); if (sv) return { k: 'bar', el: sv, serve: true, back: () => sv.querySelector('[data-stop]')?.click() };
    return { k: 'game' };
  }

  // ---------- in the world ----------
  game(dt, bar) {
    const G = this.G, I = G.input, P = G.player, b = this.b, gp = this.gp, add = c => I.pressedSet.add(c), hold = c => I.padKeys.add(c), hit = k => this.hit(k);
    if (!G.running || !P) return;
    I.padBack = !!b[RS] && !bar?.scroll;
    if (bar?.serve) { if (hit(MENU)) bar.back(); return; } // serving customers: D-pad and ✕ / A pick the product
    if (!bar || bar.scroll) { if (hit(MENU)) add('Escape'); if (hit(VIEW) || hit(PAD)) add('KeyM'); }
    if (!bar) { if (hit(UP)) add('Tab'); if (hit(RB)) add('KeyP'); if (hit(RT) && document.body.classList.contains('photo')) add('Mouse0'); }
    if (bar?.deco) { const g = G.homes.deco.ghost; if (hit(Y)) add('KeyE'); if (hit(X)) add(g ? 'KeyR' : 'KeyG'); if (g && hit(LB)) add('KeyF'); return; } // decorating your home
    if (P.state === 'drive') {
      if (!bar) { if (b[A]) hold('Space'); if (hit(DOWN)) add('KeyC'); if (hit(LEFT)) add('KeyQ'); if (hit(RIGHT)) add('KeyR'); }
      if (hit(B) && !bar) add('KeyL'); if (hit(X) && !bar) add('KeyE'); if (b[X] && !bar) hold('KeyE'); if (hit(Y)) add('KeyF'); if (hit(LS)) add('KeyH'); if (hit(LB) && !bar) add('KeyX');
      I.padRun = false; return;
    }
    // on foot, sitting, riding along or flying
    const pr = $('prompt'), shown = pr && !pr.classList.contains('hidden'), k = G.ui.promptKey;
    if (hit(Y)) add(shown && k === 'E' ? 'KeyE' : 'KeyF'); if (b[Y] && shown && k === 'E') hold('KeyE');
    if (hit(LS)) I.padRun = !I.padRun; this.still = Math.hypot(gp.axes[0], gp.axes[1]) < 0.2 ? this.still + dt : 0; if (this.still > 0.35) I.padRun = false; // run until you stop
    if (bar) return;
    if (hit(A)) add('Space'); if (b[A]) hold('Space'); if (b[B]) hold('ControlLeft');
    if (hit(X)) add('KeyB'); if (hit(LB)) add('KeyI'); if (hit(DOWN)) add('KeyC');
    I.padAim = gp.buttons[LT]?.value || 0;
    const note = document.querySelector('#notes .note:not(.out):last-child'), yes = note && note.querySelector('.nb button');
    if (hit(RIGHT)) add(yes ? 'KeyY' : 'KeyG'); if (hit(LEFT)) add(yes ? 'KeyN' : 'KeyJ');
  }

  /** The button for a key shown in a prompt (E, F, P). */
  keyGlyph(key) {
    const drive = this.G.player?.state === 'drive', i = { E: drive ? X : Y, F: Y, P: RB }[key];
    return i === undefined ? null : this.glyph(i);
  }
  /** Buttons of the bar while decorating a home. */
  decoGlyph(key, ghost) {
    const i = (ghost ? { E: Y, R: X, F: LB, X: B } : { E: Y, G: X, 0: B })[key];
    return i === undefined ? '' : this.glyph(i) + ' ';
  }

  // ---------- the map ----------
  map(dt) {
    const G = this.G, ui = G.ui, gp = this.gp, b = this.b, I = G.input; I.padMove = I.padLook = false;
    const dz = v => Math.abs(v) < 0.18 ? 0 : v, x = dz(gp.axes[0]) + (b[RIGHT] ? 1 : 0) - (b[LEFT] ? 1 : 0), y = dz(gp.axes[1]) + (b[DOWN] ? 1 : 0) - (b[UP] ? 1 : 0);
    const zin = gp.buttons[RT]?.value || 0, zout = gp.buttons[LT]?.value || 0, zr = -dz(gp.axes[3] || 0); let draw = false;
    if (x || y) { const sp = 650 * dt / ui.mapZoom; ui.mapCX += x * sp; ui.mapCZ += y * sp; draw = true; }
    const zk = zin - zout + zr; if (Math.abs(zk) > 0.05) { ui.mapZoom = clamp(ui.mapZoom * Math.exp(zk * 1.8 * dt), 0.018, 2.2); draw = true; }
    if (this.hit(A)) { const cv = $('mapCanvas'); ui.onMapClick({ clientX: cv.width / 2, clientY: cv.height / 2 }); draw = false; }
    if (this.hit(X)) { const t = $('mapTaxi'); if (t && !t.classList.contains('hidden')) t.click(); }
    if (this.hit(B) || this.hit(VIEW) || this.hit(PAD) || this.hit(MENU)) { ui.closeAll(); return; }
    if (draw || !this.drawn) { this.drawn = true; ui.drawFullMap(); }
  }

  // ---------- menus, the phone and button bars ----------
  nav(ctx, dt, stick) {
    const b = this.b, gp = this.gp, I = this.G.input; this.drawn = false;
    let dir = b[UP] ? [0, -1] : b[DOWN] ? [0, 1] : b[LEFT] ? [-1, 0] : b[RIGHT] ? [1, 0] : null;
    if (!dir && stick) { const x = gp.axes[0], y = gp.axes[1]; if (Math.hypot(x, y) > 0.55) dir = Math.abs(x) > Math.abs(y) ? [Math.sign(x), 0] : [0, Math.sign(y)]; }
    const key = dir ? dir.join() : '';
    if (key !== this.rep.k) { this.rep = { k: key, t: 0.4 }; if (dir) this.step(ctx, dir); }
    else if (dir && (this.rep.t -= dt) <= 0) { this.rep.t = 0.11; this.step(ctx, dir); }
    if (this.on && !this.valid(ctx)) this.pick(ctx);
    if (this.hit(A)) this.press();
    if (this.hit(B)) { const f = document.activeElement; if (f && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName) && ctx.el.contains(f)) f.blur(); else ctx.back?.(); }
    const ry = Math.abs(gp.axes[3] || 0) > 0.2 ? gp.axes[3] : 0;
    if (ry && (stick || ctx.scroll)) { const s = this.scroller(ctx); if (s) s.scrollTop += ry * 900 * dt; }
    if (stick && this.G.running) { if (this.hit(MENU)) I.pressedSet.add('Escape'); if (this.hit(VIEW) || this.hit(PAD)) I.pressedSet.add('KeyM'); }
  }
  box(e) { let r = e.getBoundingClientRect(); if (!r.width || !r.height) { const l = e.closest('label'); if (l) r = l.getBoundingClientRect(); } return r.width && r.height ? r : null; }
  items(root) { return root ? [...root.querySelectorAll(FOC)].filter(e => !e.disabled && !(e.tagName === 'A' && /^https?:/.test(e.getAttribute('href')) && e.target !== '_blank') && !e.closest('.hidden') && getComputedStyle(e).visibility !== 'hidden' && this.box(e)) : []; }
  sigOf(e) { return e.tagName + '|' + [...e.attributes].filter(a => a.name === 'id' || a.name.startsWith('data-')).map(a => a.name + '=' + a.value).join(',') + '|' + e.textContent.trim().slice(0, 30); }
  valid(ctx) { const e = this.sel; return !!(e && e.isConnected && ctx.el?.contains(e) && this.box(e)); }
  pick(ctx) {
    const L = this.items(ctx.el); if (!L.length) { this.mark(null); return; }
    const same = this.sig && L.find(e => this.sigOf(e) === this.sig); if (same) { this.mark(same, false); return; } // the page was drawn again
    this.mark((ctx.first && L.find(e => e.matches(ctx.first))) || L.find(e => !e.matches(SKIP)) || L[0]);
  }
  mark(e, scroll = true) {
    if (this.sel === e) return; this.selBox?.classList.remove('padsel'); this.sel = e; this.selBox = null; if (!e) return;
    this.sig = this.sigOf(e); const r = e.getBoundingClientRect(); this.selBox = !r.width || !r.height ? e.closest('label') || e : e; this.selBox.classList.add('padsel');
    if (scroll) this.selBox.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  step(ctx, [dx, dy]) {
    const e = this.valid(ctx) ? this.sel : null;
    if (e?.tagName === 'INPUT' && e.type === 'range' && dx) { const s = +e.step || 1; e.value = clamp(+e.value + dx * s, +e.min, +e.max); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return; }
    if (e?.tagName === 'SELECT' && dx) { const n = e.options.length; e.selectedIndex = (e.selectedIndex + dx + n) % n; e.dispatchEvent(new Event('change', { bubbles: true })); return; }
    if (!e) { this.pick(ctx); return; }
    const a = this.box(e), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best = null, bs = Infinity;
    for (const o of this.items(ctx.el)) {
      if (o === e || o.contains(e) || e.contains(o)) continue; const r = this.box(o), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const along = dx ? (x - ax) * dx : (y - ay) * dy; if (along < 6) continue;
      const across = dx ? Math.abs(y - ay) : Math.abs(x - ax), over = dx ? Math.min(r.bottom, a.bottom) - Math.max(r.top, a.top) : Math.min(r.right, a.right) - Math.max(r.left, a.left);
      const s = along + across * (over > 0 ? 0.3 : 2.2); if (s < bs) { bs = s; best = o; }
    }
    if (best) this.mark(best); else if (dy) { const s = this.scroller(ctx); if (s) s.scrollTop += dy * 160; }
  }
  press() {
    const e = this.sel; if (!e?.isConnected) return;
    if (e.tagName === 'INPUT') { if (/^(checkbox|radio)$/.test(e.type)) e.click(); else if (e.type !== 'range') e.focus(); return; }
    if (e.tagName === 'TEXTAREA') { e.focus(); return; }
    if (e.tagName === 'SELECT') { const n = e.options.length; e.selectedIndex = (e.selectedIndex + 1) % n; e.dispatchEvent(new Event('change', { bubbles: true })); return; }
    e.click();
  }
  scroller(ctx) {
    const ok = n => n && n.scrollHeight > n.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(n).overflowY);
    if (ctx.scroll) return ctx.scroll;
    for (let n = this.sel; n && n !== ctx.el.parentElement; n = n.parentElement) if (ok(n)) return n;
    return [ctx.el, ...ctx.el.querySelectorAll('.panel, .list, .cb, #stBody, .grid2, .tab')].find(ok) || null;
  }

  /** The buttons, for the Help page. */
  help() {
    const t = this.connected ? this.type : null, g = i => t ? glyph(i, t) : glyph(i, 'ps') + glyph(i, 'xbox'), row = (k, s) => `<div>${k} ${s}</div>`;
    return `<div class="card padhelp"><h3>🎮 ${t ? this.name : 'PS5 and Xbox controllers'}</h3><h4>On foot</h4><div class="keys">${row('🕹', 'Left stick: walk · right stick: look around')}${row(g(LS), 'Run, until you stop')}${row(g(A), 'Jump')}${row(g(B), 'Walk slowly (hold)')}${row(g(Y), 'Talk, enter, use · get in a car')}${row(g(X), 'Gestures')}${row(g(LT), 'Look closer (hold)')}${row(g(RS), 'Look behind (hold)')}${row(g(RB), 'Photo mode')}${row(g(LB), 'Bag')}${row(g(DOWN), 'Switch shoulder')}${row(g(LEFT) + g(RIGHT), 'Missions · good deeds · or No / Yes when a question shows')}</div>
      <h4>Driving</h4><div class="keys">${row('🕹', 'Left stick: steer')}${row(g(RT), 'Accelerate')}${row(g(LT), 'Brake and reverse')}${row(g(A), 'Handbrake')}${row(g(Y), 'Get out')}${row(g(LS), 'Horn')}${row(g(B), 'Headlights')}${row(g(LEFT) + g(RIGHT), 'Indicators')}${row(g(LB), 'Hazard lights')}${row(g(DOWN), "Driver's view / outside view")}${row(g(RS), 'Look behind (hold)')}${row(g(X), 'Use (drive-through and more)')}</div>
      <h4>Menus</h4><div class="keys">${row(g(UP), 'Smartphone')}${row(g(VIEW) + (t === 'ps' || !t ? glyph(PAD, 'ps') : ''), 'Map')}${row('🕹', 'Map: the left stick moves it')}${row(t ? glyph(RT, t) + glyph(LT, t) : g(RT) + g(LT), 'Map: zoom')}${row(g(A), 'Map: set the GPS there')}${row(g(MENU), 'Pause and the phone home screen')}${row(g(UP) + g(DOWN) + g(LEFT) + g(RIGHT), 'Move in menus and the phone')}${row(g(A), 'Choose')}${row(g(B), 'Back')}${row('🕹', 'Right stick: scroll')}</div>
      <p class="sub">Vibration can be switched off in Settings.</p></div>`;
  }
}

/** English instructions written for a keyboard, with the controller's buttons. Other languages get the signs in i18n.js. */
export function padText(s, pad) {
  if (current() !== 'en') return s;
  const n = NAMES[pad.type], K = { E: n[Y], F: n[Y], P: n[RB], Tab: n[UP], M: n[VIEW], I: n[LB], J: '←', G: '→' };
  return String(s).replace(/\b([Pp])ress (E|F|P)\b/g, (m, p, k) => `${p}ress ${K[k]}`).replace(/\((Tab|[EFMIJG])\)/g, (m, k) => `(${K[k]})`);
}
