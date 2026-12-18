// Dents: a crash pushes the body in where it was hit, as deep as the hit was hard. The metal around it creases, a hard
// hit at the front or back crumples the bonnet or boot and lets the bumper hang, the paint in the middle of a deep dent
// is scraped, windows near the hit crack and lamps that were hit break. Pieces of glass and plastic fly off, and a car
// that is badly damaged smokes from the engine.
// A car keeps its dents until a workshop repairs it: they are saved with the car (a short code, 5 letters for each dent)
// and sent to the other players, so they see the same dents.
import * as THREE from 'three';

export const MAXD = 0.55, MAXN = 16;
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const q6 = t => B64[Math.max(0, Math.min(63, Math.round(t * 63)))], u6 = c => B64.indexOf(c) / 63;
const TAU = Math.PI * 2;

// one dent: [x, y, z, a, s] in the car's own space (z forward, x left, y up): the middle of the dent on the body, the
// direction it was pushed in (an angle around the up axis) and how deep it is in metres
export function encode(list, S) {
  let o = '';
  for (const [x, y, z, a, s] of list) o += q6(x / (S.w * 0.625) * 0.5 + 0.5) + q6(y / (S.h * 1.25)) + q6(z / (S.len * 0.625) * 0.5 + 0.5) + q6(((a / TAU) % 1 + 1) % 1) + q6(s / MAXD);
  return o;
}
export function decode(code, S) {
  if (typeof code !== 'string' || !/^[A-Za-z0-9_-]*$/.test(code) || code.length % 5) return [];
  const out = [];
  for (let i = 0; i < Math.min(code.length, MAXN * 5); i += 5) {
    const c = code.slice(i, i + 5);
    out.push([(u6(c[0]) - 0.5) * 2 * S.w * 0.625, u6(c[1]) * S.h * 1.25, (u6(c[2]) - 0.5) * 2 * S.len * 0.625, u6(c[3]) * TAU, u6(c[4]) * MAXD]);
  }
  return out;
}

// how deep a hit at this speed (m/s, towards the other thing) pushes the metal in
export const depthFor = v => Math.max(0, Math.min(MAXD, (v - 2.2) * 0.032));
const radius = s => 0.28 + s * 1.5;

// a new dent joins one close by (it gets deeper), else it is added; there are at most MAXN
export function addDent(list, x, y, z, dx, dz, s) {
  if (s < 0.012) return false;
  const a = Math.atan2(dx, dz);
  let near = null, nd = 0.4;
  for (const d of list) { const q = Math.hypot(d[0] - x, d[1] - y, d[2] - z); if (q < nd) { nd = q; near = d; } }
  if (near) {
    const w = s / (s + near[4]); near[0] += (x - near[0]) * w; near[1] += (y - near[1]) * w; near[2] += (z - near[2]) * w;
    near[3] = Math.atan2(Math.sin(near[3]) * near[4] + Math.sin(a) * s, Math.cos(near[3]) * near[4] + Math.cos(a) * s);
    near[4] = Math.min(MAXD, Math.max(near[4], s) + 0.5 * Math.min(near[4], s));
  } else list.push([x, y, z, a, s]);
  while (list.length > MAXN) { // the two closest dents become one
    let bi = 0, bj = 1, bd = 1e9;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const q = Math.hypot(list[i][0] - list[j][0], list[i][1] - list[j][1], list[i][2] - list[j][2]); if (q < bd) { bd = q; bi = i; bj = j; } }
    const A = list[bi], B = list.splice(bj, 1)[0]; A[4] = Math.min(MAXD, Math.max(A[4], B[4]) + 0.3 * Math.min(A[4], B[4]));
  }
  return true;
}

