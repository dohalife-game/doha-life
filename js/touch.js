// Touch controls for phones and tablets: floating joystick, drag to look, and on-screen buttons.
import { current, setTouch } from './i18n.js';
const $ = id => document.getElementById(id);
export const isPhone = () => matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent));

// graphics settings belong to the device, so a phone never lowers the quality saved for the player's computer
const GFX = ['quality', 'gfxUser', 'traffic', 'pedestrians', 'shadows', 'viewDist', 'bloom'], KEY = 'dohalife_gfx';
const pick = s => Object.fromEntries(GFX.filter(k => s[k] !== undefined).map(k => [k, s[k]]));
const PHONE_GFX = { quality: 'low', gfxUser: false, traffic: 14, pedestrians: 14, shadows: false, viewDist: 0.5, bloom: false };
export function useDeviceGfx(G, state) {
  if (!G.phone) return;
  G.accountGfx = pick(state.settings); let own = null; try { own = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
  Object.assign(state.settings, PHONE_GFX, own || {});
}
export function saveDeviceGfx(G) { if (G.phone && G.running) try { localStorage.setItem(KEY, JSON.stringify(pick(G.state.settings))); } catch (e) { } }
export const settingsToSave = G => G.phone && G.accountGfx ? { ...G.state.settings, ...G.accountGfx } : G.state.settings;

// instructions written for a keyboard, reworded for the on-screen buttons
const ICON = { E: '✋', F: '🚗', P: '📷' }, MENU = { E: '✋', F: '🚗', M: '🗺', Tab: '📱', V: '📱 Vehicles', J: '📱 Missions', I: '📱 Inventory' };
export function touchText(s) {
  if (current() !== 'en') { setTouch(true); return String(s).replace('Press <kbd>T</kbd> or <kbd>Enter</kbd>', 'Tap 💬').replace('near one, then click', 'near one, then tap it again').replace(/\((Tab|[EFMVJI])\)/g, (m, k) => '(' + MENU[k] + ')'); } // the translation puts in the signs
  return String(s).replace('Press <kbd>T</kbd> or <kbd>Enter</kbd>', 'Tap 💬').replace('near one, then click', 'near one, then tap it again')
    .replace(/\b([Pp])ress (E|F|P)\b/g, (m, p, k) => (p === 'P' ? 'Tap ' : 'tap ') + ICON[k]).replace(/\((Tab|[EFMVJI])\)/g, (m, k) => '(' + MENU[k] + ')');
}
export const keyIcon = k => ICON[k] || k;
export const TOUCH_HELP = `<div class="grid2"><div class="card"><h3>On foot</h3><div class="keys"><div>🕹 Drag on the left side to walk</div><div>👆 Drag on the right side to look around</div><div>🏃 Run on / off</div><div>⤴ Jump</div><div>✋ Talk, enter a building, pick up (hold for longer actions)</div><div>🚗 Get in a car</div></div></div>
  <div class="card"><h3>Driving</h3><div class="keys"><div>🕹 Drag left or right on the left side to steer</div><div>▲ Accelerate · ▼ Brake and reverse</div><div>🅿 Handbrake · 📯 Horn</div><div>◀ ▶ Indicators · ⚠ Hazard lights · 💡 Headlights</div><div>🚪 Get out (slow down first)</div></div>
  <h3>Menus</h3><div class="keys"><div>🗺 Map: tap to set a waypoint, pinch to zoom</div><div>📱 Smartphone with all apps · 💬 Chat (online)</div><div>📷 Photo mode · 🎥 Change camera</div></div></div></div>`;

export class Touch {
  constructor(G) {
    this.G = G; this.st = G.input.touch; this.stick = null; this.look = null; this.held = new Map(); this.mode = ''; this.shown = false;
    const b = (code, icon, label, cls = '') => `<button type="button" class="tb ${cls}" data-k="${code}" aria-label="${label}"><i>${icon}</i><small>${label}</small></button>`;
    const el = this.el = document.createElement('div'); el.id = 'touch'; el.className = 'hidden';
    el.innerHTML = `<div id="tStick"><i></i></div>
      <div id="tTop">${b('KeyM', '🗺', 'Map')}${b('Tab', '📱', 'Phone')}${b('KeyT', '💬', 'Chat')}${b('KeyP', '📷', 'Photo', 'ph')}${b('Escape', '✕', 'Cancel', 'phx')}${b('KeyC', '🎥', 'Camera')}${document.fullscreenEnabled ? b('full', '⛶', 'Full screen') : ''}</div>
      <div id="tFoot" class="tset">${b('run', '🏃', 'Run')}${b('Space', '⤴', 'Jump')}${b('KeyF', '🚗', 'Car')}${b('KeyE', '✋', 'Use', 'big')}</div>
      <div id="tCar" class="tset"><div class="tsmall">${b('KeyQ', '◀', 'Left')}${b('KeyX', '⚠', 'Hazard')}${b('KeyR', '▶', 'Right')}${b('KeyL', '💡', 'Lights')}</div>${b('KeyH', '📯', 'Horn')}${b('Space', '🅿', 'Handbrake')}${b('KeyF', '🚪', 'Get out')}${b('brake', '▼', 'Brake', 'big')}${b('gas', '▲', 'Go', 'big go')}</div>
      <div id="tRide" class="tset">${b('KeyF', '🚪', 'Get out', 'big')}</div>`;
    document.body.appendChild(el);
    el.addEventListener('pointerdown', e => this.down(e)); el.addEventListener('pointermove', e => this.move(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, e => this.up(e));
    el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('blur', () => this.reset()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.reset(); });
    // phones only allow sound after a tap
    addEventListener('pointerup', () => { const c = G.audio?.ctx; if (c && c.state !== 'running') c.resume?.().catch?.(() => { }); });
    if (G.phone) this.enable(); else addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.enable(); }, true); // touch-screen laptops
  }
  enable() { if (this.st.on) return; this.st.on = true; document.body.classList.add('touch'); this.G.input.unlock(); $('stHint').textContent = 'Drag to rotate · pinch to zoom · double-tap for face / full body'; }

  press(code, btn) {
    const I = this.G.input, S = this.st;
    if (code === 'gas') S.gas = 1; else if (code === 'brake') S.brake = 1;
    else if (code === 'run') S.run = !S.run;
    else if (code === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().then(() => screen.orientation?.lock?.('landscape')).catch(() => { }); }
    else { I.keys.add(code); I.pressedSet.add(code); }
    btn?.classList.add('on');
  }
  release(h) {
    const S = this.st; if (h.code === 'gas') S.gas = 0; else if (h.code === 'brake') S.brake = 0; else this.G.input.keys.delete(h.code);
    if (h.code !== 'run') h.btn?.classList.remove('on');
  }
  down(e) {
    e.preventDefault(); const t = e.target.closest?.('[data-k]'); try { this.el.setPointerCapture(e.pointerId); } catch (x) { }
    if (t) { const h = { code: t.dataset.k, btn: t }; this.held.set(e.pointerId, h); this.press(h.code, t); return; }
    const pr = $('prompt'), r = pr.getBoundingClientRect(); // the prompt itself can be tapped too
    if (r.width && e.clientX > r.left - 6 && e.clientX < r.right + 6 && e.clientY > r.top - 8 && e.clientY < r.bottom + 8) { const h = { code: 'Key' + this.G.ui.promptKey }; this.held.set(e.pointerId, h); this.press(h.code); return; }
    if (!this.stick && this.mode !== 'ride' && e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.3) { this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY }; const s = $('tStick'); s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.style.bottom = 'auto'; s.classList.add('on'); return; }
    if (!this.look) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  move(e) {
    const S = this.st, I = this.G.input;
    if (this.stick?.id === e.pointerId) {
      const R = 52; let x = (e.clientX - this.stick.x) / R, y = (this.stick.y - e.clientY) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      const dz = v => Math.abs(v) < 0.12 ? 0 : v; S.x = dz(x); S.y = dz(y); $('tStick').firstElementChild.style.transform = `translate(${x * R}px, ${-y * R}px)`;
    } else if (this.look?.id === e.pointerId) {
      I.mdx += (e.clientX - this.look.x) * 2.4; I.mdy += (e.clientY - this.look.y) * 2; this.look.x = e.clientX; this.look.y = e.clientY; I.lastLookTime = performance.now();
    }
  }
  up(e) {
    const h = this.held.get(e.pointerId); if (h) { this.held.delete(e.pointerId); this.release(h); }
    if (this.stick?.id === e.pointerId) this.endStick(); if (this.look?.id === e.pointerId) this.look = null;
  }
  endStick() { this.stick = null; this.st.x = this.st.y = 0; const s = $('tStick'); s.removeAttribute('style'); s.classList.remove('on'); s.firstElementChild.style.transform = ''; }
  reset() { for (const h of this.held.values()) this.release(h); this.held.clear(); this.endStick(); this.look = null; }

  update() {
    if (!this.st.on) return; const G = this.G, P = G.player, show = G.running && !G.ui.modalOpen && !G.studio && !G.loadingArea && !G.net?.chatOpen;
    if (show !== this.shown) { this.shown = show; this.el.classList.toggle('hidden', !show); if (!show) this.reset(); }
    if (!show) return;
    const mode = P.state === 'drive' ? 'car' : P.state === 'ride' ? 'ride' : 'foot'; this.st.drive = mode === 'car';
    if (mode !== this.mode) { this.reset(); this.mode = mode; this.st.run = false; this.el.dataset.mode = mode; if (mode === 'car') this.el.querySelector('[data-k=run]').classList.remove('on'); }
    this.el.querySelector('[data-k=run]').classList.toggle('on', this.st.run);
    const key = $('prompt').classList.contains('hidden') ? '' : G.ui.promptKey; if (key !== this.key) { this.key = key; $('tFoot').querySelectorAll('[data-k=KeyE], [data-k=KeyF]').forEach(b => b.classList.toggle('ready', b.dataset.k === 'Key' + key)); }
    if (mode === 'car') { const v = P.vehicle, s = `${v.signal || 0}${!!v.hazard}`; if (s !== this.sig) { this.sig = s; const q = k => this.el.querySelector(`#tCar [data-k=${k}]`).classList; q('KeyQ').toggle('lit', v.signal === 1 || !!v.hazard); q('KeyR').toggle('lit', v.signal === -1 || !!v.hazard); q('KeyX').toggle('lit', !!v.hazard); } }
  }
}
