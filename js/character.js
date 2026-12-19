// Characters: sculpted parametric head, continuous skinned body, layered clothing, hair, beards and accessories.
// A "look" is a flat object (see LOOK_DEFAULTS). Every key here changes the generated 3D model.
import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from './util.js';

export const SKIN = ['#f3d6bd', '#e7c3a0', '#d6a77e', '#c08a5f', '#a87048', '#8a5a36', '#6b4428', '#4d2f1c'];
export const THOBE = ['#f7f7f2', '#f2efe6', '#ebe6da', '#dcd6c8', '#c9c1b0', '#8b8378', '#5c5f66', '#3d4a5c'];
export const ABAYA = ['#121214', '#1b1a1f', '#20202a', '#2a1f24'];
export const SHIRTS = ['#2d5d8a', '#8a2d2d', '#3d7a4a', '#e0d8c8', '#222222', '#6a4a8a', '#c08a2d', '#4a4f57', '#f2f2f2'];
export const PANTS = ['#2b2f3a', '#3a3328', '#1f2228', '#5b5348', '#2d3d55'];
export const HAIRCOL = ['#15100d', '#1b1410', '#2b1d14', '#3b2a1c', '#5a3d25', '#7a5a3a', '#a5834f', '#8c8c8c', '#d9d6cf'];
export const EYECOL = ['#3a2414', '#5a3a1c', '#7a5a2c', '#5f6b3a', '#3f6b52', '#4a7896', '#7d8f9c'];

// slider keys run from -1 to 1 (0 = average) unless noted
export const LOOK_DEFAULTS = {
  outfit: 'thobe', skin: SKIN[2], cloth: '#f7f7f2', pants: '#2b2f3a', head: 'ghutra', height: 1, hairColor: '#1b1410', female: false, age: 'adult',
  headW: 0, headH: 0, faceW: 0, jawW: 0, jawSq: 0, chin: 0, chinL: 0, cheekH: 0, cheek: 0, brow: 0,
  eyeSz: 0, eyeTilt: 0, eyeGap: 0, eyeDeep: 0, eyeCol: EYECOL[0], browTh: 0, browArch: 0, browY: 0,
  noseW: 0, noseL: 0, noseB: 0, nostril: 0, lipW: 0, lipT: 0, lipCol: 0, earSz: 0, earY: 0,
  freckles: 0, blemish: 0, wrinkle: 0, scar: 0, mole: 0, kohl: 0, flush: 0, under: 0, noseArch: 0,
  hair: 'short', hairLen: 0, hairLine: 0, hairTex: 0, beardSt: 'short', beardLen: 0, stache: 'full', burns: 0,
  shoulder: 0, chest: 0, waist: 0, arm: 0, leg: 0, muscle: 0, weight: 0, neck: 0, hips: 0, posture: 0,
  top: 'tshirt', bottom: 'jeans', topCol2: '#2b2f3a', collar: 'qatari', shoes: 'sandal', shoeCol: '#5a3c22', headCol: '#fbfbf8', bisht: 'none',
  watch: 'none', glasses: 'none', bag: 'none', bagCol: '#3a2a1c', ring: 'none', bracelet: 'none', misbaha: 'none', pen: 'none',
  vest: 'none', agal: 'black', veil: 'none', abayaSt: 'plain', trimCol: '#c9a03c',
};
// older saves used beard:true/false and head:'hair'
const ZERO = new Set(['kohl', 'flush', 'under']);
export function normLook(l) {
  const o = { ...LOOK_DEFAULTS, ...(l || {}) };
  if (l && l.beardSt === undefined) { const on = l.beard !== undefined ? l.beard : !o.female; o.beardSt = on ? 'short' : 'none'; o.stache = on ? 'full' : 'none'; }
  if (o.female) { o.beardSt = 'none'; o.stache = 'none'; if (!(l && l.hair)) o.hair = 'long'; }
  for (const k in LOOK_DEFAULTS) if (typeof LOOK_DEFAULTS[k] === 'number') o[k] = clamp(+o[k] || 0, k === 'height' ? 0.88 : ZERO.has(k) ? 0 : -1, k === 'height' ? 1.1 : k === 'scar' || k === 'mole' ? 3 : 1);
  if (o.head === 'hair') o.head = 'none';
  if (o.outfit === 'abaya' && !(l && l.shoes)) { o.shoes = 'dress'; o.shoeCol = '#1c1c1c'; }
  if (o.outfit === 'casual' && !(l && l.shoes)) { o.shoes = 'sneaker'; o.shoeCol = '#e8e8e8'; }
  return o;
}

export function randomLook(rng, kind) {
  const r = rng, P = a => a[Math.floor(r() * a.length) % a.length], g = (k = 1) => (r() + r() - 1) * k;
  if (!kind) { const v = r(); kind = v < 0.42 ? 'thobe' : v < 0.64 ? 'abaya' : 'casual'; }
  const female = kind === 'abaya' || (kind === 'casual' && r() < 0.28);
  const l = {
    outfit: kind, female, skin: P(SKIN.slice(1)), pants: P(PANTS), age: r() < 0.12 ? 'elder' : 'adult', height: 0.93 + r() * 0.12 - (female ? 0.04 : 0),
    cloth: kind === 'abaya' ? P(ABAYA) : kind === 'thobe' ? (r() < 0.75 ? P(THOBE.slice(0, 4)) : P(THOBE)) : P(SHIRTS),
    head: kind === 'thobe' ? (r() < 0.62 ? 'ghutra' : r() < 0.6 ? 'shemagh' : 'taqiyah') : kind === 'abaya' ? 'shayla' : (!female && r() < 0.2 ? 'cap' : female && r() < 0.6 ? 'shayla' : 'none'),
    hairColor: P(HAIRCOL.slice(0, 5)), eyeCol: P(EYECOL.slice(0, 4)),
    hair: female ? P(['long', 'bun', 'medium', 'bob', 'braid', 'wavy']) : P(['buzz', 'short', 'short', 'side', 'curly', 'fade', 'fade', 'slick', 'quiff', 'wavy']),
    beardSt: female ? 'none' : P(['none', 'stubble', 'short', 'short', 'full', 'goatee', 'boxed', 'boxed', 'anchor', 'pointed']), stache: female ? 'none' : P(['none', 'full', 'full', 'thin', 'chevron', 'pencil']),
    top: P(['tshirt', 'shirt', 'shirt', 'hoodie', 'jacket']), bottom: P(['jeans', 'trousers']), shoes: kind === 'thobe' ? (r() < 0.15 ? 'loafer' : 'sandal') : kind === 'abaya' ? P(['dress', 'flat', 'flat']) : P(['sneaker', 'sneaker', 'dress', 'loafer', 'boot']),
    shoeCol: kind === 'thobe' ? P(['#5a3c22', '#2a1a10', '#d8cbb8']) : P(['#1c1c1c', '#e8e8e8', '#5a3c22']), glasses: r() < 0.08 ? 'clear' : r() < 0.12 ? 'sun' : 'none',
    bag: r() < 0.1 && kind === 'casual' ? 'backpack' : 'none', watch: r() < 0.3 ? P(['gold', 'silver', 'black', 'rose', 'leather', 'smart', 'diamond']) : 'none',
  };
  if (kind === 'thobe' && r() < 0.08) { l.collar = r() < 0.75 ? 'sudani' : 'arragi'; l.head = r() < 0.6 ? 'imma' : 'taqiya'; l.cloth = '#f7f7f2'; l.headCol = '#fbfbf8'; l.shoes = r() < 0.5 ? 'sandal' : 'loafer'; } // Sudanese jalabiya or arragi, with an imma or a taqiya
  if (kind === 'thobe') { l.agal = r() < 0.3 ? 'tails' : 'black'; if (r() < 0.06) l.vest = P(['#1a1512', '#3a2a1c', '#5c5f66']); if (r() < 0.25) l.pen = P(['gold', 'silver']); if (r() < (l.age === 'elder' ? 0.5 : 0.1)) l.misbaha = P(['amber', 'black', 'green']); }
  if (female) { l.kohl = +(r() * 0.8).toFixed(2); if (l.head === 'shayla' && r() < (kind === 'abaya' ? 0.25 : 0.5)) l.head = 'hijab'; if (kind === 'abaya') { const v = r(); l.abayaSt = v < 0.25 ? 'trim' : v < 0.35 ? 'wide' : 'plain'; l.trimCol = P(['#c9a03c', '#d8d2c2', '#7a1018', '#2f5d3a']); if (r() < 0.12) l.veil = 'niqab'; } if (r() < 0.3) l.bracelet = 'gold'; }
  if (r() < 0.12) l.ring = P(['gold', 'silver']);
  for (const k of ['headW', 'headH', 'faceW', 'jawW', 'jawSq', 'chin', 'cheekH', 'cheek', 'eyeSz', 'eyeTilt', 'eyeGap', 'browTh', 'browArch', 'noseW', 'noseL', 'noseB', 'lipW', 'lipT', 'shoulder', 'chest', 'waist', 'arm']) l[k] = +g(0.8).toFixed(2);
  l.weight = +g(0.9).toFixed(2); if (l.age === 'elder') { l.hairColor = P(['#8c8c8c', '#d9d6cf']); l.wrinkle = 0.8; }
  return l;
}

// ---------------------------------------------------------------- small geometry kit
const gs = (d, s) => Math.exp(-d * d / (2 * s * s));
const V3 = THREE.Vector3;
const hash = (a, b, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
class Mesher { // vertex-coloured, skinned accumulator
  constructor() { this.p = []; this.c = []; this.i = []; this.si = []; this.sw = []; }
  v(x, y, z, col, b0 = 0, b1 = 0, w = 0) { this.p.push(x, y, z); this.c.push(col.r, col.g, col.b); this.si.push(b0, b1, 0, 0); this.sw.push(1 - w, w, 0, 0); return this.p.length / 3 - 1; }
  // rings: [{x,y,z,rx,rz,sq,b0,b1,w,col,fold}] top to bottom or any order
  loft(rings, n, capA = true, capB = true) {
    const start = [];
    for (const r of rings) {
      start.push(this.p.length / 3);
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2; let c = Math.sin(a), s = Math.cos(a);
        if (r.sq) { const e = 1 - r.sq * 0.35; c = Math.sign(c) * Math.abs(c) ** e; s = Math.sign(s) * Math.abs(s) ** e; }
        const f = r.fold ? 1 + r.fold * Math.sin(a * (r.fn || 5) + r.y * 9) : 1;
        const zf = s > 0 ? (r.zf ?? 1) : (r.zb ?? 1);
        this.v((r.x || 0) + c * r.rx * f, r.y, (r.z || 0) + s * r.rz * f * zf, r.col, r.b0, r.b1 ?? r.b0, r.w || 0);
      }
    }
    for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < n; k++) {
      const a = start[j] + k, b = start[j] + (k + 1) % n, c = start[j + 1] + k, d = start[j + 1] + (k + 1) % n;
      if (rings[j].y > rings[j + 1].y) this.i.push(a, c, b, b, c, d); else this.i.push(a, b, c, b, d, c);
    }
    const cap = (j, up) => { const r = rings[j], m = this.v(r.x || 0, r.y, r.z || 0, r.col, r.b0, r.b1 ?? r.b0, r.w || 0); for (let k = 0; k < n; k++) { const a = start[j] + k, b = start[j] + (k + 1) % n; if (up) this.i.push(m, a, b); else this.i.push(m, b, a); } };
    const down = rings[0].y > rings[rings.length - 1].y;
    if (capA) cap(0, down); if (capB) cap(rings.length - 1, !down);
  }
  geo(g, col, m, b0 = 0) { const q = g.index ? g : g, pos = q.attributes.position, base = this.p.length / 3, t = new V3(); for (let k = 0; k < pos.count; k++) { t.fromBufferAttribute(pos, k).applyMatrix4(m); this.v(t.x, t.y, t.z, col, b0); } if (q.index) for (const k of q.index.array) this.i.push(base + k); else for (let k = 0; k < pos.count; k++) this.i.push(base + k); }
  build(skinned) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (skinned) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); }
    g.setIndex(this.i); g.computeVertexNormals(); return g;
  }
}
const mat4 = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(sx, sy, sz));
const C = h => new THREE.Color(h);
const shade = (h, k) => C(h).multiplyScalar(k);