// how far one point of the body moves, and how scraped it is (0..1). The dents are read once (prep) into a plain list of
// numbers, because this runs for every corner of the car
const _o = [0, 0, 0, 0, 0]; let _P = new Float64Array(16 * 12), _n = 0;
function prep(D) {
  if (D.length * 12 > _P.length) _P = new Float64Array(D.length * 12);
  _n = 0;
  for (const d of D) {
    const s = d[4], R = radius(s), sz = Math.cos(d[3]), end = Math.abs(sz), o = _n++ * 12;
    // a hit on the front or back pushes the whole end in, bumper first; a hit on a side makes a rounder dent
    _P[o] = d[0]; _P[o + 1] = d[1]; _P[o + 2] = d[2]; _P[o + 3] = s; _P[o + 4] = R; _P[o + 5] = Math.sin(d[3]); _P[o + 6] = sz; _P[o + 7] = end;
    _P[o + 8] = end > 0.6 ? 0.3 : 1.25; _P[o + 9] = end > 0.6 ? 0.7 : 1.25; _P[o + 10] = end > 0.6 && s > 0.14 ? Math.min(0.1, (s - 0.14) * 0.3) : 0; _P[o + 11] = Math.min(1, s / 0.16);
  }
}
function moveOf(px, py, pz) {
  let ox = 0, oy = 0, oz = 0, core = 0, fold = 0;
  for (let j = 0; j < _n; j++) {
    const o = j * 12, cx = _P[o], cy = _P[o + 1], cz = _P[o + 2], R = _P[o + 4], ex = px - cx, ez = pz - cz;
    if (ex > R || ex < -R || ez > R || ez < -R) continue;
    const ey = (py - cy) * (py < cy ? _P[o + 8] : _P[o + 9]), dd = ex * ex + ey * ey + ez * ez;
    if (dd >= R * R) continue;
    const s = _P[o + 3], end = _P[o + 7], t = Math.sqrt(dd) / R, f = (1 - t * t) * (1 - t * t);
    const n = Math.sin(px * 10.3 + py * 4.1 + cz * 3) * Math.sin(pz * 8.9 + py * 6.7 + cx * 3), ring = 4 * t * (1 - t); // creases, strongest around the edge
    const k = s * f * (1 + 0.3 * n * ring);
    ox += _P[o + 5] * k; oz += _P[o + 6] * k;
    oy += s * f * 0.15 * end * n; // a crumpled bonnet or boot lid buckles up and down
    if (_P[o + 10] && py < cy - 0.12) oy -= _P[o + 10] * f * Math.min(1, (cy - 0.12 - py) * 6); // a hard hit at the front or back lets the bumper hang a little
    const c = f * f * _P[o + 11]; if (c > core) core = c;
    const q = Math.abs(n) * ring * f * _P[o + 11]; if (q > fold) fold = q; // the creases show as dark lines
  }
  _o[0] = ox; _o[1] = oy; _o[2] = oz; _o[3] = core; _o[4] = fold; return _o;
}

