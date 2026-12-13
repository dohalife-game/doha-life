// Interior detail for public buildings: wall panels, a lowered ceiling with cove lights, street windows, framed
// pictures, rugs, potted plants, and what each kind of place really has: menu boards and pendant lamps in cafés,
// glowing fridges and aisle signs in shops, ATMs and a queue display in banks, mannequins and fitting rooms in
// clothing shops, waiting chairs and screens in offices and the hospital, shoe racks and a prayer-times board in
// mosques. Everything is merged per material, so a room stays a handful of draw calls.
import * as THREE from 'three';
import { FOOD } from './economy.js';
import { PRAYERS } from './config.js';
import { fmtQAR } from './util.js';

const cache = new Map();
function tex(key, w, h, draw) { if (cache.has(key)) return cache.get(key); const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; cache.set(key, t); return t; }
const grad = (x, y0, y1, stops) => { const g = x.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
const fit = (x, s, px, max, wt = 700, f = 'Segoe UI, Arial') => { do x.font = `${wt} ${px}px ${f}`; while (x.measureText(s).width > max && (px -= 4) > 20); };
const hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;

// five paintings drawn once: dunes at sunset, a dhow, the skyline at dusk, a star pattern, abstract gold strokes
const ART = [
  (x, w, h) => { x.fillStyle = grad(x, 0, h, [[0, '#f6b26b'], [0.45, '#e2766a'], [1, '#7b4a6b']]); x.fillRect(0, 0, w, h); x.fillStyle = '#ffe3a3'; x.beginPath(); x.arc(w * 0.68, h * 0.42, 22, 0, 7); x.fill(); [['#d79a5a', 0.55], ['#b9773f', 0.68], ['#8c5530', 0.82]].forEach(([c, y], k) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, h); x.lineTo(0, h * y); x.bezierCurveTo(w * 0.3, h * (y - 0.12 + k * 0.03), w * 0.6, h * (y + 0.1), w, h * (y - 0.05)); x.lineTo(w, h); x.fill(); }); },
  (x, w, h) => { x.fillStyle = grad(x, 0, h * 0.6, [[0, '#9ed0ea'], [1, '#e9f1ee']]); x.fillRect(0, 0, w, h * 0.6); x.fillStyle = grad(x, h * 0.6, h, [[0, '#2f7f99'], [1, '#164b66']]); x.fillRect(0, h * 0.6, w, h * 0.4); x.fillStyle = '#6b4022'; x.beginPath(); x.moveTo(w * 0.25, h * 0.58); x.lineTo(w * 0.75, h * 0.58); x.lineTo(w * 0.68, h * 0.68); x.lineTo(w * 0.33, h * 0.68); x.fill(); x.fillStyle = '#f3ead2'; x.beginPath(); x.moveTo(w * 0.5, h * 0.12); x.lineTo(w * 0.72, h * 0.55); x.lineTo(w * 0.36, h * 0.55); x.fill(); x.strokeStyle = '#4a2c17'; x.lineWidth = 3; x.beginPath(); x.moveTo(w * 0.5, h * 0.1); x.lineTo(w * 0.5, h * 0.58); x.stroke(); x.globalAlpha = 0.3; x.fillStyle = '#f3ead2'; x.fillRect(w * 0.42, h * 0.7, w * 0.16, h * 0.18); x.globalAlpha = 1; },
  (x, w, h) => { x.fillStyle = grad(x, 0, h * 0.7, [[0, '#1d2550'], [0.6, '#6b4a8a'], [1, '#f0a36b']]); x.fillRect(0, 0, w, h); x.fillStyle = '#121528'; for (const [a, b, c] of [[0.08, 0.14, 0.45], [0.2, 0.1, 0.3], [0.31, 0.12, 0.6], [0.45, 0.08, 0.2], [0.55, 0.13, 0.5], [0.7, 0.1, 0.38], [0.82, 0.12, 0.55]]) { x.fillRect(w * a, h * (0.7 - c), w * b, h * c); x.beginPath(); x.arc(w * (a + b / 2), h * (0.7 - c), w * b / 2, Math.PI, 0); x.fill(); } x.fillStyle = '#0b1a2e'; x.fillRect(0, h * 0.7, w, h * 0.3); x.fillStyle = '#ffd98a'; for (let k = 0; k < 160; k++) x.fillRect((k * 53) % w, h * 0.32 + ((k * 37) % (h * 0.36)), 2, 2); },
  (x, w, h) => { x.fillStyle = '#123a5a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#d9b25c'; x.lineWidth = 2.2; const s = 46; for (let i = -1; i < w / s + 1; i++) for (let j = -1; j < h / s + 1; j++) { const cx = i * s + (j % 2) * s / 2, cy = j * s; x.beginPath(); for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, r = k % 2 ? 9 : 20; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); x.stroke(); } },
  (x, w, h) => { x.fillStyle = '#123d33'; x.fillRect(0, 0, w, h); x.lineCap = 'round'; for (let k = 0; k < 7; k++) { x.strokeStyle = k % 3 ? '#d6b066' : '#f2e2b8'; x.lineWidth = 3 + (k % 3) * 4; x.beginPath(); const y = h * (0.25 + k * 0.08); x.moveTo(w * 0.12, y + 20); x.bezierCurveTo(w * 0.35, y - 50, w * 0.55, y + 60, w * 0.88, y - 10); x.stroke(); } x.fillStyle = '#d6b066'; for (let k = 0; k < 9; k++) { x.beginPath(); x.arc(w * (0.2 + k * 0.08), h * (0.78 + (k % 2) * 0.05), 4, 0, 7); x.fill(); } },
];
const RUG = (x, w, h) => { x.fillStyle = '#7a1d24'; x.fillRect(0, 0, w, h); x.fillStyle = '#1d2f55'; x.fillRect(10, 10, w - 20, h - 20); x.fillStyle = '#e8d6b0'; x.fillRect(26, 26, w - 52, h - 52); x.fillStyle = '#8e2430'; x.fillRect(34, 34, w - 68, h - 68); x.fillStyle = '#1d2f55'; x.beginPath(); x.moveTo(w / 2, h * 0.18); x.lineTo(w * 0.78, h / 2); x.lineTo(w / 2, h * 0.82); x.lineTo(w * 0.22, h / 2); x.fill(); x.fillStyle = '#e8c46a'; x.beginPath(); for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283, r = k % 2 ? 18 : 40; x.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); } x.fill(); x.fillStyle = '#e8d6b0'; for (let k = 0; k < 14; k++) { x.beginPath(); x.arc(46 + (k % 7) * (w - 92) / 6, k < 7 ? 46 : h - 46, 5, 0, 7); x.fill(); } };

