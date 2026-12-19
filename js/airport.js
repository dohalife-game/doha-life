// Hamad International Airport: the crescent control tower (about 85 m), the jet bridges at the real gates and parked
// airliners of a fictional home airline, Sadu Airways. The gates come from the concourse outlines in OpenStreetMap,
// where each jet bridge is drawn as a thin spike of the outline (world.js cuts those spikes off the buildings).
import * as THREE from 'three';
import { BASE } from './config.js';

// jet bridges: x, z where the bridge leaves the concourse wall, x, z of its far end, width (5 numbers each)
const BR = [7739.8,3051.4,7747.4,3069.6,6,7674.9,3077.6,7682.1,3095.1,6,7633.0,3093.5,7642.7,3111.0,6,7624.7,3089.4,7608.1,3106.9,6,7609.4,3050.3,7583.4,3060.0,6,7611.8,3037.4,7594.5,3022.2,6,7654.8,3020.5,7647.8,3002.5,6,7724.5,2989.2,7713.5,2961.9,6,7808.2,2955.3,7796.5,2927.8,6,7883.3,2928.2,7876.0,2910.5,6,7912.9,2701.6,7886.4,2709.6,6,7884.6,2631.9,7861.4,2638.6,6,7872.6,2558.0,7834.9,2568.4,6,7829.2,2492.1,7806.7,2498.3,6,7800.9,2422.6,7777.0,2430.1,6,7767.3,2339.1,7739.0,2348.5,6,7673.3,2275.5,7660.9,2298.4,6,7590.9,2238.6,7578.1,2263.5,6,7544.4,2021.0,7535.3,1998.5,6,7623.4,1989.3,7614.8,1968.0,6,7702.9,1957.4,7694.3,1936.0,6,7782.4,1925.4,7773.7,1903.9,6,7860.5,1894.1,7851.6,1872.2,6,7919.6,2095.1,7955.0,2114.0,6,7890.4,2163.4,7925.3,2182.7,6,7852.8,2291.5,7886.7,2280.4,6,7893.9,2372.5,7916.4,2365.7,6,7919.5,2441.9,7940.7,2435.6,6,7947.4,2511.8,7968.5,2505.1,6,7975.3,2581.3,7997.8,2575.0,6,8003.9,2650.5,8029.9,2642.2,6,8034.4,2717.9,8061.8,2709.9,6,7393.3,2051.1,7408.4,2015.9,6,7312.0,2017.7,7327.0,1983.3,6,7139.2,2030.2,7090.5,2019.4,6,7138.1,2033.3,7100.8,2048.1,6,7168.5,2110.2,7132.1,2124.8,6,7192.9,2161.4,7163.3,2204.2,6,7225.2,2148.4,7235.6,2174.0,6,7374.8,2131.0,7363.5,2157.6,6,7452.8,2164.0,7441.3,2191.0,6,7520.5,2192.6,7513.0,2218.2,6,7952.1,2018.9,7971.2,2031.1,6,7994.7,1919.3,8015.8,1928.3,6,8067.1,1809.8,8077.3,1835.0,6,8131.9,1783.8,8142.0,1808.8,6,8166.0,1764.6,8209.3,1780.6,6,8154.1,1735.2,8186.9,1722.0,6,8092.3,1712.4,8155.7,1643.8,6,7999.2,1694.9,7964.8,1679.6,6,7958.5,1774.2,7930.3,1762.6,6,8263.3,2775.9,8252.5,2749.6,6,8347.5,2742.9,8336.4,2715.6,6,8421.5,2714.0,8414.3,2697.7,6,8461.0,2697.8,8453.3,2680.4,6,8470.5,2707.0,8488.3,2686.1,6,8485.9,2742.7,8512.6,2732.3,6,8485.4,2755.2,8502.6,2769.5,6,8443.7,2772.1,8451.7,2791.2,6,8390.4,2794.0,8398.0,2811.5,6,8325.5,2820.2,8333.3,2838.4,6];
// parked airliners: x, z of the nose, heading (3 numbers each); the front left door is at the end of a bridge
const PL = [7171.4,2201.3,2.538,8205.1,1773.2,-2.002,7950.5,2106.7,-1.975,8153.7,1652.2,0.382,7920.8,2175.3,-1.975,7140.5,2126.8,1.956,7843.2,2570.5,1.942,7401.0,2020.3,-0.406,7318.8,1985.9,-0.649,7878.5,2277.8,-1.263,8178.5,1720.0,-1.185,7934.8,1769.9,1.166,7794.3,2936.1,0.364,7972.8,1682.8,1.817,7747.5,2350.0,2.022,8334.3,2724.0,0.381,7711.6,2970.3,0.406,7448.6,2186.5,2.742,7370.8,2153.1,2.742,8504.2,2730.5,-1.163,8250.3,2757.9,0.367,7585.5,2259.1,2.724,7591.7,3062.3,1.929,7894.6,2712.1,1.901,7237.6,2165.6,-2.759,7108.0,2043.4,2.771,8079.3,1826.6,-2.759,8021.4,2640.6,-1.136,8144.0,1800.4,-2.759,7520.4,2213.7,2.742,7668.3,2294.1,2.716,7785.5,2431.9,1.988,7533.2,2006.9,0.382,7869.7,2641.0,1.907,7849.6,1880.6,0.382,7908.1,2363.4,-1.226,7771.7,1912.3,0.382,7815.1,2500.2,1.966,7989.3,2573.4,-1.139,7612.7,1976.3,0.382,7692.3,1944.4,0.382,8011.3,1920.9,-1.975,7966.7,2023.8,-1.975,7960.1,2503.2,-1.178,7932.3,2433.6,-1.186,7593.8,3030.8,0.533,8503.2,2761.0,-2.595,8453.7,2782.9,-2.757,7749.3,3061.2,-2.736,8335.9,2830.2,-2.827,7645.9,3010.9,0.403,7645.8,3103.0,-2.889,8400.0,2803.1,-2.755,8449.8,2688.2,0.202];
export const TOWER = [7611.1, 1418.8]; // Hamad's control tower (OpenStreetMap)
const AXIS = 5.6, LEN = 62; // height of the fuselage's centre line, length of the airliner

