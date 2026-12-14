// The missions. Titles, rewards and rules come from data/missions.json (the server enforces the same file).
// Each mission is a list of gameplay steps: travel, drive through gates, park, work stations, carry loads,
// escort visitors, help people, take photos, meet other real players, and so on.
import * as THREE from 'three';
import { Vehicle } from './vehicles.js';
import { randomLook, Character } from './character.js';
import { fmtQAR, mulberry32, clamp } from './util.js';
import { BIZ_RULES } from './economy.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const P2 = (x, z, extra) => ({ x, z, ...(extra || {}) });

export class Quests {
  constructor(G) {
    this.G = G; this.list = []; this.byId = {}; this.cats = {}; this.acts = {}; this.active = null;
    this.t = 0; this.claiming = new Set(); this.visitT = 0;
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(6, 0.35, 8, 40), this.ringMat); this.ring.visible = false; G.scene.add(this.ring);
    const bay = new THREE.Group();
    const lineM = new THREE.MeshBasicMaterial({ color: 0xffe07a, transparent: true, opacity: 0.9, depthWrite: false });
    for (const [x, z, w, d] of [[-1.3, 0, 0.12, 5.4], [1.3, 0, 0.12, 5.4], [0, 2.7, 2.72, 0.12], [0, -2.7, 2.72, 0.12]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), lineM); m.position.set(x, 0.02, z); bay.add(m); }
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 3), lineM); arrow.rotation.x = Math.PI / 2; arrow.position.set(0, 0.05, 1.6); bay.add(arrow);
    this.bay = bay; bay.visible = false; G.scene.add(bay);
    this.objs = new THREE.Group(); G.scene.add(this.objs);
    this.boxGeo = new THREE.BoxGeometry(0.5, 0.35, 0.4);
    this.boxMat = new THREE.MeshStandardMaterial({ color: 0xc8a46a, roughness: 0.8 });
  }
  get S() { return this.G.state; }

  async load() {
    const r = await fetch('data/missions.json'); const d = await r.json();
    this.list = d.list; this.cats = d.cats; this.acts = d.activities;
    for (const m of this.list) this.byId[m.id] = m;
  }

  // ---------- status ----------
  doneCount(id) { return (this.S.q || {})[id] || 0; }
  isDone(id) { return !!this.doneCount(id); }
  totalDone() { return Object.keys(this.S.q || {}).length; }
  lockReason(m) {
    const G = this.G;
    if ((m.mp || m.cat === 'mp') && !G.net?.online) return 'Play online to unlock';
    if ((m.id === 95 || m.id === 110) && !G.cal.ramadan) return 'Opens in Ramadan. You can practise it in the Prayer times app';
    if (m.when && !G.cal.season(m.when)) return G.cal.when(m.when);
    if (m.id === 89 && !this.isDone(82)) return 'Complete #82 Business Partners first';
    if (m.id === 76 && !(G.net?.friends.list.length)) return 'Add a friend first (Online tab)';
    return null;
  }
  status(m) {
    if (this.active && this.active.m.id === m.id) return 'active';
    if (this.isDone(m.id) && !m.repeat) return 'done';
    if (this.lockReason(m)) return 'locked';
    return this.isDone(m.id) ? 'repeat' : 'available';
  }
  progress(m) {
    if (this.isDone(m.id) && !m.repeat) return 1;
    if (this.active && this.active.m.id === m.id) { const R = this.active; return clamp((R.i + (R.frac || 0)) / R.steps.length, 0, 0.99); }
    if (m.passive || m.req) return this.reqProgress(m.req)[1];
    return this.isDone(m.id) ? 1 : 0;
  }
  reqProgress(req) {
    const S = this.S, G = this.G, W = G.world, fr = [];
    const poi = id => W.pois.find(p => p.id === id);
    for (const [k, v0] of Object.entries(req || {})) {
      let have = 0, v = v0;
      switch (k) {
        case 'biz': have = S.businesses.length; break;
        case 'bizType': have = S.businesses.some(b => { const p = poi(b); return p && (p.bizType || p.type) === v0; }) ? 1 : 0; v = 1; break;
        case 'propKind': have = S.properties.some(id => poi(id)?.kind === v0) ? 1 : 0; v = 1; break;
        case 'propPrice': have = Math.max(0, ...S.properties.map(id => poi(id)?.price || 0)); break;
        case 'earned': have = S.stats.earned; break;
        case 'wealth': have = S.money + S.bank; break;
        case 'carsBought': have = S.stats.carsBought || 0; break;
        case 'carType': have = S.vehicles.some(c => G.catalog.carTypes[c.model] === v0) ? 1 : 0; v = 1; break;
        case 'cars': have = S.vehicles.length; break;
        case 'staff': have = Math.max(0, ...Object.values(S.bizData || {}).map(d => d.staff || 0)); break;
        case 'bizLevel': have = Math.max(0, ...Object.values(S.bizData || {}).map(d => d.level || 1)); break;
        case 'tradeProfit': have = S.stats.tradeProfit || 0; break;
        case 'partnerships': have = G.net?.partners?.length || 0; break;
        case 'deeds': have = S.stats.deedsN || 0; break;
        case 'hasanat': have = S.hasanat; break;
        case 'done': have = this.totalDone(); break;
        case 'mpDone': have = S.stats.mpDone || 0; break;
        case 'shifts': case 'fares': case 'deliveries': have = S.stats[k] || 0; break;
        case 'mpHelp': have = S.stats.mpHelp || 0; break;
        case 'visited': have = S.visited.length; break;
        case 'furn': have = Math.max(0, ...Object.values(S.furniture || {}).map(f => Object.values(f).filter(Boolean).length), ...Object.values(S.homes || {}).map(h => h.n || 0)); break;
        case 'friends': have = G.net?.friends.list.length || 0; break;
        case 'tuned': have = S.stats.tuned || 0; break;
        case 'photos': have = S.photos.length; break;
        case 'hidden': have = S.hidden.length; break;
      }
      fr.push(v ? Math.min(1, have / v) : 1);
    }
    if (!fr.length) return [true, 1];
    return [fr.every(f => f >= 1), fr.reduce((a, b) => a + b, 0) / fr.length];
  }

  // ---------- lifecycle ----------
  start(id) {
    const G = this.G, m = this.byId[id]; if (!m) return;
    if (m.passive) { G.ui.toast('This goal completes automatically when you reach it — keep playing!'); return; }
    const lock = this.lockReason(m); if (lock) { G.ui.toast('🔒 ' + lock); return; }
    if (this.isDone(id) && !m.repeat) { G.ui.toast('Already completed. Mabrouk!'); return; }
    if (this.active) { G.ui.toast('Finish or abandon your current mission first (J → Abandon).'); return; }
    const def = DEFS[id]; if (!def) { G.ui.toast('Mission not available.'); return; }
    const R = { m, i: 0, t: 0, data: {}, s: {}, steps: [] };
    this.active = R;
    try { R.steps = def(this.kit()); } catch (e) { console.error(e); this.active = null; G.ui.toast('Could not start this mission here.'); return; }
    G.ui.closeAll();
    G.ui.missionBanner(`#${m.id} ${m.title}`, m.desc);
    G.audio.chime(0.6);
    if (G.net?.online) G.net.act('mstart', { id }).then(r => { if (!r.ok && this.active === R) { G.ui.toast('⚠ ' + r.err); this.abort(true); } });
    this.enterStep();
  }
  enterStep() {
    const R = this.active; if (!R) return;
    R.s = {}; R.hint = ''; R.timer = undefined; R.frac = 0;
    const st = R.steps[R.i];
    if (st && st.enter) st.enter(R);
  }
  abort(silent) {
    if (!this.active) return;
    this.cleanup(); this.active = null;
    if (!silent) this.G.ui.toast('Mission abandoned.');
  }
  fail(reason) {
    const R = this.active; if (!R) return false;
    this.G.ui.missionBanner(`#${R.m.id} ${R.m.title}`, 'Mission failed — ' + reason + '. Try again from the Missions menu (J).', false, true);
    this.G.audio.error(); this.cleanup(); this.active = null; return false;
  }
  cleanup() {
    const G = this.G, R = this.active; if (!R) return;
    this.ring.visible = false; this.bay.visible = false;
    const d = R.data;
    if (d.car) { const car = d.car; if (G.player.vehicle === car) G.player.exitVehicle(true); setTimeout(() => G.vehicles.remove(car), 50); }
    for (const v of d.props || []) { if (v.isVehicle) G.vehicles.remove(v.v); else this.objs.remove(v); }
    for (const n of d.npcs || []) setTimeout(() => G.npcs.remove(n), 4000);
    for (const c of d.pax || []) c.root.parent?.remove(c.root);
    if (d.box) { G.player.char.root.remove(d.box); G.player.carry = false; }
    if (G.missions.active && R.steps[R.i]?.activity === G.missions.active.id) G.missions.abort();
    if (G.player.state === 'busy') G.player.state = 'foot';
  }
  async complete() {
    const G = this.G, R = this.active; if (!R) return;
    const m = R.m; this.cleanup(); this.active = null;
    await this.reward(m);
  }
  async reward(m) {
    const G = this.G, S = this.S;
    if (G.eco.online) {
      const r = await G.net.act('mission', { id: m.id });
      if (!r.ok) { G.ui.missionBanner(`#${m.id} ${m.title}`, 'Not verified by the server: ' + r.err, false, true); G.audio.error(); return false; }
    } else {
      S.q[m.id] = (S.q[m.id] || 0) + 1; G.goals.bump('mission'); if (m.money) G.goals.bump('earn', m.money);
      if (m.money) { S.money += m.money; S.stats.earned += m.money; G.eco.log(m.money, `Mission ${m.id}: ${m.title}`); }
      if (m.hasanat) { S.hasanat += m.hasanat; S.deeds.unshift({ d: S.day, text: m.title, h: m.hasanat, cat: 'mission' }); }
      if (m.mp && S.q[m.id] === 1) S.stats.mpDone++;
    }
    if (m.money) G.ui.moneyPop(m.money);
    if (m.hasanat) G.ui.hasanatPop(m.hasanat, m.title);
    G.ui.missionBanner(`✅ #${m.id} ${m.title}`, `Mission complete${m.money ? ' · +' + fmtQAR(m.money) : ''}${m.hasanat ? ' · +' + m.hasanat + ' Hasanat' : ''} · ${this.totalDone()}/${this.list.length}`, true);
    G.audio.success();
    G.eco.save(true);
    return true;
  }

  // events from the rest of the game
  emit(name, data) {
    const R = this.active; if (!R) return;
    const st = R.steps[R.i]; if (!st) return;
    if (st.on) st.on(R, name, data);
  }

  update(dt) {
    const G = this.G, S = this.S;
    this.t += dt;
    // landmark visits (for "Every Landmark") and passive goals
    this.visitT += dt;
    if (this.visitT > 1) {
      this.visitT = 0;
      if (G.mode !== 'inside') { const p = G.player.vehicle ? G.player.vehicle.pos : G.player.pos; for (const l of G.world.landmarks) if (!S.visited.includes(l.id) && Math.hypot(l.x - p.x, l.z - p.z) < 120) { G.eco.visit(l.id); G.ui.toast(`📍 Landmark visited: ${l.name} (${S.visited.length}/${G.world.landmarks.length})`); } }
      for (const m of this.list) {
        if (!m.passive || this.isDone(m.id) || this.claiming.has(m.id) || this.lockReason(m)) continue;
        if (this.reqProgress(m.req)[0]) { this.claiming.add(m.id); this.reward(m).finally(() => setTimeout(() => this.claiming.delete(m.id), 5000)); }
      }
    }
    const R = this.active; this.ring.visible = false; this.bay.visible = false;
    if (!R) return;
    R.t += dt;
    const st = R.steps[R.i];
    if (!st) { this.complete(); return; }
    let done = false;
    try { done = st.update(R, dt); } catch (e) { console.error(e); this.fail('something went wrong'); return; }
    if (!this.active) return;
    // followers walk after the player
    if (R.data.followers) this.updateFollowers(R, dt);
    if (st.ring && G.mode !== 'inside') { const t = st.target && st.target(R); if (t) { const p = G.player.vehicle ? G.player.vehicle.pos : G.player.pos; this.ring.visible = true; this.ring.position.set(t.x, G.world.heightAt(t.x, t.z) + 4, t.z); this.ring.lookAt(p.x, this.ring.position.y, p.z); this.ring.scale.setScalar(st.ringScale || 1); } }
    if (st.bay && G.mode !== 'inside') { const b = st.bay(R); if (b) { this.bay.visible = true; this.bay.position.set(b.x, G.world.heightAt(b.x, b.z) + 0.02, b.z); this.bay.rotation.y = b.h; } }
    this.ringMat.opacity = 0.45 + Math.sin(this.t * 4) * 0.15;
    if (done) {
      if (st.exit) st.exit(R);
      R.i++;
      if (R.i >= R.steps.length) this.complete();
      else { G.audio.chime(0.35); this.enterStep(); }
    }
  }
  updateFollowers(R, dt) {
    const G = this.G, P = G.player;
    R.data.followers.forEach((n, k) => {
      if (G.mode === 'inside') return;
      const dx = P.pos.x - n.pos.x, dz = P.pos.z - n.pos.z, d = Math.hypot(dx, dz), want = 2 + k * 1.1;
      if (d > 40) { n.pos.set(P.pos.x - 2 - k, G.world.heightAt(P.pos.x, P.pos.z), P.pos.z - 2); return; }
      const sp = d > want ? Math.min(P.speedH > 4 ? 5 : 2.6, (d - want) * 2) : 0;
      if (sp > 0.05) { n.pos.x += dx / d * sp * dt; n.pos.z += dz / d * sp * dt; n.yaw = Math.atan2(dx, dz); }
      n.speed = sp; n.mode = 'move'; n.pos.y = G.world.heightAt(n.pos.x, n.pos.z);
    });
  }

  // ---------- UI hooks ----------
  hud() {
    const R = this.active; if (!R) return null;
    const st = R.steps[R.i]; if (!st) return null;
    let text = typeof st.text === 'function' ? st.text(R) : st.text;
    if (st.activity && this.G.missions.active) text = this.G.missions.active.text || text;
    if (R.hint) text += ` — ${R.hint}`;
    const timer = st.activity && this.G.missions.active ? this.G.missions.active.timer : R.timer;
    return { title: `#${R.m.id} ${R.m.title}`, text: `${text}  (step ${R.i + 1}/${R.steps.length})`, timer };
  }
  markers() {
    const R = this.active; if (!R) return [];
    const st = R.steps[R.i]; if (!st || !st.target) return [];
    const t = st.target(R); return t ? [{ x: t.x, z: t.z, color: '#ffd34d', beam: true }] : [];
  }
  interactables() {
    const R = this.active; if (!R) return [];
    const st = R.steps[R.i]; return st && st.interact ? st.interact(R) : [];
  }
  insideSpots() {
    const R = this.active; if (!R) return [];
    const st = R.steps[R.i]; return st && st.insideSpot ? [st.insideSpot(R)].filter(Boolean) : [];
  }

  // ---------- step toolkit ----------
  kit() {
    const G = this.G, Q = this, W = G.world;
    const P = () => G.player;
    const here = () => { const p = G.player; return p.vehicle && (p.state === 'drive' || p.state === 'ride') ? p.vehicle.pos : p.pos; };
    const outside = () => G.mode !== 'inside';
    const driving = () => G.player.state === 'drive' && !!G.player.vehicle;
    const kmh = () => driving() ? Math.abs(G.player.vehicle.speed) * 3.6 : 0;
    const lm = id => { const l = W.landmarks.find(q => q.id === id); return { x: l.x, z: l.z, name: l.name }; };
    const poiId = id => W.pois.find(p => p.id === id);
    const nearestPoi = fn => { const p = here(), o = G.mode === 'inside' ? (G.interiors.outside || p) : p; let best = null, bd = 1e9; for (const q of W.pois) if (fn(q)) { const d = dist(q, o); if (d < bd) { bd = d; best = q; } } return best; };
    const door = (poi, out = 3) => ({ x: poi.x + Math.sin(poi.rot || 0) * out, z: poi.z + Math.cos(poi.rot || 0) * out, name: poi.name });
    const resolve = (t, R) => typeof t === 'function' ? t(R) : t;
    const roadNear = (x, z) => W.lanePoint(x, z) || { x: x + 4, z: z + 4, h: 0 };
    const spawnNpc = (R, kind, x, z, mode = 'idle') => { const n = G.deeds.spawnNPC(randomLook(Math.random, kind), x, z, 0); n.mode = mode; (R.data.npcs ||= []).push(n); return n; };
    const prop = (R, mesh) => { this.objs.add(mesh); (R.data.props ||= []).push(mesh); return mesh; };
    const busyOn = () => { const p = P(); if (p.state === 'foot') { p.state = 'busy'; p.busyMode = 'help'; } };
    const busyOff = () => { const p = P(); if (p.state === 'busy') p.state = 'foot'; };
    const mpOk = (o, R) => { const n = G.net?.nearby(o.mpR || 60, o).length || 0; if (n < (o.mpN || 1)) { R.hint = o.mpText || 'another player needs to be with you'; return false; } return true; };

    const K = {
      G, lm, poiId, nearestPoi, door, roadNear, here, at: k => ({ ...W.at(k) }),
      // travel to a place
      go(tg, text, o = {}) {
        return { text, ring: o.ring, ringScale: o.ringScale,
          enter(R) { R.s.tg = resolve(tg, R); },
          target: R => R.s.tg,
          update(R) {
            if (!outside()) { R.hint = 'go outside'; return false; }
            R.hint = '';
            const t = R.s.tg; if (!t) return true;
            if (o.veh && !driving()) { R.hint = 'get in a vehicle'; return false; }
            if (o.mission && P().vehicle !== R.data.car) { R.hint = 'use the mission vehicle'; return false; }
            if (o.foot && P().state !== 'foot') { R.hint = 'on foot'; return false; }
            const d = dist(here(), t); R.frac = clamp(1 - d / 1500, 0, 0.95);
            if (d > (o.r || 10)) return false;
            if (o.stop && kmh() > 8) { R.hint = 'stop the vehicle'; return false; }
            if (o.followers && R.data.followers && R.data.followers.some(n => dist(n.pos, here()) > 14)) { R.hint = 'wait for your group'; return false; }
            if (o.mp && !mpOk(o, R)) return false;
            if (o.maxDmg && R.data.car && R.data.car.damage - (R.data.dmg0 || 0) > o.maxDmg) return Q.fail('the car was damaged');
            return true;
          } };
      },
      enter(match, text) {
        const fn = typeof match === 'function' ? match : (p => p.type === match || p.id === match);
        return { text,
          enter(R) { R.s.poi = nearestPoi(fn); },
          target: R => outside() && R.s.poi ? R.s.poi : null,
          update(R) { const ok = G.mode === 'inside' && G.interiors.poi && fn(G.interiors.poi); R.hint = !ok && G.mode === 'inside' ? 'go outside first' : ''; return ok; } };
      },
      leave(text = 'Step back outside') { return { text, update: () => outside() && !G.fading }; },
      ev(names, n, text, o = {}) {
        names = [].concat(names);
        return { text: R => `${typeof text === 'function' ? text(R) : text}${n > 1 || o.sum ? ` (${o.sum ? fmtQAR(R.s.c || 0) + ' / ' + fmtQAR(n) : (R.s.c || 0) + '/' + n})` : ''}`,
          enter(R) { R.s.c = 0; o.enter && o.enter(R); },
          on(R, name, data) { if (names.includes(name)) R.s.c += o.sum ? (data?.amt || 0) : 1; },
          target: R => o.target ? resolve(o.target, R) : null,
          update(R) { R.frac = Math.min(0.95, (R.s.c || 0) / n); if (o.mp && !mpOk(o, R)) return false; return (R.s.c || 0) >= n; } };
      },
      cond(fn, text, o = {}) { return { text, target: R => o.target ? resolve(o.target, R) : null, update: R => fn(R) }; },
      stay(sec, at, text, o = {}) {
        return { text: R => `${text} (${Math.max(0, Math.ceil(sec - (R.s.t || 0)))}s)`,
          enter(R) { R.s.t = 0; R.s.at = resolve(at, R); },
          target: R => R.s.at,
          update(R, dt) {
            R.hint = '';
            let ok = true;
            if (R.s.at) { if (!outside() || dist(here(), R.s.at) > (o.r || 25)) { ok = false; R.hint = 'stay in the area'; } }
            if (o.veh && (!driving() || kmh() > 3)) { ok = false; R.hint = 'park your car here'; }
            if (o.own && !(P().vehicle && P().vehicle.recId)) { ok = false; R.hint = 'use your own car'; }
            if (o.mp && ok && !mpOk(o, R)) ok = false;
            if (ok) R.s.t += dt; else if (o.reset) R.s.t = 0;
            R.frac = R.s.t / sec; return R.s.t >= sec;
          } };
      },
      // interaction points (hold E). o.inside = POI type/id for points inside a building (room coordinates)
      work(spots, text, o = {}) {
        const inMatch = () => G.mode === 'inside' && G.interiors.poi && (G.interiors.poi.type === o.inside || G.interiors.poi.id === o.inside);
        return { text: R => `${text} (${R.s.k || 0}/${R.s.spots?.length || 0})`,
          enter(R) { R.s.spots = resolve(spots, R); R.s.k = 0; o.enter && o.enter(R); },
          target: R => (!o.inside && outside() && R.s.spots[R.s.k]) || (o.inside && outside() && o.insideTarget ? resolve(o.insideTarget, R) : null),
          insideSpot: R => o.inside && inMatch() ? R.s.spots[R.s.k] : null,
          interact(R) {
            const sp = R.s.spots[R.s.k]; if (!sp) return [];
            if (o.inside ? !inMatch() : !outside()) return [];
            return [{ x: sp.x, z: sp.z, r: o.r || 2.2, label: sp.label || o.label || text, hold: o.hold ?? 1.6, onHold: busyOn, cancel: busyOff,
              action: () => {
                busyOff();
                if (o.cost && !G.eco.donate(o.cost, o.costWhy || text, o.deedPts || 1, o.deedText || text, o.deedCat || 'charity')) return;
                if (sp.carry !== undefined) Q.setCarry(R, sp.carry);
                if (sp.say && sp.npc) G.ui.bubble(sp.npc, sp.say, 3);
                R.s.k++; G.audio.chime(0.3); sp.done && sp.done(R);
              } }];
          },
          update(R) { R.frac = (R.s.k || 0) / (R.s.spots.length || 1); if (o.mp && !mpOk(o, R)) return false; return R.s.k >= R.s.spots.length; } };
      },
      // drive through gates
      cps(pts, text, o = {}) {
        return { text: R => `${text} — gate ${Math.min(R.s.i + 1, R.s.pts.length)}/${R.s.pts.length}${o.maxKmh ? ` · limit ${o.maxKmh} km/h` : ''}`, ring: true, ringScale: o.ringScale,
          enter(R) { R.s.pts = resolve(pts, R); R.s.i = 0; R.s.t = 0; R.s.dmg0 = P().vehicle ? P().vehicle.damage : 0; },
          target: R => R.s.pts[R.s.i],
          update(R, dt) {
            R.hint = '';
            if (!outside()) return false;
            if (o.veh !== false && !driving()) { R.hint = 'get in a vehicle'; R.s.t += o.limit ? dt : 0; return false; }
            if (o.mission && P().vehicle !== R.data.car) { R.hint = 'use the mission vehicle'; return false; }
            if (o.types && !o.types.includes(P().vehicle.type)) { R.hint = 'needs a ' + o.types.join('/'); return false; }
            R.s.t += dt;
            if (o.limit) { R.timer = o.limit - R.s.t; if (R.timer < 0) return Q.fail('out of time'); }
            if (o.maxKmh) { if (kmh() > o.maxKmh + 3) { R.s.over = (R.s.over || 0) + dt; R.hint = 'slow down!'; if (R.s.over > 2) return Q.fail(`you went over ${o.maxKmh} km/h`); } else R.s.over = 0; }
            const car = P().vehicle;
            if (o.maxDmg && car.damage - R.s.dmg0 > o.maxDmg) return Q.fail('too much damage');
            const p = R.s.pts[R.s.i];
            if (dist(here(), p) < (o.r || 12)) {
              if (p.stop && kmh() > 3) { R.hint = 'come to a full stop'; return false; }
              if (o.mp && !mpOk({ mpR: o.mpR || 120, veh: true, mpText: 'wait for your partner at the gate' }, R)) return false;
              R.s.i++; G.audio.chime(0.4); if (p.stop) G.ui.toast(p.say || '🚏 Stop completed');
            }
            R.frac = R.s.i / R.s.pts.length;
            return R.s.i >= R.s.pts.length;
          } };
      },
      park(spots, text, o = {}) {
        return { text: R => `${text} (${R.s.k}/${R.s.spots.length})`,
          enter(R) { R.s.spots = resolve(spots, R); R.s.k = 0; R.s.hold = 0; },
          target: R => R.s.spots[R.s.k], bay: R => R.s.spots[R.s.k],
          update(R, dt) {
            const sp = R.s.spots[R.s.k]; if (!sp) return true;
            R.hint = '';
            if (!driving()) { R.hint = 'drive into the bay'; return false; }
            if (o.mission && P().vehicle !== R.data.car) { R.hint = 'use the guest car'; return false; }
            const v = P().vehicle, d = dist(v.pos, sp);
            let dh = Math.abs(((v.heading - sp.h) % Math.PI + Math.PI * 1.5) % Math.PI - Math.PI / 2);
            if (d < (o.tol || 1.9) && dh < 0.3 && Math.abs(v.speed) < 0.6) { R.s.hold += dt; R.hint = 'hold still…'; } else { R.s.hold = 0; if (d < 6) R.hint = dh >= 0.3 ? 'straighten up' : 'line up inside the bay'; }
            if (R.s.hold > 1) { R.s.k++; R.s.hold = 0; G.audio.chime(0.5); G.ui.toast('🅿 Perfectly parked!'); if (o.after) o.after(R); }
            R.frac = R.s.k / R.s.spots.length;
            return R.s.k >= R.s.spots.length;
          } };
      },
      // spawn a mission vehicle on the nearest road
      car(model, at, o = {}) {
        return { text: 'Preparing the vehicle…',
          enter(R) {
            const a = resolve(at, R); const rd = o.exact ? a : roadNear(a.x, a.z);
            const v = new Vehicle(G, model, o.color || '#f4f4f2', {}); v.missionCar = true; v.place(rd.x, rd.z, rd.h ?? 0); G.vehicles.add(v);
            if (R.data.car && R.data.car !== v) { const old = R.data.car; if (P().vehicle === old) P().exitVehicle(true); G.vehicles.remove(old); }
            R.data.car = v; R.data.dmg0 = 0;
          },
          update: () => true };
      },
      getIn(text = 'Get into the vehicle (F)') {
        return { text, target: R => R.data.car ? R.data.car.pos : null, update(R) { const ok = P().vehicle === R.data.car && P().state === 'drive'; if (ok) R.data.dmg0 = R.data.car.damage; return ok; } };
      },
      followers(n, kind, text) {
        return { text, enter(R) {
          const p = here(); R.data.followers = [];
          for (let k = 0; k < n; k++) { const f = spawnNpc(R, kind || 'casual', p.x + 2 + k, p.z + 2, 'move'); R.data.followers.push(f); if (k === 0) G.ui.bubble(f, text || 'Ahlan! Lead the way.', 3); }
        }, update: () => true };
      },
      pax(n) {
        return { text: 'Passengers boarding…', update(R) {
          if (!driving()) { R.hint = 'get in your car first'; return false; }
          const v = P().vehicle; R.data.pax = [];
          for (let k = 0; k < Math.min(2, n); k++) { const c = new Character(randomLook(Math.random, ['casual', 'abaya', 'thobe'][k % 3])); c.update(0.1, { mode: 'sit' }); c.root.position.set(k ? 0.4 : -0.4, v.spec.seat[1] - 0.5, -0.9); v.body.add(c.root); R.data.pax.push(c); }
          G.ui.toast('🧳 Your passengers are on board. "Ahlan! We are excited to see Doha!"', 4); return true;
        } };
      },
      deed(type, cat, text) {
        return { text,
          enter(R) { R.s.c = 0; R.s.tries = 0; R.s.ok = !!G.deeds.spawnOpportunity(type, true); },
          on(R, name) { if (name === 'deed:' + cat) R.s.c = 1; },
          target: () => { const i = G.deeds.list.findIndex(q => q.type === type); return i < 0 ? null : G.deeds.markers()[i] || null; },
          update(R, dt) { if (!G.deeds.list.some(q => q.type === type) && !R.s.c) { R.s.tries += dt; if (R.s.tries > 3) { R.s.tries = 0; G.deeds.spawnOpportunity(type, true); } } return R.s.c > 0; } };
      },
      activity(id, text) {
        return { text, activity: id,
          enter(R) { R.s.c = 0; if (G.missions.active && G.missions.active.id !== id) G.missions.abort(); if (!G.missions.active) G.missions.start(id, { quest: true }); },
          on(R, name) { if (name === 'act:' + id) R.s.c = 1; if (name === 'actfail:' + id) R.s.f = 1; },
          update(R) { if (R.s.f) return Q.fail('the activity failed'); if (!G.missions.active && !R.s.c && id !== 'taxi') { G.missions.start(id, { quest: true }); } return R.s.c > 0; } };
      },
      give(item, n, text, say) {
        return { text: R => `${text} (${R.s.k || 0}/${n})`,
          enter(R) { R.s.k = 0; R.s.given = new Set(); },
          interact(R) {
            if (!outside()) return [];
            const p = P().pos; let best = null, bd = 2.6;
            for (const npc of G.npcs.near(p, 3)) { if (npc.special || R.s.given.has(npc) || npc.state === 'down') continue; const d = dist(npc.pos, p); if (d < bd) { bd = d; best = npc; } }
            if (!best) return [];
            return [{ x: best.pos.x, z: best.pos.z, r: 2.6, label: `Offer ${item === 'water' ? 'a bottle of water' : item}`, action: () => {
              const inv = G.state.inventory; if (!inv[item]) { G.ui.toast(`You have no ${item} left — buy more at a grocery.`); return; }
              inv[item]--; if (!inv[item]) delete inv[item]; R.s.given.add(best); R.s.k++; G.npcs.greet?.(best); G.ui.bubble(best, say || 'Jazak Allahu khayran!', 3);
              G.eco.deed(8, 'Gave water to someone in the heat', 'kindness');
            } }];
          },
          update(R) { R.frac = R.s.k / n; return R.s.k >= n; } };
      },
      mpNear(sec, r, text, o = {}) { return K.stay(sec, o.at || null, text, { ...o, mp: true, mpR: r, r: o.r || 40 }); },
      chests(n, text) {
        return { text: R => `${text} (${R.s.k}/${n})`,
          enter(R) {
            const cands = ['souqc', 'msheireb', 'miapark', 'park', 'spawn', 'fanar', 'poi44', 'poi47', 'poi48', 'poi49', 'poi42', 'poi45', 'poi46', 'clock'].map(k => { const p = W.at(k); return [p.x + 3, p.z + 3]; });
            const seed = [...(G.net?.room?.code || 'DOHA')].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
            const rng = mulberry32(seed); const pick = [];
            while (pick.length < n) { const c = cands[Math.floor(rng() * cands.length)]; if (!pick.includes(c)) pick.push(c); }
            R.s.k = 0; const free = (x, z) => { const t = { x, z }; W.col.resolve(t, 0.6, 0.2, 1.8); return Math.hypot(t.x - x, t.z - z) < 0.05 && W.isLand(x, z); };
            const open = (x, z) => { for (let r = 0; r < 80; r += 2) for (let a = 0; a < 16; a++) { const q = [x + Math.cos(a / 8 * Math.PI) * r, z + Math.sin(a / 8 * Math.PI) * r]; if (free(q[0], q[1]) && free(q[0] + 1.5, q[1]) && free(q[0] - 1.5, q[1])) return q; } return [x, z]; };
            R.s.ch = pick.map(p => open(p[0], p[1])).map(([x, z]) => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.6), new THREE.MeshStandardMaterial({ color: 0x7a4a1c, roughness: 0.7 })); b.position.y = 0.3; g.add(b); const l = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.65), new THREE.MeshStandardMaterial({ color: 0xd8b04a, metalness: 0.8, roughness: 0.3, emissive: 0x332200 })); l.position.y = 0.62; g.add(l); g.position.set(x, W.heightAt(x, z), z); prop(R, g); return { x, z, g, found: false }; });
          },
          target: R => { const p = here(); return R.s.ch.filter(c => !c.found).sort((a, b) => dist(a, p) - dist(b, p))[0] || null; },
          interact(R) { const c = R.s.ch.find(q => !q.found && dist(q, P().pos) < 2.5); return c ? [{ x: c.x, z: c.z, r: 2.5, label: 'Open the treasure chest', action: () => { c.found = true; c.g.visible = false; R.s.k++; G.audio.success(); G.ui.toast(`💰 Treasure found! (${R.s.k}/${n})`); } }] : []; },
          update(R) { R.s.ch.forEach(c => { if (!c.found) c.g.rotation.y += 0.02; }); R.frac = R.s.k / n; return R.s.k >= n; } };
      },
      instant(fn, text = '…') { return { text, enter(R) { fn(R); }, update: () => true }; },
      props(fn) { return K.instant(R => fn(R, m => prop(R, m))); },
      parkedCars(spotsFn) { return K.instant(R => { for (const s of spotsFn(R)) { const v = new Vehicle(G, ['oryx_sedra', 'dhow_majlis', 'lusail_grand', 'sidra_hauler'][Math.floor(Math.random() * 4)], ['#8a8f96', '#111214', '#f4f4f2', '#1d3557', '#7a1018'][Math.floor(Math.random() * 5)], { parked: true }); v.place(s.x, s.z, s.h || 0); G.vehicles.add(v); (R.data.props ||= []).push({ isVehicle: true, v }); } }); },
      side(near, a, b) { const s = G.deeds.sidewalkSpot(near, a, b); return s ? { x: s.x, z: s.z } : { x: near.x + a, z: near.z }; },
    };
    return K;
  }
  setCarry(R, on) {
    const G = this.G, P = G.player;
    if (on) { if (!R.data.box) { R.data.box = new THREE.Mesh(this.boxGeo, this.boxMat); R.data.box.position.set(0, 1.05, 0.38); } P.char.root.add(R.data.box); P.carry = true; }
    else { if (R.data.box) P.char.root.remove(R.data.box); P.carry = false; }
  }
}

