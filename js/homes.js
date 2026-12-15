// Homes: rooms with windows and a view, furniture the owner can buy, move, rotate and sell, wall colours and floors,
// saved designs, door locks, guests and selling. Rules and prices: data/life.json (the server checks them, server/life.py).
import * as THREE from 'three';
import { GeoAccum } from './geo.js';
import * as T from './textures.js';
import { model, mat, playTV, CHANNELS, DEFAULT_COLOUR } from './furniture.js';
import { FOOD, ITEMS, RECIPES } from './economy.js';
import { fmtQAR, clamp } from './util.js';
import { esc } from './net.js';

const D2R = Math.PI / 180, WT = 0.16; // wall thickness
const FABRICS = ['#f4f1ea', '#d9d2c4', '#b5734f', '#8f4a45', '#7a1d2a', '#8a1538', '#d9b84f', '#5f7f78', '#2f6b3a', '#b9cbd8', '#6f8ea6', '#1f3d5c', '#7d8a92', '#565a60', '#2b2e33', '#6b4a2f'];
export const KIND_ICON = { apartment: '🏢', penthouse: '🌆', villa: '🏡', beach: '🏖', modern: '🏠', mansion: '🏰' };
const std = o => new THREE.MeshStandardMaterial(o);
const rep = (tex, s) => { const t = tex.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(s, s); t.needsUpdate = true; return t; };
const wood = (c, q = 0.42) => () => ({ map: rep(T.planks(), 0.5), color: c, roughness: q }), stone = (c, q) => () => ({ map: rep(T.slabs(), 0.5), color: c, roughness: q });
const FLOOR = { oak: wood(0xd8b183), walnut: wood(0x8d6345), ash: wood(0xd5cfc6), marble: stone(0xffffff, 0.14), sandstone: stone(0xe6cfa6, 0.5), black: stone(0x37393f, 0.1), tile: () => ({ map: rep(T.tiles(), 0.5), roughness: 0.22 }), terra: () => ({ map: rep(T.tiles(), 0.6), color: 0xc9805a, roughness: 0.6 }), mosaic: () => ({ map: rep(T.islamicPattern('#2f6f78', '#efe6d2', 'fl'), 0.5), roughness: 0.3 }), carpetb: () => ({ map: rep(T.pile(), 1), color: 0xdccdb0, roughness: 1 }), carpetr: () => ({ map: rep(T.carpet(), 0.12), roughness: 1 }), concrete: () => ({ map: rep(T.concrete(), 0.25), color: 0xc9c9c6, roughness: 0.28 }) };

// the view outside the windows, painted once for day and once for night
const VIEWS = new Map();
function view(kind, night) {
  const key = kind + night; let t = VIEWS.get(key); if (t) return t;
  const c = document.createElement('canvas'), W = c.width = 2048, H = c.height = 512, x = c.getContext('2d'), R = k => { const v = Math.sin(k * 127.1 + 11.7) * 43758.5; return v - Math.floor(v); }, hz = kind === 'high' ? 0.5 : 0.56;
  const g = x.createLinearGradient(0, 0, 0, H * hz); g.addColorStop(0, night ? '#050a18' : '#5d9fd6'); g.addColorStop(1, night ? '#1c2740' : '#dfe9ea'); x.fillStyle = g; x.fillRect(0, 0, W, H); if (night) for (let k = 0; k < 160; k++) { x.fillStyle = `rgba(255,255,255,${0.2 + R(k) * 0.6})`; x.fillRect(R(k + 9) * W, R(k + 70) * H * hz * 0.9, 1.6, 1.6); }
  const sea = (y0, a, b) => { const s = x.createLinearGradient(0, y0, 0, H); s.addColorStop(0, night ? '#0b1a2c' : a); s.addColorStop(1, night ? '#06101c' : b); x.fillStyle = s; x.fillRect(0, y0, W, H); for (let k = 0; k < 420; k++) { const y = y0 + R(k) * (H - y0); x.fillStyle = night ? 'rgba(150,180,220,.12)' : 'rgba(255,255,255,.25)'; x.fillRect(R(k + 5) * W, y, 8 + (y - y0) * 0.16, 1.5); } };
  const tower = (px, w, h, y0, k) => { x.fillStyle = night ? `hsl(220,25%,${9 + R(k) * 6}%)` : `hsl(${200 + R(k) * 30},${14 + R(k + 1) * 16}%,${56 + R(k + 2) * 18}%)`; x.beginPath(); const s = k % 5; if (s === 0) { x.moveTo(px, y0); x.lineTo(px, y0 - h * 0.85); x.quadraticCurveTo(px + w / 2, y0 - h * 1.12, px + w, y0 - h * 0.85); x.lineTo(px + w, y0); } else if (s === 1) { x.moveTo(px, y0); x.lineTo(px + w * 0.14, y0 - h); x.lineTo(px + w * 0.86, y0 - h); x.lineTo(px + w, y0); } else x.rect(px, y0 - h, w, h); x.fill(); for (let a = 0; a < h / 7; a++) for (let b = 0; b < w / 6; b++) { const q = R(k * 31 + a * 7 + b); if (night ? q > 0.62 : q > 0.3) { x.fillStyle = night ? `rgba(255,${205 + R(a + b) * 40},140,${0.5 + R(a * b) * 0.5})` : 'rgba(40,62,84,.32)'; x.fillRect(px + w * 0.12 + b * 6 * 0.8, y0 - h * 0.9 + a * 6.2, 3.2, 3.6); } } };
  const palm = (px, y, s) => { x.strokeStyle = night ? '#141a14' : '#7d6240'; x.lineWidth = s * 0.07; x.beginPath(); x.moveTo(px, y); x.quadraticCurveTo(px + s * 0.06, y - s * 0.5, px, y - s); x.stroke(); x.strokeStyle = night ? '#101a12' : '#4d7a35'; x.lineWidth = s * 0.05; for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28; x.beginPath(); x.moveTo(px, y - s); x.quadraticCurveTo(px + Math.cos(a) * s * 0.3, y - s * 1.2 + Math.sin(a) * s * 0.1, px + Math.cos(a) * s * 0.5, y - s * 0.86 + Math.sin(a) * s * 0.1); x.stroke(); } };
  if (kind === 'sea') { sea(H * hz, '#3f9fb8', '#8fd0cf'); x.fillStyle = night ? '#2a2620' : '#eddcb4'; x.beginPath(); x.moveTo(0, H); for (let k = 0; k <= 32; k++) x.lineTo(k * 64, H * 0.77 + Math.sin(k * 0.8) * 9); x.lineTo(W, H); x.fill(); x.strokeStyle = night ? 'rgba(200,220,240,.25)' : 'rgba(255,255,255,.85)'; x.lineWidth = 4; x.beginPath(); for (let k = 0; k <= 64; k++) x.lineTo(k * 32, H * 0.765 + Math.sin(k * 0.4) * 9); x.stroke(); for (let k = 0; k < 3; k++) { const px = 330 + k * 640, y = H * (hz + 0.035), s = 26; x.fillStyle = night ? '#1a1410' : '#6b3f1f'; x.beginPath(); x.moveTo(px - s * 1.4, y - 6); x.quadraticCurveTo(px, y + s * 0.6, px + s * 1.5, y - 12); x.lineTo(px + s, y); x.fill(); x.fillStyle = night ? '#39414d' : '#f7f1e2'; x.beginPath(); x.moveTo(px - 4, y - s * 2); x.quadraticCurveTo(px + s, y - s, px + s * 0.6, y - 6); x.lineTo(px - s * 0.7, y - 5); x.fill(); } for (let k = 0; k < 14; k++) tower(1500 + k * 30, 18 + R(k) * 12, 20 + R(k + 3) * 46, H * hz, k); for (let k = 0; k < 9; k++) palm(60 + k * 233 + R(k) * 70, H * 0.9, 100 + R(k + 7) * 60); }
  else if (kind === 'high') { sea(H * hz, '#4f9fb4', '#2f7f93'); x.fillStyle = night ? '#10161f' : '#cfc3ab'; x.beginPath(); x.moveTo(0, H); for (let k = 0; k <= 40; k++) x.lineTo(k * 52, H * (0.64 + 0.09 * Math.sin(k * 0.31 + 1) + 0.02 * Math.sin(k * 1.7))); x.lineTo(W, H); x.fill(); for (let k = 0; k < 190; k++) { const px = R(k) * W, d = R(k + 400), y = H * (0.72 + d * 0.27), w = 12 + d * 34; x.fillStyle = night ? `hsl(220,18%,${8 + R(k + 1) * 7}%)` : `hsl(${32 + R(k) * 12},${16 + R(k + 2) * 18}%,${62 + R(k + 5) * 22}%)`; x.fillRect(px, y - w * 0.45, w, w * 0.5); if (night) { x.fillStyle = 'rgba(255,214,140,.8)'; for (let a = 0; a < 5; a++) x.fillRect(px + R(a + k) * w, y - w * 0.4 + R(a * k) * w * 0.4, 2, 2); } } for (let k = 0; k < 46; k++) { const u = (k * 0.618 % 1) * W; tower(u, 26 + R(k) * 26, 60 + R(k + 3) * 170, H * (0.66 + R(k + 9) * 0.06), k); } if (night) { x.strokeStyle = 'rgba(255,200,120,.55)'; x.lineWidth = 3; x.beginPath(); for (let k = 0; k <= 64; k++) x.lineTo(k * 32, H * (0.66 + 0.09 * Math.sin(k * 0.194 + 1))); x.stroke(); } }
  else { for (let k = 0; k < 26; k++) tower((k * 0.618 % 1) * W, 20 + R(k) * 18, 24 + R(k + 3) * 80, H * hz, k); x.fillStyle = night ? '#101a10' : '#86a85a'; x.fillRect(0, H * 0.7, W, H); for (let k = 0; k < 900; k++) { x.fillStyle = night ? 'rgba(40,60,30,.4)' : `hsla(${80 + R(k) * 30},40%,${30 + R(k + 1) * 24}%,.5)`; x.fillRect(R(k + 2) * W, H * (0.71 + R(k + 3) * 0.29), 5, 3); } x.fillStyle = night ? '#23201b' : '#eadfc6'; x.fillRect(0, H * 0.55, W, H * 0.16); x.fillStyle = night ? '#2e2a24' : '#f6efdf'; x.fillRect(0, H * 0.54, W, 7); for (let k = 0; k < 32; k++) { x.fillStyle = night ? '#1b1915' : '#dccfae'; x.fillRect(k * 64, H * 0.55, 5, H * 0.16); if (night && k % 4 === 0) { const q = x.createRadialGradient(k * 64 + 32, H * 0.59, 2, k * 64 + 32, H * 0.62, 60); q.addColorStop(0, 'rgba(255,214,140,.9)'); q.addColorStop(1, 'rgba(255,214,140,0)'); x.fillStyle = q; x.fillRect(k * 64 - 40, H * 0.5, 150, 130); } } for (let k = 0; k < 150; k++) { x.fillStyle = night ? '#0f1a0e' : `hsl(${95 + R(k) * 25},38%,${26 + R(k + 1) * 16}%)`; x.beginPath(); x.arc(R(k + 3) * W, H * 0.72 + R(k) * 8, 10 + R(k + 5) * 14, 0, 7); x.fill(); if (!night && k % 3 === 0) { x.fillStyle = ['#e0487a', '#f2b63c', '#ffffff'][k % 9 / 3 | 0]; x.fillRect(R(k + 3) * W, H * 0.71, 4, 4); } } for (let k = 0; k < 13; k++) palm(80 + k * 160 + R(k) * 60, H * 0.78, 130 + R(k + 7) * 80); }
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(-2, 1); VIEWS.set(key, t); return t;
}

