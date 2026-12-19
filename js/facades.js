// Painted building fronts. Each front has a colour picture and a mask picture:
// mask red = opening in the wall, green = roughness (low = glass), blue = shines at night (signs, lanterns).
import * as THREE from 'three';
import { mulberry32 } from './util.js';

let SCALE = 1;
export function setFacadeScale(k) { SCALE = k; }
const hex = (c, k = 1) => { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255].map(v => Math.max(0, Math.min(255, v * k | 0))); };
const css = (c, k = 1, a = 1) => `rgba(${hex(c, k).join(',')},${a})`;

class Front { // drawing in metres, y = 0 is the floor
  constructor(w, h, px, py, seed) {
    this.w = w; this.h = h; this.r = mulberry32(seed); const mk = (a, b) => { const c = document.createElement('canvas'); c.width = Math.max(64, a * SCALE); c.height = Math.max(64, b * SCALE); const x = c.getContext('2d'); x.setTransform(c.width / w, 0, 0, -c.height / h, 0, c.height); return x; };
    this.c = mk(px, py); this.m = mk(px / 2, py / 2);
  }
  rect(x, y, w, h, col, k = 1, rough = 0.9, glow = 0) { this.c.fillStyle = css(col, k); this.c.fillRect(x, y, w, h); this.m.fillStyle = `rgb(0,${rough * 255 | 0},${glow * 255 | 0})`; this.m.fillRect(x, y, w, h); }
  tint(x, y, w, h, col, a) { this.c.fillStyle = css(col, 1, a); this.c.fillRect(x, y, w, h); }
  shape(x, y, w, h, arch) { const p = new Path2D(), s = arch ? Math.min(w / 2, h * 0.5) : 0; p.moveTo(x, y); p.lineTo(x + w, y); p.lineTo(x + w, y + h - s); if (arch) { p.quadraticCurveTo(x + w, y + h - s * 0.28, x + w / 2, y + h); p.quadraticCurveTo(x, y + h - s * 0.28, x, y + h - s); } p.lineTo(x, y + h - s); p.closePath(); return p; }
  wall(col, joint) { const { w, h, r } = this; this.rect(0, 0, w, h, col); if (!joint) return; const [jw, jh] = joint; for (let y = 0, j = 0; y < h - 0.01; y += jh, j++) for (let x = j % 2 ? -jw / 2 : 0; x < w; x += jw) { const k = (r() - 0.5) * 0.11; this.tint(x, y, jw, jh, k > 0 ? '#ffffff' : '#5a4630', Math.abs(k)); } this.c.fillStyle = css('#4a3a28', 1, 0.3); for (let y = 0; y < h; y += jh) this.c.fillRect(0, y, w, 0.018); for (let y = 0, j = 0; y < h - 0.01; y += jh, j++) for (let x = j % 2 ? jw / 2 : 0; x < w; x += jw) this.c.fillRect(x, y, 0.018, jh); }
  // window: surround, opening, frame, bars, sill, dirt under the sill
  win(x, y, w, h, o = {}) {
    const fr = o.fr || '#3a3d40', t = o.t || 0.07; if (o.sur) { const q = this.shape(x - 0.16, y - 0.1, w + 0.32, h + 0.28, o.arch); this.c.fillStyle = css(o.sur); this.c.fill(q); this.m.fillStyle = 'rgb(0,225,0)'; this.m.fill(q); }
    const p = this.shape(x, y, w, h, o.arch); this.m.fillStyle = 'rgb(255,118,0)'; this.m.fill(p); this.c.fillStyle = css(fr); this.c.fill(p);
    const nx = o.nx || 2, gl = this.shape(x + t, y + t, w - t * 2, h - t * 2, o.arch); for (const g of [this.c, this.m]) { g.save(); g.clip(gl); g.fillStyle = g === this.c ? '#26323a' : 'rgb(255,9,0)'; g.fillRect(x, y, w, h); g.fillStyle = g === this.c ? css(fr) : 'rgb(255,118,0)'; for (let k = 1; k < nx; k++) g.fillRect(x + w * k / nx - t / 2, y, t, h); if (o.tr) g.fillRect(x, y + h * o.tr, w, t); g.restore(); }
    if (o.sill !== false) { this.rect(x - 0.12, y - 0.14, w + 0.24, 0.12, o.sillc || o.sur || '#e6dfd0', 1.02); this.tint(x - 0.1, y - 0.19, w + 0.2, 0.05, '#2a2016', 0.35); for (let k = 0; k < 4; k++) { const sx = x - 0.1 + this.r() * (w + 0.15), sl = 0.3 + this.r() * 0.9, g = this.c.createLinearGradient(0, y - 0.15, 0, y - 0.15 - sl); g.addColorStop(0, 'rgba(70,52,34,0.2)'); g.addColorStop(1, 'rgba(70,52,34,0)'); this.c.fillStyle = g; this.c.fillRect(sx, y - 0.15 - sl, 0.05 + this.r() * 0.1, sl); } }
  }
  lattice(x, y, w, h, col = '#6b4526', s = 0.13) { // mashrabiya screen
    this.rect(x, y, w, h, col, 0.5, 0.8); const c = this.c; c.strokeStyle = css(col, 1.15); c.lineWidth = 0.035; for (let k = 0; k <= w / s; k++) { c.beginPath(); c.moveTo(x + k * s, y); c.lineTo(x + k * s, y + h); c.stroke(); } for (let k = 0; k <= h / s; k++) { c.beginPath(); c.moveTo(x, y + k * s); c.lineTo(x + w, y + k * s); c.stroke(); } c.fillStyle = css(col, 1.3); for (let i = 0; i <= w / s; i++) for (let j = 0; j <= h / s; j++) { c.beginPath(); c.arc(Math.min(x + w, x + i * s), Math.min(y + h, y + j * s), 0.034, 0, 7); c.fill(); } c.strokeStyle = css(col, 0.8); c.lineWidth = 0.08; c.strokeRect(x, y, w, h);
  }
  text(s, x, y, size, col, font = '700') { const c = this.c; c.save(); c.translate(x, y); c.scale(0.01, -0.01); c.font = `${font} ${size * 100}px "Segoe UI", Tahoma, Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, 0, 0); c.restore(); }
  done(o) { const T = (x, srgb) => { const t = new THREE.CanvasTexture(x.canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = srgb ? 8 : 4; return t; }; return { map: T(this.c, true), mask: T(this.m, false), tileW: this.w, tileH: this.h, ...o }; }
}

const STONE = [
  { wall: '#d9c8a8', joint: [1.2, 0.68], w: 1.7, h: 1.75, y: 0.95, sur: '#eadfc8', fr: '#3a3d40', nx: 2, band: '#c6b08a' },
  { wall: '#ebe5da', w: 1.5, h: 1.9, y: 0.85, fr: '#dcdcd8', nx: 2, mash: 1, band: '#d8cfbe', sillc: '#f4f0e8' },
  { wall: '#cbb793', joint: [0.9, 0.45], w: 2.7, h: 2.15, y: 0.75, fr: '#2b2e31', nx: 3, pier: '#e0d2b4', tr: 0.72 },
  { wall: '#bcb2a3', w: 3.6, h: 1.65, y: 1.05, fr: '#4a4f54', nx: 4, sill: false, band: '#a89d8c' },
  { wall: '#e3d6bd', w: 1.9, h: 2.4, y: 0.22, fr: '#6a4d33', nx: 2, tr: 0.75, rail: 1, sill: false, band: '#cfbf9f' },
  { wall: '#b8a07c', joint: [0.8, 0.4], w: 1.5, h: 2.3, y: 0.6, arch: 1, sur: '#d8c7a3', fr: '#4a3423', nx: 2 },
  { wall: '#f1eee7', w: 2.2, h: 2.0, y: 0.78, fr: '#34383c', nx: 2, side: '#9a8a74', band: '#e2dccf' },
];
function stone(v) {
  const o = STONE[v % 7], W = 14.4, H = 13.6, F = new Front(W, H, 1024, 1024, 200 + v); F.wall(o.wall, o.joint);
  for (let f = 0; f < 4; f++) {
    const y = f * 3.4; if (o.band) { F.rect(0, y + 3.12, W, 0.28, o.band); F.tint(0, y + 3.07, W, 0.05, '#2a2016', 0.3); }
    for (let b = 0; b < 4; b++) { const x = b * 3.6, wx = x + (3.6 - o.w) / 2; if (o.side) { F.rect(wx - 0.55, y + o.y, 0.45, o.h, o.side); for (let k = 0; k < 9; k++) F.tint(wx - 0.55, y + o.y + k * o.h / 9, 0.45, 0.04, '#000000', 0.25); }
      F.win(wx, y + o.y, o.w, o.h, o); if (o.mash && (b + f * 3 + v) % 3 === 0) F.lattice(wx - 0.1, y + o.y - 0.05, o.w + 0.2, o.h * 0.62);
      if (o.rail) { for (let k = 0; k <= 14; k++) F.rect(wx - 0.15 + k * (o.w + 0.3) / 14, y + 0.15, 0.035, 0.95, '#2f3133', 1, 0.5); F.rect(wx - 0.2, y + 1.08, o.w + 0.4, 0.06, '#2f3133', 1, 0.5); F.rect(wx - 0.25, y + 0.04, o.w + 0.5, 0.14, '#e9e1cf'); }
      if (F.r() < 0.16) { F.rect(wx + o.w + 0.16, y + o.y + 0.1, 0.5, 0.42, '#d9dad6', 1, 0.6); F.tint(wx + o.w + 0.2, y + o.y + 0.14, 0.34, 0.34, '#30363a', 0.55); } }
    if (o.pier) for (let b = 0; b < 5; b++) { F.rect(b * 3.6 - 0.28, y, 0.56, 3.4, o.pier); F.tint(b * 3.6 + 0.28, y, 0.07, 3.4, '#2a2016', 0.22); } }
  return F.done({ wall: o.wall, bay: [3.6, 3.4], cell: [3.6, 3.4], depth: 0.26, spec: [0.1, 0.12, 0.13], lit: 0.4, cool: 0.22 });
}
const GLASS = [
  { spec: [0.33, 0.43, 0.5], mull: '#aeb8bf', sp: '#4b6272', st: 0 }, { spec: [0.3, 0.46, 0.46], mull: '#8fa7a8', sp: '#355b5e', st: 1 }, { spec: [0.42, 0.45, 0.48], mull: '#d5d9dc', sp: '#6a747c', st: 2 },
  { spec: [0.2, 0.34, 0.5], mull: '#53677a', sp: '#223a52', st: 0 }, { spec: [0.5, 0.42, 0.28], mull: '#b9a67c', sp: '#6b5a39', st: 1 }, { spec: [0.3, 0.4, 0.36], mull: '#e6e6e0', sp: '#d9d8d0', st: 2 },
];
function glass(v) {
  const o = GLASS[v % 6], W = 12, H = 30.4, F = new Front(W, H, 512, 1024, 100 + v), fh = 3.8; F.rect(0, 0, W, H, o.mull, 1, 0.42);
  for (let f = 0; f < 8; f++) { const y = f * fh, sp = o.st === 2 ? 1.15 : 0.85; F.rect(0, y, W, sp, o.sp, 0.92 + F.r() * 0.14, o.st === 2 ? 0.5 : 0.07); if (o.st === 2) F.tint(0, y + sp - 0.06, W, 0.06, '#000000', 0.3);
    for (let b = 0; b < 8; b++) { const x = b * 1.5; F.c.fillStyle = '#26323a'; F.c.fillRect(x + 0.04, y + sp, 1.42, fh - sp - 0.06); F.m.fillStyle = 'rgb(255,9,0)'; F.m.fillRect(x + 0.04, y + sp, 1.42, fh - sp - 0.06); if (o.st === 1 && b % 2 === 0) F.rect(x - 0.09, y, 0.18, fh, o.mull, 1.1, 0.4); } }
  if (o.st === 0) for (let b = 0; b < 9; b++) F.rect(b * 1.5 - 0.035, 0, 0.07, H, o.mull, 1, 0.4);
  return F.done({ wall: o.mull, bay: [1.5, 3.8], cell: [3, 3.8], depth: 0.1, spec: o.spec, lit: 0.36, cool: 0.62, blind: 0.35 });
}
function villa(v) {
  const wall = ['#f0e7d5', '#e8dabd', '#dfcba6', '#f4f0e7', '#e6d8c6'][v % 5], trim = ['#d9c69f', '#f6efe0', '#f1e4c8', '#cdb88f', '#b99b74'][v % 5], W = 12, H = 7.2, F = new Front(W, H, 1024, 640, 300 + v); F.wall(wall, v % 2 ? [1.6, 0.6] : null);
  F.rect(0, 0, W, 0.55, trim, 0.82); F.rect(0, 3.5, W, 0.2, trim); F.tint(0, 3.44, W, 0.06, '#2a2016', 0.35); F.rect(0, 6.98, W, 0.22, trim);
  for (let f = 0; f < 2; f++) for (let b = 0; b < 3; b++) { const x = b * 4, y = f * 3.6, s = (b + v) % 3; if (s === 1) { F.win(x + 0.85, y + 0.75, 2.3, 2.1, { fr: '#4a3626', nx: 3, sur: trim, arch: v % 2 === 0 }); } else { F.win(x + 0.75, y + 0.85, 0.95, 1.95, { fr: '#4a3626', nx: 1, sur: trim, arch: 1, tr: 0.6 }); F.win(x + 2.3, y + 0.85, 0.95, 1.95, { fr: '#4a3626', nx: 1, sur: trim, arch: 1, tr: 0.6 }); }
    if (f === 0) { F.rect(x + 3.88, 2.2, 0.16, 0.34, '#3a2a18', 1, 0.6); F.rect(x + 3.9, 2.24, 0.12, 0.24, '#ffd9a0', 1, 0.6, 1); } else if (s !== 1) F.lattice(x + 1.78, y + 1.0, 0.44, 1.5, trim.length ? '#a98a5c' : '#a98a5c', 0.11); }
  return F.done({ wall, bay: [4, 3.6], cell: [4, 3.6], depth: 0.24, spec: [0.08, 0.09, 0.1], lit: 0.42, cool: 0.08 });
}
function mud(v) {
  const wall = ['#c7a57a', '#bd996d', '#cfb28a'][v % 3], W = 10.2, H = 6.4, F = new Front(W, H, 1024, 640, 400 + v), r = F.r; F.wall(wall); for (let k = 0; k < 90; k++) { F.c.fillStyle = css(r() < 0.5 ? '#8f6c45' : '#e8d0a8', 1, 0.07 + r() * 0.08); F.c.beginPath(); F.c.ellipse(r() * W, r() * H, 0.2 + r() * 0.9, 0.1 + r() * 0.4, r() * 3, 0, 7); F.c.fill(); }
  const door = (x, w, h) => { F.rect(x - 0.14, 0, w + 0.28, h + 0.16, '#3a2413'); F.rect(x, 0, w, h, '#6b4223', 1, 0.75); for (let k = 0; k < w / 0.18; k++) F.tint(x + k * 0.18, 0, 0.02, h, '#1d1008', 0.6); for (let j = 0; j < 5; j++) for (let k = 0; k < 6; k++) F.tint(x + 0.1 + k * (w - 0.2) / 5 - 0.02, 0.3 + j * h * 0.2, 0.05, 0.05, '#c9a25a', 0.9); F.tint(x + w / 2 - 0.02, 0, 0.04, h, '#120a05', 0.9); };
  for (let b = 0; b < 3; b++) { const x = b * 3.4; if (b === 1) { door(x + 0.75, 1.9, 2.45); F.rect(x + 0.6, 2.75, 2.2, 0.12, '#4a2f1a'); F.rect(x + 1.55, 2.95, 0.3, 0.36, '#2a1a0c', 1, 0.6); F.rect(x + 1.6, 3.0, 0.2, 0.26, '#ffc878', 1, 0.6, 1); } else { F.win(x + 1.15, 0.95, 1.1, 1.35, { fr: '#4a2f1a', nx: 3, t: 0.06, sill: false, tr: 0.5 }); F.rect(x + 0.6, 0.95, 0.5, 1.35, '#6b4223', 1.05, 0.75); F.rect(x + 2.3, 0.95, 0.5, 1.35, '#6b4223', 0.95, 0.75); }
    if ((b + v) % 2) F.lattice(x + 1.0, 4.0, 1.4, 1.5, '#5c3a1e'); else F.win(x + 1.25, 4.1, 0.9, 1.3, { fr: '#4a2f1a', nx: 2, t: 0.06, arch: 1 }); for (let k = 0; k < 5; k++) { F.rect(x + 0.4 + k * 0.68, 6.02, 0.13, 0.13, '#4a2f1a'); F.tint(x + 0.4 + k * 0.68, 5.7, 0.13, 0.32, '#2a1a0c', 0.25); } F.rect(x + 0.35, 3.55, 2.7, 0.07, '#8a6740', 0.9); }
  return F.done({ wall, bay: [3.4, 3.2], cell: [3.4, 3.2], depth: 0.3, spec: [0.06, 0.06, 0.06], lit: 0.5, cool: 0, blind: 0.5 });
}
const SHOPS = [['Karak Corner', 'كرك كورنر', '#7a3b12'], ['Al Noor Pharmacy', 'صيدلية النور', '#0f7a43'], ['City Laundry', 'مغسلة المدينة', '#1d5c8c'], ['Doha Grocery', 'بقالة الدوحة', '#b3261e'], ['Golden Scissors', 'صالون المقص الذهبي', '#3a2a5a'], ['Fresh Bakery', 'مخبز الفرن الطازج', '#a8551a'], ['Mobile World', 'عالم الجوال', '#16324a'], ['Al Bahar Tailor', 'خياط البحار', '#5a2b3a'], ['Shawarma House', 'بيت الشاورما', '#8c1d2b'], ['Stationery House', 'بيت القرطاسية', '#2b6f7a'], ['Optics Plus', 'بصريات بلس', '#20242a'], ['Sweets Palace', 'قصر الحلويات', '#8a5a12'], ['Juice Bar', 'عصائر طازجة', '#3f7a1c'], ['Flower Garden', 'حديقة الزهور', '#7a2b5a'], ['Auto Spare Parts', 'قطع غيار سيارات', '#444a50'], ['Travel & Tours', 'سفريات وسياحة', '#14506b']];
// the smarter shops of the Pearl, Msheireb, West Bay and Lusail (shop fronts 4 and 5): dark fascias with gold letters
const BOUT = [['Riviera Café', 'مقهى الريفييرا', '#1f2a2e'], ['Maison Lulu', 'دار لولو', '#3a2b22'], ['Al Mahar Jewellery', 'مجوهرات المحار', '#141414'], ['Oud & Musk', 'عود ومسك', '#3b1f2a'], ['Gelato Mare', 'جيلاتو ماري', '#1d4a5a'], ['Silk House', 'بيت الحرير', '#2f2a40'], ['Dana Pearls', 'لآلئ دانة', '#24333a'], ['Book Lounge', 'صالة الكتب', '#2d3a2a']];
function shop(v) {
  const W = 20, H = 4.5, F = new Front(W, H, 2048, 512, 500 + v), r = F.r, posh = v >= 4; F.rect(0, 0, W, H, posh ? '#d8d2c6' : '#cfc7b8');
  for (let b = 0; b < 4; b++) { const x = b * 5, [en, ar, col] = posh ? BOUT[((v - 4) * 4 + b) % 8] : SHOPS[(v * 4 + b) % 16], ink = posh ? '#e8c879' : '#ffffff'; F.rect(x + 0.06, 3.35, 4.88, 1.0, col, 1, 0.55, 0.8); F.tint(x + 0.06, 3.35, 4.88, 0.06, '#000000', 0.35); F.text(ar, x + 2.5, 4.04, 0.4, ink); F.text(en, x + 2.5, 3.6, 0.27, posh ? 'rgba(232,200,121,0.94)' : 'rgba(255,255,255,0.94)', '600');
    // display window with shelves and a glass door
    const gx = x + 0.28, gw = 4.44; F.m.fillStyle = 'rgb(255,118,0)'; F.m.fillRect(gx, 0.12, gw, 3.08); F.c.fillStyle = '#4c5257'; F.c.fillRect(gx, 0.12, gw, 3.08);
    const pane = (a, w) => { F.m.fillStyle = 'rgb(255,9,0)'; F.m.fillRect(a, 0.2, w, 2.94); const g = F.c.createLinearGradient(0, 0.2, 0, 3.14); g.addColorStop(0, '#5f5446'); g.addColorStop(0.25, '#80735f'); g.addColorStop(1, '#c9bda4'); F.c.fillStyle = g; F.c.fillRect(a, 0.2, w, 2.94); const kind = (v * 4 + b) % 4; if (kind === 1) { F.tint(a, 0.2, w, 1.0, '#4a3826', 0.75); F.tint(a, 1.16, w, 0.07, '#d8cdb8', 0.9); for (let k = 0; k < 2; k++) { const px = a + 0.12 + k * w * 0.5; F.tint(px, 1.5, w * 0.36, 1.15, ['#e9e2d2', '#c9b48e', '#9fb0b4'][r() * 3 | 0], 0.9); F.tint(px + 0.06, 1.95, w * 0.36 - 0.12, 0.6, ['#5c3b22', '#31505c', '#6d2430', '#3c5a34'][r() * 4 | 0], 0.85); } } else if (kind === 2) { for (let q = a + 0.3; q < a + w - 0.2; q += 0.55) { const cc = ['#2c3038', '#e9e4da', '#6b2f3a', '#39516b', '#b99a66', '#4a4a44'][r() * 6 | 0]; F.tint(q - 0.15, 1.15, 0.3, 0.72, cc, 0.95); F.tint(q - 0.12, 0.4, 0.24, 0.78, cc, 0.85); F.c.fillStyle = '#d9c8b0'; F.c.beginPath(); F.c.arc(q, 2.02, 0.1, 0, 7); F.c.fill(); } F.tint(a, 0.2, w, 0.2, '#e4dccb', 0.9); } else for (let s = 0; s < 4; s++) { const y = 0.45 + s * 0.62; F.tint(a, y - 0.05, w, 0.05, '#3a2c1e', 0.8); for (let q = a + 0.04; q < a + w - 0.14;) { const bw = 0.08 + r() * 0.16, bh = 0.16 + r() * 0.3; F.c.fillStyle = `hsl(${(r() < 0.6 ? 10 + r() * 50 : r() * 360) | 0},${14 + r() * 34 | 0}%,${24 + r() * 42 | 0}%)`; F.c.fillRect(q, y, bw, bh); q += bw + 0.02 + (r() < 0.12 ? 0.25 : 0); } } F.tint(a, 2.9, w, 0.1, '#fff6e0', 0.8); F.tint(a, 0.2, w, 2.7, '#16181a', 0.3); };
    pane(gx + 0.06, 1.45); pane(gx + 1.58, 1.28); pane(gx + 2.93, 1.45); F.rect(gx + 1.66, 1.05, 0.05, 0.5, '#d8dade', 1, 0.4); F.text(r() < 0.5 ? 'OPEN' : 'مفتوح', gx + 2.22, 2.3, 0.18, '#ffffff', '700'); for (const q of [0, 4.72]) F.rect(x + q, 0, 0.28, 3.35, '#b9ae9c'); }
  return F.done({ wall: '#cfc7b8', bay: [5, 4.5], cell: [5, 4.5], depth: 0.34, spec: [0.08, 0.09, 0.1], lit: 1, cool: 0.4, shop: true });
}
function shed(v) {
  const W = 14, H = 7, F = new Front(W, H, 1024, 512, 700 + v), r = F.r, c = ['#cfd0cb', '#d8ccb6'][v % 2]; F.rect(0, 0, W, H, c, 1, 0.55); for (let x = 0; x < W; x += 0.2) { F.tint(x, 0, 0.07, H, '#000000', 0.13); F.tint(x + 0.1, 0, 0.05, H, '#ffffff', 0.18); } for (let k = 0; k < 16; k++) { const x = r() * W, l = 1 + r() * 4, g = F.c.createLinearGradient(0, H, 0, H - l); g.addColorStop(0, 'rgba(120,70,35,0.22)'); g.addColorStop(1, 'rgba(120,70,35,0)'); F.c.fillStyle = g; F.c.fillRect(x, H - l, 0.1 + r() * 0.35, l); }
  for (let b = 0; b < 2; b++) { const x = b * 7 + 0.9; F.rect(x - 0.15, 0, 3.9, 4.35, '#5a6066', 1, 0.6); F.rect(x, 0, 3.6, 4.2, ['#7c8a92', '#8a6b4c', '#4f6b7c', '#a3a59f'][r() * 4 | 0], 1, 0.6); for (let y = 0; y < 4.2; y += 0.16) F.tint(x, y, 3.6, 0.045, '#000000', 0.28); F.win(x + 4.3, 4.9, 1.5, 0.9, { fr: '#50565b', nx: 2, sill: false }); F.rect(x + 4.6, 0, 0.95, 2.1, '#6b7479', 1, 0.6); } F.rect(0, 0, W, 0.4, '#8d877c');
  return F.done({ wall: c, bay: [7, 7], cell: [7, 7], depth: 0.16, spec: [0.08, 0.09, 0.1], lit: 0.4, cool: 0.5 });
}
function mosque(v) {
  const wall = ['#f2ece0', '#e7dabf', '#ece2d0'][v % 3], W = 6, H = 7, F = new Front(W, H, 768, 768, 600 + v); F.wall(wall, [1.2, 0.5]); F.rect(0, 0, W, 0.7, wall, 0.85); F.rect(0, 6.5, W, 0.5, '#cdb27c'); for (let k = 0; k < 12; k++) { F.c.fillStyle = css('#8a6a34', 1, 0.85); F.c.beginPath(); F.c.arc(k * 0.5 + 0.25, 6.75, 0.15, 0, 7); F.c.fill(); F.c.fillStyle = css(wall); F.c.beginPath(); F.c.arc(k * 0.5 + 0.25, 6.75, 0.08, 0, 7); F.c.fill(); }
  const q = F.shape(1.35, 0.95, 3.3, 5.1, true); F.c.fillStyle = css('#cdb27c'); F.c.fill(q); F.win(1.75, 1.2, 2.5, 4.4, { fr: '#6d5426', nx: 4, t: 0.06, arch: 1, sill: false, tr: 0.34 }); F.c.strokeStyle = css('#b08d4a'); F.m.strokeStyle = 'rgb(255,130,0)'; for (const g of [F.c, F.m]) { g.lineWidth = 0.05; for (let k = 0; k < 4; k++) for (let j = 0; j < 2; j++) { g.save(); g.translate(3, 4.1 - 0); g.rotate(j * Math.PI / 4); g.strokeRect(-0.2 - k * 0.2, -0.2 - k * 0.2, 0.4 + k * 0.4, 0.4 + k * 0.4); g.restore(); } }
  return F.done({ wall, bay: [6, 7], cell: [6, 7], depth: 0.34, spec: [0.08, 0.09, 0.1], lit: 1, cool: 0, blind: 0 });
}
// The Pearl: Mediterranean fronts. Smooth pastel render, tall arched French windows with open louvred shutters,
// wrought-iron balconies and a white cornice on every floor. 0-2: the calm creams of Porto Arabia, 3-5: the bright colours of Qanat Quartier.
const RIVIERA = [
  { wall: '#efe3cc', trim: '#fbf6ea', sh: '#5d7f6a' }, { wall: '#e6cfae', trim: '#f7eedc', sh: '#6b5a44' }, { wall: '#f1e8da', trim: '#ffffff', sh: '#486a7c' },
  { wall: '#eab28a', trim: '#f8e9d6', sh: '#2f6a6b' }, { wall: '#d98f78', trim: '#f6e4d0', sh: '#3c5b77' }, { wall: '#eed07c', trim: '#fbf2dc', sh: '#3f6b4c' },
];
function riviera(v) {
  const o = RIVIERA[v % 6], W = 12, H = 13.6, F = new Front(W, H, 768, 896, 800 + v), r = F.r; F.wall(o.wall);
  for (let k = 0; k < 110; k++) { F.c.fillStyle = css(r() < 0.5 ? '#ffffff' : '#7a5a3a', 1, 0.025 + r() * 0.04); F.c.beginPath(); F.c.ellipse(r() * W, r() * H, 0.3 + r() * 1.4, 0.2 + r() * 0.8, r() * 3, 0, 7); F.c.fill(); } // render is never perfectly even
  for (let f = 0; f < 4; f++) {
    const y = f * 3.4; F.rect(0, y + 3.16, W, 0.24, o.trim); F.tint(0, y + 3.1, W, 0.06, '#2a2016', 0.28);
    for (let b = 0; b < 4; b++) {
      const wx = b * 3 + 0.9, ww = 1.2, wy = y + 0.28, wh = 2.5;
      F.win(wx, wy, ww, wh, { fr: '#f4efe6', nx: 2, tr: 0.76, arch: 1, sur: o.trim, sill: false, t: 0.06 });
      for (const s of [-1, 1]) { const sx = s < 0 ? wx - 0.6 : wx + ww + 0.06, sh = wh * 0.8; F.rect(sx, wy, 0.54, sh, o.sh, 1, 0.7); for (let q = 0; q < 16; q++) F.tint(sx + 0.04, wy + 0.05 + q * sh / 16, 0.46, 0.03, '#000000', 0.32); F.tint(s < 0 ? sx + 0.5 : sx, wy, 0.04, sh, '#000000', 0.25); }
      if ((b + f + v) % 3 !== 0) { F.rect(wx - 0.3, wy - 0.08, ww + 0.6, 0.12, o.trim); F.tint(wx - 0.3, wy - 0.16, ww + 0.6, 0.08, '#2a2016', 0.3); for (let q = 0; q <= 12; q++) F.rect(wx - 0.26 + q * (ww + 0.52) / 12, wy + 0.04, 0.028, 0.86, '#26282a', 1, 0.5); F.rect(wx - 0.28, wy + 0.88, ww + 0.56, 0.05, '#26282a', 1, 0.5); F.rect(wx - 0.28, wy + 0.4, ww + 0.56, 0.025, '#26282a', 1, 0.5); }
    }
  }
  return F.done({ wall: o.wall, bay: [3, 3.4], cell: [3, 3.4], depth: 0.28, spec: [0.08, 0.09, 0.1], lit: 0.45, cool: 0.1, blind: 0.3 });
}
// Msheireb: the new Qatari style. Big panels of pale sandstone, tall narrow windows set deep between stone fins,
// some bays closed by a carved geometric screen, and a strong stone line at every floor.
const MSH = [{ wall: '#dccbaa', line: '#ebe0cb', fr: '#4a4036', scr: '#bfa77f' }, { wall: '#e6dcc9', line: '#f3ede2', fr: '#3a3a3a', scr: '#cdbd9f' }, { wall: '#c9b08a', line: '#dccaa8', fr: '#3f3326', scr: '#a88e66' }, { wall: '#efece6', line: '#fbfaf7', fr: '#5b6066', scr: '#d6d1c7' }];
function msh(v) {
  const o = MSH[v % 4], W = 12, H = 13.6, F = new Front(W, H, 768, 896, 900 + v); F.wall(o.wall, [1.5, 0.85]);
  for (let f = 0; f < 4; f++) {
    const y = f * 3.4; F.rect(0, y + 3.02, W, 0.38, o.line); F.tint(0, y + 2.96, W, 0.06, '#2a2016', 0.3);
    for (let b = 0; b < 8; b++) {
      const x = b * 1.5, s = (b * 5 + f * 3 + v * 7) % 9;
      if (s === 0 || s === 5) F.lattice(x + 0.22, y + 0.2, 1.06, 2.7, o.scr, 0.16); else F.win(x + 0.36, y + 0.22, 0.78, 2.7, { fr: o.fr, nx: 1, tr: 0.8, sill: false, t: 0.05 });
      F.tint(x + 1.14, y, 0.07, 2.98, '#2a2016', 0.2); F.tint(x + 0.3, y, 0.06, 2.98, '#ffffff', 0.12); // the fins catch light on one side, shade on the other
    }
  }
  return F.done({ wall: o.wall, bay: [1.5, 3.4], cell: [1.5, 3.4], depth: 0.45, spec: [0.08, 0.09, 0.1], lit: 0.38, cool: 0.3, blind: 0.25 });
}
// airport terminal (Hamad International): glass from floor to roof between white steel columns, a slab edge every 7.5 m
function term(v) {
  const W = 12, H = 7.5, F = new Front(W, H, 512, 320, 300 + v), mull = '#c3cbd0'; F.rect(0, 0, W, H, mull, 1, 0.4);
  for (let b = 0; b < 8; b++) for (const [y0, y1] of [[0.7, 3.3], [3.36, 7.5]]) { F.c.fillStyle = '#26323a'; F.c.fillRect(b * 1.5 + 0.05, y0, 1.4, y1 - y0 - 0.04); F.m.fillStyle = 'rgb(255,9,0)'; F.m.fillRect(b * 1.5 + 0.05, y0, 1.4, y1 - y0 - 0.04); }
  F.rect(0, 0, W, 0.7, '#e6e9eb', 1, 0.6); F.tint(0, 0.66, W, 0.04, '#000000', 0.25); F.rect(0, 0, 0.55, H, '#f2f4f5', 1, 0.5); F.tint(0.55, 0, 0.06, H, '#000000', 0.22);
  return F.done({ wall: mull, bay: [12, 7.5], cell: [12, 7.5], depth: 0.1, spec: [0.36, 0.44, 0.5], lit: 0.6, cool: 0.5, blind: 0 });
}

const KIND = { glass, stone, villa, mud, shop, shed, mosque, riviera, msh, term }, cache = new Map();
export function facade(kind, v = 0) { const k = kind + v; if (!cache.has(k)) cache.set(k, KIND[kind](v)); return cache.get(k); }
