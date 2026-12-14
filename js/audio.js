// Synthesised audio (Web Audio API): engine, footsteps, horns, UI chimes and a living soundscape: city hum, passing cars,
// sea and gulls, birds by day, crickets at night, wind gusts, rain on the street, on the car roof and on the windows,
// thunder that rolls in after the flash, and the murmur and clinking cups inside cafés, restaurants and shops.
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
    this.drum = loop(650, 'lowpass', 1.2); this.hiss = loop(1900, 'bandpass', 0.8); this.pass = loop(420, 'lowpass', 0.9); this.murmur = loop(520, 'bandpass', 0.9); this.hum = loop(110, 'lowpass', 0.7);
    this.nextBird = 2; this.nextCricket = 1; this.nextGull = 4; this.nextClink = 3; this.syl = 0;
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
    const t = this.now() + delay, s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  step(k = 1) { const e = this.G.env || {}, out = this.G.mode !== 'inside', v = 0.05 * Math.min(1.5, 0.5 + k); this.burst(0.07, 500 + Math.random() * 300, v, 'lowpass'); if (out && e.wet > 0.25) this.burst(0.09, 2600 + Math.random() * 900, v * 0.7 * e.wet, 'highpass', 0.015); } // splashes on a wet street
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
  thunder(d = 900) { // a sharp crack when close, then a long rolling rumble
    if (!this.ready) return; const v = Math.max(0.18, 1 - d / 2600) * (this.G.mode === 'inside' ? 0.45 : 1);
    if (d < 800) { this.burst(0.18, 2400, 0.35 * v, 'lowpass'); this.burst(0.5, 900, 0.3 * v, 'lowpass', 0.05); }
    for (let k = 0; k < 6; k++) this.burst(1.1 + Math.random() * 2.2, 70 + Math.random() * 130, (0.42 - k * 0.05) * v, 'lowpass', k * 0.32 + Math.random() * 0.4);
  }
  drumbeat() { for (let b = 0; b < 3; b++) for (const [k, v] of [[0, 1], [0.28, 0.55], [0.42, 0.55], [0.7, 1], [0.98, 0.6]]) { this.tone(105, 0.28, 'sine', 0.26 * v, b * 1.4 + k, 0.55); this.burst(0.06, 900, 0.1 * v, 'lowpass', b * 1.4 + k); } }
  boom(d = 400) { // a cannon or a firework: the sound needs time to arrive
    if (!this.ready) return; const v = Math.max(0, Math.min(1, 1.15 - d / 2600)) * (this.G.mode === 'inside' ? 0.4 : 1), t = Math.min(4, d / 343); if (v <= 0.02) return; this.burst(0.25, d < 300 ? 2600 : 900, 0.4 * v, 'lowpass', t); this.tone(64, 0.7, 'sine', 0.4 * v, t, 0.5); this.burst(1.6, 180, 0.3 * v, 'lowpass', t + 0.05);
  }
  bird(v) { const f = 2600 + Math.random() * 2200, n = 2 + Math.floor(Math.random() * 5), up = Math.random() < 0.5; for (let k = 0; k < n; k++) this.tone(f * (0.92 + Math.random() * 0.16), 0.05 + Math.random() * 0.06, 'sine', 0.022 * v, k * (0.07 + Math.random() * 0.05), up ? 1.35 : 0.72); }
  gull(v) { for (let k = 0; k < 2 + Math.floor(Math.random() * 3); k++) { this.tone(1350 + Math.random() * 200, 0.32, 'triangle', 0.02 * v, k * 0.38, 0.62); this.tone(2700 + Math.random() * 300, 0.3, 'sine', 0.006 * v, k * 0.38, 0.6); } }
  cricket(v) { const f = 4300 + Math.random() * 600, n = 5 + Math.floor(Math.random() * 6); for (let k = 0; k < n; k++) this.tone(f, 0.022, 'sine', 0.011 * v, k * 0.045); }
  clink(v) { const f = 2900 + Math.random() * 1500; this.tone(f, 0.12, 'sine', 0.02 * v); this.tone(f * 1.51, 0.08, 'sine', 0.008 * v, 0.004); }
  // gentle notification for prayer time (not a recitation)
  prayerCall() { [587, 659, 784, 659, 587].forEach((f, i) => this.tone(f, 1.0, 'sine', 0.09, i * 0.35)); }

  update(dt) {
    if (!this.ready) return;
    const G = this.G, env = G.env, P = G.player;
    const inside = G.mode === 'inside';
    const t = this.now();
    const cam = G.camera.position;
    if ((this.seaT = (this.seaT || 0) - dt) <= 0) { this.seaT = 1; const W = G.world; let w = 0; for (let k = 0; k < 16 && W.isLand; k++) { const r = k < 8 ? 60 : 140; if (!W.isLand(cam.x + Math.cos(k * 0.785) * r, cam.z + Math.sin(k * 0.785) * r)) w += k < 8 ? 1.5 : 0.6; } this.seaNear = Math.min(1, w / 8); } // how much water is around
    const nearSea = inside ? 0 : this.seaNear || 0;
    const set = (n, v) => n.g.gain.setTargetAtTime(v, t, 0.3);
    set(this.city, inside ? 0.01 : 0.05 * (1 - env.night * 0.5) * (cam.x > -1480 ? 1 : 0.1));
    set(this.sea, nearSea * 0.1);
    this.wind.f.frequency.setTargetAtTime(600 + env.wind * 300, t, 0.5);
    const car = P.vehicle && P.state === 'drive' ? P.vehicle : null, room = inside && G.interiors?.poi, busy = room && /^(cafe|restaurant|mall|grocery|clothing|hotel|bank|trader|dealer|petrol|realty|jobs|charity|office|hospital|workshop)$/.test(room.type);
    set(this.rain, inside ? env.rain * 0.012 : car ? env.rain * 0.03 : env.rain * 0.12);
    set(this.drum, inside ? env.rain * 0.05 : car ? env.rain * 0.2 : 0); // rain drumming on the roof
    set(this.hiss, car ? Math.min(1, Math.abs(car.speed) / 25) * (0.012 + (env.wet || 0) * 0.09) : 0); // tyres, louder on a wet road
    // cars passing close by
    let pass = 0, pf = 300; if (!inside && G.traffic) for (const c of G.traffic.cars) { const q = c.v.pos, d = Math.hypot(q.x - cam.x, q.z - cam.z); if (d < 45) { const k = Math.abs(c.v.speed || 0) / 14 * (1 - d / 45) ** 2; pass += k; pf = Math.max(pf, 300 + k * 900); } }
    set(this.pass, Math.min(0.14, pass * 0.07 * (1 + (env.wet || 0) * 0.8))); this.pass.f.frequency.setTargetAtTime(pf + (env.wet || 0) * 500, t, 0.2);
    // gusts
    const gust = 0.75 + 0.25 * Math.sin(t * 0.31) * Math.sin(t * 0.77 + 1.3); this.wind.g.gain.cancelScheduledValues(t); set(this.wind, inside ? 0 : (0.015 + env.wind * 0.03 + env.sand * 0.12 + (env.storm || 0) * 0.05) * gust + (P.vehicle ? Math.abs(P.vehicle.speed) * 0.0015 : 0));
    // voices and cups inside busy places, a quiet air conditioner everywhere indoors
    if (busy) { this.syl -= dt; if (this.syl <= 0) { this.syl = 0.12 + Math.random() * 0.2; this.murmur.g.gain.setTargetAtTime(0.02 + Math.random() * 0.03, t, 0.06); this.murmur.f.frequency.setTargetAtTime(380 + Math.random() * 400, t, 0.08); } } else set(this.murmur, 0);
    set(this.hum, inside ? 0.02 : 0);
    // birds by day, gulls at the sea, crickets on warm nights
    const calm = !inside && env.rain < 0.2 && env.sand < 0.2 && (env.storm || 0) < 0.2;
    if ((this.nextBird -= dt) <= 0) { this.nextBird = 1.5 + Math.random() * 6; if (calm && env.day > 0.5) this.bird(car ? 0.3 : 1); }
    if ((this.nextGull -= dt) <= 0) { this.nextGull = 4 + Math.random() * 10; if (calm && env.day > 0.4 && nearSea) this.gull(1); }
    if ((this.nextCricket -= dt) <= 0) { this.nextCricket = 0.35 + Math.random() * 1.3; if (calm && env.night > 0.6 && !car) this.cricket(0.6 + Math.random() * 0.6); }
    if ((this.nextClink -= dt) <= 0) { this.nextClink = 1.5 + Math.random() * 5; if (busy && /cafe|restaurant|hotel/.test(room.type)) this.clink(1); }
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