export function buildAirport(W) {
  tower(W); bridges(W);
  const g = airliner(), m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.15 }), PL.length / 3);
  const tg = titles(), tm = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ map: titleTex(), alphaTest: 0.45, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), PL.length / 3);
  const q = new THREE.Matrix4(), e = new THREE.Euler(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3();
  for (let k = 0; k < PL.length / 3; k++) {
    const x = PL[k * 3], z = PL[k * 3 + 1], h = PL[k * 3 + 2], c = Math.cos(h), s = Math.sin(h), at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    q.compose(V.set(x, BASE, z), Q.setFromEuler(e.set(0, h, 0)), S); m.setMatrixAt(k, q); tm.setMatrixAt(k, q);
    const a = at(0, -1.5), b = at(0, -LEN + 2); W.col.fixed.seg(a[0], a[1], b[0], b[1], 3, 6).y0 = AXIS - 3; // fuselage: people walk under the wings and the belly
    for (const [lx, lz, r, y0, hh] of [[9.6, -17, 1.8, 0.6, 3.6], [-9.6, -17, 1.8, 0.6, 3.6], [5, -28.5, 1.1, 0, 3.4], [-5, -28.5, 1.1, 0, 3.4], [0, -5.5, 0.5, 0, 3]]) { const p = at(lx, lz); W.col.fixed.circle(p[0], p[1], r, hh, y0); } // engines and wheels
  }
  for (const o of [m, tm]) { o.castShadow = o === m; o.receiveShadow = true; o.computeBoundingSphere(); W.group.add(o); }
}

