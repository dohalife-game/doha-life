// Big public places, built inside: mosques with a painted dome on a drum of lit windows, arcades of columns and
// arches, a mihrab and a wooden minbar, wudu taps, a women's section behind mashrabiya screens and cold water;
// malls with a skylit promenade, a pearl fountain, palm planters and a dozen working shops, a food court, a prayer
// room and jobs; supermarkets with aisles, fridges, fresh fruit, checkouts and a cart corral, where you push a cart
// and put products in it (js/cart.js). Everything is merged per material, so a big room stays few draw calls.
import * as THREE from 'three';
import * as T from './textures.js';
import { ITEMS } from './economy.js';
import { fmtQAR } from './util.js';
import { propMesh } from './npcs.js';

const std = o => new THREE.MeshStandardMaterial(o), PI = Math.PI;
export const grand = p => (p.w || 0) >= 45 || /grand|imam abdul wahhab|education city|fanar/i.test(p.name || '');
export function roomSize(poi, SIZES) {
  const t = poi.type;
  if (t === 'mosque') return grand(poi) ? [76, 60, 20] : [52, 42, 15];
  if (t === 'mall') return [124, 72, 14];
  if (t === 'grocery') return (poi.w || 0) >= 18 ? [34, 26, 5.2] : [28, 22, 5];
  return SIZES[t];
}

const rpt = (t, u, v = u) => { const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(u, v); c.needsUpdate = true; return c; };
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
let MSH; const mashrabiya = () => MSH ||= canvasTex(128, 128, x => { x.clearRect(0, 0, 128, 128); x.strokeStyle = '#6b4a2a'; x.lineWidth = 12; x.strokeRect(0, 0, 128, 128); x.beginPath(); x.moveTo(64, 0); x.lineTo(64, 128); x.moveTo(0, 64); x.lineTo(128, 64); x.stroke(); x.lineWidth = 9; for (const [a, b] of [[64, 64], [0, 0], [128, 0], [0, 128], [128, 128]]) { x.beginPath(); x.arc(a, b, 30, 0, 7); x.stroke(); } });

function mats(I) {
  const M = I.mats, day = I.G.env?.day ?? 1, set = (k, f) => M[k] ||= f();
  set('saff', () => std({ color: 0xd8c07e, roughness: 0.8 }));
  set('dome', () => std({ map: rpt(T.islamicPattern('#e0bf67', '#1d4a63', 'dome'), 14, 4), roughness: 0.75, side: THREE.BackSide }));
  set('drum', () => { const t = rpt(T.islamicPattern('#f0d68a', '#2a5f7a', 'drum'), 18, 1.5); return std({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.6, roughness: 0.6, side: THREE.DoubleSide }); });
  set('niche', () => std({ map: rpt(T.islamicPattern('#e3c26a', '#16463a', 'niche'), 0.9), roughness: 0.5 }));
  set('mframe', () => std({ map: rpt(T.islamicPattern('#7a5a22', '#e9d7a8', 'mframe'), 0.7), roughness: 0.45, metalness: 0.2 }));
  set('qibla', () => std({ map: rpt(T.islamicPattern('#b8913f', '#f1e9d8', 'qibla'), 0.35), roughness: 0.6 }));
  set('mlat', () => { const t = rpt(T.islamicPattern('#e8c46a', '#2c4b5e', 'mlat'), 0.7); return std({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.9, roughness: 0.5 }); });
  set('mashr', () => std({ map: rpt(mashrabiya(), 2), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 }));
  set('sky', () => std({ color: 0xe6f2ff, emissive: 0xeaf4ff, emissiveIntensity: 1, roughness: 0.2 }));
  set('steel', () => std({ color: 0x8d969e, metalness: 0.75, roughness: 0.35 }));
  set('clad', () => std({ color: 0xe4ded3, roughness: 0.55 }));
  set('dmarble', () => std({ color: 0x5a4a3c, roughness: 0.2, metalness: 0.1 }));
  set('pool', () => std({ color: 0x2e8fb0, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.85 }));
  set('pearl', () => std({ color: 0xf8f4ee, roughness: 0.12, metalness: 0.35, side: THREE.DoubleSide }));
  set('palm', () => std({ color: 0x3f7a2c, roughness: 0.8, side: THREE.DoubleSide }));
  set('trunk', () => std({ color: 0x7a5a3a, roughness: 0.95 }));
  set('belt', () => std({ color: 0x18191b, roughness: 0.85 }));
  set('fridge', () => std({ color: 0xe8f3ff, emissive: 0xd6ebff, emissiveIntensity: 0.9, roughness: 0.3 }));
  set('shelfw', () => std({ color: 0xf0f0ec, roughness: 0.6 }));
  set('crate', () => std({ color: 0x9a6a3a, roughness: 0.9 }));
  set('mint', () => std({ color: 0x2f8f6a, roughness: 0.6 }));
  set('ochre', () => std({ color: 0xd9a53a, roughness: 0.6 }));
  M.sky.emissiveIntensity = 0.3 + 1.0 * day; M.drum.emissiveIntensity = 0.25 + 0.6 * day; M.mlat.emissiveIntensity = 0.35 + 0.7 * day;
}
const pcol = (I, hex) => { const k = 'pc' + hex; I.mats[k] ||= std({ color: hex, roughness: 0.55 }); return k; };

// ---------- signs: English and Arabic on a lit panel ----------
const fit = (x, s, px, max, wt = 700) => { do x.font = `${wt} ${px}px Segoe UI, Tahoma, Arial`; while (x.measureText(s).width > max && (px -= 2) > 10); };
export function sign(I, A, key, x, y, z, sw, sh, draw, face = 0, glow = 0.85) {
  const k = 'sg3:' + key; if (!I.mats[k]) { const t = canvasTex(1024, Math.max(64, Math.round(1024 * sh / sw)), draw); I.mats[k] = std({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: glow, roughness: 0.5 }); }
  const nx = Math.sin(face), nz = Math.cos(face), tx = Math.cos(face), tz = -Math.sin(face), q = (a, b) => [x + tx * a * sw / 2 + nx * 0.03, y + b * sh / 2, z + tz * a * sw / 2 + nz * 0.03];
  A(k).quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), [0, 0], [1, 0], [1, 1], [0, 1]);
}
export const two = (en, ar, bg, fg = '#ffffff', ac = null) => (x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); if (ac) { x.fillStyle = ac; x.fillRect(0, h - Math.max(6, h * 0.06), w, Math.max(6, h * 0.06)); } x.fillStyle = fg; x.textBaseline = 'middle';
  if (ar) { fit(x, en, Math.round(h * 0.5), w * 0.56); x.textAlign = 'left'; x.fillText(en, h * 0.3, h * 0.53); fit(x, ar, Math.round(h * 0.52), w * 0.36); x.textAlign = 'right'; x.fillText(ar, w - h * 0.3, h * 0.53); } else { fit(x, en, Math.round(h * 0.55), w * 0.9); x.textAlign = 'center'; x.fillText(en, w / 2, h * 0.53); } };
const lines = (head, ar, rows, bg, fg, ac) => (x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.strokeStyle = ac; x.lineWidth = 8; x.strokeRect(10, 10, w - 20, h - 20); x.textBaseline = 'middle'; x.fillStyle = ac; fit(x, head, 70, w * 0.5); x.textAlign = 'left'; x.fillText(head, 44, 80); fit(x, ar, 70, w * 0.4); x.textAlign = 'right'; x.fillText(ar, w - 44, 80);
  const st = Math.min(74, (h - 170) / Math.max(1, rows.length)); rows.forEach(([a, b], k) => { const y = 170 + k * st; x.fillStyle = fg; fit(x, a, Math.round(st * 0.6), w * 0.55, 500); x.textAlign = 'left'; x.fillText(a, 50, y); if (b) { x.fillStyle = ac; fit(x, b, Math.round(st * 0.6), w * 0.38, 500); x.textAlign = 'right'; x.fillText(b, w - 50, y); } }); };

// what each product looks like on the shelf: colour, second colour, shape, Arabic name
export const LOOK = {
  water: ['#9fd3f2', '#e8f6ff', 'bottle', 'ماء'], juice: ['#f2a23a', '#f6d24a', 'carton', 'عصير'], laban: ['#f4f1e8', '#3b7fc4', 'bottle', 'لبن'], milk: ['#ffffff', '#2f7fc1', 'carton', 'حليب'],
  dates: ['#6b3d1f', '#c99a4a', 'box', 'تمر'], sandwich: ['#e8c890', '#b8e0a0', 'tray', 'ساندويتش'], khubz: ['#e2c08a', '#d9b070', 'bag', 'خبز'], iftarbox: ['#c0392b', '#e8d6b0', 'box', 'وجبات إفطار'],
  chocolate: ['#5a2d1a', '#c0392b', 'box', 'شوكولاتة'], honey: ['#d99a1c', '#b8761a', 'jar', 'عسل'], rice: ['#f3efe3', '#c0392b', 'bag', 'أرز'], flour: ['#e9e2cf', '#2a6fb0', 'bag', 'طحين'],
  sugar: ['#ffffff', '#27ae60', 'bag', 'سكر'], vermicelli: ['#e8b84a', '#c0392b', 'box', 'شعيرية'], spices: ['#b5541c', '#e0a030', 'jar', 'بهارات'], tea: ['#8a1c24', '#e8c46a', 'box', 'شاي'],
  eggs: ['#e8d2b0', '#d9c4a0', 'tray', 'بيض'], chicken: ['#f0c8a8', '#e8b896', 'tray', 'دجاج'], lamb: ['#a83a3a', '#c05050', 'tray', 'لحم غنم'], fishf: ['#b9c6cf', '#9fb0bc', 'tray', 'سمك طازج'],
  banana: ['#f2d23a', '#e8c020', 'fruit', 'موز'], apples: ['#c0302a', '#8fb040', 'fruit', 'تفاح'],
};
const SHAPE = { bottle: [0.085, 0.29, 0.085, 0.105], carton: [0.095, 0.23, 0.07, 0.11], box: [0.2, 0.25, 0.07, 0.22], bag: [0.26, 0.32, 0.12, 0.285], jar: [0.09, 0.13, 0.09, 0.115], tray: [0.24, 0.07, 0.17, 0.27] };

