// Car interiors: dashboard, instruments, seats, door panels, roof lining. Built from the same surfaces as the body, so
// everything stays inside it. One mesh per car type and cabin colour. z = forward, x = left, y = up, metres.
import * as THREE from 'three';
import { clamp, lerp } from './util.js';

const DARK = '#25262a', SOFT = '#35363b', LINER = '#a9a69e', METAL = '#9a9ea4', BLACK = '#0c0d0f';

// box with rounded edges; smooth normals
export function pad(x, y, z, w, h, d, r, rx = 0, n = 4) {
  const g = new THREE.BoxGeometry(w, h, d, n, n, n), p = g.attributes.position, q = g.attributes.normal, a = [w / 2 - r, h / 2 - r, d / 2 - r], v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); c.set(clamp(v.x, -a[0], a[0]), clamp(v.y, -a[1], a[1]), clamp(v.z, -a[2], a[2])); v.sub(c).normalize(); q.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, c.x + v.x * r, c.y + v.y * r, c.z + v.z * r); }
  g.rotateX(rx); g.translate(x, y, z); return g;
}

export function carInterior(type, S, F, colour) {
  const { d, body, cabin, patch, curve, zf, zr } = F, L = S.len, hw = S.w / 2, big = type === 'suv' || type === 'pickup', two = !(type === 'sports' || type === 'super' || type === 'pickup');
  const parts = [], [sx, sy, sz] = S.seat, floor = d.yb + 0.06, zc = zf * L, belt = curve(d.top, zf - 0.03), yd = belt - 0.012, wIn = hw * 0.915 - 0.085;
  const surf = (q, c, flip = true) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); const ix = q.ix.slice(); if (flip) for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.setIndex(ix); g.computeVertexNormals(); parts.push([g, c]); };
  const put = (g, c) => parts.push([g, c]), box = (x, y, z, w, h, dd, c, rx = 0) => { const g = new THREE.BoxGeometry(w, h, dd); g.rotateX(rx); g.translate(x, y, z); put(g, c); };
  // a panel that runs across the car: prof = [[z, y], ...] seen from the left, bowed slightly away from the passengers in the middle
  const loft = (prof, w, c, bow = 0.05) => { const p = [], ix = [], n = 14, m = prof.length; for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1; for (const [z, y] of prof) p.push(t * w, y, z - bow * t * t); } for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + 1, e = a + m, f = e + 1; ix.push(a, b, e, b, f, e); } surf({ p, ix }, c); };
  const zR = d.bed ? d.roof[d.roof.length - 1][0] * L + 0.1 : zr * L + 0.12, zBack = sz - (two ? 1.42 : 0.5);

  // floor, bulkheads, parcel shelf
  box(0, floor, (zc + Math.max(zR, zBack)) / 2, hw * 1.84, 0.03, zc - Math.max(zR, zBack) + 0.1, SOFT);
  box(0, (floor + yd - 0.08) / 2, zc - 0.01, hw * 1.8, yd - 0.08 - floor, 0.03, BLACK);
  box(0, (floor + belt) / 2, Math.max(zR, zBack), wIn * 2, belt - floor, 0.03, DARK);
  if (zBack > zR) box(0, belt - 0.03, (zBack + zR) / 2, wIn * 2, 0.02, zBack - zR, DARK);

  // dashboard: soft top, coloured band, lower part
  loft([[zc - 0.005, yd - 0.07], [zc - 0.04, yd - 0.035], [zc - 0.13, yd - 0.004], [zc - 0.26, yd + 0.004], [zc - 0.35, yd - 0.008], [zc - 0.385, yd - 0.04], [zc - 0.38, yd - 0.07]], wIn, DARK);
  loft([[zc - 0.38, yd - 0.07], [zc - 0.37, yd - 0.1], [zc - 0.345, yd - 0.165]], wIn, colour);
  loft([[zc - 0.345, yd - 0.165], [zc - 0.36, yd - 0.2], [zc - 0.33, yd - 0.32], [zc - 0.22, yd - 0.4], [zc - 0.05, yd - 0.42]], wIn, SOFT);
  // instrument hood in front of the driver
  { const g = new THREE.CylinderGeometry(0.185, 0.195, 0.17, 18, 1, true, -Math.PI / 2, Math.PI); g.rotateX(Math.PI / 2); g.scale(1, 0.52, 1); g.translate(sx, yd - 0.002, zc - 0.3); const b = g.clone(), ix = b.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } b.computeVertexNormals(); g.rotateY(0); put(g, DARK); put(b, BLACK); }
  box(sx, yd + 0.02, zc - 0.27, 0.34, 0.13, 0.01, BLACK);
  put(pad(0, yd + 0.045, zc - 0.375, 0.31, 0.19, 0.022, 0.01, -0.16, 2), BLACK); // middle screen
  for (const x of [wIn - 0.12, sx - 0.27, -0.21 - (sx - 0.36), -wIn + 0.12]) { put(pad(x, yd - 0.115, zc - 0.385, 0.15, 0.05, 0.03, 0.012, 0.1, 2), BLACK); for (let k = -1; k <= 1; k++) box(x, yd - 0.115 + k * 0.013, zc - 0.402, 0.136, 0.003, 0.004, METAL); }
  box(0, yd - 0.19, zc - 0.372, 0.26, 0.028, 0.02, BLACK); for (const k of [-1, 1]) { const g = new THREE.CylinderGeometry(0.017, 0.017, 0.03, 14); g.rotateX(Math.PI / 2); g.translate(k * 0.1, yd - 0.19, zc - 0.385); put(g, METAL); }
  box(-sx, yd - 0.2, zc - 0.363, 0.4, 0.004, 0.01, BLACK); box(-sx, yd - 0.235, zc - 0.36, 0.1, 0.014, 0.012, METAL); // glove box
  // steering column and pedals
  const wp = [sx, yd - 0.075, Math.min(zc - 0.6, sz + 0.5)]; { const l = zc - 0.3 - wp[2], g = new THREE.CylinderGeometry(0.045, 0.06, l, 12); g.rotateX(Math.PI / 2 - 0.16); g.translate(sx, wp[1] - 0.035, wp[2] + l / 2 + 0.02); put(g, DARK); for (const k of [-1, 1]) box(sx + k * 0.11, wp[1] + 0.005, wp[2] + 0.055, 0.15, 0.016, 0.02, DARK); }
  for (const [k, w] of [[0.07, 0.07], [-0.09, 0.05]]) box(sx + k, floor + 0.14, zc - 0.16, w, 0.1, 0.015, METAL, 0.5);
  // middle console
  const ch = Math.max(0.12, sy + 0.08 - floor), cz0 = zc - 0.3, cz1 = sz - 0.32; put(pad(0, floor + ch / 2, (cz0 + cz1) / 2, 0.21, ch, cz0 - cz1, 0.03), SOFT); put(pad(0, floor + ch + 0.035, sz - 0.1, 0.18, 0.09, 0.36, 0.03), colour);
  box(0, floor + ch + 0.003, sz + 0.34, 0.17, 0.008, 0.36, BLACK); put(pad(0, floor + ch + 0.05, sz + 0.36, 0.05, 0.085, 0.06, 0.02), DARK); box(0, floor + ch + 0.094, sz + 0.36, 0.03, 0.004, 0.035, METAL); for (const k of [-1, 1]) { const g = new THREE.CylinderGeometry(0.036, 0.036, 0.012, 16); g.translate(k * 0.042, floor + ch + 0.006, sz + 0.2); put(g, DARK); }
  // seats
  const seat = (x, z, w, back) => {
    put(pad(x, sy + 0.015, z + 0.1, w, 0.17, 0.52, 0.055), colour); for (const k of [-1, 1]) put(pad(x + k * (w / 2 - 0.02), sy + 0.055, z + 0.08, 0.1, 0.16, 0.46, 0.045), colour);
    put(pad(x, sy + 0.37, z - 0.22, w - 0.04, 0.62, 0.13, 0.055, -0.17), colour); for (const k of [-1, 1]) put(pad(x + k * (w / 2 - 0.035), sy + 0.34, z - 0.185, 0.095, 0.5, 0.13, 0.045, -0.17), colour);
    put(pad(x, sy + 0.765, z - 0.275, 0.27, 0.165, 0.1, 0.045, -0.1), colour); for (const k of [-1, 1]) box(x + k * 0.06, sy + 0.68, z - 0.27, 0.012, 0.08, 0.012, METAL, -0.17); if (back) put(pad(x, sy - 0.1, z + 0.05, w - 0.08, 0.1, 0.46, 0.02, 0, 2), DARK);
  };
  for (const k of [-1, 1]) seat(k * sx, sz, 0.5, true);
  if (two) { const z = sz - 0.98, w = wIn * 2 - 0.12; put(pad(0, sy + 0.015, z + 0.1, w, 0.17, 0.5, 0.055), colour); put(pad(0, sy + 0.36, z - 0.2, w, 0.6, 0.14, 0.055, -0.2), colour); for (const k of [-1, 1]) put(pad(k * sx * 1.12, sy + 0.73, z - 0.28, 0.25, 0.14, 0.1, 0.04, -0.1), colour); }
  // doors and side walls: the inside of the body skin
  const a0 = Math.max(-0.96, 2 * (Math.max(zR, zBack - 0.1)) / L), a1 = 2 * (zf - 0.005);
  surf(patch(body, a0, a1, 0.0, 1.02, 26, 7, -0.05), SOFT); surf(patch(body, a0, a1, 0.5, 0.78, 26, 3, -0.058), colour); surf(patch(body, a0, a1, 1, 1.5, 26, 4, -0.012), DARK); surf(patch(cabin, 0.01, 0.99, -0.25, 0.07, 34, 2, -0.02), DARK);
  for (const k of [-1, 1]) { const x = k * (hw - 0.135); put(pad(x, sy + 0.23, sz + 0.17, 0.08, 0.055, 0.5, 0.022), colour); box(x - k * 0.0, sy + 0.262, sz + 0.28, 0.05, 0.006, 0.12, BLACK); box(k * (hw - 0.107), belt - 0.13, sz + 0.36, 0.02, 0.022, 0.1, METAL); }
  // pillars, rails and roof lining
  surf(patch(cabin, 0, 1, 0.86, 1.2, 40, 3, -0.014), LINER); surf(patch(cabin, F.s0 - 0.01, F.s1 + 0.01, 1.02, 2, 22, 8, -0.018), LINER);
  const sAt = f => (zf - f) / (zf - zr); surf(patch(cabin, sAt(d.bp) - 0.02, sAt(d.bp) + 0.024, 0, 1, 2, 6, -0.014), LINER); surf(patch(cabin, sAt(d.cp) - 0.014, sAt(d.cp) + 0.05, 0, 1, 2, 6, -0.014), LINER); if (!d.bed) surf(patch(cabin, Math.min(0.97, sAt(d.cp) + (big ? 0.24 : 0.16)), 1, 0, 1, 8, 6, -0.014), LINER);
  let ms = F.s0 - 0.02, m = cabin(ms, 2, 1); while (m[2] < sz + 0.5 && m[1] > yd + 0.24 && ms > 0.02) { ms -= 0.004; m = cabin(ms, 2, 1); } // far enough in front of the driver's eyes
  for (const [g, c] of [[pad(0, 0, 0, 0.22, 0.062, 0.025, 0.012, 0.1, 3), BLACK], [new THREE.BoxGeometry(0.2, 0.046, 0.002).translate(0, 0, -0.0135).rotateX(0.1), '#7d8b95']]) { g.rotateY(-0.3); g.translate(0, m[1] - 0.085, m[2] - 0.05); put(g, c); } box(0, m[1] - 0.04, m[2] - 0.03, 0.02, 0.06, 0.02, BLACK);
  { const v = cabin(F.s0 + 0.02, 1.9, 1); for (const k of [-1, 1]) put(pad(k * sx, v[1] - 0.035, v[2] - 0.12, 0.34, 0.016, 0.15, 0.007, -0.12, 2), LINER); }

  for (const k of [-1, 1]) { const g = pad(0, 0, 0, 0.158, 0.09, 0.01, 0.0045, 0, 6); g.translate(k * (hw + 0.1), curve(d.top, zf - 0.06) + 0.1, (zf - 0.065) * L - 0.058); put(g, '#8fa0ab'); } // door mirrors

  // merge with a colour per part
  let nv = 0, ni = 0; for (const [g] of parts) { nv += g.attributes.position.count; ni += g.index.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), I = new Uint16Array(ni), col = new THREE.Color(); let v = 0, i = 0;
  for (const [g, c] of parts) { const n = g.attributes.position.count; P.set(g.attributes.position.array, v * 3); N.set(g.attributes.normal.array, v * 3); col.set(c); for (let k = 0; k < n; k++) { C[(v + k) * 3] = col.r; C[(v + k) * 3 + 1] = col.g; C[(v + k) * 3 + 2] = col.b; } const q = g.index.array; for (let k = 0; k < q.length; k++) I[i + k] = q[k] + v; v += n; i += q.length; g.dispose(); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('color', new THREE.BufferAttribute(C, 3)); out.setIndex(new THREE.BufferAttribute(I, 1));
  // screens: instruments and the middle display share one picture
  const scr = (x, y, z, w, h, rx, v0, v1, u1 = 1) => { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let k = 0; k < 4; k++) u.setXY(k, u.getX(k) * u1, lerp(v0, v1, u.getY(k))); g.rotateY(Math.PI); g.rotateX(rx); g.translate(x, y, z); return g; };
  const s1 = scr(sx, yd + 0.022, zc - 0.278, 0.3, 0.112, 0, 0.5, 1), s2 = scr(0, yd + 0.047, zc - 0.3885, 0.288, 0.168, -0.16, 0, 0.5, 0.86), sp = [], su = [], sn = [], si = []; [s1, s2].forEach((g, k) => { sp.push(...g.attributes.position.array); su.push(...g.attributes.uv.array); sn.push(...g.attributes.normal.array); si.push(...[...g.index.array].map(q => q + k * 4)); });
  const screen = new THREE.BufferGeometry(); screen.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); screen.setAttribute('normal', new THREE.Float32BufferAttribute(sn, 3)); screen.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); screen.setIndex(si);
  return { cabin: out, screen, wp, needle: [sx + 0.078, yd + 0.018, zc - 0.2795], mirror: [0.005, m[1] - 0.085, m[2] - 0.067] };
}

