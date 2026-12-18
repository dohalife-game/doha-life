// Vehicles: fictional brands, procedural 3D models, arcade physics, ownership
import * as THREE from 'three';
import { GeoAccum } from './geo.js';
import { carBody } from './carbody.js';
import { deform, undent, freeDents, decode, encode, addDent, depthFor, Debris } from './dents.js';
import { carInterior, steeringWheel, screenMat, cabinMat, clearGlass } from './cabin.js';
import { clamp, damp, lerp, wrapAngle, mulberry32 } from './util.js';

export const SPECS = {
  sedan: { len: 4.8, w: 1.86, h: 1.45, wr: 0.34, wb: 2.8, max: 52, accel: 7.5, brake: 15, steer: 0.62, grip: 8, seat: [0.38, 0.42, -0.15], offroad: 0.6 },
  luxury: { len: 5.1, w: 1.92, h: 1.48, wr: 0.36, wb: 3.05, max: 60, accel: 9, brake: 16, steer: 0.58, grip: 8.5, seat: [0.4, 0.44, -0.1], offroad: 0.6 },
  suv: { len: 5.0, w: 2.0, h: 1.9, wr: 0.42, wb: 2.9, max: 48, accel: 7, brake: 14, steer: 0.6, grip: 7.5, seat: [0.42, 0.72, -0.05], offroad: 1 },
  sports: { len: 4.5, w: 1.9, h: 1.25, wr: 0.34, wb: 2.65, max: 74, accel: 12, brake: 18, steer: 0.6, grip: 10, seat: [0.38, 0.28, -0.35], offroad: 0.5 },
  super: { len: 4.6, w: 2.0, h: 1.12, wr: 0.35, wb: 2.75, max: 92, accel: 15.5, brake: 20, steer: 0.58, grip: 11, seat: [0.4, 0.22, -0.25], offroad: 0.45 },
  pickup: { len: 5.3, w: 1.95, h: 1.85, wr: 0.4, wb: 3.2, max: 45, accel: 6.5, brake: 13, steer: 0.58, grip: 7, seat: [0.42, 0.7, 0.2], offroad: 1 },
  taxi: { len: 4.8, w: 1.86, h: 1.45, wr: 0.34, wb: 2.8, max: 50, accel: 7.5, brake: 15, steer: 0.62, grip: 8, seat: [0.38, 0.42, -0.15], offroad: 0.6 },
  bus: { len: 12, w: 2.55, h: 3.2, wr: 0.52, wb: 6.4, max: 26, accel: 3, brake: 8, steer: 0.55, grip: 6, seat: [0.7, 1.1, 5.0], offroad: 0.4 },
  moto: { len: 2.1, w: 0.8, h: 1.2, wr: 0.32, wb: 1.42, max: 64, accel: 13, brake: 15, steer: 0.7, grip: 9, seat: [0, 0.95, -0.3], offroad: 0.7 }, // seat: the top of the saddle
};

export const CATALOG = [
  { id: 'oryx_sedra', brand: 'Oryx', name: 'Sedra', type: 'sedan', price: 85000, desc: 'Reliable family sedan' },
  { id: 'lusail_grand', brand: 'Lusail', name: 'Grand Majestic', type: 'luxury', price: 450000, desc: 'Executive luxury saloon' },
  { id: 'dhow_majlis', brand: 'Dhow Motors', name: 'Majlis V8', type: 'suv', price: 230000, desc: 'Legendary full-size SUV' },
  { id: 'dhow_fox', brand: 'Dhow Motors', name: 'Desert Fox', type: 'suv', price: 270000, desc: 'Dune-bashing off-roader' },
  { id: 'falcon_gt', brand: 'Falcon', name: 'GT Shaheen', type: 'sports', price: 380000, desc: 'Twin-turbo sports coupe' },
  { id: 'falcon_saqr', brand: 'Falcon', name: 'Saqr Hyper', type: 'super', price: 1250000, desc: 'Mid-engine supercar' },
  { id: 'sidra_hauler', brand: 'Sidra', name: 'Hauler', type: 'pickup', price: 120000, desc: 'Tough work pickup' },
  { id: 'gazelle_600', brand: 'Gazelle', name: '600 RR', type: 'moto', price: 45000, desc: 'Sport motorcycle' },
  { id: 'rawa_taxi', brand: 'Rawa', name: 'Taxi', type: 'taxi', price: 0, hidden: true },
  { id: 'majd_coach', brand: 'Al Majd', name: 'City Bus', type: 'bus', price: 0, hidden: true },
];
export const catalog = id => CATALOG.find(c => c.id === id);
export const PAINTS = ['#f4f4f2', '#111214', '#8a8f96', '#c7cbd0', '#1d3557', '#7a1018', '#0f5c4a', '#b5893c', '#5a4a3a', '#2b5c8a', '#d9d2c3', '#4b0f2e', '#e6a817', '#c4471b', '#2e6f5e', '#5c2a6b', '#9db4c0', '#2f3b2a', '#e9dcc0', '#0b3c5d'];