function board(lines, title, ar, w = 1024, h = 512, bg = '#17191c', fg = '#f4ead2', ac = '#e1b04a') {
  return (x) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.strokeStyle = ac; x.lineWidth = 6; x.strokeRect(10, 10, w - 20, h - 20); x.textBaseline = 'middle'; x.fillStyle = ac; x.font = '700 60px Segoe UI, Arial'; x.textAlign = 'left'; x.fillText(title, 44, 70); if (ar) { x.textAlign = 'right'; x.fillText(ar, w - 44, 70); }
    x.font = '500 40px Segoe UI, Arial'; const n = lines.length, step = Math.min(66, (h - 150) / Math.max(1, n)); lines.forEach(([a, b], k) => { const y = 150 + k * step; x.fillStyle = fg; x.textAlign = 'left'; x.fillText(a, 50, y); if (b) { x.textAlign = 'right'; x.fillStyle = ac; x.fillText(b, w - 50, y); } }); };
}

export function decorate(I, poi, w, d, h, A) {
  const G = I.G, M = I.mats, type = poi.type, std = o => new THREE.MeshStandardMaterial(o), mat = (k, f) => M[k] ||= f();
  const lit = (k, t, s = 0.9) => mat(k, () => std({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: s, roughness: 0.4 }));
  const day = G.env?.day ?? 1; mat('win', () => std({ color: 0x1b2833, metalness: 0.4, roughness: 0.04, emissive: 0xffffff }));
  M.win.emissive.setRGB(0.05 + 0.62 * day, 0.07 + 0.7 * day, 0.12 + 0.78 * day); M.win.emissiveIntensity = 1;
  for (let k = 0; k < ART.length; k++) mat('art' + k, () => std({ map: tex('art' + k, 320, 240, (x, a, b) => ART[k](x, a, b)), roughness: 0.55 }));
  mat('rug', () => std({ map: tex('rug', 512, 768, RUG), roughness: 1 })); mat('frame', () => std({ color: 0x3a2a1c, roughness: 0.5 }));
  mat('fridge', () => std({ color: 0xe8f3ff, emissive: 0xd6ebff, emissiveIntensity: 0.9, roughness: 0.3 })); mat('water', () => std({ color: 0x2e7fa0, roughness: 0.04, metalness: 0.3 })); mat('leaf', () => std({ color: 0x3d7a34, roughness: 0.8, side: THREE.DoubleSide }));
  const col = I.col, skip = { workshop: 1, dealer: 0, mosque: 0 };
  if (skip[type]) return;
  const WN = { cafe: 'wood', restaurant: 'wood', trader: 'wood', hotel: 'marble', bank: 'marble', realty: 'marble', mosque: null, mall: null, dealer: null }, wain = type in WN ? WN[type] : 'cream';
  // wall panels, a rail and skirting; the front wall leaves the door open
  if (wain) { const P = (x, z, sx, sz) => { A(wain).box(x, 0.56, z, sx, 1.12, sz); A('frame').box(x, 1.14, z, sx + 0.02, 0.05, sz + 0.03); A('dark').box(x, 0.06, z, sx + 0.01, 0.12, sz + 0.02); };
    P(0, -d / 2 + 0.03, w, 0.04); P(-w / 2 + 0.03, 0, 0.04, d); P(w / 2 - 0.03, 0, 0.04, d); P(-(w / 2 + 1.2) / 2, d / 2 - 0.03, w / 2 - 1.2, 0.04); P((w / 2 + 1.2) / 2, d / 2 - 0.03, w / 2 - 1.2, 0.04); }
  // lowered ceiling edge with a warm light cove
  if (h < 8 && type !== 'mosque') { const y = h - 0.18, b = 0.9; for (const [x, z, sx, sz] of [[0, -d / 2 + b / 2, w, b], [0, d / 2 - b / 2, w, b], [-w / 2 + b / 2, 0, b, d - 2 * b], [w / 2 - b / 2, 0, b, d - 2 * b]]) A('plaster').box(x, y, z, sx, 0.36, sz);
    for (const [x, z, sx, sz] of [[0, -d / 2 + b, w - 2 * b, 0.05], [0, d / 2 - b, w - 2 * b, 0.05], [-w / 2 + b, 0, 0.05, d - 2 * b], [w / 2 - b, 0, 0.05, d - 2 * b]]) A('light').box(x, h - 0.38, z, sx, 0.03, sz); }
  // windows to the street on both sides of the door
  { const top = Math.min(h - 0.7, type === 'mall' || type === 'dealer' ? 6 : 2.7), bot = type === 'dealer' ? 0.25 : 0.9, z = d / 2 - 0.05;
    for (const s of [-1, 1]) { const x0 = 1.7, x1 = w / 2 - 0.9; if (x1 - x0 < 1) continue; const cx = s * (x0 + x1) / 2, len = x1 - x0; A('win').box(cx, (top + bot) / 2, z, len, top - bot, 0.03); A('dark').box(cx, top + 0.04, z - 0.02, len + 0.1, 0.08, 0.08); A('dark').box(cx, bot - 0.04, z - 0.02, len + 0.1, 0.08, 0.12); const n = Math.max(1, Math.round(len / 1.3)); for (let k = 0; k <= n; k++) A('dark').box(s * (x0 + k * len / n), (top + bot) / 2, z - 0.02, 0.06, top - bot, 0.07); } }
  // pictures on the side walls
  const art = (x, z, face, k, sw = 1.2, sh = 0.9, y = 1.95) => { const nx = Math.sin(face), nz = Math.cos(face), tx = Math.cos(face), tz = -Math.sin(face), q = (a, b) => [x + tx * a * sw / 2 + nx * 0.047, y + b * sh / 2, z + tz * a * sw / 2 + nz * 0.047];
    A('frame').box(x + nx * 0.02, y, z + nz * 0.02, Math.abs(nz) > 0.5 ? sw + 0.1 : 0.04, sh + 0.1, Math.abs(nz) > 0.5 ? 0.04 : sw + 0.1); A('art' + (k % ART.length)).quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), [0, 0], [1, 0], [1, 1], [0, 1]); };
  const seed = Math.abs(Math.round(poi.x * 3 + poi.z * 7)), sides = type !== 'mall' && type !== 'mosque' && type !== 'dealer';
  if (sides) for (const f of [-1, 1]) for (const zz of [-d / 4, d / 4]) if (!(type === 'clothing' && f > 0)) art(f * (w / 2 - 0.02), zz, f > 0 ? -Math.PI / 2 : Math.PI / 2, seed + (f > 0 ? 2 : 0) + (zz > 0 ? 1 : 0));
  const rug = (x, z, sx, sz) => A('rug').quad([x - sx / 2, 0.012, z + sz / 2], [x + sx / 2, 0.012, z + sz / 2], [x + sx / 2, 0.012, z - sz / 2], [x - sx / 2, 0.012, z - sz / 2], [0, 0], [1, 0], [1, 1], [0, 1]);
  const pot = (x, z, big = 1) => { A('cream').place(new THREE.CylinderGeometry(0.3 * big, 0.22 * big, 0.62 * big, 14), x, 0.31 * big, z); A('frame').place(new THREE.CylinderGeometry(0.27 * big, 0.27 * big, 0.03, 14), x, 0.6 * big, z);
    for (let k = 0; k < 9; k++) { const a = k * 2.39 + seed, t = 0.5 + (k % 3) * 0.25; A('leaf').place(new THREE.SphereGeometry(1, 7, 5), x + Math.cos(a) * 0.32 * big, (0.95 + t * 0.6) * big, z + Math.sin(a) * 0.32 * big, -a, 0.06 * big, 0.55 * big, 0.2 * big, null, 0, 0.75 - t * 0.4); } col.circle(x, z, 0.34 * big, 1.6); };
  const sign = (key, x, y, z, sw, sh, draw, face = 0, s = 0.9) => { const t = tex(key, 1024, Math.round(1024 * sh / sw), draw), k = 'sg:' + key; lit(k, t, s); const nx = Math.sin(face), nz = Math.cos(face), tx = Math.cos(face), tz = -Math.sin(face), q = (a, b) => [x + tx * a * sw / 2 + nx * 0.03, y + b * sh / 2, z + tz * a * sw / 2 + nz * 0.03]; A('dark').box(x, y, z, Math.abs(nz) > 0.5 ? sw + 0.08 : 0.05, sh + 0.08, Math.abs(nz) > 0.5 ? 0.05 : sw + 0.08); A(k).quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), [0, 0], [1, 0], [1, 1], [0, 1]); };
  const chairs = (x0, z, n, face = Math.PI) => { for (let k = 0; k < n; k++) { const x = x0 + k * 0.62; A('cushion2').box(x, 0.46, z, 0.5, 0.08, 0.48); A('cushion2').box(x, 0.78, z - Math.cos(face) * 0.22, 0.5, 0.55, 0.06); A('metal').box(x, 0.22, z, 0.46, 0.04, 0.4); } A('metal').box(x0 + (n - 1) * 0.31, 0.21, z, n * 0.62, 0.05, 0.05); col.box(x0 - 0.3, z - 0.3, x0 + n * 0.62 - 0.3, z + 0.3, 1); };
  const name = poi.name, ar = poi.ar || '';
  switch (type) {
    case 'cafe': case 'restaurant': {
      const n = type === 'cafe' ? 4 : 8; for (let k = 0; k < n; k++) { const x = -w / 2 + 3 + (k % 4) * 3.4, z = -d / 2 + 3.5 + Math.floor(k / 4) * 3.8; A('dark').box(x, h - 0.75, z, 0.015, 1.1, 0.015); A('frame').place(new THREE.CylinderGeometry(0.09, 0.3, 0.3, 16), x, h - 1.4, z); A('light').place(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 16), x, h - 1.56, z); }
      const items = (type === 'cafe' ? ['karak', 'luqaimat', 'juice', 'balaleet', 'water'] : ['machboos', 'fish', 'shawarma', 'juice', 'luqaimat', 'water']).filter(k => FOOD[k]).map(k => [FOOD[k].name, fmtQAR(FOOD[k].price)]);
      sign('menu' + type, 0, 3.0, d / 2 - 4.95, 3.6, 1.15, board(items, 'Menu', 'القائمة', 1024, 327), 0, 0.85); for (const s of [-1.5, 1.5]) A('dark').box(s, (h + 3.58) / 2, d / 2 - 4.95, 0.02, h - 3.58, 0.02);
      A('metal').box(-2, 1.25, d / 2 - 4.3, 0.55, 0.42, 0.4); A('dark').box(-2, 1.25, d / 2 - 4.08, 0.45, 0.2, 0.02); for (let k = 0; k < 3; k++) A('gold').place(new THREE.CylinderGeometry(0.09, 0.11, 0.26, 12), 1.2 + k * 0.32, 1.18, d / 2 - 4.25);
      A('glass').box(2.2, 1.3, d / 2 - 4.2, 1.2, 0.5, 0.6); for (let k = 0; k < 4; k++) A('prod' + ((k + seed) % 9)).place(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 12), 1.75 + k * 0.3, 1.12, d / 2 - 4.2);
      pot(-w / 2 + 0.7, -d / 2 + 0.7); break;
    }
    case 'grocery': case 'petrol': {
      A('dark').box(0, 1.15, -d / 2 + 0.2, w - 2, 2.3, 0.2); A('fridge').box(0, 1.15, -d / 2 + 0.31, w - 2.2, 2.1, 0.02);
      for (let lv = 0; lv < 4; lv++) for (let k = 0; k < (w - 2.4) / 0.2; k++) A('prod' + ((k * 7 + lv * 3 + seed) % 9)).place(new THREE.CylinderGeometry(0.05, 0.05, 0.26, 8), -w / 2 + 1.25 + k * 0.2, 0.35 + lv * 0.5, -d / 2 + 0.5);
      for (let k = 0; k <= Math.round((w - 2) / 1.1); k++) A('dark').box(-w / 2 + 1 + k * (w - 2) / Math.round((w - 2) / 1.1), 1.15, -d / 2 + 0.92, 0.05, 2.25, 0.05);
      const names = ['Drinks · مشروبات', 'Snacks & dates · تمور', 'Home · منزل']; for (let k = 0; k < 3; k++) { const x = -w / 2 + 3 + k * 3.2; if (x > w / 2 - 1) break; sign('aisle' + k, x, 2.75, 2.62, 1.7, 0.42, x2 => { x2.fillStyle = '#0f5132'; x2.fillRect(0, 0, 1024, 253); x2.fillStyle = '#fff'; fit(x2, names[k], 96, 960); x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText(names[k], 512, 128); }, 0, 0.7); A('dark').box(x, h - 0.35 + (2.97 - h + 0.35) / 2, 2.6, 0.015, h - 3.0, 0.015); }
      for (let k = 0; k < 3; k++) { const x = -w / 2 + 1.2, z = d / 2 - 2.2 - k * 0.9; if (type === 'petrol') break; A('wood').box(x, 0.35, z, 0.8, 0.7, 0.7); for (let j = 0; j < 6; j++) A('prod' + [0, 1, 2, 3][k % 4]).place(new THREE.SphereGeometry(0.1, 8, 6), x - 0.25 + (j % 3) * 0.25, 0.76, z - 0.15 + Math.floor(j / 3) * 0.3); col.box(x - 0.42, z - 0.37, x + 0.42, z + 0.37, 0.8); }
      A('dark').box(w / 2 - 3, 1.04, d / 2 - 4, 0.5, 0.04, 2.6); A('screen').box(w / 2 - 3.2, 1.3, d / 2 - 4.9, 0.3, 0.25, 0.03); break;
    }
    case 'trader': pot(-w / 2 + 0.7, -d / 2 + 0.7); rug(0, 0, 3, 4.4); break;
    case 'clothing': {
      for (let lv = 0; lv < 3; lv++) { A('wood').box(0, 0.9 + lv * 0.55, -d / 2 + 0.3, w - 4, 0.04, 0.5); for (let k = 0; k < (w - 4.4) / 0.45; k++) for (let j = 0; j < 3; j++) A('prod' + ((k + lv * 2 + j) % 9)).box(-w / 2 + 2.4 + k * 0.45, 0.95 + lv * 0.55 + j * 0.07, -d / 2 + 0.33, 0.36, 0.065, 0.3); }
      col.box(-w / 2 + 2, -d / 2, w / 2 - 2, -d / 2 + 0.6, 2.2);
      for (const [x, z, k] of [[0, -2, 0], [2, -0.5, 1], [-1.8, 0.8, 2]]) { A('marble').place(new THREE.CylinderGeometry(0.35, 0.35, 0.08, 16), x, 0.04, z); A('metal').place(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 6), x, 0.38, z); A(k === 1 ? 'dark' : 'white').place(new THREE.CylinderGeometry(0.17, 0.33, 1.3, 14), x, 1.3, z); A('cream').place(new THREE.CylinderGeometry(0.17, 0.2, 0.35, 12), x, 2.0, z); A('cream').place(new THREE.SphereGeometry(0.12, 10, 8), x, 2.3, z); col.circle(x, z, 0.4, 2.4); }
      for (let k = 0; k < 2; k++) { const z = -d / 2 + 1.4 + k * 1.6, x = w / 2 - 0.8; A('cream').box(x, 1.1, z - 0.78, 1.6, 2.2, 0.06); A('red').box(x - 0.78, 1.05, z, 0.03, 2.0, 1.4); col.box(x - 0.8, z - 0.8, w / 2, z + 0.8, 2.3); }
      A('cream').box(w / 2 - 0.8, 1.1, -d / 2 + 1.4 + 2 * 1.6 - 0.78, 1.6, 2.2, 0.06); pot(-w / 2 + 0.7, d / 2 - 1.2); break;
    }
    case 'bank': {
      for (const z of [d / 2 - 2.6, d / 2 - 3.9]) { A('dark').box(w / 2 - 0.35, 0.85, z, 0.5, 1.7, 0.8); A('screen').box(w / 2 - 0.61, 1.25, z, 0.02, 0.32, 0.42); A('metal').box(w / 2 - 0.62, 0.95, z, 0.03, 0.18, 0.3); col.box(w / 2 - 0.6, z - 0.4, w / 2, z + 0.4, 2); }
      sign('queue', 0, 3.4, -d / 2 + 0.05, 2.6, 0.65, x => { x.fillStyle = '#071a12'; x.fillRect(0, 0, 1024, 256); x.font = '700 120px Consolas, monospace'; x.fillStyle = '#ff5544'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('A-042  →  2', 512, 132); }, 0, 1.2);
      for (const s of [-1, 1]) { for (let k = 0; k < 3; k++) { const x = s * (3 + k * 1.6); A('metal').place(new THREE.CylinderGeometry(0.04, 0.04, 0.95, 8), x, 0.48, -d / 2 + 5.4); A('metal').place(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 12), x, 0.015, -d / 2 + 5.4); } A('red').box(s * 4.6, 0.85, -d / 2 + 5.4, 3.2, 0.06, 0.015); col.box(Math.min(s * 3, s * 6.2), -d / 2 + 5.3, Math.max(s * 3, s * 6.2), -d / 2 + 5.5, 1); }
      rug(0, 2, 9.5, 2.6); pot(-w / 2 + 0.7, d / 2 - 1.2, 1.2); break;
    }
    case 'hotel': {
      rug(0, 3.6, 8, 5); for (const s of [-1, 1]) { A('wood').box(s * (w / 2 - 2.6), 0.22, 3.5, 1.3, 0.44, 0.8); A('gold').place(new THREE.CylinderGeometry(0.1, 0.13, 0.3, 12), s * (w / 2 - 2.6), 0.6, 3.5); col.box(s * (w / 2 - 2.6) - 0.65, 3.1, s * (w / 2 - 2.6) + 0.65, 3.9, 0.5); }
      for (let t = 0; t < 2; t++) { const r = 2.2 - t * 0.9, y = h - 2.4 - t * 0.7; A('gold').place(new THREE.TorusGeometry(r, 0.05, 8, 40), 0, y, 0, 0, 1, 1, 1, null, Math.PI / 2); for (let k = 0; k < 18 - t * 6; k++) { const a = k / (18 - t * 6) * 6.283; A('light').place(new THREE.SphereGeometry(0.09, 8, 6), Math.cos(a) * r, y - 0.12, Math.sin(a) * r); } }
      if (!poi.business) sign('name' + poi.id, 0, 4.7, -d / 2 + 0.05, 7, 1.1, x => { x.fillStyle = '#2a2116'; x.fillRect(0, 0, 1024, 161); fit(x, name + (ar ? '  ·  ' + ar : ''), 70, 980, 700, 'Georgia, serif'); x.fillStyle = '#f0cf7d'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name + (ar ? '  ·  ' + ar : ''), 512, 84); }, 0, 1);
      A('gold').box(5.4, 0.9, -d / 2 + 4.2, 0.05, 1.8, 0.05); A('gold').box(6.3, 0.9, -d / 2 + 4.2, 0.05, 1.8, 0.05); A('gold').box(5.85, 1.8, -d / 2 + 4.2, 0.95, 0.05, 0.05); A('red').box(5.85, 0.45, -d / 2 + 4.2, 0.7, 0.5, 0.45); col.box(5.3, -d / 2 + 3.9, 6.4, -d / 2 + 4.5, 2);
      pot(-w / 2 + 1, -d / 2 + 1, 1.5); pot(w / 2 - 1, -d / 2 + 1, 1.5); break;
    }
    case 'jobs': case 'office': case 'realty': case 'charity': case 'hospital': {
      chairs(-w / 2 + 2, 2.0, 6); chairs(-w / 2 + 2, 3.3, 6);
      const txt = { hospital: [['Reception', '→'], ['Doctors', '1st floor'], ['Pharmacy', '→'], ['Visiting hours', '16:00–20:00']], jobs: [['Career advice', 'Desk 1–3'], ['Job missions', 'J'], ['Take a number', '']], realty: [['Homes for sale', '→'], ['Rent and buy', 'Desk 2']], charity: [['Food baskets', '→'], ['Orphan care', 'Desk 2'], ['Volunteers welcome', '']], office: [['Reception', '→'], ['Meeting rooms', '2nd floor']] }[type];
      sign('info' + type, -w / 2 + 0.05, 2.2, -1.2, 2.2, 1.2, board(txt, { hospital: 'Hospital', jobs: 'Jobs Center', realty: 'Real estate', charity: 'Al Khair', office: 'Office' }[type], { hospital: 'مستشفى', jobs: 'مركز الوظائف', realty: 'عقارات', charity: 'الخير', office: 'مكتب' }[type], 1024, 558, '#0e2a3f', '#eaf4ff', '#7cc4ff'), Math.PI / 2, 1);
      A('white').box(-2.6, 0.55, d / 2 - 0.45, 0.4, 1.1, 0.4); A('glass').place(new THREE.CylinderGeometry(0.15, 0.15, 0.45, 12), -2.6, 1.32, d / 2 - 0.45); col.box(-2.85, d / 2 - 0.7, -2.35, d / 2, 1.5);
      rug(w / 2 - 2.1, 1, 2.2, 6); break;
    }
    case 'mall': {
      const shops = [['Fashion', 'أزياء', '#7a2a4a'], ['Food court', 'المطاعم', '#9a5a12'], ['Hypermarket', 'هايبر ماركت', '#1d6a3a'], ['Oud & perfume', 'عود وعطور', '#4a2a7a']];
      shops.forEach(([n, a, c], k) => sign('mall' + k, -w / 2 + 6 + k * 10, 4.4, -d / 2 + 0.47, 7.6, 0.75, x => { x.fillStyle = c; x.fillRect(0, 0, 1024, 101); x.font = '700 64px Segoe UI, Arial'; x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText(n, 30, 52); x.textAlign = 'right'; x.fillText(a, 994, 52); }, 0, 1.1));
      A('water').place(new THREE.CylinderGeometry(2.7, 2.7, 0.04, 32), 0, 0.6, 0); A('white').place(new THREE.CylinderGeometry(0.12, 0.2, 1.6, 10), 0, 1.3, 0); A('glass').place(new THREE.SphereGeometry(0.5, 12, 8), 0, 2.1, 0, 0, 1, 0.5, 1);
      for (const s of [-1, 1]) { A('red').box(s * 9, h - 2.4, 6, 1.2, 4, 0.03); A('white').box(s * 9, h - 2.4, 6.02, 0.25, 4, 0.03); A('dark').box(s * 9, h - 0.2, 6, 1.3, 0.06, 0.06); }
      break;
    }
    case 'dealer': if (!poi.business) sign('name' + poi.id, 0, 5.6, -d / 2 + 0.05, 9, 1.2, x => { x.fillStyle = '#111'; x.fillRect(0, 0, 1024, 137); fit(x, name, 76, 980); x.fillStyle = '#e9edf2'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, 512, 72); }, 0, 1); pot(-w / 2 + 1, d / 2 - 1.5, 1.4); break;
    case 'mosque': {
      for (const s of [-1, 1]) for (let z = -d / 2 + 4; z < d / 2 - 3; z += 5) { lit('lattice', M.pattern.map); M.lattice.emissiveIntensity = 0.45 + 0.6 * day; A('lattice').box(s * (w / 2 - 0.03), 5.4, z, 0.03, 2.6, 1.6); A('gold').box(s * (w / 2 - 0.05), 6.75, z, 0.05, 0.1, 1.7); A('gold').box(s * (w / 2 - 0.05), 4.05, z, 0.05, 0.1, 1.7); }
      for (const s of [-1, 1]) { const x = s * 3.6; for (let lv = 0; lv < 3; lv++) { A('wood').box(x, 0.12 + lv * 0.36, d / 2 - 0.4, 2.6, 0.04, 0.45); for (let k = 0; k < 6; k++) { if ((k + lv + (s > 0 ? 1 : 0)) % 3 === 0) continue; for (const o of [-0.06, 0.06]) A(k % 2 ? 'dark' : 'frame').box(x - 1.1 + k * 0.44 + o, 0.19 + lv * 0.36, d / 2 - 0.4, 0.1, 0.09, 0.28); } } A('wood').box(x - 1.32, 0.55, d / 2 - 0.4, 0.04, 1.1, 0.45); A('wood').box(x + 1.32, 0.55, d / 2 - 0.4, 0.04, 1.1, 0.45); col.box(x - 1.35, d / 2 - 0.7, x + 1.35, d / 2, 1.2); }
      sign('prayers', -6, 2.3, -d / 2 + 0.05, 2.6, 1.6, board(PRAYERS.map(p => [`${p.name}  ${p.ar}`, hm(p.t)]), 'Prayer times', 'مواقيت الصلاة', 1024, 630, '#0d3324', '#f5efe0', '#e8c46a'), 0, 0.9);
      break;
    }
  }
}
