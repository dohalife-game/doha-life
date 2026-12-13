// Procedural canvas textures (no external image files needed)
import * as THREE from 'three';
import { mulberry32 } from './util.js';

let ANISO = 8;
export function setAnisotropy(a) { ANISO = a; }

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function toTex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = ANISO;
  return t;
}
function pixNoise(ctx, w, h, amt, rng, tint = [1, 1, 1]) {
  const d = ctx.getImageData(0, 0, w, h), a = d.data;
  for (let i = 0; i < a.length; i += 4) {
    const n = (rng() - 0.5) * amt;
    a[i] += n * tint[0]; a[i + 1] += n * tint[1]; a[i + 2] += n * tint[2];
  }
  ctx.putImageData(d, 0, 0);
}
function blotches(x, w, h, n, rng, colors, rmin, rmax) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = colors[Math.floor(rng() * colors.length)];
    x.beginPath();
    const px = rng() * w, py = rng() * h, r = rmin + rng() * (rmax - rmin);
    x.ellipse(px, py, r, r * (0.4 + rng() * 0.8), rng() * 3, 0, Math.PI * 2);
    x.fill();
  }
}

const cache = new Map();
function cached(key, fn) { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); }

// ---- ground textures (texture covers `size` metres) ----
export const asphalt = () => cached('asphalt', () => {
  const c = canvas(1024, 1024), x = c.getContext('2d'), r = mulberry32(11); x.scale(2, 2);
  x.fillStyle = '#68696b'; x.fillRect(0, 0, 512, 512);
  for (let k = 0; k < 9; k++) { x.fillStyle = `rgba(${k % 2 ? 25 : 70},${k % 2 ? 25 : 70},${k % 2 ? 27 : 72},0.1)`; x.fillRect(r() * 440, r() * 440, 30 + r() * 90, 24 + r() * 60); }
  blotches(x, 512, 512, 40, r, ['rgba(40,40,42,0.035)', 'rgba(130,130,130,0.035)', 'rgba(90,80,70,0.03)'], 30, 130);
  x.save(); x.setTransform(1, 0, 0, 1, 0, 0); pixNoise(x, 1024, 1024, 52, r); x.restore();
  x.strokeStyle = 'rgba(20,20,20,0.2)'; x.lineWidth = 0.8;
  for (let i = 0; i < 9; i++) { x.beginPath(); let px = r() * 512, py = r() * 512; x.moveTo(px, py); for (let k = 0; k < 8; k++) { px += (r() - 0.5) * 40; py += (r() - 0.5) * 40; x.lineTo(px, py); } x.stroke(); }
  return toTex(c);
});

