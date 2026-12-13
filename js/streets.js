// What makes a street look lived in: green strips and hedges, street trees, bins, signs, power boxes,
// garden walls with gates around the villas, paving around buildings, and direction signs over the main roads.
import * as THREE from 'three';
import { clamp, lerp, mulberry32 } from './util.js';

const h1 = (a, b = 0) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

// outward corner directions of a closed footprint
function corners(p) {
  const n = p.length, N = [], o = []; for (let k = 0; k < n; k++) { const a = p[k], b = p[(k + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; N.push([(b[1] - a[1]) / l, -(b[0] - a[0]) / l]); }
  for (let k = 0; k < n; k++) { const a = N[(k + n - 1) % n], b = N[k]; let x = a[0] + b[0], z = a[1] + b[1]; const l = Math.hypot(x, z); if (l < 0.2) { o.push(b); continue; } x /= l; z /= l; const c = Math.max(0.5, x * b[0] + z * b[1]); o.push([x / c, z / c]); } return o;
}
// soft dark edge on the ground where a building stands
export function groundShade(A, p, h) {
  const N = corners(p), r = clamp(1 + h * 0.12, 1.4, 3.4), y = 0.075, dark = h > 25 ? 0.5 : 0.58, n = p.length;
  for (let k = 0; k < n; k++) { const j = (k + 1) % n, a = p[k], b = p[j]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.4) continue; const a2 = [a[0] + N[k][0] * r, a[1] + N[k][1] * r], b2 = [b[0] + N[j][0] * r, b[1] + N[j][1] * r], am = [a[0] + N[k][0] * r * 0.35, a[1] + N[k][1] * r * 0.35], bm = [b[0] + N[j][0] * r * 0.35, b[1] + N[j][1] * r * 0.35];
    const v = (q, s) => A.v(q[0], y, q[1], 0, 1, 0, 0, 0, [s, s * 1.0 + (1 - s) * 0.02, s + (1 - s) * 0.05]), m = lerp(dark, 1, 0.62); for (const [c, d, e, f, s, t] of [[a, b, bm, am, dark, m], [am, bm, b2, a2, m, 1]]) { v(c, s); v(e, t); v(d, s); v(c, s); v(f, t); v(e, t); v(c, s); v(d, s); v(e, t); v(c, s); v(e, t); v(f, t); } }
}
// paving around shops, offices and flats
export function apron(A, p, w) {
  const N = corners(p), n = p.length, c = [0.96, 0.95, 0.93]; for (let k = 0; k < n; k++) { const j = (k + 1) % n, a = p[k], b = p[j], a2 = [a[0] + N[k][0] * w, a[1] + N[k][1] * w], b2 = [b[0] + N[j][0] * w, b[1] + N[j][1] * w]; A.flatTri(a, b, b2, 0.027, c); A.flatTri(a, b2, a2, 0.027, c); }
}

const WALLS = [[1, 0.96, 0.88], [0.95, 0.88, 0.76], [1, 0.99, 0.96], [0.88, 0.8, 0.68]], FLOWER = ['#ff6fae', '#ff9ec7', '#ffffff', '#f6d1ff', '#ffb45e'];
// garden wall, gate, paving and planting around a villa
export function yard(W, t, b, p, { A, X, occ, ox, oz, trees, palms, bushes }) {
  const sd = b[2], r = k => h1(sd, k + 300); let L = 0, dx = 1, dz = 0, cx = 0, cz = 0; for (let k = 0; k < p.length; k++) { const a = p[k], c = p[(k + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > L) { L = l; dx = (c[0] - a[0]) / l; dz = (c[1] - a[1]) / l; } cx += a[0]; cz += a[1]; } cx /= p.length; cz /= p.length;
  if (W.pois.some(q => Math.abs(q.x - cx - ox) < 30 && Math.abs(q.z - cz - oz) < 30)) return;
  let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const q of p) { const u = (q[0] - cx) * dx + (q[1] - cz) * dz, v = -(q[0] - cx) * dz + (q[1] - cz) * dx; a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
  if (a1 - a0 > 46 || b1 - b0 > 46 || a1 - a0 < 6 || b1 - b0 < 5) return; const P = (u, v) => [cx + dx * u - dz * v, cz + dz * u + dx * v], S = [[a1, 1, 0], [b1, 0, 1], [a0, -1, 0], [b0, 0, -1]], off = [], road = [];
  for (const [d, su, sv] of S) { // how far the plot can reach on this side
    let free = 5.5, rd = 99; for (let k = 0; k <= 4; k++) { const s = su ? lerp(b0, b1, k / 4) : lerp(a0, a1, k / 4); for (let m = 0.8; m < 11; m += 0.5) { const q = su ? P(d + su * m, s) : P(s, d + sv * m), o = occ(q[0], q[1]); if (o === 1 && m > 1) { free = Math.min(free, m / 2 - 0.15); break; } if (o === 2) { free = Math.min(free, m - 1.9); rd = Math.min(rd, m); break; } } } off.push(free); road.push(rd); }
  const lim = off.map(v => Math.max(0, v)), U1 = a1 + lim[0], V1 = b1 + lim[1], U0 = a0 - lim[2], V0 = b0 - lim[3], C = [[U1, V0], [U1, V1], [U0, V1], [U0, V0]], side = [[0, 1], [1, 2], [2, 3], [3, 0]], col = WALLS[sd % 4], hgt = 1.9 + r(1) * 0.7; let gate = road.indexOf(Math.min(...road)), way = null; if (road[gate] > 50) gate = off.indexOf(Math.max(...off));
  A('walk').flatTri(P(...C[0]), P(...C[1]), P(...C[2]), 0.022, [1.02, 0.98, 0.92]); A('walk').flatTri(P(...C[0]), P(...C[2]), P(...C[3]), 0.022, [1.02, 0.98, 0.92]);
  const seg = (q, s) => { const l = Math.hypot(s[0] - q[0], s[1] - q[1]); if (l < 0.6) return; const x = (q[0] + s[0]) / 2, z = (q[1] + s[1]) / 2, rot = Math.atan2(-(s[1] - q[1]), s[0] - q[0]); A('trim').box(x, 0, z, l, hgt, 0.2, rot, col); X('trim').box(x, hgt, z, l + 0.1, 0.1, 0.34, rot, col.map(v => v * 0.88)); const n = Math.round(l / 4); for (let k = 0; k <= n; k++) { const e = [lerp(q[0], s[0], k / n), lerp(q[1], s[1], k / n)]; if (n) X('trim').box(e[0], 0, e[1], 0.42, hgt + 0.2, 0.42, rot, col.map(v => v * 0.95)); } t.col.seg(q[0] + ox, q[1] + oz, s[0] + ox, s[1] + oz, 0.16, hgt); };
  side.forEach(([i, j], k) => { if (lim[k] < 0.7) return; const q = P(...C[i]), s = P(...C[j]), l = Math.hypot(s[0] - q[0], s[1] - q[1]), m = u => [lerp(q[0], s[0], u / l), lerp(q[1], s[1], u / l)];
    if (k === gate && l > 8) { const g = l * (0.3 + r(2) * 0.25), w = 4.2; seg(q, m(g)); seg(m(g + w), s); const rot = Math.atan2(-(s[1] - q[1]), s[0] - q[0]); { const c = m(g + w / 2), su = S[k][1], sv = S[k][2]; way = { x: c[0], z: c[1], nx: dx * su - dz * sv, nz: dz * su + dx * sv }; } for (const u of [g, g + w]) { const e = m(u); A('trim').box(e[0], 0, e[1], 0.6, hgt + 0.7, 0.6, rot, col); X('trim').box(e[0], hgt + 0.7, e[1], 0.76, 0.14, 0.76, rot, col.map(v => v * 0.86)); }
      const e = m(g - 1.9); if (g > 4.4) X('steel').box(e[0], 0.15, e[1] , 3.6, hgt - 0.2, 0.32, rot, sd % 3 ? [0.22, 0.2, 0.18] : [0.42, 0.28, 0.16]); // sliding gate, standing open
    } else seg(q, s);
    const inx = k === 0 ? -1 : k === 2 ? 1 : 0, inz = k === 1 ? -1 : k === 3 ? 1 : 0; if (lim[k] > 1.6) for (let u = 1.2; u < l - 1; u += 1.7 + r(k + u) * 1.6) { if (r(u * 3 + k) < 0.45 && !(k === gate && u > l * 0.2 && u < l * 0.85)) { const bs = 0.7 + r(u) * 0.55, bo = 0.2 + bs * 0.85, [cu, cv] = [lerp(C[i][0], C[j][0], u / l) + inx * bo, lerp(C[i][1], C[j][1], u / l) + inz * bo], e = P(cu, cv), fl = r(u * 7) < 0.4; bushes.push({ x: e[0] + ox, z: e[1] + oz, s: bs, c: fl ? FLOWER[sd % 5] : null }); } } });
  for (const [u, v, k] of [[U1 - 1.5, V1 - 1.5, 4], [U0 + 1.5, V0 + 1.5, 5], [U1 - 1.5, V0 + 1.5, 6]]) if (r(k) < 0.62 && lim[0] + lim[1] + lim[2] + lim[3] > 8) { const e = P(u, v); if (!occ(e[0], e[1])) (r(k + 9) < 0.55 ? palms : trees).push({ x: e[0] + ox, z: e[1] + oz, s: 0.5 + r(k + 5) * 0.3 }); }
  return way ? { gate: way } : lim[gate] < 0.7 ? null : { closed: true };
}

// pavement life along a street
export function dressStreet(t, e, { A, X, p, at, ox, oz, occ, urban, trees, palms, bushes, furn, strip, wall, f }) {
  const c = e.c, w = e.w, L = e.len; if (c > 5 || L < 24) return; const nm = e.name + 1, sw = c === 5 ? 1.7 : c < 1 ? 0 : 2.8, a = f & 64 || f & 16 ? 15 : 6, b = L - (f & 128 || f & 32 ? 15 : 6), free = (x, z, r = 1) => !occ(x, z) && !occ(x + r, z) && !occ(x - r, z) && !occ(x, z + r) && !occ(x, z - r);
  const pt = (s, side, o) => { const q = at(p, e.s, s); return { x: q.x - q.dz * side * (w / 2 + o), z: q.z + q.dx * side * (w / 2 + o), rot: Math.atan2(q.dz * side, -q.dx * side), dx: q.dx, dz: q.dz }; };
  // main roads: grass strip with a clipped hedge behind the pavement
  if (c < 4 && urban) for (const side of [1, -1]) { if (e.med?.[side]) continue; let run = null; const flush = s => { if (run !== null && s - run > 9) { const q = []; for (let k = run; k < s; k += 8) q.push(at(p, e.s, k)); q.push(at(p, e.s, s)); const line = q.map(v => [v.x, v.z]), o = w / 2 + sw + 0.1; strip(A('grass'), line, side * o, side * (o + 2.5), 0.03, [1, 1, 1]); if (h1(nm, 11) > 0.35) { for (const d of [1, -1]) wall(X('hedge'), line, side * (o + 1.6 + d * 0.35), 0, 0.75, [1, 1, 1], d * side > 0 ? 1 : -1); strip(X('hedge'), line, side * (o + 1.25), side * (o + 1.95), 0.75, [1.15, 1.15, 1.1]); } } run = null; };
    for (let s = a; s < b; s += 4) { const q = pt(s, side, sw + 1.4), g = free(q.x, q.z, 2); if (g && run === null) run = s; if (!g) flush(s - 4); } flush(b); }
  if (!urban) return;
  // trees in the pavement of smaller streets
  if (c >= 3 && h1(nm, 13) > 0.3) for (let s = a + 4, k = 0; s < b; s += 11 + h1(nm, 2) * 5, k++) { const side = c === 5 ? (h1(nm, 17) > 0.5 ? 1 : -1) : k % 2 ? 1 : -1, q = pt(s, side, sw + (c === 5 ? 0.5 : -0.5)); if (free(q.x, q.z, 1.4)) (h1(nm, 19) > 0.75 ? palms : trees).push({ x: q.x + ox, z: q.z + oz, s: 0.6 + h1(s, nm) * 0.3 }); }
  const kinds = c === 5 ? ['bin', 'box', 'sign', 'park'] : ['bin', 'sign', 'bench', 'box', 'hydrant', 'park', 'bin']; for (let s = a + 2 + h1(e.a, 4) * 18, k = 0; s < b; s += 24 + h1(s, e.b) * 22, k++) { const side = h1(s, 3) > 0.5 ? 1 : -1, kd = kinds[Math.floor(h1(s, e.a) * kinds.length)], q = pt(s, side, kd === 'sign' || kd === 'park' ? 0.6 : Math.max(0.9, sw - 0.5)); if (free(q.x, q.z, 0.8)) furn.push({ k: kd, x: q.x + ox, z: q.z + oz, rot: kd === 'sign' || kd === 'park' ? Math.atan2(-q.dx * side, -q.dz * side) : q.rot }); }
  void bushes; void t;
}

// the strip between two carriageways: 0 = none, otherwise the free width to the next road
export function medianGap(p, e, at, occ, side) {
  let n = 0, gap = 99; for (const k of [0.15, 0.3, 0.5, 0.7, 0.85]) { const q = at(p, e.s, e.len * k); for (let m = 1.6; m < 16; m += 0.7) { const o = e.w / 2 + m, v = occ(q.x - q.dz * side * o, q.z + q.dx * side * o); if (v === 1) break; if (v === 2) { n++; gap = Math.min(gap, m); break; } } } return n >= 4 ? Math.max(0.6, gap - 0.5) : 0;
}

// blue direction signs (Arabic and English) with real directions and distances
const DEST = [['Al Dafna', 'الدفنة', 'wb0'], ['Corniche', 'الكورنيش', 'cor2'], ['Souq Waqif', 'سوق واقف', 'souqc'], ['Msheireb', 'مشيرب', 'msheireb'], ['Al Waab', 'الوعب', 'waab'], ['Lusail', 'لوسيل', 'lus3'], ['The Pearl', 'اللؤلؤة', 'pearl'], ['Katara', 'كتارا', 'katara'], ['Aspire Zone', 'أسباير زون', 'aspire'], ['Education City', 'المدينة التعليمية', 'educity'], ['Old Airport', 'المطار القديم', [2057, 4111]], ['Al Sadd', 'السد', [-3346, 185]], ['Al Hilal', 'الهلال', [1307, 3016]]];
export function roadSign(W, t, e, { p, at, ox, oz, X, occ }) {
  t.signs ||= []; t.extra ||= []; if (t.signs.length >= 2 || h1(e.a, e.b) < 0.45) return; let s = 0; const ok = k => { const q = at(p, e.s, e.len * k), o = e.w / 2 + 1.1, x = q.x - q.dz * o, z = q.z + q.dx * o; return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => !occ(x + a * 0.8, z + b * 0.8)); }; for (const k of [0.45, 0.6, 0.3, 0.72]) if (!s && ok(k)) s = e.len * k; if (!s) return; const q = at(p, e.s, s), hd = Math.atan2(q.dx, q.dz), x = q.x + ox, z = q.z + oz, pick = {};
  for (const d of DEST) { const a = Array.isArray(d[2]) ? { x: d[2][0], z: d[2][1] } : W.D.at[d[2]], dist = Math.hypot(a.x - x, a.z - z); if (dist < 900) continue; let g = Math.atan2(a.x - x, a.z - z) - hd; g = Math.atan2(Math.sin(g), Math.cos(g)); const way = Math.abs(g) < 0.6 ? 'up' : Math.abs(g) > 2.4 ? null : g > 0 ? 'left' : 'right'; if (way && (!pick[way] || dist < pick[way][1])) pick[way] = [d, dist]; }
  const rows = ['up', 'left', 'right'].filter(k => pick[k]); if (!rows.length) return; const c = document.createElement('canvas'); c.width = 512; c.height = 96 * rows.length + 16; const g = c.getContext('2d'); g.fillStyle = '#0b4ea2'; g.fillRect(0, 0, 512, c.height); g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(6, 6, 500, c.height - 12);
  rows.forEach((k, i) => { const [d, m] = pick[k], y = 8 + i * 96; if (i) g.fillRect(8, y, 496, 1), g.beginPath(), g.moveTo(14, y), g.lineTo(498, y), g.lineWidth = 2, g.stroke(); g.save(); g.translate(k === 'right' ? 462 : 50, y + 48); g.rotate(k === 'up' ? 0 : k === 'left' ? -Math.PI / 2 : Math.PI / 2); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -30); g.lineTo(22, -4); g.lineTo(7, -4); g.lineTo(7, 28); g.lineTo(-7, 28); g.lineTo(-7, -4); g.lineTo(-22, -4); g.fill(); g.restore(); const x0 = k === 'right' ? 226 : 276; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 38px "Segoe UI", Tahoma, Arial'; g.fillText(d[1], x0, y + 28); g.font = '600 30px "Segoe UI", Arial'; g.fillText(`${d[0]}  ${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km`, x0, y + 68); g.fillStyle = '#0b4ea2'; });
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; const w = 5.2, h = w * c.height / 512, m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.45, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.12 })), rx = -q.dz, rz = q.dx, o = e.w / 2 + 1.1, y = 6.1 + h / 2, rot = Math.atan2(-q.dx, -q.dz);
  m.position.set(x + rx * (o - 3.4) - q.dx * 0.14, y, z + rz * (o - 3.4) - q.dz * 0.14); m.rotation.y = rot; t.extra.push(m); t.signs.push({ dispose() { tx.dispose(); m.material.dispose(); } }); const G = [0.62, 0.65, 0.68]; X('steel').box(q.x + rx * o, 0, q.z + rz * o, 0.32, y + h / 2, 0.32, rot, G); for (const k of [-0.3, 0.3]) X('steel').box(q.x + rx * (o - 3), y + h * k, q.z + rz * (o - 3), 6, 0.16, 0.12, rot, G); X('steel').box(q.x + rx * (o - 3.4), y - h / 2 - 0.05, q.z + rz * (o - 3.4), w + 0.12, h + 0.1, 0.06, rot, [0.4, 0.42, 0.45]); t.col.circle(x + rx * o, z + rz * o, 0.3, 8); void mulberry32;
}