const PROFILES = {
  sedan: { lower: [[-2.38, 0.32], [-1.82, 0.32], 'A-1.38', [-0.94, 0.32], [0.94, 0.32], 'A1.42', [1.86, 0.32], [2.38, 0.33], [2.43, 0.55], [2.32, 0.78], [0.95, 0.9], [-1.35, 0.95], [-2.3, 0.92], [-2.42, 0.62]], cabin: [[1.0, 0.88], [0.0, 1.42], [-0.95, 1.43], [-1.82, 0.93]], cw: 0.86 },
  luxury: { lower: [[-2.52, 0.33], [-1.95, 0.33], 'A-1.5', [-1.05, 0.33], [1.1, 0.33], 'A1.55', [2.0, 0.33], [2.53, 0.34], [2.57, 0.6], [2.45, 0.82], [1.05, 0.93], [-1.45, 0.98], [-2.42, 0.95], [-2.56, 0.64]], cabin: [[1.1, 0.91], [0.05, 1.46], [-1.1, 1.47], [-1.95, 0.96]], cw: 0.86 },
  suv: { lower: [[-2.48, 0.42], [-2.0, 0.42], 'A-1.48', [-0.98, 0.42], [0.98, 0.42], 'A1.45', [1.95, 0.42], [2.5, 0.45], [2.53, 0.75], [2.45, 1.08], [1.45, 1.14], [-2.35, 1.17], [-2.52, 1.1]], cabin: [[1.5, 1.12], [0.85, 1.83], [-2.28, 1.86], [-2.42, 1.16]], cw: 0.9 },
  sports: { lower: [[-2.24, 0.25], [-1.78, 0.25], 'A-1.33', [-0.88, 0.25], [0.88, 0.25], 'A1.33', [1.78, 0.25], [2.25, 0.27], [2.28, 0.45], [2.15, 0.64], [0.7, 0.82], [-1.25, 0.88], [-2.2, 0.85], [-2.28, 0.5]], cabin: [[0.75, 0.8], [-0.12, 1.24], [-0.82, 1.24], [-1.95, 0.87]], cw: 0.8 },
  super: { lower: [[-2.3, 0.2], [-1.85, 0.2], 'A-1.38', [-0.9, 0.2], [0.95, 0.2], 'A1.4', [1.85, 0.2], [2.3, 0.22], [2.34, 0.36], [2.2, 0.55], [0.5, 0.76], [-1.0, 0.86], [-2.25, 0.8], [-2.33, 0.45]], cabin: [[0.55, 0.74], [-0.32, 1.12], [-0.95, 1.1], [-2.0, 0.84]], cw: 0.78 },
  pickup: { lower: [[-2.62, 0.4], [-2.1, 0.4], 'A-1.6', [-1.1, 0.4], [1.12, 0.4], 'A1.6', [2.08, 0.4], [2.62, 0.43], [2.66, 0.7], [2.6, 1.06], [1.4, 1.15], [-2.62, 1.15], [-2.66, 0.62]], cabin: [[1.4, 1.13], [0.85, 1.82], [-0.32, 1.84], [-0.4, 1.14]], cw: 0.9 },
};
PROFILES.taxi = PROFILES.sedan;

function profileShape(list, wr, wy) {
  const s = new THREE.Shape(); let first = true;
  const pts = [];
  for (const p of list) {
    if (typeof p === 'string') { const cx = parseFloat(p.slice(1)), r = wr + 0.07; for (let k = 0; k <= 10; k++) { const a = Math.PI - k / 10 * Math.PI; pts.push([cx + Math.cos(a) * r, wy + Math.sin(a) * r * 0.98]); } }
    else pts.push(p);
  }
  for (const [x, y] of pts) { if (first) { s.moveTo(x, y); first = false; } else s.lineTo(x, y); }
  s.closePath();
  return s;
}

const geoCache = {};
const sharedMats = {
  glass: new THREE.MeshStandardMaterial({ color: 0x0d1720, metalness: 0.9, roughness: 0.05, transparent: true, opacity: 0.82, envMapIntensity: 1.5 }),
  trim: new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.6, metalness: 0.3 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xdadde0, roughness: 0.12, metalness: 1 }),
  head: new THREE.MeshStandardMaterial({ color: 0xe8eef5, emissive: 0xfff4dc, emissiveIntensity: 0.2, roughness: 0.1 }),
  tail: new THREE.MeshStandardMaterial({ color: 0x550608, emissive: 0xff1010, emissiveIntensity: 0.3, roughness: 0.2 }),
  brake: new THREE.MeshStandardMaterial({ color: 0xaa0505, emissive: 0xff0500, emissiveIntensity: 2, roughness: 0.2 }),
  blink: new THREE.MeshStandardMaterial({ color: 0x7a4a10, emissive: 0xff9a1a, emissiveIntensity: 0, roughness: 0.3 }),
  amber: new THREE.MeshStandardMaterial({ color: 0x9a6220, roughness: 0.3 }),
  wheel: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 }),
  taxiSign: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2b0, emissiveIntensity: 0.8 }),
  hazard: new THREE.MeshStandardMaterial({ color: 0x553300, emissive: 0xffa000, emissiveIntensity: 0 }),
};
export { sharedMats };
const paintCache = new Map();
export const FINISHES = { gloss: {}, metallic: { metalness: 0.85, roughness: 0.28, clearcoatRoughness: 0.04, envMapIntensity: 1.25 }, pearl: { metalness: 0.45, roughness: 0.22, iridescence: 0.35, iridescenceIOR: 1.5, iridescenceThicknessRange: [300, 380], sheen: 0.5, sheenColor: 0xffffff, sheenRoughness: 0.3 }, matte: { metalness: 0.35, roughness: 0.62, clearcoat: 0.12, clearcoatRoughness: 0.65 }, chrome: { metalness: 1, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 1.7 } };
export function paintMat(hex, fin = 'gloss') {
  const k = hex + fin; if (!paintCache.has(k)) paintCache.set(k, new THREE.MeshPhysicalMaterial({ color: hex, metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08, ...(FINISHES[fin] || {}) }));
  return paintCache.get(k);
}

function extrude(shape, depth, bevel = 0.06) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 4 });
  g.translate(0, 0, -depth / 2); g.rotateY(-Math.PI / 2);
  return g;
}

