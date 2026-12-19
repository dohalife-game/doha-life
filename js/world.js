// Real Doha, streamed in 400 m tiles built from OpenStreetMap data (data/map, made by tools/build_map.py).
// Roads, junctions, building footprints, parks, coastline, traffic signals and mapped trees are at their real positions.
import * as THREE from 'three';
import { Bins, Colliders } from './geo.js';
import * as T from './textures.js';
import { clamp, fbm, lerp, mapFetch, mulberry32, nextFrame, smoothstep } from './util.js';
import { BASE, WORLD } from './config.js';
import { TileProps } from './props.js';
import { buildLandmarks } from './landmarks.js';
import { buildAirport, TOWER as HIA_TOWER } from './airport.js';
import { cityU, facadeMat, groundMat, wallMat } from './citymat.js';
import { facade, setFacadeScale } from './facades.js';
import { dressStreet, medianGap, roadSign, yard, apron, groundShade } from './streets.js';

const std = o => new THREE.MeshStandardMaterial(o);
const rep = (tex, sx, sy = sx) => { const t = tex.clone(); t.repeat.set(sx, sy); t.needsUpdate = true; return t; };
const h1 = (a, b = 0) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
export const SPEED = [27, 22, 18, 15, 12.5, 9, 5]; // cruise speed (m/s) per road class
// The real districts of Doha whose buildings have a style of their own: [name, south, west, north, east] in degrees.
// The first box that holds a building wins, so Qanat Quartier comes before the rest of the Pearl.
const DISTRICTS = [
  ['qanat', 25.375, 51.542, 25.3805, 51.548], ['pearl', 25.357, 51.535, 25.386, 51.562], ['msheireb', 25.283, 51.5215, 25.2905, 51.5305],
  ['katara', 25.353, 51.518, 25.367, 51.53], ['westbay', 25.311, 51.515, 25.338, 51.54], ['lusail', 25.37, 51.47, 25.47, 51.535], ['educity', 25.3, 51.41, 25.326, 51.452],
  ['airport', 25.2497, 51.6021, 25.2768, 51.6259], // Hamad International: the terminal and its five concourses
];
// Hamad International's main terminal (OpenStreetMap outline): the smallest rectangle around it, for its wave roof;
// piers: the middles of concourses A, B, C, D, E and of the Emiri terminal
const HIA = { x: 8052.1, z: 2916.4, h: -1.1907, L: 301.9, W: 348.6, piers: [[7717, 3023], [8385, 2764], [7818, 2300], [7312, 2098], [8041, 1805], [8784, 3596]] };
// Lusail's towers at their real heights (Wikipedia's list of the tallest buildings in Qatar), where the map has no height or a wrong one.
// [x, z: middle of the mapped outline, height, kind, width far away]: kind 0 = the outline is the tower; 1 = the outline is the whole plot:
// a podium of 12 m with a tower over the middle 55 % of it (the tower's own outline is not mapped); 2 = the plot is a podium of 12 m
const LUSAIL = [[-1041.4, -11070.8, 150, 0, 37], [-1017.5, -10998.4, 150, 0, 37], [-1029.8, -11033.6, 12, 2, 0], // Marina Twin Towers
  [-1081, -10719.7, 163, 1, 55], [-1370.4, -16818.5, 150, 1, 49]]; // The E18hteen, Burj Damac Sea View
// the two Rosewood Doha towers: mapped in OpenStreetMap as building parts (168 m and 157 m), which the map tool leaves out
const ROSEWOOD = [[168, [-131.3, -10647.6, -148.2, -10609.9, -119.0, -10597.0, -102.1, -10634.7]], [157, [-136.1, -10734.7, -174.4, -10750.9, -186.9, -10721.7, -148.6, -10705.5]]].map(([h, a]) => [h, ccw(a.reduce((o, v, k) => (k % 2 ? o[o.length - 1].push(v) : o.push([v]), o), []))]);
function ccw(p) { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + p.length - 1) % p.length], r = p[i]; a += q[0] * r[1] - r[0] * q[1]; } return a < 0 ? p.slice().reverse() : p; } // outlines go the same way round as the map tool's
function core(p, k) { // the middle k of a plot, as a rectangle along its longest side
  let best = 0, ux = 1, uz = 0; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > best) { best = l; ux = (c[0] - a[0]) / l; uz = (c[1] - a[1]) / l; } }
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [x, z] of p) { const u = x * ux + z * uz, v = -x * uz + z * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, hu = (u1 - u0) * k / 2, hv = (v1 - v0) * k / 2, P = (u, v) => [u * ux - v * uz, u * uz + v * ux];
  return ccw([P(cu - hu, cv - hv), P(cu + hu, cv - hv), P(cu + hu, cv + hv), P(cu - hu, cv + hv)]);
}
// the jet bridges are drawn in the map as thin spikes of the concourse outlines: cut them off (airport.js builds real bridges)
function despike(r) {
  const n = r.length, drop = new Set(), D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (let i = 0; i < n; i++) { let best = 0; for (let j = i + 2; j < Math.min(i + 9, i + n - 2); j++) { let per = 0; for (let k = i; k < j; k++) per += D(r[k % n], r[(k + 1) % n]); const g = D(r[i], r[j % n]); if (g < 13 && per > 20 && per > 2.6 * g) best = j; } if (best) { for (let k = i + 1; k < best; k++) drop.add(k % n); i = best - 1; } }
  return drop.size ? r.filter((_, k) => !drop.has(k)) : r;
}

class Acc { // geometry of one material inside one tile, positions relative to the tile centre
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  v(x, y, z, nx, ny, nz, u, v, c) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); }
  quad(a, b, c, d, n, uv, col) { const q = [a, b, c, a, c, d], w = [0, 1, 2, 0, 2, 3]; for (let k = 0; k < 6; k++) this.v(q[k][0], q[k][1], q[k][2], n[0], n[1], n[2], uv[w[k]][0], uv[w[k]][1], col); }
  flatTri(a, b, c, y, col) { // any winding -> faces up; planar uv in metres
    const s = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); const t = s > 0 ? [a, c, b] : [a, b, c]; for (const q of t) this.v(q[0], y, q[1], 0, 1, 0, q[0], -q[1], col);
  }
  box(x, y, z, w, h, d, r, col) { const c = Math.cos(r), s = Math.sin(r), P = (a, b, e) => [x + a * c + e * s, y + b, z - a * s + e * c], W = w / 2, D = d / 2; const f = (a, b, e, g, n, l, k) => this.quad(a, b, e, g, [n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c], [[0, 0], [l, 0], [l, k], [0, k]], col);
    f(P(-W, 0, D), P(W, 0, D), P(W, h, D), P(-W, h, D), [0, 0, 1], w, h); f(P(W, 0, -D), P(-W, 0, -D), P(-W, h, -D), P(W, h, -D), [0, 0, -1], w, h); f(P(W, 0, D), P(W, 0, -D), P(W, h, -D), P(W, h, D), [1, 0, 0], d, h); f(P(-W, 0, -D), P(-W, 0, D), P(-W, h, D), P(-W, h, -D), [-1, 0, 0], d, h); f(P(-W, h, D), P(W, h, D), P(W, h, -D), P(-W, h, -D), [0, 1, 0], w, d); }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n)); g.computeBoundingSphere(); return g; }
}
const W3 = [1, 1, 1];

// colliders of all loaded tiles behind the interface of a single Colliders object
class CityColliders {
  constructor() { this.sets = []; this.fixed = new Colliders(40); this.sets.push(this.fixed); }
  near(x0, z0, x1, z1, f) { for (const s of this.sets) if (s === this.fixed || (s.x1 >= x0 && s.x0 <= x1 && s.z1 >= z0 && s.z0 <= z1)) f(s); }
  resolve(p, r, y, h) { let hit = null; this.near(p.x - r, p.z - r, p.x + r, p.z + r, s => { const q = s.resolve(p, r, y, h); if (q) hit = q; }); return hit; }
  raycast(o, d, m) { let best = m; const ex = o.x + d.x * m, ez = o.z + d.z * m; this.near(Math.min(o.x, ex), Math.min(o.z, ez), Math.max(o.x, ex), Math.max(o.z, ez), s => { best = Math.min(best, s.raycast(o, d, best)); }); return best; }
  circle(...a) { return this.fixed.circle(...a); } box(...a) { return this.fixed.box(...a); }
}

export class World {
  constructor(G) {
    this.G = G; this.group = new THREE.Group(); this.group.name = 'world'; this.bins = new Bins(360); this.col = new CityColliders();
    this.pois = []; this.landmarks = []; this.hidden = []; this.litter = []; this.mosques = []; this.properties = []; this.parking = []; this.plazaSpots = [];
    this.palms = []; this.lamps = []; this.trees = []; this.benches = []; this.nightMats = []; this.signs = []; this.dhows = []; this.slots = []; this.lanterns = [];
    this.tiles = new Map(); this.have = new Set(); this.queue = []; this.roadGrid = new Map(); this.nodes = new Map(); this.edges = new Set(); this.rng = mulberry32(2026); this.time = 0; this.loadT = 0; this.radius = 3;
  }
  acc(key, x = 0, z = 0) { return this.bins.get(key, x, z); }

