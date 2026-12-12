// Custom models of Doha landmarks, placed at their real coordinates (positions come from data/map/index.json)
import * as THREE from 'three';
import { mulberry32 } from './util.js';
import { BASE } from './config.js';

const L2 = pts => pts.map(p => new THREE.Vector2(p[0], p[1]));
const cyl = (n = 24, open = false) => new THREE.CylinderGeometry(1, 1, 1, n, 1, open);
const hemi = (n = 28) => new THREE.SphereGeometry(1, n, 12, 0, Math.PI * 2, 0, Math.PI / 2);

export function buildLandmarks(W) {
  const P = id => W.landmarks.find(l => l.id === id), Y = BASE;
  const put = (m, g, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, uv = null, rx = 0, rz = 0) => W.acc(m, x, z).place(g, x, y, z, ry, sx, sy, sz, uv, rx, rz);
  const box = (m, x, y, z, w, h, d, r = 0) => W.acc(m, x, z).box(x, y, z, w, h, d, r);

  { // Burj Doha: 238 m cylinder wrapped in a mashrabiya lattice, dome and spire
    const { x, z } = P('dohatower'), r = 22.5; put('glassBlue', cyl(48), x, Y + 98, z, 0, r - 0.8, 196, r - 0.8); put('lattice', cyl(56, true), x, Y + 98, z, 0, r, 196, r, [28, 39]);
    put('lattice', hemi(40), x, Y + 196, z, 0, r, 15, r, [28, 4]); put('metal', new THREE.ConeGeometry(1, 1, 10), x, Y + 224, z, 0, 0.9, 28, 0.9); put('redlight', new THREE.SphereGeometry(0.6, 8, 6), x, Y + 238, z); put('glassDark', cyl(40), x, Y + 4, z, 0, r + 3, 8, r + 3); put('concrete', cyl(40), x, Y + 8.3, z, 0, r + 5, 0.6, r + 5); W.col.circle(x, z, r + 3, 200);
  }
  { // Tornado Tower: 195 m hyperboloid with a steel diagrid
    const { x, z } = P('tornado'), rad = y => 18.5 + 11 * ((y / 195 - 0.45) / 0.55) ** 2, pr = []; for (let k = 0; k <= 26; k++) pr.push([rad(k * 7.5), k * 7.5]); put('glassBlue', new THREE.LatheGeometry(L2(pr), 48), x, Y, z, 0, 1, 1, 1, [40, 50]); put('roof', cyl(48), x, Y + 195, z, 0, rad(195) - 0.5, 0.8, rad(195) - 0.5);
    for (let k = 0; k < 18; k++) for (const s of [-1, 1]) for (let j = 0; j < 13; j++) { const y0 = j * 15, a0 = k / 18 * 6.2832 + s * j * 0.19, a1 = a0 + s * 0.19, p = new THREE.Vector3(Math.cos(a0) * (rad(y0) + 0.3), y0, Math.sin(a0) * (rad(y0) + 0.3)), q = new THREE.Vector3(Math.cos(a1) * (rad(y0 + 15) + 0.3), y0 + 15, Math.sin(a1) * (rad(y0 + 15) + 0.3)); beam(W, 'white', x, Y, z, p, q, 0.38); } W.col.circle(x, z, 27, 195);
  }
  { // Aspire Tower (The Torch): 300 m, mesh-clad shaft with flaring segments and the torch bowl
    const { x, z } = P('aspire'), pr = [[21, 0], [19, 14], [14, 40], [12, 80], [13.5, 118], [12, 124], [12, 150], [14.5, 196], [12.4, 202], [12.4, 226], [18, 252], [21.5, 262], [20, 266], [10, 268], [9, 272]]; put('metal', new THREE.LatheGeometry(L2(pr), 40), x, Y, z, 0, 1, 1, 1, [10, 30]); for (const [y, r] of [[18, 20], [60, 13.4], [122, 14], [200, 15], [256, 21]]) put('glassDark', cyl(40), x, Y + y, z, 0, r, 5, r); put('white', cyl(16), x, Y + 284, z, 0, 3.2, 26, 3.2); put('redlight', new THREE.SphereGeometry(1, 8, 6), x, Y + 299, z);
    for (let k = 0; k < 30; k++) { const a = k / 30 * 6.2832; beam(W, 'white', x, Y, z, new THREE.Vector3(Math.cos(a) * 14.4, 24, Math.sin(a) * 14.4), new THREE.Vector3(Math.cos(a + 0.5) * 13.4, 118, Math.sin(a + 0.5) * 13.4), 0.22); beam(W, 'white', x, Y, z, new THREE.Vector3(Math.cos(a) * 12.6, 126, Math.sin(a) * 12.6), new THREE.Vector3(Math.cos(a + 0.4) * 14.8, 196, Math.sin(a + 0.4) * 14.8), 0.2); } W.col.circle(x, z, 20, 290);
  }
  { // Katara Towers, Lusail: the two crossed scimitars
    const { x, z } = P('kataratowers'), n = 40, rot = 0.35, c = Math.cos(rot), s = Math.sin(rot);
    for (const sd of [-1, 1]) for (const [m, wd, dp, e] of [['glassBlue', 15, 18, 0], ['white', 1.6, 20, 1], ['white', 1.6, 20, -1]]) { const a = W.acc(m, x, z); for (let k = 0; k < n; k++) { const f = t => { const th = -0.36 + t * 2.0; return { u: sd * (Math.cos(th) * 92 - 62 + 8), y: Math.sin(th) * 98 + 35 + 5, w: wd * (1 - t * 0.62) }; }, A = f(k / n), B = f((k + 1) / n), off = e * (15 * (1 - k / n * 0.62) / 2 + 0.6), off2 = e * (15 * (1 - (k + 1) / n * 0.62) / 2 + 0.6); const V = (q, o, uu, dd) => { const X = q.u + o + uu * q.w / 2, Zz = dd * dp / 2; return [x + X * c + Zz * s, Math.max(Y, q.y), z - X * s + Zz * c]; }; if (B.y < Y) continue;
      const a0 = V(A, off, -1, 1), a1 = V(A, off, 1, 1), b0 = V(B, off2, -1, 1), b1 = V(B, off2, 1, 1), c0 = V(A, off, -1, -1), c1 = V(A, off, 1, -1), d0 = V(B, off2, -1, -1), d1 = V(B, off2, 1, -1); a.quad(a0, a1, b1, b0); a.quad(c1, c0, d0, d1); a.quad(a1, c1, d1, b1); a.quad(c0, a0, b0, d0); if (k === n - 1) a.quad(b0, b1, d1, d0); } } box('glassDark', x, Y + 9, z, 120, 18, 34, rot); box('white', x, Y + 18.4, z, 124, 0.8, 38, rot); W.col.box(x - 58, z - 30, x + 58, z + 30, 60);
  }
  { // Museum of Islamic Art: stepped limestone volumes turning towards the central tower
    const { x, z } = P('mia'); for (const [y, h, w, r] of [[0, 12, 62, 0], [12, 7, 50, 0.785], [19, 6, 38, 0], [25, 6, 28, 0.785], [31, 7, 18, 0], [38, 5, 13, 0.785]]) { box('limestone', x, Y + y + h / 2, z, w, h, w, r); box('white', x, Y + y + h + 0.15, z, w + 0.4, 0.3, w + 0.4, r); } for (const d of [-1, 1]) { box('glassDark', x + d * 2.4, Y + 40.5, z + 6.7, 3, 1, 0.3); box('glassDark', x, Y + 6, z + d * 31.1, 14, 10, 0.3); } box('limestone', x + 46, Y + 5, z - 18, 34, 10, 46); for (let k = 0; k < 5; k++) box('limestone', x + 46, Y + 6, z + 10 + k * 5, 34 - k * 2, 1, 1.2); W.col.box(x - 32, z - 32, x + 32, z + 32, 45); W.col.box(x + 29, z - 41, x + 63, z + 5, 11);
  }
  { // National Museum of Qatar: interlocking desert-rose discs along a ring
    const { x, z } = P('nmoq'), r = mulberry32(11); for (let k = 0; k < 74; k++) { const t = k / 74, a = -2.5 + t * 4.7, R = 74 + (r() - 0.5) * 30, rr = 9 + r() * 16; put('sandD', cyl(30), x + Math.cos(a) * R, Y + 3 + r() * 8, z + Math.sin(a) * R * 0.85, r() * 6, rr, 0.5, rr, [12, 1], (r() - 0.5) * 1.5, (r() - 0.5) * 1.5); } for (let k = 0; k < 18; k++) { const a = -2.4 + k / 17 * 4.5; W.col.circle(x + Math.cos(a) * 74, z + Math.sin(a) * 63, 13, 14); } box('cream', x - 5, Y + 5, z, 34, 10, 22, 0.3); W.col.box(x - 22, z - 12, x + 12, z + 12, 11);
  }
  stadium(W, P('stadium'), 'stadium', [[139, 0], [145, 8], [152, 22], [155, 40], [153, 58], [146, 70], [134, 76], [70, 80]], 158, 1);
  stadium(W, P('khalifa'), 'white', [[112, 0], [118, 10], [126, 26], [128, 34], [120, 40], [66, 44]], 130, 0.86);
  { const { x, z } = P('khalifa'); for (const s of [-1, 1]) { const a = new THREE.TorusGeometry(120, 2.6, 8, 60, Math.PI); put('white', a, x, Y + 8, z + s * 88, 0, 1, 0.72, 1, null, s * 0.34); } }
  { // Fanar spiral mosque
    const { x, z } = P('spiral'), A = W.acc('limestone', x, z); let w = 17; for (let k = 0; k < 7; k++) { const y = k * 4.6; box('limestone', x, Y + y + 2.3, z, w * 2, 4.6, w * 2, k * 0.12); for (let j = 0; j < 26; j++) { const a = j / 26 * 6.2832; A.box(x + Math.cos(a) * (w * 1.22), Y + y + 1 + j / 26 * 4.6, z + Math.sin(a) * (w * 1.22), 2.2, 0.45, w * 0.33, -a); } w *= 0.8; } put('gold', new THREE.SphereGeometry(1, 12, 10), x, Y + 34.5, z, 0, 1.4, 2, 1.4); W.col.circle(x, z, 20, 34);
  }
  { // Katara amphitheatre: marble seating bowl facing the sea, colonnade behind
    const { x, z } = P('amphitheatre'), a0 = 1.5, pr = []; for (let k = 0; k < 18; k++) pr.push([20 + k * 1.9, k * 0.62], [21.9 + k * 1.9, k * 0.62]); pr.push([55, 11], [55, 0]); put('white', new THREE.LatheGeometry(L2(pr), 48, 0, Math.PI), x, Y, z, a0 + Math.PI / 2, 1, 1, 1, [80, 10]); put('whiteD', new THREE.TorusGeometry(56, 0.9, 6, 48, Math.PI), x, Y + 19, z, 0, 1, 1, 1, null, Math.PI / 2, 0);
    for (let k = 0; k <= 22; k++) { const a = Math.PI / 2 + k / 22 * Math.PI; const cx = x + Math.cos(a) * 56, cz = z - Math.sin(a) * 56; put('white', cyl(12), cx, Y + 9.5, cz, 0, 0.75, 19, 0.75); } box('wood', x + 12, Y + 0.5, z, 14, 1, 30); for (let k = 0; k < 14; k++) { const a = Math.PI / 2 + (k + 0.5) / 14 * Math.PI; W.col.circle(x + Math.cos(a) * 42, z - Math.sin(a) * 42, 11, 11); }
  }
  { const { x, z } = P('pigeon'); for (const [dx, dz, s] of [[0, 0, 1], [13, -5, 0.86], [-10, 9, 0.8]]) { const pt = L2([[0, 0], [4.2, 0], [3.8, 6], [3, 11], [1.8, 14.5], [0.4, 16], [0, 16.2]]); put('mudPlain', new THREE.LatheGeometry(pt, 20), x + dx, Y, z + dz, 0, s, s, s); for (let k = 0; k < 60; k++) { const a = k * 2.4, y = 2 + k % 12 * 1.05, r = (4.14 - y * 0.175) * s; box('darkmetal', x + dx + Math.cos(a) * r, Y + y * s, z + dz + Math.sin(a) * r, 0.3, 0.32, 0.3, -a); } W.col.circle(x + dx, z + dz, 4.2 * s, 16); } }
  { // Sheraton: stepped pyramid
    const { x, z } = P('sheraton'); for (let k = 0; k < 14; k++) { const w = 92 - k * 5.2; box(k % 2 ? 'cream' : 'limestone', x, Y + k * 4 + 2, z, w, 4, w * 0.62, 0.6); box('glassDark', x, Y + k * 4 + 2.4, z, w + 0.25, 1.6, w * 0.62 + 0.25, 0.6); } box('limestone', x, Y + 62, z, 16, 12, 13, 0.6); W.col.circle(x, z, 36, 50);
  }
  { const { x, z } = P('clock'); box('white', x, Y + 6, z, 3.4, 12, 3.4); box('cream', x, Y + 12.4, z, 4.2, 0.8, 4.2); box('white', x, Y + 14.4, z, 2.8, 3.2, 2.8); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; put('gold', cyl(24), x + Math.sin(a) * 1.75, Y + 9.6, z + Math.cos(a) * 1.75, a, 1.25, 0.1, 1.25, null, Math.PI / 2); put('white', cyl(24), x + Math.sin(a) * 1.8, Y + 9.6, z + Math.cos(a) * 1.8, a, 1.1, 0.12, 1.1, null, Math.PI / 2); } put('gold', hemi(16), x, Y + 16, z, 0, 1.5, 1.6, 1.5); W.col.box(x - 1.8, z - 1.8, x + 1.8, z + 1.8, 18); }
  { // The Pearl Monument on the Corniche
    const x = 60, z = -455, p = W.freeSpot(x, z); put('whiteD', new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), p.x, Y + 1.2, p.z, 0, 5, 3.4, 5, null, Math.PI); put('whiteD', new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI * 0.4), p.x, Y + 5.2, p.z - 2.6, 0, 5, 3.4, 5, null, -1.9); put('domeWhite', new THREE.SphereGeometry(1, 24, 18), p.x, Y + 3.4, p.z + 0.4, 0, 1.6, 1.6, 1.6); put('plazaS', cyl(40), p.x, Y + 0.1, p.z, 0, 9, 0.4, 9, [12, 1]); W.col.circle(p.x, p.z, 4.6, 6);
  }
  // boats: dhows in the old harbour, yachts in the marinas (only where the map has water)
  const r = mulberry32(5), wet = (x, z, m) => [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]].every(([a, b]) => W.landAt(x + a, z + b) < 0.1), boats = [];
  const fleet = (cx, cz, n, rad, f, m) => { for (let k = 0, g = 0; k < 900 && g < n; k++) { const x = cx + (r() - 0.5) * rad * 2, z = cz + (r() - 0.5) * rad * 2; if (!wet(x, z, m) || boats.some(b => Math.hypot(b[0] - x, b[1] - z) < m * 1.7)) continue; boats.push([x, z]); f(W, x, z, r() * 6.28, 0.8 + r() * 0.5); g++; } };
  const c = W.D.at; fleet(P('corniche').x, P('corniche').z, 26, 320, dhow, 9); fleet(300, -1500, 12, 1100, dhow, 20); fleet(P('pearl').x, P('pearl').z, 34, 420, yacht, 10); fleet(c.marina3.x, c.marina3.z, 12, 500, yacht, 10); fleet(c.lus3.x + 500, c.lus3.z, 8, 700, yacht, 14); fleet(P('sheraton').x + 300, P('sheraton').z, 6, 300, yacht, 12);
  for (const n of [1, 2]) { const q = c['camp' + n]; for (let k = 0; k < 3; k++) { const x = q.x + k * 14, z = q.z + k % 2 * 7, y = W.desertH(x, z); put('canvasRed', new THREE.ConeGeometry(5, 3.2, 4, 1, true), x, y + 1.6, z, Math.PI / 4, 1.3, 1, 1); put('fabric', cyl(10), x, y + 0.8, z, 0, 4.2, 1.6, 3.2); W.col.circle(x, z, 4, 3); } put('mudPlain', cyl(10), q.x + 14, W.desertH(q.x + 14, q.z + 14) + 0.2, q.z + 14, 0, 1.6, 0.4, 1.6); }
  const t = W.D.track; W.track = []; for (let k = 0; k < t.length; k += 2) W.track.push({ x: t[k], z: t[k + 1] });
  if (W.track.length > 8) { const a = W.acc('concrete', t[0], t[1]), p = W.track; for (let k = 1; k < p.length; k++) { const q = p[k - 1], s = p[k], dx = s.x - q.x, dz = s.z - q.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l * 7, nz = dx / l * 7, y = BASE + 0.03; W.acc('trackA', q.x, q.z).quad([q.x - nx, y, q.z - nz], [q.x + nx, y, q.z + nz], [s.x + nx, y, s.z + nz], [s.x - nx, y, s.z - nz], [0, 0], [14, 0], [14, l], [0, l]); for (const e of [-1, 1]) W.acc(k % 2 ? 'kerbRed' : 'white', q.x, q.z).quad([q.x + nx * e - nx / 7 * 0.6, y + 0.02, q.z + nz * e - nz / 7 * 0.6], [q.x + nx * e + nx / 7 * 0.6, y + 0.02, q.z + nz * e + nz / 7 * 0.6], [s.x + nx * e + nx / 7 * 0.6, y + 0.02, s.z + nz * e + nz / 7 * 0.6], [s.x + nx * e - nx / 7 * 0.6, y + 0.02, s.z + nz * e - nz / 7 * 0.6]); } void a; }
}

