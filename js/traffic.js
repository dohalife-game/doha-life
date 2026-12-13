// AI traffic on the real road network: one-way streets, lanes, roundabouts, mapped traffic signals, following distance,
// giving way to people who cross, driving around parked cars, and parking at the kerb while the driver goes somewhere
import { Vehicle, PAINTS } from './vehicles.js';
import { Props } from './props.js';
import { clamp, damp } from './util.js';
import { SPEED } from './world.js';

const lanes = e => e.one ? Math.max(1, e.ln) : Math.max(1, Math.floor(e.ln / 2));
export function along(e, dir, s, out = {}) { // point and travel direction at distance s from the start (dir +1) or end (dir -1)
  const d = clamp(dir > 0 ? s : e.len - s, 0, e.len); let k = 1; while (k < e.s.length - 1 && e.s[k] < d) k++; const l = e.s[k] - e.s[k - 1] || 1, t = (d - e.s[k - 1]) / l, a = e.p[k - 1], b = e.p[k];
  out.x = a.x + (b.x - a.x) * t; out.z = a.z + (b.z - a.z) * t; out.fx = (b.x - a.x) / l * dir; out.fz = (b.z - a.z) / l * dir; return out;
}
const lateral = (e, lane) => { const n = lanes(e), w = e.one ? e.w / n : e.w / 2 / n; return e.one ? -e.w / 2 + w * (Math.min(lane, n - 1) + 0.5) : w * (Math.min(lane, n - 1) + 0.5); };