  makeMaterials() {
    const M = this.mats = {}, off = (m, k) => { m.polygonOffset = true; m.polygonOffsetFactor = -k; m.polygonOffsetUnits = -k * 2; m.userData.layer = k; return m; }, N = (tex, s, k) => ({ normalMap: rep(T.normalOf(tex), s), normalScale: new THREE.Vector2(k, k) });
    M.ground = std({ map: rep(T.dust(), 1 / 16), ...N('dust', 1 / 16, 0.5), roughness: 1, vertexColors: true });
    M.asphalt = off(std({ map: rep(T.asphalt(), 1 / 8), ...N('asphalt', 1 / 8, 0.9), roughness: 0.88, vertexColors: true }), 5);
    M.parking = off(std({ map: rep(T.asphalt(), 1 / 8), ...N('asphalt', 1 / 8, 0.9), roughness: 0.9, color: 0xc4c4c4, vertexColors: true }), 1);
    M.walk = off(std({ map: rep(T.pavers(), 1 / 4), ...N('pavers', 1 / 4, 0.8), roughness: 0.85, vertexColors: true }), 3);
    M.kerb = off(std({ map: rep(T.kerb(), 1 / 2, 1), roughness: 0.85, vertexColors: true }), 4);
    M.line = off(std({ color: 0xf0f0ea, roughness: 0.55, vertexColors: true }), 7);
    M.dash = off(std({ map: T.dash(), alphaTest: 0.5, transparent: false, roughness: 0.55, vertexColors: true }), 7);
    M.zebra = off(std({ map: T.zebra(), alphaTest: 0.5, roughness: 0.55, vertexColors: true }), 7);
    M.grass = off(std({ map: rep(T.grass(), 1 / 8), ...N('grass', 1 / 8, 0.8), roughness: 0.95, vertexColors: true }), 1);
    M.plaza = off(std({ map: rep(T.plaza(), 1 / 4), ...N('plaza', 1 / 4, 0.5), roughness: 0.5, vertexColors: true }), 2);
    M.sand = std({ map: rep(T.sand(), 1 / 18), ...N('sand', 1 / 18, 0.8), roughness: 1, vertexColors: true }); M.sandflat = off(M.sand.clone(), 1);
    M.pitch = off(std({ color: 0x3f7f3a, map: rep(T.grass(), 1 / 10), roughness: 0.95, vertexColors: true }), 2);
    M.pool = off(std({ color: 0x2aa6c8, roughness: 0.05, metalness: 0.1, vertexColors: true }), 2);
    M.conc = std({ map: rep(T.concrete(), 1 / 4), ...N('concrete', 1 / 4, 0.6), roughness: 0.9, vertexColors: true });
    M.roofs = std({ map: rep(T.roofTex(), 1 / 12), roughness: 0.92, vertexColors: true }); M.trim = std({ roughness: 0.75, vertexColors: true }); M.steel = std({ metalness: 0.8, roughness: 0.35, vertexColors: true }); M.wood2 = std({ map: rep(T.wood(), 1 / 2), roughness: 0.8, vertexColors: true }); M.glassBlueV = std({ color: 0x8fb4c8, metalness: 0.3, roughness: 0.08, transparent: true, opacity: 0.45, vertexColors: true });
    M.trackA = off(std({ map: rep(T.asphalt(), 1 / 8), roughness: 0.85, color: 0xb5b5ba }), 5); M.kerbRed = off(std({ color: 0xc0262b, roughness: 0.7 }), 6);
    // plain materials for landmarks (no vertex colours)
    Object.assign(M, {
      roof: std({ map: rep(T.roofTex(), 1 / 12), roughness: 0.9 }), concrete: std({ map: rep(T.concrete(), 1 / 4), roughness: 0.9 }), white: std({ color: 0xf3efe6, roughness: 0.7 }), cream: std({ color: 0xe2d2b2, roughness: 0.85 }), limestone: std({ color: 0xeadfc8, map: rep(T.concrete(), 1 / 6), roughness: 0.8 }),
      mudPlain: std({ color: 0xc49f73, roughness: 0.95 }), metal: std({ color: 0xa4a9ae, metalness: 0.85, roughness: 0.32 }), darkmetal: std({ color: 0x2b2e33, metalness: 0.6, roughness: 0.45 }), wood: std({ map: rep(T.wood(), 1 / 2), roughness: 0.8 }),
      glassDark: std({ color: 0x223442, metalness: 0.9, roughness: 0.06 }), glassBlue: std({ color: 0x4d7896, metalness: 0.85, roughness: 0.08 }), redlight: std({ color: 0x330000, emissive: 0xff2020, emissiveIntensity: 2 }), gold: std({ color: 0xd2a246, metalness: 1, roughness: 0.25 }), domeWhite: std({ color: 0xf6f3ec, roughness: 0.45 }),
      domeTurq: std({ map: rep(T.islamicPattern('#e8d9a8', '#1f8f96', 't'), 1 / 3), roughness: 0.35, metalness: 0.2 }), lattice: std({ map: rep(T.islamicPattern('#e2e8ec', '#2f4e66', 'l'), 1 / 5), metalness: 0.6, roughness: 0.22 }), fabric: std({ color: 0xf4efe2, roughness: 0.9, side: THREE.DoubleSide }), canvasRed: std({ color: 0x9c2b2b, roughness: 0.9, side: THREE.DoubleSide }),
      whiteD: std({ color: 0xf3efe6, roughness: 0.6, side: THREE.DoubleSide }), sandD: std({ color: 0xd9c3a0, map: rep(T.concrete(), 1 / 5), roughness: 0.85, side: THREE.DoubleSide }), hullWhite: std({ color: 0xf7f7f5, roughness: 0.3, metalness: 0.1 }), hullWood: std({ map: rep(T.wood(), 1 / 3), roughness: 0.7, color: 0xb07a45 }), water: M.pool, field: std({ map: rep(T.grass(), 1 / 10), roughness: 0.95 }), plazaS: off(std({ map: rep(T.plaza(), 1 / 4), roughness: 0.5 }), 2),
    });
    for (const [k, c, n] of [['lattice', 0xd8a24a, 0.55], ['glassBlue', 0x2c5f96, 0.5], ['stadium', 0xc08a3a, 0.35]]) setTimeout(() => { const m = M[k]; m.emissive.set(c); if (m.map) m.emissiveMap = m.map; m.emissiveIntensity = 0; m.userData.night = n; m.needsUpdate = true; this.nightMats.push(m); });
    const st = T.stadiumSkin(); st.repeat.set(1 / 60, 1 / 45); M.stadium = std({ map: st, metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide });
    setFacadeScale(this.G.phone ? 0.5 : 1);
    // fronts used all over the city are painted now; those of one district only (lazy) when a tile there is first built
    const fac = (kind, n, from = 0, lazy = false) => { for (let v = from; v < n; v++) { const make = () => { const q = facade(kind, v), m = facadeMat(q); m.userData.bay = q.bay; m.userData.wall = new THREE.Color(q.wall).toArray(); m.userData.night = kind === 'shop' ? 1.3 : 1.15; this.nightMats.push(m); return m; };
      if (!lazy) M[kind + v] = make(); else Object.defineProperty(M, kind + v, { configurable: true, enumerable: true, get: () => { const m = make(); Object.defineProperty(M, kind + v, { value: m, writable: true, enumerable: true, configurable: true }); return m; } }); } };
    fac('glass', 6); fac('stone', 7); fac('villa', 5); fac('mud', 3); fac('shop', 4); fac('mosque', 3); fac('shed', 2); fac('shop', 6, 4, true); fac('riviera', 6, 0, true); fac('msh', 4, 0, true); fac('term', 1, 0, true);
    M.roofSteel = std({ metalness: 0.55, roughness: 0.4, vertexColors: true, side: THREE.DoubleSide }); // the terminal's stainless steel wave roof
    for (const [k, v, w] of [['ground', 0.42, 0.7], ['asphalt', 0.36, 1], ['parking', 0.4, 1], ['walk', 0.3, 1], ['kerb', 0.25, 0.8], ['grass', 0.5, 0.2], ['plaza', 0.22, 1], ['sand', 0.22, 0.3], ['sandflat', 0.3, 0.3], ['pitch', 0.3, 0.3], ['roofs', 0.4, 0.8], ['line', 0.5, 0.6], ['trackA', 0.3, 1]]) groundMat(M[k], v, w, k === 'grass' || k === 'pitch');
    for (const k of ['conc', 'trim', 'limestone', 'concrete', 'cream', 'white', 'mudPlain']) wallMat(M[k], k === 'white' ? 0.5 : 1);
    M.shade = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, blending: THREE.MultiplyBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -16 }); M.shade.userData.layer = 8;
    M.hedge = wallMat(std({ map: rep(T.hedge(), 1 / 1.2), ...N('hedge', 1 / 1.2, 1), roughness: 0.95, vertexColors: true }), 0.7);
    return M;
  }

  // ---------- queries ----------
  landBit(i, j) { const D = this.D; if (i < 0 || j < 0 || i >= D.nx || j >= D.nz) return i < D.nx * 0.5 ? 1 : 0; const k = j * D.nx + i; return this.bits[k >> 3] >> (k & 7) & 1; }
  landAt(x, z) { // smoothed land coverage 0..1
    const D = this.D, fx = (x - D.x0) / D.cell - 0.5, fz = (z - D.z0) / D.cell - 0.5, i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j;
    return lerp(lerp(this.landBit(i, j), this.landBit(i + 1, j), a), lerp(this.landBit(i, j + 1), this.landBit(i + 1, j + 1), a), b);
  }
  roadAt(x, z, pad = 0) { const c = this.roadGrid.get(Math.floor(x / 40) * 65536 + Math.floor(z / 40)); if (!c) return null; let best = null, bd = 1e9; for (const s of c) { const t = clamp(((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2, 0, 1), d = Math.hypot(s.ax + s.dx * t - x, s.az + s.dz * t - z) - s.e.w / 2; if (d < pad && d < bd) { bd = d; best = s; } } return best; }
  isRoad(x, z) { return !!this.roadAt(x, z); }
  nearestRoad(x, z, maxCls = 5, maxD = 400) { // closest drivable centre line among the loaded tiles
    let best = null, bd = maxD; const R = Math.ceil(maxD / 40), ci = Math.floor(x / 40), cj = Math.floor(z / 40);
    for (let r = 0; r <= R && (r - 1) * 40 < bd; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const c = this.roadGrid.get((ci + i) * 65536 + cj + j); if (c) for (const s of c) { if (s.e.c > maxCls) continue; const t = clamp(((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2, 0, 1), px = s.ax + s.dx * t, pz = s.az + s.dz * t, d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; best = { x: px, z: pz, h: Math.atan2(s.dx, s.dz), w: s.e.w, e: s.e, d }; } } }
    return best;
  }
  lanePoint(x, z, side) { // a parking/driving position in the right-hand lane nearest to x,z
    const r = this.nearestRoad(x, z, 5) || this.nearestRoad(x, z, 6); if (!r) return null; let h = r.h; const rx = -Math.cos(h), rz = Math.sin(h), s = (x - r.x) * rx + (z - r.z) * rz; if (s < 0 && !r.e.one) h += Math.PI; const o = side ?? Math.max(1.6, r.w / 2 - 1.7); return { x: r.x - Math.cos(h) * o, z: r.z + Math.sin(h) * o, h, w: r.w, e: r.e };
  }
  isLand(x, z) { if (x < WORLD.minX || x > WORLD.maxX || z < WORLD.minZ || z > WORLD.maxZ) return false; return this.landAt(x, z) > 0.45 || !!this.roadAt(x, z, 0.6); }
  desertH(x, z) { const [cx, cz, R] = this.D.dunes, d = Math.hypot(x - cx, z - cz); if (d > R) return 0; const n = fbm(x * 0.005, z * 0.005, 4), r = 1 - Math.abs(Math.sin(x * 0.011 + z * 0.004 + n * 7)); return Math.max(0, n * 16 + r * r * 8 - 4) * smoothstep(R, R * 0.62, d); }
  // is this point inside a building?
  insideWall(x, z) { let r = false; this.col.near(x - 0.1, z - 0.1, x + 0.1, z + 0.1, s => { if (!r) for (const c of s.query(x - 0.1, z - 0.1, x + 0.1, z + 0.1)) { if (c.t === 0 && c.y0 < 1.5 && c.h > 1 && x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ) r = true; if (c.t !== 2 || c.y0 > 1.5 || c.h < 1) continue; const q = c.p; let k = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const a = q[j], b = q[i]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) k = !k; } if (k) r = true; } }); return r; }
  // nearest place where a person can stand
  standNear(x, z) { const t = { x: 0, z: 0 }; for (let r = 0.6; r < 70; r += r < 12 ? 0.8 : 2) for (let a = 0; a < 16; a++) { const px = x + Math.cos(a * 0.3927) * r, pz = z + Math.sin(a * 0.3927) * r; if (!this.isLand(px, pz) || this.insideWall(px, pz)) continue; t.x = px; t.z = pz; this.col.resolve(t, 0.45, 0.05, 1.8); if (Math.hypot(t.x - px, t.z - pz) < 0.01) return { x: px, z: pz }; } return null; }
  footAt(x, z) { const h = this.heightAt(x, z); return h === BASE && !this.isRoad(x, z) ? 0.022 : h; } // where shoes touch the ground
  heightAt(x, z) { const h = this.desertH(x, z); if (h > 0) return h + 0.02; return this.isLand(x, z) ? BASE : -1.2; }
  at(k) { const p = this.D.at[k]; if (!p) throw new Error('unknown place ' + k); return p; }
  areaName(x, z) { let best = null, bd = 1e9; for (const [n, lx, lz, k] of this.D.labels) { const d = Math.hypot(lx - x, lz - z) * (k === 2 ? 1.25 : 1); if (d < bd) { bd = d; best = n; } } const r = this.roadAt(x, z, 12); const st = r && r.e.name ? this.D.names[r.e.name] : ''; return (best && bd < 2600 ? best : 'Greater Doha') + (st ? ' · ' + st : ''); }
  ready(x, z) { const t = this.tiles.get(this.key(x, z)); return !this.have.has(this.key(x, z)) || (t && t.done); }
  key(x, z) { return Math.floor(x / 400) + '_' + Math.floor(z / 400); }

  // ---------- start ----------
  async build(progress) {
    progress(0.06, 'Opening the map of Doha'); this.makeMaterials(); await nextFrame();
    const [ix, lb] = await Promise.all([mapFetch('index.json').then(r => r.json()), mapFetch('land.bin').then(r => r.arrayBuffer())]);
    const D = this.D = ix; this.bits = new Uint8Array(lb);
    if (!D.labels.some(l => l[0] === 'Hamad International Airport')) D.labels.push(['Hamad International Airport', HIA.x, HIA.z + 320, 1]); // OpenStreetMap has no place name for it: on the map, in GPS search and as the area name there. Just south of the terminal, over the drop-off road, so the name does not hide it and GPS leads to the kerb Object.assign(WORLD, { minX: D.x0 + 60, maxX: D.x1 - 60, minZ: D.z0 + 60, maxZ: D.z1 - 60 });
    for (const [i, j] of D.tiles) this.have.add(i + '_' + j); this.blank = new Set(); { const [x, z, R] = D.dunes, n = Math.ceil(R / 400) + 1, ci = Math.floor(x / 400), cj = Math.floor(z / 400); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const k = (ci + i) + '_' + (cj + j); if (!this.have.has(k)) { this.have.add(k); this.blank.add(k); } } }
    this.landmarks = D.landmarks; this.hidden = D.hidden.map(([name, x, z]) => ({ name, x, z })); this.litter = D.litter.map(([x, z]) => ({ x, z }));
    for (const p of [...D.pois, ...(this.G.catalog?.more || [])]) { this.pois.push(p); if (p.type === 'mosque') this.mosques.push(p); if (p.type === 'property') this.properties.push(p); this.poiSign(p); }
    for (const k of ['souqc', 'katara', 'msheireb', 'pearlwalk', 'miapark', 'park', 'aspirepark']) for (let a = 0; a < 5; a++) { const s = this.freeSpot(D.at[k].x + Math.cos(a * 1.26) * 26 * (a ? 1 : 0), D.at[k].z + Math.sin(a * 1.26) * 26 * (a ? 1 : 0)); this.plazaSpots.push(s); }
    progress(0.14, 'Raising the landmarks'); await nextFrame(); buildLandmarks(this); buildAirport(this); this.bins.build(this.mats, this.group);
    this.buildFar(); this.buildWater(); this.buildSkyline(); this.meshes = [1];
    progress(0.24, 'Building the streets around you'); const c = this.G.state?.pos || D.at.spawn; this.focus = { x: D.at.spawn.x, z: D.at.spawn.z }; void c;
    await this.prepare(this.focus.x, this.focus.z, 1, p => progress(0.24 + p * 0.6, 'Building the streets around you'));
  }
  // loads the tiles around a point and waits for them (start, fast travel, hospital...)
  async prepare(x, z, r = 1, onP) {
    const need = []; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const k = this.key(x + i * 400, z + j * 400); if (this.have.has(k)) need.push(k); }
    this.focus = { x, z }; this.stream(true); const t0 = performance.now();
    while (performance.now() - t0 < 25000) { const d = need.filter(k => this.tiles.get(k)?.done).length; onP && onP(need.length ? d / need.length : 1); if (d === need.length) break; this.work(24); await nextFrame(); }
  }
  freeSpot(x, z) { const D = this.D; for (let r = 0; r < 60; r += 3) for (let a = 0; a < 8; a++) { const px = x + Math.cos(a * 0.785) * r, pz = z + Math.sin(a * 0.785) * r; if (this.landAt(px, pz) > 0.6) return { x: px, z: pz }; } void D; return { x, z }; }

  stream(force) {
    const F = this.focus, ci = Math.floor(F.x / 400), cj = Math.floor(F.z / 400), R = this.radius;
    for (const [k, t] of this.tiles) if (Math.max(Math.abs(t.i - ci), Math.abs(t.j - cj)) > R + 1) this.drop(k, t);
    const want = []; for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const k = (ci + i) + '_' + (cj + j), d = Math.hypot((ci + i + 0.5) * 400 - F.x, (cj + j + 0.5) * 400 - F.z); if (d < R * 400 + 320 && this.have.has(k) && !this.tiles.has(k)) want.push([d, ci + i, cj + j, k]); }
    want.sort((a, b) => a[0] - b[0]); let busy = 0; for (const t of this.tiles.values()) if (!t.data) busy++;
    for (const [, i, j, k] of want) { if (busy > (force ? 12 : 5)) break; busy++; const t = { i, j, k, cx: (i + 0.5) * 400, cz: (j + 0.5) * 400, group: new THREE.Group(), detail: new THREE.Group(), col: new Colliders(40), segs: [], es: [], park: [], done: false }; this.tiles.set(k, t);
      (this.blank.has(k) ? Promise.resolve({}) : mapFetch(`t/${k}.json`).then(r => r.json())).then(d => { t.data = d; if (this.tiles.get(k) === t) this.queue.push(t); }).catch(() => { this.tiles.delete(k); }); }
  }
  drop(k, t) {
    this.tiles.delete(k); t.dead = true; this.queue = this.queue.filter(q => q !== t); this.group.remove(t.group); for (const s of t.signs || []) { s.dispose(); } t.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh) o.geometry.dispose(); });
    this.col.sets = this.col.sets.filter(s => s !== t.col);
    for (const key of new Set(t.segs)) { const a = (this.roadGrid.get(key) || []).filter(s => s.t !== t); a.length ? this.roadGrid.set(key, a) : this.roadGrid.delete(key); }
    for (const e of t.es) { this.edges.delete(e); for (const n of [e.a, e.b]) { const q = this.nodes.get(n); if (q) { q.es = q.es.filter(v => v !== e); if (!q.es.length) this.nodes.delete(n); } } }
    if (t.done) this.skyFor(t, true);
  }
  work(ms) { const t0 = performance.now(); while (this.queue.length && performance.now() - t0 < ms) { this.queue.sort((a, b) => Math.hypot(a.cx - this.focus.x, a.cz - this.focus.z) - Math.hypot(b.cx - this.focus.x, b.cz - this.focus.z)); const t = this.queue[0]; t.gen ||= this.buildTile(t); let r; try { do r = t.gen.next(); while (!r.done && performance.now() - t0 < ms); } catch (e) { console.error('tile', t.k, e); r = { done: true }; } if (r.done) { this.queue = this.queue.filter(q => q !== t); t.gen = null; t.data = 1; t.done = true; } } }

  // ---------- one tile ----------
  *buildTile(t) {
    const d = t.data, bins = {}, det = {}, A = k => bins[k] ||= new Acc(), X = k => det[k] ||= new Acc(), ox = t.cx, oz = t.cz, M = this.mats, nb = (d.b || []).length, urban = nb > 25 || (d.b || []).some(b => b[1] > 420) || nb > 7 && (d.e || []).some(e => e[2] < 4);
    const pts = (a, s) => { const o = []; let x = 0, z = 0; for (let k = s; k < a.length; k += 2) { x += a[k]; z += a[k + 1]; o.push([x / 10 - ox, z / 10 - oz]); } return o; };
    this.tileGround(t, A); yield;
    const mini = t.mini = document.createElement('canvas'); mini.width = mini.height = 400; const mx = mini.getContext('2d'); mx.translate(200, 200); const poly2 = (p, f) => { mx.fillStyle = f; mx.beginPath(); p.forEach((q, k) => k ? mx.lineTo(q[0], q[1]) : mx.moveTo(q[0], q[1])); mx.closePath(); mx.fill(); }, line2 = (p, w, f) => { mx.strokeStyle = f; mx.lineWidth = w; mx.lineJoin = mx.lineCap = 'round'; mx.beginPath(); p.forEach((q, k) => k ? mx.lineTo(q[0], q[1]) : mx.moveTo(q[0], q[1])); mx.stroke(); };
    for (let a = 0; a < 40; a++) for (let b = 0; b < 40; b++) if (this.landBit(Math.floor((ox - 200 + a * 10 - this.D.x0) / 10), Math.floor((oz - 200 + b * 10 - this.D.z0) / 10))) { mx.fillStyle = '#e8decb'; mx.fillRect(a * 10 - 200, b * 10 - 200, 10.5, 10.5); }
    const MC = { 0: '#a9c98b', 1: '#d3d0ca', 2: '#8fbf7c', 3: '#efe6d4', 6: '#f2e2b4', 7: '#6cc0dc' };
    // areas: parks, car parks, pitches, beaches, plazas...
    const AM = { 0: ['grass', W3], 1: ['parking', W3], 2: ['pitch', W3], 3: ['plaza', W3], 4: ['conc', [0.8, 0.8, 0.8]], 5: ['plaza', [0.85, 0.6, 0.5]], 6: ['sandflat', [1.08, 1.05, 1]], 7: ['pool', W3], 8: ['sandflat', [0.85, 0.82, 0.78]], 9: ['sandflat', [0.82, 0.86, 0.68]] };
    const rnd = mulberry32((t.i * 7919 + t.j * 104729) >>> 0), trees = [], palms = [], lamps = [], sigs = [], furn = [], bushes = [], occ = occupancy(d, pts);
    for (const a of d.a || []) {
      const p = pts(a, 1), [mat, col] = AM[a[0]]; if (a[0] === 0 && p.length > 3) { const b = bounds(p), n = Math.min(60, (b[2] - b[0]) * (b[3] - b[1]) / 420); for (let k = 0; k < n; k++) { const x = lerp(b[0], b[2], rnd()), z = lerp(b[1], b[3], rnd()); if (inPoly(p, x, z)) (rnd() < 0.5 ? palms : trees).push({ x: x + ox, z: z + oz, s: 0.75 + rnd() * 0.5 }); } }
      if (MC[a[0]]) poly2(p, MC[a[0]]); { let ar = 0; for (let k = 0, j = p.length - 1; k < p.length; j = k++) ar += p[j][0] * p[k][1] - p[k][0] * p[j][1]; const y = 0.0205 + 0.0065 * Math.max(0, 1 - Math.log10(Math.max(10, Math.abs(ar) / 2)) / 6); tri(p, (q, r, s) => A(mat).flatTri(q, r, s, y, col)); } /* the smaller of two overlapping areas lies on top (a few millimetres), so they never flicker */ if (a[0] === 1) { const b = bounds(p), g = Math.min(26, (b[2] - b[0]) * (b[3] - b[1]) / 160); for (let k = 0; k < g; k++) { const x = b[0] + 4 + Math.floor(rnd() * (b[2] - b[0] - 8) / 2.9) * 2.9, z = b[1] + 4 + Math.floor(rnd() * (b[3] - b[1] - 8) / 11) * 11; if (inPoly(p, x - 2, z) && inPoly(p, x + 2, z)) t.park.push({ x: x + ox, z: z + oz, rot: rnd() < 0.5 ? 0 : Math.PI, kind: 'lot', key: t.k + 'a' + t.park.length }); } }
    } yield;
    // foot paths, crossings, runways
    const MW = [['parking', 5.5], ['walk', 5], ['walk', 2.4], ['plaza', 2.6], ['walk', 2.6, [0.95, 0.62, 0.52]], ['asphalt', 60, [0.75, 0.75, 0.78]], ['asphalt', 25, [0.85, 0.85, 0.85]]];
    for (const m of d.m || []) { const p = pts(m, 1), [mat, w, c] = MW[m[0]]; strip(A(mat), p, -w / 2, w / 2, m[0] > 4 ? 0.03 : 0.028, c || W3); if (m[0] === 5) strip(A('dash'), p, -0.45, 0.45, 0.06, W3, 1 / 60); } yield;
    // roads
    const disc = new Map(); let cnt = 0; for (const b of d.b || []) poly2(pts(b, 3), b[0] === 5 ? '#b7c9a8' : '#cdbfa9'); for (const q of [0, 1]) for (const e of d.e || []) line2(pts(e, 7), e[4] / 10 + (q ? 0 : 1.6), q ? ['#e89a5c', '#efb267', '#f3cd7a', '#f9e7ac', '#ffffff', '#ffffff', '#f3f1ec'][e[2]] : '#b9ad99');
    for (const e0 of d.e || []) {
      const [a, b, c, ln, w10, f, name] = e0, p = pts(e0, 7), w = w10 / 10, one = f & 1, link = f & 2, br = f & 4, rb = f & 8; if (p.length < 2) continue;
      const e = { a, b, c, ln, w, one: !!one, link: !!link, rb: !!rb, name, sa: !!(f & 16), sb: !!(f & 32), p: p.map(q => ({ x: q[0] + ox, z: q[1] + oz })), t }; e.s = [0]; for (let k = 1; k < e.p.length; k++) e.s.push(e.s[k - 1] + Math.hypot(e.p[k].x - e.p[k - 1].x, e.p[k].z - e.p[k - 1].z)); e.len = e.s[e.s.length - 1]; t.es.push(e);
      const y = c === 6 ? 0.045 : 0.05, shade = c === 6 ? [1.12, 1.1, 1.08] : c < 3 ? [0.88, 0.88, 0.9] : W3, sw = br ? 0 : c === 5 ? 2.2 : c < 1 ? 0 : c < 5 ? 3.2 : 0, built = urban || nb > 0;
      if (one && c < 5 && !br && !rb && e.len > 24) { e.med = {}; for (const s of [-1, 1]) if ((e.med[s] = medianGap(p, e, at, occ, s)) && urban) { strip(A('grass'), p, s * (w / 2 + 0.24), s * (w / 2 + e.med[s] / 2 + 0.4), 0.034, W3); if (e.med[s] > 3) for (let k = 16; k < e.len - 12; k += 15) { const q = at(p, e.s, k), o = w / 2 + e.med[s] / 2; if (s > 0 || e.med[s] > 8) (h1(name, 7) > 0.35 ? palms : trees).push({ x: q.x - q.dz * s * o + ox, z: q.z + q.dx * s * o + oz, s: 0.8 + h1(k, a) * 0.3 }); } } }
      if (sw && built) for (const s of [-1, 1]) if (!e.med?.[s]) {
        strip(A('walk'), p, s * (w / 2 + 0.2), s * (w / 2 + sw), 0.032, W3);
        // shop fronts and houses close to the street: the paving goes on up to their walls, no strip of sand in between
        const front = q => { for (let m = sw + 0.5; m < sw + 7; m += 0.5) { const o = w / 2 + m, v = occ(q.x - q.dz * s * o, q.z + q.dx * s * o); if (v === 2) return 0; if (v === 1) return m; } return 0; }, j1 = e.len - (f & 128 ? 10 : 1);
        for (let u = f & 64 ? 10 : 1; u < j1 - 0.5; u += 4) { const u1 = Math.min(u + 4, j1), m = front(at(p, e.s, (u + u1) / 2)); if (!m) continue; const a = at(p, e.s, u), b = at(p, e.s, u1); strip(A('walk'), [[a.x, a.z], [b.x, b.z]], s * (w / 2 + sw - 0.1), s * (w / 2 + m + 0.6), 0.032, W3); }
      }
      if (c < 6) for (const s of [-1, 1]) strip(A('kerb'), p, s * w / 2, s * (w / 2 + 0.24), 0.04, W3, 1, true);
      strip(A('asphalt'), p, -w / 2, w / 2, y, shade); if (!br && !rb) dressStreet(t, e, { A, X, p, at, ox, oz, occ, urban, trees, palms, bushes, furn, strip, wall, f }); if (br && this.landAt(p[0][0] + ox, p[0][1] + oz) + this.landAt(p[p.length >> 1][0] + ox, p[p.length >> 1][1] + oz) < 1.9) for (const s of [-1, 1]) { wall(A('conc'), p, s * (w / 2 + 0.3), -0.9, 0.05, W3, s); wall(A('steel'), p, s * (w / 2 + 0.2), 0.9, 1.05, [0.8, 0.82, 0.85], s); wall(A('steel'), p, s * (w / 2 + 0.2), 0.45, 0.52, [0.8, 0.82, 0.85], s); }
      for (const [n, q, i] of [[a, p[0], 64], [b, p[p.length - 1], 128]]) if (f & i) { const o = disc.get(n); if (!o || o[2] < w) disc.set(n, [q[0], q[1], w, shade, y]); }
      // markings stop before the junctions
      const ta = f & 64 ? (c < 5 ? 9 : 5) : 0, tb = f & 128 ? (c < 5 ? 9 : 5) : 0, L = e.len;
      if (c < 3 && !br && !rb && L > 90) roadSign(this, t, e, { p, at, ox, oz, X, occ });
      if (c < 5 && L - ta - tb > 4 || c === 5 && !one && L - ta - tb > 14) {
        const q = cut(p, e.s, ta, L - tb), lw = w / ln; if (c < 5) { for (const s of [-1, 1]) strip(A('line'), q, s * (w / 2 - 0.3), s * (w / 2 - 0.42), y + 0.008, W3); for (let k = 1; k < ln; k++) { const o = -w / 2 + lw * k; if (!one && k * 2 === ln) { strip(A('line'), q, o - 0.2, o - 0.08, y + 0.008, [0.95, 0.72, 0.18]); strip(A('line'), q, o + 0.08, o + 0.2, y + 0.008, [0.95, 0.72, 0.18]); } else strip(A('dash'), q, o - 0.07, o + 0.07, y + 0.008, W3, 1 / 9); } } else if (h1(a, b) > 0.55) strip(A('dash'), q, -0.06, 0.06, y + 0.008, W3, 1 / 9);
      }
      for (const [sg, end] of [[f & 16, 0], [f & 32, 1]]) if (sg && L > 26 && c < 6) { // signalised approach: zebra, stop line, signal head
        const q = at(p, e.s, end ? L - 8.5 : 8.5), inc = end || !one, dir = end ? 1 : -1; cross(A('zebra'), q, w - 0.8, 3.2, y + 0.009, W3);
        if (inc) { const st = at(p, e.s, end ? L - 12.5 : 12.5), rx = -q.dz * dir, rz = q.dx * dir; const lo = one ? -w / 2 + 0.4 : 0.15, hi = w / 2 - 0.4; const g = [st.x + rx * (lo + hi) / 2, st.z + rz * (lo + hi) / 2]; cross(A('line'), { x: g[0], z: g[1], dx: q.dx, dz: q.dz }, hi - lo, 0.45, y + 0.009, W3); sigs.push({ x: q.x + rx * (w / 2 + 0.9) + ox, z: q.z + rz * (w / 2 + 0.9) + oz, rot: Math.atan2(-q.dx * dir, -q.dz * dir), axis: Math.abs(q.dz) > Math.abs(q.dx) ? 0 : 1, alt: [{ x: q.x + rx * (w / 2 + 1.8) + ox, z: q.z + rz * (w / 2 + 1.8) + oz }, { x: q.x - rx * (w / 2 + 0.9) + ox, z: q.z - rz * (w / 2 + 0.9) + oz }] }); } }
      // lamps, street palms, parked cars
      if (c < 6 && !rb) { const gap = c < 4 ? 34 : 30; for (let s = 12 + h1(a, 3) * 8; s < L - 8; s += gap) { const q = at(p, e.s, s), k = c < 4 ? (Math.round(s / gap) % 2 ? 1 : -1) : 1, o = w / 2 + (sw && built ? 0.75 : 0.6); lamps.push({ x: q.x - q.dz * k * o + ox, z: q.z + q.dx * k * o + oz, rot: Math.atan2(-q.dz * k, q.dx * k), big: c < 4, alt: [{ x: q.x + q.dz * k * o + ox, z: q.z - q.dx * k * o + oz, rot: Math.atan2(q.dz * k, -q.dx * k) }] }); }
        if (urban && c > 0 && c < 5 && !br && h1(name + 1, 5) > 0.3) for (let s = 20; s < L - 12; s += 15) { const q = at(p, e.s, s), k = h1(name, 7) > 0.5 ? 1 : -1; if (!e.med?.[k]) palms.push({ x: q.x - q.dz * k * (w / 2 + 2) + ox, z: q.z + q.dx * k * (w / 2 + 2) + oz, s: 0.85 + h1(s, a) * 0.3 }); }
        if (c === 5 && L > 46 && w > 6.4 && urban) for (let s = 21; s < L - 20; s += 7) if (h1(s, a) < 0.4) { const q = at(p, e.s, s), k = h1(a, b) > 0.5 ? 1 : -1; t.park.push({ x: q.x - q.dz * k * (w / 2 - 1.05) + ox, z: q.z + q.dx * k * (w / 2 - 1.05) + oz, rot: Math.atan2(q.dx, q.dz) + (k < 0 ? Math.PI : 0), kind: 'street', key: t.k + 's' + t.park.length }); } }
      if (++cnt % 24 === 0) yield;
    }
    for (const [x, z, w, c, y] of disc.values()) { const r = w / 2 + 0.6; for (let k = 0; k < 12; k++) { const a = k / 12 * 6.2832, b = (k + 1) / 12 * 6.2832; A('asphalt').flatTri([x, z], [x + Math.cos(a) * r, z + Math.sin(a) * r], [x + Math.cos(b) * r, z + Math.sin(b) * r], y, c); } }
    yield;
    // mapped walls and fences
    for (const u of d.u || []) { const p = pts(u, 1), h = u[0] ? 1.6 : 2.4; for (const s of [-1, 1]) wall(A(u[0] ? 'steel' : 'conc'), p, s * (u[0] ? 0.02 : 0.1), 0, h, u[0] ? [0.5, 0.5, 0.52] : [1.1, 1.05, 0.96], s); for (let k = 1; k < p.length; k++) t.col.seg(p[k - 1][0] + ox, p[k - 1][1] + oz, p[k][0] + ox, p[k][1] + oz, 0.14, h); }
    cnt = 0; const pv = { stone: Math.floor(rnd() * 7), villa: Math.floor(rnd() * 5), glass: Math.floor(rnd() * 6), shop: Math.floor(rnd() * 4) };
    for (let b of d.b || []) { let bp = pts(b, 3); const ctr = bp.reduce((s, q) => [s[0] + q[0] / bp.length, s[1] + q[1] / bp.length], [0, 0]);
      if (Math.hypot(ctr[0] + ox - HIA_TOWER[0], ctr[1] + oz - HIA_TOWER[1]) < 12) continue; // the control tower is a landmark (airport.js)
      if (this.district(ctr[0] + ox, ctr[1] + oz) === 'airport') { if (bp.length > 11 && b[1] <= 200) bp = despike(bp); if (b[0] === 5 && b[1] > 120) b = [7, ...b.slice(1)]; } // a terminal with a prayer room inside is still a terminal, not a mosque
      const lu = LUSAIL.find(([x, z]) => Math.hypot(ctr[0] + ox - x, ctr[1] + oz - z) < 6); if (lu) { b = [2, (lu[3] ? 12 : lu[2]) * 10, ...b.slice(2)]; if (lu[3] === 1) this.building(t, [2, lu[2] * 10, b[2]], core(bp, 0.55), A, X, pv, ox, oz); }
      this.building(t, b, bp, A, X, pv, ox, oz); groundShade(X('shade'), bp, b[1] / 10); let yd; if (b[0] !== 10 && !this.inSouq(bp[0][0] + ox, bp[0][1] + oz)) { if (b[0] === 1) yd = yard(this, t, b, bp, { A, X, occ, ox, oz, trees, palms, bushes }); else if (b[0] !== 6 || b[1] > 80) apron(A(b[1] > 420 ? 'plaza' : 'walk'), bp, b[1] > 420 ? 9 : b[0] === 5 ? 4 : 2.8); } this.doorFor(t, b, bp, X, occ, ox, oz, yd); if (++cnt % 14 === 0) yield; }
    for (const [H, q] of ROSEWOOD) { const c = q.reduce((s, v) => [s[0] + v[0] / q.length, s[1] + v[1] / q.length], [0, 0]); if (this.key(c[0], c[1]) === t.k) this.building(t, [2, H * 10, 77], q.map(v => [v[0] - ox, v[1] - oz]), A, X, pv, ox, oz); }
    yield; // dry desert tufts on empty plots
    for (let k = 0; k < 70; k++) { const x = (rnd() - 0.5) * 396, z = (rnd() - 0.5) * 396; if (!this.desertH(x + ox, z + oz) && !occ(x, z) && !occ(x + 2, z) && !occ(x - 2, z) && !occ(x, z + 2) && !occ(x, z - 2) && this.landAt(x + ox, z + oz) > 0.95 && !this.inSouq(x + ox, z + oz) && !(d.a || []).some(a => inPoly(pts(a, 1), x, z))) bushes.push({ x: x + ox, z: z + oz, s: 0.22 + rnd() * rnd() * 0.75, c: ['#e8cf96', '#cdb882', '#d8d09a', '#b5b07a'][k % 4] }); }
    for (const [k, x, z] of d.t || []) (k ? trees : palms).push({ x: x / 10, z: z / 10, s: 0.8 + h1(x, z) * 0.4 });
    const clear = l => l.filter(p => !occ(p.x - ox, p.z - oz, 1) && !this.roadLocal(t, p.x - ox, p.z - oz));
    yield; this.registerRoads(t); yield;
    const poleOk = (x, z) => { if (occ(x - ox, z - oz, 1)) return false; for (const s of this.roadGrid.get(Math.floor(x / 40) * 65536 + Math.floor(z / 40)) || []) { if (s.e.c === 6 && s.e.w < 4) continue; const q = clamp(((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2, 0, 1); if (Math.hypot(s.ax + s.dx * q - x, s.az + s.dz * q - z) < s.e.w / 2 + 0.4) return false; } return true; };
    const stand = l => { for (const c of [l, ...(l.alt || [])]) if (poleOk(c.x, c.z)) { l.x = c.x; l.z = c.z; if (c.rot != null) l.rot = c.rot; delete l.alt; return true; } return false; }; // a lamp or traffic light whose spot is on a road moves across the street, or is left out
    const lampsOk = lamps.filter(stand), sigsOk = sigs.filter(stand);
    cnt = 0; if (urban || nb) for (const b of d.b || []) { if (++cnt % 30 === 0) yield; if (b[0] === 1 || b[0] === 10) continue; const bp = pts(b, 3), n = bp.length; if (this.inSouq(bp[0][0] + ox, bp[0][1] + oz)) continue; // shops and blocks: no strip of sand between their walls and the pavement
      for (let k = 0; k < n; k++) { const a = bp[k], c = bp[(k + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 2.5) continue; const rx = -(c[1] - a[1]) / l, rz = (c[0] - a[0]) / l, g = inPoly(bp, (a[0] + c[0]) / 2 + rx * 0.3, (a[1] + c[1]) / 2 + rz * 0.3) ? -1 : 1; let dd = 0;
        for (const f of [0.2, 0.5, 0.8]) { const px = a[0] + (c[0] - a[0]) * f, pz = a[1] + (c[1] - a[1]) * f; for (let m = 0.5; m < 9; m += 0.5) { const x = px + rx * g * m, z = pz + rz * g * m; if (m > 1 && occ(x, z, 1)) break; const s = this.roadAt(x + ox, z + oz, 0); if (s && !(s.e.c === 6 && s.e.w < 4)) { dd = dd ? Math.min(dd, m) : m; break; } } }
        if (dd > 0.6) strip(A('walk'), [a, c], 0, g * (dd + 0.3), 0.0305, W3); } }
    for (const n of this.tiles.values()) if (n !== t && n.props?.drop && Math.abs(n.i - t.i) < 2 && Math.abs(n.j - t.j) < 2) n.props.drop((x, z) => { for (const s of this.roadGrid.get(Math.floor(x / 40) * 65536 + Math.floor(z / 40)) || []) { if (s.t !== t || s.e.c === 6 && s.e.w < 4) continue; const q = clamp(((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2, 0, 1); if (Math.hypot(s.ax + s.dx * q - x, s.az + s.dz * q - z) < s.e.w / 2 + 0.4) return false; } return true; });
    for (const [src, dst] of [[bins, t.group], [det, t.detail]]) for (const k in src) { if (!src[k].p.length) continue; const m = new THREE.Mesh(src[k].geo(), M[k]), l = M[k].userData.layer; m.position.set(ox, 0, oz); m.matrixAutoUpdate = false; m.updateMatrix(); m.receiveShadow = true; m.castShadow = !l && k !== 'ground'; if (k === 'shade') m.receiveShadow = false; if (l) m.renderOrder = l * 0.1; dst.add(m); yield; }
    t.group.add(t.detail); for (const o of t.extra || []) t.detail.add(o); const pl = clear(palms), tr = clear(trees), stems = [...pl, ...tr], fu = clear(furn).filter(e => e.k !== 'bench' || !stems.some(o => Math.abs(o.x - e.x) < 1.6 && Math.abs(o.z - e.z) < 1.6)); t.benches = fu.filter(e => e.k === 'bench'); t.props = new TileProps(this, t, { palms: pl, trees: tr, lamps: lampsOk, sigs: sigsOk, furn: fu, bushes: clear(bushes) }); yield;
    this.col.sets.push(t.col); const B = t.col.bounds(); t.col.x0 = B[0]; t.col.z0 = B[1]; t.col.x1 = B[2]; t.col.z1 = B[3];
    this.group.add(t.group); this.skyFor(t, false);
  }
  roadLocal(t, x, z) { for (const e of t.es) { if (e.c === 6 && e.w < 4) continue; for (let k = 1; k < e.p.length; k++) { const a = e.p[k - 1], b = e.p[k], dx = b.x - a.x, dz = b.z - a.z, q = clamp(((x + t.cx - a.x) * dx + (z + t.cz - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.hypot(a.x + dx * q - x - t.cx, a.z + dz * q - z - t.cz) < e.w / 2 + 0.5) return true; } } return false; }
  registerRoads(t) {
    for (const e of t.es) {
      this.edges.add(e); for (const [n, q, sg] of [[e.a, e.p[0], e.sa], [e.b, e.p[e.p.length - 1], e.sb]]) { let o = this.nodes.get(n); if (!o) this.nodes.set(n, o = { id: n, x: q.x, z: q.z, es: [], sig: false }); o.es.push(e); if (sg) o.sig = true; }
      for (let k = 1; k < e.p.length; k++) { const a = e.p[k - 1], b = e.p[k], s = { ax: a.x, az: a.z, dx: b.x - a.x, dz: b.z - a.z, l2: 0, e, t }; s.l2 = s.dx * s.dx + s.dz * s.dz || 1e-6; const m = e.w / 2 + 1; for (let i = Math.floor((Math.min(a.x, b.x) - m) / 40); i <= Math.floor((Math.max(a.x, b.x) + m) / 40); i++) for (let j = Math.floor((Math.min(a.z, b.z) - m) / 40); j <= Math.floor((Math.max(a.z, b.z) + m) / 40); j++) { const key = i * 65536 + j; let g = this.roadGrid.get(key); if (!g) this.roadGrid.set(key, g = []); g.push(s); t.segs.push(key); } }
    }
  }
  tileGround(t, A) {
    const x0 = t.i * 400, z0 = t.j * 400, ox = t.cx, oz = t.cz, dn = this.D.dunes, dune = Math.hypot(ox - dn[0], oz - dn[1]) < dn[2] + 290, N = dune ? 50 : 40, s = 400 / N, g = A(dune ? 'sand' : 'ground');
    const v = [], y = []; let all = true, any = false; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const q = this.landAt(x0 + i * s, z0 + j * s); v.push(q); if (q < 0.5) all = false; else any = true; y.push(dune ? this.desertH(x0 + i * s, z0 + j * s) : 0); } if (!any) return;
    const tone = [1, 1, 1]; if (all && !dune) { g.flatTri([-200, -200], [200, -200], [200, 200], 0, tone); g.flatTri([-200, -200], [200, 200], [-200, 200], 0, tone); return; }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * (N + 1) + i, c = [k, k + 1, k + N + 2, k + N + 1], P = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [x0 + a * s - ox, z0 + b * s - oz]);
      if (dune) { const a = P.map((p, q) => [p[0], y[c[q]], p[1]]), nx = (y[c[0]] - y[c[1]]) / s, nz = (y[c[0]] - y[c[3]]) / s, l = Math.hypot(nx, 1, nz), n = [nx / l, 1 / l, nz / l]; g.quad(a[3], a[2], a[1], a[0], n, [a[3], a[2], a[1], a[0]].map(q => [q[0], -q[2]]), tone); continue; }
      const L = c.map(q => v[q] >= 0.5); if (!L.includes(true)) continue; const poly = [], edge = [];
      for (let q = 0; q < 4; q++) { const r = (q + 1) % 4; if (L[q]) poly.push(P[q]); if (L[q] !== L[r]) { const f = (0.5 - v[c[q]]) / (v[c[r]] - v[c[q]]), m = [lerp(P[q][0], P[r][0], f), lerp(P[q][1], P[r][1], f)]; poly.push(m); edge.push(m); } }
      for (let q = 2; q < poly.length; q++) g.flatTri(poly[0], poly[q - 1], poly[q], 0, tone);
      if (edge.length === 2) { const [a, b] = edge, dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; let n = [dz / l, 0, -dx / l]; const out = this.landAt(mx + ox + n[0] * 4, mz + oz + n[2] * 4) < this.landAt(mx + ox - n[0] * 4, mz + oz - n[2] * 4); if (!out) n = [-n[0], 0, -n[2]]; const [p, q] = (b[0] - a[0]) * n[2] - (b[1] - a[1]) * n[0] > 0 ? [a, b] : [b, a]; A('conc').quad([p[0], -2, p[1]], [q[0], -2, q[1]], [q[0], 0.02, q[1]], [p[0], 0.02, p[1]], n, [[0, 0], [l, 0], [l, 2], [0, 2]], [0.85, 0.82, 0.76]); }
    }
  }
  // the entrance people use: on the wall facing the nearest street, or behind the gate of a villa
  doorFor(t, b, p, X, occ, ox, oz, yd) {
    const ty = b[0], n = p.length; if (ty > 8 || b[1] < 26 || yd?.closed) return; const KIND = ['home', 'home', 'home', 'office', 'shop', 'mosque', 'ind', 'civic', 'home'][ty]; let best = null;
    if (yd?.gate) { const g = yd.gate; for (let r = 0.6; r < 14 && !best; r += 0.4) if (occ(g.x - g.nx * r, g.z - g.nz * r) === 1) best = { x: g.x - g.nx * (r - 0.45), z: g.z - g.nz * (r - 0.45), nx: g.nx, nz: g.nz, d: 1, via: { x: g.x + ox, z: g.z + oz } }; }
    else for (let k = 0; k < n; k++) { const a = p[k], c = p[(k + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz); if (l < 3) continue; const nx = dz / l, nz = -dx / l, x = (a[0] + c[0]) / 2, z = (a[1] + c[1]) / 2; for (let r = 1.5; r < 27; r += 1.5) { const o = occ(x + nx * r, z + nz * r); if (o === 1) break; if (o === 2) { const d = r - Math.min(6, l * 0.25); if (!best || d < best.d) best = { x, z, nx, nz, d }; break; } } }
    if (!best) return; const rot = Math.atan2(best.nx, best.nz), D = (k, w, h, o, dd, c, y = 0) => X(k).box(best.x + best.nx * o, y, best.z + best.nz * o, w, h, dd, rot, c), m = ty === 5;
    if (m) { D('trim', 2.9, 3.5, 0.06, 0.16, [0.95, 0.9, 0.8]); D('wood2', 2.2, 3.1, 0.1, 0.16, [0.8, 0.7, 0.6]); } else if (ty === 1 || yd?.gate) { D('trim', 1.5, 2.5, 0.05, 0.12, [0.9, 0.86, 0.78]); D('wood2', 1.15, 2.25, 0.08, 0.12, W3); } else { D('steel', 2.1, 2.8, 0.06, 0.16, [0.2, 0.21, 0.23]); D('glassBlueV', 1.8, 2.6, 0.1, 0.14, [0.6, 0.72, 0.8]); D('trim', 3, 0.16, 0.8, 1.7, [0.5, 0.48, 0.45], 2.95); }
    (t.doors ||= []).push({ x: best.x + ox + best.nx * 0.12, z: best.z + oz + best.nz * 0.12, nx: best.nx, nz: best.nz, kind: KIND, via: best.via });
  }
  building(t, b, p, A, X, pv, ox, oz) {
    const [ty, h10, sd] = b, h = h10 / 10, n = p.length, r = k => h1(sd, k), B = bounds(p), cx = (B[0] + B[2]) / 2, cz = (B[1] + B[3]) / 2, size = Math.sqrt((B[2] - B[0]) * (B[3] - B[1]));
    if (ty === 10) { tri(p, (a, c, e) => A('trim').flatTri(a, c, e, h, [0.93, 0.92, 0.9])); ring(A('trim'), p, h - 0.5, h, [0.95, 0.94, 0.92]); for (let k = 0; k < n; k += Math.ceil(n / 6)) { const q = lerp2(p[k], [cx, cz], 0.06); A('trim').box(q[0], 0, q[1], 0.35, h - 0.4, 0.35, 0, [0.85, 0.85, 0.85]); t.col.circle(q[0] + ox, q[1] + oz, 0.3, h); } return; }
    const PAL = [[1, 0.98, 0.94], [0.96, 0.9, 0.8], [1.02, 1, 0.98], [0.9, 0.83, 0.72], [0.98, 0.94, 0.88], [0.86, 0.82, 0.77], [1, 0.95, 0.86]], tint = PAL[sd % 7].map(v => v * (0.92 + r(1) * 0.12));
    const tall = h > 42, souq = this.inSouq(cx + ox, cz + oz), ds = souq ? '' : this.district(cx + ox, cz + oz), posh = ds && ds !== 'educity' && ds !== 'katara', even = [1, 1, 1].map(() => 0.95 + r(1) * 0.07); let mat, col = tint;
    const glassy = () => { mat = 'glass' + (pv.glass + sd % 3) % 6; col = [0.9 + r(3) * 0.2, 0.92 + r(4) * 0.16, 0.95 + r(5) * 0.12]; };
    if (ty === 5) mat = 'mosque' + sd % 3; else if (souq) { mat = 'mud' + sd % 3; col = [1, 1, 1]; } else if (ty === 6 && size < 10) mat = 'conc'; else if (ty === 6) { mat = 'shed' + sd % 2; col = [[1, 1, 1], [0.9, 0.95, 1.02], [1, 0.96, 0.88]][sd % 3]; }
    // each real district keeps its own architecture
    else if (ds === 'pearl' || ds === 'qanat') { if (tall && r(2) < 0.3) glassy(); else { mat = 'riviera' + (ds === 'qanat' && h < 26 ? 3 + sd % 3 : sd % 3); col = even; } } // Qanat Quartier's colours are on its low houses, the towers around it are cream
    else if (ds === 'msheireb') { mat = 'msh' + sd % 3; col = even; }
    else if (ds === 'katara') { mat = h < 10 ? 'mud' + sd % 3 : 'stone5'; col = even; }
    else if (ds === 'educity' && ty !== 1) { if (r(2) < 0.35) glassy(); else { mat = 'msh3'; col = even; } }
    else if ((ds === 'westbay' || ds === 'lusail') && h > 14 && ty !== 1) { if (r(2) < 0.88) glassy(); else { mat = 'msh' + (sd % 2 ? 3 : 1); col = even; } }
    else if (ds === 'airport' && size > 250 && Math.hypot(cx + ox - HIA.x, cz + oz - HIA.z) < 90) return this.waveTerminal(t, p, A, ox, oz);
    else if (ds === 'airport' && size > 100 && HIA.piers.some(([x, z]) => Math.hypot(cx + ox - x, cz + oz - z) < 60)) { mat = 'term0'; col = even; } // the concourses: glass walls
    else if (ty === 1 && h < 17) mat = 'villa' + (pv.villa + sd % 2) % 5; else if (tall ? r(2) < 0.72 : (ty === 3 || ty === 8) && r(2) < 0.4) glassy(); else mat = 'stone' + (pv.stone + sd % 3) % 7;
    const top = h - (h > 5 ? 0.9 : 0.3), gf = (ty === 4 || ty === 3 || ty === 8 || (ty === 2 && h > 11)) && h > 8 && !souq && ds !== 'airport' ? 4.4 : 0;
    // each wall gets whole windows: floors and bays are stretched a little to fit the real size
    const bay = M2(this, mat), wc = bay ? this.mats[mat].userData.wall.map((v, i) => v * col[i]) : tint, tc = bay ? wc : tint, lay = [], body = top - gf, nf = bay ? Math.max(1, Math.round(body / bay[1])) : 1; let u = 0, nw = 0; for (let k = 0; k < n; k++) { const a = p[k], c = p[(k + 1) % n]; if (Math.hypot(c[0] - a[0], c[1] - a[1]) > 1) nw++; }
    for (let k = 0; k < n; k++) { const a = p[k], c = p[(k + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz); if (l < 0.05) continue; const nn = [dz / l, 0, -dx / l], W = (m, y0, y1, cl, u0, u1, v0, v1) => A(m).quad([c[0], y0, c[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [c[0], y1, c[1]], nn, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], cl);
      if (gf) { const s = Math.round(l / 5); if (s || nw > 14) { const q = s ? 5 * ((pv.shop + k) % 4) : u, e = s ? q + s * 5 : u + l; W('shop' + (posh ? 4 + (pv.shop + k) % 2 : (pv.shop + k) % 4), 0, gf, W3, q, e, 0, 4.5); } else W('trim', 0, gf, wc, 0, l, 0, gf); }
      if (!bay) W(mat, 0, h, col, u, u + l, 0, h); else { const nb = Math.round(l / bay[0]); if (l > bay[0] * 0.62 || nw > 14) { const q = nb ? bay[0] * Math.floor(r(k + 90) * 4) : u, e = nb ? q + nb * bay[0] : u + l; W(mat, gf, top, col, q, e, 0, nf * bay[1]); lay[k] = { nb: Math.max(1, nb), bw: l / Math.max(1, nb), fh: body / nf }; } else W('trim', gf, top, wc, 0, l, 0, body); W('trim', top, h, wc, 0, l, 0, h - top); }
      if (h > 5) A('trim').quad([a[0] - nn[0] * 0.25, top, a[1] - nn[2] * 0.25], [c[0] - nn[0] * 0.25, top, c[1] - nn[2] * 0.25], [c[0] - nn[0] * 0.25, h, c[1] - nn[2] * 0.25], [a[0] - nn[0] * 0.25, h, a[1] - nn[2] * 0.25], [-nn[0], 0, -nn[2]], [[0, 0], [l, 0], [l, 1], [0, 1]], tc.map(v => v * 0.85));
      u += l; }
    const rc = souq ? [0.98, 0.8, 0.58] : tint.map(v => v * 0.9); tri(p, (a, c, e) => A('roofs').flatTri(a, c, e, top, rc)); if (h > 5) { band(A('trim'), p, h, 0.14, 0.18, tc.map(v => v * 0.9)); if (gf) band(A('trim'), p, gf + 0.1, 0.35, 0.3, [0.8, 0.78, 0.74]); }
    t.col.poly(p.map(q => [q[0] + ox, q[1] + oz]), h);
    const inn = (f, x, z) => inPoly(p, x, z) && f(x, z);
    if (ty === 5) { const small = Math.min(B[2] - B[0], B[3] - B[1]), dr = clamp(Math.min(size * 0.3, small * 0.38), 2.5, 12), dc = sd % 4 === 0 ? [0.83, 0.66, 0.28] : sd % 4 === 1 ? [0.3, 0.62, 0.6] : [0.97, 0.95, 0.9]; dome(A('trim'), cx, top, cz, dr, dc);
      // minarets at the far corners: one for a small mosque, two for a big one
      const far = o => { let m = p[0], md = -1; for (const q of p) { const d = Math.hypot(q[0] - o[0], q[1] - o[1]); if (d > md) { md = d; m = q; } } return m; }, m1 = far([cx, cz]), mh = h + 12 + Math.min(size * 0.45, 34), c1 = [0.95, 0.91, 0.82], r0 = 1.5 + Math.min(size, 60) * 0.012;
      for (const m of size > 22 ? [m1, far(m1)] : [m1]) { const q = lerp2(m, [cx, cz], 0.1); cyl(A('trim'), q[0], 0, q[1], r0, r0 * 0.9, mh * 0.6, c1, 10); cyl(A('trim'), q[0], mh * 0.6, q[1], r0 * 1.4, r0 * 1.4, 0.7, [1, 0.98, 0.94], 10); cyl(A('trim'), q[0], mh * 0.6, q[1], r0 * 0.7, r0 * 0.63, mh * 0.3, c1, 10); dome(A('trim'), q[0], mh * 0.9, q[1], r0 * 0.77, dc); cyl(A('steel'), q[0], mh * 0.9 + r0 * 0.67, q[1], 0.06, 0.04, 2, [0.9, 0.7, 0.3], 5); t.col.circle(q[0] + ox, q[1] + oz, r0, mh); } return; }
    // rooftop: stair core, water tanks, air conditioning
    if (size > 9 && h > 5 && ty !== 6) { const k = clamp(Math.round(size / 9), 1, 6); if (ty !== 1 || r(6) > 0.4) inn((x, z) => X('trim').box(x, top, z, Math.min(6, size * 0.25), 2.9, Math.min(5, size * 0.2), r(7) * 0.2, tint.map(v => v * 0.95)), cx + (r(8) - 0.5) * size * 0.3, cz + (r(9) - 0.5) * size * 0.3); for (let i = 0; i < k; i++) inn((x, z) => r(i + 20) < 0.4 ? cyl(X('trim'), x, top, z, 0.75, 0.75, 1.5, [0.93, 0.93, 0.9], 9) : X('steel').box(x, top, z, 1.6, 1.1, 1.1, 0, [0.82, 0.84, 0.85]), B[0] + r(i + 30) * (B[2] - B[0]), B[1] + r(i + 50) * (B[3] - B[1])); }
    if (tall) { const s = size * 0.34; A(mat).box(cx, top, cz, s, 7, s, 0, col); A('trim').box(cx, top + 7, cz, s + 0.6, 0.5, s + 0.6, 0, [0.8, 0.8, 0.8]); if (h > 90) cyl(A('steel'), cx, top + 7, cz, 0.35, 0.08, 16, [0.8, 0.8, 0.82], 6); for (let y = gf + 36; y < h - 8; y += 36) band(A('trim'), p, y, 0.7, 0.32, [0.82, 0.84, 0.86]); }
    // façade relief near the player: balconies, door canopies, wall-mounted AC, vertical fins
    let bal = 0; for (let k = 0; k < n; k++) { const a = p[k], c = p[(k + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz); if (l < 6) continue; const nx = dz / l, nz = -dx / l, rot = Math.atan2(-dz, dx), P = (s, o) => [a[0] + dx * s / l + nx * o, a[1] + dz * s / l + nz * o];
      const g = lay[k]; if (g && ty === 2 && h < 60 && r(k + 60) < 0.62) for (let b = 0; b < g.nb; b++) if (r(k * 7 + b + 200) < 0.5) for (let f = 1; f < nf && bal < 54; f++) { const y = gf + f * g.fh, s = (b + 0.5) * g.bw, bw = Math.min(3, g.bw - 0.5), q = P(s, 0.62); X('trim').box(q[0], y, q[1], bw, 0.16, 1.24, rot, wc); const e = P(s, 1.2); X('steel').box(e[0], y + 0.98, e[1], bw, 0.06, 0.06, rot, [0.35, 0.36, 0.38]); X('glassBlueV').box(e[0], y + 0.18, e[1], bw - 0.1, 0.78, 0.03, rot, [0.75, 0.88, 0.95]); for (const i of [-1, 1]) { const w = P(s + i * bw / 2, 0.6); X('steel').box(w[0], y + 0.16, w[1], 0.04, 0.84, 1.2, rot, [0.3, 0.31, 0.33]); } bal++; }
      if (tall && l > 10 && r(k + 80) < 0.5 && !/riviera|msh/.test(mat)) for (let s = 0; s <= l + 0.01; s += l / Math.max(1, Math.round(l / 4.5))) { const q = P(s, 0.18); X('steel').box(q[0], gf, q[1], 0.16, h - gf - 1, 0.36, rot, [0.72, 0.75, 0.78]); }
      if (ty === 1 && k === sd % n) { const q = P(l / 2, 1.1); X('trim').box(q[0], 2.9, q[1], 3.6, 0.3, 2.2, rot, [0.95, 0.92, 0.86]); for (const s of [-1.5, 1.5]) { const e = P(l / 2 + s, 1.9); cyl(X('trim'), e[0], 0, e[1], 0.17, 0.15, 2.9, [0.97, 0.95, 0.9], 8); } const e = P(l / 2, 0.05); X('wood2').box(e[0], 0, e[1], 1.5, 2.5, 0.12, rot, W3); }
      if (g && (ty === 1 || ty === 2) && h < 30 && !posh) for (let b = 1; b < g.nb; b++) for (let f = 0; f < nf; f++) if (r(b + k * 9 + f * 31) < 0.16) { const q = P(b * g.bw, 0.2); X('steel').box(q[0], gf + f * g.fh + 0.75, q[1], 0.8, 0.56, 0.34, rot, [0.86, 0.86, 0.84]); const e = P(b * g.bw + 0.1, 0.38); X('steel').box(e[0], gf + f * g.fh + 0.82, e[1], 0.44, 0.42, 0.02, rot, [0.25, 0.26, 0.28]); } }
    if (souq) for (let k = 0; k < n; k++) { const a = p[k], c = p[(k + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]), nx = (c[1] - a[1]) / l, nz = -(c[0] - a[0]) / l; for (let s = 0.8; s < l; s += 1.5) X('wood2').box(a[0] + (c[0] - a[0]) * s / l + nx * 0.3, h - 0.75, a[1] + (c[1] - a[1]) * s / l + nz * 0.3, 0.15, 0.15, 0.75, Math.atan2(nx, nz), W3); }
  }
  inSouq(x, z) { const s = this.D.at.souqc; return Math.abs(x - s.x) < 210 && Math.abs(z - s.z) < 135; }
  district(x, z) { const D = this.D, lat = D.lat0 - z / D.kz, lon = D.lon0 + x / D.kx; for (const [k, s, w, n, e] of DISTRICTS) if (lat > s && lat < n && lon > w && lon < e) return k; return ''; }
  // Hamad International's main terminal: glass walls up to a stainless steel roof of five waves, which overhangs the kerb on the landside
  waveTerminal(t, p, A, ox, oz) {
    const ux = Math.sin(HIA.h), uz = Math.cos(HIA.h), L = HIA.L, Wd = HIA.W, C = [HIA.x - ox, HIA.z - oz], n = p.length;
    const Y = (su, sv) => 15.6 + 6.5 * (0.5 - 0.5 * Math.cos(2 * Math.PI * (su + L / 2) / (L / 5))) + 3 * Math.max(0, 1 - (2 * sv / Wd) ** 2);
    const Yxz = (x, z) => { const dx = x - C[0], dz = z - C[1]; return Y(dx * ux + dz * uz, -dx * uz + dz * ux); }, at = (su, sv) => [C[0] + su * ux - sv * uz, C[1] + su * uz + sv * ux];
    let u = 0; for (let k = 0; k < n; k++) { const a = p[k], c = p[(k + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz); if (l < 0.05) continue; const nn = [dz / l, 0, -dx / l], m = Math.ceil(l / 6);
      for (let i = 0; i < m; i++) { const s0 = l * i / m, s1 = l * (i + 1) / m, q0 = [a[0] + dx * s0 / l, a[1] + dz * s0 / l], q1 = [a[0] + dx * s1 / l, a[1] + dz * s1 / l], y0 = Yxz(...q0) - 0.3, y1 = Yxz(...q1) - 0.3;
        A('term0').quad([q1[0], 0, q1[1]], [q0[0], 0, q0[1]], [q0[0], y0, q0[1]], [q1[0], y1, q1[1]], nn, [[u + l - s1, 0], [u + l - s0, 0], [u + l - s0, y0], [u + l - s1, y1]], W3); }
      u += l; }
    const R = A('roofSteel'), UV = [[0, 0], [1, 0], [1, 1], [0, 1]], face = (a, b, c, d, col, w) => { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; let nx = e[1] * f[2] - e[2] * f[1], ny = e[2] * f[0] - e[0] * f[2], nz = e[0] * f[1] - e[1] * f[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (nx * w[0] + ny * w[1] + nz * w[2] < 0) R.quad(a, d, c, b, [-nx, -ny, -nz], UV, col); else R.quad(a, b, c, d, [nx, ny, nz], UV, col); };
    const NU = 40, NV = 14, u0 = -L / 2 - 10, u1 = L / 2 + 10, v0 = -Wd / 2 - 22, v1 = Wd / 2 + 8, V = (i, j, dy = 0) => { const su = u0 + (u1 - u0) * i / NU, sv = v0 + (v1 - v0) * j / NV, q = at(su, sv); return [q[0], Y(su, sv) + dy, q[1]]; };
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) face(V(i, j), V(i + 1, j), V(i + 1, j + 1), V(i, j + 1), [0.86, 0.88, 0.9].map(v => v * (i % 2 ? 1 : 0.965)), [0, 1, 0]);
    for (let i = 0; i < NU; i++) for (const [j, w] of [[0, [uz, 0, -ux]], [NV, [-uz, 0, ux]]]) face(V(i, j, -1.6), V(i + 1, j, -1.6), V(i + 1, j), V(i, j), [0.7, 0.72, 0.75], w); // the roof's edge
    for (let j = 0; j < NV; j++) for (const [i, w] of [[0, [-ux, 0, -uz]], [NU, [ux, 0, uz]]]) face(V(i, j, -1.6), V(i, j + 1, -1.6), V(i, j + 1), V(i, j), [0.7, 0.72, 0.75], w);
    for (let su = -L / 2 + 22; su < L / 2 - 10; su += 37) { const q = at(su, -Wd / 2 - 15); A('trim').box(q[0], 0, q[1], 0.9, Y(su, -Wd / 2 - 15) - 0.2, 0.9, HIA.h, [0.93, 0.94, 0.95]); t.col.circle(q[0] + ox, q[1] + oz, 0.55, 20); } // columns under the kerbside canopy
    t.col.poly(p.map(q => [q[0] + ox, q[1] + oz]), 18);
  }

  poiSign(p) {
    if (p.type === 'fuel') { this.fuelStation(p); return; } if (p.type === 'mosque') return; const COL = { school: '#16324f', restaurant: '#7a2a12', cafe: '#5a3a1a', bank: '#0d3b66', grocery: '#1d6b35', clothing: '#3d2a5a', jobs: '#14506b', realty: '#6b4a14', charity: '#1b6b4f', hotel: '#3a2a12', office: '#2a3a4a', trader: '#6b5214', property: '#4a4a4a', petrol: '#7a1420', mall: '#6a1b3d', dealer: '#101820', taxi: '#0f7c7a', hospital: '#b3121f', workshop: '#3a3f46', fuel: '#0e6b4a' };
    const mall = p.type === 'mall', w = mall ? clamp((p.w || 20) * 0.7, 12, 22) : clamp(Math.min(p.w || 8, 4 + p.name.length * 0.36), 3.4, 13), h = w / 4.6, y = mall ? Math.max(5.6, Math.min(5.4 + h / 2, (p.h || 12) - h / 2 - 0.3)) : Math.min(3.1 + h / 2, (p.h || 8) - h / 2);
    if (mall) { const s = Math.sin(p.rot), c = Math.cos(p.rot), C = this.acc('steel', p.x, p.z), G2 = this.acc('glassBlue', p.x, p.z); C.box(p.x + s * 0.4, BASE + 4.3, p.z + c * 0.4, 13, 0.3, 4.2, p.rot); G2.box(p.x + s * 0.4, BASE + 4.48, p.z + c * 0.4, 12.4, 0.06, 3.8, p.rot); for (const e of [-1, 1]) C.box(p.x + s * 2.35 + c * e * 6.3, BASE + 4.3, p.z + c * 2.35 - s * e * 6.3, 0.2, 0.5, 0.2, p.rot); } this.sign(p.name, p.ar, p.x - Math.sin(p.rot) * 1.42, y, p.z - Math.cos(p.rot) * 1.42, p.rot, w, h, COL[p.type] || '#333');
    const B = this.acc('wood', p.x, p.z); B.box(p.x - Math.sin(p.rot) * 1.55, BASE + 1.2, p.z - Math.cos(p.rot) * 1.55, 1.9, 2.4, 0.14, p.rot);
  }
  // forecourt with two islands, four pumps, a lit roof, a kiosk and a price board; p = middle of the plot, rot faces the road
  fuelStation(p) {
    const M = this.mats; if (!M.fuelG) { M.fuelG = std({ color: 0x0f6b4a, roughness: 0.35, metalness: 0.2 }); M.fuelW = std({ color: 0xf4f5f2, roughness: 0.4 }); M.fuelL = std({ color: 0xffffff, emissive: 0xf4f8ff, emissiveIntensity: 0.15, roughness: 0.4 }); M.fuelL.userData.night = 3.2; M.fuelL.userData.base = 0.15; this.nightMats.push(M.fuelL); M.fuelS = std({ color: 0x0b1016, emissive: 0x3d9be0, emissiveIntensity: 0.6, roughness: 0.2 }); M.fuelF = std({ map: rep(T.concrete(), 1 / 4), color: 0xb9bab8, roughness: 0.75 }); M.fuelF.polygonOffset = true; M.fuelF.polygonOffsetFactor = -6; M.fuelF.polygonOffsetUnits = -12; M.fuelB = std({ color: 0x2c3036, roughness: 0.6 }); }
    const c = Math.cos(p.rot), s = Math.sin(p.rot), P = (u, v) => [p.x + u * c + v * s, p.z - u * s + v * c], B = (k, u, y, v, w, h, d, r = 0) => { const q = P(u, v); this.acc(k, p.x, p.z).box(q[0], BASE + y, q[1], w, h, d, p.rot + r); }, flat = (k, u0, v0, u1, v1, y) => { const a = P(u0, v1), b = P(u1, v1), d = P(u1, v0), e = P(u0, v0); this.acc(k, p.x, p.z).quad([a[0], BASE + y, a[1]], [b[0], BASE + y, b[1]], [d[0], BASE + y, d[1]], [e[0], BASE + y, e[1]], [u0, v0], [u1, v0], [u1, v1], [u0, v1]); };
    flat('fuelF', -13, -7.5, 13, 7.5, 0.025); for (const u of [-9.2, 9.2]) flat('fuelF', u - 3.2, 7.4, u + 3.2, 11.2, 0.03); this.fuelPumps ||= [];
    for (const v of [-2.6, 2.6]) { B('fuelB', 0.8, 0.08, v, 9.4, 0.16, 1.1); B('fuelW', 0.8, 0.165, v, 9.3, 0.02, 1); const a = P(-3.6, v), b = P(5.2, v); this.col.fixed.seg(a[0], a[1], b[0], b[1], 0.5, 1.6);
      for (const u of [-1.9, 3.5]) { B('fuelW', u, 0.95, v, 0.95, 1.55, 0.55); B('fuelG', u, 1.86, v, 1, 0.32, 0.6); B('fuelG', u, 0.35, v, 0.97, 0.3, 0.57); for (const e of [-1, 1]) { B('fuelS', u, 1.42, v + e * 0.28, 0.6, 0.3, 0.02); for (const k of [-1, 0, 1]) { B('fuelB', u + k * 0.2, 0.95, v + e * 0.31, 0.1, 0.34, 0.1); B(k ? 'fuelB' : 'fuelG', u + k * 0.2, 1.12, v + e * 0.36, 0.06, 0.08, 0.14); } } const q = P(u, v); this.fuelPumps.push({ x: q[0], z: q[1], poi: p }); }
      for (const u of [-3.4, 5]) { B('fuelW', u, 2.5, v, 0.34, 4.9, 0.34); B('fuelB', u, 0.6, v, 0.4, 0.9, 0.4); } B('fuelB', 0.8, 0.62, v, 0.42, 0.95, 0.42); }
    B('fuelW', 0.8, 5.18, 0, 14.4, 0.5, 11); B('fuelG', 0.8, 5.3, 0, 14.6, 0.42, 11.2); B('fuelL', 0.8, 5.04, 5.62, 14.4, 0.1, 0.06); B('fuelL', 0.8, 5.04, -5.62, 14.4, 0.1, 0.06); for (const u of [-4.2, 0.8, 5.8]) for (const v of [-4.4, 0, 4.4]) B('fuelL', u, 4.91, v, 1.3, 0.05, 0.6);
    { const q = P(0.8, 5.66); this.sign('SIDRA FUEL', 'سدرة للوقود', q[0], BASE + 5.3, q[1], p.rot, 4.6, 0.52, '#0f6b4a'); const e = P(0.8, 0); this.col.fixed.rbox(e[0], e[1], 14.4, 11, p.rot, 0.9, 4.9); }
    B('fuelW', -10.4, 1.6, -5, 4.2, 3.2, 4.4); B('fuelG', -10.4, 3.1, -5, 4.4, 0.4, 4.6); B('glassDark', -10.4, 1.4, -2.78, 3.2, 2, 0.06); B('fuelB', -9.3, 1.1, -2.74, 0.9, 2.1, 0.05); { const q = P(-10.4, -5); this.col.fixed.poly([[-12.5, -7.2], [-8.3, -7.2], [-8.3, -2.8], [-12.5, -2.8]].map(a => P(...a)), 3.4); void q; }
    B('fuelB', 11.4, 0.2, 5.6, 1.5, 0.4, 0.6); B('fuelW', 11.4, 3.1, 5.6, 1.3, 5.8, 0.32); { const q = P(11.4, 5.76), t = T.priceBoard(), f = M.fuelP ||= (() => { const m = std({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.5 }); m.userData.night = 0.9; m.userData.base = 0.2; this.nightMats.push(m); return m; })(); for (const e of [0.175, -0.175]) { const r = P(11.4, 5.6 + e), m = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 3.66), f); m.position.set(r[0], BASE + 4.05, r[1]); m.rotation.y = p.rot + (e < 0 ? Math.PI : 0); this.group.add(m); } this.col.fixed.circle(q[0], q[1], 0.6, 6); }
  }
  sign(en, ar, x, y, z, rot, w, h, bg = '#0f3b5a', fg = '#fff') {
    const tex = T.signTexture(en, ar, bg, fg), mat = std({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.5 }); mat.userData.night = 0.9; mat.userData.base = 0.25; this.nightMats.push(mat);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), [this.mats.darkmetal, this.mats.darkmetal, this.mats.darkmetal, this.mats.darkmetal, mat, this.mats.darkmetal]); m.position.set(x + Math.sin(rot) * 0.1, y, z + Math.cos(rot) * 0.1); m.rotation.y = rot; this.group.add(m); this.signs.push(m); return m;
  }
  buildFar() { // coarse land for the horizon, under the detailed tiles
    const D = this.D, S = 8, pos = [], uv = []; const q = (x0, z0, x1, z1) => { pos.push(x0, 0, z1, x1, 0, z1, x1, 0, z0, x0, 0, z1, x1, 0, z0, x0, 0, z0); for (const [a, b] of [[x0, z1], [x1, z1], [x1, z0], [x0, z1], [x1, z0], [x0, z0]]) uv.push(a, -b); };
    for (let j = 0; j < D.nz; j += S) { let st = -1; for (let i = 0; i <= D.nx + S; i += S) { const l = i < D.nx && this.landBit(Math.min(i + 4, D.nx - 1), Math.min(j + 4, D.nz - 1)); if (l && st < 0) st = i; if (!l && st >= 0) { q(D.x0 + st * 10 - (st ? 0 : 9000), D.z0 + j * 10, D.x0 + i * 10, D.z0 + (j + S) * 10); st = -1; } } }
    q(D.x0 - 9000, D.z0 - 9000, D.x0 + 8000, D.z0); q(D.x0 - 9000, D.z1, D.x1 - 4000, D.z1 + 9000);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, k) => k % 3 === 1 ? 1 : 0), 3));
    const mat = groundMat(std({ map: rep(T.dust(), 1 / 60), color: 0xf2ece0, roughness: 1, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 60 }), 0.45, 0.4); const m = new THREE.Mesh(g, mat); m.position.y = -0.35; m.receiveShadow = true; m.renderOrder = -1; this.group.add(m);
  }
  buildSkyline() { // far silhouettes of every mapped building above 30 m (not the airport's control tower: it is a landmark)
    const sk = this.D.sky.filter(([, x, z]) => Math.hypot(x - HIA_TOWER[0], z - HIA_TOWER[1]) > 15); // Lusail's towers at their real heights far away too
    for (const [x, z, H, kind, w] of LUSAIL) { let k = -1, bd = 25; sk.forEach((e, i) => { const d = Math.hypot(e[1] - x, e[2] - z); if (d < bd) { bd = d; k = i; } }); if (kind === 2) { if (k >= 0) sk.splice(k, 1); } else if (k >= 0) { sk[k][0] = H; sk[k][3] = w; } else sk.push([H, x, z, w, 0.5]); }
    for (const [H, q] of ROSEWOOD) sk.push([H, q.reduce((s, v) => s + v[0], 0) / q.length, q.reduce((s, v) => s + v[1], 0) / q.length, 41, 0.5]);
    const s = this.D.sky = sk, g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); const mat = facadeMat(facade('glass', 2)); mat.userData.night = 1.15; this.nightMats.push(mat);
    const m = this.sky = new THREE.InstancedMesh(g, mat, s.length), q = new THREE.Matrix4(), c = new THREE.Color(); this.skyT = new Map(); s.forEach(([h, x, z, w, v], k) => { q.makeScale(w * 0.86, h, w * 0.86).setPosition(x, 0, z); m.setMatrixAt(k, q); m.setColorAt(k, c.setHSL(0.09 + v * 0.06, 0.1, 0.72 + (k % 7) * 0.04)); const key = this.key(x, z); if (!this.skyT.has(key)) this.skyT.set(key, []); this.skyT.get(key).push(k); }); m.frustumCulled = false; this.group.add(m);
  }
  skyFor(t, show) { const a = this.skyT?.get(t.k); if (!a) return; const q = new THREE.Matrix4(); for (const k of a) { const [h, x, z, w] = this.D.sky[k]; q.makeScale(show ? w * 0.86 : 0, show ? h : 0, show ? w * 0.86 : 0).setPosition(x, show ? 0 : -50, z); this.sky.setMatrixAt(k, q); } this.sky.instanceMatrix.needsUpdate = true; }
  buildWater() {
    const tex = T.waterNormals().clone(); tex.repeat.set(1 / 26, 1 / 26); tex.needsUpdate = true; this.waterTex = [tex];
    this.waterMat = new THREE.MeshPhysicalMaterial({ color: 0x17616f, roughness: 0.09, metalness: 0.05, normalMap: tex, normalScale: new THREE.Vector2(0.42, 0.42), envMapIntensity: 1.25, clearcoat: 0.6, clearcoatRoughness: 0.08, polygonOffset: true, polygonOffsetFactor: 9, polygonOffsetUnits: 180 });
    this.waterMat.onBeforeCompile = s => { s.uniforms.uT = this.uT = { value: 0 }; s.uniforms.uMirror = cityU.uMirror; s.fragmentShader = 'uniform float uT, uMirror;\n' + s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a = 1.0 - uMirror * 0.82;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n vec3 wn2 = texture2D(normalMap, vNormalMapUv * 0.37 + vec2(-uT * 0.011, uT * 0.008)).xyz * 2.0 - 1.0; normal = normalize(normal + (viewMatrix * vec4(wn2.x, 0.0, wn2.y, 0.0)).xyz * 0.22);'); };
    const S = 60000, g = new THREE.PlaneGeometry(S, S).rotateX(-Math.PI / 2), u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, u.getX(k) * S, u.getY(k) * S); const m = new THREE.Mesh(g, this.waterMat); m.position.y = -1.15; m.receiveShadow = true; this.water = m; this.group.add(m);
  }
  addPOI(p) { this.pois.push(p); return p; }
  parkSpots() { const o = [...this.parking]; for (const t of this.tiles.values()) if (t.done && Math.hypot(t.cx - this.focus.x, t.cz - this.focus.z) < 480) o.push(...t.park); return o; }

  update(dt, env) {
    this.time += dt; const F = this.G.mode === 'inside' && this.G.interiors.outside || this.G.focus; /* keep the streets outside while inside a building */ this.focus = { x: F.x, z: F.z }; this.loadT -= dt; if (this.loadT <= 0) { this.loadT = 0.4; this.stream(); }
    this.work(this.G.running ? 5 : 9); if (this.waterTex) this.waterTex[0].offset.set(this.time * 0.006, this.time * 0.004); if (this.uT) this.uT.value = this.time;
    for (const m of this.nightMats) m.emissiveIntensity = (m.userData.base || 0) + env.night * m.userData.night;
    const c = this.G.camera.position; for (const t of this.tiles.values()) if (t.done) { const d = Math.max(0, Math.hypot(t.cx - c.x, t.cz - c.z) - 200); t.detail.visible = d < (this.detailD || 170); t.props && t.props.lod(d); }
    for (const s of this.signs) s.visible = Math.abs(s.position.x - c.x) < 600 && Math.abs(s.position.z - c.z) < 600;
    TileProps.update(this, dt, env);
  }
}

