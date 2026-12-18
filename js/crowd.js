// People inside buildings: guests who order and sit down, shoppers between the shelves, visitors at the desks, and the
// congregation in the mosque that prays together (and follows you when you pray with them). They come and go by the door.
import * as THREE from 'three';
import { Character } from './character.js';
import { hold } from './npcs.js';
import { RAKAH } from './prayer.js';
import { PRAYERS } from './config.js';
import { damp, angleDamp, clamp, wrapAngle } from './util.js';

const BOX = new THREE.BoxGeometry(0.1, 0.12, 0.15), BOXM = ['#c0392b', '#f2a23a', '#2a6fb0', '#27ae60', '#f4f1e8', '#6b3d1f'].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], PI = Math.PI;
const SAY = ['One karak, please.', 'The machboos here is the best.', 'Is this one on offer?', 'Let\'s sit by the window.', 'How much is this?', 'Thank you, shukran!', 'Shall we order dessert?', 'I come here every week.'];
const HSAY = ['My appointment is at the children’s clinic.', 'Is that our number on the screen?', 'I hope it is nothing serious, insha’Allah.', 'The pharmacy is just over there.', 'Alhamdulillah, I feel better already.', 'We came early to check in.'];
// how full a place is during the day
const BUSY = { eat: h => h < 5 ? 0.1 : h < 11 ? 0.45 : h < 14.5 ? 0.95 : h < 18 ? 0.5 : h < 23 ? 1 : 0.3, shop: h => h < 7 ? 0.15 : h < 12 ? 0.6 : h < 16 ? 0.5 : h < 22.5 ? 1 : 0.25, desk: h => h < 7 ? 0.1 : h < 15 ? 1 : h < 20 ? 0.6 : 0.2 };
const KIND = { cafe: ['eat', 7], restaurant: ['eat', 12], mall: ['shop', 24], grocery: ['shop', 7], petrol: ['shop', 2], trader: ['shop', 3], clothing: ['shop', 4], bank: ['desk', 5], hospital: ['desk', 6], jobs: ['desk', 4], office: ['desk', 4], realty: ['desk', 3], charity: ['desk', 3], hotel: ['desk', 7], dealer: ['shop', 4], mosque: ['pray', 8] };
const HERE = { eat: 'I am having something to eat here.', shop: 'I am doing some shopping.', desk: 'I am waiting for my turn.', pray: 'I came early for the prayer, to read a little Qur\'an.' };

export class Crowd {
  constructor(G) { this.G = G; this.list = []; this.poi = null; }
  clear() {
    for (const a of this.list) this.drop(a); this.list = []; this.poi = null; this.imam = null; this.cong = null;
  }
  drop(a) { hold(a, null); a.root.removeFromParent(); a.root.visible = true; if (a.seat) a.seat.who = null; if (a.slot) a.slot.who = null; if (a.ped) { this.G.npcs.group.add(a.root); a.root.visible = false; } else a.who.busy = false; }

