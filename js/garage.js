// Owning cars: papers, fuel, wear, repairs, insurance, workshops, home garages, selling, headlight beam and working mirror
import * as THREE from 'three';
import { GeoAccum } from './geo.js';
import { Vehicle, catalog, CATALOG, PAINTS, TINTS, RIMS, RIMCOL, CABIN, FINISHES, SPECS } from './vehicles.js';
import { clamp, fmtQAR } from './util.js';
import * as T from './textures.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const RIM_NAME = { classic: 'Classic 5-spoke', sport: 'Sport 10-spoke', mesh: 'Mesh', deep: 'Deep dish', multi: 'Fine multi-spoke', turbine: 'Turbine', cross: 'Cross-spoke' };
const FIN_NAME = { gloss: 'Gloss', metallic: 'Metallic flake', pearl: 'Pearl', matte: 'Satin matte', chrome: 'Mirror chrome' };
const day = t => new Date(t * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export class Cars {
  constructor(G) {
    this.G = G; this.km = 0; this.repT = 0; this.low = false; this.pumps = null; this.fill = null; this.test = null;
    this.lamp = new THREE.SpotLight(0xfff0d6, 0, 70, 0.52, 0.8, 0.55); this.lamp.position.set(0, -50, 0); G.scene.add(this.lamp, this.lamp.target);
  }
  get C() { return this.G.life.cars; }
  get list() { return this.G.state.vehicles; }
  rec(id) { return this.list.find(v => v.id === id); }
  live(id) { return this.G.vehicles.list.find(v => v.recId === id); }
  type(r) { return catalog(r.model)?.type || 'sedan'; }
  name(r) { const c = catalog(r.model); return c ? `${c.brand} ${c.name}` : r.model; }
  tank(r) { return this.C.tank[this.type(r)]; }
  price(r) { return this.G.catalog.cars[r.model] || 0; }
  // papers for cars of older saves (the server does the same online)
  fillIn(r, paid) {
    const rnd = n => Math.floor(Math.random() * n); r.opt ||= {}; r.opt.plate ||= String(100000 + rnd(900000)); r.fuel ??= +(this.tank(r) * 0.6).toFixed(1); r.odo ??= 0; r.damage ??= 0; r.reg ||= 'QA-' + String(rnd(1e6)).padStart(6, '0'); r.since ||= Math.floor(Date.now() / 1000); r.paid ??= paid ?? (r.id === 'car1' ? 0 : this.price(r)); r.owners ||= [this.me()]; r.log ||= []; return r;
  }
  me() { return this.G.net?.me?.name || 'You'; }
  start() { for (const r of this.list) this.fillIn(r); this.low = false; this.repT = 0; this.km = 0; this.fill = null; }
  insured(r) { const i = r.ins; return i && i.u > Date.now() / 1000 && this.C.ins[i.p] ? this.C.ins[i.p] : null; }
  insPrice(r, plan) { const q = this.C.ins[plan]; return Math.max(q.min, Math.round(this.price(r) * q.rate)); }
  repairPrice(r) { const full = Math.max(this.C.repairMin, Math.round(this.price(r) * this.C.repair * r.damage / 100)), i = this.insured(r); return [full, !i ? full : i.share === 1 ? Math.min(full, i.excess) : Math.round(full * (1 - i.share))]; }
  value(r) { const k = this.C, b = this.price(r) * (r.id === 'car1' && (r.owners || []).length < 2 ? k.starter : k.resale) * (1 - Math.min(k.wearMax, r.odo / k.wearKm * k.wearMax)); return Math.floor(b * (1 - r.damage / 100 * k.dmgMax) + (r.mods || 0) * k.modBack); }

  // ---------- every change: the server decides online, the same rules run on the device offline ----------
  async act(a, m, quiet) {
    const G = this.G; if (G.eco.online) return G.eco._send(a, m, quiet);
    try { return { ok: true, d: this.local(a, m) || {} }; } catch (e) { if (!e.rule) throw e; if (!quiet) { G.ui.toast('❌ ' + e.message); G.audio.error(); } return { ok: false, err: e.message }; }
  }
  local(a, m) {
    const G = this.G, S = G.state, C = this.C, no = t => { throw Object.assign(new Error(t), { rule: true }); }, r = this.rec(m.car), now = Math.floor(Date.now() / 1000);
    if (!r) no('This is not your car'); this.fillIn(r); const pay = (n, why) => { if (n && !G.eco._payFunds(n)) no('Not enough funds (cash + bank)'); if (n) G.eco.log(-n, why); }, note = (t, n = 0) => { r.log.unshift([now, t, n]); r.log.length = Math.min(12, r.log.length); };
    switch (a) {
      case 'cuse': r.odo = +(r.odo + m.km).toFixed(2); r.fuel = +Math.max(0, r.fuel - m.km * C.use[this.type(r)]).toFixed(2); r.damage = +Math.max(r.damage, m.dmg || 0).toFixed(1); if (typeof m.dents === 'string' && /^[A-Za-z0-9_-]{0,80}$/.test(m.dents) && m.dents.length % 5 === 0 && m.dents.length >= (r.dents || '').length) r.dents = m.dents; delete r.at; return;
      case 'cfuel': { const l = Math.min(m.l ?? 999, this.tank(r) - r.fuel); if (l < 0.05) no('The tank is full'); const n = Math.ceil(l * C.litre); pay(n, `Fuel ${l.toFixed(0)} L`); r.fuel = +(r.fuel + l).toFixed(2); return { amt: n }; }
      case 'chelp': { const i = this.insured(r); if (m.what === 'fuel') { if (r.fuel >= C.can) no('There is still fuel in the tank'); const n = i && i.share === 1 ? 0 : C.canPrice; pay(n, 'Emergency fuel'); r.fuel = C.can; return { amt: n }; } if (r.damage <= 30) no('The car drives fine. Visit a workshop for small dents'); const n = i ? 0 : C.road; pay(n, 'Roadside assistance'); r.damage = 30; note('Roadside repair', -n); return { amt: n }; }
      case 'crepair': { if (r.damage < 1 && !r.dents) no('This car does not need repairs'); const [full, n] = this.repairPrice(r); pay(n, 'Car repair'); r.damage = 0; delete r.dents; note('Repaired' + (full > n ? ` (insurance paid QAR ${full - n})` : ''), -n); return { amt: n }; }
      case 'cins': { const n = this.insPrice(r, m.plan), o = r.ins || {}, st = o.p === m.plan && o.u > now ? o.u : now; if (st > now + 30 * 86400) no('Already insured for a long time'); pay(n, 'Car insurance'); r.ins = { p: m.plan, u: st + C.insDays * 86400 }; note(C.ins[m.plan].n, -n); return { amt: n }; }
      case 'csell': { const n = this.value(r); S.vehicles = S.vehicles.filter(v => v !== r); if (S.activeCar === r.id) S.activeCar = S.vehicles[0]?.id || null; S.bank += n; S.stats.carsSold = (S.stats.carsSold || 0) + 1; G.eco.log(n, 'Sold car: ' + this.name(r)); return { amt: n }; }
      case 'cstore': if (r.at === m.prop) return; if (this.inGarage(m.prop).length >= this.room(m.prop)) no('This garage is full'); r.at = m.prop; return;
      case 'ctake': { const p = r.at && G.homes.poiOf(r.at), o = this.where(), near = p && Math.hypot(p.x - o.x, p.z - o.z) < 70, n = near || m.free ? 0 : C.valet; pay(n, 'Valet delivery'); delete r.at; S.activeCar = r.id; return { amt: n }; }
    }
    no('Unknown action');
  }
  where() { const G = this.G; return G.mode === 'inside' ? G.interiors.outside || G.player.pos : G.player.vehicle ? G.player.vehicle.pos : G.player.pos; }

  // ---------- driving ----------
  update(dt) {
    const G = this.G, P = G.player, v = P.state === 'drive' ? P.vehicle : null, r = v && v.recId ? this.rec(v.recId) : null;
    this.beam(v); this.mirror(dt, v); if (this.test) this.testTick(dt, v);
    if (this.was && this.was !== v) { this.report(this.was); this.fill = null; } this.was = r ? v : null;
    if (!r) { if (this.hudV !== 0) { this.hudV = 0; document.getElementById('fuelrow').classList.add('hidden'); } return; }
    if (v.fuel === undefined) v.fuel = r.fuel ?? 30;
    const d = Math.abs(v.speed) * dt / 1000; this.km += d; if (!G.admin.has('car')) v.fuel = Math.max(0, v.fuel - d * this.C.use[v.type] - (Math.abs(v.speed) < 1 ? dt * 0.0002 : 0)); this.repT += dt;
    if (this.repT > 15) this.report(v);
    if (this.fill) { const f = this.fill, cap = this.tank(r); f.l = Math.min(cap - v.fuel, f.l + this.C.flow * dt); if (Math.abs(v.speed) > 0.6 || f.l >= cap - v.fuel - 0.01) this.pumpStop(); }
    const q = clamp(v.fuel / this.tank(r), 0, 1), k = Math.round(q * 100) + (this.fill ? 1000 + Math.round(this.fill.l * 10) : 0);
    if (k !== this.hudV) { this.hudV = k; const el = document.getElementById('fuelrow'); el.classList.remove('hidden'); el.classList.toggle('low', q < 0.15); document.getElementById('fuelbar').style.width = clamp(q + (this.fill ? this.fill.l / this.tank(r) : 0), 0, 1) * 100 + '%'; document.getElementById('fueltxt').textContent = this.fill ? `${this.fill.l.toFixed(1)} L · ${fmtQAR(Math.ceil(this.fill.l * this.C.litre))}` : `${Math.round(v.fuel)} L`; }
    if (q < 0.15 && !this.low) { this.low = true; G.audio.error(); G.ui.notify('⛽ Your fuel is low.', [['Show the nearest station', () => this.toStation()], ['OK', null]], 14); } else if (q > 0.25) this.low = false;
    if (v.fuel <= 0 && !v.dry) { v.dry = true; G.ui.notify('⛽ The tank is empty.', [['Order emergency fuel', () => this.help(r, 'fuel')], ['Later', null]], 30); } else if (v.fuel > 0) v.dry = false;
  }
  report(v, force) { // distance, fuel and dents since the last report
    const r = this.rec(v.recId); if (!r) return; const km = this.km; this.km = 0; this.repT = 0; if (km < 0.002 && !force && Math.round(v.damage) <= Math.round(r.damage || 0) && v.dentStr() === (r.dents || '')) return; const on = this.G.eco.online;
    const p = this.act('cuse', { car: r.id, km: +km.toFixed(4), dmg: +v.damage.toFixed(1), dents: v.dentStr() }, true); if (!on) v.fuel = r.fuel; return p;
  }
  nearStation() { let b = null, d = 1e9; const o = this.where(); for (const p of this.G.world.pois) if (p.type === 'fuel') { const q = Math.hypot(p.x - o.x, p.z - o.z); if (q < d) { d = q; b = p; } } return b; }
  toStation() { const p = this.nearStation(); if (p) { this.G.ui.setWaypoint(p.x, p.z); this.G.ui.toast(`⛽ ${p.name} marked on your map.`); } }
  // what E does while sitting at the wheel
  spotAtWheel() {
    const G = this.G, v = G.player.vehicle; if (!v || !v.recId || G.mode === 'inside') return null; const r = this.rec(v.recId); if (!r) return null;
    if (this.fill) return { label: 'Stop filling', action: () => this.pumpStop() }; if (Math.abs(v.speed) > 1.5) return null;
    const st = G.world.fuelPumps?.find(p => Math.abs(p.x - v.pos.x) < 5 && Math.abs(p.z - v.pos.z) < 5 && Math.hypot(p.x - v.pos.x, p.z - v.pos.z) < 4.4);
    if (st) { const need = this.tank(r) - (v.fuel ?? r.fuel); if (need > 0.8) return { label: `Fill up: ${need.toFixed(0)} L, ${fmtQAR(Math.ceil(need * this.C.litre))}`, action: async () => { G.audio.click(); await this.report(v, true); this.fill = { l: 0 }; G.ui.toast('⛽ Filling up. Sit back, the attendant does the work.', 2.5); } }; }
    const h = G.world.pois.find(p => Math.abs(p.x - v.pos.x) < 18 && Math.abs(p.z - v.pos.z) < 18 && (p.type === 'property' && G.state.properties.includes(p.id) || p.type === 'workshop')); if (!h) return null;
    if (h.type === 'workshop') return { label: `${h.name}: drive in`, action: () => { this.report(v, true); G.player.exitVehicle(true); G.interiors.enter(h); } };
    const n = this.inGarage(h.id).length, c = this.room(h.id); return n < c ? { label: `Park in your garage (${n} of ${c} places used)`, action: () => this.park(v, h) } : null;
  }
  async pumpStop() {
    const G = this.G, v = G.player.vehicle, f = this.fill; this.fill = null; if (!f || !v || f.l < 0.1) return; const r = await this.act('cfuel', { car: v.recId, l: +f.l.toFixed(2) });
    if (r.ok) { v.fuel = this.rec(v.recId).fuel; v.dry = false; G.audio.cash(); G.ui.moneyPop(-r.d.amt); G.ui.toast(`⛽ ${f.l.toFixed(0)} litres for ${fmtQAR(r.d.amt)}. Drive safely!`); G.quests?.emit('refuel'); }
  }
  async help(r, what) {
    const G = this.G, v = this.live(r.id); if (v) await this.report(v, true); const q = await this.act('chelp', { car: r.id, what }); if (!q.ok) return; if (v) { v.fuel = r.fuel = this.rec(r.id).fuel; v.damage = this.rec(r.id).damage; v.dry = false; }
    G.audio.success(); G.ui.toast(what === 'fuel' ? `⛽ ${this.C.can} litres delivered${q.d.amt ? ' for ' + fmtQAR(q.d.amt) : ', paid by your insurance'}. Fill up soon!` : `🛠 The car runs again${q.d.amt ? ' for ' + fmtQAR(q.d.amt) : ', paid by your insurance'}. A workshop can remove the dents.`, 5); G.ui.refreshPhone('vehicles');
  }

  // ---------- home garages ----------
  room(pid) { return this.G.homes.kind(this.G.homes.poiOf(pid)).garage; }
  inGarage(pid) { return this.list.filter(r => r.at === pid); }
  async park(v, h) {
    const G = this.G; await this.report(v, true); const r = await this.act('cstore', { car: v.recId, prop: h.id }); if (!r.ok) return; G.player.exitVehicle(true); G.vehicles.remove(v); G.audio.door(); G.player.teleport(h.x + Math.sin(h.rot) * 1.4, G.world.heightAt(h.x, h.z), h.z + Math.cos(h.rot) * 1.4, h.rot + Math.PI); G.ui.toast(`🚗 Parked in the garage of ${h.name}.`); G.eco.save(true);
  }
  enterGarage(home, guest) { this.G.interiors.enter({ ...home, type: 'garage' }, guest); }
  size(poi) { const n = this.room(poi.id); return [n * 4.3 + 3, 12.5, 3.5]; }
  buildGarage(I, poi) {
    const G = this.G, [w, d, h] = this.size(poi), n = this.room(poi.id), g = I.group = new THREE.Group(), guest = G.homes.guest, own = !guest; G.scene.add(g); I.ceiling = h; I.staff = []; this.shown = [];
    const bins = new Map(), A = k => { let b = bins.get(k); if (!b) bins.set(k, b = new GeoAccum()); return b; }, B = (k, x, y, z, a, b, c, r) => A(k).box(x, y, z, a, b, c, r), std = o => new THREE.MeshStandardMaterial(o);
    const rep = (t, k) => { t = t.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(k, k); t.needsUpdate = true; return t; }, M = this.gm ||= { floor: std({ color: 0xb9bcbe, roughness: 0.16, metalness: 0.05, map: rep(T.concrete(), 0.2) }), wall: std({ color: 0xe9e9e6, roughness: 0.9, map: rep(T.plaster(), 0.5) }), dark: std({ color: 0x2a2d31, roughness: 0.6 }), strip: std({ color: 0xffffff, emissive: 0xf3f7ff, emissiveIntensity: 3 }), line: std({ color: 0xe9b93a, roughness: 0.6 }), door: std({ color: 0xc9ccce, roughness: 0.45, metalness: 0.5 }), red: std({ color: 0xa01722, roughness: 0.4, metalness: 0.2 }), steel: std({ color: 0xb9bec3, roughness: 0.3, metalness: 0.9 }) };
    A('floor').flat(-w / 2, -d / 2, w / 2, d / 2, 0, 1); const W = A('wall'), q = (a, b, k, y0, y1) => W.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [0, y0], [Math.hypot(b[0] - a[0], b[1] - a[1]), y0], [Math.hypot(b[0] - a[0], b[1] - a[1]), y1], [0, y1]);
    q([-w / 2, -d / 2], [w / 2, -d / 2], 0, 0, h); q([w / 2, d / 2], [-w / 2, d / 2], 0, 0, h); q([-w / 2, d / 2], [-w / 2, -d / 2], 0, 0, h); q([w / 2, -d / 2], [w / 2, d / 2], 0, 0, h); A('dark').quad([-w / 2, h, -d / 2], [w / 2, h, -d / 2], [w / 2, h, d / 2], [-w / 2, h, d / 2]);
    B('dark', 0, 0.5, -d / 2 + 0.01, w, 1, 0.02); B('dark', -w / 2 + 0.01, 0.5, 0, 0.02, 1, d); B('dark', w / 2 - 0.01, 0.5, 0, 0.02, 1, d);
    for (let k = 0; k < n; k++) { // one bay: roller door, floor marks, light rails
      const x = (k - (n - 1) / 2) * 4.3 + 0.9; for (let j = 0; j < 9; j++) B('door', x, 0.16 + j * 0.3, d / 2 - 0.05, 3.5, 0.27, 0.06); B('dark', x, 2.78, d / 2 - 0.07, 3.8, 0.16, 0.14); for (const s of [-1, 1]) { B('dark', x + s * 1.82, 1.4, d / 2 - 0.07, 0.12, 2.8, 0.14); B('line', x + s * 1.95, 0.006, -0.2, 0.08, 0.008, 6.4); } B('line', x, 0.006, 3, 3.98, 0.008, 0.08);
      for (const s of [-1, 1]) { B('strip', x + s * 1.15, h - 0.05, -0.2, 0.09, 0.05, 5.6); } B('strip', x, h - 0.05, 2.6, 2.4, 0.05, 0.09); B('strip', x, h - 0.05, -3, 2.4, 0.05, 0.09);
      const r = own ? this.inGarage(poi.id)[k] : guest.cars?.[k]; const spot = { x: x + 1.75, z: 0.2, r: 1.5 };
      if (r) { const v = new Vehicle(G, r.model, r.color, { opt: r.opt || {}, dents: r.dents }); v.pos.set(x, 0, -0.3); v.heading = 0; v.syncMesh(); g.add(v.group); v.group.traverse(o => { o.userData.keepGeo = true; }); I.col.rbox(x, -0.3, v.spec.w, v.spec.len, 0, v.spec.h); if (own) I.spots.push({ ...spot, label: `${this.name(r)}: drive, papers, service`, action: () => this.garageMenu(r) }); else I.spots.push({ ...spot, quiet: true, label: `Look at the ${this.name(r)}`, action: () => G.ui.toast(`🚗 ${this.name(r)} · plate ${r.opt?.plate || ''}. Masha'Allah!`) }); }
      else if (own) I.spots.push({ x, z: 0, r: 1.8, quiet: true, label: 'Empty place: bring a car here', action: () => this.bring(poi) });
    }
    // workbench, tool wall, tyres, shelf
    const bx = -w / 2; B('steel', bx + 0.4, 0.88, -2.4, 0.7, 0.05, 2.6); for (const z of [-3.6, -1.2]) for (const x of [0.12, 0.68]) B('dark', bx + x, 0.43, z, 0.05, 0.86, 0.05); B('red', bx + 0.4, 0.42, -2.8, 0.6, 0.78, 0.9); for (let k = 0; k < 4; k++) B('steel', bx + 0.71, 0.18 + k * 0.18, -2.8, 0.02, 0.02, 0.7); B('dark', bx + 0.04, 1.75, -2.4, 0.04, 0.9, 2.6);
    for (let k = 0; k < 11; k++) B('steel', bx + 0.08, 1.95 - (k % 3) * 0.08, -3.5 + k * 0.22, 0.03, 0.3 + (k % 4) * 0.07, 0.035); for (let k = 0; k < 4; k++) A('tyre').place(new THREE.TorusGeometry(0.26, 0.1, 8, 20), bx + 0.5, 0.12 + k * 0.22, 1.2, 0, 1, 1, 1, null, Math.PI / 2); M.tyre ||= std({ color: 0x17181a, roughness: 0.9 }); B('wall', bx + 0.35, 1.1, 3.6, 0.6, 2.1, 1); I.col.box(bx, -3.8, bx + 0.8, -1, 1); I.col.circle(bx + 0.5, 1.2, 0.4, 1); I.col.box(bx, 3.1, bx + 0.7, 4.1, 2);
    B('dark', w / 2 - 0.05, 1.05, 3.4, 0.08, 2.1, 0.95); B('steel', w / 2 - 0.12, 1.05, 3.05, 0.06, 0.05, 0.14);
    for (const [k, a] of bins) { const m = new THREE.Mesh(a.toGeometry(), M[k]); m.receiveShadow = true; m.castShadow = k !== 'strip' && k !== 'floor'; g.add(m); }
    g.add(new THREE.HemisphereLight(0xf2f6ff, 0x6d6a66, 1.5)); for (let k = 0; k < Math.min(3, Math.ceil(w / 9)); k++) { const l = new THREE.PointLight(0xf1f6ff, 30, 18, 1.4); l.position.set((k - (Math.min(3, Math.ceil(w / 9)) - 1) / 2) * 9, h - 0.6, 0.6); g.add(l); }
    I.col.box(-w / 2 - 1, -d / 2 - 1, w / 2 + 1, -d / 2, 10); I.col.box(-w / 2 - 1, d / 2, w / 2 + 1, d / 2 + 1, 10); I.col.box(-w / 2 - 1, -d / 2, -w / 2, d / 2, 10); I.col.box(w / 2, -d / 2, w / 2 + 1, d / 2, 10);
    const home = G.world.pois.find(p => p.id === poi.id); I.spots.push({ x: w / 2 - 0.7, z: 3.4, r: 1.2, label: own ? 'Into the home' : 'Back into the home', action: () => I.enter(home, guest) }, { x: -w / 2 + 1.6, z: d / 2 - 1, r: 1.2, label: 'Go out to the street', action: () => I.exit() });
  }
  garageMenu(r) {
    const G = this.G; G.ui.menu({ title: '🚗 ' + this.name(r), subtitle: `${Math.round(r.fuel)} L fuel · condition ${100 - Math.round(r.damage)}% · plate ${r.opt?.plate}`, items: [
      { label: '🔑 Drive out', sub: 'Straight onto the street', action: () => this.driveOut(r) }, { label: '📋 Papers and service history', action: () => this.papers(r) }, { label: '🛡 Insurance', sub: this.insText(r), action: () => this.insure(r) }] });
  }
  async driveOut(r) {
    const G = this.G; G.ui.closeAll(); const q = await this.act('ctake', { car: r.id }); if (!q.ok) return;
    G.interiors.exit(() => { const v = this.deliver(r.id); if (v) this.sitIn(v); });
  }
  sitIn(v) { const P = this.G.player; P.vehicle = v; P.state = 'drive'; v.parked = false; this.G.onEnterVehicle(v); this.G.audio.door(); }
  // put a car on the nearest road lane
  deliver(id) {
    const G = this.G, r = this.rec(id), p = G.player.pos, l = G.world.lanePoint(p.x, p.z); if (!r || !l) { G.ui.toast('No street nearby for the car. Walk closer to a road.'); return null; }
    for (const v of [...G.vehicles.list]) if (v.recId && v.recId !== id && v.owned && v !== G.player.vehicle) G.vehicles.remove(v); const v = G.vehicles.spawnOwned(r, l.x, l.z, l.h); v.fuel = r.fuel; v.damage = r.damage; G.state.activeCar = id; return v;
  }
  bring(poi) {
    const G = this.G, L = this.list.filter(r => r.at !== poi.id); if (!L.length) { G.ui.toast('All your cars are here already.'); return; }
    G.ui.menu({ title: '🅿 Which car?', subtitle: `A valet parks it here for ${fmtQAR(this.C.valet)}.`, items: L.map(r => ({ label: `${this.name(r)} · ${r.opt?.plate || ''}`, sub: r.at ? 'In another garage' : 'Public storage', action: async () => { G.ui.closeAll(); const v = this.live(r.id); if (v) await this.report(v, true); const t = await this.act('ctake', { car: r.id }); if (!t.ok) return; const q = await this.act('cstore', { car: r.id, prop: poi.id }); if (!q.ok) return; if (v && v !== G.player.vehicle) G.vehicles.remove(v); G.ui.toast(`🚗 ${this.name(r)} is in your garage.`); this.redo(); } })) });
  }
  redo() { const I = this.G.interiors; if (this.G.mode !== 'inside' || I.poi?.type !== 'garage') return; const at = this.G.player.pos.clone(); I.clear(); this.buildGarage(I, I.poi); this.G.player.pos.copy(at); }

  // ---------- workshop, dealer, insurance ----------
  pick(title, sub, act, filter) { const G = this.G, L = this.list.filter(filter || (() => true)); if (!L.length) { G.ui.toast('You have no car for this.'); return; } G.ui.menu({ title, subtitle: 'Choose one of your cars.', items: L.map(r => ({ label: `${this.name(r)} · ${r.opt?.plate || ''}`, sub: sub(r), action: () => act(r) })) }); }
  async service(fn) { const v = this.G.vehicles.list.find(o => o.recId && o.owned); if (v) await this.report(v, true); this.start2(); fn(); }
  start2() { for (const r of this.list) this.fillIn(r); }
  workshop(poi) {
    const G = this.G; this.service(() => G.ui.menu({ title: '🔧 ' + poi.name, subtitle: 'Repairs, parts and papers. We collect your car wherever it is.', items: [
      { label: '🛠 Repair a car', sub: 'New parts and paint, as good as new', action: () => this.repairMenu() }, { label: '🎨 Customise a car', sub: 'Paint, finish, rims, tint, interior, power', action: () => this.tuneMenu() },
      { label: '🛡 Insurance', sub: 'Third-party or full cover', action: () => this.pick('🛡 Insurance', r => this.insText(r), r => this.insure(r)) }, { label: '📋 Papers and service history', action: () => this.pick('📋 Papers', r => `${r.odo.toFixed(0)} km`, r => this.papers(r)) }] }));
  }
  repairMenu() { this.pick('🛠 Repair', r => r.damage < 1 && !r.dents ? 'No damage' : `${Math.max(1, Math.round(r.damage))}% damaged · ${fmtQAR(this.repairPrice(r)[1])}${this.insured(r) ? ' with insurance' : ''}`, r => this.repair(r)); }
  async repair(r) { const G = this.G, q = await this.act('crepair', { car: r.id }); if (!q.ok) return; G.ui.closeAll(); const v = this.live(r.id); if (v) { v.damage = 0; v.fix(); } G.audio.success(); G.ui.toast(`🔧 ${this.name(r)} is as good as new (${fmtQAR(q.d.amt)}).`); G.quests?.emit('repair'); }
  insText(r) { const i = this.insured(r); return i ? `${i.n} until ${day(r.ins.u)}` : 'Not insured'; }
  insure(r) {
    const G = this.G; G.ui.menu({ title: '🛡 Insurance · ' + this.name(r), subtitle: this.insText(r) + `. Each payment covers ${this.C.insDays} days.`, items: Object.entries(this.C.ins).map(([k, i]) => ({ label: `${i.n} · ${fmtQAR(this.insPrice(r, k))}`, sub: i.text, action: async () => { const q = await this.act('cins', { car: r.id, plan: k }); if (q.ok) { G.ui.closeAll(); G.audio.cash(); G.ui.toast(`🛡 ${i.n}: insured until ${day(this.rec(r.id).ins.u)}.`); G.ui.refreshPhone('vehicles'); } } })) });
  }
  papers(r) {
    const c = catalog(r.model), row = (a, b) => `<div><small>${a}</small><b>${b}</b></div>`, i = this.insured(r);
    this.G.ui.showModal(`<div class="panel narrow"><div class="ph"><h2>📋 Vehicle registration</h2><button class="x" data-close>✕</button></div><div class="istimara"><div class="top"><span>Doha Life · game document</span><span>استمارة مركبة</span></div><div class="plate"><i>قطر<br>QATAR</i>${esc(r.opt?.plate || '')}</div><div class="cells">${row('Make and model', `${c.brand} ${c.name}`)}${row('Registration', esc(r.reg))}${row('Owner', esc(r.owners?.at(-1) || this.me()))}${row('Registered', day(r.since))}${row('Colour', `<span class="sw" style="background:${r.color}"></span> ${FIN_NAME[r.opt?.finish || 'gloss']}`)}${row('Distance', r.odo.toFixed(1) + ' km')}${row('Condition', 100 - Math.round(r.damage) + '%')}${row('Fuel', `${Math.round(r.fuel)} of ${this.tank(r)} L`)}${row('Insurance', i ? `${i.n}<br>until ${day(r.ins.u)}` : 'None')}${row('Dealer value', fmtQAR(this.value(r)))}</div></div><h3>Owners</h3><p class="sub">${(r.owners || []).map(esc).join(' → ')}</p><h3>History</h3>${(r.log || []).length ? r.log.map(l => `<div class="row"><span>${esc(l[1])}<br><small>${day(l[0])}</small></span><span>${l[2] ? fmtQAR(l[2]) : ''}</span></div>`).join('') : '<p class="sub">No entries yet.</p>'}</div>`);
  }
  dealer(poi) {
    const G = this.G; this.service(() => G.ui.menu({ title: '🚗 ' + poi.name, subtitle: 'Fictional brands. Pay with cash or from your bank.', items: [
      ...CATALOG.filter(c => !c.hidden).map(c => ({ label: `${c.brand} ${c.name}`, sub: `${c.desc} · ${fmtQAR(c.price)}`, action: () => this.model(c, poi) })),
      { label: '💰 Sell one of my cars', sub: 'Price after distance and condition', action: () => this.pick('💰 Sell a car', r => `${fmtQAR(this.value(r))} · ${r.odo.toFixed(0)} km · condition ${100 - Math.round(r.damage)}%`, r => this.sell(r)) },
      { label: '🎨 Customise one of my cars', sub: 'Paint, finish, rims, tint, interior, power', action: () => this.tuneMenu() }, { label: '🛡 Insurance', action: () => this.pick('🛡 Insurance', r => this.insText(r), r => this.insure(r)) }] }));
  }
  model(c, poi) {
    const G = this.G, s = SPECS[c.type]; G.ui.menu({ title: `${c.brand} ${c.name}`, subtitle: `${c.desc}. Top speed ${Math.round(s.max * 3.6)} km/h · tank ${this.C.tank[c.type]} L · about ${this.C.use[c.type]} L per km in the game`, items: [
      { label: '🔑 Buy for ' + fmtQAR(c.price), sub: 'Choose your colour', action: () => this.colours(c) }, { label: '🏁 Test drive', sub: 'Two minutes, free', action: () => this.testDrive(c, poi) }, { label: '← All models', action: () => this.dealer(poi) }] });
  }
  colours(c) {
    const G = this.G; G.ui.menu({ title: `${c.brand} ${c.name}`, subtitle: 'Choose a colour', swatches: true, items: PAINTS.map(col => ({ label: col, swatch: col, action: async () => {
      G.ui.closeAll(); const r = await G.eco.buy('car', c.id, { color: col }); if (!r.ok) return; const q = this.rec(r.id); if (q) { this.fillIn(q, c.price); if (!G.eco.online) { q.fuel = this.tank(q); q.log.unshift([Math.floor(Date.now() / 1000), 'Bought new from the dealer', -c.price]); } }
      G.ui.missionBanner('🔑 ' + c.brand + ' ' + c.name, 'Mabrouk! It is parked outside. The papers are in your phone under Vehicles.', true); G.audio.success(); G.interiors.exit(() => this.deliver(r.id));
    } })) });
  }
  sell(r) {
    const G = this.G, n = this.value(r); G.ui.confirm(`Sell your ${this.name(r)} for ${fmtQAR(n)}?`, `Plate ${r.opt?.plate}. The money goes to your bank. It cannot be undone.`, async () => {
      G.ui.closeAll(); const q = await this.act('csell', { car: r.id }); if (!q.ok) return; const v = this.live(r.id); if (v) G.vehicles.remove(v); G.audio.cash(); G.ui.missionBanner('💰 Car sold', `${this.name(r)}: ${fmtQAR(q.d.amt)} was paid to your bank.`, true); G.quests?.emit('carsold'); G.eco.save(true);
    });
  }
  testDrive(c, poi) {
    const G = this.G; G.ui.closeAll(); G.interiors.exit(() => {
      const p = G.player.pos, l = G.world.lanePoint(p.x, p.z); if (!l) { G.ui.toast('No street nearby.'); return; } const v = new Vehicle(G, c.id, PAINTS[Math.floor(Math.random() * 6)], { opt: { plate: '9' } }); v.missionCar = true; v.place(l.x, l.z, l.h); G.vehicles.add(v); this.test = { v, t: 120, poi, n: 0 }; this.sitIn(v); G.ui.toast(`🏁 Test drive: ${c.brand} ${c.name}. You have two minutes.`, 5);
    });
  }
  testTick(dt, v) {
    const G = this.G, t = this.test; t.t -= dt; if (t.t < 15 && !t.n) { t.n = 1; G.ui.toast('🏁 15 seconds left of the test drive.'); } if (t.t > 0 && v === t.v) return; if (G.player.state === 'enter' || G.player.state === 'exit') return;
    this.test = null; G.ui.fade(() => { if (G.player.vehicle === t.v) G.player.exitVehicle(true); G.vehicles.remove(t.v); if (Math.hypot(G.player.pos.x - t.poi.x, G.player.pos.z - t.poi.z) < 900) G.player.teleport(t.poi.x + Math.sin(t.poi.rot) * 1.5, G.world.heightAt(t.poi.x, t.poi.z), t.poi.z + Math.cos(t.poi.rot) * 1.5, t.poi.rot); else G.travel(t.poi.x, t.poi.z, null); G.ui.toast('🏁 Thank you for the test drive. The dealer is inside.', 5); });
  }
  tuneMenu() { this.pick('🎨 Customise a car', r => `${r.tuned ? '⚡ ' : ''}${RIM_NAME[r.opt?.rim || 'classic']} rims · ${FIN_NAME[r.opt?.finish || 'gloss'].toLowerCase()} paint`, r => this.tune(r)); }
  tune(r) {
    const G = this.G, c = G.catalog.tuning, o = r.opt || {}, moto = this.type(r) === 'moto', back = { label: '← Other car', action: () => this.tuneMenu() };
    const fit = (what, val, msg) => async () => { const q = await G.eco.buy('tune', r.id, what === 'paint' ? { what, color: val } : { what, val }); if (!q.ok) return; G.audio.success(); G.ui.toast(msg); this.refresh(r.id); this.tune(this.rec(r.id)); }, sw = (title, list, fn) => () => G.ui.menu({ title, swatches: true, items: list.map(col => ({ label: col, swatch: col, action: fn(col) })) });
    G.ui.menu({ title: `🎨 ${this.name(r)}`, subtitle: 'Changes are fitted at once.', items: [
      { label: '🎨 Colour', sub: fmtQAR(c.paint), action: sw('Choose a colour', PAINTS, col => fit('paint', col, '🎨 Fresh paint!')) },
      { label: '✨ Paint finish', sub: FIN_NAME[o.finish || 'gloss'], action: () => G.ui.menu({ title: 'Paint finish', items: Object.entries(this.C.finish).map(([k, n]) => ({ label: FIN_NAME[k] + ((o.finish || 'gloss') === k ? ' ✅' : ''), sub: n ? fmtQAR(n) : 'Free', disabled: (o.finish || 'gloss') === k, action: fit('finish', k, '✨ ' + FIN_NAME[k] + ' finish applied.') })) }) },
      { label: '🛞 Rims', sub: `${RIM_NAME[o.rim || 'classic']} · ${fmtQAR(c.rims)}`, action: () => G.ui.menu({ title: 'Choose rims', items: RIMS.map(k => ({ label: RIM_NAME[k] + ((o.rim || 'classic') === k ? ' ✅' : ''), action: sw('Rim colour', RIMCOL, col => fit('rims', k + '|' + col, '🛞 New rims fitted.')) })) }) },
      ...(moto ? [] : [{ label: '🕶 Window tint', sub: `${{ none: 'Clear', light: 'Light', dark: 'Dark', black: 'Limo black' }[o.tint || 'light']} · ${fmtQAR(c.tint)}`, action: () => G.ui.menu({ title: 'Window tint', items: Object.keys(TINTS).map(k => ({ label: { none: 'Clear', light: 'Light', dark: 'Dark', black: 'Limo black' }[k] + ((o.tint || 'light') === k ? ' ✅' : ''), action: fit('tint', k, '🕶 Windows tinted.') })) }) },
        { label: '💺 Interior', sub: fmtQAR(c.cabin), action: sw('Interior colour', CABIN, col => fit('cabin', col, '💺 Interior re-trimmed.')) }]),
      { label: '🔢 Number plate', sub: `${o.plate || ''} · ${fmtQAR(c.plate)}`, action: () => { const m = G.ui.showModal(`<div class="panel narrow"><div class="ph"><h2>Number plate</h2><button class="x" data-close>✕</button></div><p class="sub">Up to 6 digits.</p><div class="copyrow"><input id="plateIn" inputmode="numeric" maxlength="6" value="${o.plate || ''}" placeholder="e.g. 2022"><button class="btn" id="plateOk">Order plate</button></div></div>`), i = m.querySelector('#plateIn'); i.onkeydown = e => e.stopPropagation(); m.querySelector('#plateOk').onclick = () => { const t = i.value.replace(/\D/g, '').slice(0, 6); if (t) fit('plate', t, '🔢 New number plate fitted.')(); }; } },
      { label: '⚡ More power (+10% speed and acceleration)', sub: r.tuned ? 'Installed' : fmtQAR(c.perf), disabled: !!r.tuned, action: fit('perf', '', '⚡ Performance upgrade installed.') }, back] });
  }
  refresh(id) { // show changes on the car that stands outside, in the garage or at the workshop
    const G = this.G, old = this.live(id), r = this.rec(id); if (old && old !== G.player.vehicle) { const { x, z } = old.pos, h = old.heading; G.vehicles.remove(old); const v = G.vehicles.spawnOwned(r, x, z, h); v.fuel = r.fuel; } this.redo(); if (this.lift) this.lift(r);
  }

  // ---------- selling to another player ----------
  offerTo(r) { // r = remote player
    this.service(() => this.pick('🚗 Sell a car to ' + r.name, c => `Dealer value ${fmtQAR(this.value(c))}`, c => {
      const G = this.G, v = this.value(c), [lo, hi] = this.C.offer.map(k => k * v), m = G.ui.showModal(`<div class="panel narrow"><div class="ph"><h2>${esc(this.name(c))}</h2><button class="x" data-close>✕</button></div><p class="sub">Your price for ${esc(r.name)}: between ${fmtQAR(Math.ceil(lo))} and ${fmtQAR(Math.floor(hi))}.</p><div class="copyrow"><input id="offIn" inputmode="numeric" maxlength="9" value="${v}"><button class="btn" id="offOk">Send the offer</button></div></div>`), i = m.querySelector('#offIn'); i.onkeydown = e => e.stopPropagation();
      m.querySelector('#offOk').onclick = async () => { const n = +i.value.replace(/\D/g, ''); const q = await G.net.act('coffer', { to: r.id, car: c.id, price: n }); G.ui.toast(q.ok ? `📨 ${r.name} can accept your offer for five minutes.` : '⚠ ' + q.err, 4); if (q.ok) G.ui.closeAll(); };
    }));
  }
  onEvent(m) {
    const G = this.G; if (m.kind === 'carOffer') { const c = m.car; G.ui.notify(`🚗 ${esc(m.name)} offers you a ${esc(this.name(c))} for ${fmtQAR(m.price)} (dealer value ${fmtQAR(m.value)}; ${(c.odo || 0).toFixed(0)} km, condition ${100 - Math.round(c.damage || 0)}%).`, [['Buy it', () => G.net.act('cbuy', { from: m.from, car: c.id }).then(q => { if (!q.ok) { G.ui.toast('⚠ ' + q.err, 5); return; } G.audio.success(); G.ui.missionBanner('🔑 ' + this.name(c), `It is yours now. The papers show you as the new owner. Mabrouk!`, true); this.deliver(q.d.id); })], ['No, thank you', null]], 120); }
    else if (m.kind === 'carSold') { const v = this.live(m.car); if (v) { if (G.player.vehicle === v) G.player.exitVehicle(true); G.vehicles.remove(v); } G.audio.cash(); G.ui.missionBanner('💰 Car sold', `${m.name} paid ${fmtQAR(m.price)} for your ${catalog(m.model)?.name || 'car'}.`, true); }
  }

  // ---------- phone ----------
  page() {
    const G = this.G, S = G.state; this.start2(); const bar = (k, q, c) => `<span class="mbar"><i style="width:${clamp(q, 0, 1) * 100}%;background:${c}"></i></span><small>${k}</small>`;
    return `<p class="sub">Call a car to the nearest road (valet ${fmtQAR(this.C.valet)}; free from the garage of the home you are at).</p>${this.list.map(r => { const at = r.at && G.homes.poiOf(r.at), v = this.live(r.id), f = v?.fuel ?? r.fuel, dmg = v ? v.damage : r.damage; return `<div class="mission car"><div><b><span class="sw" style="background:${r.color}"></span>${esc(this.name(r))} <span class="pl">${esc(r.opt.plate)}</span></b><small>${at ? '🅿 Garage: ' + esc(at.name) : v ? '🛣 On the street' : '🅿 Public storage'} · ${r.odo.toFixed(0)} km · 🛡 ${this.insText(r)}</small><div class="bars">${bar(`⛽ ${Math.round(f)} L`, f / this.tank(r), f / this.tank(r) < 0.15 ? '#ff6b4a' : '#4da3ff')}${bar(`🔧 ${100 - Math.round(dmg)}%`, 1 - dmg / 100, dmg > 60 ? '#ff6b4a' : '#3ddc84')}</div></div><span class="btns sm"><button class="btn sm" data-call="${r.id}">Call</button><button class="btn sm ghost" data-cpap="${r.id}">Papers</button><button class="btn sm ghost" data-cinsu="${r.id}">Insure</button></span></div>`; }).join('') || '<p class="sub">You have no car at the moment.</p>'}
    <div class="btns"><button class="btn" data-cfind>📍 Find my car</button><button class="btn" data-cgas>⛽ Nearest fuel station</button><button class="btn" data-cshop>🔧 Nearest workshop</button><button class="btn" data-chelp="road">🛠 Roadside repair</button><button class="btn" data-chelp="fuel">⛽ Emergency fuel</button></div><p class="sub">Roadside help works on the car you used last. Buy and sell at Falcon Motors or Lusail Auto Gallery.</p>`;
  }
  bind(m) {
    const G = this.G, S = G.state, on = (a, fn) => m.querySelectorAll(`[data-${a}]`).forEach(b => b.onclick = () => fn(b.dataset[a])), near = t => { const o = this.where(); return G.world.pois.filter(p => p.type === t).sort((a, b) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z))[0]; };
    on('call', id => G.callCar(id)); on('cpap', id => this.papers(this.rec(id))); on('cinsu', id => this.insure(this.rec(id))); on('cgas', () => { this.toStation(); G.ui.closeAll(); }); on('cshop', () => { const p = near('workshop'); G.ui.setWaypoint(p.x, p.z); G.ui.closeAll(); G.ui.toast(`🔧 ${p.name} marked on your map.`); });
    on('cfind', () => { const v = this.live(S.activeCar), r = this.rec(S.activeCar), h = r?.at && G.homes.poiOf(r.at), p = v ? v.pos : h || S.carPos; if (p) { G.ui.setWaypoint(p.x, p.z); G.ui.closeAll(); } }); on('chelp', w => { const r = this.rec(S.activeCar); if (r) this.help(r, w === 'fuel' ? 'fuel' : 'road'); });
  }

  // ---------- workshop room ----------
  buildWorkshop(I, A, w, d, h, staff, rng) {
    const G = this.G, B = (k, ...a) => A(k).box(...a); // three lifts, tools, tyres, a counter
    B('dark', 0, 0.03, 0, w, 0.02, d); for (let k = 0; k < 3; k++) { const x = -6.4 + k * 5, z = -1.2; for (const s of [-1, 1]) { B('red', x + s * 1.65, 1.5, z, 0.28, 3, 0.4); B('red', x + s * 1.65, 0.06, z, 0.6, 0.08, 0.9); I.col.box(x + s * 1.65 - 0.2, z - 0.25, x + s * 1.65 + 0.2, z + 0.25, 3); } B('red', x, 2.98, z, 3.5, 0.12, 0.3); for (const s of [-1, 1]) B('gold', x + s * 2.2, 0.045, z, 0.08, 0.012, 6); }
    const put = (r, k, up) => { const v = new Vehicle(G, r.model, r.color, { opt: r.opt || {} }), x = -6.4 + k * 5; v.pos.set(x, up, -1.2); v.heading = 0; v.syncMesh(); v.group.traverse(o => { o.userData.keepGeo = true; }); I.group.add(v.group); for (const s of [-1, 1]) for (const e of [-1, 1]) B2(x + s * 1.05, up + 0.18, -1.2 + e * 0.9); return v; }, arms = [], B2 = (x, y, z) => arms.push([x, y, z]);
    put({ model: 'dhow_majlis', color: '#d9d2c3' }, 0, 1.5); this.mine = null; const spotCar = r => { if (this.mine) I.group.remove(this.mine.group); this.mine = put(r, 1, 0.55); }; const r0 = this.rec(G.state.activeCar) || this.list[0]; if (r0) spotCar(r0); this.lift = r => { if (G.mode === 'inside' && I.poi?.type === 'workshop') spotCar(r); };
    for (const [x, y, z] of arms) B('metal', x, y, z, 1.1, 0.07, 0.1); I.col.box(-9, -4, -3.8, 1.6, 1.4); I.col.box(-2.8, -3.8, -0.1, 1.5, 1.2);
    for (let k = 0; k < 5; k++) { B('red', -w / 2 + 0.4, 0.5, -d / 2 + 1 + k * 1.15, 0.7, 1, 1.05); for (let j = 0; j < 4; j++) B('metal', -w / 2 + 0.76, 0.2 + j * 0.22, -d / 2 + 1 + k * 1.15, 0.02, 0.03, 0.8); } B('metal', -w / 2 + 0.4, 1.04, -d / 2 + 3.3, 0.75, 0.06, 5.8); I.col.box(-w / 2, -d / 2, -w / 2 + 0.8, -d / 2 + 6.4, 1.1); B('dark', -w / 2 + 0.05, 2, -d / 2 + 3.3, 0.05, 1.3, 5.6);
    for (let k = 0; k < 24; k++) B('metal', -w / 2 + 0.1, 2.1 + (rng() - 0.5) * 0.7, -d / 2 + 0.8 + k * 0.22, 0.03, 0.18 + rng() * 0.25, 0.04); for (let j = 0; j < 3; j++) { B('metal', 1 + 3.4, 0.35 + j * 0.85, -d / 2 + 0.45, 6.4, 0.05, 0.7); for (let k = 0; k < 20; k++) A('dark').place(new THREE.TorusGeometry(0.27, 0.1, 6, 14), 1.5 + k * 0.31, 0.72 + j * 0.85, -d / 2 + 0.45, Math.PI / 2); } I.col.box(1, -d / 2, 7.8, -d / 2 + 0.9, 3);
    B('wood', w / 2 - 3.2, 0.5, d / 2 - 3.2, 3.4, 1, 0.7); B('marble', w / 2 - 3.2, 1.02, d / 2 - 3.2, 3.5, 0.05, 0.8); B('screen', w / 2 - 3.9, 1.28, d / 2 - 3.3, 0.55, 0.36, 0.04); I.col.box(w / 2 - 4.9, d / 2 - 3.6, w / 2 - 1.5, d / 2 - 2.8, 1.1); staff(w / 2 - 3.2, d / 2 - 4.2, 0, 'casual'); staff(-1.4 - 3, 2.6, Math.PI, 'casual');
    I.spot(w / 2 - 3.2, d / 2 - 2.2, 1.8, 'Talk to the mechanic', () => this.workshop(I.poi)); I.spot(-1.4, 2.1, 1.6, () => `Your ${r0 ? this.name(this.rec(G.state.activeCar) || r0) : 'car'}: repair or customise`, () => this.service(() => { const r = this.rec(G.state.activeCar) || this.list[0]; if (!r) return; G.ui.menu({ title: '🔧 ' + this.name(r), subtitle: `Condition ${100 - Math.round(r.damage)}%`, items: [{ label: r.damage < 1 ? '🛠 Repair (no damage)' : `🛠 Repair for ${fmtQAR(this.repairPrice(r)[1])}`, disabled: r.damage < 1, action: () => this.repair(r) }, { label: '🎨 Customise', action: () => this.tune(r) }, { label: '🛡 Insurance', sub: this.insText(r), action: () => this.insure(r) }] }); }));
  }

  // ---------- headlights that light the road, and the inside mirror ----------
  beam(v) {
    const n = this.G.env.night, on = v && v.type !== undefined && this.G.mode !== 'inside' && (v.lights ?? n > 0.3), L = this.lamp, I = on ? (this.G.useComposer ? 24 : 60) * clamp(n * 1.4, 0.12, 1) : 0; if (L.intensity !== I) L.intensity = I; if (!on) return;
    const f = v.forward, y = v.pos.y + (v.type === 'suv' || v.type === 'pickup' ? 2 : 1.75) /* a little higher than the lamps, so the road is lit more than the car in front */; L.position.set(v.pos.x + f.x * v.spec.len * 0.48, y, v.pos.z + f.z * v.spec.len * 0.48); L.target.position.set(v.pos.x + f.x * 24, v.pos.y - 0.4, v.pos.z + f.z * 24);
  }
  mirror(dt, v) {
    const G = this.G, on = v && v.inside?.mirror && G.cam.inCar === v && G.state.settings.mirror !== false && !G.phone; if (!on) { if (this.mm) this.mm.visible = false; return; }
    if (!this.mt) { this.mt = new THREE.WebGLRenderTarget(320, 76, { type: THREE.HalfFloatType }); this.mc = new THREE.PerspectiveCamera(17, 320 / 76, 0.3, 260); const g = new THREE.PlaneGeometry(0.2, 0.046), u = g.attributes.uv; for (let k = 0; k < 4; k++) u.setX(k, 1 - u.getX(k)); this.mm = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.mt.texture })); }
    const [x, y, z] = v.inside.mirror, m = this.mm; if (m.parent !== v.body) { v.body.add(m); m.position.set(x, y, z); m.rotation.set(-0.1, Math.PI - 0.3, 0, 'YXZ'); } m.visible = true;
    this.mf = (this.mf || 0) + 1; if (this.mf % 3) return; const c = this.mc, R = G.renderer, f = v.forward, h = v.pos.y + y + 0.05; c.position.set(v.pos.x - f.x * (v.spec.len / 2 - 0.1), h + 0.1, v.pos.z - f.z * (v.spec.len / 2 - 0.1)); c.lookAt(v.pos.x - f.x * 40, h - 1.2, v.pos.z - f.z * 40);
    const sh = R.shadowMap.autoUpdate, tm = R.toneMapping, old = R.getRenderTarget(); R.shadowMap.autoUpdate = false; v.group.visible = false; const pl = G.player.char.root.visible; G.player.char.root.visible = false; R.setRenderTarget(this.mt); R.render(G.scene, c); R.setRenderTarget(old); v.group.visible = true; G.player.char.root.visible = pl; R.shadowMap.autoUpdate = sh; R.toneMapping = tm;
  }
}