export class Homes {
  constructor(G) { this.G = G; this.walls = new Map(); this.floors = new Map(); this.guest = null; this.items = []; this.deco = null; this.t = 0; }
  get C() { return this.G.life.homes; }
  kind(poi) { return this.C.kinds[poi.kind] || this.C.kinds.apartment; }
  poiOf(pid) { return this.G.world.pois.find(p => p.id === pid); }
  inside() { return this.G.mode === 'inside' && this.G.interiors.poi?.type === 'property'; }
  get mine() { const p = this.G.interiors.poi; return !!p && !this.guest && this.G.state.properties.includes(p.id); }

  // ---------- data ----------
  starter(pid) { // what a home looks like before the owner changes anything
    const k = this.kind(this.poiOf(pid)), it = k.it.map(i => [i[0], i[1], i[2], i[3], i[4] || '', 0]), old = this.G.state.furniture[pid] || {};
    for (const q of ['chandelier', 'art']) if (old[q] && !it.some(i => i[0] === q)) it.push([q, null, null, 0, '', 0]);
    return { it, w: {}, f: {}, wp: [], fp: [], lock: 1, ds: [], n: Object.values(old).filter(Boolean).length };
  }
  data(pid) { const S = this.G.state; return S.homes[pid] || this.starter(pid); }
  h() { const p = this.G.interiors.poi; return this.guest ? this.guest.h : this.data(p.id); }
  // every change goes through here: the server decides online, the same rules run on the device offline
  async act(a, m) {
    const G = this.G; let r;
    if (G.eco.online) r = await G.eco._send(a, m);
    else { try { r = { ok: true, d: this.local(a, m) || {} }; } catch (e) { if (!e.rule) throw e; G.ui.toast('❌ ' + e.message); G.audio.error(); return { ok: false, err: e.message }; } }
    return r;
  }
  local(a, m) {
    const S = this.G.state, C = this.C, no = t => { throw Object.assign(new Error(t), { rule: true }); };
    if (!S.properties.includes(m.prop)) no('This is not your home'); const h = S.homes[m.prop] = this.data(m.prop), P = this.poiOf(m.prop), K = this.kind(P);
    const pay = (n, why) => { if (!this.G.eco._payFunds(n)) no('Not enough funds (cash + bank)'); this.G.eco.log(-n, why); }, at = m.x === null || m.x === undefined ? [null, null, 0] : [+m.x.toFixed(2), +m.z.toFixed(2), ((m.r % 360) + 360) % 360], it = h.it[m.k], f = C.items[m.i];
    const finish = (what, own, val, price, why) => { if (!h[own].includes(val)) { pay(price, why); h[own].push(val); } for (const r of m.room === 'all' ? K.rooms.keys() : [m.room]) h[what][r] = val; };
    switch (a) {
      case 'hbuy': if (h.it.length >= C.max) no('Your home is full. Sell something first'); pay(f[2], f[0]); h.it.push([m.i, ...at, m.c || '', 0]); h.n = (h.n || 0) + 1; if (m.i === 'chandelier' || m.i === 'art') (S.furniture[m.prop] ||= {})[m.i] = true; return { k: h.it.length - 1 };
      case 'hmove': it.splice(1, 3, ...at); return;
      case 'hsell': { const n = Math.floor(f[2] * C.sellBack); h.it.splice(m.k, 1); S.money += n; this.G.eco.log(n, 'Sold: ' + f[0]); return { amt: n }; }
      case 'hset': it[5] = m.on; return;
      case 'hwall': return finish('w', 'wp', m.c, C.paint, 'Wall paint');
      case 'hfloor': return finish('f', 'fp', m.f, C.floor, 'New flooring');
      case 'hlock': h.lock = m.lock ? 1 : 0; return;
      case 'hsave': h.ds[Math.min(m.slot, h.ds.length)] = { n: m.name, it: h.it.filter(i => i[1] !== null).map(i => i.slice(0, 4)), w: { ...h.w }, f: { ...h.f } }; return;
      case 'hload': { const d = h.ds[m.slot], left = d.it.map(i => [...i]); for (const i of h.it) { const k = left.findIndex(q => q[0] === i[0]); i.splice(1, 3, ...(k >= 0 ? left.splice(k, 1)[0].slice(1, 4) : [null, null, 0])); } h.w = { ...d.w }; h.f = { ...d.f }; return; }
      case 'psell': { const n = this.resale(m.prop); S.properties = S.properties.filter(p => p !== m.prop); delete S.homes[m.prop]; delete S.furniture[m.prop]; for (const c of S.vehicles) if (c.at === m.prop) delete c.at; if (S.home === m.prop) S.home = null; S.bank += n; this.G.eco.log(n, 'Sold property: ' + P.name); return { amt: n }; }
    }
  }
  resale(pid) { const C = this.C; return Math.floor(this.poiOf(pid).price * C.resale + this.data(pid).it.reduce((s, i) => s + (C.items[i[0]]?.[2] || 0), 0) * C.sellBack); }
  rent(pid) { const p = this.poiOf(pid), h = this.G.state.homes[pid], C = this.C; return Math.round((p.rent || 0) * (1 + (h ? Math.min(C.rentBonus, h.it.reduce((s, i) => s + (i[1] !== null ? C.items[i[0]]?.[2] || 0 : 0), 0) / p.price * 2) : 0))); }

