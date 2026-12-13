// Synthesised audio (Web Audio API): engine, footsteps, horns, ambience (city, sea, wind, rain), UI chimes
export class Audio {
  constructor(G) { this.G = G; this.ctx = null; this.ready = false; }
  init() {
    if (this.ctx) return;
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.connect(this.master);
    this.amb = ctx.createGain(); this.amb.connect(this.master);
    // noise buffer
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = w * 0.5 + b * 3; }
    this.noise = buf;
    const loop = (freq, type = 'lowpass', q = 0.7) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.amb); s.start(); return { s, f, g }; };
    this.city = loop(500); this.sea = loop(700); this.wind = loop(900, 'bandpass', 1.5); this.rain = loop(3000, 'highpass');
    // engine: two oscillators through a filter
    this.eng = { o1: ctx.createOscillator(), o2: ctx.createOscillator(), f: ctx.createBiquadFilter(), g: ctx.createGain() };
    const e = this.eng; e.o1.type = 'sawtooth'; e.o2.type = 'square'; e.f.type = 'lowpass'; e.f.frequency.value = 600; e.g.gain.value = 0;
    e.o1.connect(e.f); e.o2.connect(e.f); e.f.connect(e.g); e.g.connect(this.sfx); e.o1.start(); e.o2.start();
    this.ready = true; this.setVolume(this.G.state.settings.sound);
  }
  setVolume(v) { if (this.master) this.master.gain.value = v; }
  now() { return this.ctx.currentTime; }
  tone(freq, dur = 0.2, type = 'sine', vol = 0.2, delay = 0, slide = 0) {
    if (!this.ready) return;
    const t = this.now() + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + dur + 0.05);
  }
  burst(dur = 0.1, freq = 1000, vol = 0.3, type = 'lowpass', delay = 0) {
    if (!this.ready) return;
    const t = this.now() + delay, s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  step(k = 1) { this.burst(0.07, 500 + Math.random() * 300, 0.05 * Math.min(1.5, 0.5 + k), 'lowpass'); }
  door() { this.burst(0.12, 300, 0.25); this.tone(90, 0.1, 'sine', 0.2, 0.02); }
  crash(k) { this.burst(0.4 + k * 0.4, 1500, 0.3 + k * 0.4, 'lowpass'); this.burst(0.2, 4000, 0.15 * k, 'highpass', 0.03); }
  horn(pos, vol = 1) {
    if (!this.ready) return;
    let v = vol; if (pos) { const c = this.G.camera.position; const d = Math.hypot(pos.x - c.x, pos.z - c.z); v *= Math.max(0, 1 - d / 120); }
    if (v < 0.02) return;
    this.tone(415, 0.45, 'square', 0.06 * v); this.tone(523, 0.45, 'square', 0.05 * v);
  }
  cash() { this.tone(1318, 0.12, 'triangle', 0.12); this.tone(1760, 0.2, 'triangle', 0.1, 0.07); }
  chime(v = 1) { [880, 1108, 1318, 1760].forEach((f, i) => this.tone(f, 0.9, 'sine', 0.07 * v, i * 0.09)); }
  success() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.12, i * 0.11)); }
  error() { this.tone(220, 0.25, 'square', 0.08); this.tone(180, 0.3, 'square', 0.08, 0.12); }
  click() { this.tone(1200, 0.04, 'square', 0.04); }
  clap() { for (let k = 0; k < 7; k++) this.burst(0.05, 2600, 0.1, 'bandpass', 0.15 + k * 0.39); }
  shutter() { this.burst(0.05, 3000, 0.3, 'highpass'); this.burst(0.06, 2000, 0.25, 'highpass', 0.08); }
  thunder() { this.burst(2.5, 200, 0.5, 'lowpass'); }
  // gentle notification for prayer time (not a recitation)
  prayerCall() { [587, 659, 784, 659, 587].forEach((f, i) => this.tone(f, 1.0, 'sine', 0.09, i * 0.35)); }

  update(dt) {
    if (!this.ready) return;
    const G = this.G, env = G.env, P = G.player;
    const inside = G.mode === 'inside';
    const t = this.now();
    const cam = G.camera.position;
    const nearSea = !inside && cam.x > 560 ? 1 : 0;
    const set = (n, v) => n.g.gain.setTargetAtTime(v, t, 0.3);
    set(this.city, inside ? 0.01 : 0.05 * (1 - env.night * 0.5) * (cam.x > -1480 ? 1 : 0.1));
    set(this.sea, nearSea * 0.08);
    set(this.wind, inside ? 0 : 0.015 + env.wind * 0.03 + env.sand * 0.12 + (P.vehicle ? Math.abs(P.vehicle.speed) * 0.0015 : 0));
    this.wind.f.frequency.setTargetAtTime(600 + env.wind * 300, t, 0.5);
    set(this.rain, inside ? env.rain * 0.02 : env.rain * 0.12);
    const v = P.vehicle && (P.state === 'drive' || P.state === 'enter' || P.state === 'exit') ? P.vehicle : null;
    const e = this.eng;
    if (v) {
      const moto = v.type === 'moto', big = v.type === 'bus' || v.type === 'suv' || v.type === 'pickup', sport = v.type === 'sports' || v.type === 'super';
      const gears = 5, r = v.rpm * gears, gearFrac = r - Math.floor(Math.min(r, gears - 0.001));
      const rpm = 0.25 + 0.75 * (v.rpm < 0.02 ? 0 : gearFrac * 0.7 + 0.3);
      const base = moto ? 70 : big ? 34 : sport ? 52 : 42;
      e.o1.frequency.setTargetAtTime(base + rpm * base * 2.4, t, 0.05);
      e.o2.frequency.setTargetAtTime((base + rpm * base * 2.4) * 0.5, t, 0.05);
      e.f.frequency.setTargetAtTime(400 + rpm * (sport ? 2200 : 1300), t, 0.05);
      e.g.gain.setTargetAtTime(v.damage >= 100 ? 0 : 0.05 + rpm * 0.05, t, 0.1);
    } else e.g.gain.setTargetAtTime(0, t, 0.2);
  }
}
