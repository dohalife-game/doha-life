// The people of Doha: a fixed cast with names, jobs and daily plans. They walk real routes, wait at crossings, go in and
// out of buildings, sit in cafés and on benches, meet friends, pray on time, drive and park, and react to the weather and to you.
import * as THREE from 'three';
import { Character, randomLook } from './character.js';
import { GeoAccum } from './geo.js';
import { damp, angleDamp, clamp, mulberry32, wrapAngle } from './util.js';
import { snap, route, doors, greenToWalk, blocked } from './walks.js';
import { PRAYERS } from './config.js';

const pick = a => a[Math.floor(Math.random() * a.length)], close = (a, n, P) => { let s = 0; const w = a.map(d => { const q = 1 / (25 + Math.hypot(d.x - n.x, d.z - n.z)) ** 2 / (60 + Math.hypot(d.x - P.x, d.z - P.z)); s += q; return q; }); let r = Math.random() * s; for (let k = 0; k < a.length; k++) if ((r -= w[k]) <= 0) return a[k]; return a[0]; }, rnd = (a, b) => a + Math.random() * (b - a);
const GREET = ['Wa alaykum as-salam! 😊', 'Wa alaykum as-salam wa rahmatullah', 'Ahlan wa sahlan!', 'Peace be upon you too!', 'Marhaba! How are you?', 'Hala wallah!'];
const BUMP = ['Careful, please!', 'Hey! Watch where you\'re going!', 'Shwaya shwaya! (slowly)', 'Excuse me!'];
const CHAT = ['Did you try the new karak place?', 'Masha\'Allah, beautiful weather today.', 'See you at Maghrib prayer.', 'The traffic on the Corniche is crazy.', 'Let\'s go to the Souq tonight.', 'How is the family?', 'My son starts school next week.', 'The football match is tonight!', 'Alhamdulillah, all is well.', 'Come for dinner on Friday, in sha\'Allah.'];
const NM = ['Yousef', 'Khalid', 'Hamad', 'Omar', 'Faisal', 'Nasser', 'Ibrahim', 'Rashid', 'Jassim', 'Abdulrahman', 'Tariq', 'Bilal'], NW = ['Maryam', 'Noora', 'Hessa', 'Aisha', 'Latifa', 'Sara', 'Moza', 'Fatima', 'Reem', 'Amal'], NX = ['Ravi', 'Imran', 'Arjun', 'Joseph', 'Bikash', 'Samuel', 'Karim', 'Hassan', 'Dinesh', 'Marco', 'Anwar', 'Suresh'], NY = ['Priya', 'Grace', 'Maricel', 'Amina', 'Leila', 'Hana', 'Rosa', 'Salma'];
// role: what they do, how they look, and how much they like each activity
export const ROLES = {
  office: { n: 10, t: 'I work in an office in the city', k: null, f: {} }, engineer: { n: 5, t: 'I am an engineer. We build new roads', k: 'casual', f: { work: 1.5 } }, teacher: { n: 4, t: 'I am a teacher', k: null, f: { shop: 1.3 } }, shopkeeper: { n: 5, t: 'I have a small shop nearby', k: null, f: { work: 1.6 } },
  nurse: { n: 3, t: 'I am a nurse at the hospital', k: 'casual', f: { work: 1.3 } }, student: { n: 6, t: 'I am a student at the university', k: null, f: { seat: 2, eat: 1.5, work: 0.5 } }, builder: { n: 6, t: 'I work on a building site', k: 'casual', f: { work: 2, shop: 0.5, seat: 0.6 }, vest: 1 }, tourist: { n: 5, t: 'I am visiting Qatar. What a beautiful city', k: 'casual', f: { work: 0, mosque: 0.3, seat: 2.5, eat: 1.6, home: 0.4, walk: 2 } },
  parent: { n: 6, t: 'I take care of my family', k: null, f: { work: 0, shop: 3, errand: 2 } }, elder: { n: 5, t: 'I am retired, alhamdulillah', k: 'thobe', f: { work: 0, mosque: 3, seat: 3 } }, courier: { n: 3, t: 'I deliver food all over the city', k: 'casual', f: {}, carry: 1 }, cleaner: { n: 4, t: 'I keep the streets of Doha clean', k: 'casual', f: {}, vest: 1 }, jogger: { n: 3, t: 'I run every day. It keeps me healthy', k: 'casual', f: {}, run: 1 },
};
const WHY = { work: ['to work', 'I was at work'], home: ['home', 'I was at home'], eat: ['to eat something at', 'I had a good meal at'], shop: ['shopping at', 'I bought a few things at'], mosque: ['to the mosque to pray', 'I prayed at the mosque'], seat: ['to sit down for a moment', ''], errand: ['to do some paperwork at', 'I finished my paperwork at'], walk: ['for a walk', ''], car: ['back to my car', ''], shelter: ['inside, away from this weather', ''] };

function cast() { // the same people live in everybody's game
  const r = mulberry32(20260), out = []; for (const [role, R] of Object.entries(ROLES)) for (let k = 0; k < R.n; k++) {
    const look = randomLook(r, R.k || (r() < 0.45 ? 'thobe' : r() < 0.7 ? 'abaya' : 'casual')); if (role === 'elder') { look.age = 'elder'; look.hairColor = '#d9d6cf'; } else if (look.age === 'elder' && (R.run || R.vest)) look.age = 'adult';
    if (R.vest) { Object.assign(look, { female: false, outfit: 'casual', top: 'jacket', cloth: role === 'cleaner' ? '#3f9a56' : '#e8862a', topCol2: '#e8e04a', head: 'cap', headCol: role === 'cleaner' ? '#2f6b3a' : '#f2d21c', hair: 'short', shoes: 'sneaker', shoeCol: '#3a3028' }); }
    if (R.run) Object.assign(look, { outfit: 'casual', top: 'tshirt', shoes: 'sneaker', bag: 'none', head: look.female ? 'shayla' : 'none', weight: -0.4 }); if (role === 'courier') Object.assign(look, { top: 'tshirt', cloth: '#c2402a', head: 'cap', headCol: '#c2402a', female: false, hair: 'short' }); if (role === 'nurse') Object.assign(look, { top: 'shirt', cloth: '#9fd0d8' });
    const loc = look.outfit !== 'casual', N = loc ? (look.female ? NW : NM) : look.female ? NY : NX; out.push({ id: out.length, role, look, name: N[Math.floor(r() * N.length)], umb: r() < 0.55, busy: false, char: null, met: 0 });
  } return out;
}

export class Pedestrian {
  constructor(G, look, char) {
    this.G = G; this.char = char || new Character(look); this.root = this.char.root; this.pos = new THREE.Vector3(); this.yaw = 0; this.speed = 0; this.want = look.age === 'elder' ? 0.85 : 1.15 + Math.random() * 0.35;
    this.state = 'plan'; this.t = 0; this.mode = 'move'; this.timer = 0; this.path = null; this.i = 0; this.last = null; this.lat = (Math.random() - 0.5) * 0.8; this.stuck = 0;
  }
}