function wheelGeo(r, width, rim0 = 'classic', rc = '#b8bcc2') {
  const k = r.toFixed(2) + width + rim0 + rc;
  if (geoCache['w' + k]) return geoCache['w' + k];
  const parts = [];
  const add = (g, color) => { const n = g.index ? g.toNonIndexed() : g; const c = new THREE.Color(color); const cols = []; for (let i = 0; i < n.attributes.position.count; i++) cols.push(c.r, c.g, c.b); n.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); if (n.attributes.uv) n.deleteAttribute('uv'); parts.push(n); };
  const tire = new THREE.CylinderGeometry(r, r, width, 20); tire.rotateZ(Math.PI / 2); add(tire, '#1a1a1a');
  const tread = new THREE.TorusGeometry(r - 0.03, 0.05, 6, 20); tread.rotateY(Math.PI / 2); add(tread, '#222');
  const rim = new THREE.CylinderGeometry(r * 0.64, r * 0.64, width + 0.01, 16); rim.rotateZ(Math.PI / 2); add(rim, '#3a3c40'); const lip = new THREE.TorusGeometry(r * 0.64, 0.016, 6, 24); lip.rotateY(Math.PI / 2); for (const e of [-1, 1]) { const l = lip.clone(); l.translate(e * width / 2, 0, 0); add(l, rc); }
  const ns = { classic: 5, sport: 10, mesh: 9, deep: 4, multi: 15, turbine: 11, cross: 6 }[rim0], wd = { classic: 0.06, sport: 0.026, mesh: 0.02, deep: 0.1, multi: 0.013, turbine: 0.04, cross: 0.05 }[rim0]; for (let s = 0; s < ns; s++) { const sp = new THREE.BoxGeometry(width + (rim0 === 'deep' ? -0.04 : 0.03), r * 1.24, wd); if (rim0 === 'mesh' || rim0 === 'turbine' || rim0 === 'cross') sp.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, 0, 0, { mesh: 0.12, turbine: 0.42, cross: s % 2 ? 0.3 : -0.3 }[rim0])); sp.rotateX(s / ns * Math.PI); add(sp, rc); } const disc = new THREE.CylinderGeometry(r * 0.46, r * 0.46, width * 0.5, 18); disc.rotateZ(Math.PI / 2); add(disc, '#777b80');
  const hub = new THREE.CylinderGeometry(r * 0.16, r * 0.16, width + 0.05, 8); hub.rotateZ(Math.PI / 2); add(hub, '#888');
  const g = new THREE.BufferGeometry();
  const merge = (name, n) => { const arr = []; for (const p of parts) arr.push(...p.attributes[name].array); g.setAttribute(name, new THREE.Float32BufferAttribute(arr, n)); };
  merge('position', 3); merge('normal', 3); merge('color', 3);
  geoCache['w' + k] = g; return g;
}