// fine desert dust / compacted ground used under the whole city
export const dust = () => cached('dust', () => {
  const c = canvas(1024, 1024), x = c.getContext('2d'), r = mulberry32(41); x.fillStyle = '#bda98a'; x.fillRect(0, 0, 1024, 1024);
  blotches(x, 1024, 1024, 160, r, ['rgba(150,125,90,0.10)', 'rgba(225,205,170,0.12)', 'rgba(120,105,85,0.07)'], 20, 130); for (let k = 0; k < 2600; k++) { const g = 90 + r() * 110; x.fillStyle = `rgba(${g | 0},${g * 0.9 | 0},${g * 0.75 | 0},0.5)`; x.fillRect(r() * 1024, r() * 1024, 1 + r() * 2.4, 1 + r() * 2); } pixNoise(x, 1024, 1024, 26, r, [1, 0.95, 0.8]); return toTex(c);
});
export const hedge = () => cached('hedge', () => { const c = canvas(256, 256), x = c.getContext('2d'), r = mulberry32(31); x.fillStyle = '#26361a'; x.fillRect(0, 0, 256, 256); for (let k = 0; k < 2600; k++) { const g = 50 + r() * 85; x.fillStyle = `rgb(${g * 0.68 | 0},${g | 0},${g * 0.38 | 0})`; x.beginPath(); x.ellipse(r() * 256, r() * 256, 1.6 + r() * 2.4, 3 + r() * 4, r() * 3, 0, 7); x.fill(); } return toTex(c); });
export const kerb = () => cached('kerb', () => { const c = canvas(64, 32), x = c.getContext('2d'); x.fillStyle = '#d9d5cb'; x.fillRect(0, 0, 64, 32); x.fillStyle = '#8f8b82'; x.fillRect(0, 0, 2, 32); x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(0, 26, 64, 6); pixNoise(x, 64, 32, 22, mulberry32(4)); return toTex(c); });
export const dash = () => cached('dash', () => { const c = canvas(16, 128), x = c.getContext('2d'); x.clearRect(0, 0, 16, 128); x.fillStyle = '#f1f1ec'; x.fillRect(0, 0, 16, 46); const t = toTex(c); t.wrapS = THREE.ClampToEdgeWrapping; return t; });
export const zebra = () => cached('zebra', () => { const c = canvas(64, 64), x = c.getContext('2d'); x.clearRect(0, 0, 64, 64); x.fillStyle = '#efefe9'; x.fillRect(6, 0, 34, 64); return toTex(c); });
// tangent-space normal map from the brightness of a painted canvas
export function normalFrom(src, key, strength = 2) {
  return cached('nrm' + key, () => { const w = src.width, h = src.height, d = src.getContext('2d').getImageData(0, 0, w, h).data, c = canvas(w, h), x = c.getContext('2d'), o = x.createImageData(w, h), H = (i, j) => { const k = (((j + h) % h) * w + (i + w) % w) * 4; return (d[k] * 0.4 + d[k + 1] * 0.4 + d[k + 2] * 0.2) / 255; };
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let a = (H(i - 1, j) - H(i + 1, j)) * strength, b = (H(i, j + 1) - H(i, j - 1)) * strength; const l = Math.hypot(a, b, 1), k = (j * w + i) * 4; o.data[k] = (a / l * 0.5 + 0.5) * 255; o.data[k + 1] = (b / l * 0.5 + 0.5) * 255; o.data[k + 2] = (1 / l * 0.5 + 0.5) * 255; o.data[k + 3] = 255; } x.putImageData(o, 0, 0); return toTex(c, false); });
}
const GROUND = { asphalt: () => asphalt(), pavers: () => pavers(), dust: () => dust(), grass: () => grass(), sand: () => sand(), plaza: () => plaza(), concrete: () => concrete(), hedge: () => hedge() };
export const normalOf = k => normalFrom(GROUND[k]().image, k, { asphalt: 2.6, pavers: 2.2, grass: 3, dust: 2, sand: 2, plaza: 1.2, concrete: 2, hedge: 3 }[k]);

export const pavers = () => cached('pavers', () => {
  const c = canvas(512, 512), x = c.getContext('2d'), r = mulberry32(12);
  x.fillStyle = '#8d877c'; x.fillRect(0, 0, 512, 512);
  const bw = 32, bh = 16;
  for (let row = 0; row < 512 / bh; row++) {
    for (let col = -1; col < 512 / bw + 1; col++) {
      const off = (row % 2) * bw / 2;
      const v = r();
      const base = v < 0.12 ? [172, 152, 134] : v < 0.26 ? [160, 157, 150] : [184, 176, 161];
      const k = 0.92 + r() * 0.13;
      x.fillStyle = `rgb(${base[0] * k | 0},${base[1] * k | 0},${base[2] * k | 0})`;
      x.fillRect(col * bw + off + 1, row * bh + 1, bw - 2, bh - 2);
    }
  }
  pixNoise(x, 512, 512, 18, r);
  return toTex(c);
});

export const plaza = () => cached('plaza', () => {
  const c = canvas(512, 512), x = c.getContext('2d'), r = mulberry32(13);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const k = 0.92 + r() * 0.1;
    x.fillStyle = `rgb(${226 * k | 0},${214 * k | 0},${192 * k | 0})`;
    x.fillRect(i * 128, j * 128, 128, 128);
  }
  x.strokeStyle = 'rgba(120,105,85,0.55)'; x.lineWidth = 2;
  for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, 512); x.stroke(); x.beginPath(); x.moveTo(0, i * 128); x.lineTo(512, i * 128); x.stroke(); }
  // marble veins
  x.strokeStyle = 'rgba(170,150,130,0.25)'; x.lineWidth = 1;
  for (let i = 0; i < 30; i++) { x.beginPath(); let px = r() * 512, py = r() * 512; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (r() - 0.5) * 50; py += (r() - 0.5) * 50; x.lineTo(px, py); } x.stroke(); }
  pixNoise(x, 512, 512, 10, r);
  return toTex(c);
});

export const sand = () => cached('sand', () => {
  const c = canvas(512, 512), x = c.getContext('2d'), r = mulberry32(14);
  x.fillStyle = '#d6b483'; x.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) { x.fillStyle = `rgba(160,120,70,${0.04 + 0.04 * Math.sin(y * 0.15 + Math.sin(y * 0.03) * 3)})`; x.fillRect(0, y, 512, 2); }
  blotches(x, 512, 512, 60, r, ['rgba(200,160,110,0.15)', 'rgba(235,205,160,0.15)'], 20, 80);
  pixNoise(x, 512, 512, 30, r, [1, 0.9, 0.7]);
  return toTex(c);
});

