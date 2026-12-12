// Enterable interiors: shops, restaurants, cafés, banks, mosques, homes, hotel, offices, mall, showroom, hospital
import * as THREE from 'three';
import { GeoAccum, Colliders } from './geo.js';
import * as T from './textures.js';
import { Character, randomLook } from './character.js';
import { Vehicle, CATALOG, PAINTS, catalog, RIMS, RIMCOL, CABIN } from './vehicles.js';
import { FOOD, GOODS, OUTFITS, BIZ_RULES } from './economy.js';
import { fmtQAR, mulberry32 } from './util.js';
import { SKIN } from './character.js';

const std = o => new THREE.MeshStandardMaterial(o);
function rep(tex, s) { const t = tex.clone(); t.repeat.set(s, s); t.needsUpdate = true; return t; }

const SIZES = { grocery: [16, 12, 4], petrol: [12, 10, 3.6], cafe: [14, 11, 4], restaurant: [20, 15, 4.5], bank: [18, 14, 4.5], clothing: [18, 14, 4.5], jobs: [18, 14, 4.2], realty: [16, 12, 4.2], charity: [18, 14, 4.2], hotel: [26, 20, 7], office: [20, 16, 4], mall: [44, 32, 9], dealer: [36, 24, 8], hospital: [22, 16, 4.5], mosque: [28, 24, 8.5], property: [22, 16, 4.2], trader: [14, 11, 4] };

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

  canEnter(poi) {
    const S = this.G.state;
    if (poi.type === 'property' && !S.properties.includes(poi.id)) return false;
    return !!SIZES[poi.type];
  }

  enter(poi) {
    const G = this.G, P = G.player;
    if (!this.canEnter(poi)) return false;
    G.ui.fade(() => {
      this.outside = { x: poi.x + Math.sin(poi.rot) * 1.5, z: poi.z + Math.cos(poi.rot) * 1.5, yaw: poi.rot };
      this.poi = poi; this.build(poi);
      G.mode = 'inside'; G.world.group.visible = false; G.vehicles.group.visible = false; G.deeds.group.visible = false;
      const [w, d] = SIZES[poi.type];
      P.teleport(0, 0, d / 2 - 1.6, Math.PI); P.state = 'foot';
      G.cam.yaw = Math.PI; G.cam.pitch = 0.12;
      G.missions.onEvent('enter:' + poi.type);
      G.ui.toast(`${poi.name}${poi.ar ? ' · ' + poi.ar : ''}`, 2.5);
      G.audio.door();
    });
    return true;
  }
  exit() {
    const G = this.G, P = G.player;
    G.ui.fade(() => {
      if (this.group) { G.scene.remove(this.group); this.group.traverse(o => { if (o.geometry && !o.userData.keepGeo) o.geometry.dispose(); }); }
      this.group = null; this.spots = []; this.col.clear();
      G.mode = 'outside'; G.world.group.visible = true; G.vehicles.group.visible = true; G.deeds.group.visible = true;
      const o = this.outside; P.teleport(o.x, G.world.heightAt(o.x, o.z), o.z, o.yaw); G.cam.yaw = o.yaw;
      this.poi = null; G.audio.door();
    });
  }

  build(poi) {
    const G = this.G, M = this.mats, type = poi.type;
    const [w, d, h] = SIZES[type]; this.ceiling = h;
    const g = new THREE.Group(); this.group = g; G.scene.add(g);
    this.spots = []; this.col.clear();
    const bins = new Map();
    const A = key => { if (!bins.has(key)) bins.set(key, new GeoAccum()); return bins.get(key); };
    const rng = mulberry32(poi.x * 7 + poi.z * 3 | 0);
    // floor / walls / ceiling
    const floorMat = type === 'mosque' ? 'carpet' : ['hotel', 'mall', 'bank', 'dealer', 'realty'].includes(type) ? 'marble' : ['restaurant', 'cafe', 'property', 'office', 'trader'].includes(type) ? 'wood' : 'tile';
    A(floorMat).flat(-w / 2, -d / 2, w / 2, d / 2, 0, 1);
    const wallH = h;
    const W = A('plaster');
    W.quad([-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, wallH, -d / 2], [-w / 2, wallH, -d / 2]); // back (faces +z)
    W.quad([w / 2, 0, d / 2], [-w / 2, 0, d / 2], [-w / 2, wallH, d / 2], [w / 2, wallH, d / 2]); // front (faces -z)
    W.quad([-w / 2, 0, d / 2], [-w / 2, 0, -d / 2], [-w / 2, wallH, -d / 2], [-w / 2, wallH, d / 2]); // left faces +x
    W.quad([w / 2, 0, -d / 2], [w / 2, 0, d / 2], [w / 2, wallH, d / 2], [w / 2, wallH, -d / 2]); // right faces -x
    // ceiling (faces down)
    const C = A('plaster'); C.quad([-w / 2, h - 0.01, -d / 2], [w / 2, h - 0.01, -d / 2], [w / 2, h - 0.01, d / 2], [-w / 2, h - 0.01, d / 2]);
    // decorative pattern band & skirting
    const band = A('pattern');
    band.quad([-w / 2, 2.6, -d / 2 + 0.02], [w / 2, 2.6, -d / 2 + 0.02], [w / 2, 3.0, -d / 2 + 0.02], [-w / 2, 3.0, -d / 2 + 0.02], [0, 0], [w / 2, 0], [w / 2, 0.2], [0, 0.2]);
    band.quad([-w / 2 + 0.02, 2.6, d / 2], [-w / 2 + 0.02, 2.6, -d / 2], [-w / 2 + 0.02, 3.0, -d / 2], [-w / 2 + 0.02, 3.0, d / 2], [0, 0], [d / 2, 0], [d / 2, 0.2], [0, 0.2]);
    band.quad([w / 2 - 0.02, 2.6, -d / 2], [w / 2 - 0.02, 2.6, d / 2], [w / 2 - 0.02, 3.0, d / 2], [w / 2 - 0.02, 3.0, -d / 2], [0, 0], [d / 2, 0], [d / 2, 0.2], [0, 0.2]);
    A('dark').box(0, 1.25, d / 2 - 0.05, 2.2, 2.5, 0.1); // door
    A('gold').box(0.8, 1.2, d / 2 - 0.12, 0.05, 0.3, 0.05);
    // ceiling lights
    for (let x = -w / 2 + 3; x < w / 2 - 1; x += 4) for (let z = -d / 2 + 3; z < d / 2 - 1; z += 4) A('light').box(x, h - 0.03, z, 0.9, 0.04, 0.9);
    // walls collision
    this.col.box(-w / 2 - 1, -d / 2 - 1, w / 2 + 1, -d / 2, 10); this.col.box(-w / 2 - 1, d / 2, w / 2 + 1, d / 2 + 1, 10);
    this.col.box(-w / 2 - 1, -d / 2, -w / 2, d / 2, 10); this.col.box(w / 2, -d / 2, w / 2 + 1, d / 2, 10);
    // lights
    const amb = new THREE.HemisphereLight(0xfff4e0, 0x6a5a48, 1.1); g.add(amb);
    const pl1 = new THREE.PointLight(0xffe6c0, 40, Math.max(w, d) * 1.2, 1.4); pl1.position.set(0, h - 0.5, -d / 4); g.add(pl1);
    const pl2 = new THREE.PointLight(0xffe6c0, 30, Math.max(w, d), 1.4); pl2.position.set(0, h - 0.5, d / 4); g.add(pl2);
    // exit spot
    this.spot(0, d / 2 - 0.9, 1.6, 'Exit to the street', () => this.exit());
    // ---- per type content ----
    const counter = (x, z, len, rot = 0) => { A('wood').box(x, 0.5, z, len, 1.0, 0.8, rot); A('marble').box(x, 1.02, z, len + 0.1, 0.05, 0.9, rot); this.col.rbox(x, z, len, 0.8, rot, 1.1); };
    const staff = (x, z, yaw, kind) => { const c = new Character(randomLook(rng, kind)); c.root.position.set(x, 0, z); c.root.rotation.y = yaw; c.update(0.1, { mode: 'move', speed: 0 }); g.add(c.root); this.staff = this.staff || []; this.staff.push(c); return c; };
    this.staff = [];
    const table = (x, z, r = 0.6, chairs = 4) => {
      A('wood').place(new THREE.CylinderGeometry(r, r, 0.05, 20), x, 0.75, z); A('dark').place(new THREE.CylinderGeometry(0.06, 0.08, 0.75, 8), x, 0.37, z);
      for (let k = 0; k < chairs; k++) { const a = k / chairs * Math.PI * 2, cx = x + Math.cos(a) * (r + 0.45), cz = z + Math.sin(a) * (r + 0.45); A('wood').box(cx, 0.45, cz, 0.45, 0.06, 0.45, -a); A('wood').box(cx + Math.cos(a) * 0.2, 0.75, cz + Math.sin(a) * 0.2, 0.45, 0.6, 0.05, -a + Math.PI / 2); for (const s of [-1, 1]) A('dark').box(cx, 0.22, cz, 0.04, 0.45, 0.04); }
      this.col.circle(x, z, r + 0.3, 1);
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
    const menuFor = (title, items) => () => this.G.ui.menu({ title, items: typeof items === 'function' ? items() : items });
    const foodItems = ids => ids.map(id => ({ label: `${FOOD[id].icon} ${FOOD[id].name}`, sub: fmtQAR(FOOD[id].price), action: () => this.buyFood(id, poi) }));
    switch (type) {
      case 'grocery': case 'petrol': case 'trader': {
        for (let k = 0; k < 3; k++) shelf(-w / 2 + 3 + k * 3.2, -1, 7, Math.PI / 2);
        counter(w / 2 - 3, d / 2 - 4, 3, Math.PI / 2); staff(w / 2 - 2, d / 2 - 4, -Math.PI / 2, 'casual');
        A('glass').box(0, 1.1, -d / 2 + 0.5, w - 2, 2.2, 0.8);
        if (type === 'trader') {
          for (let k = 0; k < 6; k++) { A('cream').place(new THREE.CylinderGeometry(0.35, 0.42, 0.8, 10), -4 + k * 1.4, 0.4, d / 2 - 3); A('prod' + (k % 4 + 1)).place(new THREE.SphereGeometry(0.34, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), -4 + k * 1.4, 0.8, d / 2 - 3); }
          this.col.box(-4.6, d / 2 - 3.5, 3.6, d / 2 - 2.5, 1);
          this.spot(w / 2 - 4, d / 2 - 4, 2.2, 'Trade goods', () => this.tradeMenu(poi));
        } else this.spot(w / 2 - 4, d / 2 - 4, 2.2, 'Buy food & drinks', menuFor('🛒 ' + poi.name, () => foodItems(['water', 'dates', 'sandwich', 'juice', 'iftarbox'])));
        if (type === 'petrol') this.spot(-w / 2 + 2, d / 2 - 2, 2, 'Repair my car (QAR 300)', () => this.repairCar());
        break;
      }
      case 'cafe': case 'restaurant': {
        const n = type === 'cafe' ? 4 : 8;
        for (let k = 0; k < n; k++) table(-w / 2 + 3 + (k % 4) * 3.4, -d / 2 + 3.5 + Math.floor(k / 4) * 3.8, 0.6, 4);
        counter(0, d / 2 - 4.2, 6); staff(0, d / 2 - 5, 0, 'casual');
        if (type === 'restaurant') majlis(-w / 2 + 0.6, -d / 2 + 1, -w / 2 + 0.6, d / 2 - 5);
        for (let k = 0; k < 4; k++) A('gold').place(new THREE.SphereGeometry(0.25, 10, 8), -w / 2 + 3 + k * 4, h - 0.8, -1);
        plant(w / 2 - 1, -d / 2 + 1); plant(-w / 2 + 1, d / 2 - 2);
        const menu = type === 'cafe' ? ['karak', 'luqaimat', 'juice', 'balaleet', 'water'] : ['machboos', 'fish', 'shawarma', 'juice', 'luqaimat', 'water'];
        this.spot(0, d / 2 - 3.4, 2.2, type === 'cafe' ? 'Order at the counter' : 'Order food', menuFor('🍽 ' + poi.name, () => foodItems(menu)));
        break;
      }
      case 'bank': {
        counter(0, -d / 2 + 3, w - 6); for (let k = -1; k <= 1; k++) staff(k * 4, -d / 2 + 2, 0, k ? 'thobe' : 'abaya');
        A('glass').box(0, 1.6, -d / 2 + 3, w - 6, 1.0, 0.05);
        for (let k = 0; k < 2; k++) { A('cushion2').box(-3 + k * 6, 0.25, 2, 3, 0.5, 1); this.col.box(-4.5 + k * 6, 1.5, -1.5 + k * 6, 2.5, 1); }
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
      case 'jobs': case 'office': case 'realty': case 'charity': case 'hospital': {
        for (let k = 0; k < 3; k++) { const x = -w / 2 + 4 + k * 5; A('wood').box(x, 0.75, -d / 2 + 3.5, 2.2, 0.06, 1.0); A('screen').box(x, 1.05, -d / 2 + 3.2, 0.7, 0.45, 0.04); A('dark').box(x, 0.37, -d / 2 + 3.5, 0.1, 0.74, 0.1); this.col.box(x - 1.1, -d / 2 + 3, x + 1.1, -d / 2 + 4, 1); staff(x, -d / 2 + 2.4, 0, k % 2 ? 'abaya' : 'thobe'); }
        plant(w / 2 - 1, d / 2 - 2); plant(-w / 2 + 1, d / 2 - 2);
        majlis(w / 2 - 0.6, -2, w / 2 - 0.6, 4);
        const label = { jobs: 'Talk to a career advisor', office: 'Work a shift', realty: 'Browse properties for sale', charity: 'Donate or volunteer', hospital: 'See a doctor' }[type];
        const act = { jobs: () => this.jobsMenu(), office: () => this.workShift(poi, 2, 320, 'Office shift'), realty: () => this.realtyMenu(), charity: () => this.charityMenu(), hospital: () => this.hospitalMenu() }[type];
        this.spot(-w / 2 + 9, -d / 2 + 5, 3.2, label, act);
        break;
      }
      case 'hotel': {
        counter(0, -d / 2 + 4, 8); staff(-2, -d / 2 + 3, 0, 'thobe'); staff(2, -d / 2 + 3, 0, 'abaya');
        A('gold').place(new THREE.SphereGeometry(1.2, 16, 12), 0, h - 2, 0); A('light').place(new THREE.SphereGeometry(0.9, 12, 10), 0, h - 2.2, 0);
        for (let k = -1; k <= 1; k += 2) { A('marble').place(new THREE.CylinderGeometry(0.5, 0.5, h, 16), k * 6, h / 2, 2); this.col.circle(k * 6, 2, 0.5, h); }
        majlis(-w / 2 + 0.6, 0, -w / 2 + 0.6, 7); majlis(w / 2 - 0.6, 0, w / 2 - 0.6, 7);
        this.spot(0, -d / 2 + 5.2, 2.6, 'Reception', () => this.hotelMenu());
        break;
      }
      case 'mall': {
        for (let k = 0; k < 4; k++) { const x = -w / 2 + 6 + k * 10; A('glass').box(x, 2, -d / 2 + 0.5, 8, 4, 0.1); A('prod' + k).box(x, 4.4, -d / 2 + 0.3, 8, 0.8, 0.3); }
        A('marble').place(new THREE.CylinderGeometry(3, 3, 0.6, 32), 0, 0.3, 0); this.col.circle(0, 0, 3, 1);
        for (let k = 0; k < 6; k++) table(-w / 2 + 5 + k * 6, d / 2 - 8, 0.6, 4);
        for (let k = 0; k < 6; k++) plant(-w / 2 + 4 + k * 7, 4);
        this.spot(-w / 2 + 6, -d / 2 + 2, 2.5, 'Fashion store', () => this.G.ui.openCharacter(true));
        this.spot(-w / 2 + 16, -d / 2 + 2, 2.5, 'Food court', menuFor('🍔 Food court', () => foodItems(['shawarma', 'machboos', 'karak', 'juice', 'luqaimat'])));
        this.spot(-w / 2 + 26, -d / 2 + 2, 2.5, 'Hypermarket', menuFor('🛒 Hypermarket', () => foodItems(['water', 'dates', 'sandwich', 'juice', 'iftarbox'])));
        this.spot(-w / 2 + 36, -d / 2 + 2, 2.5, 'Perfume & oud', () => this.tradeMenu({ ...poi, name: 'Mall Oud Boutique', market: 'mall' }));
        break;
      }
      case 'dealer': {
        const models = CATALOG.filter(c => !c.hidden);
        models.slice(0, 6).forEach((c, k) => {
          const v = new Vehicle(this.G, c.id, PAINTS[(k * 3 + 1) % PAINTS.length]);
          const x = -w / 2 + 5 + (k % 3) * 11, z = -4 + Math.floor(k / 3) * 8;
          v.pos.set(x, 0, z); v.heading = 0.5; v.syncMesh(); g.add(v.group); this.col.rbox(x, z, v.spec.w + 0.4, v.spec.len, 0.5, 2);
          A('marble').place(new THREE.CylinderGeometry(3.2, 3.2, 0.08, 32), x, 0.02, z);
        });
        counter(w / 2 - 4, d / 2 - 5, 4, Math.PI / 2); staff(w / 2 - 3, d / 2 - 5, -Math.PI / 2, 'thobe');
        this.spot(w / 2 - 5.2, d / 2 - 5, 2.6, 'Buy a car', () => this.dealerMenu());
        break;
      }
      case 'mosque': {
        // columns, mihrab, minbar, chandeliers, Quran shelves, donation box
        for (let x = -w / 2 + 5; x <= w / 2 - 5; x += 6) for (let z = -d / 2 + 6; z <= d / 2 - 6; z += 7) { A('cream').place(new THREE.CylinderGeometry(0.35, 0.4, h, 14), x, h / 2, z); A('gold').place(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 14), x, h - 0.4, z); this.col.circle(x, z, 0.4, h); }
        A('pattern').box(0, 2.4, -d / 2 + 0.3, 3.2, 4.8, 0.6); A('dark').place(new THREE.CylinderGeometry(1.2, 1.2, 0.62, 20, 1, false, 0, Math.PI), 0, 3.6, -d / 2 + 0.3, 0, 1, 1, 1, null, Math.PI / 2);
        A('gold').box(0, 4.9, -d / 2 + 0.6, 3.4, 0.2, 0.2);
        for (let k = 0; k < 6; k++) A('wood').box(3.5, 0.15 + k * 0.3, -d / 2 + 1.2 + k * 0.35, 1.2, 0.3 + k * 0.3 * 0 + 0.3, 0.4);
        A('wood').box(3.5, 1.3, -d / 2 + 1.2, 1.2, 2.6, 0.2); this.col.box(2.9, -d / 2, 4.1, -d / 2 + 3.4, 3);
        for (const [x, z] of [[-5, -2], [5, -2], [0, 4]]) { A('gold').place(new THREE.TorusGeometry(1.4, 0.06, 8, 32), x, h - 2.4, z, 0, 1, 1, 1, null, Math.PI / 2); for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; A('light').place(new THREE.SphereGeometry(0.1, 8, 6), x + Math.cos(a) * 1.4, h - 2.25, z + Math.sin(a) * 1.4); } A('gold').box(x, h - 1.2, z, 0.04, 2.4, 0.04); }
        A('wood').box(-w / 2 + 0.4, 1.0, 0, 0.6, 2.0, 5); for (let k = 0; k < 18; k++) A(k % 2 ? 'green' : 'red').box(-w / 2 + 0.5, 0.6 + Math.floor(k / 9) * 0.7, -2.2 + (k % 9) * 0.5, 0.25, 0.35, 0.08);
        this.col.box(-w / 2, -2.5, -w / 2 + 0.8, 2.5, 2);
        A('wood').box(w / 2 - 1.2, 0.5, d / 2 - 3, 0.6, 1.0, 0.6); A('gold').box(w / 2 - 1.2, 1.02, d / 2 - 3, 0.3, 0.04, 0.05);
        this.col.box(w / 2 - 1.5, d / 2 - 3.3, w / 2 - 0.9, d / 2 - 2.7, 1.2);
        const imam = staff(0, -d / 2 + 2.6, 0, 'thobe');
        for (let k = 0; k < 5; k++) { const c = staff(-6 + k * 3, -d / 2 + 5, Math.PI, 'thobe'); c.update(0.1, { mode: k % 2 ? 'julus' : 'qiyam' }); c.update(1, { mode: k % 2 ? 'julus' : 'qiyam' }); }
        void imam;
        this.spot(0, -d / 2 + 6.5, 3, 'Pray (salah)', () => this.G.prayer.pray(true, poi.name));
        this.spot(w / 2 - 2.2, d / 2 - 3, 1.8, 'Donate to the mosque', () => this.mosqueDonate(poi));
        this.spot(-w / 2 + 1.8, 0, 2, 'Read Qur\'an', () => this.readQuran());
        this.spot(-w / 2 + 3, d / 2 - 3, 2, 'Help clean the mosque', () => this.cleanMosque(poi));
        break;
      }
      case 'property': {
        majlis(-w / 2 + 0.6, -d / 2 + 1, -w / 2 + 0.6, d / 2 - 4); majlis(-w / 2 + 1, -d / 2 + 0.6, 4, -d / 2 + 0.6);
        A('red').flat(-w / 2 + 1.5, -d / 2 + 1.5, 3, d / 2 - 5, 0.01);
        A('wood').box(-3, 0.35, -2, 2.2, 0.08, 1.2); this.col.box(-4.1, -2.6, -1.9, -1.4, 0.5);
        A('dark').box(-w / 2 + 0.15, 1.6, 5, 0.1, 1.1, 2); A('screen').box(-w / 2 + 0.22, 1.6, 5, 0.02, 1.0, 1.9);
        A('wood').box(w / 2 - 3, 0.3, -d / 2 + 2.5, 2.2, 0.6, 2.6); A('white').box(w / 2 - 3, 0.65, -d / 2 + 2.5, 2.1, 0.15, 2.5); A('cushion2').box(w / 2 - 3, 0.75, -d / 2 + 1.5, 1.8, 0.15, 0.5);
        this.col.box(w / 2 - 4.1, -d / 2 + 1.2, w / 2 - 1.9, -d / 2 + 3.8, 0.8);
        counter(w / 2 - 1, 3, 5, Math.PI / 2); A('metal').box(w / 2 - 0.6, 1.0, 6.4, 0.9, 2.0, 0.8);
        table(3, 4, 0.8, 6); plant(w / 2 - 1, d / 2 - 1.5); plant(-w / 2 + 1, d / 2 - 1.5);
        const furn = (S.furniture[poi.id] || {});
        if (furn.chandelier) { A('gold').place(new THREE.SphereGeometry(0.8, 14, 10), 0, h - 1.2, 0); A('light').place(new THREE.SphereGeometry(0.6, 10, 8), 0, h - 1.4, 0); }
        if (furn.art) A('pattern').box(0, 2.0, -d / 2 + 0.06, 3, 1.6, 0.05);
        this.spot(w / 2 - 3, -d / 2 + 4.2, 2.2, 'Sleep & save', () => this.sleep(true));
        this.spot(-2, 0, 2.5, 'Home options', () => this.homeMenu(poi));
        break;
      }
    }
    // business management spot
    if (poi.business) this.spot(-w / 2 + 2, d / 2 - 2, 1.8, S.businesses.includes(poi.id) ? 'Manage your business' : (G.net?.partners || []).some(x => x.biz === poi.id) ? 'Partner business' : `Business for sale (${fmtQAR(poi.business.price)})`, () => this.businessMenu(poi));
    // build meshes
    for (const [key, acc] of bins) {
      const mat = key.startsWith('prod') ? this.prod[+key.slice(4)] : M[key];
      const mesh = new THREE.Mesh(acc.toGeometry(), mat); mesh.receiveShadow = true; g.add(mesh);
    }
  }

  spot(x, z, r, label, action) { this.spots.push({ x, z, r, label, action }); }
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
  realtyMenu() {
    const G = this.G, S = G.state;
    const props = G.world.properties;
    G.ui.menu({ title: '🏠 Doha Homes Realty', subtitle: 'Buy a home to live in, or invest and earn daily rent. Prices in QAR.', items: props.map(p => {
      const owned = S.properties.includes(p.id);
      return { label: `${owned ? '✅ ' : ''}${p.name}${p.kind === 'villa' ? ' (villa)' : ''}`, sub: owned ? `Owned · rent ${fmtQAR(p.rent)}/day when not your home` : `${fmtQAR(p.price)} · rent ${fmtQAR(p.rent)}/day`, action: () => { if (owned) { G.ui.setWaypoint(p.x, p.z); G.ui.toast('Waypoint set to your property.'); } else this.buyProperty(p); } };
    }) });
  }
  buyProperty(p) {
    const G = this.G;
    G.ui.confirm(`Buy ${p.name} for ${fmtQAR(p.price)}?`, 'Payment is taken from your cash, then your bank account.', async () => {
      G.ui.closeAll();
      const r = await G.eco.buy('property', p.id);
      if (r.ok) { G.ui.missionBanner('🏠 ' + p.name, 'Mabrouk! The property is yours.', true); G.audio.success(); G.eco.save(true); }
    });
  }
  dealerMenu() {
    const G = this.G;
    G.ui.menu({ title: '🚗 Falcon Motors', subtitle: 'New vehicles from fictional brands. Cash or bank payment.', items: [
      ...CATALOG.filter(c => !c.hidden).map(c => ({ label: `${c.brand} ${c.name}`, sub: `${c.desc} · ${fmtQAR(c.price)}`, action: () => this.colorPick(c) })),
      { label: '🎨 Customise one of my cars', sub: `Repaint ${fmtQAR(2500)} · performance upgrade ${fmtQAR(15000)}`, action: () => this.tuneMenu() },
    ] });
  }
  colorPick(c) {
    const G = this.G;
    G.ui.menu({ title: `${c.brand} ${c.name}`, subtitle: 'Choose a colour', swatches: true, items: PAINTS.map(col => ({ label: col, swatch: col, action: async () => {
      G.ui.closeAll();
      const r = await G.eco.buy('car', c.id, { color: col });
      if (!r.ok) return;
      G.ui.missionBanner('🔑 ' + c.brand + ' ' + c.name, 'Mabrouk! It is parked outside the showroom.', true); G.audio.success();
      this.exit(); setTimeout(() => G.callCar(r.id, true), 900);
    } })) });
  }
  tuneMenu() {
    const G = this.G, S = G.state;
    G.ui.menu({ title: '🎨 Customise a car', subtitle: 'Choose one of your cars.', items: S.vehicles.map(v => { const c = catalog(v.model); return { label: `${c.brand} ${c.name}${v.tuned ? ' ⚡' : ''}`, sub: 'Repaint or upgrade', action: () => {
      const fit = (what, val, msg) => async () => { G.ui.closeAll(); const r = await G.eco.buy('tune', v.id, { what, val }); if (r.ok) { G.ui.toast(msg + ' Call the car to see it (V).'); this.refreshOwned(v.id); } }, o = v.opt || {};
      G.ui.menu({ title: `${c.brand} ${c.name}`, items: [
        { label: '🛞 Wheels & rims', sub: fmtQAR(3500), action: () => G.ui.menu({ title: 'Choose rims', items: RIMS.map(k => ({ label: { classic: 'Classic 5-spoke', sport: 'Sport 10-spoke', mesh: 'Mesh', deep: 'Deep dish' }[k] + (o.rim === k ? ' ✅' : ''), action: () => G.ui.menu({ title: 'Rim colour', swatches: true, items: RIMCOL.map(col => ({ label: col, swatch: col, action: fit('rims', k + '|' + col, '🛞 New rims fitted.') })) }) })) }) },
        { label: '🕶 Window tint', sub: fmtQAR(900), action: () => G.ui.menu({ title: 'Window tint', items: [['none', 'Clear'], ['light', 'Light'], ['dark', 'Dark'], ['black', 'Limo black']].map(([k, l]) => ({ label: l + ((o.tint || 'light') === k ? ' ✅' : ''), action: fit('tint', k, '🕶 Windows tinted.') })) }) },
        { label: '💺 Interior colour', sub: fmtQAR(4000), action: () => G.ui.menu({ title: 'Interior colour', swatches: true, items: CABIN.map(col => ({ label: col, swatch: col, action: fit('cabin', col, '💺 Interior re-trimmed.') })) }) },
        { label: '🔢 Number plate', sub: fmtQAR(500), action: () => { const m = G.ui.showModal(`<div class="panel"><div class="ph"><h2>Number plate</h2><button class="x" data-close>✕</button></div><p class="sub">Up to 6 digits.</p><div class="copyrow"><input id="plateIn" inputmode="numeric" maxlength="6" value="${o.plate || ''}" placeholder="e.g. 2022"><button class="btn" id="plateOk">Order plate</button></div></div>`), i = m.querySelector('#plateIn'); i.onkeydown = e => e.stopPropagation(); m.querySelector('#plateOk').onclick = () => { const t = i.value.replace(/\D/g, '').slice(0, 6); if (t) fit('plate', t, '🔢 New number plate fitted.')(); }; } },
        { label: '⚡ Performance upgrade (+10% speed & acceleration)', sub: v.tuned ? 'Installed' : fmtQAR(15000), disabled: !!v.tuned, action: async () => { G.ui.closeAll(); const r = await G.eco.buy('tune', v.id, { what: 'perf' }); if (r.ok) { G.ui.toast('⚡ Performance upgrade installed. Call the car to drive it (V).'); this.refreshOwned(v.id); } } },
        { label: '🎨 Repaint', sub: fmtQAR(2500), action: () => G.ui.menu({ title: 'Choose a new colour', swatches: true, items: PAINTS.map(col => ({ label: col, swatch: col, action: async () => { G.ui.closeAll(); const r = await G.eco.buy('tune', v.id, { what: 'paint', color: col }); if (r.ok) { G.ui.toast('🎨 Fresh paint! Call the car to see it (V).'); this.refreshOwned(v.id); } } })) }) },
      ] });
    } }; }) });
  }
  refreshOwned(id) { const G = this.G; const old = G.vehicles.list.find(o => o.recId === id); if (old && G.player.vehicle !== old) G.vehicles.remove(old); }
  hospitalMenu() {
    const G = this.G, S = G.state;
    G.ui.menu({ title: '🏥 Doha General Hospital', items: [{ label: 'Full check-up & treatment', sub: fmtQAR(100), action: () => { if (G.eco.spend(100, 'Hospital')) { S.health = 100; G.ui.toast('❤ You feel much better, Alhamdulillah.'); G.ui.closeAll(); } } }, { label: 'Visit patients (community service)', sub: '+20 Hasanat (once a day)', action: () => { if (S.visitDay === S.day) { G.ui.toast('You already visited patients today.'); return; } S.visitDay = S.day; G.eco.deed(20, 'Visited the sick at the hospital', 'kindness'); G.ui.closeAll(); } }] });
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
  repairCar() {
    const G = this.G, S = G.state;
    const v = G.vehicles.list.find(o => o.recId === S.activeCar);
    if (!v || v.damage < 1) { G.ui.toast('Your car does not need repairs.'); return; }
    if (G.eco.spend(300, 'Car repair')) { v.damage = 0; const r = S.vehicles.find(o => o.id === S.activeCar); if (r) r.damage = 0; G.ui.toast('🔧 Your car is fully repaired.'); }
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
  businessMenu(poi) {
    const G = this.G, S = G.state, b = poi.business;
    const partner = (G.net?.partners || []).find(x => x.biz === poi.id && x.uid === G.net.me?.id);
    if (S.businesses.includes(poi.id)) {
      const d = S.bizData[poi.id] || { staff: 0, level: 1 };
      const income = Math.round(b.income * (1 + BIZ_RULES.staffBonus * d.staff) * (1 + BIZ_RULES.levelBonus * (d.level - 1)));
      const expandCost = Math.round(b.price * BIZ_RULES.expandFactor * d.level);
      const partners = (G.net?.partners || []).filter(x => x.biz === poi.id && x.owner === G.net.me?.id).map(x => x.partnerName);
      G.ui.menu({ title: '🏪 ' + poi.name + ' (yours)', subtitle: `Level ${d.level} · ${d.staff} staff · about ${fmtQAR(income)}/day, paid to your bank at midnight.${partners.length ? ' Partners: ' + partners.join(', ') : ''} Treat your staff fairly and pay them on time.`, items: [
        { label: 'Work a shift with your staff (2h)', sub: `+${fmtQAR(Math.round(b.income * 0.15))} extra`, action: () => this.workShift(poi, 2, Math.round(b.income * 0.15), 'Business shift') },
        { label: `👔 Hire an employee (${d.staff}/${BIZ_RULES.maxStaff})`, sub: `${fmtQAR(BIZ_RULES.hire)} · +8% daily profit`, disabled: d.staff >= BIZ_RULES.maxStaff, action: async () => { G.ui.closeAll(); const r = await G.eco.buy('hire', poi.id); if (r.ok) { G.ui.toast('👔 New employee hired. Fair wages, paid on time!'); } } },
        { label: `🏗 Expand to level ${d.level + 1}`, sub: d.level >= BIZ_RULES.maxLevel ? 'Maximum size' : `${fmtQAR(expandCost)} · +40% daily profit`, disabled: d.level >= BIZ_RULES.maxLevel, action: async () => { G.ui.closeAll(); const r = await G.eco.buy('expand', poi.id); if (r.ok) G.ui.missionBanner('🏗 ' + poi.name, `Expanded to level ${d.level + 1}!`, true); } },
        { label: '🤝 Invite a nearby player as a 30% partner', sub: G.net?.online ? 'They pay 30% of the price to you and receive 30% of daily profit' : 'Online only', disabled: !G.net?.online, action: () => this.partnerInvite(poi) },
        { label: 'Give staff a bonus', sub: `${fmtQAR(500)} · +40 Hasanat`, action: () => { G.eco.donate(500, 'Staff bonus', 40, 'Rewarded your staff generously', 'fairness'); } },
        { label: 'Donate today\'s leftovers to workers', sub: '+25 Hasanat (once a day)', action: () => { if (S.leftDay === S.day) { G.ui.toast('Already donated today.'); return; } S.leftDay = S.day; G.eco.deed(25, 'Donated food leftovers to workers', 'feeding'); } },
      ] });
    } else if (partner) {
      G.ui.menu({ title: '🤝 ' + poi.name, subtitle: `You are a 30% partner with ${partner.ownerName}. Your share of the profit is paid to your bank each day.`, items: [{ label: 'Work a shift with the team (2h)', sub: `+${fmtQAR(Math.round(b.income * 0.1))}`, action: () => this.workShift(poi, 2, Math.round(b.income * 0.1), 'Partner shift') }] });
    } else {
      G.ui.confirm(`Buy ${poi.name} for ${fmtQAR(b.price)}?`, `Expected profit ~${fmtQAR(b.income)} per day (paid at midnight). Halal business only.`, async () => {
        G.ui.closeAll();
        const r = await G.eco.buy('business', poi.id);
        if (r.ok) { G.ui.missionBanner('🏪 ' + poi.name, 'Mabrouk! You are now the owner.', true); G.audio.success(); G.eco.save(true); }
      });
    }
  }
  partnerInvite(poi) {
    const G = this.G;
    const near = G.net.nearby(25);
    if (!near.length) { G.ui.toast('No other player is nearby. Ask a friend to come to your business first.'); return; }
    G.ui.menu({ title: '🤝 Invite a partner', subtitle: 'Choose a player near you.', items: near.map(p => ({ label: p.name, action: async () => { G.ui.closeAll(); const r = await G.net.act('bizinvite', { to: p.id, biz: poi.id }); G.ui.toast(r.ok ? `📨 Partnership offer sent to ${p.name}.` : '⚠ ' + r.err); } })) });
  }
  homeMenu(poi) {
    const G = this.G, S = G.state;
    const furn = S.furniture[poi.id] || {};
    const buyF = item => async () => { G.ui.closeAll(); const r = await G.eco.buy('furniture', item, { prop: poi.id }); if (r.ok) this.exit(); };
    G.ui.menu({ title: '🏠 ' + poi.name, items: [
      { label: S.home === poi.id ? '✅ This is your home (spawn point)' : 'Set as my home', action: () => { S.home = poi.id; G.ui.toast('🏠 Home set.'); G.ui.closeAll(); } },
      { label: furn.chandelier ? '✅ Crystal chandelier' : 'Buy a crystal chandelier', sub: furn.chandelier ? '' : fmtQAR(4500), disabled: !!furn.chandelier, action: buyF('chandelier') },
      { label: furn.art ? '✅ Islamic geometric art panel' : 'Buy Islamic geometric art panel', sub: furn.art ? '' : fmtQAR(1800), disabled: !!furn.art, action: buyF('art') },
      { label: 'Host a majlis for neighbours', sub: `${fmtQAR(300)} · +30 Hasanat (once a day)`, action: () => { if (S.majlisDay === S.day) { G.ui.toast('You already hosted guests today.'); return; } if (G.eco.donate(300, 'Hosting majlis', 30, 'Hosted neighbours with generosity', 'neighbours')) S.majlisDay = S.day; } },
    ] });
  }
}
