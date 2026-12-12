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
  freckles: 0, blemish: 0, wrinkle: 0, scar: 0, mole: 0,
  hair: 'short', hairLen: 0, hairLine: 0, hairTex: 0, beardSt: 'short', beardLen: 0, stache: 'full', burns: 0,
  shoulder: 0, chest: 0, waist: 0, arm: 0, leg: 0, muscle: 0, weight: 0,
  top: 'tshirt', bottom: 'jeans', topCol2: '#2b2f3a', collar: 'qatari', shoes: 'sandal', shoeCol: '#5a3c22', headCol: '#fbfbf8', bisht: 'none',
  watch: 'none', glasses: 'none', bag: 'none', bagCol: '#3a2a1c',
};
// older saves used beard:true/false and head:'hair'
export function normLook(l) {
  const o = { ...LOOK_DEFAULTS, ...(l || {}) };
  if (l && l.beardSt === undefined) { const on = l.beard !== undefined ? l.beard : !o.female; o.beardSt = on ? 'short' : 'none'; o.stache = on ? 'full' : 'none'; }
  if (o.female) { o.beardSt = 'none'; o.stache = 'none'; if (!(l && l.hair)) o.hair = 'long'; }
  for (const k in LOOK_DEFAULTS) if (typeof LOOK_DEFAULTS[k] === 'number') o[k] = clamp(+o[k] || 0, k === 'height' ? 0.88 : -1, k === 'height' ? 1.1 : k === 'scar' || k === 'mole' ? 3 : 1);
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
    hair: female ? P(['long', 'bun', 'medium']) : P(['buzz', 'short', 'short', 'side', 'curly']),
    beardSt: female ? 'none' : P(['none', 'stubble', 'short', 'short', 'full', 'goatee']), stache: female ? 'none' : P(['none', 'full', 'full', 'thin']),
    top: P(['tshirt', 'shirt', 'shirt', 'hoodie', 'jacket']), bottom: P(['jeans', 'trousers']), shoes: kind === 'thobe' ? 'sandal' : kind === 'abaya' ? 'dress' : P(['sneaker', 'dress']),
    shoeCol: kind === 'thobe' ? P(['#5a3c22', '#2a1a10', '#d8cbb8']) : P(['#1c1c1c', '#e8e8e8', '#5a3c22']), glasses: r() < 0.08 ? 'clear' : r() < 0.12 ? 'sun' : 'none',
    bag: r() < 0.1 && kind === 'casual' ? 'backpack' : 'none', watch: r() < 0.3 ? P(['gold', 'silver', 'black']) : 'none',
  };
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
const memo = (k, f) => { let v = cache.get(k); if (!v) { v = f(); cache.set(k, v); if (cache.size > 420) { const o = cache.keys().next().value; cache.delete(o); } } return v; };
const weave = () => memo('weave', () => { // cloth micro normal map
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), d = x.createImageData(S, S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const p = (j * S + i) * 4, u = Math.sin(i * Math.PI / 2) * 22 + (hash(i, j) - 0.5) * 18, v = Math.sin(j * Math.PI / 2) * 22 + (hash(j, i, 3) - 0.5) * 18; d.data[p] = 128 + u; d.data[p + 1] = 128 + v; d.data[p + 2] = 245; d.data[p + 3] = 255; }
  x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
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
    x.fillStyle = '#ece6df'; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = 'rgba(190,90,80,0.18)'; for (let k = 0; k < 14; k++) { x.beginPath(); const a = k / 14 * 6.28; x.moveTo(64 + Math.cos(a) * 62, 64 + Math.sin(a) * 62); x.lineTo(64 + Math.cos(a + 0.2) * 34, 64 + Math.sin(a + 0.2) * 34); x.stroke(); }
    const R = 29, g = x.createRadialGradient(64, 64, 6, 64, 64, R); const b = C(col); const s = k => `rgb(${b.clone().convertLinearToSRGB().toArray().map(v => Math.min(255, v * k * 255) | 0)})`;
    const raw = new THREE.Color(col).getStyle(); void s; g.addColorStop(0, raw); g.addColorStop(0.7, raw); g.addColorStop(1, '#1a120c');
    x.fillStyle = g; x.beginPath(); x.arc(64, 64, R, 0, 7); x.fill();
    x.lineWidth = 0.7; x.strokeStyle = 'rgba(255,220,170,0.13)'; for (let k = 0; k < 30; k++) { const a = k / 40 * 6.28; x.beginPath(); x.moveTo(64 + Math.cos(a) * 11, 64 + Math.sin(a) * 11); x.lineTo(64 + Math.cos(a) * (R - 3), 64 + Math.sin(a) * (R - 3)); x.stroke(); }
    x.fillStyle = '#050404'; x.beginPath(); x.arc(64, 64, 12, 0, 7); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.9)'; x.beginPath(); x.arc(56, 55, 4, 0, 7); x.fill();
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
  const keys = ['skin', 'female', 'freckles', 'blemish', 'wrinkle', 'scar', 'mole', 'browTh', 'browArch', 'browY', 'lipW', 'lipT', 'lipCol', 'noseL', 'eyeGap', 'eyeSz', 'eyeTilt', 'hairColor', 'beardSt', 'stache', 'burns', 'hair', 'age'];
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
    // lips
    const lip = new THREE.Color(L.skin).lerp(new THREE.Color(L.female ? '#a8383f' : '#8a4038'), 0.42 + L.lipCol * 0.4).getStyle();
    x.fillStyle = lip; x.beginPath(); x.moveTo(X(-F.lw), Y(F.my)); x.quadraticCurveTo(X(-F.lw * 0.5), Y(F.my + F.lt * 1.3), X(-0.004), Y(F.my + F.lt * 1.25)); x.lineTo(X(0), Y(F.my + F.lt * 0.95)); x.lineTo(X(0.004), Y(F.my + F.lt * 1.25)); x.quadraticCurveTo(X(F.lw * 0.5), Y(F.my + F.lt * 1.3), X(F.lw), Y(F.my)); x.quadraticCurveTo(X(0), Y(F.my - F.lt * 2.9), X(-F.lw), Y(F.my)); x.fill();
    line([[-F.lw, F.my], [-F.lw * 0.4, F.my - 0.0006], [0, F.my + 0.0004], [F.lw * 0.4, F.my - 0.0006], [F.lw, F.my]], 0.0013, 'rgba(50,15,12,0.75)');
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
  if (L.stache !== 'none') { const h = L.stache === 'thin' ? 0.0035 : 0.0068, w2 = F.lw + (L.stache === 'handlebar' ? 0.013 : 0.004); if (ax < w2) w = Math.max(w, gs(y - (F.my + F.lt * 1.3 + h * 0.75 - ax * 0.09), h * 0.62)); if (L.stache === 'handlebar' && ax > F.lw && ax < F.lw + 0.011 && y < F.my && y > F.my - 0.024) w = 0.9; }
  if (lipZone) return y > F.my ? w : 0;
  const side = y < 0.01 + L.burns * 0.02 && ax > 0.066;
  const full = y < -0.038 - (0.062 - Math.min(ax, 0.062)) * 0.55;
  if (b === 'full' || b === 'long' || b === 'short' || b === 'stubble') { if (full || side) w = Math.max(w, 0.95); if (ax < 0.034 && ax > F.lw && y < F.my + 0.012) w = Math.max(w, 0.9); }
  if (b === 'goatee' && ax < 0.021 && y < F.my - F.lt * 2.5) w = Math.max(w, 0.95);
  if (b === 'circle' && ((ax < 0.024 && y < F.my - F.lt * 2.5) || (ax > F.lw && ax < F.lw + 0.009 && y < F.my + 0.014))) w = Math.max(w, 0.95);
  if (b === 'strap' && (side || (y < -0.07 - (0.05 - Math.min(0.05, ax)) * 0.62))) w = Math.max(w, 0.9);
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
    }
    // mouth and chin
    z += 0.0045 * gs(x, 0.026) * gs(y - F.my, 0.016);
    const lw = gs(x, F.lw * 0.62); z += lw * ((0.0042 + L.lipT * 0.0016) * gs(y - F.my - F.lt * 0.85, F.lt * 0.62) + (0.0052 + L.lipT * 0.002) * gs(y - F.my + F.lt * 1.25, F.lt * 0.85) - 0.0052 * gs(y - F.my, 0.0017) - 0.0022 * gs(y - F.my + F.lt * 3.4, 0.0045));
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
};
function hairline(L, phi) { const a = Math.abs(phi), up = L.hairLine * 0.018; // y of the hair edge around the head
  const st = L.hair === 'receding' ? 0.026 : 0; const temple = gs(a - 0.62, 0.2) * (0.012 + st); if (a < 1.05) return 0.061 + up + temple + (L.hair === 'receding' ? 0.01 : 0) - a * 0.006; if (a < 1.5) return lerp(0.054 + up, -0.012 - L.burns * 0.02, (a - 1.05) / 0.45); return null; }