export class Traffic {
  constructor(G) { this.G = G; this.cars = []; this.target = 26; this.t = 0; this.pool = []; this.poolT = 0; }
  junction(n) { if (!n || n.es.length < 3) return 0.6; let w = 0; for (const e of n.es) if (e.c < 6 && e.w > w) w = e.w; return w ? Math.min(w / 2 + 2.5, 13) : 0.6; }
  posOf(c) { const q = along(c.e, c.dir, c.s), o = lateral(c.e, c.lane) + (c.off || 0); return { x: q.x - q.fz * o, z: q.z + q.fx * o, fx: q.fx, fz: q.fz }; }
  spawnCar(P) {
    const W = this.G.world; if (this.poolT <= 0 || !this.pool.length) { this.poolT = 3; this.pool = []; for (const e of W.edges) if (e.c < 6 && e.len > 24 && Math.hypot(e.p[0].x - P.x, e.p[0].z - P.z) < 420) { this.pool.push(e); if (e.c < 5) this.pool.push(e, e); if (e.c < 3) this.pool.push(e, e); } }
    for (let k = 0; k < 14 && this.pool.length; k++) {
      const e = this.pool[Math.floor(Math.random() * this.pool.length)]; if (!W.edges.has(e)) continue; const c = { e, dir: e.one || Math.random() < 0.5 ? 1 : -1, lane: Math.floor(Math.random() * lanes(e)), s: Math.random() * e.len * 0.8 + 2, turn: null, speed: SPEED[e.c] * 0.7, wait: 0, mood: 0.82 + Math.random() * 0.28 }, p = this.posOf(c), d = Math.hypot(p.x - P.x, p.z - P.z);
      if (d < 95 || d > 360 || this.cars.some(o => Math.hypot(o.v.pos.x - p.x, o.v.pos.z - p.z) < 14)) continue;
      const r = Math.random(), m = r < 0.28 ? 'oryx_sedra' : r < 0.55 ? 'dhow_majlis' : r < 0.63 ? 'dhow_fox' : r < 0.71 ? 'lusail_grand' : r < 0.8 ? 'sidra_hauler' : r < 0.9 ? 'rawa_taxi' : r < 0.95 ? 'falcon_gt' : r < 0.97 || e.c === 5 ? 'falcon_saqr' : 'majd_coach', v = new Vehicle(this.G, m, PAINTS[Math.floor(Math.random() * PAINTS.length)], { lod: true }); if (m === 'majd_coach') c.mood *= 0.72;
      v.addDriver(); v.ai = c; c.v = v; this.G.vehicles.add(v); this.place(c, 1); this.cars.push(c); return c;
    }
  }
  place(c, dt) {
    const v = c.v; let x, z, h; if (c.turn) { const t = c.turn, u = t.u, i = 1 - u, a = i * i * i, b = 3 * i * i * u, q = 3 * i * u * u, d = u * u * u; x = a * t.p0.x + b * t.c0.x + q * t.c1.x + d * t.p1.x; z = a * t.p0.z + b * t.c0.z + q * t.c1.z + d * t.p1.z; const da = 3 * i * i, db = 6 * i * u, dd = 3 * u * u; h = Math.atan2(da * (t.c0.x - t.p0.x) + db * (t.c1.x - t.c0.x) + dd * (t.p1.x - t.c1.x), da * (t.c0.z - t.p0.z) + db * (t.c1.z - t.c0.z) + dd * (t.p1.z - t.c1.z)); } else { const p = this.posOf(c); x = p.x; z = p.z; h = Math.atan2(p.fx, p.fz) - Math.atan2(c.offV || 0, Math.max(c.speed, 2.2)); }
    const dh = Math.atan2(Math.sin(h - v.heading), Math.cos(h - v.heading)), ds = Math.hypot(x - v.pos.x, z - v.pos.z); v.steer = damp(v.steer, clamp(dh * 5, -0.5, 0.5), 6, dt); v.heading = dt >= 1 ? h : v.heading + dh * Math.min(1, dt * 9); v.pos.set(x, this.G.world.heightAt(x, z), z); v.spin += (ds > 5 ? 0 : ds) / v.spec.wr; v.pitch = damp(v.pitch, clamp((c.acc || 0) * -0.004, -0.02, 0.03), 5, dt); for (const w of v.wheels) { w.mesh.rotation.x = v.spin; w.piv.rotation.y = w.front ? v.steer : 0; } v.syncMesh();
  }
  choose(c) { // next street at the end of the current one, weighted towards going straight
    const W = this.G.world, id = c.dir > 0 ? c.e.b : c.e.a, n = W.nodes.get(id); if (!n) return null; const f = along(c.e, c.dir, c.e.len), opt = []; let sum = 0;
    for (const e of n.es) { if (e === c.e || e.c > 5) continue; const dir = e.a === id ? 1 : -1; if (dir < 0 && e.one) continue; const g = along(e, dir, 0), dot = g.fx * f.fx + g.fz * f.fz; if (dot < -0.75) continue; let w = 0.25 + Math.max(0, dot) * 1.6; if (e.c > c.e.c) w *= 0.45; if (e.link && !c.e.link) w *= 0.5; if (c.e.rb && e.rb) w *= 1.3; opt.push([w, e, dir, g]); sum += w; }
    if (!opt.length) return null; let r = Math.random() * sum; for (const o of opt) if ((r -= o[0]) <= 0) return { n, e: o[1], dir: o[2], g: o[3], f }; return { n, e: opt[0][1], dir: opt[0][2], g: opt[0][3], f };
  }
  startTurn(c, R) {
    const q = c.next; if (!q || !this.G.world.edges.has(q.e)) return false; const p0 = this.posOf(c), n2 = lanes(q.e), cross = q.f.fx * q.g.fz - q.f.fz * q.g.fx, lane = cross > 0.35 ? n2 - 1 : cross < -0.35 ? 0 : Math.min(c.lane, n2 - 1), s1 = Math.min(R, q.e.len * 0.45), t = { e: q.e, dir: q.dir, lane, s: s1 }, p1 = this.posOf(t), d = Math.hypot(p1.x - p0.x, p1.z - p0.z), k = d * 0.4;
    c.turn = { p0, p1, c0: { x: p0.x + p0.fx * k, z: p0.z + p0.fz * k }, c1: { x: p1.x - p1.fx * k, z: p1.z - p1.fz * k }, u: 0, len: Math.max(0.5, d * (1 + Math.abs(cross) * 0.12)), to: t, sharp: Math.abs(cross) + (q.f.fx * q.g.fx + q.f.fz * q.g.fz < 0.5 ? 0.6 : 0) }; c.next = null; return true;
  }
  // distance to the next thing in the way; parked cars are passed on the left when the other side is free
  obstacleAhead(c, look) {
    const v = c.v, f = v.forward, half = v.spec.len / 2, off = c.off || 0, G = this.G, P = G.player, e = c.e, solid = []; let best = look; const shift = () => (c.offT || 0) - off, test = (x, z, r, l = 0) => { const dx = x - v.pos.x, dz = z - v.pos.z, a = dx * f.x + dz * f.z; if (a <= 0 || a - l > best) return; const L = dx * -f.z + dz * f.x; if (Math.abs(a - l < half + 1.1 ? L : L - shift()) < r) best = Math.min(best, a - l - half); }, node = c.dir > 0 ? e.b : e.a;
    for (const b of G.vehicles.list) { if (b === v || Math.abs(b.pos.x - v.pos.x) > 34 || Math.abs(b.pos.z - v.pos.z) > 34) continue; const o = b.ai, still = o ? o.stop && o.stop.ph !== 'pull' && o.stop.ph !== 'leave' || o.stunned > 0 : Math.abs(b.speed) < 0.5; if (!still && !o && b !== P.vehicle) test(b.pos.x, b.pos.z, 1.5, b.spec.len / 2); if (!still) continue; const dx = b.pos.x - v.pos.x, dz = b.pos.z - v.pos.z, a = dx * f.x + dz * f.z, L = dx * -f.z + dz * f.x, g = b.forward, cs = Math.abs(g.x * f.x + g.z * f.z), bw = b.spec.w / 2 * cs + b.spec.len / 2 * (1 - cs), bl = b.spec.len / 2 * cs + b.spec.w / 2 * (1 - cs); solid.push({ a, L, lane: L + off, bw, bl, b }); }
    if (!c.turn && !c.stop) { // how far to the left is needed to pass what stands here
      const w = v.spec.w / 2, lat = lateral(e, c.lane); let need = 0, first = 99; for (const q of solid) if (q.a > -(half + q.bl + 1.2) && q.a < 30 && Math.abs(q.lane) < w + q.bw + 0.25 && q.lane > -0.5) { need = Math.min(need, q.lane - (w + q.bw + 0.42)); if (q.a > 0) first = Math.min(first, q.a - q.bl - half); }
      if (need) { const left = lat + need - w, go = left > -e.w / 2 + 0.15, over = !e.one && left < 0.1; let free = go; if (free && !(off < need * 0.6)) { const other = (x, z, g, sp) => { const dx = x - v.pos.x, dz = z - v.pos.z, a = dx * f.x + dz * f.z, L = dx * -f.z + dz * f.x, dot = g.x * f.x + g.z * f.z; if (Math.abs(a) > 60 || Math.abs(L) > e.w) return; if (dot < -0.4 && over && L < 0.5 && a > -4 && a < 26 + sp * 3.2) free = false; if (dot > 0.4 && L < -1 && L > need - 2.4 && a > -(5.2 + Math.max(0, sp - c.speed) * 2.6) && a < 7) free = false; }; for (const o of this.cars) if (o !== c && !(o.stop && o.stop.ph !== 'leave')) other(o.v.pos.x, o.v.pos.z, o.v.forward, o.speed); if (P.vehicle) other(P.vehicle.pos.x, P.vehicle.pos.z, P.vehicle.forward, Math.abs(P.vehicle.speed)); } c.offT = free ? need : 0; c.gap = first; if (!free && first > 1) best = Math.min(best, Math.max(2.6, first - 4)); } else c.offT = 0; }
    for (const q of solid) if (q.b.ai !== c) test(q.b.pos.x, q.b.pos.z, v.spec.w / 2 + q.bw + 0.12, q.bl);
    for (const o of this.cars) if (o !== c && !(o.stop && o.stop.ph !== 'pull' && o.stop.ph !== 'leave')) { const g = o.v.forward, dot = g.x * f.x + g.z * f.z; if (Math.abs(dot) < 0.45 && o.e !== e && (o.dir > 0 ? o.e.b : o.e.a) !== node && !(o.turn && c.turn)) continue; if (dot < -0.6 && !c.turn) continue; test(o.v.pos.x, o.v.pos.z, 1.65, o.v.spec.len / 2); }
    if (P.vehicle) { if (Math.abs(P.vehicle.speed) >= 0.5) test(P.vehicle.pos.x, P.vehicle.pos.z, 2, P.vehicle.spec.len / 2); } else test(P.pos.x, P.pos.z, 1.6);
    for (const n of G.npcs.near(v.pos, look + 3)) if (n.state !== 'seat') test(n.pos.x, n.pos.z, 1.35); if (G.net) for (const r of G.net.players.values()) if (!r.vehicle && r.root.visible) test(r.pos.x, r.pos.z, 1.6); return best;
  }
  // stop before people on a crossing, and for those who wait where there are no signals
  giveWay(c, half) {
    let v = 99; const see = (list, e, dir, s0) => { for (const x of list || []) { const st = (dir > 0 ? x.s : e.len - x.s) - s0 - half - 2.6; if (st < -1.2 || st > 55) continue; const can = c.speed * c.speed / (x.on ? 13 : 7) < st + 0.5; if (x.on ? can || st > 2 : !x.sig && can && c.mood < 1.06) v = Math.min(v, Math.sqrt(2 * 3 * Math.max(0, st - 0.2))); } }, X = this.G.npcs.cross;
    if (c.turn) { const t = c.turn.to; see(X.get(t.e), t.e, t.dir, t.s - (1 - c.turn.u) * c.turn.len); } else see(X.get(c.e), c.e, c.dir, c.s); return v;
  }
  // find a free place at the kerb
  tryPark(c, P) {
    const v = c.v, e = c.e, G = this.G; if (v.type === 'bus' || v.isTaxiStand || e.c < 4 || lanes(e) > 1 || e.link || e.rb || !e.one && e.w < 5.9 || c.lane !== lanes(e) - 1 || c.speed < 3) return; const s = c.s + 13 + c.speed * 1.5; if (s > e.len - 13 || c.s < 2) return; let busy = 0; for (const o of this.cars) if (o.stop) busy++; if (busy > 4) return;
    const off = e.w / 2 - v.spec.w / 2 - 0.2 - lateral(e, c.lane); if (off < 0.15) return; const q = along(e, c.dir, s), o = lateral(e, c.lane) + off, x = q.x - q.fz * o, z = q.z + q.fx * o; if (Math.hypot(x - P.x, z - P.z) > 150 || G.vehicles.list.some(b => b !== v && Math.hypot(b.pos.x - x, b.pos.z - z) < 8.5)) return; c.stop = { s, off, ph: 'pull', t: 0 };
  }
  parking(c, dt, P) { // returns the speed this car may drive
    const k = c.stop, v = c.v, G = this.G, N = G.npcs, d = k.s - c.s; k.t += dt;
    if (k.ph === 'pull') { if (d < 15) c.offT = k.off; if (d < 0.5 && c.speed < 0.35) { k.ph = 'parked'; k.t = 0; } if (d < -3 || k.t > 25) { c.stop = null; c.offT = 0; } return Math.max(d > 0.4 ? 0.7 : 0, Math.sqrt(2 * 2.1 * Math.max(0, d - 0.3))); }
    if (k.ph === 'parked') { if (k.t > 1.1) { const n = N.fromCar(c); k.ph = n ? 'away' : 'in'; k.n = n; k.t = 0; if (n && v.driver) v.driver.visible = false; } return 0; }
    if (k.ph === 'away') { if (c.back) { c.back = false; k.ph = 'in'; k.t = 0; } else if (!N.list.includes(k.n) && Math.hypot(v.pos.x - P.x, v.pos.z - P.z) > 60) { k.ph = 'in'; k.t = 0; } return 0; }
    if (k.ph === 'in') { if (v.driver) v.driver.visible = true; if (k.t > 1.6) { k.ph = 'leave'; k.t = 0; } return 0; }
    const clear = !this.cars.some(o => o !== c && o.e === c.e && o.dir === c.dir && !o.stop && o.s > c.s - (k.t > 12 ? 5 : 8) - o.speed * 3 && o.s < c.s + 8) && !(G.player.vehicle && Math.hypot(G.player.vehicle.pos.x - v.pos.x, G.player.vehicle.pos.z - v.pos.z) < 14); if (!clear) { c.offT = k.off; return 0; } c.stop = null; c.offT = 0; c.parkT = 60; c.sig = 3; return 5;
  }
  update(dt) {
    const G = this.G, W = G.world, P = G.player.vehicle ? G.player.vehicle.pos : G.player.pos; if (G.mode === 'inside') return; this.t += dt; this.poolT -= dt; const want = G.state.settings.traffic ?? this.target; if (this.cars.length < want && this.t > 0.22) { this.t = 0; this.spawnCar(P); }
    for (let k = this.cars.length - 1; k >= 0; k--) { const c = this.cars[k], d = Math.hypot(c.v.pos.x - P.x, c.v.pos.z - P.z); if (d > 440 || c.gone || c.v.damage >= 100 || !W.edges.has(c.e) || (c.jam > 45 && d > 60 && !c.stop)) { if (c.stop?.n && G.npcs.list.includes(c.stop.n)) c.stop.n.car = null; G.vehicles.remove(c.v); this.cars.splice(k, 1); } }
    const T = Props.clock();
    for (const c of this.cars) {
      const v = c.v, e = c.e, node = W.nodes.get(c.dir > 0 ? e.b : e.a), R = this.junction(node), end = e.len - Math.min(R, e.len * 0.45), left = end - c.s; let target = SPEED[e.c] * c.mood * (e.link ? 0.65 : 1) * (e.rb ? 0.7 : 1) * (1 - G.env.rain * 0.2 - G.env.sand * 0.35);
      if (c.turn) { if (c.turn.sharp > 0.3) target = Math.min(target, 6.2); else target = Math.min(target, 15); }
      else { if (!c.stop && (c.parkT = (c.parkT || 0) - dt) < 0 && left > 30 && Math.random() < dt * 0.14 && G.env.rain < 0.4) this.tryPark(c, P); if (!c.next && left < 70) c.next = this.choose(c) || { none: 1 }; if (c.next && !c.next.none) { const q = c.next, dot = q.f.fx * q.g.fx + q.f.fz * q.g.fz, vt = dot > 0.85 ? 99 : 6; target = Math.min(target, Math.sqrt(vt * vt + 2 * 2.6 * Math.max(0, left))); if (q.e.rb && !e.rb && left < 12 && this.cars.some(o => o !== c && o.e.rb && Math.hypot(o.v.pos.x - node.x, o.v.pos.z - node.z) < 15)) target = Math.min(target, Math.max(0, left - 2)); }
        if (node && node.sig && node.es.length > 2) { const st = end - 3.5 - c.s; if (st > -1 && st < 60) { const q = along(e, c.dir, e.len - 8), l = Props.lightState(Math.abs(q.fz) > Math.abs(q.fx) ? 0 : 1, T); if (l === 'R' || (l === 'Y' && st > c.speed * 1.2)) target = Math.min(target, Math.sqrt(2 * 3 * Math.max(0, st - 0.4))); } } }
      if (c.stop) target = Math.min(target, this.parking(c, dt, P)); target = Math.min(target, this.giveWay(c, v.spec.len / 2)); if (c.offT && !c.stop) { const rem = Math.abs(c.offT - (c.off || 0)); target = Math.min(target, rem > 0.15 && c.gap < rem * 3.4 + 1.5 ? 1.8 : 6.5); }
      const look = 7 + c.speed * 1.9, ob = this.obstacleAhead(c, look); if (ob < look && !(c.stop && c.stop.ph !== 'pull' && c.stop.ph !== 'leave')) target = Math.min(target, Math.max(0, (ob - 2.6) * 0.8)); if (c.stunned > 0) { c.stunned -= dt; target = 0; }
      if (target < 0.5 && ob < 5 && !c.stop) { c.wait += dt; if (c.wait > 4 && Math.random() < dt * 0.3) G.audio.horn(v.pos, 0.4); } else c.wait = 0; c.jam = c.speed < 0.3 ? (c.jam || 0) + dt : 0;
      const a = clamp(target - c.speed, -7.5 * dt, 2.6 * dt); c.acc = a / Math.max(dt, 1e-3); c.speed = Math.max(0, c.speed + a); v.speed = c.speed; v.braking = c.acc < -1 || (c.speed < 0.4 && target < 0.4) ? 1 : 0; v.signal = c.next && !c.next.none && left < 35 || c.turn ? Math.sign(((c.turn && c.turn.cr) ?? (c.next ? c.next.f.fx * c.next.g.fz - c.next.f.fz * c.next.g.fx : 0)) * 10 | 0) : 0; if (c.stop) v.signal = c.stop.ph === 'pull' ? 1 : c.stop.ph === 'leave' ? -1 : 0; else if (c.sig > 0) { c.sig -= dt; v.signal = -1; } const ds = c.speed * dt, go = clamp((c.turn ? 0 : c.offT || 0) - (c.off || 0), -1, 1) * Math.min(1.7, (c.offT && c.jam > 1.5 ? Math.max(0.9, c.speed) : c.speed) * (c.speed < 4 ? 0.42 : 0.28)); c.offV = go; c.off = (c.off || 0) + go * dt;
      if (c.turn) { c.turn.u += ds / c.turn.len; if (c.turn.u >= 1) { const t = c.turn.to; c.e = t.e; c.dir = t.dir; c.lane = t.lane; c.s = t.s + (c.turn.u - 1) * c.turn.len; c.turn = null; } }
      else { c.s += ds; if (c.s >= end) { if (c.next && !c.next.none) { const cr = c.next.f.fx * c.next.g.fz - c.next.f.fz * c.next.g.fx; if (this.startTurn(c, this.junction(node))) c.turn.cr = Math.abs(cr) > 0.35 ? cr : 0; else c.gone = true; } else if (e.one || Math.hypot(v.pos.x - P.x, v.pos.z - P.z) > 120) c.gone = true; else { c.dir *= -1; c.s = e.len - end + 1; c.speed = 1; c.next = null; } } }
      this.place(c, dt);
    }
  }
  clear() { for (const c of this.cars) this.G.vehicles.remove(c.v); this.cars.length = 0; }
}