// one row of a product on a shelf, from a to b; along z (gondolas) or along x (fridges)
function row(I, A, id, a, b, at, y, alongZ) {
  const [c1, c2, sh] = LOOK[id], [sx, sy, sz, step] = SHAPE[sh] || SHAPE.box, k1 = pcol(I, c1), k2 = pcol(I, c2); let n = 0;
  for (let p = a + step / 2; p < b - step / 2 + 0.001; p += step, n++) { const k = n % 5 === 4 ? k2 : k1; if (alongZ) A(k).box(at, y + sy / 2, p, sz, sy, sx); else A(k).box(p, y + sy / 2, at, sx, sy, sz); }
}
// the price tag on the shelf edge, with the real price
function tag(I, A, id, x, y, z, face) { const it = ITEMS[id]; sign(I, A, 'tag:' + id, x, y, z, 0.5, 0.13, (c, w, h) => { c.fillStyle = '#fff6c2'; c.fillRect(0, 0, w, h); c.fillStyle = '#c0392b'; c.fillRect(0, 0, 14, h); c.textBaseline = 'middle'; c.fillStyle = '#1a1a1a'; fit(c, it.name, 120, w * 0.62); c.textAlign = 'left'; c.fillText(it.name, 34, h / 2); c.fillStyle = '#c0392b'; fit(c, fmtQAR(it.price), 140, w * 0.3, 800); c.textAlign = 'right'; c.fillText(fmtQAR(it.price), w - 20, h / 2); }, face, 0.35); }
// a place in front of the shelf where you put this product in your cart
function productSpot(I, id, x, z, r = 1.25) {
  const G = I.G, it = ITEMS[id];
  I.spots.push({ x, z, r, quiet: true, id, get label() { return G.cart.on ? `Put ${it.name} in the cart · ${fmtQAR(it.price)}` : `${it.name} · ${fmtQAR(it.price)} · take a cart first`; }, action: () => G.cart.put(id) });
}