// ---------------------------------------------------------------- mission scripts
const ring4 = (c, r, n = 4, a0 = 0) => Array.from({ length: n }, (_, k) => ({ x: c.x + Math.cos(a0 + k / n * Math.PI * 2) * r, z: c.z + Math.sin(a0 + k / n * Math.PI * 2) * r }));
const front = (poi, d, lat = 0) => { const s = Math.sin(poi.rot || 0), c = Math.cos(poi.rot || 0); return { x: poi.x + s * d + c * lat, z: poi.z + c * d - s * lat }; };

const DEFS = {
  // ---------------- JOBS & CAREERS ----------------
  1: K => [K.go(K.poiId('poi34'), 'Go to the Rawa Taxi Depot', { r: 30 }), K.ev('fare', 3, 'Get into a taxi in the depot car park (F) and complete fares')],
  2: K => [K.activity('delivery', 'Deliver order 1'), K.activity('delivery', 'Deliver order 2')],
  3: K => { const g = K.poiId('poi45'); return [
    K.go(K.door(g), 'Go to Al Baraka Grocery', { r: 8 }),
    K.work(() => [{ ...K.door(g, 2.5), label: 'Load the customers\' orders' }], 'Load the orders', { hold: 2 }),
    K.go(() => K.side(g, 250, 600), 'Deliver order 1 to the customer\'s door', { r: 8, stop: true }),
    K.go(R => K.side(K.here(), 250, 600), 'Deliver order 2 to the customer\'s door', { r: 8, stop: true })]; },
  4: K => [K.enter('poi50', 'Go to Al Bidda Grand Hotel and step inside'),
    K.work([P2(-3, -4, { label: 'Check in a guest' }), P2(0, -4, { label: 'Check in a family' }), P2(3, -4, { label: 'Hand over room keys' }), P2(6, 2, { label: 'Help with luggage' })], 'Work the reception', { inside: 'poi50', hold: 1.8 })],
  5: K => { const h = K.poiId('poi50'); const bay1 = K.at('bayH1'), bay2 = K.at('bayH2'); return [
    K.go(K.door(h), 'Go to the hotel entrance', { r: 10 }),
    K.car('lusail_grand', () => K.door(h, 10), { color: '#111214' }), K.getIn('A guest arrived — get into their car (F)'),
    K.park([bay1], 'Park the guest car in the marked bay', { mission: true }),
    K.instant(R => { if (K.G.player.vehicle) K.G.player.exitVehicle(); }, 'Hand over'), K.go(K.door(h), 'Walk back to the hotel entrance', { r: 8, foot: true }),
    K.car('falcon_gt', () => K.door(h, 10), { color: '#7a1018' }), K.getIn('Another guest — get into their car (F)'),
    K.park([bay2], 'Park it neatly in the next bay', { mission: true })]; },
  6: K => { const hq = K.poiId('poi58'); return [
    K.go(K.door(hq), 'Report to Doha Logistics HQ', { r: 12 }),
    K.car('sidra_hauler', () => K.door(hq, 12), { color: '#e6a817' }), K.getIn('Get into the company pickup (F)'),
    K.go(() => K.side(hq, 300, 700), 'Deliver parcel 1', { r: 10, stop: true, mission: true }),
    K.go(R => K.side(K.here(), 300, 700), 'Deliver parcel 2', { r: 10, stop: true, mission: true }),
    K.go(R => K.side(K.here(), 300, 700), 'Deliver parcel 3', { r: 10, stop: true, mission: true }),
    K.go(() => K.door(hq, 10), 'Return the pickup to the HQ', { r: 14, stop: true, mission: true })]; },
  7: K => [K.enter('poi54', 'Go inside Lusail Fresh Market'),
    K.work([P2(-5, -3), P2(-2, -3), P2(1, -3), P2(4, -3), P2(5, 2)].map((p, k) => ({ ...p, label: ['Stock the rice shelf', 'Stock dates & honey', 'Stack water bottles', 'Fill the spice rack', 'Arrange fresh fruit'][k] })), 'Stock the shelves', { inside: 'poi54', hold: 1.6 })],
  8: K => { const a = K.lm('amphitheatre'), p = K.lm('pigeon'); return [
    K.go(K.at('katara'), 'Meet your tour group at Katara', { r: 20, foot: true }),
    K.followers(3, 'casual', 'Marhaba! We are ready for the tour.'),
    K.go(a, 'Lead the group to the Katara Amphitheatre', { r: 30, foot: true, followers: true }),
    K.stay(8, a, 'Tell them about the amphitheatre', { r: 45 }),
    K.go(p, 'Lead the group to the Pigeon Towers', { r: 26, foot: true, followers: true }),
    K.stay(6, p, 'Explain the pigeon towers', { r: 30 })]; },
  9: K => { const d = K.poiId('poi34'); return [
    K.go(d, 'Go to the Rawa Taxi Depot (Doha Drive Car Rental)', { r: 30 }),
    K.car('oryx_sedra', () => d, { color: '#2b5c8a' }), K.getIn('Get into the rental car (F)'),
    K.go(K.at('rentdrop'), 'Deliver the car to the customer at The Pearl', { r: 25, stop: true, mission: true, maxDmg: 30 }),
    K.instant(R => { K.G.ui.toast('🔑 "Shukran! The car is perfect." — the customer signs the rental papers.', 4); }, 'Hand over')]; },
  10: K => { const r = K.poiId('poi48'), apt = K.poiId('poi64'); return [
    K.enter('poi48', 'Go to Doha Homes Realty and meet your client'),
    K.leave('Walk outside with your client'),
    K.followers(1, 'thobe', 'As-salamu alaykum! Please show me the studio.'),
    K.go(K.door(apt), 'Walk your client to the Downtown Studio Apartment', { r: 6, foot: true, followers: true }),
    K.stay(6, K.door(apt), 'Show the apartment and answer questions', { r: 12 })]; void r; },
  11: K => [K.go(() => K.nearestPoi(p => p.type === 'petrol'), 'Go to the nearest Sidra Fuel Mart', { r: 25 }),
    K.parkedCars(R => { const p = K.nearestPoi(q => q.type === 'petrol'); R.data.station = p; return [-7.5, -2.5, 2.5, 7.5].map(l => { const f = front(p, 12, l); return { ...f, h: (p.rot || 0) + Math.PI / 2 }; }); }),
    K.work(R => [-7.5, -2.5, 2.5, 7.5].map((l, k) => ({ ...front(R.data.station, 9.5, l), label: `Refuel customer ${k + 1}'s car` })), 'Refuel the cars', { hold: 2.5 })],
  12: K => { const d = K.poiId('poi34'); return [
    K.go(d, 'Go to the depot to collect the city bus', { r: 30 }),
    K.car('majd_coach', () => d, { color: '#c0262b' }), K.getIn('Get into the Al Majd city bus (F)'),
    K.cps([1, 2, 3, 4, 5].map(k => ({ ...K.at('bus' + k), stop: true, say: ['🚏 Stop 1: passengers boarding', '🚏 Stop 2: Najma', '🚏 Stop 3: B Ring Road', '🚏 Stop 4: Msheireb', '🚏 Stop 5: Souq Waqif'][k - 1] })).concat([K.roadNear(d.x, d.z)]), 'Drive the route and stop at each bus stop', { mission: true, r: 16 })]; },
  13: K => [K.enter('poi42', 'Go inside Al Bustan Restaurant'),
    K.work([P2(-6, -4), P2(-2, -4), P2(2, -4), P2(6, -4), P2(0, 3)].map((p, k) => ({ ...p, label: `Serve table ${k + 1}` })), 'Serve the tables', { inside: 'poi42', hold: 1.6 })],
  14: K => { let A, Bp; return [
    K.go(() => { const g = K.poiId('poi54'); A = K.side(g, 25, 60); Bp = K.side(A, 12, 22); return A; }, 'Go to the Lusail building site', { r: 12 }),
    K.props((R, add) => { for (const [p, col] of [[A, 0xb9a27a], [Bp, 0x9a9a9a]]) { for (let k = 0; k < 6; k++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.2), new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 })); m.position.set(p.x + (k % 3) * 0.42 - 0.4, 0.25 + Math.floor(k / 3) * 0.21, p.z); add(m); } const cone = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.7, 10), new THREE.MeshStandardMaterial({ color: 0xff6a00 })); cone.position.set(p.x + 1.5, 0.35, p.z + 1); add(cone); } }),
    K.work(() => { const s = []; for (let k = 0; k < 4; k++) { s.push({ ...A, label: `Pick up load ${k + 1}`, carry: true }); s.push({ ...Bp, label: `Set down load ${k + 1}`, carry: false }); } return s; }, 'Carry the blocks', { hold: 1.2 }),
    K.work(() => [{ ...Bp, label: 'Lay the blocks carefully' }], 'Lay the blocks', { hold: 3 })]; },

  // ---------------- ISLAMIC GOOD DEEDS ----------------
  16: K => [K.ev('donate', 1, 'Give sadaqah: donate at Al Khair Charity Center, a mosque donation box, or to a person in need', { target: () => K.poiId('poi49') })],
  17: K => [K.deed('elder', 'elderly', 'Find the elderly person (green ♥) and help them cross')],
  18: K => [K.ev('buyfood', 1, 'Buy some food at a grocery, café or restaurant', { target: () => K.nearestPoi(p => p.type === 'grocery' || p.type === 'cafe') }), K.deed('hungry', 'feeding', 'Find the hungry worker (green ♥) and give them your food')],
  19: K => [K.props((R, add) => {
      const s = K.side(K.here(), 120, 260); const rd = K.roadNear(s.x, s.z);
      const v = new Vehicle(K.G, 'dhow_majlis', '#5a4a3a', { parked: true }); v.place(rd.x, rd.z, rd.h); v.hazard = true; K.G.vehicles.add(v); (R.data.props ||= []).push({ isVehicle: true, v }); R.data.broken = v;
      const n = K.G.deeds.spawnNPC(randomLook(Math.random, 'thobe'), rd.x + 2.5, rd.z + 2.5, 0); n.mode = 'talk'; (R.data.npcs ||= []).push(n); R.data.owner = n; void add;
    }),
    K.go(R => R.data.broken.pos, 'Drive to the stranded driver', { r: 12, stop: true }),
    K.work(R => [{ x: R.data.broken.pos.x, z: R.data.broken.pos.z, label: 'Connect jumper cables and start the engine', npc: R.data.owner, say: 'Alhamdulillah, it started! Jazak Allahu khayran!' }], 'Jump-start the car', { hold: 3, r: 4 })],
  20: K => { const park = K.at('park'); return [K.go(park, 'Go to Al Bidda Park', { r: 120 }), K.ev('litter', 6, 'Pick up litter in the parks', { target: () => { const p = K.here(); return K.G.world.litter.filter((q, i) => K.G.deeds.litterMeshes[i] && !K.G.deeds.litterMeshes[i].userData.picked).sort((a, b) => dist(a, p) - dist(b, p))[0]; } })]; },
  21: K => { const sq = K.lm('souq'), sp = K.at('fanar'); return [
    K.go(sq, 'Go to Souq Waqif — a visitor is lost', { r: 45, foot: true }),
    K.followers(1, 'casual', 'Excuse me… I am lost. How do I get to the Spiral Minaret?'),
    K.go(sp, 'Walk the visitor to the Fanar Spiral Mosque', { r: 16, foot: true, followers: true }),
    K.instant(R => K.G.ui.bubble(R.data.followers[0], 'Shukran! You are very kind. May Allah bless you.', 4), 'Thanked')]; },
  22: K => [K.deed('wallet', 'honesty', 'Find the lost wallet (green ♥) and return it to its owner')],
  23: K => [K.enter('mosque', 'Go inside any mosque'), K.ev('donate:mosque', 1, 'Use the donation box inside the mosque')],
  24: K => [K.deed('groceries', 'neighbours', 'Find the neighbour with heavy shopping (green ♥) and carry it home')],
  25: K => [K.activity('cleanup', 'Collect 10 pieces of litter around Doha')],
  26: K => [K.cond(() => (K.G.state.inventory.water || 0) >= 3, 'Have 3 water bottles (buy at a grocery or petrol station)', { target: () => K.nearestPoi(p => p.type === 'grocery' || p.type === 'petrol') }),
    K.give('water', 3, 'Offer water to 3 people outside', 'Jazak Allahu khayran! It is so hot today.')],
  27: K => [K.deed('breakdown', 'helping', 'Find the driver with a flat tyre (green ♥) and change the wheel')],
  28: K => [K.enter(p => p.type === 'clothing', 'Go into a tailor or clothing shop'),
    K.work([P2(-2, -2, { label: 'Buy a bag of clothes to donate (QAR 200)' })], 'Buy clothes for donation', { inside: 'clothing', hold: 1, cost: 200, costWhy: 'Clothes for donation', deedPts: 40, deedText: 'Bought clothes for families in need' }),
    K.enter('poi49', 'Take the clothes to Al Khair Charity Center'),
    K.work([P2(0, -3, { label: 'Hand the clothes to the volunteers' })], 'Hand over the clothes', { inside: 'poi49', hold: 1.5 })],
  29: K => { const a = K.lm('amphitheatre'); return [K.go(a, 'Go to the Katara Amphitheatre', { r: 70 }),
    K.work(() => ring4({ ...K.at('katara') }, 7).map((p, k) => ({ ...p, label: ['Set up the water station', 'Arrange the chairs', 'Hang the welcome banner', 'Prepare dates & Arabic coffee'][k] })), 'Set up the event stations', { hold: 2 })]; },
  30: K => [
    K.go(() => K.door(K.nearestPoi(p => p.type === 'grocery' && p.id !== 'poi_x')), 'Visit a grocery store to collect donations', { r: 8 }),
    K.work(R => { R.data.g1 = K.nearestPoi(p => p.type === 'grocery'); return [{ ...K.door(R.data.g1, 2.5), label: 'Collect donated food' }]; }, 'Collect donations', { hold: 2 }),
    K.go(R => { R.data.g2 = K.nearestPoi(p => p.type === 'grocery' && p !== R.data.g1); return K.door(R.data.g2); }, 'Visit a second grocery store', { r: 8 }),
    K.work(R => [{ ...K.door(R.data.g2, 2.5), label: 'Collect donated food' }], 'Collect donations', { hold: 2 }),
    K.go(R => { R.data.g3 = K.nearestPoi(p => p.type === 'grocery' && p !== R.data.g1 && p !== R.data.g2); return K.door(R.data.g3); }, 'Visit a third grocery store', { r: 8 }),
    K.work(R => [{ ...K.door(R.data.g3, 2.5), label: 'Collect donated food' }], 'Collect donations', { hold: 2 }),
    K.enter('poi49', 'Bring everything to Al Khair Charity Center'),
    K.work([P2(0, -3, { label: 'Deliver the food donations' })], 'Deliver the donations', { inside: 'poi49', hold: 2 })],

  // ---------------- DOHA EXPLORATION ----------------
  31: K => [K.go(K.lm('souq'), 'Walk into Souq Waqif', { r: 50, foot: true }), K.go(K.lm('spiral'), 'Visit the Fanar Spiral Mosque', { r: 36, foot: true }), K.enter('poi65', 'Step inside Spice Route Traders')],
  32: K => [K.go(K.at('pearlin'), 'Cross the bridge to The Pearl-Qatar', { r: 40 }), K.go(K.at('marina2'), 'Drive on to the Porto Arabia marina', { r: 40 })],
  33: K => [K.go(K.lm('dohatower'), 'Go to Burj Doha in West Bay', { r: 60 }), K.go(() => K.door(K.poiId('poi50')), 'Visit Al Bidda Grand Hotel', { r: 12 })],
  34: K => [K.go(K.lm('amphitheatre'), 'Visit the Katara Amphitheatre', { r: 50 }), K.go(K.lm('pigeon'), 'See the Pigeon Towers', { r: 32 })],
  35: K => [K.go(K.lm('stadium'), 'See Lusail Stadium up close', { r: 230 }), K.go(() => K.door(K.poiId('poi54')), 'Visit Lusail Fresh Market', { r: 12 })],
  36: K => [K.go(K.at('cor0'), 'Drive to the National Museum end of the Corniche', { r: 30, veh: true }), K.cps([K.at('cor1'), K.at('cor2'), K.at('cor3'), K.at('cor4'), K.at('cor5')], 'Cruise along the Corniche to West Bay', { r: 20 })],
  37: K => [K.enter('poi24', 'Visit Doha Grand Mall')],
  38: K => [K.cps([K.at('des1'), K.at('des2'), K.at('camp1')], 'Drive into the desert', { r: 35 })],
  39: K => [K.go(K.at('waab'), 'Walk into the Al Waab villa streets', { r: 40 }), K.enter(p => p.type === 'mosque', 'Visit the neighbourhood masjid'), K.leave(), K.ev('greet', 2, 'Greet 2 neighbours (E next to a person)')],
  40: K => [K.cond(() => K.G.state.hidden.length >= 3, 'Discover hidden places (walk to secret spots around Doha)')],
  41: K => [K.go(K.lm('mia'), 'Walk up to the Museum of Islamic Art', { r: 70, foot: true }), K.stay(12, K.lm('mia'), 'Admire the museum', { r: 90 })],
  42: K => [K.go(K.at('marina1'), 'Go to Porto Arabia at The Pearl', { r: 40 }), ...[1, 2, 3].map((a, k) => K.go(K.at('marina' + a), `Walk the marina promenade (${k + 1}/3)`, { r: 18, foot: true }))],
  43: K => [K.go(K.at('beach'), 'Walk down to Katara beach', { r: 25, foot: true }), K.stay(15, K.at('beach'), 'Relax and enjoy the sea breeze', { r: 30 })],
  44: K => [K.cond(() => K.G.state.photos.length >= 3, 'Photograph 3 landmarks (press P near one, then click)')],
  45: K => [K.cps([K.at('souqroad'), K.at('miaroad'), K.at('cor2'), K.at('wb1'), K.at('katroad'), K.at('rentdrop')], 'Grand tour: visit each landmark', { r: 60, ringScale: 2 })],

  // ---------------- VEHICLES & DRIVING ----------------
  47: K => [K.go(K.at('city0'), 'Drive to the starting gate downtown', { r: 20, veh: true }), K.cps([K.at('city1'), K.at('city2'), K.at('city3'), K.at('city4'), K.at('city5')], 'Driving challenge', { limit: 330, maxDmg: 20, r: 15 })],
  48: K => [K.go(K.at('bayM1'), 'Drive to West Bay Grand Mall', { r: 45, veh: true }), K.park([K.at('bayM1'), K.at('bayM2')], 'Park precisely in the kerbside bay', { tol: 1.6 })],
  49: K => [K.go(K.at('wb1'), 'Drive to the start near Burj Doha in West Bay', { r: 40, veh: true }), K.cps([K.at('lusend')], 'Drive to Lusail Stadium', { limit: 900, r: 80, ringScale: 2 })],
  50: K => [K.activity('dunes', 'Complete the Desert Dune Challenge')],
  53: K => [K.activity('race', 'Finish the Raceway Grand Prix')],
  54: K => { const d = K.poiId('poi33'); return [K.go(K.door(d), 'Go to Falcon Motors', { r: 15 }), K.car('lusail_grand', () => K.door(d, 14), { color: '#f4f4f2' }), K.getIn('Get into the brand-new Grand Majestic (F)'),
    K.go(K.at('aptroad'), 'Deliver it to West Bay Sky Apartment — no scratches!', { r: 18, stop: true, mission: true, maxDmg: 10 })]; },
  55: K => [K.go(K.lm('souq'), 'Drive to Souq Waqif to pick up the tourists', { r: 70, veh: true }), K.pax(2), K.cps([{ ...K.at('miaroad'), stop: true, say: '🏛 "The Museum of Islamic Art — beautiful!"' }, { ...K.at('cor2'), stop: true, say: '⛵ "Look at the dhows on the Corniche!"' }], 'City tour: stop at each sight', { r: 24 })],
  56: K => [K.go(() => K.door(K.poiId('poi47'), 10), 'Go to the test start at Doha Jobs Center', { r: 20, veh: true }),
    K.cps([1, 2, 3, 4, 5].map(k => ({ ...K.at('test' + k), ...(k % 2 ? { stop: true, say: '🛑 Full stop — well done' } : {}) })), 'Driving test', { maxKmh: 60, maxDmg: 8, r: 15 }),
    K.instant(() => K.G.ui.toast('🪪 Congratulations — you passed your driving test!', 4), 'Passed')],
  58: K => [K.go(K.lm('souq'), 'Drive to Souq Waqif', { r: 70, veh: true }), K.cps([K.at('cor2'), K.at('cor4'), K.at('lus1'), K.at('katroad')], 'Eco drive to Katara', { maxKmh: 80, limit: 840, r: 22 })],
  59: K => { const bay = K.at('bayK'); return [K.go(K.at('showroad'), 'Drive your own car to the Katara car show', { r: 40, veh: true }),
    K.park([bay], 'Park on the display bay', { tol: 2.2 }),
    K.props((R, add) => { for (let k = 0; k < 5; k++) { const n = K.G.deeds.spawnNPC(randomLook(Math.random), bay.x - 6 + (k % 2) * 12, bay.z - 6 + k * 3, 0); n.mode = 'wave'; (R.data.npcs ||= []).push(n); } void add; }),
    K.stay(20, bay, 'The judges are inspecting your car', { r: 10, veh: true, own: true })]; },
  60: K => [K.go(K.at('cor1'), 'Meet another player on the Corniche (both in vehicles)', { r: 30, veh: true }),
    K.mpNear(3, 80, 'Wait for your partner', { veh: true }),
    K.cps([K.at('cor2'), K.at('cor3'), K.at('cor4')], 'Convoy through the gates together', { mp: true, mpR: 150, r: 18 })],

  // ---------------- MULTIPLAYER & COMMUNITY ----------------
  76: K => [K.cond(() => (K.G.net?.friends.list.length || 0) >= 1 && (K.G.net?.players.size || 0) >= 1, 'Have a friend and play in the same session (share your invite link from the Online tab)')],
  77: K => [K.mpNear(2, 40, 'Meet another player to start a delivery together'), K.activity('delivery', 'Deliver the order together'), K.mpNear(1, 80, 'Your partner should be with you at the end')],
  78: K => [K.go(K.at('wb0'), 'Meet another player in West Bay (in vehicles)', { r: 40, veh: true }), K.mpNear(2, 60, 'Wait for your partner', { veh: true }),
    K.cps([K.at('wb1'), K.at('wb2'), K.at('wb3'), K.at('wb4')], 'Cruise West Bay together', { mp: true, mpR: 150, r: 18 })],
  79: K => [K.go(K.lm('souq'), 'Visit Souq Waqif together', { r: 70, mp: true, mpR: 120 }), K.go(K.lm('mia'), 'Visit the Museum of Islamic Art together', { r: 130, mp: true, mpR: 120 }), K.go(K.at('cor2'), 'Finish at the Corniche together', { r: 70, mp: true, mpR: 120 })],
  80: K => [K.enter('poi49', 'Go into Al Khair Charity Center with another player'), K.mpNear(1, 40, 'Wait for your friend inside', { anyInside: true }), K.ev('donate', 1, 'Make a donation together')],
  81: K => { const bay = K.at('bayK'); return [K.go(K.at('showroad'), 'Drive to the Katara car meet', { r: 50, veh: true }), K.stay(20, bay, 'Park with another player\'s car at the show', { r: 45, veh: true, mp: true, mpR: 80 })]; },
  83: K => [K.go(K.at('lus1'), 'Meet on the road to Lusail (in vehicles)', { r: 35, veh: true }), K.mpNear(2, 80, 'Wait for your partner', { veh: true }),
    K.cps([K.at('lus2'), K.at('lus3'), K.at('lus4'), K.at('lusend')], 'Drive to Lusail together', { mp: true, mpR: 150, r: 20 })],
  84: K => [K.ev('mp:help', 1, 'Help another player: press E next to them (water, gift, help up) or give them a ride')],
  85: K => { const c = K.at('miapark'); return [K.go(c, 'Go to MIA Park', { r: 45 }), K.mpNear(2, 50, 'Wait for at least one other player'),
    K.work(() => ring4(c, 6, 3).map((p, k) => ({ ...p, label: ['Lay out the majlis carpets', 'Prepare Arabic coffee (gahwa)', 'Set out dates and sweets'][k] })), 'Set up the community majlis', { hold: 2 }),
    K.mpNear(10, 50, 'Enjoy the gathering together', { at: c, r: 60 })]; },
  86: K => [K.go(K.lm('souq'), 'Go to Souq Waqif', { r: 60 }), K.mpNear(20, 60, 'Explore the souq together', { at: K.lm('souq'), r: 90 })],
  87: K => [K.go(K.G.world.hidden[2], 'Find the Old Souq Well together', { r: 18, mp: true, mpR: 120 }), K.go(K.lm('clock'), 'Visit the Doha Clock Tower together', { r: 50, mp: true, mpR: 120 }), K.go(K.lm('spiral'), 'Finish at the Fanar Spiral Mosque together', { r: 40, mp: true, mpR: 120 })],
  88: K => [K.cond(() => (K.G.net?.players.size || 0) >= 1, 'Wait for another player to join your session'), K.chests(4, 'Find the treasure chests (gold markers)')],
  89: K => [K.cond(() => (K.G.net?.partners.length || 0) >= 1, 'Share a business with a partner first'),
    K.enter(p => (K.G.net?.partners || []).some(x => x.biz === p.id), 'Go inside your shared business'),
    K.mpNear(1, 40, 'Wait for your partner inside', { anyInside: true }),
    K.work([P2(0, 0, { label: 'Work a shift together' })], 'Work together', { inside: '__shared', hold: 4, mp: true, mpR: 40, anyInside: true })],

  // ---------------- SPECIAL ----------------
  91: K => [{ text: R => `Do 3 kinds of jobs today: ${['fare', 'delivery', 'shift'].map(k => (R.s.set?.has(k) ? '✅ ' : '⬜ ') + ({ fare: 'taxi fare', delivery: 'food delivery', shift: 'work shift' })[k]).join(' · ')}`,
    enter(R) { R.s.set = new Set(); R.s.day = K.G.state.day; },
    on(R, name) { if (['fare', 'delivery', 'shift'].includes(name)) R.s.set.add(name); },
    target: () => K.poiId('poi47'),
    update(R) { if (K.G.state.day !== R.s.day) { R.s.set.clear(); R.s.day = K.G.state.day; K.G.ui.toast('A new day began — start again!'); } R.frac = R.s.set.size / 3; return R.s.set.size >= 3; } }],
  95: K => [K.activity('iftar', 'Share iftar with fasting workers at the Grand Mosque'), K.ev('donate', 1000, 'Donate at least QAR 1,000 (charity center or mosque)', { sum: true, target: () => K.poiId('poi49') })],
  // ---------------- later additions: charity, exploration, business, working together, special days ----------------
  105: K => { const c = K.poiId('poi49'), stop = n => [
      K.go(R => (R.data.stop = K.side(n > 1 ? K.here() : c, 220, 520)), `Drive to the workers (${n}/3)`, { r: 14, stop: true, mission: true }),
      K.instant(R => { const q = R.data.stop; R.data.now = [0, 1].map(k => { const w = K.G.deeds.spawnNPC(randomLook(Math.random, 'casual'), q.x + k * 1.5 - 0.7, q.z + 0.4, 0); w.mode = 'idle'; (R.data.npcs ||= []).push(w); return w; }); }, 'The workers come to you'),
      K.work(R => R.data.now.map(w => ({ x: w.pos.x, z: w.pos.z, label: 'Give a warm blanket', npc: w, say: ['Jazak Allahu khayran! The nights are cold.', 'Shukran! May Allah reward you.'][Math.random() < 0.5 ? 0 : 1] })), 'Get out and hand out the blankets', { hold: 1 }),
      ...(n < 3 ? [K.getIn('Get back into the pickup (F)')] : [])];
    return [K.enter('poi49', 'Go into Al Khair Charity Center'), K.work([P2(0, -3, { label: 'Ask where blankets are needed' })], 'Talk to the volunteers', { inside: 'poi49', hold: 1.2 }), K.leave('Step outside. A pickup is waiting'),
      K.car('sidra_hauler', () => K.door(c, 10), { color: '#2f8f5b' }),
      K.work(R => { const p = R.data.car.pos, s = []; for (let k = 1; k < 4; k++) s.push({ ...K.door(c, 3), label: `Take stack ${k} of the blankets`, carry: true }, { x: p.x, z: p.z, label: 'Put the blankets into the pickup', carry: false }); return s; }, 'Load the blankets', { hold: 0.9, r: 4 }),
      K.getIn('Get into the pickup (F)'), ...stop(1), ...stop(2), ...stop(3)]; },
  106: K => [{ text: R => `Pray in 3 different mosques (${R.s.set?.size || 0}/3)`, enter(R) { R.s.set = new Set(); },
    on(R, name, d) { if (name === 'prayed' && d?.place && !R.s.set.has(d.place)) { R.s.set.add(d.place); if (R.s.set.size < 3) K.G.ui.toast('🕌 Alhamdulillah. The next mosque is marked on the map.', 4); } },
    target: R => K.nearestPoi(p => p.type === 'mosque' && !R.s.set?.has(p.id)), update(R) { R.frac = R.s.set.size / 3; return R.s.set.size >= 3; } }],
  107: K => [K.go(K.lm('souq'), 'Start in the old lanes of Souq Waqif', { r: 50, foot: true }), K.go(K.lm('spiral'), 'Walk to the spiral minaret', { r: 36, foot: true }), K.go(K.lm('clock'), 'Walk on to the Clock Tower', { r: 45, foot: true }),
    K.go(K.lm('dohatower'), 'Now drive to the towers of West Bay', { r: 150, veh: true }), K.go(K.at('cor4'), 'Walk to the water', { r: 60, foot: true }), K.stay(10, K.at('cor4'), 'Look back over the bay to the old city', { r: 80 })],
  108: K => [K.enter(p => K.G.state.businesses.includes(p.id), 'Go into a business that you own'), K.ev('served', 8, 'Stand at the till and serve your customers')],
  109: K => [K.go(() => K.door(K.poiId('poi49')), 'Meet at Al Khair Charity Center', { r: 30 }), K.mpNear(2, 60, 'Wait for the other volunteer'), K.activity('cleanup', 'Clean up the city together: 10 pieces of litter'), K.activity('foodbaskets', 'Bring food baskets to three families'), K.mpNear(1, 200, 'Finish close to each other')],
  110: K => { const F = K.G.fest; return [K.ev('iftar', 1, 'Open your fast after Maghrib, at the iftar tent or with food from your bag', { target: () => F.tentAt }),
    { text: "Pray Isha and then Taraweeh at a mosque", on(R, name, d) { if (name === 'prayed' && d?.name === 'Taraweeh') R.s.ok = true; }, target: () => K.nearestPoi(p => p.type === 'mosque'), update: R => !!R.s.ok },
    K.ev('suhoor', 1, 'Eat suhoor before Fajr, at the tent or from your bag', { target: () => F.tentAt })]; },
  111: K => [{ text: 'Pray the Eid prayer at a mosque, after sunrise and before Dhuhr', on(R, name, d) { if (name === 'prayed' && d?.name === 'Eid') R.s.ok = true; }, target: () => K.nearestPoi(p => p.type === 'mosque'), update: R => !!R.s.ok },
    K.ev('greet', 5, 'Wish 5 people Eid Mubarak'), K.ev('donate', 1, 'Give to somebody in need, so that they can celebrate too', { target: () => K.poiId('poi49') })],
  112: K => { const look = K.stay(20, K.at('cor3'), 'Watch the fireworks over the bay', { r: 600 }), up = look.update; look.update = (R, dt) => { const t = K.G.state.time; if (t < 1200 || t > 1290) { R.hint = 'they start at 20:00'; return false; } return up(R, dt); };
    return [K.go(K.at('cor1'), 'Drive to the start of the parade on the Corniche', { r: 35, veh: true }), K.cps([K.at('cor2'), K.at('cor3'), K.at('cor4')], 'Drive in the parade', { maxKmh: 70, r: 22 }), look]; },
  96: K => [K.cps([K.at('des1'), K.at('camp1'), K.at('des4'), K.at('des3'), K.at('camp2'), K.at('des2')], 'Desert expedition', { r: 40, ringScale: 2 })],
};
// work step inside a shared business: accept any interior that is a partnership business
const _origWork = Quests.prototype.kit;
Quests.prototype.kit = function () {
  const K = _origWork.call(this), G = this.G;
  const work = K.work;
  K.work = (spots, text, o = {}) => {
    if (o.inside !== '__shared') return work(spots, text, o);
    const st = work(spots, text, { ...o, inside: 'x' });
    const inMatch = () => G.mode === 'inside' && (G.net?.partners || []).some(x => x.biz === G.interiors.poi?.id);
    st.insideSpot = R => inMatch() ? R.s.spots[R.s.k] : null;
    const base = st.interact;
    st.interact = R => { if (!inMatch()) return []; const sp = R.s.spots[R.s.k]; if (!sp) return []; return [{ x: sp.x, z: sp.z, r: 2.4, label: sp.label, hold: o.hold, onHold: () => { G.player.state = 'busy'; G.player.busyMode = 'help'; }, cancel: () => { if (G.player.state === 'busy') G.player.state = 'foot'; }, action: () => { if (G.player.state === 'busy') G.player.state = 'foot'; R.s.k++; G.audio.chime(0.3); } }]; void base; };
    return st;
  };
  return K;
};
export { DEFS };
