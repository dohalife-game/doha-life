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
  for (let k = 0; k < 9; k++) { x.fillStyle = `rgba(${k % 2 ? 25 : 70},${k % 2 ? 25 : 70},${k % 2 ? 27 : 72},0.16)`; x.fillRect(r() * 440, r() * 440, 30 + r() * 90, 24 + r() * 60); }
  blotches(x, 512, 512, 40, r, ['rgba(40,40,42,0.035)', 'rgba(130,130,130,0.035)', 'rgba(90,80,70,0.03)'], 30, 130);
  x.save(); x.setTransform(1, 0, 0, 1, 0, 0); pixNoise(x, 1024, 1024, 52, r); x.restore();
  x.strokeStyle = 'rgba(15,15,15,0.45)'; x.lineWidth = 0.9;
  for (let i = 0; i < 9; i++) { x.beginPath(); let px = r() * 512, py = r() * 512; x.moveTo(px, py); for (let k = 0; k < 8; k++) { px += (r() - 0.5) * 40; py += (r() - 0.5) * 40; x.lineTo(px, py); } x.stroke(); }
  return toTex(c);
});

// fine desert dust / compacted ground used under the whole city
export const dust = () => cached('dust', () => {
  const c = canvas(1024, 1024), x = c.getContext('2d'), r = mulberry32(41); x.fillStyle = '#c9b08a'; x.fillRect(0, 0, 1024, 1024);
  blotches(x, 1024, 1024, 160, r, ['rgba(150,125,90,0.10)', 'rgba(225,205,170,0.12)', 'rgba(120,105,85,0.07)'], 20, 130); for (let k = 0; k < 2600; k++) { const g = 90 + r() * 110; x.fillStyle = `rgba(${g | 0},${g * 0.9 | 0},${g * 0.75 | 0},0.5)`; x.fillRect(r() * 1024, r() * 1024, 1 + r() * 2.4, 1 + r() * 2); } pixNoise(x, 1024, 1024, 26, r, [1, 0.95, 0.8]); return toTex(c);
});
export const kerb = () => cached('kerb', () => { const c = canvas(64, 32), x = c.getContext('2d'); x.fillStyle = '#d9d5cb'; x.fillRect(0, 0, 64, 32); x.fillStyle = '#8f8b82'; x.fillRect(0, 0, 2, 32); x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(0, 26, 64, 6); pixNoise(x, 64, 32, 22, mulberry32(4)); return toTex(c); });
export const dash = () => cached('dash', () => { const c = canvas(16, 128), x = c.getContext('2d'); x.clearRect(0, 0, 16, 128); x.fillStyle = '#f1f1ec'; x.fillRect(0, 0, 16, 46); const t = toTex(c); t.wrapS = THREE.ClampToEdgeWrapping; return t; });
export const zebra = () => cached('zebra', () => { const c = canvas(64, 64), x = c.getContext('2d'); x.clearRect(0, 0, 64, 64); x.fillStyle = '#efefe9'; x.fillRect(6, 0, 34, 64); return toTex(c); });
// tangent-space normal map from the brightness of a painted canvas
export function normalFrom(src, key, strength = 2) {
  return cached('nrm' + key, () => { const w = src.width, h = src.height, d = src.getContext('2d').getImageData(0, 0, w, h).data, c = canvas(w, h), x = c.getContext('2d'), o = x.createImageData(w, h), H = (i, j) => { const k = (((j + h) % h) * w + (i + w) % w) * 4; return (d[k] * 0.4 + d[k + 1] * 0.4 + d[k + 2] * 0.2) / 255; };
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let a = (H(i - 1, j) - H(i + 1, j)) * strength, b = (H(i, j + 1) - H(i, j - 1)) * strength; const l = Math.hypot(a, b, 1), k = (j * w + i) * 4; o.data[k] = (a / l * 0.5 + 0.5) * 255; o.data[k + 1] = (b / l * 0.5 + 0.5) * 255; o.data[k + 2] = (1 / l * 0.5 + 0.5) * 255; o.data[k + 3] = 255; } x.putImageData(o, 0, 0); return toTex(c, false); });
}
const GROUND = { asphalt: () => asphalt(), pavers: () => pavers(), dust: () => dust(), grass: () => grass(), sand: () => sand(), plaza: () => plaza(), concrete: () => concrete() };
export const normalOf = k => normalFrom(GROUND[k]().image, k, { asphalt: 2.6, pavers: 2.2, grass: 3, dust: 2, sand: 2, plaza: 1.2, concrete: 2 }[k]);