// ---------- supermarket: aisles, fridges, fruit, tills and carts inside x0..x1, z0..z1, door on the z1 side ----------
export function buildMarket(I, poi, c, R) {
  const { A, staff } = c, G = I.G, col = I.col, { x0, z0, x1, z1, door } = R, name = R.name || poi.name, H = R.h || c.h;
  mats(I); const L = I.lay.market = { rect: [x0, z0, x1, z1], browse: [], tills: [], lane: z1 - 8.2, name };
  // fridges along the back wall
  const chill = ['milk', 'laban', 'eggs', 'chicken', 'lamb', 'fishf'], fx0 = x0 + 1, fx1 = x1 - 1, fl = (fx1 - fx0) / chill.length;
  A('dark').box((fx0 + fx1) / 2, 1.15, z0 + 0.45, fx1 - fx0, 2.3, 0.9); A('fridge').box((fx0 + fx1) / 2, 1.22, z0 + 0.91, fx1 - fx0 - 0.1, 1.95, 0.02); col.box(fx0, z0, fx1, z0 + 0.95, 3.4);
  for (let x = fx0; x <= fx1 + 0.01; x += (fx1 - fx0) / Math.round((fx1 - fx0) / 0.9)) A('dark').box(x, 1.22, z0 + 0.93, 0.05, 1.98, 0.05);
  chill.forEach((id, k) => { const a = fx0 + k * fl, b = a + fl, m = (a + b) / 2; for (let lv = 0; lv < 4; lv++) row(I, A, id, a + 0.1, b - 0.1, z0 + 0.62, 0.32 + lv * 0.46, false); tag(I, A, id, m, 0.26, z0 + 0.95, 0); productSpot(I, id, m, z0 + 2.1); L.browse.push({ x: m, z: z0 + 2, yaw: PI, ax: null }); });
  sign(I, A, 'zone:chill', (x0 + x1) / 2, 2.75, z0 + 0.92, 4.2, 0.5, two('Dairy, meat & fish', 'ألبان ولحوم وأسماك', '#1d4f7a', '#fff', '#7cc4ff'), 0, 0.8);
  // gondolas along z, with a produce aisle on the left and wall shelves on the right
  const gz0 = z0 + 3.2, gz1 = z1 - 10, GL = gz1 - gz0, cz = (gz0 + gz1) / 2, gx = []; for (let x = x0 + 4.6; x < x1 - 3; x += 3.3) gx.push(x);
  for (const x of gx) { A('shelfw').box(x, 1.0, cz, 0.08, 2.0, GL); for (let lv = 0; lv < 5; lv++) A('shelfw').box(x, 0.1 + lv * 0.46, cz, 0.96, 0.03, GL); A('dark').box(x, 0.06, cz, 0.98, 0.12, GL); A('red').box(x, 2.04, cz, 1.0, 0.08, GL); for (const e of [gz0 - 0.32, gz1 + 0.32]) { A('red').box(x, 0.55, e, 0.9, 1.1, 0.6); for (let k = 0; k < 6; k++) A(pcol(I, ['#f2a23a', '#c0392b', '#2a6fb0', '#27ae60'][(k + Math.round(x)) % 4])).box(x - 0.3 + (k % 3) * 0.3, 1.25, e - 0.12 + Math.floor(k / 3) * 0.24, 0.24, 0.3, 0.2); } col.box(x - 0.5, gz0 - 0.62, x + 0.5, gz1 + 0.62, 3.4); }
  const wx = x1 - 0.45; A('shelfw').box(wx, 1.0, cz, 0.9, 2.0, GL + 1.2); col.box(wx - 0.45, gz0 - 0.6, x1, gz1 + 0.6, 3.4);
  const AISLE = ['water', 'juice', 'khubz', 'sandwich', 'dates', 'honey', 'chocolate', 'iftarbox', 'rice', 'flour', 'sugar', 'vermicelli', 'spices', 'tea'], faces = [];
  for (let k = 0; k < gx.length; k++) faces.push([(gx[k] + (gx[k + 1] ?? wx)) / 2, gx[k] + 0.27, (gx[k + 1] ?? wx + 0.18) - 0.27]); // aisle centre, left face, right face
  const per = Math.max(2, Math.ceil(AISLE.length / faces.length)); let n = 0;
  faces.forEach(([ax, lf, rf], k) => { const names = [];
    for (let i = 0; i < per; i++) { const id = AISLE[n++ % AISLE.length], a = gz0 + GL * i / per, b = gz0 + GL * (i + 1) / per, m = (a + b) / 2; names.push(id);
      for (let lv = 0; lv < 4; lv++) { row(I, A, id, a + 0.05, b - 0.05, lf, 0.13 + lv * 0.46, true); row(I, A, id, a + 0.05, b - 0.05, rf, 0.13 + lv * 0.46, true); }
      tag(I, A, id, lf + 0.22, 0.98, m, PI / 2); tag(I, A, id, rf - 0.22, 0.98, m, -PI / 2); productSpot(I, id, ax, m); L.browse.push({ x: ax, z: m, yaw: i % 2 ? PI / 2 : -PI / 2, ax }); }
    const u = [...new Set(names)]; sign(I, A, 'aisle:' + u.join(','), ax, 2.85, gz1 + 0.05, 2.3, 0.58, (x, w, h) => { x.fillStyle = '#0f5132'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffd34d'; x.fillRect(0, 0, 150, h); x.fillStyle = '#0f5132'; x.font = '800 150px Segoe UI, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(k + 1), 75, h / 2 + 6); x.fillStyle = '#fff'; const en = u.map(i => ITEMS[i].name.replace(/ \(.*\)/, '')).join(' · '), ar = u.map(i => LOOK[i][3]).join(' · '); fit(x, en, 84, w - 200, 700); x.textAlign = 'left'; x.fillText(en, 180, h * 0.3); fit(x, ar, 84, w - 200, 700); x.textAlign = 'right'; x.fillText(ar, w - 24, h * 0.72); }, 0, 0.8);
    A('dark').box(ax, (3.14 + H) / 2, gz1 + 0.05, 0.015, H - 3.14, 0.015); });
  L.aisles = [x0 + 2.3, ...faces.map(f => f[0])];
  // fresh fruit on sloping crates along the left wall
  const fruit = new THREE.IcosahedronGeometry(1, 0); ['banana', 'apples'].forEach((id, k) => { const a = gz0 + GL * k / 2 + 0.2, b = gz0 + GL * (k + 1) / 2 - 0.2, m = (a + b) / 2, [c1, c2] = LOOK[id], k1 = pcol(I, c1), k2 = pcol(I, c2);
    A('crate').box(x0 + 0.75, 0.42, m, 1.2, 0.84, b - a); for (let i = 0; i < 4; i++) for (let z = a + 0.1; z < b - 0.05; z += 0.17) A((i + Math.round(z * 6)) % 7 ? k1 : k2).place(fruit, x0 + 0.35 + i * 0.25, 0.9 + i * 0.07, z, z * 3, id === 'banana' ? 0.13 : 0.075, id === 'banana' ? 0.045 : 0.075, 0.075);
    tag(I, A, id, x0 + 1.37, 0.66, m, PI / 2); productSpot(I, id, x0 + 2.3, m); L.browse.push({ x: x0 + 2.3, z: m, yaw: -PI / 2, ax: x0 + 2.3 }); });
  col.box(x0, gz0, x0 + 1.4, gz1, 1); sign(I, A, 'zone:fruit', x0 + 0.06, 2.6, cz, 3, 0.5, two('Fresh fruit', 'فواكه طازجة', '#2f6b3a', '#fff', '#ffd34d'), PI / 2, 0.8);
  // tills to the right of the door, a cart corral to the left
  for (let k = 0, x = x1 - 3; k < (R.tills || 3) && x > door + 3.2; k++, x -= 3.5) { const z = z1 - 4;
    A('wood').box(x, 0.45, z, 0.9, 0.9, 3); A('belt').box(x - 0.05, 0.92, z - 0.4, 0.62, 0.04, 2.1); A('marble').box(x, 0.92, z + 1.1, 0.95, 0.05, 0.75); A('screen').box(x + 0.28, 1.22, z + 0.95, 0.04, 0.3, 0.36); A('dark').box(x - 0.25, 1.01, z + 1.25, 0.09, 0.12, 0.07); A('metal').box(x + 0.4, 1.4, z - 1.35, 0.06, 2.8, 0.06);
    sign(I, A, 'till' + (k + 1), x + 0.4, 2.85, z - 1.35, 0.5, 0.5, (q, w, h) => { q.fillStyle = '#c0392b'; q.fillRect(0, 0, w, h); q.fillStyle = '#fff'; q.font = '800 640px Segoe UI, Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(String(k + 1), w / 2, h / 2 + 40); }, 0, 0.9);
    col.box(x - 0.45, z - 1.5, x + 0.45, z + 1.5, 1.1); staff(x + 1, z, -PI / 2, k % 2 ? 'abaya' : 'casual');
    I.spot(x - 1, z, 1.4, () => G.cart.on && G.cart.count ? `Pay at till ${k + 1} · ${fmtQAR(G.cart.total)}` : `Till ${k + 1}`, () => G.cart.pay(name)); L.tills.push({ x: x - 1, z }); }
  sign(I, A, 'zone:pay', x1 - 6.5, H - 0.9, z1 - 4, 4, 0.5, two('Checkout', 'الدفع', '#c0392b', '#fff'), 0, 0.85);
  const cx = door - 4.2, cz2 = z1 - 1.5; for (let k = 0; k < 6; k++) { const m = propMesh('cart'); m.position.set(cx - 0.65 + k * 0.26, 0, cz2); m.rotation.y = PI / 2; I.group.add(m); } col.box(cx - 0.8, cz2 - 0.35, cx + 1.4, cz2 + 0.35, 1.1);
  for (let k = 0; k < 5; k++) A(pcol(I, '#c0392b')).box(cx + 2.1, 0.12 + k * 0.07, cz2, 0.45, 0.06, 0.32);
  L.corral = [cx, z1 - 2.9]; I.spot(cx, z1 - 2.9, 1.5, () => G.cart.on ? 'Return the cart' : 'Take a shopping cart', () => G.cart.on ? G.cart.drop() : G.cart.take(L.rect, name));
  I.lay.carts = L.rect;
}

// ---------- mosque ----------
export function buildMosque(I, poi, c) {
  const { A, w, d, h, staff } = c, G = I.G, S = G.state, col = I.col, big = grand(poi), R = big ? 11 : 8.5, z0 = -d / 2, zc = z0 + R + 4.5, hd = big ? 4.2 : 3.2, zs = d / 2 - (big ? 11 : 9);
  mats(I); I.pillars = [];
  // ceiling with a round opening, the drum with lit windows and the painted dome above it
  const sh = new THREE.Shape([new THREE.Vector2(-w / 2, -d / 2), new THREE.Vector2(w / 2, -d / 2), new THREE.Vector2(w / 2, d / 2), new THREE.Vector2(-w / 2, d / 2)]), hole = new THREE.Path(); hole.absarc(0, zc, R, 0, PI * 2, true); sh.holes.push(hole);
  A('plaster').place(new THREE.ShapeGeometry(sh, 64), 0, h, 0, 0, 1, 1, 1, null, PI / 2);
  A('drum').place(new THREE.CylinderGeometry(R, R, hd, 64, 1, true), 0, h + hd / 2, zc); A('dome').place(new THREE.SphereGeometry(R, 64, 20, 0, PI * 2, 0, PI / 2), 0, h + hd, zc);
  for (const [r, y, t] of [[R, h + 0.05, 0.16], [R - 0.05, h + hd, 0.12]]) A('gold').place(new THREE.TorusGeometry(r, t, 8, 96), 0, y, zc, 0, 1, 1, 1, null, PI / 2);
  // a chandelier of three rings of lights under the dome
  const rings = big ? [4.6, 3.4, 2.2] : [3.6, 2.6, 1.6], low = h - (big ? 5.5 : 4.2), crown = low + 2.4;
  A('gold').box(0, (h + hd + R + crown) / 2, zc, 0.05, h + hd + R - crown, 0.05); A('gold').place(new THREE.CylinderGeometry(rings[0] * 0.55, rings[0] * 0.2, 0.5, 32), 0, crown, zc);
  rings.forEach((r, k) => { const y = low + k * 0.7; A('gold').place(new THREE.TorusGeometry(r, 0.06, 6, 64), 0, y, zc, 0, 1, 1, 1, null, PI / 2); const n = Math.round(r * 7); for (let i = 0; i < n; i++) { const a = i / n * PI * 2; A('light').place(new THREE.SphereGeometry(0.11, 8, 6), Math.cos(a) * r, y + 0.15, zc + Math.sin(a) * r); } for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + k * 0.5, rr = Math.min(r, rings[0] * 0.5); A('gold').box(Math.cos(a) * rr, (y + crown) / 2, zc + Math.sin(a) * rr, 0.025, crown - y, 0.025); } });
  const pl = new THREE.PointLight(0xffe2b0, 70, R * 3.4, 1.5); pl.position.set(0, low, zc); I.group.add(pl);
  // columns with arches between them, around the open space under the dome
  const hc = Math.min(h - 4.5, big ? 8 : 6.5), xs = [], zr = []; for (let x = R + 2.5; x <= w / 2 - 4; x += 7.5) xs.push(-x, x); xs.sort((a, b) => a - b); for (let z = z0 + 9.5; z < zs - 1.5; z += 7.5) zr.push(z);
  const has = (x, z) => Math.hypot(x, z - zc) > R + 1, col1 = new THREE.CylinderGeometry(0.42, 0.48, hc - 0.9, 18), cap = new THREE.CylinderGeometry(0.62, 0.46, 0.5, 18);
  const rr = 7.5 / 2 - 0.55; for (const x of xs) for (const z of zr) if (has(x, z)) { A('marble').place(col1, x, 0.36 + (hc - 0.9) / 2, z); A('marble').box(x, 0.18, z, 1.1, 0.36, 1.1); A('gold').place(cap, x, hc - 0.3, z); A('cream').box(x, hc + 0.1, z, 1.25, 0.3, 1.25); A('cream').box(x, hc + 0.25 + (rr + 0.8) / 2, z, 0.9, rr + 0.8, 0.9); col.circle(x, z, 0.56, h); I.pillars.push([x, z]); }
  const arch = (x, z, span, ry) => { const r = span / 2 - 0.55; A('cream').place(new THREE.TorusGeometry(r, 0.24, 6, 28, PI), x, hc + 0.25, z, ry, 1, 1, 2.3); A('gold').place(new THREE.TorusGeometry(r - 0.25, 0.05, 5, 28, PI), x, hc + 0.25, z, ry); A('cream').box(x, hc + r + 0.8, z, ry ? 0.6 : span, 0.5, ry ? span : 0.6); };
  for (const z of zr) for (let k = 0; k + 1 < xs.length; k++) { const a = xs[k], b = xs[k + 1]; if (b - a < 8.5 && has(a, z) && has(b, z)) arch((a + b) / 2, z, b - a, 0); }
  for (const x of xs) for (let k = 0; k + 1 < zr.length; k++) { const a = zr[k], b = zr[k + 1]; if (has(x, a) && has(x, b)) arch(x, (a + b) / 2, b - a, PI / 2); }
  // prayer rows on the carpet, the qibla wall with its patterned panel, mihrab and high windows
  for (let z = z0 + 4.4; z < zs - 0.8; z += 1.5) A('saff').box(0, 0.007, z, w - 1.2, 0.006, 0.07);
  A('qibla').box(0, 5.6, z0 + 0.04, Math.min(w - 8, big ? 34 : 26), 11.2, 0.04);
  const mz = z0 + 0.08; A('mframe').box(0, 4.3, mz + 0.25, 5.8, 8.6, 0.5); A('niche').box(0, 2.75, mz + 0.52, 3.4, 5.5, 0.04);
  A('niche').place(new THREE.CylinderGeometry(1.7, 1.7, 0.04, 32, 1, false, PI / 2, PI), 0, 5.5, mz + 0.52, 0, 1, 1, 1, null, PI / 2);
  A('gold').place(new THREE.TorusGeometry(1.78, 0.07, 6, 32, PI), 0, 5.5, mz + 0.56); for (const s of [-1, 1]) A('gold').place(new THREE.CylinderGeometry(0.12, 0.12, 5.5, 10), s * 1.85, 2.75, mz + 0.62); A('gold').box(0, 8.75, mz + 0.3, 6.2, 0.3, 0.62);
  A('gold').box(0, 7.4, z0 + 2, 0.02, 1.6, 0.02); A('light').place(new THREE.SphereGeometry(0.22, 10, 8), 0, 6.5, z0 + 2); A('gold').place(new THREE.CylinderGeometry(0.28, 0.16, 0.36, 8), 0, 6.75, z0 + 2);
  for (let x = -w / 2 + 6; x < w / 2 - 3; x += 7) if (Math.abs(x) > 5) A('mlat').box(x, h - 3.2, z0 + 0.05, 1.6, 3, 0.04);
  for (const s of [-1, 1]) for (let z = z0 + 6; z < d / 2 - 3; z += 7) { A('mlat').box(s * (w / 2 - 0.05), h - 3.4, z, 0.04, 3, 1.6); A('gold').place(new THREE.TorusGeometry(0.8, 0.06, 5, 20, PI), s * (w / 2 - 0.07), h - 1.9, z, PI / 2); }
  // minbar: wooden steps up towards the qibla wall, side panels, a gate and a small dome on top
  const mx = 4.8, zb = z0 + 4.3, ML = 3.0, MH = 2.7, ns = 7;
  for (let k = 0; k < ns; k++) { const y = (k + 1) * MH / ns; A('wood').box(mx, y / 2, zb - (k + 0.5) * ML / ns, 1.0, y, ML / ns + 0.01); A('red').box(mx, y + 0.012, zb - (k + 0.5) * ML / ns, 0.9, 0.02, ML / ns - 0.04); }
  const pan = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(ML, 0), new THREE.Vector2(ML, MH + 1.0), new THREE.Vector2(0, 1.0)]), { depth: 0.08, bevelEnabled: false });
  for (const s of [-1, 1]) A('wood').place(pan, mx + (s < 0 ? -0.63 : 0.55), 0, zb, PI / 2);
  for (const s of [-1, 1]) { A('wood').box(mx + s * 0.6, 1.35, zb + 0.05, 0.14, 2.7, 0.14); A('wood').box(mx + s * 0.5, MH + 1.05, zb - ML + 0.35, 0.08, 2.1, 0.08); A('wood').box(mx + s * 0.5, MH + 1.05, zb - ML + 1.0, 0.08, 2.1, 0.08); }
  A('gold').box(mx, 2.75, zb + 0.05, 1.34, 0.16, 0.16); A('wood').box(mx, MH + 2.15, zb - ML + 0.68, 1.15, 0.16, 0.85); A('gold').place(new THREE.SphereGeometry(0.55, 16, 8, 0, PI * 2, 0, PI / 2), mx, MH + 2.23, zb - ML + 0.68);
  col.box(mx - 0.65, z0 + 1, mx + 0.65, zb + 0.15, 4);
  // Qur'an shelves with stands, beside the left wall
  A('wood').box(-w / 2 + 0.4, 1.0, 0, 0.6, 2.0, 5); for (let k = 0; k < 27; k++) A(k % 3 ? (k % 2 ? 'green' : 'red') : 'dark').box(-w / 2 + 0.72, 0.35 + Math.floor(k / 9) * 0.6, -2.2 + (k % 9) * 0.55, 0.05, 0.34, 0.1);
  col.box(-w / 2, -2.5, -w / 2 + 0.8, 2.5, 2);
  for (let k = 0; k < 3; k++) { const z = -1.8 + k * 1.8, x = -w / 2 + 2.1; for (const s of [-1, 1]) A('wood').box(x, 0.2, z, 0.04, 0.42, 0.5, s * 0.6); A('cream').box(x, 0.43, z, 0.3, 0.03, 0.42); }
  // the women's section and the wudu area behind mashrabiya screens near the door
  const scr = (a, b) => { const L = b - a, x = (a + b) / 2; A('mashr').box(x, 1.75, zs, L, 3.3, 0.06); A('wood').box(x, 3.45, zs, L + 0.1, 0.14, 0.16); A('wood').box(x, 0.06, zs, L + 0.1, 0.12, 0.16); col.box(a, zs - 0.1, b, zs + 0.1, 3.5); };
  A('tile').flat(-w / 2, zs, -6.5, d / 2, 0.012, 1); A('marble').flat(-6.5, zs, 6.5, d / 2, 0.012, 1); // wudu on tiles, marble by the door
  const g1 = w / 4 + 1.5; scr(-w / 2, -g1 - 1); scr(-g1 + 1, -6.5); scr(6.5, g1 - 1); scr(g1 + 1, w / 2);
  sign(I, A, 'm:women', g1, 4.1, zs, 4.6, 0.6, two("Women's prayer area", 'مصلى النساء', '#123d33', '#f5efe0', '#e8c46a'), 0, 0.8);
  sign(I, A, 'm:wudu', -g1, 4.1, zs, 4.6, 0.6, two('Wudu (ablution)', 'الوضوء', '#123d33', '#f5efe0', '#e8c46a'), 0, 0.8);
  for (let z = zs + 1.6; z < d / 2 - 1.2; z += 1.4) A('saff').box(g1 + 1, 0.007, z, w / 2 - 8, 0.006, 0.06);
  const wz0 = zs + 1.4, wz1 = d / 2 - 1.4, wm = (wz0 + wz1) / 2; A('tile').box(-w / 2 + 0.03, 1.1, wm, 0.04, 2.2, wz1 - wz0 + 1.2); A('marble').box(-w / 2 + 0.4, 0.3, wm, 0.6, 0.6, wz1 - wz0 + 0.8); A('dark').box(-w / 2 + 0.42, 0.61, wm, 0.42, 0.02, wz1 - wz0 + 0.6);
  for (let z = wz0; z <= wz1 + 0.01; z += 0.95) { A('metal').box(-w / 2 + 0.16, 0.95, z, 0.24, 0.04, 0.04); A('metal').box(-w / 2 + 0.08, 1.02, z, 0.05, 0.14, 0.05); A('dark').place(new THREE.CylinderGeometry(0.17, 0.17, 0.3, 12), -w / 2 + 1.2, 0.15, z); }
  col.box(-w / 2, wz0 - 0.5, -w / 2 + 0.75, wz1 + 0.5, 0.7);
  I.spot(-w / 2 + 2.1, wm, 2.2, 'Make wudu (ablution)', () => G.homes.busy('help', 3, '💧 Making wudu…', () => { S.stamina = Math.min(100, S.stamina + 15); G.ui.toast('💧 Fresh and ready for prayer.'); }));
  // big wooden door, cold water, donation box and the cleaning trolley
  A('wood').box(0, 2.2, d / 2 - 0.06, 3.4, 4.4, 0.1); A('gold').box(0, 4.5, d / 2 - 0.1, 3.9, 0.22, 0.14); for (const s of [-1, 1]) A('gold').box(s * 1.85, 2.2, d / 2 - 0.1, 0.18, 4.4, 0.14); A('gold').box(0, 2.2, d / 2 - 0.13, 0.04, 4.3, 0.04);
  A('white').box(5.6, 0.62, d / 2 - 1.2, 0.7, 1.24, 0.5); A('screen').box(5.6, 1.3, d / 2 - 1.2, 0.5, 0.3, 0.4); for (const s of [-1, 1]) A('metal').box(5.6 + s * 0.18, 0.95, d / 2 - 1.47, 0.05, 0.08, 0.06); col.box(5.2, d / 2 - 1.5, 6, d / 2 - 0.9, 1.4);
  I.spot(5.6, d / 2 - 2.2, 1.3, 'Drink cold water', () => G.homes.busy('carry', 1.5, '💧 Drinking cold water…', () => { S.stamina = Math.min(100, S.stamina + 10); G.ui.toast('💧 Cold water. Alhamdulillah!'); }));
  A('wood').box(-5.6, 0.5, d / 2 - 1.2, 0.6, 1.0, 0.6); A('gold').box(-5.6, 1.02, d / 2 - 1.2, 0.3, 0.04, 0.05); col.box(-5.9, d / 2 - 1.5, -5.3, d / 2 - 0.9, 1.2);
  I.spot(-5.6, d / 2 - 2.2, 1.3, 'Donate to the mosque', () => I.mosqueDonate(poi));
  A(pcol(I, '#e8c020')).box(9, 0.3, zs - 1.6, 0.8, 0.5, 0.5); A('metal').box(9, 0.9, zs - 1.85, 0.6, 0.04, 0.04); A(pcol(I, '#2a6fb0')).place(new THREE.CylinderGeometry(0.17, 0.15, 0.32, 12), 8.75, 0.7, zs - 1.6); col.box(8.5, zs - 1.9, 9.5, zs - 1.3, 1);
  I.spot(9, zs - 2.7, 1.8, 'Help clean the mosque', () => I.cleanMosque(poi));
  // round lights in the flat ceiling
  for (let x = -w / 2 + 3; x < w / 2 - 1; x += 6) for (let z = -d / 2 + 3; z < d / 2 - 1; z += 6) if (Math.hypot(x, z - zc) > R + 1.4) A('light').place(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 16), x, h - 0.03, z);
  I.imam = staff(0, z0 + 2.6, 0, 'thobe');
  I.spot(0, z0 + 6.5, 3, 'Pray (salah)', () => G.prayer.pray(true, poi.name)); I.spot(-w / 2 + 1.8, 0, 2, 'Read Qur\'an', () => I.readQuran());
  I.lay.pray = { rows: big ? 5 : 4, per: big ? 25 : 19, aisle: zs - 2.5, count: big ? 34 : 28, avoid: [[mx - 0.9, z0, mx + 0.9, zb + 1.2]] };
}

