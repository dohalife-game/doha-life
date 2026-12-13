// Keyboard, mouse (pointer lock) and gamepad input
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set(); this.pressedSet = new Set();
    this.mdx = 0; this.mdy = 0; this.wheel = 0; this.mouseDown = false;
    this.locked = false; this.enabled = true; this.free = false; this.drag = false; // free: the phone is open, so the mouse pointer stays visible and dragging looks around
    this.gp = null; this.gpPrev = [];
    this.lastLookTime = 0; this.touch = { on: false, drive: false, x: 0, y: 0, run: false, gas: 0, brake: 0 }; // filled in by touch.js
    addEventListener('keydown', e => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'F1'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressedSet.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.drag = false; });
    addEventListener('mousemove', e => { if (this.locked || this.drag) { this.mdx += e.movementX; this.mdy += e.movementY; this.lastLookTime = performance.now(); } });
    canvas.addEventListener('mousedown', e => { this.mouseDown = true; if (this.free) this.drag = true; else if (!this.locked && this.enabled) this.lock(); if (e.button === 0) this.pressedSet.add('Mouse0'); if (e.button === 2) this.pressedSet.add('Mouse2'); });
    addEventListener('mouseup', () => this.mouseDown = this.drag = false);
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('wheel', e => { if (this.locked || this.free && e.target === canvas) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; });
    addEventListener('gamepadconnected', e => { this.gp = e.gamepad.index; window.G?.ui?.toast('🎮 Controller connected'); });
  }
  lock() { if (this.touch.on || this.free) return; try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  down(code) { return this.enabled && this.keys.has(code); }
  pressed(code) { return this.enabled && this.pressedSet.has(code); }
  consume(code) { this.pressedSet.delete(code); }

  pollGamepad() {
    this.pad = null;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && (pads[this.gp ?? 0] || [...pads].find(p => p));
    if (!gp) return;
    this.pad = gp;
    const b = gp.buttons.map(x => x.pressed);
    const map = { 0: 'Space', 1: 'KeyC', 2: 'KeyE', 3: 'KeyF', 9: 'Escape', 8: 'KeyM', 4: 'KeyQ', 5: 'KeyR', 12: 'ArrowUp', 13: 'ArrowDown', 10: 'ShiftLeft', 14: 'KeyG', 15: 'KeyJ', 11: 'KeyH' };
    for (const k in map) { if (b[k] && !this.gpPrev[k]) this.pressedSet.add(map[k]); }
    this.gpPrev = b;
  }

  axes() {
    let x = 0, y = 0;
    if (this.down('KeyW') || this.down('ArrowUp')) y += 1;
    if (this.down('KeyS') || this.down('ArrowDown')) y -= 1;
    if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    const gp = this.pad;
    if (gp && this.enabled) {
      const dz = v => Math.abs(v) < 0.15 ? 0 : v;
      x += dz(gp.axes[0]); y -= dz(gp.axes[1]);
    }
    const T = this.touch; if (T.on && this.enabled) { x += T.x; if (!T.drive) y += T.y; }
    return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) };
  }
  look() {
    let x = this.mdx, y = this.mdy; this.mdx = 0; this.mdy = 0;
    const gp = this.pad;
    if (gp && this.enabled) {
      const dz = v => Math.abs(v) < 0.15 ? 0 : v;
      const rx = dz(gp.axes[2] || 0), ry = dz(gp.axes[3] || 0);
      if (rx || ry) this.lastLookTime = performance.now();
      x += rx * 14; y += ry * 10;
    }
    if (!this.enabled) { x = 0; y = 0; }
    return { x, y };
  }
  throttle() { // vehicles: triggers
    const gp = this.pad; let t = 0, b = 0;
    if (gp) { t = gp.buttons[7]?.value || 0; b = gp.buttons[6]?.value || 0; }
    if (this.touch.on && this.enabled) { t = Math.max(t, this.touch.gas); b = Math.max(b, this.touch.brake); }
    return { t, b };
  }
  sprint() { return this.down('ShiftLeft') || this.down('ShiftRight') || (this.pad && this.pad.buttons[10]?.pressed) || (this.touch.on && this.touch.run); }
  endFrame() { this.pressedSet.clear(); this.wheel = 0; }
}
