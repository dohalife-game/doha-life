// Walking routes on the real street network: pavements, street corners, zebra crossings and traffic signals for people
import { along } from './traffic.js';
import { TileProps } from './props.js';

const OK = e => e.c > 1 && e.c < 6 && e.a !== e.b && e.len > 2, sgn = v => v < 0 ? -1 : 1;
// a point on the pavement: side +1 is right of the street's own direction
export function sidePt(e, side, s, lat = 0) { const q = along(e, 1, s), o = side * (e.w / 2 + (e.c === 5 ? 1 : 1.6) + lat); return { x: q.x - q.fz * o, z: q.z + q.fx * o }; }

// how much of this pavement is blocked by another carriageway or a building (0..1)
export function blocked(W, e, side) {
  const c = e.walk ||= {}; if (c[side] !== undefined) return c[side]; let n = 0, b = 0; const L = e.len, a = Math.min(12, L * 0.3); for (let s = a; s <= L - a + 0.01; s += Math.max(3, (L - 2 * a) / 9 || 3)) { n++; const p = sidePt(e, side, s), r = W.roadAt(p.x, p.z, 0.2); if (r && r.e !== e && r.e.c < 6 || !W.isLand(p.x, p.z) || W.insideWall(p.x, p.z)) b++; } return c[side] = n ? b / n : 0;
}
// closest walkable street to a point
export function snap(W, x, z, maxD = 60) {
  let best = null, bd = maxD; const R = Math.ceil(maxD / 40), ci = Math.floor(x / 40), cj = Math.floor(z / 40);
  for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const c = W.roadGrid.get((ci + i) * 65536 + cj + j); if (c) for (const g of c) { if (!OK(g.e)) continue; const t = Math.max(0, Math.min(1, ((x - g.ax) * g.dx + (z - g.az) * g.dz) / g.l2)), px = g.ax + g.dx * t, pz = g.az + g.dz * t, d = Math.hypot(x - px, z - pz) - g.e.w / 2; if (d < bd) { bd = d; best = { g, t, px, pz }; } } }
  if (!best) return null; const { g, t, px, pz } = best, e = g.e; let k = 1; while (k < e.p.length - 1 && (e.p[k - 1].x !== g.ax || e.p[k - 1].z !== g.az)) k++;
  return { e, side: sgn((x - px) * -g.dz + (z - pz) * g.dx), s: e.s[k - 1] + t * (e.s[k] - e.s[k - 1]), d: bd };
}

const offs = e => e.c === 6 ? e.w / 2 + 0.4 : e.w / 2 + (e.c === 5 ? 1 : 1.6);
// streets around a junction, sorted by angle; corner k lies between street k and k+1 and is where their two pavements meet
function order(n) {
  if (n.ord && n.ordN === n.es.length && n.ord.every(q => n.es.includes(q.e))) return n.ord; n.ordN = n.es.length;
  const o = n.ord = n.es.map(e => { const q = along(e, e.a === n.id ? 1 : -1, Math.min(6, e.len / 2)); return { e, a: Math.atan2(q.z - n.z, q.x - n.x), r: 0, l: 0 }; }).sort((p, q) => p.a - q.a), m = o.length;
  for (let k = 0; k < m; k++) { const A = o[k], B = o[(k + 1) % m]; if (A === B) break; let th = B.a - A.a; if (th <= 0) th += 6.2832; const oa = offs(A.e), ob = offs(B.e), s = Math.sin(th), far = e => Math.min(26, e.len * 0.48); if (th < 2.75) { A.r = Math.max(0, Math.min(far(A.e), (ob + oa * Math.cos(th)) / Math.max(s, 0.08))); B.l = Math.max(0, Math.min(far(B.e), (oa + ob * Math.cos(th)) / Math.max(s, 0.08))); } }
  return o; // r and l: distance from the junction to the corner on the right and left pavement (seen from the junction)
}
const sg = (e, n) => n.sig && (e.a === n.id ? e.sa : e.sb) && e.len > 26;
const hard = (e, n) => e.c === 6 ? 1 : e.w * (sg(e, n) ? 1.2 : 1.7) + (e.c < 3 && !sg(e, n) ? 400 : 0);