// ---------- things people hold ----------
let GEO = null; const vm = () => GEO.m;
function props() {
  if (GEO) return GEO; GEO = { m: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }) };
  const make = parts => { const p = [], n = [], c = [], col = new THREE.Color(); for (const [g, hex, x, y, z, rx = 0, rz = 0] of parts) { const h = g.index ? g.toNonIndexed() : g; h.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z)); p.push(...h.attributes.position.array); n.push(...h.attributes.normal.array); col.set(hex); for (let k = 0; k < h.attributes.position.count; k++) c.push(col.r, col.g, col.b); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return o; };
  const B = (a, b, c) => new THREE.BoxGeometry(a, b, c), Y = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
  for (const [k, c] of [['umb0', '#1d2a3a'], ['umb1', '#8a1c34'], ['umb2', '#2f6b5a']]) GEO[k] = make([[Y(0.009, 0.009, 0.95, 6), '#5a5d61', 0, 0.42, 0], [Y(0.02, 0.018, 0.12, 8), '#2a1c12', 0, -0.04, 0], [new THREE.ConeGeometry(0.58, 0.24, 10, 1, true), c, 0, 0.9, 0]]);
  GEO.bag = make([[B(0.26, 0.3, 0.1), '#f1ece0', 0, -0.42, 0], [B(0.262, 0.07, 0.102), '#8a1c34', 0, -0.4, 0], [B(0.1, 0.12, 0.008), '#c9b48a', 0, -0.22, 0.03], [B(0.1, 0.12, 0.008), '#c9b48a', 0, -0.22, -0.03]]);
  GEO.box = make([[B(0.34, 0.26, 0.34), '#c2402a', 0, 1.21, 0.43], [B(0.345, 0.05, 0.345), '#f4efe2', 0, 1.25, 0.43]]);
  GEO.broom = make([[Y(0.013, 0.013, 1.35, 7), '#a9824f', 0.02, 0.76, 0.46, -0.28, 0], [B(0.34, 0.14, 0.07), '#3b7f4c', 0.06, 0.12, 0.65]]);
  GEO.cup = make([[Y(0.032, 0.024, 0.085, 10), '#f4efe2', 0, 0, 0], [Y(0.0285, 0.0285, 0.004, 10), '#8a5a2c', 0, 0.041, 0]]);
  GEO.phone = make([[B(0.074, 0.15, 0.009), '#15171a', 0, 0, 0], [B(0.066, 0.138, 0.002), '#9fc4e8', 0, 0, -0.0055]]);
  GEO.table = make([[Y(0.36, 0.36, 0.03, 18), '#6b4527', 0, 0.74, 0], [Y(0.03, 0.03, 0.7, 8), '#2b2e33', 0, 0.38, 0], [Y(0.24, 0.26, 0.03, 14), '#2b2e33', 0, 0.02, 0], [Y(0.018, 0.018, 1.5, 6), '#d8d2c2', 0, 1.5, 0], [new THREE.ConeGeometry(1.25, 0.42, 8, 1, true), '#8a1c34', 0, 2.36, 0], ...[-1, 1].flatMap(s => [[B(0.42, 0.04, 0.42), '#b98a52', s * 0.82, 0.46, 0], [B(0.04, 0.46, 0.42), '#b98a52', s * 1.02, 0.71, 0], ...[-1, 1].flatMap(a => [-1, 1].map(b => [B(0.03, 0.45, 0.03), '#2b2e33', s * 0.82 + a * 0.18, 0.225, b * 0.18]))]), ...[-1, 1].map(s => [Y(0.032, 0.024, 0.085, 8), '#f4efe2', s * 0.17, 0.8, 0.08])]);
  { const W = '#aeb4ba', p = [[Y(0.018, 0.018, 0.56, 8), '#c62828', 0, 1.0, 0.42, 0, Math.PI / 2], [B(0.54, 0.015, 0.78), W, 0, 0.52, 0.9], [B(0.46, 0.012, 0.7), W, 0, 0.2, 0.92]];
    for (const s of [-1, 1]) { p.push([B(0.02, 0.02, 0.22), W, s * 0.27, 0.98, 0.5], [B(0.015, 0.015, 0.8), W, s * 0.27, 0.95, 0.9], [B(0.012, 0.012, 0.8), W, s * 0.27, 0.74, 0.9], [B(0.025, 0.45, 0.025), W, s * 0.24, 0.3, 0.55], [B(0.025, 0.45, 0.025), W, s * 0.2, 0.3, 1.25], [Y(0.05, 0.05, 0.035, 10), '#1b1c1e', s * 0.22, 0.05, 0.55, 0, Math.PI / 2], [Y(0.05, 0.05, 0.035, 10), '#1b1c1e', s * 0.18, 0.05, 1.25, 0, Math.PI / 2]); for (let k = 0; k < 8; k++) p.push([B(0.012, 0.42, 0.012), W, s * 0.27, 0.73, 0.52 + k * 0.105]); }
    for (let k = 0; k < 7; k++) p.push([B(0.012, 0.42, 0.012), W, -0.26 + k * 0.087, 0.73, 1.3], [B(0.012, 0.3, 0.012), W, -0.26 + k * 0.087, 0.8, 0.5]); p.push([B(0.56, 0.015, 0.015), W, 0, 0.95, 1.3], [B(0.56, 0.015, 0.015), W, 0, 0.95, 0.5]); GEO.cart = make(p); }
  for (const k in GEO) if (k !== 'm') GEO[k].userData.keep = true; return GEO;
}
// show or hide something in a person's hands
export function propMesh(what) { const m = new THREE.Mesh(props()[what], vm()); m.userData.keepGeo = true; return m; }
export function hold(n, what) {
  if (n.held === what) return; n.held = what; if (n.prop) { n.prop.removeFromParent(); n.prop = null; } if (!what) return; const g = props(), m = n.prop = new THREE.Mesh(g[what === 'umb' ? 'umb' + (n.id || 0) % 3 : what], vm()), B = n.char.B; m.userData.keep = true;
  if (what === 'umb') { m.position.set(-0.185, 1.26, 0.37); n.char.body.add(m); } else if (what === 'bag') B.wrL.add(m); else if (what === 'phone') { m.position.set(0.012, -0.09, 0.035); m.rotation.set(0.5, 0, 0); B.wrR.add(m); } else if (what === 'cup') { m.position.set(0.01, -0.08, 0.05); B.wrR.add(m); } else n.char.body.add(m);
}

export class NPCManager {
  constructor(G) {
    this.G = G; this.list = []; this.group = new THREE.Group(); G.scene.add(this.group); this.target = 34; this.spawnT = 0; this.cast = cast(); this.cross = new Map(); this.seats = []; this.seatT = 0; this.terr = new Set(); this.talkTo = null; this.plans = 0; this.first = 2.5;
  }
  setCount(n) { this.target = n; }
  add(ped) { this.list.push(ped); this.group.add(ped.root); return ped; }
  remove(ped) {
    const i = this.list.indexOf(ped); if (i >= 0) this.list.splice(i, 1); this.group.remove(ped.root); if (ped.seat) { ped.seat.who = null; ped.seat = null; } if (ped.friend?.lead === ped) { ped.friend.lead = null; ped.friend.state = 'plan'; }
    if (ped.who) { hold(ped, null); ped.who.busy = false; ped.root.visible = true; } else ped.char.dispose();
  }
  near(p, r) { return this.list.filter(n => n.state !== 'inside' && n.state !== 'gone' && Math.abs(n.pos.x - p.x) < r && Math.abs(n.pos.z - p.z) < r); }
  get hour() { return this.G.state.time / 60; }
  get wild() { const e = this.G.env; return e.rain > 0.35 ? 'rain' : e.sand > 0.4 ? 'sand' : null; }