  // ---------- filling the room ----------
  build(I, poi, w, d) {
    this.clear(); const K = KIND[poi.type]; if (!K) return; Object.assign(this, { I, poi, w, d, kind: K[0], max: K[1], seats: [], benches: [], desks: [], tills: [], slots: [], t: 0, next: rnd(2, 8), lead: null, leadT: 0, done: null }); const type = poi.type, x0 = -w / 2, z0 = -d / 2;
    const table = (x, z, side = 1) => { for (let k = 0; k < 4; k++) { const a = k * PI / 2, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a)), e = c || side, ax = x + e * 1.7; if (Math.abs(ax) > w / 2 - 0.5) continue; const sx = x + c * 1.05, sz = z + s * 1.05, p = c ? [sx, sz + 0.55] : [sx + side * 0.6, sz]; this.seats.push({ x: sx, z: sz, yaw: Math.atan2(-c, -s), p, ax, t: x * 9 + z, who: null }); } };
    const bench = (x, z, yaw) => this.seats.push({ x, z, yaw, p: [x + Math.sin(yaw) * 0.75, z + Math.cos(yaw) * 0.75], ax: x + Math.sin(yaw) * 1.2, t: null, wait: true, who: null }), desk = (x, z, yaw = PI) => this.desks.push({ x, z, yaw, who: null });
    const H = I.lay?.hosp; if (H) { this.max = H.max; for (const s of H.seats) this.seats.push({ ...s, who: null }); for (const q of H.desks) this.desks.push({ ...q, who: null }); }
    if (this.kind === 'eat' && I.lay?.seats) for (const s of I.lay.seats) this.seats.push({ ...s, who: null });
    else if (this.kind === 'eat') for (let k = 0; k < (type === 'cafe' ? 4 : 8); k++) table(x0 + 3 + (k % 4) * 3.4, z0 + 3.5 + Math.floor(k / 4) * 3.8, (k % 4) === 3 ? 1 : 1);
    const M = I.lay?.mall, mk = I.lay?.market; if (M) { for (const [x, z] of M.tables) table(x, z); for (const [x, z, yaw] of M.benches) this.benches.push({ x, z, yaw, p: [x + Math.sin(yaw) * 0.75, z + Math.cos(yaw) * 0.75], ax: x, t: null, wait: true, who: null }); }
    if (mk) this.tills = mk.tills.map(t => ({ x: t.x, z: t.z, yaw: PI / 2, who: null }));
    if (type === 'petrol' || type === 'trader') for (const k of type === 'trader' ? [0, 3] : [0, 1, 2, 3]) for (const z of [-3.2, -1.4, 0.6]) { const x = k === 0 ? x0 + 1.7 : x0 + 4.6 + (k - 1) * 3.2; if (x < w / 2 - 0.8) desk(x, z, k === 3 ? -PI / 2 : PI / 2); }
    if (type === 'clothing') { for (let k = 0; k < 4; k++) desk(x0 + 4.1, z0 + 3 + k * 2.6, -PI / 2); desk(w / 2 - 1.3, 0.2, PI / 2); desk(1, z0 + 1.4); }
    if (type === 'dealer') for (let k = 0; k < 6; k++) desk(x0 + 5 + (k % 3) * 11 + 3.3, -4 + Math.floor(k / 3) * 8 - 1.6, -PI / 2 + 0.3);
    if (type === 'bank') { for (const x of [-4, 4]) desk(x, z0 + 4.1); for (const x of [-3, 3]) for (const o of [-0.9, 0, 0.9]) bench(x + o, 2, PI); }
    if (['jobs', 'office', 'realty', 'charity'].includes(type) || type === 'hospital' && !H) { desk(x0 + 4, z0 + 4.7); if (x0 + 14 < w / 2 - 1.5) desk(x0 + 14, z0 + 4.7); for (const z of [-1.4, -0.3, 0.8, 1.9, 3]) bench(w / 2 - 0.72, z, -PI / 2); }
    if (type === 'hotel') { for (const x of [-2.9, 2.9]) desk(x, z0 + 5.1); for (const z of [1, 2.4, 3.8, 5.6]) { bench(x0 + 0.72, z, PI / 2); bench(w / 2 - 0.72, z, -PI / 2); } }
    const L = I.lay?.pray; if (this.kind === 'pray') for (let r = 0; r < (L ? L.rows : 3); r++) for (let k = 0; k < (L ? L.per : 15); k++) { const x = (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.86, z = z0 + 4.9 + r * 1.5; if (r === 1 && Math.abs(x) < 0.5) continue; if (L ? I.pillars.some(([px, pz]) => Math.hypot(px - x, pz - z) < 0.9) || L.avoid.some(([a, b, c, e]) => x > a && x < c && z > b && z < e) : [-9, -3, 3, 9].some(c => Math.abs(c - x) < 0.72) && Math.abs(z - 0.6 + 6) < 1.25) continue; this.slots.push({ x, z, who: null }); }
    for (const p of this.G.npcs.list) if (p.state === 'inside' && p.goal?.poi?.id === poi.id && p.who && this.list.length < this.max) this.join(p.who, p, true);
    const n = this.want(); while (this.list.length < n && this.join(null, null, true)); this.update(0.05);
  }
  prayer() { const m = this.G.state.time; return PRAYERS.find(p => m > p.t - 7 && m < p.t + 24); }
  want() {
    const G = this.G, S = G.state, h = S.time / 60, k = clamp((G.npcs.target || 34) / 34, 0.35, 1.15), pr = this.prayer(); if (this.kind === 'pray') return Math.round((pr ? this.I.lay?.pray?.count || 22 : this.max) * Math.min(1, k) * (G.phone ? 0.7 : 1));
    let n = this.max * BUSY[this.kind](h) * k * (G.phone ? 0.7 : 1); if (pr && S.time > pr.t - 2) n *= 0.5; if (this.kind === 'eat' && G.cal.ramadan && S.time > PRAYERS[0].t && S.time < PRAYERS[3].t) n = 0; if (G.npcs.wild) n *= 1.15; return Math.round(n);
  }
  join(who, ped, ready) {
    const G = this.G, men = this.kind === 'pray'; if (!who) { const f = G.npcs.cast.filter(c => !c.busy && c.role !== 'jogger' && c.role !== 'cleaner' && c.role !== 'courier' && (!men || !c.look.female)); if (!f.length) return null; who = pick(f); who.busy = true; } who.char ||= new Character(who.look);
    const a = { G, who, ped, name: who.name, role: who.role, id: who.id, char: who.char, root: who.char.root, pos: who.char.root.position, yaw: PI, speed: 0, state: 'go', mode: 'move', timer: 0, t: rnd(0, 9), todo: [], in: this.poi, known: who.met > 0 && !!ped?.known, held: null, skip: 0, goal: { kind: this.kind === 'pray' ? 'mosque' : this.kind, name: this.poi.name }, delay: rnd(0.08, 0.45), say: HERE[this.kind] };
    if (ped) hold(ped, null); this.I.group.add(a.root); a.root.visible = true; a.char.setShadow(false); a.pos.set(rnd(-0.4, 0.4), 0, this.d / 2 - 0.75); this.plan(a); if (ready) this.settle(a); this.list.push(a); return a;
  }
  // what this guest came to do: a list of steps [what, ...]
  plan(a) {
    const K = this.kind, d = this.d, w = this.w, type = this.poi.type, go = (x, z) => a.todo.push({ go: [x, z] }), stand = (t, yaw, talk) => a.todo.push({ stand: t, yaw, talk }), take = l => { const f = l.filter(q => !q.who); const q = f.length ? pick(f) : null; if (q) q.who = a; return q; };
    const sit = (s, t, cup) => { a.seat = s; a.todo.push({ sit: s, t, cup }); }, door = () => go(rnd(-0.3, 0.3), d / 2 - 0.75);
    if (K === 'pray') { const s = this.slots.find(q => !q.who && Math.hypot(q.x - this.G.player.pos.x, q.z - this.G.player.pos.z) > 0.8); if (!s) { door(); return; } s.who = a; a.slot = s; const L = this.I.lay?.pray; if (L) { const m = clamp(s.x, -4, 4) * 0.6; go(m, L.aisle + 3); go(s.x, L.aisle); go(s.x, s.z + 1.3); go(s.x, s.z); a.todo.push({ kneel: this.prayer() ? 1e9 : rnd(60, 200) }); go(s.x, L.aisle); go(m, L.aisle + 3); door(); return; } const c = Math.sign(s.x || 1) * 6; if (Math.abs(s.x) > 1) go(c, 5); go(s.x, s.z + 1.3); go(s.x, s.z); a.todo.push({ kneel: this.prayer() ? 1e9 : rnd(60, 200) }); if (Math.abs(s.x) > 1) go(c, 5); door(); return; }
    if (K === 'eat') { const s = take(this.seats); const L = this.G.shops.shift, q = !L && !this.list.some(o => o.atc) && Math.random() < 0.7, side = s && s.ax > 0 ? 1 : -1, f = d / 2 - 5.75; if (q) { a.todo.push({ go: [-1.6, d / 2 - 3.3], atc: 1 }); stand(rnd(4, 9), PI, true); } if (s) { go(side * 3.8, d / 2 - 3.3); go(side * 3.8, f); if (s.z < f - 0.5) go(s.ax, f); go(s.ax, s.p[1]); go(...s.p); sit(s, rnd(40, 170), true); go(...s.p); go(s.ax, s.p[1]); if (s.z < f - 0.5) go(s.ax, f); go(side * 3.8, f); go(side * 3.8, d / 2 - 3.3); } door(); return; }
    if (this.I.lay?.mall) { this.mall(a, go, stand, sit, take, door); return; }
    if (this.I.lay?.market) { go(rnd(-0.5, 0.5), d / 2 - 1.6); this.market(a, this.I.lay.market, go, stand); door(); return; }
    if (type === 'mall') { const gap = [-14, -8, 4, 16], g = pick(gap), g2 = pick(gap), eat = Math.random() < 0.45 && !(this.G.cal.ramadan && this.G.prayer.isFastingHours()); go(g, d / 2 - 4.5); go(g, 5.6); go(g, -d / 2 + 5); for (let k = 0; k < 3; k++) { const q = take(this.desks); if (!q) break; q.who = null; go(q.x, q.z); stand(rnd(7, 20), PI, Math.random() < 0.3); } a.todo.push({ bag: 1 }); go(g2, -d / 2 + 5); go(g2, 5.6); const s = eat && take(this.seats); if (s) { go(s.ax, 5.6); go(s.ax, s.p[1]); go(...s.p); sit(s, rnd(40, 120), true); go(...s.p); go(s.ax, s.p[1]); go(s.ax, d / 2 - 4.5); } else go(g2, d / 2 - 4.5); door(); return; }
    if (K === 'shop') { const lane = type === 'grocery' || type === 'petrol' ? d / 2 - 2.5 : type === 'trader' ? d / 2 - 1.6 : type === 'dealer' ? 1 : null; for (let k = 0; k < 3; k++) { const q = pick(this.desks); if (!q) break; if (lane !== null) { go(q.x, lane); go(q.x, q.z); stand(rnd(8, 22), q.yaw + (Math.random() < 0.3 ? PI : 0), type === 'dealer'); go(q.x, lane); } else { go(q.x, q.z); stand(rnd(8, 22), q.yaw); } } if (type !== 'dealer' && !this.G.shops.shift) { a.todo.push({ go: [w / 2 - 4.1, d / 2 - 4.8], atc: 1 }); stand(rnd(4, 8), PI / 2, true); a.todo.push({ bag: 1 }); if (lane !== null) go(w / 2 - 4.4, lane); } door(); return; }
    const H = this.I.lay?.hosp; if (H) { const s = take(this.seats), q = this.desks.length ? pick(this.desks) : null; go(rnd(-0.8, 0.8), H.front); // in, wait for the number on a seat, then reception or the pharmacy, out by the middle
      if (s) { go(s.ax, H.front); go(s.ax, s.p[1]); go(...s.p); sit(s, rnd(30, 110)); go(...s.p); go(s.ax, s.p[1]); }
      if (q?.ph) { go(H.ox, s ? s.p[1] : H.front); go(H.ox, q.z); a.todo.push({ desk: q }); stand(rnd(10, 25), q.yaw, true); a.todo.push({ free: q }); a.todo.push({ bag: 1 }); go(H.ox, q.z); go(H.ox, H.front); }
      else if (q) { go(s ? s.ax : 0, H.mid); go(q.x, H.mid); a.todo.push({ desk: q }); stand(rnd(10, 30), q.yaw, true); a.todo.push({ free: q }); go(q.x, H.mid); go(0, H.mid); go(0, H.front); }
      else go(0, H.front); door(); return; }
    const b = take(this.seats); if (b) { go(...b.p); sit(b, rnd(20, 80)); go(...b.p); } const q = this.desks.length ? pick(this.desks) : null; if (q) { a.todo.push({ desk: q }); stand(rnd(12, 35), q.yaw, true); a.todo.push({ free: q }); } door();
  }
  // a supermarket: maybe a cart from the corral, two to four products from the shelves, a free till, then out
  market(a, L, go, stand) {
    const cart = Math.random() < 0.6, n = 2 + Math.floor(Math.random() * 3), lane = L.lane; let ax = null;
    if (cart) { go(L.corral[0] + 0.6, L.corral[1]); a.todo.push({ cart: 1 }); }
    for (let k = 0; k < n; k++) { const b = pick(L.browse), x = b.ax ?? L.aisles.reduce((m, q) => Math.abs(q - b.x) < Math.abs(m - b.x) ? q : m, L.aisles[0]); go(x, lane); go(x, b.z); if (b.x !== x) go(b.x, b.z); stand(rnd(4, 12), b.yaw); a.todo.push({ put: 1 }); if (b.x !== x) go(x, b.z); go(x, lane); ax = x; }
    const ts = this.tills.filter((t, k) => !(k === 0 && this.G.shops.shift && this.poi.type === 'grocery')); if (!ts.length) return; const t = pick(ts);
    go(t.x, lane); a.todo.push({ desk: t }); stand(rnd(5, 10), PI / 2, true); a.todo.push({ free: t }); if (!cart) a.todo.push({ bag: 1 }); go(t.x, L.rect[3] - 1.4);
  }
  // a mall: in by the entrance hall, two or three shops along the promenade, maybe food or a bench, out again
  mall(a, go, stand, sit, take, door) {
    const M = this.I.lay.mall, d = this.d, units = M.units.filter(u => u.visit), lane = u => u.s * 9.5, eat = Math.random() < 0.4 && !(this.G.cal.ramadan && this.G.prayer.isFastingHours()); let bag = false;
    go(rnd(-3, 3), 16.5); const seen = new Set();
    for (let k = 0, n = 2 + (Math.random() < 0.4); k < n; k++) { const u = pick(units); if (seen.has(u)) continue; seen.add(u); if (u.k === 'food' && !eat) continue;
      go(u.dx + rnd(-1, 1), lane(u)); const inn = u.f + u.s * 1.6;
      if (u.market) { go(u.dx, inn); this.market(a, u.market, go, stand); go(u.dx, inn); go(u.dx, u.f - u.s * 1.2); bag = true; continue; }
      if (u.k === 'food') { const p = pick(u.pts); go(p[0], p[1]); stand(rnd(5, 10), p[2], true); const s = take(this.seats); if (s) { go(s.ax, s.p[1]); go(...s.p); sit(s, rnd(40, 120), true); go(...s.p); go(s.ax, s.p[1]); } go(u.dx, lane(u)); continue; }
      go(u.dx, inn); for (let j = 0; j < 1 + (Math.random() < 0.5); j++) { const p = pick(u.pts); go(p[0], p[1]); stand(rnd(6, 16), p[2], Math.random() < 0.3); }
      go(u.dx, inn); go(u.dx, lane(u)); if (!bag && Math.random() < 0.6) { a.todo.push({ bag: 1 }); bag = true; } }
    const b = Math.random() < 0.35 && take(this.benches); if (b) { go(b.p[0], b.p[1] + Math.sign(b.p[1]) * 1.5); go(...b.p); sit(b, rnd(20, 60)); go(...b.p); go(b.p[0], b.p[1] + Math.sign(b.p[1]) * 1.5); }
    go(rnd(-3, 3), 16.5); door();
  }
  settle(a) { // somebody who has been here for a while already
    const n = a.todo.map((s, k) => s.sit || s.kneel || s.stand && !a.todo[k - 1]?.atc && !a.todo[k - 1]?.desk ? k : -1).filter(k => k >= 0); if (!n.length) return; const k = pick(n), s = a.todo[k], g = a.todo.slice(0, k).reverse().find(q => q.go); if (g) a.pos.set(g.go[0], 0, g.go[1]); if (a.todo.slice(0, k).some(q => q.bag)) hold(a, 'bag'); else if (a.todo.slice(0, k).some(q => q.cart)) { hold(a, 'cart'); a.cart = true; } a.todo.splice(0, k); if (s.t) s.t *= rnd(0.2, 1); if (s.sit) a.sd = 1; if (s.stand) a.yaw = s.yaw; this.list.forEach(o => { if (s.stand && Math.hypot(o.pos.x - a.pos.x, o.pos.z - a.pos.z) < 0.7) a.todo.shift(); });
  }

  // ---------- every frame ----------
  update(dt) {
    const G = this.G; if (G.mode !== 'inside' && !(dt === 0.05)) return; if (!this.poi) return; const P = G.player; this.t += dt; if ((this.next -= dt) < 0) { const n = this.want(), pr = this.kind === 'pray' && this.prayer(); this.next = pr ? rnd(0.7, 2.2) : rnd(5, 16); if (this.list.filter(a => !a.out).length < n) this.join(); }
    if (this.kind === 'pray') this.pray(dt);
    // a mall is long: people far away along the promenade are not drawn, which keeps phones smooth
    if (this.I.lay?.mall && (this.cullT = (this.cullT || 0) - dt) < 0) { this.cullT = 0.25; const c = G.camera.position; for (const s of this.I.staff || []) s.root.visible = s.root.position.distanceTo(c) < 34; for (const a of this.list) a.root.visible = a.pos.distanceTo(c) < 42; }
    for (let k = this.list.length - 1; k >= 0; k--) {
      const a = this.list[k]; a.t += dt; this.act(a, dt); if (a.gone) { this.list.splice(k, 1); this.drop(a); if (a.ped) { a.ped.timer = -1; a.ped = null; } continue; }
      const dx = P.pos.x - a.pos.x, dz = P.pos.z - a.pos.z, dP = Math.hypot(dx, dz); if (dP < 0.55 && dP > 1e-3 && P.state === 'foot' && a.state !== 'seat') { P.pos.x += dx / dP * (0.55 - dP); P.pos.z += dz / dP * (0.55 - dP); }
      a.pos.y = 0; a.root.rotation.y = a.yaw; a.skip += dt; const dc = a.pos.distanceTo(G.camera.position); if (dc > 8 && a.skip < 0.045 || dc > 16 && a.skip < 0.09) continue; const q = a.skip; a.skip = 0;
      const t = dP < 4 && !a.pr ? wrapAngle(Math.atan2(dx, dz) - a.yaw) : 0; a.lk = damp(a.lk || 0, Math.abs(t) < 1.6 ? clamp(t, -1, 1) : 0, 5, q); a.char.update(q, { speed: a.speed, mode: a.state === 'seat' && a.wave > 0 ? 'sitwave' : a.mode, lookYaw: a.lk, deform: dc < 14, carry: !!a.cart, sip: a.sip, phone: a.phone }); if (a.wave > 0) a.wave -= q; if (a.phone && !a.held) hold(a, 'phone'); else if (!a.phone && a.held === 'phone') hold(a, null);
    }
    if (this.imam) { const c = this.imam; if (this.imT = (this.imT || 0) + dt, this.imT > 0.03) { c.root.rotation.y = angleDamp(c.root.rotation.y, this.lead ? PI : 0, 4, this.imT); c.update(this.imT, { speed: 0, mode: this.lead || 'move' }); this.imT = 0; } }
  }
  step(a, x, z, dt) {
    const dx = x - a.pos.x, dz = z - a.pos.z, d = Math.hypot(dx, dz); if (d < 0.16) return true; a.speed = damp(a.speed, Math.min(a.who.look.age === 'elder' ? 0.8 : 1.15, d * 3 + 0.2), 6, dt); const s = Math.min(d, a.speed * dt), bx = a.pos.x, bz = a.pos.z; a.pos.x += dx / d * s; a.pos.z += dz / d * s;
    for (const o of this.list) if (o !== a && o.state !== 'seat') { const ox = a.pos.x - o.pos.x, oz = a.pos.z - o.pos.z, q = Math.hypot(ox, oz); if (q < 0.55 && q > 1e-3) { const r = (0.55 - q) * 3 * dt, f = a.yaw; a.pos.x += ox / q * r - Math.cos(f) * r; a.pos.z += oz / q * r + Math.sin(f) * r; } }
    if (a.state !== 'seat' && !a.near) this.I.col.resolve(a.pos, 0.24, 0, 1.7); a.yaw = angleDamp(a.yaw, Math.atan2(dx, dz), 8, dt); if (Math.hypot(a.pos.x - bx, a.pos.z - bz) < s * 0.4) { a.stuck = (a.stuck || 0) + dt; if (a.stuck > 0.6) { a.pos.x -= Math.cos(a.yaw) * dt * 1.2; a.pos.z += Math.sin(a.yaw) * dt * 1.2; } if (a.stuck > 4) { a.stuck = 0; a.pos.x = x; a.pos.z = z; return true; } } else a.stuck = 0; return d < 0.2;
  }
  act(a, dt) {
    if (a.state === 'chat' || a.state === 'react') { a.speed = damp(a.speed, 0, 9, dt); a.timer -= dt; const P = this.G.player.pos; a.yaw = angleDamp(a.yaw, Math.atan2(P.x - a.pos.x, P.z - a.pos.z), 7, dt); if (a.said > 0 && (a.said -= dt) <= 0) a.mode = 'move'; if (a.state === 'react' && a.timer < 0.5) a.mode = 'move'; if (a.timer <= 0 || a.state === 'chat' && !this.G.ui.modalOpen && Math.hypot(P.x - a.pos.x, P.z - a.pos.z) > 4) { a.state = 'go'; a.mode = 'move'; } return; }
    const s = a.todo[0]; if (!s) { a.gone = true; return; } if (a.todo.length === 1) a.out = true; const nx = () => { a.todo.shift(); a.atc = false; };
    if (s.go) { a.state = 'go'; a.mode = 'move'; if (s.atc) { if (this.list.some(o => o !== a && o.atc)) { a.speed = damp(a.speed, 0, 8, dt); if ((a.wt = (a.wt || 0) + dt) > 12) { a.wt = 0; nx(); if (a.todo[0]?.stand) nx(); } return; } a.atc = true; } a.near = a.todo[1]?.sit || a.todo[1]?.kneel; if (this.step(a, s.go[0], s.go[1], dt)) { const atc = a.atc; a.todo.shift(); a.atc = atc && !!a.todo[0]?.stand; } return; }
    if (s.bag) { hold(a, 'bag'); a.cart = false; nx(); return; } if (s.free) { s.free.who = null; nx(); return; }
    if (s.cart) { hold(a, 'cart'); a.cart = true; nx(); return; } if (s.put) { if (a.cart && a.prop) { const g = a.prop.userData.load ||= a.prop.add(new THREE.Group()).children.at(-1), i = g.children.length; if (i < 12) { const b = new THREE.Mesh(BOX, BOXM[(a.id + i) % BOXM.length]); b.userData.keepGeo = true; b.position.set(-0.17 + (i % 4) * 0.115, 0.6 + Math.floor(i / 8) * 0.11, 0.66 + (Math.floor(i / 4) % 2) * 0.2); g.add(b); } } nx(); return; }
    if (s.desk) { if (s.desk.who && s.desk.who !== a) { a.speed = damp(a.speed, 0, 8, dt); a.mode = 'move'; a.phone = true; if ((a.wt = (a.wt || 0) + dt) > 25) { a.wt = 0; a.phone = false; a.todo.splice(0, 3); } return; } a.phone = false; s.desk.who = a; if (this.step(a, s.desk.x, s.desk.z, dt)) nx(); return; }
    if (s.stand) { a.state = 'stand'; a.speed = damp(a.speed, 0, 8, dt); a.yaw = angleDamp(a.yaw, s.yaw, 6, dt); s.stand -= dt; a.mode = s.talk && Math.sin(a.t * 0.9 + a.id) > 0.1 ? 'talk' : 'move'; if (s.stand <= 0) { a.mode = 'move'; nx(); } return; }
    if (s.sit) { const q = s.sit; a.state = 'seat'; a.speed = 0; s.t -= dt; const up = s.t < 0.7; a.sd = damp(a.sd || 0, up ? 0 : 1, 6, dt); a.pos.x = q.p[0] + (q.x - q.p[0]) * a.sd; a.pos.z = q.p[1] + (q.z - q.p[1]) * a.sd; a.yaw = angleDamp(a.yaw, q.yaw, 9, dt); a.mode = a.sd > 0.4 ? 'sit' : 'move'; const mate = s.cup && this.list.find(o => o !== a && o.state === 'seat' && o.seat && o.seat.t === q.t); if (mate && a.mode === 'sit' && Math.sin(a.t * 0.6 + a.id) > 0.45) a.mode = 'sittalk'; if (s.cup) { if (a.sd > 0.9 && !up) hold(a, 'cup'); a.sip = Math.max(0, Math.sin(a.t * 0.5 + a.id)); } else a.phone = a.id % 2 === 0 && !up; if (Math.random() < dt * 0.012 && Math.hypot(this.G.player.pos.x - a.pos.x, this.G.player.pos.z - a.pos.z) < 7) this.G.ui.bubble(a, pick(this.I.lay?.hosp ? HSAY : SAY), 2.6); if (up) { hold(a, null); a.phone = false; a.sip = 0; } if (s.t <= 0) { q.who = null; a.seat = null; a.sd = 0; a.mode = 'move'; a.state = 'go'; nx(); } return; }
    if (s.kneel) { // in the rows of the mosque: sitting and reading until the prayer begins
      a.state = 'kneel'; a.speed = damp(a.speed, 0, 9, dt); a.yaw = angleDamp(a.yaw, PI, 7, dt); const q = a.slot; if (q) { a.pos.x = damp(a.pos.x, q.x, 5, dt); a.pos.z = damp(a.pos.z, q.z, 5, dt); } s.kneel -= dt; if (this.lead) { a.pr = true; a.mode = this.leadT > a.delay ? this.lead : this.last || 'qiyam'; a.after = 1; } else { a.pr = false; a.mode = 'julus'; if (a.after) { a.after = 0; s.kneel = rnd(3, 22); } } if (s.kneel <= 0 && !this.lead) { a.mode = 'move'; if (q) q.who = null; a.slot = null; nx(); } }
  }
  // the congregation: follows you when you pray, otherwise the imam leads once, a few minutes after the call
  pray(dt) {
    const P = this.G.player, pr = this.prayer(), S = this.G.state, set = m => { if (m !== this.lead) { this.last = this.lead; this.lead = m; this.leadT = 0; } }; this.leadT += dt;
    if (P.state === 'pray') { this.cong = null; this.mine = true; set(P.busyMode || 'qiyam'); if (pr) this.done = pr.name + S.day; return; } if (this.mine) { this.mine = false; set(null); return; }
    if (this.cong) { const c = this.cong; c.t -= dt; if (c.t <= 0) { if (++c.k >= RAKAH.length) { this.cong = null; set(null); return; } c.t = RAKAH[c.k][1] * 1.25; } set(RAKAH[c.k][0]); return; }
    if (pr && S.time > pr.t + 3 && S.time < pr.t + 12 && this.done !== pr.name + S.day) { this.done = pr.name + S.day; this.cong = { k: 0, t: RAKAH[0][1] }; this.G.ui.toast(`🕌 The ${pr.name} prayer begins. Stand in the row to pray with them.`, 5); }
  }
  near(p, r) { return this.list.filter(a => !a.pr && a.state !== 'gone' && Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < r); }
}