// ---------- mall ----------
const UNITS = [
  { k: 'hyper', x0: -62, x1: -30, s: -1, door: -44, dw: 6, en: 'Hypermarket', ar: 'هايبر ماركت', bg: '#1d6a3a' },
  { k: 'fashion', x0: -30, x1: -15, s: -1, en: 'Thobes & abayas', ar: 'أثواب وعبايات', bg: '#7a2a4a', floor: 'wood' },
  { k: 'oud', x0: -15, x1: 0, s: -1, en: 'Oud & perfume', ar: 'عود وعطور', bg: '#4a2a7a', floor: 'wood' },
  { k: 'pharmacy', x0: 0, x1: 15, s: -1, en: 'Pharmacy', ar: 'صيدلية', bg: '#0f7c5a', floor: 'tile' },
  { k: 'homes', x0: 15, x1: 30, s: -1, en: 'Doha Homes real estate', ar: 'الدوحة للعقارات', bg: '#6b4a14', floor: 'wood' },
  { k: 'food', x0: 30, x1: 62, s: -1, en: 'Food court', ar: 'ساحة المطاعم', bg: '#9a5a12', open: true, floor: 'tile' },
  { k: 'bank', x0: -62, x1: -44, s: 1, en: 'Pearl National Bank', ar: 'بنك اللؤلؤ الوطني', bg: '#0d3b66' },
  { k: 'cafe', x0: -44, x1: -26, s: 1, en: 'Karak & coffee', ar: 'كرك وقهوة', bg: '#5a3a1a', floor: 'wood' },
  { k: 'charity', x0: -26, x1: -8, s: 1, en: 'Al Khair charity', ar: 'الخير الخيرية', bg: '#1b6b4f', floor: 'wood' },
  { k: 'prayer', x0: 8, x1: 26, s: 1, en: 'Prayer rooms', ar: 'المصليات', bg: '#2f5f3a', floor: 'carpet', solid: true },
  { k: 'jobs', x0: 26, x1: 44, s: 1, en: 'Jobs & careers', ar: 'الوظائف', bg: '#14506b', floor: 'wood' },
  { k: 'kids', x0: 44, x1: 62, s: 1, en: 'Kids play area', ar: 'ألعاب الأطفال', bg: '#c0392b', open: true, floor: 'carpet' },
];