const tints = new Map();
export const TINTS = { none: 0.28, light: 0.5, dark: 0.78, black: 0.94 }, RIMS = ['classic', 'sport', 'mesh', 'deep', 'multi', 'turbine', 'cross'], RIMCOL = ['#b8bcc2', '#1a1b1d', '#c79a3a', '#7a1018', '#f0f0ee', '#5d6670', '#8a5a34', '#1d3557'], CABIN = ['#22201f', '#b79a72', '#6b2a22', '#d9d2c4', '#17243a', '#7a2230', '#4a4f55', '#3b4a3a'];
const glassM = t => { if (!tints.has(t)) tints.set(t, new THREE.MeshPhysicalMaterial({ color: 0x10181d, metalness: 0.1, roughness: 0.03, transparent: true, opacity: TINTS[t] ?? 0.5, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false })); return tints.get(t); };
const plates = new Map();
function plateM(txt) { if (plates.size > 60) { const [k, m] = plates.entries().next().value; plates.delete(k); m.map.dispose(); m.dispose(); } if (!plates.has(txt)) { const c = document.createElement('canvas'); c.width = 256; c.height = 72; const x = c.getContext('2d'); x.fillStyle = '#f6f6f2'; x.fillRect(0, 0, 256, 72); x.fillStyle = '#8a1538'; x.fillRect(0, 0, 58, 72); x.fillStyle = '#fff'; x.font = 'bold 19px Segoe UI, Arial'; x.textAlign = 'center'; x.fillText('قطر', 29, 30); x.font = 'bold 13px Segoe UI, Arial'; x.fillText('QATAR', 29, 54); x.fillStyle = '#151515'; x.font = 'bold 48px Segoe UI, Arial'; x.fillText(txt, 156, 53); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; plates.set(txt, new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 })); } return plates.get(txt); }
function interior(type, colour) { // made when the first car of this type and cabin colour comes close
  const k = 'in' + type + colour; return geoCache[k] || (geoCache[k] = carInterior(type, SPECS[type], geoCache[type].fn, colour));
}
// head and shoulders of a driver, for traffic
function driverGeo(type) { const k = 'dr' + type; if (geoCache[k]) return geoCache[k]; const S = SPECS[type], a = new GeoAccum(), [x, y, z] = S.seat; a.place(new THREE.SphereGeometry(0.125, 12, 10), x, y + 0.79, z - 0.05, 0, 0.95, 1.12, 1.05); a.place(new THREE.SphereGeometry(0.2, 12, 8), x, y + 0.45, z - 0.06, 0, 1.15, 1.3, 0.68); const n = a.count; a.place(new THREE.SphereGeometry(0.095, 12, 10), x, y + 0.775, z + 0.035, 0, 0.85, 1.12, 0.8); const g = a.toGeometry(), m = g.attributes.position.count, c = new Float32Array(m * 3); for (let i = 0; i < m; i++) c.set(i < n ? [0.85, 0.84, 0.8] : [0.4, 0.2, 0.11], i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geoCache[k] = g; }
let driverM = null;

function buildCarGeometry(type) {
  if (geoCache[type]) return geoCache[type];
  const S = SPECS[type], P = PROFILES[type];
  const out = {};
  if (type === 'bus') {
    const body = new GeoAccum();
    body.box(0, 0.85, 0, S.w, 1.1, S.len - 0.1); body.box(0, 2.95, 0, S.w, 0.5, S.len - 0.1);
    for (let z = -S.len / 2 + 0.6; z < S.len / 2; z += 1.5) { body.box(S.w / 2 - 0.02, 1.95, z, 0.06, 1.5, 0.14); body.box(-S.w / 2 + 0.02, 1.95, z, 0.06, 1.5, 0.14); }
    out.body = body.toGeometry();
    const gl = new GeoAccum(); gl.box(0, 1.95, 0, S.w - 0.04, 1.5, S.len - 0.12); out.glass = gl.toGeometry();
    const tr = new GeoAccum(); tr.box(0, 0.35, 0, S.w + 0.02, 0.3, S.len); out.trim = tr.toGeometry();
  } else if (type === 'moto') {
    const body = new GeoAccum();
    body.place(new THREE.SphereGeometry(0.22, 10, 8), 0, 0.85, 0.15, 0, 1, 0.8, 1.6);
    body.box(0, 0.62, -0.05, 0.22, 0.28, 0.9);
    body.place(new THREE.ConeGeometry(0.25, 0.7, 8), 0, 0.72, 0.75, 0, 1, 1, 1, null, Math.PI / 2 + 0.3);
    body.box(0, 0.8, -0.65, 0.18, 0.12, 0.6);
    out.body = body.toGeometry();
    const tr = new GeoAccum();
    tr.box(0, 0.9, -0.3, 0.26, 0.1, 0.6); // seat
    tr.place(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 6), 0, 1.05, 0.5, 0, 1, 1, 1, null, 0, Math.PI / 2);
    tr.place(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 6), 0, 0.68, 0.55, 0, 1, 1, 1, null, -0.45);
    tr.place(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6), 0, 0.5, -0.45, 0, 1, 1, 1, null, 1.2);
    out.trim = tr.toGeometry();
    const gl = new GeoAccum(); gl.box(0, 1.08, 0.62, 0.3, 0.2, 0.04, 0); out.glass = gl.toGeometry();
  } else {
    const lower = extrude(profileShape(P.lower, S.wr, S.wr), S.w - 0.12);
    const cabinShape = profileShape(P.cabin);
    const cab = extrude(cabinShape, (S.w - 0.12) * P.cw, 0.04);
    out.glass = cab;
    const body = new GeoAccum();
    body.addGeometry(lower, new THREE.Matrix4());
    // roof panel + pillars
    const c = P.cabin, cw = (S.w - 0.12) * P.cw;
    const roofF = c[1], roofR = c[2];
    const rl = roofF[0] - roofR[0];
    body.box(0, (roofF[1] + roofR[1]) / 2 + 0.03, (roofF[0] + roofR[0]) / 2, cw + 0.1, 0.07, rl + 0.08);
    const pillar = (a, b, wdt) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      for (const sx of [-1, 1]) body.place(new THREE.BoxGeometry(0.07, 0.07, len), sx * (cw / 2 + 0.03), (a[1] + b[1]) / 2, (a[0] + b[0]) / 2, 0, 1, 1, 1, null, -ang, 0);
      void wdt;
    };
    pillar(c[0], c[1]); pillar(c[2], c[3]);
    const bx = (c[0][0] + c[3][0]) / 2 - 0.1;
    for (const sx of [-1, 1]) body.box(sx * (cw / 2 + 0.03), (c[0][1] + roofF[1]) / 2 + 0.03, bx, 0.07, roofF[1] - c[0][1] + 0.05, 0.12);
    if (type === 'pickup') { body.box(0, 1.0, -1.55, S.w - 0.1, 0.32, 2.1); }
    out.body = body.toGeometry();
    const tr = new GeoAccum();
    const fz = S.len / 2, lowY = P.lower[1][1];
    tr.box(0, lowY + 0.12, fz + 0.02, S.w - 0.2, 0.18, 0.12);           // front bumper lip
    tr.box(0, lowY + 0.12, -fz - 0.02, S.w - 0.2, 0.18, 0.12);          // rear
    tr.box(0, lowY + 0.35, fz + 0.03, S.w * 0.45, 0.16, 0.06);           // grille
    for (const sx of [-1, 1]) tr.box(sx * (S.w / 2 + 0.06), c[0][1] + 0.1, c[0][0] - 0.25, 0.14, 0.09, 0.18); // mirrors
    if (type === 'pickup') tr.box(0, 1.17, -1.55, S.w - 0.3, 0.02, 2.0);
    out.trim = tr.toGeometry();
    // front-left door panel (hinge at front edge) for the enter/exit animation
    const dl = 1.05, dh = c[0][1] - lowY - 0.05;
    const dg = new THREE.BoxGeometry(0.05, dh, dl); dg.translate(0, 0, -dl / 2);
    out.door = dg; out.doorPos = [S.w / 2 - 0.02, lowY + dh / 2 + 0.03, c[0][0] - 0.05];
  }
  // lights
  const hl = new GeoAccum(), tl = new GeoAccum();
  if (type === 'moto') { hl.box(0, 0.95, 0.95, 0.16, 0.1, 0.05); tl.box(0, 0.85, -0.98, 0.14, 0.06, 0.04); }
  else if (type === 'bus') { for (const sx of [-1, 1]) { hl.box(sx * (S.w / 2 - 0.3), 0.7, S.len / 2, 0.4, 0.16, 0.06); tl.box(sx * (S.w / 2 - 0.2), 0.9, -S.len / 2, 0.2, 0.4, 0.06); } }
  else {
    const Pl = PROFILES[type].lower; const front = Pl.find(p => typeof p !== 'string' && p[0] > S.len / 2 - 0.15 && p[1] > 0.5) || [S.len / 2, 0.7];
    for (const sx of [-1, 1]) {
      hl.box(sx * (S.w / 2 - 0.32), front[1] + 0.02, S.len / 2 + 0.02, 0.42, 0.11, 0.08);
      tl.box(sx * (S.w / 2 - 0.25), (type === 'suv' || type === 'pickup') ? 0.95 : 0.78, -S.len / 2 - 0.03, 0.4, 0.12, 0.06);
    }
  }
  out.head = hl.toGeometry(); out.tail = tl.toGeometry(); out.sig = [-1, 1].map(s => { const a = new GeoAccum(); const y = type === 'moto' ? 0.9 : type === 'bus' ? 0.7 : type === 'suv' || type === 'pickup' ? 0.82 : 0.64, x = s * (S.w / 2 - (type === 'moto' ? 0.2 : 0.12)); a.box(x, y, S.len / 2 + 0.01, 0.15, 0.06, 0.07); a.box(x, y + 0.05, -S.len / 2 - 0.02, 0.13, 0.08, 0.06); return a.toGeometry(); });
  if (PROFILES[type]) { const a = new GeoAccum(), p = PROFILES[type], lo = p.lower[1][1], be = p.cabin[0][1]; for (const s of [-1, 1]) { for (const z of [p.cabin[0][0] - 0.06, p.cabin[0][0] - 1.12, type === 'sports' || type === 'super' || type === 'pickup' ? null : p.cabin[0][0] - 2.05]) if (z !== null) a.box(s * (S.w / 2 + 0.003), (lo + be) / 2, z, 0.006, be - lo - 0.12, 0.014); a.box(s * (S.w / 2 + 0.012), be - 0.16, p.cabin[0][0] - 0.95, 0.03, 0.025, 0.17); a.box(s * (S.w / 2 + 0.006), lo + 0.1, 0, 0.02, 0.07, S.wb - 0.9); } a.box(0, lo + 0.03, -S.len / 2 + 0.06, S.w * 0.7, 0.1, 0.16); for (const s of [-1, 1]) a.place(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 10), s * S.w * 0.28, lo + 0.04, -S.len / 2 - 0.05, 0, 1, 1, 1, null, Math.PI / 2); out.lines = a.toGeometry(); }
  const nb = carBody(type, S); if (nb) { Object.assign(out, nb); delete out.lines; S.drop = S.seat[1] - 0.19 - nb.fn.d.yb; }
  geoCache[type] = out; return out;
}

