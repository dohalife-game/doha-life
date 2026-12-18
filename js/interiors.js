// Enterable interiors: shops, restaurants, cafés, banks, mosques, homes, hotel, offices, mall, showroom, hospital
import * as THREE from 'three';
import { GeoAccum, Colliders } from './geo.js';
import * as T from './textures.js';
import { Character, randomLook } from './character.js';
import { Vehicle, CATALOG, PAINTS, catalog, RIMS, RIMCOL, CABIN } from './vehicles.js';
import { FOOD, GOODS, OUTFITS } from './economy.js';
import { fmtQAR, mulberry32 } from './util.js';
import { SKIN } from './character.js';
import { decorate } from './decor.js';
import { roomSize, buildMosque, buildMall, buildMarket } from './bigplaces.js';

const std = o => new THREE.MeshStandardMaterial(o);
function rep(tex, s) { const t = tex.clone(); t.repeat.set(s, s); t.needsUpdate = true; return t; }

// Every place has its own look, chosen from its name: walls, floor, wood, seats, pattern band, metal and light colour,
// and (for cafés, restaurants, banks, offices and hotels) one of three furniture layouts. Two cafés never look the same.
const STYLES = [
  { wall: 0xf1ebe0, tile: ['tiles', 0xffffff], wood: ['wood', 0xffffff], marble: 0xffffff, cush: [0x7a1d2a, 0x1f3d5c], pat: ['#b8913f', '#f1e9d8'], acc: 0xd2a246, lamp: 0xffe6c0, glow: 0xfff1d6, cream: 0xe9dcc3, feat: 0xcdb48a }, // classic
  { wall: 0xe4eff1, tile: ['slabs', 0xdde8ee], wood: ['planks', 0xeae2d2], marble: 0xe8f0f4, cush: [0x2a7f8a, 0xe2d2b0], pat: ['#2a7f8a', '#f4f8f8'], acc: 0xc9ced3, lamp: 0xf2f6ff, glow: 0xf4f8ff, cream: 0xd8e6ea, feat: 0x7fb3bd }, // sea breeze
  { wall: 0xf0dcc0, tile: ['tiles', 0xf2d6b0], wood: ['wood', 0xc89a6a], marble: 0xf3e2c8, cush: [0xb5562f, 0x6b7a3a], pat: ['#a4542e', '#f5e6cc'], acc: 0xc07a3a, lamp: 0xffd9a8, glow: 0xffe2b8, cream: 0xe4c9a0, feat: 0xd9a066 }, // desert sand
  { wall: 0xebefe4, tile: ['slabs', 0xd6e2d2], wood: ['wood', 0x9a7050], marble: 0xe2ece0, cush: [0x1f5a3a, 0xc9a24a], pat: ['#1f5a3a', '#efe9d6'], acc: 0xc9a24a, lamp: 0xffeccc, glow: 0xfff0d0, cream: 0xd6dcc4, feat: 0x6f9a7a }, // emerald
  { wall: 0xe6e6e8, tile: ['slabs', 0xc4c4c8], wood: ['planks', 0xa8a4a0], marble: 0xf2f2f2, cush: [0x3a3f47, 0xe0a030], pat: ['#5a5f68', '#f0f0f0'], acc: 0xb8bec4, lamp: 0xf6f6ff, glow: 0xf8f8ff, cream: 0xd6d6d6, feat: 0x8a9098 }, // modern grey
  { wall: 0xf4e2dc, tile: ['tiles', 0xf0d6ce], wood: ['wood', 0xb08068], marble: 0xf6e8e4, cush: [0x8a3a4a, 0xd8b4a0], pat: ['#9a4a5a', '#f8ece8'], acc: 0xd8a080, lamp: 0xffe2d2, glow: 0xffe8dc, cream: 0xead0c6, feat: 0xd49a9a }, // rose
  { wall: 0xe8e6f0, tile: ['tiles', 0xd6daea], wood: ['wood', 0x6a5040], marble: 0xeeeef6, cush: [0x1d2f5c, 0xb8913f], pat: ['#1d2f5c', '#ede6d6'], acc: 0xd2a246, lamp: 0xfff0dc, glow: 0xfff4e4, cream: 0xd4d4e2, feat: 0x3c4f7c }, // royal navy
  { wall: 0xefecd6, tile: ['slabs', 0xe2dcc0], wood: ['planks', 0xd8c49a], marble: 0xeeead6, cush: [0x6b7a3a, 0x7a4a2a], pat: ['#6b7a3a', '#f2eedc'], acc: 0xa88a50, lamp: 0xffe8c4, glow: 0xffeccc, cream: 0xdcd4b2, feat: 0x9aa060 }, // olive grove
  { wall: 0xf6e4d0, tile: ['slabs', 0xe6bc9c], wood: ['wood', 0xa86848], marble: 0xf0dcc8, cush: [0x9a4a24, 0x2d5a64], pat: ['#9a4a24', '#f5e3cf'], acc: 0xc07a3a, lamp: 0xffdcb0, glow: 0xffe0b8, cream: 0xe4c2a2, feat: 0xc4704a }, // terracotta
  { wall: 0xdcd6cc, tile: ['tiles', 0xa4a4ae], wood: ['wood', 0x5a4030], marble: 0xd8d2c8, cush: [0x2a2a30, 0xa01c2c], pat: ['#2a2a30', '#d8cfbc'], acc: 0xd2a246, lamp: 0xffe2b8, glow: 0xffe6c0, cream: 0xc6baa6, feat: 0x3a3a44 }, // midnight
];
const RESTYLE = new Set(['plaster', 'wood', 'tile', 'marble', 'cushion', 'cushion2', 'pattern', 'gold', 'cream', 'light']);
export function styleOf(poi) { let h = 7; for (const c of String(poi.id ?? poi.name)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }

const SIZES = { school: [60, 48, 4.6], grocery: [16, 12, 4], petrol: [12, 10, 3.6], cafe: [14, 11, 4], restaurant: [20, 15, 4.5], bank: [18, 14, 4.5], clothing: [18, 14, 4.5], jobs: [18, 14, 4.2], realty: [16, 12, 4.2], charity: [18, 14, 4.2], hotel: [26, 20, 7], office: [20, 16, 4], mall: [44, 32, 9], dealer: [36, 24, 8], workshop: [22, 17, 5.4], hospital: [22, 16, 4.5], mosque: [28, 24, 8.5], property: [12, 10, 3], trader: [14, 11, 4] };

export class Interiors {
  constructor(G) {
    this.G = G; this.group = null; this.col = new Colliders(8); this.spots = []; this.ceiling = 4; this.poi = null; this.outside = null;
    this.mats = {
      plaster: std({ color: 0xf1ebe0, roughness: 0.9 }), wood: std({ map: rep(T.wood(), 0.5), roughness: 0.6 }),
      tile: std({ map: rep(T.tiles(), 0.5), roughness: 0.25 }), marble: std({ map: rep(T.plaza(), 0.35), roughness: 0.15 }),
      carpet: std({ map: rep(T.carpet(), 0.12), roughness: 1 }), pattern: std({ map: rep(T.islamicPattern('#b8913f', '#f1e9d8', 'p2'), 0.5), roughness: 0.6 }),
      gold: std({ color: 0xd2a246, metalness: 1, roughness: 0.3 }), dark: std({ color: 0x23262b, roughness: 0.5 }), metal: std({ color: 0xaab0b6, metalness: 0.8, roughness: 0.3 }),
      glass: std({ color: 0x9fc4d6, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.35 }),
      light: std({ color: 0xffffff, emissive: 0xfff1d6, emissiveIntensity: 2 }), red: std({ color: 0x8a1c24, roughness: 0.9 }), green: std({ color: 0x2f6b3a, roughness: 0.8 }),
      cushion: std({ color: 0x7a1d2a, roughness: 0.95 }), cushion2: std({ color: 0x1f3d5c, roughness: 0.95 }), cream: std({ color: 0xe9dcc3, roughness: 0.9 }), white: std({ color: 0xffffff, roughness: 0.6 }),
      screen: std({ color: 0x0a0a0a, emissive: 0x2a5a8a, emissiveIntensity: 0.6, roughness: 0.2 }), plant: std({ color: 0x3f7a30, roughness: 0.9, flatShading: true }),
    };
    this.prod = ['#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#2980b9', '#8e44ad', '#ecf0f1', '#d35400', '#16a085'].map(c => std({ color: c, roughness: 0.6 }));
  }
  floorAt() { return 0; }
  styleMats(i) { // the materials of one look; '~i' is added to the names
    const M = this.mats, V = STYLES[i], k = '~' + i; if (M['plaster' + k]) return k;
    M['plaster' + k] = std({ color: V.wall, roughness: 0.9 }); M['wood' + k] = std({ map: rep(T[V.wood[0]](), 0.5), color: V.wood[1], roughness: 0.6 }); M['tile' + k] = std({ map: rep(T[V.tile[0]](), 0.5), color: V.tile[1], roughness: 0.25 });
    M['marble' + k] = std({ map: rep(T.plaza(), 0.35), color: V.marble, roughness: 0.15 }); M['cushion' + k] = std({ color: V.cush[0], roughness: 0.95 }); M['cushion2' + k] = std({ color: V.cush[1], roughness: 0.95 });
    M['pattern' + k] = std({ map: rep(T.islamicPattern(V.pat[0], V.pat[1], 'st' + i), 0.5), roughness: 0.6 }); M['gold' + k] = std({ color: V.acc, metalness: 1, roughness: 0.3 }); M['cream' + k] = std({ color: V.cream, roughness: 0.9 });
    M['light' + k] = std({ color: 0xffffff, emissive: V.glow, emissiveIntensity: 2 }); M['feat' + k] = std({ color: V.feat, roughness: 0.85 }); return k;
  }

  canEnter(poi) { return !!SIZES[poi.type] || poi.type === 'garage'; }
  clear() { this.G.crowd?.clear(); if (this.group) { this.G.scene.remove(this.group); this.group.traverse(o => { if (o.geometry && !o.userData.keepGeo) o.geometry.dispose(); o.skeleton?.dispose(); }); } this.group = null; this.spots = []; this.col.clear(); this.G.cars.lift = null; this.G.school?.clear(); this.G.hospital?.clear(); }
  // the place other players share: in a home it also names the owner, so two owners of one address never meet inside
  key() {
    const p = this.poi, u = p?.type === 'garage' ? 'g' : ''; if (!p || this.G.mode !== 'inside') return null; if (p.type !== 'property' && !u) return p.id;
    const g = this.G.homes.guest, me = this.G.net?.me; return g ? `${p.id}#${g.owner}${u}` : me && this.G.state.properties.includes(p.id) ? `${p.id}#${me.id}${u}` : p.id;
  }

  enter(poi, guest) { // guest: whose home it is, when you visit another player
    const G = this.G, P = G.player;
    if (!this.canEnter(poi)) return false;
    G.ui.fade(() => {
      this.outside = { x: poi.x + Math.sin(poi.rot) * 1.5, z: poi.z + Math.cos(poi.rot) * 1.5, yaw: poi.rot };
      const home = poi.type === 'property', gar = poi.type === 'garage'; G.cart?.drop(true); if (this.group) { G.homes.leave(); this.clear(); } G.homes.guest = (home || gar) && guest || null; this.poi = poi; this.spots = []; this.col.clear(); if (home) G.homes.build(this, poi); else if (gar) G.cars.buildGarage(this, poi); else this.build(poi);
      G.mode = 'inside'; G.world.group.visible = false; G.vehicles.group.visible = false; G.deeds.group.visible = false;
      const [w, d] = home ? G.homes.size(poi) : gar ? G.cars.size(poi) : this.size(poi), gx = gar ? w / 2 - 1.3 : 0;
      P.teleport(gx, 0, gar ? 3.4 : d / 2 - 1.6, gar ? -2.2 : Math.PI); P.state = 'foot';
      G.cam.yaw = gar ? -2.2 : Math.PI; G.cam.pitch = 0.12;
      G.missions.onEvent('enter:' + poi.type);
      G.ui.toast(`${poi.name}${poi.ar ? ' · ' + poi.ar : ''}`, 2.5);
      G.audio.door();
    });
    return true;
  }
  exit(then) {
    const G = this.G, P = G.player;
    G.ui.fade(() => {
      if (!this.poi) return; G.homes.leave(); if (P.state === 'sit') P.state = 'foot';
      this.clear();
      G.mode = 'outside'; G.world.group.visible = true; G.vehicles.group.visible = true; G.deeds.group.visible = true;
      const o = this.outside; P.teleport(o.x, G.world.heightAt(o.x, o.z), o.z, o.yaw); G.cam.yaw = o.yaw;
      this.poi = null; G.audio.door();
      if (then) setTimeout(then, 60);
    });
  }

  build(poi) {
    const G = this.G, M = this.mats, type = poi.type;
    const [w, d, h] = this.size(poi); this.ceiling = h; this.lay = {}; this.pillars = []; this.staff = []; const big = type === 'mosque' || type === 'mall';
    const g = new THREE.Group(); this.group = g; G.scene.add(g);
    this.spots = []; this.col.clear();
    const bins = new Map();
    const sid = type === 'school' || type === 'hospital' ? -1 : styleOf(poi), V = sid < 0 ? null : STYLES[sid % STYLES.length], sk = V ? this.styleMats(sid % STYLES.length) : '', lay = sid < 0 ? 0 : (sid >>> 5) % 3; this.variant = lay; this.tablesAt = []; const seatsAt = [];
    const A = key => { if (sk && RESTYLE.has(key)) key += sk; if (!bins.has(key)) bins.set(key, new GeoAccum()); return bins.get(key); };
    const rng = mulberry32(poi.x * 7 + poi.z * 3 | 0);
    // floor / walls / ceiling
    const alt = sid >= 0 && (sid >>> 3) % 3 === 0, floorMat = type === 'mosque' ? 'carpet' : ['hotel', 'mall', 'bank', 'dealer', 'realty'].includes(type) ? (alt ? 'tile' : 'marble') : ['restaurant', 'cafe', 'office', 'trader'].includes(type) ? (alt ? 'tile' : 'wood') : alt ? 'marble' : 'tile';
    A(floorMat).flat(-w / 2, -d / 2, w / 2, d / 2, 0, 1);
    const wallH = h;
    const W = A('plaster');
    W.quad([-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, wallH, -d / 2], [-w / 2, wallH, -d / 2]); // back (faces +z)
    W.quad([w / 2, 0, d / 2], [-w / 2, 0, d / 2], [-w / 2, wallH, d / 2], [w / 2, wallH, d / 2]); // front (faces -z)
    W.quad([-w / 2, 0, d / 2], [-w / 2, 0, -d / 2], [-w / 2, wallH, -d / 2], [-w / 2, wallH, d / 2]); // left faces +x
    W.quad([w / 2, 0, -d / 2], [w / 2, 0, d / 2], [w / 2, wallH, d / 2], [w / 2, wallH, -d / 2]); // right faces -x
    if (sk && !big) A('feat' + sk).quad([-w / 2, 0, -d / 2 + 0.012], [w / 2, 0, -d / 2 + 0.012], [w / 2, wallH, -d / 2 + 0.012], [-w / 2, wallH, -d / 2 + 0.012]); // the back wall in this place's own colour
    // ceiling (faces down)
    const C = A('ceil'); M.ceil ||= M.plaster; if (!big) C.quad([-w / 2, h - 0.01, -d / 2], [w / 2, h - 0.01, -d / 2], [w / 2, h - 0.01, d / 2], [-w / 2, h - 0.01, d / 2]);
    // decorative pattern band & skirting
    const band = A(type === 'mall' || type === 'school' || type === 'hospital' ? 'plaster' : 'pattern');
    band.quad([-w / 2, 2.6, -d / 2 + 0.02], [w / 2, 2.6, -d / 2 + 0.02], [w / 2, 3.0, -d / 2 + 0.02], [-w / 2, 3.0, -d / 2 + 0.02], [0, 0], [w / 2, 0], [w / 2, 0.2], [0, 0.2]);
    band.quad([-w / 2 + 0.02, 2.6, d / 2], [-w / 2 + 0.02, 2.6, -d / 2], [-w / 2 + 0.02, 3.0, -d / 2], [-w / 2 + 0.02, 3.0, d / 2], [0, 0], [d / 2, 0], [d / 2, 0.2], [0, 0.2]);
    band.quad([w / 2 - 0.02, 2.6, -d / 2], [w / 2 - 0.02, 2.6, d / 2], [w / 2 - 0.02, 3.0, d / 2], [w / 2 - 0.02, 3.0, -d / 2], [0, 0], [d / 2, 0], [d / 2, 0.2], [0, 0.2]);
    if (!big) { A('dark').box(0, 1.25, d / 2 - 0.05, 2.2, 2.5, 0.1); A('gold').box(0.8, 1.2, d / 2 - 0.12, 0.05, 0.3, 0.05); } // door
    // ceiling lights
    if (!big) for (let x = -w / 2 + 3; x < w / 2 - 1; x += 4) for (let z = -d / 2 + 3; z < d / 2 - 1; z += 4) A('light').box(x, h - 0.03, z, 0.9, 0.04, 0.9);
    // walls collision
    this.col.box(-w / 2 - 1, -d / 2 - 1, w / 2 + 1, -d / 2, 10); this.col.box(-w / 2 - 1, d / 2, w / 2 + 1, d / 2 + 1, 10);
    this.col.box(-w / 2 - 1, -d / 2, -w / 2, d / 2, 10); this.col.box(w / 2, -d / 2, w / 2 + 1, d / 2, 10);
    // lights
    const amb = new THREE.HemisphereLight(0xfff4e0, 0x6a5a48, 1.1); g.add(amb);
    const pl1 = new THREE.PointLight(V ? V.lamp : 0xffe6c0, 40, Math.max(w, d) * 1.2, 1.4); pl1.position.set(0, h - 0.5, -d / 4); g.add(pl1);
    const pl2 = new THREE.PointLight(V ? V.lamp : 0xffe6c0, 30, Math.max(w, d), 1.4); pl2.position.set(0, h - 0.5, d / 4); g.add(pl2);
    // exit spot
    this.spot(0, d / 2 - 0.9, 1.6, 'Exit to the street', () => G.cart.leave(() => this.exit()));
    // ---- per type content ----
    const counter = (x, z, len, rot = 0) => { A('wood').box(x, 0.5, z, len, 1.0, 0.8, rot); A('marble').box(x, 1.02, z, len + 0.1, 0.05, 0.9, rot); this.col.rbox(x, z, len, 0.8, rot, 1.1); };
    const staff = (x, z, yaw, kind) => { const c = new Character(randomLook(rng, kind)); c.root.position.set(x, 0, z); c.root.rotation.y = yaw; c.update(0.1, { mode: 'move', speed: 0 }); g.add(c.root); this.staff = this.staff || []; this.staff.push(c); return c; };
    this.staff = [];
    const table = (x, z, r = 0.6, chairs = 4) => {
      A('wood').place(new THREE.CylinderGeometry(r, r, 0.05, 20), x, 0.75, z); A('dark').place(new THREE.CylinderGeometry(0.06, 0.08, 0.75, 8), x, 0.37, z);
      for (let k = 0; k < chairs; k++) { const a = k / chairs * Math.PI * 2, cx = x + Math.cos(a) * (r + 0.45), cz = z + Math.sin(a) * (r + 0.45); A('wood').box(cx, 0.45, cz, 0.45, 0.06, 0.45, -a); A('wood').box(cx + Math.cos(a) * 0.2, 0.75, cz + Math.sin(a) * 0.2, 0.45, 0.6, 0.05, -a + Math.PI / 2); for (const s of [-1, 1]) A('dark').box(cx, 0.22, cz, 0.04, 0.45, 0.04); }
      this.col.circle(x, z, r + 0.3, 1); this.tablesAt.push([x, z]);
    };
    const shelf = (x, z, len, rot = 0) => {
      A('metal').box(x, 1.0, z, len, 2.0, 0.5, rot);
      for (let lvl = 0; lvl < 4; lvl++) for (let k = 0; k < len / 0.3 - 1; k++) {
        const o = -len / 2 + 0.3 + k * 0.3, c = Math.cos(rot), s = Math.sin(rot);
        const px = x + o * c, pz = z - o * s;
        A('prod' + Math.floor(rng() * this.prod.length)).box(px + s * 0.27, 0.25 + lvl * 0.48, pz + c * 0.27, 0.22, 0.3 + rng() * 0.1, 0.12, rot);
        A('prod' + Math.floor(rng() * this.prod.length)).box(px - s * 0.27, 0.25 + lvl * 0.48, pz - c * 0.27, 0.22, 0.3 + rng() * 0.1, 0.12, rot);
      }
      this.col.rbox(x, z, len, 0.9, rot, 2);
    };
    const plant = (x, z) => { A('dark').place(new THREE.CylinderGeometry(0.3, 0.22, 0.5, 10), x, 0.25, z); A('plant').place(new THREE.IcosahedronGeometry(0.55, 1), x, 1.0, z, 0, 1, 1.3, 1); this.col.circle(x, z, 0.35, 1.5); };
    const majlis = (x0, z0, x1, z1) => { // floor cushions along a wall segment
      const len = Math.hypot(x1 - x0, z1 - z0), rot = Math.atan2(-(z1 - z0), x1 - x0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      A('cushion').box(cx, 0.2, cz, len, 0.4, 0.9, rot); A('cushion2').box(cx, 0.55, cz, len, 0.5, 0.25, rot);
      this.col.rbox(cx, cz, len, 0.9, rot, 0.6);
    };
    const S = this.G.state;
    const ctx = () => ({ A, w, d, h, staff, plant, table, counter, shelf, majlis, menuFor, foodItems, rng });
    const menuFor = (title, items) => () => this.G.ui.menu({ title, items: typeof items === 'function' ? items() : items });
    const foodItems = ids => ids.map(id => ({ label: `${FOOD[id].icon} ${FOOD[id].name}`, sub: fmtQAR(FOOD[id].price), action: () => this.buyFood(id, poi) }));
    switch (type) {
      case 'grocery': buildMarket(this, poi, ctx(), { x0: -w / 2, z0: -d / 2, x1: w / 2, z1: d / 2, door: 0, room: true, tills: 3 }); break;
      case 'petrol': case 'trader': {
        for (let k = 0; k < 3; k++) shelf(-w / 2 + 3 + k * 3.2, -1, 7, Math.PI / 2);
        counter(w / 2 - 3, d / 2 - 4, 3, Math.PI / 2); staff(w / 2 - 2, d / 2 - 4, -Math.PI / 2, 'casual');
        A('glass').box(0, 1.1, -d / 2 + 0.5, w - 2, 2.2, 0.8);
        if (type === 'trader') {
          for (let k = 0; k < 6; k++) { A('cream').place(new THREE.CylinderGeometry(0.35, 0.42, 0.8, 10), -4 + k * 1.4, 0.4, d / 2 - 3); A('prod' + (k % 4 + 1)).place(new THREE.SphereGeometry(0.34, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), -4 + k * 1.4, 0.8, d / 2 - 3); }
          this.col.box(-4.6, d / 2 - 3.5, 3.6, d / 2 - 2.5, 1);
          this.spot(w / 2 - 4, d / 2 - 4, 2.2, 'Trade goods', () => this.tradeMenu(poi));
        } else this.spot(w / 2 - 4, d / 2 - 4, 2.2, 'Buy food & drinks', menuFor('🛒 ' + poi.name, () => foodItems(['water', 'dates', 'sandwich', 'juice', 'iftarbox', 'khubz', 'chocolate', 'laban'])));
        if (type === 'petrol') this.spot(-w / 2 + 2, d / 2 - 2, 2, 'Car repairs and insurance', () => G.cars.workshop(poi));
        break;
      }
      case 'cafe': case 'restaurant': {
        const cafe = type === 'cafe', sit = (x, z, yaw, px, pz, ax, t) => seatsAt.push({ x, z, yaw, p: [px, pz], ax, t });
        const round = (x, z) => { table(x, z, 0.55, 4); const sd = Math.sign(x) || 1; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a)), sx = x + c, sz = z + s; sit(sx, sz, Math.atan2(-c, -s), c ? sx : sx + sd * 0.6, c ? sz + 0.55 : sz, c ? x + c * 1.7 : x + sd * 1.7, x * 9 + z); } };
        const booth = (s, z) => { const x = s * (w / 2 - 0.7); A('wood').box(x, 0.74, z, 1.2, 0.05, 0.8); A('dark').box(x, 0.37, z, 0.1, 0.72, 0.1); for (const t of [-1, 1]) { A('wood').box(x, 0.2, z + t * 0.72, 1.2, 0.4, 0.46); A('cushion').box(x, 0.46, z + t * 0.72, 1.2, 0.12, 0.48); A('cushion').box(x, 0.86, z + t * 1.0, 1.2, 0.82, 0.12); for (const o of [-0.3, 0.3]) sit(x + o, z + t * 0.72, t < 0 ? 0 : Math.PI, s * (w / 2 - 1.55), z + t * 0.72, s * (w / 2 - 1.75), x * 9 + z); }
          this.col.box(x - 0.6, z - 1.08, x + 0.6, z + 1.08, 1.3); this.tablesAt.push([x, z]); };
        const long = (x, z0, z1) => { const L = z1 - z0, z = (z0 + z1) / 2, n = Math.floor((L - 0.2) / 0.8); A('wood').box(x, 0.76, z, 1.0, 0.06, L); for (const zz of [z0 + 0.3, z1 - 0.3]) for (const t of [-1, 1]) A('dark').box(x + t * 0.4, 0.37, zz, 0.06, 0.74, 0.06);
          for (let k = 0; k < n; k++) for (const t of [-1, 1]) { const sz = z0 + 0.5 + k * 0.8; A('cushion2').place(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 12), x + t * 0.85, 0.47, sz); A('metal').place(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 6), x + t * 0.85, 0.22, sz); sit(x + t * 0.85, sz, t < 0 ? Math.PI / 2 : -Math.PI / 2, x + t * 1.35, sz, x + t * 1.6, x * 9 + Math.floor(k / 2)); }
          this.col.box(x - 1.05, z0, x + 1.05, z1, 1); this.tablesAt.push([x, z0 + L * 0.25], [x, z1 - L * 0.25]); };
        if (lay === 1) { for (const s of [-1, 1]) for (let z = -d / 2 + 1.25; z + 1.08 < d / 2 - 5.4; z += 2.3) booth(s, z); for (let k = 0; k < (cafe ? 2 : 4); k++) round(k % 2 ? 1.9 : -1.9, -d / 2 + 3.2 + Math.floor(k / 2) * 3.6); } // booths along the walls
        else if (lay === 2) { const n = cafe ? 2 : 3, gap = cafe ? 6 : 5.5; for (let k = 0; k < n; k++) long((k - (n - 1) / 2) * gap, -d / 2 + 1.5, d / 2 - 5.9); // long family tables, and a bar along the window
          const x0 = 2.8, x1 = w / 2 - 1.2; if (x1 - x0 > 1.5) { A('wood').box((x0 + x1) / 2, 1.05, d / 2 - 0.35, x1 - x0, 0.05, 0.45); A('dark').box((x0 + x1) / 2, 0.52, d / 2 - 0.2, x1 - x0, 1.04, 0.06); this.col.box(x0, d / 2 - 0.6, x1, d / 2, 1.1); for (let x = x0 + 0.4; x < x1 - 0.2; x += 0.75) { A('cushion2').place(new THREE.CylinderGeometry(0.19, 0.19, 0.07, 12), x, 0.72, d / 2 - 0.95); A('metal').place(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6), x, 0.36, d / 2 - 0.95); sit(x, d / 2 - 0.95, 0, x, d / 2 - 1.6, x, 99); } } }
        else for (let k = 0; k < (cafe ? 4 : 8); k++) table(-w / 2 + 3 + (k % 4) * 3.4, -d / 2 + 3.5 + Math.floor(k / 4) * 3.8, 0.6, 4);
        counter(0, d / 2 - 4.2, 6); staff(0, d / 2 - 5, 0, 'casual');
        if (type === 'restaurant' && lay !== 1) majlis(-w / 2 + 0.6, -d / 2 + 1, -w / 2 + 0.6, d / 2 - 5);
        for (let k = 0; k < 4; k++) A('gold').place(new THREE.SphereGeometry(0.25, 10, 8), -w / 2 + 3 + k * 4, h - 0.8, -1);
        plant(w / 2 - 1, -d / 2 + 1); plant(-w / 2 + 1, d / 2 - 2);
        const menu = type === 'cafe' ? ['karak', 'luqaimat', 'juice', 'balaleet', 'water'] : ['machboos', 'fish', 'shawarma', 'juice', 'luqaimat', 'water'];
        this.spot(0, d / 2 - 3.4, 2.2, type === 'cafe' ? 'Order at the counter' : 'Order food', menuFor('🍽 ' + poi.name, () => foodItems(menu)));
        break;
      }
      case 'bank': {
        counter(0, -d / 2 + 3, w - 6); for (let k = -1; k <= 1; k++) staff(k * 4, -d / 2 + 2, 0, k ? 'thobe' : 'abaya');
        A('glass').box(0, 1.6, -d / 2 + 3, w - 6, 1.0, 0.05);
        for (let k = 0; k < 2; k++) { const x = -3 + k * 6; if (lay === 1) { for (const o of [-0.9, 0, 0.9]) { A('cushion2').box(x + o, 0.46, 2, 0.6, 0.1, 0.55); A('cushion2').box(x + o, 0.85, 2.25, 0.6, 0.7, 0.08); A('metal').box(x + o, 0.22, 2, 0.06, 0.44, 0.5); } A('metal').box(x, 0.12, 2, 2.8, 0.04, 0.08); } // chairs in a row
          else if (lay === 2) { for (const o of [-0.9, 0, 0.9]) A('cushion').place(new THREE.CylinderGeometry(0.32, 0.3, 0.45, 16), x + o, 0.23, 2); A('wood').place(new THREE.CylinderGeometry(0.45, 0.45, 0.04, 20), x, 0.42, 3.1); A('dark').place(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 8), x, 0.2, 3.1); } // round stools and a low table
          else A('cushion2').box(x, 0.25, 2, 3, 0.5, 1); this.col.box(x - 1.5, 1.5, x + 1.5, 2.5, 1); }
        plant(-w / 2 + 1, -d / 2 + 1); plant(w / 2 - 1, -d / 2 + 1);
        this.spot(0, -d / 2 + 4.2, 2.6, 'Banking services', () => this.bankMenu());
        break;
      }
      case 'clothing': {
        for (let k = 0; k < 4; k++) { const z = -d / 2 + 3 + k * 2.6; A('metal').box(-w / 2 + 3, 1.7, z, 0.04, 0.04, 2.0); for (let j = 0; j < 8; j++) A(k % 2 ? 'white' : 'dark').box(-w / 2 + 3, 1.05, z - 0.9 + j * 0.25, 0.4, 1.3, 0.06); this.col.box(-w / 2 + 2.6, z - 1.1, -w / 2 + 3.4, z + 1.1, 2); }
        A('metal').box(w / 2 - 0.1, 1.5, 0, 0.05, 2.6, 1.6); // mirror
        counter(w / 2 - 3, d / 2 - 4, 3, Math.PI / 2); staff(w / 2 - 2, d / 2 - 4, -Math.PI / 2, 'thobe');
        this.spot(w / 2 - 4, d / 2 - 4, 2.4, 'Wardrobe & tailoring', () => this.G.ui.openCharacter(true));
        break;
      }
      case 'jobs': case 'office': case 'realty': case 'charity': {
        if (lay === 1) for (let k = 0; k < 2; k++) { const x = -w / 2 + 6.5 + k * 5; A('glass').box(x, 1.05, -d / 2 + 3.4, 0.05, 1.3, 1.5); A('metal').box(x, 0.4, -d / 2 + 3.4, 0.07, 0.8, 1.5); this.col.box(x - 0.1, -d / 2 + 2.65, x + 0.1, -d / 2 + 4.15, 1.6); } // glass screens between the desks
        if (lay === 2) { const L = Math.min(w - 4, 15); A('wood').box(-w / 2 + 2 + L / 2, 1.1, -d / 2 + 0.25, L, 2.2, 0.4); for (let r = 0; r < 4; r++) for (let k = 0; k < L / 0.18 - 2; k++) if ((k * 7 + r * 3) % 11) A('prod' + ((k + r * 5) % 9)).box(-w / 2 + 2.3 + k * 0.18, 0.4 + r * 0.52 + 0.16, -d / 2 + 0.36, 0.12, 0.32, 0.2); this.col.box(-w / 2 + 2, -d / 2, -w / 2 + 2 + L, -d / 2 + 0.5, 2.3); } // a wall of files and books
        for (let k = 0; k < 3; k++) { const x = -w / 2 + 4 + k * 5; A(lay === 1 ? 'white' : 'wood').box(x, 0.75, -d / 2 + 3.5, 2.2, 0.06, 1.0); A('screen').box(x, 1.05, -d / 2 + 3.2, 0.7, 0.45, 0.04); A('dark').box(x, 0.37, -d / 2 + 3.5, 0.1, 0.74, 0.1); this.col.box(x - 1.1, -d / 2 + 3, x + 1.1, -d / 2 + 4, 1); staff(x, -d / 2 + 2.4, 0, k % 2 ? 'abaya' : 'thobe'); }
        plant(w / 2 - 1, d / 2 - 2); plant(-w / 2 + 1, d / 2 - 2);
        majlis(w / 2 - 0.6, -2, w / 2 - 0.6, 4);
        const label = { jobs: 'Talk to a career advisor', office: 'Work a shift', realty: 'Browse properties for sale', charity: 'Donate or volunteer' }[type];
        const act = { jobs: () => this.jobsMenu(), office: () => this.workShift(poi, 2, 320, 'Office shift'), realty: () => this.G.homes.realty(), charity: () => this.charityMenu() }[type];
        this.spot(-w / 2 + 9, -d / 2 + 5, 3.2, label, act);
        break;
      }
      case 'hotel': {
        counter(0, -d / 2 + 4, 8); staff(-2, -d / 2 + 3, 0, 'thobe'); staff(2, -d / 2 + 3, 0, 'abaya');
        A('gold').place(new THREE.SphereGeometry(1.2, 16, 12), 0, h - 2, 0); A('light').place(new THREE.SphereGeometry(0.9, 12, 10), 0, h - 2.2, 0);
        for (let k = -1; k <= 1; k += 2) for (const z of lay === 2 ? [-1, 5] : [2]) { if (lay === 1) { A('marble').box(k * 6, h / 2, z, 0.9, h, 0.9); A('gold').box(k * 6, 0.1, z, 1.05, 0.2, 1.05); A('gold').box(k * 6, h - 0.15, z, 1.05, 0.3, 1.05); this.col.box(k * 6 - 0.45, z - 0.45, k * 6 + 0.45, z + 0.45, h); } else { A('marble').place(new THREE.CylinderGeometry(0.5, 0.5, h, 16), k * 6, h / 2, z); this.col.circle(k * 6, z, 0.5, h); } }
        majlis(-w / 2 + 0.6, 0, -w / 2 + 0.6, 7); majlis(w / 2 - 0.6, 0, w / 2 - 0.6, 7);
        this.spot(0, -d / 2 + 5.2, 2.6, 'Reception', () => this.hotelMenu());
        break;
      }
      case 'mall': buildMall(this, poi, ctx()); break;
      case 'dealer': {
        const models = CATALOG.filter(c => !c.hidden);
        models.slice(0, 6).forEach((c, k) => {
          const v = new Vehicle(this.G, c.id, PAINTS[(k * 3 + 1) % PAINTS.length]);
          const x = -w / 2 + 5 + (k % 3) * 11, z = -4 + Math.floor(k / 3) * 8;
          v.pos.set(x, 0, z); v.heading = 0.5; v.syncMesh(); g.add(v.group); this.col.rbox(x, z, v.spec.w + 0.4, v.spec.len, 0.5, 2);
          A('marble').place(new THREE.CylinderGeometry(3.2, 3.2, 0.08, 32), x, 0.02, z);
        });
        counter(w / 2 - 4, d / 2 - 5, 4, Math.PI / 2); staff(w / 2 - 3, d / 2 - 5, -Math.PI / 2, 'thobe');
        this.spot(w / 2 - 5.2, d / 2 - 5, 2.6, 'Buy, sell or customise a car', () => G.cars.dealer(poi)); models.slice(0, 6).forEach((c, k) => this.spot(-w / 2 + 5 + (k % 3) * 11 + 2.4, -4 + Math.floor(k / 3) * 8 + 1.2, 1.7, `${c.brand} ${c.name}: ${fmtQAR(c.price)}`, () => G.cars.model(c, poi)));
        break;
      }
      case 'workshop': G.cars.buildWorkshop(this, A, w, d, h, staff, rng); break;
      case 'mosque': buildMosque(this, poi, ctx()); break;
      case 'school': G.school.build(this, poi, ctx()); break;
      case 'hospital': G.hospital.build(this, poi, ctx()); break;
    }
    // business management spot
    if (poi.business) { this.spot(-w / 2 + 2, d / 2 - 2, 1.8, S.businesses.includes(poi.id) ? 'Manage your business' : (G.net?.partners || []).some(x => x.biz === poi.id) ? 'Partner business' : `Business for sale (${fmtQAR(poi.business.price)})`, () => this.businessMenu(poi)); G.shops.furnish(this, poi, w, d, h, A, plant); }
    if (seatsAt.length) this.lay.seats = seatsAt;
    if (type !== 'school' && type !== 'hospital') try { decorate(this, poi, w, d, h, A); } catch (e) { console.error(e); } // wall panels, windows, pictures and what each place has
    // build meshes
    for (const [key, acc] of bins) {
      const mat = key.startsWith('prod') ? this.prod[+key.slice(4)] : M[key];
      const mesh = new THREE.Mesh(acc.toGeometry(), mat); mesh.receiveShadow = true; g.add(mesh);
    }
    G.crowd.build(this, poi, w, d); if (type === 'mosque') G.crowd.imam = this.imam;
  }

  spot(x, z, r, label, action) { const s = { x, z, r, label, action }; if (typeof label === 'function') Object.defineProperty(s, 'label', { get: label }); this.spots.push(s); }
  interactables() { return this.spots; }

  // ---------- menus ----------
  buyFood(id, poi) {
    const G = this.G, f = FOOD[id];
    if (!G.eco.spend(f.price, f.name)) return;
    G.missions.onEvent('buy:' + id); G.quests?.emit('buyfood');
    G.ui.menu({ title: `${f.icon} ${f.name}`, subtitle: 'Eat now or keep it for later?', items: [
      { label: 'Eat now', sub: `+${f.heal} health, +${f.stam} stamina`, action: () => { G.eco.addItem(id); G.eco.eat(id); G.ui.closeAll(); } },
      { label: 'Keep in inventory', sub: 'Useful for feeding someone in need', action: () => { G.eco.addItem(id); G.ui.toast(`Added ${f.name} to your inventory (I).`); G.ui.closeAll(); } },
    ] });
    void poi;
  }
  bankMenu() {
    const G = this.G, S = G.state;
    const amounts = [100, 1000, 10000, 100000];
    G.ui.menu({ title: '🏦 Pearl National Bank', subtitle: `Cash: ${fmtQAR(S.money)} · Bank balance: ${fmtQAR(S.bank)} · Islamic banking: no interest (riba-free). Your deposits are safe.`, items: [
      ...amounts.map(a => ({ label: `Deposit ${fmtQAR(a)}`, disabled: S.money < a, action: () => { G.eco.deposit(a); this.bankMenu(); } })),
      { label: 'Deposit all cash', action: () => { G.eco.deposit(S.money); this.bankMenu(); } },
      ...amounts.map(a => ({ label: `Withdraw ${fmtQAR(a)}`, disabled: S.bank < a, action: () => { G.eco.withdraw(a); this.bankMenu(); } })),
      { label: 'Withdraw all', action: () => { G.eco.withdraw(S.bank); this.bankMenu(); } },
    ] });
  }
  jobsMenu() {
    const G = this.G;
    const job = id => () => { G.ui.closeAll(); G.quests.start(id); };
    G.ui.menu({ title: '💼 Doha Jobs Center', subtitle: 'Honest work, honest income. Every job is a mission (see J → Jobs & Careers).', items: [
      { label: '🚕 Rawa taxi driver', sub: 'Mission #1', action: job(1) }, { label: '🛵 Food delivery rider', sub: 'Mission #2', action: job(2) },
      { label: '🛒 Grocery home delivery', sub: 'Mission #3', action: job(3) }, { label: '🏨 Hotel receptionist', sub: 'Mission #4', action: job(4) },
      { label: '🅿 Hotel valet', sub: 'Mission #5', action: job(5) }, { label: '📦 Parcel delivery driver', sub: 'Mission #6', action: job(6) },
      { label: '🧺 Supermarket assistant', sub: 'Mission #7', action: job(7) }, { label: '🗺 Katara tour guide', sub: 'Mission #8', action: job(8) },
      { label: '🔑 Car rental delivery', sub: 'Mission #9', action: job(9) }, { label: '🏘 Real estate agent', sub: 'Mission #10', action: job(10) },
      { label: '⛽ Petrol station attendant', sub: 'Mission #11', action: job(11) }, { label: '🚌 City bus driver', sub: 'Mission #12', action: job(12) },
      { label: '🍽 Restaurant waiter', sub: 'Mission #13', action: job(13) }, { label: '🧱 Construction worker', sub: 'Mission #14', action: job(14) },
      { label: 'Work a shift here (QAR 180 / 2h)', action: () => this.workShift(this.poi, 2, 180, 'Jobs center admin shift') },
    ] });
  }
  workShift(poi, hours, pay, label) {
    const G = this.G;
    G.ui.closeAll();
    G.ui.fade(() => { if (!G.net?.online) G.state.time += hours * 60; G.eco.earn(pay, label, false, 'shift'); G.quests?.emit('shift'); G.state.stamina = Math.max(10, G.state.stamina - 30); G.ui.toast(`⏱ You worked ${hours} hours. Earned ${fmtQAR(pay)}.`); }, 1.2);
    void poi;
  }
  buyProperty(p) {
    const G = this.G;
    G.ui.confirm(`Buy ${p.name} for ${fmtQAR(p.price)}?`, 'Payment is taken from your cash, then your bank account.', async () => {
      G.ui.closeAll();
      const r = await G.eco.buy('property', p.id);
      if (r.ok) { G.ui.missionBanner('🏠 ' + p.name, 'Mabrouk! The property is yours. Use the control panel by the door to decorate it.', true); G.audio.success(); G.eco.save(true); if (this.poi === p) G.homes.redo(); }
    });
  }
  hotelMenu() {
    const G = this.G;
    G.ui.menu({ title: '🏨 ' + this.poi.name, items: [{ label: 'Rent a room & sleep until morning', sub: fmtQAR(150), action: () => { if (G.eco.spend(150, 'Hotel room')) this.sleep(true); } }, { label: 'Buy a karak in the lobby', sub: fmtQAR(5), action: () => { if (G.eco.spend(5, 'Karak')) { G.eco.addItem('karak'); G.eco.eat('karak'); } } }] });
  }
  sleep(save) {
    const G = this.G, S = G.state;
    G.ui.closeAll();
    G.ui.fade(() => {
      if (!G.net?.online) { const t = S.time; const wake = 6 * 60 + 30; let add = wake - t; if (add <= 60) add += 1440; S.time += add; }
      S.health = 100; S.stamina = 100;
      G.ui.toast(G.net?.online ? '😴 You rested well. (Online sessions share one clock, so time keeps running.)' : '😴 You slept well. Sabah al-khair! (Good morning)');
      if (save) G.eco.save();
    }, 2);
  }
  charityMenu() {
    const G = this.G;
    G.ui.menu({ title: '💚 Al Khair Charity Center', subtitle: 'Donations support families, orphans and workers in need. (Hasanat is a fictional game counter — only Allah knows the true reward.)', items: [
      ...[[100, 40], [1000, 180], [10000, 900]].map(([a, h]) => ({ label: `Donate ${fmtQAR(a)}`, sub: `+${h} Hasanat`, action: () => { G.eco.donate(a, 'Charity donation', h, `Donated ${fmtQAR(a)} to Al Khair Charity`, 'charity'); } })),
      { label: 'Sponsor an orphan this month', sub: `${fmtQAR(1200)} · +300 Hasanat`, action: () => { G.eco.donate(1200, 'Orphan sponsorship', 300, 'Sponsored an orphan', 'charity'); } },
      { label: 'Volunteer: pack food boxes (2h)', sub: '+60 Hasanat · no pay', action: () => { G.ui.closeAll(); G.ui.fade(() => { if (!G.net?.online) G.state.time += 120; G.eco.deed(60, 'Volunteered packing food boxes', 'volunteering'); }, 1.2); } },
      { label: 'Community mission: Food baskets for families', action: () => { G.ui.closeAll(); G.missions.start('foodbaskets'); } },
      { label: 'Community mission: Clean Doha', action: () => { G.ui.closeAll(); G.missions.start('cleanup'); } },
    ] });
  }
  mosqueDonate(poi) {
    const G = this.G;
    G.ui.menu({ title: '🕌 Donation box — ' + poi.name, items: [[20, 10], [100, 35], [1000, 200]].map(([a, h]) => ({ label: `Donate ${fmtQAR(a)}`, sub: `+${h} Hasanat`, action: () => { if (G.eco.donate(a, 'Mosque donation', h, `Donated ${fmtQAR(a)} to ${poi.name}`, 'mosque')) G.ui.closeAll(); } })) });
  }
  readQuran() {
    const G = this.G, P = G.player;
    P.state = 'sit'; P.busyMode = 'julus'; G.ui.toast('📖 Reading Qur\'an…', 3);
    setTimeout(() => { if (P.state === 'sit') { P.state = 'foot'; G.eco.deed(5, 'Read Qur\'an at the mosque', 'quran'); } }, 4000);
  }
  cleanMosque(poi) {
    const G = this.G, S = G.state;
    if (S.cleanDay === S.day) { G.ui.toast('The mosque is already spotless today. Jazak Allahu khayran!'); return; }
    G.ui.fade(() => { S.cleanDay = S.day; if (!G.net?.online) S.time += 30; G.eco.deed(15, 'Helped clean ' + poi.name, 'mosque'); }, 1.2);
  }
  async tradeMenu(poi) {
    const G = this.G, S = G.state;
    const market = poi.market || (poi.x > 700 ? 'pearl' : 'souq');
    const keys = Object.keys(GOODS);
    const prices = await G.eco.prices(market === 'mall' ? 'pearl' : market);
    const carried = keys.reduce((s, k) => s + (S.goods[k]?.n || 0), 0);
    G.ui.menu({ title: '🧺 ' + poi.name, subtitle: `Prices change through the day. Buy low at the Souq, sell high at The Pearl. Carrying ${carried}/40 units.`, items: keys.flatMap(k => {
      const price = prices[k], have = S.goods[k]?.n || 0;
      return [
        { label: `Buy ${GOODS[k].name}`, sub: fmtQAR(price), disabled: carried >= 40, action: async () => { const r = await G.eco.buy('tbuy', k, { market }); if (r.ok) this.tradeMenu(poi); } },
        { label: `Sell ${GOODS[k].name} (you have ${have})`, sub: fmtQAR(price), disabled: !have, action: async () => { const r = await G.eco.buy('tsell', k, { market }); if (r.ok) { G.ui.moneyPop(r.price || price); this.tradeMenu(poi); } } },
      ];
    }) });
  }
  businessMenu(poi) { this.G.shops.open(poi); }
  size(poi) { return poi.type === 'hospital' && this.G.hospital ? this.G.hospital.size(poi) : roomSize(poi, SIZES); }
  sizeOf(p) { return typeof p === 'string' ? SIZES[p] : this.size(p); }
  // the ceiling above a point: shops in a mall are lower than the promenade
  ceilAt(x, z) { const m = this.lay?.mall; return m && Math.abs(z) > 14 && !(Math.abs(x) < 8 && z > 14) ? this.lay.mallCeil : this.ceiling; }
  partnerInvite(poi) {
    const G = this.G;
    const near = G.net.nearby(25);
    if (!near.length) { G.ui.toast('No other player is nearby. Ask a friend to come to your business first.'); return; }
    G.ui.menu({ title: '🤝 Invite a partner', subtitle: 'Choose a player near you.', items: near.map(p => ({ label: p.name, action: async () => { G.ui.closeAll(); const r = await G.net.act('bizinvite', { to: p.id, biz: poi.id }); G.ui.toast(r.ok ? `📨 Partnership offer sent to ${p.name}.` : '⚠ ' + r.err); } })) });
  }
}
