// Instanced street furniture and vegetation per map tile: palms, trees, lamps, traffic lights
import * as THREE from 'three';
import { GeoAccum } from './geo.js';
import { mulberry32 } from './util.js';
import { BASE } from './config.js';

const uni = { uTime: { value: 0 }, uWind: { value: 1 } };
export const windUniforms = uni;
function windify(mat, k) {
  mat.onBeforeCompile = s => { Object.assign(s.uniforms, uni); s.vertexShader = 'uniform float uTime; uniform float uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vec4 wp = vec4(0.0);
    #ifdef USE_INSTANCING
      wp = instanceMatrix[3];
    #endif
    float ph = wp.x * 0.05 + wp.z * 0.07, hg = max(position.y - 5.0, 0.0) + length(position.xz) * 0.6, q = ${k.toFixed(2)} * hg * hg * 0.004 * uWind;
    transformed.x += sin(uTime * 1.7 + ph) * q + sin(uTime * 4.1 + ph + position.z) * q * 0.25; transformed.z += cos(uTime * 1.3 + ph) * q * 0.8; transformed.y += sin(uTime * 3.0 + ph + position.x * 2.0) * q * 0.2;`); };
  mat.customProgramCacheKey = () => 'wind' + k; return mat;
}
function leafTex(kind) { // alpha-cut foliage drawn on a canvas
  const c = document.createElement('canvas'); c.width = 256; c.height = kind === 'palm' ? 64 : 256; const x = c.getContext('2d'), r = mulberry32(kind === 'palm' ? 3 : 8);
  if (kind === 'palm') { x.strokeStyle = '#7d7a3c'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, 32); x.lineTo(256, 32); x.stroke(); for (let k = 2; k < 250; k += 2.1) { const l = 30 * Math.sin(Math.min(1, (k + 10) / 120) * 1.57) * (1 - Math.max(0, k - 170) / 130); for (const s of [-1, 1]) { const g = 90 + r() * 60; x.strokeStyle = `rgb(${g * 0.62 | 0},${g | 0},${g * 0.42 | 0})`; x.lineWidth = 1.7; x.beginPath(); x.moveTo(k, 32); x.quadraticCurveTo(k + 9, 32 + s * l * 0.5, k + 17, 32 + s * l); x.stroke(); } } }
  else for (let k = 0; k < 1100; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 112, g = 60 + r() * 62; x.fillStyle = `rgb(${g * 0.72 | 0},${g * 0.95 | 0},${g * 0.45 | 0})`; x.beginPath(); x.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2 + r() * 2.6, 4 + r() * 5, r() * 3, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
let S = null;
function shared() {
  if (S) return S; S = {}; const rng = mulberry32(9);
  { // date palm: 22 arched fronds with leaf texture, ringed trunk, date clusters
    const p = [], u = [], n = [], ix = []; for (let f = 0; f < 22; f++) { const yaw = f / 22 * 6.2832 * 2.618, t0 = f / 22, up = 1.25 - t0 * 1.75, L = 3.3 + rng() * 0.8, N = 6, cy = Math.cos(yaw), sy = Math.sin(yaw); for (const tw of [-0.5, 0.5]) { const b = p.length / 3; for (let k = 0; k <= N; k++) { const t = k / N, r = t * L * Math.cos(up * 0.55), y = Math.sin(up * 0.8) * t * L * 0.9 - t * t * (1.5 + t0 * 1.1), w = 0.46; for (const s of [0, 1]) { const o = s * w * (tw > 0 ? 1 : -1), d = -Math.abs(o) * 0.75; p.push(r * cy - o * sy, 8.1 + y + d, r * sy + o * cy); n.push(cy * 0.35, 0.9, sy * 0.35); u.push(t, 0.5 + s * 0.5 * (tw > 0 ? 1 : -1)); } } for (let k = 0; k < N; k++) { const a = b + k * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } }
    const g = S.frond = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix);
    S.frondM = windify(new THREE.MeshStandardMaterial({ map: leafTex('palm'), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.75 }), 1);
    const a = new GeoAccum(), tr = new THREE.CylinderGeometry(0.17, 0.27, 8, 9, 22); tr.translate(0, 4, 0); const q = tr.attributes.position; for (let k = 0; k < q.count; k++) { const r = 1 + 0.16 * (Math.round(q.getY(k) * 2.75) % 2); q.setX(k, q.getX(k) * r); q.setZ(k, q.getZ(k) * r); } tr.computeVertexNormals(); a.addGeometry(tr, new THREE.Matrix4()); a.place(new THREE.SphereGeometry(0.36, 8, 6), 0, 8, 0); for (let k = 0; k < 4; k++) a.place(new THREE.SphereGeometry(0.2, 6, 5), Math.cos(k * 1.6) * 0.5, 7.4, Math.sin(k * 1.6) * 0.5, 0, 1, 1.5, 1); S.trunk = a.toGeometry(); S.trunkM = new THREE.MeshStandardMaterial({ color: 0x8a6c4d, roughness: 1 });
  }
  { const p = [], u = [], n = [], r = mulberry32(21); for (let k = 0; k < 26; k++) { const a = r() * 6.28, e = r() * 1.2 - 0.2, d = 1.1 + r() * 0.9, c = [Math.cos(a) * Math.cos(e) * d, 4.6 + Math.sin(e) * d * 0.9, Math.sin(a) * Math.cos(e) * d], s = 1.0 + r() * 0.55, o = new THREE.Euler(r() * 3, r() * 3, r() * 3), v = new THREE.Vector3(); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set(i * s, j * s, 0).applyEuler(o); p.push(c[0] + v.x, c[1] + v.y, c[2] + v.z); u.push(i / 2 + 0.5, j / 2 + 0.5); const l = Math.hypot(c[0], c[1] - 3.6, c[2]); n.push(c[0] / l, (c[1] - 3.6) / l, c[2] / l); } }
    const g = S.leaf = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); S.leafM = windify(new THREE.MeshStandardMaterial({ map: leafTex('leaf'), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 }), 0.35);
    const t = new GeoAccum(); t.place(new THREE.CylinderGeometry(0.12, 0.22, 4, 7), 0, 2, 0); for (let k = 0; k < 4; k++) t.place(new THREE.CylinderGeometry(0.05, 0.1, 1.8, 5), Math.cos(k * 1.6) * 0.45, 4.1, Math.sin(k * 1.6) * 0.45, 0, 1, 1, 1, null, Math.sin(k * 1.6) * 0.6, -Math.cos(k * 1.6) * 0.6); S.bole = t.toGeometry(); }
  { const a = new GeoAccum(); a.place(new THREE.CylinderGeometry(0.06, 0.12, 9, 8), 0, 4.5, 0); a.place(new THREE.CylinderGeometry(0.2, 0.24, 0.6, 8), 0, 0.3, 0); a.box(0, 9, -1, 0.08, 0.08, 2.2); a.box(0, 8.98, -2.1, 0.3, 0.1, 0.8); S.lamp = a.toGeometry(); S.lampM = new THREE.MeshStandardMaterial({ color: 0x6a6e73, metalness: 0.8, roughness: 0.4 }); const h = new GeoAccum(); h.box(0, 8.9, -2.1, 0.26, 0.05, 0.7); S.head = h.toGeometry(); S.headM = new THREE.MeshStandardMaterial({ color: 0x777777, emissive: 0xffdcae, emissiveIntensity: 0 });
    const pool = new THREE.CircleGeometry(9.5, 24).rotateX(-Math.PI / 2); pool.translate(0, 0.09, -2.6); const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,214,150,1)'); g.addColorStop(0.45, 'rgba(255,200,130,0.4)'); g.addColorStop(1, 'rgba(255,190,120,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); S.pool = pool; S.poolM = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -20 }); }
  { const a = new GeoAccum(); a.place(new THREE.CylinderGeometry(0.08, 0.12, 5.6, 8), 0, 2.8, 0); a.box(0, 4.7, 0.02, 0.42, 1.3, 0.3); a.box(0, 4.7, -0.14, 0.66, 1.56, 0.04); for (let k = 0; k < 3; k++) a.box(0, 5.28 - k * 0.42, 0.26, 0.34, 0.04, 0.22); a.box(0, 2.3, 0.05, 0.3, 0.6, 0.22); S.tl = a.toGeometry(); S.tlM = new THREE.MeshStandardMaterial({ color: 0x2a2c2f, roughness: 0.6 }); S.bulb = [0, 1, 2].map(k => new THREE.CircleGeometry(0.14, 14).translate(0, 5.1 - k * 0.42, 0.185)); S.tlMats = [0, 1].map(() => [0xff2a1a, 0xffb21a, 0x2aff6a].map(c => new THREE.MeshStandardMaterial({ color: 0x141414, emissive: c, emissiveIntensity: 0.05 }))); }
  return S;
}

const q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4();
export class TileProps {
  constructor(W, t, L) {
    const K = shared(); this.sets = []; const add = (list, g, m, D, sh = true, rot = it => it.rot) => { if (!list.length) return; const im = new THREE.InstancedMesh(g, m, list.length); list.forEach((it, i) => { q.setFromAxisAngle(up, rot(it)); s.setScalar(it.s || 1); p.set(it.x, BASE, it.z); im.setMatrixAt(i, m4.compose(p, q, s)); }); im.castShadow = sh; im.receiveShadow = true; im.computeBoundingSphere(); t.group.add(im); this.sets.push([im, D]); };
    const any = it => it.x * 1.7 + it.z; add(L.palms, K.trunk, K.trunkM, 420, true, any); add(L.palms, K.frond, K.frondM, 620, true, any); add(L.trees, K.bole, K.trunkM, 300, true, any); add(L.trees, K.leaf, K.leafM, 480, true, any);
    add(L.lamps, K.lamp, K.lampM, 300); add(L.lamps, K.head, K.headM, 900, false); add(L.lamps, K.pool, K.poolM, 320, false); add(L.sigs, K.tl, K.tlM, 300);
    for (const ax of [0, 1]) { const l = L.sigs.filter(e => e.axis === ax); K.bulb.forEach((g, c) => add(l, g, K.tlMats[ax][c], 350, false)); }
    for (const e of L.palms) t.col.circle(e.x, e.z, 0.28, 7); for (const e of L.trees) t.col.circle(e.x, e.z, 0.25, 4); for (const e of [...L.lamps, ...L.sigs]) t.col.circle(e.x, e.z, 0.16, 8);
  }
  lod(d) { const k = TileProps.dist || 1; for (const [m, D] of this.sets) m.visible = d < D * k; }
  static lightState(axis, t) { const c = t % 50, a = axis === 0 ? c : (c + 25) % 50; return a < 20 ? 'G' : a < 23 ? 'Y' : 'R'; }
  static update(W, dt, env) {
    const K = shared(); uni.uTime.value += dt; uni.uWind.value = env.wind; K.headM.emissiveIntensity = env.night * 5; K.poolM.opacity = env.night * 0.5; K.poolM.visible = env.night > 0.05;
    for (const ax of [0, 1]) { const st = TileProps.lightState(ax, W.G.clock.total), [r, y, g] = K.tlMats[ax]; r.emissiveIntensity = st === 'R' ? 4 : 0.05; y.emissiveIntensity = st === 'Y' ? 4 : 0.05; g.emissiveIntensity = st === 'G' ? 4 : 0.05; }
  }
}
export const Props = TileProps;