  // ---------- who is out ----------
  person(filter) { const f = this.cast.filter(c => !c.busy && (!filter || filter(c))), h = this.hour; const ok = f.filter(c => c.role === 'jogger' ? h > 5 && h < 8.5 || h > 16 && h < 22 : c.role === 'cleaner' ? h > 5 && h < 18 : c.role === 'builder' ? h > 4.5 && h < 21 : true); return pick(ok.length ? ok : f); }
  embody(c) { c.busy = true; if (!c.char) c.char = new Character(c.look); const n = new Pedestrian(this.G, c.look, c.char); Object.assign(n, { who: c, name: c.name, role: c.role, id: c.id }); const R = ROLES[c.role]; if (R.run) n.want = 2.9; if (R.carry) n.want = 1.75; if (c.role === 'cleaner') { n.want = 0.75; hold(n, 'broom'); } return n; }
  spawn(P) {
    const c = this.person(); if (!c) return null; const W = this.G.world, cam = this.G.camera.position, f = this.G.camera.getWorldDirection(new THREE.Vector3()), seen = (x, z) => { const d = Math.hypot(x - cam.x, z - cam.z); return d < 95 && ((x - cam.x) * f.x + (z - cam.z) * f.z) / d > 0.3; }; let n = null;
    if (this.first <= 0 && Math.random() < 0.65) { const l = [...doors(W, P.x, P.z, 115), ...this.places(P, 120)].filter(d => Math.hypot(d.x - P.x, d.z - P.z) > 12); const d = l.length && close(l, P, P); if (d) { n = this.embody(c); this.atDoor(n, d); n.last = d.kind; n.from = d; this.add(n); this.plan(n); } }
    if (!n) for (let k = 0; k < 14 && !n; k++) { const a = Math.random() * 6.283, r = (this.first > 0 ? 10 : 35) + Math.random() ** 1.4 * 105, s = snap(W, P.x + Math.cos(a) * r, P.z + Math.sin(a) * r, 40); if (!s || blocked(W, s.e, s.side) > 0.2) continue; const p = route(W, s, { ...s, s: Math.min(s.e.len, s.s + 0.01) }, 0)?.[0]; if (!p || !W.isLand(p.x, p.z) || Math.hypot(p.x - P.x, p.z - P.z) < 9 || this.first <= 0 && seen(p.x, p.z)) continue; n = this.embody(c); n.pos.set(p.x, 0, p.z); this.add(n); this.plan(n); }
    if (n && n.role !== 'cleaner' && n.role !== 'jogger' && n.role !== 'courier' && Math.random() < 0.24) { const q = this.person(o => o.look.female === c.look.female && o.role !== 'cleaner' && o.role !== 'jogger' && o.role !== 'courier'); if (q) { const m = this.embody(q); m.pos.copy(n.pos); m.lead = n; n.friend = m; m.state = 'follow'; m.want = n.want = Math.min(n.want, m.want); this.add(m); } }
    if (n) n.pos.y = W.heightAt(n.pos.x, n.pos.z); return n;
  }
  atDoor(n, d) { n.pos.set(d.x - d.nx * 0.6, 0, d.z - d.nz * 0.6); n.yaw = Math.atan2(d.nx, d.nz); n.root.position.copy(n.pos); n.pos.y = this.G.world.heightAt(d.x, d.z); }
  // a driver gets out of the car that has just been parked
  fromCar(c) { const p = this.person(o => !['cleaner', 'jogger', 'courier', 'tourist'].includes(o.role) && (!o.look.female || Math.random() < 0.4)); if (!p) return null; const n = this.embody(p), v = c.v, d = v.doorWorld(new THREE.Vector3()), f = v.forward, r = { x: -f.z, z: f.x }, L = v.spec.len / 2 + 0.8, W2 = v.spec.w / 2; n.car = c; n.pos.copy(d); n.yaw = v.heading; this.add(n); const back = [{ x: v.pos.x - f.x * L - r.x * (W2 + 0.4), z: v.pos.z - f.z * L - r.z * (W2 + 0.4) }, { x: v.pos.x - f.x * L + r.x * (W2 + 0.9), z: v.pos.z - f.z * L + r.z * (W2 + 0.9) }]; n.pre = back; n.back = [...back].reverse(); n.back.push({ x: d.x, z: d.z }); this.plan(n); return n; }