// ---------------------------------------------------------------- materials & textures (cached)
const cache = new Map();
const memo = (k, f) => { let v = cache.get(k); if (!v) { v = f(); cache.set(k, v); if (cache.size > 420) { const [o, w] = cache.entries().next().value; cache.delete(o); w?.dispose?.(); } } else { cache.delete(k); cache.set(k, v); } return v; }; // the one not used for the longest time goes first; if somebody still wears it, it is sent to the graphics card again
const weave = () => memo('weave', () => { // soft wrinkles and a fine weave, as one normal map
  const S = 512, h = new Float32Array(S * S), c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), d = x.createImageData(S, S);
  const wrap = v => v - S * Math.round(v / S);
  for (let k = 0; k < 150; k++) { // each wrinkle is a soft ridge, mostly running downwards
    const cx = hash(k, 1) * S, cy = hash(k, 2) * S, an = (hash(k, 3) - 0.5) * (k % 5 ? 0.7 : 2.6), len = 40 + hash(k, 4) * 90, wd = 5 + hash(k, 5) * 13, am = (0.4 + hash(k, 6)) * (hash(k, 7) < 0.4 ? -1 : 1) * wd * 0.16, ca = Math.cos(an), sa = Math.sin(an), R = len * 1.6;
    for (let j = -R | 0; j < R; j += 1) for (let i = -R | 0; i < R; i += 1) { const u = i * ca + j * sa + Math.sin(j * 0.03 + k) * 5, v = -i * sa + j * ca; if (Math.abs(u) > wd * 2.6 || Math.abs(v) > len * 1.5) continue; h[((cy + j + S * 2) % S | 0) * S + ((cx + i + S * 2) % S | 0)] += am * Math.exp(-u * u / (wd * wd) - v * v / (len * len) * 1.6); } }
  void wrap;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const p = (j * S + i) * 4, gx = h[j * S + (i + 1) % S] - h[j * S + (i + S - 1) % S], gy = h[((j + 1) % S) * S + i] - h[((j + S - 1) % S) * S + i], g1 = (i % 2 ? 7 : -7) + (hash(i, j) - 0.5) * 12, g2 = (j % 2 ? 7 : -7) + (hash(j, i, 3) - 0.5) * 12; d.data[p] = clamp(128 - gx * 100 + g1, 0, 255); d.data[p + 1] = clamp(128 + gy * 100 + g2, 0, 255); d.data[p + 2] = 232; d.data[p + 3] = 255; }
  x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 6, 1 / 6); t.anisotropy = 4; return t;
});
const M = {
  get cloth() { return memo('m.cloth', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide })); },
  get hair() { return memo('m.hair', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide })); },
  get metal() { return memo('m.metal', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.9 })); },
  get lens() { return memo('m.lens', () => new THREE.MeshStandardMaterial({ color: 0xcfe0ea, transparent: true, opacity: 0.18, roughness: 0.05, side: THREE.DoubleSide })); },
  get sun() { return memo('m.sun', () => new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.08, metalness: 0.5, side: THREE.DoubleSide })); },
};
function eyeTexture(col) {
  return memo('eye' + col, () => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#d9cfc6'; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = 'rgba(190,90,80,0.18)'; for (let k = 0; k < 14; k++) { x.beginPath(); const a = k / 14 * 6.28; x.moveTo(64 + Math.cos(a) * 62, 64 + Math.sin(a) * 62); x.lineTo(64 + Math.cos(a + 0.2) * 34, 64 + Math.sin(a + 0.2) * 34); x.stroke(); }
    const R = 29, g = x.createRadialGradient(64, 64, 6, 64, 64, R); const b = C(col); const s = k => `rgb(${b.clone().convertLinearToSRGB().toArray().map(v => Math.min(255, v * k * 255) | 0)})`;
    const raw = new THREE.Color(col).getStyle(); void s; g.addColorStop(0, raw); g.addColorStop(0.7, raw); g.addColorStop(1, '#1a120c');
    x.fillStyle = g; x.beginPath(); x.arc(64, 64, R, 0, 7); x.fill();
    x.lineWidth = 0.7; x.strokeStyle = 'rgba(255,220,170,0.13)'; for (let k = 0; k < 30; k++) { const a = k / 40 * 6.28; x.beginPath(); x.moveTo(64 + Math.cos(a) * 11, 64 + Math.sin(a) * 11); x.lineTo(64 + Math.cos(a) * (R - 3), 64 + Math.sin(a) * (R - 3)); x.stroke(); }
    x.fillStyle = '#050404'; x.beginPath(); x.arc(64, 64, 12, 0, 7); x.fill();
    const sh = x.createLinearGradient(0, 34, 0, 74); sh.addColorStop(0, 'rgba(40,22,16,0.75)'); sh.addColorStop(1, 'rgba(40,22,16,0)'); x.fillStyle = sh; x.fillRect(0, 0, 128, 80);
    x.fillStyle = 'rgba(255,255,255,0.85)'; x.beginPath(); x.arc(57, 57, 3.2, 0, 7); x.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
}
// face features in head space (metres, origin = centre of the head, +z front)
function feat(L) {
  const s = L.female ? 1 : 0;
  return {
    ex: 0.0315 * (1 + L.eyeGap * 0.14), ey: 0.004, er: 0.0122 * (1 + L.eyeSz * 0.16 + s * 0.06), tilt: L.eyeTilt * 0.22,
    by: 0.0235 + L.browY * 0.005, nl: 0.039 * (1 + L.noseL * 0.2), nw: 0.0105 * (1 + L.noseW * 0.4 - s * 0.1), nb: 0.0055 * (1 + L.noseB * 1.1 - s * 0.2),
    my: -0.0655 - L.noseL * 0.003, lw: 0.0235 * (1 + L.lipW * 0.22), lt: 0.0058 * (1 + L.lipT * 0.65 + s * 0.3),
  };
}
const FW = 0.2, FH = 0.28; // metres covered by the face texture
function faceTexture(L, hi) {
  const keys = ['skin', 'female', 'freckles', 'blemish', 'wrinkle', 'scar', 'mole', 'browTh', 'browArch', 'browY', 'lipW', 'lipT', 'lipCol', 'noseL', 'eyeGap', 'eyeSz', 'eyeTilt', 'hairColor', 'beardSt', 'stache', 'burns', 'hair', 'age', 'kohl', 'flush', 'under'];
  return memo('face' + hi + keys.map(k => typeof L[k] === 'number' ? (hi ? L[k].toFixed(2) : Math.round(L[k] * 2)) : L[k]).join('|'), () => {
    const S = hi ? 1024 : 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), F = feat(L);
    const X = v => (v / FW + 0.5) * S, Y = v => (0.5 - v / FH) * S, U = v => v / FW * S;
    const sk = new THREE.Color(L.skin), st = (k, a = 1, r = 0) => { const q = sk.clone().convertLinearToSRGB(); return `rgba(${clamp(q.r * k + r, 0, 1) * 255 | 0},${clamp(q.g * k, 0, 1) * 255 | 0},${clamp(q.b * k, 0, 1) * 255 | 0},${a})`; };
    x.fillStyle = st(1); x.fillRect(0, 0, S, S);
    const blob = (px, py, r, fill, ry = r) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, fill); g.addColorStop(1, fill.replace(/[\d.]+\)$/, '0)')); x.save(); x.translate(X(px), Y(py)); x.scale(U(r), U(ry) * FW / FH); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore(); };
    for (const s of [-1, 1]) { blob(s * 0.045, -0.03, 0.03, st(0.97, 0.5, 0.09)); blob(s * F.ex, F.ey - 0.011, 0.02, st(0.8, 0.45), 0.011); blob(s * F.ex, F.ey + 0.01, 0.022, st(0.82, 0.4), 0.012); }
    blob(0, -F.nl, 0.016, st(0.96, 0.5, 0.08)); blob(0, -0.1, 0.03, st(0.94, 0.4)); blob(0, 0.06, 0.05, st(1.05, 0.35));
    const n = hi ? 26000 : 1500; for (let k = 0; k < n; k++) { x.fillStyle = hash(k, 1) < 0.5 ? st(0.86, 0.12) : st(1.1, 0.12); x.fillRect(hash(k, 2) * S, hash(k, 3) * S, hi ? 2 : 1, hi ? 2 : 1); }
    if (L.blemish > 0) for (let k = 0; k < L.blemish * 60; k++) blob((hash(k, 5) - 0.5) * 0.13, (hash(k, 6) - 0.6) * 0.15, 0.0012 + hash(k, 7) * 0.002, st(0.75, 0.55, 0.12));
    if (L.freckles > 0) for (let k = 0; k < L.freckles * 260; k++) { const a = (hash(k, 8) + hash(k, 9) - 1) * 0.07; blob(a, -0.012 + (hash(k, 10) + hash(k, 11) - 1) * 0.03, 0.0008 + hash(k, 12) * 0.0011, st(0.62, 0.75, 0.04)); }
    const line = (pts, w, col) => { x.strokeStyle = col; x.lineWidth = Math.max(1, U(w)); x.lineCap = 'round'; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(X(p[0]), Y(p[1])) : x.moveTo(X(p[0]), Y(p[1]))); x.stroke(); };
    const wr = Math.max(L.wrinkle, L.age === 'elder' ? 0.7 : 0);
    if (wr > 0.02) { for (let j = 0; j < 3; j++) line(Array.from({ length: 9 }, (_, i) => [(i / 8 - 0.5) * 0.075, 0.05 + j * 0.011 + Math.sin(i * 0.9 + j) * 0.0012]), 0.0011, st(0.66, 0.5 * wr)); for (const s of [-1, 1]) { line([[s * 0.018, -0.036], [s * 0.028, -0.052], [s * 0.032, -0.07]], 0.0016, st(0.66, 0.6 * wr)); for (let j = -1; j < 2; j++) line([[s * (F.ex + 0.017), F.ey + j * 0.003], [s * (F.ex + 0.027), F.ey + j * 0.008]], 0.0009, st(0.66, 0.6 * wr)); } }
    const V = v => v / FH * S, kc = `rgba(12,8,8,${(0.9 * L.kohl).toFixed(3)})`;
    if (L.flush > 0) for (const s of [-1, 1]) blob(s * 0.046, -0.03, 0.026, `rgba(196,64,70,${(0.3 * L.flush).toFixed(3)})`, 0.02);
    if (L.under > 0) for (const s of [-1, 1]) blob(s * F.ex, F.ey - 0.0145, 0.017, st(0.6, 0.55 * L.under, 0.02), 0.0065);
    if (L.kohl > 0) for (const s of [-1, 1]) { x.strokeStyle = kc; x.lineWidth = Math.max(1, U(0.0009 + L.kohl * 0.0008)); x.beginPath(); x.ellipse(X(s * F.ex), Y(F.ey + 0.0006), U(F.er * 1.1), V(F.er * 0.64), -s * F.tilt, Math.PI * 1.05, Math.PI * 1.95); x.stroke(); x.globalAlpha = 0.55; x.lineWidth = Math.max(1, U(0.0006 + L.kohl * 0.0005)); x.beginPath(); x.ellipse(X(s * F.ex), Y(F.ey + 0.0006), U(F.er * 1.08), V(F.er * 0.6), -s * F.tilt, Math.PI * 0.1, Math.PI * 0.9); x.stroke(); x.globalAlpha = 1; line([[s * (F.ex + F.er * 1.05), F.ey + 0.0008], [s * (F.ex + F.er * 1.05 + 0.006), F.ey + 0.0035]], 0.0008 + L.kohl * 0.0007, kc); }
    // lips
    const lip = new THREE.Color(L.skin).lerp(new THREE.Color(L.female ? '#a8383f' : '#8a4038'), 0.42 + L.lipCol * 0.4).getStyle();
    x.fillStyle = lip; x.beginPath(); const cy = F.my + 0.0024; x.moveTo(X(-F.lw), Y(cy)); x.quadraticCurveTo(X(-F.lw * 0.5), Y(F.my + F.lt * 1.2), X(-0.004), Y(F.my + F.lt * 1.2)); x.lineTo(X(0), Y(F.my + F.lt * 0.95)); x.lineTo(X(0.004), Y(F.my + F.lt * 1.25)); x.quadraticCurveTo(X(F.lw * 0.5), Y(F.my + F.lt * 1.2), X(F.lw), Y(cy)); x.bezierCurveTo(X(F.lw * 0.55), Y(F.my - F.lt * 2), X(-F.lw * 0.55), Y(F.my - F.lt * 2), X(-F.lw), Y(cy)); x.fill();
    line([[-F.lw * 1.04, F.my + 0.003], [-F.lw * 0.72, F.my + 0.0008], [-F.lw * 0.35, F.my - 0.0004], [0, F.my + 0.0003], [F.lw * 0.35, F.my - 0.0004], [F.lw * 0.72, F.my + 0.0008], [F.lw * 1.04, F.my + 0.003]], 0.0012, 'rgba(60,20,16,0.7)');
    for (const s of [-1, 1]) blob(s * F.nw * 0.62, -F.nl - 0.0025, 0.0032 * (1 + L.nostril * 0.3 || 1), 'rgba(30,12,8,0.85)', 0.002);
    // eyebrows drawn as individual hairs
    const hc = new THREE.Color(L.hairColor).getStyle(), th = (0.0036 + L.browTh * 0.0021) * (L.female ? 0.72 : 1.1), nh = hi ? 190 : 46;
    for (const s of [-1, 1]) for (let k = 0; k < nh; k++) { const t = k / nh, bx = s * (0.0115 + t * 0.037), arch = Math.sin(t * 2.4) * (0.004 + L.browArch * 0.004) - t * 0.0035; const by = F.by + arch + (hash(k, s, 2) - 0.5) * th * 2 * (1 - t * 0.6); line([[bx, by], [bx + s * 0.005, by + 0.0022 * (1 - t * 1.6)]], hi ? 0.0006 : 0.0011, hc.replace('rgb', 'rgba').replace(')', ',0.85)')); }
    // stubble / beard root shadow
    if (L.beardSt !== 'none' || L.stache !== 'none') { const m = hi ? 9000 : 900; for (let k = 0; k < m; k++) { const px = (hash(k, 21) - 0.5) * 0.17, py = -0.03 - hash(k, 22) * 0.1; const w = beardMask(L, px, py, F); if (hash(k, 23) < w) line([[px, py], [px + px * 0.01, py - 0.0016]], hi ? 0.0005 : 0.001, hc.replace('rgb', 'rgba').replace(')', L.beardSt === 'stubble' ? ',0.55)' : ',0.7)')); } }
    if (L.scar) { const P = [[], [[0.028, 0.034], [0.034, 0.012], [0.039, -0.016]], [[-0.05, -0.02], [-0.04, -0.034], [-0.034, -0.052]], [[-0.004, -0.086], [0.012, -0.098]]][L.scar] || []; if (P.length) { line(P, 0.003, st(0.72, 0.7, 0.1)); line(P, 0.0013, st(1.25, 0.9, 0.08)); } }
    if (L.mole) { const p = [0, [0.036, -0.046], [-0.018, -0.052], [0.012, -0.088]][L.mole]; if (p) blob(p[0], p[1], 0.0022, 'rgba(45,22,12,0.95)'); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  });
}
function beardMask(L, x, y, F) { // 0..1 coverage of facial hair at a face position
  const ax = Math.abs(x), b = L.beardSt, lipZone = ax < F.lw + 0.004 && y < F.my + F.lt * 1.6 && y > F.my - F.lt * 2.7;
  let w = 0;
  if (L.stache !== 'none') { const h = { thin: 0.0035, pencil: 0.0022, chevron: 0.0095 }[L.stache] || 0.0068, w2 = F.lw + ({ handlebar: 0.013, chevron: 0.006, pencil: 0.0005 }[L.stache] ?? 0.004); if (ax < w2) w = Math.max(w, gs(y - (F.my + F.lt * 1.3 + h * 0.75 - ax * 0.09), h * 0.62)); if (L.stache === 'handlebar' && ax > F.lw && ax < F.lw + 0.011 && y < F.my && y > F.my - 0.024) w = 0.9; }
  if (lipZone) return y > F.my ? w : 0;
  const side = y < 0.01 + L.burns * 0.02 && ax > 0.066;
  const full = y < -0.038 - (0.062 - Math.min(ax, 0.062)) * 0.55;
  if (b === 'full' || b === 'long' || b === 'short' || b === 'stubble' || b === 'pointed') { if (full || side) w = Math.max(w, 0.95); if (ax < 0.034 && ax > F.lw && y < F.my + 0.012) w = Math.max(w, 0.9); }
  if (b === 'goatee' && ax < 0.021 && y < F.my - F.lt * 2.5) w = Math.max(w, 0.95);
  if (b === 'circle' && ((ax < 0.024 && y < F.my - F.lt * 2.5) || (ax > F.lw && ax < F.lw + 0.009 && y < F.my + 0.014))) w = Math.max(w, 0.95);
  if (b === 'strap' && (side || (y < -0.07 - (0.05 - Math.min(0.05, ax)) * 0.62))) w = Math.max(w, 0.9);
  if (b === 'boxed' && ((y < -0.03 - (0.062 - Math.min(ax, 0.062)) * 0.3) || side || (ax < 0.034 && ax > F.lw && y < F.my + 0.012))) w = Math.max(w, 0.95);
  if (b === 'anchor' && ((ax < 0.024 && y < F.my - F.lt * 2.4) || (ax < 0.056 && y < -0.094 - Math.max(0, ax - 0.024) * 0.25))) w = Math.max(w, 0.95);
  return w;
}