export function buildMall(I, poi, c) {
  const { A, w, d, h, staff, plant, table, counter, menuFor, foodItems } = c, G = I.G, col = I.col, fN = -14, fS = 14, uh = 6.2, lay = I.lay.mall = { units: [], tables: [], benches: [], lanes: [-9.5, 9.5] };
  mats(I);
  const ceil = (xa, za, xb, zb, y, m = 'plaster') => A(m).quad([xa, y, za], [xb, y, za], [xb, y, zb], [xa, y, zb]);
  // the promenade: high ceiling with a long skylight, pendant lights, an inlaid floor, the entrance hall
  ceil(-w / 2, fN, w / 2, fS, h); ceil(-8, fS, 8, d / 2, h);
  A('sky').box(0, h - 0.03, 0, w - 14, 0.04, 8); for (let x = -(w - 14) / 2; x <= (w - 14) / 2 + 0.01; x += 2.8) A('steel').box(x, h - 0.1, 0, 0.12, 0.16, 8.2); for (const z of [-4.05, 0, 4.05]) A('steel').box(0, h - 0.1, z, w - 13.8, 0.16, 0.12);
  for (let x = -54; x <= 54; x += 9) for (const z of [-7.5, 7.5]) { A('steel').box(x, h - 1.4, z, 0.02, 2.8, 0.02); A('light').place(new THREE.SphereGeometry(0.42, 14, 10), x, h - 3.0, z); A('gold').place(new THREE.CylinderGeometry(0.5, 0.12, 0.3, 14), x, h - 2.7, z); }
  for (const z of [fN + 0.7, fS - 0.7]) A('dmarble').box(0, 0.006, z, w - 0.6, 0.006, 0.35);
  A('dmarble').place(new THREE.RingGeometry(5.6, 6.3, 64), 0, 0.007, 0, 0, 1, 1, 1, null, -PI / 2);
  for (const s of [-1, 1]) A('clad').box(s * 8.15 * 1, (uh + h) / 2, (fS + d / 2) / 2, 0.3, h - uh, d / 2 - fS);
  for (let z = fS + 3; z < d / 2 - 1; z += 4) for (const x of [-4, 0, 4]) A('light').box(x, h - 0.03, z, 1.4, 0.04, 0.7);
  // a pearl in an open shell on a fountain, Qatar's pearling past
  A('marble').place(new THREE.CylinderGeometry(4.2, 4.35, 0.6, 48), 0, 0.3, 0); A('pool').place(new THREE.CylinderGeometry(3.9, 3.9, 0.05, 48), 0, 0.56, 0); A('marble').place(new THREE.CylinderGeometry(0.8, 1.1, 1.2, 24), 0, 1.15, 0);
  A('pearl').place(new THREE.SphereGeometry(1.6, 32, 12, 0, PI * 2, PI / 2, PI / 2), 0, 2.25, 0, 0, 1, 0.45, 1); A('pearl').place(new THREE.SphereGeometry(1.6, 32, 12, 0, PI * 2, 0, PI / 2), 0, 2.3, -0.75, 0, 1, 0.45, 1, null, -1.15); A('pearl').place(new THREE.SphereGeometry(0.72, 28, 20), 0, 2.45, 0.1);
  col.circle(0, 0, 4.35, 1.2); sign(I, A, 'mall:pearl', 0, 0.38, 4.32, 2.6, 0.32, two('Pearl fountain', 'نافورة اللؤلؤ', '#2a2116', '#f0cf7d'), 0, 0.5);
  // palm planters with benches, between the shop doors
  for (const x of [-48.5, -40, -28.5, -12, 17, 28.5, 40.5, 58]) { A('clad').box(x, 0.45, 0, 2.4, 0.9, 2.4); A('dark').box(x, 0.9, 0, 2.2, 0.03, 2.2); A('trunk').place(new THREE.CylinderGeometry(0.15, 0.24, 4.6, 8), x, 3.1, 0);
    for (let k = 0; k < 9; k++) { const a = k / 9 * PI * 2 + x; A('palm').place(new THREE.SphereGeometry(1, 8, 4), x + Math.cos(a) * 1.0, 5.25, Math.sin(a) * 1.0, -a, 1.5, 0.06, 0.32, null, 0, -0.42); }
    col.box(x - 1.2, -1.2, x + 1.2, 1.2, 1.2);
    for (const s of [-1, 1]) { const z = s * 1.95; A('wood').box(x, 0.45, z, 2.0, 0.07, 0.48); A('wood').box(x, 0.75, z - s * 0.22, 2.0, 0.5, 0.05); for (const e of [-0.85, 0.85]) A('metal').box(x + e, 0.22, z, 0.06, 0.44, 0.44); lay.benches.push([x - 0.55, z, s < 0 ? PI : 0], [x + 0.55, z, s < 0 ? PI : 0]); } }
  // the information desk and the directory in the entrance hall
  A('wood').box(5.2, 0.55, 25, 0.9, 1.1, 3.2); A('marble').box(5.2, 1.12, 25, 1.0, 0.05, 3.3); col.box(4.7, 23.4, 5.7, 26.6, 1.2); staff(6.3, 25, -PI / 2, 'thobe');
  sign(I, A, 'mall:info', 5.2, 2.3, 25 - 1.7, 1.4, 0.4, two('Information', 'استعلامات', '#0f3b5a'), 0, 0.9);
  A('dark').box(-5, 1.4, 25, 1.9, 2.8, 0.25); sign(I, A, 'mall:dir', -5, 1.55, 25.13, 1.7, 2.4, lines('Directory', 'دليل المول', UNITS.map(u => [u.en, u.ar]), '#121820', '#f4ead2', '#e8c46a'), 0, 0.9); col.box(-6, 24.8, -4, 25.2, 3);
  I.spot(3.6, 25, 1.6, 'Mall directory', () => G.ui.menu({ title: '🗺 ' + poi.name, subtitle: 'Shops, food and services in this mall.', items: UNITS.map(u => ({ label: `${u.en}`, sub: `${u.s < 0 ? 'Across the promenade' : 'This side, near the entrance'} · ${(u.door ?? (u.x0 + u.x1) / 2) < 0 ? 'left wing' : 'right wing'}`, action: () => G.ui.toast(`${u.en} · ${u.s < 0 ? 'across the promenade' : 'on this side of the promenade'} · ${(u.door ?? (u.x0 + u.x1) / 2) < 0 ? 'left wing' : 'right wing'}`, 5) })) }));
  staff(-2.2, d / 2 - 2.5, PI, 'casual');
  // the glass entrance doors
  for (const s of [-1, 1]) { A('steel').box(s * 1.75, 1.8, d / 2 - 0.08, 0.14, 3.6, 0.16); A('glass').box(s * 0.85, 1.75, d / 2 - 0.1, 1.6, 3.4, 0.04); } A('steel').box(0, 3.65, d / 2 - 0.08, 3.6, 0.2, 0.18);
  // the shops
  const walls = { [-1]: new Set(), 1: new Set() };
  for (const u of UNITS) {
    const s = u.s, f = s < 0 ? fN : fS, back = s < 0 ? -d / 2 : d / 2, za = Math.min(f, back), zb = Math.max(f, back), zi = (f + back) / 2, cx = (u.x0 + u.x1) / 2, dx = u.door ?? cx, wd = u.x1 - u.x0, inn = f + s * 3;
    const U = { k: u.k, s, f, dx, en: u.en, pts: [] }; lay.units.push(U);
    if (u.floor) A(u.floor).flat(u.x0, za, u.x1, zb, 0.012, 1); ceil(u.x0, za, u.x1, zb, uh);
    for (let x = u.x0 + 2.5; x < u.x1 - 1; x += 4) for (let z = za + 2.5; z < zb - 1; z += 4) A('light').box(x, uh - 0.03, z, 1.2, 0.04, 0.6);
    for (const x of [u.x0, u.x1]) if (Math.abs(x) < w / 2 - 0.1 && !walls[s].has(x)) { walls[s].add(x); A('plaster').box(x, uh / 2, zi, 0.3, uh, zb - za); col.box(x - 0.15, za, x + 0.15, zb, uh); }
    A('clad').box(cx, (uh + h) / 2, f + s * 0.15, wd, h - uh, 0.3);
    sign(I, A, 'mall:' + u.k, cx, uh + 1.15, f, Math.min(wd - 3, 11), 1.5, two(u.en, u.ar, u.bg, '#ffffff', '#e8c46a'), s < 0 ? 0 : PI, 0.85);
    if (u.solid) { // prayer rooms: a closed front with two doors
      for (const [a, b] of [[u.x0, 11.6], [13.4, 20.6], [22.4, u.x1]]) { A('clad').box((a + b) / 2, uh / 2, f, b - a, uh, 0.25); col.box(a, f - 0.15, b, f + 0.15, uh); }
      for (const x of [12.5, 21.5]) { A('wood').box(x, 1.25, f + 0.14, 1.8, 2.5, 0.04); A('gold').box(x, 2.55, f, 2.0, 0.12, 0.3); }
    } else if (!u.open) { const dw = u.dw || 4.4, a = dx - dw / 2, b = dx + dw / 2;
      for (const [p, q] of [[u.x0 + 0.15, a], [b, u.x1 - 0.15]]) if (q - p > 0.3) { A('glass').box((p + q) / 2, (uh - 0.4) / 2, f, q - p, uh - 0.8, 0.05); col.box(p, f - 0.12, q, f + 0.12, uh); const n = Math.max(1, Math.round((q - p) / 2.4)); for (let k = 0; k <= n; k++) A('steel').box(p + k * (q - p) / n, (uh - 0.6) / 2, f, 0.08, uh - 0.6, 0.1); }
      A('steel').box(cx, uh - 0.45, f, wd - 0.3, 0.3, 0.14); A('steel').box(cx, 0.1, f, wd - 0.3, 0.2, 0.12);
    } else for (const x of [u.x0 + 0.4, u.x1 - 0.4]) { A('clad').box(x, uh / 2, f, 0.6, uh, 0.6); col.box(x - 0.3, f - 0.3, x + 0.3, f + 0.3, uh); }
    const P = (x, z, yaw) => U.pts.push([x, z, yaw]), work = (x, z, pay, label) => I.spot(x, z, 1.5, `Work a shift: ${label}`, () => I.workShift(poi, 2, pay, label));
    switch (u.k) {
      case 'hyper': buildMarket(I, poi, c, { x0: u.x0 + 0.15, z0: -d / 2, x1: u.x1 - 0.15, z1: f, door: dx, tills: 3, h: uh, name: poi.name + ' Hypermarket' }); U.market = I.lay.market; work(u.x0 + 1.6, f - 3, 240, 'Hypermarket cashier'); break;
      case 'fashion': { for (let k = 0; k < 4; k++) { const z = za + 2.5 + k * 2.4; for (const x of [u.x0 + 1.2, u.x1 - 1.2]) { A('metal').box(x, 1.7, z, 0.04, 0.04, 2.0); for (let j = 0; j < 8; j++) A(pcol(I, ['#f7f7f2', '#121214', '#ebe6da', '#20202a', '#8b8378', '#3d4a5c'][(j + k) % 6])).box(x, 1.05, z - 0.9 + j * 0.25, 0.4, 1.3, 0.06); col.box(x - 0.4, z - 1.1, x + 0.4, z + 1.1, 2); } P(u.x0 + 2.4, z, -PI / 2); P(u.x1 - 2.4, z, PI / 2); }
        for (const [x, kd] of [[cx - 2, 0], [cx + 2, 1]]) { A('marble').place(new THREE.CylinderGeometry(0.35, 0.35, 0.08, 16), x, 0.04, f - 1.5); A(kd ? 'dark' : 'white').place(new THREE.CylinderGeometry(0.17, 0.33, 1.3, 14), x, 1.3, f - 1.5); A('cream').place(new THREE.SphereGeometry(0.13, 10, 8), x, 2.15, f - 1.5); col.circle(x, f - 1.5, 0.4, 2.3); }
        A('metal').box(cx, 1.4, za + 0.06, 1.6, 2.4, 0.04); counter(cx, za + 2.2, 3); staff(cx, za + 1.3, 0, 'thobe');
        I.spot(cx, za + 3.4, 1.8, 'Wardrobe & tailoring', () => G.ui.openCharacter(true)); work(cx + 3, za + 3.4, 220, 'Fashion sales assistant'); break; }
      case 'oud': { A('wood').box(cx, 1.3, za + 0.3, wd - 2, 2.6, 0.5); for (let lv = 0; lv < 4; lv++) for (let x = u.x0 + 1.3; x < u.x1 - 1.2; x += 0.3) A(pcol(I, ['#d2a246', '#5a2a7a', '#8a1c24', '#2a2116'][(lv + Math.round(x * 3)) % 4])).place(new THREE.CylinderGeometry(0.05, 0.07, 0.22, 8), x, 0.55 + lv * 0.55, za + 0.42); col.box(u.x0 + 0.8, za, u.x1 - 0.8, za + 0.6, 2.7);
        for (const x of [cx - 3, cx + 3]) { A('wood').box(x, 0.45, zi, 1.6, 0.9, 1.0); for (let k = 0; k < 6; k++) A('gold').place(new THREE.CylinderGeometry(0.06, 0.08, 0.24, 8), x - 0.5 + (k % 3) * 0.5, 1.02, zi - 0.22 + Math.floor(k / 3) * 0.44); col.box(x - 0.8, zi - 0.5, x + 0.8, zi + 0.5, 1); P(x, zi + s * -1.2, s < 0 ? PI : 0); }
        A('gold').place(new THREE.CylinderGeometry(0.16, 0.1, 0.32, 10), cx, 1.15, za + 2.2); counter(cx, za + 2.2, 3); staff(cx, za + 1.3, 0, 'thobe');
        I.spot(cx, za + 3.4, 1.8, 'Oud, perfume & pearls', () => I.tradeMenu({ ...poi, name: poi.name + ' · Oud & perfume', market: 'mall' })); break; }
      case 'pharmacy': { for (const x of [u.x0 + 0.5, u.x1 - 0.5]) { A('white').box(x, 1.1, zi, 0.6, 2.2, zb - za - 3); for (let lv = 0; lv < 4; lv++) for (let z = za + 2; z < zb - 2; z += 0.25) A(pcol(I, ['#ffffff', '#2a6fb0', '#27ae60', '#e67e22'][(lv + Math.round(z * 4)) % 4])).box(x + (x < cx ? 0.28 : -0.28), 0.35 + lv * 0.48, z, 0.08, 0.18, 0.16); col.box(x - 0.3, za + 1.5, x + 0.3, zb - 1.5, 2.2); P(x + (x < cx ? 1.2 : -1.2), zi, x < cx ? -PI / 2 : PI / 2); }
        sign(I, A, 'mall:cross', cx, 3.6, za + 0.05, 1.6, 1.6, (x, W, H) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H); x.fillStyle = '#16a34a'; x.fillRect(W * 0.36, H * 0.1, W * 0.28, H * 0.8); x.fillRect(W * 0.1, H * 0.36, W * 0.8, H * 0.28); }, 0, 1);
        counter(cx, za + 2.2, 4); staff(cx, za + 1.3, 0, 'abaya'); I.spot(cx, za + 3.4, 1.8, 'Pharmacy counter', () => pharmacy(G)); break; }
      case 'homes': { for (const x of [cx - 3.2, cx + 3.2]) { A('wood').box(x, 0.75, za + 3.2, 2.2, 0.06, 1.0); A('screen').box(x, 1.05, za + 2.9, 0.7, 0.45, 0.04); A('dark').box(x, 0.37, za + 3.2, 0.1, 0.74, 0.1); col.box(x - 1.1, za + 2.7, x + 1.1, za + 3.7, 1); staff(x, za + 2.2, 0, x < cx ? 'thobe' : 'abaya'); P(x, za + 4.6, PI); }
        A('wood').box(cx, 0.4, zi + 2, 2.4, 0.8, 1.6); A('white').box(cx - 0.5, 0.95, zi + 2, 0.7, 0.3, 0.6); A('cream').box(cx + 0.5, 1.0, zi + 2, 0.6, 0.4, 0.7); A('green').box(cx, 0.81, zi + 2, 2.3, 0.02, 1.5); col.box(cx - 1.2, zi + 1.2, cx + 1.2, zi + 2.8, 1);
        I.spot(cx, za + 4.6, 2.2, 'Browse properties for sale', () => G.homes.realty()); break; }
      case 'food': { const stalls = [['Shawarma & grill', 'شاورما ومشاوي', ['shawarma', 'machboos', 'juice', 'water']], ['Fish & rice', 'سمك وأرز', ['fish', 'machboos', 'water']], ['Breakfast & sweets', 'فطور وحلويات', ['balaleet', 'luqaimat', 'karak']], ['Juice bar', 'عصائر', ['juice', 'laban', 'water']]];
        stalls.forEach(([en, ar, menu], k) => { const x = u.x0 + 4 + k * 8, z = za + 3; A('wood').box(x, 0.55, z, 6, 1.1, 0.9); A('marble').box(x, 1.12, z, 6.1, 0.05, 1.0); A('dark').box(x, 1.6, za + 0.3, 6.5, 3.2, 0.4); A('metal').box(x - 1.5, 1.4, za + 0.7, 1.2, 0.9, 0.5); col.box(x - 3.05, z - 0.45, x + 3.05, z + 0.45, 1.2); col.box(x - 3.25, za, x + 3.25, za + 1, 3);
          sign(I, A, 'food:' + k, x, 4.2, za + 0.55, 5.8, 1.0, two(en, ar, ['#8a1c24', '#0d3b66', '#6b4a14', '#1d6a3a'][k], '#fff', '#e8c46a'), 0, 0.95); sign(I, A, 'foodm:' + k, x + 1.2, 2.6, za + 0.52, 2.6, 1.05, lines('Menu', 'القائمة', menu.map(i => [ITEMS[i].name, fmtQAR(ITEMS[i].price)]), '#17191c', '#f4ead2', '#e1b04a'), 0, 0.8);
          staff(x, za + 2, 0, k % 2 ? 'casual' : 'thobe'); I.spot(x, z + 1.4, 1.7, `Order: ${en}`, menuFor('🍽 ' + en, () => foodItems(menu))); P(x, z + 1.2, PI); });
        for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = u.x0 + 5 + i * 7.2, z = za + 8.5 + j * 4.2; table(x, z, 0.6, 4); lay.tables.push([x, z]); }
        work(u.x1 - 1.6, za + 5.5, 220, 'Food court kitchen'); break; }
      case 'bank': { counter(cx, zb - 3, wd - 6); A('glass').box(cx, 1.6, zb - 3, wd - 6, 1.0, 0.05); for (let k = -1; k <= 1; k++) staff(cx + k * 3.5, zb - 2, PI, k ? 'thobe' : 'abaya');
        for (const x of [u.x0 + 1, u.x0 + 2.3]) { A('dark').box(x, 0.85, f + 0.6, 0.8, 1.7, 0.5); A('screen').box(x, 1.25, f + 0.86, 0.42, 0.32, 0.02); col.box(x - 0.4, f + 0.3, x + 0.4, f + 0.9, 2); }
        for (const x of [cx - 3, cx + 3]) { A('cushion2').box(x, 0.25, zi - 1.5, 3, 0.5, 0.9); col.box(x - 1.5, zi - 1.95, x + 1.5, zi - 1.05, 1); } P(cx - 3.5, zb - 4.4, 0); P(cx + 3.5, zb - 4.4, 0);
        I.spot(cx, zb - 4.4, 2.4, 'Banking services', () => I.bankMenu()); break; }
      case 'cafe': { counter(cx, zb - 3.2, 6); A('metal').box(cx - 2, 1.3, zb - 3.2, 0.6, 0.45, 0.45); A('glass').box(cx + 1.8, 1.3, zb - 3.2, 1.6, 0.5, 0.6); staff(cx, zb - 2.2, PI, 'casual');
        for (let k = 0; k < 4; k++) { const x = u.x0 + 4 + (k % 2) * 8, z = f + 4 + Math.floor(k / 2) * 4.2; table(x, z, 0.6, 4); lay.tables.push([x, z]); } plant(u.x0 + 1, zb - 1.2); plant(u.x1 - 1, zb - 1.2);
        I.spot(cx, zb - 4.6, 1.8, 'Order at the counter', menuFor('☕ ' + u.en, () => foodItems(['karak', 'luqaimat', 'juice', 'balaleet', 'water']))); work(cx + 4, zb - 4.6, 200, 'Café barista'); P(cx - 1.5, zb - 4.6, 0); break; }
      case 'charity': { for (const x of [cx - 4, cx + 4]) { A('wood').box(x, 0.75, zb - 3.5, 2.2, 0.06, 1.0); A('screen').box(x, 1.05, zb - 3.2, 0.7, 0.45, 0.04); A('dark').box(x, 0.37, zb - 3.5, 0.1, 0.74, 0.1); col.box(x - 1.1, zb - 4, x + 1.1, zb - 3, 1); staff(x, zb - 2.5, PI, x < cx ? 'abaya' : 'thobe'); P(x, zb - 4.8, 0); }
        A('green').box(cx, 0.6, f + 2, 0.6, 1.2, 0.6); A('gold').box(cx, 1.22, f + 2, 0.32, 0.04, 0.06); col.box(cx - 0.3, f + 1.7, cx + 0.3, f + 2.3, 1.3);
        I.spot(cx, zb - 4.8, 2.4, 'Donate or volunteer', () => I.charityMenu()); break; }
      case 'prayer': { A('clad').box(17, uh / 2, zi, 0.25, uh, zb - za); col.box(16.85, za, 17.15, zb, uh);
        for (const [x0, x1, women] of [[u.x0, 17, 0], [17, u.x1, 1]]) { const m = (x0 + x1) / 2; for (let z = f + 2.4; z < zb - 1.5; z += 1.4) A('saff').box(m, 0.02, z, x1 - x0 - 1, 0.006, 0.06); const rx = women ? 24.4 : 9.6; A('wood').box(rx, 0.5, f + 0.55, 2.0, 1.0, 0.4); for (let lv = 0; lv < 3; lv++) A('wood').box(rx, 0.12 + lv * 0.36, f + 0.55, 2.0, 0.04, 0.42); col.box(rx - 1, f + 0.3, rx + 1, f + 0.8, 1.1);
          sign(I, A, women ? 'mall:pw' : 'mall:pm', women ? 21.5 : 12.5, 3.1, f, 1.8, 0.45, two(women ? 'Women' : 'Men', women ? 'النساء' : 'الرجال', '#123d33', '#f5efe0'), PI, 0.8);
          I.spot(women ? 21.5 : 12.5, f + 4.5, 2.4, 'Pray (salah)', () => G.prayer.pray(false, null, PI)); }
        for (let z = zb - 6; z < zb - 1.4; z += 0.95) { A('metal').box(u.x0 + 0.3, 0.95, z, 0.24, 0.04, 0.04); A('dark').place(new THREE.CylinderGeometry(0.16, 0.16, 0.3, 12), u.x0 + 1.2, 0.15, z); } A('tile').box(u.x0 + 0.17, 1.1, zb - 3.7, 0.04, 2.2, 5.4); col.box(u.x0, zb - 6.5, u.x0 + 0.5, zb - 1, 1.2);
        I.spot(u.x0 + 2, zb - 3.7, 1.8, 'Make wudu (ablution)', () => G.homes.busy('help', 3, '💧 Making wudu…', () => { G.state.stamina = Math.min(100, G.state.stamina + 15); G.ui.toast('💧 Fresh and ready for prayer.'); }));
        U.pts = []; break; }
      case 'jobs': { for (const x of [cx - 4, cx + 4]) { A('wood').box(x, 0.75, zb - 3.5, 2.2, 0.06, 1.0); A('screen').box(x, 1.05, zb - 3.2, 0.7, 0.45, 0.04); A('dark').box(x, 0.37, zb - 3.5, 0.1, 0.74, 0.1); col.box(x - 1.1, zb - 4, x + 1.1, zb - 3, 1); staff(x, zb - 2.5, PI, x < cx ? 'thobe' : 'abaya'); P(x, zb - 4.8, 0); }
        for (let k = 0; k < 3; k++) { A('frame' in I.mats ? 'frame' : 'dark').box(u.x0 + 0.06, 2, f + 4 + k * 4, 0.04, 1.2, 1.6); A(pcol(I, ['#14506b', '#1d6a3a', '#8a1c24'][k])).box(u.x0 + 0.09, 2, f + 4 + k * 4, 0.02, 1.0, 1.4); }
        I.spot(cx, zb - 4.8, 2.4, 'Talk to a career advisor', () => I.jobsMenu()); break; }
      case 'kids': { const cs = ['#e74c3c', '#f1c40f', '#3498db', '#2ecc71', '#9b59b6', '#e67e22'];
        A(pcol(I, '#3498db')).box(cx, 0.35, zi + 2, 6, 0.7, 4); A(pcol(I, '#f4f1e8')).box(cx, 0.72, zi + 2, 5.6, 0.04, 3.6); for (let k = 0; k < 160; k++) A(pcol(I, cs[k % 6])).place(new THREE.IcosahedronGeometry(0.09, 0), cx - 2.6 + (k % 20) * 0.27, 0.78 + (k % 3) * 0.05, zi + 0.4 + Math.floor(k / 20) * 0.43); col.box(cx - 3, zi, cx + 3, zi + 4, 0.9);
        A(pcol(I, '#e67e22')).box(cx - 5, 1.1, zi - 3, 1.6, 2.2, 1.6); const sl = new THREE.BoxGeometry(0.9, 0.06, 3.2); A(pcol(I, '#f1c40f')).place(sl, cx - 5, 1.1, zi - 0.9, 0, 1, 1, 1, null, -0.55); col.box(cx - 5.8, zi - 3.8, cx - 4.2, zi + 0.6, 2.3);
        for (let k = 0; k < 6; k++) { A(pcol(I, cs[k])).box(cx + 2 + (k % 3) * 1.1, 0.3, zi - 3 + Math.floor(k / 3) * 1.1, 0.9, 0.6, 0.9); } col.box(cx + 1.5, zi - 3.5, cx + 5, zi - 1.4, 0.7);
        for (const x of [u.x0 + 2, u.x0 + 4.4]) { A('wood').box(x, 0.45, zb - 1.2, 2, 0.07, 0.48); lay.benches.push([x - 0.5, zb - 1.2, PI], [x + 0.5, zb - 1.2, PI]); } staff(u.x1 - 2, f + 3, PI, 'abaya'); break; }
    }
    if (U.pts.length || U.market || u.k === 'food') U.visit = true;
  }
  // a patterned frieze above the shops, lit screens in the entrance hall, and signs that show the way
  for (const s of [-1, 1]) A('pattern').box(0, h - 1.6, s * 13.98, w - 0.4, 0.7, 0.02);
  for (const s of [-1, 1]) for (const z of [19, 25, 31]) { A('mlat').box(s * 7.97, 6.2, z, 0.04, 7.5, 3.2); A('gold').box(s * 7.95, 10.05, z, 0.06, 0.2, 3.4); A('gold').box(s * 7.95, 2.35, z, 0.06, 0.2, 3.4); }
  const way = (list, arrow) => (x, W, H) => { x.fillStyle = '#10243a'; x.fillRect(0, 0, W, H); x.fillStyle = '#e8c46a'; x.fillRect(0, 0, W, 10); x.fillRect(0, H - 10, W, 10); x.textBaseline = 'middle';
    const rows = list.slice(0, 5), st = (H - 40) / rows.length; rows.forEach((u, k) => { const y = 20 + st * (k + 0.5); x.fillStyle = '#e8c46a'; x.font = `800 ${Math.round(st * 0.7)}px Segoe UI, Arial`; x.textAlign = 'center'; x.fillText(arrow, 70, y); x.fillStyle = '#fff'; fit(x, u.en, Math.round(st * 0.5), W * 0.5); x.textAlign = 'left'; x.fillText(u.en, 140, y); fit(x, u.ar, Math.round(st * 0.5), W * 0.3); x.textAlign = 'right'; x.fillText(u.ar, W - 30, y); }); };
  const dxo = u => u.door ?? (u.x0 + u.x1) / 2;
  for (const xs of [-24, 24]) { const west = UNITS.filter(u => dxo(u) < xs).sort((a, b) => b.x1 - a.x1), east = UNITS.filter(u => dxo(u) > xs).sort((a, b) => a.x0 - b.x0);
    A('steel').box(xs, h - 1.2, -1.2, 0.03, 2.4, 0.03); A('steel').box(xs, h - 1.2, 1.2, 0.03, 2.4, 0.03); A('dark').box(xs, h - 3.5, 0, 0.12, 2.3, 3.8);
    if (west.length) sign(I, A, 'way:w' + xs, xs + 0.06, h - 3.5, 0, 3.6, 2.1, way(west, '←'), PI / 2, 0.85); if (east.length) sign(I, A, 'way:e' + xs, xs - 0.06, h - 3.5, 0, 3.6, 2.1, way(east, '→'), -PI / 2, 0.85); }
  { const L = UNITS.filter(u => dxo(u) < 0).sort((a, b) => b.x1 - a.x1), R = UNITS.filter(u => dxo(u) > 0).sort((a, b) => a.x0 - b.x0); A('dark').box(0, 9.4, 14.6, 12.4, 2.7, 0.12);
    sign(I, A, 'way:hall', 0, 9.4, 14.66, 12, 2.5, (x, W, H) => { x.fillStyle = '#10243a'; x.fillRect(0, 0, W, H); x.fillStyle = '#e8c46a'; x.fillRect(0, 0, W, 8); x.fillRect(0, H - 8, W, 8); x.textBaseline = 'middle'; x.textAlign = 'center'; fit(x, 'Welcome · أهلاً وسهلاً', 46, W * 0.6); x.fillText('Welcome · أهلاً وسهلاً', W / 2, 36);
      const col = (list, ar, x0) => list.slice(0, 5).forEach((u, k) => { const y = 74 + k * 29; x.fillStyle = '#e8c46a'; x.font = '800 24px Segoe UI, Arial'; x.textAlign = ar === '←' ? 'left' : 'right'; x.fillText(ar, x0, y); x.fillStyle = '#fff'; fit(x, u.en, 24, W * 0.36, 600); x.fillText(u.en, ar === '←' ? x0 + 36 : x0 - 36, y); }); col(L, '←', 24); col(R, '→', W - 24); }, 0, 0.9); }
  I.lay.mallCeil = uh;
}