export const pavers = () => cached('pavers', () => {
  const c = canvas(512, 512), x = c.getContext('2d'), r = mulberry32(12);
  x.fillStyle = '#8f8a82'; x.fillRect(0, 0, 512, 512);
  const bw = 32, bh = 16;
  for (let row = 0; row < 512 / bh; row++) {
    for (let col = -1; col < 512 / bw + 1; col++) {
      const off = (row % 2) * bw / 2;
      const v = r();
      const base = v < 0.15 ? [176, 140, 118] : v < 0.3 ? [150, 150, 146] : [196, 186, 168];
      const k = 0.88 + r() * 0.2;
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
  x.fillStyle = '#68803f'; x.fillRect(0, 0, 512, 512);
  blotches(x, 512, 512, 120, r, ['rgba(80,120,40,0.3)', 'rgba(40,80,20,0.25)', 'rgba(110,140,60,0.2)'], 6, 40);
  for (let i = 0; i < 9000; i++) { x.fillStyle = r() < 0.5 ? 'rgba(120,170,60,0.35)' : 'rgba(30,60,15,0.3)'; x.fillRect(r() * 512, r() * 512, 1, 3); }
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

// ---- facades: each returns {map, emissive, tileW, tileH} where the texture covers tileW x tileH metres ----
const facadeCache = new Map();
export function facade(kind, variant = 0) {
  const key = kind + variant;
  if (facadeCache.has(key)) return facadeCache.get(key);
  let f;
  if (kind === 'glass') f = glassFacade(variant);
  else if (kind === 'stone') f = stoneFacade(variant);
  else if (kind === 'villa') f = villaFacade(variant);
  else if (kind === 'mud') f = mudFacade(variant);
  else if (kind === 'shop') f = shopFacade(variant);
  else if (kind === 'mosque') f = mosqueFacade(variant);
  else if (kind === 'shed') f = shedFacade(variant);
  facadeCache.set(key, f);
  return f;
}

function glassFacade(v) {
  const palettes = [
    ['#5d7f99', '#a9c4d6', '#2f4255'], ['#4c7e86', '#9fd0cf', '#26484c'], ['#6f7b86', '#c9d2d8', '#3b444c'],
    ['#30506e', '#7fa3c2', '#1b2d40'], ['#8a7a5c', '#d8c7a0', '#4b4030'], ['#567067', '#b3cbbf', '#2c3d37'],
  ];
  const p = palettes[v % palettes.length];
  const bays = 4, floors = 8, W = 256, H = 512, bw = W / bays, fh = H / floors;
  const c = canvas(W, H), x = c.getContext('2d'), r = mulberry32(100 + v);
  const e = canvas(W, H), ex = e.getContext('2d');
  ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, p[1]); g.addColorStop(0.5, p[0]); g.addColorStop(1, p[1]);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let f = 0; f < floors; f++) for (let b = 0; b < bays; b++) {
    const px = b * bw, py = f * fh;
    x.fillStyle = `rgba(255,255,255,${r() * 0.12})`; x.fillRect(px, py, bw, fh);
    x.fillStyle = `rgba(0,0,0,${r() * 0.12})`; x.fillRect(px, py, bw, fh);
    // spandrel
    x.fillStyle = p[2]; x.globalAlpha = 0.85; x.fillRect(px, py + fh * 0.82, bw, fh * 0.18); x.globalAlpha = 1;
    if (r() < 0.38) {
      const warm = r() < 0.7;
      const k = 0.5 + r() * 0.5;
      ex.fillStyle = warm ? `rgba(255,${200 + r() * 30 | 0},${130 + r() * 40 | 0},${k})` : `rgba(200,225,255,${k})`;
      ex.fillRect(px + 3, py + 3, bw - 6, fh * 0.78 - 3);
      if (r() < 0.5) { ex.fillStyle = 'rgba(0,0,0,0.5)'; ex.fillRect(px + 3, py + 3, bw - 6, (fh * 0.78) * r() * 0.6); }
    }
  }
  x.fillStyle = 'rgba(210,215,220,0.9)';
  for (let b = 0; b <= bays; b++) x.fillRect(b * bw - 1.5, 0, 3, H);
  for (let f = 0; f <= floors; f++) x.fillRect(0, f * fh - 1.5, W, 3);
  return { map: toTex(c), emissive: toTex(e), tileW: bays * 3, tileH: floors * 3.8 };
}

function stoneFacade(v) {
  const walls = ['#e3d4b8', '#efe9de', '#d9c7a6', '#cdbfa8', '#e8dcc4', '#c8b496', '#f1ebe1'];
  const wall = walls[v % walls.length];
  const bays = 4, floors = 4, W = 512, H = 512, bw = W / bays, fh = H / floors;
  const c = canvas(W, H), x = c.getContext('2d'), r = mulberry32(200 + v);
  const e = canvas(W, H), ex = e.getContext('2d'); ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
  x.fillStyle = wall; x.fillRect(0, 0, W, H);
  pixNoise(x, W, H, 14, r);
  const mash = v % 3 === 1;
  for (let f = 0; f < floors; f++) {
    x.fillStyle = 'rgba(0,0,0,0.06)'; x.fillRect(0, f * fh + fh - 6, W, 6);
    for (let b = 0; b < bays; b++) {
      const wx = b * bw + bw * 0.22, wy = f * fh + fh * 0.2, ww = bw * 0.56, wh = fh * 0.58;
      x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(wx - 6, wy - 6, ww + 12, wh + 14);
      x.fillStyle = '#f7f3ea'; x.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
      const g = x.createLinearGradient(wx, wy, wx + ww, wy + wh); g.addColorStop(0, '#5a7a90'); g.addColorStop(1, '#22323f');
      x.fillStyle = g; x.fillRect(wx, wy, ww, wh);
      x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(wx, wy, ww * 0.4, wh);
      x.fillStyle = '#ddd'; x.fillRect(wx + ww / 2 - 1.5, wy, 3, wh);
      if (mash && (b + f) % 2 === 0) {
        x.fillStyle = '#6b4526'; x.fillRect(wx, wy, ww, wh);
        x.strokeStyle = '#3e2714'; x.lineWidth = 2;
        for (let k = 0; k < ww; k += 8) { x.beginPath(); x.moveTo(wx + k, wy); x.lineTo(wx + k, wy + wh); x.stroke(); }
        for (let k = 0; k < wh; k += 8) { x.beginPath(); x.moveTo(wx, wy + k); x.lineTo(wx + ww, wy + k); x.stroke(); }
      }
      if (r() < 0.42) { const k = 0.55 + r() * 0.45; ex.fillStyle = `rgba(255,${190 + r() * 40 | 0},${110 + r() * 50 | 0},${k})`; ex.fillRect(wx, wy, ww, wh); }
    }
  }
  return { map: toTex(c), emissive: toTex(e), tileW: bays * 3.6, tileH: floors * 3.4 };
}

function villaFacade(v) {
  const walls = ['#f2ead9', '#ede0c6', '#e6d3b0', '#f5f1e8', '#e9dccb'];
  const wall = walls[v % walls.length];
  const bays = 3, floors = 2, W = 384, H = 256, bw = W / bays, fh = H / floors;
  const c = canvas(W, H), x = c.getContext('2d'), r = mulberry32(300 + v);
  const e = canvas(W, H), ex = e.getContext('2d'); ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
  x.fillStyle = wall; x.fillRect(0, 0, W, H); pixNoise(x, W, H, 12, r);
  for (let f = 0; f < floors; f++) for (let b = 0; b < bays; b++) {
    const wx = b * bw + bw * 0.28, wy = f * fh + fh * 0.22, ww = bw * 0.44, wh = fh * 0.58;
    x.fillStyle = 'rgba(120,100,70,0.35)';
    x.beginPath(); x.moveTo(wx - 6, wy + wh + 6); x.lineTo(wx - 6, wy + 10); x.quadraticCurveTo(wx + ww / 2, wy - 22, wx + ww + 6, wy + 10); x.lineTo(wx + ww + 6, wy + wh + 6); x.fill();
    const g = x.createLinearGradient(wx, wy, wx, wy + wh); g.addColorStop(0, '#47697f'); g.addColorStop(1, '#1d2a33');
    x.fillStyle = g;
    x.beginPath(); x.moveTo(wx, wy + wh); x.lineTo(wx, wy + 12); x.quadraticCurveTo(wx + ww / 2, wy - 14, wx + ww, wy + 12); x.lineTo(wx + ww, wy + wh); x.fill();
    x.fillStyle = '#5b3a22'; x.fillRect(wx - 3, wy + wh, ww + 6, 4);
    if (r() < 0.45) { ex.fillStyle = `rgba(255,205,140,${0.6 + r() * 0.4})`; ex.fillRect(wx, wy + 6, ww, wh - 6); }
  }
  x.fillStyle = 'rgba(0,0,0,0.08)'; x.fillRect(0, fh - 5, W, 5);
  return { map: toTex(c), emissive: toTex(e), tileW: bays * 4, tileH: floors * 3.6 };
}

function mudFacade(v) {
  const walls = ['#c9a679', '#bf9a6c', '#d2b48a'];
  const bays = 3, floors = 2, W = 384, H = 256, bw = W / bays, fh = H / floors;
  const c = canvas(W, H), x = c.getContext('2d'), r = mulberry32(400 + v);
  const e = canvas(W, H), ex = e.getContext('2d'); ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
  x.fillStyle = walls[v % 3]; x.fillRect(0, 0, W, H);
  blotches(x, W, H, 50, r, ['rgba(150,110,70,0.18)', 'rgba(230,200,160,0.15)'], 6, 30);
  pixNoise(x, W, H, 26, r, [1, 0.85, 0.65]);
  for (let f = 0; f < floors; f++) for (let b = 0; b < bays; b++) {
    const wx = b * bw + bw * 0.35, wy = f * fh + fh * 0.3, ww = bw * 0.3, wh = fh * 0.45;
    if (f === 0 && b === 1) {
      // shop door with wooden doors
      x.fillStyle = '#4e2f17'; x.fillRect(b * bw + bw * 0.2, fh * 0.15, bw * 0.6, fh * 0.85);
      x.fillStyle = '#7a4b25'; x.fillRect(b * bw + bw * 0.23, fh * 0.18, bw * 0.26, fh * 0.82); x.fillRect(b * bw + bw * 0.51, fh * 0.18, bw * 0.26, fh * 0.82);
      ex.fillStyle = 'rgba(255,170,80,0.7)'; ex.fillRect(b * bw + bw * 0.2, fh * 0.15, bw * 0.6, fh * 0.1);
      continue;
    }
    x.fillStyle = '#3b2412'; x.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
    x.fillStyle = '#6d4425'; x.fillRect(wx, wy, ww, wh);
    x.strokeStyle = '#2b190b'; x.lineWidth = 2; for (let k = 4; k < ww; k += 6) { x.beginPath(); x.moveTo(wx + k, wy); x.lineTo(wx + k, wy + wh); x.stroke(); }
    if (r() < 0.4) { ex.fillStyle = `rgba(255,170,90,${0.4 + r() * 0.4})`; ex.fillRect(wx, wy, ww, wh); }
  }
  return { map: toTex(c), emissive: toTex(e), tileW: bays * 3.4, tileH: floors * 3.2 };
}

function shopFacade(v) {
  const signCols = ['#8c1d2b', '#1d5c8c', '#2b7a3d', '#b5832a', '#5a2b7a', '#1f6b6b', '#b8452a'];
  const bays = 4, W = 512, H = 128, bw = W / bays;
  const c = canvas(W, H), x = c.getContext('2d'), r = mulberry32(500 + v);
  const e = canvas(W, H), ex = e.getContext('2d'); ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
  x.fillStyle = '#d8d2c6'; x.fillRect(0, 0, W, H);
  for (let b = 0; b < bays; b++) {
    const px = b * bw;
    const sc = signCols[Math.floor(r() * signCols.length)];
    x.fillStyle = sc; x.fillRect(px + 4, 6, bw - 8, 22);
    x.fillStyle = 'rgba(255,255,255,0.85)'; for (let k = 0; k < 5; k++) x.fillRect(px + 14 + k * 20, 13, 12, 8);
    ex.fillStyle = 'rgba(255,255,255,0.55)'; ex.fillRect(px + 4, 6, bw - 8, 22);
    const g = x.createLinearGradient(0, 32, 0, H); g.addColorStop(0, '#30444f'); g.addColorStop(1, '#5d7380');
    x.fillStyle = g; x.fillRect(px + 6, 34, bw - 12, H - 34);
    x.fillStyle = 'rgba(240,230,210,0.5)'; x.fillRect(px + 10, 70, bw - 20, 4);
    x.fillStyle = '#222'; x.fillRect(px + bw / 2 - 1, 34, 2, H - 34);
    ex.fillStyle = `rgba(255,225,170,${0.45 + r() * 0.4})`; ex.fillRect(px + 6, 34, bw - 12, H - 34);
  }
  return { map: toTex(c), emissive: toTex(e), tileW: bays * 5, tileH: 4.5 };
}

function shedFacade(v) { // corrugated cladding with roller doors and high windows
  const W = 512, H = 256, c = canvas(W, H), x = c.getContext('2d'), r = mulberry32(700 + v), e = canvas(W, H), ex = e.getContext('2d'); ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
  x.fillStyle = ['#cfd0cc', '#d9cdb6'][v % 2]; x.fillRect(0, 0, W, H); for (let k = 0; k < W; k += 8) { x.fillStyle = 'rgba(0,0,0,0.10)'; x.fillRect(k, 0, 3, H); x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(k + 4, 0, 2, H); } blotches(x, W, H, 26, r, ['rgba(110,80,50,0.10)', 'rgba(60,60,60,0.06)'], 8, 46);
  for (let b = 0; b < 2; b++) { const px = b * 256 + 44; x.fillStyle = ['#7c8a92', '#8a6b4c', '#4f6b7c'][Math.floor(r() * 3)]; x.fillRect(px, 96, 120, 160); for (let k = 96; k < 256; k += 9) { x.fillStyle = 'rgba(0,0,0,0.2)'; x.fillRect(px, k, 120, 2); } x.fillStyle = '#34424b'; x.fillRect(px + 140, 40, 46, 26); ex.fillStyle = 'rgba(255,230,180,0.6)'; if (r() < 0.6) ex.fillRect(px + 140, 40, 46, 26); } x.fillStyle = 'rgba(80,60,40,0.16)'; x.fillRect(0, H - 14, W, 14);
  return { map: toTex(c), emissive: toTex(e), tileW: 14, tileH: 7 };
}

function mosqueFacade(v) {
  const W = 256, H = 256;
  const c = canvas(W, H), x = c.getContext('2d'), r = mulberry32(600 + v);
  const e = canvas(W, H), ex = e.getContext('2d'); ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
  x.fillStyle = ['#f4efe4', '#e9dcc2', '#efe6d6'][v % 3]; x.fillRect(0, 0, W, H); pixNoise(x, W, H, 10, r);
  const wx = 78, wy = 40, ww = 100, wh = 190;
  x.fillStyle = '#b89a62';
  x.beginPath(); x.moveTo(wx - 10, wy + wh + 6); x.lineTo(wx - 10, wy + 40); x.quadraticCurveTo(wx + ww / 2, wy - 50, wx + ww + 10, wy + 40); x.lineTo(wx + ww + 10, wy + wh + 6); x.fill();
  x.fillStyle = '#2c4b5c';
  x.beginPath(); x.moveTo(wx, wy + wh); x.lineTo(wx, wy + 44); x.quadraticCurveTo(wx + ww / 2, wy - 30, wx + ww, wy + 44); x.lineTo(wx + ww, wy + wh); x.fill();
  x.strokeStyle = 'rgba(220,200,140,0.8)'; x.lineWidth = 2;
  for (let k = 0; k < 6; k++) { x.beginPath(); x.arc(wx + ww / 2, wy + 110, 12 + k * 8, 0, Math.PI * 2); x.stroke(); }
  ex.fillStyle = 'rgba(255,215,140,0.85)';
  ex.beginPath(); ex.moveTo(wx, wy + wh); ex.lineTo(wx, wy + 44); ex.quadraticCurveTo(wx + ww / 2, wy - 30, wx + ww, wy + 44); ex.lineTo(wx + ww, wy + wh); ex.fill();
  return { map: toTex(c), emissive: toTex(e), tileW: 6, tileH: 7 };
}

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