// shortest way between two snapped points -> list of {x, z, cross?: {e, s, sig}}
export function route(W, a, b, lat = 0) {
  if (!a || !b || !W.edges.has(a.e) || !W.edges.has(b.e)) return null;
  if (a.e === b.e && (a.side === b.side || a.e.c > 3)) return compile(W, a, b, [a.e], [], lat);
  const bx = along(b.e, 1, b.s), open = [], done = new Map(), h = n => Math.hypot(n.x - bx.x, n.z - bx.z), put = (id, g, e, from) => { const n = W.nodes.get(id); if (!n) return; const o = done.get(id); if (o && o.g <= g) return; const q = { n, g, e, from, f: g + h(n) }; done.set(id, q); let k = open.length; while (k > 0 && open[k - 1].f < q.f) k--; open.splice(k, 0, q); };
  put(a.e.a, a.s, a.e, null); put(a.e.b, a.e.len - a.s, a.e, null); let end = null, left = 700;
  while (open.length && left-- > 0) { const q = open.pop(); if (done.get(q.n.id) !== q) continue; if (end && q.f >= end.g) break; if (q.n.id === b.e.a || q.n.id === b.e.b) { const g = q.g + (q.n.id === b.e.a ? b.s : b.e.len - b.s); if (!end || g < end.g) end = { g, q }; } for (const e of q.n.es) if (e !== q.e && OK(e)) { const bl = Math.min(blocked(W, e, 1), blocked(W, e, -1)); put(e.a === q.n.id ? e.b : e.a, q.g + e.len * ((e.c < 4 ? 1.15 : 1) + bl * 8) + 4, e, q); } }
  if (!end) return null; const edges = [b.e], nodes = []; for (let q = end.q; q; q = q.from) { edges.unshift(q.e); nodes.unshift(q.n); } return compile(W, a, b, edges, nodes, lat);
}
function compile(W, a, b, edges, nodes, lat) {
  const pts = []; let side = a.side, s = a.s; const add = (p, cross) => { const l = pts[pts.length - 1]; if (!cross && l && Math.hypot(l.x - p.x, l.z - p.z) < 0.5) return; if (cross) p.cross = cross; pts.push(p); };
  const leg = (e, s1) => { add(sidePt(e, side, s, lat)); const up = s1 > s; for (let k = up ? 1 : e.s.length - 2; k > 0 && k < e.s.length - 1; k += up ? 1 : -1) if (up ? e.s[k] > s + 0.5 && e.s[k] < s1 - 0.5 : e.s[k] < s - 0.5 && e.s[k] > s1 + 0.5) add(sidePt(e, side, e.s[k], lat)); add(sidePt(e, side, s1, lat)); s = s1; };
  const cross = (e, from, at, sig) => { add(sidePt(e, from, at)); add(sidePt(e, -from, at), e.c === 6 ? null : { e, s: at, sig }); };
  for (let k = 0; k < edges.length; k++) {
    const e = edges[k]; if (k === edges.length - 1) { leg(e, b.s); if (side !== b.side) { cross(e, side, s, false); side = b.side; } break; }
    const n = nodes[k], nx = edges[k + 1], out = e.a === n.id, o = order(n), m = o.length, i = o.findIndex(q => q.e === e), j = o.findIndex(q => q.e === nx), tr = (out ? side : -side) > 0 ? o[i].r : o[i].l; leg(e, out ? Math.min(tr, s) : Math.max(e.len - tr, s));
    const mod = v => (v % m + m) % m, from = mod((out ? side : -side) > 0 ? i : i - 1), nOut = nx.a === n.id; let best = null;
    for (const so of [1, -1]) { const to = mod(so > 0 ? j : j - 1), abs = nOut ? so : -so; let pen = (nx.med?.[abs] ? 40 : 0) + blocked(W, nx, abs) * Math.min(400, 60 + nx.len * 4) + (nx.rb && abs < 0 ? 300 : 0); if (k === edges.length - 2 && abs !== b.side) pen += nx.w * 2 + 10 + (nx.c < 4 ? 300 : 0);
      for (const d of [1, -1]) { let c = from, cost = pen; const list = []; while (c !== to && list.length < m) { const x = o[d > 0 ? mod(c + 1) : c]; list.push(x); cost += hard(x.e, n); c = mod(c + d); } if (!best || cost < best.cost) best = { cost, list, d, abs }; } }
    for (const X of best.list) { const x = X.e, xo = x.a === n.id, z = sg(x, n) ? 8.5 : Math.min(x.len * 0.5, Math.max(X.l, X.r) + 0.3), at = xo ? z : x.len - z, l = best.d > 0 ? -1 : 1; cross(x, xo ? l : -l, at, sg(x, n)); }
    side = best.abs; const t2 = (nOut ? side : -side) > 0 ? o[j].r : o[j].l; s = nOut ? t2 : nx.len - t2;
  }
  // anything that still touches a road becomes a proper crossing; a way along the carriageway is refused
  let sum = 0; for (let k = 1; k < pts.length; k++) { const p = pts[k], q = pts[k - 1]; if (p.cross) continue; const L = Math.hypot(p.x - q.x, p.z - q.z); let on = 0, hit = null; for (let d = 0.4; d < L; d += 0.8) { const r = W.roadAt(q.x + (p.x - q.x) * d / L, q.z + (p.z - q.z) * d / L); if (r && r.e.c < 6) { on += 0.8; hit ||= r; } } sum += on; if (sum > 13) return null; if (on > 1.5) { const e = hit.e; let i = 1; while (i < e.p.length - 1 && (e.p[i - 1].x !== hit.ax || e.p[i - 1].z !== hit.az)) i++; const u = Math.max(0, Math.min(1, ((q.x + p.x) / 2 - hit.ax) * hit.dx / hit.l2 + ((q.z + p.z) / 2 - hit.az) * hit.dz / hit.l2)); p.cross = { e, s: e.s[i - 1] + u * (e.s[i] - e.s[i - 1]), sig: false }; } }
  return pts;
}

// may people cross now? cars have red for long enough, or there is a real gap
export function greenToWalk(e, at, sig, need) { if (!sig) return null; const q = along(e, 1, at), ax = Math.abs(q.fz) > Math.abs(q.fx) ? 0 : 1, t = TileProps.clock(), a = ax === 0 ? t % 50 : (t + 25) % 50; return a > 23.6 && 50 - a > need; }

// doors of real buildings and places in the loaded tiles
export function doors(W, x, z, r, kinds) { const o = []; for (const t of W.tiles.values()) if (t.done && t.doors && Math.abs(t.cx - x) < 200 + r && Math.abs(t.cz - z) < 200 + r) for (const d of t.doors) if ((!kinds || kinds.includes(d.kind)) && Math.hypot(d.x - x, d.z - z) < r) o.push(d); return o; }