// textures: a cracked window, and a broken lamp
let crackT = null, lampT = null, puffT = null;
function crackTex(dark) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), rnd = (() => { let s = dark ? 7 : 3; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  if (dark) { x.fillStyle = 'rgba(22,22,24,0.93)'; x.beginPath(); x.arc(128, 128, 122, 0, TAU); x.fill(); }
  x.strokeStyle = dark ? 'rgba(190,196,204,0.85)' : 'rgba(236,243,248,0.9)'; x.lineCap = 'round'; x.lineJoin = 'round';
  const rays = [], N = 15;
  for (let i = 0; i < N; i++) { // cracks that run out from where it was hit
    let a = i / N * TAU + rnd() * 0.35, r = 4, px = 128, py = 128; const pts = [[px, py]], len = 70 + rnd() * 55;
    x.lineWidth = 1.2 + rnd() * 1.1; x.beginPath(); x.moveTo(px, py);
    while (r < len) { r += 8 + rnd() * 10; a += (rnd() - 0.5) * 0.3; px = 128 + Math.cos(a) * r; py = 128 + Math.sin(a) * r; x.lineTo(px, py); pts.push([px, py]); }
    x.stroke(); rays.push(pts);
  }
  x.lineWidth = 0.9; // rings between the cracks
  for (const k of [2, 4, 6]) { x.beginPath(); rays.forEach((p, i) => { const q = p[Math.min(p.length - 1, k + (i % 2))]; i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); }); x.closePath(); x.stroke(); }
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 16); g.addColorStop(0, dark ? 'rgba(210,214,220,0.9)' : 'rgba(235,240,244,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(100, 100, 56, 56);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const decalGeo = new THREE.PlaneGeometry(1, 1);
let crackM = null, lampM = null;
const mats = () => {
  crackM ||= new THREE.MeshStandardMaterial({ map: crackT ||= crackTex(false), transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  lampM ||= new THREE.MeshStandardMaterial({ map: lampT ||= crackTex(true), transparent: true, depthWrite: false, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
};

// a shape made of a few big flat pieces (the bus) is cut into small ones around its dents, so that it can bend there.
// An edge is cut in half only by its own length, so the pieces on both sides of it match (no gaps); away from the dents
// nothing moves, so the pieces that are not cut still meet the cut ones.
function split(g0, L, D, off) {
  const names = ['position', ...Object.keys(g0.attributes).filter(k => k !== 'position')], at = names.map(k => g0.attributes[k]), S = at.reduce((p, q) => p + q.itemSize, 0), n = g0.attributes.position.count;
  let pool = new Float32Array(Math.max(4096, n * S * 4)), np = 0; // every corner: all its values one after the other, the position first
  const add = () => { if ((np + 1) * S > pool.length) { const q = new Float32Array(pool.length * 2); q.set(pool); pool = q; } return np++; };
  for (let i = 0; i < n; i++) { let o = add() * S; for (const a of at) for (let k = 0; k < a.itemSize; k++) pool[o++] = a.array[i * a.itemSize + k]; }
  const mid = (p, q) => { const j = add(), P = p * S, Q = q * S, J = j * S; for (let k = 0; k < S; k++) pool[J + k] = (pool[P + k] + pool[Q + k]) / 2; return j; };
  const len = (p, q) => { const P = p * S, Q = q * S; return Math.hypot(pool[P] - pool[Q], pool[P + 1] - pool[Q + 1], pool[P + 2] - pool[Q + 2]); };
  const near = (a, b, c) => { // can a dent reach this piece?
    const A = a * S, B = b * S, C = c * S;
    for (const d of D) {
      const R = radius(d[4]) + L, end = Math.abs(Math.cos(d[3])) > 0.6;
      const lo = k => Math.min(pool[A + k], pool[B + k], pool[C + k]) + off[k] - d[k], hi = k => d[k] - Math.max(pool[A + k], pool[B + k], pool[C + k]) - off[k], gap = k => Math.max(lo(k), 0, hi(k));
      const ex = gap(0), ey = gap(1) * (!end ? 1.25 : hi(1) > 0 ? 0.3 : 0.7), ez = gap(2); if (ex * ex + ey * ey + ez * ez < R * R) return true;
    }
    return false;
  };
  const out = [];
  // an edge is cut in half only by its own length, so the pieces on both sides of it are cut the same way
  const tri = (a, b, c, d = 0) => {
    const X = len(a, b) > L, Y = len(b, c) > L, Z = len(c, a) > L;
    if (!X && !Y && !Z || d > 14 || !near(a, b, c)) { out.push(a, b, c); return; }
    if (X && Y && Z) { const x = mid(a, b), y = mid(b, c), z = mid(c, a); tri(a, x, z, d + 1); tri(x, b, y, d + 1); tri(z, y, c, d + 1); tri(x, y, z, d + 1); return; }
    if (X && Y) { const x = mid(a, b), y = mid(b, c); tri(x, b, y, d + 1); tri(a, x, y, d + 1); tri(a, y, c, d + 1); return; }
    if (Y && Z) { const y = mid(b, c), z = mid(c, a); tri(z, y, c, d + 1); tri(a, b, y, d + 1); tri(a, y, z, d + 1); return; }
    if (Z && X) { const z = mid(c, a), x = mid(a, b); tri(a, x, z, d + 1); tri(x, b, c, d + 1); tri(x, c, z, d + 1); return; }
    if (X) { const x = mid(a, b); tri(a, x, c, d + 1); tri(x, b, c, d + 1); return; }
    if (Y) { const y = mid(b, c); tri(a, b, y, d + 1); tri(a, y, c, d + 1); return; }
    const z = mid(c, a); tri(a, b, z, d + 1); tri(z, b, c, d + 1);
  };
  for (let i = 0; i + 2 < n; i += 3) tri(i, i + 1, i + 2);
  const g = new THREE.BufferGeometry(), N = out.length;
  let o = 0; at.forEach((a, j) => { const w = a.itemSize, arr = new Float32Array(N * w); for (let i = 0; i < N; i++) { const P = out[i] * S + o; for (let k = 0; k < w; k++) arr[i * w + k] = pool[P + k]; } o += w; g.setAttribute(names[j], new THREE.BufferAttribute(arr, w)); });
  return g;
}
// light on bent metal: smooth across one flat side, but its edges stay sharp
function smooth(g, b, bn) {
  const a = g.attributes.position.array, nr = g.attributes.normal.array, map = new Map(), grp = new Int32Array(a.length / 3), sums = [];
  const key = i => (Math.round(b[i] * 1000) + 60000) * 17179869184 + (Math.round(b[i + 1] * 1000) + 60000) * 131072 + Math.round(b[i + 2] * 1000) + 60000;
  for (let i = 0; i < a.length; i += 3) { // corners in the same place on the same flat side share one normal
    const K = key(i); let L = map.get(K); if (!L) map.set(K, L = []);
    let s = L.find(q => bn[q.i] * bn[i] + bn[q.i + 1] * bn[i + 1] + bn[q.i + 2] * bn[i + 2] > 0.9);
    if (!s) { s = { i, n: sums.length / 3 }; L.push(s); sums.push(0, 0, 0); } grp[i / 3] = s.n;
  }
  for (let i = 0; i + 8 < a.length; i += 9) {
    const ux = a[i + 3] - a[i], uy = a[i + 4] - a[i + 1], uz = a[i + 5] - a[i + 2], wx = a[i + 6] - a[i], wy = a[i + 7] - a[i + 1], wz = a[i + 8] - a[i + 2];
    let cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx; if (cx * bn[i] + cy * bn[i + 1] + cz * bn[i + 2] < 0) { cx = -cx; cy = -cy; cz = -cz; }
    for (let k = 0; k < 3; k++) { const q = grp[i / 3 + k] * 3; sums[q] += cx; sums[q + 1] += cy; sums[q + 2] += cz; }
  }
  for (let j = 0; j < grp.length; j++) { const q = grp[j] * 3, l = Math.hypot(sums[q], sums[q + 1], sums[q + 2]) || 1; nr[3 * j] = sums[q] / l; nr[3 * j + 1] = sums[q + 1] / l; nr[3 * j + 2] = sums[q + 2] / l; }
  g.attributes.normal.needsUpdate = true;
}
// a part gets its own copy of its shape, which can bend (the shape it had is kept, all cars of the model share it)
function own(p, g) {
  if (p.mesh.geometry !== p.orig) p.mesh.geometry.dispose();
  p.mesh.geometry = g; p.base = Float32Array.from(g.attributes.position.array);
  if (p.flat) p.baseN = Float32Array.from(g.attributes.normal.array);
  if (p.col) { const n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('dent', new THREE.Float32BufferAttribute(new Float32Array(n), 1)); }
}

// the parts of the car that bend: { mesh, off: where the mesh sits in the car, move: the whole mesh moves (number plates) }
function setup(v) {
  const parts = [];
  const add = (mesh, off = [0, 0, 0], move = false) => {
    if (!mesh) return;
    if (move) { parts.push({ mesh, move, at: mesh.position.clone() }); return; }
    const g = mesh.geometry, p = { mesh, off, orig: g, mat: mesh.material, col: mesh.material === v.paint, flat: !g.index && g.attributes.position.count < 6000 && !!g.attributes.normal };
    if (!p.flat) own(p, g.clone());
    parts.push(p);
  };
  for (const m of v.skin) add(m);
  if (v.doorPivot) for (const m of v.doorPivot.children) add(m, v.doorPivot.position.toArray());
  for (const m of v.plates || []) add(m, null, true);
  // its own paint, so that only this car shows the scraped metal
  const pm = v.paint.clone(); pm.vertexColors = true; pm.polygonOffset = true; pm.polygonOffsetFactor = 1; pm.polygonOffsetUnits = 2; v.ownPaint = pm; // a hair behind, so trim and lamps on the body never flicker
  // bent metal is scuffed: where the body is dented the paint is matte, the rest of the car stays glossy
  pm.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute float dent;\nvarying float vDent;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDent = dent;');
    sh.fragmentShader = 'varying float vDent;\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.78, vDent);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= 1.0 - vDent;\n#endif');
  };
  pm.customProgramCacheKey = () => 'dent'; // a hair behind, so trim and lamps on the body never flicker
  for (const p of parts) if (p.col) p.mesh.material = pm;
  // where the lamps are: the middle of each one, left and right
  const lamps = [];
  for (const [mesh, k, fz] of [[v.headMesh, 'head', 1], [v.tailMesh, 'tail', -1]]) {
    const q = parts.find(p => p.mesh === mesh); if (!q) continue; const b = q.orig.attributes.position.array;
    for (const sd of [1, -1]) { let n = 0, x = 0, y = 0, z = 0, w = 0; for (let i = 0; i < b.length; i += 3) if (b[i] * sd > 0.05) { x += b[i]; y += b[i + 1]; z += b[i + 2]; n++; } if (!n) continue; x /= n; y /= n; z /= n; for (let i = 0; i < b.length; i += 3) if (b[i] * sd > 0.05) w = Math.max(w, Math.abs(b[i] - x)); lamps.push({ k, sd, fz, c: [x, y, z], size: Math.min(0.5, Math.max(0.16, w * 2.1)) }); }
  }
  v._dm = { parts, lamps, decals: [] };
}

// bend the car to its dents (from its own shape, so dents never add up wrongly)
export function deform(v) {
  if (!v.skin) return;
  if (!v._dm) { if (!v.dents.length) return; setup(v); }
  const D = v.dents, M = v._dm; prep(D);
  for (const p of M.parts) {
    if (p.move) { const o = moveOf(p.at.x, p.at.y, p.at.z); p.mesh.position.set(p.at.x + o[0], p.at.y + o[1], p.at.z + o[2]); continue; }
    if (p.flat) own(p, split(p.orig, 0.17 * Math.max(1, Math.sqrt(D.length / 2)), D, p.off)); // finer for a few dents, coarser for many
    const g = p.mesh.geometry, pos = g.attributes.position, a = pos.array, b = p.base, off = p.off, col = p.col ? g.attributes.color.array : null, dn = p.col ? g.attributes.dent.array : null;
    for (let i = 0; i < b.length; i += 3) {
      const o = moveOf(b[i] + off[0], b[i + 1] + off[1], b[i + 2] + off[2]);
      a[i] = b[i] + o[0]; a[i + 1] = b[i + 1] + o[1]; a[i + 2] = b[i + 2] + o[2];
      if (col) { const m = Math.hypot(o[0], o[1], o[2]), c = 1 - 0.3 * o[3] - 0.3 * Math.min(1, m / 0.35) - 0.4 * o[4]; col[i] = c; col[i + 1] = c * 0.99; col[i + 2] = c * 0.98; dn[i / 3] = Math.min(1, m / 0.06) * 0.9; } // deep inside a dent less light gets in
    }
    pos.needsUpdate = true; if (col) g.attributes.color.needsUpdate = g.attributes.dent.needsUpdate = true; if (p.flat) smooth(g, b, p.baseN); else g.computeVertexNormals(); g.computeBoundingSphere();
  }
  // cracked windows and broken lamps
  mats(); for (const m of M.decals) m.parent?.remove(m); M.decals = []; v.broken = {};
  const gp = M.parts.find(p => p.mesh === v.glass), cracks = [];
  for (const d of D) {
    const s = d[4], R = radius(s);
    if (gp && s > 0.07) {
      const a = gp.base, nr = gp.mesh.geometry.attributes.normal.array; let bi = -1, bd = R * 1.1;
      for (let i = 0; i < a.length; i += 3) { const q = Math.hypot(a[i] - d[0], (a[i + 1] - d[1]) * 0.8, a[i + 2] - d[2]); if (q < bd) { bd = q; bi = i; } }
      if (bi >= 0) {
        const size = Math.min(0.9, 0.22 + s * 1.2) * (1 - 0.4 * bd / (R * 1.1)), c = [a[bi], a[bi + 1], a[bi + 2]], old = cracks.find(k => Math.hypot(k.c[0] - c[0], k.c[1] - c[1], k.c[2] - c[2]) < 0.3);
        const n = new THREE.Vector3(nr[bi], nr[bi + 1], nr[bi + 2]); if (n.dot(new THREE.Vector3(c[0], c[1] - v.spec.h * 0.55, c[2] * 0.3)) < 0) n.negate();
        const up = new THREE.Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize(); c[0] += up.x * size * 0.32; c[1] += up.y * size * 0.32; c[2] += up.z * size * 0.32; // on the glass, not on its frame
        if (old) old.size = Math.max(old.size, size); else if (cracks.length < 6) cracks.push({ c, n, size });
      }
    }
    for (const L of M.lamps) if (s > 0.05 && Math.hypot(L.c[0] - d[0], L.c[1] - d[1], L.c[2] - d[2]) < R * 0.9 + 0.08) v.broken[L.k + L.sd] = L;
  }
  const put = (m, c, n, size) => { const o = moveOf(c[0], c[1], c[2]), d = new THREE.Mesh(decalGeo, m); d.scale.setScalar(size); d.position.set(c[0] + o[0] + n.x * 0.012, c[1] + o[1] + n.y * 0.012, c[2] + o[2] + n.z * 0.012); d.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); d.rotation.z += c[0] * 7; d.renderOrder = 4; v.body.add(d); M.decals.push(d); };
  for (const k of cracks) put(crackM, k.c, k.n, k.size);
  for (const L of Object.values(v.broken)) put(lampM, L.c, new THREE.Vector3(L.sd * 0.25, 0, L.fz).normalize(), L.size);
}

// the car is as good as new again: every part gets back the shape and paint it had
function restore(v) {
  const M = v._dm; if (!M) return;
  for (const p of M.parts) { if (p.move) { p.mesh.position.copy(p.at); continue; } if (p.mesh.geometry !== p.orig) p.mesh.geometry.dispose(); p.mesh.geometry = p.orig; p.mesh.material = p.mat; }
  for (const m of M.decals) m.parent?.remove(m);
  v.ownPaint?.dispose(); v.ownPaint = null; v._dm = null;
}
export function undent(v) { v.dents = []; v.broken = {}; restore(v); }
export const freeDents = restore;

// ---------- flying pieces and smoke ----------
function puffTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
export class Debris {
  constructor(G) {
    this.G = G; this.N = 90; this.bits = []; this.puffs = []; this.k = 0;
    const geo = new THREE.BoxGeometry(0.07, 0.012, 0.05);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.2 }), this.N); this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < this.N; i++) this.mesh.setColorAt(i, new THREE.Color(1, 1, 1));
    this.smoke = new THREE.Group(); G.scene.add(this.mesh, this.smoke);
    this.pm = new THREE.SpriteMaterial({ map: puffT ||= puffTex(), transparent: true, depthWrite: false, color: 0x808080 });
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v3 = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1);
  }
  // pieces fly off where a car was hit: glass, black plastic and flakes of paint
  burst(x, y, z, nx, nz, n, paint) {
    const gy = this.G.world.heightAt(x, z), cols = ['#dfe9ef', '#1a1b1e', paint || '#888888', '#2a2c30'];
    for (let i = 0; i < n; i++) {
      const b = this.bits.length < this.N ? {} : this.bits[this.k++ % this.N]; if (this.bits.length < this.N) this.bits.push(b);
      const sp = 2 + Math.random() * 4, side = (Math.random() - 0.5) * 3;
      Object.assign(b, { x: x + (Math.random() - 0.5) * 0.4, y: y + Math.random() * 0.3, z: z + (Math.random() - 0.5) * 0.4, vx: -nx * sp - nz * side, vz: -nz * sp + nx * side, vy: 1.5 + Math.random() * 3, rx: Math.random() * 6, ry: Math.random() * 6, w: (Math.random() - 0.5) * 20, gy: gy + 0.01, t: 0, life: 4 + Math.random() * 3, s: 0.5 + Math.random() * 1.1 });
      this.mesh.setColorAt(this.bits.indexOf(b), new THREE.Color(cols[i % 4]));
    }
    this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt) {
    const G = this.G, show = G.mode !== 'inside'; this.mesh.visible = this.smoke.visible = show;
    let n = 0;
    for (let i = 0; i < this.bits.length; i++) {
      const b = this.bits[i]; b.t += dt;
      if (b.y > b.gy || b.vy > 0) { b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.w * dt; b.ry += b.w * 0.7 * dt; if (b.y < b.gy) { b.y = b.gy; b.vy = Math.abs(b.vy) > 1.2 ? -b.vy * 0.25 : 0; b.vx *= 0.4; b.vz *= 0.4; b.w *= 0.3; if (!b.vy) { b.rx = Math.round(b.rx / Math.PI) * Math.PI; } } }
      const sc = b.t > b.life ? 0 : b.s * Math.min(1, (b.life - b.t) * 2);
      this.e.set(b.rx, b.ry, 0); this.q.setFromEuler(this.e); this.v3.set(b.x, b.y, b.z); this.m4.compose(this.v3, this.q, this.one.set(sc, sc, sc)); this.mesh.setMatrixAt(i, this.m4); n = i + 1;
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true;
    // a badly damaged car smokes from under the bonnet
    const cam = G.camera.position;
    for (const v of G.vehicles.list) {
      if (v.damage < 60 || v.type === 'moto' || !v.group.visible || Math.abs(v.pos.x - cam.x) > 90 || Math.abs(v.pos.z - cam.z) > 90) continue;
      v._smk = (v._smk || 0) + dt * (2 + (v.damage - 60) * 0.12);
      while (v._smk > 1) {
        v._smk -= 1; let p = this.puffs.find(q => q.t >= q.life); if (!p) { if (this.puffs.length >= 40) break; p = { s: new THREE.Sprite(this.pm.clone()) }; this.smoke.add(p.s); this.puffs.push(p); }
        const S = v.spec, z = S.len / 2 - 0.7, c = Math.cos(v.heading), sn = Math.sin(v.heading), x = (Math.random() - 0.5) * 0.5;
        Object.assign(p, { t: 0, life: 2.2 + Math.random(), x: v.pos.x + x * c + z * sn, y: v.pos.y + S.h * 0.62, z: v.pos.z - x * sn + z * c, dark: v.damage >= 85 ? 0.16 : 0.42, vx: (Math.random() - 0.5) * 0.4 - Math.sin(v.heading) * v.speed * 0.4, vz: (Math.random() - 0.5) * 0.4 - Math.cos(v.heading) * v.speed * 0.4 });
      }
    }
    for (const p of this.puffs) {
      p.t += dt; const k = p.t / p.life; p.s.visible = k < 1; if (k >= 1) continue;
      p.x += p.vx * dt; p.z += p.vz * dt; p.y += (0.9 - k * 0.3) * dt; p.s.position.set(p.x, p.y, p.z); p.s.scale.setScalar(0.6 + k * 2.4);
      p.s.material.opacity = 0.8 * Math.min(1, k * 6) * (1 - k); p.s.material.color.setScalar(p.dark + k * 0.15);
    }
  }
}