let wheel = null;
export function steeringWheel() {
  if (wheel) return wheel; const parts = [new THREE.TorusGeometry(0.18, 0.0165, 10, 36), pad(0, -0.005, 0.012, 0.13, 0.11, 0.045, 0.02), pad(0.1, 0, 0.004, 0.12, 0.036, 0.018, 0.008, 0, 2), pad(-0.1, 0, 0.004, 0.12, 0.036, 0.018, 0.008, 0, 2), pad(0, -0.11, 0.004, 0.045, 0.12, 0.016, 0.007, 0, 2)], p = [], n = [], ix = [];
  for (const g of parts) { const b = p.length / 3; p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); for (const q of g.index.array) ix.push(q + b); }
  wheel = new THREE.BufferGeometry(); wheel.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); wheel.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); wheel.setIndex(ix); return wheel;
}

// picture for the two screens: dials above, navigation below
let screenM = null;
export function screenMat() {
  if (screenM) return screenM; const c = document.createElement('canvas'); c.width = 768; c.height = 576; const x = c.getContext('2d'); x.fillStyle = '#05070a'; x.fillRect(0, 0, 768, 576);
  const dial = (cx, cy, r, n, step, unit, red) => { x.strokeStyle = '#2b3138'; x.lineWidth = 5; x.beginPath(); x.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25); x.stroke(); x.textAlign = 'center'; x.textBaseline = 'middle'; for (let k = 0; k <= n * 2; k++) { const a = Math.PI * (0.75 + 1.5 * k / (n * 2)), o = k % 2 ? 9 : 17, hot = red && k / 2 >= red; x.strokeStyle = hot ? '#ff4636' : '#e9edf2'; x.lineWidth = k % 2 ? 2 : 4; x.beginPath(); x.moveTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4)); x.lineTo(cx + Math.cos(a) * (r - 4 - o), cy + Math.sin(a) * (r - 4 - o)); x.stroke(); if (!(k % 2)) { x.fillStyle = hot ? '#ff6a5c' : '#dfe5ec'; x.font = '600 19px Segoe UI, Arial'; x.fillText(String(k / 2 * step), cx + Math.cos(a) * (r - 38), cy + Math.sin(a) * (r - 38)); } } x.fillStyle = '#8b97a5'; x.font = '15px Segoe UI, Arial'; x.fillText(unit, cx, cy + r * 0.52); };
  dial(184, 150, 122, 7, 40, 'km/h'); dial(584, 150, 122, 8, 1, 'x1000 rpm', 7); x.fillStyle = '#10161d'; x.fillRect(322, 62, 124, 168); x.fillStyle = '#e9edf2'; x.font = '700 52px Segoe UI, Arial'; x.fillText('D', 384, 124); x.fillStyle = '#7fd0a0'; x.font = '17px Segoe UI, Arial'; x.fillText('34°C', 384, 176); x.fillStyle = '#93a0ad'; x.fillText('READY', 384, 206);
  x.fillStyle = '#18212b'; x.fillRect(0, 288, 660, 288); x.fillStyle = '#1d3b52'; x.beginPath(); x.moveTo(420, 288); x.quadraticCurveTo(470, 420, 660, 470); x.lineTo(660, 288); x.fill(); x.lineCap = 'round'; for (const [w, col] of [[15, '#3b4754'], [9, '#59687a']]) { x.strokeStyle = col; x.lineWidth = w; for (const l of [[90, 600, 220, 440, 380, 280], [60, 340, 300, 400, 640, 560], [60, 470, 260, 520, 420, 600], [180, 280, 240, 420, 330, 600]]) { x.beginPath(); x.moveTo(l[0], l[1]); x.quadraticCurveTo(...l.slice(2)); x.stroke(); } } x.strokeStyle = '#4aa8ff'; x.lineWidth = 8; x.beginPath(); x.moveTo(246, 576); x.quadraticCurveTo(262, 480, 238, 436); x.quadraticCurveTo(300, 350, 372, 292); x.stroke(); x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(250, 500); x.lineTo(264, 538); x.lineTo(250, 528); x.lineTo(236, 538); x.fill(); x.fillStyle = '#0c1117'; x.fillRect(0, 288, 62, 288); x.fillRect(440, 506, 220, 70); ['#4aa8ff', '#6dd08a', '#e5b04b', '#d86b7d'].forEach((q, k) => { x.fillStyle = q; x.beginPath(); x.arc(31, 328 + k * 66, 15, 0, 7); x.fill(); }); x.fillStyle = '#e9edf2'; x.font = '600 21px Segoe UI, Arial'; x.fillText('Doha · الدوحة', 550, 541);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return screenM = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.75, color: 0x222222, roughness: 0.25 });
}
export const cabinMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.02 });
export const clearGlass = new THREE.MeshPhysicalMaterial({ color: 0x9fb4bd, metalness: 0, roughness: 0.02, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false });
