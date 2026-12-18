// Instanced street furniture and vegetation per map tile: palms, trees, lamps, traffic lights
import * as THREE from 'three';
import { GeoAccum } from './geo.js';
import { mulberry32 } from './util.js';
import { BASE } from './config.js';
import { cityU } from './citymat.js';
import { lampGlint, glintGeo } from './wet.js';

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
  const c = document.createElement('canvas'); c.width = kind === 'palm' || kind === 'tree' ? 512 : 256; c.height = kind === 'palm' ? 128 : c.width; const x = c.getContext('2d'), r = mulberry32(kind === 'palm' ? 3 : 8);
  if (kind === 'tree') { // sprigs of single leaves with gaps between them, so a crown has a broken, leafy edge instead of a smooth ball
    const leaf = (px, py, a, s, g) => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = `rgb(${g * 0.6 | 0},${g * 0.88 | 0},${g * 0.36 | 0})`; x.beginPath(); x.moveTo(-s, 0); x.quadraticCurveTo(0, -s * 0.52, s, 0); x.quadraticCurveTo(0, s * 0.52, -s, 0); x.fill();
      x.fillStyle = 'rgba(255,255,210,0.13)'; x.beginPath(); x.moveTo(-s, 0); x.quadraticCurveTo(0, -s * 0.52, s, 0); x.closePath(); x.fill(); x.strokeStyle = 'rgba(28,38,14,0.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(-s * 0.85, 0); x.lineTo(s * 0.85, 0); x.stroke(); x.restore(); };
    for (let k = 0; k < 140; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 120; leaf(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, r() * 6.28, 13 + r() * 7, 55 + r() * 50); } // dense, shaded heart
    for (let k = 0; k < 16; k++) { const a0 = k / 16 * 6.28 + r() * 0.3, len = 130 + r() * 100, sx = 256 + Math.cos(a0) * 40, sy = 256 + Math.sin(a0) * 40, ex = Math.cos(a0), ey = Math.sin(a0);
      x.strokeStyle = 'rgb(74,60,40)'; x.lineWidth = 2; x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + ex * len, sy + ey * len); x.stroke();
      for (let t = 0.1; t < 1; t += 0.09) for (const sd of [-1, 1]) { const la = a0 + sd * (0.65 + r() * 0.45), s = (13 + r() * 8) * (1.1 - t * 0.3), px = sx + ex * len * t, py = sy + ey * len * t; leaf(px + Math.cos(la) * s * 0.9, py + Math.sin(la) * s * 0.9, la, s, 75 + r() * 80); }
      leaf(sx + ex * (len + 12), sy + ey * (len + 12), a0, 14, 90 + r() * 70); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  if (kind === 'palm') { const L = (y0, y1, g) => { x.strokeStyle = `rgb(${g * 0.74 | 0},${g * 0.93 | 0},${g * 0.56 | 0})`; void y0; void y1; }; for (let k = 4; k < 494; k += 5.2) { const l = 60 * Math.sin(Math.min(1, (k + 26) / 190) * 1.57) * (1 - Math.max(0, k - 330) / 250); for (const s of [-1, 1]) { L(0, 0, 84 + r() * 62); x.lineWidth = 3; x.beginPath(); x.moveTo(k, 64); x.quadraticCurveTo(k + 14, 64 + s * l * 0.5, k + 24 + r() * 8, 64 + s * l * (0.9 + r() * 0.12)); x.stroke(); } } x.strokeStyle = '#8d8a58'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 64); x.lineTo(506, 64); x.stroke(); }
  else for (let k = 0; k < 1100; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 112, g = 60 + r() * 62; x.fillStyle = `rgb(${g * 0.72 | 0},${g * 0.95 | 0},${g * 0.45 | 0})`; x.beginPath(); x.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2 + r() * 2.6, 4 + r() * 5, r() * 3, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
let S = null;
function shared() {
  if (S) return S; S = {}; const rng = mulberry32(9);
  { // date palm: 22 arched fronds with leaf texture, ringed trunk, date clusters
    const p = [], u = [], n = [], ix = []; const FN = 30; for (let f = 0; f < FN; f++) { const yaw = f * 2.39996, t0 = f / FN, up = 1.35 - t0 * 1.95, L = 3.5 + rng() * 0.7, N = 5, cy = Math.cos(yaw), sy = Math.sin(yaw); for (const tw of [-0.5, 0.5]) { const b = p.length / 3; for (let k = 0; k <= N; k++) { const t = k / N, r = t * L * Math.cos(up * 0.55), y = Math.sin(up * 0.8) * t * L * 0.9 - t * t * (1.5 + t0 * 1.1), w = 0.4 * (1 - t * 0.25); for (const s of [0, 1]) { const o = s * w * (tw > 0 ? 1 : -1), d = -Math.abs(o) * 0.75; p.push(r * cy - o * sy, 8.1 + y + d, r * sy + o * cy); n.push(cy * 0.35, 0.9, sy * 0.35); u.push(t, 0.5 + s * 0.5 * (tw > 0 ? 1 : -1)); } } for (let k = 0; k < N; k++) { const a = b + k * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } }
    const g = S.frond = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix);
    S.frondM = windify(new THREE.MeshStandardMaterial({ map: leafTex('palm'), alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.6 }), 1);
    const a = new GeoAccum(), tr = new THREE.CylinderGeometry(0.17, 0.27, 8, 9, 14); tr.translate(0, 4, 0); const q = tr.attributes.position; for (let k = 0; k < q.count; k++) { const r = 1 + 0.1 * (Math.round(q.getY(k) * 1.75) % 2); q.setX(k, q.getX(k) * r); q.setZ(k, q.getZ(k) * r); } tr.computeVertexNormals(); a.addGeometry(tr, new THREE.Matrix4()); a.place(new THREE.SphereGeometry(0.36, 8, 6), 0, 8, 0); for (let k = 0; k < 4; k++) a.place(new THREE.SphereGeometry(0.2, 6, 5), Math.cos(k * 1.6) * 0.5, 7.4, Math.sin(k * 1.6) * 0.5, 0, 1, 1.5, 1); S.trunk = a.toGeometry(); S.trunkM = new THREE.MeshStandardMaterial({ color: 0x8b7a66, roughness: 1 }); S.boleM = new THREE.MeshStandardMaterial({ color: 0x7d6f60, roughness: 1 });
    for (const [m, code, key] of [[S.trunkM, 'vec2 b = vec2( ba * 1.7507, vOP.y * 3.4 ); float bs = abs( fract( b.x + b.y * 0.5 ) - 0.5 ) + abs( fract( b.x - b.y * 0.5 ) - 0.5 ); diffuseColor.rgb *= 0.42 + 0.85 * smoothstep( 0.12, 0.75, bs );', 'palmbark'], [S.boleM, 'diffuseColor.rgb *= 0.72 + 0.4 * ( sin( ba * 9.0 + sin( vOP.y * 5.0 ) * 1.4 ) * 0.5 + 0.5 ) * ( 0.7 + 0.3 * sin( vOP.y * 21.0 + ba * 3.0 ) );', 'treebark']]) { m.onBeforeCompile = s => { s.vertexShader = 'varying vec3 vOP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vOP = position;'); s.fragmentShader = 'varying vec3 vOP;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n float ba = atan( vOP.z, vOP.x ); ' + code); }; m.customProgramCacheKey = () => key; }
  }
  { // shade tree: 70 leaf cards in five uneven clumps, each clump reached by its own branch; darker inside and underneath
    const p = [], u = [], n = [], cl = [], r = mulberry32(21), C = new THREE.Vector3(0, 5, 0), lobes = [], v = new THREE.Vector3(), w = new THREE.Vector3(), o = new THREE.Euler();
    for (let k = 0; k < 5; k++) { const a = k * 1.257 + r() * 0.5, d = k ? 1.0 + r() * 0.5 : 0; lobes.push([new THREE.Vector3(Math.cos(a) * d, k ? 4.4 + r() * 1.1 : 5.6, Math.sin(a) * d), k ? 1.05 + r() * 0.35 : 1.3]); }
    for (let k = 0; k < 70; k++) { const [L, R] = lobes[k % 5]; w.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize(); const c = L.clone().addScaledVector(w, R * (0.35 + 0.65 * Math.sqrt(r()))), s = 0.6 + r() * 0.35; o.set(r() * 3, r() * 3, r() * 3);
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set(i * s, j * s, 0).applyEuler(o).add(c); p.push(v.x, v.y, v.z); u.push(i / 2 + 0.5, j / 2 + 0.5);
        w.copy(v).sub(C).multiplyScalar(0.55).addScaledVector(v.clone().sub(L), 0.45 / R).normalize(); w.y += 0.25; w.normalize(); n.push(w.x, w.y, w.z);
        const ao = (0.5 + 0.5 * Math.min(1, v.distanceTo(C) / 2.6)) * (0.72 + 0.28 * Math.min(1, Math.max(0, (v.y - 3.6) / 2.4))); cl.push(ao, ao, ao); } }
    const g = S.leaf = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); S.leafM = windify(new THREE.MeshStandardMaterial({ map: leafTex('tree'), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.8, vertexColors: true }), 0.35);
    const t = new GeoAccum(), up = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1); t.place(new THREE.CylinderGeometry(0.12, 0.22, 4, 7), 0, 2, 0);
    for (const [L] of lobes) { const a = new THREE.Vector3(0, 3.2 + r() * 0.5, 0), b = L.clone().multiplyScalar(0.85), d = b.clone().sub(a), len = d.length(); q4.setFromUnitVectors(up, d.normalize()); m4.compose(a.clone().add(b).multiplyScalar(0.5), q4, one); t.addGeometry(new THREE.CylinderGeometry(0.045, 0.1, len, 5), m4); }
    S.bole = t.toGeometry(); }
  { const a = new GeoAccum(); a.place(new THREE.CylinderGeometry(0.06, 0.12, 9, 8), 0, 4.5, 0); a.place(new THREE.CylinderGeometry(0.2, 0.24, 0.6, 8), 0, 0.3, 0); a.box(0, 9, -1, 0.08, 0.08, 2.2); a.box(0, 8.98, -2.1, 0.3, 0.1, 0.8); S.lamp = a.toGeometry(); S.lampM = new THREE.MeshStandardMaterial({ color: 0x6a6e73, metalness: 0.8, roughness: 0.4 }); const h = new GeoAccum(); h.box(0, 8.9, -2.1, 0.26, 0.05, 0.7); S.head = h.toGeometry(); S.headM = new THREE.MeshStandardMaterial({ color: 0x777777, emissive: 0xffdcae, emissiveIntensity: 0 });
    const pool = new THREE.CircleGeometry(9.5, 24).rotateX(-Math.PI / 2); pool.translate(0, 0.09, -2.6); const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,214,150,1)'); g.addColorStop(0.45, 'rgba(255,200,130,0.4)'); g.addColorStop(1, 'rgba(255,190,120,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); S.pool = pool; S.poolM = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -20 }); }
  { // Ramadan and Eid: a crescent with a star; National Day: a flag. Both hang on the street lamps
    const a = new THREE.Shape(); a.absarc(0, 0, 0.62, 0.62, Math.PI * 2 - 0.62, false); a.absarc(0.27, 0, 0.45, Math.PI * 2 - 0.92, 0.92, true); const st = new THREE.Shape(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 0.085 : 0.21, t = k * Math.PI / 5 + Math.PI / 2; st[k ? 'lineTo' : 'moveTo'](0.36 + Math.cos(t) * r, Math.sin(t) * r); } st.closePath();
    const m = new GeoAccum(), ex = { depth: 0.06, bevelEnabled: false, curveSegments: 18 }; m.place(new THREE.ExtrudeGeometry(a, ex), 0.95, 6.6, -0.03); m.place(new THREE.ExtrudeGeometry(st, ex), 0.95, 6.6, -0.03); m.box(0.25, 6.6, 0, 0.36, 0.05, 0.05); S.moon = m.toGeometry().rotateY(Math.PI / 2); S.moonM = new THREE.MeshStandardMaterial({ color: 0xd8a93c, roughness: 0.4, metalness: 0.3, emissive: 0xffb84a, emissiveIntensity: 0.15 });
    const p = [], c = [], W = [0.93, 0.93, 0.92], M = [0.25, 0.007, 0.04], T = (q, k) => { for (const [x, y] of q) { p.push(x, y, 0); c.push(...k); } }, x0 = 0.1, x1 = 0.62, x2 = 0.9, x3 = 2.5, h = 1.0, y0 = 6.2; // 11 to 28, nine white points
    for (let k = 0; k < 9; k++) { const u = y0 + k * h / 9, v = u + h / 9, w = (u + v) / 2; T([[x0, u], [x1, u], [x1, v], [x0, u], [x1, v], [x0, v], [x1, u], [x2, w], [x1, v]], W); T([[x1, u], [x2, u], [x2, w], [x2, w], [x2, v], [x1, v], [x2, u], [x3, u], [x3, v], [x2, u], [x3, v], [x2, v]], M); }
    const f = S.flag = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); f.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); f.computeVertexNormals(); f.rotateY(Math.PI / 2); S.flagM = windify(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }), 2.2); }
  { const a = new GeoAccum(); a.place(new THREE.CylinderGeometry(0.08, 0.12, 5.6, 8), 0, 2.8, 0); a.box(0, 4.7, 0.02, 0.42, 1.3, 0.3); a.box(0, 4.7, -0.14, 0.66, 1.56, 0.04); for (let k = 0; k < 3; k++) a.box(0, 5.28 - k * 0.42, 0.26, 0.34, 0.04, 0.22); a.box(0, 2.3, 0.05, 0.3, 0.6, 0.22); S.tl = a.toGeometry(); S.tlM = new THREE.MeshStandardMaterial({ color: 0x2a2c2f, roughness: 0.6 }); S.bulb = [0, 1, 2].map(k => new THREE.CircleGeometry(0.14, 14).translate(0, 5.1 - k * 0.42, 0.185)); S.tlMats = [0, 1].map(() => [0xff2a1a, 0xffb21a, 0x2aff6a].map(c => new THREE.MeshStandardMaterial({ color: 0x141414, emissive: c, emissiveIntensity: 0.05 }))); }
  { // bush with flowers, litter bin, parking sign, power box, bench, bollard
    const bp = [], bu = [], bn = [], bc = [], r = mulberry32(33); for (let k = 0; k < 14; k++) { const a = r() * 6.28, d = r() * 0.5, c = [Math.cos(a) * d, 0.42 + r() * 0.4, Math.sin(a) * d], s = 0.42 + r() * 0.2, o = new THREE.Euler(r() * 3, r() * 3, r() * 3), v = new THREE.Vector3(); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set(i * s, j * s, 0).applyEuler(o); bp.push(c[0] + v.x, Math.max(0.02, c[1] + v.y), c[2] + v.z); bu.push(i / 2 + 0.5, j / 2 + 0.5); const l = Math.hypot(c[0], c[1], c[2]) || 1; bn.push(c[0] / l, c[1] / l + 0.3, c[2] / l); bc.push(1, 1, 1); } }
    const g = S.bush = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(bn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(bu, 2)); S.bushM = windify(new THREE.MeshStandardMaterial({ map: leafTex('leaf'), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 }), 0.1);
    const furn = (parts) => { const p = [], n = [], c = [], col = new THREE.Color(); for (const [geo, hex, x, y, z, ry = 0, rx = 0] of parts) { const h = geo.index ? geo.toNonIndexed() : geo, m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0)).setPosition(x, y, z); h.applyMatrix4(m); p.push(...h.attributes.position.array); n.push(...h.attributes.normal.array); col.set(hex); for (let k = 0; k < h.attributes.position.count; k++) c.push(col.r, col.g, col.b); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return o; };
    const B = (a, b, c) => new THREE.BoxGeometry(a, b, c), Y = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n); S.furnM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 });
    S.furn = {
      bin: furn([[Y(0.26, 0.23, 0.85), '#2f5a3c', 0, 0.5, 0], [Y(0.28, 0.28, 0.08), '#1d2b22', 0, 0.96, 0], [Y(0.05, 0.05, 0.2, 6), '#555555', 0, 0.06, 0]]),
      sign: furn([[Y(0.035, 0.035, 2.6, 8), '#9aa0a4', 0, 1.3, 0], [Y(0.31, 0.31, 0.03, 24), '#c21f2b', 0, 2.45, 0.05, 0, Math.PI / 2], [Y(0.24, 0.24, 0.036, 24), '#f4f4f2', 0, 2.45, 0.052, 0, Math.PI / 2], [B(0.05, 0.22, 0.01), '#17181a', -0.07, 2.45, 0.075], [B(0.05, 0.22, 0.01), '#17181a', 0.07, 2.45, 0.075], [B(0.1, 0.045, 0.01), '#17181a', -0.07, 2.54, 0.075], [B(0.1, 0.045, 0.01), '#17181a', 0.07, 2.54, 0.075]]),
      park: furn([[Y(0.035, 0.035, 2.5, 8), '#9aa0a4', 0, 1.25, 0], [B(0.5, 0.5, 0.03), '#1c57a5', 0, 2.3, 0.05], [B(0.07, 0.3, 0.012), '#f4f4f2', -0.07, 2.3, 0.07], [B(0.17, 0.06, 0.012), '#f4f4f2', 0.01, 2.42, 0.07], [B(0.17, 0.06, 0.012), '#f4f4f2', 0.01, 2.29, 0.07], [B(0.06, 0.18, 0.012), '#f4f4f2', 0.09, 2.355, 0.07]]),
      box: furn([[B(1.1, 1.25, 0.5), '#b9b7a8', 0, 0.72, 0], [B(1.16, 0.06, 0.56), '#98968a', 0, 1.37, 0], [B(0.02, 1.1, 0.02), '#6f6d64', 0, 0.72, 0.255], [B(1.2, 0.14, 0.6), '#8d8a80', 0, 0.06, 0], [B(0.16, 0.16, 0.01), '#e2b51c', 0.3, 1.1, 0.256]]),
      bench: furn([[B(1.7, 0.06, 0.16), '#7a5331', 0, 0.46, -0.1], [B(1.7, 0.06, 0.16), '#845a36', 0, 0.46, 0.1], [B(1.7, 0.14, 0.05), '#7a5331', 0, 0.72, -0.22], [B(0.08, 0.46, 0.42), '#34383b', -0.7, 0.23, 0], [B(0.08, 0.46, 0.42), '#34383b', 0.7, 0.23, 0], [B(0.06, 0.44, 0.05), '#34383b', -0.7, 0.62, -0.2], [B(0.06, 0.44, 0.05), '#34383b', 0.7, 0.62, -0.2]]),
      hydrant: furn([[Y(0.11, 0.13, 0.62), '#b3201f', 0, 0.36, 0], [Y(0.07, 0.11, 0.12), '#b3201f', 0, 0.73, 0], [Y(0.05, 0.05, 0.36, 8), '#c9c9c4', 0, 0.48, 0, 0, Math.PI / 2], [Y(0.17, 0.17, 0.05), '#8f1a19', 0, 0.05, 0]]),
    }; }
  return S;
}