function beam(W, m, x, y, z, p, q, r) { const d = q.clone().sub(p), l = d.length(), c = p.clone().add(q).multiplyScalar(0.5), g = new THREE.CylinderGeometry(r, r, l, 5), mt = new THREE.Matrix4().compose(new THREE.Vector3(x + c.x, y + c.y, z + c.z), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)); W.acc(m, x, z).addGeometry(g, mt); }
function stadium(W, l, skin, prof, R, sz) {
  const { x, z } = l, Y = BASE, put = (m, g, y, uv) => W.acc(m, x, z).place(g, x, Y + y, z, 0, 1, 1, sz, uv);
  put(skin, new THREE.LatheGeometry(L2(prof), 96), 0, [2 * Math.PI * R, 80]); const k = R / 100; put('concrete', new THREE.LatheGeometry(L2([[88, 3], [84, 3], [72, 30], [64, 34], [62, 34], [52, 12], [50, 12], [42, 1]].map(p => [p[0] * k * 1.35 > R ? R * 0.96 : p[0] * k * 1.3, p[1] * k])), 80), 0, [600, 40]); W.acc('field', x, z).place(new THREE.CircleGeometry(1, 60).rotateX(-Math.PI / 2), x, Y + 1.2, z, 0, 58 * k * 1.1, 1, 44 * k * sz * 1.1, [120, 90]); put('white', new THREE.RingGeometry(prof[prof.length - 1][0] - 2, prof[prof.length - 1][0] + 2, 80).rotateX(-Math.PI / 2), prof[prof.length - 1][1]);
  for (let a = 0; a < 40; a++) { const t = a / 40 * 6.2832; W.col.circle(x + Math.cos(t) * (R - 14), z + Math.sin(t) * (R - 14) * sz, 14, 60); }
}
const cache = {}; const memo = (k, f) => cache[k] || (cache[k] = f());
export function yacht(W, x, z, rot, s = 1) {
  const y = -1.1, hull = memo('y', () => { const h = new THREE.Shape(); h.moveTo(-8, 0.2); h.lineTo(6, 0.2); h.quadraticCurveTo(9, 0.8, 10, 2.5); h.lineTo(-8, 2.2); h.lineTo(-8, 0.2); const g = new THREE.ExtrudeGeometry(h, { depth: 3.6, bevelEnabled: true, bevelSize: 0.4, bevelThickness: 0.5, bevelSegments: 3 }); g.translate(0, 0, -1.8); return g; });
  W.acc('hullWhite', x, z).place(hull, x, y, z, rot, s, s, s, [0.1, 0.1]); const c = Math.cos(rot), n = Math.sin(rot), B = (m, d, h, w, hh, dd) => W.acc(m, x, z).box(x + d * c * s, y + h * s, z - d * n * s, w * s, hh * s, dd * s, rot); B('hullWhite', -1, 3.2, 8.6, 1.7, 3.3); B('glassDark', -1, 3.35, 8.75, 0.7, 3.42); B('hullWhite', -2.2, 4.8, 5.2, 1.2, 2.9); B('glassDark', -2.2, 4.85, 5.35, 0.5, 3); B('hullWhite', -2.6, 5.9, 3, 0.16, 2.6); B('metal', -3, 6.9, 0.14, 1.8, 0.14); B('wood', -6.6, 2.35, 2.6, 0.1, 3.4);
}
export function dhow(W, x, z, rot, s = 1) {
  const y = -1.15, hull = memo('d', () => { const h = new THREE.Shape(); h.moveTo(-7.4, 2.9); h.quadraticCurveTo(-5.4, 0, 0, 0); h.quadraticCurveTo(5.5, 0, 9.4, 3.5); h.lineTo(5, 2.1); h.lineTo(-4, 2); h.lineTo(-7.4, 2.9); const g = new THREE.ExtrudeGeometry(h, { depth: 2.6, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.9, bevelSegments: 3 }); g.translate(0, 0, -1.3); return g; });
  W.acc('hullWood', x, z).place(hull, x, y, z, rot, s, s, s, [0.25, 0.25]); const c = Math.cos(rot), n = Math.sin(rot), B = (m, d, h, w, hh, dd) => W.acc(m, x, z).box(x + d * c * s, y + h * s, z - d * n * s, w * s, hh * s, dd * s, rot); B('wood', -3.6, 3.1, 4, 1.8, 2.9); B('white', -3.6, 4.1, 4.6, 0.14, 3.5); B('glassDark', -3.6, 3.3, 4.05, 0.6, 2.95); B('wood', 1.6, 5.4, 0.2, 7.4, 0.2); B('wood', 1.6, 8.6, 0.12, 0.12, 5.6); for (let k = 0; k < 5; k++) B('fabric', -5.4 + k, 4.35, 0.7, 0.5, 0.1); W.dhows.push({ x, z });
}