// ---------- pharmacy: small things that help, paid in cash ----------
function pharmacy(G) {
  const S = G.state, buy = (price, label, fn) => () => { if (!G.eco.spend(price, label)) return; fn(); G.ui.closeAll(); };
  G.ui.menu({ title: '💊 Pharmacy', subtitle: 'Ask the pharmacist. For real illness, see a doctor at a hospital.', items: [
    { label: '🩹 First-aid kit', sub: `${fmtQAR(25)} · +25 health`, action: buy(25, 'First-aid kit', () => { S.health = Math.min(100, S.health + 25); G.ui.toast('🩹 You cleaned and covered the scrapes. +25 health.'); }) },
    { label: '💊 Pain relief tablets', sub: `${fmtQAR(10)} · +10 health`, action: buy(10, 'Pain relief tablets', () => { S.health = Math.min(100, S.health + 10); G.ui.toast('💊 The headache is gone. +10 health.'); }) },
    { label: '🍊 Vitamins', sub: `${fmtQAR(15)} · +30 energy`, action: buy(15, 'Vitamins', () => { S.stamina = Math.min(100, S.stamina + 30); G.ui.toast('🍊 You feel fresh. +30 energy.'); }) },
    { label: '🧴 Sunscreen', sub: `${fmtQAR(20)} · +15 energy outside in the sun`, action: buy(20, 'Sunscreen', () => { S.stamina = Math.min(100, S.stamina + 15); G.ui.toast('🧴 Ready for the Doha sun. +15 energy.'); }) },
  ] });
}