let vid = 0;
export class Vehicle {
  constructor(G, modelId, color, opts = {}) {
    this.G = G; this.id = opts.id || ('v' + (++vid));
    this.model = catalog(modelId) || CATALOG[0];
    this.type = this.model.type; this.spec = SPECS[this.type];
    this.color = color || PAINTS[0];
    this.opt = opts.opt || {}; this.lod = !!opts.lod; this.signal = 0;
    this.owned = !!opts.owned; this.ai = null; this.parked = !!opts.parked;
    this.pos = new THREE.Vector3(); this.heading = 0; this.speed = 0; this.vLat = 0; this.steer = 0;
    this.yv = 0; this.pitch = 0; this.roll = 0; this.damage = opts.damage || 0; this.health = 100;
    this.lights = null; this.braking = 0; this.hazard = false; this.rpm = 0;
    this.dents = decode(opts.dents || '', this.spec); this._dc = null; this.broken = {};
    this.build(); if (this.dents.length) deform(this);
  }
  build() {
    const S = this.spec, g = buildCarGeometry(this.type);
    this.group = new THREE.Group();
    this.body = new THREE.Group(); this.group.add(this.body);
    const paint = this.type === 'taxi' ? paintMat('#1a9a9a') : paintMat(this.color, this.opt.finish);
    const mk = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; this.body.add(m); return m; };
    this.paint = paint; const bm = mk(this.lod && g.bodyL || g.body, paint); const gm = this.glass = mk(g.glass, g.fn && !this.lod ? glassM(this.opt.tint || 'light') : g.fn ? glassM('dark') : sharedMats.glass, false); gm.renderOrder = 3; const tm = mk(g.trim, this.type === 'bus' ? paintMat('#c9c3b5') : sharedMats.trim);
    this.headMesh = mk(g.head, sharedMats.head, false);
    this.tailMesh = mk(g.tail, sharedMats.tail, false); this.sig = g.sig.map(q => mk(q, sharedMats.amber, false)); const lm = g.lines ? mk(g.lines, sharedMats.trim, false) : null;
    this.skin = this.type === 'moto' ? null : [bm, gm, tm, this.headMesh, this.tailMesh, ...this.sig, lm].filter(Boolean); this.plates = []; // the parts that dent
    if (g.fn && !this.lod) { const q = this.inside = interior(this.type, this.opt.cabin || CABIN[0]); mk(q.cabin, cabinMat, false); mk(q.screen, screenMat(), false); const w = this.wheelMesh = mk(steeringWheel(), sharedMats.trim, false); w.position.set(...q.wp); w.rotation.x = 0.35; }
    if (PROFILES[this.type] && !this.lod) { const t = this.opt.plate || String(100000 + Math.floor(Math.abs(Math.sin(this.id.length * 7.1 + (this.opt.seed || Math.random() * 1e4))) * 899999)), pg = geoCache.plate || (geoCache.plate = new THREE.PlaneGeometry(0.52, 0.146)); for (const s of [-1, 1]) { const m = mk(pg, plateM(t), false); this.plates.push(m); m.position.set(0, s > 0 ? g.plate[0] : g.plate[1], s * (S.len / 2 + 0.045)); if (s < 0) m.rotation.y = Math.PI; } }
    if (g.door) {
      this.doorPivot = new THREE.Group(); this.doorPivot.position.set(...g.doorPos);
      const d = new THREE.Mesh(g.door, paint); d.castShadow = true; this.doorPivot.add(d); this.body.add(this.doorPivot);
    }
    if (this.type === 'taxi') {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.3), sharedMats.taxiSign); s.position.set(0, 1.56, -0.35); this.body.add(s);
    }
    // wheels
    this.wheels = [];
    const wg = wheelGeo(S.wr, this.type === 'moto' ? 0.14 : this.type === 'bus' ? 0.3 : 0.24, this.opt.rim, this.opt.rimCol);
    const pos = this.type === 'moto' ? [[0, S.wb / 2], [0, -S.wb / 2]] : [[S.w / 2 - 0.15, S.wb / 2], [-(S.w / 2 - 0.15), S.wb / 2], [S.w / 2 - 0.15, -S.wb / 2], [-(S.w / 2 - 0.15), -S.wb / 2]];
    for (const [x, z] of pos) {
      const piv = new THREE.Group(); piv.position.set(x, S.wr, z);
      const w = new THREE.Mesh(wg, sharedMats.wheel); w.castShadow = true; piv.add(w);
      this.group.add(piv); this.wheels.push({ piv, mesh: w, front: z > 0 });
    }
    this.spin = 0;
  }
  place(x, z, heading) {
    this.pos.set(x, this.G.world.heightAt(x, z), z); this.heading = heading;
    this.syncMesh();
  }
  get forward() { return { x: Math.sin(this.heading), z: Math.cos(this.heading) }; }
  // how a driver sits here: hip height above the floor, and where the steering wheel is (measured from the figure's feet point)
  get sit() { const S = this.spec, w = this.inside?.wp; if (this.type === 'moto') return { bars: [0.31, 1.06 - S.seat[1] + 0.5, 0.5 - S.seat[2]] }; return { drop: S.drop, wheel: w ? [w[1] - S.seat[1] + 0.5, w[2] - S.seat[2], clamp(this.steer * 2.2, -1.1, 1.1)] : null }; } // bars: the grips of a motorbike, from the rider's feet
  addDriver() { if (!geoCache[this.type]?.fn || this.driver) return; driverM ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }); this.driver = new THREE.Mesh(driverGeo(this.type), driverM); this.body.add(this.driver); }
  // driver's view: clear glass and a moving needle
  cockpit(on) {
    if (!this.inside) return; const tint = glassM(this.opt.tint || 'light'), m = on ? clearGlass : tint; if (this.glass.material !== m) this.glass.material = m;
    if (on && !this.needle) { const g = new THREE.BoxGeometry(0.0022, 0.037, 0.0015); g.translate(0, 0.0165, 0); this.needle = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff5a36 })); this.needle.position.set(...this.inside.needle); this.body.add(this.needle); }
    if (this.needle) { this.needle.visible = on; this.needle.rotation.z = Math.PI * 0.75 * (2 * clamp(Math.abs(this.speed) * 3.6 / 280, 0, 1) - 1); }
  }
  seatWorld(out) {
    const s = this.spec.seat, c = Math.cos(this.heading), sn = Math.sin(this.heading);
    out.set(this.pos.x + s[0] * c + s[2] * sn, this.pos.y + s[1], this.pos.z - s[0] * sn + s[2] * c);
    return out;
  }
  doorWorld(out) {
    const S = this.spec; const lx = S.w / 2 + 0.75, lz = S.seat[2] + 0.1;
    const c = Math.cos(this.heading), sn = Math.sin(this.heading);
    out.set(this.pos.x + lx * c + lz * sn, this.pos.y, this.pos.z - lx * sn + lz * c);
    return out;
  }
  syncMesh() {
    this.group.position.copy(this.pos);
    this.group.rotation.set(0, this.heading, 0);
    this.body.rotation.set(this.pitch, 0, this.roll);
    this.body.position.y = this.yv; const tm = this.braking ? sharedMats.brake : sharedMats.tail; if (this.tailMesh.material !== tm) this.tailMesh.material = tm; const bl = sharedMats.blink, hz = this.hazard ? 2 : this.signal; for (const k of [0, 1]) { const on = hz === 2 || hz === (k ? -1 : 1), m = on ? bl : sharedMats.amber; if (this.sig[k].material !== m) this.sig[k].material = m; } if (this.wheelMesh) this.wheelMesh.rotation.z = this.steer * 3.4;
  }

  // ctl: {throttle, brake, steer(-1..1, +left), handbrake}
  drive(dt, ctl) {
    const S = this.spec, W = this.G.world, A = this.G.admin, mine = !!A && this.G.player.vehicle === this, boost = mine && A.has('turbo'); // powers of the admin
    const broken = !(mine && A.has('car')) && (this.damage >= 100 || this.fuel === 0);
    let thr = broken ? 0 : ctl.throttle, brk = ctl.brake;
    const desert = W.desertH(this.pos.x, this.pos.z) > 0.3;
    const maxV = (boost ? Math.min(125, S.max * 1.8) : S.max) * (desert ? S.offroad : 1), push = boost ? S.accel * 2.2 : S.accel, stop = boost ? S.brake * 1.8 : S.brake;
    let a = 0;
    if (thr > 0) { if (this.speed < -0.5) a += stop * thr; else a += push * thr * Math.max(0, 1 - (this.speed / maxV) ** 2); }
    if (brk > 0) { if (this.speed > 0.5) a -= stop * brk; else a -= S.accel * 0.6 * brk * (this.speed > -14 ? 1 : 0); }
    a -= this.speed * (desert ? 0.12 : 0.035) + Math.sign(this.speed) * (desert ? 1.2 : 0.25);
    if (ctl.handbrake) a -= Math.sign(this.speed) * 6;
    if (Math.abs(this.speed) < 0.3 && !thr && !brk) { this.speed = 0; a = 0; }
    this.speed += a * dt;
    this.braking = brk > 0 && this.speed > 0.5 ? 1 : 0;
    // steering (+steer = left turn)
    const v2 = this.speed * this.speed, maxSteer = Math.min(S.steer / (1 + Math.abs(this.speed) * 0.045), this.G.player.vehicle === this && v2 > 1 ? Math.atan(26 * S.wb / v2) : 9); // your own car: fast turns stay safe
    this.steer = damp(this.steer, ctl.steer * maxSteer, 8, dt);
    const yawRate = this.speed / S.wb * Math.tan(this.steer);
    const grip = S.grip * (ctl.handbrake ? 0.25 : 1) * (desert ? 0.6 : 1) * (1 - this.G.env.wet * 0.3);
    this.vLat += -yawRate * this.speed * dt * 0.08 * (ctl.handbrake ? 3 : 1);
    this.vLat = damp(this.vLat, 0, grip * 0.8, dt);
    this.heading += yawRate * dt;
    this.integrate(dt);
    this.rpm = clamp(Math.abs(this.speed) / maxV, 0, 1);
  }

  integrate(dt) {
    const W = this.G.world, S = this.spec;
    const f = this.forward, rx = -f.z, rz = f.x; // right vector (heading forward = +z)
    const vx = f.x * this.speed + (-Math.cos(this.heading)) * this.vLat, vz = f.z * this.speed + Math.sin(this.heading) * this.vLat;
    const ox = this.pos.x, oz = this.pos.z;
    this.pos.x += vx * dt; this.pos.z += vz * dt;
    // collisions: circles along the length
    const r = S.w / 2 + 0.05, n = Math.max(2, Math.round(S.len / (S.w * 0.9)));
    let pushX = 0, pushZ = 0, hits = 0, nx = 0, nz = 0, deep = 0, at = null;
    const tmp = { x: 0, z: 0 };
    for (let k = 0; k < n; k++) {
      const o = (k / (n - 1) - 0.5) * (S.len - S.w);
      tmp.x = this.pos.x + f.x * o; tmp.z = this.pos.z + f.z * o;
      const bx = tmp.x, bz = tmp.z;
      const h = W.col.resolve(tmp, r, this.pos.y + 0.3, S.h);
      if (h) { const pen = Math.hypot(tmp.x - bx, tmp.z - bz); pushX += tmp.x - bx; pushZ += tmp.z - bz; nx += h.nx; nz += h.nz; hits++; if (pen >= deep) { deep = pen; at = { x: bx - h.nx * r, z: bz - h.nz * r, nx: h.nx, nz: h.nz }; } } // where it touched most: the dent goes there
      if (!W.isLand(tmp.x, tmp.z)) { pushX += (ox - this.pos.x); pushZ += (oz - this.pos.z); nx -= vx; nz -= vz; hits++; }
    }
    if (hits) {
      this.pos.x += pushX / hits; this.pos.z += pushZ / hits;
      const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const impact = -(vx * nx + vz * nz);
      if (impact > 1.5) this.onImpact(impact, at);
      const along = vx * f.x + vz * f.z;
      const newV = (vx + nx * Math.max(0, impact) * 1.25), newVz = (vz + nz * Math.max(0, impact) * 1.25);
      this.speed = (newV * f.x + newVz * f.z) * 0.92;
      if (Math.abs(this.speed) > Math.abs(along)) this.speed = along * 0.5;
    }
    // ground following + pitch/roll
    const fl = S.len * 0.4, hw = S.w * 0.45;
    const hF = W.heightAt(this.pos.x + f.x * fl, this.pos.z + f.z * fl), hB = W.heightAt(this.pos.x - f.x * fl, this.pos.z - f.z * fl);
    const hL = W.heightAt(this.pos.x - rx * hw, this.pos.z - rz * hw), hR = W.heightAt(this.pos.x + rx * hw, this.pos.z + rz * hw);
    const gy = Math.max((hF + hB) / 2, -0.2);
    this.pos.y = damp(this.pos.y, gy, 14, dt);
    const tp = -Math.atan2(hF - hB, fl * 2), tr = Math.atan2(hR - hL, hw * 2);
    const accel = (this.speed - (this._ls ?? this.speed)) / Math.max(dt, 1e-3); this._ls = this.speed;
    this.pitch = damp(this.pitch, tp - clamp(accel, -15, 15) * 0.004, 8, dt);
    this.roll = damp(this.roll, tr + clamp(this.vLat * 0.02 + this.steer * this.speed * 0.006, -0.08, 0.08), 6, dt);
    this.spin += this.speed * dt / this.spec.wr;
    for (const w of this.wheels) {
      w.mesh.rotation.x = this.spin;
      w.piv.rotation.y = w.front ? this.steer : 0;
    }
    if (this.type === 'moto') { const lat = this.speed * this.speed / this.spec.wb * Math.tan(this.steer); this.roll = damp(this.roll, clamp(-Math.atan(lat / 9.8), -0.7, 0.7) * clamp(this.speed / 6, 0, 1), 5, dt); } // a motorbike leans into the turn as much as the turn needs
    this.syncMesh();
  }

  onImpact(v, hit) {
    const safe = this.G.player.vehicle === this && this.G.admin?.has('car'), dmg = safe ? 0 : Math.max(0, v - 3) * 2.2;
    this.damage = Math.min(100, this.damage + dmg); if (hit && !safe) this.dentAt(hit.x, hit.z, hit.nx, hit.nz, v, hit.y);
    if (this.G.player.vehicle === this) {
      this.wreck = this.damage - dmg >= 100; this.G.audio.crash(Math.min(1, v / 20));
      this.G.cam.shake = Math.min(0.5, v * 0.02); this.G.input.rumble(160 + v * 8, v / 25, v / 18);
      if (v > 14) this.G.player.hurt((v - 14) * 2.5);
      if (this.damage >= 100 && !this.wreck) this.G.ui.notify('🚗 Your car broke down.', [['Order roadside help', () => { const r = this.recId && this.G.cars.rec(this.recId); r ? this.G.cars.help(r, 'road') : this.G.ui.toast('This is not your own car.'); }], ['Later', null]], 30);
    }
  }

  // a dent where the car was hit (a point in the world, the direction it was pushed, the speed of the hit)
  dentAt(wx, wz, nx, nz, sp, y) {
    if (!this.skin || this.remote) return 0; const S = this.spec, s = depthFor(sp); if (s < 0.012) return 0;
    const c = Math.cos(this.heading), sn = Math.sin(this.heading), dx = wx - this.pos.x, dz = wz - this.pos.z, hw = S.w / 2, hl = S.len / 2;
    let x = clamp(dx * c - dz * sn, -hw, hw), z = clamp(dx * sn + dz * c, -hl, hl); const lx = nx * c - nz * sn, lz = nx * sn + nz * c, ex = hw - Math.abs(x), ez = hl - Math.abs(z);
    if (ex <= ez || ex < 0.25) x = (x < 0 ? -1 : 1) * hw * 0.96; if (ez < ex || ez < 0.25) z = (z < 0 ? -1 : 1) * hl * 0.97; // on the body: a side, an end or a corner
    const yy = clamp(y ?? S.h * 0.36 + 0.04 + (Math.random() - 0.5) * 0.12, 0.25, S.h * 0.8);
    addDent(this.dents, x, yy, z, lx, lz, s); this._dc = null; this._dirty = true;
    this.G.vehicles.debris?.burst(wx, this.pos.y + yy, wz, nx, nz, Math.round(4 + s * 40), this.type === 'taxi' ? '#1a9a9a' : this.color);
    return s;
  }
  dentStr() { return this._dc ??= encode(this.dents, this.spec); }
  setDents(code) { if ((code || '') === this.dentStr() || !this.skin) return; this.dents = decode(code, this.spec); this._dc = null; if (this.dents.length) deform(this); else undent(this); }
  fix() { undent(this); this._dc = null; this.broken = {}; } // a workshop took the dents out
  setNight(n) {
    // shared materials updated by manager
  }
  dispose() { this.group.parent && this.group.parent.remove(this.group); freeDents(this); }
}