function buildHead(L, B, hi, add) {
  const nx = hi ? 100 : 34, ny = hi ? 78 : 30, G = headGrid(L, nx, ny), F = G.F, hy = 0.125, hc = new THREE.Color(L.hairColor);
  const place = (g, mat, cast = true) => { g.translate(0, hy, 0.006); return add(B.head, g, mat, cast); };
  const covered = ['ghutra', 'shemagh', 'shayla'].includes(L.head);
  const skinM = memo('skinm' + hi + faceTexture(L, hi).uuid, () => new THREE.MeshPhysicalMaterial({ map: faceTexture(L, hi), roughness: 0.56, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ff9a7a') }));
  place(gridGeo(G), skinM);
  // eyes with lids
  const v = new V3(), eyeZ = (() => { let best = 0; for (let k = 0; k < G.P.length; k += 4) if (G.P[k + 2] > 0 && Math.abs(G.P[k] - F.ex) < 0.008 && Math.abs(G.P[k + 1] - F.ey) < 0.008) best = Math.max(best, G.P[k + 2]); return best || 0.075; })();
  const eg = memo('eyegeo', () => { const g = new THREE.SphereGeometry(1, 20, 16); const p = g.attributes.position, u = g.attributes.uv; for (let k = 0; k < p.count; k++) u.setXY(k, p.getX(k) * 0.5 + 0.5, p.getZ(k) > 0 ? p.getY(k) * 0.5 + 0.5 : 0.02); return g; });
  const em = memo('eyem' + L.eyeCol, () => new THREE.MeshPhysicalMaterial({ map: eyeTexture(L.eyeCol), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 }));
  const lidUp = memo('lidu', () => new THREE.SphereGeometry(1.07, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)), lidDn = memo('lidd', () => new THREE.SphereGeometry(1.06, 18, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5));
  const lidM = memo('lidm' + L.skin, () => new THREE.MeshStandardMaterial({ color: new THREE.Color(L.skin).multiplyScalar(0.86), roughness: 0.6 }));
  const lashM = memo('lash', () => new THREE.MeshStandardMaterial({ color: 0x0d0908, roughness: 0.9 }));
  this.lids = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(s * F.ex, hy + F.ey, eyeZ - F.er * 0.62 + 0.006); e.rotation.z = s * F.tilt; e.scale.set(F.er * 1.08, F.er, F.er); B.head.add(e);
    const ball = new THREE.Mesh(eg, em); ball.userData.keep = 1; e.add(ball);
    const up = new THREE.Mesh(lidUp, lidM); up.userData.keep = 1; up.rotation.x = -0.42 + (L.female ? -0.05 : 0.04); e.add(up); const dn = new THREE.Mesh(lidDn, lidM); dn.userData.keep = 1; dn.rotation.x = 0.36; e.add(dn);
    if (hi) { const la = new THREE.Mesh(memo('lashg', () => new THREE.TorusGeometry(1.075, 0.045, 5, 18, Math.PI)), lashM); la.userData.keep = 1; la.rotation.x = Math.PI / 2; la.rotation.z = 0; up.add(la); if (L.female) la.scale.setScalar(1.06); }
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
    const len = 1 + L.hairLen * 0.6, hat = L.head === 'cap' || L.head === 'taqiyah', tx = 1 + L.hairTex;
    const g = gridGeo(G, (x, y, z, ph, i) => {
      const a = Math.abs(ph), line = hairline(L, ph), back = a > 1.5; const lowBack = H[2] - (back && L.hairLen > 0 && H[2] < -0.09 ? L.hairLen * 0.02 : 0);
      const edge = back ? y - lowBack : y - line; const m = smoothstep(-0.004, 0.012, edge); if (edge < -0.012) return [x * 0.96, y, z * 0.96, 0];
      const top = smoothstep(0.02, 0.1, y); let o = lerp(H[1], H[0], top) * len; if (L.hair === 'side') o *= 1 + 0.6 * smoothstep(-0.05, 0.05, x) * top;
      if (L.hair === 'medium' || L.hair === 'long') o *= 1 - 0.35 * gs(a, 0.35);
      const no = H[3] * tx * (0.5 + 0.5 * Math.sin(x * H[4] * 4 + Math.sin(y * H[4] * 2.4) * 2) * Math.cos(z * H[4] * 3.4 + y * H[4])) + (hash(i, 7) - 0.5) * H[3] * 0.5;
      if (hat && y > 0.035) o = Math.min(o, 0.004); const k = -0.003 + (o + no) * m, l = Math.hypot(x, y * 0.9, z) || 1; return [x + x / l * k, y + y / l * k, z + z / l * k, 1];
    });
    place(colorize(g, (x, y, z, k) => hc.clone().multiplyScalar(0.78 + 0.5 * hash(Math.round(Math.atan2(x, z) * 34), L.hair === 'curly' || L.hair === 'afro' ? Math.round(y * 160) : 1) + y * 0.8)), M.hair);
    const tail = (rings, n = 12) => { const t = new Mesher(); t.loft(rings.map(r => ({ ...r, col: hc.clone().multiplyScalar(0.8 + r.y * 0.8 + 0.1), b0: 0, fold: 0.1, fn: 7 })), n); add(B.head, t.build(), M.hair); };
    if (L.hair === 'bun') { const t = new Mesher(); t.geo(new THREE.SphereGeometry(0.034 * len, 14, 10), hc.clone().multiplyScalar(0.95), mat4(0, hy + 0.045, -0.105)); add(B.head, t.build(), M.hair); }
    if (L.hair === 'pony') tail([{ y: hy + 0.05, z: -0.1, rx: 0.018, rz: 0.018 }, { y: hy + 0.03, z: -0.135, rx: 0.027, rz: 0.023 }, { y: hy - 0.08, z: -0.14, rx: 0.027, rz: 0.02 }, { y: hy - 0.2 * len, z: -0.12, rx: 0.008, rz: 0.008 }]);
    if (L.hair === 'long' || L.hair === 'medium') { const d = L.hair === 'long' ? 0.28 : 0.09; tail([{ y: hy + 0.02, z: -0.045, rx: 0.086, rz: 0.062 }, { y: hy - 0.06, z: -0.05, rx: 0.09, rz: 0.058 }, { y: hy - 0.06 - d * len * 0.5, z: -0.062, rx: 0.096, rz: 0.044 }, { y: hy - 0.06 - d * len, z: -0.07, rx: 0.078, rz: 0.026 }], 20); }
  }
  // beard & moustache shells
  if (L.beardSt !== 'none' && L.beardSt !== 'stubble' || L.stache !== 'none') {
    const Ls = { short: 0.0035, goatee: 0.008, circle: 0.006, strap: 0.0035, full: 0.0115, long: 0.02, stubble: 0 }[L.beardSt] || 0, bl = Ls * (1 + L.beardLen * 0.6), lb = { ...L, beardSt: L.beardSt === 'stubble' ? 'none' : L.beardSt };
    const g = gridGeo(G, (x, y, z, ph, i) => { if (y > 0.04 || z < -0.035) return [x * 0.96, y, z * 0.96, 0]; const w = beardMask(lb, x, y, F); if (w < 0.12) return [x * 0.985, y, z - 0.0022, w > 0 ? 1 : 0]; const isM = y > F.my && Math.abs(x) < F.lw + 0.01; const k = (isM ? 0.0042 : bl) * smoothstep(0.1, 0.8, w) * (0.85 + 0.35 * hash(i, 3)); const dn = isM ? 0 : smoothstep(-0.07, -0.11, y) * bl * (L.beardSt === 'long' ? 3.2 : 1.1); return [x * (1 + k * 4), y - dn, z + k * (z > 0.03 ? 1 : 0.4), 1]; });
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
    place(g, mt);
    const ag = new Mesher(), bl = C('#0c0c0d'); for (const [y, r] of [[0.062, 1.0], [0.078, 0.965]]) ag.geo(new THREE.TorusGeometry(0.088, 0.0068, 8, hi ? 36 : 18), bl, mat4(0, y, -0.006, r, r * 1.2, 1, Math.PI / 2 - 0.16)); place(ag.build(), M.cloth);
  } else if (L.head === 'taqiyah') { const t = new Mesher(), w = C(L.headCol); t.loft([{ y: 0.052, rx: 0.0835, rz: 0.104 }, { y: 0.085, rx: 0.079, rz: 0.098 }, { y: 0.112, rx: 0.062, rz: 0.078 }, { y: 0.127, rx: 0.03, rz: 0.04 }, { y: 0.13, rx: 0.004, rz: 0.005 }].map(r => ({ ...r, col: w, b0: 0 })), hi ? 32 : 16, false, true); place(t.build(), M.cloth); }
  else if (L.head === 'cap') { const t = new Mesher(), w = C(L.headCol === '#fbfbf8' ? L.cloth : L.headCol); t.loft([{ y: 0.05, rx: 0.085, rz: 0.106 }, { y: 0.09, rx: 0.082, rz: 0.1 }, { y: 0.122, rx: 0.06, rz: 0.074 }, { y: 0.138, rx: 0.02, rz: 0.026 }].map(r => ({ ...r, col: w, b0: 0 })), hi ? 32 : 16, false, true); t.geo(new THREE.CylinderGeometry(0.08, 0.08, 0.005, 20, 1, false, -1.2, 2.4), w.clone().multiplyScalar(0.8), mat4(0, 0.052, 0.072, 0.92, 1, 1.15, 0.12)); place(t.build(), M.cloth); }
  else if (L.head === 'shayla') {
    const col = L.outfit === 'abaya' ? (L.headCol === '#fbfbf8' ? '#141416' : L.headCol) : (L.headCol === '#fbfbf8' ? '#5a4a52' : L.headCol), cc = C(col);
    const g = gridGeo(G, (x, y, z, ph) => { const a = Math.abs(ph); const open = a < 1.02 && y < 0.062 && y > -0.125 + a * 0.01; if (open && !(a > 0.9)) return [x * 0.97, y, z - 0.006, 0]; const l = Math.hypot(x, y * 0.8, z) || 1, k = 0.0115 + 0.0025 * Math.sin(y * 170 + ph * 5); return [x + x / l * k, y + y / l * k * 0.8, z + z / l * k, 1]; });
    place(colorize(g, () => cc), M.cloth);
    const t = new Mesher(); t.loft([{ y: -0.072, z: -0.03, rx: 0.07, rz: 0.066, zf: 0.9 }, { y: -0.112, z: -0.012, rx: 0.07, rz: 0.079 }, { y: -0.145, rx: 0.086, rz: 0.089, fold: 0.04, fn: 6 }, { y: -0.185, rx: 0.15, rz: 0.11, fold: 0.04, fn: 7 }, { y: -0.27, rx: 0.2, rz: 0.142, fold: 0.06, fn: 7 }].map(r => ({ ...r, col: cc, b0: 0 })), hi ? 36 : 18, false, false); place(t.build(), M.cloth);
  }
  if (L.glasses !== 'none') {
    const t = new Mesher(), fr = C('#17120f'), w = 0.0215; for (const s of [-1, 1]) { t.geo(new THREE.TorusGeometry(w, 0.0016, 6, 24), fr, mat4(s * 0.0325, F.ey - 0.002, eyeZ + 0.0135, 1.05, 0.82, 1)); t.geo(new THREE.BoxGeometry(0.003, 0.003, 0.1), fr, mat4(s * 0.076, F.ey + 0.004, eyeZ - 0.038)); t.geo(new THREE.BoxGeometry(0.022, 0.003, 0.003), fr, mat4(s * 0.066, F.ey + 0.004, eyeZ + 0.011)); }
    t.geo(new THREE.BoxGeometry(0.017, 0.0022, 0.0022), fr, mat4(0, F.ey + 0.001, eyeZ + 0.0165)); place(t.build(), M.cloth);
    for (const s of [-1, 1]) { const l = new THREE.CircleGeometry(w, 20); l.scale(1.05, 0.82, 1); l.translate(s * 0.0325, F.ey - 0.002, eyeZ + 0.0135); place(l, L.glasses === 'sun' ? M.sun : M.lens, false); }
  }
  void v;
}

// ---------------------------------------------------------------- body
const BONES = ['hips', 'spine', 'neck', 'head', 'shL', 'shR', 'elL', 'elR', 'hipL', 'hipR', 'knL', 'knR', 'ftL', 'ftR'];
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
    const hy = this.hipY, lu = 0.45 * legK, ll = 0.43 * legK; this.baseHip = hy;
    bone('hips', this.body, 0, hy, 0); bone('spine', B.hips, 0, 0.02, 0); bone('neck', B.spine, 0, 0.515, -0.004); bone('head', B.neck, 0, 0.056, 0.01); B.head.scale.setScalar(1.07);
    bone('shL', B.spine, sh, 0.475, -0.005); bone('shR', B.spine, -sh, 0.475, -0.005); bone('elL', B.shL, 0, -0.285, 0); bone('elR', B.shR, 0, -0.285, 0);
    bone('hipL', B.hips, 0.092, -0.04, 0); bone('hipR', B.hips, -0.092, -0.04, 0); bone('knL', B.hipL, 0, -lu, 0); bone('knR', B.hipR, 0, -lu, 0); bone('ftL', B.knL, 0, -ll, 0); bone('ftR', B.knR, 0, -ll, 0);
    const sorted = BONES.map(k => B[k]); void list;
    this.meshes = [];
    const add = (parent, g, mat, cast = true) => { const m = new THREE.Mesh(g, mat); m.castShadow = cast; parent.add(m); this.meshes.push(m); return m; };
    const T = new Mesher(), skin = C(L.skin), cloth = C(L.cloth), y0 = hy + 0.02;
    // torso
    const ch = 1 + L.chest * 0.13 + mu * 0.05 + W * 0.06, wa = 1 + L.waist * 0.15 + W * 0.2 - mu * 0.03 - f * 0.07, hp = 1 + W * 0.11 + f * 0.05, belly = 1 + Math.max(0, W) * 0.45 + Math.max(0, L.waist) * 0.12;
    const topK = robe ? 1.1 : { tshirt: 1.05, shirt: 1.06, hoodie: 1.15, jacket: 1.13 }[L.top] || 1.05, tc = robe ? cloth : cloth, sp = bi('spine'), hb = bi('hips'), nb = bi('neck');
    const R = (y, rx, rz, b0, b1, w, o = {}) => ({ y, rx, rz, b0, b1, w, col: tc, sq: 0.25, ...o }), K = topK;
    const bust = f ? 1.16 : 1 + mu * 0.06;
    T.loft([R(y0 + 0.535, 0.058 * K, 0.056 * K, sp, nb, 0.3, { sq: 0 }), R(y0 + 0.52, sh * 0.48, 0.068 * K, sp, sp, 0, { sq: 0 }), R(y0 + 0.503, sh * 0.76, 0.078 * K, sp, sp, 0, { sq: 0.1 }), R(y0 + 0.474, sh * 0.99, 0.087 * K, sp, sp, 0), R(y0 + 0.42, sh * 0.98 * Math.min(K, 1.05), 0.104 * ch * K, sp, sp, 0), R(y0 + 0.34, 0.158 * ch * K, 0.118 * ch * K, sp, sp, 0, { zf: bust }), R(y0 + 0.24, 0.146 * ch * K, 0.11 * K, sp, sp, 0, { zf: lerp(bust, belly, 0.5) }), R(y0 + 0.13, 0.135 * wa * K, 0.1 * K, sp, hb, 0.25, { zf: belly, fold: robe ? 0 : 0.012 }), R(y0 + 0.03, 0.146 * lerp(wa, hp, 0.6) * K, 0.105 * K, sp, hb, 0.65, { zf: lerp(1, belly, 0.7), fold: robe ? 0 : 0.014 }), R(y0 - 0.045, 0.157 * hp * K * (robe ? 0.9 : 1), 0.113 * hp * K * (robe ? 0.9 : 1.05), hb, hb, 0), ...(robe ? [] : [R(y0 - 0.075, 0.163 * hp * K, 0.119 * hp * K, hb, hb, 0), R(y0 - 0.125, 0.171 * hp * K, 0.142 * hp * K, hb, hb, 0)])], n * 1.5, true, true);
    // neck
    const nk = 1 + mu * 0.12 + W * 0.08 - f * 0.14;
    T.loft([{ y: y0 + 0.625, rx: 0.05 * nk, rz: 0.053 * nk, z: -0.002, b0: nb, b1: bi('head'), w: 0.5, col: shade(L.skin, 0.94) }, { y: y0 + 0.555, rx: 0.053 * nk, rz: 0.054 * nk, b0: nb, b1: sp, w: 0.4, col: shade(L.skin, 0.96) }, { y: y0 + 0.5, rx: 0.066 * nk, rz: 0.062 * nk, b0: sp, col: skin }], n, false, false);
    // collars, plackets, hoods
    if (L.outfit === 'thobe') {
      if (L.collar !== 'omani') T.loft([{ y: y0 + 0.565, rx: 0.0615, rz: 0.0625, z: 0.002, b0: nb, b1: sp, w: 0.6, col: shade(L.cloth, 0.97) }, { y: y0 + 0.522, rx: 0.072, rz: 0.07, b0: sp, col: cloth }], n, false, false);
      const gold = C(L.collar === 'kuwaiti' ? '#d8d2c2' : '#c9ccd0'); for (let k = 0; k < 4; k++) T.geo(new THREE.SphereGeometry(0.0055, 6, 5), gold, mat4(0, y0 + 0.47 - k * 0.055, 0.089 * K + 0.012 + [0, 0.012, 0.018, 0.018][k] * ch, 1, 1, 0.5), sp);
      T.geo(new THREE.BoxGeometry(0.024, 0.2, 0.004), shade(L.cloth, 0.93), mat4(0, y0 + 0.395, 0.104 * K * ch + 0.006, 1, 1, 1, -0.07), sp);
      if (L.collar === 'omani') { T.geo(new THREE.CylinderGeometry(0.004, 0.011, 0.11, 6), shade(L.cloth, 0.9), mat4(0.02, y0 + 0.43, 0.118 * ch), sp); }
      else T.geo(new THREE.BoxGeometry(0.06, 0.055, 0.004), shade(L.cloth, 0.95), mat4(0.075, y0 + 0.37, 0.108 * ch * K, 1, 1, 1, -0.05, 0.35), sp);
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
      const prof = [[0.026, 0.018, 0.6], [0.016, 0.04, 0.5], [-0.012, 0.0535, 0.25], [-0.07, 0.0535, 0], [-0.15, 0.0475 * (1 + mu * 0.12), 0], [-0.235, 0.042, 0], [-0.27, 0.0405, 0.35], [-0.3, 0.0405, 0.65], [-0.34, 0.041 * (1 + mu * 0.08), 1], [-0.43, 0.034, 1], [-0.52, 0.0265, 1], [-0.545, 0.0265, 1]];
      const ring = (d, r, w, k, col) => d > -0.02 ? { x: x - sg * (d > 0 ? d * 0.5 : 0), y: yS + d, z: -0.005, rx: r * ar * k, rz: r * ar * k * 1.04, b0, b1: sp, w, col } : { x, y: yS + d, z: -0.005, rx: r * ar * k, rz: r * ar * k * 1.04, b0, b1, w, col };
      if (slv < 1) T.loft(prof.filter(p => p[0] < -0.1).map(p => ring(p[0], p[1], p[2], 1, skin)), n, false, false);
      const ck = robe ? 1.12 : { tshirt: 1.13, shirt: 1.1, hoodie: 1.24, jacket: 1.22 }[L.top];
      const sl = prof.filter(p => -p[0] <= slv).map(p => { const q = ring(p[0], p[1], p[2], (p[0] > -0.05 ? 1.04 : ck) * (robe && p[0] < -0.35 ? 1 + (-p[0] - 0.35) * (L.outfit === 'abaya' ? 4.6 : 2.2) : 1), tc); q.fold = 0.018; q.fn = 3; return q; });
      if (slv < 1) sl.push(ring(-slv, 0.05, 0, 1.2, tc)); else if (L.top === 'shirt' && !robe || L.outfit === 'thobe') sl.push({ ...ring(-0.548, 0.029, 1, ck * 1.35, shade(L.cloth, 0.92)) });
      T.loft(sl, n, true, false);
      // hand: palm, four fingers, thumb
      const hm = (g, hx, hy2, hz, ...q) => T.geo(g, skin, mat4(x + hx * sg, yS - 0.285 + hy2, hz - 0.005, ...q), b1), HS = f ? 0.9 : 1;
      hm(memo('palm' + hi, () => new THREE.SphereGeometry(1, hi ? 14 : 8, hi ? 10 : 6)), 0, -0.302, 0.002, 0.0165 * HS, 0.044 * HS, 0.036 * HS);
      const fg = memo('fing' + hi, () => new THREE.CapsuleGeometry(1, 5.2, 3, hi ? 8 : 5)); for (let k = 0; k < 4; k++) hm(fg, -0.004, -0.352 + Math.abs(k - 1.3) * 0.004, 0.024 - k * 0.0155, 0.0072 * HS, 0.0072 * HS, 0.0072 * HS, 0, 0, -0.12 * sg);
      hm(fg, -0.005, -0.312, 0.041, 0.0078 * HS, 0.0062 * HS, 0.0078 * HS, -0.55, 0, 0);
    }
    // legs (under robes they are short trousers) + shoes
    const lg = 1 + L.leg * 0.04 + mu * 0.1 + W * 0.14 + f * 0.02, pc = C(robe ? (L.outfit === 'thobe' ? '#f4f2ec' : '#1a1a1c') : L.pants), pk = robe ? 1 : L.bottom === 'jeans' ? 1.07 : 1.14;
    for (const s of ['L', 'R']) {
      const sg = s === 'L' ? 1 : -1, x = sg * 0.092, b0 = bi('hip' + s), b1 = bi('kn' + s), yH = hy - 0.04;
      const ring = (d, r, w, o = {}) => ({ x: x * (d > -0.1 ? 0.96 : 1), y: yH + d * legK, z: d < -0.5 && d > -0.75 ? -0.008 : 0, rx: r * lg * pk, rz: r * lg * pk * 1.06, b0, b1, w, col: pc, fold: robe ? 0 : 0.016, fn: 4, ...o });
      T.loft([ring(0.05, 0.066, 0, { b0, b1: hb, w: 0.6 }), ring(-0.02, 0.078, 0, { b1: hb, w: 0.55 }), ring(-0.12, 0.083, 0, { b1: hb, w: 0.15 }), ring(-0.26, 0.072, 0), ring(-0.39, 0.059, 0.12), ring(-0.45, 0.056, 0.5), ring(-0.51, 0.054, 0.88), ring(-0.6, 0.056, 1), ring(-0.72, 0.046, 1), ring(-0.83, robe ? 0.036 : 0.042, 1), ring(-0.865, robe ? 0.034 : L.bottom === 'jeans' ? 0.046 : 0.052, 1)], n, true, !robe);
      if (robe || L.shoes === 'sandal') T.loft([{ x, y: yH - 0.82 * legK, rx: 0.036, rz: 0.04, b0: b1, col: skin }, { x, y: yH - 0.9 * legK, rx: 0.034, rz: 0.042, b0: b1, b1: bi('ft' + s), w: 0.7, col: skin }], n, false, false);
      const F = new Mesher(), sc = C(L.shoeCol), so = shade(L.shoeCol, 0.45), sole = L.shoes === 'sneaker' ? C('#f1f0ec') : so, sphere = memo('foots' + hi, () => new THREE.SphereGeometry(1, hi ? 18 : 10, hi ? 12 : 7)), fc = L.shoes === 'sandal' ? skin : sc, h0 = -(hy - 0.04 - lu - ll);
      F.geo(sphere, fc, mat4(0, h0 + 0.045, 0.02, 0.041, 0.036, 0.075)); F.geo(sphere, fc, mat4(0, h0 + 0.034, 0.1, 0.044, 0.024, 0.062)); F.geo(sphere, fc, mat4(0, h0 + 0.042, -0.038, 0.034, 0.034, 0.036));
      if (L.shoes !== 'sandal') F.loft([{ y: h0 + 0.1, z: -0.012, rx: 0.037, rz: 0.044, col: sc, b0: 0 }, { y: h0 + 0.05, z: -0.004, rx: 0.04, rz: 0.06, col: sc, b0: 0 }], n, false, false);
      const sg2 = new THREE.CapsuleGeometry(0.043, 0.14, 3, hi ? 14 : 8); F.geo(sg2, sole, mat4(0, h0 + 0.0105, 0.038, 1, 1, 0.24, Math.PI / 2));
      if (L.shoes === 'sandal') { F.geo(new THREE.TorusGeometry(0.044, 0.0085, 6, 14, Math.PI), sc, mat4(0, h0 + 0.018, 0.085, 1, 0.95, 2.4)); F.geo(new THREE.TorusGeometry(0.012, 0.004, 5, 12), sc, mat4(0.022 * sg, h0 + 0.05, 0.13)); for (let k = 0; k < 5; k++) F.geo(sphere, skin, mat4((k - 2) * 0.0155, h0 + 0.029, 0.158 - Math.abs(k - (sg > 0 ? 1 : 3)) * 0.007, 0.0085, 0.0095, 0.014)); }
      if (L.shoes === 'sneaker') for (let k = 0; k < 4; k++) F.geo(new THREE.BoxGeometry(0.036, 0.004, 0.006), C('#ffffff'), mat4(0, h0 + 0.079 - k * 0.006, 0.035 + k * 0.016, 1, 1, 1, 0.4));
      add(B['ft' + s], F.build(), M.cloth);
    }
    const geo = T.build(true); geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2).map((_, k) => { const i = k >> 1, p = geo.attributes.position; return k & 1 ? p.getY(i) * 14 : (p.getX(i) + p.getZ(i)) * 14; }), 2));
    const mat = memo('m.body', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, side: THREE.DoubleSide, normalMap: weave(), normalScale: new THREE.Vector2(0.18, 0.18) }));
    this.skin = new THREE.SkinnedMesh(geo, mat); this.skin.frustumCulled = false; this.skin.castShadow = true; this.body.add(this.skin); this.meshes.push(this.skin);
    this.body.updateMatrixWorld(true); this.skeleton = new THREE.Skeleton(sorted); this.skin.bind(this.skeleton, this.skin.matrixWorld);
    buildHead.call(this, L, B, hi, add);
    // robe skirt: simulated cloth shape
    if (robe) {
      const ab = L.outfit === 'abaya', rows = hi ? 14 : 8, seg = hi ? 44 : 22, t = new Mesher(), prof = ab ? [[0.1, 0.152], [-0.06, 0.19], [-0.45, 0.245], [-0.93, 0.31]] : [[0.1, 0.152], [-0.06, 0.182], [-0.45, 0.215], [-0.915, 0.25]], rr = [];
      for (let j = 0; j <= rows; j++) { const q = j / rows * 3, k = Math.min(2, Math.floor(q)), e = q - k; const yy = lerp(prof[k][0], prof[k + 1][0], e) * (j ? legK : 1), r = lerp(prof[k][1], prof[k + 1][1], e) * lerp(Math.max(hp, wa * 0.96), 1, j / rows); rr.push({ y: yy, rx: r, rz: r * lerp(0.78, 0.86, j / rows), zf: lerp(belly, 1, j / rows), col: cloth, b0: 0, fold: 0.045 * (j / rows), fn: ab ? 9 : 7 }); }
      t.loft(rr, seg, false, false); const g = t.build(); g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count * 2 }, (_, k) => k & 1 ? g.attributes.position.getY(k >> 1) * 14 : (k >> 1) % seg / seg * 18), 2));
      this.skirtBase = Float32Array.from(g.attributes.position.array); this.skirt = add(B.hips, g, mat); this.skirt.frustumCulled = false;
      if (L.bisht !== 'none') {
        const bt = new Mesher(), bc = C(L.bisht), gd = C('#c9a03c'), bn = hi ? 40 : 20, open = 0.34, pos = [[0.5, 0.135, 0.1], [0.46, 0.215, 0.125], [0.3, 0.235, 0.15], [0, 0.258, 0.2], [-0.45, 0.31, 0.29], [-0.86, 0.35, 0.36]];
        const st = []; for (const [yy, rx, rz] of pos) { st.push(bt.p.length / 3); for (let k = 0; k <= bn; k++) { const a = open + k / bn * (Math.PI * 2 - 2 * open), fo = 1 + 0.03 * Math.sin(a * 9) * (0.5 - yy); bt.v(Math.sin(a) * rx * fo, yy, Math.cos(a) * rz * fo, k < 1 || k > bn - 1 || (yy > 0.45 && (k < 7 || k > bn - 7)) ? gd : bc, 0); } }
        for (let j = 0; j < pos.length - 1; j++) for (let k = 0; k < bn; k++) { const a = st[j] + k, b = a + 1, c = st[j + 1] + k, d = c + 1; bt.i.push(a, c, b, b, c, d); } this.bisht = add(B.spine, bt.build(), M.cloth); this.bisht.frustumCulled = false;
      }
    }
    if (L.watch !== 'none') { const t = new Mesher(), c = C({ gold: '#d6a83a', silver: '#c9ced4', black: '#17181a', sport: '#c2402a' }[L.watch] || '#c9ced4'); t.geo(new THREE.TorusGeometry(0.031 * ar, 0.0048, 6, 18), c, mat4(0, -0.232, 0, 1, 1.05, 1.9, Math.PI / 2)); t.geo(new THREE.CylinderGeometry(0.0155, 0.0155, 0.008, 18), c, mat4(0.034 * ar, -0.232, 0, 1, 1, 1, 0, 0, Math.PI / 2)); t.geo(new THREE.CylinderGeometry(0.0128, 0.0128, 0.0095, 18), C(L.watch === 'black' || L.watch === 'sport' ? '#0a1a24' : '#f3f1ea'), mat4(0.034 * ar, -0.232, 0, 1, 1, 1, 0, 0, Math.PI / 2)); const w = add(B.elL, t.build(), L.watch === 'sport' ? M.cloth : M.metal, false); if (robe) w.scale.set(1.25, 1, 1.25); }
    if (L.bag !== 'none') {
      const t = new Mesher(), c = C(L.bagCol), d = shade(L.bagCol, 0.6), bx = (w, h, dd, x, y, z, col = c, rz = 0, rx = 0) => t.geo(new THREE.BoxGeometry(w, h, dd, 2, 2, 2), col, mat4(x, y, z, 1, 1, 1, rx, 0, rz));
      if (L.bag === 'backpack') { bx(0.27, 0.36, 0.13, 0, 0.3, -0.2); bx(0.2, 0.16, 0.05, 0, 0.22, -0.285, d); for (const s of [-1, 1]) { bx(0.035, 0.36, 0.012, s * 0.1, 0.32, 0.124 * ch * K, d, 0, -0.05); bx(0.035, 0.012, 0.28, s * 0.1, 0.496, -0.02, d); } }
      else { bx(0.28, 0.2, 0.08, -0.23, -0.06, 0.02); bx(0.29, 0.1, 0.085, -0.23, 0.0, 0.022, d); bx(0.03, 0.66, 0.008, -0.02, 0.25, 0.146 * ch, d, -0.55); bx(0.03, 0.66, 0.008, -0.02, 0.25, -0.13 * ch, d, -0.55); }
      add(B.spine, t.build(), M.cloth);
    }
    this.elder = L.age === 'elder';
  }
  dispose() { this.root.traverse(o => { if (o.isMesh && !o.userData.keep) o.geometry.dispose(); }); this.skeleton && this.skeleton.dispose(); }
  setShadow(on) { for (const m of this.meshes) m.castShadow = on; }

  // st: {speed, air, mode, lookYaw, lookPitch, turn, carry, steer, deform}
  update(dt, st) {
    this.time += dt;
    const B = this.B, P = this.pose, sp = st.speed || 0, mode = st.mode || 'move', hy = this.baseHip;
    const run = smoothstep(2.2, 5.2, sp), sprint = smoothstep(5.6, 7, sp), walk = clamp(sp / 1.2, 0, 1), fem = this.look.female ? 1 : 0;
    const stride = 0.74 + run * 0.62 + sprint * 0.2; this.phase += sp * dt * Math.PI / stride;
    const ph = this.phase, s = Math.sin(ph), c = Math.cos(ph), t = {}, br = Math.sin(this.time * 1.5), idle = 1 - walk;
    t.hipsY = hy; t.hipsX = 0; t.hipsZ = 0; t.hipsR = 0; t.side = Math.sin(this.time * 0.45) * 0.012 * idle;
    t.spineX = 0.02 + br * 0.012; t.spineY = 0; t.spineZ = 0; t.neckX = 0; t.headY = st.lookYaw || 0; t.headX = (st.lookPitch || 0) * 0.5 - br * 0.008;
    t.shLx = 0.04; t.shRx = 0.04; t.shLz = 0.1; t.shRz = -0.1; t.elL = -0.18; t.elR = -0.18;
    t.hipLx = 0; t.hipRx = 0; t.knL = 0.03; t.knR = 0.03; t.hipLz = 0.03; t.hipRz = -0.03; t.ftL = null; t.ftR = null;
    if (this.elder) { t.spineX = 0.16; t.neckX = -0.1; }
    if (mode === 'move') {
      const A = lerp(0.42, 0.78, run) * walk + sprint * 0.12, leg = q => { // q: phase of this leg; swing then stance, with heel strike and toe-off
        const sw = Math.sin(q), co = Math.cos(q); return { h: -A * sw - run * 0.12, k: 0.05 + walk * (lerp(0.95, 1.75, run) * Math.max(0, co) ** 1.4 + lerp(0.16, 0.42, run) * Math.max(0, -co) * Math.max(0, sw + 0.4)), f: walk * (0.3 * Math.max(0, sw) * (1 - run) - 0.55 * Math.max(0, -sw) * Math.max(0, co + 0.5)) };
      };
      const l = leg(ph), r = leg(ph + Math.PI); t.hipLx = l.h; t.hipRx = r.h; t.knL = l.k; t.knR = r.k;
      t.ftL = -(l.h + l.k) * 0.8 - l.f; t.ftR = -(r.h + r.k) * 0.8 - r.f;
      const aA = lerp(0.34, 0.85, run) * walk; t.shLx = aA * s + 0.04; t.shRx = -aA * s + 0.04; t.elL = -0.2 - run * 1.25 - Math.max(0, -s) * 0.4 * walk; t.elR = -0.2 - run * 1.25 - Math.max(0, s) * 0.4 * walk;
      t.hipsY = hy - 0.012 * walk - run * 0.055 + Math.cos(ph * 2) * lerp(-0.018, 0.036, run) * walk; t.side = Math.cos(ph) * 0.018 * walk * (1 - run) + t.side;
      t.hipsR = s * 0.1 * walk; t.hipsZ = Math.cos(ph) * (0.035 + fem * 0.03) * walk; t.spineY = -s * 0.17 * walk; t.spineZ = -t.hipsZ * 0.8 - (st.turn || 0) * 0.14 * walk;
      t.spineX = 0.03 + run * 0.15 + sprint * 0.12 + (this.elder ? 0.15 : 0); t.neckX = -run * 0.1; t.shLz = 0.1 + run * 0.08; t.shRz = -0.1 - run * 0.08;
      if (!walk && st.phone) { t.shRx = -0.55; t.elR = -1.75; t.shRz = 0.18; t.headX = 0.32; }
      if (st.air) { t.hipLx = -0.75; t.hipRx = -0.1; t.knL = 1.15; t.knR = 0.6; t.ftL = 0.4; t.ftR = 0.5; t.shLx = -0.5; t.shRx = -0.35; t.shLz = 0.55; t.shRz = -0.55; t.elL = -0.6; t.elR = -0.6; }
    } else if (mode === 'sit' || mode === 'drive' || mode === 'ride') {
      t.hipsY = mode === 'ride' ? hy : hy - 0.48; t.hipLx = t.hipRx = -1.45; t.knL = t.knR = 1.4; t.hipLz = 0.08; t.hipRz = -0.08; t.ftL = t.ftR = 0.05;
      const q = (st.steer || 0); if (mode !== 'sit') { t.shLx = -1.02 - q * 0.25; t.shRx = -1.02 + q * 0.25; t.elL = -0.62 + q * 0.2; t.elR = -0.62 - q * 0.2; t.shLz = -0.14 + q * 0.28; t.shRz = 0.14 + q * 0.28; t.spineX = -0.05; } else { t.shLx = t.shRx = -0.42; t.elL = t.elR = -0.75; }
      if (mode === 'ride') { t.hipLx = t.hipRx = -0.95; t.knL = t.knR = 1.35; t.hipLz = 0.3; t.hipRz = -0.3; t.spineX = 0.38; t.neckX = -0.3; }
    } else if (mode === 'qiyam') { t.shLx = t.shRx = -0.45; t.elL = t.elR = -1.55; t.shLz = -0.28; t.shRz = 0.28; t.headX = 0.28; }
    else if (mode === 'ruku') { t.spineX = 1.42; t.headX = -0.2; t.shLx = t.shRx = -0.95; t.elL = t.elR = -0.08; t.hipsY = hy - 0.01; t.hipLx = t.hipRx = 0.05; }
    else if (mode === 'sujud') { t.hipsY = hy - 0.62; t.hipLx = t.hipRx = -2; t.knL = t.knR = 2.45; t.spineX = 1.95; t.headX = -0.6; t.shLx = t.shRx = -1.9; t.elL = t.elR = -0.6; t.ftL = t.ftR = 0.6; }
    else if (mode === 'julus') { t.hipsY = hy - 0.64; t.hipLx = t.hipRx = -1.35; t.knL = t.knR = 2.7; t.spineX = 0.05; t.shLx = t.shRx = -0.6; t.elL = t.elR = -0.5; t.ftL = t.ftR = 1; }
    else if (mode === 'talk') { t.shRx = -0.45 + Math.sin(this.time * 3.1) * 0.25; t.elR = -1.0 + Math.sin(this.time * 2.3) * 0.3; t.shRz = -0.2; t.shLx = -0.2 + Math.sin(this.time * 1.9) * 0.12; t.elL = -0.8; t.headY = Math.sin(this.time * 0.8) * 0.3; }
    else if (mode === 'wave') { t.shRx = -2.7; t.shRz = -0.3 + Math.sin(this.time * 9) * 0.25; t.elR = -0.4; }
    else if (mode === 'carry') { t.shLx = t.shRx = -0.75; t.elL = t.elR = -0.7; t.shLz = -0.1; t.shRz = 0.1; }
    else if (mode === 'help') { t.hipsY = hy - 0.36; t.hipLx = -1.5; t.hipRx = -0.4; t.knL = t.knR = 1.9; t.spineX = 0.5; t.shLx = -0.9 + Math.sin(this.time * 6) * 0.3; t.shRx = -0.9 - Math.sin(this.time * 6) * 0.3; t.elL = t.elR = -0.4; }
    else if (mode === 'beg') { t.hipsY = hy - 0.6; t.hipLx = t.hipRx = -1.5; t.knL = t.knR = 2.5; t.shRx = -1.0; t.elR = -0.9; t.headX = 0.3; t.spineX = 0.25; t.ftL = t.ftR = 0.9; }
    else if (mode === 'down') { t.hipsY = hy - 0.8; t.spineX = -1.5; t.hipLx = -1.5; t.hipRx = -1.4; t.knL = 0.2; t.knR = 0.4; t.shLx = -2.2; t.shRx = -1.2; }
    else if (mode === 'door') { t.shRx = -1.25; t.elR = -0.35; t.shRz = 0.05; t.spineX = 0.1; }
    if (mode === 'move' && st.carry) { t.shLx = t.shRx = -0.75; t.elL = t.elR = -0.7; }
    if (t.ftL === null) { t.ftL = clamp(-(t.hipLx + t.knL), -0.6, 0.8); t.ftR = clamp(-(t.hipRx + t.knR), -0.6, 0.8); }
    const k = mode === 'move' ? lerp(11, 24, walk) : 7.5; for (const key in t) P[key] = P[key] === undefined ? t[key] : damp(P[key], t[key], k, dt);
    B.hips.position.set(P.side, P.hipsY, 0); B.hips.rotation.set(P.hipsX, P.hipsR, P.hipsZ); B.spine.rotation.set(P.spineX, P.spineY - P.hipsR * 0.4, P.spineZ);
    B.neck.rotation.x = P.neckX - P.spineX * 0.35; B.neck.rotation.y = clamp(P.headY, -1.1, 1.1) * 0.35; B.head.rotation.set(P.headX, clamp(P.headY, -1.1, 1.1) * 0.65, 0);
    B.shL.rotation.set(P.shLx, 0, P.shLz); B.shR.rotation.set(P.shRx, 0, P.shRz); B.elL.rotation.x = P.elL; B.elR.rotation.x = P.elR;
    B.hipL.rotation.set(P.hipLx, -P.hipsR * 0.8, P.hipLz - P.hipsZ); B.hipR.rotation.set(P.hipRx, -P.hipsR * 0.8, P.hipRz - P.hipsZ); B.knL.rotation.x = P.knL; B.knR.rotation.x = P.knR; B.ftL.rotation.x = P.ftL; B.ftR.rotation.x = P.ftR;
    this.blink -= dt; if (this.blink < 0) this.blink = 2 + Math.random() * 3.5; const bl = this.blink < 0.13 ? 1 : 0; if (this.lids) for (const l of this.lids) l.rotation.x = -0.42 + bl * 0.72;
    if (this.skirt && st.deform !== false) this.deformSkirt(sp);
  }

  deformSkirt(sp) {
    const at = this.skirt.geometry.attributes.position, a = at.array, b = this.skirtBase, B = this.B, aL = B.hipL.rotation.x, aR = B.hipR.rotation.x, kL = B.knL.rotation.x, kR = B.knR.rotation.x, sit = aL < -1 && aR < -1, sway = Math.sin(this.time * 2.1) * 0.006, wind = clamp(sp / 7, 0, 1);
    for (let i = 0; i < a.length; i += 3) {
      const x = b[i], y = b[i + 1], z = b[i + 2], d = Math.max(0, -y - 0.04), wL = smoothstep(-0.12, 0.12, x), wR = 1 - wL, low = Math.max(0, d - 0.43);
      const leg = (h, k) => Math.sin(-h) * Math.min(d, 0.45) + Math.sin(-h - k) * low; let fz = (wL * leg(aL, kL) + wR * leg(aR, kR)) * (z > 0 ? 0.92 : 0.8), fy = 0;
      if (sit) { fz = Math.min(d, 0.46) * 0.96; fy = Math.min(d, 0.46) * 0.88 * (z > 0 ? 1 : 0.86); if (z < 0) fz *= 0.86; }
      else { fz -= wind * d * d * 0.16; fy = d * 0.02 * wind; }
      a[i] = x * (1 + d * 0.05 * wind) + sway * d; a[i + 1] = y + fy; a[i + 2] = z + fz;
    }
    at.needsUpdate = true; this._n = (this._n || 0) + 1; if (this.hi && this._n % 3 === 0) this.skirt.geometry.computeVertexNormals();
    if (this.bisht) { this.bisht.visible = !sit; this.bisht.rotation.x = -this.B.spine.rotation.x * 0.8 - wind * 0.1; }
  }
}