// the crescent: a tall shaft whose plan is a crescent moon, holding a round glazed control room, with a mast to about 85 m
function tower(W) {
  const [x, z] = TOWER, f = Math.atan2(8052 - x, 2916 - z) + Math.PI / 2, sf = Math.sin(f), cf = Math.cos(f), Y = BASE; // seen from the terminal and the city, the crescent shows its curve
  const P = (px, py) => [x + px * sf + py * cf, z + px * cf - py * sf], A = W.acc('white', x, z);
  const plan = []; for (let k = 0; k < 20; k++) { const a = 0.878 + (2 * Math.PI - 1.756) * k / 20; plan.push([Math.cos(a) * 10, Math.sin(a) * 10, 0]); } // outer edge (radius 10), round the back
  for (let k = 0; k < 12; k++) { const a = 4.989 - 3.695 * k / 12; plan.push([4.2 + Math.cos(a) * 8, Math.sin(a) * 8, 1]); } // inner edge: a circle of 8 m cut out of the front
  const H = [0, 8, 24, 44, 60, 66, 69.6], K = [1.1, 1, 0.82, 0.8, 0.92, 1.15, 1.3], ring = j => plan.map(([px, py]) => { const q = P(px * K[j], py * K[j]); return [q[0], Y + H[j], q[1]]; });
  for (let j = 0; j < H.length - 1; j++) { const a = ring(j), b = ring(j + 1); for (let k = 0; k < plan.length; k++) { const n = (k + 1) % plan.length, mx = (plan[k][0] + plan[n][0]) / 2, my = (plan[k][1] + plan[n][1]) / 2, out = plan[k][2] && plan[n][2] ? [4.2 - mx, -my] : [mx, my], w = P(out[0], out[1]); face(A, a[k], a[n], b[n], b[k], [w[0] - x, 0, w[1] - z]); } }
  const top = ring(H.length - 1); for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(plan.map(p => new THREE.Vector2(p[0], p[1])), [])) { const n = cross(top[i], top[j], top[k]); if (n[1] > 0) A.tri(top[i], top[j], top[k], [0, 0], [1, 0], [1, 1]); else A.tri(top[i], top[k], top[j], [0, 0], [1, 0], [1, 1]); }
  const cyl = (m, px, y, r1, r2, h, n = 28, open = false) => { const q = P(px, 0); W.acc(m, x, z).place(new THREE.CylinderGeometry(r2, r1, h, n, 1, open), q[0], Y + y + h / 2, q[1]); };
  cyl('concrete', -1.2, 0, 2.6, 2.6, 70, 20); // lift and stair core, against the back of the crescent
  cyl('white', 1.5, 69.6, 9.2, 9.6, 1.4); cyl('glassBlue', 1.5, 71, 8.3, 9.4, 5.6, 32, true); cyl('darkmetal', 1.5, 73.6, 8.9, 8.95, 0.22); cyl('white', 1.5, 76.6, 10, 10, 0.9);
  cyl('white', 1.5, 77.5, 5.5, 5.2, 2.6); cyl('white', 1.5, 80.1, 1.4, 0.6, 1.4, 12); cyl('metal', 1.5, 81.5, 0.2, 0.08, 3.3, 6);
  { const q = P(1.5, 0); W.acc('redlight', x, z).place(new THREE.SphereGeometry(0.45, 8, 6), q[0], Y + 85, q[1]); for (const s of [-1, 1]) { const e = P(1.5 + s * 3, 0); W.acc('metal', x, z).box(e[0], Y + 79.3, e[1], 0.3, 3.6, 0.3, f); } }
  { const c = P(-2, 0); W.col.fixed.circle(c[0], c[1], 9.5, 86); }
}

// a jet bridge: a round tower at the wall, a tunnel with a strip of windows, a leg on wheels and the cab at the plane's door
function bridges(W) {
  const Y = BASE, F = 4.3; // floor of the tunnel, at the height of an airliner's door sill
  for (let k = 0; k < BR.length; k += 5) {
    const [bx, bz, tx, tz] = BR.slice(k, k + 4), dx = tx - bx, dz = tz - bz, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, r = Math.atan2(dx, dz), at = s => [bx + ux * s, bz + uz * s];
    W.acc('white', bx, bz).place(new THREE.CylinderGeometry(2.3, 2.3, F + 3, 16), bx, Y + (F + 3) / 2, bz); W.col.fixed.circle(bx, bz, 2.3, F + 3);
    if (L > 7) { const c = at((1.5 + L - 3.6) / 2), l = L - 5.1; W.acc('metal', bx, bz).box(c[0], Y + F + 1.35, c[1], 2.9, 2.7, l, r); W.acc('glassDark', bx, bz).box(c[0], Y + F + 1.75, c[1], 3, 0.7, l - 0.6, r); }
    const cab = at(L - 1.8); W.acc('white', bx, bz).box(cab[0], Y + F + 1.55, cab[1], 3.8, 3.1, 3.6, r); W.acc('darkmetal', bx, bz).box(cab[0], Y + F - 0.1, cab[1], 3.9, 0.3, 3.7, r);
    const leg = at(L * 0.68); for (const s of [-1.1, 1.1]) { const p = [leg[0] + uz * s, leg[1] - ux * s]; W.acc('darkmetal', bx, bz).place(new THREE.CylinderGeometry(0.2, 0.22, F, 8), p[0], Y + F / 2, p[1]); }
    W.acc('darkmetal', bx, bz).box(leg[0], Y + 0.5, leg[1], 3, 0.9, 1.1, r); W.col.fixed.circle(leg[0], leg[1], 1.5, F);
    W.col.fixed.seg(bx, bz, tx, tz, 2, 3.4).y0 = F - 0.2;
  }
}