export class VehicleManager {
  constructor(G) {
    this.G = G; this.list = []; this.group = new THREE.Group(); G.scene.add(this.group); this.debris = new Debris(G);
    this.parkedSpawned = new Set();
  }
  add(v) { this.list.push(v); this.group.add(v.group); return v; }
  remove(v) { const i = this.list.indexOf(v); if (i >= 0) this.list.splice(i, 1); v.dispose(); }

  spawnOwned(rec, x, z, heading) {
    let v = this.list.find(o => o.recId === rec.id);
    if (v) { v.place(x, z, heading); v.speed = 0; return v; }
    v = new Vehicle(this.G, rec.model, rec.color, { owned: true, damage: rec.damage || 0, dents: rec.dents, opt: { ...(rec.opt || {}), seed: rec.id.length * 31 + rec.id.charCodeAt(rec.id.length - 1) } });
    v.recId = rec.id; v.fuel = rec.fuel; v.place(x, z, heading);
    if (rec.tuned) v.spec = { ...v.spec, max: v.spec.max * 1.1, accel: v.spec.accel * 1.12 };
    return this.add(v);
  }

  nearest(p, maxD = 4) {
    let best = null, bd = maxD;
    for (const v of this.list) {
      const d = Math.hypot(v.pos.x - p.x, v.pos.z - p.z) - v.spec.len * 0.3;
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }

  // parked decorative cars near the player (lots, villas, showroom)
  manageParked() {
    const W = this.G.world, P = this.G.player.pos;
    const rng = mulberry32(1);
    const spots = W.parkSpots(), live = new Set(); spots.forEach((s, idx0) => { const idx = s.key ? Math.floor(Math.abs(Math.sin(s.x * 12.9 + s.z * 7.3)) * 1e5) : idx0;
      const d = Math.hypot(s.x - P.x, s.z - P.z);
      const key = s.key || 'p' + idx0; live.add(key);
      if (d < (this.G.parkD || 170) && !this.parkedSpawned.has(key)) {
        if (s.kind === 'taxi' && this.G.state.taxiTaken === key) return;
        const r = mulberry32(idx * 13 + 5);
        let model = s.kind === 'taxi' ? 'rawa_taxi' : ['oryx_sedra', 'dhow_majlis', 'oryx_sedra', 'lusail_grand', 'sidra_hauler', 'dhow_fox', 'falcon_gt'][Math.floor(r() * 7)];
        if (s.kind === 'display') model = ['falcon_saqr', 'falcon_gt', 'lusail_grand', 'dhow_majlis', 'gazelle_600'][s.idx % 5];
        if (r() < 0.25 && s.kind === 'lot') return; // empty bay
        if (this.list.some(o => Math.abs(o.pos.x - s.x) < 3 && Math.abs(o.pos.z - s.z) < 3)) return;
        const v = new Vehicle(this.G, model, PAINTS[Math.floor(r() * PAINTS.length)], { parked: true, lod: true });
        v.place(s.x, s.z, s.rot); v.parkKey = key; v.parkIdx = key; v.display = s.kind === 'display'; v.isTaxiStand = s.kind === 'taxi';
        this.add(v); this.parkedSpawned.add(key);
      } else if (d > 240 && this.parkedSpawned.has(key)) {
        const v = this.list.find(o => o.parkKey === key);
        if (v && v !== this.G.player.vehicle) this.remove(v);
        this.parkedSpawned.delete(key);
      }
    });
    for (const key of [...this.parkedSpawned]) if (!live.has(key)) { const v = this.list.find(o => o.parkKey === key); if (v && v !== this.G.player.vehicle) this.remove(v); this.parkedSpawned.delete(key); }
    void rng;
  }

  update(dt) {
    const env = this.G.env;
    const dk = env.dark ?? env.night; sharedMats.head.emissiveIntensity = 0.2 + dk * 2.5;
    sharedMats.tail.emissiveIntensity = 0.3 + dk * 1.6;
    sharedMats.brake.emissiveIntensity = 1.8 + dk * 2; sharedMats.blink.emissiveIntensity = (Math.floor(this.G.clock.total * 2.6) % 2) ? 5 : 0.1; sharedMats.hazard.emissiveIntensity = (Math.floor(this.G.clock.total * 2) % 2) ? 3 : 0;
    this._t = (this._t || 0) + dt;
    if (this._t > 1) { this._t = 0; this.manageParked(); }
    for (const v of this.list) if (v._dirty) { v._dirty = false; deform(v); } // new dents, at most once a frame
    this.debris.update(dt);
    // vehicle-vehicle collisions: circles along each car
    const L = this.list, P = this.G.player.vehicle, circ = v => { const S = v.spec, n = Math.max(2, Math.round(S.len / (S.w * 0.9))), f = v.forward, o = []; for (let k = 0; k < n; k++) { const t = (k / (n - 1) - 0.5) * (S.len - S.w); o.push(v.pos.x + f.x * t, v.pos.z + f.z * t); } return o; }, bumper = v => v.spec.h * 0.36 + 0.04;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j];
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      const rr = (a.spec.len + b.spec.len) * 0.5;
      if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
      let best = null; const ca = circ(a), cb = circ(b), m = (a.spec.w + b.spec.w) * 0.5;
      for (let p = 0; p < ca.length; p += 2) for (let q = 0; q < cb.length; q += 2) {
        const ddx = cb[q] - ca[p], ddz = cb[q + 1] - ca[p + 1], d = Math.hypot(ddx, ddz);
        if (d < m && d > 1e-4 && (!best || m - d > best.p)) best = { p: m - d, nx: ddx / d, nz: ddz / d, x: ca[p] + ddx / d * a.spec.w / 2, z: ca[p + 1] + ddz / d * a.spec.w / 2 };
      }
      if (best) {
        { const push = best.p * 0.5, nx = best.nx, nz = best.nz;
          const am = a.parked && !a.ai ? 0.15 : 1, bm = b.parked && !b.ai ? 0.15 : 1;
          a.pos.x -= nx * push * am; a.pos.z -= nz * push * am; b.pos.x += nx * push * bm; b.pos.z += nz * push * bm;
          const fa = a.forward, fb = b.forward, rel = (a.speed * fa.x - b.speed * fb.x) * nx + (a.speed * fa.z - b.speed * fb.z) * nz; // how fast they came together
          if (rel > 2) {
            const now = performance.now(), again = a._hitBy === b && now - a._hitT < 700; a._hitBy = b; b._hitBy = a; a._hitT = b._hitT = now; // one crash, not one every frame while they touch
            if (!again && (a === P || b === P)) {
              const me = a === P ? a : b, o = me === a ? b : a, s = me === a ? 1 : -1, y = (bumper(a) + bumper(b)) / 2;
              me.onImpact(rel, { x: best.x, z: best.z, nx: -nx * s, nz: -nz * s, y }); this.G.npcs?.onCarBump(o);
              // the other car dents too (a car of another player is dented by that player's own game; "Perfect cars" keeps only your own cars perfect)
              if (!o.remote && !(o.owned && this.G.admin?.has('car'))) { o.dentAt(best.x, best.z, nx * s, nz * s, rel, y); o.damage = Math.min(o.ai ? 95 : 100, o.damage + Math.max(0, rel - 3) * 2.2); if (o.ai) { o.ai.stunned = Math.max(o.ai.stunned || 0, 2 + rel * 0.3); if (o.damage >= 70) { o.ai.stunned = 1e9; o.hazard = true; } } }
            }
            a.speed *= 0.4; b.speed *= 0.4; for (const q of [a, b]) if (q.ai) q.ai.speed = Math.min(q.ai.speed, Math.abs(q.speed)); // a traffic car loses its speed too
          }
          a.syncMesh(); b.syncMesh();
        }
      }
    }
  }
}