const M2 = (W, mat) => W.mats[mat].userData.bay;
// 1 m map of what stands where in a tile: 1 = building, 2 = road
function occupancy(d, pts) {
  const c = document.createElement('canvas'); c.width = c.height = 400; const x = c.getContext('2d', { willReadFrequently: true }); x.translate(200, 200); x.fillStyle = '#000'; x.fillRect(-200, -200, 400, 400); x.lineCap = x.lineJoin = 'round';
  const path = p => { x.beginPath(); p.forEach((q, k) => k ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); };
  for (const e of d.e || []) { x.strokeStyle = '#00ff00'; x.lineWidth = e[4] / 10 + 0.8; path(pts(e, 7)); x.stroke(); } for (const b of d.b || []) { x.fillStyle = '#ff0000'; path(pts(b, 3)); x.closePath(); x.fill(); }
  const a = x.getImageData(0, 0, 400, 400).data; return (px, pz, kind) => { const i = Math.round(px + 200), j = Math.round(pz + 200); if (i < 0 || j < 0 || i > 399 || j > 399) return 0; const k = (j * 400 + i) * 4; return kind ? a[k + kind - 1] > 120 : a[k] > 120 ? 1 : a[k + 1] > 120 ? 2 : 0; };
}

// ---------------------------------------------------------------- geometry helpers (tile space)
function bounds(p) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of p) { if (q[0] < a) a = q[0]; if (q[1] < b) b = q[1]; if (q[0] > c) c = q[0]; if (q[1] > d) d = q[1]; } return [a, b, c, d]; }
function inPoly(p, x, z) { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) r = !r; } return r; }
const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
function tri(p, f) { const v = p.map(q => new THREE.Vector2(q[0], q[1])); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v, [])) f(p[a], p[b], p[c]); }
function normals(p) { const n = []; for (let k = 0; k < p.length; k++) { const a = p[Math.max(0, k - 1)], b = p[Math.min(p.length - 1, k + 1)], c = p[k]; let d1 = [c[0] - a[0], c[1] - a[1]], d2 = [b[0] - c[0], b[1] - c[1]]; const l1 = Math.hypot(...d1), l2 = Math.hypot(...d2); if (l1 < 1e-4) d1 = d2; if (l2 < 1e-4) d2 = d1; const m1 = Math.hypot(...d1) || 1, m2 = Math.hypot(...d2) || 1, x = d1[0] / m1 + d2[0] / m2, z = d1[1] / m1 + d2[1] / m2, l = Math.hypot(x, z) || 1, tx = x / l, tz = z / l, cs = Math.max(0.5, tx * d1[0] / m1 + tz * d1[1] / m1); n.push([-tz / cs, tx / cs]); } return n; } // right-hand side of travel
function strip(A, p, o0, o1, y, col, vs = 0, along = false) { // ribbon between two offsets from a polyline; planar uv unless vs is given
  if (o0 > o1) [o0, o1] = [o1, o0]; const n = normals(p); let s = 0; for (let k = 1; k < p.length; k++) { const a = p[k - 1], b = p[k], na = n[k - 1], nb = n[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]), q = [[a[0] + na[0] * o0, y, a[1] + na[1] * o0], [a[0] + na[0] * o1, y, a[1] + na[1] * o1], [b[0] + nb[0] * o1, y, b[1] + nb[1] * o1], [b[0] + nb[0] * o0, y, b[1] + nb[1] * o0]]; const uv = along ? [[s, 0], [s, 1], [s + l, 1], [s + l, 0]] : vs ? [[0, s * vs], [1, s * vs], [1, (s + l) * vs], [0, (s + l) * vs]] : q.map(v => [v[0], -v[2]]); A.quad(q[0], q[1], q[2], q[3], [0, 1, 0], uv, col); s += l; }
}
function wall(A, p, o, y0, y1, col, side) { const n = normals(p); let s = 0; for (let k = 1; k < p.length; k++) { const a = [p[k - 1][0] + n[k - 1][0] * o, p[k - 1][1] + n[k - 1][1] * o], b = [p[k][0] + n[k][0] * o, p[k][1] + n[k][1] * o], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, N = [-(b[1] - a[1]) / l * side, 0, (b[0] - a[0]) / l * side], [c, d] = side > 0 ? [a, b] : [b, a]; A.quad([c[0], y0, c[1]], [d[0], y0, d[1]], [d[0], y1, d[1]], [c[0], y1, c[1]], N, [[s, 0], [s + l, 0], [s + l, y1 - y0], [s, y1 - y0]], col); s += l; } }
function ring(A, p, y0, y1, col) { for (let k = 0; k < p.length; k++) { const a = p[k], c = p[(k + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; A.quad([c[0], y0, c[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [c[0], y1, c[1]], [(c[1] - a[1]) / l, 0, -(c[0] - a[0]) / l], [[0, 0], [l, 0], [l, 1], [0, 1]], col); } }
function band(A, p, y, h, o, col) { for (let k = 0; k < p.length; k++) { const a = p[k], c = p[(k + 1) % p.length], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz); if (l < 1) continue; const nx = dz / l * o, nz = -dx / l * o, a2 = [a[0] + nx - dx / l * o, a[1] + nz - dz / l * o], c2 = [c[0] + nx + dx / l * o, c[1] + nz + dz / l * o], N = [dz / l, 0, -dx / l], U = [[0, 0], [l, 0], [l, 1], [0, 1]]; A.quad([c2[0], y, c2[1]], [a2[0], y, a2[1]], [a2[0], y + h, a2[1]], [c2[0], y + h, c2[1]], N, U, col); A.quad([a2[0], y + h, a2[1]], [a[0], y + h, a[1]], [c[0], y + h, c[1]], [c2[0], y + h, c2[1]], [0, 1, 0], U, col); A.quad([c2[0], y, c2[1]], [c[0], y, c[1]], [a[0], y, a[1]], [a2[0], y, a2[1]], [0, -1, 0], U, col); } }
function cyl(A, x, y, z, r0, r1, h, col, n = 10) { for (let k = 0; k < n; k++) { const a = k / n * 6.2832, b = (k + 1) / n * 6.2832, m = (a + b) / 2, P = (q, r, yy) => [x + Math.cos(q) * r, yy, z + Math.sin(q) * r]; { const V = (q, r, yy) => A.v(x + Math.cos(q) * r, yy, z + Math.sin(q) * r, Math.cos(q), 0, Math.sin(q), 0, 0, col); V(b, r0, y); V(a, r0, y); V(a, r1, y + h); V(b, r0, y); V(a, r1, y + h); V(b, r1, y + h); } void m; A.flatTri([x, z], [x + Math.cos(a) * r1, z + Math.sin(a) * r1], [x + Math.cos(b) * r1, z + Math.sin(b) * r1], y + h, col); } }
function dome(A, x, y, z, r, col) { cyl(A, x, y, z, r * 1.02, r * 1.02, r * 0.3, [0.95, 0.91, 0.82], 18); const y0 = y + r * 0.3; for (let j = 0; j < 7; j++) for (let k = 0; k < 18; k++) { const P = (u, v) => { const t = u / 7 * 1.5708, f = v / 18 * 6.2832, b = 1 + 0.06 * Math.sin(t * 2); return [Math.cos(f) * Math.cos(t) * b, Math.sin(t) * 1.08, Math.sin(f) * Math.cos(t) * b]; }, q = [P(j, k + 1), P(j, k), P(j + 1, k), P(j + 1, k + 1)], w = [0, 1, 2, 0, 2, 3]; for (const i of w) { const v = q[i], l = Math.hypot(...v) || 1; A.v(x + v[0] * r, y0 + v[1] * r, z + v[2] * r, v[0] / l, v[1] / l, v[2] / l, 0, 0, col); } } cyl(A, x, y0 + r * 1.05, z, 0.12, 0.05, 1.6, [0.85, 0.66, 0.25], 5); }
function at(p, s, d) { d = clamp(d, 0, s[s.length - 1]); let k = 1; while (k < s.length - 1 && s[k] < d) k++; const l = s[k] - s[k - 1] || 1, t = (d - s[k - 1]) / l, a = p[k - 1], b = p[k]; return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l }; }
function cut(p, s, a, b) { const o = [], A = at(p, s, a), B = at(p, s, b); o.push([A.x, A.z]); for (let k = 1; k < p.length - 1; k++) if (s[k] > a + 0.1 && s[k] < b - 0.1) o.push(p[k]); o.push([B.x, B.z]); return o; }
function cross(A, q, w, d, y, col) { const rx = -q.dz, rz = q.dx, P = (a, b) => [q.x + rx * a * w / 2 + q.dx * b * d / 2, y, q.z + rz * a * w / 2 + q.dz * b * d / 2]; A.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), [0, 1, 0], [[0, 0], [w / 1.2, 0], [w / 1.2, 1], [0, 1]], col); }