export const grass = () => cached('grass', () => {
  const c = canvas(512, 512), x = c.getContext('2d'), r = mulberry32(15);
  x.fillStyle = '#5d6d3c'; x.fillRect(0, 0, 512, 512);
  blotches(x, 512, 512, 120, r, ['rgba(84,104,48,0.3)', 'rgba(52,72,32,0.25)', 'rgba(124,128,70,0.22)'], 6, 40);
  for (let i = 0; i < 9000; i++) { x.fillStyle = r() < 0.5 ? 'rgba(122,142,74,0.35)' : 'rgba(36,52,20,0.32)'; x.fillRect(r() * 512, r() * 512, 1, 3); }
  pixNoise(x, 512, 512, 20, r, [0.6, 1, 0.4]);
  return toTex(c);
});

export const concrete = () => cached('concrete', () => {
  const c = canvas(256, 256), x = c.getContext('2d'), r = mulberry32(16);
  x.fillStyle = '#b8b3aa'; x.fillRect(0, 0, 256, 256);
  blotches(x, 256, 256, 40, r, ['rgba(90,85,80,0.08)', 'rgba(255,255,255,0.06)'], 8, 40);
  pixNoise(x, 256, 256, 22, r);
  return toTex(c);
});

export const wood = () => cached('wood', () => {
  const c = canvas(256, 256), x = c.getContext('2d'), r = mulberry32(17);
  x.fillStyle = '#7a4f2c'; x.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) { x.fillStyle = `rgba(40,20,5,${0.1 + 0.12 * Math.abs(Math.sin(y * 0.4 + Math.sin(y * 0.05) * 4))})`; x.fillRect(0, y, 256, 1); }
  pixNoise(x, 256, 256, 16, r);
  return toTex(c);
});

export const carpet = () => cached('carpet', () => {
  const c = canvas(512, 512), x = c.getContext('2d'), r = mulberry32(18);
  x.fillStyle = '#7d1420'; x.fillRect(0, 0, 512, 512);
  // prayer rows: arches
  for (let i = 0; i < 4; i++) {
    const cx = i * 128 + 64;
    x.strokeStyle = '#d8b25a'; x.lineWidth = 5;
    x.beginPath(); x.moveTo(cx - 48, 500); x.lineTo(cx - 48, 140); x.quadraticCurveTo(cx - 48, 40, cx, 20); x.quadraticCurveTo(cx + 48, 40, cx + 48, 140); x.lineTo(cx + 48, 500); x.stroke();
    x.fillStyle = '#16405a'; x.beginPath(); x.arc(cx, 260, 22, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(230,200,120,0.5)'; x.lineWidth = 2; x.strokeRect(cx - 38, 160, 76, 320);
  }
  pixNoise(x, 512, 512, 14, r);
  return toTex(c);
});

export const tiles = () => cached('tiles', () => {
  const c = canvas(256, 256), x = c.getContext('2d'), r = mulberry32(19);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const k = 0.93 + r() * 0.07; x.fillStyle = `rgb(${236 * k | 0},${232 * k | 0},${224 * k | 0})`; x.fillRect(i * 64, j * 64, 64, 64); }
  x.strokeStyle = '#a9a29a'; x.lineWidth = 1.5;
  for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, 256); x.stroke(); x.beginPath(); x.moveTo(0, i * 64); x.lineTo(256, i * 64); x.stroke(); }
  return toTex(c);
});

// Geometric Islamic 8-point star pattern
export const islamicPattern = (fg = '#c9a24a', bg = '#f2ece0', key = 'a') => cached('islamic' + key, () => {
  const c = canvas(512, 512), x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, 512, 512);
  x.strokeStyle = fg; x.lineWidth = 5;
  const s = 128;
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
    const cx = i * s, cy = j * s;
    for (let k = 0; k < 2; k++) {
      x.save(); x.translate(cx, cy); x.rotate(k * Math.PI / 4);
      x.strokeRect(-40, -40, 80, 80); x.restore();
    }
    x.beginPath(); x.arc(cx, cy, 16, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.moveTo(cx + 40 * 1.3, cy); x.lineTo(cx + s - 40 * 1.3, cy); x.stroke();
    x.beginPath(); x.moveTo(cx, cy + 40 * 1.3); x.lineTo(cx, cy + s - 40 * 1.3); x.stroke();
  }
  return toTex(c);
});