const cross = (a, b, c) => { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; };
function face(A, a, b, c, d, w) { const n = cross(a, b, c); if (n[0] * w[0] + n[1] * w[1] + n[2] * w[2] < 0) A.quad(a, d, c, b); else A.quad(a, b, c, d); } // a quad that faces w

// the airliner, nose at the origin pointing +z, wheels on y = 0: a long-haul twin jet 62 m long and 60 m across the wings
function airliner() {
  const pos = [], nor = [], col = [], C = h => new THREE.Color(h).toArray();
  const WHITE = C('#f3f3f1'), BELLY = C('#c4c8cd'), GLASS = C('#1b232b'), WING = C('#cfd3d8'), TAIL = C('#0f6f6a'), GOLD = C('#d4a640'), DARK = C('#2a2d31'), RUB = C('#18191b');
  const tri = (a, b, c, cl) => { const n = cross(a, b, c), l = Math.hypot(...n) || 1; pos.push(...a, ...b, ...c); for (let k = 0; k < 3; k++) { nor.push(n[0] / l, n[1] / l, n[2] / l); col.push(...cl); } };
  const quad = (a, b, c, d, cl, w) => { const n = cross(a, b, c); if (n[0] * w[0] + n[1] * w[1] + n[2] * w[2] < 0) { tri(a, d, c, cl); tri(a, c, b, cl); } else { tri(a, b, c, cl); tri(a, c, d, cl); } };
  const add = (geo, m, cl) => { const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(m); const p = g.attributes.position, n = g.attributes.normal; for (let k = 0; k < p.count; k += 3) { const cc = typeof cl === 'function' ? cl((p.getX(k) + p.getX(k + 1) + p.getX(k + 2)) / 3, (p.getY(k) + p.getY(k + 1) + p.getY(k + 2)) / 3, (p.getZ(k) + p.getZ(k + 1) + p.getZ(k + 2)) / 3) : cl; for (let i = k; i < k + 3; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(...cc); } } };
  const M = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
  // a wing-like solid: a = root leading edge, b = root trailing edge, c = tip trailing edge, d = tip leading edge; thickness ta at the root, tc at the tip, along dir
  const slab = (a, b, c, d, ta, tc, dir, cl) => { const o = (p, t, s) => [p[0] + dir[0] * t * s / 2, p[1] + dir[1] * t * s / 2, p[2] + dir[2] * t * s / 2], U = [o(a, ta, 1), o(b, ta, 1), o(c, tc, 1), o(d, tc, 1)], D = [o(a, ta, -1), o(b, ta, -1), o(c, tc, -1), o(d, tc, -1)], m = [0, 1, 2].map(i => (a[i] + b[i] + c[i] + d[i]) / 4);
    const fc = (p, q, r, s) => quad(p, q, r, s, cl, [0, 1, 2].map(i => (p[i] + q[i] + r[i] + s[i]) / 4 - m[i]));
    fc(U[0], U[1], U[2], U[3]); fc(D[0], D[1], D[2], D[3]); fc(U[0], D[0], D[3], U[3]); fc(U[1], D[1], D[2], U[2]); fc(U[2], D[2], D[3], U[3]); };
  // fuselage: the tail cone sweeps up; a dark band of cockpit windows, a grey belly
  const prof = [[0, 0], [1.2, 0.5], [2, 1.5], [2.6, 3], [2.95, 5.5], [3.05, 9], [3.05, 44], [2.95, 48], [2.6, 52], [2, 56], [1.2, 59.5], [0.35, LEN]].map(([r, t]) => new THREE.Vector2(r, t));
  const fus = new THREE.LatheGeometry(prof, 18).toNonIndexed(); fus.applyMatrix4(M(0, AXIS, 0, -Math.PI / 2)); { const p = fus.attributes.position; for (let i = 0; i < p.count; i++) { const t = -p.getZ(i); if (t > 46) p.setY(i, p.getY(i) + (t - 46) * 0.085); } } // the lathe's smooth normals are kept
  add(fus, new THREE.Matrix4(), (x, y, z) => -z > 1.4 && -z < 3.1 && y > AXIS + 0.9 ? GLASS : y < AXIS - 1.7 && -z > 3 ? BELLY : WHITE);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.06, 0.32, 36), M(s * 2.97, AXIS + 0.75, -26), GLASS); // the windows
  // wings, tailplane, fin with two gold bands (the airline's colours)
  for (const s of [-1, 1]) { slab([s * 2.4, AXIS - 1.9, -19], [s * 2.4, AXIS - 1.9, -31], [s * 30, AXIS + 0.3, -39], [s * 30, AXIS + 0.3, -36], 1.2, 0.25, [0, 1, 0], WING);
    slab([s * 1, AXIS + 1.1, -51.5], [s * 1, AXIS + 1.1, -59], [s * 10.5, AXIS + 2.4, -61.6], [s * 10.5, AXIS + 2.4, -58.6], 0.5, 0.15, [0, 1, 0], WING); }
  const fin = (y0, y1, cl, extra) => { const at = y => { const k = (y - (AXIS + 2.2)) / (18.3 - AXIS - 2.2); return [-47 + (-57 + 47) * k, -60.8 + (-61.6 + 60.8) * k, 0.75 + (0.25 - 0.75) * k]; }, a = at(y0), b = at(y1); slab([0, y0, a[0]], [0, y0, a[1]], [0, y1, b[1]], [0, y1, b[0]], a[2] + extra, b[2] + extra, [1, 0, 0], cl); };
  fin(AXIS + 2.2, 18.3, TAIL, 0); fin(12.2, 13.1, GOLD, 0.06); fin(13.6, 13.95, GOLD, 0.06);
  // engines under the wings, in the airline's teal, dark intakes
  for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(1.75, 1.35, 7.5, 18, 1, true), M(s * 9.6, 2.45, -17.75, Math.PI / 2), TAIL); add(new THREE.CircleGeometry(1.7, 18), M(s * 9.6, 2.45, -14.05), DARK); add(new THREE.CircleGeometry(1.3, 14), M(s * 9.6, 2.45, -21.45, 0, Math.PI), DARK); add(new THREE.BoxGeometry(0.5, 0.9, 7), M(s * 9.6, 4.05, -21.5), WING); }
  // landing gear
  add(new THREE.CylinderGeometry(0.15, 0.15, 2.6, 6), M(0, 1.9, -5.5), DARK); for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.38, 1.05, 1.05), M(s * 0.33, 0.52, -5.5), RUB);
  for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.25, 0.25, 3, 6), M(s * 5, 2.3, -28.5), DARK); for (const e of [-0.65, 0.65]) for (const f of [-0.75, 0.75]) add(new THREE.BoxGeometry(0.48, 1.25, 1.25), M(s * 5 + e, 0.62, -28.5 + f), RUB); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeBoundingSphere(); return g;
}