  // ---------- building the rooms ----------
  size(poi) { const k = this.kind(poi); return [k.w, k.d, k.h]; }
  build(I, poi) {
    const G = this.G, K = this.K = this.kind(poi); I.ceiling = K.h; I.staff = []; const g = this.g = I.group = new THREE.Group(); G.scene.add(g); this.items = []; this.sit = null;
    // light: daylight from the sky, warm lamps near the rooms the player is in
    this.hemi = new THREE.HemisphereLight(0xfff6e6, 0x7a6a58, 1); g.add(this.hemi); this.lights = []; for (let k = 0; k < 4; k++) { const l = new THREE.PointLight(0xffe2b8, 20, 14, 1.5); g.add(l); this.lights.push(l); }
    for (const n of [0, 1]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(70 + n, 70 + n, 60, 40, 1, true), new THREE.MeshBasicMaterial({ map: view(K.view, !!n), side: THREE.BackSide, transparent: !!n, fog: false, toneMapped: false, depthWrite: !n })); m.position.y = K.view === 'high' ? 1 : 4; m.renderOrder = -5 + n; g.add(m); this['sky' + n] = m; }
    this.shell(); this.place();
  }
  wallMat(hex) { let m = this.walls.get(hex); if (!m) this.walls.set(hex, m = std({ color: hex, roughness: 0.92, map: rep(T.plaster(), 0.5) })); return m; }
  floorMat(id) { let m = this.floors.get(id); if (!m) this.floors.set(id, m = std(FLOOR[id]())); return m; }
  // walls, floors, ceilings, windows and fixed kitchen and bathroom
  shell() {
    const K = this.K, h = this.h(), g = this.g; if (this.sh) { g.remove(this.sh); this.sh.traverse(o => o.geometry?.dispose()); } const sh = this.sh = new THREE.Group(); g.add(sh);
    const bins = new Map(), A = k => { let b = bins.get(k); if (!b) bins.set(k, b = new GeoAccum()); return b; }, H = K.h; this.wallRuns = [];
    const opens = [...K.doors.map(d => ({ x: d[0], z: d[1], al: d[2], w: d[3], y0: 0, y1: d[4], door: 1 })), ...K.windows.map(d => ({ x: d[0], z: d[1], al: d[2], w: d[3], y0: d[4], y1: d[5] })), { x: 0, z: K.d / 2, al: 'x', w: 1.3, y0: 0, y1: 2.4, main: 1 }]; this.opens = opens;
    K.rooms.forEach((R, ri) => {
      const [, x0, z0, x1, z1] = R, wk = 'W' + (h.w[ri] || K.wall), fk = 'F' + (h.f[ri] || (R[5] === 'bath' ? 'tile' : R[5] === 'kitchen' && K.floor === 'oak' ? 'tile' : K.floor)), t = WT / 2;
      A(fk).flat(x0, z0, x1, z1, 0); A('#f7f5f0').quad([x0, H, z0], [x1, H, z0], [x1, H, z1], [x0, H, z1]);
      const nx = Math.max(1, Math.round((x1 - x0) / 3)), nz = Math.max(1, Math.round((z1 - z0) / 3)); for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) A('down').place(DOWN(), x0 + (a + 0.5) * (x1 - x0) / nx, H - 0.012, z0 + (b + 0.5) * (z1 - z0) / nz);
      for (const [al, line, a, b, dir] of [['x', z0, x0, x1, 1], ['x', z1, x0, x1, -1], ['z', x0, z0, z1, 1], ['z', x1, z0, z1, -1]]) {
        const c = line + dir * t, gaps = opens.filter(o => o.al === al && Math.abs((al === 'x' ? o.z : o.x) - line) < 0.02).map(o => { const m = al === 'x' ? o.x : o.z; return { a: m - o.w / 2, b: m + o.w / 2, y0: o.y0, y1: o.y1, o }; }).filter(q => q.b > a + 0.05 && q.a < b - 0.05).sort((p, q) => p.a - q.a);
        const quad = (k, u, v, y0, y1) => { if (v - u < 0.01 || y1 - y0 < 0.01) return; const B = A(k), s = al === 'x' ? dir > 0 : dir < 0, [p, q] = s ? [u, v] : [v, u], P = (w, y) => al === 'x' ? [w, y, c] : [c, y, w]; B.quad(P(p, y0), P(q, y0), P(q, y1), P(p, y1), [0, y0], [v - u, y0], [v - u, y1], [0, y1]); };
        const bar = (k, u, v, y, hh, dp) => { const m = (u + v) / 2; al === 'x' ? A(k).box(m, y, c + dir * dp / 2, v - u, hh, dp) : A(k).box(c + dir * dp / 2, y, m, dp, hh, v - u); }, skirt = (u, v) => { if (v - u > 0.05) bar('#ffffff', u, v, 0.05, 0.1, 0.016); };
        bar('#ffffff', a + t, b - t, H - 0.03, 0.06, 0.12); bar('#ffffff', a + t, b - t, H - 0.09, 0.06, 0.06);
        let u = a + t; for (const q of gaps) { const p = Math.max(q.a, a + t), e = Math.min(q.b, b - t); quad(wk, u, p, 0, H); quad(wk, p, e, 0, q.y0); quad(wk, p, e, q.y1, H); skirt(u, p); if (q.y0 > 0) skirt(p, e); this.wallRuns.push({ al, c, dir, a: u, b: p, ri }); u = e; } quad(wk, u, b - t, 0, H); skirt(u, b - t); this.wallRuns.push({ al, c, dir, a: u, b: b - t, ri });
      }
    });
    for (const o of opens) { // frames, glass and the front door
      const X = o.al === 'x', f = o.main ? 'wood:#5a3a22' : '#f4f2ec', B = (k, u, y, w, hh, d, off = 0) => X ? A(k).box(o.x + u, y, o.z + off, w, hh, d) : A(k).box(o.x + off, y, o.z + u, d, hh, w), hw = o.w / 2, T2 = WT + 0.03, mid = (o.y0 + o.y1) / 2, hh = o.y1 - o.y0;
      B(f, -hw + 0.025, mid, 0.05, hh, T2); B(f, hw - 0.025, mid, 0.05, hh, T2); B(f, 0, o.y1 - 0.025, o.w, 0.05, T2); if (o.y0 > 0) B(f, 0, o.y0 + 0.02, o.w + 0.1, 0.04, T2 + 0.06);
      if (o.main) { B('wood:#5a3a22', 0, 1.18, 1.2, 2.34, 0.06, 0.03); for (const s of [-1, 1]) for (const y of [0.65, 1.7]) B('wood:#7a5232', s * 0.29, y, 0.46, 0.85, 0.02, -0.01); B('gold', 0.48, 1.1, 0.04, 0.22, 0.05, -0.03); B('#0c0d0f', 1.45, 1.45, 0.24, 0.34, 0.02, -WT / 2 - 0.012); B('tv', 1.45, 1.45, 0.2, 0.28, 0.004, -WT / 2 - 0.026); }
      else if (!o.door) { const n = Math.max(1, Math.round(o.w / 1.5)); for (let k = 1; k < n; k++) B('#2b2e33', -hw + o.w * k / n, mid, 0.04, hh, 0.05); if (hh > 2.6) B('#2b2e33', 0, o.y1 - 0.75, o.w, 0.04, 0.05); B('glass', 0, mid, o.w, hh, 0.012);
        const ri = K.rooms.findIndex(r => X ? o.x > r[1] && o.x < r[3] && (Math.abs(o.z - r[2]) < 0.02 || Math.abs(o.z - r[4]) < 0.02) : o.z > r[2] && o.z < r[4] && (Math.abs(o.x - r[1]) < 0.02 || Math.abs(o.x - r[3]) < 0.02)), room = K.rooms[ri], inn = X ? -Math.sign(o.z) : -Math.sign(o.x), pl = (k, a, b, r, hq) => X ? A(k).place(new THREE.CylinderGeometry(r, r * 1.12, hq, 8, 1, true), o.x + a, hq / 2 + 0.02, o.z + inn * b) : A(k).place(new THREE.CylinderGeometry(r, r * 1.12, hq, 8, 1, true), o.x + inn * b, hq / 2 + 0.02, o.z + a);
        if (room && !room[5]) { const top = Math.min(H - 0.16, o.y1 + 0.22), m = X ? o.x : o.z, lo = (X ? room[1] : room[2]) + 0.12 - m, hi = (X ? room[3] : room[4]) - 0.12 - m, cc = K.curtain || '#d9cbb2', n = Math.min(9, Math.max(5, Math.round(o.w * 1.5))); for (const s of [-1, 1]) for (let k = 0; k < n; k++) { const u = s * (hw + 0.3 - k * 0.075); if (u > lo && u < hi) pl('fab:' + (k % 2 ? cc : shadeHex(cc, 0.9)), u, 0.19 + (k % 2) * 0.03, 0.05, top); } B('gold', (Math.max(lo, -hw - 0.42) + Math.min(hi, hw + 0.42)) / 2, top + 0.02, Math.min(hi, hw + 0.42) - Math.max(lo, -hw - 0.42), 0.03, 0.03, inn * 0.2); }
        const out = X ? Math.sign(o.z) : Math.sign(o.x), L = 2.6, w = o.w * 0.94; (X ? A('sun').quad([o.x - w / 2, 0.02, o.z - out * 0.2], [o.x + w / 2, 0.02, o.z - out * 0.2], [o.x + w / 2 + 0.5, 0.02, o.z - out * L], [o.x - w / 2 + 0.5, 0.02, o.z - out * L]) : A('sun').quad([o.x - out * 0.2, 0.02, o.z - w / 2], [o.x - out * 0.2, 0.02, o.z + w / 2], [o.x - out * L, 0.02, o.z + w / 2 + 0.5], [o.x - out * L, 0.02, o.z - w / 2 + 0.5])); }
    }
    for (const [, x0, z0, x1, z1] of K.rooms) {
      const a = x0 + WT / 2, b = x1 - WT / 2, c = z0 + WT / 2, d = z1 - WT / 2, E = A('edge'), q = (p, r, s, t) => E.quad(p, r, s, t, [0, 0], [1, 0], [1, 1], [0, 1]), w = 0.55, e = 0.006;
      q([b, e, c], [a, e, c], [a, e, c + w], [b, e, c + w]); q([a, e, d], [b, e, d], [b, e, d - w], [a, e, d - w]); q([a, e, c], [a, e, d], [a + w, e, d], [a + w, e, c]); q([b, e, d], [b, e, c], [b - w, e, c], [b - w, e, d]);
      const y = H - 0.004; q([a, y, c], [b, y, c], [b, y, c + w], [a, y, c + w]); q([b, y, d], [a, y, d], [a, y, d - w], [b, y, d - w]); q([a, y, d], [a, y, c], [a + w, y, c], [a + w, y, d]); q([b, y, c], [b, y, d], [b - w, y, d], [b - w, y, c]);
      const v = 0.4, o = 0.004; for (const [X, Z, sx, sz] of [[a, c, 1, 1], [b, c, -1, 1], [a, d, 1, -1], [b, d, -1, -1]]) { E.quad([X, 0, Z + sz * o], [X, H, Z + sz * o], [X + sx * v, H, Z + sz * o], [X + sx * v, 0, Z + sz * o], [0, 0], [1, 0], [1, 1], [0, 1]); E.quad([X + sx * o, 0, Z], [X + sx * o, H, Z], [X + sx * o, H, Z + sz * v], [X + sx * o, 0, Z + sz * v], [0, 0], [1, 0], [1, 1], [0, 1]); }
    }
    { const x = -1.75, z = K.d / 2 - WT / 2; A('#ffffff').box(x, 1.06, z - 0.02, 1.06, 2.12, 0.04); A('#8b6f52').box(x, 1.02, z - 0.045, 0.92, 2.02, 0.03); for (const y of [0.6, 1.5]) A('#7b6148').box(x, y, z - 0.065, 0.66, 0.66, 0.012); A('metal').box(x + 0.36, 1.02, z - 0.085, 0.13, 0.025, 0.04); }
    this.kitchen(A); this.bath(A);
    this.sunMat ||= new THREE.MeshBasicMaterial({ color: 0xffe9bf, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, map: gradient() });
    for (const [k, b] of bins) { if (!b.count) continue; const m = new THREE.Mesh(b.toGeometry(), k[0] === 'W' ? this.wallMat(k.slice(1)) : k[0] === 'F' ? this.floorMat(k.slice(1)) : k === 'down' ? (this.downMat ||= std({ color: 0xffffff, emissive: 0xfff1d6, emissiveIntensity: 1.4 })) : k === 'sun' ? this.sunMat : k === 'edge' ? Homes.shade(1) : mat(k)); m.receiveShadow = k !== 'sun' && k !== 'edge'; if (k === 'edge') m.renderOrder = 1; if (k === 'sun') m.renderOrder = 3; if (k === 'glass') m.renderOrder = 4; sh.add(m); }
  }
  local2(x, z, r) { const c = Math.cos(r * D2R), s = Math.sin(r * D2R); return (u, v) => [x + u * c + v * s, z - u * s + v * c]; }
  kitchen(A) {
    const [x, z, r, L] = this.K.kit, P = this.local2(x, z, r), R = r * D2R, B = (k, u, y, v, w, h, d) => { const p = P(u, v); A(k).box(p[0], y, p[1], w, h, d, R); }, n = Math.round(L / 0.6), w = L / n, open = this.opens.some(o => !o.door && !o.main && Math.abs((o.al === 'z' ? o.x - x : o.z - z)) < 0.7 && Math.abs(o.al === 'z' ? o.z - z : o.x - x) < (L + o.w) / 2);
    B('#e9e6df', 0, 0.47, -0.02, L, 0.8, 0.58); B('#2b2e33', 0, 0.04, -0.06, L, 0.08, 0.5); B('marble', 0, 0.9, 0, L + 0.03, 0.04, 0.64); B('marble', 0, 1.17, -0.31, L, 0.5, 0.02); const hob = Math.floor(n * 0.7), sink = Math.floor(n * 0.25); this.hobAt = P(-L / 2 + w * (hob + 0.5), 0.75);
    for (let k = 0; k < n; k++) { const u = -L / 2 + w * (k + 0.5); B(k === hob ? '#15171a' : '#f6f4ee', u, 0.47, 0.275, w - 0.015, 0.76, 0.02); B('metal', u, 0.78, 0.293, 0.16, 0.014, 0.016); if (!open && k !== hob) { B('#f6f4ee', u, 1.85, -0.16, w - 0.012, 0.72, 0.33); B('metal', u, 1.53, 0.012, 0.14, 0.012, 0.014); } }
    const hu = -L / 2 + w * (hob + 0.5), su = -L / 2 + w * (sink + 0.5); B('#0e0f11', hu, 0.925, 0, 0.56, 0.012, 0.5); for (const a of [-0.14, 0.14]) for (const b of [-0.12, 0.12]) { const p = P(hu + a, b); A('#3a3d42').place(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 18), p[0], 0.934, p[1]); } if (!open) { B('metal:#b9bec3', hu, 1.6, -0.1, w, 0.08, 0.45); B('metal:#b9bec3', hu, 1.95, -0.2, 0.26, 0.62, 0.22); }
    B('metal:#8f959b', su, 0.924, 0.02, 0.5, 0.006, 0.4); B('#6f767c', su, 0.928, 0.02, 0.44, 0.004, 0.34); { const p = P(su, -0.2); A('metal').place(new THREE.CylinderGeometry(0.014, 0.018, 0.3, 10), p[0], 1.06, p[1]); B('metal', su, 1.2, -0.11, 0.022, 0.022, 0.2); } const kt = P(-L / 2 + 0.3, -0.05); A('metal').place(new THREE.CylinderGeometry(0.07, 0.085, 0.18, 16), kt[0], 1.01, kt[1]); this.kitBox = [x, z, L, 0.66, r];
  }
  bath(A) {
    const [x, z, r] = this.K.bath, P = this.local2(x, z, r), R = r * D2R, B = (k, u, y, v, w, h, d) => { const p = P(u, v); A(k).box(p[0], y, p[1], w, h, d, R); }, C = (k, g, u, y, v, sx = 1, sy = 1, sz = 1) => { const p = P(u, v); A(k).place(g, p[0], y, p[1], R, sx, sy, sz); };
    B('#4a3020', 0, 0.5, -0.14, 0.95, 0.5, 0.48); B('marble', 0, 0.77, -0.12, 1.0, 0.04, 0.54); C('#ffffff', new THREE.SphereGeometry(0.2, 20, 10, 0, 6.2832, Math.PI / 2, Math.PI / 2), 0, 0.93, -0.08, 1.1, 0.75, 0.85); C('#ffffff', new THREE.TorusGeometry(0.19, 0.016, 8, 26).rotateX(Math.PI / 2), 0, 0.93, -0.08, 1.1, 1, 0.85); B('metal', 0, 0.97, -0.28, 0.03, 0.34, 0.03); B('metal', 0, 1.12, -0.2, 0.025, 0.025, 0.18); B('gold', 0, 1.6, -0.31, 0.96, 1.01, 0.02); B('mirror', 0, 1.6, -0.297, 0.9, 0.95, 0.01); B('glow', 0, 2.17, -0.28, 0.8, 0.05, 0.05);
    B('#ffffff', -1.15, 0.62, -0.23, 0.42, 0.42, 0.17); C('#ffffff', new THREE.CylinderGeometry(0.2, 0.14, 0.38, 22), -1.15, 0.2, 0.02, 1, 1, 1.25); C('#f4f4f2', new THREE.CylinderGeometry(0.21, 0.21, 0.035, 24), -1.15, 0.41, 0.02, 1, 1, 1.25); B('metal', -1.15, 0.84, -0.23, 0.08, 0.02, 0.05); B('metal', -0.78, 0.6, -0.3, 0.03, 0.2, 0.03);
    B('#e9e6df', 1.15, 0.03, 0.06, 0.95, 0.06, 0.9); B('glass', 0.67, 1.05, 0.06, 0.014, 2, 0.9); B('metal', 0.67, 2.06, 0.06, 0.03, 0.03, 0.9); B('metal', 1.2, 1.4, -0.29, 0.03, 1.4, 0.03); B('metal', 1.2, 2.1, -0.15, 0.03, 0.03, 0.3); C('metal', new THREE.CylinderGeometry(0.11, 0.11, 0.02, 20), 1.2, 2.07, -0.01); const p = P(0, 0.62); this.washAt = p; this.bathBox = [[x, z, 0.95, 0.8, 0, -0.1], [x, z, 0.46, 0.8, -1.15, -0.1], [x, z, 0.03, 0.9, 0.67, 0.06]].map(([a, b, w, d, u, v]) => { const q = P(u, v); return [q[0], q[1], w, d, r]; });
  }
  // furniture meshes, collisions and things to do
  place() {
    const G = this.G, I = G.interiors, K = this.K, C = this.C, h = this.h(), col = I.col; for (const o of this.items) this.drop(o); this.items = []; I.spots = []; col.clear(); const t = WT / 2;
    for (const al of ['x', 'z']) { // walls keep people and the camera inside; doors stay open
      const lines = new Map(); for (const [, x0, z0, x1, z1] of K.rooms) for (const [a, l, u, v] of [['x', z0, x0, x1], ['x', z1, x0, x1], ['z', x0, z0, z1], ['z', x1, z0, z1]]) if (a === al) { const k = l.toFixed(2); if (!lines.has(k)) lines.set(k, []); lines.get(k).push([u, v]); }
      for (const [k, runs] of lines) { const l = +k, gaps = this.opens.filter(o => o.door && o.al === al && Math.abs((al === 'x' ? o.z : o.x) - l) < 0.02).map(o => { const m = al === 'x' ? o.x : o.z; return [m - o.w / 2 + 0.05, m + o.w / 2 - 0.05]; }).sort((a, b) => a[0] - b[0]); for (const [u, v] of runs) { let s = u - t; for (const q of [...gaps.filter(q => q[1] > u && q[0] < v), [v + t, 0]]) { const e = Math.min(q[0], v + t); if (e - s > 0.02) al === 'x' ? col.box(s, l - t, e, l + t, K.h) : col.box(l - t, s, l + t, e, K.h); s = Math.max(s, q[1]); } } }
    }
    const solid = ([x, z, w, d, r], y = 0.95) => col.rbox(x, z, w, d, r * D2R, y); solid(this.kitBox); for (const b of this.bathBox) solid(b, 1.8);
    this.shadows();
    h.it.forEach((it, k) => { if (it[1] === null || !C.items[it[0]]) return; const o = this.make(it, k); this.g.add(o.g); this.items.push(o); });
    for (const o of this.items) if (o.f[7] === 'floor' && o !== this.deco?.ghost) { const b = o.f[5] > 1 ? Math.min(o.f[4], 99) : 0; void b; if (o.it[0] === 'sofal') { const q = this.local2(o.it[1], o.it[2], o.it[3]); for (const [u, v, w, d] of [[0, -0.525, 2.75, 0.9], [0.925, 0.45, 0.9, 1.1]]) { const p = q(u, v); col.rbox(p[0], p[1], w, d, o.it[3] * D2R, 0.85); } } else if (Math.max(o.f[4], o.f[5]) < 0.5) col.circle(o.it[1], o.it[2], o.f[4] / 2, o.f[6]); else col.rbox(o.it[1], o.it[2], o.f[4] - 0.06, o.f[5] - 0.06, o.it[3] * D2R, o.f[6]); }
    this.spots(); this.sig = JSON.stringify(h.it);
  }
  // soft contact shadows under everything that stands on the floor
  shadows() {
    if (this.shd) { this.g.remove(this.shd); this.shd.geometry.dispose(); } const A = new GeoAccum(), put = (x, z, w, d, r, up = 0.022) => { const q = this.local2(x, z, r), a = w / 2 + 0.2, b = d / 2 + 0.2, p = (u, v) => { const t = q(u, v); return [t[0], up, t[1]]; }; A.quad(p(-a, b), p(a, b), p(a, -b), p(-a, -b)); };
    for (const it of this.h().it) { const f = this.C.items[it[0]]; if (it[1] === null || !f || f[7] !== 'floor') continue; if (it[0] === 'sofal') { const q = this.local2(it[1], it[2], it[3]), a = q(0, -0.525), b = q(0.925, 0.45); put(a[0], a[1], 2.8, 0.95, it[3]); put(b[0], b[1], 0.95, 1.1, it[3]); } else put(it[1], it[2], f[4], f[5], it[3]); }
    put(...this.kitBox, 0.008); for (const b of this.bathBox.slice(0, 2)) put(...b, 0.008); this.shd = new THREE.Mesh(A.toGeometry(), Homes.shade(0)); this.shd.renderOrder = 2; this.g.add(this.shd);
  }
  make(it, k) { const f = this.C.items[it[0]], lit = f[8] === 'tv' || f[8] === 'lamp' ? (it[5] === 0 ? 0 : it[5] || 0) : 0, on = f[8] === 'lamp' ? (lit === 9 ? 0 : 1) : lit, g = model(it[0], it[4], on), K = this.K; g.position.set(it[1], f[7] === 'ceil' ? K.h : f[7] === 'wall' ? MOUNT[it[0]] || 1.6 : 0, it[2]); g.rotation.y = it[3] * D2R; return { it, k, f, g, on }; }
  drop(o) { this.g.remove(o.g); o.g.traverse(m => m.geometry?.dispose()); }
  leave() { if (this.deco) this.endDeco(); this.sit = null; this.guest = null; this.items = []; this.sh = this.shd = null; }
  sync() { if (this.mine && this.sig !== JSON.stringify(this.h().it)) this.redo(); } // a guest switched something
  redo(shell) { if (!this.inside() || !this.g?.parent) return; if (shell) this.shell(); const s = this.sit; this.place(); if (s) this.sit = s; }

  // ---------- using the home ----------
  spots() {
    const G = this.G, I = G.interiors, K = this.K, own = this.mine, add = (x, z, r, label, action, quiet = true) => I.spots.push({ x, z, r, label, action, quiet });
    add(0, K.d / 2 - 0.85, 1.3, 'Go out to the street', () => I.exit(), false); const tour = !own && !this.guest;
    add(1.5, K.d / 2 - 0.75, 1, own ? 'Home control panel' : tour ? `For sale: ${fmtQAR(I.poi.price)}` : `Home of ${this.guest.ownerName}`, () => own ? this.panel() : tour ? I.buyProperty(I.poi) : this.guestPanel(), false);
    if (!tour) add(-1.75, K.d / 2 - 0.75, 1, `Go to the garage (${own ? G.cars.inGarage(I.poi.id).length : (this.guest.cars || []).length} of ${K.garage} places used)`, () => { const p = I.poi, g = this.guest; if (this.sit) this.stand(); G.cars.enterGarage(p, g); }, false);
    add(this.hobAt[0], this.hobAt[1], 1, 'Cook a meal', () => this.cook()); add(this.washAt[0], this.washAt[1], 0.9, 'Wash (wudu)', () => this.wash());
    for (const o of this.items) {
      const [id, x, z, r] = o.it, f = o.f, use = f[8]; if (!use) continue; const q = this.local2(x, z, r), name = f[0];
      const act = { sit: ['Sit down', () => this.sitOn(o)], sitlow: ['Sit in the majlis', () => this.sitOn(o)], sleep: ['Sleep' + (own ? ' & save' : ''), () => I.sleep(own)], gahwa: ['Pour Arabic coffee (gahwa)', () => this.gahwa(o)], desk: ['Use the computer', () => G.ui.openPhone(G.state.businesses.length ? 'business' : 'bank')], tv: [() => o.on ? `TV: ${CHANNELS[o.on]} — change channel` : 'Switch on the TV', () => this.toggle(o)], lamp: [() => o.on ? 'Switch off the light' : 'Switch on the light', () => this.toggle(o)], wardrobe: ['Open the wardrobe', () => G.ui.openWardrobe()], book: ['Read a book', () => this.read()], fridge: ['Open the fridge', () => this.fridge()], cook: ['Cook a meal', () => this.cook()], pray: ['Pray on the rug', () => this.pray(o)], quran: ["Read Qur'an", () => I.readQuran()] }[use]; if (!act) continue;
      const front = f[7] === 'ceil' ? 0 : use === 'pray' ? 0 : f[7] === 'wall' ? 1.3 : f[5] / 2 + 0.35, p = q(0, front); const s = { x: p[0], z: p[1], r: use === 'sleep' || f[4] > 2 ? 1.5 : use === 'lamp' ? 0.95 : 1.15, action: act[1], quiet: true, item: o, w: use === 'lamp' ? 0.5 : use === 'sit' ? (it0(o) === 'officechair' ? 0.8 : 0.2) : 0 }; Object.defineProperty(s, 'label', { get: () => typeof act[0] === 'function' ? act[0]() : `${act[0]}${use === 'sit' ? '' : ''}` }); void name; I.spots.push(s);
    }
  }
  async toggle(o) { // a lamp is on until somebody switches it off (9 = off); TVs step through the channels
    const on = o.f[8] === 'lamp' ? (o.on ? 9 : 0) : (o.on + 1) % CHANNELS.length, i = o.k, p = this.G.interiors.poi; this.G.audio.click(); if (!this.mine && !this.guest) return;
    o.it[5] = on; const r = await this.act('hset', { prop: p.id, k: i, i: o.it[0], on, ...(this.guest ? { o: this.guest.owner } : {}) }); if (r.ok) this.swap(i); if (o.f[8] === 'tv') this.G.ui.toast(on ? '📺 ' + CHANNELS[on] : '📺 TV off', 1.5);
  }
  swap(k) { const n = this.items.findIndex(o => o.k === k); if (n < 0 || !this.h().it[k]) return; const o = this.make(this.h().it[k], k); this.drop(this.items[n]); this.items[n] = o; this.g.add(o.g); this.G.interiors.spots = []; this.spots(); this.sig = JSON.stringify(this.h().it); }
  sitOn(o) {
    const P = this.G.player, [id, x, z, r] = o.it, q = this.local2(x, z, r), low = o.f[8] === 'sitlow', n = { sofa3: 3, sofa2: 2, sofal: 3, majlis: 3 }[id] || 1, W = { sofa3: 1.84, sofa2: 1.24, majlis: 1.5, sofal: 2.5 }[id] || 0; let best = null; // the free place closest to you
    for (let k = 0; k < n; k++) { const u = n > 1 ? -W / 2 + W * (k + 0.5) / n - (id === 'sofal' ? 0.05 : 0) : 0, p = q(u, low ? 0.08 : id === 'sofal' ? -0.42 : 0.06); if ([...(this.G.net?.players.values() || [])].some(m => m.root.visible && Math.hypot(m.pos.x - p[0], m.pos.z - p[1]) < 0.4)) continue; const d = Math.hypot(p[0] - P.pos.x, p[1] - P.pos.z); if (!best || d < best.d) best = { d, p, u }; }
    if (!best) { this.G.ui.toast('All places are taken.'); return; } const out = q(best.u, o.f[5] / 2 + 0.45); P.state = 'sit'; P.busyMode = low ? 'cross' : 'sit'; P.vel.set(0, 0, 0); P.speedH = 0; P.pos.set(best.p[0], low ? 0.3 : id === 'pouf' ? -0.07 : id === 'chair' || id === 'officechair' ? 0.04 : 0.05, best.p[1]); P.yaw = r * D2R; this.sit = { out, t: 0 }; this.G.ui.toast('Press E or move to stand up.', 2);
  }
  stand() { const P = this.G.player, s = this.sit; this.sit = null; if (P.state !== 'sit') return; P.state = 'foot'; P.pos.set(s.out[0], 0, s.out[1]); P.grounded = true; P.vy = 0; this.G.interiors.col.resolve(P.pos, 0.33, 0, 1.8); }
  pray(o) { const P = this.G.player; P.pos.x = o.it[1]; P.pos.z = o.it[2]; this.G.prayer.pray(false); }
  busy(mode, sec, text, done) { const P = this.G.player; if (P.state !== 'foot') return; P.state = 'busy'; P.busyMode = mode; P.vel.set(0, 0, 0); this.G.ui.toast(text, sec); setTimeout(() => { if (P.state === 'busy') { P.state = 'foot'; done && done(); } }, sec * 1000); }
  gahwa(o) { const S = this.G.state, pr = this.G.prayer; if (S.fasting && pr.isFastingHours()) { this.G.ui.toast('🌙 You are fasting — the coffee waits until Maghrib.'); return; } this.busy('talk', 2, '☕ Pouring gahwa with the right hand…', () => { S.stamina = Math.min(100, S.stamina + 25); this.G.ui.toast('☕ Gahwa with cardamom and a date. Alhamdulillah!'); }); void o; }
  wash() { this.busy('carry', 2.5, '💧 Making wudu…', () => { const S = this.G.state; S.stamina = Math.min(100, S.stamina + 15); this.G.ui.toast('💧 Fresh and ready for prayer.'); }); }
  read() { this.busy('carry', 3, '📚 Reading…', () => { const F = ['Qatar\'s dhows still sail every autumn in the traditional dhow festival at Katara.', 'The sidra tree on Qatar\'s logo gave shade to travellers and scholars for centuries.', 'Before oil, pearl divers of Doha stayed at sea for about four months every summer.', 'Al Zubarah fort in the north-west was Qatar\'s first UNESCO World Heritage Site.', 'The oryx, Qatar\'s national animal, can live for weeks without drinking.', 'The Museum of Islamic Art stands on its own island in Doha Bay.']; this.G.ui.toast('📚 ' + F[Math.floor(Math.random() * F.length)], 7); }); }
  fridge() { const G = this.G, S = G.state, items = Object.entries(S.inventory).filter(([k, n]) => n > 0 && FOOD[k]); G.ui.menu({ title: '🧊 Fridge', subtitle: items.length ? 'Choose something to eat or drink.' : 'The fridge is empty. Buy food in a grocery, or cook a meal.', items: [...items.map(([k, n]) => ({ label: `${FOOD[k].icon} ${FOOD[k].name} ×${n}`, sub: `+${FOOD[k].heal} health, +${FOOD[k].stam} energy`, action: () => { G.eco.eat(k); G.ui.closeAll(); } })), { label: '🍳 Cook a meal', action: () => this.cook() }] }); }
  // with ingredients from a supermarket the meal costs nothing more; without them, fresh ingredients are delivered for a price
  cook() { const G = this.G, inv = G.state.inventory, has = i => (inv[i] || 0) > 0, short = n => n.replace(/ \(\d.*\)$/, '');
    G.ui.menu({ title: '🍳 Cook at home', subtitle: 'Cook with groceries from a supermarket, or have fresh halal ingredients delivered. Two portions, enough to share.', items: [['balaleet', 9], ['machboos', 18], ['shawarma', 7], ['fish', 28], ['luqaimat', 5], ['karak', 1]].map(([k, c]) => { const use = RECIPES[k].map(g => g.find(has)), ok = use.every(Boolean);
      return { label: `${FOOD[k].icon} ${FOOD[k].name} ×2`, sub: ok ? `With your groceries: ${use.map(i => short(ITEMS[i].name)).join(', ')}` : `Ingredients delivered ${fmtQAR(c * 2)} · or buy ${RECIPES[k].map(g => short(ITEMS[g[0]].name)).join(', ')} at a supermarket`, action: () => {
        if (ok) { for (const i of use) if (!--inv[i]) delete inv[i]; } else if (!G.eco.spend(c * 2, 'Ingredients')) return;
        G.ui.closeAll(); this.busy('help', 3, `🍳 Cooking ${FOOD[k].name.toLowerCase()}…`, () => { G.eco.addItem(k, 2); G.quests?.emit('cook'); G.ui.toast(`${FOOD[k].icon} Two portions are ready — eat from the fridge, or share one with someone.`, 5); }); } }; }) }); }

  // ---------- control panel ----------
  panel() {
    const G = this.G, S = G.state, p = G.interiors.poi, h = this.h(), C = this.C, on = G.net?.online;
    G.ui.menu({ title: '🏠 ' + p.name, subtitle: `${this.kind(p).label} · ${h.it.length} pieces of furniture · ${h.lock ? '🔒 door locked' : '🔓 door open for everyone'}`, items: [
      { label: '🛋 Decorate this home', sub: 'Buy, move, rotate and sell furniture; walls, floors and designs', action: () => { G.ui.closeAll(); this.startDeco(); } },
      { label: h.lock ? '🔓 Unlock the door' : '🔒 Lock the door', sub: h.lock ? 'Players can then walk in without ringing the bell' : 'Visitors have to ring the bell first', action: async () => { const r = await this.act('hlock', { prop: p.id, lock: h.lock ? 0 : 1 }); if (r.ok) { G.audio.door(); this.panel(); } } },
      { label: '📨 Invite a player to your home', sub: on ? 'Friends and players of this session' : 'Online only', disabled: !on, action: () => this.invite(p.id) },
      { label: '👋 Say goodbye to my guests', sub: 'Everyone else leaves', disabled: !on, action: async () => { const r = await G.net.act('hbye', { prop: p.id }); G.ui.toast(r.ok ? (r.d.n ? `👋 ${r.d.n} guest${r.d.n > 1 ? 's' : ''} left. Ma'a salama!` : 'There are no guests inside.') : '⚠ ' + r.err); } },
      { label: S.home === p.id ? '✅ This is the home you live in' : '🏠 Live here', sub: S.home === p.id ? 'Your other properties earn rent' : `Rent stops for this one (${fmtQAR(this.rent(p.id))} a day)`, action: () => { S.home = p.id; G.net?.saveSoft?.(); this.panel(); } },
      { label: 'Host a majlis for neighbours', sub: `${fmtQAR(300)} · +30 Hasanat (once a day)`, action: () => { if (S.majlisDay === S.day) { G.ui.toast('You already hosted guests today.'); return; } if (G.eco.donate(300, 'Hosting majlis', 30, 'Hosted neighbours with generosity', 'neighbours')) { S.majlisDay = S.day; G.ui.closeAll(); } } },
      { label: '💰 Sell this property', sub: `You receive ${fmtQAR(this.resale(p.id))}, furniture included`, action: () => this.sellHome(p.id) },
    ] }); void C;
  }
  guestPanel() { const g = this.guest; this.G.ui.menu({ title: '🏠 ' + this.G.interiors.poi.name, subtitle: `Home of ${esc(g.ownerName)}. Ahlan wa sahlan! You can sit, watch TV and use the kitchen.`, items: [{ label: '🚪 Leave', action: () => { this.G.ui.closeAll(); this.G.interiors.exit(); } }] }); }
  sellHome(pid) {
    const G = this.G, p = this.poiOf(pid), n = this.resale(pid); G.ui.confirm(`Sell ${p.name} for ${fmtQAR(n)}?`, 'This is 80% of the price plus half the value of the furniture. It cannot be undone.', async () => {
      G.ui.closeAll(); const go = async () => { const r = await this.act('psell', { prop: pid }); if (r.ok) { G.ui.missionBanner('💰 Property sold', `${p.name}: ${fmtQAR(r.d.amt)} was paid to your bank.`, true); G.audio.cash(); G.eco.save(true); } };
      if (this.inside() && G.interiors.poi.id === pid && !this.guest) { G.interiors.exit(); setTimeout(go, 1200); } else go();
    });
  }
  invite(pid) {
    const G = this.G, net = G.net, P = [...net.players.values()].sort((a, b) => net.isFriend(b.id) - net.isFriend(a.id));
    G.ui.menu({ title: '📨 Invite to ' + this.poiOf(pid).name, subtitle: P.length ? 'They can come in for the next 30 minutes.' : 'Nobody else is in your session. Invite friends to the session first (phone → Online).', items: P.map(r => ({ label: (net.isFriend(r.id) ? '★ ' : '') + esc(r.name), action: async () => { G.ui.closeAll(); const q = await net.act('hinvite', { to: r.id, prop: pid }); G.ui.toast(q.ok ? `📨 ${r.name} was invited.` : '⚠ ' + q.err); } })) });
  }
  // at the front door of a property
  async door(p) {
    const G = this.G, S = G.state, net = G.net, own = S.properties.includes(p.id); let ppl = []; if (net?.online) { const r = await net.act('hwho', { prop: p.id }); if (r.ok) ppl = r.d.list; }
    const k = this.kind(p), ring = o => ({ label: `${o.lock ? '🔔 Ring the bell' : '🚪 Walk in'}: ${esc(o.name)}`, sub: o.lock ? 'The owner decides' : 'The door is open', action: async () => { G.ui.closeAll(); const r = await net.act('hring', { to: o.id, prop: p.id }); if (!r.ok) G.ui.toast('⚠ ' + r.err); else if (r.d.home) this.visit(r.d.home); else G.ui.toast(`🔔 You rang the bell. ${o.name} was asked to open.`, 4); } });
    if (own) { const n = G.cars.inGarage(p.id).length; if (!ppl.length && !n) { G.interiors.enter(p); return; } G.ui.menu({ title: '🏠 ' + p.name, items: [{ label: '🔑 Enter your home', action: () => { G.ui.closeAll(); G.interiors.enter(p); } }, { label: '🚗 Open the garage', sub: `${n} of ${k.garage} places used`, action: () => { G.ui.closeAll(); G.cars.enterGarage(p); } }, ...ppl.map(ring)] }); return; }
    G.ui.menu({ title: `${KIND_ICON[p.kind] || '🏠'} ${p.name}`, subtitle: `${k.label} · ${k.rooms.length} rooms · ${Math.round(k.w * k.d)} m² · garage for ${k.garage} car${k.garage > 1 ? 's' : ''} · rent about ${fmtQAR(p.rent)} a day when you do not live there`, items: [
      { label: '👀 Look inside', sub: 'Free viewing with the estate agent', action: () => { G.ui.closeAll(); G.interiors.enter(p); } }, { label: `🔑 Buy for ${fmtQAR(p.price)}`, sub: 'Basic furniture included', action: () => G.interiors.buyProperty(p) }, ...ppl.map(ring)] });
  }
  visit(d) { const p = this.poiOf(d.prop), G = this.G; if (G.mode === 'inside' && G.interiors.poi) { G.interiors.exit(() => this.visit(d)); return; } const far = Math.hypot(p.x - G.player.pos.x, p.z - G.player.pos.z) > 60, go = () => G.interiors.enter(p, d); if (far) G.travel(p.x, p.z, null).then?.(go); else go(); }
  onEvent(m) {
    const G = this.G, net = G.net, I = G.interiors;
    if (m.kind === 'knock') { G.audio.chime(); G.ui.notify(`🔔 ${esc(m.name)} is at the door of ${esc(m.place)}.`, [['Open', () => net.act('hanswer', { to: m.from, ok: true })], ['Not now', () => net.act('hanswer', { to: m.from, ok: false })]], 40); }
    else if (m.kind === 'homeOpen') { G.ui.toast(`🚪 ${m.name} opened the door. Tafaddal!`, 4); this.visit(m); }
    else if (m.kind === 'homeNo') G.ui.toast(`${m.name} cannot open the door right now.`, 4);
    else if (m.kind === 'homeInvite') G.ui.notify(`🏠 ${esc(m.name)} invites you to their home: ${esc(m.place)}.`, [['Visit', () => net.act('hvisit', { to: m.from, prop: m.prop }).then(r => r.ok ? this.visit(r.d.home) : G.ui.toast('⚠ ' + r.err))], ['Later', null]], 60);
    else if (m.kind === 'homeBye') { if (G.mode === 'inside' && I.key() === m.key) { G.ui.toast(`👋 ${m.name} said goodbye. Thank you for your visit!`, 4); if (this.sit) this.stand(); G.ui.closeAll(); I.exit(); } }
    else if (m.kind === 'home') { if (this.guest && I.key() === m.key) { const old = JSON.stringify([this.guest.h.w, this.guest.h.f]); this.guest.h = m.h; this.redo(old !== JSON.stringify([m.h.w, m.h.f])); } }
  }

  // ---------- decorating ----------
  startDeco() { if (!this.mine) return; this.deco = { ghost: null, near: null }; if (!this.bar) { this.bar = document.createElement('div'); this.bar.id = 'deco'; document.body.append(this.bar); this.bar.addEventListener('pointerdown', e => e.stopPropagation()); this.bar.addEventListener('click', e => { const b = e.target.closest('button'); if (b) this.cmd(b.dataset.c); }); } document.body.classList.add('decorating'); this.G.ui.toast('🛋 Walk around and look at a piece of furniture to move or sell it.', 5); this.drawBar(true); }
  endDeco() { this.cancel(); this.mark(null); this.deco = null; this.barKey = ''; document.body.classList.remove('decorating'); this.G.eco.save(true); }
  drawBar(force) {
    const d = this.deco; if (!d) return; const g = d.ghost, n = d.near, touch = this.G.input.touch.on, pad = this.G.pad?.on, B = (c, key, t, cls = '') => `<button data-c="${c}" class="${cls}">${pad ? this.G.pad.decoGlyph(key, !!g) : touch ? '' : `<kbd>${key}</kbd> `}${t}</button>`, store = this.h().it.filter(i => i[1] === null).length, key = (g ? `g${g.it[0]}${g.ok}${g.why}` : `n${n?.k}${store}`) + (pad ? 'p' : ''); if (!force && key === this.barKey) return; this.barKey = key;
    this.bar.innerHTML = g ? `<b>${g.f[1]} ${g.f[0]}${g.buy ? ' · ' + fmtQAR(g.f[2]) : ''}</b>${B('place', 'E', g.buy ? '✔ Buy & place' : '✔ Place', g.ok ? 'go' : 'off')}${B('rot', 'R', '↻ Turn')}${B('fine', 'F', '↻ 15°')}${B('cancel', 'X', '✕ Cancel')}<small>${g.ok ? 'Walk and look around to choose the place' : '⚠ ' + (g.why || 'Not possible here')}</small>`
      : `${n ? `<b>${n.f[1]} ${n.f[0]}</b>${B('move', 'E', '✋ Move')}${B('sell', 'X', `💰 Sell +${fmtQAR(Math.floor(n.f[2] * this.C.sellBack))}`)}${B('store', 'G', '📦 Store')}<i></i>` : ''}${B('buy', '1', '🛒 Furniture')}${B('box', '2', `📦 Storage${store ? ' (' + store + ')' : ''}`)}${B('walls', '3', '🎨 Walls')}${B('floors', '4', '🧱 Floors')}${B('designs', '5', '💾 Designs')}${B('done', '0', '✅ Done', 'go')}`;
  }
  keys() { // returns true while decorating, so the same keys do not open the phone
    const d = this.deco; if (!d) return false; const i = this.G.input; if (this.G.ui.modalOpen) return false; const K = d.ghost ? { KeyE: 'place', KeyR: 'rot', KeyF: 'fine', KeyX: 'cancel', Escape: 'cancel' } : { KeyE: 'move', KeyX: 'sell', KeyG: 'store', Digit1: 'buy', Digit2: 'box', Digit3: 'walls', Digit4: 'floors', Digit5: 'designs', Digit0: 'done', Escape: 'done' };
    for (const k in K) if (i.pressed(k)) { i.consume(k); this.cmd(K[k]); break; } return true;
  }
  async cmd(c) {
    const G = this.G, d = this.deco, p = G.interiors.poi; if (!d || this.wait) return; const g = d.ghost, n = d.near; G.audio.click();
    const run = async (a, m, shell) => { this.wait = true; const r = await this.act(a, { prop: p.id, ...m }); this.wait = false; if (r.ok) this.redo(shell); return r; };
    switch (c) {
      case 'done': this.endDeco(); break;
      case 'buy': this.shop(); break;
      case 'move': if (n) { d.near = null; this.hold(n.it, n.k); } break;
      case 'sell': if (n) { const r = await run('hsell', { k: n.k, i: n.it[0] }); d.near = null; if (r.ok) { G.audio.cash(); G.ui.toast(`💰 Sold for ${fmtQAR(r.d.amt)}.`); } } break;
      case 'store': if (n) { await run('hmove', { k: n.k, i: n.it[0], x: null, z: null, r: 0 }); d.near = null; } break;
      case 'rot': g.r = (Math.round(g.r / 45) * 45 + 45) % 360; break; case 'fine': g.r = (g.r + 15) % 360; break; case 'cancel': this.cancel(); break;
      case 'place': if (!g) break; if (!g.ok) { G.audio.error(); break; } { const at = { x: g.it[1], z: g.it[2], r: g.it[3] }, r = g.buy ? await run('hbuy', { i: g.it[0], c: g.it[4] || undefined, ...at }) : await run('hmove', { k: g.k, i: g.it[0], ...at }); if (r.ok) { if (g.buy) { G.audio.cash(); G.quests?.emit('furnish'); } else G.audio.step(1.4); this.cancel(true); } } break;
      case 'box': { const L = this.h().it.map((i, k) => [i, k]).filter(q => q[0][1] === null); G.ui.menu({ title: '📦 Storage', subtitle: L.length ? 'Choose what to put back.' : 'Storage is empty. Use "Store" to keep furniture you are not using.', items: L.map(([i, k]) => ({ label: `${this.C.items[i[0]][1]} ${this.C.items[i[0]][0]}`, action: () => { G.ui.closeAll(); this.hold(i, k); } })) }); break; }
      case 'walls': this.finishMenu('w'); break; case 'floors': this.finishMenu('f'); break; case 'designs': this.designs(); break;
    }
    if (this.deco) this.drawBar(true);
  }
  shop(group) {
    const G = this.G, I = this.C.items, gs = [...new Set(Object.values(I).map(f => f[3]))];
    if (!group) { G.ui.menu({ title: '🛒 Furniture', subtitle: `${fmtQAR(G.state.money + G.state.bank)} available. Delivered and placed where you want it.`, items: gs.map(k => ({ label: `${Object.values(I).find(f => f[3] === k)[1]} ${k}`, sub: `${Object.values(I).filter(f => f[3] === k).length} to choose from`, action: () => this.shop(k) })) }); return; }
    G.ui.menu({ title: '🛒 ' + group, items: [...Object.entries(I).filter(([, f]) => f[3] === group).map(([id, f]) => ({ label: `${f[1]} ${f[0]}`, sub: fmtQAR(f[2]), action: () => { const go = c => { G.ui.closeAll(); this.hold([id, 0, 0, id === 'prayrug' ? 286 : 0, c || '', 0], -1, true); }; if (!f[9]) go(); else G.ui.menu({ title: f[0], subtitle: 'Choose a colour', swatches: true, items: [DEFAULT_COLOUR[id], ...FABRICS.filter(q => q !== DEFAULT_COLOUR[id])].filter(Boolean).map(q => ({ label: q, swatch: q, action: () => go(q) })) }); } })), { label: '← Back', action: () => this.shop() }] });
  }
  finishMenu(what, room) {
    const G = this.G, K = this.K, C = this.C, h = this.h(), wall = what === 'w', own = h[wall ? 'wp' : 'fp'], price = wall ? C.paint : C.floor;
    if (room === undefined) { const here = this.roomAt(G.player.pos.x, G.player.pos.z); G.ui.menu({ title: wall ? '🎨 Wall colour' : '🧱 Flooring', subtitle: `${fmtQAR(price)} per ${wall ? 'colour' : 'floor'}. Once bought, you can use it in every room of this home.`, items: [{ label: '📍 This room', sub: K.rooms[here][0], action: () => this.finishMenu(what, here) }, { label: '🏠 The whole home', action: () => this.finishMenu(what, 'all') }, ...K.rooms.map((r, i) => ({ label: r[0], action: () => this.finishMenu(what, i) }))] }); return; }
    const set = v => async () => { G.ui.closeAll(); this.wait = true; const r = await this.act(wall ? 'hwall' : 'hfloor', { prop: G.interiors.poi.id, room, [wall ? 'c' : 'f']: v }); this.wait = false; if (r.ok) { this.redo(true); G.ui.toast(wall ? '🎨 Freshly painted.' : '🧱 The new floor is in.'); } };
    G.ui.menu({ title: (wall ? '🎨 ' : '🧱 ') + (room === 'all' ? 'The whole home' : K.rooms[room][0]), subtitle: wall ? 'Choose a colour' : 'Choose a floor', swatches: wall, items: wall ? C.walls.map(c => ({ label: c, swatch: c, action: set(c) })) : Object.entries(C.floors).map(([k, n]) => ({ label: n, sub: own.includes(k) ? 'Yours' : fmtQAR(price), action: set(k) })) });
  }
  designs() {
    const G = this.G, h = this.h(), p = G.interiors.poi, save = k => async () => { G.ui.closeAll(); const r = await this.act('hsave', { prop: p.id, slot: k, name: `Design ${k + 1}` }); if (r.ok) G.ui.toast(`💾 Saved as Design ${k + 1}.`); };
    G.ui.menu({ title: '💾 Interior designs', subtitle: 'A design remembers where everything stands, the wall colours and the floors. Furniture that is not part of it goes to storage.', items: Array.from({ length: this.C.designs }, (_, k) => { const d = h.ds[k]; return d ? [{ label: `▶ Use ${esc(d.n)}`, sub: `${d.it.length} pieces`, action: async () => { G.ui.closeAll(); const r = await this.act('hload', { prop: p.id, slot: k }); if (r.ok) { this.redo(true); G.ui.toast('🛋 Design applied.'); } } }, { label: `Save over ${esc(d.n)}`, action: save(k) }] : k === h.ds.length ? [{ label: `💾 Save the home as it is now`, sub: `Design ${k + 1}`, action: save(k) }] : []; }).flat() });
  }
  hold(it, k, buy) { this.cancel(); const f = this.C.items[it[0]], old = this.items.find(o => o.k === k); if (old) old.g.visible = false; const g = model(it[0], it[4], 1); g.traverse(m => { if (m.isMesh) m.material = Homes.gm[1]; }); this.g.add(g); this.deco.ghost = { it: [...it], k, f, g, r: it[3], buy, ok: false }; this.drawBar(true); }
  cancel(done) { const g = this.deco?.ghost; if (!g) return; this.g.remove(g.g); g.g.traverse(m => m.geometry?.dispose()); if (!done) { const o = this.items.find(q => q.k === g.k); if (o) o.g.visible = true; } this.deco.ghost = null; }
  roomAt(x, z) { const i = this.K.rooms.findIndex(r => x >= r[1] && x <= r[3] && z >= r[2] && z <= r[4]); return i < 0 ? 0 : i; }
  moveGhost(g) {
    const G = this.G, P = G.player, f = g.f, y = G.cam.yaw, reach = f[7] === 'wall' ? 3 : 0.9 + Math.max(f[4], f[5]) / 2; let x = P.pos.x + Math.sin(y) * reach, z = P.pos.z + Math.cos(y) * reach, r = g.r; g.ok = true; g.why = ''; const no = w => { g.ok = false; g.why = w; }, K = this.K;
    if (f[7] === 'wall') { // hang it on the wall you are looking at
      const ri = this.roomAt(P.pos.x, P.pos.z); let best = null; for (const w of this.wallRuns) { if (w.ri !== ri || w.b - w.a < f[4] + 0.02) continue; const X = w.al === 'x', u = clamp(X ? x : z, w.a + f[4] / 2 + 0.01, w.b - f[4] / 2 - 0.01), q = X ? [u, w.c] : [w.c, u], dx = q[0] - P.pos.x, dz = q[1] - P.pos.z, d = Math.hypot(dx, dz), c = (dx * Math.sin(y) + dz * Math.cos(y)) / (d || 1); if (c < 0.2) continue; const s = d - c * 4; if (!best || s < best.s) best = { s, q, w }; }
      if (!best) { no('Look at a free piece of wall'); g.g.visible = false; return; } const w = best.w, o = f[5] / 2 + 0.005; [x, z] = w.al === 'x' ? [best.q[0], w.c + w.dir * o] : [w.c + w.dir * o, best.q[1]]; r = w.al === 'x' ? (w.dir > 0 ? 0 : 180) : (w.dir > 0 ? 90 : 270);
      for (const o2 of this.items) if (o2.k !== g.k && o2.f[7] === 'wall' && Math.hypot(o2.it[1] - x, o2.it[2] - z) < (o2.f[4] + f[4]) / 2 - 0.02 && Math.abs(o2.it[3] - r) < 1 && Math.abs((MOUNT[o2.it[0]] || 1.6) - (MOUNT[g.it[0]] || 1.6)) < (o2.f[6] + f[6]) / 2) no('Something else hangs there');
    } else {
      const ri = this.roomAt(x, z), R = K.rooms[ri], a = Math.abs(Math.cos(r * D2R)), b = Math.abs(Math.sin(r * D2R)), hw = (f[4] * a + f[5] * b) / 2, hd = (f[4] * b + f[5] * a) / 2, m = WT / 2 + 0.01; x = Math.round(x * 20) / 20; z = Math.round(z * 20) / 20;
      if (R[3] - R[1] < hw * 2 + 0.1 || R[4] - R[2] < hd * 2 + 0.1) no('This room is too small'); else { x = clamp(x, R[1] + hw + m, R[3] - hw - m); z = clamp(z, R[2] + hd + m, R[4] - hd - m); } const snap = 0.35; if (f[7] === 'floor') { if (x - hw - R[1] - m < snap) x = R[1] + hw + m; else if (R[3] - x - hw - m < snap) x = R[3] - hw - m; if (z - hd - R[2] - m < snap) z = R[2] + hd + m; else if (R[4] - z - hd - m < snap) z = R[4] - hd - m; }
      if (f[7] === 'floor') {
        const hit = (ox, oz, w, d, q) => obb([x, z, f[4] - 0.06, f[5] - 0.06, r], [ox, oz, w - 0.06, d - 0.06, q]);
        for (const o of this.items) if (o.k !== g.k && o.f[7] === 'floor' && hit(o.it[1], o.it[2], o.f[4], o.f[5], o.it[3])) { const set = [o.it[0], g.it[0]], seat = set.some(s => s === 'chair' || s === 'officechair' || s === 'pouf'), tab = set.some(s => /^(dining|desk|island)/.test(s)); if (!(seat && tab) && !(set.includes('sofal') && this.inNook(o, g, x, z))) { no('Too close to: ' + o.f[0].toLowerCase()); break; } }
        for (const o of this.opens) if (!o.y0) { const X = o.al === 'x'; if (hit(o.x, o.z, X ? o.w : 1.3, X ? 1.3 : o.w, 0) && o.w < 2) no(o.main ? 'Keep the front door free' : 'Keep the doorway free'); }
        for (const q of [this.kitBox, ...this.bathBox]) if (hit(...q)) no('The kitchen or bathroom is in the way');
      }
    }
    g.it[1] = +x.toFixed(2); g.it[2] = +z.toFixed(2); g.it[3] = Math.round(r) % 360; g.g.visible = true; g.g.position.set(x, f[7] === 'ceil' ? K.h : f[7] === 'wall' ? MOUNT[g.it[0]] || 1.6 : 0.01, z); g.g.rotation.y = r * D2R; const gm = Homes.gm[g.ok ? 1 : 0]; if (g.gm !== gm) { g.gm = gm; g.g.traverse(m => { if (m.isMesh) m.material = gm; }); }
  }
  inNook(o, g, x, z) { const L = o.it[0] === 'sofal' ? o.it : [0, x, z, g.it[3]], S = o.it[0] === 'sofal' ? [x, z, g.f] : [o.it[1], o.it[2], o.f], c = Math.cos(L[3] * D2R), s = Math.sin(L[3] * D2R), dx = S[0] - L[1], dz = S[1] - L[2], u = dx * c - dz * s, v = dx * s + dz * c; return u + S[2][4] / 2 < 0.5 && v - S[2][5] / 2 > -0.08; } // the open corner of an L-shaped sofa

  // ---------- every frame ----------
  update(dt) {
    if (!this.inside()) { if (this.deco) this.endDeco(); this.sit = null; return; }
    const G = this.G, P = G.player, I = G.input, n = G.env.night; this.t += dt;
    if (this.sit) { if (P.state !== 'sit') this.sit = null; else { this.sit.t += dt; G.ui.prompt('Stand up', 'E'); const a = I.axes(); if (!G.ui.modalOpen && this.sit.t > 0.4 && (I.pressed('KeyE') || I.pressed('KeyF') || I.pressed('Space') || Math.hypot(a.x, a.y) > 0.5)) { I.consume('KeyE'); this.stand(); } } }
    const tv = this.items.find(o => o.on && o.f[8] === 'tv'); playTV(dt, tv ? tv.on : 0, G);
    // daylight follows the time of day; lamps light the rooms closest to the player
    this.hemi.intensity = 0.95 - n * 0.35; this.sky1.material.opacity = n; this.sunMat.opacity = (1 - n) * 0.34 * (G.env.rain > 0.2 ? 0.3 : 1); this.sky0.material.color.setScalar(0.9);
    this.lt = (this.lt || 0) - dt; if (this.lt <= 0) { this.lt = 0.5; const K = this.K, c = []; for (const r of K.rooms) { const w = r[3] - r[1], d = r[4] - r[2]; c.push({ x: (r[1] + r[3]) / 2, y: K.h - 0.5, z: (r[2] + r[4]) / 2, p: 7 + Math.min(34, w * d * 0.32), q: 5 + Math.max(w, d) }); } for (const o of this.items) if (o.on && o.f[8] === 'lamp') c.push({ x: o.it[1], y: o.f[7] === 'ceil' ? K.h - 1.2 : 1.4, z: o.it[2], p: 9 + n * 5, q: 7 }); c.sort((a, b) => Math.hypot(a.x - P.pos.x, a.z - P.pos.z) - Math.hypot(b.x - P.pos.x, b.z - P.pos.z)); this.lights.forEach((l, k) => { const s = c[k]; l.visible = true; if (s) { l.position.set(s.x, s.y, s.z); l.intensity = s.p * (0.6 + n * 0.4); l.distance = s.q; } else l.intensity = 0; }); }
    const d = this.deco; if (!d) return; if (d.ghost) this.moveGhost(d.ghost); else { // the piece you are looking at
      let best = null; for (const o of this.items) { const dx = o.it[1] - P.pos.x, dz = o.it[2] - P.pos.z, q = Math.hypot(dx, dz), c = (dx * Math.sin(G.cam.yaw) + dz * Math.cos(G.cam.yaw)) / (q || 1), m = 1.6 + Math.max(o.f[4], o.f[5]) / 2 + (o.f[7] === 'ceil' ? 0.5 : 0); if (q > m || (c < 0.45 && q > 0.8)) continue; const s = q - c * 1.2 + (o.f[7] === 'rug' ? 1.2 : 0) - (o.f[4] < 0.7 && q < 1.4 ? 0.5 : 0); if (!best || s < best.s) best = { s, o }; } d.near = best?.o || null;
    } this.drawBar(); this.mark(d.ghost ? null : d.near);
  }
  mark(o) { if (!this.ring) { this.ring = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0xffd34d, depthTest: false, transparent: true, opacity: 0.9 })); this.ring.renderOrder = 9; } const r = this.ring; if (!o) { r.removeFromParent(); return; } if (r.parent !== this.g) this.g.add(r); const f = o.f, y = f[7] === 'ceil' ? this.K.h - f[6] / 2 : f[7] === 'wall' ? MOUNT[o.it[0]] || 1.6 : f[6] / 2 + 0.01; r.position.set(o.it[1], y, o.it[2]); r.scale.set(f[4] + 0.06, f[6] + 0.04, f[5] + 0.06); r.rotation.y = o.it[3] * D2R; }

  // ---------- estate agent and phone page ----------
  realty(kind) {
    const G = this.G, S = G.state, W = G.world, K = this.C.kinds; if (!kind) { G.ui.menu({ title: '🏠 Doha Homes Realty', subtitle: 'Buy a home to live in, or invest and earn rent every day.', items: Object.entries(K).map(([k, v]) => { const L = W.properties.filter(p => (p.kind || 'apartment') === k), lo = Math.min(...L.map(p => p.price)); return { label: `${KIND_ICON[k]} ${v.label}s`, sub: `${L.length} homes · from ${fmtQAR(lo)}`, action: () => this.realty(k) }; }) }); return; }
    G.ui.menu({ title: `${KIND_ICON[kind]} ${K[kind].label}s`, items: [...W.properties.filter(p => p.kind === kind).sort((a, b) => a.price - b.price).map(p => { const own = S.properties.includes(p.id); return { label: `${own ? '✅ ' : ''}${p.name}`, sub: own ? `Yours · rent ${fmtQAR(this.rent(p.id))} a day when not your home` : `${fmtQAR(p.price)} · rent ${fmtQAR(p.rent)} a day`, action: () => G.ui.menu({ title: p.name, subtitle: `${K[kind].rooms.length} rooms · ${Math.round(K[kind].w * K[kind].d)} m² · garage for ${K[kind].garage}`, items: [{ label: '👀 Viewing: look inside now', action: () => { G.ui.closeAll(); this.tour(p); } }, ...(own ? [] : [{ label: `🔑 Buy for ${fmtQAR(p.price)}`, action: () => G.interiors.buyProperty(p) }]), { label: '📍 Show on the map', action: () => { G.ui.closeAll(); G.ui.setWaypoint(p.x, p.z); } }, { label: '← Back', action: () => this.realty(kind) }] }) }; }), { label: '← Back', action: () => this.realty() }] });
  }
  tour(p) { const I = this.G.interiors; I.exit(); setTimeout(() => this.G.travel(p.x, p.z, null).then(() => I.enter(p)), 1200); }
  page() { // phone: properties
    const G = this.G, S = G.state, K = this.C.kinds, W = G.world, own = W.properties.filter(p => S.properties.includes(p.id));
    return `<h3>🔑 My homes</h3>${own.map(p => { const h = this.data(p.id); return `<div class="mission"><div><b>${KIND_ICON[p.kind] || ''} ${p.name}</b><small>${K[p.kind]?.label || ''} · ${S.home === p.id ? '🏠 you live here' : `earns ${fmtQAR(this.rent(p.id))} rent a day`} · ${h.lock ? '🔒 locked' : '🔓 open door'} · ${h.it.length} pieces of furniture</small></div><span class="btns sm"><button class="btn sm ghost" data-wp="${p.x},${p.z}">📍</button>${S.home === p.id ? '' : `<button class="btn sm" data-hhome="${p.id}">Live here</button>`}<button class="btn sm" data-hlock="${p.id}">${h.lock ? 'Unlock' : 'Lock'}</button>${G.net?.online ? `<button class="btn sm" data-hinv="${p.id}">Invite</button>` : ''}<button class="btn sm danger" data-hsell="${p.id}">Sell</button></span></div>`; }).join('') || '<p class="sub">You do not own a home yet. Look inside any home for free at its front door.</p>'}
      ${Object.entries(K).map(([k, v]) => { const L = W.properties.filter(p => p.kind === k && !S.properties.includes(p.id)).sort((a, b) => a.price - b.price); return L.length ? `<h3>${KIND_ICON[k]} ${v.label}s</h3>${L.map(p => `<div class="mission"><div><b>${p.name}</b><small>${fmtQAR(p.price)} · rent ${fmtQAR(p.rent)} a day · garage for ${v.garage}</small></div><button class="btn sm ghost" data-wp="${p.x},${p.z}">📍 Locate</button></div>`).join('')}` : ''; }).join('')}<p class="sub">Buy at the front door (E) or at Doha Homes Realty. Homes you do not live in earn rent every day; good furniture brings up to 25% more.</p>`;
  }
  bind(m) {
    const G = this.G, S = G.state, on = (a, fn) => m.querySelectorAll(`[data-${a}]`).forEach(b => b.onclick = () => fn(b.dataset[a])), again = () => G.ui.refreshPhone('properties');
    on('hhome', id => { S.home = id; G.net?.saveSoft?.(); again(); }); on('hlock', async id => { const r = await this.act('hlock', { prop: id, lock: this.data(id).lock ? 0 : 1 }); if (r.ok) again(); }); on('hinv', id => this.invite(id)); on('hsell', id => this.sellHome(id));
  }
}
Homes.gm = [0xff4a3a, 0x3ddc84].map(c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.5, depthWrite: false }));
// transparent black pictures: 0 = soft rectangle, 1 = dark at one edge
Homes.shade = k => { const S = Homes._sh ||= []; if (S[k]) return S[k]; const c = document.createElement('canvas'), n = c.width = c.height = 64, x = c.getContext('2d'), d = x.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = Math.min(i, n - 1 - i) / n, v = Math.min(j, n - 1 - j) / n, s = t => { t = clamp(t / 0.3, 0, 1); return t * t * (3 - 2 * t); }; d.data[(j * n + i) * 4 + 3] = 255 * (k ? (j / (n - 1)) ** 2.2 * 0.42 : s(u) * s(v) * 0.62); } x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); return S[k] = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); };
const it0 = o => o.it[0];
const MOUNT = { tv65: 1.5, tv98: 1.75, art: 1.75, calli: 1.8, skyline: 1.7, dhow: 1.7, mirror: 1.3, clock: 2.1, curtain: 1.4 };
let _down = null; const DOWN = () => _down ||= new THREE.CylinderGeometry(0.09, 0.09, 0.02, 16);
let _grad = null; function gradient() { if (_grad) return _grad; const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d'), g = x.createLinearGradient(0, 64, 0, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); _grad = new THREE.CanvasTexture(c); return _grad; }
const shadeHex = (h, k) => '#' + new THREE.Color(h).multiplyScalar(k).getHexString();
// do two turned rectangles [x, z, width, depth, degrees] overlap?
function obb(a, b) { const C = ([x, z, w, d, r]) => { const c = Math.cos(r * D2R), s = Math.sin(r * D2R); return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [x + i * w / 2 * c + j * d / 2 * s, z - i * w / 2 * s + j * d / 2 * c]); }, A = C(a), B = C(b); for (const r of [a[4], b[4]]) for (const k of [0, 90]) { const n = [Math.cos((r + k) * D2R), -Math.sin((r + k) * D2R)], pr = P => P.map(q => q[0] * n[0] + q[1] * n[1]), p = pr(A), q = pr(B); if (Math.max(...p) <= Math.min(...q) || Math.max(...q) <= Math.min(...p)) return false; } return true; }