// Text sign texture (English + Arabic)
export function signTexture(en, ar, bg = '#0f3b5a', fg = '#ffffff', w = 1024, h = 256) {
  const c = canvas(w, h), x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 6; x.strokeRect(8, 8, w - 16, h - 16);
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (ar) {
    x.font = `bold ${h * 0.34}px "Segoe UI", Tahoma, Arial`; x.fillText(ar, w / 2, h * 0.33);
    x.font = `600 ${h * 0.24}px "Segoe UI", Arial`; x.fillText(en, w / 2, h * 0.73);
  } else {
    x.font = `bold ${h * 0.42}px "Segoe UI", Arial`; x.fillText(en, w / 2, h / 2);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO;
  return t;
}

// Normal map for water ripples
export const waterNormals = () => cached('waternormal', () => {
  const S = 256, c = canvas(S, S), x = c.getContext('2d');
  const img = x.createImageData(S, S), a = img.data;
  const rw = mulberry32(77), wv = Array.from({ length: 34 }, (_, k) => { const f = 2 + Math.floor(k * 0.62), a = 0.55 + (rw() - 0.5) * 2.5; return [Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), rw() * 6.28, 1 / (1 + f * 0.85)]; });
  const hgt = (i, j) => { let h = 0; for (const [a, b, p, s] of wv) h += Math.sin((i * a + j * b) * Math.PI * 2 / S + p) * s; return h; };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const dx = hgt(i + 1, j) - hgt(i - 1, j), dz = hgt(i, j + 1) - hgt(i, j - 1);
    let nx = -dx * 2, ny = -dz * 2, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const p = (j * S + i) * 4;
    a[p] = (nx * 0.5 + 0.5) * 255; a[p + 1] = (ny * 0.5 + 0.5) * 255; a[p + 2] = (nz * 0.5 + 0.5) * 255; a[p + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return toTex(c, false);
});

export const roofTex = () => cached('roof', () => {
  const c = canvas(256, 256), x = c.getContext('2d'), r = mulberry32(21);
  x.fillStyle = '#a9a59d'; x.fillRect(0, 0, 256, 256);
  blotches(x, 256, 256, 30, r, ['rgba(70,65,60,0.12)', 'rgba(255,255,255,0.08)'], 10, 50);
  x.strokeStyle = 'rgba(60,60,60,0.25)'; x.lineWidth = 1;
  for (let i = 0; i < 256; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); }
  pixNoise(x, 256, 256, 18, r);
  return toTex(c);
});

export const stadiumSkin = () => cached('stadium', () => {
  const c = canvas(512, 256), x = c.getContext('2d');
  x.fillStyle = '#b8862e'; x.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 16; i++) for (let j = 0; j < 8; j++) {
    const cx = i * 32 + (j % 2) * 16, cy = j * 32 + 16;
    x.fillStyle = '#2a1d0c';
    x.beginPath(); x.moveTo(cx, cy - 12); x.lineTo(cx + 9, cy + 10); x.lineTo(cx - 9, cy + 10); x.fill();
    x.fillStyle = '#e3b65a'; x.beginPath(); x.arc(cx, cy + 2, 3, 0, Math.PI * 2); x.fill();
  }
  const t = toTex(c); return t;
});