  // ---------- where to go ----------
  places(P, r) { const K = { restaurant: 'eat', cafe: 'eat', grocery: 'shop', clothing: 'shop', mall: 'shop', trader: 'shop', bank: 'errand', hospital: 'errand', charity: 'errand', jobs: 'errand', realty: 'errand', office: 'work', mosque: 'mosque', hotel: 'home', property: 'home', petrol: 'shop', dealer: 'errand' }; return this.G.world.pois.filter(p => K[p.type] && Math.hypot(p.x - P.x, p.z - P.z) < r).map(p => p.door ||= { x: p.x - Math.sin(p.rot) * 1.5, z: p.z - Math.cos(p.rot) * 1.5, nx: Math.sin(p.rot), nz: Math.cos(p.rot), kind: K[p.type], name: p.name, poi: p }); }
  weights(n) {
    const h = this.hour, m = this.G.state.time, S = this.G.state, w = h < 5 ? { home: 6, walk: 1 } : h < 9 ? { work: 5, eat: 1, seat: 0.3, walk: 0.6, home: 0.3 } : h < 12 ? { work: 2, shop: 2, errand: 2, eat: 1, seat: 1, walk: 0.5 } : h < 14 ? { eat: 4, work: 1.5, shop: 1, home: 0.6 } : h < 17 ? { work: 1.5, home: 2.5, shop: 2, eat: 1, errand: 0.8 } : h < 22.3 ? { shop: 3, eat: 4, seat: 2.5, home: 1.6, walk: 1.5 } : { home: 6, eat: 1, walk: 0.7 };
    const pr = PRAYERS.some(p => m > p.t - 9 && m < p.t + 8); if (pr) w.mosque = n.who?.look.female ? 1.5 : 7; if (this.G.cal.ramadan && m > PRAYERS[0].t && m < PRAYERS[3].t) w.eat = 0; const f = ROLES[n.role]?.f || {}; for (const k in w) w[k] *= f[k] ?? 1; if (n.last && w[n.last]) w[n.last] *= 0.12; if (this.wild) w.seat = w.walk = 0; return w;
  }
  plan(n, force) { // choose a goal and the way there
    const G = this.G, W = G.world, R = ROLES[n.role] || {}; n.path = null; n.goal = null; n.mode = 'move'; force ||= n.force; let kind = force; if (n.role === 'cleaner' || n.role === 'jogger') kind ||= 'walk'; if (n.role === 'courier') kind ||= n.load ? 'home' : 'eat'; if (n.car && n.visited) kind = 'car';
    if (this.plans > 1) { n.state = 'plan'; n.timer = 0; n.force = force; return; } n.force = null; this.plans++; // a few routes per frame at most
    if (!kind) { const w = this.weights(n); let s = 0; for (const k in w) s += w[k]; let q = Math.random() * s; for (const k in w) if ((q -= w[k]) <= 0) { kind = k; break; } kind ||= 'walk'; if (n.car && kind === 'walk') kind = 'shop'; }
    const at = snap(W, n.pos.x, n.pos.z, 70); if (!at) { n.state = 'wander'; n.home = { x: n.pos.x, z: n.pos.z }; n.target = null; return; }
    const P = G.player.vehicle ? G.player.vehicle.pos : G.player.pos, far = d => { const q = Math.hypot(d.x - n.pos.x, d.z - n.pos.z); return q > 22 && q < 330 && Math.hypot(d.x - P.x, d.z - P.z) < 230; }; let g = null;
    if (kind === 'car') { const v = n.car.v; g = { kind, x: n.back[0].x, z: n.back[0].z, post: n.back, name: v.model.name }; }
    else if (kind === 'seat' || kind === 'eat' && !this.wild && Math.random() < 0.7) { const s = this.seats.filter(q => !q.who && q.kind === (kind === 'eat' ? 'cafe' : 'bench') && far(q)); const q = s.length && close(s, n.pos, P); if (q) { q.who = n; n.seat = q; g = { kind, x: q.fx, z: q.fz, seat: q, name: q.name }; } }
    if (!g && kind === 'shelter') { const l = [...doors(W, n.pos.x, n.pos.z, 90), ...this.places(n.pos, 110)].sort((a, b) => Math.hypot(a.x - n.pos.x, a.z - n.pos.z) - Math.hypot(b.x - n.pos.x, b.z - n.pos.z)); if (l[0]) g = { ...l[Math.floor(Math.random() * Math.min(3, l.length))], kind, door: true }; }
    if (!g && !['walk', 'seat', 'car'].includes(kind)) { const K = { work: ['office', 'ind', 'civic'], home: ['home'], eat: ['shop'], shop: ['shop'], mosque: ['mosque'], errand: ['civic'] }[kind] || [], near = kind === 'shelter' ? 90 : 330; const l = [...this.places(n.pos, near).filter(d => d.kind === kind), ...doors(W, n.pos.x, n.pos.z, 200, K)].filter(far); if (kind === 'mosque') l.sort((a, b) => Math.hypot(a.x - n.pos.x, a.z - n.pos.z) - Math.hypot(b.x - n.pos.x, b.z - n.pos.z)); const named = l.filter(d => d.poi), d = kind === 'mosque' ? l[0] : named.length && Math.random() < 0.6 ? close(named, n.pos, P) : l.length && close(l, n.pos, P); if (d) g = { ...d, kind, door: true }; }
    if (!g) { for (let k = 0; k < 8 && !g; k++) { const a = Math.random() * 6.283, r = rnd(50, 150), s = snap(W, n.pos.x + Math.cos(a) * r, n.pos.z + Math.sin(a) * r, 50); if (s && blocked(W, s.e, s.side) < 0.2) g = { kind: 'walk', s }; } }
    if (!g) { n.state = 'gone'; return; } const e0 = g.via || g, to = g.s || snap(W, e0.x, e0.z, 70), p = route(W, at, to, n.lat); if (!p) { if (n.seat) { n.seat.who = null; n.seat = null; } n.fails = (n.fails || 0) + 1; n.state = n.fails > 3 ? 'gone' : 'plan'; n.timer = 0.6; return; } n.fails = 0;
    if (!force && !n.car && n.role !== 'jogger' && n.role !== 'cleaner') { let L = 0; for (let k = 1; k < p.length; k++) L += Math.hypot(p[k].x - p[k - 1].x, p[k].z - p[k - 1].z); if (L > 210 && (n.tries = (n.tries || 0) + 1) < 6) { if (n.seat) { n.seat.who = null; n.seat = null; } n.goal = null; n.state = 'plan'; n.timer = 0; return; } n.tries = 0; } // too far on foot: think of something closer
    if (n.pre) { p.unshift(...n.pre); n.pre = null; } if (g.post) p.push(...g.post); else if (g.door) p.push(g.via || { x: g.x + g.nx * 1.6, z: g.z + g.nz * 1.6 }, { x: g.x - g.nx * 0.7, z: g.z - g.nz * 0.7, free: true }); else if (g.seat) p.push({ x: g.x, z: g.z });
    while (p.length > 1 && !p[1].cross && !p[0].cross && Math.hypot(p[1].x - n.pos.x, p[1].z - n.pos.z) < Math.hypot(p[1].x - p[0].x, p[1].z - p[0].z)) p.shift(); if (n.from) { const d = n.from; if (d.via) p.unshift(d.via); p.unshift({ x: d.x + d.nx * (d.via ? 0.9 : 1.7), z: d.z + d.nz * (d.via ? 0.9 : 1.7), free: true }); n.from = null; } n.path = p; n.i = 0; n.goal = g; n.state = 'go'; n.on = false; n.stuck = 0; void R;
  }

  // ---------- café terraces and benches ----------
  findSeats(P) {
    const W = this.G.world; this.seats = this.seats.filter(s => s.who || Math.hypot(s.x - P.x, s.z - P.z) < 260 && (s.kind === 'cafe' || W.tiles.has(s.tile))); const have = new Set(this.seats.map(s => s.key));
    for (const t of W.tiles.values()) if (t.done && t.benches && Math.abs(t.cx - P.x) < 380 && Math.abs(t.cz - P.z) < 380) t.benches.forEach((b, k) => { if (Math.hypot(b.x - P.x, b.z - P.z) > 200) return; const s = Math.sin(b.rot), c = Math.cos(b.rot); for (const u of [-0.42, 0.42]) { const key = t.k + 'b' + k + u; if (!have.has(key)) this.seats.push({ key, tile: t.k, kind: 'bench', x: b.x + u * c, z: b.z - u * s, fx: b.x + u * c + s * 0.75, fz: b.z - u * s + c * 0.75, yaw: b.rot, who: null }); } });
    for (const p of W.pois) if ((p.type === 'cafe' || p.type === 'restaurant') && !this.terr.has(p.id) && Math.hypot(p.x - P.x, p.z - P.z) < 190 && W.ready(p.x, p.z)) this.terrace(p);
    for (const p of W.pois) if (p.terrace && Math.hypot(p.x - P.x, p.z - P.z) < 190) for (const s of p.terrace) if (!have.has(s.key)) this.seats.push(s);
  }
  terrace(p) { // tables in front of the café where there is really room for them
    this.terr.add(p.id); const W = this.G.world, c = Math.cos(p.rot), s = Math.sin(p.rot), t = { x: 0, z: 0 }; p.terrace = []; let k = 0;
    for (const u of [3.4, -3.4, 6.3, -6.3]) for (const v of [0.4, 1.4]) { if (p.terrace.length > 5 || p.terrace.some(q => q.u === u)) continue; const x = p.x + u * c + v * s, z = p.z - u * s + v * c; t.x = x; t.z = z; W.col.resolve(t, 1.15, 0.1, 2); if (Math.hypot(t.x - x, t.z - z) > 0.02 || W.roadAt(x, z, 1.5) || !W.isLand(x, z)) continue;
      const m = new THREE.Mesh(props().table, vm()); m.position.set(x, W.heightAt(x, z) - 0.02, z); m.rotation.y = p.rot; m.castShadow = m.receiveShadow = true; W.group.add(m); W.col.circle(x, z, 0.42, 1); for (const e of [-1, 1]) { const sx = x + e * 0.8 * c, sz = z - e * 0.8 * s; p.terrace.push({ u, key: p.id + 't' + k++, kind: 'cafe', name: p.name, poi: p, x: sx, z: sz, fx: sx + s * 0.75, fz: sz + c * 0.75, yaw: p.rot - e * Math.PI / 2, who: null }); } }
  }

