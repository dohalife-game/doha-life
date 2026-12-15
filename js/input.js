// Keyboard, mouse (pointer lock) and game controller input. The controller's buttons are read in pad.js.
const stick = (x, y, dz) => { const m = Math.hypot(x, y); if (m < dz) return [0, 0]; const k = Math.min(1, (m - dz) / (1 - dz)) / m; return [x * k, y * k]; }; // round dead zone, no drift
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set(); this.pressedSet = new Set(); this.padKeys = new Set(); // padKeys: buttons held on the controller, as keys
    this.mdx = 0; this.mdy = 0; this.wheel = 0; this.mouseDown = false;
    this.locked = false; this.enabled = true; this.free = false; this.drag = false; // free: the phone is open, so the mouse pointer stays visible and dragging looks around
    this.pad = null; this.usingPad = false; this.padMove = true; this.padLook = true; this.padRun = false; this.padAim = 0; this.padBack = false; this.padDt = 1 / 60;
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
  }
  lock() { if (this.touch.on || this.free || this.usingPad) return; try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  down(code) { return this.enabled && (this.keys.has(code) || this.padKeys.has(code)); }
  pressed(code) { return this.enabled && this.pressedSet.has(code); }
  consume(code) { this.pressedSet.delete(code); }

  /** Walking, or steering when drive is true: then the stick's up and down do nothing, the triggers drive. */
  axes(drive) {
    let x = 0, y = 0;
    if (this.down('KeyW') || this.down('ArrowUp')) y += 1;
    if (this.down('KeyS') || this.down('ArrowDown')) y -= 1;
    if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    const gp = this.pad;
    if (gp && this.enabled && this.padMove) { const [px, py] = stick(gp.axes[0] || 0, gp.axes[1] || 0, 0.16); x += px; if (!drive) y -= py; }
    const T = this.touch; if (T.on && this.enabled) { x += T.x; if (!T.drive) y += T.y; }
    return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) };
  }
  keyX() { return this.enabled ? (this.down('KeyD') || this.down('ArrowRight') ? 1 : 0) - (this.down('KeyA') || this.down('ArrowLeft') ? 1 : 0) : 0; } // steering keys only
  look() {
    let x = this.mdx, y = this.mdy; this.mdx = 0; this.mdy = 0;
    const gp = this.pad;
    if (gp && this.enabled && this.padLook) {
      const [rx, ry] = stick(gp.axes[2] || 0, gp.axes[3] || 0, 0.14), m = Math.hypot(rx, ry);
      if (m) { const c = Math.pow(m, 1.6) / m * this.padDt * 60; this.lastLookTime = performance.now(); x += rx * c * 16; y += ry * c * 10; } // gentle near the middle, fast at the edge
    }
    if (!this.enabled) { x = 0; y = 0; }
    return { x, y };
  }
  throttle() { // vehicles: triggers
    const gp = this.pad; let t = 0, b = 0;
    if (gp && this.padMove && this.enabled) { t = gp.buttons[7]?.value || 0; b = gp.buttons[6]?.value || 0; if (t < 0.04) t = 0; if (b < 0.04) b = 0; }
    if (this.touch.on && this.enabled) { t = Math.max(t, this.touch.gas); b = Math.max(b, this.touch.brake); }
    return { t, b };
  }
  sprint() { return this.down('ShiftLeft') || this.down('ShiftRight') || (this.padRun && this.enabled) || (this.touch.on && this.touch.run); }
  /** A short shake of the controller (crashes, getting hurt). Off in Settings. */
  rumble(ms = 150, strong = 0.5, weak = 0.5) {
    const a = this.pad?.vibrationActuator; if (!a || !this.usingPad || this.noRumble) return;
    try { a.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) })?.catch?.(() => { }); } catch (e) { }
  }
  endFrame() { this.pressedSet.clear(); this.wheel = 0; }
}
