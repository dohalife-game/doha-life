// AI traffic on the real road network: one-way streets, lanes, roundabouts, mapped traffic signals, following distance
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
  posOf(c) { const q = along(c.e, c.dir, c.s), o = lateral(c.e, c.lane); return { x: q.x - q.fz * o, z: q.z + q.fx * o, fx: q.fx, fz: q.fz }; }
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
    const v = c.v; let x, z, h; if (c.turn) { const t = c.turn, u = t.u, i = 1 - u, a = i * i * i, b = 3 * i * i * u, q = 3 * i * u * u, d = u * u * u; x = a * t.p0.x + b * t.c0.x + q * t.c1.x + d * t.p1.x; z = a * t.p0.z + b * t.c0.z + q * t.c1.z + d * t.p1.z; const da = 3 * i * i, db = 6 * i * u, dd = 3 * u * u; h = Math.atan2(da * (t.c0.x - t.p0.x) + db * (t.c1.x - t.c0.x) + dd * (t.p1.x - t.c1.x), da * (t.c0.z - t.p0.z) + db * (t.c1.z - t.c0.z) + dd * (t.p1.z - t.c1.z)); } else { const p = this.posOf(c); x = p.x; z = p.z; h = Math.atan2(p.fx, p.fz); }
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
  obstacleAhead(c, look) {
    const v = c.v, f = v.forward, half = v.spec.len / 2; let best = look; const test = (x, z, r, l = 0) => { const dx = x - v.pos.x, dz = z - v.pos.z, a = dx * f.x + dz * f.z; if (a <= 0 || a - l > best) return; if (Math.abs(dx * -f.z + dz * f.x) < r) best = Math.min(best, a - l - half); }, node = c.dir > 0 ? c.e.b : c.e.a;
    for (const o of this.cars) if (o !== c) { const g = o.v.forward, dot = g.x * f.x + g.z * f.z; if (Math.abs(dot) < 0.45 && o.e !== c.e && (o.dir > 0 ? o.e.b : o.e.a) !== node && !(o.turn && c.turn)) continue; if (dot < -0.6 && !c.turn) continue; test(o.v.pos.x, o.v.pos.z, 1.65, o.v.spec.len / 2); }
    const G = this.G, P = G.player; if (P.vehicle) test(P.vehicle.pos.x, P.vehicle.pos.z, 2, P.vehicle.spec.len / 2); else test(P.pos.x, P.pos.z, 1.6);
    for (const b of G.vehicles.list) if (!b.ai && b !== P.vehicle && Math.abs(b.pos.x - v.pos.x) < 30 && Math.abs(b.pos.z - v.pos.z) < 30) test(b.pos.x, b.pos.z, 1.5, b.spec.len / 2);
    for (const n of G.npcs.near(v.pos, look + 3)) test(n.pos.x, n.pos.z, 1.5); if (G.net) for (const r of G.net.players.values()) if (!r.vehicle && r.root.visible) test(r.pos.x, r.pos.z, 1.6); return best;
  }
  update(dt) {
    const G = this.G, W = G.world, P = G.player.vehicle ? G.player.vehicle.pos : G.player.pos; if (G.mode === 'inside') return; this.t += dt; this.poolT -= dt; const want = G.state.settings.traffic ?? this.target; if (this.cars.length < want && this.t > 0.22) { this.t = 0; this.spawnCar(P); }
    for (let k = this.cars.length - 1; k >= 0; k--) { const c = this.cars[k], d = Math.hypot(c.v.pos.x - P.x, c.v.pos.z - P.z); if (d > 440 || c.gone || c.v.damage >= 100 || !W.edges.has(c.e) || (c.jam > 45 && d > 60)) { G.vehicles.remove(c.v); this.cars.splice(k, 1); } }
    const T = G.clock.total;
    for (const c of this.cars) {
      const v = c.v, e = c.e, node = W.nodes.get(c.dir > 0 ? e.b : e.a), R = this.junction(node), end = e.len - Math.min(R, e.len * 0.45), left = end - c.s; let target = SPEED[e.c] * c.mood * (e.link ? 0.65 : 1) * (e.rb ? 0.7 : 1) * (1 - G.env.rain * 0.2 - G.env.sand * 0.35);
      if (c.turn) { if (c.turn.sharp > 0.3) target = Math.min(target, 6.2); else target = Math.min(target, 15); }
      else { if (!c.next && left < 70) c.next = this.choose(c) || { none: 1 }; if (c.next && !c.next.none) { const q = c.next, dot = q.f.fx * q.g.fx + q.f.fz * q.g.fz, vt = dot > 0.85 ? 99 : 6; target = Math.min(target, Math.sqrt(vt * vt + 2 * 2.6 * Math.max(0, left))); if (q.e.rb && !e.rb && left < 12 && this.cars.some(o => o !== c && o.e.rb && Math.hypot(o.v.pos.x - node.x, o.v.pos.z - node.z) < 15)) target = Math.min(target, Math.max(0, left - 2)); }
        if (node && node.sig && node.es.length > 2) { const st = end - 3.5 - c.s; if (st > -1 && st < 60) { const q = along(e, c.dir, e.len - 8), l = Props.lightState(Math.abs(q.fz) > Math.abs(q.fx) ? 0 : 1, T); if (l === 'R' || (l === 'Y' && st > c.speed * 1.2)) target = Math.min(target, Math.sqrt(2 * 3 * Math.max(0, st - 0.4))); } } }
      const look = 7 + c.speed * 1.9, ob = this.obstacleAhead(c, look); if (ob < look) target = Math.min(target, Math.max(0, (ob - 2.6) * 0.8)); if (c.stunned > 0) { c.stunned -= dt; target = 0; }
      if (target < 0.5 && ob < 5) { c.wait += dt; if (c.wait > 4 && Math.random() < dt * 0.3) G.audio.horn(v.pos, 0.4); } else c.wait = 0; c.jam = c.speed < 0.3 ? (c.jam || 0) + dt : 0;
      const a = clamp(target - c.speed, -7.5 * dt, 2.6 * dt); c.acc = a / Math.max(dt, 1e-3); c.speed = Math.max(0, c.speed + a); v.speed = c.speed; v.braking = c.acc < -1 || (c.speed < 0.4 && target < 0.4) ? 1 : 0; v.signal = c.next && !c.next.none && left < 35 || c.turn ? Math.sign(((c.turn && c.turn.cr) ?? (c.next ? c.next.f.fx * c.next.g.fz - c.next.f.fz * c.next.g.fx : 0)) * 10 | 0) : 0; const ds = c.speed * dt;
      if (c.turn) { c.turn.u += ds / c.turn.len; if (c.turn.u >= 1) { const t = c.turn.to; c.e = t.e; c.dir = t.dir; c.lane = t.lane; c.s = t.s + (c.turn.u - 1) * c.turn.len; c.turn = null; } }
      else { c.s += ds; if (c.s >= end) { if (c.next && !c.next.none) { const cr = c.next.f.fx * c.next.g.fz - c.next.f.fz * c.next.g.fx; if (this.startTurn(c, this.junction(node))) c.turn.cr = Math.abs(cr) > 0.35 ? cr : 0; else c.gone = true; } else if (e.one || Math.hypot(v.pos.x - P.x, v.pos.z - P.z) > 120) c.gone = true; else { c.dir *= -1; c.s = e.len - end + 1; c.speed = 1; c.next = null; } } }
      this.place(c, dt);
    }
  }
  clear() { for (const c of this.cars) this.G.vehicles.remove(c.v); this.cars.length = 0; }
}