// "SADU AIRWAYS  طيران السدو" above the windows on both sides, on a strip that follows the curve of the fuselage
function titles() {
  const th = 0.49, R = 3.08, parts = []; // th: how far round the fuselage the strip sits, in radians from the side
  for (const s of [1, -1]) { const g = new THREE.PlaneGeometry(13, 1.1); g.applyMatrix4(new THREE.Matrix4().makeRotationY(s * Math.PI / 2)); g.applyMatrix4(new THREE.Matrix4().makeRotationZ(s * th)); g.translate(s * R * Math.cos(th), AXIS + R * Math.sin(th), -16); parts.push(g.toNonIndexed()); }
  const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) { const a = parts.map(p => p.attributes[k]); const arr = new Float32Array(a[0].array.length + a[1].array.length); arr.set(a[0].array); arr.set(a[1].array, a[0].array.length); g.setAttribute(k, new THREE.BufferAttribute(arr, a[0].itemSize)); } g.computeBoundingSphere(); return g;
}
function titleTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 88; const x = c.getContext('2d'); x.fillStyle = '#0f6f6a'; x.textBaseline = 'middle';
  x.font = '700 60px "Segoe UI", Tahoma, Arial'; x.textAlign = 'left'; x.fillText('SADU AIRWAYS', 18, 46); x.textAlign = 'right'; x.font = '700 64px Tahoma, "Segoe UI", Arial'; x.fillText('طيران السدو', 1006, 44);
  x.fillStyle = '#d4a640'; for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(520 + k * 22, 26); x.lineTo(532 + k * 22, 44); x.lineTo(520 + k * 22, 62); x.lineTo(527 + k * 22, 62); x.lineTo(539 + k * 22, 44); x.lineTo(527 + k * 22, 26); x.fill(); } // a small Sadu chevron between the two names
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