  // ---------- reactions ----------
  pushPlayer(pp) {
    for (const n of this.list) { if (n.state === 'inside') continue; const dx = pp.x - n.pos.x, dz = pp.z - n.pos.z, d = Math.hypot(dx, dz); if (d < 0.6 && d > 1e-4) { pp.x = n.pos.x + dx / d * 0.6; pp.z = n.pos.z + dz / d * 0.6; if (this.G.player.speedH > 5 && !n.bumped) { n.bumped = 3; this.G.ui.bubble(n, pick(BUMP), 2.5); if (!n.special && n.state !== 'seat') { this.pause(n, 'react', 1.5); } } } }
  }
  onCarBump(other) { if (other && other.ai) { other.ai.stunned = 2.5; this.G.audio.horn(other.pos, 0.6); } }
  pause(n, st, t) { if (!['react', 'meet', 'chat', 'flee', 'down'].includes(n.state)) n.back0 = n.state; n.state = st; n.timer = t; }
  resume(n) { n.mode = 'move'; n.face = undefined; n.state = n.back0 || 'plan'; n.back0 = null; if (n.state === 'go' && !n.path) n.state = 'plan'; }
  facePlayer(n) { const P = this.G.player.pos; n.face = Math.atan2(P.x - n.pos.x, P.z - n.pos.z); }
  greet(n) {
    const me = this.G.state.name || this.G.net?.me?.name, w = n.who; this.G.ui.bubble(n, w && w.met > 0 && me ? `${this.G.cal.greeting || `Ahlan ${me}!`} Good to see you again.` : this.G.cal.greeting && Math.random() < 0.6 ? this.G.cal.greeting : pick(GREET), 3); if (w) w.met++; n.known = true; if (n.special) return; if (n.state === 'seat') { n.wave = 2; return; } this.pause(n, 'react', 2.6); this.facePlayer(n); n.mode = 'wave';
  }
  where(n) { if (n.in) return n.say; const g = n.goal, W = WHY[g?.kind]; if (n.state === 'seat') return g?.kind === 'eat' ? `I am enjoying the food here at ${n.seat?.name || 'this café'}. Join us!` : 'I am just resting here and watching the city.'; if (!g || !W) return 'I am just walking around a little.'; return `I am going ${W[0]}${/ at$/.test(W[0]) ? ' ' + (g.name || 'a shop near here') : g.name && g.kind === 'work' ? ' at ' + g.name : ''}.` + (n.from0 ? ` ${n.from0}.` : ''); }
  talk(n) {
    const G = this.G, S = G.state, w = n.who, R = ROLES[n.role]; if (n.state !== 'seat') this.pause(n, 'chat', 60); this.facePlayer(n); this.talkTo = n; G.cell.meet(w); const say = (t, s = 4.5) => { G.ui.closeAll(); G.ui.bubble(n, t, s); n.timer = s + 0.5; n.mode = n.state === 'seat' ? n.mode : 'talk'; n.said = s; }, at = n.in || n.pos, near = t => { let b = null, bd = 1e9; for (const p of G.world.pois) if (t.includes(p.type) && p !== n.in) { const d = Math.hypot(p.x - at.x, p.z - at.z); if (d < bd) { bd = d; b = p; } } return b && [b, bd]; };
    const ask = (icon, name, types) => ({ label: `${icon} ${name}`, action: () => { const q = near(types); if (!q) { say('Sorry, I don\'t know one near here.'); return; } const [p, d] = q, a = Math.atan2(p.x - at.x, -(p.z - at.z)), dir = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round((a < 0 ? a + 6.283 : a) / 0.7854) % 8]; say(`Go to ${p.name}. It is ${d < 950 ? Math.round(d / 10) * 10 + ' metres' : (d / 1000).toFixed(1) + ' km'} ${dir} of here. I marked it on your map.`, 6); G.ui.waypoint = { x: p.x, z: p.z, name: p.name }; } });
    const m = S.time, pr = PRAYERS.find(p => m > p.t - 12 && m < p.t + 12), mood = this.wild === 'rain' ? 'Masha\'Allah, rain! We waited a long time for it.' : this.wild === 'sand' ? 'This sand gets everywhere. Let\'s go inside!' : pr ? `Alhamdulillah. It is time for ${pr.name} prayer.` : G.env.night > 0.6 ? 'Alhamdulillah, fine. The evenings are the best time here.' : pick(['Alhamdulillah, I am fine. And you?', 'Very well, thank you for asking!', 'A little tired, but alhamdulillah.', 'Great! I love this weather.']);
    const items = [{ label: '🙂 How are you?', action: () => say(mood) }, { label: n.in ? '🧭 What are you doing here?' : '🧭 Where are you going?', action: () => say(this.where(n), 5) }, { label: '💼 What do you do?', action: () => say(`My name is ${n.name}. ${R.t}.`, 5) }, { label: '🗺 Ask for directions', action: () => G.ui.menu({ title: `Ask ${n.name}`, subtitle: 'Where is the nearest…', items: [ask('🕌', 'Mosque', ['mosque']), ask('🍽', 'Restaurant or café', ['restaurant', 'cafe']), ask('🛒', 'Grocery', ['grocery', 'mall']), ask('⛽', 'Fuel station', ['fuel', 'petrol']), ask('🔧', 'Workshop', ['workshop']), ask('🏥', 'Hospital', ['hospital']), ask('🏦', 'Bank', ['bank'])] }) }];
    if (['builder', 'cleaner', 'courier'].includes(n.role) && n.state !== 'seat') items.push({ label: '💧 Give a bottle of water', sub: S.inventory.water ? `You have ${S.inventory.water}. Working outside is hot.` : 'You have none. Groceries sell water.', disabled: !S.inventory.water || n.drank, action: () => { S.inventory.water--; if (!S.inventory.water) delete S.inventory.water; n.drank = true; G.eco.deed(10, `Gave water to ${n.name}, who works outside`, 'kindness'); say('Shukran! May Allah reward you. It is so hot today.'); } });
    items.push({ label: '👋 Ma\'a salama (goodbye)', action: () => { say(pick(['Fi amanillah!', 'Ma\'a salama!', 'Take care, goodbye!']), 2.2); } }); G.ui.menu({ title: `${w?.look.female ? '🧕' : '🧔'} ${n.name}`, subtitle: `${w?.met > 1 ? 'You have met before. ' : ''}${n.state === 'seat' ? 'Sitting down' : n.in ? 'Here at ' + n.in.name : 'On the way ' + (WHY[n.goal?.kind]?.[0] || 'somewhere').replace(/ at$/, '')}`, items });
  }

  // ---------- every frame ----------
  update(dt) {
    const G = this.G, W = G.world; if (G.mode === 'inside') { this.group.visible = false; for (const n of this.list) if (n.state === 'inside') n.timer -= dt; return; } this.group.visible = true; this.plans = 0; this.cross.clear();
    const P = G.player.vehicle ? G.player.vehicle.pos : G.player.pos, wild = this.wild, act = this.list.filter(n => !n.special && n.state !== 'inside').length, all = this.list.filter(n => !n.special).length; if (this.seatT-- <= 0) { this.seatT = 50; this.findSeats(P); } if (this.first > 0 && W.ready(P.x, P.z)) this.first -= dt;
    if (this.lastP && Math.hypot(P.x - this.lastP.x, P.z - this.lastP.z) > 120) this.first = 2.5; this.lastP = { x: P.x, z: P.z };
    const want = Math.round(this.target * (wild ? 0.45 : 1) * (G.env.night > 0.8 ? (this.hour > 22 || this.hour < 4.5 ? 0.45 : 0.85) : 1)); this.spawnT += dt; if (act < want && all < want * 1.6 + 4 && this.spawnT > (this.first > 0 ? 0.05 : 0.3)) { this.spawnT = 0; this.spawn(P); }
    const cam = G.camera.position, pv = G.player.vehicle;
    for (let k = this.list.length - 1; k >= 0; k--) {
      const n = this.list[k]; if (!n) continue; const dP = Math.hypot(n.pos.x - P.x, n.pos.z - P.z); if (!n.special && (dP > 190 || n.state === 'gone')) { this.remove(n); continue; }
      n.t += dt; if (n.bumped) n.bumped = Math.max(0, n.bumped - dt); if (!n.special) this.think(n, dt, dP, wild); if (n.state === 'inside') { n.root.visible = false; continue; }
      if (pv && Math.abs(pv.speed) > 8 && n.state !== 'down') { const dx = n.pos.x - pv.pos.x, dz = n.pos.z - pv.pos.z, d = Math.hypot(dx, dz), f = pv.forward, ahead = dx * f.x + dz * f.z; if (d < 2.2 && ahead > -2) { if (n.seat) { n.seat.who = null; n.seat = null; n.path = null; n.back0 = 'plan'; n.state = 'plan'; } this.pause(n, 'down', 4); G.onPedestrianHit(n, Math.abs(pv.speed)); } else if (d < 9 && ahead > 0 && n.state !== 'flee' && n.state !== 'seat' && !n.special) { this.pause(n, 'flee', 0.8); const lat = dx * -f.z + dz * f.x; n.fleeDir = { x: -f.z * Math.sign(lat || 1), z: f.x * Math.sign(lat || 1) }; if (Math.random() < 0.5) G.ui.bubble(n, 'Whoa!', 1.2); } }
      if (n.state !== 'down' && n.state !== 'seat' && !n.free) { const ox = n.pos.x, oz = n.pos.z; W.col.resolve(n.pos, 0.28, n.pos.y, 1.7); n.hit = Math.hypot(n.pos.x - ox, n.pos.z - oz) > 1e-4; }
      n.pos.y = W.heightAt(n.pos.x, n.pos.z); n.root.position.copy(n.pos); n.root.rotation.y = n.yaw; const dc = Math.hypot(n.pos.x - cam.x, n.pos.z - cam.z); n.root.visible = dc < 170; if (!n.root.visible) continue;
      const shadow = dc < 35; if (n._sh !== shadow) { n.char.setShadow(shadow); n._sh = shadow; } n.skip = (n.skip || 0) + dt; if (dc > 70 && n.skip < 0.1 || dc > 38 && n.skip < 0.03) continue; const adt = n.skip; n.skip = 0;
      let look = n.lookYaw || 0; if (!n.special) { const on = dP < 4.5 && !pv && n.state !== 'flee', a = on ? wrapAngle(Math.atan2(P.x - n.pos.x, P.z - n.pos.z) - n.yaw) : 0; n.lk = damp(n.lk || 0, Math.abs(a) < 1.7 ? clamp(a, -1, 1) : 0, 5, adt); look = n.lk; }
      n.char.update(adt, { speed: n.speed, mode: n.wave > 0 && n.state === 'seat' ? 'sitwave' : n.mode, phone: n.phone, deform: dc < 45, lookYaw: look, carry: n.carry || n.held === 'box', umb: n.held === 'umb', shield: n.shield, sip: n.sip, broom: n.held === 'broom' }); if (n.held === 'broom') n.prop.rotation.y = n.mode === 'sweep' ? Math.sin(n.char.time * 3) * 0.22 : 0; if (n.wave > 0) n.wave -= adt; const ph = n.phone && n.speed < 0.6 && (n.mode === 'move' || n.mode === 'sit'); if (ph && !n.held) hold(n, 'phone'); else if (!ph && n.held === 'phone') hold(n, null);
    }
  }
  apart(n, dt) { for (const o of this.list) { if (o === n || o.state === 'inside' || o === n.lead || o.lead === n) continue; const dx = n.pos.x - o.pos.x, dz = n.pos.z - o.pos.z; if (Math.abs(dx) > 0.75 || Math.abs(dz) > 0.75) continue; const d = Math.hypot(dx, dz) || 0.01; if (d < 0.75) { const s = Math.sin(n.yaw), c = Math.cos(n.yaw), k = (0.75 - d) * 2.4 * dt; n.pos.x += dx / d * k - c * k * 0.7; n.pos.z += dz / d * k + s * k * 0.7; } } }
  step(n, x, z, sp, dt) { const dx = x - n.pos.x, dz = z - n.pos.z, d = Math.hypot(dx, dz) || 1e-6; n.speed = damp(n.speed, Math.min(sp, d * 4 + 0.15), 5, dt); const st = Math.min(d, n.speed * dt); n.pos.x += dx / d * st; n.pos.z += dz / d * st; if (d > 0.12) n.yaw = angleDamp(n.yaw, Math.atan2(dx, dz), 8, dt); return d; }
  mayCross(n, p) {
    const G = this.G, { e, s, sig } = p.cross, need = e.w / Math.max(1.2, n.want) + 1, g = greenToWalk(e, s, sig, need); if (g === false) return false; const q = { x: (n.pos.x + p.x) / 2, z: (n.pos.z + p.z) / 2 }, pv = G.player.vehicle; if (pv && Math.abs(pv.speed) > 1.5) { const dx = q.x - pv.pos.x, dz = q.z - pv.pos.z, d = Math.hypot(dx, dz), a = (dx * pv.forward.x + dz * pv.forward.z) * Math.sign(pv.speed); if (d < 6 || a > 0 && a / Math.abs(pv.speed) < need && Math.abs(dx * -pv.forward.z + dz * pv.forward.x) < 5) return false; }
    for (const c of G.traffic.cars) { const dx = q.x - c.v.pos.x, dz = q.z - c.v.pos.z, d = Math.hypot(dx, dz); if (d > 75) continue; if (d < 3.5) return false; const tn = c.turn?.to.e === e || c.next?.e === e && d < 35; if (c.e !== e && !tn || c.speed < 0.8) continue; if (tn) { if (d < c.speed * 2.2 + 6) return false; continue; } const f = c.v.forward, a = dx * f.x + dz * f.z; if (a > -2 && a < (g ? 9 : c.speed * need + 5)) return false; } return true;
  }
  think(n, dt, dP, wild) {
    const G = this.G, W = G.world, R = ROLES[n.role] || {}; const hurry = wild && n.held !== 'umb', sp = hurry ? Math.max(3.3, n.want) : n.want; n.shield = wild === 'sand' && n.held !== 'box' && n.held !== 'broom'; if (n.state !== 'seat') n.sip = 0;
    if (wild === 'rain' && n.who?.umb && !n.held && n.state === 'go') hold(n, 'umb'); else if (wild !== 'rain' && n.held === 'umb') hold(n, null);
    if (wild && !n.sheltered && n.held !== 'umb' && !n.car && ['go', 'seat'].includes(n.state) && n.goal?.kind !== 'shelter' && n.goal?.kind !== 'mosque') { n.sheltered = true; if (n.seat) { n.seat.who = null; n.seat = null; n.sd = 0; if (n.held === 'cup' || n.held === 'phone') hold(n, null); } if (dP < 25 && Math.random() < 0.3) G.ui.bubble(n, wild === 'rain' ? 'Rain! Quick, inside!' : 'A sandstorm! Cover your face!', 2.5); this.plan(n, 'shelter'); } if (!wild) n.sheltered = false;
    n.free = !!n.from;
    switch (n.state) {
      case 'plan': n.speed = damp(n.speed, 0, 6, dt); n.timer -= dt; if (n.timer <= 0) this.plan(n); break;
      case 'go': {
        n.mode = 'move'; const p = n.path?.[n.i]; if (!p) { this.arrive(n); break; }
        if (p.cross) { if (!W.edges.has(p.cross.e)) { n.state = 'plan'; break; } let l = this.cross.get(p.cross.e); if (!l) this.cross.set(p.cross.e, l = []); l.push({ s: p.cross.s, on: n.on, sig: p.cross.sig, n }); if (!n.on) { n.wt = (n.wt || 0) + dt; n.ct = (n.ct || 0) - dt; if (n.ct <= 0) { n.ct = 0.25; n.ok = this.mayCross(n, p); } if (!n.ok) { n.speed = damp(n.speed, 0, 9, dt); n.yaw = angleDamp(n.yaw, Math.atan2(p.x - n.pos.x, p.z - n.pos.z), 6, dt); n.phone = n.wt > 5 && n.id % 3 === 0; break; } n.on = true; n.wt = 0; n.phone = false; } }
        const lastF = p.free; n.free = !!lastF; const bx = n.pos.x, bz = n.pos.z, d = this.step(n, p.x, p.z, p.cross ? Math.max(1.45, sp) : sp, dt); if (!p.cross && !lastF) this.apart(n, dt);
        if (d < (lastF || n.i === n.path.length - 1 ? 0.2 : 0.55)) { n.i++; n.on = false; n.ok = false; n.stuck = 0; break; }
        if (Math.hypot(n.pos.x - bx, n.pos.z - bz) < n.speed * dt * 0.4 || n.hit) n.stuck += dt; else n.stuck = Math.max(0, n.stuck - dt * 2); if (n.stuck > 1.2) { const s = n.id % 2 ? 1 : -1; n.pos.x += Math.cos(n.yaw) * s * dt * 1.5; n.pos.z -= Math.sin(n.yaw) * s * dt * 1.5; } if (n.stuck > 5) { n.stuck = 0; n.stk = (n.stk || 0) + 1; if (n.stk > 2 && dP > 30) n.state = 'gone'; else if (n.i < n.path.length - 1 && !n.path[n.i + 1].cross) n.i++; else { n.last = n.goal?.kind; n.state = 'plan'; } break; }
        if (R.run || p.cross) break; // small moments on the way
        if (n.role === 'cleaner') { n.sw = (n.sw ?? rnd(1, 5)) - dt; if (n.sw < 0) { this.pause(n, 'sweep', rnd(5, 11)); n.sw = rnd(3, 8); } break; } if (n.friend || wild || lastF || n.path[n.i + 1]?.free) break;
        if (Math.random() < dt * 0.01) { this.pause(n, 'idle', rnd(4, 11)); n.phone = Math.random() < 0.7; break; }
        if (!n.metT || n.t > n.metT) { const o = this.list.find(o => o !== n && o.state === 'go' && o.who && !o.friend && !ROLES[o.role].run && o.role !== 'cleaner' && Math.hypot(o.pos.x - n.pos.x, o.pos.z - n.pos.z) < 2.1 && !(o.path?.[o.i]?.cross || o.path?.[o.i]?.free)); if (o) { n.metT = n.t + 40; o.metT = o.t + 40; if (Math.random() < 0.3) { const t = rnd(7, 17); for (const [a, b] of [[n, o], [o, n]]) { this.pause(a, 'meet', t); a.mt = 0; a.mate = b; } if (dP < 14) G.ui.bubble(n, 'As-salamu alaykum, ' + o.name + '!', 2.5); } } }
        break;
      }
      case 'follow': { const l = n.lead; if (!l || l.state === 'gone') { n.lead = null; n.state = 'plan'; break; } if (l.state === 'inside') { n.state = 'inside'; n.timer = 1e9; break; } const s = Math.sin(l.yaw), c = Math.cos(l.yaw); if ((n.sdT = (n.sdT || 0) - dt) < 0) { n.sdT = 0.4; const on = k => W.isRoad(l.pos.x - c * k, l.pos.z + s * k); n.sd2 = on(n.sd2 || 0.95) && !on(-(n.sd2 || 0.95)) ? -(n.sd2 || 0.95) : n.sd2 || 0.95; } const side = l.path?.[l.i]?.free ? 0 : Math.sign(n.sd2 || 1) * 0.72, x = l.pos.x - c * side - s * (side ? 0.1 : 0.8), z = l.pos.z + s * side - c * (side ? 0.1 : 0.8), d = Math.hypot(x - n.pos.x, z - n.pos.z); n.mode = 'move'; n.free = !side; if (d > 0.25) this.step(n, x, z, l.speed + Math.min(2, d), dt); else { n.speed = damp(n.speed, l.speed, 6, dt); n.yaw = angleDamp(n.yaw, l.speed > 0.3 ? l.yaw : Math.atan2(l.pos.x - n.pos.x, l.pos.z - n.pos.z), 5, dt); n.pos.x += (x - n.pos.x) * Math.min(1, dt * 3); n.pos.z += (z - n.pos.z) * Math.min(1, dt * 3); } if (wild === 'rain' && n.who.umb && !n.held) hold(n, 'umb'); if (dP < 13 && Math.random() < dt * 0.05) G.ui.bubble(Math.random() < 0.5 ? n : l, pick(CHAT), 3); break; }
      case 'inside': { if (n.lead) { if (n.lead.state !== 'inside') { n.state = 'follow'; n.pos.copy(n.lead.pos); n.root.visible = true; } break; } n.timer -= dt * (wild ? 0.15 : 1); if (n.timer > 0) break; const g = n.goal; this.atDoor(n, g); n.from = g; n.root.visible = true; if (n.car && !n.visited) n.visited = true; this.plan(n); break; }
      case 'seat': {
        const s = n.seat; if (!s) { n.state = 'plan'; break; } n.timer -= dt; n.speed = 0; const out = n.timer < 0.7; n.sd = damp(n.sd ?? 0, out ? 0 : 1, 6, dt); n.mode = n.sd > 0.35 ? 'sit' : 'move'; n.pos.x = s.fx + (s.x - s.fx) * n.sd; n.pos.z = s.fz + (s.z - s.fz) * n.sd; n.yaw = angleDamp(n.yaw, s.yaw, 9, dt); if (s.kind === 'cafe') { if (n.sd > 0.9 && !out) hold(n, 'cup'); n.sip = Math.max(0, Math.sin(n.t * 0.55 + n.id)); if (out) hold(n, null); } else n.phone = n.id % 2 === 0;
        const o = this.list.find(q => q !== n && q.seat && q.state === 'seat' && Math.hypot(q.pos.x - n.pos.x, q.pos.z - n.pos.z) < 2); n.mode = n.mode === 'sit' && o && Math.sin(n.t * 0.6 + n.id) > 0.45 ? 'sittalk' : n.mode; if (o && dP < 11 && Math.random() < dt * 0.05) G.ui.bubble(n, pick(CHAT), 3);
        if (n.timer <= 0) { s.who = null; n.seat = null; n.sd = 0; n.mode = 'move'; hold(n, null); n.last = n.goal?.kind; n.from = null; n.visited = !!n.car; this.plan(n); } break;
      }
      case 'idle': n.mode = 'move'; n.speed = damp(n.speed, 0, 6, dt); n.timer -= dt; if (n.timer <= 0) { n.phone = false; this.resume(n); } break;
      case 'sweep': n.mode = 'sweep'; n.speed = 0; n.timer -= dt; n.yaw += Math.sin(n.t * 0.6) * dt * 0.3; if (n.timer <= 0) this.resume(n); break;
      case 'meet': { const o = n.mate; n.speed = damp(n.speed, 0, 8, dt); n.mt += dt; n.timer -= dt; if (!o || o.mate !== n || n.timer <= 0 || o.state !== 'meet' && n.mt > 0.5) { n.mate = null; this.resume(n); break; } const dx = o.pos.x - n.pos.x, dz = o.pos.z - n.pos.z, d = Math.hypot(dx, dz) || 1; n.yaw = angleDamp(n.yaw, Math.atan2(dx, dz), 7, dt); const gap = 1.02 - d; n.pos.x -= dx / d * gap * dt * 1.5; n.pos.z -= dz / d * gap * dt * 1.5; const same = n.who.look.female === o.who.look.female; n.mode = n.mt < 0.7 ? 'move' : n.mt < 2.8 ? (same ? 'shake' : 'heart') : n.timer < 1.3 ? (n.id > o.id ? 'wave' : 'move') : (Math.sin(n.t * 0.9 + (n.id > o.id ? 0 : 3.1)) > 0 ? 'talk' : 'move'); if (dP < 13 && n.mode === 'talk' && Math.random() < dt * 0.12) G.ui.bubble(n, pick(CHAT), 3); break; }
      case 'chat': { n.speed = damp(n.speed, 0, 9, dt); n.timer -= dt; if (n.said > 0) { n.said -= dt; if (n.said <= 0) n.mode = 'move'; } if (n.face !== undefined) n.yaw = angleDamp(n.yaw, n.face, 7, dt); this.facePlayer(n); const open = G.ui.modalOpen && this.talkTo === n; if (!open && (n.timer <= 0 || dP > 5)) this.resume(n); break; }
      case 'react': n.speed = damp(n.speed, 0, 8, dt); n.timer -= dt; if (n.face !== undefined) n.yaw = angleDamp(n.yaw, n.face, 8, dt); if (n.timer < 0.5) n.mode = 'move'; if (n.timer <= 0) this.resume(n); break;
      case 'wander': { n.mode = 'move'; if (!n.target || Math.hypot(n.target.x - n.pos.x, n.target.z - n.pos.z) < 0.6) { const h = n.home || n.pos; n.target = { x: h.x + rnd(-14, 14), z: h.z + rnd(-14, 14) }; n.wn = (n.wn || 0) + 1; if (n.wn > 2) { n.wn = 0; n.state = 'plan'; break; } } const ox = n.pos.x, oz = n.pos.z; this.step(n, n.target.x, n.target.z, sp * 0.85, dt); if (W.isRoad(n.pos.x, n.pos.z) && !W.isRoad(ox, oz)) { n.pos.x = ox; n.pos.z = oz; n.target = null; } else if (n.hit) { n.stuck += dt; if (n.stuck > 2) { n.stuck = 0; n.target = null; } } break; }
      case 'flee': n.mode = 'move'; n.speed = 5; n.timer -= dt; n.pos.x += n.fleeDir.x * 5 * dt; n.pos.z += n.fleeDir.z * 5 * dt; n.yaw = angleDamp(n.yaw, Math.atan2(n.fleeDir.x, n.fleeDir.z), 10, dt); if (n.timer <= 0) this.resume(n); break;
      case 'down': n.mode = 'down'; n.speed = 0; n.timer -= dt; if (n.timer <= 0) { n.state = 'react'; n.timer = 2; n.mode = 'move'; n.back0 = n.special ? 'special' : 'plan'; G.ui.bubble(n, 'Alhamdulillah, I\'m okay... please drive carefully!', 3); } break;
    }
  }
  arrive(n) {
    const g = n.goal, S = this.G.state; n.last = g?.kind; if (!g) { n.state = 'plan'; return; } const w = WHY[g.kind]; n.from0 = w?.[1] ? w[1] + (/ at$/.test(w[1]) ? ' ' + (g.name || 'a shop') : '') : n.from0;
    if (g.kind === 'car') { const c = n.car; c.back = true; n.car = null; n.state = 'gone'; return; } if (g.seat) { n.state = 'seat'; n.sd = 0; n.timer = g.kind === 'eat' ? rnd(35, 100) : rnd(20, 60); return; }
    if (g.door) { const pr = PRAYERS.find(p => Math.abs(S.time - p.t) < 20); n.state = 'inside'; n.timer = g.kind === 'mosque' ? Math.max(14, (pr ? pr.t + rnd(13, 19) : S.time + 14) - S.time) : g.kind === 'work' ? rnd(50, 120) : g.kind === 'home' ? rnd(40, 110) : rnd(14, 45); n.root.visible = false; if (g.kind === 'shop') hold(n, 'bag'); else if (n.held === 'bag' && g.kind === 'home') hold(n, null); if (n.role === 'courier') { n.load = g.kind === 'eat'; hold(n, n.load ? 'box' : null); n.timer = rnd(5, 12); } if (g.kind === 'work' || g.kind === 'home') { if (Math.hypot(n.pos.x - this.lastP.x, n.pos.z - this.lastP.z) > 60 && !n.car) n.state = 'gone'; } return; }
    if (n.car) n.visited = true; n.state = 'plan'; n.timer = 0;
  }
  // who is inside a place right now (used to fill the room when you walk in)
  guests(id) { return this.list.filter(n => n.state === 'inside' && n.goal?.poi?.id === id && n.who).map(n => n.who); }
}