// ---------------------------------------------------------------- head
const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h); };
function headSurface(L, theta, phi, out, F) { // phi 0 = front; returns position on the sculpted head
  const st = Math.sin(theta), ct = Math.cos(theta), f = L.female ? 1 : 0;
  const rx = 0.0765 * (1 + L.headW * 0.09 - f * 0.03), ry = 0.118 * (1 + L.headH * 0.07), rz = 0.097;
  let x = st * Math.sin(phi) * rx, y = ct * ry, z = st * Math.cos(phi) * rz;
  const front = smoothstep(-0.15, 0.55, Math.cos(phi)), low = smoothstep(0.02, -0.105, y);
  // skull: fuller back, flatter sides and forehead
  if (z < 0) z *= 1.07 - low * 0.42;
  if (y > 0.02 && z > 0) z += (0.006 + L.brow * 0.006) * gs(y - 0.06, 0.03) * front;
  // face width, cheek and jaw taper
  const taper = low * (0.3 - L.jawW * 0.12 - L.jawSq * 0.07 + f * 0.05 - L.weight * 0.04) + smoothstep(-0.01, -0.06, y) * 0.04;
  x *= 1 - taper * (0.55 + 0.45 * front); x *= 1 + L.faceW * 0.07 * gs(y + 0.02, 0.05);
  if (y < -0.05) { const q = smoothstep(-0.05, -0.1, y); z = z > 0 ? z * (1 - q * 0.02) + q * 0.004 : z; y = Math.max(y, -0.112 - (L.chinL * 0.009) * front); }
  x += Math.sign(x) * (0.004 + L.jawSq * 0.005 + L.jawW * 0.003) * gs(y + 0.072, 0.018) * smoothstep(0.02, 0.05, Math.abs(x)) * (z > -0.02 ? 1 : 0);
  if (z > 0.01) {
    const ax = Math.abs(x), g2 = (cx, cy, sx, sy) => gs(ax - cx, sx) * gs(y - cy, sy);
    z -= 0.0035 * smoothstep(0.02, -0.02, y) * gs(x, 0.05); // flatten mid face
    z += (0.0052 - f * 0.0028 + L.brow * 0.002) * g2(0.027, F.by - 0.001, 0.02, 0.0065);
    z -= (0.0122 + L.eyeDeep * 0.0035) * g2(F.ex, F.ey, 0.0135, 0.0098);
    z += (0.005 + L.cheekH * 0.005) * g2(0.046, -0.014 + L.cheekH * 0.004, 0.015, 0.0125); x += Math.sign(x) * (L.cheekH * 0.003) * g2(0.055, -0.014, 0.02, 0.014);
    const ck = (L.cheek * 0.0065 + L.weight * 0.004) * g2(0.042, -0.046, 0.018, 0.02); z += ck; x += Math.sign(x) * ck * 0.9;
    // nose: bridge, tip and wings
    if (y < 0.026 && y > -F.nl - 0.016) {
      const t = clamp((0.02 - y) / (0.02 + F.nl), 0, 1), w = lerp(0.0056, F.nw * 0.74, t * t);
      z += (lerp(F.nb, 0.0195 + L.noseB * 0.002, t ** 1.25)) * gs(x, w) * smoothstep(-F.nl - 0.011, -F.nl + 0.001, y) * smoothstep(0.026, 0.012, y);
      z += 0.0085 * (1 + L.nostril * 0.35) * gs(ax - F.nw * 0.86, 0.0042) * gs(y + F.nl - 0.0015, 0.0052);
      z += L.noseArch * 0.0062 * gs(x, 0.007) * gs(y + F.nl * 0.36, 0.0095); // hump on the bridge (arched) or a scooped bridge
    }
    // mouth and chin
    z += 0.0045 * gs(x, 0.026) * gs(y - F.my, 0.016);
    const lw = gs(x, F.lw * 0.62); z += lw * ((0.0042 + L.lipT * 0.0016) * gs(y - F.my - F.lt * 0.85, F.lt * 0.62) + (0.0052 + L.lipT * 0.002) * gs(y - F.my + F.lt * 1.25, F.lt * 0.85) - 0.0052 * gs(y - F.my, 0.0017) - 0.0014 * gs(y - F.my + F.lt * 3.4, 0.0045));
    z += (0.0078 + L.chin * 0.0068 - f * 0.0015) * gs(x, 0.0165 + L.jawSq * 0.004) * gs(y + 0.099 + L.chinL * 0.006, 0.0125);
  }
  return out.set(x, y, z);
}
function headGrid(L, nx, ny) {
  const F = feat(L), P = [], v = new V3();
  for (let j = 0; j <= ny; j++) {
    const tj = j / ny, th = Math.PI * (tj + 0.11 * Math.sin(2 * Math.PI * tj) * -0.25 + 0); // slightly denser mid rows
    for (let i = 0; i <= nx; i++) { const s = i / nx * 2 - 1, ph = Math.PI * (0.42 * s + 0.58 * s * s * s); headSurface(L, clamp(th, 0.0001, Math.PI - 0.0001), ph, v, F); P.push(v.x, v.y, v.z, ph); }
  }
  return { P, nx, ny, F };
}
function gridGeo(G, fn) { // fn(x,y,z,phi,i) -> [x,y,z] | null to drop; returns geometry with face uv
  const { P, nx, ny } = G, pos = [], uv = [], idx = [], keep = [];
  for (let k = 0; k < P.length; k += 4) { const r = fn ? fn(P[k], P[k + 1], P[k + 2], P[k + 3], k / 4) : [P[k], P[k + 1], P[k + 2]]; keep.push(!r || r[3] !== 0); const q = r || [0, 0, 0]; pos.push(q[0], q[1], q[2]); uv.push(P[k + 2] > -0.02 ? q[0] / FW + 0.5 : 0.5 + Math.sign(P[k]) * 0.46, q[1] / FH + 0.5); }
  const w = nx + 1; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; if (!(keep[a] || keep[b] || keep[c] || keep[d])) continue; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  // weld normals across the back seam
  const n = g.attributes.normal; for (let j = 0; j <= ny; j++) { const a = j * w, b = a + nx; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
const colorize = (g, fn) => { const p = g.attributes.position, c = []; for (let k = 0; k < p.count; k++) { const q = fn(p.getX(k), p.getY(k), p.getZ(k), k); c.push(q.r, q.g, q.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };

const HAIR = { // [volume top, volume side, lowest y at the back, noise, frequency]
  buzz: [0.0025, 0.002, -0.045, 0, 1], short: [0.015, 0.008, -0.05, 0.004, 60], side: [0.022, 0.007, -0.05, 0.004, 45], curly: [0.026, 0.018, -0.055, 0.012, 95], afro: [0.055, 0.05, -0.065, 0.012, 80],
  medium: [0.02, 0.018, -0.1, 0.005, 50], long: [0.018, 0.017, -0.11, 0.004, 45], bun: [0.009, 0.007, -0.055, 0.002, 45], pony: [0.01, 0.008, -0.055, 0.002, 45], receding: [0.009, 0.007, -0.05, 0.003, 60],
  fade: [0.017, 0.0012, -0.045, 0.003, 70], slick: [0.011, 0.006, -0.058, 0.0012, 26], quiff: [0.016, 0.005, -0.05, 0.003, 50], wavy: [0.022, 0.017, -0.095, 0.01, 30], bob: [0.02, 0.021, -0.1, 0.003, 40], braid: [0.009, 0.007, -0.055, 0.002, 45],
};
function hairline(L, phi) { const a = Math.abs(phi), up = L.hairLine * 0.018; // y of the hair edge around the head
  const st = L.hair === 'receding' ? 0.026 : 0; const temple = gs(a - 0.62, 0.2) * (0.012 + st); if (a < 1.05) return 0.061 + up + temple + (L.hair === 'receding' ? 0.01 : 0) - a * 0.006; if (a < 1.5) return lerp(0.054 + up, -0.012 - L.burns * 0.02, (a - 1.05) / 0.45); return null; }

function buildHead(L, B, hi, add) {
  const nx = hi ? 100 : 34, ny = hi ? 78 : 30, G = headGrid(L, nx, ny), F = G.F, hy = 0.125, hc = new THREE.Color(L.hairColor);
  const place = (g, mat, cast = true) => { g.translate(0, hy, 0.006); return add(B.head, g, mat, cast); };
  const covered = ['ghutra', 'shemagh', 'shayla', 'hijab'].includes(L.head);
  const skinM = memo('skinm' + hi + faceTexture(L, hi).uuid, () => new THREE.MeshPhysicalMaterial({ map: faceTexture(L, hi), roughness: 0.56, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ff9a7a') }));
  place(gridGeo(G), skinM);
  // eyes with lids
  const v = new V3(), eyeZ = (() => { let best = 0; for (let k = 0; k < G.P.length; k += 4) if (G.P[k + 2] > 0 && Math.abs(G.P[k] - F.ex) < 0.008 && Math.abs(G.P[k + 1] - F.ey) < 0.008) best = Math.max(best, G.P[k + 2]); return best || 0.075; })();
  const eg = memo('eyegeo', () => { const g = new THREE.SphereGeometry(1, 20, 16); const p = g.attributes.position, u = g.attributes.uv; for (let k = 0; k < p.count; k++) u.setXY(k, p.getX(k) * 0.5 + 0.5, p.getZ(k) > 0 ? p.getY(k) * 0.5 + 0.5 : 0.02); return g; });
  const em = memo('eyem' + L.eyeCol, () => new THREE.MeshPhysicalMaterial({ map: eyeTexture(L.eyeCol), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 }));
  const lidUp = memo('lidu', () => new THREE.SphereGeometry(1.07, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)), lidDn = memo('lidd', () => new THREE.SphereGeometry(1.06, 18, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5));
  const lidM = memo('lidm' + L.skin, () => new THREE.MeshStandardMaterial({ color: new THREE.Color(L.skin).multiplyScalar(0.86), roughness: 0.6 }));
  const lashM = memo('lash', () => new THREE.MeshStandardMaterial({ color: 0x0d0908, roughness: 0.9 }));
  this.lids = []; this.hangs = []; const hangs = (m, y0, y1) => { if (hi) this.hangs.push({ m, y0, y1, base: Float32Array.from(m.geometry.attributes.position.array) }); };
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(s * F.ex, hy + F.ey, eyeZ - F.er * 0.62 + 0.006); e.rotation.z = s * F.tilt; e.scale.set(F.er * 1.08, F.er, F.er); B.head.add(e);
    const ball = new THREE.Mesh(eg, em); ball.userData.keep = 1; e.add(ball);
    const up = new THREE.Mesh(lidUp, lidM); up.userData.keep = 1; up.rotation.x = this.lidX = L.female ? -0.3 : -0.25; e.add(up); const dn = new THREE.Mesh(lidDn, lidM); dn.userData.keep = 1; dn.rotation.x = 0.36; e.add(dn);
    if (hi) { const la = new THREE.Mesh(memo('lashg', () => new THREE.TorusGeometry(1.075, 0.045, 5, 18, Math.PI)), lashM); la.userData.keep = 1; la.rotation.x = Math.PI / 2; la.rotation.z = 0; up.add(la); la.scale.setScalar(1 + (L.female ? 0.06 : 0) + L.kohl * 0.05); }
    this.lids.push(up); ball.userData.eye = 1;
  }
  // ears
  if (!covered || hi) {
    const ear = memo('earg', () => { const t = new Mesher(), w = C('#ffffff'); t.geo(new THREE.TorusGeometry(0.0155, 0.0042, 8, 18), w, mat4(0, 0, 0, 0.72, 1.15, 0.9)); t.geo(new THREE.SphereGeometry(0.0135, 10, 8), shade('#ffffff', 0.82), mat4(0, -0.001, -0.002, 0.72, 1.1, 0.35)); t.geo(new THREE.SphereGeometry(0.0065, 8, 6), w, mat4(0, -0.019, 0, 1, 1, 0.7)); return t.build(); });
    const eM = memo('earm' + L.skin, () => new THREE.MeshStandardMaterial({ vertexColors: true, color: new THREE.Color(L.skin), roughness: 0.6 }));
    for (const s of [-1, 1]) { const m = new THREE.Mesh(ear, eM); m.userData.keep = 1; m.castShadow = hi; const k = 1 + L.earSz * 0.28; m.scale.setScalar(k); m.position.set(s * 0.0755 * (1 + L.headW * 0.09 + L.faceW * 0.03), hy + 0.001 + L.earY * 0.008, -0.004); m.rotation.y = s * 1.15; if (!covered) B.head.add(m); }
  }
  // hair shell grown from the scalp
  const H = HAIR[L.hair];
  if (H && !covered) {
    const len = 1 + L.hairLen * 0.6, hat = L.head === 'cap' || L.head === 'taqiyah' || L.head === 'taqiya' || L.head === 'imma', tx = 1 + L.hairTex;
    const g = gridGeo(G, (x, y, z, ph, i) => {
      const a = Math.abs(ph), line = hairline(L, ph), back = a > 1.5; const lowBack = H[2] - (back && L.hairLen > 0 && H[2] < -0.09 ? L.hairLen * 0.02 : 0);
      const edge = back ? y - lowBack : y - line; const m = smoothstep(-0.004, 0.012, edge); if (edge < -0.012) return [x * 0.96, y, z * 0.96, 0];
      const top = L.hair === 'fade' ? smoothstep(0.048, 0.072, y) : smoothstep(0.02, 0.1, y); let o = lerp(H[1], H[0], top) * len; if (L.hair === 'side') o *= 1 + 0.6 * smoothstep(-0.05, 0.05, x) * top;
      if (L.hair === 'quiff') o += 0.024 * len * smoothstep(0.045, 0.095, y) * gs(a, 0.5);
      if (L.hair === 'medium' || L.hair === 'long' || L.hair === 'wavy' || L.hair === 'bob') o *= 1 - 0.35 * gs(a, 0.35);
      const no = H[3] * tx * (0.5 + 0.5 * Math.sin(x * H[4] * 4 + Math.sin(y * H[4] * 2.4) * 2) * Math.cos(z * H[4] * 3.4 + y * H[4])) + (hash(i, 7) - 0.5) * H[3] * 0.5;
      if (hat && y > 0.035) o = Math.min(o, 0.004); const k = -0.003 + (o + no + (L.hair === 'slick' ? 0.001 * Math.sin(x * 520) : 0)) * m, l = Math.hypot(x, y * 0.9, z) || 1; return [x + x / l * k, y + y / l * k, z + z / l * k, 1];
    });
    place(colorize(g, (x, y, z, k) => hc.clone().multiplyScalar(0.78 + 0.5 * hash(Math.round(Math.atan2(x, z) * 34), L.hair === 'curly' || L.hair === 'afro' || L.hair === 'wavy' ? Math.round(y * 160) : 1) + y * 0.8)), M.hair);
    const tail = (rings, n = 12) => { const t = new Mesher(); t.loft(rings.map(r => ({ ...r, col: hc.clone().multiplyScalar(0.8 + r.y * 0.8 + 0.1), b0: 0, fold: 0.1, fn: 7 })), n); hangs(add(B.head, t.build(), M.hair), hy + 0.03, hy - 0.12); };
    if (L.hair === 'bun') { const t = new Mesher(); t.geo(new THREE.SphereGeometry(0.034 * len, 14, 10), hc.clone().multiplyScalar(0.95), mat4(0, hy + 0.045, -0.105)); add(B.head, t.build(), M.hair); }
    if (L.hair === 'pony') tail([{ y: hy + 0.05, z: -0.1, rx: 0.018, rz: 0.018 }, { y: hy + 0.03, z: -0.135, rx: 0.027, rz: 0.023 }, { y: hy - 0.08, z: -0.14, rx: 0.027, rz: 0.02 }, { y: hy - 0.2 * len, z: -0.12, rx: 0.008, rz: 0.008 }]);
    if (L.hair === 'long' || L.hair === 'medium') { const d = L.hair === 'long' ? 0.28 : 0.09; tail([{ y: hy + 0.02, z: -0.045, rx: 0.086, rz: 0.062 }, { y: hy - 0.06, z: -0.05, rx: 0.09, rz: 0.058 }, { y: hy - 0.06 - d * len * 0.5, z: -0.062, rx: 0.096, rz: 0.044 }, { y: hy - 0.06 - d * len, z: -0.07, rx: 0.078, rz: 0.026 }], 20); }
    if (L.hair === 'wavy') tail([{ y: hy + 0.02, z: -0.048, rx: 0.085, rz: 0.06 }, { y: hy - 0.05, z: -0.054, rx: 0.088, rz: 0.054 }, { y: hy - 0.1 * len, z: -0.06, rx: 0.084, rz: 0.044 }, { y: hy - 0.14 * len, z: -0.064, rx: 0.066, rz: 0.028 }], 20);
    if (L.hair === 'bob') tail([{ y: hy + 0.02, z: -0.04, rx: 0.088, rz: 0.066 }, { y: hy - 0.04, z: -0.042, rx: 0.095, rz: 0.066 }, { y: hy - 0.095 * len, z: -0.045, rx: 0.101, rz: 0.062 }, { y: hy - 0.112 * len, z: -0.045, rx: 0.092, rz: 0.054 }], 20);
    if (L.hair === 'braid') { const R = [{ y: hy + 0.045, z: -0.098, rx: 0.02, rz: 0.02 }]; for (let k = 0; k < 11; k++) R.push({ y: hy + 0.02 - k * 0.032 * len, z: -0.112, rx: (k % 2 ? 0.013 : 0.02) * (1 - k * 0.035), rz: (k % 2 ? 0.012 : 0.017) * (1 - k * 0.035) }); R.push({ y: hy + 0.02 - 11 * 0.032 * len - 0.03, z: -0.118, rx: 0.004, rz: 0.004 }); tail(R, 10); }
  }
  // beard & moustache shells
  if (L.beardSt !== 'none' && L.beardSt !== 'stubble' || L.stache !== 'none') {
    const Ls = { short: 0.0035, goatee: 0.008, circle: 0.006, strap: 0.0035, full: 0.0115, long: 0.02, stubble: 0, boxed: 0.006, anchor: 0.005, pointed: 0.012 }[L.beardSt] || 0, bl = Ls * (1 + L.beardLen * 0.6), lb = { ...L, beardSt: L.beardSt === 'stubble' ? 'none' : L.beardSt };
    const g = gridGeo(G, (x, y, z, ph, i) => { if (y > 0.04 || z < -0.035) return [x * 0.96, y, z * 0.96, 0]; let w = 0; for (let q = 0; q < 9; q++) w += beardMask(lb, x + (q % 3 - 1) * 0.0042, y + ((q / 3 | 0) - 1) * 0.0042, F) / 9; if (w < 0.02) return [x * 0.985, y, z - 0.0022, 0]; const isM = y > F.my && Math.abs(x) < F.lw + 0.01; const k = (isM ? ({ chevron: 0.0052, pencil: 0.0018 }[L.stache] || 0.0036) : bl) * smoothstep(0.3, 0.95, w) * (0.85 + 0.3 * hash(i, 3)) - 0.002 * (1 - smoothstep(0.1, 0.5, w)); const dn = isM ? 0 : smoothstep(-0.07, -0.11, y) * bl * (L.beardSt === 'long' ? 3.2 : L.beardSt === 'pointed' ? 1.1 + 2.6 * gs(x, 0.016) : 1.1); return [x * (1 + k * 4), y - dn, z + k * (z > 0.03 ? 1 : 0.4), 1]; });
    place(colorize(g, (x, y, z, k) => hc.clone().multiplyScalar(0.72 + 0.6 * hash(Math.round(x * 900), Math.round(z * 250)))), M.hair);
  }
  // ---- headwear
  if (L.head === 'ghutra' || L.head === 'shemagh') {
    const n = hi ? 48 : 26, rows = hi ? 16 : 9, pos = [], uv = [], idx = [], gap = 0.92;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) {
      const t = j / rows, u = i / n, a = gap + u * (Math.PI * 2 - 2 * gap); let x, y, z;
      if (t < 0.3) { const q = t / 0.3, th = 0.02 + q * 1.42, aa = lerp(u * Math.PI * 2, a, smoothstep(0.45, 1, q)); x = Math.sin(th) * Math.sin(aa) * 0.0905; y = Math.cos(th) * 0.131 + 0.004; z = Math.sin(th) * Math.cos(aa) * 0.112; }
      else { const q = (t - 0.3) / 0.7, fl = 1 + q * 0.95 + Math.sin(a * 7) * 0.045 * q + Math.sin(a * 13 + 1) * 0.03 * q; const side = Math.abs(Math.sin(a)); x = Math.sin(a) * 0.0905 * (1 + (fl - 1) * 0.8); z = Math.cos(a) * 0.112 * (1 + (fl - 1) * (Math.cos(a) < 0 ? 0.42 : 0.5)); y = 0.02 - q * (Math.cos(a) < 0 ? 0.33 : 0.25 + 0.05 * side); }
      pos.push(x, y, z); uv.push(u * 6, t * 4);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const red = L.head === 'shemagh', col = red ? '#fbf6f2' : L.headCol;
    const mt = memo('ghm' + red + col, () => { let map = null; if (red) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#f8f2ee'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#a81c26'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) { x.fillRect(i * 16 + 1, j * 16 + 1, 14, 14); x.fillStyle = '#f8f2ee'; x.fillRect(i * 16 + 5, j * 16 + 5, 5, 5); x.fillStyle = '#a81c26'; } else x.fillRect(i * 16 + 6, j * 16 + 6, 4, 4); map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(2.4, 2.4); map.colorSpace = THREE.SRGBColorSpace; } return new THREE.MeshStandardMaterial({ map, color: red ? '#ffffff' : col, roughness: 0.85, side: THREE.DoubleSide, normalMap: weave(), normalScale: new THREE.Vector2(0.35, 0.35) }); });
    hangs(place(g, mt), hy + 0.045, hy - 0.09);
    if (L.agal !== 'none') { const ag = new Mesher(), bl = C('#0c0c0d'); for (const [y, r] of [[0.062, 1.0], [0.078, 0.965]]) ag.geo(new THREE.TorusGeometry(0.088, 0.0068, 8, hi ? 36 : 18), bl, mat4(0, y, -0.006, r, r * 1.2, 1, Math.PI / 2 - 0.16)); place(ag.build(), M.cloth);
      if (L.agal === 'tails') { const cd = new Mesher(); for (const s of [-1, 1]) { cd.geo(new THREE.CylinderGeometry(0.0032, 0.0032, 0.3, 6), bl, mat4(s * 0.017, -0.105, -0.139, 1, 1, 1, 0.133, 0, -s * 0.03)); cd.geo(new THREE.CylinderGeometry(0.002, 0.008, 0.04, 8), bl, mat4(s * 0.022, -0.27, -0.161, 1, 1, 1, 0.133)); } hangs(place(cd.build(), M.cloth), hy + 0.045, hy - 0.09); } }
  } else if (L.head === 'taqiyah') { const t = new Mesher(), w = C(L.headCol); t.loft([{ y: 0.052, rx: 0.0835, rz: 0.104 }, { y: 0.085, rx: 0.079, rz: 0.098 }, { y: 0.112, rx: 0.062, rz: 0.078 }, { y: 0.127, rx: 0.03, rz: 0.04 }, { y: 0.13, rx: 0.004, rz: 0.005 }].map(r => ({ ...r, col: w, b0: 0 })), hi ? 32 : 16, false, true); place(t.build(), M.cloth); }
  else if (L.head === 'imma') { const t = new Mesher(), w = C(L.headCol), w2 = shade(L.headCol, 0.9), n = hi ? 40 : 18;
    t.loft([{ y: 0.03, rx: 0.087, rz: 0.107 }, { y: 0.05, rx: 0.106, rz: 0.126 }, { y: 0.09, rx: 0.124, rz: 0.143 }, { y: 0.135, rx: 0.123, rz: 0.141 }, { y: 0.17, rx: 0.104, rz: 0.12 }, { y: 0.19, rx: 0.068, rz: 0.078 }, { y: 0.199, rx: 0.006, rz: 0.007 }].map(r => ({ ...r, col: w, b0: 0, fold: 0.012, fn: 5 })), n, false, true);
    for (let k = 0; k < 5; k++) t.geo(new THREE.TorusGeometry(0.114 + Math.sin(k * 0.8) * 0.008, 0.0105, 6, n), k % 2 ? w : w2, mat4(0, 0.052 + k * 0.026, 0.002, 1, 1.16, 1, Math.PI / 2 + (k % 2 ? -0.22 : 0.2)));
    place(t.build(), M.cloth); }
  else if (L.head === 'taqiya') { const t = new Mesher(), w = C(L.headCol), e = C(L.headCol === '#fbfbf8' ? '#d8c690' : '#fbfbf8'), n = hi ? 32 : 16; t.loft([{ y: 0.05, rx: 0.0845, rz: 0.105 }, { y: 0.095, rx: 0.081, rz: 0.1 }, { y: 0.125, rx: 0.066, rz: 0.082 }, { y: 0.141, rx: 0.034, rz: 0.042 }, { y: 0.145, rx: 0.004, rz: 0.005 }].map(r => ({ ...r, col: w, b0: 0 })), n, false, true);
    for (const [y, r] of [[0.066, 1.004], [0.086, 0.985]]) t.geo(new THREE.TorusGeometry(0.0835 * r, 0.0028, 4, n), e, mat4(0, y, 0, 1, 1.245, 1, Math.PI / 2)); for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; t.geo(new THREE.SphereGeometry(0.0055, 5, 4), e, mat4(Math.sin(a) * 0.077, 0.111, Math.cos(a) * 0.095, 1, 1, 0.5)); } place(t.build(), M.cloth); } // embroidered
  else if (L.head === 'cap') { const t = new Mesher(), w = C(L.headCol === '#fbfbf8' ? L.cloth : L.headCol); t.loft([{ y: 0.05, rx: 0.085, rz: 0.106 }, { y: 0.09, rx: 0.082, rz: 0.1 }, { y: 0.122, rx: 0.06, rz: 0.074 }, { y: 0.138, rx: 0.02, rz: 0.026 }].map(r => ({ ...r, col: w, b0: 0 })), hi ? 32 : 16, false, true); t.geo(new THREE.CylinderGeometry(0.08, 0.08, 0.005, 20, 1, false, -1.2, 2.4), w.clone().multiplyScalar(0.8), mat4(0, 0.052, 0.072, 0.92, 1, 1.15, 0.12)); place(t.build(), M.cloth); }
  else if (L.head === 'shayla' || L.head === 'hijab') {
    const hj = L.head === 'hijab', col = L.outfit === 'abaya' ? (L.headCol === '#fbfbf8' ? '#141416' : L.headCol) : (L.headCol === '#fbfbf8' ? '#5a4a52' : L.headCol), cc = C(col);
    const g = gridGeo(G, (x, y, z, ph) => { const a = Math.abs(ph); const open = a < 1.02 && y < 0.062 && y > -0.125 + a * 0.01; if (open && !(a > 0.9)) return [x * 0.97, y, z - 0.006, 0]; const l = Math.hypot(x, y * 0.8, z) || 1, k = (hj ? 0.0075 : 0.0115) + (hj ? 0.001 : 0.0025) * Math.sin(y * 170 + ph * 5); return [x + x / l * k, y + y / l * k * 0.8, z + z / l * k, 1]; });
    place(colorize(g, hj ? (x, y, z) => (z > 0.04 && y > 0.05 && y < 0.074 ? cc.clone().multiplyScalar(1.3) : cc) : () => cc), M.cloth);
    const t = new Mesher(); t.loft((hj ? [{ y: -0.072, z: -0.03, rx: 0.07, rz: 0.066, zf: 0.9 }, { y: -0.112, z: -0.012, rx: 0.068, rz: 0.077 }, { y: -0.15, rx: 0.08, rz: 0.085, fold: 0.03, fn: 6 }, { y: -0.19, rx: 0.125, rz: 0.1, fold: 0.03, fn: 7 }, { y: -0.22, rx: 0.16, rz: 0.118, fold: 0.04, fn: 7 }] : [{ y: -0.072, z: -0.03, rx: 0.07, rz: 0.066, zf: 0.9 }, { y: -0.112, z: -0.012, rx: 0.07, rz: 0.079 }, { y: -0.145, rx: 0.086, rz: 0.089, fold: 0.04, fn: 6 }, { y: -0.185, rx: 0.15, rz: 0.11, fold: 0.04, fn: 7 }, { y: -0.27, rx: 0.2, rz: 0.142, fold: 0.06, fn: 7 }]).map(r => ({ ...r, col: cc, b0: 0 })), hi ? 36 : 18, false, false); hangs(place(t.build(), M.cloth), hy - 0.07, hy - 0.16);
    if (L.veil === 'niqab' && L.female) { const v2 = new Mesher(); const ng = new THREE.CylinderGeometry(0.098, 0.104, 0.17, hi ? 24 : 12, hi ? 8 : 3, true, -0.92, 1.84), np = ng.attributes.position; for (let k = 0; k < np.count; k++) { const y = np.getY(k), q = (0.085 - y) / 0.17, a = Math.atan2(np.getX(k), np.getZ(k)) / 0.92; np.setY(k, y + q * q * a * a * 0.07); } v2.geo(ng, cc.clone().multiplyScalar(0.96), mat4(0, F.ey - 0.016 - 0.085, -0.004, 1, 1, 1.22)); hangs(place(v2.build(), M.cloth), hy - 0.02, hy - 0.16); }
  }
  if (L.glasses !== 'none') {
    const gl = L.glasses, t = new Mesher(), fr = C(gl === 'aviator' ? '#c9a24a' : gl === 'rimless' ? '#c9ced4' : '#17120f'), w = gl === 'aviator' ? 0.024 : gl === 'round' ? 0.0195 : 0.0215, sy = gl === 'round' ? 1 : gl === 'aviator' ? 0.92 : 0.82; for (const s of [-1, 1]) { if (gl !== 'rimless') t.geo(new THREE.TorusGeometry(w, gl === 'aviator' ? 0.0011 : 0.0016, 6, 24), fr, mat4(s * 0.0325, F.ey - 0.002, eyeZ + 0.0135, 1.05, sy, 1)); t.geo(new THREE.BoxGeometry(0.003, 0.003, 0.1), fr, mat4(s * 0.076, F.ey + 0.004, eyeZ - 0.038)); t.geo(new THREE.BoxGeometry(0.022, 0.003, 0.003), fr, mat4(s * 0.066, F.ey + 0.004, eyeZ + 0.011)); }
    t.geo(new THREE.BoxGeometry(0.017, 0.0022, 0.0022), fr, mat4(0, F.ey + 0.001, eyeZ + 0.0165)); if (gl === 'aviator') t.geo(new THREE.BoxGeometry(0.03, 0.0014, 0.0014), fr, mat4(0, F.ey + 0.016, eyeZ + 0.0155)); place(t.build(), gl === 'aviator' || gl === 'rimless' ? M.metal : M.cloth);
    for (const s of [-1, 1]) { const l = new THREE.CircleGeometry(w, 20); l.scale(1.05, sy, 1); l.translate(s * 0.0325, F.ey - 0.002, eyeZ + 0.0135); place(l, gl === 'sun' || gl === 'aviator' ? M.sun : M.lens, false); }
  }
  void v;
}

// ---------------------------------------------------------------- body
const BONES = ['hips', 'spine', 'neck', 'head', 'shL', 'shR', 'elL', 'elR', 'hipL', 'hipR', 'knL', 'knR', 'ftL', 'ftR', 'wrL', 'wrR'];
const bi = n => BONES.indexOf(n);

export class Character {
  constructor(look = {}, opts = {}) {
    this.look = normLook(look); this.hi = !!opts.hi; this.root = new THREE.Group();
    this.phase = 0; this.pose = {}; this.time = Math.random() * 10; this.blink = 2 + Math.random() * 3;
    this.build();
  }
  build() {
    const L = this.look, hi = this.hi, f = L.female ? 1 : 0, n = hi ? 24 : 12;
    this.body = new THREE.Group(); this.body.scale.setScalar(L.height); this.root.add(this.body);
    const B = this.B = {}, list = [];
    const bone = (name, parent, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); parent.add(b); B[name] = b; list.push(b); return b; };
    const robe = L.outfit === 'thobe' || L.outfit === 'abaya', W = L.weight, mu = L.muscle;
    const sh = 0.183 * (1 + L.shoulder * 0.12 - f * 0.09), legK = 1 + L.leg * 0.06;
    this.hipY = 0.98 * (0.5 + 0.5 * legK) + 0.0;
    const hy = this.hipY, lu = 0.45 * legK, ll = 0.43 * legK; this.baseHip = hy; this.lu = lu; this.ll = ll; this.ankleH = hy - 0.04 - lu - ll; this._hL = new THREE.Quaternion(); this._hR = new THREE.Quaternion(); this._hqL = new THREE.Quaternion(); this._hqR = new THREE.Quaternion();
    bone('hips', this.body, 0, hy, 0); bone('spine', B.hips, 0, 0.02, 0); bone('neck', B.spine, 0, 0.515, -0.004); bone('head', B.neck, 0, 0.056, 0.01); B.head.scale.setScalar(1.07);
    bone('shL', B.spine, sh, 0.475, -0.005); bone('shR', B.spine, -sh, 0.475, -0.005); bone('elL', B.shL, 0, -0.285, 0); bone('elR', B.shR, 0, -0.285, 0); bone('wrL', B.elL, 0, -WRIST, 0); bone('wrR', B.elR, 0, -WRIST, 0);
    bone('hipL', B.hips, 0.092, -0.04, 0); bone('hipR', B.hips, -0.092, -0.04, 0); bone('knL', B.hipL, 0, -lu, 0); bone('knR', B.hipR, 0, -lu, 0); bone('ftL', B.knL, 0, -ll, 0); bone('ftR', B.knR, 0, -ll, 0);
    const sorted = BONES.map(k => B[k]); void list;
    this.meshes = [];
    const add = (parent, g, mat, cast = true) => { const m = new THREE.Mesh(g, mat); m.castShadow = cast; parent.add(m); this.meshes.push(m); return m; };
    const T = new Mesher(), skin = C(L.skin), cloth = C(L.cloth), y0 = hy + 0.02;
    // torso
    const ch = 1 + L.chest * 0.13 + mu * 0.05 + W * 0.06, wa = 1 + L.waist * 0.15 + W * 0.2 - mu * 0.03 - f * 0.07, hp = 1 + W * 0.11 + f * 0.05 + L.hips * 0.12, belly = 1 + Math.max(0, W) * 0.45 + Math.max(0, L.waist) * 0.12;
    const topK = robe ? 1.1 : { tshirt: 1.05, shirt: 1.06, hoodie: 1.15, jacket: 1.13 }[L.top] || 1.05, tc = robe ? cloth : cloth, sp = bi('spine'), hb = bi('hips'), nb = bi('neck');
    const R = (y, rx, rz, b0, b1, w, o = {}) => ({ y, rx, rz, b0, b1, w, col: tc, sq: 0.25, ...o }), K = topK;
    const bust = f ? 1.16 : 1 + mu * 0.06;
    T.loft([R(y0 + 0.535, 0.058 * K, 0.056 * K, sp, nb, 0.3, { sq: 0 }), R(y0 + 0.52, sh * 0.48, 0.068 * K, sp, sp, 0, { sq: 0 }), R(y0 + 0.503, sh * 0.76, 0.078 * K, sp, sp, 0, { sq: 0.1 }), R(y0 + 0.474, sh * 0.99, 0.087 * K, sp, sp, 0), R(y0 + 0.42, sh * 0.98 * Math.min(K, 1.05), 0.104 * ch * K, sp, sp, 0), R(y0 + 0.34, 0.158 * ch * K, 0.118 * ch * K, sp, sp, 0, { zf: bust }), R(y0 + 0.24, 0.146 * ch * K, 0.11 * K, sp, sp, 0, { zf: lerp(bust, belly, 0.5) }), R(y0 + 0.13, 0.135 * wa * K, 0.1 * K, sp, hb, 0.25, { zf: belly, fold: robe ? 0 : 0.012 }), R(y0 + 0.03, 0.146 * lerp(wa, hp, 0.6) * K, 0.105 * K, sp, hb, 0.65, { zf: lerp(1, belly, 0.7), fold: robe ? 0 : 0.014 }), R(y0 - 0.045, (robe ? 0.157 * 0.9 : 0.168) * hp * K, 0.113 * hp * K * (robe ? 0.9 : 1.05), hb, hb, 0), ...(robe ? [] : [R(y0 - 0.075, 0.178 * hp * K + W * 0.006, 0.126 * hp * K, hb, hb, 0, { sq: 0.1 }), R(y0 - 0.135, 0.188 * hp * K + W * 0.01, 0.145 * hp * K, hb, hb, 0, { sq: 0.1 })])], n * 1.5, true, robe);
    // neck
    const nk = 1 + mu * 0.12 + W * 0.08 - f * 0.14 + L.neck * 0.13;
    T.loft([{ y: y0 + 0.625, rx: 0.05 * nk, rz: 0.053 * nk, z: -0.002, b0: nb, b1: bi('head'), w: 0.5, col: shade(L.skin, 0.94) }, { y: y0 + 0.555, rx: 0.053 * nk, rz: 0.054 * nk, b0: nb, b1: sp, w: 0.4, col: shade(L.skin, 0.96) }, { y: y0 + 0.5, rx: 0.066 * nk, rz: 0.062 * nk, b0: sp, col: skin }], n, false, false);
    // collars, plackets, hoods
    if (L.outfit === 'thobe') {
      const sud = (L.collar === 'sudani' || L.collar === 'arragi'); if (sud) T.geo(new THREE.TorusGeometry(0.0705, 0.0042, 6, n), shade(L.cloth, 0.9), mat4(0, y0 + 0.533, 0.006, 1, 0.98, 1, Math.PI / 2 + 0.16), sp);
      if (L.collar !== 'omani' && !sud) T.loft([{ y: y0 + 0.565, rx: 0.0615, rz: 0.0625, z: 0.002, b0: nb, b1: sp, w: 0.6, col: shade(L.cloth, 0.97) }, { y: y0 + 0.522, rx: 0.072, rz: 0.07, b0: sp, col: cloth }], n, false, false);
      const gold = C(L.collar === 'kuwaiti' ? '#d8d2c2' : '#c9ccd0'); if (!sud) for (let k = 0; k < 4; k++) T.geo(new THREE.SphereGeometry(0.0055, 6, 5), gold, mat4(0, y0 + 0.47 - k * 0.055, 0.089 * K + 0.012 + [0, 0.012, 0.018, 0.018][k] * ch, 1, 1, 0.5), sp);
      T.geo(new THREE.BoxGeometry(sud ? 0.012 : 0.024, sud ? 0.11 : 0.2, 0.004), shade(L.cloth, 0.93), mat4(0, y0 + (sud ? 0.45 : 0.395), 0.104 * K * ch + 0.006, 1, 1, 1, -0.07), sp);
      if (L.collar === 'omani') { T.geo(new THREE.CylinderGeometry(0.004, 0.011, 0.11, 6), shade(L.cloth, 0.9), mat4(0.02, y0 + 0.43, 0.118 * ch), sp); }
      else if (L.collar !== 'sudani') T.geo(new THREE.BoxGeometry(0.06, 0.055, 0.004), shade(L.cloth, 0.95), mat4(0.075, y0 + 0.37, 0.108 * ch * K, 1, 1, 1, -0.05, 0.35), sp);
      if (L.pen !== 'none') { const Mp = mat4(0.075, y0 + 0.37, 0.108 * ch * K, 1, 1, 1, -0.05, 0.35), pm = C(L.pen === 'gold' ? '#d6a83a' : '#c9ced4'); T.geo(new THREE.CylinderGeometry(0.003, 0.003, 0.07, 8), C('#141414'), Mp.clone().multiply(mat4(-0.013, 0.022, -0.0015)), sp); T.geo(new THREE.CylinderGeometry(0.0034, 0.0034, 0.01, 8), pm, Mp.clone().multiply(mat4(-0.013, 0.055, -0.0015)), sp); T.geo(new THREE.BoxGeometry(0.0022, 0.03, 0.002), pm, Mp.clone().multiply(mat4(-0.013, 0.038, 0.0022)), sp); }
      if (L.vest !== 'none') {
        const vt = new Mesher(), vc = C(L.vest), gd = C('#c9a03c'), vn = hi ? 40 : 20, e = 1 - 0.25 * 0.35, st0 = [], rows = [[0.47, sh * 0.99, 0.087 * K, 1.0, 1], [0.42, sh * 0.98 * Math.min(K, 1.05), 0.104 * ch * K, 0.72, 1], [0.34, 0.158 * ch * K, 0.118 * ch * K, 0.46, bust], [0.24, 0.146 * ch * K, 0.11 * K, 0.38, lerp(bust, belly, 0.5)], [0.15, 0.137 * wa * K, 0.1 * K, 0.36, belly], [0.1, 0.142 * lerp(wa, hp, 0.4) * K, 0.102 * K, 0.36, lerp(1, belly, 0.8)]];
        for (const [y, rx, rz, op, zf] of rows) { st0.push(vt.p.length / 3); for (let k = 0; k <= vn; k++) { const a = op + k / vn * (Math.PI * 2 - 2 * op); let c = Math.sin(a), s2 = Math.cos(a); c = Math.sign(c) * Math.abs(c) ** e; s2 = Math.sign(s2) * Math.abs(s2) ** e; let x = c * rx * 1.05 + Math.sign(c) * 0.004; const z = s2 * rz * 1.05 * (s2 > 0 ? zf : 1) + Math.sign(s2) * 0.004; if (y > 0.3) x = Math.sign(x) * Math.min(Math.abs(x), 0.128); vt.v(x, y, z, k < 2 || k > vn - 2 ? gd : vc, 0); } }
        for (let j = 0; j < rows.length - 1; j++) for (let k = 0; k < vn; k++) { const a = st0[j] + k, b = a + 1, c = st0[j + 1] + k, d = c + 1; vt.i.push(a, c, b, b, c, d); }
        add(B.spine, vt.build(), M.cloth);
      }
    } else if (!robe) {
      const c2 = L.top === 'jacket' ? C(L.topCol2) : shade(L.cloth, 0.86);
      if (L.top === 'shirt') { T.loft([{ y: y0 + 0.562, rx: 0.065, rz: 0.066, b0: nb, b1: sp, w: 0.6, col: shade(L.cloth, 0.94) }, { y: y0 + 0.518, rx: 0.079, rz: 0.076, b0: sp, col: shade(L.cloth, 0.94) }], n, false, false); for (let k = 0; k < 7; k++) T.geo(new THREE.SphereGeometry(0.0052, 6, 5), C('#f4f1ea'), mat4(0, y0 + 0.47 - k * 0.075, 0.1 * K + [0, 0.018, 0.024, 0.02, 0.013, 0.01, 0.018][k] * ch, 1, 1, 0.5), sp); }
      if (L.top === 'hoodie') { T.loft([{ y: y0 + 0.57, z: -0.018, rx: 0.085, rz: 0.08, b0: sp, b1: nb, w: 0.3, col: cloth }, { y: y0 + 0.53, z: -0.028, rx: 0.12, rz: 0.1, b0: sp, col: cloth }, { y: y0 + 0.47, z: -0.03, rx: 0.12, rz: 0.1, b0: sp, col: c2 }], n, false, false); T.geo(new THREE.BoxGeometry(0.2, 0.1, 0.012), c2, mat4(0, y0 + 0.12, 0.112 * K * belly, 1, 1, 1, 0.05), sp); for (const s of [-1, 1]) T.geo(new THREE.CylinderGeometry(0.003, 0.003, 0.13, 5), C('#eeeeee'), mat4(s * 0.03, y0 + 0.41, 0.125 * ch), sp); }
      if (L.top === 'jacket') { T.geo(new THREE.BoxGeometry(0.075, 0.46, 0.005), c2, mat4(0, y0 + 0.27, 0.124 * ch * K, 1, 1, 1, 0.03), sp); for (const s of [-1, 1]) T.geo(new THREE.BoxGeometry(0.035, 0.2, 0.006), shade(L.cloth, 1.15), mat4(s * 0.05, y0 + 0.4, 0.118 * ch * K, 1, 1, 1, -0.12, 0.25 * s, -0.22 * s), sp); }
    }
    // arms + hands
    const ar = 1 + L.arm * 0.16 + mu * 0.18 + W * 0.1 - f * 0.12, slv = robe ? 9 : L.top === 'tshirt' ? 0.17 : 9;
    for (const s of ['L', 'R']) {
      const x = (s === 'L' ? 1 : -1) * sh, yS = y0 + 0.475, b0 = bi('sh' + s), b1 = bi('el' + s), sg = s === 'L' ? 1 : -1;
      const prof = [[0.036, 0.016, 0.75], [0.029, 0.032, 0.65], [0.014, 0.0445, 0.5], [-0.012, 0.0515, 0.28], [-0.045, 0.0535, 0.08], [-0.08, 0.0525, 0], [-0.15, 0.0475 * (1 + mu * 0.12), 0], [-0.235, 0.042, 0], [-0.27, 0.0405, 0.35], [-0.3, 0.0405, 0.65], [-0.34, 0.041 * (1 + mu * 0.08), 1], [-0.43, 0.034, 1], [-0.52, 0.0265, 1], [-0.545, 0.0265, 1]];
      const ring = (d, r, w, k, col) => d > -0.02 ? { x: x - sg * (0.004 + (d > 0 ? d * 1.5 : 0)), y: yS + d, z: -0.005, rx: r * ar * k, rz: r * ar * k * 1.04, b0, b1: sp, w, col } : { x, y: yS + d, z: -0.005, rx: r * ar * k, rz: r * ar * k * 1.04, b0, b1, w, col };
      if (slv < 1) T.loft(prof.filter(p => p[0] < -0.1).map(p => ring(p[0], p[1], p[2], 1, skin)), n, false, false);
      const ck = robe ? 1.12 : { tshirt: 1.13, shirt: 1.1, hoodie: 1.24, jacket: 1.22 }[L.top];
      const sl = prof.filter(p => -p[0] <= slv).map(p => { const q = ring(p[0], p[1], p[2], (p[0] > -0.05 ? 1.04 : ck) * (robe && p[0] < -0.35 ? 1 + (-p[0] - 0.35) * (L.outfit === 'abaya' ? (L.abayaSt === 'wide' ? 8 : 4.6) : (L.collar === 'sudani' || L.collar === 'arragi') ? 3.6 : 2.2) : 1), L.outfit === 'abaya' && L.abayaSt === 'trim' && p[0] < -0.5 ? C(L.trimCol) : tc); q.fold = 0.018; q.fn = 3; return q; });
      if (slv < 1) sl.push(ring(-slv, 0.05, 0, 1.2, tc)); else if (L.top === 'shirt' && !robe || L.outfit === 'thobe') sl.push({ ...ring(-0.548, 0.029, 1, ck * 1.35, shade(L.cloth, 0.92)) });
      T.loft(sl, n, true, false);
      // hand: palm, four fingers, thumb
      const hm = (g, hx, hy2, hz, ...q) => T.geo(g, skin, mat4(x + hx * sg, yS - 0.285 + hy2, hz - 0.005, ...q), bi('wr' + s)), HS = f ? 0.9 : 1;
      hm(memo('palm' + hi, () => new THREE.SphereGeometry(1, hi ? 14 : 8, hi ? 10 : 6)), 0, -0.302, 0.002, 0.0165 * HS, 0.044 * HS, 0.036 * HS);
      const fg = memo('fing' + hi, () => new THREE.CapsuleGeometry(1, 5.2, 3, hi ? 8 : 5)); for (let k = 0; k < 4; k++) hm(fg, -0.004, -0.352 + Math.abs(k - 1.3) * 0.004, 0.024 - k * 0.0155, 0.0072 * HS, 0.0072 * HS, 0.0072 * HS, 0, 0, -0.12 * sg);
      hm(fg, -0.005, -0.312, 0.041, 0.0078 * HS, 0.0062 * HS, 0.0078 * HS, -0.55, 0, 0);
      if (s === 'R' && L.ring !== 'none') T.geo(new THREE.TorusGeometry(0.0084 * HS, 0.0017, 5, 12), C(L.ring === 'gold' ? '#d6a83a' : '#c9ced4'), mat4(x - 0.004 * sg, yS - 0.6222, -0.012, 1, 1, 1, Math.PI / 2), bi('wr' + s));
      if (s === 'L' && L.misbaha !== 'none') { const mc = C({ amber: '#c8781e', black: '#1b1b1d', green: '#2f6b4a' }[L.misbaha] || '#c8781e'), cy = yS - 0.285 - 0.43, bead = memo('bead' + hi, () => new THREE.SphereGeometry(1, hi ? 8 : 5, hi ? 6 : 4)); for (let k = 0; k < 22; k++) { const a = k / 22 * Math.PI * 2; T.geo(bead, mc, mat4(x + 0.006 * sg, cy + Math.cos(a) * 0.05, -0.004 + Math.sin(a) * 0.02, 0.0042, 0.0042, 0.0042), bi('wr' + s)); } T.geo(new THREE.CylinderGeometry(0.002, 0.006, 0.035, 6), C('#c9a03c'), mat4(x + 0.006 * sg, cy - 0.068, -0.004), bi('wr' + s)); }
    }
    // legs (under robes they are short trousers) + shoes
    const lg = 1 + L.leg * 0.04 + mu * 0.1 + W * 0.14 + f * 0.02, pc = C(robe ? (L.outfit === 'thobe' ? '#f4f2ec' : '#1a1a1c') : L.pants), pk = robe ? (L.collar === 'arragi' && L.outfit === 'thobe' ? 1.22 : 1) : L.bottom === 'jeans' ? 1.07 : 1.14;
    for (const s of ['L', 'R']) {
      const sg = s === 'L' ? 1 : -1, x = sg * 0.092, b0 = bi('hip' + s), b1 = bi('kn' + s), yH = hy - 0.04;
      const ring = (d, r, w, o = {}) => ({ x: x * (d > -0.1 ? (robe ? 0.96 : 0.88) : 1), y: yH + d * legK, z: d < -0.5 && d > -0.75 ? -0.008 : 0, rx: r * lg * pk, rz: r * lg * pk * 1.06, b0, b1, w, col: pc, fold: robe ? 0 : 0.016, fn: 4, ...o });
      T.loft([ring(0.05, 0.066, 0, { b0, b1: hb, w: 0.6 }), ring(-0.02, 0.078, 0, { b1: hb, w: 0.55 }), ring(-0.12, 0.083, 0, { b1: hb, w: 0.15 }), ring(-0.26, 0.072, 0), ring(-0.39, 0.059, 0.12), ring(-0.45, 0.056, 0.5), ring(-0.51, 0.054, 0.88), ring(-0.6, 0.056, 1), ring(-0.72, 0.046, 1), ring(-0.83, robe ? 0.036 : 0.042, 1), ring(-0.865, robe ? 0.034 : L.bottom === 'jeans' ? 0.046 : 0.052, 1)], n, true, !robe);
      if (robe || L.shoes === 'sandal' || L.shoes === 'slide') T.loft([{ x, y: yH - 0.82 * legK, rx: 0.036, rz: 0.04, b0: b1, col: skin }, { x, y: yH - 0.9 * legK, rx: 0.034, rz: 0.042, b0: b1, b1: bi('ft' + s), w: 0.7, col: skin }], n, false, false);
      const F = new Mesher(), sc = C(L.shoeCol), so = shade(L.shoeCol, 0.45), sole = L.shoes === 'sneaker' ? C('#f1f0ec') : so, sphere = memo('foots' + hi, () => new THREE.SphereGeometry(1, hi ? 18 : 10, hi ? 12 : 7)), op = L.shoes === 'sandal' || L.shoes === 'slide', fc = op ? skin : sc, h0 = -(hy - 0.04 - lu - ll);
      F.geo(sphere, fc, mat4(0, h0 + 0.045, 0.02, 0.041, 0.036, 0.075)); F.geo(sphere, fc, mat4(0, h0 + 0.034, 0.1, 0.044, 0.024, 0.062)); F.geo(sphere, fc, mat4(0, h0 + 0.042, -0.038, 0.034, 0.034, 0.036));
      if (!op) F.loft(L.shoes === 'boot' ? [{ y: h0 + 0.18, z: -0.01, rx: 0.04, rz: 0.046, col: sc, b0: 0 }, { y: h0 + 0.1, z: -0.012, rx: 0.041, rz: 0.048, col: sc, b0: 0 }, { y: h0 + 0.05, z: -0.004, rx: 0.042, rz: 0.062, col: sc, b0: 0 }] : [{ y: h0 + (L.shoes === 'flat' || L.shoes === 'loafer' ? 0.078 : 0.1), z: -0.012, rx: 0.037, rz: 0.044, col: sc, b0: 0 }, { y: h0 + 0.05, z: -0.004, rx: 0.04, rz: 0.06, col: sc, b0: 0 }], n, false, false);
      if (L.shoes === 'loafer') F.geo(new THREE.BoxGeometry(0.052, 0.006, 0.012), C('#c9a03c'), mat4(0, h0 + 0.068, 0.075, 1, 1, 1, -0.45));
      if (L.shoes === 'flat') F.geo(new THREE.SphereGeometry(0.008, 8, 6), shade(L.shoeCol, 1.3), mat4(0, h0 + 0.056, 0.125, 1.8, 0.7, 0.8));
      if (L.shoes === 'slide') { F.geo(new THREE.TorusGeometry(0.045, 0.0085, 6, 14, Math.PI), sc, mat4(0, h0 + 0.018, 0.075, 1, 0.95, 4.2)); for (let k = 0; k < 5; k++) F.geo(sphere, skin, mat4((k - 2) * 0.0155, h0 + 0.029, 0.158 - Math.abs(k - (sg > 0 ? 1 : 3)) * 0.007, 0.0085, 0.0095, 0.014)); }
      const sg2 = new THREE.CapsuleGeometry(0.043, 0.14, 3, hi ? 14 : 8); F.geo(sg2, sole, mat4(0, h0 + 0.0105, 0.038, 1, 1, 0.24, Math.PI / 2));
      if (L.shoes === 'sandal') { F.geo(new THREE.TorusGeometry(0.044, 0.0085, 6, 14, Math.PI), sc, mat4(0, h0 + 0.018, 0.085, 1, 0.95, 2.4)); F.geo(new THREE.TorusGeometry(0.012, 0.004, 5, 12), sc, mat4(0.022 * sg, h0 + 0.05, 0.13)); for (let k = 0; k < 5; k++) F.geo(sphere, skin, mat4((k - 2) * 0.0155, h0 + 0.029, 0.158 - Math.abs(k - (sg > 0 ? 1 : 3)) * 0.007, 0.0085, 0.0095, 0.014)); }
      if (L.shoes === 'sneaker') for (let k = 0; k < 4; k++) F.geo(new THREE.BoxGeometry(0.036, 0.004, 0.006), C('#ffffff'), mat4(0, h0 + 0.079 - k * 0.006, 0.035 + k * 0.016, 1, 1, 1, 0.4));
      add(B['ft' + s], F.build(), M.cloth);
    }
    const geo = T.build(true); geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2).map((_, k) => { const i = k >> 1, p = geo.attributes.position; return k & 1 ? p.getY(i) * 14 : (p.getX(i) + p.getZ(i)) * 14; }), 2));
    const mat = memo('m.body', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, side: THREE.DoubleSide, normalMap: weave(), normalScale: new THREE.Vector2(0.42, 0.42) }));
    this.skin = new THREE.SkinnedMesh(geo, mat); this.skin.frustumCulled = false; this.skin.castShadow = true; this.body.add(this.skin); this.meshes.push(this.skin);
    this.body.updateMatrixWorld(true); this.skeleton = new THREE.Skeleton(sorted); this.skin.bind(this.skeleton, this.skin.matrixWorld);
    buildHead.call(this, L, B, hi, add);
    // robe skirt and cloak: rings that are wrapped around the legs every frame (see drape)
    if (robe) {
      const ab = L.outfit === 'abaya', rows = hi ? 20 : 11, seg = hi ? 48 : 22, t = new Mesher(), prof = ab ? [[0.1, 0.152], [-0.06, 0.186], [-0.45, 0.232], [-0.93, 0.285]] : L.collar === 'arragi' ? [[0.1, 0.154], [-0.06, 0.19], [-0.32, 0.216], [-0.56, 0.236]] : L.collar === 'sudani' ? [[0.1, 0.156], [-0.06, 0.192], [-0.45, 0.228], [-0.915, 0.262]] : [[0.1, 0.152], [-0.06, 0.18], [-0.45, 0.208], [-0.915, 0.236]], rr = [];
      const legR = d => (d < 0 ? 0.086 : d < 0.4 ? lerp(0.09, 0.068, d / 0.4) : d < 0.6 ? 0.066 : lerp(0.066, 0.058, Math.min(1, (d - 0.6) / 0.25))) * lerp(1, lg, 0.9) * (pk > 1 ? pk * 1.06 : 1) + 0.02;
      const keep = (mesh, rowsY, n, outer, ang, shape) => { const R = { mesh, n, outer, rows: rowsY.map(r => ({ y: r.y, rz: r.rz, leg: legR(-r.y - 0.04), px: [], pz: [], uz: [] })) }; rowsY.forEach((r, j) => { for (let k = 0; k < n; k++) { const [x, z, u] = shape(r, ang(k)); R.rows[j].px.push(x); R.rows[j].pz.push(z); R.rows[j].uz.push(u); } }); return R; };
      for (let j = 0; j <= rows; j++) { const q = j / rows, y0r = lerp(prof[0][0], prof[3][0], q); let k = 0; while (k < 2 && y0r < prof[k + 1][0]) k++; const e = clamp((prof[k][0] - y0r) / (prof[k][0] - prof[k + 1][0]), 0, 1), r = lerp(prof[k][1], prof[k + 1][1], e) * lerp(Math.max(hp, wa * 0.96), 1, q); rr.push({ y: y0r < 0 ? y0r * legK : y0r, rx: r, rz: r * lerp(0.78, 0.86, q), zf: lerp(belly, 1, q), col: ab && L.abayaSt === 'trim' && j >= rows - 1 ? C(L.trimCol) : cloth, b0: 0, fold: (ab ? 0.055 : 0.045) * q, fn: ab ? 9 : 7 }); }
      t.loft(rr, seg, false, false); const g = t.build(); g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count * 2 }, (_, k) => k & 1 ? g.attributes.position.getY(k >> 1) * 14 : (k >> 1) % seg / seg * 18), 2));
      this.skirt = add(this.body, g, mat); this.skirt.frustumCulled = false;
      this.skirtRows = keep(this.skirt, rr, seg, 0, k => k / seg * Math.PI * 2, (r, a) => { const f2 = 1 + r.fold * (0.75 * Math.sin(a * r.fn + 0.6) + 0.45 * Math.sin(a * (r.fn - 3) - r.y * 3)), z = Math.cos(a); return [Math.sin(a) * r.rx * f2, z * r.rz * f2 * (z > 0 ? r.zf : 1), z]; });
      if (L.bisht !== 'none') {
        const bt = new Mesher(), bc = C(L.bisht), gd = C('#c9a03c'), bn = hi ? 40 : 20, open = 0.34, pos = [[0.5, 0.135, 0.1], [0.46, 0.215, 0.125], [0.3, 0.235, 0.15], [0.17, 0.246, 0.172], [0, 0.258, 0.2], [-0.12, 0.272, 0.224], [-0.28, 0.291, 0.256], [-0.45, 0.31, 0.284], [-0.6, 0.324, 0.3], [-0.74, 0.336, 0.315], [-0.86, 0.345, 0.33]].map(([y, rx, rz]) => ({ y: y < 0 ? y * legK : y, rx, rz }));
        const st = [], ba = k => open + k / bn * (Math.PI * 2 - 2 * open), sh2 = (r, a) => { const fo = 1 + 0.03 * Math.sin(a * 9) * (0.5 - r.y); return [Math.sin(a) * r.rx * fo, Math.cos(a) * r.rz * fo, Math.cos(a)]; };
        for (const r of pos) { st.push(bt.p.length / 3); for (let k = 0; k <= bn; k++) { const [x, z] = sh2(r, ba(k)); bt.v(x, r.y, z, k < 1 || k > bn - 1 || (r.y > 0.45 && (k < 7 || k > bn - 7)) ? gd : bc, 0); } }
        for (let j = 0; j < pos.length - 1; j++) for (let k = 0; k < bn; k++) { const a = st[j] + k, b = a + 1, c = st[j + 1] + k, d = c + 1; bt.i.push(a, c, b, b, c, d); }
        this.bisht = add(this.body, bt.build(), M.cloth); this.bisht.frustumCulled = false; this.bishtRows = keep(this.bisht, pos, bn + 1, 0.03, ba, sh2);
      }
    }
    if (L.watch !== 'none') { const wt = L.watch, t = new Mesher(), c = C({ gold: '#d6a83a', silver: '#c9ced4', black: '#17181a', sport: '#c2402a', rose: '#d99a82', diamond: '#e4e8ee', smart: '#1a1b1e', leather: '#5a3820' }[wt] || '#c9ced4'), face = wt === 'leather' ? C('#d6a83a') : c; t.geo(new THREE.TorusGeometry(0.031 * ar, 0.0048, 6, 18), c, mat4(0, -0.232, 0, 1, 1.05, 1.9, Math.PI / 2));
      if (wt === 'smart') { t.geo(new THREE.BoxGeometry(0.009, 0.034, 0.028), C('#141518'), mat4(0.034 * ar, -0.232, 0)); t.geo(new THREE.BoxGeometry(0.0012, 0.028, 0.022), C('#3a8fd0'), mat4(0.034 * ar + 0.0051, -0.232, 0)); }
      else { t.geo(new THREE.CylinderGeometry(0.0155, 0.0155, 0.008, 18), face, mat4(0.034 * ar, -0.232, 0, 1, 1, 1, 0, 0, Math.PI / 2)); t.geo(new THREE.CylinderGeometry(0.0128, 0.0128, 0.0095, 18), C(wt === 'black' || wt === 'sport' ? '#0a1a24' : '#f3f1ea'), mat4(0.034 * ar, -0.232, 0, 1, 1, 1, 0, 0, Math.PI / 2)); if (wt === 'diamond') for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; t.geo(new THREE.SphereGeometry(0.0021, 5, 4), C('#ffffff'), mat4(0.0395 * ar, -0.232 + Math.sin(a) * 0.0142, Math.cos(a) * 0.0142)); } }
      const w = add(B.elL, t.build(), wt === 'sport' || wt === 'smart' || wt === 'leather' ? M.cloth : M.metal, false); if (robe) w.scale.set(1.25, 1, 1.25); }
    if (L.bracelet !== 'none') { const t = new Mesher(), bc = C({ gold: '#d6a83a', silver: '#c9ced4', leather: '#4a2e1a' }[L.bracelet] || '#d6a83a'); for (let k = 0; k < (L.bracelet === 'gold' ? 3 : 1); k++) t.geo(new THREE.TorusGeometry(0.03 * ar, L.bracelet === 'leather' ? 0.004 : 0.0022, 6, 18), bc, mat4(0, -0.236 + k * 0.007, 0, 1, 1.05, L.bracelet === 'leather' ? 2.2 : 1, Math.PI / 2)); const w = add(B.elR, t.build(), L.bracelet === 'leather' ? M.cloth : M.metal, false); if (robe) w.scale.set(1.25, 1, 1.25); }
    if (L.bag !== 'none') {
      const t = new Mesher(), c = C(L.bagCol), d = shade(L.bagCol, 0.6), bx = (w, h, dd, x, y, z, col = c, rz = 0, rx = 0) => t.geo(new THREE.BoxGeometry(w, h, dd, 2, 2, 2), col, mat4(x, y, z, 1, 1, 1, rx, 0, rz));
      if (L.bag === 'backpack') { bx(0.27, 0.36, 0.13, 0, 0.3, -0.2); bx(0.2, 0.16, 0.05, 0, 0.22, -0.285, d); for (const s of [-1, 1]) { bx(0.035, 0.36, 0.012, s * 0.1, 0.32, 0.124 * ch * K, d, 0, -0.05); bx(0.035, 0.012, 0.28, s * 0.1, 0.496, -0.02, d); } }
      else { bx(0.28, 0.2, 0.08, -0.23, -0.06, 0.02); bx(0.29, 0.1, 0.085, -0.23, 0.0, 0.022, d); bx(0.03, 0.66, 0.008, -0.02, 0.25, 0.146 * ch, d, -0.55); bx(0.03, 0.66, 0.008, -0.02, 0.25, -0.13 * ch, d, -0.55); }
      add(B.spine, t.build(), M.cloth);
    }
    this.elder = L.age === 'elder'; this.posture = L.posture;
  }
  dispose() { this.root.traverse(o => { if (o.isMesh && !o.userData.keep) o.geometry.dispose(); }); this.skeleton && this.skeleton.dispose(); }
  setShadow(on) { for (const m of this.meshes) m.castShadow = on; }

  // ---------------------------------------------------------------- posing
  // Feet and hands are placed on real points (floor, knees, chest) and the joints are solved from those,
  // so limbs cannot pass through the ground or bend over the body.
  // st: {speed, air, mode, lookYaw, lookPitch, turn, carry, steer, deform, phone}
  update(dt, st) {
    this.time += dt;
    const B = this.B, P = this.pose, mode = st.mode || 'move', hy = this.baseHip, lu = this.lu, ll = this.ll, aH = this.ankleH, L = this.look, time = this.time;
    if (mode !== this._mode) { this._mode = mode; this._modeT = 0; } else this._modeT = (this._modeT || 0) + dt;
    this.sp = this.sp === undefined ? st.speed || 0 : damp(this.sp, st.speed || 0, 14, dt);
    const sp = this.sp / L.height, run = smoothstep(2.6, 5, sp), sprint = smoothstep(5.4, 7, sp), walk = smoothstep(0.05, 0.9, sp), fem = L.female ? 1 : 0, robe = !!this.skirt, idle = 1 - walk;
    const step = clamp(0.47 + sp * 0.175, 0.5, 1.72) * (lu + ll) / 0.88 * (robe ? lerp(0.95, 0.78, run) : 1), duty = clamp(0.63 - Math.max(0, sp - 1.2) * 0.062, 0.3, 0.64);
    this.phase += sp * dt * Math.PI / step;
    const ph = this.phase, s = Math.sin(ph), c = Math.cos(ph), t = {}, br = Math.sin(time * 1.5), sway = Math.sin(time * 0.45);
    t.hipsY = hy - 0.006; t.hipsF = 0; t.hipsX = 0; t.hipsZ = 0; t.hipsR = 0; t.side = sway * 0.014 * idle;
    t.spineX = 0.02 + br * 0.01; t.spineY = 0; t.spineZ = -sway * 0.02 * idle; t.neckX = 0; t.headY = st.lookYaw || 0; t.headX = (st.lookPitch || 0) * 0.5 - br * 0.006;
    t.shLx = 0.05; t.shRx = 0.05; t.shLz = 0.1; t.shRz = -0.1; t.elL = -0.2; t.elR = -0.2;
    t.hipLx = 0; t.hipRx = 0; t.knL = 0.03; t.knR = 0.03; t.hipLz = 0.03; t.hipRz = -0.03; t.ftL = 0; t.ftR = 0;
    t.ik = 1; t.aik = 0; t.toe = 0.1 + idle * 0.08; t.fwL = 0.098; t.fwR = 0.098;
    t.fLz = 0.012; t.fLy = aH; t.fLp = 0; t.fRz = -0.012; t.fRy = aH; t.fRp = 0;
    if (this.elder) { t.spineX = 0.16; t.neckX = -0.1; }
    const pz = this.posture * (this.posture > 0 ? 0.11 : 0.045); t.spineX += pz; t.neckX -= pz * 0.6;
    const plant = (toeZ, p) => [toeZ + aH * Math.sin(p) - 0.15 * Math.cos(p), aH * Math.cos(p) + 0.15 * Math.sin(p)]; // ankle place when the toes stay on the floor
    const foot = (k, z, y, p) => { t['f' + k + 'z'] = z; t['f' + k + 'y'] = y; t['f' + k + 'p'] = p; };
    // hand: wrist place (x is measured outwards), finger direction, thumb direction
    const hand = (k, x, y, z, fx, fy, fz, tx, ty, tz, px = 0.6, py = -0.4, pz = -0.7) => { const g = k === 'L' ? 1 : -1; t['h' + k + 'x'] = x * g; t['h' + k + 'y'] = y; t['h' + k + 'z'] = z; t['e' + k + 'x'] = px * g; t['e' + k + 'y'] = py; t['e' + k + 'z'] = pz; handQ(k === 'L' ? this._hqL : this._hqR, fx * g, fy, fz, tx * g, ty, tz); };
    const hands = (...a) => { hand('L', ...a); hand('R', ...a); t.aik = 1; };
    // hips above knees that rest on the floor; lean > 0 moves the hips back
    const kneel = (pL, pR, lean, pitch) => {
      const toe = 0.15, [zl, yl] = plant(toe, pL), [zr, yr] = plant(toe, pR); foot('L', zl, yl, pL); foot('R', zr, yr, pR);
      const ky = 0.075, kz = zr + Math.sqrt(ll * ll - (yr - ky) ** 2), jz = kz - lu * Math.sin(lean), jy = ky + lu * Math.cos(lean);
      t.hipsX = pitch; t.hipsY = jy + 0.04 * Math.cos(pitch); t.hipsF = jz + 0.04 * Math.sin(pitch); t.fwL = t.fwR = 0.105; t.toe = 0; return [kz, jz, jy];
    };
    let direct = false;
    if (mode === 'move') {
      direct = walk > 0;
      const A = st.deform === false && robe ? 0.4 : 1, S = 2 * step * duty * A, front = S * lerp(0.44, 0.36, run), back = S - front;
      // in a long thobe or abaya people run with shorter, lower steps: a heel kicked high behind would drag the cloth up into a sack
      const strike = -lerp(0.3, 0.06, run) * walk, off = lerp(0.75, robe ? 0.8 : 1.05, run) * walk, liftH = robe ? lerp(0.045, 0.1, run) + sprint * 0.035 : lerp(0.045, 0.2, run) + sprint * 0.16;
      const leg = q => { // q 0..1: ground contact from 0 to duty, then the swing
        q -= Math.floor(q);
        if (q < duty) {
          const u = q / duty, z = front - S * u, pd = strike * (1 - smoothstep(0, 0.2, u)), pu = off * smoothstep(0.52, 1, u) ** 1.5;
          if (pu > 0) { const [az, ay] = plant(z + 0.15, pu); return [az, ay, pu]; }
          return [z, aH - 0.05 * Math.sin(pd), pd];
        }
        const w = (q - duty) / (1 - duty), m = -S * (1 - duty) / duty * 0.55, [z0, y0] = plant(-back + 0.15, off), z1 = front, w2 = w * w, w3 = w2 * w;
        const z = (2 * w3 - 3 * w2 + 1) * z0 + (w3 - 2 * w2 + w) * m + (-2 * w3 + 3 * w2) * z1 + (w3 - w2) * m, y1 = aH - 0.05 * Math.sin(strike);
        const pit = w < 0.6 ? lerp(off, lerp(0.05, 0.35, run), smoothstep(0, 0.6, w)) : lerp(lerp(0.05, 0.35, run), strike, smoothstep(0.6, 1, w));
        return [z, lerp(y0, y1, smoothstep(0, 1, w)) + liftH * A * Math.sin(Math.PI * w ** 0.72) * walk, pit];
      };
      const cyc = ph / (Math.PI * 2), l = leg(cyc), r = leg(cyc + 0.5), lz = run * 0.03;
      foot('L', lerp(t.fLz, l[0] - lz, walk), lerp(aH, l[1], walk), l[2] * walk); foot('R', lerp(t.fRz, r[0] - lz, walk), lerp(aH, r[1], walk), r[2] * walk);
      const w2 = lerp(lerp(0.098, 0.075, walk), 0.055, run); t.fwL = t.fwR = w2; t.toe = lerp(t.toe, 0.06, walk);
      // the body is as high as the legs on the ground allow, which gives the natural rise and fall of walking
      const reach = (z, y) => y + Math.sqrt(Math.max(0.05, ((lu + ll) * 0.995) ** 2 - z * z)) + 0.04;
      t.hipsY = Math.min(hy - 0.006 - 0.012 * walk - run * 0.045 - sprint * 0.02 + run * 0.028 * Math.cos(ph * 2 - duty * Math.PI * 4 + 0.4), duty > 0.5 ? Math.min(reach(t.fLz, t.fLy), reach(t.fRz, t.fRy)) : 9);
      t.side += s * 0.02 * walk * (1 - run * 0.6); t.hipsR = -c * lerp(0.09, 0.13, run) * walk; t.hipsZ = s * (0.03 + fem * 0.022) * walk * (1 - run * 0.4); t.hipsX = run * 0.08;
      t.spineY = c * lerp(0.17, 0.3, run) * walk; t.spineZ = t.spineZ - t.hipsZ * 0.85 - (st.turn || 0) * 0.14 * walk;
      t.spineX = 0.025 + br * 0.01 * idle + run * 0.1 + sprint * 0.1 + (this.elder ? 0.15 : 0) + this.posture * (this.posture > 0 ? 0.11 : 0.045); t.neckX = -run * 0.08 - this.posture * (this.posture > 0 ? 0.066 : 0.027);
      const aA = lerp(0.36, 0.72, run) * walk, bend = 0.24 + run * 1.2; t.shLx = 0.05 + aA * c - run * 0.1; t.shRx = 0.05 - aA * c - run * 0.1;
      t.elL = -bend - Math.max(0, -c) * 0.38 * walk; t.elR = -bend - Math.max(0, c) * 0.38 * walk; t.shLz = 0.1 + run * 0.1; t.shRz = -t.shLz;
      if (st.phone && (st.phone > 1 ? run < 0.3 : !(walk > 0.2))) { t.shRx = -0.55; t.elR = -1.75; t.shRz = 0.18; t.headX = 0.32; }
      if (st.air) { direct = false; t.hipsY = hy; t.hipsX = 0.1; foot('L', 0.16, aH + 0.34, 0.35); foot('R', -0.16, aH + 0.16, 0.75); t.shLx = -0.5; t.shRx = -0.2; t.shLz = 0.5; t.shRz = -0.5; t.elL = t.elR = -0.7; }
      if (st.umb) { t.shRx = -0.35; t.elR = -1.5; t.shRz = -0.02; } if (st.shield) { t.shLx = -1.75; t.elL = -1.75; t.shLz = -0.25; t.headX = 0.3; t.spineX += 0.12; }
      if (st.broom) { hand('R', 0.02, 1.2, 0.3, -1, 0.1, 0.2, 0, 1, 0); hand('L', 0.02, 0.92, 0.4, -1, 0, 0.2, 0, 1, 0); t.aik = 1; }
    } else if (mode === 'sweep') { const q = Math.sin(time * 3) * 0.09; t.spineX = 0.22; t.spineY = q * 1.6; hand('R', 0.02 - q, 1.17, 0.31, -1, 0.1, 0.2, 0, 1, 0); hand('L', 0.02 + q, 0.9, 0.41, -1, 0, 0.2, 0, 1, 0); t.aik = 1; t.headX = 0.3;
    } else if (mode === 'shake') { const q = this._modeT < 1.7 ? Math.sin(time * 12) * 0.07 : 0; t.shRx = -0.74 + q; t.elR = -0.52 - q; t.shRz = 0.14; t.headX = 0.08; t.spineX = 0.06;
    } else if (mode === 'clap') { const q = 0.028 + Math.abs(Math.sin(time * 8)) * 0.1; for (const k of ['L', 'R']) hand(k, q, hy + 0.2, 0.3, -0.1, 0.6, 0.8, 0, 0.8, -0.6, 0.9, -0.6, -0.4); t.aik = 1; t.headX = 0.04;
    } else if (mode === 'dua') { hands(0.1, hy + 0.3 - fem * 0.03, 0.27, -0.12, 0.55, 0.83, 1, 0, 0, 0.8, -0.8, -0.2); t.headX = 0.3; t.neckX = 0.1;
    } else if (mode === 'point') { t.shRx = -1.42; t.elR = -0.1; t.shRz = 0.06; t.spineY = 0.12; t.headY = 0;
    } else if (mode === 'heart') { hand('R', -0.04, hy + 0.31, 0.165 + fem * 0.02, -1, 0.1, 0, 0, 1, 0, 1, -0.7, -0.3); hand('L', 0.25, hy - 0.12, 0.04, 0, -1, 0.15, 0, 0, 1, 0.5, 0, -1); t.aik = 1; t.spineX = 0.1; t.headX = 0.16;
    } else if (mode === 'sit' || mode === 'sittalk' || mode === 'sitwave' || mode === 'sitclap' || mode === 'sitwrite' || mode === 'sithand' || mode === 'drive' || mode === 'ride') {
      t.ik = 0; t.hipsY = mode === 'ride' ? hy : hy - 0.48; t.hipLx = t.hipRx = -1.45; t.knL = t.knR = 1.4; t.hipLz = 0.08; t.hipRz = -0.08; t.ftL = t.ftR = 0.05;
      const q = (st.steer || 0), sit = mode.startsWith('sit'); if (!sit) { t.shLx = -1.02 - q * 0.25; t.shRx = -1.02 + q * 0.25; t.elL = -0.62 + q * 0.2; t.elR = -0.62 - q * 0.2; t.shLz = -0.14 + q * 0.28; t.shRz = 0.14 + q * 0.28; t.spineX = -0.05; } else { t.shLx = t.shRx = -0.42; t.elL = t.elR = -0.75; if (st.phone) { t.shLx = t.shRx = -0.6; t.elL = t.elR = -1.5; t.shLz = -0.12; t.shRz = 0.12; t.headX = 0.34; } if (st.sip > 0.8 && mode === 'sit') { t.shRx = -0.95; t.elR = -2.1; t.shRz = 0.12; t.headX = -0.06; } if (mode === 'sittalk') { t.shRx = -0.6 + Math.sin(time * 3.1) * 0.2; t.elR = -1.2 + Math.sin(time * 2.3) * 0.3; t.headY = Math.sin(time * 0.8) * 0.4; } if (mode === 'sitclap') { const c2 = Math.abs(Math.sin(time * 8)); t.shLx = t.shRx = -0.75; t.elL = t.elR = -1.15; t.shLz = -0.3 + c2 * 0.18; t.shRz = 0.3 - c2 * 0.18; } if (mode === 'sitwave') { t.shRx = -2.6; t.shRz = -0.3 + Math.sin(time * 9) * 0.25; t.elR = -0.5; } if (mode === 'sithand') { t.shRx = -2.85; t.shRz = -0.12; t.elR = -0.25; t.headX = -0.08; } if (mode === 'sitwrite') { const q = Math.sin(time * 7) * 0.05; t.spineX = 0.32; t.neckX = 0.12; t.headX = 0.42; t.shRx = -0.95 + q; t.elR = -1.05 - q; t.shRz = 0.18; t.shLx = -0.82; t.elL = -1.2; t.shLz = -0.12; } }
      if (mode === 'drive' && st.drop !== undefined) { // car seat: knees as high as the floor needs, shins forward
        const be = 0.95, up = Math.asin(clamp((ll * Math.cos(be) - st.drop / L.height) / lu, -0.2, 0.8)), th = Math.PI / 2 + up; t.hipLx = t.hipRx = -th; t.knL = t.knR = th - be; t.ftL = t.ftR = -0.35; t.hipLz = 0.1; t.hipRz = -0.06; t.spineX = -0.1; t.headX += 0.06;
        if (!st.wheel) { t.shLx = t.shRx = -0.5; t.elL = t.elR = -0.95; t.shLz = 0.05; t.shRz = -0.05; }
        else { const [wy, wz, fi] = st.wheel, h = L.height, hx = 0.185 * Math.cos(fi), hy2 = 0.185 * Math.sin(fi), g = (k, sg) => hand(k, (hx + 0.005) / h, (wy + sg * hy2 * 0.94) / h, (wz - 0.035 + sg * hy2 * 0.34) / h, -0.25, 0.25, 1, -0.2, 1, -0.1, 0.8, -1, -0.2); g('L', 1); g('R', -1); t.aik = 1; } }
      if (mode === 'ride') { // on a motorbike: sitting on the saddle, knees against the tank, feet on the pegs, leaning to the grips
        const H = L.height || 1; t.hipsY = (st.pillion ? 0.62 : 0.6) / H; t.hipLx = t.hipRx = -1.0; t.knL = t.knR = 1.7; t.hipLz = 0.3; t.hipRz = -0.3; t.ftL = t.ftR = -0.15; t.spineX = st.pillion ? 0.25 : 0.72; t.neckX = st.pillion ? -0.15 : -0.42; t.headX = st.pillion ? 0 : -0.12;
        if (st.bars) { const [bx, by, bz] = st.bars; hands(bx / H, by / H, bz / H, 0, -0.45, 1, -1, 0.3, 0.1, 0.9, -1, -0.3); }
        else if (st.pillion) { t.shLx = t.shRx = -0.5; t.elL = t.elR = -1.0; t.shLz = 0.25; t.shRz = -0.25; } }
    } else if (mode === 'takbir') { // hands raised beside the ears
      hands(0.235, hy + 0.6 - fem * 0.07, 0.075, 0, 1, 0.05, -1, 0, 0, 0.8, -1, 0.1); t.headX = 0.2;
    } else if (mode === 'qiyam') { // right hand over the left on the chest
      const bz = 0.155 + Math.max(0, L.weight) * 0.04 + Math.max(0, L.chest) * 0.015 + fem * 0.02, by = hy + 0.23;
      hand('L', 0.055, by, bz, -1, 0.05, 0.1, 0, 1, 0, 1, -0.7, -0.3); hand('R', 0.035, by + 0.02, bz + 0.035, -1, 0.02, -0.1, 0, 1, 0, 1, -0.7, -0.3); t.aik = 1; t.neckX = 0.14; t.headX = 0.26; t.headY = 0;
    } else if (mode === 'ruku') { // back level, hands on the knees, legs straight
      t.hipsY = hy - 0.02; t.hipsF = -0.15; t.hipsX = 0.8; t.spineX = 0.7; t.neckX = 0.05; t.headX = -0.12; t.headY = 0; t.fwL = t.fwR = 0.105; t.toe = 0.05;
      hands(0.112, aH + ll + 0.075, 0.052, 0.05, -1, 0.12, -1, 0, 0, 1, 0.4, -0.5);
    } else if (mode === 'sujud') { // forehead, palms, knees and toes on the floor
      const [, jz] = kneel(1.3, 1.3, 0.08, 1.28), hz = jz + 0.05; t.spineX = 0.89; t.neckX = 0.02; t.headX = -0.06; t.headY = 0;
      hands(0.225, 0.052, hz + 0.45, 0, -0.04, 1, -1, 0, 0, 0.9, 0.6, -0.8);
    } else if (mode === 'julus' || mode === 'salamR' || mode === 'salamL' || mode === 'beg') { // sitting on the heels
      const [kz] = kneel(2.75, 1.32, 1.16, 0.02), kn = 0.26; t.spineX = 0.04; t.headX = 0.16; t.headY = mode === 'salamR' ? -1.25 : mode === 'salamL' ? 1.25 : 0; if (t.headY) t.headX = 0.02;
      hands(0.115, kn - 0.005, kz - 0.13, 0.02, -0.22, 1, -1, 0, 0, 0.8, 0.1, -0.7);
      if (mode === 'beg') { t.headY = st.lookYaw || 0; t.spineX = 0.16; t.headX = 0.12; hand('R', 0.14, 0.5, kz + 0.02, 0, 0.12, 1, 1, 0, 0, 0.7, -0.8, -0.3); }
    } else if (mode === 'cross') { // sitting cross-legged on a cushion
      t.hipsY = 0.155; t.hipsF = -0.04; t.hipsX = -0.12; t.spineX = 0.16; t.toe = 1.15; t.fwL = -0.07; t.fwR = -0.03; t.fLz = 0.24; t.fLy = 0.085; t.fLp = 0.5; t.fRz = 0.33; t.fRy = 0.075; t.fRp = 0.5;
      hand('L', 0.25, 0.27, 0.2, 0.25, -0.35, 1, -1, 0.2, 0, 0.9, -0.1, -0.6); hand('R', 0.25, 0.27, 0.2, 0.25, -0.35, 1, -1, 0.2, 0, 0.9, -0.1, -0.6); t.aik = 1; t.headX = 0.02;
    } else if (mode === 'help') { // one knee on the floor, both hands working
      foot('L', 0.36, aH, 0); const [rz, ry] = plant(-0.2, 1.2); foot('R', rz, ry, 1.2); t.hipsY = 0.53; t.hipsF = 0.02; t.hipsX = 0.35; t.spineX = 0.42; t.headX = 0.15; t.fwL = t.fwR = 0.12; t.toe = 0;
      hand('L', 0.13, 0.42 + s * 0 + Math.sin(time * 6) * 0.06, 0.55, 0, -0.5, 1, 0, 1, 0.5); hand('R', 0.13, 0.42 - Math.sin(time * 6) * 0.06, 0.55, 0, -0.5, 1, 0, 1, 0.5); t.aik = 1;
    } else if (mode === 'talk') { t.shRx = -0.45 + Math.sin(time * 3.1) * 0.25; t.elR = -1.0 + Math.sin(time * 2.3) * 0.3; t.shRz = -0.2; t.shLx = -0.2 + Math.sin(time * 1.9) * 0.12; t.elL = -0.8; t.headY = Math.sin(time * 0.8) * 0.3; }
    else if (mode === 'wave') { t.shRx = -2.7; t.shRz = -0.3 + Math.sin(time * 9) * 0.25; t.elR = -0.4; }
    else if (mode === 'carry') { t.shLx = t.shRx = -0.75; t.elL = t.elR = -0.7; t.shLz = -0.1; t.shRz = 0.1; }
    else if (mode === 'down') { t.ik = 0; t.hipsY = 0.15; t.hipsX = -1.5; t.hipsF = -0.1; t.spineX = -0.04; t.hipLx = -0.12; t.hipRx = -0.5; t.knL = 0.12; t.knR = 0.85; t.hipLz = 0.14; t.hipRz = -0.12; t.ftL = 0.5; t.ftR = 0.4; t.shLz = 0.75; t.shRz = -0.45; t.shLx = 0.02; t.shRx = -0.1; t.elL = -0.3; t.elR = -0.5; t.headY = 0.5; t.headX = 0.1; }
    else if (mode === 'bed') { t.ik = 0; t.hipsY = 0.15; t.hipsX = -1.5; t.hipsF = -0.1; t.spineX = -0.06; t.hipLx = -0.06; t.hipRx = -0.06; t.knL = 0.1; t.knR = 0.1; t.hipLz = 0.04; t.hipRz = -0.04; t.ftL = 0.35; t.ftR = 0.35; t.shLz = 0.14; t.shRz = -0.14; t.shLx = 0.06; t.shRx = 0.06; t.elL = -0.35; t.elR = -0.35; t.headY = 0; t.headX = 0.25; } // lying in a bed on the back, arms by the sides
    else if (mode === 'door') { t.shRx = -1.25; t.elR = -0.35; t.shRz = 0.05; t.spineX = 0.1; }
    if (mode === 'move' && st.carry) { t.shLx = t.shRx = -0.75; t.elL = t.elR = -0.7; }
    // ease towards the pose; while walking the feet follow the ground exactly so they do not slide
    const slow = PRAY.has(mode) || PRAY.has(this._last) ? 5.2 : 7.5, k = mode === 'move' ? lerp(slow, 24, smoothstep(0.1, 0.5, this._modeT) * walk) : slow, kf = direct ? lerp(slow, 95, smoothstep(0, 0.35, this._modeT)) : k;
    for (const key in t) P[key] = P[key] === undefined ? t[key] : damp(P[key], t[key], key[0] === 'f' && key !== 'ftL' && key !== 'ftR' || direct && key === 'hipsY' ? kf : k, dt);
    if (mode !== 'move') this._last = mode; else if (this._modeT > 1.2) this._last = null;
    const q = clamp(P.headY, -1.2, 1.2);
    B.hips.position.set(P.side, P.hipsY, P.hipsF); B.hips.rotation.set(P.hipsX, P.hipsR, P.hipsZ); B.spine.rotation.set(P.spineX, P.spineY - P.hipsR, P.spineZ);
    B.neck.rotation.x = P.neckX - (PRAY.has(mode) ? 0 : P.spineX * 0.35); B.neck.rotation.y = q * 0.4; B.head.rotation.set(P.headX, q * 0.6, 0);
    B.shL.rotation.set(P.shLx, 0, P.shLz); B.shR.rotation.set(P.shRx, 0, P.shRz); B.elL.rotation.x = P.elL; B.elR.rotation.x = P.elR; B.wrL.rotation.set(-0.06, 0, -0.04); B.wrR.rotation.set(-0.06, 0, 0.04);
    B.hipL.rotation.set(P.hipLx, 0, P.hipLz); B.hipR.rotation.set(P.hipRx, 0, P.hipRz); B.knL.rotation.x = P.knL; B.knR.rotation.x = P.knR; B.ftL.rotation.set(P.ftL, 0, 0); B.ftR.rotation.set(P.ftR, 0, 0);
    const hp = B.hips.position, hq = B.hips.quaternion;
    if (P.ik > 0.002) for (const g of [1, -1]) {
      const n = g > 0 ? 'L' : 'R', hip = B['hip' + n], kn = B['kn' + n], ft = B['ft' + n], w = P.ik;
      _T.set(g * P['fw' + n] + P.side * 0.35, P['f' + n + 'y'], P['f' + n + 'z']).sub(hp).applyQuaternion(_Q.copy(hq).invert()); _pole.set(g * (P.toe + (1 - Math.min(1, P.hipsY / hy)) * 0.16), 0, 1).applyQuaternion(_Q);
      solveLimb(hip, kn, lu, ll, 1, _T, _pole, w);
      _Q2.copy(hq).multiply(hip.quaternion).multiply(kn.quaternion).invert(); _Q.setFromEuler(_E.set(P['f' + n + 'p'], g * P.toe, 0, 'YXZ')); ft.quaternion.slerp(_Q2.multiply(_Q), w);
    }
    if (P.aik > 0.002) {
      _S.copy(B.spine.position).applyQuaternion(hq).add(hp); _Q3.copy(hq).multiply(B.spine.quaternion); const ks = 1 - Math.exp(-slow * dt);
      for (const n of ['L', 'R']) {
        const sh = B['sh' + n], el = B['el' + n], wr = B['wr' + n], g = n === 'L' ? this._hL : this._hR, tq = n === 'L' ? this._hqL : this._hqR; if (P.aik < 0.05) g.copy(tq); else g.slerp(tq, ks);
        _Q.copy(_Q3).invert(); _T.set(P['h' + n + 'x'] + P.side, P['h' + n + 'y'], P['h' + n + 'z']).sub(_S).applyQuaternion(_Q); _pole.set(P['e' + n + 'x'], P['e' + n + 'y'], P['e' + n + 'z']).applyQuaternion(_Q);
        solveLimb(sh, el, 0.285, WRIST, -1, _T, _pole, P.aik);
        _Q2.copy(_Q3).multiply(sh.quaternion).multiply(el.quaternion).invert().multiply(g); wr.quaternion.slerp(_Q2, P.aik);
      }
    }
    if (this.hangs.length) { // scarves and long hair hang from the head instead of turning stiffly with it
      const pi = clamp(B.neck.rotation.x + B.head.rotation.x, -0.5, 0.6), yw = q, key = pi + yw * 3; if (Math.abs(key - (this._hk ?? 9)) > 0.012) { this._hk = key;
        for (const { m, y0, y1, base } of this.hangs) { const a = m.geometry.attributes.position.array; for (let i = 0; i < a.length; i += 3) { const k0 = smoothstep(y0, y1, base[i + 1]), p1 = -pi * k0, w1 = -yw * k0 * 0.85, cp = Math.cos(p1), spn = Math.sin(p1), cw = Math.cos(w1), sw = Math.sin(w1), y = base[i + 1] - y0, z = base[i + 2], x = base[i], z2 = z * cp + y * spn; a[i] = x * cw + z2 * sw; a[i + 1] = y0 + y * cp - z * spn; a[i + 2] = z2 * cw - x * sw; } m.geometry.attributes.position.needsUpdate = true; m.geometry.computeVertexNormals(); } }
    }
    this.blink -= dt; if (this.blink < 0) this.blink = 2 + Math.random() * 3.5; const bl = this.blink < 0.13 ? 1 : 0; if (this.lids) for (const l of this.lids) l.rotation.x = this.lidX + bl * 0.58;
    // far away the robe follows the legs less often, but it always follows: a robe that keeps an old pose lets the legs come through
    if (this.skirt && (st.deform !== false || !this._cloth || this._modeT < 0.6 || (this._dn = ((this._dn ?? (Math.random() * 6 | 0)) + 1) % 6) === 0)) this.drape(sp);
  }

  // The robe is a tube wrapped around both legs: every ring is centred between the legs at that height and is
  // pushed out wherever a leg would come through it. It never leaves the legs uncovered, in any pose.
  drape(sp) {
    const B = this.B, hp = B.hips.position, hq = B.hips.quaternion, lu = this.lu, ll = this.ll, wind = clamp((sp - 1) / 6, 0, 1), time = this.time, first = !this._cloth; this._cloth = true;
    const legs = [['L', 1], ['R', -1]].map(([n, g], i) => {
      const o = _leg[i]; o.h.set(g * 0.092, -0.04, 0).applyQuaternion(hq).add(hp); _Q.copy(hq).multiply(B['hip' + n].quaternion); o.a.set(0, -1, 0).applyQuaternion(_Q); o.k.copy(o.h).addScaledVector(o.a, lu);
      _Q.multiply(B['kn' + n].quaternion); o.b.set(0, -1, 0).applyQuaternion(_Q); return o;
    });
    const down = _v1.set(0, -1, 0).applyQuaternion(hq), sq = _Q3.copy(hq).multiply(B.spine.quaternion), so = _S.copy(B.spine.position).applyQuaternion(hq).add(hp);
    const at = (o, d, out) => d < 0 ? out.copy(o.h).addScaledVector(down, d) : d < lu ? out.copy(o.h).addScaledVector(o.a, d) : out.copy(o.k).addScaledVector(o.b, d - lu);
    const tan = (o, d, out) => { const u = smoothstep(lu - 0.13, lu + 0.13, d), v = smoothstep(-0.06, 0.16, d); return out.copy(down).multiplyScalar(1 - v).addScaledVector(o.a, v * (1 - u)).addScaledVector(o.b, v * u); };
    for (const R of [this.skirtRows, this.bishtRows]) {
      if (!R) continue;
      const a = R.mesh.geometry.attributes.position.array, outer = R.outer; let i = 0;
      for (const r of R.rows) {
        if (r.y > 0.16) { for (let k = 0; k < R.n; k++, i += 3) { _v2.set(r.px[k], r.y - 0.02, r.pz[k]).applyQuaternion(sq).add(so); a[i] = _v2.x; a[i + 1] = _v2.y; a[i + 2] = _v2.z; } continue; }
        const d = -r.y - 0.04, sw = smoothstep(-0.04, 0.12, r.y);
        at(legs[0], d, _p0); at(legs[1], d, _p1); _c.copy(_p0).add(_p1).multiplyScalar(0.5); tan(legs[0], d, _n).add(tan(legs[1], d, _v2)); if (_n.lengthSq() < 0.02) _n.set(0, -1, 0); _n.normalize();
        // loose cloth hangs; tight or folded cloth follows the legs
        const hang = (1 - smoothstep(0.35, 0.8, 1 + _n.y)) * smoothstep(0.1, 0.5, d) * 0.45; _n.y -= hang; _n.normalize();
        _ex.set(1, 0, 0).addScaledVector(_n, -_n.x).normalize(); _ez.crossVectors(_n, _ex);
        const slant = Math.min(1.6, 1 / Math.max(0.3, Math.min(tan(legs[0], d, _v2).normalize().dot(_n), tan(legs[1], d, _v2).normalize().dot(_n)))) - 1;
        _v2.copy(_p0).sub(_c); const mx = _v2.dot(_ex), mz = _v2.dot(_ez), mh = _v2.dot(_n), m2 = mx * mx + mz * mz, M = Math.sqrt(m2) || 1e-4, tilt = smoothstep(0.25, 0.85, 1 + _n.y);
        const leg = r.leg + outer, span = Math.max(0, Math.abs(mz) + leg - r.rz), pinch = clamp(1 - span * 0.75, 0.74, 1), up = lerp(0.145, leg + 0.012, smoothstep(0, 0.2, d)), q = d > 0 ? wind * d * d * 0.1 : 0;
        for (let k = 0; k < R.n; k++, i += 3) {
          let x = r.px[k] * lerp(1, pinch, tilt > 0.5 ? 0 : 1), z = r.pz[k]; if (tilt > 0) z = lerp(z, Math.sign(z) * Math.min(Math.abs(z), up * Math.abs(r.uz[k]) + 0.004), tilt);
          const e = Math.hypot(x, z) || 1e-4, ux = x / e, uz = z / e; let al = (ux * mx + uz * mz) / M; const pe = Math.abs(ux * mz - uz * mx) / M, sg = al < 0 ? -1 : 1; al = Math.abs(al);
          const lg2 = leg * (1 + slant * uz * uz); let hit = lg2 / Math.max(pe, 1e-4); if (hit * al > M) hit = al * M + Math.sqrt(Math.max(0, lg2 * lg2 - M * M * pe * pe)); void sg;
          const h = clamp(0.5 + 0.5 * (hit - e) / 0.03, 0, 1), rr = lerp(e, hit, h) + 0.03 * h * (1 - h); // smooth maximum
          x = ux * rr; z = uz * rr; const sh = clamp((x * mx + z * mz) / m2, -1.25, 1.25) * mh * smoothstep(0.1, 0.4, d);
          let X = _c.x + _ex.x * x + _ez.x * z + _n.x * sh, Y = _c.y + _ex.y * x + _ez.y * z + _n.y * sh, Z = _c.z + _ex.z * x + _ez.z * z + _n.z * sh - q;
          if (sw > 0) { _v2.set(r.px[k], r.y - 0.02, r.pz[k]).applyQuaternion(sq).add(so); X = lerp(X, _v2.x, sw * 0.8); Y = lerp(Y, _v2.y, sw * 0.8); Z = lerp(Z, _v2.z, sw * 0.8); }
          if (d > 0.3) X += Math.sin(time * 2.1 + r.y * 2) * 0.005 * d;
          a[i] = X; a[i + 1] = Y < 0.014 + outer * 0.2 ? 0.014 + outer * 0.2 : Y; a[i + 2] = Z;
        }
      }
      R.mesh.geometry.attributes.position.needsUpdate = true;
    }
    this._n = (this._n || 0) + 1; if (first || this._n % (this.hi ? 2 : 5) === 0) { this.skirt.geometry.computeVertexNormals(); if (this.bisht) this.bisht.geometry.computeVertexNormals(); }
    if (this.bisht) this.bisht.visible = !(this._mode === 'drive' || this._mode === 'ride' || this._mode.startsWith('sit') || this._mode === 'cross');
  }
}