// ---- finishes inside homes (neutral colours, tinted by the material) ----
// wide planks with staggered joints; covers 2 x 2 m
export const planks = () => cached('planks', () => {
  const c = canvas(1024, 1024), x = c.getContext('2d'), r = mulberry32(41), n = 12, h = 1024 / n;
  for (let i = 0; i < n; i++) {
    let o = -r() * 700; while (o < 1024) {
      const w = 520 + r() * 260, l = 178 + r() * 46; x.fillStyle = `rgb(${l},${l * 0.985},${l * 0.96})`; x.fillRect(o, i * h, w, h); x.save(); x.beginPath(); x.rect(o, i * h, w, h); x.clip();
      for (let k = 0; k < 26; k++) { const y = i * h + r() * h, a = r() * 5, p = 0.004 + r() * 0.008; x.strokeStyle = `rgba(${k % 3 ? 70 : 235},${k % 3 ? 55 : 225},${k % 3 ? 40 : 210},${0.05 + r() * 0.1})`; x.lineWidth = 0.6 + r() * 1.8; x.beginPath(); for (let u = 0; u <= w; u += 26) x.lineTo(o + u, y + Math.sin(u * p + a) * (2 + a)); x.stroke(); }
      if (r() < 0.35) { const u = o + r() * w, v = i * h + h * (0.25 + r() * 0.5); for (let k = 6; k > 0; k--) { x.strokeStyle = 'rgba(70,50,35,.14)'; x.lineWidth = 1.4; x.beginPath(); x.ellipse(u, v, k * 5, k * 2.2, 0, 0, 7); x.stroke(); } }
      x.restore(); x.fillStyle = 'rgba(30,20,12,.55)'; x.fillRect(o + w - 1.5, i * h, 2, h); o += w;
    }
    x.fillStyle = 'rgba(30,20,12,.5)'; x.fillRect(0, i * h, 1024, 2);
  }
  pixNoise(x, 1024, 1024, 10, r); return toTex(c);
});
// polished stone slabs with veins; covers 2 x 2 m (four slabs)
export const slabs = () => cached('slabs', () => {
  const c = canvas(1024, 1024), x = c.getContext('2d'), r = mulberry32(57); x.fillStyle = '#e9e7e3'; x.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 4; i++) { const ox = (i % 2) * 512, oy = (i >> 1) * 512; x.save(); x.beginPath(); x.rect(ox, oy, 512, 512); x.clip(); x.fillStyle = `rgba(${200 + r() * 40},${200 + r() * 36},${196 + r() * 34},.5)`; x.fillRect(ox, oy, 512, 512);
    for (let k = 0; k < 46; k++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(${k % 2 ? 255 : 188},${k % 2 ? 255 : 188},${k % 2 ? 255 : 192},.16)`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.save(); x.translate(ox + r() * 512, oy + r() * 512); x.scale(50 + r() * 110, 40 + r() * 80); x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore(); }
    for (let k = 0; k < 9; k++) { let u = ox + r() * 512, v = oy - 20, a = 0.7 + r() * 0.9; x.strokeStyle = `rgba(120,118,122,${0.1 + r() * 0.2})`; x.lineWidth = 0.7 + r() * 2; x.beginPath(); x.moveTo(u, v); for (let s = 0; s < 40; s++) { a += (r() - 0.5) * 0.5; u += Math.cos(a) * 18; v += Math.abs(Math.sin(a)) * 18 + 2; x.lineTo(u, v); } x.stroke(); }
    x.restore(); }
  x.fillStyle = 'rgba(120,116,110,.5)'; for (const k of [0, 512]) { x.fillRect(k, 0, 2, 1024); x.fillRect(0, k, 1024, 2); } pixNoise(x, 1024, 1024, 6, r); return toTex(c);
});
// painted plaster: almost even, only a fine grain
export const plaster = () => cached('plaster', () => { const c = canvas(512, 512), x = c.getContext('2d'), r = mulberry32(63); x.fillStyle = '#f4f4f3'; x.fillRect(0, 0, 512, 512); blotches(x, 512, 512, 60, r, ['rgba(255,255,255,.06)', 'rgba(205,205,205,.05)'], 30, 90); pixNoise(x, 512, 512, 11, r); return toTex(c); });
// looped carpet
export const pile = () => cached('pile', () => { const c = canvas(512, 512), x = c.getContext('2d'), r = mulberry32(71); x.fillStyle = '#dcdcdc'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) { const l = 190 + r() * 60; x.fillStyle = `rgb(${l},${l},${l})`; x.beginPath(); x.ellipse(i * 8 + 4 + (j % 2) * 4, j * 8 + 4, 4.4, 3.2, r(), 0, 7); x.fill(); } return toTex(c); });
// price board of the fuel stations
export const priceBoard = () => cached('priceboard', () => { const c = canvas(256, 768), x = c.getContext('2d'); x.fillStyle = '#0f6b4a'; x.fillRect(0, 0, 256, 768); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '800 46px Segoe UI, Arial'; x.fillText('SIDRA', 128, 70); x.font = '700 40px Segoe UI, Arial'; x.fillText('سدرة', 128, 122); [['Premium 91', '1.95', '#1f8f5f'], ['Super 95', '2.05', '#c03a2b'], ['Diesel', '2.05', '#333a42'], ['Car wash', '25', '#2b6cb0']].forEach(([n, p, f], k) => { const y = 150 + k * 152; x.fillStyle = '#f5f6f3'; x.fillRect(10, y, 236, 142); x.fillStyle = f; x.fillRect(10, y, 236, 46); x.fillStyle = '#fff'; x.font = '700 28px Segoe UI, Arial'; x.fillText(n, 128, y + 33); x.fillStyle = '#12161b'; x.font = '800 70px Segoe UI, Arial'; x.fillText(p, 128, y + 117); }); return toTex(c); });