const q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
export class TileProps {
  constructor(W, t, L) {
    const K = shared(); this.sets = []; this.L = L; const add = (list, g, m, D, sh = true, rot = it => it.rot) => { if (!list.length) return; const im = new THREE.InstancedMesh(g, m, list.length); list.forEach((it, i) => { q.setFromAxisAngle(up, rot(it)); s.setScalar(it.s || 1); p.set(it.x, BASE, it.z); im.setMatrixAt(i, m4.compose(p, q, s)); }); im.castShadow = sh; im.receiveShadow = true; im.computeBoundingSphere(); im.userData.list = list; t.group.add(im); this.sets.push([im, D]); };
    const any = it => it.x * 1.7 + it.z; add(L.palms, K.trunk, K.trunkM, 420, true, any); add(L.palms, K.frond, K.frondM, 620, true, any); add(L.trees, K.bole, K.boleM, 300, true, any); add(L.trees, K.leaf, K.leafM, 480, true, any);
    add(L.lamps, K.lamp, K.lampM, 300); add(L.lamps, K.head, K.headM, 900, false); add(L.lamps, K.pool, K.poolM, 320, false); if (L.lamps.length) { add(L.lamps, K.glint ||= glintGeo(), lampGlint(), 240, false); this.sets[this.sets.length - 1][0].frustumCulled = false; } add(L.sigs, K.tl, K.tlM, 300);
    if (L.lamps.length) for (const f of ['moon', 'flag']) { add(L.lamps, K[f], K[f + 'M'], 280, false); const s = this.sets[this.sets.length - 1]; s[2] = f; s[0].visible = false; }
    for (const ax of [0, 1]) { const l = L.sigs.filter(e => e.axis === ax); K.bulb.forEach((g, c) => add(l, g, K.tlMats[ax][c], 350, false)); }
    const tone = (im, list, pal) => { if (im) { const c = new THREE.Color(); list.forEach((e, i) => im.setColorAt(i, c.set(e.c || pal[Math.floor(Math.abs(Math.sin(e.x * 3.1 + e.z)) * pal.length)]))); } }, last = () => this.sets[this.sets.length - 1]?.[0];
    if (L.trees.length) tone(last2(this.sets, K.leaf), L.trees, ['#ffffff', '#e8f0d0', '#d4e2c0', '#f4ecc8']); if (L.bushes.length) { add(L.bushes, K.bush, K.bushM, 130, true, any); tone(last(), L.bushes, ['#ffffff', '#dfeac8', '#cfe0b0']); }
    for (const k in K.furn) { const l = L.furn.filter(e => e.k === k); add(l, K.furn[k], K.furnM, 140); for (const e of l) t.col.circle(e.x, e.z, k === 'box' || k === 'bench' ? 0.6 : 0.2, 1.2); }
    for (const e of L.palms) t.col.circle(e.x, e.z, 0.28, 7); for (const e of L.trees) t.col.circle(e.x, e.z, 0.25, 4); for (const e of [...L.lamps, ...L.sigs]) e.col = t.col.circle(e.x, e.z, 0.16, 8);
  }
  drop(ok) { // a road of the next map piece loaded under a lamp or traffic light: it goes, picture and collision
    const gone = [...this.L.lamps, ...this.L.sigs].filter(e => !e.gone && !ok(e.x, e.z)); if (!gone.length) return 0;
    for (const e of gone) { e.gone = true; if (e.col) e.col.r = 0; }
    for (const [im] of this.sets) { const l = im.userData.list; if (!l) continue; let n = 0; for (const e of gone) { const i = l.indexOf(e); if (i >= 0) { im.setMatrixAt(i, ZERO); n++; } } if (n) im.instanceMatrix.needsUpdate = true; }
    return gone.length;
  }
  lod(d) { const k = TileProps.dist || 1; for (const [m, D, f] of this.sets) m.visible = d < D * k && (!f || f === TileProps.fest); }
  static clock() { return Date.now() / 1000 % 5000; } // same lights for all players
  static lightState(axis, t) { const c = t % 50, a = axis === 0 ? c : (c + 25) % 50; return a < 20 ? 'G' : a < 23 ? 'Y' : 'R'; }
  static update(W, dt, env) {
    const K = shared(); uni.uTime.value += dt; uni.uWind.value = env.wind; const dk = env.dark ?? env.night; K.headM.emissiveIntensity = dk * 5; K.moonM.emissiveIntensity = 0.12 + dk * 2.2; K.poolM.opacity = dk * (cityU.uMirror.value > 0.5 ? 0.3 * (1 - env.wet * 0.5) : 0.42 + env.wet * 0.2); /* without the mirror of the wet road (phones) the lamps light the ground more */ K.poolM.visible = dk > 0.05; lampGlint().uniforms.uOn.value = dk * cityU.uMirror.value * Math.min(1, env.wet * 1.5);
    for (const ax of [0, 1]) { const st = TileProps.lightState(ax, TileProps.clock()), [r, y, g] = K.tlMats[ax]; r.emissiveIntensity = st === 'R' ? 4 : 0.05; y.emissiveIntensity = st === 'Y' ? 4 : 0.05; g.emissiveIntensity = st === 'G' ? 4 : 0.05; }
  }
}
const last2 = (sets, g) => sets.find(s => s[0].geometry === g)?.[0];
export const Props = TileProps;