const PRAY = new Set(['takbir', 'qiyam', 'itidal', 'ruku', 'sujud', 'julus', 'salamR', 'salamL']), WRIST = 0.258;
const _Q = new THREE.Quaternion(), _Q2 = new THREE.Quaternion(), _Q3 = new THREE.Quaternion(), _E = new THREE.Euler(), _T = new V3(), _S = new V3(), _pole = new V3(), _MA = new THREE.Matrix4(), _MB = new THREE.Matrix4();
const _v1 = new V3(), _v2 = new V3(), _p0 = new V3(), _p1 = new V3(), _c = new V3(), _n = new V3(), _ex = new V3(), _ez = new V3(), _h = new V3(), _j = new V3(), _x = new V3(), _leg = [0, 1].map(() => ({ h: new V3(), k: new V3(), a: new V3(), b: new V3() }));
// turn a hand so its fingers (-y) point along f and its thumb (+z) along th
function handQ(out, fx, fy, fz, tx, ty, tz) {
  _j.set(-fx, -fy, -fz).normalize(); _h.set(tx, ty, tz).addScaledVector(_j, -(_j.x * tx + _j.y * ty + _j.z * tz)).normalize(); _x.crossVectors(_j, _h); return out.setFromRotationMatrix(_MA.makeBasis(_x, _j, _h));
}
// two-bone limb: bend `lo` (hinge on x, direction sg) and turn `up` so the end reaches T; the joint points to `pole`
function solveLimb(up, lo, la, lb, sg, T, pole, w) {
  _h.copy(T).sub(up.position); const D = clamp(_h.length(), Math.abs(la - lb) + 0.03, (la + lb) * 0.9985), b = sg * (Math.PI - Math.acos(clamp((la * la + lb * lb - D * D) / (2 * la * lb), -1, 1)));
  _h.normalize(); _j.copy(pole).addScaledVector(_h, -_h.dot(pole)); if (_j.lengthSq() < 1e-6) _j.set(0, 0, sg); _j.normalize(); _MB.makeBasis(_h, _j, _x.crossVectors(_h, _j));
  let ey = -la - lb * Math.cos(b), ez = -lb * Math.sin(b); const l = Math.hypot(ey, ez); ey /= l; ez /= l;
  _h.set(0, ey, ez); _j.set(0, sg * ez, -sg * ey); _MA.makeBasis(_h, _j, _x.crossVectors(_h, _j)).transpose(); _Qt.setFromRotationMatrix(_MB.multiply(_MA));
  if (w > 0.998) { up.quaternion.copy(_Qt); lo.rotation.x = b; } else { up.quaternion.slerp(_Qt, w); lo.rotation.x = lerp(lo.rotation.x, b, w); }
}
const _Qt = new THREE.Quaternion();
